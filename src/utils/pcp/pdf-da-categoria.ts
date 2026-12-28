/**
 * O PDF DA CATEGORIA NO POP-UP DOS PEDIDOS (dono do produto, 26/12/2026): "O relatório dos perfis eu acesso clicando num botão. O botão
 * 'Imprimir' deve ser 'Acessar PDF', e é o MESMO relatório gerado na produção [...] É o mesmo arquivo." E, na correção do mesmo dia: "É o
 * relatório de COMPRA de perfil e o relatório de COMPRA de componentes: total de componentes daquele pedido da família do PVC, total de
 * componentes da família do alumínio, total de perfis de PVC. Fazendo o montante: esse pedido vai consumir tudo isso aqui."
 *
 * O ARQUIVO É O QUE JÁ EXISTE (medido em 26/12/2026): os Relatórios I.A. (Produção → Relatórios) geram, por orçamento I.A., quatro PDFs no
 * navegador, com `jsPDF` (`src/lib/atendimentos-ia/relatorios-em-pdf.ts`), a partir de uma rota de leitura:
 *  - BARRAS DO PEDIDO (`…/barras-do-pedido` → `pdfDasBarrasDoPedido`): por perfil + cor, quantas BARRAS comprar, o peso bruto e o líquido e o
 *    uso da barra, e cada barra com as frações e a sobra. É o relatório de COMPRA DE PERFIS: no agrupado, o plano é o do conjunto;
 *  - MATERIAIS (`…/relatorio-de-materiais` → `pdfDoRelatorioDeMateriais`): uma tabela por categoria (Perfil em metros, Persianas, Reforço,
 *    Ferragens, Acessórios, Vidro, Vedação, Porta, Marco…), com quantidade, custo e o total de cada uma e o geral. É o de COMPRA DE COMPONENTES —
 *    não há um "sem perfis": ele traz também a seção Perfil, em metros;
 *  - CORTE (as peças a cortar e o plano de barras, por código) e ORIENTATIVO DE MONTAGEM: são de produção, não de compra.
 * Não há relatório só de vidro: a coluna Vidro abre o de materiais, e a frase diz.
 *
 * O TOTAL DA FAMÍLIA é a rota agrupada que já existe (`/api/atendimentos-ia/relatorios-agrupados`, pedido 0111): só da mesma família e com dois
 * ou mais — com um id só ela recusa ("escolha 2 ou mais orçamentos"). Com UMA precificação da família, o botão abre o relatório individual dela,
 * que é o mesmo conteúdo. A precificação sem família não agrupa: tem o botão dela. Os botões por precificação ficam no recolhível.
 */
import { CATEGORIA_ADICIONAL } from './pedidos-de-compra'

export type TipoDoPdf = 'barras' | 'materiais'
/** O relatório que o botão abre: o tipo (a rota e a função do PDF), o nome da compra e a frase que diz qual PDF dos Relatórios I.A. é. */
export type PdfDaCategoria = { tipo: TipoDoPdf; titulo: string; nota: string }
/** 26/12/2026: o relatório abre NA TELA, com "Gerar PDF" dentro (o botão era "Acessar PDF"). */
export const ROTULO_DO_BOTAO_DO_PDF = 'Ver relatório'
export const ROTULO_POR_PRECIFICACAO = 'Por precificação'
export const FRASE_DO_PDF_NO_EXEMPLO = 'Relatório disponível nos dados reais'
export const RECUSA_DO_PDF_DO_ADICIONAL = 'O Adicional é escrito à mão no pedido, fora das precificações: não há relatório em PDF dele.'
export const NOTA_DA_COMPRA_DE_PERFIS = 'O relatório é o "Barras do pedido" dos Relatórios I.A.: as barras a comprar por perfil e cor, com o peso e o uso da barra.'
export const NOTA_DA_COMPRA_DE_VIDROS = 'Não há relatório só de vidro: é o relatório de materiais dos Relatórios I.A., com o Vidro na seção dele.'
export const notaDaCompraDeComponentes = (rotulo: string) =>
    `O relatório é o de materiais dos Relatórios I.A.: todas as categorias da família (os perfis também, em metros), com ${rotulo} na seção dele.`

/** A coluna → o relatório de compra que já existe. Perfil: as barras; Vidro: materiais, dizendo; as outras: materiais (componentes); Adicional: recusa. */
export function pdfDaCategoria(categoria: string, rotulo: string): PdfDaCategoria | { recusa: string } {
    if (categoria === CATEGORIA_ADICIONAL) return { recusa: RECUSA_DO_PDF_DO_ADICIONAL }
    if (categoria === 'PERFIL') return { tipo: 'barras', titulo: 'Compra de perfis', nota: NOTA_DA_COMPRA_DE_PERFIS }
    if (categoria === 'VIDRO') return { tipo: 'materiais', titulo: 'Compra de vidros', nota: NOTA_DA_COMPRA_DE_VIDROS }
    return { tipo: 'materiais', titulo: 'Compra de componentes', nota: notaDaCompraDeComponentes(rotulo) }
}

export type PrecificacaoDoPdf = { orcamentoId: string; origem: string; numero: string; cliente: string | null; familia: string | null }
/** Um botão: o relatório individual de UMA precificação, ou o AGRUPADO de uma família (os ids na ordem dada). */
export type BotaoDoPdf =
    | { chave: string; rotulo: string; orcamentoId: string; numero: string; cliente: string; agrupado: null }
    | { chave: string; rotulo: string; orcamentoId: string; numero: ''; cliente: ''; agrupado: { ids: string[] } }

const nomeDaFamilia = (f: string | null, rotulos: ReadonlyMap<string, string>) => (f ? rotulos.get(f) ?? f : 'sem família')
const individual = (p: PrecificacaoDoPdf, chave: string, rotulo: string, clienteDaObra: string | null): BotaoDoPdf =>
    ({ chave, rotulo, orcamentoId: p.orcamentoId, numero: p.numero, cliente: p.cliente ?? clienteDaObra ?? '', agrupado: null })

/**
 * Os botões POR FAMÍLIA, com o total do pedido ("PVC Wolff — Compra de perfis (total do pedido)"), na ordem em que a família aparece: com duas ou
 * mais precificações, o agrupado; com uma, o individual dela (o agrupado recusa um id só). A precificação sem família, uma a uma, pelo número.
 */
export function botoesPorFamilia(pdf: PdfDaCategoria, precificacoes: readonly PrecificacaoDoPdf[], rotulos: ReadonlyMap<string, string>, clienteDaObra: string | null): BotaoDoPdf[] {
    const porFamilia = new Map<string, PrecificacaoDoPdf[]>()
    for (const p of precificacoes) if (p.familia) porFamilia.set(p.familia, [...(porFamilia.get(p.familia) ?? []), p])
    const daFamilia: BotaoDoPdf[] = [...porFamilia.entries()].map(([f, ps]) => {
        const rotulo = `${nomeDaFamilia(f, rotulos)} — ${pdf.titulo} (total do pedido)`
        if (ps.length === 1) return individual(ps[0], `familia:${f}`, rotulo, clienteDaObra)
        return { chave: `familia:${f}`, rotulo, orcamentoId: ps[0].orcamentoId, numero: '', cliente: '', agrupado: { ids: ps.map((p) => p.orcamentoId) } }
    })
    const semFamilia = precificacoes.filter((p) => !p.familia).map((p) => individual(p, `familia:sem:${p.orcamentoId}`, `${p.origem} · sem família — ${pdf.titulo}`, clienteDaObra))
    return [...daFamilia, ...semFamilia]
}

/** Os botões POR PRECIFICAÇÃO (o recolhível): um por precificação, "IA-901 · PVC Wolff — Compra de perfis", o relatório individual dela. */
export function botoesPorPrecificacao(pdf: PdfDaCategoria, precificacoes: readonly PrecificacaoDoPdf[], rotulos: ReadonlyMap<string, string>, clienteDaObra: string | null): BotaoDoPdf[] {
    return precificacoes.map((p) => individual(p, `precificacao:${p.orcamentoId}`, `${p.origem} · ${nomeDaFamilia(p.familia, rotulos)} — ${pdf.titulo}`, clienteDaObra))
}
