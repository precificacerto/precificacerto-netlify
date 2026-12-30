import { supabase } from '@/supabase/client'

/** 0077: o cliente com que o HUB lê o fluxo de caixa — o do navegador (o padrão, RLS do usuário) ou o do servidor (a atualização do orçamento pelo agente). */
export type ClienteDoHub = typeof supabase
import {
  creditoRecuperavelDaCompra,
  semCbsIbsEmTeste,
  montarBlocoDeCustoDosProdutos,
  detalheDoCreditoPorGrupo,
  GRUPOS_DO_CREDITO,
  ordemDaLinhaDeApresentacao,
  ehLinhaDeApresentacao,
  LINHAS_DE_APRESENTACAO_DO_CUSTO,
  DETALHE_DO_CREDITO_POR_TRIBUTO,
  type TributosDaCompra,
  type RegimeDoBloco,
} from '@/utils/custo-produtos-no-dre'
import { HUB_GROUPS as HUB_GROUPS_FONTE, EXPENSE_GROUP_KEYS, GRUPOS_SO_DA_LEITURA } from '@/constants/expense-groups'
import { CASHIER_CATEGORY } from '@/constants/cashier-category'
import {
  GRUPOS_DA_BASE_DA_DESPESA_FIXA,
  GRUPO_INVESTIMENTO,
  BLOCO_COMPROMISSOS,
  LABEL_DO_BLOCO,
  ehCompromissoFinanceiro,
  classificarLancamentoDeDespesa,
  ordemNoBloco,
} from '@/utils/compromissos-financeiros'
import { acumularCreditoDoLivro, type CreditoDeDespesaDoLivro } from '@/utils/creditos/creditos-do-livro-na-dre'
import {
  montarSecaoDeCreditosSobreDespesas,
  GRUPO_CREDITOS_SOBRE_DESPESAS,
  LINHAS_DA_SECAO,
  TRIBUTOS_DA_SECAO,
  ordemDaLinhaDaSecao,
  ehDetalheDaSecao,
  linhaDoGrupoNaSecao,
} from '@/utils/creditos/creditos-sobre-despesas'

export interface HubMonthData {
  [monthKey: string]: number // ex: '2025-01': 1500.00
}

export interface HubSubRow {
  categoryKey: string  // ex: 'FORNECEDORES'
  label: string        // ex: 'Fornecedores - Produtos para Revenda'
  values: HubMonthData
  totalSum: number
  closedMonthsWithData: number
  averageRS: number
  averagePct: number
  /**
   * `true` = SUBTOTAL de apresentação. Não é uma categoria: é a soma de outras sub-rows do
   * mesmo grupo, e somá-la junto contaria o bloco duas vezes.
   *
   * Hoje nada soma sub-rows — o total do grupo vem de `expenseByGroupByMonth` — e o campo
   * existe para que continue assim quando alguém escrever o próximo consumidor.
   */
  apenasApresentacao?: boolean
}

export interface HubRow {
  group: string
  label: string
  values: HubMonthData       // R$ por mês (total do grupo) — É ELE que soma no Total Despesas
  /**
   * O que o CABEÇALHO do grupo exibe, quando difere de `values` — §2 do comando de
   * 21/09/2026.
   *
   * >>> POR QUE DOIS CAMPOS, E NÃO UM <<<
   * `values` responde "quanto saiu do caixa" e é o que o "Total Despesas" soma. Este
   * responde "quanto isto pesa no preço", que é o LÍQUIDO de créditos. Trocar `values` pelo
   * líquido faria o Total Despesas deixar de bater com o extrato; exibir `values` no
   * cabeçalho é o defeito que o §2 corrige — na De Paula, 51,66% onde o que forma preço é
   * 41,71%.
   *
   * `undefined` quando o grupo não tem crédito: aí as duas perguntas têm a mesma resposta.
   */
  valuesExibidas?: HubMonthData
  totalSum: number           // soma total nos meses encerrados
  closedMonthsWithData: number // quantos meses tiveram valor > 0 neste grupo
  averageRS: number          // totalSum / closedMonthsWithData
  averagePct: number         // (totalSum / totalIncomeInSameMonths) × 100
  subRows: HubSubRow[]       // detalhamento por categoria dentro do grupo
  /**
   * Só no grupo `MAO_DE_OBRA_PRODUTIVA`: a média de cada VERTENTE de produção (a principal primeiro,
   * `maoDeObraId: null`). O total do grupo continua em `values`/`totalSum` — é ele que soma no Total
   * Despesas e nos percentuais de estrutura. Quem lê o custo da mão de obra PRINCIPAL lê a vertente
   * `null` daqui (`custoMensalDaMaoDeObraPrincipal`), não o grupo inteiro.
   */
  porVertente?: HubVertente[]
}

/** A média mensal de uma vertente de mão de obra produtiva (dono do produto, 08/12/2026). */
export interface HubVertente {
  /** `null` = a principal (lançamento sem `mao_de_obra_id`). */
  maoDeObraId: string | null
  values: HubMonthData
  totalSum: number
  closedMonthsWithData: number
  averageRS: number
}

/** O grupo que tem vertentes. */
export const GRUPO_MO_PRODUTIVA = 'MAO_DE_OBRA_PRODUTIVA'
/** A chave interna da principal no acumulador (o id é nulo). */
const CHAVE_DA_PRINCIPAL = ''

/** O que o acumulador lê do lançamento (o tipo gerado de `cash_entries` ainda não tem estas colunas). */
interface LancamentoDaVertente {
  expense_group?: string | null
  mao_de_obra_id?: string | null
}

/**
 * Soma o lançamento na vertente dele, se for do grupo de MO produtiva; os outros grupos passam direto. As DUAS
 * cópias do laço do Hub chamam esta.
 */
function acumulaNaVertente(
  acc: Record<string, HubMonthData>,
  entry: LancamentoDaVertente,
  monthKey: string,
  amount: number,
): void {
  if (entry.expense_group !== GRUPO_MO_PRODUTIVA) return
  const chave = entry.mao_de_obra_id || CHAVE_DA_PRINCIPAL
  const meses = acc[chave] ?? (acc[chave] = {})
  meses[monthKey] = (meses[monthKey] || 0) + amount
}

/** As vertentes acumuladas, a principal primeiro. Mesma média do grupo: soma ÷ meses com valor. */
function montaVertentes(acc: Record<string, HubMonthData>): HubVertente[] {
  return Object.entries(acc)
    .sort(([a], [b]) => (a === CHAVE_DA_PRINCIPAL ? -1 : b === CHAVE_DA_PRINCIPAL ? 1 : a.localeCompare(b)))
    .map(([chave, values]) => {
      const totalSum = Object.values(values).reduce((s, v) => s + v, 0)
      const closedMonthsWithData = Object.values(values).filter((v) => v > 0).length
      const averageRS = closedMonthsWithData > 0 ? totalSum / closedMonthsWithData : 0
      return {
        maoDeObraId: chave === CHAVE_DA_PRINCIPAL ? null : chave,
        values,
        totalSum,
        closedMonthsWithData,
        averageRS: Math.round(averageRS * 100) / 100,
      }
    })
}

/**
 * O custo mensal (R$/mês) da mão de obra PRINCIPAL: a vertente `null` da linha do grupo. Sem
 * vertentes (Hub de antes), é a média do grupo inteiro — o mesmo número de antes.
 */
export function custoMensalDaMaoDeObraPrincipal(row: HubRow | undefined): number {
  if (!row) return 0
  if (!row.porVertente) return row.averageRS
  return row.porVertente.find((v) => v.maoDeObraId === null)?.averageRS ?? 0
}

export interface HubData {
  months: string[]           // ex: ['2025-01', '2025-02', ...]
  rows: HubRow[]
  incomeByMonth: HubMonthData
  totalIncome: number
  totalIncomeMonthsCount: number
}

// Mapa de categoryKey → label a partir das constantes do projeto
const CATEGORY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  Object.values(CASHIER_CATEGORY.EXPENSE).map((c: any) => [c.key, c.value])
)

/** A chave do grupo, uma vez só. Não é lista de grupos — a lista vive em `expense-groups.ts`. */
const GRUPO_CUSTO_PRODUTOS = 'CUSTO_PRODUTOS'

// Rótulos das duas SUB-ROWS DE APRESENTAÇÃO do bloco Custo dos Produtos.
//
// Antes daqui havia SEIS sub-rows, uma por tributo (`LR_ICMS_CUSTO` e companhia), e a
// categoria carregava o custo JÁ LÍQUIDO. O comando do PO de 21/09/2026, §9, troca isso por
// bloco de três linhas: a categoria volta a carregar o BRUTO, e a dedução e o subtotal são
// duas linhas próprias. O total do grupo não muda em nenhum dos dois desenhos — ele vem de
// `expenseByGroupByMonth`, que sempre somou o `amount` cheio.
const LR_TAX_CATEGORY_LABELS: Record<string, string> = {
  ...Object.fromEntries(Object.values(LINHAS_DE_APRESENTACAO_DO_CUSTO).map((l) => [l.key, l.label])),
  ...Object.fromEntries(Object.values(DETALHE_DO_CREDITO_POR_TRIBUTO).map((d) => [d.key, d.label])),
  ...Object.fromEntries(Object.values(GRUPOS_DO_CREDITO).map((g) => [g.key, g.label])),
  // A seção "Créditos sobre despesas" (dono do produto, 28/12/2026): os subtotais, os tributos e uma linha por grupo de despesa.
  ...Object.fromEntries([...Object.values(LINHAS_DA_SECAO), ...Object.values(TRIBUTOS_DA_SECAO)].map((l) => [l.key, l.label])),
  ...Object.fromEntries(EXPENSE_GROUP_KEYS.map((g) => { const l = linhaDoGrupoNaSecao(g); return [l.key, l.label] })),
}

/**
 * CRÉDITOS SOBRE DESPESAS NO HUB — dono do produto, 28/12/2026, registrado como veio (resumido):
 *
 *   > Na precificação, o percentual de despesa fixa, variável e financeira tem de considerar o CUSTO DE VERDADE, e não o que foi pago que gerou
 *   > crédito. Essa informação vai para o Hub, e o Hub alimenta a margem de contribuição da precificação que já existe.
 *
 * Por isso, ao contrário do bloco do custo dos produtos (que é só apresentação), aqui o crédito SAI do total do grupo
 * (`expenseByGroupByMonth`), de onde `extractStructurePercents` tira os percentuais que vão ao preço, e da categoria. Ele entra no grupo
 * derivado `CREDITOS_SOBRE_DESPESAS`, que nenhum percentual lê: o "Total Despesas" da tela continua sendo o que saiu do caixa. Só o mês do
 * crédito que `chaveDoMes` aceita entra (as duas consultas têm janelas diferentes). As DUAS consultas chamam esta função (`copia-divergente.md`).
 *
 * O compromisso financeiro é lido no grupo `COMPROMISSOS_FINANCEIROS`, como o laço o lê. A vertente da mão de obra produtiva não recebe o
 * abatimento: o livro não guarda a vertente da conta (só o grupo), e folha não gera crédito.
 */
function aplicaCreditosSobreDespesas(
  expenseByGroupByMonth: Record<string, HubMonthData>,
  expenseByCategoryByMonth: Record<string, { group: string; values: HubMonthData }>,
  despesas: readonly CreditoDeDespesaDoLivro[] | undefined,
  regime: RegimeDoBloco,
  chaveDoMes: (mesIso: string) => string | null,
): void {
  const secao = montarSecaoDeCreditosSobreDespesas(despesas ?? [], regime, chaveDoMes)
  const soma = (mapa: HubMonthData, mes: string, v: number) => { mapa[mes] = Math.round(((mapa[mes] || 0) + v) * 100) / 100 }
  for (const a of secao.abatimentos) {
    const grupo = ehCompromissoFinanceiro(a.categoria) ? BLOCO_COMPROMISSOS : a.grupo
    soma(expenseByGroupByMonth[grupo] ?? (expenseByGroupByMonth[grupo] = {}), a.mes, -a.credito)
    if (a.categoria) {
      const cat = expenseByCategoryByMonth[a.categoria] ?? (expenseByCategoryByMonth[a.categoria] = { group: grupo, values: {} })
      soma(cat.values, a.mes, -a.credito)
    }
  }
  for (const [mes, linhas] of Object.entries(secao.linhasPorMes)) {
    for (const l of linhas) {
      if (l.total) {
        soma(expenseByGroupByMonth[GRUPO_CREDITOS_SOBRE_DESPESAS] ?? (expenseByGroupByMonth[GRUPO_CREDITOS_SOBRE_DESPESAS] = {}), mes, l.valor)
        continue
      }
      const cat = expenseByCategoryByMonth[l.key] ?? (expenseByCategoryByMonth[l.key] = { group: GRUPO_CREDITOS_SOBRE_DESPESAS, values: {} })
      soma(cat.values, mes, l.valor)
    }
  }
}

/**
 * Acrescenta ao mapa de categorias as DUAS LINHAS DE APRESENTAÇÃO do bloco Custo dos Produtos.
 *
 * >>> O QUE ESTA FUNÇÃO NÃO FAZ <<<
 *
 * Ela não toca `expenseByGroupByMonth`, que é de onde saem o total do grupo e o "Total
 * Despesas" da tela. É essa separação que garante a restrição do §9: **o resultado do mês não
 * pode mudar**. As duas linhas são detalhe dentro do grupo, como as categorias já eram.
 *
 * O bloco só existe quando há crédito a mostrar — em Simples e MEI, `creditoRecuperavelDaCompra`
 * devolve zero e nada é acrescentado.
 */
function acrescentaBlocoDeCustoDosProdutos(
  expenseByCategoryByMonth: Record<string, { group: string; values: HubMonthData }>,
  brutoPorMes: HubMonthData,
  creditoPorMes: HubMonthData,
  tributosPorMes: Record<string, TributosDaCompra>,
  regime: RegimeDoBloco,
): HubMonthData {
  /** O que o CABEÇALHO do grupo passa a exibir: o LÍQUIDO. §2 do comando de 21/09/2026. */
  const exibidoPorMes: HubMonthData = {}

  // Os meses do bloco: os com custo pago E os com crédito do livro novo (o ICMS da entrada pode cair num mês sem parcela paga).
  for (const monthKey of Array.from(new Set([...Object.keys(brutoPorMes), ...Object.keys(creditoPorMes)]))) {
    const bloco = montarBlocoDeCustoDosProdutos({
      valorBrutoPago: brutoPorMes[monthKey] || 0,
      creditoRecuperavel: creditoPorMes[monthKey] || 0,
      regime,
    })
    exibidoPorMes[monthKey] = bloco.totalExibidoNoCabecalho

    // Uma linha só = não há crédito naquele mês, e o bloco não se decompõe.
    if (bloco.linhas.length < 3) continue

    const add = (key: string, val: number) => {
      if (!expenseByCategoryByMonth[key]) {
        expenseByCategoryByMonth[key] = { group: GRUPO_CUSTO_PRODUTOS, values: {} }
      }
      expenseByCategoryByMonth[key].values[monthKey] =
        (expenseByCategoryByMonth[key].values[monthKey] || 0) + val
    }
    add(LINHAS_DE_APRESENTACAO_DO_CUSTO.liquido.key, bloco.linhas[2].valor)
    add(LINHAS_DE_APRESENTACAO_DO_CUSTO.bruto.key, bloco.linhas[0].valor)
    add(LINHAS_DE_APRESENTACAO_DO_CUSTO.creditos.key, bloco.linhas[1].valor)

    // O DETALHE POR TRIBUTO, negativo como a linha-mãe. Ele decompõe um número que já está
    // na linha acima, que decompõe um que já está no cabeçalho — somar qualquer um conta o
    // mesmo crédito três vezes, e é por isso que todos são `apenasApresentacao`.
    // Os dois grupos do crédito (por dentro, por fora), cada um com o subtotal e os seus tributos.
    for (const d of detalheDoCreditoPorGrupo(tributosPorMes[monthKey], regime)) {
      add(d.key, -d.valor)
    }
  }
  return exibidoPorMes
}

/*
 * O SUBTOTAL DO BLOCO SAIU DO HUB — §A do adendo de 02/10/2026.
 *
 * `acrescentaSubtotalDoBloco` existia para somar as cinco categorias dentro de Despesa Fixa,
 * onde elas moravam: a linha era o único lugar em que o bloco aparecia como bloco.
 *
 * Com o §0 elas passaram a ter GRUPO PRÓPRIO, e com o §A esse grupo tem O MESMO NOME do bloco
 * — "Compromissos Financeiros". O cabeçalho do grupo É o subtotal. Emitir a linha também
 * imprimiria o mesmo rótulo com o mesmo número duas vezes na mesma coluna, que é a leitura
 * dupla que o `apenasApresentacao` da própria função existia para evitar.
 *
 * >>> O BLOCO NÃO FOI REMOVIDO: ELE FOI PROMOVIDO <<<
 *
 * O §2.3 do comando diz que o bloco de apresentação não se substitui, não se move e não se
 * renomeia. Ele continua existindo, com o rótulo idêntico, no optgroup do seletor de despesa e
 * no DRE anual (`dre-ano-entradas.ts`), os dois intocados — e no HUB ele deixou de ser uma
 * sub-linha de outro grupo para ser o grupo. Nenhum rótulo mudou.
 */


// Mapa de categoryKey → order (para ordenação)
const CATEGORY_ORDER_MAP: Record<string, number> = Object.fromEntries(
  Object.values(CASHIER_CATEGORY.EXPENSE).map((c: any) => [c.key, c.order ?? 999])
)

// Ordem e labels dos grupos exibidos no Hub — DERIVADOS de `expense-groups.ts`, a fonte única.
// Esta lista era uma das CINCO cópias divergentes, e era a única que tinha `DEDUCAO_RECEITA` e
// `OUTROS`. `docs/regras/copia-divergente.md`.
//
// O grupo SÓ DA LEITURA "Créditos sobre despesas" (`GRUPOS_SO_DA_LEITURA`, 28/12/2026) entra logo depois do grupo que ele declara: ele não é
// gravado, e por isso não está na fonte. Nenhum percentual de `extractStructurePercents` o lê.
const HUB_GROUPS = HUB_GROUPS_FONTE.flatMap((g) => [
  g,
  ...Object.entries(GRUPOS_SO_DA_LEITURA).filter(([, d]) => d.depoisDe === g.group).map(([group, d]) => ({ group, label: d.label })),
])

/**
 * Calcula os dados do Hub incluindo o mês atual (até o fim do mês corrente).
 * Exigência: EXPENSE deve ter paid_date (confirmada) para ser contabilizada.
 * INCOME com BOLETO/CHEQUE_PRE_DATADO também exige paid_date.
 *
 * Fórmula do percentual:
 *   averagePct = (soma_grupo / soma_INCOME) × 100
 */
export async function calculateHubData(
  tenantId: string,
  cliente: ClienteDoHub = supabase,
  livroPorMes?: Record<string, TributosDaCompra>,
  despesasDoLivro?: readonly CreditoDeDespesaDoLivro[],
): Promise<HubData> {
  // O REGIME decide QUAIS tributos da compra são recuperáveis — e sem ele o Híbrido deduziria
  // ICMS, PIS/COFINS e IPI, que ali estão dentro do DAS e COMPÕEM o custo. Ver
  // `custo-produtos-no-dre.ts`. Ausente = trata como regime discriminado, o comportamento
  // de antes.
  const { data: cfgRegime } = await cliente
    .from('tenant_settings')
    .select('tax_regime')
    .eq('tenant_id', tenantId)
    .maybeSingle()
  const regimeDoTenant = (cfgRegime as { tax_regime?: string } | null)?.tax_regime ?? null

  const now = new Date()
  // Limite: último dia do mês ANTERIOR (exclui mês corrente para não distorcer médias de precificação).
  const lastDayDate = new Date(now.getFullYear(), now.getMonth(), 0)
  const endCutoffStr = `${lastDayDate.getFullYear()}-${String(lastDayDate.getMonth() + 1).padStart(2, '0')}-${String(lastDayDate.getDate()).padStart(2, '0')}`

  // Busca todos os lançamentos até o último dia do mês anterior (exclui mês corrente)
  const { data: entries, error } = await cliente
    .from('cash_entries')
    .select('type, amount, due_date, expense_group, expense_category, mao_de_obra_id, is_active, paid_date, payment_method, valor_nf, valor_icms, valor_pis, valor_cofins, valor_ipi, valor_cbs, valor_ibs')
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .lte('due_date', endCutoffStr)
    .order('due_date', { ascending: true })

  if (error || !entries || entries.length === 0) {
    return { months: [], rows: [], incomeByMonth: {}, totalIncome: 0, totalIncomeMonthsCount: 0 }
  }

  // Agrupa dados por mês (YYYY-MM)
  const incomeByMonth: HubMonthData = {}
  const expenseByGroupByMonth: Record<string, HubMonthData> = {}
  // As vertentes da MO produtiva: { mao_de_obra_id ('' = principal) -> { monthKey -> total } }
  const moProdutivaPorVertente: Record<string, HubMonthData> = {}
  // { categoryKey -> { group, values: { monthKey -> total } } }
  const expenseByCategoryByMonth: Record<string, { group: string; values: HubMonthData }> = {}
  // O bloco Custo dos Produtos é montado DEPOIS do laço, a partir destes dois acumuladores:
  // o subtotal líquido é do GRUPO INTEIRO no mês, não de uma entrada.
  const custoProdutosBrutoPorMes: HubMonthData = {}
  const creditoDeCompraPorMes: HubMonthData = {}
  // Os seis tributos abertos por mês — é deles que saem as sub-linhas por tributo.
  const tributosDaCompraPorMes: Record<string, TributosDaCompra> = {}

  for (const entry of entries) {
    // Extrai YYYY-MM direto da string para evitar problema de timezone:
    // new Date('2026-02-01') é interpretado como UTC, que no Brasil (UTC-3)
    // vira 2026-01-31 no horário local, causando o mês errado.
    const vencimento = entry.due_date as string
    const monthKey = vencimento.substring(0, 7) // 'YYYY-MM'
    const amount = Number(entry.amount) || 0

    if (entry.type === 'INCOME') {
      // Excluir BOLETO/CHEQUE pendentes (sem paid_date = não confirmados)
      if ((entry.payment_method === 'BOLETO' || entry.payment_method === 'CHEQUE_PRE_DATADO') && !entry.paid_date) continue
      incomeByMonth[monthKey] = (incomeByMonth[monthKey] || 0) + amount
    } else if (entry.type === 'EXPENSE' && entry.expense_group) {
      // Somente despesas confirmadas (paid_date preenchido)
      if (!entry.paid_date) continue

      // Breakdown LR/Simples Híbrido: detectado por qualquer coluna de imposto preenchida
      const hasLrBreakdown = entry.valor_icms != null || entry.valor_pis != null || entry.valor_cofins != null || entry.valor_ipi != null
        || entry.valor_cbs != null || entry.valor_ibs != null

      // >>> COMPROMISSO FINANCEIRO — §5 e §6 do comando de 21/09/2026 <<<
      //
      // O lançamento se decompõe em juros (despesa financeira de verdade) e principal (que
      // entra no preço), e o que era `AMORTIZACAO` passa a ser lido DENTRO de Despesa Fixa —
      // o §7 exige que a amortização apareça uma vez só, no bloco. O `expense_group` GRAVADO
      // não muda: quem muda de lugar é esta leitura. A Análise Financeira contábil
      // (`pages/dfc/`) lê `cash_entries` direto e segue pondo a amortização depois do
      // resultado operacional.
      //
      // A regra mora em `compromissos-financeiros.ts`, e é a MESMA que o rateio usa — o §5
      // pede uma implementação só, e ela é chamada das duas cópias deste laço.
      // Uma leitura tipada só, em vez de seis acessos: o `database.types.ts` está
      // desatualizado para `cash_entries` e cada acesso direto vira um TS2339 a mais no
      // diagnóstico. As seis colunas existem — `juros_value` e `principal_value` vêm da
      // migração `20260922000001`.
      const lanc = entry as unknown as {
        expense_group?: string | null
        expense_category?: string | null
        juros_value?: number | null
        principal_value?: number | null
      }
      if (ehCompromissoFinanceiro(lanc.expense_category)) {
        const partes = classificarLancamentoDeDespesa({
          expense_group: lanc.expense_group,
          expense_category: lanc.expense_category,
          amount,
          juros_value: lanc.juros_value,
          principal_value: lanc.principal_value,
        })
        for (const parte of partes) {
          if (!expenseByGroupByMonth[parte.group]) expenseByGroupByMonth[parte.group] = {}
          expenseByGroupByMonth[parte.group][monthKey] =
            (expenseByGroupByMonth[parte.group][monthKey] || 0) + parte.amount

          if (!expenseByCategoryByMonth[parte.category]) {
            expenseByCategoryByMonth[parte.category] = { group: parte.group, values: {} }
          }
          expenseByCategoryByMonth[parte.category].values[monthKey] =
            (expenseByCategoryByMonth[parte.category].values[monthKey] || 0) + parte.amount
        }
        continue
      }

      // Nível grupo: sempre usa o amount total
      if (!expenseByGroupByMonth[entry.expense_group]) {
        expenseByGroupByMonth[entry.expense_group] = {}
      }
      expenseByGroupByMonth[entry.expense_group][monthKey] =
        (expenseByGroupByMonth[entry.expense_group][monthKey] || 0) + amount
      acumulaNaVertente(moProdutivaPorVertente, entry as unknown as LancamentoDaVertente, monthKey, amount)

      // Nível categoria (detalhe dentro do grupo)
      if (entry.expense_category) {
        const catKey = entry.expense_category as string
        if (!expenseByCategoryByMonth[catKey]) {
          expenseByCategoryByMonth[catKey] = { group: entry.expense_group, values: {} }
        }

        const isCustoProdutos = entry.expense_group === GRUPO_CUSTO_PRODUTOS

        // A CATEGORIA CARREGA O BRUTO. Antes ela carregava `amount − impostos`, e a dedução
        // aparecia como seis sub-rows POSITIVAS dentro do custo — o §9 do comando de
        // 21/09/2026 tira a dedução de dentro do custo e a transforma em linha própria, com
        // subtotal. Ver `custo-produtos-no-dre.ts`.
        expenseByCategoryByMonth[catKey].values[monthKey] =
          (expenseByCategoryByMonth[catKey].values[monthKey] || 0) + amount

        if (isCustoProdutos) {
          custoProdutosBrutoPorMes[monthKey] = (custoProdutosBrutoPorMes[monthKey] || 0) + amount
          // A SOMA SAI DA FONTE ÚNICA. Ela estava escrita à mão aqui E em
          // `pages/dre/[year].tsx`, somando os seis `valor_*` dos dois lados —
          // `copia-divergente.md` literal. Agora acrescentar um tributo ao crédito vale para as
          // duas leituras, e é o REGIME que decide quais entram.
          if (hasLrBreakdown) {
            // o CBS e o IBS em teste (vencimento até 28/02/2027) não abatem (dono do produto, 30/12/2026) — o Hub do período
            const tributos: TributosDaCompra = semCbsIbsEmTeste({
              icms: entry.valor_icms, pis: entry.valor_pis, cofins: entry.valor_cofins,
              ipi: entry.valor_ipi, cbs: entry.valor_cbs, ibs: entry.valor_ibs,
            }, vencimento)
            creditoDeCompraPorMes[monthKey] = (creditoDeCompraPorMes[monthKey] || 0)
              + creditoRecuperavelDaCompra(tributos, regimeDoTenant)

            const acc = tributosDaCompraPorMes[monthKey] ?? (tributosDaCompraPorMes[monthKey] = {})
            for (const k of ['icms', 'pis', 'cofins', 'ipi', 'cbs', 'ibs'] as const) {
              const v = Number(tributos[k])
              if (!Number.isFinite(v) || v === 0) continue
              acc[k] = (acc[k] ?? 0) + v
            }
          }
        }
      }
    }
  }

  // Merge PIS + COFINS em linha única PIS/COFINS
  // Os DOIS blocos de apresentação, e eles não se cruzam: um vive em Custo dos Produtos, o
  // outro em Despesa Fixa. Nenhum dos dois toca `expenseByGroupByMonth`, que é de onde saem o
  // total do grupo e o "Total Despesas" — é essa separação que mantém o resultado do mês.
  // O CRÉDITO DO LIVRO NOVO (`credito_lancamento`), APROPRIADO, no mês da competência, até o fim do mês anterior — a mesma soma da DRE do ano
  // (`creditos-do-livro-na-dre.ts`). Só apresentação: `expenseByGroupByMonth`, de onde saem os percentuais da precificação, não é tocado.
  for (const [mes, tributos] of Object.entries(livroPorMes ?? {})) {
    if (mes > endCutoffStr.slice(0, 7)) continue
    acumularCreditoDoLivro(creditoDeCompraPorMes, tributosDaCompraPorMes, mes, tributos, regimeDoTenant)
  }
  // O CRÉDITO DAS OUTRAS DESPESAS: sai do grupo e da categoria (o percentual da precificação usa o líquido) e vai para a seção.
  aplicaCreditosSobreDespesas(expenseByGroupByMonth, expenseByCategoryByMonth, despesasDoLivro, regimeDoTenant,
    (mes) => (mes <= endCutoffStr.slice(0, 7) ? mes : null))

  const custoExibidoPorMes = acrescentaBlocoDeCustoDosProdutos(
    expenseByCategoryByMonth, custoProdutosBrutoPorMes, creditoDeCompraPorMes,
    tributosDaCompraPorMes, regimeDoTenant,
  )

  // Lista de meses ordenados que tiveram algum lançamento
  const allMonthsSet = new Set<string>([
    ...Object.keys(incomeByMonth),
    ...Object.values(expenseByGroupByMonth).flatMap((m) => Object.keys(m)),
  ])
  const months = Array.from(allMonthsSet).sort()

  // Soma total de INCOME nos meses encerrados
  const totalIncome = Object.values(incomeByMonth).reduce((s, v) => s + v, 0)
  const totalIncomeMonthsCount = Object.keys(incomeByMonth).length

  // Monta rows para cada grupo configurado
  const rows: HubRow[] = HUB_GROUPS
    .filter((g) => expenseByGroupByMonth[g.group]) // só grupos com dados
    .map((g) => {
      const values = expenseByGroupByMonth[g.group] || {}
      const totalSum = Object.values(values).reduce((s, v) => s + v, 0)
      const closedMonthsWithData = Object.values(values).filter((v) => v > 0).length
      const averageRS = closedMonthsWithData > 0 ? totalSum / closedMonthsWithData : 0
      const averagePct = totalIncome > 0 ? (totalSum / totalIncome) * 100 : 0

      // Sub-rows: categorias com dados dentro deste grupo, ordenadas por order
      const subRows: HubSubRow[] = Object.entries(expenseByCategoryByMonth)
        .filter(([, cd]) => cd.group === g.group)
        // DOIS blocos têm ordem PRÓPRIA, e uma categoria pertence no máximo a um deles: as
        // duas linhas do Custo dos Produtos e as seis dos Compromissos Financeiros. Sem isso
        // elas caem todas no `?? 999` e saem intercaladas com o aluguel e a energia.
        .sort(([a], [b]) => (
          (ordemDaLinhaDeApresentacao(a) ?? ordemNoBloco(a) ?? ordemDaLinhaDaSecao(a) ?? CATEGORY_ORDER_MAP[a] ?? 999)
          - (ordemDaLinhaDeApresentacao(b) ?? ordemNoBloco(b) ?? ordemDaLinhaDaSecao(b) ?? CATEGORY_ORDER_MAP[b] ?? 999)
        ))
        .map(([catKey, cd]) => {
          const catValues = cd.values
          const catTotalSum = Object.values(catValues).reduce((s, v) => s + v, 0)
          const catClosedMonths = Object.values(catValues).filter((v) => v > 0).length
          const catAverageRS = catClosedMonths > 0 ? catTotalSum / catClosedMonths : 0
          const catAveragePct = totalIncome > 0 ? (catTotalSum / totalIncome) * 100 : 0
          return {
            categoryKey: catKey,
            label: CATEGORY_LABEL_MAP[catKey] || LR_TAX_CATEGORY_LABELS[catKey] || catKey,
            values: catValues,
            totalSum: catTotalSum,
            closedMonthsWithData: catClosedMonths,
            averageRS: Math.round(catAverageRS * 100) / 100,
            averagePct: Math.round(catAveragePct * 100) / 100,
            // Os DOIS blocos marcam as suas linhas de apresentação: as duas do Custo dos
            // Produtos (dedução e líquido) e o subtotal dos Compromissos Financeiros. Nada
            // soma sub-rows hoje — o total do grupo vem de `expenseByGroupByMonth` —, e o
            // campo existe para que continue assim no próximo consumidor.
            apenasApresentacao: catKey === LABEL_DO_BLOCO || ehLinhaDeApresentacao(catKey) || ehDetalheDaSecao(catKey),
          }
        })

      return {
        group: g.group,
        label: g.label,
        values,
        // O cabeçalho exibe o líquido; `values` segue sendo o que soma no Total Despesas.
        valuesExibidas: g.group === GRUPO_CUSTO_PRODUTOS ? custoExibidoPorMes : undefined,
        totalSum,
        closedMonthsWithData,
        averageRS: Math.round(averageRS * 100) / 100,
        averagePct: Math.round(averagePct * 100) / 100,
        subRows,
        porVertente: g.group === GRUPO_MO_PRODUTIVA ? montaVertentes(moProdutivaPorVertente) : undefined,
      }
    })

  return { months, rows, incomeByMonth, totalIncome, totalIncomeMonthsCount }
}

/**
 * Calcula os dados do Hub baseando-se APENAS no mês anterior ao mês atual.
 * "Mês anterior" = mês imediatamente antes do mês corrente.
 *
 * Exemplo: se estamos em março/2026, busca apenas fevereiro/2026.
 *
 * Use esta função para recalcular percentuais automáticos de estrutura,
 * mantendo a base sempre no mês mais recente e completo.
 */
export async function calculateHubDataPrevMonth(
  tenantId: string,
  cliente: ClienteDoHub = supabase,
  livroPorMes?: Record<string, TributosDaCompra>,
  despesasDoLivro?: readonly CreditoDeDespesaDoLivro[],
): Promise<HubData> {
  // O REGIME decide QUAIS tributos da compra são recuperáveis — e sem ele o Híbrido deduziria
  // ICMS, PIS/COFINS e IPI, que ali estão dentro do DAS e COMPÕEM o custo. Ver
  // `custo-produtos-no-dre.ts`. Ausente = trata como regime discriminado, o comportamento
  // de antes.
  const { data: cfgRegime } = await cliente
    .from('tenant_settings')
    .select('tax_regime')
    .eq('tenant_id', tenantId)
    .maybeSingle()
  const regimeDoTenant = (cfgRegime as { tax_regime?: string } | null)?.tax_regime ?? null

  const now = new Date()
  // Cutoff: primeiro dia do mês atual (excluir mês em andamento)
  const cutoffStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  // Início do mês anterior: primeiro dia do mês anterior ao cutoff
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const prevMonthStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}-01`

  // Busca lançamentos apenas do mês anterior (>= início mês anterior e < início mês atual)
  const { data: entries, error } = await cliente
    .from('cash_entries')
    .select('type, amount, due_date, expense_group, expense_category, mao_de_obra_id, is_active, valor_nf, valor_icms, valor_pis, valor_cofins, valor_ipi, valor_cbs, valor_ibs')
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .gte('due_date', prevMonthStr)
    .lt('due_date', cutoffStr)
    .order('due_date', { ascending: true })

  if (error || !entries || entries.length === 0) {
    return { months: [], rows: [], incomeByMonth: {}, totalIncome: 0, totalIncomeMonthsCount: 0 }
  }

  // Agrupa dados por mês (YYYY-MM)
  const incomeByMonth: HubMonthData = {}
  const expenseByGroupByMonth: Record<string, HubMonthData> = {}
  // As vertentes da MO produtiva: { mao_de_obra_id ('' = principal) -> { monthKey -> total } }
  const moProdutivaPorVertente: Record<string, HubMonthData> = {}
  const expenseByCategoryByMonth: Record<string, { group: string; values: HubMonthData }> = {}
  // O bloco Custo dos Produtos é montado DEPOIS do laço, a partir destes dois acumuladores:
  // o subtotal líquido é do GRUPO INTEIRO no mês, não de uma entrada.
  const custoProdutosBrutoPorMes: HubMonthData = {}
  const creditoDeCompraPorMes: HubMonthData = {}
  // Os seis tributos abertos por mês — é deles que saem as sub-linhas por tributo.
  const tributosDaCompraPorMes: Record<string, TributosDaCompra> = {}

  for (const entry of entries) {
    const vencimento = entry.due_date as string
    const monthKey = vencimento.substring(0, 7) // 'YYYY-MM'
    const amount = Number(entry.amount) || 0

    if (entry.type === 'INCOME') {
      incomeByMonth[monthKey] = (incomeByMonth[monthKey] || 0) + amount
    } else if (entry.type === 'EXPENSE' && entry.expense_group) {
      const hasLrBreakdown = entry.valor_icms != null || entry.valor_pis != null || entry.valor_cofins != null || entry.valor_ipi != null
        || entry.valor_cbs != null || entry.valor_ibs != null

      // >>> COMPROMISSO FINANCEIRO — §5 e §6 do comando de 21/09/2026 <<<
      //
      // O lançamento se decompõe em juros (despesa financeira de verdade) e principal (que
      // entra no preço), e o que era `AMORTIZACAO` passa a ser lido DENTRO de Despesa Fixa —
      // o §7 exige que a amortização apareça uma vez só, no bloco. O `expense_group` GRAVADO
      // não muda: quem muda de lugar é esta leitura. A Análise Financeira contábil
      // (`pages/dfc/`) lê `cash_entries` direto e segue pondo a amortização depois do
      // resultado operacional.
      //
      // A regra mora em `compromissos-financeiros.ts`, e é a MESMA que o rateio usa — o §5
      // pede uma implementação só, e ela é chamada das duas cópias deste laço.
      // Uma leitura tipada só, em vez de seis acessos: o `database.types.ts` está
      // desatualizado para `cash_entries` e cada acesso direto vira um TS2339 a mais no
      // diagnóstico. As seis colunas existem — `juros_value` e `principal_value` vêm da
      // migração `20260922000001`.
      const lanc = entry as unknown as {
        expense_group?: string | null
        expense_category?: string | null
        juros_value?: number | null
        principal_value?: number | null
      }
      if (ehCompromissoFinanceiro(lanc.expense_category)) {
        const partes = classificarLancamentoDeDespesa({
          expense_group: lanc.expense_group,
          expense_category: lanc.expense_category,
          amount,
          juros_value: lanc.juros_value,
          principal_value: lanc.principal_value,
        })
        for (const parte of partes) {
          if (!expenseByGroupByMonth[parte.group]) expenseByGroupByMonth[parte.group] = {}
          expenseByGroupByMonth[parte.group][monthKey] =
            (expenseByGroupByMonth[parte.group][monthKey] || 0) + parte.amount

          if (!expenseByCategoryByMonth[parte.category]) {
            expenseByCategoryByMonth[parte.category] = { group: parte.group, values: {} }
          }
          expenseByCategoryByMonth[parte.category].values[monthKey] =
            (expenseByCategoryByMonth[parte.category].values[monthKey] || 0) + parte.amount
        }
        continue
      }

      // Nível grupo: sempre usa o amount total
      if (!expenseByGroupByMonth[entry.expense_group]) {
        expenseByGroupByMonth[entry.expense_group] = {}
      }
      expenseByGroupByMonth[entry.expense_group][monthKey] =
        (expenseByGroupByMonth[entry.expense_group][monthKey] || 0) + amount
      acumulaNaVertente(moProdutivaPorVertente, entry as unknown as LancamentoDaVertente, monthKey, amount)

      if (entry.expense_category) {
        const catKey = entry.expense_category as string
        if (!expenseByCategoryByMonth[catKey]) {
          expenseByCategoryByMonth[catKey] = { group: entry.expense_group, values: {} }
        }

        const isCustoProdutos = entry.expense_group === GRUPO_CUSTO_PRODUTOS

        // A CATEGORIA CARREGA O BRUTO. Antes ela carregava `amount − impostos`, e a dedução
        // aparecia como seis sub-rows POSITIVAS dentro do custo — o §9 do comando de
        // 21/09/2026 tira a dedução de dentro do custo e a transforma em linha própria, com
        // subtotal. Ver `custo-produtos-no-dre.ts`.
        expenseByCategoryByMonth[catKey].values[monthKey] =
          (expenseByCategoryByMonth[catKey].values[monthKey] || 0) + amount

        if (isCustoProdutos) {
          custoProdutosBrutoPorMes[monthKey] = (custoProdutosBrutoPorMes[monthKey] || 0) + amount
          // A SOMA SAI DA FONTE ÚNICA. Ela estava escrita à mão aqui E em
          // `pages/dre/[year].tsx`, somando os seis `valor_*` dos dois lados —
          // `copia-divergente.md` literal. Agora acrescentar um tributo ao crédito vale para as
          // duas leituras, e é o REGIME que decide quais entram.
          if (hasLrBreakdown) {
            // o CBS e o IBS em teste (vencimento até 28/02/2027) não abatem (dono do produto, 30/12/2026) — o Hub do mês anterior
            const tributos: TributosDaCompra = semCbsIbsEmTeste({
              icms: entry.valor_icms, pis: entry.valor_pis, cofins: entry.valor_cofins,
              ipi: entry.valor_ipi, cbs: entry.valor_cbs, ibs: entry.valor_ibs,
            }, vencimento)
            creditoDeCompraPorMes[monthKey] = (creditoDeCompraPorMes[monthKey] || 0)
              + creditoRecuperavelDaCompra(tributos, regimeDoTenant)

            const acc = tributosDaCompraPorMes[monthKey] ?? (tributosDaCompraPorMes[monthKey] = {})
            for (const k of ['icms', 'pis', 'cofins', 'ipi', 'cbs', 'ibs'] as const) {
              const v = Number(tributos[k])
              if (!Number.isFinite(v) || v === 0) continue
              acc[k] = (acc[k] ?? 0) + v
            }
          }
        }
      }
    }
  }

  // Os DOIS blocos de apresentação, e eles não se cruzam: um vive em Custo dos Produtos, o
  // outro em Despesa Fixa. Nenhum dos dois toca `expenseByGroupByMonth`, que é de onde saem o
  // total do grupo e o "Total Despesas" — é essa separação que mantém o resultado do mês.
  // O CRÉDITO DO LIVRO NOVO, só o do mês anterior — a mesma soma de `calculateHubData` (`copia-divergente.md`).
  for (const [mes, tributos] of Object.entries(livroPorMes ?? {})) {
    if (mes !== prevMonthStr.slice(0, 7)) continue
    acumularCreditoDoLivro(creditoDeCompraPorMes, tributosDaCompraPorMes, mes, tributos, regimeDoTenant)
  }
  aplicaCreditosSobreDespesas(expenseByGroupByMonth, expenseByCategoryByMonth, despesasDoLivro, regimeDoTenant,
    (mes) => (mes === prevMonthStr.slice(0, 7) ? mes : null))

  const custoExibidoPorMes = acrescentaBlocoDeCustoDosProdutos(
    expenseByCategoryByMonth, custoProdutosBrutoPorMes, creditoDeCompraPorMes,
    tributosDaCompraPorMes, regimeDoTenant,
  )

  const allMonthsSet = new Set<string>([
    ...Object.keys(incomeByMonth),
    ...Object.values(expenseByGroupByMonth).flatMap((m) => Object.keys(m)),
  ])
  const months = Array.from(allMonthsSet).sort()

  const totalIncome = Object.values(incomeByMonth).reduce((s, v) => s + v, 0)
  const totalIncomeMonthsCount = Object.keys(incomeByMonth).length

  const rows: HubRow[] = HUB_GROUPS
    .filter((g) => expenseByGroupByMonth[g.group])
    .map((g) => {
      const values = expenseByGroupByMonth[g.group] || {}
      const totalSum = Object.values(values).reduce((s, v) => s + v, 0)
      const closedMonthsWithData = Object.values(values).filter((v) => v > 0).length
      const averageRS = closedMonthsWithData > 0 ? totalSum / closedMonthsWithData : 0
      const averagePct = totalIncome > 0 ? (totalSum / totalIncome) * 100 : 0

      const subRows: HubSubRow[] = Object.entries(expenseByCategoryByMonth)
        .filter(([, cd]) => cd.group === g.group)
        // DOIS blocos têm ordem PRÓPRIA, e uma categoria pertence no máximo a um deles: as
        // duas linhas do Custo dos Produtos e as seis dos Compromissos Financeiros. Sem isso
        // elas caem todas no `?? 999` e saem intercaladas com o aluguel e a energia.
        .sort(([a], [b]) => (
          (ordemDaLinhaDeApresentacao(a) ?? ordemNoBloco(a) ?? ordemDaLinhaDaSecao(a) ?? CATEGORY_ORDER_MAP[a] ?? 999)
          - (ordemDaLinhaDeApresentacao(b) ?? ordemNoBloco(b) ?? ordemDaLinhaDaSecao(b) ?? CATEGORY_ORDER_MAP[b] ?? 999)
        ))
        .map(([catKey, cd]) => {
          const catValues = cd.values
          const catTotalSum = Object.values(catValues).reduce((s, v) => s + v, 0)
          const catClosedMonths = Object.values(catValues).filter((v) => v > 0).length
          const catAverageRS = catClosedMonths > 0 ? catTotalSum / catClosedMonths : 0
          const catAveragePct = totalIncome > 0 ? (catTotalSum / totalIncome) * 100 : 0
          return {
            categoryKey: catKey,
            label: CATEGORY_LABEL_MAP[catKey] || LR_TAX_CATEGORY_LABELS[catKey] || catKey,
            values: catValues,
            totalSum: catTotalSum,
            closedMonthsWithData: catClosedMonths,
            averageRS: Math.round(catAverageRS * 100) / 100,
            averagePct: Math.round(catAveragePct * 100) / 100,
            // Os DOIS blocos marcam as suas linhas de apresentação: as duas do Custo dos
            // Produtos (dedução e líquido) e o subtotal dos Compromissos Financeiros. Nada
            // soma sub-rows hoje — o total do grupo vem de `expenseByGroupByMonth` —, e o
            // campo existe para que continue assim no próximo consumidor.
            apenasApresentacao: catKey === LABEL_DO_BLOCO || ehLinhaDeApresentacao(catKey) || ehDetalheDaSecao(catKey),
          }
        })

      return {
        group: g.group,
        label: g.label,
        values,
        // O cabeçalho exibe o líquido; `values` segue sendo o que soma no Total Despesas.
        valuesExibidas: g.group === GRUPO_CUSTO_PRODUTOS ? custoExibidoPorMes : undefined,
        totalSum,
        closedMonthsWithData,
        averageRS: Math.round(averageRS * 100) / 100,
        averagePct: Math.round(averagePct * 100) / 100,
        subRows,
        porVertente: g.group === GRUPO_MO_PRODUTIVA ? montaVertentes(moProdutivaPorVertente) : undefined,
      }
    })

  return { months, rows, incomeByMonth, totalIncome, totalIncomeMonthsCount }
}

/**
 * Extrai os percentuais de estrutura do Hub para alimentar tenant_expense_config.
 * Retorna os percentuais em DECIMAL 0-1 (ex: 0.1049 = 10,49%).
 *
 * @param customBase - Denominador alternativo (ex: receitaBrutaBase para LR/Híbrido).
 *   Se não informado, usa totalIncome (comportamento padrão).
 * @param segment - Segmentação do tenant (`tenant_settings.calc_type`). Em REVENDA a MO
 *   PRODUTIVA é AGRUPADA na mão de obra indireta e devolvida zerada — ver nota abaixo.
 *   Fora de REVENDA (e quando não informada) o retorno é BIT-EXACT ao anterior.
 */
export function extractStructurePercents(
  hubData: HubData,
  customBase?: number,
  segment?: 'INDUSTRIALIZACAO' | 'REVENDA' | 'SERVICO' | null,
): {
  indirect_labor_percent: number
  fixed_expense_percent: number
  /**
   * COMPROMISSOS FINANCEIROS — §0 e §1 do comando de 02/10/2026.
   *
   * O percentual que SAIU de `fixed_expense_percent` e virou termo próprio. A soma dos dois é
   * BIT-EXACT ao `fixed_expense_percent` de antes desta rodada — é o invariante que mantém o
   * preço idêntico, e ele é afirmado em teste.
   */
  financial_commitments_percent: number
  variable_expense_percent: number
  financial_expense_percent: number
  production_labor_cost_percent: number
  /** IPD — Impostos POR DENTRO (IMPOSTO_FATURAMENTO_DENTRO + REGIME_TRIBUTARIO). Entra na MC. */
  tax_on_revenue_percent: number
  /** IPF — Impostos POR FORA (grupo IMPOSTO). Deduzem da RB para formar ROB. NÃO entra na MC. */
  external_taxes_percent: number
  /** AT — Atividades Operacionais de Entrega (grupo ATIVIDADES_TERCEIRIZADAS). Entra na MC. */
  outsourced_activities_percent: number
  /** DEDUCAO_RECEITA — devoluções, estornos, abatimentos. Deduzem da RB para formar ROB. */
  deducao_receita_percent: number
  /** Grupo COMISSOES do HUB. Entra na MC. */
  commission_percent_hub: number
} {
  const base = customBase != null && customBase > 0 ? customBase : null

  const findPct = (group: string) => {
    const row = hubData.rows.find((r) => r.group === group)
    if (!row) return 0
    if (base != null) {
      // Usa base customizada como denominador (ex: Receita Bruta para LR/Híbrido)
      return row.totalSum / base
    }
    return row.averagePct / 100 // converte % para decimal (usa totalIncome como base)
  }

  // MO Administrativa/Indireta (grupos que vão para o coeficiente).
  //
  // REVENDA: não existe mão de obra PRODUTIVA — quem revende não produz. A tela de
  // precificação já zera a MO produtiva nesse segmento (content.component.tsx:715,
  // `laborCostMonthly`/`productWorkloadMinutes` = 0 quando o calcType efetivo é REVENDA),
  // mas zerava SEM REALOCAR. Como a cascata do Motor RRO só tem QUATRO baldes de despesa
  // (MO indireta, fixa, variável, financeira), o custo lançado no Hub como MO produtiva
  // simplesmente SUMIA — não aparecia na precificação nem na cascata. Aqui ele é agrupado
  // na MO indireta, que é justamente o balde que sobrevive em REVENDA.
  //
  // Fora de REVENDA (INDUSTRIALIZACAO, SERVICO ou segmento não informado) a expressão é
  // literalmente a de antes: nada é somado e a MO produtiva volta pelo seu próprio campo.
  const isRevenda = segment === 'REVENDA'
  const moProdutiva = findPct('MAO_DE_OBRA_PRODUTIVA')
  const moAdminBase = findPct('MAO_DE_OBRA_ADMINISTRATIVA') + findPct('MAO_DE_OBRA')
  const moAdmin = isRevenda ? moAdminBase + moProdutiva : moAdminBase

  // IPD — Impostos POR DENTRO (entram na MC).
  // IMPOSTO_FATURAMENTO_DENTRO = ICMS próprio, PIS, COFINS, ISS operacional, FCP_ICMS_PROPRIO.
  // REGIME_TRIBUTARIO = DAS do Simples Nacional (alíquota efetiva consolidada).
  const taxesInside = findPct('IMPOSTO_FATURAMENTO_DENTRO') + findPct('REGIME_TRIBUTARIO')

  // IPF — Impostos POR FORA (deduzem da RB, NÃO entram na MC).
  // Grupo IMPOSTO inclui CBS, IBS, ICMS-ST, DIFAL, IPI destacado, ISS retido, FCP-ST, PIS/COFINS Monofásico.
  const taxesOutside = findPct('IMPOSTO')

  // AT — Atividades Operacionais de Entrega (entra na MC como variável).
  const outsourcedActivities = findPct('ATIVIDADES_TERCEIRIZADAS')

  // DEDUCAO_RECEITA (deduz da RB para formar ROB; NÃO entra na MC).
  const deducaoReceita = findPct('DEDUCAO_RECEITA')

  const commissionsHub = findPct('COMISSOES')

  const somaDoGrupo = (group: string) => hubData.rows.find((r) => r.group === group)?.totalSum ?? 0

  /**
   * `findPct`, mas com o compromisso SOMADO DE VOLTA a `DESPESA_FIXA`.
   *
   * >>> POR QUE RECONSTRUIR O GRUPO, E NÃO SOMAR OS DOIS `findPct` <<<
   *
   * `findPct` devolve `row.averagePct / 100`, que **já está arredondado** a 1e-4 por linha. Com
   * o compromisso em grupo próprio, `findPct('DESPESA_FIXA') + findPct('COMPROMISSO…')` é a
   * soma de DUAS parcelas arredondadas, e ela pode diferir do valor único de antes em 1e-4.
   *
   * 1e-4 no divisor MOVE O PREÇO, e o §0 chama isso de defeito. Reconstruindo o `totalSum` do
   * grupo e arredondando UMA vez, esta função devolve para `DESPESA_FIXA` exatamente o número
   * que devolvia antes de o bloco sair de lá.
   */
  const findPctComOsCompromissosDeVolta = (group: string) => {
    if (group !== 'DESPESA_FIXA') return findPct(group)
    const soma = somaDoGrupo('DESPESA_FIXA') + somaDoGrupo(BLOCO_COMPROMISSOS)
    if (base != null) return soma / base
    return hubData.totalIncome > 0 ? Math.round((soma / hubData.totalIncome) * 10000) / 10000 : 0
  }

  /**
   * A BASE DA DESPESA FIXA **COM** O COMPROMISSO — na forma EXATA de antes desta rodada:
   * `findPct` por grupo, somados, e só então arredondados pelo chamador.
   */
  const pctDaBaseDaDespesaFixaComOsCompromissos =
    GRUPOS_DA_BASE_DA_DESPESA_FIXA.reduce((acc, g) => acc + findPctComOsCompromissosDeVolta(g), 0)

  /** Só o compromisso. Zero quando não há lançamento — e aí a fixa fica igual à de antes. */
  const pctDosCompromissosFinanceiros = findPct(BLOCO_COMPROMISSOS)

  return {
    indirect_labor_percent: Math.round(moAdmin * 10000) / 10000,
      // >>> A BASE DA DESPESA FIXA INCLUI OS COMPROMISSOS FINANCEIROS — §5 do comando <<<
    //
    // Parcela de financiamento, empréstimo, consórcio e amortização de principal VENCEM MESMO
    // SEM VENDA. O preço tem de cobri-las, e até aqui a amortização ficava de fora: o grupo
    // `AMORTIZACAO` existe desde 09/09/2026 e nunca entrou no rateio.
    //
    // Somar o GRUPO inteiro é correto porque TODAS as categorias de `AMORTIZACAO` são do
    // bloco — há caso afirmando isso, e ele fica vermelho no dia em que alguém criar uma que
    // não seja. As outras quatro categorias do bloco já são `DESPESA_FIXA`.
    //
    // A soma é IDEMPOTENTE de propósito: `calculateHubData` dobra a amortização dentro de
    // `DESPESA_FIXA` para a tela, e aí `findPct('AMORTIZACAO')` devolve zero. Um `HubData` com
    // os dois grupos separados e um já dobrado dão o MESMO número.
    //
    // `INVESTIMENTO` NUNCA entra: ele só acontece se sobrar dinheiro, e sai do lucro.
    // >>> E O COMPROMISSOS FINANCEIROS SAI DELA, SEM MUDAR A SOMA — §0 de 02/10/2026 <<<
    //
    // `classificarLancamentoDeDespesa` passou a ler as categorias do bloco em
    // `COMPROMISSOS_FINANCEIROS`, então `findPct('DESPESA_FIXA')` já vem SEM elas.
    // `findPctComOsCompromissosDeVolta` as soma de volta ANTES do arredondamento — ver a nota
    // dela, que é a razão de não bastar somar dois `findPct`.
    //
    // >>> POR QUE ARREDONDAR O TOTAL E SUBTRAIR, EM VEZ DE ARREDONDAR CADA UM <<<
    //
    // `round4(a) + round4(b)` pode diferir de `round4(a + b)` em 1e-4 — e 1e-4 no divisor MOVE
    // O PREÇO. O §0 chama isso de defeito, não de arredondamento. Com o total arredondado uma
    // vez e o compromisso subtraído dele em unidades inteiras de 1e-4, a soma das duas parcelas
    // é IGUAL AO CENTAVO ao `fixed_expense_percent` que esta função devolvia antes, qualquer
    // que seja a divisão entre elas.
    ...(() => {
      const totalMil = Math.round(pctDaBaseDaDespesaFixaComOsCompromissos * 10000)
      // O clamp não é defensividade decorativa: `findPct` pode devolver um compromisso maior
      // que o total se um lançamento negativo zerar a fixa, e um `fixed_expense_percent`
      // negativo entraria no divisor como se fosse receita.
      const compMil = Math.min(Math.max(Math.round(pctDosCompromissosFinanceiros * 10000), 0), Math.max(totalMil, 0))
      return {
        fixed_expense_percent: (totalMil - compMil) / 10000,
        financial_commitments_percent: compMil / 10000,
      }
    })(),
    variable_expense_percent: Math.round(findPct('DESPESA_VARIAVEL') * 10000) / 10000,
    financial_expense_percent: Math.round(findPct('DESPESA_FINANCEIRA') * 10000) / 10000,
    // REVENDA: já contabilizada dentro de `indirect_labor_percent` — devolver aqui de novo
    // seria dupla contagem.
    production_labor_cost_percent: isRevenda ? 0 : Math.round(moProdutiva * 10000) / 10000,
    tax_on_revenue_percent: Math.round(taxesInside * 10000) / 10000,
    external_taxes_percent: Math.round(taxesOutside * 10000) / 10000,
    outsourced_activities_percent: Math.round(outsourcedActivities * 10000) / 10000,
    deducao_receita_percent: Math.round(deducaoReceita * 10000) / 10000,
    commission_percent_hub: Math.round(commissionsHub * 10000) / 10000,
  }
}
