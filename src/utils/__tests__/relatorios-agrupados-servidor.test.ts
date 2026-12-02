/**
 * 0111 — a LEITURA dos relatórios agrupados (servidor), contra um banco em memória: só leitura (nenhuma escrita), o isolamento por conta, a origem
 * em cada linha somada, o plano de barras sobre o CONJUNTO e o aviso nomeado do item sem cálculo.
 */
export {}
type Linha = Record<string, unknown>
const db: Record<string, Linha[]> = {}
const escritas: string[] = []
function consulta(tabela: string) {
    let linhas = [...(db[tabela] ?? [])]
    const q: Record<string, unknown> = {
        select: () => q,
        eq: (c: string, v: unknown) => { linhas = linhas.filter((l) => l[c] === v); return q },
        in: (c: string, vs: unknown[]) => { linhas = linhas.filter((l) => vs.includes(l[c])); return q },
        is: (c: string, v: unknown) => { linhas = linhas.filter((l) => (l[c] ?? null) === v); return q },
        order: () => q,
        maybeSingle: () => Promise.resolve({ data: linhas[0] ?? null, error: null }),
        then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: linhas, error: null }).then(ok),
    }
    for (const m of ['insert', 'update', 'delete', 'upsert']) q[m] = () => { escritas.push(`${m}:${tabela}`); return q }
    return q
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: (t: string) => consulta(t), rpc: (f: string) => { escritas.push(`rpc:${f}`); return Promise.resolve({ data: null, error: null }) } } }))
jest.mock('@/lib/atendimentos-ia/tabelas-da-conta', () => ({ derivarTabelasDaConta: async () => ({ tabelas: [{ tabelaId: 'tab', vale: true, familiaChave: 'PVC' }] }) }))
// a categoria vem da tabela de preço (outro portão): aqui, fixa
jest.mock('@/lib/atendimentos-ia/categoria-do-relatorio-servidor', () => ({
    ...jest.requireActual('@/lib/atendimentos-ia/categoria-do-relatorio-servidor'),
    classificacaoDoRelatorio: async () => ({ categoriasDoCodigo: new Map([['1023', ['PERFIL']], ['15409', ['FERRAGENS']]]), motivos: new Map(), ordem: ['PERFIL', 'FERRAGENS'], rotulos: new Map([['PERFIL', 'Perfil'], ['FERRAGENS', 'Ferragens']]) }),
}))
const orcs = [
    { id: 'o-1', numero_exibido: '30-PVC', cliente: 'Maria' },
    { id: 'o-2', numero_exibido: '38-PVC', cliente: 'Carlos' },
]
type Agr = import('@/lib/atendimentos-ia/relatorios-agrupados-servidor').CabecalhoDoAgrupado
const cab = (ids: string[]): Agr => ({ familia: 'PVC', familia_rotulo: 'PVC Wolf', orcamentos: orcs.filter((o) => ids.includes(o.id)) })
// eslint-disable-next-line @typescript-eslint/no-require-imports
const S = () => require('@/lib/atendimentos-ia/relatorios-agrupados-servidor') as typeof import('@/lib/atendimentos-ia/relatorios-agrupados-servidor')

const T = 'tenant-1'
beforeEach(() => {
    escritas.length = 0
    db.orcamentista_orcamento = [
        { id: 'o-1', tenant_id: T, deleted_at: null }, { id: 'o-2', tenant_id: T, deleted_at: null }, { id: 'o-x', tenant_id: 'tenant-2', deleted_at: null },
    ]
    db.orcamentista_orcamento_item = [
        { id: 'i-1', tenant_id: T, orcamento_id: 'o-1', ordem: 1, calculo_id: 'c-1', familia: 'PVC', removido_em: null, tipologia: 'DP-02', cor_perfil: 'Branco' },
        { id: 'i-2', tenant_id: T, orcamento_id: 'o-2', ordem: 1, calculo_id: 'c-2', familia: 'PVC', removido_em: null, tipologia: 'DP-02', cor_perfil: 'Branco' },
        { id: 'i-3', tenant_id: T, orcamento_id: 'o-2', ordem: 2, calculo_id: null, familia: 'PVC', removido_em: null, tipologia: 'DP-07', cor_perfil: 'Branco' },
        { id: 'i-x', tenant_id: 'tenant-2', orcamento_id: 'o-x', ordem: 1, calculo_id: 'c-x', familia: 'PVC', removido_em: null, tipologia: 'DP-02', cor_perfil: 'Branco' },
    ]
    const peca = (o: Linha) => ({ tenant_id: T, perfil: '1023/WOLFF', codigo: '1023', descricao: 'CLICK GUIA', corte: '90/90', posicao: 'Largura', comprimento_barra_mm: '6000', serra_mm: '5', ordem: 1, ...o })
    db.orcamentista_orcamento_item_peca = [
        peca({ orcamento_item_id: 'i-1', calculo_id: 'c-1', comprimento_mm: '2500', quantidade: '1' }),
        peca({ orcamento_item_id: 'i-2', calculo_id: 'c-2', comprimento_mm: '2500', quantidade: '1' }),
        peca({ orcamento_item_id: 'i-1', calculo_id: 'c-velho', comprimento_mm: '100', quantidade: '9' }),
        { ...peca({ orcamento_item_id: 'i-x', calculo_id: 'c-x', comprimento_mm: '2500', quantidade: '5' }), tenant_id: 'tenant-2' },
    ]
    const mt = (o: Linha) => ({ tenant_id: T, codigo: '1023', codigo_na_tabela: '1023', descricao: 'CLICK', unidade_compra: 'MT', caminho: 'perfil', ...o })
    db.orcamentista_orcamento_item_material = [
        mt({ orcamento_item_id: 'i-1', calculo_id: 'c-1', consumo_item: '2.5', custo_bruto_material: '10', custo_liquido_material: '8' }),
        mt({ orcamento_item_id: 'i-2', calculo_id: 'c-2', consumo_item: '1.5', custo_bruto_material: '6', custo_liquido_material: '4.8' }),
        mt({ orcamento_item_id: 'i-2', calculo_id: 'c-velho', consumo_item: '99', custo_bruto_material: '999', custo_liquido_material: '999' }),
        mt({ orcamento_item_id: 'i-1', calculo_id: 'c-1', codigo: '15409', codigo_na_tabela: '15409', descricao: 'LIMITADOR', unidade_compra: 'UN', caminho: 'insumo', consumo_item: '2', custo_bruto_material: '58', custo_liquido_material: '46' }),
        { ...mt({ orcamento_item_id: 'i-x', calculo_id: 'c-x', consumo_item: '500', custo_bruto_material: '9999', custo_liquido_material: '9999' }), tenant_id: 'tenant-2' },
    ]
    db.orcamentista_tabela_item = [{ tabela_id: 'tab', codigo: '1023', peso: 0.1, medida_barra_m: 6 }]
})

describe('os relatórios agrupados, lidos do banco', () => {
    it('MATERIAIS: a soma do código nos dois orçamentos, o cálculo VIGENTE de cada item, a origem de cada orçamento e o aviso do item sem cálculo', async () => {
        const r = await S().lerMateriaisAgrupados(T, cab(['o-1', 'o-2']))
        const perfil = r.categorias.find((c) => c.chave === 'PERFIL')!.materiais[0]
        expect([perfil.codigo, perfil.quantidade, perfil.custo_bruto, perfil.custo_liquido, perfil.origem]).toEqual(['1023', 4, 16, 12.8, '30-PVC / Maria; 38-PVC / Carlos'])
        expect(r.categorias.find((c) => c.chave === 'FERRAGENS')!.materiais[0].origem).toBe('30-PVC / Maria')
        expect(r.totalGeral.custo_bruto).toBe(74)
        expect(r.avisos).toEqual(['Orçamento 38-PVC / Carlos: o item 2 não tem cálculo: os materiais não estão neste relatório.'])
        expect(escritas).toEqual([])
    })
    it('BARRAS: as peças dos dois orçamentos no MESMO plano (uma barra de 6.000 mm leva as duas de 2.500), cada fração com o orçamento de origem', async () => {
        const r = await S().lerBarrasAgrupadas(T, cab(['o-1', 'o-2']))
        if ('semMigracao' in r) throw new Error('sem migração')
        expect(r.total.n_barras).toBe(1)
        expect(r.perfis[0].barras[0].fracoes.map((f) => f.origem)).toEqual(['30-PVC / Maria', '38-PVC / Carlos'])
        expect(r.avisos).toEqual(['Orçamento 38-PVC / Carlos: o item 2 não tem cálculo: as peças não estão neste relatório.'])
        // o mesmo orçamento sozinho gasta uma barra por orçamento: separados, 2 barras
        const a = await S().lerBarrasAgrupadas(T, cab(['o-1']))
        const b = await S().lerBarrasAgrupadas(T, cab(['o-2']))
        if ('semMigracao' in a || 'semMigracao' in b) throw new Error('sem migração')
        expect(a.total.n_barras + b.total.n_barras).toBe(2)
        expect(escritas).toEqual([])
    })
    it('CORTE: a linha de mesma medida soma e leva as duas origens', async () => {
        const r = await S().lerCorteAgrupado(T, cab(['o-1', 'o-2']))
        if ('semMigracao' in r) throw new Error('sem migração')
        const linhas = r.categorias[0].codigos[0].linhas
        expect(linhas.map((l) => [l.comprimento_mm, l.quantidade, l.origem])).toEqual([[2500, 2, '30-PVC / Maria; 38-PVC / Carlos']])
        expect(escritas).toEqual([])
    })
    it('o aviso concorda no plural: "os itens 2, 3 não têm cálculo"', async () => {
        db.orcamentista_orcamento_item.push({ id: 'i-4', tenant_id: T, orcamento_id: 'o-2', ordem: 3, calculo_id: null, familia: 'PVC', removido_em: null, tipologia: 'DP-09', cor_perfil: 'Branco' })
        const r = await S().lerMateriaisAgrupados(T, cab(['o-1', 'o-2']))
        expect(r.avisos).toEqual(['Orçamento 38-PVC / Carlos: os itens 2, 3 não têm cálculo: os materiais não estão neste relatório.'])
    })
    it('ISOLAMENTO: o orçamento de outra conta é "não encontrado" e nenhuma peça ou material dela entra', async () => {
        await expect(S().lerBarrasAgrupadas(T, { ...cab(['o-1']), orcamentos: [orcs[0], { id: 'o-x', numero_exibido: '1-X', cliente: 'Outra' }] })).rejects.toThrow(/não encontrado/i)
        const r = await S().lerMateriaisAgrupados(T, cab(['o-1', 'o-2']))
        expect(r.categorias.flatMap((c) => c.materiais).every((m) => m.quantidade < 100)).toBe(true)
    })
})
