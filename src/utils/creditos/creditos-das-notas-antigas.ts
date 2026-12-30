/**
 * OS CRÉDITOS DAS NOTAS ANTIGAS na tela "Créditos de impostos" (dono do produto, 28/12/2026). Puro.
 *
 * Formulação do dono do produto, resumida: "permanece o que foi identificado já como crédito das notas antigas", porque isso faz diferença na
 * DRE e na precificação — o custo líquido, o crédito recuperável e o não recuperável compõem o custo de aquisição de componentes e perfis; senão
 * uma coisa destoa da outra.
 *
 * >>> A FONTE É A MESMA DA DRE <<< (`copia-divergente.md`) A DRE (`processYearEntries`, `dre-ano-entradas.ts`) lê o crédito das compras nas
 * colunas `valor_*` da própria conta a pagar (`cash_entries`), gravadas pelo bloco fiscal antigo do formulário da despesa junto com a nota de
 * compra (`purchase_invoices`). Medido em produção, 28/12/2026: as 327 notas antigas são LEGADO e todas CUSTO_PRODUTOS, e o mês do `credit_date`
 * da nota é o mês do vencimento das parcelas dela em todas as 327 ligadas. Por isso aqui se lê o que a DRE lê, com o mesmo filtro e as mesmas
 * funções:
 *  - a conta ATIVA (`is_active === true`), do grupo CUSTO_PRODUTOS, com o detalhamento de tributos (`temBreakdownDeCompra`);
 *  - só os tributos que o regime credita (`tributosCreditaveisDoRegime`: nenhum no Simples e no MEI; CBS e IBS no Híbrido; os seis no Presumido e
 *    no Real);
 *  - PAGA = apropriada no mês do VENCIMENTO (a DRE soma a despesa paga no mês do vencimento); NÃO PAGA = a apropriar (a DRE ainda não a conta);
 *  - o valor zero não vira linha (nada a creditar), e o valor é o gravado, sem recálculo (fato histórico: `fato-vs-referencia.md`).
 * O CBS e o IBS de vencimento de 01/01/2026 a 28/02/2027 são marcados em teste, como no livro novo (`teste-da-reforma.ts`; até 30/12/2026, só
 * os de 2026): ficam fora do saldo, e aparecem à parte. E ficam fora da DRE, do Hub e da Análise Financeira (dono do produto, 30/12/2026:
 * "Tirar da DRE e Hub"; `semCbsIbsEmTeste`, pela mesma data, o vencimento). Por mês × tributo, então, o apropriado = o que a DRE chama de
 * "(−) Créditos recuperáveis sobre compras" (o teste confere contra `processYearEntries`). Até 30/12/2026 era apropriado + ano de teste.
 *
 * Nada do passado é alterado nem regravado: as linhas são DERIVADAS a cada leitura, somente leitura, marcadas "nota antiga". E não há
 * duplicidade com o livro novo: a conta com nota de compra antiga ou com crédito no bloco antigo é recusada pela função
 * `credito_registrar_documento` (migração 20261228000003).
 */
import { temBreakdownDeCompra, tributosCreditaveisDoRegime, type RegimeDoBloco, type TributosDaCompra } from '@/utils/custo-produtos-no-dre'
import type { LinhaComOrigem } from './quadro-de-creditos'
import type { TributoDoLivro } from './livro-de-creditos'
import { dentroDoTesteDaReforma } from './teste-da-reforma'

export const ROTULO_DA_NOTA_ANTIGA = 'Nota antiga'
export const EXPLICACAO_DA_NOTA_ANTIGA = 'Crédito gravado pelo bloco fiscal antigo do Fluxo de Caixa (a nota de compra): somente leitura, o mesmo que a DRE considera.'

/** A conta a pagar com o crédito do bloco fiscal antigo, como lida do banco (`cash_entries` e a nota de compra dela, se houver). */
export type ContaDaNotaAntiga = {
    id: string; descricao: string | null; valor: number; vencimento: string | null; pagoEm: string | null; parcela: number | null; de: number | null
    ativa: boolean | null; grupo: string | null; tributos: TributosDaCompra
    nota: { id: string; numero: string | null; fornecedor: string | null; cnpj: string | null } | null
}

const NO_LIVRO: Readonly<Record<keyof TributosDaCompra, TributoDoLivro>> = { icms: 'ICMS', pis: 'PIS', cofins: 'COFINS', ipi: 'IPI', cbs: 'CBS', ibs: 'IBS' }
const NA_LIQUIDACAO = new Set<TributoDoLivro>(['CBS', 'IBS'])

/** As linhas da tela para as contas com crédito de nota antiga: uma por conta × tributo com valor, com o mesmo filtro da DRE. */
export function linhasDasNotasAntigas(contas: readonly ContaDaNotaAntiga[], regime: RegimeDoBloco): LinhaComOrigem[] {
    const tributos = tributosCreditaveisDoRegime(regime)
    const saida: LinhaComOrigem[] = []
    for (const c of contas) {
        if (c.ativa !== true || c.grupo !== 'CUSTO_PRODUTOS' || !c.vencimento || !temBreakdownDeCompra(c.tributos)) continue
        const paga = !!c.pagoEm
        for (const k of tributos) {
            const valor = Number(c.tributos[k])
            if (!Number.isFinite(valor) || valor === 0) continue
            const tributo = NO_LIVRO[k]
            saida.push({
                id: `nota-antiga:${c.id}:${tributo}`, tributo, valor: Math.round(valor * 100) / 100,
                momento: NA_LIQUIDACAO.has(tributo) ? 'LIQUIDACAO' : 'ENTRADA',
                status: paga ? 'APROPRIADO' : 'A_APROPRIAR', competencia: paga ? c.vencimento : null,
                anoTeste: NA_LIQUIDACAO.has(tributo) && dentroDoTesteDaReforma(c.vencimento),
                origem: {
                    conta: { id: c.id, descricao: c.descricao, vencimento: c.vencimento, valor: c.valor, pagoEm: c.pagoEm, parcela: c.parcela, de: c.de },
                    documento: null,
                    notaAntiga: c.nota ? { numero: c.nota.numero, fornecedor: c.nota.fornecedor, cnpj: c.nota.cnpj } : { numero: null, fornecedor: null, cnpj: null },
                },
            })
        }
    }
    return saida
}
