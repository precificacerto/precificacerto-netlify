/**
 * dre-ano-entradas.ts — o processamento das entradas de caixa do HUB/DRE anual.
 *
 * Estava inteiro dentro de `src/pages/dre/[year].tsx`, onde nenhum caso podia alcançá-lo. Saiu
 * de lá pela razão de `teste-que-nao-exercita.md`: a pergunta "se eu desfizer a correção, este
 * caso fica vermelho?" não tinha resposta enquanto a função não fosse chamável.
 *
 * >>> A RESTRIÇÃO QUE ESTE MÓDULO CARREGA <<<
 *
 * O bloco CUSTO DOS PRODUTOS tem três linhas (bruto, dedução, líquido) e **só a primeira entra
 * no resultado do mês** — `custo-produtos-no-dre.ts` explica por quê. `somaMensalDasLinhas` é
 * a conta que monta o resultado, e é ela que filtra `apenasApresentacao`. Um caso afirma que o
 * número que ela devolve é IDÊNTICO ao da montagem anterior a esta etapa.
 */
import { CASHIER_CATEGORY, YEARLY_AVERAGE_CATEGORIES } from '@/constants/cashier-category'
import { ResultData, TableDataType } from '@/shared/enums/dre-year-base'
import {
  creditoRecuperavelDaCompra,
  semCbsIbsEmTeste,
  montarBlocoDeCustoDosProdutos,
  detalheDoCreditoPorGrupo,
  temBreakdownDeCompra,
  LINHAS_DE_APRESENTACAO_DO_CUSTO,
  type TributosDaCompra,
  type RegimeDoBloco,
} from '@/utils/custo-produtos-no-dre'
import {
  ehCompromissoFinanceiro,
  LABEL_DO_BLOCO,
  ordemNoBloco,
} from '@/utils/compromissos-financeiros'
import { acumularCreditoDoLivro, type CreditoDeDespesaDoLivro } from '@/utils/creditos/creditos-do-livro-na-dre'
import { montarSecaoDeCreditosSobreDespesas, GRUPO_CREDITOS_SOBRE_DESPESAS } from '@/utils/creditos/creditos-sobre-despesas'

/**
 * As chaves que NÃO são mês. `apenasApresentacao` e `ordem` PRECISAM estar aqui: quem soma os
 * meses itera sobre as chaves ausentes deste conjunto e faz `+value` — `+true` é 1, e a linha
 * entraria no resultado valendo um real.
 */
export const CHAVES_QUE_NAO_SAO_MES = new Set([
  'key', 'category', 'expenseGroup', 'apenasApresentacao', 'ordem',
  'totalSum', 'average', 'monthsBiggerThanZero', 'totalAverage', 'overallSum',
])

/**
 * A SOMA POR MÊS de um conjunto de linhas — é ela que produz o resultado do mês na tela.
 *
 * >>> O FILTRO ABAIXO É A RESTRIÇÃO DO §9 <<<
 * As duas linhas novas do bloco Custo dos Produtos decompõem um valor que JÁ está no caixa.
 * Somá-las contaria o crédito duas vezes e o lucro do mês subiria sozinho.
 */
export function somaMensalDasLinhas(entries: TableDataType[]): Record<string, number> {
  return entries
    .filter((e) => !e.apenasApresentacao)
    .reduce((acc, entry) => {
      for (const [key, value] of Object.entries(entry)) {
        if (!CHAVES_QUE_NAO_SAO_MES.has(key)) {
          acc[key] = (acc[key] || 0) + +(value as number)
        }
      }
      return acc
    }, {} as { [month: string]: number })
}

type ExtendedTableDataType = TableDataType & {
  [key: string]: number | string | boolean | undefined
}

export const months = [
  { key: 'JAN', value: 'jan' },
  { key: 'FEV', value: 'feb' },
  { key: 'MAR', value: 'mar' },
  { key: 'ABR', value: 'apr' },
  { key: 'MAI', value: 'may' },
  { key: 'JUN', value: 'jun' },
  { key: 'JUL', value: 'jul' },
  { key: 'AGO', value: 'ago' },
  { key: 'SET', value: 'sep' },
  { key: 'OUT', value: 'oct' },
  { key: 'NOV', value: 'nov' },
  { key: 'DEZ', value: 'dec' },
]

export function effectiveIncomeAmount(entry: any): number {
  if (entry.payment_method === 'CARTAO_CREDITO' && entry.anticipated_amount != null && Number(entry.anticipated_amount) > 0) {
    return Math.max(0, Number(entry.amount) - Number(entry.anticipated_amount))
  }
  return Number(entry.amount) || 0
}

export type ProcessItem = {
  category: string
  expenseGroup?: string
  price: number
  month: string
  apenasApresentacao?: boolean
  ordem?: number
}

/**
 * `livroPorMes`: o crédito APROPRIADO do livro novo (`credito_lancamento`), por mês da competência 'AAAA-MM', já filtrado por
 * `creditosDoLivroPorMes` (`creditos/creditos-do-livro-na-dre.ts`). Entra na dedução do bloco Custo dos Produtos do mês da competência, ao lado
 * do crédito das notas antigas; o resultado do mês não muda (as linhas do bloco são apresentação). Ausente = só o caminho antigo, como antes.
 *
 * `despesasDoLivro`: o crédito APROPRIADO das despesas que NÃO são custo dos produtos (`creditosDeDespesaDoLivro`). A linha da categoria passa a
 * mostrar o custo líquido (pago − crédito, no mês da competência do crédito) e a seção "Créditos sobre despesas" mostra o crédito, com o detalhe
 * por dentro × por fora, por tributo e por grupo de despesa (dono do produto, 28/12/2026). O resultado do mês não muda: o total da seção soma,
 * e líquido + crédito = o pago. Ausente ou vazio = a DRE de antes.
 */
export function processYearEntries(
  entries: any[],
  _year: number,
  regime: RegimeDoBloco,
  livroPorMes?: Record<string, TributosDaCompra>,
  despesasDoLivro?: readonly CreditoDeDespesaDoLivro[],
): ResultData {
  const incomeItems: ProcessItem[] = []
  const expenseItems: ProcessItem[] = []
  const custoProdutosBrutoPorMes: Record<string, number> = {}
  const creditoDeCompraPorMes: Record<string, number> = {}
  const tributosDaCompraPorMes: Record<string, TributosDaCompra> = {}
  const subtotalDoBlocoPorMes: Record<string, number> = {}

  entries.forEach((entry: any) => {
    const monthIdx = parseInt((entry.due_date || '').slice(5, 7), 10) - 1
    const monthDef = months[monthIdx]
    if (!monthDef) return
    const monthVal = monthDef.value

    if (entry.type === 'INCOME') {
      // Espelha a DFC: BOLETO/CHEQUE pendente (sem paid_date) não entra no HUB
      if ((entry.payment_method === 'BOLETO' || entry.payment_method === 'CHEQUE_PRE_DATADO') && !entry.paid_date) return
      incomeItems.push({
        category: entry.expense_category || entry.description || 'RECEITA_VENDAS',
        expenseGroup: entry.expense_group || undefined,
        price: effectiveIncomeAmount(entry),
        month: monthVal,
      })
      return
    }

    // EXPENSE — só despesas efetivamente pagas contam no HUB/DRE (igual à DFC)
    if (!entry.paid_date) return

    const amount = Number(entry.amount) || 0
    const group = entry.expense_group || undefined
    const category = entry.expense_category || entry.description || 'DESPESA_GERAL'

    // CUSTO DOS PRODUTOS — a categoria carrega o BRUTO, e a dedução vira linha própria.
    //
    // Antes daqui a categoria recebia `amount − taxSum` e uma linha POSITIVA de "Impostos
    // Recuperáveis sobre Compras" recebia `taxSum` — a dedução ficava DENTRO do custo. O §9 do
    // comando de 21/09/2026 a tira de lá. A soma das linhas que entram no resultado era
    // `(amount − taxSum) + taxSum = amount` e passa a ser `amount`: o resultado do mês não muda.
    //
    // O crédito e o subtotal são acumulados por mês e só viram linha DEPOIS do laço, porque o
    // subtotal líquido é do GRUPO INTEIRO no mês, não de uma entrada.
    if (group === 'CUSTO_PRODUTOS') {
      // o CBS e o IBS em teste (vencimento até 28/02/2027) não abatem (dono do produto, 30/12/2026)
      const tributos = semCbsIbsEmTeste({
        icms: entry.valor_icms, pis: entry.valor_pis, cofins: entry.valor_cofins,
        ipi: entry.valor_ipi, cbs: entry.valor_cbs, ibs: entry.valor_ibs,
      }, entry.due_date)
      custoProdutosBrutoPorMes[monthVal] = (custoProdutosBrutoPorMes[monthVal] || 0) + amount
      if (temBreakdownDeCompra(tributos)) {
        creditoDeCompraPorMes[monthVal] =
          (creditoDeCompraPorMes[monthVal] || 0) + creditoRecuperavelDaCompra(tributos, regime)

        // Os seis abertos, para as sub-linhas por tributo.
        const acc = tributosDaCompraPorMes[monthVal] ?? (tributosDaCompraPorMes[monthVal] = {})
        for (const k of ['icms', 'pis', 'cofins', 'ipi', 'cbs', 'ibs'] as const) {
          const v = Number((tributos as Record<string, unknown>)[k])
          if (!Number.isFinite(v) || v === 0) continue
          acc[k] = (acc[k] ?? 0) + v
        }
      }
    }

    // >>> COMPROMISSOS FINANCEIROS — o bloco dentro de Despesa Fixa, §7 <<<
    //
    // A categoria é LIDA como `DESPESA_FIXA` mesmo quando o grupo gravado é `AMORTIZACAO`: o
    // §7 exige que a amortização apareça uma vez só, dentro do bloco. O grupo GRAVADO não
    // muda — a Análise Financeira contábil (`pages/dfc/`) continua pondo a amortização depois
    // do resultado operacional, e o valor dela lá não muda.
    //
    // É o mesmo desenho do bloco de cima: o subtotal é do GRUPO no mês, não de uma entrada, e
    // por isso só vira linha depois do laço.
    if (ehCompromissoFinanceiro(category)) {
      expenseItems.push({
        category, expenseGroup: 'DESPESA_FIXA', price: amount, month: monthVal,
        ordem: ordemNoBloco(category) ?? undefined,
      })
      subtotalDoBlocoPorMes[monthVal] = (subtotalDoBlocoPorMes[monthVal] || 0) + amount
      return
    }

    expenseItems.push({ category, expenseGroup: group, price: amount, month: monthVal })
  })

  // CRÉDITOS SOBRE DESPESAS (dono do produto, 28/12/2026): o crédito sai da linha da despesa (que fica com o custo líquido) e entra na seção.
  // A linha é achada como o laço acima a acha: a categoria (ou a descrição), e o compromisso financeiro lido em Despesa Fixa, dentro do bloco.
  // Vem ANTES do subtotal do bloco dos compromissos, para que ele também fique líquido.
  const secao = montarSecaoDeCreditosSobreDespesas(despesasDoLivro ?? [], regime, (mesIso) =>
    mesIso.slice(0, 4) === String(_year) ? months[parseInt(mesIso.slice(5, 7), 10) - 1]?.value ?? null : null)
  for (const a of secao.abatimentos) {
    const category = a.categoria || a.descricao || 'DESPESA_GERAL'
    if (ehCompromissoFinanceiro(category)) {
      expenseItems.push({ category, expenseGroup: 'DESPESA_FIXA', price: -a.credito, month: a.mes, ordem: ordemNoBloco(category) ?? undefined })
      subtotalDoBlocoPorMes[a.mes] = (subtotalDoBlocoPorMes[a.mes] || 0) - a.credito
      continue
    }
    expenseItems.push({ category, expenseGroup: a.grupo, price: -a.credito, month: a.mes })
  }
  for (const [month, linhas] of Object.entries(secao.linhasPorMes)) {
    for (const l of linhas) {
      expenseItems.push({
        category: l.label, expenseGroup: GRUPO_CREDITOS_SOBRE_DESPESAS, price: l.valor, month,
        apenasApresentacao: l.total ? undefined : true, ordem: l.ordem,
      })
    }
  }

  // O SUBTOTAL do bloco. Ele NÃO entra no resultado do mês: é a soma de linhas que já estão
  // lá, e somá-lo contaria o bloco duas vezes. Sem compromisso lançado, nenhuma linha — um
  // subtotal de R$ 0,00 afirmaria que a empresa não tem compromisso (`ausente-vs-falso.md`).
  for (const [month, price] of Object.entries(subtotalDoBlocoPorMes)) {
    expenseItems.push({
      category: LABEL_DO_BLOCO, expenseGroup: 'DESPESA_FIXA', price, month,
      apenasApresentacao: true, ordem: ordemNoBloco(LABEL_DO_BLOCO) ?? undefined,
    })
  }

  // O CRÉDITO DO LIVRO NOVO, no mês da competência (o pagamento da parcela para CBS e IBS; a entrada para ICMS, PIS, COFINS e IPI). O custo
  // bruto continua sendo o que foi pago no mês; o líquido do bloco é bruto − crédito, e os dois somados dão o custo de aquisição.
  for (const [mesIso, tributos] of Object.entries(livroPorMes ?? {})) {
    if (mesIso.slice(0, 4) !== String(_year)) continue
    const monthDef = months[parseInt(mesIso.slice(5, 7), 10) - 1]
    if (!monthDef) continue
    acumularCreditoDoLivro(creditoDeCompraPorMes, tributosDaCompraPorMes, monthDef.value, tributos, regime)
  }

  // Os meses do bloco: os com custo pago E os com crédito do livro (o ICMS da entrada pode cair num mês sem parcela paga).
  for (const month of Array.from(new Set([...Object.keys(custoProdutosBrutoPorMes), ...Object.keys(creditoDeCompraPorMes)]))) {
    const bloco = montarBlocoDeCustoDosProdutos({
      valorBrutoPago: custoProdutosBrutoPorMes[month] || 0,
      creditoRecuperavel: creditoDeCompraPorMes[month] || 0,
      regime,
    })
    // Uma linha só = sem crédito naquele mês (Simples, MEI, ou nenhum tributo informado).
    if (bloco.linhas.length < 3) continue

    const apresentar = (rotulo: string, price: number, ordem: number) => expenseItems.push({
      category: rotulo, expenseGroup: 'CUSTO_PRODUTOS', price, month,
      apenasApresentacao: true, ordem,
    })

    /*
      >>> O LÍQUIDO VEM POR ÚLTIMO — PO, 05/10/2026. ISTO INVERTE O 21/09/2026 <<<

      ── A decisão de 21/09, e por que ela estava certa ──
      O líquido vinha PRIMEIRO, com ordem 9_989, porque o cabeçalho do grupo no Hub exibia um
      número misturado (líquido nos meses, bruto na média) e *"quem usa o cabeçalho para
      conferir preço usa o número errado"*. Pôr o líquido no topo dava ao leitor o número que
      forma preço antes de ele somar as parcelas erradas.

      ── A decisão de 05/10, e o que mudou ──
      O cabeçalho foi corrigido nesta mesma rodada: passa a anunciar o BRUTO nos meses E na
      média (`hub-tab.component.tsx`). Com o cabeçalho honesto o motivo do 21/09 deixa de
      existir, e o líquido volta para onde a aritmética o põe — no fim, como RESULTADO.

      Não é que a régua trocou de dono: é que a tela mudou debaixo dela
      (`decisao-sob-regra-da-epoca.md`).

      >>> E AQUI A ORDEM É A DA INSERÇÃO, NÃO A DA CONSTANTE — medido <<<

      `ordem` é transportado até a linha da tabela (`row.ordem`, abaixo), mas NENHUMA tela do
      DRE do ano ordena por ele: medido por busca em `src/`, não existe `sort` que o leia. A
      sequência que o usuário vê é a destas chamadas, de cima para baixo.

      Consequência, e é o que o §5 do comando mandava conferir: trocar `liquido.ordem` de
      9_989 para 9_997 NÃO moveria nada aqui. Se só a constante tivesse mudado, o Hub passaria
      a ler de cima para baixo e o ano continuaria com o líquido na frente — as duas leituras
      divergindo, que é exatamente o que `custo-produtos-no-dre.ts` existe para impedir.

      Por isso a sequência foi reescrita: bruto → dedução → detalhe por tributo → líquido. O
      laço dos tributos estava DEPOIS das três chamadas e subiu, para que o líquido feche o
      bloco também aqui.

      As categorias reais (Fornecedores, Matéria Prima…) continuam carregando o bruto e
      entrando no resultado — a linha "Custo bruto" é o AGREGADO delas, e é apresentação como
      as outras.
    */
    apresentar(LINHAS_DE_APRESENTACAO_DO_CUSTO.bruto.label, bloco.linhas[0].valor, LINHAS_DE_APRESENTACAO_DO_CUSTO.bruto.ordem)
    apresentar(LINHAS_DE_APRESENTACAO_DO_CUSTO.creditos.label, bloco.linhas[1].valor, LINHAS_DE_APRESENTACAO_DO_CUSTO.creditos.ordem)

    // Os dois grupos do crédito (por dentro: ICMS, PIS/COFINS; por fora: IPI, CBS, IBS), cada um com o subtotal e os seus tributos.
    for (const d of detalheDoCreditoPorGrupo(tributosDaCompraPorMes[month], regime)) {
      apresentar(d.label, -d.valor, d.ordem)
    }

    apresentar(LINHAS_DE_APRESENTACAO_DO_CUSTO.liquido.label, bloco.linhas[2].valor, LINHAS_DE_APRESENTACAO_DO_CUSTO.liquido.ordem)
  }

  return {
    incomeData: aggregateByCategory(incomeItems),
    expenseData: aggregateByCategory(expenseItems),
  }
}

export function aggregateByCategory(items: ProcessItem[]): TableDataType[] {
  const filteredItems = items.filter((item) => item.category !== CASHIER_CATEGORY.INCOME?.DEFICIT_FINANCEIRO?.key)

  const monthCatAgg: Record<string, {
    monthData: Record<string, number>
    expenseGroup?: string
    apenasApresentacao?: boolean
    ordem?: number
  }> = {}
  filteredItems.forEach((item) => {
    if (!monthCatAgg[item.category]) {
      monthCatAgg[item.category] = {
        monthData: {},
        expenseGroup: item.expenseGroup,
        apenasApresentacao: item.apenasApresentacao,
        ordem: item.ordem,
      }
    }
    if (!monthCatAgg[item.category].expenseGroup && item.expenseGroup) monthCatAgg[item.category].expenseGroup = item.expenseGroup
    const monthData = monthCatAgg[item.category].monthData
    monthData[item.month] = (monthData[item.month] || 0) + item.price
  })

  let keyIdx = 0
  return Object.entries(monthCatAgg).map(([category, { monthData, expenseGroup, apenasApresentacao, ordem }]) => {
    const row: any = {
      key: keyIdx++,
      category,
      expenseGroup,
      apenasApresentacao,
      ordem,
      jan: 0, feb: 0, mar: 0, apr: 0, may: 0, jun: 0,
      jul: 0, ago: 0, sep: 0, oct: 0, nov: 0, dec: 0,
      totalSum: 0, average: 0, totalAverage: 0, overallSum: 0,
    }

    let monthsBiggerThanZero = 0
    for (const [month, value] of Object.entries(monthData)) {
      row[month] = value
      row.totalSum += value
      // A LINHA DE DEDUÇÃO É NEGATIVA, e `> 0` a deixaria com média zero e somatório zero —
      // exibindo travessão onde há valor. O `!== 0` vale SÓ para as linhas do bloco; para
      // todas as outras nada muda, porque `amount` de caixa nunca é negativo.
      if (apenasApresentacao ? value !== 0 : value > 0) monthsBiggerThanZero++
    }
    row.average = monthsBiggerThanZero > 0 ? +(row.totalSum / monthsBiggerThanZero).toFixed(2) : 0

    return row
  })
}

export function isCurrentMonthAndYear(monthKey: string, year: number): boolean {
  const now = new Date()
  const currentMonth = now.toLocaleString('en-US', { month: 'short' }).replace('.', '').toLowerCase()
  const currentYear = now.getFullYear()
  return monthKey === currentMonth && year === currentYear
}

/**
 * `totalSum`, `average` e `monthsBiggerThanZero` de cada linha, ignorando o mês corrente.
 *
 * >>> POR QUE `CHAVES_QUE_NAO_SAO_MES` É CRÍTICO AQUI <<<
 * Este laço percorre TODAS as chaves da linha e faz `Number(obj[key])`. `apenasApresentacao` é
 * booleano e `ordem` vale 9.998: fora daquele conjunto, `true` viraria 1 e a ordem viraria
 * quase dez mil reais somados ao somatório da linha.
 */
export function averageWithoutCurrentMonth(entries: TableDataType[], year: number) {
  return entries.map((obj: ExtendedTableDataType) => {
    let sum = 0
    let monthsCount = 0
    const isYearly = Object.values(YEARLY_AVERAGE_CATEGORIES).some(category => category.key === obj.category)

    for (const key in obj) {
      if (!CHAVES_QUE_NAO_SAO_MES.has(key)) {
        const v = Number(obj[key]) || 0
        // Ver a nota em `aggregateByCategory`: o `!== 0` vale só para a linha de dedução.
        const conta = obj.apenasApresentacao ? v !== 0 : v > 0
        if (!isCurrentMonthAndYear(key, year) && conta) {
          sum += v
          monthsCount = isYearly ? 12 : monthsCount + 1
        }
      }
    }

    return {
      ...obj,
      totalSum: sum,
      average: monthsCount === 0 ? 0 : sum / monthsCount,
      monthsBiggerThanZero: monthsCount,
    }
  })
}

