import { supabase } from '@/supabase/client'
import { calculateHubData, calculateHubDataPrevMonth, extractStructurePercents, custoMensalDaMaoDeObraPrincipal, type ClienteDoHub } from '@/utils/hub-engine'
import type { HubData } from '@/utils/hub-engine'
import { buscarCreditosDoLivroPorMes } from '@/utils/creditos/buscar-creditos-do-livro'
import type { CreditoDeDespesaDoLivro } from '@/utils/creditos/creditos-do-livro-na-dre'
import type { TributosDaCompra } from '@/utils/custo-produtos-no-dre'

/**
 * O LIVRO DE CRÉDITOS QUE O HUB DA PRECIFICAÇÃO LÊ — dono do produto, 28/12/2026:
 *
 *   > Na precificação, o percentual de despesa fixa, variável e financeira tem de considerar o custo de verdade, e não o que foi pago que gerou
 *   > crédito. Essa informação vai para o Hub, e o Hub alimenta a margem de contribuição da precificação que já existe.
 *
 * O Hub tira o crédito apropriado de cada despesa do total do grupo dela (`hub-engine.ts`, `aplicaCreditosSobreDespesas`). O livro é fechado ao
 * navegador: lá ele é lido pela rota (`/api/creditos/dre`); no servidor, quem chama passa o leitor do servidor. Sem a tabela, o livro está vazio
 * e nada muda. Se o livro NÃO PÔDE ser lido, o crédito é desconhecido: gravar o percentual pelo pago seria aproximar (`faltou-dado-recusa-nomeada.md`),
 * e por isso a configuração gravada não é tocada.
 */
export type LivroDoHub = { porMes: Record<string, TributosDaCompra>; despesas: CreditoDeDespesaDoLivro[] }
export type LeitorDoLivroDoHub = (ate: string) => Promise<LivroDoHub | { falta: string }>

export const RECUSA_DO_LIVRO_NA_PRECIFICACAO =
  'Os percentuais de despesa não foram recalculados: o livro de créditos não pôde ser lido, e sem ele o custo líquido das despesas não é conhecido. A configuração gravada continua valendo.'

/** O leitor do navegador: a rota, no tenant do chamador. */
export const lerLivroPelaRota: LeitorDoLivroDoHub = async (ate) => {
  const livro = await buscarCreditosDoLivroPorMes('2000-01-01', ate)
  if (!livro.lido) return { falta: livro.aviso ?? RECUSA_DO_LIVRO_NA_PRECIFICACAO }
  return { porMes: livro.porMes, despesas: livro.despesas }
}

/** O último dia do mês anterior ('AAAA-MM-DD'), o corte do Hub. */
function fimDoMesAnterior(): string {
  const d = new Date(new Date().getFullYear(), new Date().getMonth(), 0)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface ExpenseConfigResult {
  production_labor_cost: number
  /** Custo médio mensal de mão de obra produtiva do Hub (R$/mês). */
  production_labor_cost_hub: number
  /** Custo médio mensal de mão de obra administrativa (R$/mês), apenas para exibição. */
  admin_labor_monthly: number
  /** Custo médio mensal de despesas fixas do Hub (R$/mês). */
  fixed_expense_monthly: number
  indirect_labor_percent: number
  fixed_expense_percent: number
  /**
   * COMPROMISSOS FINANCEIROS — §0 do comando de 02/10/2026, em FORMATO PERCENTUAL (0..100).
   *
   * Saiu de `fixed_expense_percent`. A soma dos dois é o `fixed_expense_percent` de antes desta
   * rodada, AO CENTAVO — é esse invariante que mantém o preço idêntico, e `extractStructurePercents`
   * o garante arredondando o total uma vez e subtraindo em unidades inteiras de 1e-4.
   */
  financial_commitments_percent: number
  financial_expense_percent: number
  variable_expense_percent: number
  /** % de MO Produtiva sobre o faturamento — Sprint 4 (PE). */
  production_labor_percent: number
  /** % de Custo dos Produtos sobre o faturamento — Sprint 4 (PE). */
  product_cost_percent: number
  /** Faturamento médio mensal apurado pelo HUB (R$/mês) — Sprint 4 (PE). */
  hub_average_revenue: number
  /** IPD — Impostos POR DENTRO (IMPOSTO_FATURAMENTO_DENTRO + REGIME_TRIBUTARIO). Entra na MC. */
  tax_on_revenue_percent: number
  /** Grupo COMISSOES do HUB. Entra na MC. */
  commission_percent_hub: number
  /** IPF — Impostos POR FORA (grupo IMPOSTO). Deduz da RB para formar ROB. */
  external_taxes_percent: number
  /** AT — Atividades Operacionais de Entrega (ATIVIDADES_TERCEIRIZADAS). Entra na MC. */
  outsourced_activities_percent: number
  /** DEDUCAO_RECEITA — devoluções, estornos, abatimentos. Deduz da RB para formar ROB. */
  deducao_receita_percent: number
}

const round2 = (v: number) => Math.round(v * 100) / 100

/**
 * Recalcula percentuais de despesa baseando-se na MÉDIA HISTÓRICA de todos os meses
 * fechados do Hub (cash_entries) — não apenas no mês anterior.
 *
 * Fórmula padrão:       % = (soma_grupo / soma_INCOME) × 100   (sobre todo o histórico)
 * Fórmula LR/Híbrido:   % = (soma_grupo / receitaBrutaBase) × 100
 *   onde receitaBrutaBase = totalIncome_histórico - IMPOSTO (por fora) - ATIVIDADES_TERCEIRIZADAS
 *
 * Sprint Mai/2026: alterado de hubDataPrevMonth para hubDataAll (média histórica).
 * Antes os % oscilavam mês a mês conforme lançamentos pontuais; agora refletem
 * a média estável da operação.
 */
/**
 * DESPESAS FIXAS EM R$/MÊS — SÓ A FIXA. O COMPROMISSO SAIU DAQUI EM 02/10/2026.
 *
 * >>> ESTA FUNÇÃO AFIRMAVA O CONTRÁRIO, E A AFIRMAÇÃO VIROU REGRA ERRADA <<<
 *
 * Entre a Correção 6 e o ADENDO 2 ela somava `DESPESA_FIXA + COMPROMISSOS_FINANCEIROS`, com um
 * cabeçalho dizendo que tirar o compromisso daqui o faria "sair do preço do serviço SEM voltar
 * por lugar nenhum". Era verdade NAQUELE desenho — o compromisso não tinha lugar no
 * denominador do serviço.
 *
 * O ADENDO 3 deu-lhe um: ele vai para a MARGEM DE CONTRIBUIÇÃO do serviço, como linha própria
 * (`despesas-do-segmento.ts`, ramo SERVICO). Então ele sai daqui — e manter o nome antigo seria
 * pior do que o número errado: seria o número errado com a regra do lado dizendo que está
 * certo. A decisão de 02/10 cedo estava certa para a regra daquela hora; o que mudou é a regra
 * (`decisao-sob-regra-da-epoca.md`).
 *
 * >>> ELE FICA EM UM LUGAR SÓ, E É ISSO QUE A MUDANÇA COMPRA <<<
 *
 * Numerador (custo por minuto) OU denominador (coeficiente). Nos dois é a dupla contagem que
 * `despesas-do-segmento.ts` inteiro existe para impedir — e é a mutação (S1) do §4.
 *
 * A FIXA CONTINUA AQUI, INTOCADA: ela é numerador no serviço e sempre foi (§1 do ADENDO 3).
 *
 * >>> RECONSTRUÍDO MÊS A MÊS, E NÃO PELO `averageRS` DA LINHA <<<
 *
 * Com um grupo só a reconstrução deixou de ser necessária para a SOMA, mas segue necessária
 * para os MESES: `averageRS = totalSum / closedMonthsWithData`, e esse contador conta os meses
 * com valor > 0 DAQUELE grupo. Somar por mês primeiro mantém o cálculo explícito.
 *
 * EXPORTADA para que o caso afirme EFEITO — o número — em vez de afirmar que a função foi
 * chamada (`teste-que-nao-exercita.md`).
 */
export function mediaMensalDaDespesaFixa(hubData: HubData): number {
  const porMes: Record<string, number> = {}
  // UM grupo. O COMPROMISSOS_FINANCEIROS saiu daqui no ADENDO 3 e foi para o coeficiente.
  for (const g of ['DESPESA_FIXA']) {
    const row = hubData.rows.find((r) => r.group === g)
    if (!row) continue
    for (const [m, v] of Object.entries(row.values)) porMes[m] = (porMes[m] || 0) + v
  }
  const soma = Object.values(porMes).reduce((a, v) => a + v, 0)
  const meses = Object.values(porMes).filter((v) => v > 0).length
  return meses > 0 ? round2(soma / meses) : 0
}

export async function recalcExpenseConfigFromCashflow(
  tenantId: string,
  cliente: ClienteDoHub = supabase,
  lerLivro: LeitorDoLivroDoHub = lerLivroPelaRota,
): Promise<ExpenseConfigResult | null> {
  const livro = await lerLivro(fimDoMesAnterior())
  if ('falta' in livro) {
    console.error(`[HUB] ${RECUSA_DO_LIVRO_NA_PRECIFICACAO} (${livro.falta})`)
    return null
  }
  const [hubDataPrev, hubDataAll, tsResult] = await Promise.all([
    calculateHubDataPrevMonth(tenantId, cliente, livro.porMes, livro.despesas),
    calculateHubData(tenantId, cliente, livro.porMes, livro.despesas),
    cliente.from('tenant_settings').select('tax_regime, calc_type').eq('tenant_id', tenantId).maybeSingle(),
  ])

  // Usa o histórico completo como fonte primária dos percentuais.
  // Mantém hubDataPrev disponível para fallback se o histórico estiver vazio
  // mas o mês anterior já tem dados (cenário de tenant novo no 2º mês).
  const hubData = hubDataAll.months.length > 0 ? hubDataAll : hubDataPrev

  if (hubData.months.length === 0 || hubData.totalIncome === 0) return null

  const taxRegime = (tsResult.data as any)?.tax_regime ?? null
  const isLrOrHibrido = taxRegime === 'LUCRO_REAL' || taxRegime === 'SIMPLES_HIBRIDO'

  // Segmentação do tenant — em REVENDA a MO produtiva é agrupada na indireta pelo
  // extractStructurePercents (não existe mão de obra produtiva em revenda). Fora de
  // REVENDA o percentual devolvido é o mesmo de antes.
  const calcType =
    ((tsResult.data as unknown as { calc_type?: string | null } | null)?.calc_type ?? null) as
      | 'INDUSTRIALIZACAO'
      | 'REVENDA'
      | 'SERVICO'
      | null

  // Para LR/Híbrido usa receitaBrutaBase como denominador (= FT - impostos por fora - terceirizados)
  // Isso alinha os % de estrutura com a base 100% do DRE, onde impostos por fora reduzem a receita.
  let customBase: number | undefined
  if (isLrOrHibrido) {
    const impostoSum = hubData.rows.find((r) => r.group === 'IMPOSTO')?.totalSum ?? 0
    const terceirizadosSum = hubData.rows.find((r) => r.group === 'ATIVIDADES_TERCEIRIZADAS')?.totalSum ?? 0
    const base = hubData.totalIncome - impostoSum - terceirizadosSum
    customBase = base > 0 ? base : hubData.totalIncome // fallback: se base <= 0, usa totalIncome
  }

  const percents = extractStructurePercents(hubData, customBase, calcType)

  // MO Produtiva: buscamos o custo absoluto médio mensal (R$/mês) da tabela,
  // pois é usado pelo motor como custo monetário (não percentual)
  const { data: expConfig } = await cliente
    .from('tenant_expense_config')
    .select('production_labor_cost')
    .eq('tenant_id', tenantId)
    .maybeSingle()

  // Calcula MO Administrativa média em R$/mês para exibição (média histórica)
  const moAdminRow = hubData.rows.find(
    (r) => r.group === 'MAO_DE_OBRA_ADMINISTRATIVA' || r.group === 'MAO_DE_OBRA',
  )
  const adminLaborMonthly = moAdminRow ? round2(moAdminRow.averageRS) : 0

  // Calcula MO Produtiva média em R$/mês a partir do Hub (média histórica)
  const moProdRow = hubData.rows.find((r) => r.group === 'MAO_DE_OBRA_PRODUTIVA')
  // Só a vertente PRINCIPAL (lançamentos sem mao_de_obra_id): o salário de uma vertente secundária
  // (ex.: Alumínio) não entra no custo por minuto da principal. Sem vertentes, é a média do grupo, como antes.
  const productionLaborCostHub = round2(custoMensalDaMaoDeObraPrincipal(moProdRow))

  const fixedExpenseMonthly = mediaMensalDaDespesaFixa(hubData)


  // % de Custo dos Produtos sobre faturamento (média histórica)
  const custoProdutosRow = hubData.rows.find((r) => r.group === 'CUSTO_PRODUTOS')
  const productCostPctDecimal = custoProdutosRow
    ? (customBase != null && customBase > 0
        ? custoProdutosRow.totalSum / customBase
        : custoProdutosRow.averagePct / 100)
    : 0

  // Faturamento médio do HUB (média mensal de todos os meses fechados).
  const hubAverageRevenue = hubDataAll.totalIncomeMonthsCount > 0
    ? round2(hubDataAll.totalIncome / hubDataAll.totalIncomeMonthsCount)
    : 0

  return {
    production_labor_cost: Number(expConfig?.production_labor_cost) || 0,
    production_labor_cost_hub: productionLaborCostHub,
    admin_labor_monthly: adminLaborMonthly,
    fixed_expense_monthly: fixedExpenseMonthly,
    indirect_labor_percent: round2(percents.indirect_labor_percent * 100), // salva em %
    fixed_expense_percent: round2(percents.fixed_expense_percent * 100),
    financial_commitments_percent: round2(percents.financial_commitments_percent * 100),
    financial_expense_percent: round2(percents.financial_expense_percent * 100),
    variable_expense_percent: round2(percents.variable_expense_percent * 100),
    production_labor_percent: round2(percents.production_labor_cost_percent * 100),
    product_cost_percent: round2(productCostPctDecimal * 100),
    hub_average_revenue: hubAverageRevenue,
    tax_on_revenue_percent: round2(percents.tax_on_revenue_percent * 100),
    commission_percent_hub: round2(percents.commission_percent_hub * 100),
    external_taxes_percent: round2(percents.external_taxes_percent * 100),
    outsourced_activities_percent: round2(percents.outsourced_activities_percent * 100),
    deducao_receita_percent: round2(percents.deducao_receita_percent * 100),
  }
}

/** O que o `mergeExpenseConfig` devolve, mais o que ele SUBSTITUIU. */
export interface ExpenseConfigMerged extends ExpenseConfigResult {
  /**
   * O `fixed_expense_percent` que estava gravado ANTES — é ele que o aviso de impacto do §9
   * compara com o novo.
   *
   * `null` quando não havia configuração: aí não há "antes", e avisar sobre a diferença
   * contra zero diria que o percentual subiu de 0,00%, o que nunca aconteceu
   * (`ausente-vs-falso.md`).
   */
  fixed_expense_percent_anterior: number | null
}

/**
 * Recalcula e salva os percentuais do Hub em tenant_expense_config.
 * Preserva campos manuais (commission, profit, production_labor_cost).
 */
export async function mergeExpenseConfig(
  tenantId: string,
  cliente: ClienteDoHub = supabase,
  lerLivro: LeitorDoLivroDoHub = lerLivroPelaRota,
): Promise<ExpenseConfigMerged | null> {
  const result = await recalcExpenseConfigFromCashflow(tenantId, cliente, lerLivro)
  if (!result) return null

  const { data: existing } = await cliente
    .from('tenant_expense_config')
    .select('*')
    .eq('tenant_id', tenantId)
    .single()

  const configData = {
    admin_salary_total: result.admin_labor_monthly,
    admin_fgts_total: 0,
    admin_other_costs: 0,
    admin_labor_percent: result.indirect_labor_percent,
    indirect_labor_percent: result.indirect_labor_percent,
    fixed_expense_percent: result.fixed_expense_percent,
    /*
      §8 — A COLUNA É PENDENTE POR PADRÃO. `financial_commitments_percent` vem da migração
      `20261002000001_compromissos_financeiros_percentual`, e ela tem de ser aplicada ANTES OU JUNTO do
      merge: este UPDATE é quem grava a coluna, e sem ela o PostgREST recusa a escrita inteira.
      É a ordem que `migracao.md` (Parte II) exige para coluna que o código GRAVA.
    */
    financial_commitments_percent: result.financial_commitments_percent,
    financial_expense_percent: result.financial_expense_percent,
    variable_expense_percent: result.variable_expense_percent,
    production_labor_cost_hub: result.production_labor_cost_hub,
    fixed_expense_monthly: result.fixed_expense_monthly,
    production_labor_percent: result.production_labor_percent,
    product_cost_percent: result.product_cost_percent,
    hub_average_revenue: result.hub_average_revenue,
    tax_on_revenue_percent: result.tax_on_revenue_percent,
    commission_percent_hub: result.commission_percent_hub,
    external_taxes_percent: result.external_taxes_percent,
    outsourced_activities_percent: result.outsourced_activities_percent,
    deducao_receita_percent: result.deducao_receita_percent,
    updated_at: new Date().toISOString(),
  }

  const anterior = existing == null
    ? null
    : (existing as { fixed_expense_percent?: number | null }).fixed_expense_percent ?? null

  if (existing?.id) {
    const { error: errMudo46 } = await cliente.from('tenant_expense_config').update(configData).eq('id', existing.id)
    if (errMudo46) throw errMudo46
  } else {
    const { error: errMudo45 } = await cliente.from('tenant_expense_config').insert({ tenant_id: tenantId, ...configData })
    if (errMudo45) throw errMudo45
  }

  return { ...result, fixed_expense_percent_anterior: anterior == null ? null : Number(anterior) }
}

/** @deprecated Use mergeExpenseConfig instead */
export const ensureExpenseConfig = mergeExpenseConfig
