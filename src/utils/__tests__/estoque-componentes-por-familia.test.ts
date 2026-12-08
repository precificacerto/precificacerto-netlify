/**
 * Estoque › Componentes (dono do produto, 03/12/2026): todas as categorias do catálogo aparecem, também as vazias; dentro de uma
 * categoria com mais de uma família, uma aba por família, e o item "qualquer linha" em todas; os não creditáveis somam só o informado.
 */
const linhas: Record<string, Array<Record<string, unknown>>> = {}
function consulta(tabela: string) {
    const q: Record<string, unknown> = {}
    const fim = () => Promise.resolve({ data: linhas[tabela] ?? [], error: null })
    Object.assign(q, { select: () => q, eq: () => q, in: () => q, is: () => q, order: () => q, range: fim, then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => fim().then(ok, ko) })
    return q
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: (t: string) => consulta(t) } }))
jest.mock('@/lib/atendimentos-ia/tabelas-da-conta', () => ({
    derivarTabelasDaConta: async () => ({
        tabelas: [
            { tabelaId: 'tp', fornecedorId: 'f1', fornecedor: 'Wolf', familia: 'PVC', categoria: 'PERFIL', arquivo_nome: 'p.xlsx', vale: true },
            { tabelaId: 'ta', fornecedorId: 'f2', fornecedor: 'VEZA', familia: 'ALUMINIO', categoria: 'PERFIL', arquivo_nome: 'a.xlsx', vale: true },
            { tabelaId: 'tx', fornecedorId: 'f2', fornecedor: 'VEZA', familia: 'ALUMINIO', categoria: 'PERFIL', arquivo_nome: 'x.xlsx', vale: false },
        ],
    }),
}))
import { lerMateriaisDaConta } from '@/lib/atendimentos-ia/estoque-da-conta'
import { familiasDaCategoria, itensDaFamilia, naoCreditaveisPct } from '@/page-parts/estoque/catalogo-da-conta.component'

beforeEach(() => {
    linhas.orcamentista_categoria_catalogo = [
        { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6 }, { chave: 'PERFIL', rotulo: 'Perfil', ordem: 1 }, { chave: 'MARCO', rotulo: 'Marco', ordem: 10 },
    ]
    linhas.orcamentista_familia_catalogo = [{ chave: 'ALUMINIO', rotulo: 'Alumínio', ordem: 2 }, { chave: 'PVC', rotulo: 'PVC', ordem: 1 }]
    linhas.orcamentista_tabela_item = [
        { id: 'i1', tabela_id: 'tp', codigo: '1318/WOLFF', referencia_perfil: '1318/WOLFF' },
        { id: 'i2', tabela_id: 'ta', codigo: '25-001', referencia_perfil: '25-001' },
    ]
})

describe('lerMateriaisDaConta — as categorias e as famílias', () => {
    it('toda categoria do catálogo vem, na ordem dele, com zero quando a conta não tem item', async () => {
        const r = await lerMateriaisDaConta('t1')
        expect(r.categorias).toEqual([
            { chave: 'PERFIL', rotulo: 'Perfil', itens: 2 },
            { chave: 'VIDRO', rotulo: 'Vidro', itens: 0 },
            { chave: 'MARCO', rotulo: 'Marco', itens: 0 },
        ])
    })
    it('as famílias vêm com o rótulo, na ordem do catálogo', async () => {
        expect((await lerMateriaisDaConta('t1')).familias).toEqual([{ chave: 'PVC', rotulo: 'PVC' }, { chave: 'ALUMINIO', rotulo: 'Alumínio' }])
    })
    it('a tabela que não vale fica fora e é contada', async () => {
        expect((await lerMateriaisDaConta('t1')).tabelasForaDeUso).toBe(1)
    })
})

describe('as abas por família dentro da categoria', () => {
    const it2 = (familia: string | null, id: string) => ({ id, familia })
    it('mais de uma família: uma aba por família', () => {
        expect(familiasDaCategoria([it2('PVC', 'a'), it2('ALUMINIO', 'b'), it2('PVC', 'c')])).toEqual(['PVC', 'ALUMINIO'])
    })
    it('uma família só, ou nenhuma: sem divisão', () => {
        expect(familiasDaCategoria([it2('PVC', 'a'), it2(null, 'b')])).toBeNull()
        expect(familiasDaCategoria([it2(null, 'a')])).toBeNull()
    })
    it('o item "qualquer linha" aparece em todas as famílias; o de outra família, não', () => {
        const itens = [it2('PVC', 'a'), it2('ALUMINIO', 'b'), it2(null, 'c')]
        expect(itensDaFamilia(itens, 'PVC').map((i) => i.id)).toEqual(['a', 'c'])
        expect(itensDaFamilia(itens, 'ALUMINIO').map((i) => i.id)).toEqual(['b', 'c'])
    })
})

describe('naoCreditaveisPct', () => {
    it('soma só os informados', () => {
        expect(naoCreditaveisPct({ ncIpiPct: 6.5, ncIcmsStPct: null, ncDifalPct: 4.25 })).toBe(10.75)
    })
    it('o ICMS-ST também entra', () => {
        expect(naoCreditaveisPct({ ncIpiPct: null, ncIcmsStPct: 3.5, ncDifalPct: null })).toBe(3.5)
    })
    it('zero informado é zero; nada informado é nulo', () => {
        expect(naoCreditaveisPct({ ncIpiPct: 0, ncIcmsStPct: null, ncDifalPct: null })).toBe(0)
        expect(naoCreditaveisPct({ ncIpiPct: null, ncIcmsStPct: null, ncDifalPct: null })).toBeNull()
    })
})
