/**
 * @jest-environment node
 *
 * OS CRÉDITOS DO LIVRO NOVO NA DRE (dono do produto, 28/12/2026): na liquidação de cada parcela, o total pago se divide em custo líquido e
 * crédito, e isso abastece a DRE; somados, dão o custo de aquisição. Os quatro leitores — a DRE do ano (`processYearEntries`), as duas
 * consultas do Hub e a Análise Financeira (`aggregateEntries`) — somam o crédito APROPRIADO de `credito_lancamento` no mês da competência,
 * pela mesma função (`creditosDoLivroPorMes`). Cada caso fica vermelho sem a correção. Valores, contas e tenants fictícios.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { processYearEntries, somaMensalDasLinhas } from '@/utils/dre-ano-entradas'
import { GRUPOS_DO_CREDITO, LINHAS_DE_APRESENTACAO_DO_CUSTO, TRIBUTOS_QUE_NAO_CREDITAM, grupoDoCredito } from '@/utils/custo-produtos-no-dre'
import { creditosDoLivroPorMes, type CreditoDoLivroNaDre } from '@/utils/creditos/creditos-do-livro-na-dre'
import { AVISO_DO_LIVRO_NAO_LIDO, buscarCreditosDoLivroPorMes } from '@/utils/creditos/buscar-creditos-do-livro'
import { calculateHubData, calculateHubDataPrevMonth, type ClienteDoHub } from '@/utils/hub-engine'
import { aggregateEntries } from '@/pages/dfc'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-0000000000a1'
const OUTRO = '14363adf-0000-4000-8000-0000000000a2'

const { bruto: BRUTO, creditos: CREDITOS, liquido: LIQUIDO } = LINHAS_DE_APRESENTACAO_DO_CUSTO

/** A despesa de CUSTO_PRODUTOS como a DRE a lê de `cash_entries`. */
const compra = (due_date: string, paid_date: string | null, amount: number, valores: Linha = {}): Linha => ({
    type: 'EXPENSE', amount, due_date, paid_date, is_active: true, expense_group: 'CUSTO_PRODUTOS', expense_category: 'FORNECEDORES',
    valor_icms: null, valor_pis: null, valor_cofins: null, valor_ipi: null, valor_cbs: null, valor_ibs: null, ...valores,
})
const contaNova = { grupo: 'CUSTO_PRODUTOS', ativa: true, tributosAntigos: {}, categoria: 'FORNECEDORES', descricao: null as string | null }
// anoTeste false: estes casos medem o mecanismo do livro (a competência, o status, a conta); o CBS/IBS em teste é de `teste-fora-da-dre-e-do-hub.test.ts`
const credito = (tributo: string, valor: number, competencia: string | null, status = 'APROPRIADO', conta: CreditoDoLivroNaDre['conta'] = contaNova): CreditoDoLivroNaDre =>
    ({ tributo, valor, status, competencia, anoTeste: false, conta })

const linha = (dre: ReturnType<typeof processYearEntries>, rotulo: string) => dre.expenseData.find((l) => l.category === rotulo) as unknown as Record<string, number> | undefined

/*
 * A despesa de material com o livro novo, em 2 parcelas de R$ 1.000,00 (Lucro Real):
 *  - ICMS R$ 170,00 na ENTRADA, apropriado na data de entrada (05/03);
 *  - CBS R$ 9,00 + IBS R$ 1,00 por parcela, na LIQUIDAÇÃO: a 1ª vence 10/03 e é paga 12/03; a 2ª vence 28/04 e é paga 02/05.
 */
const PARCELAS = [compra('2026-03-10', '2026-03-12', 1000), compra('2026-04-28', '2026-05-02', 1000)]
const LIVRO: CreditoDoLivroNaDre[] = [
    credito('ICMS', 170, '2026-03-05'),
    credito('CBS', 9, '2026-03-12'), credito('IBS', 1, '2026-03-12'),
    credito('CBS', 9, '2026-05-02'), credito('IBS', 1, '2026-05-02'),
]

describe('a DRE do ano soma o crédito apropriado do livro novo', () => {
    it('duas parcelas: o crédito de cada uma no mês da liquidação, e custo líquido = pago − crédito', () => {
        const dre = processYearEntries(PARCELAS, 2026, 'LUCRO_REAL', creditosDoLivroPorMes(LIVRO))
        // março: pago 1.000, crédito 170 (ICMS da entrada) + 10 (CBS/IBS da 1ª parcela) → líquido 820
        expect([linha(dre, BRUTO.label)?.mar, linha(dre, CREDITOS.label)?.mar, linha(dre, LIQUIDO.label)?.mar]).toEqual([1000, -180, 820])
        // a 2ª parcela vence em abril e é paga em maio: o crédito dela é de maio (a liquidação), não de abril (o vencimento)
        expect(linha(dre, CREDITOS.label)?.apr).toBe(0)
        expect(linha(dre, CREDITOS.label)?.may).toBe(-10)
        expect(linha(dre, 'CBS')?.mar).toBe(-9)
        expect(linha(dre, 'CBS')?.may).toBe(-9)
        expect(linha(dre, 'ICMS')?.mar).toBe(-170)
        // em cada mês do bloco, custo líquido + crédito = o custo bruto pago (o custo de aquisição)
        for (const m of ['mar', 'may']) expect((linha(dre, LIQUIDO.label)?.[m] ?? 0) - (linha(dre, CREDITOS.label)?.[m] ?? 0)).toBe(linha(dre, BRUTO.label)?.[m])
    })

    it('o resultado do mês não muda: as linhas do bloco são apresentação', () => {
        const sem = somaMensalDasLinhas(processYearEntries(PARCELAS, 2026, 'LUCRO_REAL').expenseData)
        const com = somaMensalDasLinhas(processYearEntries(PARCELAS, 2026, 'LUCRO_REAL', creditosDoLivroPorMes(LIVRO)).expenseData)
        expect(com).toEqual(sem)
        // e o bloco aparece mesmo no mês só com crédito (maio): bruto 0, crédito −10, líquido −10
        expect([linha(processYearEntries(PARCELAS, 2026, 'LUCRO_REAL', creditosDoLivroPorMes(LIVRO)), LIQUIDO.label)?.may]).toEqual([-10])
    })

    it('a parcela não paga não entra (a apropriar); o estornado sai; a conta inativa sai', () => {
        const porMes = creditosDoLivroPorMes([
            credito('CBS', 9, null, 'A_APROPRIAR'),
            credito('CBS', 9, '2026-03-12', 'ESTORNADO'),
            credito('IBS', 1, '2026-03-12', 'APROPRIADO', { ...contaNova, ativa: false }),
            credito('ICMS', 50, '2026-03-05'),
        ])
        expect(porMes).toEqual({ '2026-03': { icms: 50 } })
        const dre = processYearEntries(PARCELAS, 2026, 'LUCRO_REAL', porMes)
        expect(linha(dre, CREDITOS.label)?.mar).toBe(-50)
    })

    it('o IS nunca credita, e a despesa de outro grupo (a conta de luz) não entra no custo dos produtos', () => {
        expect(creditosDoLivroPorMes([
            credito('IS', 40, '2026-03-12'),
            credito('ICMS', 30, '2026-03-12', 'APROPRIADO', { ...contaNova, grupo: 'DESPESA_FIXA' }),
            credito('CBS', 9, '2026-03-12', 'APROPRIADO', null),
        ])).toEqual({})
    })

    it('o Simples não credita; o Híbrido só CBS e IBS', () => {
        const porMes = creditosDoLivroPorMes(LIVRO)
        const simples = processYearEntries(PARCELAS, 2026, 'SIMPLES_NACIONAL', porMes)
        expect(linha(simples, CREDITOS.label)).toBeUndefined()
        expect(linha(simples, LIQUIDO.label)).toBeUndefined()
        const hibrido = processYearEntries(PARCELAS, 2026, 'SIMPLES_HIBRIDO', porMes)
        expect(linha(hibrido, CREDITOS.label)?.mar).toBe(-10)
        expect(linha(hibrido, 'ICMS')).toBeUndefined()
    })

    it('a nota antiga não duplica nem muda de mês: a conta com valor_* segue pelo caminho antigo, e o livro dela não soma', () => {
        // a nota antiga: vence em fevereiro, paga em março, ICMS 100 no bloco antigo → crédito em fevereiro (o vencimento), como sempre
        const antiga = compra('2026-02-10', '2026-03-05', 1000, { valor_icms: 100 })
        const livroDaAntiga = credito('ICMS', 100, '2026-03-05', 'APROPRIADO', { ...contaNova, tributosAntigos: { icms: 100 } })
        const porMes = creditosDoLivroPorMes([livroDaAntiga])
        expect(porMes).toEqual({})
        const com = processYearEntries([antiga], 2026, 'LUCRO_REAL', porMes)
        expect(com).toEqual(processYearEntries([antiga], 2026, 'LUCRO_REAL'))
        expect([linha(com, CREDITOS.label)?.feb, linha(com, CREDITOS.label)?.mar]).toEqual([-100, 0])
        // a conta com o bloco antigo todo em zero (nada creditado nele) recebe o livro
        expect(creditosDoLivroPorMes([credito('ICMS', 100, '2026-03-05', 'APROPRIADO', { ...contaNova, tributosAntigos: { icms: 0, pis: 0 } })])).toEqual({ '2026-03': { icms: 100 } })
    })

    it('com o livro vazio, a DRE é a de antes (o caminho antigo inteiro; o CBS e o IBS de 2026, em teste, não abatem desde 30/12/2026)', () => {
        const antigas = [
            compra('2026-01-10', '2026-01-10', 5000, { valor_icms: 850, valor_pis: 82.5, valor_cofins: 380, valor_ipi: 0, valor_cbs: 9, valor_ibs: 1 }),
            compra('2026-02-10', null, 3000, { valor_icms: 510 }),
            compra('2026-03-10', '2026-03-11', 2000, { valor_icms: 0, valor_pis: 0, valor_cofins: 0, valor_ipi: 0, valor_cbs: 0, valor_ibs: 0 }),
        ]
        for (const regime of ['LUCRO_REAL', 'LUCRO_PRESUMIDO', 'SIMPLES_HIBRIDO', 'SIMPLES_NACIONAL']) {
            expect(processYearEntries(antigas, 2026, regime, creditosDoLivroPorMes([]))).toEqual(processYearEntries(antigas, 2026, regime))
        }
        // 850 + 82,50 + 380 (o CBS 9 e o IBS 1 de janeiro/2026 são teste: ficam no custo; até 30/12/2026 o crédito era −1.322,50)
        expect(linha(processYearEntries(antigas, 2026, 'LUCRO_REAL', {}), CREDITOS.label)?.jan).toBe(-1312.5)
    })

    it('o crédito de outro ano não entra no ano lido', () => {
        const dre = processYearEntries(PARCELAS, 2026, 'LUCRO_REAL', creditosDoLivroPorMes([credito('ICMS', 70, '2025-12-20'), credito('ICMS', 170, '2026-03-05')]))
        expect(linha(dre, CREDITOS.label)?.totalSum).toBe(-170)
        expect(linha(dre, CREDITOS.label)?.dec).toBe(0)
    })
})

// ── os dois grupos do crédito (dono do produto, 28/12/2026): por dentro (ICMS, PIS, COFINS) e por fora (IPI, CBS, IBS) ─────────────────────

const { porDentro: POR_DENTRO, porFora: POR_FORA } = GRUPOS_DO_CREDITO

describe('a DRE separa o crédito da operação por dentro e o da operação por fora', () => {
    it('cada tributo no seu grupo: ICMS, PIS e COFINS por dentro; IPI, CBS e IBS por fora', () => {
        expect((['icms', 'pis', 'cofins', 'ipi', 'cbs', 'ibs'] as const).map(grupoDoCredito))
            .toEqual(['porDentro', 'porDentro', 'porDentro', 'porFora', 'porFora', 'porFora'])
        expect([...POR_DENTRO.campos]).toEqual(['icms', 'pis', 'cofins'])
        expect([...POR_FORA.campos]).toEqual(['ipi', 'cbs', 'ibs'])
    })

    it('os subtotais dos dois grupos, e custo de aquisição = custo líquido + por dentro + por fora', () => {
        const livro = [...LIVRO, credito('PIS', 16.5, '2026-03-05'), credito('COFINS', 76, '2026-03-05'), credito('IPI', 50, '2026-03-05')]
        const dre = processYearEntries(PARCELAS, 2026, 'LUCRO_REAL', creditosDoLivroPorMes(livro))
        expect(linha(dre, POR_DENTRO.label)?.mar).toBe(-262.5) // ICMS 170 + PIS 16,50 + COFINS 76
        expect(linha(dre, POR_FORA.label)?.mar).toBe(-60) // IPI 50 + CBS 9 + IBS 1
        expect(linha(dre, POR_DENTRO.label)?.may).toBe(0)
        expect(linha(dre, POR_FORA.label)?.may).toBe(-10)
        const mar = (r: string) => linha(dre, r)?.mar ?? 0
        expect(Math.round((mar(LIQUIDO.label) - mar(POR_DENTRO.label) - mar(POR_FORA.label)) * 100) / 100).toBe(mar(BRUTO.label))
        // os dois grupos somam a linha de créditos
        expect(mar(POR_DENTRO.label) + mar(POR_FORA.label)).toBe(mar(CREDITOS.label))
    })

    it('a ordem: créditos, por dentro e os seus tributos, por fora e os seus tributos, líquido', () => {
        const livro = [...LIVRO, credito('PIS', 16.5, '2026-03-05'), credito('IPI', 50, '2026-03-05')]
        const dre = processYearEntries(PARCELAS, 2026, 'LUCRO_REAL', creditosDoLivroPorMes(livro))
        const doBloco = dre.expenseData.filter((l) => l.apenasApresentacao).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0)).map((l) => l.category)
        expect(doBloco).toEqual([BRUTO.label, CREDITOS.label, POR_DENTRO.label, 'ICMS', 'PIS/COFINS', POR_FORA.label, 'IPI', 'CBS', 'IBS', LIQUIDO.label])
    })

    it('no Híbrido só há o grupo por fora, e só com CBS e IBS (o IPI segue no DAS, é custo)', () => {
        const livro = [...LIVRO, credito('IPI', 50, '2026-03-05')]
        const dre = processYearEntries(PARCELAS, 2026, 'SIMPLES_HIBRIDO', creditosDoLivroPorMes(livro))
        expect(linha(dre, POR_DENTRO.label)).toBeUndefined()
        expect(linha(dre, POR_FORA.label)?.mar).toBe(-10)
        expect(linha(dre, 'IPI')).toBeUndefined()
    })

    it('ICMS-ST, DIFAL, FCP, IPI de custo e IS não viram crédito: ficam no custo pago', () => {
        expect([...TRIBUTOS_QUE_NAO_CREDITAM]).toEqual(['IS', 'ICMS_ST', 'DIFAL', 'FCP', 'IPI_CUSTO'])
        expect(creditosDoLivroPorMes(TRIBUTOS_QUE_NAO_CREDITAM.map((t) => credito(t, 40, '2026-03-12')))).toEqual({})
        // a conta antiga com o bloco de custo preenchido (as colunas da nota) e o ICMS creditado: só o ICMS deduz; o resto fica no bruto
        const comSt = compra('2026-03-10', '2026-03-10', 1300, { valor_icms: 100, valor_icms_st: 150, valor_difal: 30, valor_fcp: 10, valor_is: 20, valor_ipi_custo: 40 })
        const dre = processYearEntries([comSt], 2026, 'LUCRO_REAL')
        expect([linha(dre, BRUTO.label)?.mar, linha(dre, CREDITOS.label)?.mar, linha(dre, LIQUIDO.label)?.mar]).toEqual([1300, -100, 1200])
        expect(linha(dre, POR_FORA.label)).toBeUndefined()
    })
})

// ── o Hub: as duas consultas somam o mesmo; o total do grupo (que vai à precificação) não muda ──────────────────────────────────────────────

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

describe('o Hub soma o crédito do livro como a DRE', () => {
    beforeEach(() => { jest.useFakeTimers().setSystemTime(new Date('2026-06-15T12:00:00')) })
    afterEach(() => { jest.useRealTimers() })
    const tabelas = { tenant_settings: [{ tax_regime: 'LUCRO_REAL' }], cash_entries: [{ type: 'INCOME', amount: 10000, due_date: '2026-03-01', paid_date: '2026-03-01', payment_method: 'PIX', is_active: true }, ...PARCELAS] }

    it('a dedução e o líquido do Custo dos Produtos levam o crédito no mês da competência; o total do grupo segue o pago', async () => {
        const sem = await calculateHubData(T, clienteFalso(tabelas))
        // o crédito de junho (o mês corrente) fica fora: o Hub corta no fim do mês anterior
        const com = await calculateHubData(T, clienteFalso(tabelas), creditosDoLivroPorMes([...LIVRO, credito('ICMS', 33, '2026-06-02')]))
        const grupo = (h: typeof com) => h.rows.find((r) => r.group === 'CUSTO_PRODUTOS')!
        const sub = (h: typeof com, k: string) => grupo(h).subRows.find((s) => s.categoryKey === k)?.values
        expect(sub(com, CREDITOS.key)).toEqual({ '2026-03': -180, '2026-05': -10 })
        expect(sub(com, POR_DENTRO.key)).toEqual({ '2026-03': -170 })
        expect(sub(com, POR_FORA.key)).toEqual({ '2026-03': -10, '2026-05': -10 })
        expect(sub(com, LIQUIDO.key)?.['2026-03']).toBe(820)
        expect(grupo(com).valuesExibidas?.['2026-03']).toBe(820)
        expect(sub(sem, CREDITOS.key)).toBeUndefined()
        // o que vai à precificação (o total e o percentual do grupo) não muda
        expect([grupo(com).totalSum, grupo(com).averagePct]).toEqual([grupo(sem).totalSum, grupo(sem).averagePct])
    })

    it('a cópia do mês anterior soma só o mês anterior', async () => {
        jest.setSystemTime(new Date('2026-04-15T12:00:00'))
        const doMes = { ...tabelas, cash_entries: tabelas.cash_entries.filter((e) => String(e.due_date).startsWith('2026-03')) }
        const h = await calculateHubDataPrevMonth(T, clienteFalso(doMes), creditosDoLivroPorMes(LIVRO))
        const g = h.rows.find((r) => r.group === 'CUSTO_PRODUTOS')!
        expect(g.subRows.find((s) => s.categoryKey === CREDITOS.key)?.values).toEqual({ '2026-03': -180 })
    })
})

// ── a Análise Financeira ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('a Análise Financeira separa custo líquido e crédito do livro', () => {
    const entradas = PARCELAS.map((p) => ({ ...p, description: null as string | null, category: null as string | null, payment_method: 'PIX', anticipated_amount: null as number | null })) as unknown as Parameters<typeof aggregateEntries>[0]
    it('o crédito sai do custo líquido e entra nos impostos recuperáveis, no mês da competência; a soma dos dois não muda', () => {
        const sem = aggregateEntries(entradas)
        const com = aggregateEntries(entradas, { porMes: creditosDoLivroPorMes(LIVRO), despesas: [], ano: 2026, regime: 'LUCRO_REAL' })
        expect([com.custoProduto.mar, com.impostosRecuperaveisCusto.mar]).toEqual([820, 180])
        expect([com.custoProduto.may, com.impostosRecuperaveisCusto.may]).toEqual([-10, 10])
        for (const m of ['mar', 'apr', 'may'] as const) expect(com.custoProduto[m] + com.impostosRecuperaveisCusto[m]).toBe(sem.custoProduto[m] + sem.impostosRecuperaveisCusto[m])
    })
    it('o Simples não credita; outro ano não entra', () => {
        const simples = aggregateEntries(entradas, { porMes: creditosDoLivroPorMes(LIVRO), despesas: [], ano: 2026, regime: 'SIMPLES_NACIONAL' })
        expect(simples).toEqual(aggregateEntries(entradas))
        expect(aggregateEntries(entradas, { porMes: creditosDoLivroPorMes(LIVRO), despesas: [], ano: 2027, regime: 'LUCRO_REAL' })).toEqual(aggregateEntries(entradas))
    })
})

// ── a leitura no navegador ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('buscarCreditosDoLivroPorMes', () => {
    const original = global.fetch
    afterEach(() => { global.fetch = original })
    const responder = (status: number, corpo: unknown) => { global.fetch = jest.fn(async () => ({ status, ok: status < 300, json: async () => corpo })) as unknown as typeof fetch }

    it('soma o que a rota devolve, pelo filtro da DRE', async () => {
        responder(200, { linhas: [credito('ICMS', 170, '2026-03-05'), credito('CBS', 9, null, 'A_APROPRIAR')] })
        expect(await buscarCreditosDoLivroPorMes('2026-01-01', '2026-12-31')).toEqual({ porMes: { '2026-03': { icms: 170 } }, despesas: [], aviso: null, lido: true })
        expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe('/api/creditos/dre?de=2026-01-01&ate=2026-12-31')
    })
    it('sem a tabela (409) não há livro nem aviso; outra falha avisa que o bloco mostra só as notas antigas', async () => {
        responder(409, {})
        expect(await buscarCreditosDoLivroPorMes('2026-01-01', '2026-12-31')).toEqual({ porMes: {}, despesas: [], aviso: null, lido: true })
        responder(500, {})
        expect(await buscarCreditosDoLivroPorMes('2026-01-01', '2026-12-31')).toEqual({ porMes: {}, despesas: [], aviso: AVISO_DO_LIVRO_NAO_LIDO, lido: false })
    })
})

// ── a rota, sobre um banco fingido ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const estado = {
    db: {} as Record<string, Linha[]>, chamador: { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false } as Linha | null, modulos: ['cash_flow'] as string[],
    /** o erro que a leitura de uma tabela devolve (a tabela que falta, o banco fora do ar) */
    erros: {} as Record<string, { code?: string; message: string } | undefined>,
}

function admin() {
    return {
        from: (tabela: string) => {
            const filtros: Array<(l: Linha) => boolean> = []
            const q: Record<string, unknown> = {}
            const rodar = () => estado.erros[tabela]
                ? Promise.resolve({ data: null, error: estado.erros[tabela] })
                : Promise.resolve({ data: (estado.db[tabela] ?? []).filter((l) => filtros.every((f) => f(l))), error: null })
            for (const m of ['select', 'order', 'range']) q[m] = () => q
            q.eq = (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q }
            q.gte = (c: string, v: unknown) => { filtros.push((l) => l[c] != null && String(l[c]) >= String(v)); return q }
            q.lte = (c: string, v: unknown) => { filtros.push((l) => l[c] != null && String(l[c]) <= String(v)); return q }
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
            return q
        },
    }
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: admin() }))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async (_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) => {
        if (!estado.chamador) { res.status(401).json({ error: 'Unauthorized' }); return null }
        return estado.chamador
    },
}))
jest.mock('@/lib/permissao-do-modulo', () => ({ podeVerModulo: async (_c: unknown, m: string) => estado.modulos.includes(m) }))

// eslint-disable-next-line @typescript-eslint/no-require-imports
const rota = require('@/pages/api/creditos/dre').default as (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
async function chamar(query: Linha, method = 'GET') {
    const r = { status: 0, corpo: undefined as unknown as Linha }
    const res = { status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    await rota({ method, query, cookies: {} } as unknown as NextApiRequest, res)
    return r
}

describe('GET /api/creditos/dre', () => {
    beforeEach(() => {
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.modulos = ['cash_flow']
        estado.db = {
            credito_lancamento: [
                { id: 'a', tenant_id: T, tributo: 'CBS', valor: 9, status: 'APROPRIADO', competencia: '2026-03-12', cash_entry_id: 'c1', ano_teste: true },
                { id: 'b', tenant_id: T, tributo: 'IBS', valor: 1, status: 'A_APROPRIAR', competencia: null, cash_entry_id: 'c2', ano_teste: true },
                { id: 'c', tenant_id: T, tributo: 'ICMS', valor: 170, status: 'APROPRIADO', competencia: '2027-01-05', cash_entry_id: 'c1', ano_teste: false },
                { id: 'e', tenant_id: T, tributo: 'CBS', valor: 5, status: 'ESTORNADO', competencia: '2026-04-01', cash_entry_id: 'c1', ano_teste: true },
                { id: 'f', tenant_id: T, tributo: 'IBS', valor: 2, status: 'APROPRIADO', competencia: '2026-05-01', cash_entry_id: 'x1', ano_teste: true },
                { id: 'd', tenant_id: OUTRO, tributo: 'ICMS', valor: 999, status: 'APROPRIADO', competencia: '2026-03-05', cash_entry_id: 'x1', ano_teste: false },
            ],
            cash_entries: [
                { id: 'c1', tenant_id: T, expense_group: 'CUSTO_PRODUTOS', expense_category: 'FORNECEDORES', description: 'Perfis', is_active: true, valor_icms: null, valor_pis: null, valor_cofins: null, valor_ipi: null, valor_cbs: null, valor_ibs: null },
                { id: 'x1', tenant_id: OUTRO, expense_group: 'CUSTO_PRODUTOS', is_active: true },
            ],
        }
    })

    it('o apropriado do período, do tenant do chamador, com a conta de origem', async () => {
        const r = await chamar({ de: '2026-01-01', ate: '2026-12-31' })
        expect(r.status).toBe(200)
        expect(r.corpo.linhas).toEqual([{ tributo: 'CBS', valor: 9, status: 'APROPRIADO', competencia: '2026-03-12', anoTeste: true,
            conta: { grupo: 'CUSTO_PRODUTOS', ativa: true, tributosAntigos: { icms: null, pis: null, cofins: null, ipi: null, cbs: null, ibs: null },
                categoria: 'FORNECEDORES', descricao: 'Perfis' } },
            // a conta de outra empresa não é lida, mesmo que a linha do livro aponte para ela
            { tributo: 'IBS', valor: 2, status: 'APROPRIADO', competencia: '2026-05-01', anoTeste: true, conta: null }])
    })

    it('a Análise Financeira também lê; sem nenhum dos dois módulos, 403; sem login, 401; período inválido, 400; POST, 405', async () => {
        estado.modulos = ['dfc']
        expect((await chamar({ de: '2026-01-01', ate: '2026-12-31' })).status).toBe(200)
        estado.modulos = []
        expect((await chamar({ de: '2026-01-01', ate: '2026-12-31' })).status).toBe(403)
        estado.chamador = null
        expect((await chamar({ de: '2026-01-01', ate: '2026-12-31' })).status).toBe(401)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
        estado.modulos = ['cash_flow']
        expect((await chamar({ de: '2026-12-31', ate: '2026-01-01' })).status).toBe(400)
        expect((await chamar({ de: '2026-01-01', ate: '2026-12-31' }, 'POST')).status).toBe(405)
    })
})

// ── o livro para o Hub da precificação, no servidor (o agente orçamentista) ───────────────────────────────────────────────────────────────

describe('lerLivroDoHubNoServidor', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { lerLivroDoHubNoServidor } = require('@/lib/creditos/creditos-servidor') as typeof import('@/lib/creditos/creditos-servidor')
    beforeEach(() => {
        estado.erros = {}
        estado.db = {
            credito_lancamento: [
                { id: 'a', tenant_id: T, tributo: 'ICMS', valor: 30, status: 'APROPRIADO', competencia: '2026-03-10', cash_entry_id: 'agua' },
                { id: 'b', tenant_id: T, tributo: 'ICMS', valor: 170, status: 'APROPRIADO', competencia: '2026-03-05', cash_entry_id: 'c1' },
                { id: 'c', tenant_id: OUTRO, tributo: 'ICMS', valor: 999, status: 'APROPRIADO', competencia: '2026-03-05', cash_entry_id: 'agua' },
            ],
            cash_entries: [
                { id: 'agua', tenant_id: T, expense_group: 'DESPESA_FIXA', expense_category: 'AGUA', description: 'Conta de água', is_active: true },
                { id: 'c1', tenant_id: T, expense_group: 'CUSTO_PRODUTOS', expense_category: 'FORNECEDORES', description: null, is_active: true },
            ],
        }
    })

    it('o crédito do custo dos produtos e o das outras despesas, do tenant', async () => {
        expect(await lerLivroDoHubNoServidor(T, '2026-11-30')).toEqual({
            porMes: { '2026-03': { icms: 170 } },
            despesas: [{ mes: '2026-03', grupo: 'DESPESA_FIXA', categoria: 'AGUA', descricao: 'Conta de água', tributos: { icms: 30 } }],
        })
    })

    it('sem a tabela, o livro está vazio; outra falha é falta (e quem recalcula não grava)', async () => {
        estado.erros = { credito_lancamento: { code: '42P01', message: 'relation does not exist' } }
        expect(await lerLivroDoHubNoServidor(T, '2026-11-30')).toEqual({ porMes: {}, despesas: [] })
        estado.erros = { credito_lancamento: { code: '08006', message: 'fora do ar' } }
        expect(await lerLivroDoHubNoServidor(T, '2026-11-30')).toHaveProperty('falta')
    })
})
