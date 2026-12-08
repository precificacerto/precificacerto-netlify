/**
 * @jest-environment node
 *
 * PORTÃO — A MÃO DE OBRA DA VERTENTE NO PREÇO (dono do produto, 08/12/2026): "a produção de hoje, que é a principal, se manteve da mesma forma.
 * A outra só espelha: considera um outro grupo, pega o valor do grupo e divide pelos minutos que foram considerados." E: "A mão de obra do
 * prestador de serviço é calculada diferente. Não é para mexer nela."
 *   (1) o valor do minuto da vertente: a média dela no Hub ÷ funcionários × horas × 60; cada falta nomeada; a janela é a da principal;
 *   (2) o motor de preço: a fabricação da vertente entra em R$, somada à da principal; sem ela, o cálculo de antes;
 *   (3) a precificação do orçamento: o item da vertente entra pela fabricação gravada, não pelos minutos da principal — e a conta fecha;
 *   (4) a leitura das famílias com vertente: desta empresa, fora do serviço, e as instâncias que discordam não marcam.
 */
const mockBanco: { tabelas: Record<string, Array<Record<string, unknown>>>; erro: Record<string, { code: string; message: string }>; filtros: Array<[string, string, unknown]> } = { tabelas: {}, erro: {}, filtros: [] }
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (tabela: string) => {
            const preds: Array<(l: Record<string, unknown>) => boolean> = []
            const resposta = (): { data: Array<Record<string, unknown>> | null; error: unknown } => (mockBanco.erro[tabela] ? { data: null, error: mockBanco.erro[tabela] } : { data: (mockBanco.tabelas[tabela] ?? []).filter((l) => preds.every((p) => p(l))), error: null })
            const q: Record<string, unknown> = {}
            q.select = () => q
            q.eq = (c: string, v: unknown) => { mockBanco.filtros.push([tabela, c, v]); preds.push((l) => l[c] === v); return q }
            q.in = (c: string, vs: unknown[]) => { preds.push((l) => vs.includes(l[c])); return q }
            q.maybeSingle = async () => { const r = resposta(); return { data: r.data ? r.data[0] ?? null : null, error: r.error } }
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve(resposta()).then(ok, erro)
            return q
        },
    },
}))

import {
    fraseDaVertenteArquivada, fraseDaVertenteInexistente, fraseDaVertenteSemCusto, fraseDaVertenteSemMinutos, mediasDasVertentes, valorDaVertente,
} from '@/lib/atendimentos-ia/vertentes-da-mao-de-obra-servidor'
import { calculatePricing, type PricingInput } from '@/utils/pricing-engine'
import { formarPrecoDoOrcamento, type EmpresaDoPreco } from '@/lib/atendimentos-ia/preco-do-orcamento'
import { faltaDaReconciliacao, type ItemNaPrecificacao, type OrcamentoNaPrecificacao } from '@/lib/atendimentos-ia/precificacao-do-orcamento'
import { familiasComVertente } from '@/lib/atendimentos-ia/orcamento-precificado'
import { GRUPO_MO_PRODUTIVA, type HubData } from '@/utils/hub-engine'

const LINHA = { nome: 'Alumínio', principal: false, funcionarios: 2, horas_mensais_por_funcionario: '100', arquivada_em: null as string | null }

describe('(1) o valor do minuto da vertente', () => {
    it('média do Hub ÷ (funcionários × horas × 60): R$ 10.000 ÷ 12.000 min', () => {
        expect(valorDaVertente('v1', LINHA, 10000)).toEqual({ ok: true, id: 'v1', rotulo: 'Alumínio', custoMensal: 10000, funcionarios: 2, horas: 100, minutos: 12000, valorDoMinuto: 10000 / 12000 })
    })
    it.each([
        ['inexistente', undefined, 10000, fraseDaVertenteInexistente()],
        ['a principal não é vertente', { ...LINHA, principal: true }, 10000, fraseDaVertenteInexistente()],
        ['arquivada', { ...LINHA, arquivada_em: '2026-12-01T00:00:00Z' }, 10000, fraseDaVertenteArquivada('Alumínio')],
        ['sem funcionários', { ...LINHA, funcionarios: null }, 10000, fraseDaVertenteSemMinutos('Alumínio')],
        ['sem horas', { ...LINHA, horas_mensais_por_funcionario: null }, 10000, fraseDaVertenteSemMinutos('Alumínio')],
        ['sem despesa lançada com ela', LINHA, null, fraseDaVertenteSemCusto('Alumínio')],
        ['média zero', LINHA, 0, fraseDaVertenteSemCusto('Alumínio')],
    ])('%s: a falta nomeada — nunca zero, nunca a principal', (_n, linha, media, falta) => {
        expect(valorDaVertente('v1', linha as typeof LINHA | undefined, media)).toEqual({ ok: false, id: 'v1', falta })
    })
    const hub = (meses: string[], v1: number): HubData => ({
        months: meses, incomeByMonth: {}, totalIncome: 0, totalIncomeMonthsCount: 0,
        rows: [{ group: GRUPO_MO_PRODUTIVA, porVertente: [{ maoDeObraId: null, averageRS: 99 }, { maoDeObraId: 'v1', averageRS: v1 }] }],
    } as unknown as HubData)
    it('a janela é a da principal: o histórico quando há meses; sem meses, o mês anterior; a principal (nulo) não é vertente', () => {
        expect([...mediasDasVertentes(hub(['2026-11'], 5000), hub([], 7000)).entries()]).toEqual([['v1', 5000]])
        expect([...mediasDasVertentes(hub([], 5000), hub([], 7000)).entries()]).toEqual([['v1', 7000]])
        expect([...mediasDasVertentes(hub([], 5000), null).entries()]).toEqual([['v1', 5000]])
    })
})

describe('(2) o motor de preço', () => {
    const base: PricingInput = {
        calcType: 'INDUSTRIALIZACAO', totalItemsCost: 1000, yieldQuantity: 1, laborCostMonthly: 26400, numProductiveEmployees: 4,
        monthlyWorkloadMinutes: 52800, productWorkloadMinutes: 90, structurePct: 0.1, taxPct: 0.1, commissionPct: 0.05, profitPct: 0.1,
    }
    it('sem a fabricação da vertente, o de antes, byte a byte', () => {
        expect(calculatePricing({ ...base, additionalProductiveLaborCost: 0 })).toEqual(calculatePricing(base))
    })
    it('com ela: a mão de obra produtiva é a da principal (90 × 0,50) mais a da vertente (R$ 75) — e o CMV sobe junto', () => {
        const r = calculatePricing({ ...base, additionalProductiveLaborCost: 75 })
        expect(r.productiveLaborCost).toBe(120)
        expect(r.cmvUnit).toBe(1120)
        expect(r.priceUnit).toBeGreaterThan(calculatePricing(base).priceUnit)
    })
    it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('%s não é número aceito: o motor recusa', (v) => {
        expect(calculatePricing({ ...base, additionalProductiveLaborCost: v }).isValid).toBe(false)
    })
    it('na REVENDA o CMV é só o dos itens', () => {
        expect(calculatePricing({ ...base, calcType: 'REVENDA', additionalProductiveLaborCost: 75 }).cmvUnit).toBe(1000)
    })
})

describe('(3) a precificação do orçamento com uma família na vertente', () => {
    const item = (k: number, extra: Partial<ItemNaPrecificacao>): ItemNaPrecificacao => ({
        id: `i-${k}`, ordem: k, tipologia: 'DP-02', largura_mm: 1500, altura_mm: 1200, quantidade: 1,
        calculo_id: 'c-1', calculado_em: '2026-12-08T12:00:00.000Z', atualizado_em: '2026-12-08T12:00:00.000Z',
        custo_bruto_materiais: 800, custo_liquido_materiais: 700, tempo_fabricacao_min: 90, valor_minuto: 0.5, custo_fabricacao: 45, custo_liquido_total: 745, ...extra,
    })
    // a principal: 26.400 ÷ (4 × 220 h × 60) = R$ 0,50 o minuto; a vertente: R$ 1,25 o minuto, 60 min = R$ 75
    const daVertente = (marcada: boolean) => item(2, {
        custo_bruto_materiais: 350, custo_liquido_materiais: 300, tempo_fabricacao_min: 60, valor_minuto: 1.25, custo_fabricacao: 75, custo_liquido_total: 375,
        mao_de_obra_da_vertente: marcada,
    })
    const orcamento = (marcada: boolean): OrcamentoNaPrecificacao => ({
        id: 'o-1', numero: 1, nome: 'Cliente', comissao_percentual: 5, reserva_tecnica_percentual: 0, lucro_projetado_percentual: 10,
        valor_total_bruto: 1150, valor_total_liquido: 1120, valor_venda: null, valor_operacao_interna: null, ncm_code: null, sale_scope: 'INTRAESTADUAL',
        buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null, formato: { formato: 'FABRICACAO' }, itens: [item(1, {}), daVertente(marcada)],
    } as unknown as OrcamentoNaPrecificacao)
    const empresa = {
        usuario: { taxableRegime: 'LUCRO_REAL', calcType: 'INDUSTRIALIZATION', monthlyWorkloadInMinutes: 220, unitMeasure: 'HOURS', numProductiveSectorEmployee: 4 },
        calcBase: { laborCostMonthly: 26400, adminLaborCostMonthly: 0, fixedExpenseMonthly: 0, laborPercent: 0, indirectLaborPct: 0, fixedExpensePct: 10,
            financialCommitmentsPct: 0, variableExpensePct: 5, financialExpensePct: 0, structurePct: 15, taxPct: 0, taxLabel: '', isMei: false,
            productiveValuePerMinute: 0, monthlyWorkloadMinutes: 0 },
        icmsDaUf: 17, ibsDaEmpresa: 0.1, cbsDaEmpresa: 0.9,
    } as unknown as EmpresaDoPreco

    it('marcada: o custo do motor é a soma das linhas (745 + 375) e o preço se forma', () => {
        const r = formarPrecoDoOrcamento(orcamento(true), empresa)
        if (!('preco' in r)) throw new Error(`sem preço: ${r.faltas.join('; ')}`)
        expect(r.preco.valor_venda).toBeGreaterThan(1120)
    })
    it('o contraste: sem a marca, os 60 min iriam à principal (R$ 30 no lugar de R$ 75) — a conta não fecha e o preço NÃO se grava', () => {
        const r = formarPrecoDoOrcamento(orcamento(false), empresa)
        expect('faltas' in r && r.faltas).toEqual([faltaDaReconciliacao(1120, 1075)])
    })
})

describe('(4) as famílias do orçamento com vertente', () => {
    beforeEach(() => {
        mockBanco.erro = {}; mockBanco.filtros = []
        mockBanco.tabelas = {
            orcamentista_materia_prima: [
                { tenant_id: 'T', familia: 'ALU', mao_de_obra_id: 'v1' },
                { tenant_id: 'T', familia: 'PVC', mao_de_obra_id: null },
                { tenant_id: 'T', familia: 'MIX', mao_de_obra_id: 'v1' }, { tenant_id: 'T', familia: 'MIX', mao_de_obra_id: null },
                { tenant_id: 'OUTRA', familia: 'PVC', mao_de_obra_id: 'v9' },
            ],
            tenant_settings: [{ tenant_id: 'T', calc_type: 'INDUSTRIALIZATION' }, { tenant_id: 'S', calc_type: 'SERVICO' }],
        }
    })
    it('só a família com vínculo, DESTA empresa; as instâncias que discordam não marcam', async () => {
        expect([...await familiasComVertente('T', ['ALU', 'PVC', 'MIX'])]).toEqual(['ALU'])
        expect(mockBanco.filtros).toContainEqual(['orcamentista_materia_prima', 'tenant_id', 'T'])
        expect(mockBanco.filtros).toContainEqual(['tenant_settings', 'tenant_id', 'T'])
    })
    it('no SERVIÇO nenhuma família tem vertente: a mão de obra do prestador não muda', async () => {
        mockBanco.tabelas.orcamentista_materia_prima.push({ tenant_id: 'S', familia: 'ALU', mao_de_obra_id: 'v1' })
        expect([...await familiasComVertente('S', ['ALU'])]).toEqual([])
    })
    it('sem a coluna (migração não aplicada): nenhuma; outra falha é falha', async () => {
        mockBanco.erro.orcamentista_materia_prima = { code: '42703', message: 'column does not exist' }
        expect([...await familiasComVertente('T', ['ALU'])]).toEqual([])
        mockBanco.erro.orcamentista_materia_prima = { code: '42501', message: 'permission denied' }
        await expect(familiasComVertente('T', ['ALU'])).rejects.toThrow('orcamentista_materia_prima: permission denied')
    })
    it('sem família, nada é lido', async () => {
        expect([...await familiasComVertente('T', [])]).toEqual([])
        expect(mockBanco.filtros).toEqual([])
    })
})
