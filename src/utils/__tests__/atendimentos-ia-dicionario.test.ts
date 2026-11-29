/**
 * @jest-environment node
 *
 * O DICIONARIO DO AGENTE (pedido 0060): a normalizacao (a MESMA do banco), a procura (empresa antes do geral, so as ativas, igual ou nada), o corpo
 * de criar, e as rotas (o escopo vem do chamador, nunca do corpo; nenhuma rota apaga).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { lerCorpoDoDicionario, normalizarExpressao, procurarNoDicionario, dicionarioTemLinhas, type LinhaDoDicionario } from '@/utils/atendimentos-ia-dicionario'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const linha = (o: Partial<LinhaDoDicionario> & { expressao: string; referencia: string }): LinhaDoDicionario => ({
    id: `l-${o.expressao}-${o.tenant_id ?? 'geral'}`, tenant_id: null, tipo: 'VIDRO', expressao_normalizada: normalizarExpressao(o.expressao), ativo: true, ...o,
})

describe('a normalizacao é a do banco (orcamentista_normalizar_expressao)', () => {
    it.each([
        ['  Incolor   6 MM ', 'incolor 6 mm'], ['Mini-Boreal Áéçãõ', 'mini-boreal aecao'], ['JANELA DE CORRER 2 FOLHAS Ç', 'janela de correr 2 folhas c'], ['Fumê 6', 'fume 6'], ['\tLaminado\n4+4', 'laminado 4+4'],
    ])('“%s” → “%s”', (entrada, esperado) => expect(normalizarExpressao(entrada)).toBe(esperado))
})

describe('procurarNoDicionario', () => {
    const linhas = [
        linha({ expressao: 'Incolor 6 mm', referencia: 'VFIN06' }),
        linha({ expressao: 'incolor 6 mm', referencia: 'VTIN06', tenant_id: A }),
        linha({ expressao: 'Mini boreal 4', referencia: 'VBO04' }),
        linha({ expressao: 'laminado 4+4', referencia: 'VLIN4+4', ativo: false }),
        linha({ expressao: 'branco', referencia: 'BRANCO', tipo: 'COR' }),
    ]
    it('acha sem olhar acento, caixa nem espaço de sobra, e diz de onde veio', () => {
        expect(procurarNoDicionario('VIDRO', '  MINI   BOREAL 4 ', linhas, B)).toEqual({ referencia: 'VBO04', escopo: 'geral', expressao: 'Mini boreal 4' })
    })
    it('a da EMPRESA vence a geral — e só para a empresa dela (a B vê o geral)', () => {
        expect(procurarNoDicionario('VIDRO', 'incolor 6 mm', linhas, A)).toMatchObject({ referencia: 'VTIN06', escopo: 'empresa' })
        expect(procurarNoDicionario('VIDRO', 'incolor 6 mm', linhas, B)).toMatchObject({ referencia: 'VFIN06', escopo: 'geral' })
        expect(procurarNoDicionario('VIDRO', 'incolor 6 mm', linhas, null)).toMatchObject({ referencia: 'VFIN06', escopo: 'geral' })
    })
    it('a desativada não vale; o tipo é o do pedido; igual ou nada (nunca o parecido)', () => {
        expect(procurarNoDicionario('VIDRO', 'laminado 4+4', linhas, A)).toBeNull()
        expect(procurarNoDicionario('VIDRO', 'branco', linhas, A)).toBeNull()
        expect(procurarNoDicionario('COR', 'branco', linhas, A)).toMatchObject({ referencia: 'BRANCO' })
        expect(procurarNoDicionario('VIDRO', 'mini boreal', linhas, A)).toBeNull()
        expect(procurarNoDicionario('VIDRO', 'vidro 4mm', linhas, A)).toBeNull()
        expect(procurarNoDicionario('VIDRO', '   ', linhas, A)).toBeNull()
        expect(procurarNoDicionario('VIDRO', undefined, linhas, A)).toBeNull()
    })
    it('"tem linhas" olha só o ativo do geral ou da própria empresa: sem dicionário o agente segue como antes', () => {
        expect(dicionarioTemLinhas('VIDRO', linhas, B)).toBe(true)
        expect(dicionarioTemLinhas('TIPOLOGIA', linhas, B)).toBe(false)
        expect(dicionarioTemLinhas('VIDRO', [linha({ expressao: 'x', referencia: 'y', tenant_id: A })], B)).toBe(false)
        expect(dicionarioTemLinhas('VIDRO', [], B)).toBe(false)
        expect(dicionarioTemLinhas('VIDRO', [linha({ expressao: 'x', referencia: 'y', ativo: false })], B)).toBe(false) // só desativada = sem dicionário
    })
})

describe('lerCorpoDoDicionario', () => {
    it('apara e colapsa; só tipo, expressão e referência (o tenant nunca vem do corpo)', () => {
        const r = lerCorpoDoDicionario({ tipo: 'VIDRO', expressao: '  incolor   6  ', referencia: ' VFIN06 ', tenant_id: 'outro' })
        expect(r).toEqual({ ok: true, corpo: { tipo: 'VIDRO', expressao: 'incolor 6', referencia: 'VFIN06' } })
    })
    it.each([[{ tipo: 'X', expressao: 'a', referencia: 'b' }], [{ tipo: 'VIDRO', expressao: ' ', referencia: 'b' }], [{ tipo: 'VIDRO', expressao: 'a', referencia: '' }], [{ tipo: 'VIDRO', expressao: 'a'.repeat(121), referencia: 'b' }], [null]])('recusa %j', (corpo) => {
        expect(lerCorpoDoDicionario(corpo).ok).toBe(false)
    })
})

// ── as rotas: o escopo é do chamador ──────────────────────────────────────────────────────────────────────────────────
const chamadas: Array<{ fn: string; args: unknown[] }> = []
let chamadorDoGeral: { user_id: string; tenant_id: string; role: string; is_super_admin: boolean } | null = { user_id: 'u-super', tenant_id: 'sem', role: 'super_admin', is_super_admin: true }
let chamadorDaEmpresa: { user_id: string; tenant_id: string; role: string; is_super_admin: boolean } | null = { user_id: 'u-admin', tenant_id: A, role: 'admin', is_super_admin: false }
jest.mock('@/lib/get-caller-tenant', () => ({
    requireSuperAdmin: async (_q: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) => { if (!chamadorDoGeral) { res.status(403).json({ error: 'Forbidden' }); return null } return chamadorDoGeral },
    requireTenantAdmin: async (_q: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) => { if (!chamadorDaEmpresa) { res.status(403).json({ error: 'Forbidden' }); return null } return chamadorDaEmpresa },
}))
jest.mock('@/lib/atendimentos-ia/dicionario-servidor', () => {
    class ErroDoDicionario extends Error { constructor(readonly status: number, m: string) { super(m) } }
    const rec = (fn: string) => async (...args: unknown[]) => { chamadas.push({ fn, args }); return fn === 'listar' ? [] : fn === 'opcoes' ? [{ referencia: 'VFIN06', descricao: 'x' }] : { id: 'novo' } }
    return { ErroDoDicionario, listarDoDicionario: rec('listar'), criarNoDicionario: rec('criar'), alterarNoDicionario: rec('alterar'), opcoesDeReferencia: rec('opcoes') }
})
import { rotaDaLinhaDoDicionario, rotaDasReferenciasDoDicionario, rotaDoDicionario } from '@/lib/atendimentos-ia/dicionario-rota'

function res() {
    const o = { status: 0, corpo: undefined as unknown }
    const r = { status: (n: number) => { o.status = n; return r }, json: (b: unknown) => { o.corpo = b; return r } } as unknown as NextApiResponse
    return { r, o }
}
const req = (method: string, extra: Partial<NextApiRequest> = {}) => ({ method, query: {}, body: {}, ...extra }) as unknown as NextApiRequest
beforeEach(() => { chamadas.length = 0 })

describe('as rotas do dicionário: o escopo é do chamador, nunca do corpo', () => {
    it('GERAL: tenant nulo, e o `tenant_id` do corpo é ignorado', async () => {
        const { r, o } = res()
        await rotaDoDicionario('geral', req('POST', { body: { tipo: 'VIDRO', expressao: 'incolor 6', referencia: 'VFIN06', tenant_id: A } }), r)
        expect(o.status).toBe(201)
        expect(chamadas[0]).toMatchObject({ fn: 'criar', args: [{ tenantId: null }, 'u-super', { tipo: 'VIDRO', expressao: 'incolor 6', referencia: 'VFIN06' }] })
    })
    it('EMPRESA: o tenant é o do admin logado, mesmo com outro no corpo e na query', async () => {
        const { r, o } = res()
        await rotaDoDicionario('empresa', req('POST', { query: { tenant_id: B } as never, body: { tipo: 'COR', expressao: 'branco', referencia: 'BRANCO', tenant_id: B } }), r)
        expect(o.status).toBe(201)
        expect(chamadas[0].args[0]).toEqual({ tenantId: A })
        const l = res()
        await rotaDoDicionario('empresa', req('GET', { query: { tenant_id: B, tipo: 'VIDRO', q: 'inc' } as never }), l.r)
        expect(chamadas[1]).toMatchObject({ fn: 'listar', args: [{ tenantId: A }, { tipo: 'VIDRO', busca: 'inc' }] })
    })
    it('quem não é o admin da empresa (ou o super admin, no geral) recebe 403 e nada é chamado', async () => {
        chamadorDaEmpresa = null; chamadorDoGeral = null
        const a = res(); await rotaDoDicionario('empresa', req('GET'), a.r)
        const b = res(); await rotaDoDicionario('geral', req('GET'), b.r)
        expect([a.o.status, b.o.status]).toEqual([403, 403])
        expect(chamadas).toHaveLength(0)
        chamadorDaEmpresa = { user_id: 'u-admin', tenant_id: A, role: 'admin', is_super_admin: false }; chamadorDoGeral = { user_id: 'u-super', tenant_id: 'sem', role: 'super_admin', is_super_admin: true }
    })
    it('NENHUMA rota apaga: DELETE é 405 em todas', async () => {
        for (const f of [rotaDoDicionario, rotaDaLinhaDoDicionario, rotaDasReferenciasDoDicionario]) { const x = res(); await f('geral', req('DELETE'), x.r); expect(x.o.status).toBe(405) }
        expect(chamadas).toHaveLength(0)
    })
    it('PATCH leva só expressão, referência e ativo (desativar é ativo:false), no escopo do chamador', async () => {
        const x = res()
        await rotaDaLinhaDoDicionario('empresa', req('PATCH', { query: { id: '33333333-3333-3333-3333-333333333333' } as never, body: { ativo: false, tenant_id: B, tipo: 'COR' } }), x.r)
        expect(x.o.status).toBe(200)
        expect(chamadas[0]).toMatchObject({ fn: 'alterar', args: [{ tenantId: A }, 'u-admin', '33333333-3333-3333-3333-333333333333', { ativo: false }] })
        expect(JSON.stringify(chamadas[0].args[3])).not.toContain('tenant')
    })
    it('corpo inválido é 400 com a frase, sem chamar o servidor', async () => {
        const x = res(); await rotaDoDicionario('geral', req('POST', { body: { tipo: 'VIDRO', expressao: '', referencia: 'a' } }), x.r)
        expect(x.o.status).toBe(400)
        expect(chamadas).toHaveLength(0)
    })
})
