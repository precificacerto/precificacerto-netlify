import { criarBancoHibrido, type Sobreposicao } from '@/lib/atendimentos-ia/avaliacao/banco-hibrido'

/** O cliente real de mentira: registra cada chamada; a trava tem de recusar a escrita SEM chegar a ele. */
function clienteReal() {
    const chamadas: string[] = []
    const consulta = (t: string) => {
        const q: Record<string, unknown> = {}
        for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq']) q[m] = () => { chamadas.push(`${t}.${m}`); return q }
        q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [{ id: 'real' }], error: null }).then(ok)
        return q
    }
    return { chamadas, cliente: { from: consulta } }
}

describe('banco híbrido da avaliação', () => {
    test('escrita em tabela de produção é recusada antes do cliente real e registrada', async () => {
        const real = clienteReal()
        const b = criarBancoHibrido(real.cliente)
        const db = b.cliente as { from: (t: string) => Record<string, (...a: unknown[]) => unknown> }
        for (const op of ['insert', 'update', 'upsert', 'delete'] as const) {
            const r = await (db.from('orcamentista_motor')[op]({ a: 1 }) as PromiseLike<{ error: { code: string } | null }>)
            expect(r.error?.code).toBe('AVALIACAO')
        }
        expect(real.chamadas).toEqual([])
        expect(b.escritasBloqueadas.map((e) => e.operacao)).toEqual(['insert', 'update', 'upsert', 'delete'])
    })

    test('rpc é recusado e registrado', async () => {
        const b = criarBancoHibrido(clienteReal().cliente)
        const r = await (b.cliente as { rpc: (n: string) => Promise<{ error: unknown }> }).rpc('superadmin_x')
        expect(r.error).not.toBeNull()
        expect(b.escritasBloqueadas).toEqual([{ tabela: 'rpc:superadmin_x', operacao: 'rpc' }])
    })

    test('leitura de tabela de produção vai ao cliente real', async () => {
        const real = clienteReal()
        const db = criarBancoHibrido(real.cliente).cliente as { from: (t: string) => { select: (c: string) => { eq: (c: string, v: unknown) => PromiseLike<{ data: unknown }> } } }
        const r = await db.from('orcamentista_motor').select('id').eq('id', 1)
        expect(r.data).toEqual([{ id: 'real' }])
        expect(real.chamadas).toEqual(['orcamentista_motor.select', 'orcamentista_motor.eq'])
    })

    test('tabela da conversa mora em memória: insert, select filtrado, update e delete', async () => {
        const real = clienteReal()
        const b = criarBancoHibrido(real.cliente)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = b.cliente as any
        const ins = await (db.from('orcamentista_levantamento').insert({ tenant_id: 't', nome: 'A' }).select('id, numero').single() as Promise<{ data: { id: string; numero: number } }>)
        expect(ins.data.numero).toBe(1)
        await db.from('orcamentista_levantamento').insert({ tenant_id: 't', nome: 'B' })
        const lidos = await (db.from('orcamentista_levantamento').select('nome').eq('tenant_id', 't') as unknown as PromiseLike<{ data: { nome: string }[] }>)
        expect(lidos.data.map((l) => l.nome)).toEqual(['A', 'B'])
        await db.from('orcamentista_levantamento').update({ nome: 'C' }).eq('id', ins.data.id)
        expect(b.memoria.orcamentista_levantamento[0].nome).toBe('C')
        await db.from('orcamentista_levantamento').delete().eq('id', ins.data.id)
        expect(b.memoria.orcamentista_levantamento.map((l) => l.nome)).toEqual(['B'])
        expect(real.chamadas).toEqual([])
        expect(b.escritasBloqueadas).toEqual([])
    })

    test('maybeSingle com duas linhas é erro, como no PostgREST', async () => {
        const b = criarBancoHibrido(clienteReal().cliente, { orcamentista_conversa: [{ id: '1', tenant_id: 't' }, { id: '2', tenant_id: 't' }] })
        const db = b.cliente as { from: (t: string) => { select: (c: string) => { eq: (c: string, v: unknown) => { maybeSingle: () => Promise<{ error: unknown }> } } } }
        const r = await db.from('orcamentista_conversa').select('id').eq('tenant_id', 't').maybeSingle()
        expect(r.error).not.toBeNull()
    })

    /** A sobreposição (08/12/2026): a rodada mede o texto de uma migração ainda não aplicada, trocando o campo na LEITURA, sem escrever nada. */
    test('sobreposição: a linha lida de produção que casa sai com o campo trocado, as outras como vieram, e nada é escrito', async () => {
        const chamadas: string[] = []
        const linhas = [{ agente: 'BASE', slot: 'UNICO', texto: 'base' }, { agente: 'CROQUI', slot: 'UNICO', texto: 'antigo' }, { agente: 'CROQUI', slot: 'OUTRO', texto: 'outro' }]
        const consulta = (t: string) => {
            const q: Record<string, unknown> = {}
            for (const m of ['select', 'order', 'eq']) q[m] = () => { chamadas.push(`${t}.${m}`); return q }
            q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: linhas, error: null }).then(ok)
            return q
        }
        const sobre: Sobreposicao[] = [{ tabela: 'orcamentista_agente_secao', onde: { agente: 'CROQUI', slot: 'UNICO' }, campos: { texto: 'novo' }, aplicadas: 0 }]
        const b = criarBancoHibrido({ from: consulta }, {}, sobre)
        const db = b.cliente as { from: (t: string) => { select: (c: string) => { order: (c: string) => PromiseLike<{ data: Array<{ texto: string }> }> } } }
        const r = await db.from('orcamentista_agente_secao').select('agente, slot, texto').order('ordem')
        expect(r.data.map((l) => l.texto)).toEqual(['base', 'novo', 'outro'])
        expect(sobre[0].aplicadas).toBe(1)
        // a linha de produção não foi alterada (a troca é numa cópia), e outra tabela não é sobreposta
        expect(linhas[1].texto).toBe('antigo')
        const outra = await db.from('orcamentista_agente_catalogo').select('*').order('ordem')
        expect(outra.data.map((l) => l.texto)).toEqual(['base', 'antigo', 'outro'])
        expect(b.escritasBloqueadas).toEqual([])
        expect(chamadas).toEqual(['orcamentista_agente_secao.select', 'orcamentista_agente_secao.order', 'orcamentista_agente_catalogo.select', 'orcamentista_agente_catalogo.order'])
    })
})
