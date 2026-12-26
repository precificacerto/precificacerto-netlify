/**
 * O PDF DA CATEGORIA NO POP-UP DOS PEDIDOS (dono do produto, 26/12/2026): "Clicando na coluna Perfil do cliente, abre o pop-up com a data, se foi
 * comprado ou não, e eu clico para informar. O relatório dos perfis eu acesso clicando num botão. O botão 'Imprimir' deve ser 'Acessar PDF', e é
 * o MESMO relatório gerado na produção dos pedidos dos componentes: relatório de perfis. É o mesmo arquivo."
 *
 * O ARQUIVO É O QUE JÁ EXISTE (medido em 26/12/2026): os Relatórios I.A. (Produção → Relatórios, `/atendimentos-ia/relatorios-ia`) geram, por
 * orçamento I.A., quatro PDFs no navegador, com `jsPDF` (`src/lib/atendimentos-ia/relatorios-em-pdf.ts`), a partir de uma rota de leitura:
 *  - Relatório de materiais — `GET /api/atendimentos-ia/orcamentos/<id>/relatorio-de-materiais` → `pdfDoRelatorioDeMateriais`: TODAS as
 *    categorias do orçamento, uma seção por categoria (Perfil, Persianas, Reforço, Ferragens, Acessórios, Vidro, Vedação, Porta, Marco…);
 *  - Relatório de corte — `…/relatorio-de-corte` → `pdfDoRelatorioDeCorte`: as peças de PERFIL a cortar e o plano de barras;
 *  - Barras do pedido e Orientativo de montagem (não são de uma categoria).
 * A folha é o componente `RelatorioEmFolha` (a leitura + `FolhaA4`, o visor do PDF com baixar e imprimir). O pop-up usa ESSE componente, com o
 * id do orçamento: nenhuma segunda montagem (`copia-divergente`).
 *
 * VÁRIOS ORÇAMENTOS: o gerador aceita o AGRUPADO (`GET /api/atendimentos-ia/relatorios-agrupados?aba=…&ids=a,b`, pedido 0111), mas SÓ da mesma
 * família e com dois ou mais: família diferente ou sem família é 400 nomeado. Por isso o agrupado aparece por família, quando ela tem duas ou
 * mais precificações na coluna; o "Consolidado para compra" da tela (que soma entre famílias, só a coluna) continua sem PDF próprio.
 */
import { CATEGORIA_ADICIONAL } from './pedidos-de-compra'

export type TipoDoPdf = 'materiais' | 'corte'
/** O relatório que o botão abre: o tipo (a rota e a função do PDF), o nome e, quando o relatório não é só da categoria, a frase que diz qual foi usado. */
export type PdfDaCategoria = { tipo: TipoDoPdf; titulo: string; nota: string | null }
export const TITULO_DO_PDF: Record<TipoDoPdf, string> = { materiais: 'Relatório de materiais', corte: 'Relatório de corte' }
export const ROTULO_DO_BOTAO_DO_PDF = 'Acessar PDF'
export const FRASE_DO_PDF_NO_EXEMPLO = 'PDF disponível nos dados reais'
export const RECUSA_DO_PDF_DO_ADICIONAL = 'O Adicional é escrito à mão no pedido, fora das precificações: não há relatório em PDF dele.'
export const fraseDoRelatorioDeMateriais = (rotulo: string) =>
    `Não há relatório só de ${rotulo}: o PDF é o relatório de materiais da precificação, com ${rotulo} na seção dele.`

/**
 * A categoria → o relatório que já existe. Perfil tem o seu (o de corte: as peças de perfil e as barras); as outras com material de precificação
 * abrem o de materiais, que separa por categoria, e a frase diz isso; o Adicional não vem de precificação e é recusado, nomeado.
 */
export function pdfDaCategoria(categoria: string, rotulo: string): PdfDaCategoria | { recusa: string } {
    if (categoria === CATEGORIA_ADICIONAL) return { recusa: RECUSA_DO_PDF_DO_ADICIONAL }
    if (categoria === 'PERFIL') return { tipo: 'corte', titulo: TITULO_DO_PDF.corte, nota: null }
    return { tipo: 'materiais', titulo: TITULO_DO_PDF.materiais, nota: fraseDoRelatorioDeMateriais(rotulo) }
}

export type PrecificacaoDoPdf = { orcamentoId: string; origem: string; numero: string; cliente: string | null; familia: string | null }
/** Um botão: o de UMA precificação, ou o AGRUPADO de uma família (os ids na ordem do número). */
export type BotaoDoPdf =
    | { chave: string; rotulo: string; orcamentoId: string; numero: string; cliente: string; agrupado: null }
    | { chave: string; rotulo: string; orcamentoId: string; numero: ''; cliente: ''; agrupado: { ids: string[] } }

/**
 * Os botões: UM por precificação ("IA-901 · PVC Wolff — Relatório de corte (PDF)"), na ordem do número; e, para cada família com duas ou mais
 * precificações, o agrupado dela ("Agrupado · PVC Wolff (IA-901 + IA-903) — …"), que o gerador aceita. A precificação sem família não agrupa.
 */
export function botoesDoPdf(pdf: PdfDaCategoria, precificacoes: readonly PrecificacaoDoPdf[], rotuloDaFamilia: ReadonlyMap<string, string>, clienteDaObra: string | null): BotaoDoPdf[] {
    const familia = (f: string | null) => (f ? rotuloDaFamilia.get(f) ?? f : 'sem família')
    const individuais: BotaoDoPdf[] = precificacoes.map((p) => ({
        chave: p.orcamentoId, rotulo: `${p.origem} · ${familia(p.familia)} — ${pdf.titulo} (PDF)`,
        orcamentoId: p.orcamentoId, numero: p.numero, cliente: p.cliente ?? clienteDaObra ?? '', agrupado: null as null,
    }))
    const porFamilia = new Map<string, PrecificacaoDoPdf[]>()
    for (const p of precificacoes) if (p.familia) porFamilia.set(p.familia, [...(porFamilia.get(p.familia) ?? []), p])
    const agrupados: BotaoDoPdf[] = [...porFamilia.entries()].filter(([, ps]) => ps.length >= 2).map(([f, ps]) => ({
        chave: `agrupado:${f}`, rotulo: `Agrupado · ${familia(f)} (${ps.map((p) => p.origem).join(' + ')}) — ${pdf.titulo} (PDF)`,
        orcamentoId: ps[0].orcamentoId, numero: '', cliente: '', agrupado: { ids: ps.map((p) => p.orcamentoId) },
    }))
    return [...individuais, ...agrupados]
}
