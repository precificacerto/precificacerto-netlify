/** @jest-environment node */
/**
 * 0111 (02/12/2026) — o RELATÓRIO AGRUPADO POR FAMÍLIA: vários orçamentos da MESMA família num relatório de compra e produção. A soma de cada
 * perfil e ferragem é a soma dos individuais; as barras do pedido são calculadas sobre o CONJUNTO; a família é única; nada gravado muda.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
const listar = jest.fn()
jest.mock('@/lib/atendimentos-ia/orcamentos-ia', () => ({
    ...jest.requireActual('@/lib/atendimentos-ia/orcamentos-ia'),
    listarOrcamentos: (...a: unknown[]) => listar(...a),
}))
import { montarRelatorioDeMateriais, type MaterialGravado } from '@/lib/atendimentos-ia/relatorio-de-materiais'
import { montarRelatorioDeCorte, type PecaDoCorte } from '@/lib/atendimentos-ia/relatorio-de-corte'
import { montarBarrasDoPedido, type PecaDoPedido } from '@/lib/atendimentos-ia/barras-do-pedido'
import {
    cabecalhoDoAgrupado, fraseDaFamiliaDiferente, FRASE_POUCOS_ORCAMENTOS, FRASE_SEM_FAMILIA, origemDe,
} from '@/lib/atendimentos-ia/relatorios-agrupados-servidor'
import {
    COLUNAS_DE_MATERIAL_AGRUPADO, NOTA_DAS_BARRAS_AGRUPADAS, NOTA_DO_AGRUPADO, fracaoNoRelatorio, linhaDoAgrupado, nomeDoRelatorioAgrupado, origemDoOrcamento,
    pdfDasBarrasDoPedido, pdfDoRelatorioDeCorte, pdfDoRelatorioDeMateriais, pdfDoOrientativoDeMontagem,
} from '@/lib/atendimentos-ia/relatorios-em-pdf'

const WIN_ANSI: Record<string, string> = { '\x97': '—', '\x95': '•', '\xb7': '·' }
const textoDoPdf = (pdf: Uint8Array) => [...Buffer.from(pdf).toString('latin1').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)]
    .map((m) => m[1].replace(/\\([()\\])/g, '$1').replace(/[\x97\x95]/g, (c) => WIN_ANSI[c] ?? c))

const A = { id: 'a', numero_exibido: '30-PVC', cliente: 'Maria' }
const B = { id: 'b', numero_exibido: '38-PVC', cliente: 'Carlos' }
const mat = (codigo: string, consumo: number, bruto: number, origem?: string, caminho = 'perfil'): MaterialGravado => ({
    codigo: `${codigo}/WOLFF`, codigo_na_tabela: codigo, descricao: `PERFIL ${codigo}`, unidade_compra: 'MT', consumo_item: consumo, caminho,
    custo_bruto_material: bruto, custo_liquido_material: bruto * 0.8, ...(origem ? { origem } : {}),
})
const semOrigem = (m: MaterialGravado): MaterialGravado => { const c = { ...m }; delete c.origem; return c }
const DO_A = [mat('9681', 10, 100, origemDe(A)), mat('8427', 4, 40, origemDe(A)), mat('7001', 2, 20, origemDe(A), 'insumo')]
const DO_B = [mat('9681', 6.5, 65, origemDe(B)), mat('8427', 1, 10, origemDe(B)), mat('7002', 3, 30, origemDe(B), 'insumo')]
const CATEGORIAS = new Map([['9681', ['PERFIL']], ['8427', ['REFORCO']], ['7001', ['FERRAGENS']], ['7002', ['FERRAGENS']]])
const ROTULOS = new Map([['PERFIL', 'Perfil'], ['REFORCO', 'Reforço'], ['FERRAGENS', 'Ferragens']])
const montar = (m: readonly MaterialGravado[]) => montarRelatorioDeMateriais(m, CATEGORIAS, new Map(), ['PERFIL', 'REFORCO', 'FERRAGENS'], ROTULOS)
const porCodigo = (r: ReturnType<typeof montar>) => new Map(r.categorias.flatMap((c) => c.materiais.map((x): [string, typeof x] => [x.codigo, x])))

describe('D — a soma de cada perfil e ferragem do agrupado é a soma dos individuais', () => {
    const [a, b, junto] = [montar(DO_A), montar(DO_B), montar([...DO_A, ...DO_B])]
    it('quantidade e custo de cada código: agrupado = individual A + individual B (e só A ou só B, quando só um tem)', () => {
        const [pa, pb, pj] = [porCodigo(a), porCodigo(b), porCodigo(junto)]
        expect([...pj.keys()].sort()).toEqual(['7001', '7002', '8427', '9681'])
        for (const [codigo, m] of pj) {
            expect([codigo, m.quantidade]).toEqual([codigo, (pa.get(codigo)?.quantidade ?? 0) + (pb.get(codigo)?.quantidade ?? 0)])
            expect([codigo, m.custo_bruto]).toEqual([codigo, (pa.get(codigo)?.custo_bruto ?? 0) + (pb.get(codigo)?.custo_bruto ?? 0)])
            expect([codigo, m.custo_liquido]).toEqual([codigo, (pa.get(codigo)?.custo_liquido ?? 0) + (pb.get(codigo)?.custo_liquido ?? 0)])
        }
        expect(pj.get('9681')?.quantidade).toBe(16.5)
    })
    it('o total geral é a soma dos totais gerais dos individuais — o custo gravado não muda', () => {
        expect(junto.totalGeral.custo_bruto).toBe((a.totalGeral.custo_bruto as number) + (b.totalGeral.custo_bruto as number))
    })
    it('a ORIGEM de cada linha somada: os dois orçamentos no que os dois têm, só o dono no que é de um', () => {
        const p = porCodigo(junto)
        expect(p.get('9681')?.origem).toBe('30-PVC / Maria; 38-PVC / Carlos')
        expect(p.get('7001')?.origem).toBe('30-PVC / Maria')
        expect(p.get('7002')?.origem).toBe('38-PVC / Carlos')
    })
    it('sem origem (o relatório de UM orçamento), a linha não ganha o campo: nada muda no individual', () => {
        const sem = montar(DO_A.map(semOrigem))
        expect(sem.categorias.flatMap((c) => c.materiais).every((m) => !('origem' in m))).toBe(true)
    })
})

describe('o CORTE agrupado: as linhas iguais somam, com a origem', () => {
    const peca = (comprimento: number, quantidade: number, origem?: string): PecaDoCorte => ({
        perfil: 'SF66/WOLFF', codigo: '9681', descricao: 'MARCO', comprimento_mm: comprimento, quantidade_por_esquadria: 1, quantidade,
        corte: '45S/45S', posicao: 'Largura', comprimento_barra_mm: 6000, serra_mm: 5, cor: 'BRANCO', ...(origem ? { origem } : {}),
    })
    it('a mesma medida nos dois orçamentos vira uma linha com a soma e as duas origens; medida de um só leva a origem dele', () => {
        const r = montarRelatorioDeCorte([peca(1000, 4, origemDe(A)), peca(2000, 2, origemDe(A)), peca(1000, 6, origemDe(B))], new Map([['9681', ['PERFIL']]]), ['PERFIL'], new Map([['PERFIL', 'Perfil']]))
        const linhas = r.categorias[0].codigos[0].linhas
        expect(linhas.map((l) => [l.comprimento_mm, l.quantidade, l.origem])).toEqual([[2000, 2, '30-PVC / Maria'], [1000, 10, '30-PVC / Maria; 38-PVC / Carlos']])
    })
})

describe('4 — as BARRAS DO PEDIDO agrupado: o aproveitamento é do CONJUNTO (o ganho do pedido grande)', () => {
    const p = (comprimento: number, quantidade: number, origem: string): PecaDoPedido => ({
        codigo: '9681', perfil: 'SF66/WOLFF', descricao: 'MARCO', comprimento_mm: comprimento, quantidade, corte: '90/90', posicao: 'Largura',
        comprimento_barra_mm: 6000, serra_mm: 5, item: 1, tipologia: 'DP-02', cor: 'BRANCO', origem,
    })
    it('juntos usam MENOS barras que a soma dos orçamentos separados, no mesmo perfil e cor', () => {
        const grande = montarBarrasDoPedido([p(2500, 1, origemDe(A)), p(2500, 1, origemDe(B))], new Map())
        const separados = montarBarrasDoPedido([p(2500, 1, origemDe(A))], new Map()).total.n_barras + montarBarrasDoPedido([p(2500, 1, origemDe(B))], new Map()).total.n_barras
        expect([separados, grande.total.n_barras]).toEqual([2, 1])
        expect((grande.perfis[0].aproveitamento_pct)).toBeGreaterThan(montarBarrasDoPedido([p(2500, 1, origemDe(A))], new Map()).perfis[0].aproveitamento_pct)
    })
    it('a fração diz de que orçamento veio o pedaço, e o plano é o mesmo para a mesma entrada', () => {
        const entrada = [p(2500, 1, origemDe(A)), p(2500, 1, origemDe(B))]
        const r = montarBarrasDoPedido(entrada, new Map())
        expect(r.perfis[0].barras[0].fracoes.map(fracaoNoRelatorio)).toEqual(['2.500 mm 90/90 (Orç. 30-PVC / Maria, Item 1 DP-02)', '2.500 mm 90/90 (Orç. 38-PVC / Carlos, Item 1 DP-02)'])
        expect(montarBarrasDoPedido(entrada, new Map())).toEqual(montarBarrasDoPedido(entrada, new Map()))
    })
    it('cores diferentes nunca dividem barra, nem entre orçamentos (perfil + cor)', () => {
        const r = montarBarrasDoPedido([{ ...p(1000, 1, origemDe(A)), cor: 'BRANCO' }, { ...p(1000, 1, origemDe(B)), cor: 'PRETO' }], new Map())
        expect(r.perfis.map((x) => [x.cor, x.n_barras])).toEqual([['BRANCO', 1], ['PRETO', 1]])
    })
})

describe('6 — o cabeçalho e o PDF agrupado', () => {
    const agrupado = { familia: 'PVC Wolf', orcamentos: [{ numero: '30-PVC', cliente: 'Maria' }, { numero: '38-PVC', cliente: 'Carlos' }] }
    const cab = { numero: '', cliente: '', geradoEm: new Date('2026-12-02T15:30:00Z'), agrupado }
    it('"Pedido agrupado — <família> — <n> orçamentos: nº/cliente, nº/cliente…" + a data', () => {
        expect(linhaDoAgrupado(agrupado)).toBe('Pedido agrupado — PVC Wolf — 2 orçamentos: 30-PVC/Maria, 38-PVC/Carlos')
        const t = textoDoPdf(pdfDoRelatorioDeMateriais({ ...montar([...DO_A, ...DO_B]), itensSemCalculo: [] }, cab)).join(' ')
        expect(t).toContain('Pedido agrupado — PVC Wolf — 2 orçamentos: 30-PVC/Maria, 38-PVC/Carlos')
        expect(t).toContain('Gerado em 02/12/2026')
        expect(t).not.toContain('Orçamento  —')
        expect(origemDoOrcamento({ numero: '30-PVC', cliente: 'Maria' })).toBe('30-PVC / Maria')
    })
    it('materiais: a coluna Origem em cada linha somada, e a nota de que é relatório de compra e produção, sem preço', () => {
        const t = textoDoPdf(pdfDoRelatorioDeMateriais({ ...montar([...DO_A, ...DO_B]), itensSemCalculo: [] }, cab)).join(' ')
        expect(COLUNAS_DE_MATERIAL_AGRUPADO.at(-1)?.titulo).toBe('Origem (nº / cliente)')
        expect(COLUNAS_DE_MATERIAL_AGRUPADO.reduce((s, c) => s + c.w, 0)).toBe(186)
        expect(t).toContain('Origem (nº / cliente)')
        expect(t).toContain('30-PVC / Maria; 38-PVC / Carlos')
        expect(t).toContain('Não altera custo, preço nem nada gravado nos orçamentos')
        expect(NOTA_DO_AGRUPADO).toMatch(/compra e produção/)
    })
    it('o individual não ganha a coluna nem a nota', () => {
        const t = textoDoPdf(pdfDoRelatorioDeMateriais({ ...montar(DO_A.map(semOrigem)), itensSemCalculo: [] }, { numero: 8, cliente: 'Cristiano', geradoEm: new Date('2026-12-02T15:30:00Z') })).join(' ')
        expect(t).not.toContain('Origem'); expect(t).not.toContain('compra e produção'); expect(t).toContain('Orçamento 8 — Cristiano')
    })
    it('corte, barras e orientativo levam o cabeçalho agrupado; as barras dizem que o plano é do conjunto; o aviso do item sem cálculo nomeia o orçamento', () => {
        const peca = (origem: string): PecaDoCorte => ({ perfil: 'SF66', codigo: '9681', descricao: 'MARCO', comprimento_mm: 1000, quantidade_por_esquadria: 1, quantidade: 2, corte: '90/90', posicao: 'Largura', comprimento_barra_mm: 6000, serra_mm: 5, cor: 'BRANCO', origem })
        const corte = montarRelatorioDeCorte([peca(origemDe(A)), peca(origemDe(B))], new Map([['9681', ['PERFIL']]]), ['PERFIL'], new Map([['PERFIL', 'Perfil']]))
        const tc = textoDoPdf(pdfDoRelatorioDeCorte({ ...corte, itensSemCalculo: [], itensSemPecas: [], avisos: ['Orçamento 38-PVC / Carlos: o item 2 não tem cálculo: as peças não estão neste relatório.'] }, cab)).join(' ')
        expect(tc).toContain('Pedido agrupado — PVC Wolf'); expect(tc).toContain('30-PVC / Maria; 38-PVC / Carlos'); expect(tc).toContain('Orçamento 38-PVC / Carlos: o item 2 não tem cálculo')
        const barras = montarBarrasDoPedido([{ codigo: '9681', perfil: 'SF66', descricao: null, comprimento_mm: 2500, quantidade: 1, corte: '90/90', posicao: null, comprimento_barra_mm: 6000, serra_mm: 5, item: 1, tipologia: 'DP-02', cor: 'BRANCO', origem: origemDe(A) }], new Map())
        const tb = textoDoPdf(pdfDasBarrasDoPedido({ ...barras, itensSemCalculo: [], itensSemPecas: [] }, cab)).join(' ')
        expect(tb).toContain('Pedido agrupado — PVC Wolf'); expect(tb).toContain('os cortes de todos os orçamentos no mesmo plano, por perfil + cor'); expect(NOTA_DAS_BARRAS_AGRUPADAS).toMatch(/conjunto/)
        const to = textoDoPdf(pdfDoOrientativoDeMontagem({ esquadrias: [], itensSemCalculo: [], avisosDoRodape: [], avisosDoAgrupado: [] }, cab)).join(' ')
        expect(to).toContain('Pedido agrupado — PVC Wolf')
    })
    it('o nome do arquivo agrupado', () => {
        expect(nomeDoRelatorioAgrupado('materiais', agrupado)).toBe('Relatorio_de_materiais_agrupado_PVC_Wolf_2_orcamentos.pdf')
    })
})

describe('2 — FAMÍLIA ÚNICA no servidor: nunca se mistura', () => {
    const o = (id: string, numero: number, familia: string | null, rotulo: string | null, nome = id) => ({ id, numero, numero_exibido: `${numero}-${familia ?? 'X'}`, familia, familia_rotulo: rotulo, nome })
    beforeEach(() => listar.mockResolvedValue([o('p1', 1, 'PVC', 'PVC Wolf', 'Maria'), o('p2', 2, 'PVC', 'PVC Wolf', 'Carlos'), o('a1', 3, 'ALUMINIO', 'Alumínio VEZA', 'Flávia'), o('s1', 4, null, null)]))
    const erro = async (ids: string[]) => { try { await cabecalhoDoAgrupado('t', ids); return null } catch (e) { return (e as { erros?: string[] }).erros ?? [(e as Error).message] } }
    it('dois PVC agrupam, na ordem do número, com a família e o cliente de cada um', async () => {
        const c = await cabecalhoDoAgrupado('t', ['p2', 'p1'])
        expect([c.familia, c.familia_rotulo, c.orcamentos.map((x) => `${x.numero_exibido}/${x.cliente}`)]).toEqual(['PVC', 'PVC Wolf', ['1-PVC/Maria', '2-PVC/Carlos']])
    })
    it('um ALUMÍNIO junto com PVC é recusado com a frase, nomeando a família dele', async () => {
        expect(await erro(['p1', 'a1'])).toEqual(['agrupamento é por família: este orçamento é Alumínio VEZA'])
        expect(await erro(['a1', 'p1'])).toEqual(['agrupamento é por família: este orçamento é PVC Wolf'])
        expect(fraseDaFamiliaDiferente('X')).toBe('agrupamento é por família: este orçamento é X')
    })
    it('sem família, menos de dois e repetido são recusados; orçamento de outra conta (fora da lista) é "não encontrado"', async () => {
        expect(await erro(['p1', 's1'])).toEqual([FRASE_SEM_FAMILIA])
        expect(await erro(['p1'])).toEqual([FRASE_POUCOS_ORCAMENTOS])
        expect(await erro(['p1', 'p1'])).toEqual(['o mesmo orçamento foi escolhido duas vezes'])
        expect((await erro(['p1', 'outra-conta']))?.[0]).toMatch(/não encontrado/i)
        expect(listar).toHaveBeenCalledWith('t')
    })
})
