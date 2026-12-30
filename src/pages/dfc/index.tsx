import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { Alert, Button, Spin, Tooltip, DatePicker } from 'antd'
import { Select } from '@/components/ui/app-select.component'
import dayjs, { Dayjs } from 'dayjs'
import { FileExcelOutlined, InfoCircleOutlined } from '@ant-design/icons'
// Onda 3 / CRÍT-perf: exportDfcToExcel (ExcelJS ~350KB) via dynamic import no handler.
import { ExportFormatModal } from '@/components/ui/export-format-modal.component'
// Onda 3 / CRÍT-perf: exportTableToPdf (jsPDF ~100KB) via dynamic import no handler abaixo.
import { Layout } from '@/components/layout/layout.component'
import { PAGE_TITLES } from '@/constants/page-titles'
import { supabase } from '@/supabase/client'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { getTenantId } from '@/utils/get-tenant-id'
import { useDevice } from '@/contexts/device.context'
/*
  §6.4 — a Análise Financeira passa a ter o Compromissos Financeiros como categoria própria, com
  as subcategorias. A pertinência é decidida na FONTE ÚNICA, não repetida aqui: uma segunda
  lista de categorias seria `copia-divergente.md`, e a divergência apareceria como linha que
  soma num lugar e não no outro.
*/
import {
  ehCompromissoFinanceiro,
  CATEGORIAS_DO_BLOCO,
  LABEL_DO_BLOCO,
} from '@/utils/compromissos-financeiros'

// ── Types ──

/**
 * XI-3.5 FASE C — a TERCEIRA declaração de `TaxRegime` do repositório saiu daqui.
 *
 * Ela grafava `'PRESUMIDO_RET'` onde o banco diz `'LUCRO_PRESUMIDO_RET'`, e trazia `| string`,
 * que é o que a fazia nunca avisar: com `| string` na união, comparação com qualquer literal
 * compila, `switch` nunca é exaustivo e `''` cabe como estado inicial. Três defeitos medidos
 * saíram dessa combinação — ver `a-grafia-do-ret.test.ts`.
 *
 * A fonte é `@/supabase/types`, que reproduz o enum `tax_regime` de `tenant_settings`.
 * `copia-divergente.md`: o remédio é apagar a cópia, não conferir as duas.
 */
import type { TaxRegime } from '@/supabase/types'
import { creditoRecuperavelDaCompra, detalheDoCreditoPorGrupo, GRUPOS_DO_CREDITO, semCbsIbsEmTeste, type RegimeDoBloco, type TributosDaCompra } from '@/utils/custo-produtos-no-dre'
import type { CreditoDeDespesaDoLivro } from '@/utils/creditos/creditos-do-livro-na-dre'
import { montarSecaoDeCreditosSobreDespesas, LINHAS_DA_SECAO } from '@/utils/creditos/creditos-sobre-despesas'
import { buscarCreditosDoLivroPorMes } from '@/utils/creditos/buscar-creditos-do-livro'

type CalcType = 'INDUSTRIALIZATION' | 'RESALE' | 'SERVICE' | string

export type MonthlyValues = {
  jan: number; feb: number; mar: number; apr: number; may: number; jun: number
  jul: number; aug: number; sep: number; oct: number; nov: number; dec: number
}

export type DreRow = {
  key: string
  label: string
  values: MonthlyValues
  total: number
  isHeader?: boolean
  isTotal?: boolean
  isSubtotal?: boolean
  indent?: number
  sign?: '+' | '-' | '='
  pctOfRL?: MonthlyValues & { total: number }
  /**
   * TEXTO DE APOIO da linha, como tooltip ao lado do rótulo — §D do adendo de 02/10/2026.
   *
   * Existe porque duas linhas VIZINHAS carregam "Financeir-" e são coisas diferentes:
   * "Despesas Financeiras" é JUROS e "Compromissos Financeiros" é PRINCIPAL. O rótulo sozinho
   * não distingue, e quem lê o DRE não tem como saber que o sistema separou as duas partes da
   * mesma parcela.
   */
  ajuda?: string
}

const EMPTY_MONTHS: MonthlyValues = {
  jan: 0, feb: 0, mar: 0, apr: 0, may: 0, jun: 0,
  jul: 0, aug: 0, sep: 0, oct: 0, nov: 0, dec: 0,
}

const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const
const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

// Row keys that represent revenue deductions (above/at receita_liquida).
// These rows should be shown as % of Receita Bruta, not Receita Líquida.
const RECEITA_BRUTA_DENOMINATOR_KEYS = new Set([
  'receita_bruta',
  'deducoes_trib', 'das',                            // Simples Nacional / MEI
  'deducoes_trib_receita', 'deducoes_trib_compras',  // Lucro Real / Presumido
  'deducoes_receita', 'deducoes_devolucoes',          // Devoluções e retenções — DEDUCAO_RECEITA
  'receita_liquida',                                  // All variants
])

// ── Period aggregation ──

type PeriodType = 'mensal' | 'trimestral' | 'semestral' | 'anual' | 'personalizado'

type PeriodColumn = {
  label: string
  monthKeys: (keyof MonthlyValues)[]
}

function getPeriodColumns(
  period: PeriodType,
  selectedMonth?: number,
  customRange?: [number, number] | null,
): PeriodColumn[] {
  switch (period) {
    case 'mensal':
      // selectedMonth is 0-indexed
      const mIdx = selectedMonth ?? 0
      return [{ label: MONTH_LABELS[mIdx], monthKeys: [MONTH_KEYS[mIdx]] }]
    case 'trimestral':
      return [
        { label: '1° Tri (Jan-Mar)', monthKeys: ['jan', 'feb', 'mar'] },
        { label: '2° Tri (Abr-Jun)', monthKeys: ['apr', 'may', 'jun'] },
        { label: '3° Tri (Jul-Set)', monthKeys: ['jul', 'aug', 'sep'] },
        { label: '4° Tri (Out-Dez)', monthKeys: ['oct', 'nov', 'dec'] },
      ]
    case 'semestral':
      return [
        { label: '1° Sem (Jan-Jun)', monthKeys: ['jan', 'feb', 'mar', 'apr', 'may', 'jun'] },
        { label: '2° Sem (Jul-Dez)', monthKeys: ['jul', 'aug', 'sep', 'oct', 'nov', 'dec'] },
      ]
    case 'anual':
      return [{ label: 'Ano', monthKeys: [...MONTH_KEYS] }]
    case 'personalizado': {
      // customRange = [startMonthIdx, endMonthIdx] (0-based, inclusive)
      if (!customRange) return []
      const [start, end] = customRange
      const lo = Math.max(0, Math.min(start, end))
      const hi = Math.min(11, Math.max(start, end))
      const cols: PeriodColumn[] = []
      for (let i = lo; i <= hi; i++) {
        cols.push({ label: MONTH_LABELS[i], monthKeys: [MONTH_KEYS[i]] })
      }
      return cols
    }
  }
}

function aggregatePeriodValue(values: MonthlyValues, monthKeys: (keyof MonthlyValues)[]): number {
  return monthKeys.reduce((sum, k) => sum + values[k], 0)
}


// Map due_date month index (0-based) to our MonthlyValues key
const MONTH_INDEX_TO_KEY: Record<number, keyof MonthlyValues> = {
  0: 'jan', 1: 'feb', 2: 'mar', 3: 'apr', 4: 'may', 5: 'jun',
  6: 'jul', 7: 'aug', 8: 'sep', 9: 'oct', 10: 'nov', 11: 'dec',
}

// ── Utilities ──

function sumMonths(a: MonthlyValues, b: MonthlyValues): MonthlyValues {
  const r = { ...EMPTY_MONTHS }
  for (const k of MONTH_KEYS) r[k] = a[k] + b[k]
  return r
}

function subtractMonths(a: MonthlyValues, b: MonthlyValues): MonthlyValues {
  const r = { ...EMPTY_MONTHS }
  for (const k of MONTH_KEYS) r[k] = a[k] - b[k]
  return r
}

function totalOfMonths(v: MonthlyValues): number {
  return MONTH_KEYS.reduce((s, k) => s + v[k], 0)
}

function pctMonths(numerator: MonthlyValues, denominator: MonthlyValues): MonthlyValues & { total: number } {
  const r = { ...EMPTY_MONTHS, total: 0 }
  let numTotal = 0
  let denTotal = 0
  for (const k of MONTH_KEYS) {
    r[k] = denominator[k] !== 0 ? (numerator[k] / denominator[k]) * 100 : 0
    numTotal += numerator[k]
    denTotal += denominator[k]
  }
  r.total = denTotal !== 0 ? (numTotal / denTotal) * 100 : 0
  return r
}

/**
 * Compute the period-specific % for a DRE row.
 * ALL rows use receitaBrutaRow as denominator: %RL = (row_value / receita_bruta) × 100
 * Returns null when no closed keys or receita bruta is unavailable.
 */
function computePeriodPct(
  row: DreRow,
  closedKeys: (keyof MonthlyValues)[],
  receitaBrutaRow: DreRow | undefined,
  _receitaLiquidaRow: DreRow | undefined,
): number | null {
  if (closedKeys.length === 0) return null
  if (!receitaBrutaRow) return null
  const numVal = closedKeys.reduce((s, k) => s + row.values[k], 0)
  const denVal = closedKeys.reduce((s, k) => s + receitaBrutaRow.values[k], 0)
  return denVal !== 0 ? (numVal / denVal) * 100 : 0
}

function formatBRL(value: number): string {
  if (value === 0) return '-'
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  }).format(value)
}

function formatPct(value: number): string {
  if (value === 0) return '-'
  return `${value.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%`
}

/** Returns true if the given period column is fully closed (current date has passed the last day of the period in the selected year) */
function isPeriodClosed(col: PeriodColumn, viewYear: number): boolean {
  const today = new Date()
  const lastMonthKey = col.monthKeys[col.monthKeys.length - 1]
  const monthIndex = MONTH_KEYS.indexOf(lastMonthKey) // 0-based
  // Last day of the period's last month in the viewed year
  const lastDayOfPeriod = new Date(viewYear, monthIndex + 1, 0) // day 0 = last day of month
  return today > lastDayOfPeriod
}

/** Returns true if the period has started but not yet fully closed (shows partial data including current month) */
function isPeriodPartial(col: PeriodColumn, viewYear: number): boolean {
  if (isPeriodClosed(col, viewYear)) return false
  const today = new Date()
  // Period is partial if ANY month in it has started (first day has arrived)
  return col.monthKeys.some((k) => {
    const mi = MONTH_KEYS.indexOf(k)
    return today >= new Date(viewYear, mi, 1)
  })
}

/** How many months of this period have started (includes current month when in progress) */
function closedMonthsCount(col: PeriodColumn, viewYear: number): number {
  const today = new Date()
  return col.monthKeys.filter((k) => {
    const mi = MONTH_KEYS.indexOf(k)
    return today >= new Date(viewYear, mi, 1)
  }).length
}

// ── Data fetching ──

export type CashEntry = {
  amount: number
  type: 'INCOME' | 'EXPENSE'
  expense_group: string | null
  category?: string | null
  expense_category: string | null
  description: string | null
  due_date: string
  is_active: boolean
  payment_method: string | null
  paid_date: string | null
  anticipated_amount: number | null
  valor_icms: number | null
  valor_pis: number | null
  valor_cofins: number | null
  valor_ipi: number | null
  valor_cbs: number | null
  valor_ibs: number | null
}

/** Effective income amount — mirrors getEffectiveIncomeAmount from cash-entry-amount.ts */
function effectiveIncomeAmount(entry: CashEntry): number {
  if (entry.payment_method === 'CARTAO_CREDITO' && entry.anticipated_amount != null && entry.anticipated_amount > 0) {
    return Math.max(0, entry.amount - entry.anticipated_amount)
  }
  return entry.amount
}

async function fetchYearEntries(tenantId: string, year: number): Promise<CashEntry[]> {
  const startDate = `${year}-01-01`
  const endDate = `${year}-12-31`
  // Inclui mês atual como parcial — tudo que é lançado no fluxo de caixa cai aqui
  const { data, error } = await (supabase as any)
    .from('cash_entries')
    .select('amount, type, expense_group, expense_category, description, due_date, is_active, payment_method, paid_date, anticipated_amount, valor_icms, valor_pis, valor_cofins, valor_ipi, valor_cbs, valor_ibs')
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .gte('due_date', startDate)
    .lte('due_date', endDate)
  if (error) throw new Error(`Erro ao buscar lançamentos: ${error.message}`)
  return (data || []).map((e: any) => ({
    ...e,
    amount: Number(e.amount) || 0,
    anticipated_amount: e.anticipated_amount != null ? Number(e.anticipated_amount) : null,
    valor_icms: e.valor_icms != null ? Number(e.valor_icms) : null,
    valor_pis: e.valor_pis != null ? Number(e.valor_pis) : null,
    valor_cofins: e.valor_cofins != null ? Number(e.valor_cofins) : null,
    valor_ipi: e.valor_ipi != null ? Number(e.valor_ipi) : null,
    valor_cbs: e.valor_cbs != null ? Number(e.valor_cbs) : null,
    valor_ibs: e.valor_ibs != null ? Number(e.valor_ibs) : null,
  }))
}

type TenantSettingsResult = {
  tax_regime: string | null
  calc_type: string | null
}

async function fetchTenantSettings(tenantId: string): Promise<TenantSettingsResult> {
  const { data } = await supabase
    .from('tenant_settings')
    .select('tax_regime, calc_type')
    .eq('tenant_id', tenantId)
    .single()
  const d = data as any
  return {
    tax_regime: d?.tax_regime ?? null,
    calc_type: d?.calc_type ?? null,
  }
}

// ── Aggregate entries into MonthlyValues by groups ──

export type AggregatedData = {
  receitaBruta: MonthlyValues
  // expense groups
  maoDeObraProdutiva: MonthlyValues
  maoDeObraAdministrativa: MonthlyValues
  maoDeObra: MonthlyValues // generic MO
  despesaFixa: MonthlyValues
  despesaVariavel: MonthlyValues
  despesaFinanceira: MonthlyValues
  imposto: MonthlyValues
  comissoes: MonthlyValues
  reservaTecnica: MonthlyValues // BUG-DFC-RTCOMISSOES-AUSENTE-001: RT — Comissão Reserva Técnica (linha própria, após Comissões)
  custoProduto: MonthlyValues // custo líquido (base sem impostos recuperáveis) para CUSTO_PRODUTOS
  impostosRecuperaveisCusto: MonthlyValues // impostos recuperáveis somados de todos os 4 tipos de custo (LR / Simples Híbrido)
  deducaoReceita: MonthlyValues // INSS retido na fonte, ISS retido pelo tomador (LP RET)
  atividadesTerceirizadas: MonthlyValues // Atividades terceirizadas operacionais de entrega (LR / Simples Híbrido — seção cabeçalho DRE)
  impostoPorDentro: MonthlyValues // Impostos sobre o faturamento por dentro: ICMS Próprio, PIS, COFINS (LR / Simples Híbrido)
  /**
   * COMPROMISSOS FINANCEIROS — §5 e §6.4 do comando de 02/10/2026.
   *
   * As cinco categorias do bloco (amortização de principal, financiamentos, empréstimos,
   * consórcios e aplicações), reconhecidas pela CATEGORIA e não pelo grupo gravado — o grupo
   * continua sendo `DESPESA_FIXA` ou `AMORTIZACAO`, e migrar os 45 lançamentos medidos em
   * 02/10/2026 é o que o §4 do comando proíbe nesta rodada.
   */
  compromissosFinanceiros: MonthlyValues
  /**
   * O detalhe por SUBCATEGORIA do compromisso — o §6.4 pede "categoria própria, COM AS
   * SUBCATEGORIAS".
   *
   * Só as que têm lançamento viram linha. Uma linha de R$ 0,00 para cada uma das cinco
   * afirmaria que a empresa não tem aquele compromisso, quando o que há é ausência de
   * lançamento (`ausente-vs-falso.md`).
   */
  compromissoPorCategoria: Record<string, MonthlyValues>
  repasse: MonthlyValues // Valor que atravessa a empresa sem gerar lucro — ver `expense-groups.ts`
  investimento: MonthlyValues // Só acontece se sobrar dinheiro: SAI DO LUCRO, depois dele
  /**
   * OS IMPOSTOS RECUPERÁVEIS SOBRE COMPRAS, separados nos dois grupos (dono do produto, 28/12/2026): por dentro (ICMS, PIS, COFINS) e por fora
   * (IPI, CBS, IBS). Somados, dão `impostosRecuperaveisCusto`. Só detalhe: nenhum subtotal os lê.
   */
  impostosRecuperaveisCustoPorDentro: MonthlyValues
  impostosRecuperaveisCustoPorFora: MonthlyValues
  /**
   * CRÉDITOS SOBRE DESPESAS (dono do produto, 28/12/2026): o crédito do livro de toda despesa que não é custo dos produtos. Ele SAI da linha da
   * despesa (que fica com o custo líquido) e entra aqui; a linha fica dentro das Despesas Operacionais, e o Lucro Líquido não muda.
   * `…PorDentro` e `…PorFora` são o detalhe (somados, dão o total).
   */
  creditosSobreDespesas: MonthlyValues
  creditosSobreDespesasPorDentro: MonthlyValues
  creditosSobreDespesasPorFora: MonthlyValues
}

/** Os baldes da Análise Financeira que guardam um valor por mês (os que uma despesa pode alimentar). */
export type BaldeDaDespesa = Exclude<keyof AggregatedData, 'compromissoPorCategoria' | 'receitaBruta'>

// Category keys considered as product cost (CMV) — matches CASHIER_CATEGORY.EXPENSE keys
const PRODUCT_COST_KEYS = new Set([
  'FORNECEDORES', 'MATERIA_PRIMA_BASE_DOS_PROD_ROUPA_ALIMENTO_MADEIRA',
  'EMBALAGENS', 'EMBALAGENS_DIVERSAS', 'FRETES_FOB',
])

// Comissoes category key
const COMISSAO_KEYS = new Set(['COMISSOES_DE_VENDA'])

/**
 * EM QUE LINHA DA ANÁLISE FINANCEIRA uma despesa cai — o balde, ou nulo quando ela não compõe a demonstração (LUCRO, grupo desconhecido).
 *
 * Saiu de dentro do laço de `aggregateEntries` (28/12/2026) porque o crédito do livro de uma despesa ("Créditos sobre despesas") precisa sair
 * da MESMA linha onde a despesa caiu: escrever a escolha de novo para o crédito seria `copia-divergente.md`. O laço e o crédito chamam esta.
 */
export function baldeDaDespesa(entry: Pick<CashEntry, 'expense_group' | 'expense_category' | 'description'> & { category?: string | null }): BaldeDaDespesa | null {
  const group = entry.expense_group || ''
  // Use expense_category first (newer field), fall back to category (legacy)
  const cat = entry.expense_category || entry.category || ''
  const desc = entry.description || ''

  // BUG-DFC-RTCOMISSOES-AUSENTE-001: RT — Comissão Reserva Técnica tem linha própria.
  // Precisa ser detectada ANTES do check de comissões, senão o fallback textual
  // `desc.includes('comiss')` (RT = "Comissão Reserva Técnica") a somaria em Comissões.
  if (group === 'RESERVA_TECNICA') return 'reservaTecnica'

  // >>> COMPROMISSOS FINANCEIROS — pela CATEGORIA, antes do switch de grupo <<<
  //
  // É o mesmo padrão que a RT, as comissões e o custo dos produtos já usam acima, e pela
  // mesma razão: o que decide a linha é a CATEGORIA, e o `expense_group` gravado continua
  // sendo `DESPESA_FIXA` ou `AMORTIZACAO`.
  //
  // >>> VEM ANTES DA COMISSÃO DE PROPÓSITO <<<
  // O fallback textual da comissão é `desc.includes('comiss')`, e a descrição de uma parcela
  // de financiamento pode conter a palavra. Posto depois, um compromisso com "comissão" na
  // descrição viraria linha de comissão — o mesmo defeito que a RT já teve
  // (BUG-DFC-RTCOMISSOES-AUSENTE-001).
  //
  // A ordem no DRE é o §5: ele entra DEPOIS do IRPJ/CSLL e depois do Lucro Líquido. Abaixo da
  // despesa financeira ele apareceria ANTES do imposto, e a leitura do DRE passaria a sugerir
  // que ele é dedutível — o que não é.
  // O detalhe por subcategoria (`compromissoPorCategoria`) é somado por quem chama.
  if (ehCompromissoFinanceiro(entry.expense_category)) return 'compromissosFinanceiros'

  // Comissoes check — match by category key first, fallback to description text
  if (COMISSAO_KEYS.has(cat) || desc.toLowerCase().includes('comiss')) return 'comissoes'

  // Product cost check (CMV) — match by category key first, then by expense_group. A separação dos impostos recuperáveis é de quem chama.
  if (PRODUCT_COST_KEYS.has(cat) || group === 'CUSTO_PRODUTOS') return 'custoProduto'

  switch (group) {
    case 'MAO_DE_OBRA_PRODUTIVA':
      return 'maoDeObraProdutiva'
    case 'MAO_DE_OBRA_ADMINISTRATIVA':
      return 'maoDeObraAdministrativa'
    case 'MAO_DE_OBRA':
      return 'maoDeObra'
    case 'DESPESA_FIXA':
      return 'despesaFixa'
    case 'DESPESA_VARIAVEL':
      return 'despesaVariavel'
    case 'DESPESA_FINANCEIRA':
      return 'despesaFinanceira'
    case 'IMPOSTO':
    case 'REGIME_TRIBUTARIO': // DAS/impostos pelo regime caem em imposto
      return 'imposto'
    case 'COMISSOES':
      return 'comissoes'
    case 'ATIVIDADES_TERCEIRIZADAS':
      return 'atividadesTerceirizadas'
    case 'IMPOSTO_FATURAMENTO_DENTRO':
      return 'impostoPorDentro'
    case 'DEDUCAO_RECEITA':
      // LP RET: INSS retido na fonte e ISS retido pelo tomador são deduções da receita bruta
      return 'deducaoReceita'
    case 'IMPOSTO_LUCRO':
      // IRPJ, CSLL — classificados em impostos, não em despesa variável
      return 'imposto'
    case 'AMORTIZACAO':
      // >>> O GRUPO FICOU SEM CATEGORIA, E O `case` É REDE PARA DADO LEGADO — 02/10/2026 <<<
      //
      // A amortização de principal virou UMA das cinco subcategorias de
      // `COMPROMISSOS_FINANCEIROS`: nenhuma categoria declara `AMORTIZACAO` mais, e o `if` por
      // categoria acima já captura a dela. Um lançamento que ainda chegue com este grupo
      // gravado é dado anterior à migração `20261002000002`, ou tem categoria fora do bloco.
      //
      // Ele soma no MESMO balde, e não num próprio: pagamento de principal É compromisso, e
      // um balde separado voltaria a exigir a soma de dois na linha do DRE — que é exatamente
      // o remendo que esta rodada tirou.
      return 'compromissosFinanceiros'
    case 'COMPROMISSOS_FINANCEIROS':
      // O grupo DERIVADO do Compromissos Financeiros. Nenhum `cash_entry` é gravado com ele
      // hoje — quem o produz é a LEITURA do HUB (`classificarLancamentoDeDespesa`) — e o `if`
      // por categoria acima é o que de fato captura os lançamentos.
      //
      // O `case` existe assim mesmo, e não é decoração: `DFC_GROUPS_QUE_SOMAM` exige que todo
      // grupo da fonte única some em algum lugar, e abrir exceção para este abriria a porta
      // para o próximo grupo esquecido — que é exatamente o defeito que aquele portão existe
      // para pegar. Se um dia alguém GRAVAR este grupo, o valor soma na linha certa em vez de
      // desaparecer no `default`.
      return 'compromissosFinanceiros'
    case 'REPASSE':
      // Valor que ATRAVESSA a empresa: entrou pela receita bruta junto com a venda e sai
      // aqui, na dedução logo abaixo. Linha PRÓPRIA, ao lado das devoluções e nunca somada
      // a elas — ver o comentário do grupo em `expense-groups.ts`.
      return 'repasse'
    case 'INVESTIMENTO':
      // Aquisição de máquina, obra, software, participação societária. Só acontece SE
      // SOBRAR DINHEIRO — não é despesa operacional e não entra no preço. Aparece DEPOIS
      // do lucro líquido, nas três variantes, pela mesma razão que a amortização aparece
      // depois do resultado: pô-la antes a faria compor a margem.
      //
      // Sem este `case` o grupo cairia no `default` e o valor SUMIRIA da demonstração sem
      // erro nenhum — é a armadilha que o comentário do `default` descreve, e o caso sobre
      // `DFC_GROUPS_QUE_SOMAM` ficou vermelho exatamente aqui antes desta linha existir.
      return 'investimento'
    case 'LUCRO':
      // Distribuição de lucros / Investimentos — não compõem o DRE de estrutura.
      // REGISTRADO E NÃO CORRIGIDO nesta rodada: isto descarta 15 lançamentos, R$ 125.318,22
      // confirmados, dos quais R$ 124.754,26 de "INVESTIMENTOS". Pode ser intencional ou
      // defeito — é levantamento próprio, e `DFC_GROUPS_QUE_SOMAM` registra a exclusão como
      // DELIBERADA para que o teste do `default` não a confunda com esquecimento.
      return null
    default:
      // Grupos desconhecidos são silenciosamente ignorados para evitar inflação de despesa variável.
      //
      // ESTA É A ARMADILHA: um grupo NOVO que não ganhe um `case` acima cai aqui e o valor
      // DESAPARECE da Análise Financeira, sem erro nenhum. Quem proteje disso é o caso de
      // teste sobre `DFC_GROUPS_QUE_SOMAM` — ele fica vermelho quando um grupo da fonte única
      // não soma em lugar nenhum, em vez de o dinheiro sumir da demonstração em silêncio.
      return null
  }
}

// EXPORTADA para que o teste afirme EFEITO (o lançamento cai no balde certo) em vez de
// passagem (o `case` existe no arquivo). `docs/regras/teste-que-nao-exercita.md`: "quando a
// pergunta 3 não tem resposta boa porque a função não é exportada, exporte a função".
/**
 * O crédito do LIVRO NOVO (`credito_lancamento`) para a Análise Financeira: APROPRIADO, por mês da competência 'AAAA-MM', já filtrado por
 * `creditosDoLivroPorMes` (`creditos/creditos-do-livro-na-dre.ts`, a mesma soma da DRE do ano e do Hub). `ano` escolhe os meses; `regime`
 * decide o que credita (nada no Simples e no MEI; CBS e IBS no Híbrido).
 */
export type CreditoDoLivroNoDfc = { porMes: Record<string, TributosDaCompra>; despesas: readonly CreditoDeDespesaDoLivro[]; ano: number; regime: RegimeDoBloco }

export function aggregateEntries(entries: CashEntry[], livro?: CreditoDoLivroNoDfc): AggregatedData {
  const data: AggregatedData = {
    receitaBruta: { ...EMPTY_MONTHS },
    maoDeObraProdutiva: { ...EMPTY_MONTHS },
    maoDeObraAdministrativa: { ...EMPTY_MONTHS },
    maoDeObra: { ...EMPTY_MONTHS },
    despesaFixa: { ...EMPTY_MONTHS },
    despesaVariavel: { ...EMPTY_MONTHS },
    despesaFinanceira: { ...EMPTY_MONTHS },
    imposto: { ...EMPTY_MONTHS },
    comissoes: { ...EMPTY_MONTHS },
    reservaTecnica: { ...EMPTY_MONTHS },
    custoProduto: { ...EMPTY_MONTHS },
    impostosRecuperaveisCusto: { ...EMPTY_MONTHS },
    deducaoReceita: { ...EMPTY_MONTHS },
    atividadesTerceirizadas: { ...EMPTY_MONTHS },
    impostoPorDentro: { ...EMPTY_MONTHS },
    compromissosFinanceiros: { ...EMPTY_MONTHS },
    compromissoPorCategoria: {},
    repasse: { ...EMPTY_MONTHS },
    investimento: { ...EMPTY_MONTHS },
    impostosRecuperaveisCustoPorDentro: { ...EMPTY_MONTHS },
    impostosRecuperaveisCustoPorFora: { ...EMPTY_MONTHS },
    creditosSobreDespesas: { ...EMPTY_MONTHS },
    creditosSobreDespesasPorDentro: { ...EMPTY_MONTHS },
    creditosSobreDespesasPorFora: { ...EMPTY_MONTHS },
  }

  for (const entry of entries) {
    // Parse month directly from YYYY-MM-DD to avoid UTC→local timezone shifts
    const monthIndex = parseInt((entry.due_date || '').slice(5, 7), 10) - 1
    const monthKey = MONTH_INDEX_TO_KEY[monthIndex]
    if (!monthKey) continue

    if (entry.type === 'INCOME') {
      // Mesma regra do HUB: exclui BOLETO/CHEQUE pendentes (sem paid_date = não confirmados)
      if ((entry.payment_method === 'BOLETO' || entry.payment_method === 'CHEQUE_PRE_DATADO') && !entry.paid_date) continue
      data.receitaBruta[monthKey] += effectiveIncomeAmount(entry)
      continue
    }

    // EXPENSE — mesma regra do HUB: só despesas confirmadas (paid_date preenchido)
    if (!entry.paid_date) continue

    const balde = baldeDaDespesa(entry)
    if (balde === null) continue

    if (balde === 'custoProduto') {
      // Para Lucro Real / Simples Híbrido: separa impostos recuperáveis do custo líquido
      const hasLrBreakdown = entry.valor_icms != null || entry.valor_pis != null || entry.valor_cofins != null
        || entry.valor_ipi != null || entry.valor_cbs != null || entry.valor_ibs != null
      // o CBS e o IBS em teste (vencimento até 28/02/2027) não abatem: ficam no custo líquido (dono do produto, 30/12/2026)
      const { cbs: cbsReal, ibs: ibsReal } = semCbsIbsEmTeste({ cbs: entry.valor_cbs, ibs: entry.valor_ibs }, entry.due_date)
      const taxSum = hasLrBreakdown
        ? (Number(entry.valor_icms) || 0) + (Number(entry.valor_pis) || 0) + (Number(entry.valor_cofins) || 0)
          + (Number(entry.valor_ipi) || 0) + (Number(cbsReal) || 0) + (Number(ibsReal) || 0)
        : 0
      data.custoProduto[monthKey] += entry.amount - taxSum
      if (taxSum > 0) {
        data.impostosRecuperaveisCusto[monthKey] += taxSum
        // os dois grupos: por dentro (ICMS, PIS, COFINS) e por fora (IPI, CBS, IBS)
        data.impostosRecuperaveisCustoPorDentro[monthKey] += (Number(entry.valor_icms) || 0) + (Number(entry.valor_pis) || 0) + (Number(entry.valor_cofins) || 0)
        data.impostosRecuperaveisCustoPorFora[monthKey] += (Number(entry.valor_ipi) || 0) + (Number(cbsReal) || 0) + (Number(ibsReal) || 0)
      }
      continue
    }

    data[balde][monthKey] += entry.amount
    // O detalhe por SUBCATEGORIA do compromisso (§6.4): só as categorias do bloco; o grupo AMORTIZACAO com outra categoria soma só o total.
    if (balde === 'compromissosFinanceiros' && ehCompromissoFinanceiro(entry.expense_category)) {
      const rotulo = entry.expense_category as string
      if (!data.compromissoPorCategoria[rotulo]) {
        data.compromissoPorCategoria[rotulo] = { ...EMPTY_MONTHS }
      }
      data.compromissoPorCategoria[rotulo][monthKey] += entry.amount
    }
  }

  // O CRÉDITO DO LIVRO NOVO, no mês da competência: sai do custo líquido e entra nos impostos recuperáveis, como o crédito das notas antigas
  // acima. A soma dos dois (o custo de aquisição) não muda no mês; o que muda é a separação entre custo líquido e crédito.
  for (const [mesIso, tributos] of Object.entries(livro?.porMes ?? {})) {
    if (mesIso.slice(0, 4) !== String(livro?.ano)) continue
    const monthKey = MONTH_INDEX_TO_KEY[parseInt(mesIso.slice(5, 7), 10) - 1]
    if (!monthKey) continue
    const credito = creditoRecuperavelDaCompra(tributos, livro?.regime)
    if (credito === 0) continue
    data.custoProduto[monthKey] -= credito
    data.impostosRecuperaveisCusto[monthKey] += credito
    for (const d of detalheDoCreditoPorGrupo(tributos, livro?.regime)) {
      if (d.key === GRUPOS_DO_CREDITO.porDentro.key) data.impostosRecuperaveisCustoPorDentro[monthKey] += d.valor
      if (d.key === GRUPOS_DO_CREDITO.porFora.key) data.impostosRecuperaveisCustoPorFora[monthKey] += d.valor
    }
  }

  // CRÉDITOS SOBRE DESPESAS (dono do produto, 28/12/2026): o crédito de cada despesa sai da linha onde ela caiu (`baldeDaDespesa`, a mesma
  // escolha do laço) e entra na seção, no mês da competência. A despesa que não compõe a demonstração (LUCRO) não tem de onde o crédito sair, e
  // ele não entra. A conta que caiu no custo dos produtos pela CATEGORIA (Fornecedores num grupo de despesa) sai do custo líquido.
  const baldeDoCredito = (d: { grupo: string; categoria: string | null; descricao: string | null }) =>
    baldeDaDespesa({ expense_group: d.grupo, expense_category: d.categoria, description: d.descricao })
  const secao = montarSecaoDeCreditosSobreDespesas((livro?.despesas ?? []).filter((d) => baldeDoCredito(d) !== null), livro?.regime, (mesIso) =>
    mesIso.slice(0, 4) === String(livro?.ano) ? MONTH_INDEX_TO_KEY[parseInt(mesIso.slice(5, 7), 10) - 1] ?? null : null)
  for (const a of secao.abatimentos) {
    const balde = baldeDoCredito(a)
    if (balde === null) continue
    const mes = a.mes as keyof MonthlyValues
    data[balde][mes] -= a.credito
    if (balde === 'compromissosFinanceiros' && a.categoria && data.compromissoPorCategoria[a.categoria]) data.compromissoPorCategoria[a.categoria][mes] -= a.credito
  }
  for (const [mesChave, linhas] of Object.entries(secao.linhasPorMes)) {
    const mes = mesChave as keyof MonthlyValues
    for (const l of linhas) {
      if (l.total) data.creditosSobreDespesas[mes] += l.valor
      if (l.key === LINHAS_DA_SECAO.porDentro.key) data.creditosSobreDespesasPorDentro[mes] += l.valor
      if (l.key === LINHAS_DA_SECAO.porFora.key) data.creditosSobreDespesasPorFora[mes] += l.valor
    }
  }

  return data
}

// ── DRE Builders ──

function buildRow(
  key: string,
  label: string,
  values: MonthlyValues,
  receitaBruta: MonthlyValues,
  opts?: Partial<DreRow>,
): DreRow {
  const total = totalOfMonths(values)
  return {
    key,
    label,
    values,
    total,
    pctOfRL: pctMonths(values, receitaBruta),
    ...opts,
  }
}

/**
 * A LINHA "CRÉDITOS SOBRE DESPESAS" NAS DESPESAS OPERACIONAIS — dono do produto, 28/12/2026.
 *
 * O crédito do livro de toda despesa que o gera (fixa, variável, financeira…) saiu da linha dela, que mostra o custo líquido, e fica aqui,
 * agrupado, com o detalhe por dentro × por fora. A linha soma nas Despesas Operacionais: o Lucro Líquido não muda (líquido + crédito = o pago).
 * O crédito de uma despesa financeira sobe para cá, acima do Lucro Operacional, para que a seção agrupe tudo, como o dono do produto pediu;
 * o Resultado Financeiro e o Lucro Líquido não mudam.
 *
 * Sem crédito, nenhuma linha (`ausente-vs-falso.md`): a demonstração fica idêntica à de antes. UMA função para as três variantes
 * (`copia-divergente.md`). Devolve o valor que a variante soma nas Despesas Operacionais.
 */
function pushCreditosSobreDespesas(rows: DreRow[], agg: AggregatedData, baseAV: MonthlyValues): MonthlyValues {
  if (MONTH_KEYS.every((k) => agg.creditosSobreDespesas[k] === 0)) return agg.creditosSobreDespesas
  rows.push(buildRow('desp_creditos', LINHAS_DA_SECAO.total.label, agg.creditosSobreDespesas, baseAV, { indent: 2 }))
  if (MONTH_KEYS.some((k) => agg.creditosSobreDespesasPorDentro[k] !== 0)) {
    rows.push(buildRow('desp_creditos_por_dentro', 'Por dentro (ICMS, PIS/COFINS)', agg.creditosSobreDespesasPorDentro, baseAV, { indent: 3 }))
  }
  if (MONTH_KEYS.some((k) => agg.creditosSobreDespesasPorFora[k] !== 0)) {
    rows.push(buildRow('desp_creditos_por_fora', 'Por fora (IPI, CBS, IBS)', agg.creditosSobreDespesasPorFora, baseAV, { indent: 3 }))
  }
  return agg.creditosSobreDespesas
}

/**
 * A LINHA DOS COMPROMISSOS FINANCEIROS NO DRE — §B e §C do adendo de 02/10/2026.
 *
 * >>> O §5 DO COMANDO ESTAVA ERRADO, E O ADENDO O CORRIGE <<<
 *
 * O §5 mandava pôr a linha "depois do IRPJ/CSLL". **Esta DRE não tem linha de IRPJ/CSLL** — o
 * comentário do próprio arquivo diz, na variante do Lucro Real: *"Lucro Líquido (sem estimativa
 * de IRPJ/CSLL — usa apenas valores reais do HUB)"*. A ordem correta é a que JÁ ESTAVA no
 * arquivo, no lugar onde a amortização ficava:
 *
 *     (=) Lucro Operacional (EBITDA/EBIT)
 *     (−) Despesas Financeiras              ← JUROS
 *     (=) Resultado Financeiro
 *     (−) Compromissos Financeiros          ← PRINCIPAL, AQUI
 *     (=) Lucro Líquido
 *     (−) Investimentos (saem do lucro)
 *     (=) Sobra após Investimentos
 *
 * Os Investimentos NÃO se movem: continuam abaixo do Lucro Líquido, porque é dele que saem.
 *
 * >>> A LINHA É DA CATEGORIA, NÃO DE UMA SUBCATEGORIA — §B <<<
 *
 * Ela dizia "Amortização de Dívida (principal)". Amortização é UMA das cinco subcategorias, ao
 * lado de Financiamentos, Empréstimos, Consórcios e Aplicações — ela não dá nome à linha. O
 * valor da linha é a soma das CINCO, e cada uma aparece indentada abaixo.
 *
 * >>> DUAS LINHAS VIZINHAS COM "FINANCEIR-", E ELAS SÃO COISAS DIFERENTES — §D <<<
 *
 * "Despesas Financeiras" é JUROS; "Compromissos Financeiros" é PRINCIPAL. O sistema já separa
 * as duas quando a parcela vem junta (`separarJurosEPrincipal`), e a linha tem de deixar isso
 * legível — não basta o rótulo. Daí o `ajuda`, que vira tooltip ao lado do texto.
 *
 * >>> O VALOR SOMA O GRUPO `AMORTIZACAO` TAMBÉM, e isso não é zelo decorativo <<<
 *
 * As cinco categorias chegam por `compromissosFinanceiros` (reconhecidas pela CATEGORIA). O
 * balde `amortizacao` guarda o que vier com `expense_group = 'AMORTIZACAO'` e uma categoria
 * FORA do bloco — zero lançamentos hoje. Não somá-lo faria esse valor desaparecer da
 * demonstração junto com a linha antiga, sem erro nenhum, que é a armadilha que o `default` do
 * switch descreve.
 *
 * >>> UMA FUNÇÃO PARA AS TRÊS VARIANTES, E NÃO O BLOCO COPIADO TRÊS VEZES <<<
 *
 * A amortização e o investimento foram escritos três vezes, e o comentário de cada um registra
 * o risco: *"omiti-la numa delas faria o mesmo valor sumir só para um regime"*. É
 * `copia-divergente.md`, e o remédio dela não é conferir as três — é ter uma. Acrescentar uma
 * subcategoria passa a valer para os três regimes de uma vez.
 *
 * Devolve o valor da linha, que é o que a variante subtrai para chegar ao Lucro Líquido.
 */
function pushCompromissosFinanceiros(
  rows: DreRow[],
  agg: AggregatedData,
  baseAV: MonthlyValues,
): MonthlyValues {
  /*
    >>> UM TERMO, E NÃO A SOMA DE DOIS — 02/10/2026 <<<

    Esta linha somava `compromissosFinanceiros + amortizacao`. A soma era o sintoma de que as
    cinco subcategorias continuavam espalhadas em dois grupos técnicos, com o total remendando
    por cima. Formulação do dono do produto, registrada como está:

      > Se a implementação ainda precisa somar "as categorias do bloco" mais "o grupo
      > AMORTIZACAO", é porque as cinco não foram para um grupo só. (…) Depois da rodada tem que
      > existir um grupo, com as cinco dentro. Nada de somar dois.

    Agora existe um grupo, e o balde `amortizacao` deixou de existir: o `case 'AMORTIZACAO'` do
    agregador soma no balde do bloco, para que dado legado não desapareça da demonstração.
  */
  const total = agg.compromissosFinanceiros

  rows.push(buildRow(
    'compromissos_financeiros',
    `(-) ${LABEL_DO_BLOCO} — já considerados na formação do preço`,
    total, baseAV, {
      sign: '-',
      ajuda: 'Aqui entra o PRINCIPAL: amortização de dívida, parcela de financiamento, '
        + 'empréstimo, consórcio e aporte programado. Eles vencem mesmo sem venda, e por isso o '
        + 'preço já os cobre. Os JUROS dessas mesmas parcelas estão na linha de cima, em '
        + 'Despesas Financeiras — o sistema separa as duas partes quando a parcela vem junta.',
    },
  ))

  // As SUBCATEGORIAS, na ordem do bloco e só as que têm lançamento. A ordem vem da fonte
  // única: alfabética faria "Amortização de Dívida" e "Aplicações" trocarem de lugar conforme
  // o acento, e a leitura do bloco deixaria de ser estável. Sem lançamento não há linha — uma
  // de R$ 0,00 afirmaria que a empresa não tem aquele compromisso (`ausente-vs-falso.md`).
  for (const c of CATEGORIAS_DO_BLOCO) {
    const valores = agg.compromissoPorCategoria[c.category]
    if (!valores) continue
    rows.push(buildRow(`compromisso_${c.category}`, c.category, valores, baseAV, { indent: 2 }))
  }

  return total
}

export function buildDreLucroRealPresumido(
  agg: AggregatedData,
  _calcType: CalcType,
  taxRegime: TaxRegime,
): DreRow[] {
  const rows: DreRow[] = []

  const receitaBruta = agg.receitaBruta
  /** A RÉGUA da análise vertical. Uma só, nas três variantes: o faturamento do Hub. */
  const baseAV = receitaBruta
  const isLrOrHibrido = taxRegime === 'LUCRO_REAL' || taxRegime === 'SIMPLES_HIBRIDO'

  if (isLrOrHibrido) {
    // ── Seção de cabeçalho: Faturamento Total = total do Hub (valor dos lançamentos de receita) ──
    // Faturamento Total agora é o próprio receitaBruta (valor total do Hub, sem somar impostos por fora)
    // A RÉGUA passa a ser esta linha, então ela EXIBE o percentual — 100,00% por definição.
    // O `pctOfRL: undefined` daqui saiu: ele existia porque a régua era outra linha, e manter
    // a linha de 100% sem percentual deixaria a demonstração sem dizer qual é a base.
    rows.push(buildRow('faturamento_total', 'Faturamento Total', receitaBruta, baseAV, { isHeader: true, sign: '+' }))

    const totalDeducoes = sumMonths(agg.imposto, agg.atividadesTerceirizadas)
    rows.push({ ...buildRow('deducoes_header', '(-) Deduções Tributárias Sobre Receita', totalDeducoes, receitaBruta, { sign: '-' }), pctOfRL: undefined })
    rows.push({ ...buildRow('impostos_por_fora', 'Impostos por fora sobre faturamento', agg.imposto, receitaBruta, { indent: 1, sign: '-' }), pctOfRL: undefined })
    rows.push({ ...buildRow('atividades_entrega', 'Atividades operacionais de entrega', agg.atividadesTerceirizadas, receitaBruta, { indent: 1, sign: '-' }), pctOfRL: undefined })
  }

  // ══════════════════════════════════════════════════════════════════════════════════════
  // DUAS COISAS QUE ERAM UMA SÓ — uniformização da análise vertical, 17/09/2026
  // ══════════════════════════════════════════════════════════════════════════════════════
  //
  // Decisão do dono do produto: **as TRÊS variantes usam o FATURAMENTO TOTAL como 100%.**
  //
  // O `receitaBrutaBase` fazia DOIS trabalhos ao mesmo tempo, e era isso que impedia a
  // uniformização de ser o que ela parecia:
  //
  //   1. a RÉGUA dos percentuais — o 4º argumento de todo `buildRow`;
  //   2. o ponto de partida da ARITMÉTICA — `receitaAposDevolucoes` sai dele, e daí cascateia
  //      até o Lucro Líquido.
  //
  // MEDIDO antes de escrever, com a fixture de 100.000 de faturamento: apagar o condicional,
  // como a leitura literal pedia, levaria o **Lucro Líquido do LR de R$ 46.700,00 para
  // R$ 52.500,00** — +R$ 5.800,00, exatamente `imposto 5.000 + terceirizadas 800`, que no
  // LR são deduzidos SÓ aqui e em mais lugar nenhum. Não seria mudança de percentual: seria
  // a demonstração deixar de deduzir dois grupos.
  //
  // A instrução dizia as duas coisas — "o condicional sai" E "os valores em R$ não mudam" —
  // e as duas só são verdade se os papéis forem SEPARADOS. É o que está feito abaixo.
  //
  // Consequência na tela, e ela é a resposta à pergunta de quem decidiu: `faturamento_total`
  // e `receita_bruta` continuam números DIFERENTES no LR (100.000 contra 94.200), então não
  // há duas linhas iguais com nomes diferentes. A linha de 100% passa a ser o Faturamento
  // Total, e a Receita Bruta passa a exibir a sua fração dele.

  // O ponto de partida da ARITMÉTICA. No LR/Híbrido o faturamento entra líquido dos tributos
  // por fora e das atividades de entrega, que o bloco de cabeçalho acima deduz — e que NÃO
  // são deduzidos em nenhum outro ponto desta variante.
  const receitaBrutaBase = isLrOrHibrido
    ? subtractMonths(receitaBruta, sumMonths(agg.imposto, agg.atividadesTerceirizadas))
    : receitaBruta
  rows.push(buildRow('receita_bruta', 'Receita Bruta', receitaBrutaBase, baseAV, { isHeader: true, sign: '+' }))

  // (-) DEVOLUÇÕES E DEDUÇÕES DA RECEITA — LINHA PRÓPRIA, LOGO APÓS A RECEITA BRUTA.
  //
  // Devolução é ESTORNO DE RECEITA, não tributo: ela reduz o faturamento antes de qualquer
  // dedução tributária, e NÃO é subitem delas. Por isso vem aqui e SEM `indent`.
  //
  // CORREÇÃO DE POSIÇÃO E AGRUPAMENTO, e o descuido é de 09/09/2026 — MEU, do #58, não uma
  // decisão sob regra da época: a linha nasceu naquele dia e eu a inseri no ponto
  // SINTATICAMENTE CONVENIENTE (logo antes do subtotal) sem decidir a ordem contábil, e com
  // `indent: 1`, que a fazia parecer filha do bloco tributário. Não havia critério anterior a
  // respeitar.
  //
  // O MODELO é `buildDrePresumidoRET`, que já estava certo desde o LP-RET-013: lá a linha vem
  // imediatamente depois da Receita Bruta. Essa variante NÃO É TOCADA aqui.
  rows.push(buildRow('deducoes_devolucoes', '(-) Devoluções e Deduções da Receita', agg.deducaoReceita, baseAV, { sign: '-' }))

  // (-) REPASSE — LINHA PRÓPRIA, NO MESMO BLOCO DAS DEVOLUÇÕES E NUNCA SOMADA A ELAS.
  //
  // Repasse é valor que ATRAVESSA a empresa: a venda aconteceu, o dinheiro entrou pela receita
  // bruta, e o valor pertence a terceiro. Devolução é o oposto — uma venda que SE DESFEZ.
  // Somar as duas apagaria a distinção; por isso mesmo bloco, linhas separadas.
  //
  // ASSIMETRIA CONHECIDA, e ela é de desenho: esta linha zera o repasse do RESULTADO, não do
  // FATURAMENTO. A entrada continua chegando inteira pela receita bruta, porque o `continue`
  // do INCOME em `aggregateEntries` corta antes do `switch` e nenhum INCOME é lido por grupo.
  // Os números e as duas alternativas estão em
  // `docs/registros/o-repasse-entra-inteiro-pela-receita.md`.
  rows.push(buildRow('repasse', '(-) Repasse de mercadorias', agg.repasse, baseAV, { sign: '-' }))

  const receitaAposDevolucoes = subtractMonths(subtractMonths(receitaBrutaBase, agg.deducaoReceita), agg.repasse)

  let receitaLiquida: MonthlyValues
  if (isLrOrHibrido) {
    // (-) Impostos sobre a receita — Por dentro: ICMS Próprio, PIS, COFINS
    rows.push(buildRow('impostos_receita', '(-) Impostos sobre a receita', agg.impostoPorDentro, baseAV, { sign: '-', indent: 1 }))
    receitaLiquida = subtractMonths(receitaAposDevolucoes, agg.impostoPorDentro)
  } else {
    // Lucro Presumido: mantém comportamento anterior
    rows.push(buildRow('deducoes_trib_receita', '(-) Deduções Tributárias Sobre Receita', agg.imposto, baseAV, { sign: '-', indent: 1 }))
    receitaLiquida = subtractMonths(receitaAposDevolucoes, agg.imposto)
  }

  rows.push(buildRow('receita_liquida', '(=) Receita Líquida de Venda Interna', receitaLiquida, baseAV, { isSubtotal: true, sign: '=' }))

  // CMV — MO Produtiva sempre aparece como linha separada (independente do calcType)
  const custoProdutos = agg.custoProduto
  const cmvTotal = isLrOrHibrido
    ? sumMonths(sumMonths(custoProdutos, agg.impostosRecuperaveisCusto), agg.maoDeObraProdutiva)
    : sumMonths(custoProdutos, agg.maoDeObraProdutiva)
  rows.push(buildRow('cmv_header', '(-) Custos Líquido dos Produtos (CMV)', cmvTotal, baseAV, { sign: '-' }))
  rows.push(buildRow('cmv_custo_prod', 'Custo Líquido dos Produtos', custoProdutos, baseAV, { indent: 2 }))
  if (isLrOrHibrido) {
    rows.push(buildRow('cmv_impostos_rec', 'Custos dos Impostos Recuperáveis sobre Compras', agg.impostosRecuperaveisCusto, baseAV, { indent: 2 }))
    // Os dois grupos do crédito das compras (dono do produto, 28/12/2026). Só detalhe, e só quando há valor (`ausente-vs-falso.md`).
    if (MONTH_KEYS.some((k) => agg.impostosRecuperaveisCustoPorDentro[k] !== 0)) {
      rows.push(buildRow('cmv_impostos_rec_por_dentro', 'Por dentro (ICMS, PIS/COFINS)', agg.impostosRecuperaveisCustoPorDentro, baseAV, { indent: 3 }))
    }
    if (MONTH_KEYS.some((k) => agg.impostosRecuperaveisCustoPorFora[k] !== 0)) {
      rows.push(buildRow('cmv_impostos_rec_por_fora', 'Por fora (IPI, CBS, IBS)', agg.impostosRecuperaveisCustoPorFora, baseAV, { indent: 3 }))
    }
  }
  rows.push(buildRow('cmv_mo_direta', 'Custo Mão de Obra Direta (Produtiva)', agg.maoDeObraProdutiva, baseAV, { indent: 2 }))

  // Lucro Bruto
  const lucroBruto = subtractMonths(receitaLiquida, cmvTotal)
  rows.push(buildRow('lucro_bruto', '(=) Lucro Bruto', lucroBruto, baseAV, { isSubtotal: true, sign: '=' }))

  // Despesas Operacionais — MO Indireta/Administrativa (exclui MO Produtiva que já está no CMV)
  const moIndireta = sumMonths(agg.maoDeObraAdministrativa, agg.maoDeObra)
  const despesasOp = sumMonths(sumMonths(sumMonths(sumMonths(sumMonths(moIndireta, agg.despesaFixa), agg.despesaVariavel), agg.comissoes), agg.reservaTecnica), agg.creditosSobreDespesas)
  rows.push(buildRow('desp_op_header', '(-) Despesas Operacionais', despesasOp, baseAV, { sign: '-' }))
  rows.push(buildRow('desp_mo_indireta', 'Despesa MO Indireta', moIndireta, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_fixa', 'Despesa Fixa', agg.despesaFixa, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_variavel', 'Despesa Variável', agg.despesaVariavel, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_comissoes', 'Comissões', agg.comissoes, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_reserva_tecnica', 'RT — Comissão Reserva Técnica', agg.reservaTecnica, baseAV, { indent: 2 }))
  pushCreditosSobreDespesas(rows, agg, baseAV)

  // Lucro Operacional (EBITDA/EBIT)
  const lucroOperacional = subtractMonths(lucroBruto, despesasOp)
  rows.push(buildRow('lucro_operacional', '(=) Lucro Operacional (EBITDA/EBIT)', lucroOperacional, baseAV, { isSubtotal: true, sign: '=' }))

  // Despesas Financeiras
  rows.push(buildRow('desp_financeira', '(-) Despesas Financeiras', agg.despesaFinanceira, baseAV, { sign: '-' }))

  // Resultado Financeiro
  const resultadoFinanceiro = subtractMonths(lucroOperacional, agg.despesaFinanceira)
  rows.push(buildRow('resultado_financeiro', '(=) Resultado Financeiro', resultadoFinanceiro, baseAV, { isSubtotal: true, sign: '=' }))

  // AMORTIZAÇÃO — depois do resultado operacional, porque pagamento de PRINCIPAL de dívida NÃO
  // é despesa operacional. A regra é DO NEGÓCIO, não do regime: a linha existe nas TRÊS
  // variantes. Omiti-la numa delas faria o mesmo valor sumir só para um regime — que é a
  // divergência que `copia-divergente.md` descreve.
  // >>> A LINHA DA CATEGORIA, NO LUGAR ONDE A AMORTIZAÇÃO FICAVA — §B e §C do adendo <<<
  //
  // Ela era "(-) Amortização de Dívida (principal)", que é UMA das cinco subcategorias dando
  // nome à linha. Agora é a linha de Compromissos Financeiros, com as cinco indentadas abaixo.
  // A POSIÇÃO não muda: depois do Resultado Financeiro e ANTES do Lucro Líquido, que é onde a
  // amortização já estava — pagamento de PRINCIPAL não é despesa operacional.
  //
  // A regra é DO NEGÓCIO, não do regime: a linha existe nas TRÊS variantes, e por isso o bloco
  // é UMA função. Omiti-la numa delas faria o mesmo valor sumir só para um regime
  // (`copia-divergente.md`), e é o risco que o comentário antigo já avisava.
  const compromissosLr = pushCompromissosFinanceiros(rows, agg, baseAV)

  // Lucro Líquido (sem estimativa de IRPJ/CSLL — usa apenas valores reais do HUB)
  const lucroLiquidoLr = subtractMonths(resultadoFinanceiro, compromissosLr)
  rows.push(buildRow('lucro_liquido', '(=) Lucro Líquido', lucroLiquidoLr, baseAV, { isTotal: true, sign: '=' }))

  // INVESTIMENTO — DEPOIS do lucro, porque é dele que sai. A regra é DO NEGÓCIO, não do
  // regime: a linha existe nas TRÊS variantes, como a amortização. Omiti-la numa delas faria
  // o mesmo valor sumir só para um regime — `copia-divergente.md`.
  rows.push(buildRow('investimento', '(-) Investimentos (saem do lucro)', agg.investimento, baseAV, { sign: '-' }))
  rows.push(buildRow('sobra_apos_investimento', '(=) Sobra após Investimentos', subtractMonths(lucroLiquidoLr, agg.investimento), baseAV, { isSubtotal: true, sign: '=' }))

  return rows
}

export function buildDrePresumidoRET(agg: AggregatedData): DreRow[] {
  // LP-RET-009: DRE completa LP RET seguindo NBC TG 26
  // LP-RET-013: Inclui deduções de receita (INSS retido + ISS retido pelo tomador)
  const rows: DreRow[] = []

  const receitaBruta = agg.receitaBruta
  // A MESMA régua das outras duas variantes — ver o bloco em `buildDreLucroRealPresumido`.
  const baseAV = receitaBruta
  rows.push(buildRow('receita_bruta', 'Receita Bruta de Serviços/Obras', receitaBruta, baseAV, { isHeader: true, sign: '+' }))

  // Deduções da Receita Bruta (INSS retido na fonte + ISS retido pelo tomador)
  const deducoesReceita = agg.deducaoReceita
  // Esta variante JÁ tinha a linha — o rótulo passa a nomear as devoluções, que agora entram
  // aqui pelo mesmo grupo `DEDUCAO_RECEITA` das retenções na fonte.
  rows.push(buildRow('deducoes_receita', '(-) Devoluções e Deduções da Receita Bruta', deducoesReceita, baseAV, { sign: '-', indent: 1 }))
  rows.push(buildRow('inss_retido', '(-) INSS Retido na Fonte (11%)', { ...EMPTY_MONTHS }, baseAV, { sign: '-', indent: 2 }))
  rows.push(buildRow('iss_retido', '(-) ISS Retido pelo Tomador', { ...EMPTY_MONTHS }, baseAV, { sign: '-', indent: 2 }))

  // (-) REPASSE — LINHA PRÓPRIA, NO MESMO BLOCO DAS DEVOLUÇÕES E NUNCA SOMADA A ELAS.
  //
  // Repasse é valor que ATRAVESSA a empresa: a venda aconteceu, o dinheiro entrou pela receita
  // bruta, e o valor pertence a terceiro. Devolução é o oposto — uma venda que SE DESFEZ.
  // Somar as duas apagaria a distinção; por isso mesmo bloco, linhas separadas.
  //
  // ASSIMETRIA CONHECIDA, e ela é de desenho: esta linha zera o repasse do RESULTADO, não do
  // FATURAMENTO. A entrada continua chegando inteira pela receita bruta, porque o `continue`
  // do INCOME em `aggregateEntries` corta antes do `switch` e nenhum INCOME é lido por grupo.
  // Os números e as duas alternativas estão em
  // `docs/registros/o-repasse-entra-inteiro-pela-receita.md`.
  rows.push(buildRow('repasse', '(-) Repasse de mercadorias', agg.repasse, baseAV, { sign: '-', indent: 1 }))

  const receitaLiquida = subtractMonths(subtractMonths(receitaBruta, deducoesReceita), agg.repasse)
  rows.push(buildRow('receita_liquida', '(=) Receita Líquida de Serviços/Obras', receitaLiquida, baseAV, { isSubtotal: true, sign: '=' }))

  // Custos Diretos (CPV — Custo dos Serviços Prestados)
  const retPago = agg.imposto
  const folha = sumMonths(sumMonths(agg.maoDeObraProdutiva, agg.maoDeObraAdministrativa), agg.maoDeObra)
  const custosDiretos = sumMonths(sumMonths(retPago, agg.custoProduto), folha)
  rows.push(buildRow('custos_diretos', '(-) Custos Diretos (CPV)', custosDiretos, baseAV, { sign: '-' }))
  rows.push(buildRow('ret_pago', 'RET — IRPJ+CSLL+PIS+COFINS (DARF 1068)', retPago, baseAV, { indent: 2 }))
  rows.push(buildRow('materiais_obra', 'Materiais e Insumos de Obra', agg.custoProduto, baseAV, { indent: 2 }))
  rows.push(buildRow('folha_ret', 'Mão de Obra Direta + Folha', folha, baseAV, { indent: 2 }))

  const resultadoBruto = subtractMonths(receitaLiquida, custosDiretos)
  rows.push(buildRow('resultado_bruto', '(=) Resultado Bruto (Margem Bruta)', resultadoBruto, baseAV, { isSubtotal: true, sign: '=' }))

  // Despesas Operacionais
  const despesasOp = sumMonths(sumMonths(sumMonths(sumMonths(agg.despesaFixa, agg.despesaVariavel), agg.comissoes), agg.reservaTecnica), agg.creditosSobreDespesas)
  rows.push(buildRow('desp_op', '(-) Despesas Operacionais', despesasOp, baseAV, { sign: '-' }))
  rows.push(buildRow('desp_fixa', 'Despesas Administrativas e Fixas', agg.despesaFixa, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_variavel', 'Despesas Variáveis e Subempreitada', agg.despesaVariavel, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_comissoes', 'Comissões', agg.comissoes, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_reserva_tecnica', 'RT — Comissão Reserva Técnica', agg.reservaTecnica, baseAV, { indent: 2 }))
  pushCreditosSobreDespesas(rows, agg, baseAV)

  const resultadoAntesImposto = subtractMonths(resultadoBruto, despesasOp)
  rows.push(buildRow('resultado_antes_imposto', '(=) Resultado Antes dos Impostos sobre o Lucro', resultadoAntesImposto, baseAV, { isSubtotal: true, sign: '=' }))

  rows.push(buildRow('desp_financeira', '(-) Despesas Financeiras', agg.despesaFinanceira, baseAV, { sign: '-' }))

  // AMORTIZAÇÃO — depois do resultado operacional, porque pagamento de PRINCIPAL de dívida NÃO
  // é despesa operacional. A regra é DO NEGÓCIO, não do regime: a linha existe nas TRÊS
  // variantes. Omiti-la numa delas faria o mesmo valor sumir só para um regime — que é a
  // divergência que `copia-divergente.md` descreve.
  // >>> A LINHA DA CATEGORIA, NO LUGAR ONDE A AMORTIZAÇÃO FICAVA — §B e §C do adendo <<<
  //
  // Ela era "(-) Amortização de Dívida (principal)", que é UMA das cinco subcategorias dando
  // nome à linha. Agora é a linha de Compromissos Financeiros, com as cinco indentadas abaixo.
  // A POSIÇÃO não muda: depois do Resultado Financeiro e ANTES do Lucro Líquido, que é onde a
  // amortização já estava — pagamento de PRINCIPAL não é despesa operacional.
  //
  // A regra é DO NEGÓCIO, não do regime: a linha existe nas TRÊS variantes, e por isso o bloco
  // é UMA função. Omiti-la numa delas faria o mesmo valor sumir só para um regime
  // (`copia-divergente.md`), e é o risco que o comentário antigo já avisava.
  const compromissos = pushCompromissosFinanceiros(rows, agg, baseAV)

  const lucroLiquido = subtractMonths(
    subtractMonths(resultadoAntesImposto, agg.despesaFinanceira),
    compromissos,
  )
  rows.push(buildRow('lucro_liquido', '(=) Lucro/Prejuízo Líquido do Período', lucroLiquido, baseAV, { isTotal: true, sign: '=' }))

  // INVESTIMENTO — DEPOIS do lucro, porque é dele que sai. A regra é DO NEGÓCIO, não do
  // regime: a linha existe nas TRÊS variantes, como a amortização. Omiti-la numa delas faria
  // o mesmo valor sumir só para um regime — `copia-divergente.md`.
  rows.push(buildRow('investimento', '(-) Investimentos (saem do lucro)', agg.investimento, baseAV, { sign: '-' }))
  rows.push(buildRow('sobra_apos_investimento', '(=) Sobra após Investimentos', subtractMonths(lucroLiquido, agg.investimento), baseAV, { isSubtotal: true, sign: '=' }))

  return rows
}

export function buildDreSimplesNacional(agg: AggregatedData, _calcType: CalcType): DreRow[] {
  const rows: DreRow[] = []

  const receitaBruta = agg.receitaBruta
  // A MESMA régua das outras duas variantes — ver o bloco em `buildDreLucroRealPresumido`.
  const baseAV = receitaBruta
  rows.push(buildRow('receita_bruta', 'Receita Bruta', receitaBruta, baseAV, { isHeader: true, sign: '+' }))

  // (-) DEVOLUÇÕES E DEDUÇÕES DA RECEITA — LINHA PRÓPRIA, LOGO APÓS A RECEITA BRUTA.
  //
  // Devolução é ESTORNO DE RECEITA, não tributo: ela reduz o faturamento antes de qualquer
  // dedução tributária, e NÃO é subitem delas. Por isso vem aqui e SEM `indent`.
  //
  // CORREÇÃO DE POSIÇÃO E AGRUPAMENTO, e o descuido é de 09/09/2026 — MEU, do #58, não uma
  // decisão sob regra da época: a linha nasceu naquele dia e eu a inseri no ponto
  // SINTATICAMENTE CONVENIENTE (logo antes do subtotal) sem decidir a ordem contábil, e com
  // `indent: 1`, que a fazia parecer filha do bloco tributário. Não havia critério anterior a
  // respeitar.
  //
  // O MODELO é `buildDrePresumidoRET`, que já estava certo desde o LP-RET-013: lá a linha vem
  // imediatamente depois da Receita Bruta. Essa variante NÃO É TOCADA aqui.
  rows.push(buildRow('deducoes_devolucoes', '(-) Devoluções e Deduções da Receita', agg.deducaoReceita, baseAV, { sign: '-' }))

  // (-) REPASSE — LINHA PRÓPRIA, NO MESMO BLOCO DAS DEVOLUÇÕES E NUNCA SOMADA A ELAS.
  //
  // Repasse é valor que ATRAVESSA a empresa: a venda aconteceu, o dinheiro entrou pela receita
  // bruta, e o valor pertence a terceiro. Devolução é o oposto — uma venda que SE DESFEZ.
  // Somar as duas apagaria a distinção; por isso mesmo bloco, linhas separadas.
  //
  // ASSIMETRIA CONHECIDA, e ela é de desenho: esta linha zera o repasse do RESULTADO, não do
  // FATURAMENTO. A entrada continua chegando inteira pela receita bruta, porque o `continue`
  // do INCOME em `aggregateEntries` corta antes do `switch` e nenhum INCOME é lido por grupo.
  // Os números e as duas alternativas estão em
  // `docs/registros/o-repasse-entra-inteiro-pela-receita.md`.
  rows.push(buildRow('repasse', '(-) Repasse de mercadorias', agg.repasse, baseAV, { sign: '-' }))

  // DAS — usa valores reais pagos do HUB (expense_group IMPOSTO / REGIME_TRIBUTARIO)
  const das = { ...agg.imposto }

  // Deduções tributárias = DAS (incluído dentro da Receita Bruta)
  rows.push(buildRow('deducoes_trib', '(-) Deduções Tributárias', das, baseAV, { sign: '-', indent: 1 }))
  rows.push(buildRow('das', '(-) DAS / Impostos do Regime (pago)', das, baseAV, { sign: '-', indent: 2 }))

  const receitaLiquida = subtractMonths(subtractMonths(subtractMonths(receitaBruta, das), agg.deducaoReceita), agg.repasse)
  rows.push(buildRow('receita_liquida', '(=) Receita Líquida', receitaLiquida, baseAV, { isSubtotal: true, sign: '=' }))

  // CMV — MO Produtiva sempre aparece como linha separada (independente do calcType)
  const cmv = sumMonths(agg.custoProduto, agg.maoDeObraProdutiva)
  rows.push(buildRow('cmv', '(-) CMV (Custo Produtos + MO Direta)', cmv, baseAV, { sign: '-' }))
  rows.push(buildRow('cmv_custo_prod', 'Custo Produtos', agg.custoProduto, baseAV, { indent: 2 }))
  rows.push(buildRow('cmv_mo_direta', 'MO Direta (Produtiva)', agg.maoDeObraProdutiva, baseAV, { indent: 2 }))

  const lucroBruto = subtractMonths(receitaLiquida, cmv)
  rows.push(buildRow('lucro_bruto', '(=) Lucro Bruto', lucroBruto, baseAV, { isSubtotal: true, sign: '=' }))

  // Despesas Operacionais — MO Indireta/Administrativa (exclui MO Produtiva que já está no CMV)
  const moIndireta = sumMonths(agg.maoDeObraAdministrativa, agg.maoDeObra)

  const despesasOp = sumMonths(sumMonths(sumMonths(sumMonths(sumMonths(moIndireta, agg.despesaFixa), agg.despesaVariavel), agg.comissoes), agg.reservaTecnica), agg.creditosSobreDespesas)
  rows.push(buildRow('desp_op', '(-) Despesas Operacionais', despesasOp, baseAV, { sign: '-' }))
  rows.push(buildRow('desp_mo_indireta', 'MO Indireta', moIndireta, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_fixa', 'Despesa Fixa', agg.despesaFixa, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_variavel', 'Despesa Variável', agg.despesaVariavel, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_comissoes', 'Comissões', agg.comissoes, baseAV, { indent: 2 }))
  rows.push(buildRow('desp_reserva_tecnica', 'RT — Comissão Reserva Técnica', agg.reservaTecnica, baseAV, { indent: 2 }))
  pushCreditosSobreDespesas(rows, agg, baseAV)

  const lucroOperacional = subtractMonths(lucroBruto, despesasOp)
  rows.push(buildRow('lucro_operacional', '(=) Lucro Operacional', lucroOperacional, baseAV, { isSubtotal: true, sign: '=' }))

  rows.push(buildRow('desp_financeira', '(-) Despesas Financeiras', agg.despesaFinanceira, baseAV, { sign: '-' }))

  // AMORTIZAÇÃO — depois do resultado operacional, porque pagamento de PRINCIPAL de dívida NÃO
  // é despesa operacional. A regra é DO NEGÓCIO, não do regime: a linha existe nas TRÊS
  // variantes. Omiti-la numa delas faria o mesmo valor sumir só para um regime — que é a
  // divergência que `copia-divergente.md` descreve.
  // >>> A LINHA DA CATEGORIA, NO LUGAR ONDE A AMORTIZAÇÃO FICAVA — §B e §C do adendo <<<
  //
  // Ela era "(-) Amortização de Dívida (principal)", que é UMA das cinco subcategorias dando
  // nome à linha. Agora é a linha de Compromissos Financeiros, com as cinco indentadas abaixo.
  // A POSIÇÃO não muda: depois do Resultado Financeiro e ANTES do Lucro Líquido, que é onde a
  // amortização já estava — pagamento de PRINCIPAL não é despesa operacional.
  //
  // A regra é DO NEGÓCIO, não do regime: a linha existe nas TRÊS variantes, e por isso o bloco
  // é UMA função. Omiti-la numa delas faria o mesmo valor sumir só para um regime
  // (`copia-divergente.md`), e é o risco que o comentário antigo já avisava.
  const compromissos = pushCompromissosFinanceiros(rows, agg, baseAV)

  const lucroLiquido = subtractMonths(
    subtractMonths(lucroOperacional, agg.despesaFinanceira),
    compromissos,
  )
  rows.push(buildRow('lucro_liquido', '(=) Lucro Líquido', lucroLiquido, baseAV, { isTotal: true, sign: '=' }))

  // INVESTIMENTO — DEPOIS do lucro, porque é dele que sai. A regra é DO NEGÓCIO, não do
  // regime: a linha existe nas TRÊS variantes, como a amortização. Omiti-la numa delas faria
  // o mesmo valor sumir só para um regime — `copia-divergente.md`.
  rows.push(buildRow('investimento', '(-) Investimentos (saem do lucro)', agg.investimento, baseAV, { sign: '-' }))
  rows.push(buildRow('sobra_apos_investimento', '(=) Sobra após Investimentos', subtractMonths(lucroLiquido, agg.investimento), baseAV, { isSubtotal: true, sign: '=' }))

  return rows
}

// ── Determine DRE variant ──

/**
 * EXPORTADA em 11/10/2026 (XI-3.5 FASE C) para que o portão da grafia afirme qual DRE sai,
 * em vez de afirmar que a função existe. `teste-que-nao-exercita.md`.
 */
export function buildDre(
  agg: AggregatedData,
  taxRegime: TaxRegime,
  calcType: CalcType,
): DreRow[] {
  // D4: era `taxRegime === 'PRESUMIDO_RET' || taxRegime === 'LUCRO_PRESUMIDO_RET'`. Esta era a
  // CÓPIA CERTA ao lado das erradas — funcionava por testar as duas grafias. Com o tipo
  // unificado, a grafia errada é comparação com literal fora da união, isto é, erro de tipo.
  if (taxRegime === 'LUCRO_PRESUMIDO_RET') {
    return buildDrePresumidoRET(agg)
  }
  if (taxRegime === 'SIMPLES_NACIONAL' || taxRegime === 'MEI') {
    return buildDreSimplesNacional(agg, calcType)
  }
  // SIMPLES_HIBRIDO usa a mesma DRE do Lucro Real (espelho total)
  // Default: Lucro Real / Lucro Presumido
  return buildDreLucroRealPresumido(agg, calcType, taxRegime)
}

/**
 * EXPORTADA em 11/10/2026 (XI-3.5 FASE C) — ver a nota em `buildDre`.
 *
 * **Sem `default`, por decisão (D5).** O `default` que estava aqui dava APARÊNCIA de
 * exaustividade sem tê-la: com `| string` na união ele absorvia tudo, e a grafia do banco caía
 * nele — a tela exibia `Regime: LUCRO_PRESUMIDO_RET`. É `portao-que-nao-alcanca.md` num
 * `switch`: o portão parecia cobrir os seis casos e cobria zero. Sem `default`, um valor novo
 * no tipo quebra a compilação aqui.
 *
 * E `null` é tratado POR NOME, antes do `switch`: ele significa *regime não carregado*, e o
 * texto "Não definido" passa a ser decisão em vez de consequência de `'' || …`.
 */
export function getVariantLabel(taxRegime: TaxRegime | null): string {
  if (taxRegime === null) return 'Não definido'
  switch (taxRegime) {
    case 'LUCRO_REAL': return 'Lucro Real'
    case 'LUCRO_PRESUMIDO': return 'Lucro Presumido'
    case 'LUCRO_PRESUMIDO_RET': return 'Presumido RET'
    case 'SIMPLES_NACIONAL': return 'Simples Nacional'
    case 'SIMPLES_HIBRIDO': return 'Simples Híbrido'
    case 'MEI': return 'MEI'
  }
}

// ── Component ──

export default function DfcPage() {
  const { canView } = usePermissions()
  const { isMobile } = useDevice()
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [loading, setLoading] = useState(true)
  const [dreRows, setDreRows] = useState<DreRow[]>([])
  // D2 do XI-3.5 FASE C: era `useState<TaxRegime>('')`, e o `''` só compilava por causa do
  // `| string`. `''` é valor falso fingindo estado; `null` diz "não carregado"
  // (`ausente-vs-falso.md`). Os três leitores tratam `null` POR NOME, nunca por falsidade —
  // nenhum deles usa `taxRegime || '…'`.
  const [taxRegime, setTaxRegime] = useState<TaxRegime | null>(null)
  const [calcType, setCalcType] = useState<CalcType>('')
  const [error, setError] = useState<string | null>(null)
  const [avisoDoLivro, setAvisoDoLivro] = useState<string | null>(null)
  const [dfcExportModalOpen, setDfcExportModalOpen] = useState(false)
  const [periodType, setPeriodType] = useState<PeriodType>('trimestral')
  const [selectedMonth, setSelectedMonth] = useState(0)
  const [customRange, setCustomRange] = useState<[Dayjs, Dayjs] | null>(null)

  const customMonthRange = useMemo<[number, number] | null>(() => {
    if (!customRange) return null
    return [customRange[0].month(), customRange[1].month()]
  }, [customRange])

  const periodColumns = useMemo(
    () => getPeriodColumns(periodType, selectedMonth, customMonthRange),
    [periodType, selectedMonth, customMonthRange],
  )
  const showTotal = periodType !== 'mensal' && periodType !== 'anual'

  // Find reference rows for period-specific % calculation
  const receitaLiquidaRow = useMemo(() => dreRows.find(r => r.key === 'receita_liquida'), [dreRows])
  const receitaBrutaRow = useMemo(() => dreRows.find(r => r.key === 'receita_bruta'), [dreRows])

  const handleExportDfcPdf = async () => {
    if (dreRows.length === 0) return
    const pCols = getPeriodColumns(periodType, selectedMonth, customMonthRange)
    const periodHeaders = pCols.map(c => c.label)
    const headers = ['Descrição', ...periodHeaders, ...(showTotal ? ['Total'] : []), '% RL']
    const rows = dreRows.map((row) => {
      const periodValues = pCols.map((col) => {
        const v = aggregatePeriodValue(row.values, col.monthKeys)
        return v !== 0 ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'
      })
      const totalStr = showTotal
        ? (row.total !== 0 ? row.total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—')
        : null
      const pdfKeys: (keyof MonthlyValues)[] = pCols.flatMap(c => {
        if (isPeriodClosed(c, year)) return [...c.monthKeys] as (keyof MonthlyValues)[]
        if (isPeriodPartial(c, year)) return c.monthKeys.filter(k => {
          const mi = MONTH_KEYS.indexOf(k)
          return new Date() >= new Date(year, mi, 1)
        }) as (keyof MonthlyValues)[]
        return [] as (keyof MonthlyValues)[]
      })
      const pdfPct = computePeriodPct(row, pdfKeys, receitaBrutaRow, receitaLiquidaRow)
      const pctStr = pdfPct !== null ? `${pdfPct.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%` : '—'
      return [row.label, ...periodValues, ...(totalStr !== null ? [totalStr] : []), pctStr]
    })
    const regimeLabel = getVariantLabel(taxRegime)
    const calcLabel = calcType === 'INDUSTRIALIZATION' ? 'Industrialização' : calcType === 'RESALE' ? 'Revenda' : calcType === 'SERVICE' ? 'Serviço' : ''
    const periodLabel = periodType === 'trimestral' ? 'Trimestral' : periodType === 'semestral' ? 'Semestral' : periodType === 'anual' ? 'Anual' : `Mensal (${MONTH_LABELS[selectedMonth]})`
    const { exportTableToPdf } = await import('@/utils/export-generic-pdf')
    exportTableToPdf({
      title: `DRE — Análise Financeira — ${year} — ${periodLabel}`,
      subtitle: `Regime: ${regimeLabel} | Tipo: ${calcLabel}`,
      headers,
      rows,
      filename: `DRE_${year}_${periodLabel.replace(/\s+/g, '_')}_${regimeLabel.replace(/\s+/g, '_')}.pdf`,
      orientation: periodType === 'trimestral' ? 'landscape' : 'portrait',
      columnStyles: { 0: { halign: 'left', cellWidth: 60 } },
    })
  }

  const yearOptions = useMemo(() => {
    const years = []
    for (let y = currentYear - 2; y <= currentYear + 1; y++) years.push(y)
    return years
  }, [currentYear])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const tenantId = await getTenantId()
      if (!tenantId) { setError('Não foi possível identificar o tenant.'); return }

      const [entries, settings, livro] = await Promise.all([
        fetchYearEntries(tenantId, year),
        fetchTenantSettings(tenantId),
        buscarCreditosDoLivroPorMes(`${year}-01-01`, `${year}-12-31`),
      ])

      const regime = (settings?.tax_regime || 'SIMPLES_NACIONAL') as TaxRegime
      const ct = (settings?.calc_type || 'INDUSTRIALIZATION') as CalcType
      setTaxRegime(regime)
      setCalcType(ct)

      setAvisoDoLivro(livro.aviso)
      const agg = aggregateEntries(entries, { porMes: livro.porMes, despesas: livro.despesas, ano: year, regime: settings?.tax_regime ?? null })
      const rows = buildDre(agg, regime, ct)
      setDreRows(rows)
    } catch (err: any) {
      console.error('Erro ao carregar DFC:', err)
      setError('Erro ao carregar dados: ' + (err?.message || 'Erro desconhecido'))
    } finally {
      setLoading(false)
    }
  }, [year])

  useEffect(() => {
    loadData()
  }, [loadData])

  if (!canView(MODULES.DFC)) {
    return (
      <Layout tabTitle={PAGE_TITLES.DFC}>
        <Alert type="warning" showIcon message="Acesso negado" description="Você não tem permissão para acessar esta página." style={{ margin: 40 }} />
      </Layout>
    )
  }

  if (loading) {
    return (
      <Layout tabTitle={PAGE_TITLES.DFC}>
        <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
          <Spin size="large" />
        </div>
      </Layout>
    )
  }

  return (
    <Layout tabTitle={PAGE_TITLES.DFC}>
      {error && <Alert type="error" showIcon message={error} closable style={{ marginBottom: 16 }} />}
      {avisoDoLivro && <Alert type="warning" showIcon message={avisoDoLivro} style={{ marginBottom: 16 }} />}
      <header style={{ marginBottom: isMobile ? 14 : 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', flexWrap: 'wrap', gap: isMobile ? 8 : 12 }}>
          <div style={{ flex: '1 1 auto', minWidth: 0 }}>
            <h1 style={{ fontSize: isMobile ? 18 : 24, fontWeight: 700, margin: 0 }}>
              Análise Financeira — DRE
            </h1>
            <span style={{ fontSize: isMobile ? 12 : 13, color: 'var(--color-neutral-400, #9CA3AF)' }}>
              Regime: <strong>{getVariantLabel(taxRegime)}</strong>
              {calcType && <> • Tipo: <strong>{calcType === 'INDUSTRIALIZATION' ? 'Industrialização' : calcType === 'RESALE' ? 'Revenda' : 'Serviço'}</strong></>}
            </span>
          </div>
          {/* On mobile, the export action sits at the top-right as a compact icon button */}
          {isMobile && (
            <Button
              icon={<FileExcelOutlined />}
              onClick={() => setDfcExportModalOpen(true)}
              disabled={dreRows.length === 0}
              size="small"
              style={{ background: '#217346', borderColor: '#217346', color: '#fff', flexShrink: 0 }}
            />
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 6 : 8, flexWrap: 'wrap', width: isMobile ? '100%' : 'auto', marginTop: isMobile ? 4 : 0 }}>
            <Select value={periodType} onChange={(v: PeriodType) => setPeriodType(v)} size={isMobile ? 'small' : 'middle'} style={{ width: isMobile ? 116 : 160 }}>
              <Select.Option value="mensal">Mensal</Select.Option>
              <Select.Option value="trimestral">Trimestral</Select.Option>
              <Select.Option value="semestral">Semestral</Select.Option>
              <Select.Option value="anual">Anual</Select.Option>
              <Select.Option value="personalizado">Personalizado</Select.Option>
            </Select>
            {periodType === 'mensal' && (
              <Select value={selectedMonth} onChange={(v: number) => setSelectedMonth(v)} size={isMobile ? 'small' : 'middle'} style={{ width: isMobile ? 92 : 120 }}>
                {MONTH_LABELS.map((m, i) => (
                  <Select.Option key={i} value={i}>{m}</Select.Option>
                ))}
              </Select>
            )}
            {periodType === 'personalizado' && (
              <DatePicker.RangePicker
                picker="month"
                value={customRange}
                onChange={(v) => setCustomRange(v as [Dayjs, Dayjs] | null)}
                format="MMM/YYYY"
                size={isMobile ? 'small' : 'middle'}
                placeholder={['Mês inicial', 'Mês final']}
                style={{ minWidth: isMobile ? 0 : 240, flex: isMobile ? '1 1 100%' : undefined }}
                disabledDate={(date) => date.year() !== year}
              />
            )}
            <Select value={year} onChange={setYear} size={isMobile ? 'small' : 'middle'} style={{ width: isMobile ? 92 : 120 }}>
              {yearOptions.map(y => (
                <Select.Option key={y} value={y}>{y}</Select.Option>
              ))}
            </Select>
            {/* Desktop/tablet keep the labelled export button inline with selects */}
            {!isMobile && (
              <Button
                icon={<FileExcelOutlined />}
                onClick={() => setDfcExportModalOpen(true)}
                disabled={dreRows.length === 0}
                style={{ background: '#217346', borderColor: '#217346', color: '#fff' }}
              >
                Exportar
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="pc-card" style={{ overflow: 'auto', padding: isMobile ? 8 : undefined }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: isMobile ? 11 : 13, minWidth: isMobile ? (periodType === 'mensal' || periodType === 'anual' ? 320 : 600) : (periodType === 'mensal' ? 500 : periodType === 'anual' ? 500 : 800) }}>
          <thead>
            <tr style={{ borderBottom: '2px solid var(--color-neutral-700, #374151)' }}>
              <th style={{ ...thStyle, ...(isMobile ? mThStyle : null), width: isMobile ? 150 : 320, textAlign: 'left' }}>Descrição</th>
              {periodColumns.map((col, i) => {
                const closed = isPeriodClosed(col, year)
                return (
                  <th key={i} style={{ ...thStyle, ...(isMobile ? mThStyle : null), textAlign: 'right', minWidth: isMobile ? 92 : 140 }}>
                    {col.label}
                    {!closed && (
                      <div style={{ fontSize: 10, fontWeight: 400, color: 'var(--color-neutral-400, #9CA3AF)', fontStyle: 'italic' }}>
                        Período não encerrado
                      </div>
                    )}
                  </th>
                )
              })}
              {showTotal && (
                <th style={{ ...thStyle, ...(isMobile ? mThStyle : null), textAlign: 'right', minWidth: isMobile ? 92 : 140, fontWeight: 700 }}>Total</th>
              )}
              <th style={{ ...thStyle, ...(isMobile ? mThStyle : null), textAlign: 'right', minWidth: isMobile ? 56 : 80 }}>% RL</th>
            </tr>
          </thead>
          <tbody>
            {dreRows.map((row) => (
              <React.Fragment key={row.key}>
                {/* Value row */}
                <tr style={getRowStyle(row)}>
                  <td style={{
                    ...tdStyle,
                    ...(isMobile ? mTdStyle : null),
                    paddingLeft: (row.indent || 0) * (isMobile ? 10 : 20) + (isMobile ? 6 : 8),
                    fontWeight: row.isTotal || row.isSubtotal || row.isHeader ? 600 : 400,
                    fontSize: isMobile ? (row.isTotal ? 12 : 11) : (row.isTotal ? 14 : 13),
                  }}>
                    {row.label}
                    {row.ajuda && (
                      <Tooltip title={row.ajuda}>
                        <InfoCircleOutlined style={{ marginLeft: 6, fontSize: 12, color: 'var(--color-neutral-400, #9CA3AF)' }} />
                      </Tooltip>
                    )}
                    {row.isHeader && (
                      <Tooltip title="Valores extraídos dos lançamentos de fluxo de caixa">
                        <InfoCircleOutlined style={{ marginLeft: 6, fontSize: 12, color: 'var(--color-neutral-400, #9CA3AF)' }} />
                      </Tooltip>
                    )}
                  </td>
                  {periodColumns.map((col, ci) => {
                    const closed = isPeriodClosed(col, year)
                    const val = closed ? aggregatePeriodValue(row.values, col.monthKeys) : null
                    return (
                      <td key={ci} style={{
                        ...tdStyle,
                        ...(isMobile ? mTdStyle : null),
                        textAlign: 'right',
                        fontWeight: row.isTotal || row.isSubtotal ? 600 : 400,
                        color: closed ? getValueColor(val!, row) : 'var(--color-neutral-500, #6B7280)',
                      }}>
                        {closed ? formatBRL(val!) : <span style={{ fontSize: 11, fontStyle: 'italic' }}>—</span>}
                      </td>
                    )
                  })}
                  {showTotal && (() => {
                    // For total: sum closed + partial periods
                    const closedTotal = periodColumns.reduce((s, c) =>
                      isPeriodClosed(c, year) ? s + aggregatePeriodValue(row.values, c.monthKeys) : s
                    , 0)
                    const anyClosedPeriod = periodColumns.some(c => isPeriodClosed(c, year))
                    return (
                      <td style={{
                        ...tdStyle,
                        ...(isMobile ? mTdStyle : null),
                        textAlign: 'right',
                        fontWeight: 700,
                        color: anyClosedPeriod ? getValueColor(closedTotal, row) : 'var(--color-neutral-500, #6B7280)',
                      }}>
                        {anyClosedPeriod ? formatBRL(closedTotal) : <span style={{ fontSize: 11, fontStyle: 'italic' }}>—</span>}
                      </td>
                    )
                  })()}
                  <td style={{
                    ...tdStyle,
                    ...(isMobile ? mTdStyle : null),
                    textAlign: 'right',
                    fontWeight: row.isTotal || row.isSubtotal ? 600 : 400,
                    color: 'var(--color-neutral-400, #9CA3AF)',
                    fontSize: isMobile ? 10 : 12,
                  }}>
                    {(() => {
                      if (!row.pctOfRL) return '—'
                      const allClosedKeys: (keyof MonthlyValues)[] = periodColumns.flatMap(c =>
                        isPeriodClosed(c, year) ? [...c.monthKeys] as (keyof MonthlyValues)[] : [] as (keyof MonthlyValues)[]
                      )
                      const pct = computePeriodPct(row, allClosedKeys, receitaBrutaRow, receitaLiquidaRow)
                      return pct !== null ? formatPct(pct) : '—'
                    })()}
                  </td>
                </tr>
                {/* Per-period percentage row */}
                {row.pctOfRL && periodColumns.length > 1 && (
                  <tr style={{ opacity: 0.6 }}>
                    <td style={{ ...tdStyle, paddingLeft: (row.indent || 0) * 20 + 8, fontSize: 11, color: 'var(--color-neutral-400, #9CA3AF)' }}>
                      {'% RB'}
                    </td>
                    {periodColumns.map((col, ci) => {
                      const closed = isPeriodClosed(col, year)
                      const partial = isPeriodPartial(col, year)
                      const hasData = closed || partial
                      const closedKeys = partial
                        ? col.monthKeys.filter((k) => {
                            const mi = MONTH_KEYS.indexOf(k)
                            return new Date() >= new Date(year, mi, 1)
                          })
                        : col.monthKeys
                      const pctVal = hasData ? computePeriodPct(row, closedKeys as (keyof MonthlyValues)[], receitaBrutaRow, receitaLiquidaRow) : null
                      return (
                        <td key={ci} style={{ ...tdStyle, textAlign: 'right', fontSize: 11, color: 'var(--color-neutral-400, #9CA3AF)' }}>
                          {hasData && pctVal !== null ? formatPct(pctVal) : '—'}
                        </td>
                      )
                    })}
                    {showTotal && (
                      <td style={{ ...tdStyle, textAlign: 'right', fontSize: 11, color: 'var(--color-neutral-400, #9CA3AF)', fontWeight: 600 }}>
                        {(() => {
                          const allDisplayKeys: (keyof MonthlyValues)[] = periodColumns.flatMap(c => {
                            if (isPeriodClosed(c, year)) return [...c.monthKeys] as (keyof MonthlyValues)[]
                            if (isPeriodPartial(c, year)) return c.monthKeys.filter(k => {
                              const mi = MONTH_KEYS.indexOf(k)
                              return new Date() >= new Date(year, mi, 1)
                            }) as (keyof MonthlyValues)[]
                            return [] as (keyof MonthlyValues)[]
                          })
                          const pct = computePeriodPct(row, allDisplayKeys, receitaBrutaRow, receitaLiquidaRow)
                          return pct !== null ? formatPct(pct) : '—'
                        })()}
                      </td>
                    )}
                    <td style={{ ...tdStyle, textAlign: 'right', fontSize: 11, color: 'var(--color-neutral-400, #9CA3AF)' }}>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Export format modal — DFC */}
      <ExportFormatModal
        open={dfcExportModalOpen}
        onClose={() => setDfcExportModalOpen(false)}
        title="Exportar DRE"
        skipDateRange
        onExportExcel={async () => {
          const { exportDfcToExcel } = await import('@/utils/export-dfc-excel')
          return exportDfcToExcel(dreRows, year, taxRegime, calcType, periodType, selectedMonth, customMonthRange)
        }}
        onExportPdf={handleExportDfcPdf}
      />
    </Layout>
  )
}

// ── Styles ──

const thStyle: React.CSSProperties = {
  padding: '10px 8px',
  fontSize: 12,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  color: 'var(--color-neutral-300, #D1D5DB)',
  whiteSpace: 'nowrap',
}

const tdStyle: React.CSSProperties = {
  padding: '6px 8px',
  borderBottom: '1px solid var(--color-neutral-800, rgba(255,255,255,0.06))',
  whiteSpace: 'nowrap',
}

// Mobile-compact overrides (DM2): tighter paddings + smaller header text.
const mThStyle: React.CSSProperties = {
  padding: '6px 5px',
  fontSize: 10,
  letterSpacing: '0.2px',
}

const mTdStyle: React.CSSProperties = {
  padding: '4px 5px',
}

function getRowStyle(row: DreRow): React.CSSProperties {
  if (row.isTotal) {
    return {
      background: 'rgba(16, 185, 129, 0.08)',
      borderTop: '2px solid var(--color-neutral-600, #4B5563)',
    }
  }
  if (row.isSubtotal) {
    return {
      background: 'rgba(255, 255, 255, 0.02)',
    }
  }
  return {}
}

function getValueColor(value: number, row: DreRow): string | undefined {
  if (value === 0) return 'var(--color-neutral-500, #6B7280)'
  if (row.isTotal || row.isSubtotal) {
    return value > 0 ? 'var(--color-success, #10B981)' : 'var(--color-error, #F04438)'
  }
  if (row.sign === '-') return 'var(--color-error, #F04438)'
  if (row.sign === '+' || row.isHeader) return 'var(--color-success, #10B981)'
  return undefined
}
