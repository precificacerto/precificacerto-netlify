/**
 * @jest-environment node
 *
 * PORTÃO — A FAMÍLIA DO SIMPLES NACIONAL (dono do produto, 06/12/2026): a revenda de portas internas é de um CNPJ do Simples, e IRPJ, CSLL, ICMS e
 * PIS/COFINS viram UM imposto, o DAS, na alíquota do onboarding. O preço é o da revenda (custo líquido ÷ divisor), com o DAS no lugar dos quatro.
 * A conta de referência é feita À MÃO aqui, sem passar pelo motor.
 */
import { formarPrecoDoOrcamento, FALTA_DA_ALIQUOTA_DO_DAS, type EmpresaDoPreco } from '@/lib/atendimentos-ia/preco-do-orcamento'
import type { OrcamentoNaPrecificacao } from '@/lib/atendimentos-ia/precificacao-do-orcamento'

const CUSTO = 5500 // o custo líquido total dos itens da revenda, já com a quantidade
const itens = [
    { id: '00000000-0000-4000-8000-000000000014', ordem: 14, tipologia: 'PI-GIRO', largura_mm: 800, altura_mm: 2100, quantidade: 4, calculo_id: 'c-1',
        calculado_em: '2026-12-06T12:00:00.000Z', atualizado_em: '2026-12-06T12:00:00.000Z', custo_bruto_materiais: 3700, custo_liquido_materiais: 3700,
        tempo_fabricacao_min: null, valor_minuto: null, custo_fabricacao: null, custo_liquido_total: 3700 },
    { id: '00000000-0000-4000-8000-000000000015', ordem: 15, tipologia: 'PI-GIRO', largura_mm: 800, altura_mm: 2100, quantidade: 2, calculo_id: 'c-1',
        calculado_em: '2026-12-06T12:00:00.000Z', atualizado_em: '2026-12-06T12:00:00.000Z', custo_bruto_materiais: 1800, custo_liquido_materiais: 1800,
        tempo_fabricacao_min: null, valor_minuto: null, custo_fabricacao: null, custo_liquido_total: 1800 },
] as unknown as OrcamentoNaPrecificacao['itens']
const orcamento = (): OrcamentoNaPrecificacao => ({
    id: 'o-1', numero: 23, nome: 'Cliente', comissao_percentual: 5, reserva_tecnica_percentual: 1, lucro_projetado_percentual: 10,
    valor_total_bruto: CUSTO, valor_total_liquido: CUSTO, valor_venda: null, valor_operacao_interna: null, ncm_code: null, sale_scope: 'INTRAESTADUAL',
    buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null, formato: { formato: 'REVENDA' }, itens,
} as unknown as OrcamentoNaPrecificacao)

const empresa = (extra: Partial<EmpresaDoPreco> = {}): EmpresaDoPreco => ({
    usuario: { taxableRegime: 'LUCRO_REAL', calcType: 'INDUSTRIALIZATION', monthlyWorkloadInMinutes: 220, unitMeasure: 'HOURS', numProductiveSectorEmployee: 4 },
    calcBase: { laborCostMonthly: 0, adminLaborCostMonthly: 9000, fixedExpenseMonthly: 15000, laborPercent: 0, indirectLaborPct: 4, fixedExpensePct: 10.39,
        financialCommitmentsPct: 0, variableExpensePct: 6.41, financialExpensePct: 0.42, structurePct: 17.22, taxPct: 0, taxLabel: '', isMei: false,
        productiveValuePerMinute: 0, monthlyWorkloadMinutes: 0 },
    icmsDaUf: 17, ibsDaEmpresa: 0.1, cbsDaEmpresa: 0.9, ...extra,
} as unknown as EmpresaDoPreco)

const venda = (e: EmpresaDoPreco) => {
    const r = formarPrecoDoOrcamento(orcamento(), e)
    if (!('preco' in r)) throw new Error(`sem preço: ${r.faltas.join('; ')}`)
    return r.preco.valor_venda
}

describe('a família no CNPJ do Simples Nacional', () => {
    it('sem a alíquota do DAS, o preço não se forma e a falta é nomeada (nulo não é zero)', () => {
        for (const dasPct of [null, 0, Number.NaN]) {
            const r = formarPrecoDoOrcamento(orcamento(), empresa({ cnpjDaFamilia: { regime: 'SIMPLES_NACIONAL', dasPct } }))
            expect('faltas' in r && r.faltas).toEqual([FALTA_DA_ALIQUOTA_DO_DAS])
        }
    })

    it('o DAS substitui IRPJ, CSLL, ICMS e PIS/COFINS: o preço sobe com o DAS, e a conta bate com a mão', () => {
        const preco = (das: number) => venda(empresa({ cnpjDaFamilia: { regime: 'SIMPLES_NACIONAL', dasPct: das } }))
        const p4 = preco(4), p8 = preco(8)
        expect(p8).toBeGreaterThan(p4)
        // à mão: custo ÷ (1 − soma dos percentuais). Estrutura = fixa 10,39 + variável 6,41 + financeira 0,42 + MO indireta 4 = 21,22; comissão 5, reserva 1, lucro 10 e o DAS por dentro
        const ESTRUTURA = 10.39 + 6.41 + 0.42 + 4
        const mao = (das: number) => CUSTO / (1 - (ESTRUTURA + 5 + 1 + 10 + das) / 100)
        expect(p4).toBeCloseTo(mao(4), 1)
        expect(p8).toBeCloseTo(mao(8), 1)
    })

    it('a empresa do Lucro Real, sem CNPJ vinculado, continua como estava (ICMS e PIS/COFINS próprios)', () => {
        const lr = venda(empresa())
        const sem = venda(empresa({ cnpjDaFamilia: null }))
        expect(sem).toBe(lr)
        expect(lr).not.toBeCloseTo(CUSTO / (1 - (21.22 + 5 + 1 + 10 + 4) / 100), 0)
    })

    it('o CNPJ de Lucro Real vinculado não muda a conta', () => {
        expect(venda(empresa({ cnpjDaFamilia: { regime: 'LUCRO_REAL', dasPct: null } }))).toBe(venda(empresa()))
    })
})
