/**
 * @jest-environment node
 *
 * CRÉDITOS SOBRE DESPESAS (dono do produto, 28/12/2026). Na reforma (Lucro Real) tudo gera crédito: luz, água, telefone, serviço de terceiro.
 * Na DRE, a linha da despesa fica com o CUSTO LÍQUIDO e o CRÉDITO vai para a seção "Créditos sobre despesas", que agrupa o crédito de toda
 * despesa — fixa, variável, financeira. E no Hub o percentual de despesa que vai à precificação usa o custo de verdade (o líquido).
 *
 * Cada asserção fica vermelha sem a correção. Os números "de antes" foram medidos com o código da `origin/main` (3b390608), antes do código
 * novo existir (`baseline-measurement.md`, regra d). Valores, contas e tenants fictícios.
 */
import { processYearEntries, somaMensalDasLinhas } from '@/utils/dre-ano-entradas'
import { creditosDeDespesaDoLivro, creditosDoLivroPorMes, type CreditoDoLivroNaDre, type CreditoDeDespesaDoLivro } from '@/utils/creditos/creditos-do-livro-na-dre'
import { LINHAS_DA_SECAO, TRIBUTOS_DA_SECAO, linhaDoGrupoNaSecao, montarSecaoDeCreditosSobreDespesas, GRUPO_CREDITOS_SOBRE_DESPESAS } from '@/utils/creditos/creditos-sobre-despesas'
import { LINHAS_DE_APRESENTACAO_DO_CUSTO, TRIBUTOS_QUE_NAO_CREDITAM } from '@/utils/custo-produtos-no-dre'
import { calculateHubData, calculateHubDataPrevMonth, extractStructurePercents, type ClienteDoHub } from '@/utils/hub-engine'
import { recalcExpenseConfigFromCashflow, lerLivroPelaRota, type LivroDoHub } from '@/utils/recalc-expense-config'
import { aggregateEntries, buildDre } from '@/pages/dfc'
import { getExpenseGroupLabel } from '@/constants/cashier-category'

type Linha = Record<string, unknown>

const N = null as number | null
const S = null as string | null
const desp = (grupo: string | null, categoria: string, valor: number, due: string, paid: string | null, extra: Linha = {}) => ({
    type: 'EXPENSE', amount: valor, due_date: due, paid_date: paid, is_active: true, expense_group: grupo, expense_category: categoria, description: S, category: S,
    payment_method: 'PIX', anticipated_amount: N, valor_icms: N, valor_pis: N, valor_cofins: N, valor_ipi: N, valor_cbs: N, valor_ibs: N, ...extra,
})
const receita = (due: string, valor: number) => ({ ...desp(null, 'RECEITA_VENDAS', 0, due, due), type: 'INCOME', amount: valor })

/** O mesmo fluxo de caixa que mediu a `origin/main`: março e abril de 2026, com despesa fixa, variável, financeira, compromisso, RT, custo. */
const FIXTURE = [
    receita('2026-03-01', 10000),
    receita('2026-04-01', 8000),
    desp('DESPESA_FIXA', 'AGUA', 200, '2026-03-10', '2026-03-10'),
    desp('DESPESA_FIXA', 'ENERGIA_ELETRICA', 450, '2026-04-10', '2026-04-11'),
    desp('DESPESA_VARIAVEL', 'COMBUSTIVEIS', 300, '2026-03-15', '2026-03-15'),
    desp('DESPESA_FINANCEIRA', 'TAXAS_BANCARIAS', 120, '2026-03-20', '2026-03-20'),
    desp('DESPESA_FIXA', 'TELEFONE', 90, '2026-04-20', null),
    desp('CUSTO_PRODUTOS', 'FORNECEDORES', 1000, '2026-03-05', '2026-03-05', { valor_icms: 120, valor_pis: 16.5, valor_cofins: 76, valor_cbs: 9, valor_ibs: 1 }),
    desp('DESPESA_FIXA', 'Empréstimos', 500, '2026-03-25', '2026-03-25'),
    desp('RESERVA_TECNICA', 'RT', 50, '2026-04-25', '2026-04-25'),
    desp('ATIVIDADES_TERCEIRIZADAS', 'FRETE_ENTREGA', 210, '2026-04-02', '2026-04-02'),
    desp('IMPOSTO', 'IMPOSTO_CBS', 330, '2026-04-12', '2026-04-12'),
]

const conta = (grupo: string | null, categoria: string | null, extra: Partial<NonNullable<CreditoDoLivroNaDre['conta']>> = {}): NonNullable<CreditoDoLivroNaDre['conta']> =>
    ({ grupo, ativa: true, tributosAntigos: {}, categoria, descricao: null, ...extra })
const credito = (tributo: string, valor: number, competencia: string | null, c: CreditoDoLivroNaDre['conta'], status = 'APROPRIADO'): CreditoDoLivroNaDre =>
    ({ tributo, valor, status, competencia, anoTeste: false, conta: c }) // o mecanismo do livro; o CBS/IBS em teste é de `teste-fora-da-dre-e-do-hub.test.ts`

const AGUA = conta('DESPESA_FIXA', 'AGUA')
/** A água de março: paga R$ 200,00, com R$ 50,00 de crédito apropriado (ICMS 30 + PIS 3,30 + COFINS 15,20 + CBS 1,35 + IBS 0,15). */
const LIVRO_DA_AGUA = [
    credito('ICMS', 30, '2026-03-10', AGUA), credito('PIS', 3.3, '2026-03-10', AGUA), credito('COFINS', 15.2, '2026-03-10', AGUA),
    credito('CBS', 1.35, '2026-03-10', AGUA), credito('IBS', 0.15, '2026-03-10', AGUA),
]

const linha = (dre: ReturnType<typeof processYearEntries>, rotulo: string) => dre.expenseData.find((l) => l.category === rotulo) as unknown as Record<string, number> | undefined
const { total: TOTAL, porDentro: POR_DENTRO, porFora: POR_FORA } = LINHAS_DA_SECAO

// ── o filtro do livro ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('creditosDeDespesaDoLivro: o crédito das despesas que não são custo dos produtos', () => {
    it('por mês, grupo e categoria; o custo dos produtos fica no bloco próprio, e não aqui', () => {
        const livro = [...LIVRO_DA_AGUA, credito('ICMS', 170, '2026-03-05', conta('CUSTO_PRODUTOS', 'FORNECEDORES'))]
        expect(creditosDeDespesaDoLivro(livro)).toEqual([
            { mes: '2026-03', grupo: 'DESPESA_FIXA', categoria: 'AGUA', descricao: null, tributos: { icms: 30, pis: 3.3, cofins: 15.2, cbs: 1.35, ibs: 0.15 } },
        ])
        // e o bloco do custo dos produtos não recebe a água
        expect(creditosDoLivroPorMes(livro)).toEqual({ '2026-03': { icms: 170 } })
    })

    it('a parcela não paga (a apropriar), o estorno, a conta inativa, a sem grupo, a excluída e a do caminho antigo não entram', () => {
        expect(creditosDeDespesaDoLivro([
            credito('CBS', 9, null, AGUA, 'A_APROPRIAR'),
            credito('CBS', 9, '2026-03-12', AGUA, 'ESTORNADO'),
            credito('ICMS', 9, '2026-03-12', { ...AGUA, ativa: false }),
            credito('ICMS', 9, '2026-03-12', conta(null, 'AGUA')),
            credito('ICMS', 9, '2026-03-12', null),
            credito('ICMS', 9, '2026-03-12', { ...AGUA, tributosAntigos: { icms: 4 } }),
        ])).toEqual([])
    })

    it('IS, ICMS-ST, DIFAL, FCP e IPI de custo nunca creditam', () => {
        expect([...TRIBUTOS_QUE_NAO_CREDITAM]).toEqual(['IS', 'ICMS_ST', 'DIFAL', 'FCP', 'IPI_CUSTO'])
        expect(creditosDeDespesaDoLivro(TRIBUTOS_QUE_NAO_CREDITAM.map((t) => credito(t, 40, '2026-03-12', AGUA)))).toEqual([])
    })
})

// ── a DRE do ano ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('a DRE do ano: a linha da despesa com o líquido e a seção "Créditos sobre despesas"', () => {
    it('água paga R$ 200,00 com R$ 50,00 de crédito → a linha da água R$ 150,00 e a seção R$ 50,00; a soma é o pago', () => {
        const dre = processYearEntries(FIXTURE, 2026, 'LUCRO_REAL', {}, creditosDeDespesaDoLivro(LIVRO_DA_AGUA))
        expect(linha(dre, 'AGUA')?.mar).toBe(150)
        expect(linha(dre, TOTAL.label)?.mar).toBe(50)
        expect(linha(dre, TOTAL.label)?.expenseGroup as unknown).toBe(GRUPO_CREDITOS_SOBRE_DESPESAS)
        expect(getExpenseGroupLabel(GRUPO_CREDITOS_SOBRE_DESPESAS)).toBe('Créditos sobre despesas')
        // por dentro (ICMS 30 + PIS/COFINS 18,50) e por fora (CBS 1,35 + IBS 0,15), e os tributos
        expect(linha(dre, POR_DENTRO.label)?.mar).toBe(48.5)
        expect(linha(dre, POR_FORA.label)?.mar).toBe(1.5)
        expect(linha(dre, TRIBUTOS_DA_SECAO.icms.label)?.mar).toBe(30)
        expect(linha(dre, TRIBUTOS_DA_SECAO.pisCofins.label)?.mar).toBe(18.5)
        expect(linha(dre, linhaDoGrupoNaSecao('DESPESA_FIXA').label)?.mar).toBe(50)
        // o resultado do mês não muda (medido na origin/main: março R$ 2.120,00, abril R$ 1.040,00)
        expect(somaMensalDasLinhas(dre.expenseData)).toMatchObject({ mar: 2120, apr: 1040 })
        // só o total da seção soma; o detalhe é apresentação
        expect(dre.expenseData.filter((l) => String(l.expenseGroup) === GRUPO_CREDITOS_SOBRE_DESPESAS && !l.apenasApresentacao).map((l) => l.category)).toEqual([TOTAL.label])
    })

    it('despesa fixa, variável e financeira entram todas na seção, cada uma com a sua linha por grupo', () => {
        const livro = [
            ...LIVRO_DA_AGUA,
            credito('CBS', 27, '2026-03-15', conta('DESPESA_VARIAVEL', 'COMBUSTIVEIS')),
            credito('IBS', 12, '2026-03-20', conta('DESPESA_FINANCEIRA', 'TAXAS_BANCARIAS')),
        ]
        const dre = processYearEntries(FIXTURE, 2026, 'LUCRO_REAL', {}, creditosDeDespesaDoLivro(livro))
        expect([linha(dre, 'AGUA')?.mar, linha(dre, 'COMBUSTIVEIS')?.mar, linha(dre, 'TAXAS_BANCARIAS')?.mar]).toEqual([150, 273, 108])
        expect(linha(dre, TOTAL.label)?.mar).toBe(89)
        expect(['DESPESA_FIXA', 'DESPESA_VARIAVEL', 'DESPESA_FINANCEIRA'].map((g) => linha(dre, linhaDoGrupoNaSecao(g).label)?.mar)).toEqual([50, 27, 12])
        expect(somaMensalDasLinhas(dre.expenseData)).toMatchObject({ mar: 2120, apr: 1040 })
    })

    it('a ordem: o total, por dentro e os seus tributos, por fora e os seus tributos, e os grupos — depois de todas as despesas', () => {
        const dre = processYearEntries(FIXTURE, 2026, 'LUCRO_REAL', {}, creditosDeDespesaDoLivro(LIVRO_DA_AGUA))
        const daSecao = dre.expenseData.filter((l) => String(l.expenseGroup) === GRUPO_CREDITOS_SOBRE_DESPESAS).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0)).map((l) => l.category)
        expect(daSecao).toEqual([TOTAL.label, POR_DENTRO.label, TRIBUTOS_DA_SECAO.icms.label, TRIBUTOS_DA_SECAO.pisCofins.label, POR_FORA.label,
            TRIBUTOS_DA_SECAO.cbs.label, TRIBUTOS_DA_SECAO.ibs.label, linhaDoGrupoNaSecao('DESPESA_FIXA').label])
        const maiorOrdemFora = Math.max(...dre.expenseData.filter((l) => String(l.expenseGroup) !== GRUPO_CREDITOS_SOBRE_DESPESAS).map((l) => l.ordem ?? 0))
        expect(TOTAL.ordem).toBeGreaterThan(maiorOrdemFora)
    })

    it('o crédito entra no mês da competência; o de outro ano não entra', () => {
        const livro = [credito('ICMS', 20, '2026-05-02', AGUA), credito('ICMS', 70, '2025-12-20', AGUA)]
        const dre = processYearEntries(FIXTURE, 2026, 'LUCRO_REAL', {}, creditosDeDespesaDoLivro(livro))
        expect([linha(dre, 'AGUA')?.mar, linha(dre, 'AGUA')?.may]).toEqual([200, -20])
        expect(linha(dre, TOTAL.label)?.totalSum).toBe(20)
    })

    it('o Simples e o MEI não creditam; o Híbrido só CBS e IBS', () => {
        const despesas = creditosDeDespesaDoLivro(LIVRO_DA_AGUA)
        for (const r of ['SIMPLES_NACIONAL', 'MEI']) {
            const simples = processYearEntries(FIXTURE, 2026, r, {}, despesas)
            expect(linha(simples, 'AGUA')?.mar).toBe(200)
            expect(linha(simples, TOTAL.label)).toBeUndefined()
        }
        const hibrido = processYearEntries(FIXTURE, 2026, 'SIMPLES_HIBRIDO', {}, despesas)
        expect([linha(hibrido, 'AGUA')?.mar, linha(hibrido, TOTAL.label)?.mar]).toEqual([198.5, 1.5])
        expect(linha(hibrido, POR_DENTRO.label)).toBeUndefined()
    })

    it('o custo dos produtos continua no bloco próprio e não aparece na seção (sem duplicar)', () => {
        const livro = [...LIVRO_DA_AGUA, credito('ICMS', 170, '2026-03-05', conta('CUSTO_PRODUTOS', 'FORNECEDORES'))]
        const dre = processYearEntries(FIXTURE, 2026, 'LUCRO_REAL', creditosDoLivroPorMes(livro), creditosDeDespesaDoLivro(livro))
        // a compra antiga de março/2026 traz CBS 9 + IBS 1: são teste e não abatem desde 30/12/2026 ("Tirar da DRE e Hub")
        expect(linha(dre, LINHAS_DE_APRESENTACAO_DO_CUSTO.creditos.label)?.mar).toBe(-(120 + 16.5 + 76 + 170))
        expect(linha(dre, TOTAL.label)?.mar).toBe(50)
        expect(linha(dre, 'FORNECEDORES')?.mar).toBe(1000)
    })

    it('o compromisso financeiro com crédito fica líquido dentro do bloco, e o subtotal do bloco também', () => {
        const livro = [credito('CBS', 40, '2026-03-25', conta('DESPESA_FIXA', 'Empréstimos'))]
        const dre = processYearEntries(FIXTURE, 2026, 'LUCRO_REAL', {}, creditosDeDespesaDoLivro(livro))
        expect([linha(dre, 'Empréstimos')?.mar, linha(dre, 'Compromissos Financeiros')?.mar, linha(dre, TOTAL.label)?.mar]).toEqual([460, 460, 40])
    })

    it('com o livro vazio, a DRE é a de antes, em todo regime', () => {
        for (const r of ['LUCRO_REAL', 'LUCRO_PRESUMIDO', 'SIMPLES_HIBRIDO', 'SIMPLES_NACIONAL']) {
            expect(processYearEntries(FIXTURE, 2026, r, {}, [])).toEqual(processYearEntries(FIXTURE, 2026, r))
        }
        // os números da origin/main
        const dre = processYearEntries(FIXTURE, 2026, 'LUCRO_REAL', {}, [])
        expect(somaMensalDasLinhas(dre.expenseData)).toMatchObject({ mar: 2120, apr: 1040 })
        expect([linha(dre, 'AGUA')?.mar, linha(dre, TOTAL.label)]).toEqual([200, undefined])
    })
})

// ── o Hub e a precificação ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

function clienteFalso(tabelas: Record<string, unknown[]>): ClienteDoHub {
    const consulta = (tabela: string) => {
        const linhas = tabelas[tabela] ?? []
        const encadeia: Record<string, unknown> = {}
        for (const m of ['select', 'eq', 'lte', 'gte', 'lt', 'order']) encadeia[m] = () => encadeia
        encadeia.maybeSingle = async () => ({ data: linhas[0] ?? null, error: null as unknown })
        encadeia.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve({ data: linhas, error: null as unknown }).then(ok, erro)
        return encadeia
    }
    return { from: consulta } as unknown as ClienteDoHub
}
const TABELAS = (regime: string) => ({ tenant_settings: [{ tax_regime: regime, calc_type: 'INDUSTRIALIZACAO' }], cash_entries: FIXTURE, tenant_expense_config: [] as unknown[] })
const grupo = (h: Awaited<ReturnType<typeof calculateHubData>>, g: string) => h.rows.find((r) => r.group === g)

describe('o Hub: o percentual que vai à precificação usa o custo de verdade (o líquido)', () => {
    beforeEach(() => { jest.useFakeTimers().setSystemTime(new Date('2026-05-15T12:00:00')) })
    afterEach(() => { jest.useRealTimers() })

    it('despesa fixa R$ 200,00 com R$ 50,00 de crédito → o Hub usa R$ 150,00 no percentual', async () => {
        const sem = await calculateHubData('t', clienteFalso(TABELAS('LUCRO_REAL')))
        const com = await calculateHubData('t', clienteFalso(TABELAS('LUCRO_REAL')), {}, creditosDeDespesaDoLivro(LIVRO_DA_AGUA))
        // medido na origin/main: Despesas Fixas R$ 650,00 (água 200 + energia 450), 3,61%; fixed_expense_percent 0,0361
        expect([grupo(sem, 'DESPESA_FIXA')?.totalSum, grupo(sem, 'DESPESA_FIXA')?.averagePct, extractStructurePercents(sem).fixed_expense_percent]).toEqual([650, 3.61, 0.0361])
        expect(grupo(com, 'DESPESA_FIXA')?.values['2026-03']).toBe(150)
        expect(grupo(com, 'DESPESA_FIXA')?.totalSum).toBe(600)
        expect(grupo(com, 'DESPESA_FIXA')?.subRows.find((s) => s.categoryKey === 'AGUA')?.values['2026-03']).toBe(150)
        // 600 / 18.000 = 3,33%
        expect(extractStructurePercents(com).fixed_expense_percent).toBe(0.0333)
        // o crédito vai para o grupo da seção, que nenhum percentual lê; o Total Despesas (a soma dos grupos) continua o pago
        expect(grupo(com, GRUPO_CREDITOS_SOBRE_DESPESAS)?.values).toEqual({ '2026-03': 50 })
        const total = (h: typeof com) => h.rows.reduce((s, r) => s + (r.values['2026-03'] || 0), 0)
        expect(total(com)).toBe(total(sem))
        // os outros percentuais não mudam
        const semAFixa = (p: ReturnType<typeof extractStructurePercents>) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'fixed_expense_percent'))
        expect(semAFixa(extractStructurePercents(com))).toEqual(semAFixa(extractStructurePercents(sem)))
    })

    it('variável e financeira também saem líquidas; o detalhe da seção é apresentação', async () => {
        const livro = [credito('CBS', 30, '2026-03-15', conta('DESPESA_VARIAVEL', 'COMBUSTIVEIS')), credito('IBS', 20, '2026-03-20', conta('DESPESA_FINANCEIRA', 'TAXAS_BANCARIAS'))]
        const com = await calculateHubData('t', clienteFalso(TABELAS('LUCRO_REAL')), {}, creditosDeDespesaDoLivro(livro))
        const p = extractStructurePercents(com)
        expect([grupo(com, 'DESPESA_VARIAVEL')?.totalSum, grupo(com, 'DESPESA_FINANCEIRA')?.totalSum]).toEqual([270, 100])
        expect([p.variable_expense_percent, p.financial_expense_percent]).toEqual([0.015, 0.0056])
        const secao = grupo(com, GRUPO_CREDITOS_SOBRE_DESPESAS)!
        expect(secao.subRows.every((s) => s.apenasApresentacao)).toBe(true)
        expect(secao.subRows.find((s) => s.categoryKey === POR_FORA.key)?.values).toEqual({ '2026-03': 50 })
    })

    it('o mês corrente fica fora (o corte do Hub); a cópia do mês anterior lê só o mês anterior', async () => {
        const livro = [credito('ICMS', 50, '2026-04-11', conta('DESPESA_FIXA', 'ENERGIA_ELETRICA')), credito('ICMS', 33, '2026-05-02', AGUA), credito('ICMS', 10, '2026-03-10', AGUA)]
        const todos = await calculateHubData('t', clienteFalso(TABELAS('LUCRO_REAL')), {}, creditosDeDespesaDoLivro(livro))
        expect(grupo(todos, GRUPO_CREDITOS_SOBRE_DESPESAS)?.values).toEqual({ '2026-03': 10, '2026-04': 50 })
        const doMes = { ...TABELAS('LUCRO_REAL'), cash_entries: FIXTURE.filter((e) => e.due_date.startsWith('2026-04')) }
        const prev = await calculateHubDataPrevMonth('t', clienteFalso(doMes), {}, creditosDeDespesaDoLivro(livro))
        // medido na origin/main: fixed_expense_percent do mês anterior 0,0675 (energia 450 + telefone 90 = 540 sobre 8.000; a cópia do mês
        // anterior não exige a baixa)
        expect(extractStructurePercents(await calculateHubDataPrevMonth('t', clienteFalso(doMes))).fixed_expense_percent).toBe(0.0675)
        expect(grupo(prev, 'DESPESA_FIXA')?.totalSum).toBe(490)
        expect(grupo(prev, GRUPO_CREDITOS_SOBRE_DESPESAS)?.values).toEqual({ '2026-04': 50 })
    })

    it('o compromisso financeiro com crédito sai do grupo Compromissos Financeiros, e não da despesa fixa', async () => {
        const livro = [credito('CBS', 40, '2026-03-25', conta('DESPESA_FIXA', 'Empréstimos'))]
        const com = await calculateHubData('t', clienteFalso(TABELAS('LUCRO_REAL')), {}, creditosDeDespesaDoLivro(livro))
        // medido na origin/main: Compromissos Financeiros R$ 500,00, Despesas Fixas R$ 650,00
        expect([grupo(com, 'COMPROMISSOS_FINANCEIROS')?.totalSum, grupo(com, 'DESPESA_FIXA')?.totalSum]).toEqual([460, 650])
        expect(grupo(com, 'COMPROMISSOS_FINANCEIROS')?.subRows.find((r) => r.categoryKey === 'Empréstimos')?.values['2026-03']).toBe(460)
    })

    it('o Simples não credita: o percentual é o de antes', async () => {
        const sem = await calculateHubData('t', clienteFalso(TABELAS('SIMPLES_NACIONAL')))
        const com = await calculateHubData('t', clienteFalso(TABELAS('SIMPLES_NACIONAL')), {}, creditosDeDespesaDoLivro(LIVRO_DA_AGUA))
        expect(com).toEqual(sem)
    })

    it('com o livro vazio, o Hub é o de antes (os números da origin/main)', async () => {
        const vazio = await calculateHubData('t', clienteFalso(TABELAS('LUCRO_REAL')), {}, [])
        expect(vazio).toEqual(await calculateHubData('t', clienteFalso(TABELAS('LUCRO_REAL'))))
        expect(vazio.rows.map((r) => [r.group, r.totalSum, r.averagePct])).toEqual([
            ['CUSTO_PRODUTOS', 1000, 5.56], ['DESPESA_FIXA', 650, 3.61], ['COMPROMISSOS_FINANCEIROS', 500, 2.78], ['DESPESA_VARIAVEL', 300, 1.67],
            ['ATIVIDADES_TERCEIRIZADAS', 210, 1.17], ['DESPESA_FINANCEIRA', 120, 0.67], ['RESERVA_TECNICA', 50, 0.28], ['IMPOSTO', 330, 1.83],
        ])
    })
})

describe('o recálculo da precificação lê o livro, e não grava sem ele', () => {
    beforeEach(() => { jest.useFakeTimers().setSystemTime(new Date('2026-05-15T12:00:00')) })
    afterEach(() => { jest.useRealTimers() })

    it('o percentual de despesa fixa gravado é o do líquido', async () => {
        const livro: LivroDoHub = { porMes: {}, despesas: creditosDeDespesaDoLivro(LIVRO_DA_AGUA) }
        const vazio: LivroDoHub = { porMes: {}, despesas: [] }
        const com = await recalcExpenseConfigFromCashflow('t', clienteFalso(TABELAS('LUCRO_REAL')), async () => livro)
        const sem = await recalcExpenseConfigFromCashflow('t', clienteFalso(TABELAS('LUCRO_REAL')), async () => vazio)
        // Lucro Real: base = 18.000 − 330 (impostos por fora) − 210 (terceirizadas) = 17.460
        // medido na origin/main: 3,73% e R$ 325,00 por mês ((200 + 450) / 2); o compromisso (2,86%) sai da fixa arredondado à parte
        expect([sem?.fixed_expense_percent, sem?.fixed_expense_monthly, sem?.financial_commitments_percent]).toEqual([3.73, 325, 2.86])
        expect(com?.fixed_expense_percent).toBe(3.44) // (600 + 500) / 17.460 = 6,30% − 2,86%
        expect(com?.fixed_expense_monthly).toBe(300) // (150 + 450) / 2
        expect(com?.financial_commitments_percent).toBe(2.86)
    })

    it('livro que não pôde ser lido: nada é recalculado (a configuração gravada continua valendo)', async () => {
        const erro = jest.spyOn(console, 'error').mockImplementation(() => undefined)
        expect(await recalcExpenseConfigFromCashflow('t', clienteFalso(TABELAS('LUCRO_REAL')), async () => ({ falta: 'rota caiu' }))).toBeNull()
        expect(String(erro.mock.calls[0][0])).toContain('rota caiu')
        erro.mockRestore()
    })

    it('o leitor do navegador: a rota; sem a tabela (409) o livro está vazio; outra falha é falta', async () => {
        const original = global.fetch
        const responder = (status: number, corpo: unknown) => { global.fetch = jest.fn(async () => ({ status, ok: status < 300, json: async () => corpo })) as unknown as typeof fetch }
        try {
            responder(200, { linhas: LIVRO_DA_AGUA })
            expect(await lerLivroPelaRota('2026-04-30')).toEqual({ porMes: {}, despesas: creditosDeDespesaDoLivro(LIVRO_DA_AGUA) })
            expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe('/api/creditos/dre?de=2000-01-01&ate=2026-04-30')
            responder(409, {})
            expect(await lerLivroPelaRota('2026-04-30')).toEqual({ porMes: {}, despesas: [] })
            responder(403, {})
            expect(await lerLivroPelaRota('2026-04-30')).toHaveProperty('falta')
        } finally { global.fetch = original }
    })
})

// ── a Análise Financeira ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('a Análise Financeira: as despesas líquidas e a linha "Créditos sobre despesas"', () => {
    const entradas = FIXTURE as unknown as Parameters<typeof aggregateEntries>[0]
    const livroDfc = (despesas: CreditoDeDespesaDoLivro[], regime = 'LUCRO_REAL') => ({ porMes: {}, despesas, ano: 2026, regime })
    const valor = (rows: ReturnType<typeof buildDre>, k: string) => rows.find((r) => r.key === k)?.values

    it('a despesa fixa fica com o líquido, a linha da seção com o crédito, e o Lucro Líquido não muda', () => {
        const livro = [...LIVRO_DA_AGUA, credito('IBS', 12, '2026-03-20', conta('DESPESA_FINANCEIRA', 'TAXAS_BANCARIAS'))]
        const com = buildDre(aggregateEntries(entradas, livroDfc(creditosDeDespesaDoLivro(livro))), 'LUCRO_REAL', 'INDUSTRIALIZACAO')
        // medido na origin/main: Despesa Fixa mar 200, Despesas Financeiras mar 120, Despesas Operacionais mar 500, Lucro Líquido mar 7.880
        expect(valor(com, 'desp_fixa')?.mar).toBe(150)
        expect(valor(com, 'desp_financeira')?.mar).toBe(108)
        expect(valor(com, 'desp_creditos')?.mar).toBe(62)
        expect(valor(com, 'desp_creditos_por_dentro')?.mar).toBe(48.5)
        expect(valor(com, 'desp_creditos_por_fora')?.mar).toBe(13.5)
        expect(valor(com, 'desp_op_header')?.mar).toBe(512)
        expect(valor(com, 'lucro_liquido')?.mar).toBe(7880)
        expect(valor(com, 'resultado_financeiro')?.mar).toBe(8380)
    })

    it('o Simples não credita; com o livro vazio a demonstração é a de antes', () => {
        const despesas = creditosDeDespesaDoLivro(LIVRO_DA_AGUA)
        expect(aggregateEntries(entradas, livroDfc(despesas, 'SIMPLES_NACIONAL'))).toEqual(aggregateEntries(entradas))
        const antes = buildDre(aggregateEntries(entradas), 'LUCRO_REAL', 'INDUSTRIALIZACAO')
        expect(buildDre(aggregateEntries(entradas, livroDfc([])), 'LUCRO_REAL', 'INDUSTRIALIZACAO')).toEqual(antes)
        expect(antes.find((r) => r.key === 'desp_creditos')).toBeUndefined()
        expect(valor(antes, 'lucro_liquido')?.mar).toBe(7880)
    })

    it('os impostos recuperáveis sobre compras separados por dentro × por fora (somados, a linha de antes)', () => {
        const rows = buildDre(aggregateEntries(entradas), 'LUCRO_REAL', 'INDUSTRIALIZACAO')
        // a compra de março/2026: o CBS 9 + IBS 1 são teste e ficam no custo desde 30/12/2026 (eram 222,50 = 212,50 por dentro + 10 por fora);
        // o por fora com crédito real está em `teste-fora-da-dre-e-do-hub.test.ts` (01/03/2027)
        expect(valor(rows, 'cmv_impostos_rec')?.mar).toBe(212.5)
        expect(valor(rows, 'cmv_impostos_rec_por_dentro')?.mar).toBe(212.5)
        expect(valor(rows, 'cmv_impostos_rec_por_fora')?.mar ?? 0).toBe(0)
    })
})

describe('montarSecaoDeCreditosSobreDespesas: o regime decide', () => {
    it('Presumido e Real creditam os seis; Híbrido CBS e IBS; Simples e MEI nada', () => {
        const despesas = creditosDeDespesaDoLivro(LIVRO_DA_AGUA)
        const total = (r: string) => montarSecaoDeCreditosSobreDespesas(despesas, r, (m) => m).abatimentos.map((a) => a.credito)
        expect([total('LUCRO_REAL'), total('LUCRO_PRESUMIDO'), total('SIMPLES_HIBRIDO'), total('SIMPLES_NACIONAL'), total('MEI')]).toEqual([[50], [50], [1.5], [], []])
    })
})
