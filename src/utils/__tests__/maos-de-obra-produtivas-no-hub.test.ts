/**
 * As mãos de obra produtivas (vertentes) no Hub — dono do produto, 08/12/2026.
 *
 * O lançamento do grupo MAO_DE_OBRA_PRODUTIVA diz de qual vertente ele é (`mao_de_obra_id`; NULL = a principal).
 * O Hub agrupa a média de cada vertente, e o custo mensal da PRINCIPAL (que vira o custo por minuto de hoje) passa a
 * ser só o dela. O TOTAL do grupo não muda: ele segue somando no Total Despesas e nos percentuais de estrutura.
 */
import { calculateHubData, calculateHubDataPrevMonth, type ClienteDoHub } from '@/utils/hub-engine'
import { recalcExpenseConfigFromCashflow } from '@/utils/recalc-expense-config'

/** O livro de créditos vazio (sem crédito de despesa): o recálculo lê o livro desde 28/12/2026, e aqui ele não muda nada. */
const LIVRO_VAZIO = async () => ({ porMes: {}, despesas: [] as never[] })

type Linha = Record<string, unknown>

const VERTENTE_ALUMINIO = '11111111-0000-0000-0000-00000000a1a1'

/** O cliente do Supabase reduzido ao que o Hub e o recálculo pedem: filtros são ignorados, a tabela decide a resposta. */
function clienteFalso(tabelas: Record<string, Linha[]>): ClienteDoHub {
  const consulta = (tabela: string) => {
    const linhas = tabelas[tabela] ?? []
    const resposta = { data: linhas, error: null as unknown }
    const encadeia: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'lte', 'gte', 'lt', 'order']) encadeia[m] = () => encadeia
    encadeia.maybeSingle = async () => ({ data: linhas[0] ?? null, error: null as unknown })
    encadeia.single = async () => ({ data: linhas[0] ?? null, error: null as unknown })
    encadeia.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve(resposta).then(ok, erro)
    return encadeia
  }
  return { from: consulta } as unknown as ClienteDoHub
}

const receita = (due_date: string, amount: number): Linha => ({
  type: 'INCOME', amount, due_date, is_active: true, paid_date: due_date, payment_method: 'PIX',
})
const moProdutiva = (due_date: string, amount: number, mao_de_obra_id: string | null): Linha => ({
  type: 'EXPENSE', amount, due_date, is_active: true, paid_date: due_date,
  expense_group: 'MAO_DE_OBRA_PRODUTIVA', expense_category: 'SALARIOS_PRODUCAO', mao_de_obra_id,
})

const COM_VERTENTE: Linha[] = [
  receita('2026-10-05', 40000), receita('2026-11-05', 40000),
  moProdutiva('2026-10-10', 5000, null), moProdutiva('2026-10-10', 3000, VERTENTE_ALUMINIO),
  moProdutiva('2026-11-10', 5000, null), moProdutiva('2026-11-10', 3000, VERTENTE_ALUMINIO),
]
const SO_PRINCIPAL: Linha[] = [
  receita('2026-10-05', 40000), receita('2026-11-05', 40000),
  moProdutiva('2026-10-10', 5000, null), moProdutiva('2026-11-10', 5000, null),
]

beforeEach(() => { jest.useFakeTimers().setSystemTime(new Date('2026-12-08T12:00:00')) })
afterEach(() => { jest.useRealTimers() })

describe('o Hub separa a média de cada mão de obra produtiva', () => {
  it('o total do grupo segue sendo a soma de todas as vertentes', async () => {
    const hub = await calculateHubData('t', clienteFalso({ cash_entries: COM_VERTENTE }))
    const linha = hub.rows.find((r) => r.group === 'MAO_DE_OBRA_PRODUTIVA')!
    expect(linha.totalSum).toBe(16000)
    expect(linha.averageRS).toBe(8000)
  })

  it('cada vertente tem a sua média, e a principal é a de mao_de_obra_id nulo', async () => {
    const hub = await calculateHubData('t', clienteFalso({ cash_entries: COM_VERTENTE }))
    const linha = hub.rows.find((r) => r.group === 'MAO_DE_OBRA_PRODUTIVA')!
    const porId = Object.fromEntries((linha.porVertente ?? []).map((v) => [String(v.maoDeObraId), v.averageRS]))
    expect(porId).toEqual({ null: 5000, [VERTENTE_ALUMINIO]: 3000 })
  })

  it('a principal vem primeiro', async () => {
    const hub = await calculateHubData('t', clienteFalso({ cash_entries: COM_VERTENTE }))
    const linha = hub.rows.find((r) => r.group === 'MAO_DE_OBRA_PRODUTIVA')!
    expect(linha.porVertente?.[0].maoDeObraId).toBeNull()
  })

  it('a cópia do mês anterior separa do mesmo jeito', async () => {
    const hub = await calculateHubDataPrevMonth('t', clienteFalso({ cash_entries: COM_VERTENTE.filter((l) => String(l.due_date).startsWith('2026-11')) }))
    const linha = hub.rows.find((r) => r.group === 'MAO_DE_OBRA_PRODUTIVA')!
    const porId = Object.fromEntries((linha.porVertente ?? []).map((v) => [String(v.maoDeObraId), v.averageRS]))
    expect(porId).toEqual({ null: 5000, [VERTENTE_ALUMINIO]: 3000 })
  })

  it('outro grupo não ganha vertentes', async () => {
    const hub = await calculateHubData('t', clienteFalso({ cash_entries: [...COM_VERTENTE, {
      type: 'EXPENSE', amount: 900, due_date: '2026-10-12', is_active: true, paid_date: '2026-10-12',
      expense_group: 'DESPESA_FIXA', expense_category: 'ALUGUEL', mao_de_obra_id: null,
    }] }))
    expect(hub.rows.find((r) => r.group === 'DESPESA_FIXA')!.porVertente).toBeUndefined()
  })
})

describe('o custo mensal da mão de obra principal é só o dela', () => {
  const tabelas = (cash: Linha[]) => ({
    cash_entries: cash,
    tenant_settings: [{ tax_regime: 'SIMPLES_NACIONAL', calc_type: 'INDUSTRIALIZACAO' }],
    tenant_expense_config: [{ production_labor_cost: 0 }],
  })

  it('com uma vertente lançada, a principal não leva o salário dela', async () => {
    const r = await recalcExpenseConfigFromCashflow('t', clienteFalso(tabelas(COM_VERTENTE)), LIVRO_VAZIO)
    expect(r?.production_labor_cost_hub).toBe(5000)
  })

  it('sem vertente nenhuma, é a média do grupo, como antes', async () => {
    const r = await recalcExpenseConfigFromCashflow('t', clienteFalso(tabelas(SO_PRINCIPAL)), LIVRO_VAZIO)
    expect(r?.production_labor_cost_hub).toBe(5000)
  })

  it('o percentual de estrutura segue com o total do grupo', async () => {
    const r = await recalcExpenseConfigFromCashflow('t', clienteFalso(tabelas(COM_VERTENTE)), LIVRO_VAZIO)
    // 16000 de 80000 de receita = 20%
    expect(r?.production_labor_percent).toBe(20)
  })
})
