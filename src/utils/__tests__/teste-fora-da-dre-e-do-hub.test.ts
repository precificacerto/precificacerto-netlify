/**
 * @jest-environment node
 *
 * O CBS E O IBS EM TESTE NÃO ABATEM CUSTO EM LUGAR NENHUM (dono do produto, 30/12/2026: "Tirar da DRE e Hub").
 *
 * Até esta rodada, o CBS e o IBS de 2026 (e, desde a rodada 1 do #658, os de jan–fev/2027) entravam como crédito na DRE, no Hub, na Análise
 * Financeira e na seção "Créditos sobre despesas", pelos dois caminhos: o livro novo (`credito_lancamento`) e as colunas `valor_cbs`/`valor_ibs`
 * da conta a pagar (o bloco fiscal antigo). Agora o crédito de CBS/IBS só abate custo a partir de 01/03/2027:
 *  - no livro novo, a marca gravada `ano_teste` decide (a competência do CBS/IBS é o PAGAMENTO, e o teste é pela EMISSÃO — só a marca sabe);
 *  - no caminho antigo, o VENCIMENTO da conta (o mês em que a DRE a conta, e a mesma data da tela "Créditos de impostos" para as notas antigas),
 *    por `dentroDoTesteDaReforma`.
 * ICMS, PIS, COFINS e IPI não mudam. Custo líquido = pago − créditos reais. Valores, contas e tenants fictícios.
 */
import { processYearEntries } from '@/utils/dre-ano-entradas'
import { GRUPOS_DO_CREDITO, LINHAS_DE_APRESENTACAO_DO_CUSTO } from '@/utils/custo-produtos-no-dre'
import { creditosDeDespesaDoLivro, creditosDoLivroPorMes, type CreditoDoLivroNaDre } from '@/utils/creditos/creditos-do-livro-na-dre'
import { linhasDasNotasAntigas } from '@/utils/creditos/creditos-das-notas-antigas'
import { calculateHubData, calculateHubDataPrevMonth, type ClienteDoHub } from '@/utils/hub-engine'
import { aggregateEntries } from '@/pages/dfc'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-0000000000a1'
const { bruto: BRUTO, creditos: CREDITOS, liquido: LIQUIDO } = LINHAS_DE_APRESENTACAO_DO_CUSTO
const { porDentro: POR_DENTRO, porFora: POR_FORA } = GRUPOS_DO_CREDITO

// a compra de R$ 1.000 com o bloco fiscal antigo: ICMS 120, PIS 16,50, COFINS 76 (por dentro, 212,50) e CBS 9 + IBS 1 (por fora, 10)
const TRIBUTOS = { valor_icms: 120, valor_pis: 16.5, valor_cofins: 76, valor_ipi: 0, valor_cbs: 9, valor_ibs: 1 }
const compra = (vence: string, valores: Linha = TRIBUTOS): Linha => ({
    type: 'EXPENSE', amount: 1000, due_date: vence, paid_date: vence, is_active: true, expense_group: 'CUSTO_PRODUTOS', expense_category: 'FORNECEDORES',
    description: null, category: null, payment_method: 'PIX', anticipated_amount: null, valor_icms: null, valor_pis: null, valor_cofins: null, valor_ipi: null,
    valor_cbs: null, valor_ibs: null, ...valores,
})
const linha = (dre: ReturnType<typeof processYearEntries>, rotulo: string) => dre.expenseData.find((l) => l.category === rotulo) as unknown as Record<string, number> | undefined

describe('o caminho antigo (valor_cbs/valor_ibs da conta): o vencimento no teste não abate', () => {
    it('a DRE de 2027: 15/01 e 28/02 abatem só ICMS/PIS/COFINS; 01/03 abate também o CBS e o IBS', () => {
        const dre = processYearEntries([compra('2027-01-15'), compra('2027-02-28'), compra('2027-03-01')], 2027, 'LUCRO_REAL')
        expect(['jan', 'feb', 'mar'].map((m) => linha(dre, CREDITOS.label)?.[m])).toEqual([-212.5, -212.5, -222.5])
        expect(['jan', 'feb', 'mar'].map((m) => linha(dre, LIQUIDO.label)?.[m])).toEqual([787.5, 787.5, 777.5])
        expect(['jan', 'feb', 'mar'].map((m) => linha(dre, POR_FORA.label)?.[m] ?? 0)).toEqual([0, 0, -10])
        expect(['jan', 'mar'].map((m) => linha(dre, 'CBS')?.[m] ?? 0)).toEqual([0, -9])
        // ICMS/PIS/COFINS inalterados; o bruto é o pago
        expect(['jan', 'feb', 'mar'].map((m) => linha(dre, POR_DENTRO.label)?.[m])).toEqual([-212.5, -212.5, -212.5])
        expect(['jan', 'mar'].map((m) => linha(dre, BRUTO.label)?.[m])).toEqual([1000, 1000])
    })

    it('a DRE de 2026 (31/12/2026, teste como antes): o CBS e o IBS não abatem', () => {
        const dre = processYearEntries([compra('2026-12-31')], 2026, 'LUCRO_REAL')
        expect([linha(dre, CREDITOS.label)?.dec, linha(dre, LIQUIDO.label)?.dec, linha(dre, POR_FORA.label)?.dec ?? 0]).toEqual([-212.5, 787.5, 0])
    })

    it('no Híbrido (que só credita CBS e IBS) a compra em teste não tem crédito nenhum; em 01/03/2027, 10', () => {
        const dre = processYearEntries([compra('2027-01-15'), compra('2027-03-01')], 2027, 'SIMPLES_HIBRIDO')
        expect([linha(dre, CREDITOS.label)?.jan ?? 0, linha(dre, CREDITOS.label)?.mar]).toEqual([0, -10])
        // em janeiro não há crédito: o bloco não aparece (a compra fica como custo cheio, como no Simples); em março, líquido 990
        expect([linha(dre, BRUTO.label)?.jan, linha(dre, LIQUIDO.label)?.mar]).toEqual([0, 990])
    })

    it('a Análise Financeira: o CBS e o IBS do teste ficam no custo líquido', () => {
        const agg = aggregateEntries([compra('2027-01-15'), compra('2027-03-01')] as unknown as Parameters<typeof aggregateEntries>[0])
        expect([agg.custoProduto.jan, agg.impostosRecuperaveisCusto.jan, agg.impostosRecuperaveisCustoPorFora.jan]).toEqual([787.5, 212.5, 0])
        expect([agg.custoProduto.mar, agg.impostosRecuperaveisCusto.mar, agg.impostosRecuperaveisCustoPorFora.mar]).toEqual([777.5, 222.5, 10])
        expect(agg.impostosRecuperaveisCustoPorDentro.jan).toBe(212.5)
    })

    it('a tela "Créditos de impostos" continua mostrando o teste à parte (a nota antiga de 15/01/2027)', () => {
        const linhas = linhasDasNotasAntigas([{ id: 'a', descricao: 'Nota antiga', valor: 1000, vencimento: '2027-01-15', pagoEm: '2027-01-15', parcela: 1, de: 1,
            ativa: true, grupo: 'CUSTO_PRODUTOS', tributos: { icms: 120, pis: 16.5, cofins: 76, ipi: 0, cbs: 9, ibs: 1 }, nota: null }], 'LUCRO_REAL')
        expect(linhas.filter((l) => l.anoTeste).map((l) => `${l.tributo}:${l.valor}`)).toEqual(['CBS:9', 'IBS:1'])
    })
})

// ── o livro novo: a marca ano_teste decide ───────────────────────────────────────────────────────────────────────────────────────────────────

const conta = (grupo: string) => ({ grupo, ativa: true, tributosAntigos: {}, categoria: grupo === 'CUSTO_PRODUTOS' ? 'FORNECEDORES' : 'Energia elétrica', descricao: null as string | null })
const credito = (tributo: string, valor: number, competencia: string, anoTeste: boolean, grupo = 'CUSTO_PRODUTOS'): CreditoDoLivroNaDre =>
    ({ tributo, valor, status: 'APROPRIADO', competencia, anoTeste, conta: conta(grupo) })

describe('o livro novo: o CBS e o IBS marcados em teste não abatem, mesmo pagos em março/2027', () => {
    // a nota emitida em 20/02/2027 (teste) e paga em 05/03/2027: a competência é março, mas a marca é de teste
    const LIVRO = [credito('ICMS', 120, '2027-02-20', false), credito('CBS', 9, '2027-03-05', true), credito('IBS', 1, '2027-03-05', true),
        credito('CBS', 18, '2027-03-20', false), credito('IBS', 2, '2027-03-20', false)]

    it('o bloco do custo dos produtos', () => {
        expect(creditosDoLivroPorMes(LIVRO)).toEqual({ '2027-02': { icms: 120 }, '2027-03': { cbs: 18, ibs: 2 } })
        const dre = processYearEntries([], 2027, 'LUCRO_REAL', creditosDoLivroPorMes(LIVRO))
        expect([linha(dre, CREDITOS.label)?.feb, linha(dre, CREDITOS.label)?.mar]).toEqual([-120, -20])
    })

    it('os créditos sobre despesas (a conta de luz)', () => {
        const luz = [credito('ICMS', 30, '2027-01-06', false, 'DESPESA_FIXA'), credito('CBS', 5, '2027-01-09', true, 'DESPESA_FIXA'),
            credito('CBS', 7, '2027-03-09', false, 'DESPESA_FIXA')]
        expect(creditosDeDespesaDoLivro(luz).map((d) => `${d.mes}:${JSON.stringify(d.tributos)}`)).toEqual(['2027-01:{"icms":30}', '2027-03:{"cbs":7}'])
    })
})

// ── o Hub: os percentuais que vão à precificação ─────────────────────────────────────────────────────────────────────────────────────────────

function clienteFalso(tabelas: Record<string, Linha[]>): ClienteDoHub {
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

describe('o Hub', () => {
    beforeEach(() => { jest.useFakeTimers().setSystemTime(new Date('2027-04-15T12:00:00')) })
    afterEach(() => { jest.useRealTimers() })
    const receita = { type: 'INCOME', amount: 10000, due_date: '2027-01-01', paid_date: '2027-01-01', payment_method: 'PIX', is_active: true }

    it('o bloco do custo dos produtos (caminho antigo): janeiro abate 212,50; março, 222,50', async () => {
        const h = await calculateHubData(T, clienteFalso({ tenant_settings: [{ tax_regime: 'LUCRO_REAL' }], cash_entries: [receita, compra('2027-01-15'), compra('2027-03-01')] }))
        const g = h.rows.find((r) => r.group === 'CUSTO_PRODUTOS')!
        expect(g.subRows.find((s) => s.categoryKey === CREDITOS.key)?.values).toEqual({ '2027-01': -212.5, '2027-03': -222.5 })
        expect(g.subRows.find((s) => s.categoryKey === LIQUIDO.key)?.values?.['2027-01']).toBe(787.5)
    })

    it('a cópia do mês anterior: fevereiro/2027 (teste) abate 212,50; março/2027, 222,50', async () => {
        const custo = async (hoje: string, vence: string) => {
            jest.setSystemTime(new Date(hoje))
            const h = await calculateHubDataPrevMonth(T, clienteFalso({ tenant_settings: [{ tax_regime: 'LUCRO_REAL' }], cash_entries: [receita, compra(vence)] }))
            return h.rows.find((r) => r.group === 'CUSTO_PRODUTOS')!.subRows.find((s) => s.categoryKey === CREDITOS.key)?.values
        }
        expect(await custo('2027-03-15T12:00:00', '2027-02-28')).toEqual({ '2027-02': -212.5 })
        expect(await custo('2027-04-15T12:00:00', '2027-03-01')).toEqual({ '2027-03': -222.5 })
    })

    it('a despesa fixa com CBS em teste no livro: o percentual que vai à precificação não cai; com crédito real, cai', async () => {
        const luz = { type: 'EXPENSE', amount: 500, due_date: '2027-01-10', paid_date: '2027-01-10', payment_method: 'PIX', is_active: true,
            expense_group: 'DESPESA_FIXA', expense_category: 'Energia elétrica', description: null as string | null }
        const tabelas = { tenant_settings: [{ tax_regime: 'LUCRO_REAL' }], cash_entries: [receita, luz] }
        const total = async (anoTeste: boolean) => (await calculateHubData(T, clienteFalso(tabelas), {},
            creditosDeDespesaDoLivro([credito('CBS', 9, '2027-01-10', anoTeste, 'DESPESA_FIXA')]))).rows.find((r) => r.group === 'DESPESA_FIXA')!.totalSum
        expect(await total(true)).toBe(500)
        expect(await total(false)).toBe(491)
    })
})

// ── a rota /api/creditos/dre lê a marca ──────────────────────────────────────────────────────────────────────────────────────────────────────

const mockBanco: Record<string, Linha[]> = {
    credito_lancamento: [
        { id: 'l1', tributo: 'CBS', valor: 9, status: 'APROPRIADO', competencia: '2027-03-05', cash_entry_id: 'c1', ano_teste: true },
        { id: 'l2', tributo: 'CBS', valor: 18, status: 'APROPRIADO', competencia: '2027-03-20', cash_entry_id: 'c1', ano_teste: false },
    ],
    cash_entries: [{ id: 'c1', expense_group: 'CUSTO_PRODUTOS', expense_category: 'FORNECEDORES', description: null, is_active: true,
        valor_icms: null, valor_pis: null, valor_cofins: null, valor_ipi: null, valor_cbs: null, valor_ibs: null }],
}
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        // o banco fingido PROJETA o select: a coluna que a leitura não pede não chega
        from: (tabela: string) => {
            let colunas: string[] = []
            const q: Record<string, unknown> = {}
            q.select = (c: string) => { colunas = c.split(',').map((s) => s.trim()); return q }
            for (const m of ['eq', 'gte', 'lte', 'in', 'order']) q[m] = () => q
            const dados = () => (mockBanco[tabela] ?? []).map((l) => Object.fromEntries(colunas.filter((k) => k in l).map((k) => [k, l[k]])))
            q.range = async () => ({ data: dados(), error: null as unknown })
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve({ data: dados(), error: null as unknown }).then(ok, erro)
            return q
        },
    },
}))

describe('a leitura do livro para a DRE e o Hub', () => {
    it('traz a marca do teste, e o crédito marcado não abate', async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { lerCreditosDoLivroParaDre } = require('@/lib/creditos/creditos-servidor') as typeof import('@/lib/creditos/creditos-servidor')
        const linhas = await lerCreditosDoLivroParaDre(T, '2027-01-01', '2027-12-31')
        expect(linhas.map((l) => `${l.valor}:${l.anoTeste}`)).toEqual(['9:true', '18:false'])
        expect(creditosDoLivroPorMes(linhas)).toEqual({ '2027-03': { cbs: 18 } })
    })
})
