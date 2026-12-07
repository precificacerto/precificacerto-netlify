/**
 * Estoque › Produtos › Produção (02/12/2026): a leitura das esquadrias orçadas pelo agente.
 * Cada asserção cai se a regra mudar: o item separado para outro orçamento sai, o removido não é pedido, a venda sem
 * o "por fora" é nula, o número é o EXIBIDO, nada sai como confirmado, e o tenant vai em toda consulta.
 */
const consultas: Array<{ tabela: string; filtros: Array<[string, string, unknown]> }> = []
const linhas: Record<string, Array<Record<string, unknown>>> = {}

function consulta(tabela: string) {
    const c = { tabela, filtros: [] as Array<[string, string, unknown]> }
    consultas.push(c)
    const q: Record<string, unknown> = {}
    const registrar = (op: string) => (col: string, v: unknown) => { c.filtros.push([op, col, v]); return q }
    Object.assign(q, {
        select: () => q, eq: registrar('eq'), is: registrar('is'), in: registrar('in'), order: () => q,
        range: () => Promise.resolve({ data: linhas[tabela] ?? [], error: null }),
    })
    return q
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: (t: string) => consulta(t) } }))
jest.mock('@/lib/atendimentos-ia/numero-do-orcamento-servidor', () => ({
    numerosExibidos: async (_t: string, orcs: Array<{ id: string }>) => new Map(orcs.map((o) => [o.id, `${o.id}-PVC`])),
}))
import { lerEsquadriasOrcadas } from '@/lib/atendimentos-ia/estoque-da-conta'

beforeEach(() => {
    consultas.length = 0
    linhas.orcamentista_orcamento = [
        { id: 'o1', numero: 7, nome: 'Geronimo Silva', levantamento_id: null, familia: 'PVC', criado_em: '2026-11-20T12:00:00Z' },
    ]
    linhas.orcamentista_orcamento_item = [
        { id: 'i1', orcamento_id: 'o1', ordem: 1, familia: null, tipologia: 'DP-02', largura_mm: 1500, altura_mm: 1200, quantidade: 2, cor_perfil: 'BRANCO', vidro: '4 mm', valor_por_dentro: 1000, valor_por_fora: 50.5, separado_para_orcamento_id: null },
        { id: 'i2', orcamento_id: 'o1', ordem: 2, familia: 'PVC', tipologia: 'DP-06', largura_mm: 2500, altura_mm: 2400, quantidade: 1, cor_perfil: null, vidro: null, valor_por_dentro: 900, valor_por_fora: null, separado_para_orcamento_id: null },
        { id: 'i3', orcamento_id: 'o1', ordem: 3, familia: 'PVC', tipologia: 'DP-09', largura_mm: 600, altura_mm: 600, quantidade: 1, cor_perfil: null, vidro: null, valor_por_dentro: 1, valor_por_fora: 1, separado_para_orcamento_id: 'o2' },
    ]
})

it('devolve as esquadrias orçadas, sem a separada para outro orçamento', async () => {
    const r = await lerEsquadriasOrcadas('t1')
    expect(r.map((e) => e.id)).toEqual(['i1', 'i2'])
})

it('a venda é por dentro + por fora; sem o por fora é nula', async () => {
    const r = await lerEsquadriasOrcadas('t1')
    expect(r[0].valorVenda).toBe(1050.5)
    expect(r[1].valorVenda).toBeNull()
})

it('o número é o exibido, e a família cai na do orçamento quando o item não diz', async () => {
    const r = await lerEsquadriasOrcadas('t1')
    expect(r[0].orcamentoNumero).toBe('o1-PVC')
    expect(r[0].familia).toBe('PVC')
})

it('nada sai como confirmado', async () => {
    const r = await lerEsquadriasOrcadas('t1')
    expect(r.every((e) => e.confirmada === false)).toBe(true)
})

it('toda consulta leva o tenant; o orçamento apagado e o item removido não são pedidos', async () => {
    await lerEsquadriasOrcadas('t1')
    for (const c of consultas) expect(c.filtros).toContainEqual(['eq', 'tenant_id', 't1'])
    expect(consultas.find((c) => c.tabela === 'orcamentista_orcamento')?.filtros).toContainEqual(['is', 'deleted_at', null])
    expect(consultas.find((c) => c.tabela === 'orcamentista_orcamento_item')?.filtros).toContainEqual(['is', 'removido_em', null])
})

it('sem orçamento, não pergunta pelos itens', async () => {
    linhas.orcamentista_orcamento = []
    expect(await lerEsquadriasOrcadas('t1')).toEqual([])
    expect(consultas.map((c) => c.tabela)).toEqual(['orcamentista_orcamento'])
})
