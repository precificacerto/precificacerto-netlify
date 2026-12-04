/**
 * O leitor do PERFIL DO VENDEDOR POR FAMÍLIA (dono do produto, 04/12/2026; migração 20261204000700): lê vendedor × família no tenant do chamador; a
 * família sem linha fica fora do mapa; sem a tabela nova (a janela entre o merge e a aplicação), vale o perfil único de antes, para todas as famílias.
 */
type Linha = Record<string, unknown>
const estado: { db: Record<string, Linha[]>; semTabela: boolean; consultas: Array<{ tabela: string; filtros: Array<[string, unknown]> }> } = { db: {}, semTabela: false, consultas: [] }
function consulta(tabela: string) {
    const filtros: Array<[string, unknown]> = []
    estado.consultas.push({ tabela, filtros })
    const linhas = () => (estado.db[tabela] ?? []).filter((l) => filtros.every(([c, v]) => (Array.isArray(v) ? v.includes(l[c]) : l[c] === v)))
    const erro = () => (tabela === 'orcamentista_vendedor_perfil_familia' && estado.semTabela ? { code: '42P01', message: 'relation does not exist' } : null)
    const q = {
        select: () => q,
        eq: (c: string, v: unknown) => { filtros.push([c, v]); return q },
        in: (c: string, v: unknown[]) => { filtros.push([c, v]); return q },
        maybeSingle: async () => ({ data: linhas()[0] ?? null, error: erro() }),
        then: (ok: (r: { data: Linha[] | null; error: unknown }) => unknown) => Promise.resolve({ data: erro() ? null : linhas(), error: erro() }).then(ok),
    }
    return q
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: (t: string) => consulta(t) } }))

import { lerPerfilDoVendedor, lerPerfisDoVendedor } from '@/lib/atendimentos-ia/arquivo-do-levantamento'

const T = 't-1'
const unico = { tenant_id: T, employee_id: 'e-1', comissao_percentual: 5, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 1, lucro_projetado_percentual: 10 }
beforeEach(() => {
    estado.semTabela = false; estado.consultas = []
    estado.db = {
        orcamentista_vendedor_perfil: [unico],
        orcamentista_vendedor_perfil_familia: [
            { tenant_id: T, employee_id: 'e-1', familia: 'PVC', comissao_percentual: 7, comissao_modo: 'CONGELADA', reserva_tecnica_percentual: null, lucro_projetado_percentual: 12 },
            { tenant_id: 'outro', employee_id: 'e-1', familia: 'ALUMINIO', comissao_percentual: 99, comissao_modo: 'CONGELADA', reserva_tecnica_percentual: 99, lucro_projetado_percentual: 99 },
            { tenant_id: T, employee_id: 'e-2', familia: 'ALUMINIO', comissao_percentual: 50, comissao_modo: 'CONGELADA', reserva_tecnica_percentual: 50, lucro_projetado_percentual: 50 },
        ],
    }
})

it('lê o vendedor na família, no tenant dado; a família sem linha fica fora (nunca a de outra empresa ou de outro vendedor)', async () => {
    const m = await lerPerfisDoVendedor(T, 'e-1', ['PVC', 'ALUMINIO', null])
    expect([...m.keys()]).toEqual(['PVC'])
    expect(m.get('PVC')).toEqual({ comissao_percentual: 7, comissao_modo: 'CONGELADA', reserva_tecnica_percentual: null, lucro_projetado_percentual: 12 })
    expect(estado.consultas.map((c) => c.tabela)).toEqual(['orcamentista_vendedor_perfil_familia'])
    expect(estado.consultas[0].filtros).toEqual([['tenant_id', T], ['employee_id', 'e-1'], ['familia', ['PVC', 'ALUMINIO']]])
})
it('o perfil único NÃO é lido quando a tabela nova existe', async () => {
    expect(await lerPerfilDoVendedor(T, 'e-1', ['ALUMINIO'])).toEqual({ comissao_percentual: null, comissao_modo: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: null })
})
it('sem a tabela nova (42P01): o perfil único, o mesmo em cada família', async () => {
    estado.semTabela = true
    const m = await lerPerfisDoVendedor(T, 'e-1', ['PVC', 'ALUMINIO'])
    expect([...m.keys()]).toEqual(['PVC', 'ALUMINIO'])
    expect(m.get('ALUMINIO')).toEqual({ comissao_percentual: 5, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 1, lucro_projetado_percentual: 10 })
    expect(estado.consultas[1].filtros).toEqual([['tenant_id', T], ['employee_id', 'e-1']])
})
it('sem funcionário ou sem família, nada se lê', async () => {
    expect((await lerPerfisDoVendedor(T, null, ['PVC'])).size).toBe(0)
    expect((await lerPerfisDoVendedor(T, 'e-1', [null])).size).toBe(0)
    expect(await lerPerfilDoVendedor(T, null, ['PVC'])).toBeNull()
    expect(estado.consultas).toEqual([])
})
