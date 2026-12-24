/**
 * @jest-environment node
 *
 * PORTÃO — O PRODUTO DO ORÇAMENTO QUE O SERVIDOR GRAVA É O QUE A TELA GRAVAVA (dono do produto, 23/12/2026: um gravador só, `copia-divergente.md`).
 *
 * Os ESPERADOS abaixo NÃO foram calculados por este módulo: foram CAPTURADOS em 23/12/2026 da tela de Produtos no modo orçamento, ANTES de o salvar
 * dela passar ao servidor — o `Content` montado com a fixture do teste (H) de `atendimentos-ia-precificacao-do-orcamento-tela.test.tsx`, o clique em
 * "Salvar precificação do orçamento", e as QUATRO escritas em `products` do caminho `gravarComoProduto(alvo)` fundidas numa linha (o insert, os
 * `extraFields`, o `sale_price` repetido e o `destination_snapshot`). Só `updated_at` e `destination_snapshot.gravado_em` (o relógio) ficaram de fora.
 *
 * (O Simples Híbrido e a família no CNPJ do Simples foram capturados do mesmo jeito, na mesma tela de antes da mudança.)
 *
 * Dois cenários, e é o par que discrimina (`teste-que-nao-exercita.md`, variante 2): com IBS e CBS da empresa em zero, o preço final é a operação por
 * dentro e o `c` é 0; com 0,1 e 0,9, o `sale_price` (3.169,51) se separa do `sale_price_base` (3.145,85), as referências deixam de ser nulas e o `c`
 * deixa de ser zero. Um campo trocado entre os dois, ou lido da fonte errada, aparece num deles.
 */
import { formarPrecoDoOrcamento, type EmpresaDoPreco } from '@/lib/atendimentos-ia/preco-do-orcamento'
import { camposDoProdutoDoOrcamento, type PrecificacaoGravada } from '@/lib/atendimentos-ia/produto-do-orcamento'
import type { ItemNaPrecificacao, OrcamentoNaPrecificacao } from '@/lib/atendimentos-ia/precificacao-do-orcamento'

// ── A fixture do (H): a De Paula medida (Lucro Real, industrialização, 40.813,03 ÷ 52.800 min) ───────────────────────────────────
const CUSTO_MENSAL = 40813.03
const USUARIO = {
    tenant_id: 'tenant-1', taxableRegime: 'LUCRO_REAL', calcType: 'INDUSTRIALIZATION',
    monthlyWorkloadInMinutes: 220, unitMeasure: 'HOURS', numProductiveSectorEmployee: 4, taxableRegimeValue: 0,
} as unknown as EmpresaDoPreco['usuario']
const CALC_BASE = {
    laborCostMonthly: CUSTO_MENSAL, adminLaborCostMonthly: 9000, fixedExpenseMonthly: 15000, laborPercent: 0,
    indirectLaborPct: 4, fixedExpensePct: 10.39, financialCommitmentsPct: 0, variableExpensePct: 6.41, financialExpensePct: 0.42,
    structurePct: 17.22, taxPct: 0, taxLabel: '', isMei: false, productiveValuePerMinute: 0, monthlyWorkloadMinutes: 0,
} as unknown as EmpresaDoPreco['calcBase']
const VALOR_DO_MINUTO = CUSTO_MENSAL / 52800
const LIQUIDO_TOTAL = 9 * 79.6 + 3.5 * 61.25
const item = (k: number, liquido: number, minutos: number): ItemNaPrecificacao => ({
    id: `00000000-0000-4000-8000-00000000000${k}`, ordem: k, tipologia: 'DP-02', largura_mm: 1500, altura_mm: 1200, quantidade: 1,
    calculo_id: 'c-1', calculado_em: '2026-11-09T12:00:00.000Z', atualizado_em: '2026-11-09T12:00:00.000Z',
    custo_bruto_materiais: liquido * 1.2, custo_liquido_materiais: liquido, tempo_fabricacao_min: minutos, valor_minuto: VALOR_DO_MINUTO,
    custo_fabricacao: minutos * VALOR_DO_MINUTO, custo_liquido_total: liquido + minutos * VALOR_DO_MINUTO,
})
const ITENS = [item(1, 700, 90), item(2, LIQUIDO_TOTAL - 700, 60)]
const ORCAMENTO: OrcamentoNaPrecificacao = {
    id: 'o-1', numero: 42, numero_exibido: '27-PVC', nome: 'Geronimo Silva', comissao_percentual: 5, reserva_tecnica_percentual: 3, lucro_projetado_percentual: 10,
    valor_total_bruto: ITENS.reduce((t, i) => t + (i.custo_bruto_materiais ?? 0) + (i.custo_fabricacao ?? 0), 0),
    valor_total_liquido: ITENS.reduce((t, i) => t + (i.custo_liquido_total ?? 0), 0),
    valor_venda: null, valor_operacao_interna: null, ncm_code: '7610.10.00', sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null,
    formato: { formato: 'FABRICACAO' }, itens: ITENS,
}
const AGORA = new Date('2026-12-23T20:06:33.243Z')

// ── O que a TELA gravava (capturado, ver o cabeçalho) ─────────────────────────────────────────────────────────────────────────────
const DESTINO = {
    v: 1,
    destino: { mo_produtiva: 'CUSTO', mo_indireta: 'MARGEM', despesa_fixa: 'MARGEM', despesa_variavel: 'MARGEM', despesa_financeira: 'MARGEM' },
    construcao: 'INDUSTRIALIZACAO', segmentacao: 'INDUSTRIALIZACAO',
}
const COMUM: Record<string, unknown> = {
    tenant_id: 'tenant-1', code: 'IA-42', name: '27-PVC — Geronimo Silva', description: null, section_id: null, commission_table_id: 'tabela-cristiano',
    yield_quantity: 1, yield_unit: 'UN', unit: 'UN', cost_total: 1046.73, profit_percent: 10, commission_percent: 5, rt_reserve_percent: 3,
    product_type: 'PRODUZIDO', base_item_id: null, ncm_code: null, nbs_code: null, productive_labor_total: 115.95, custom_tax_percent: null,
    additional_irpj_percent: 0, icms_pct: 17, pis_cofins_pct: 7.6775, iva_dual_reduction_factor: null, cst_ibs_cbs_code: null, cclass_trib: null,
    cclass_trib_origem: null, cclass_trib_source_published_at: null, iva_reduction_ibs_pct: null, iva_reduction_cbs_pct: null, taxes_launched: true,
    is_pct: 0, is_value: 0, ibs_pct: 0, ibs_value: 0, cbs_pct: 0, cbs_value: 0, ipi_pct: 0, ipi_value: 0, ibs_base_code: null, cbs_base_code: null,
    is_base_code: null, ipi_base_code: null, valor_precificado_icms_piscofins: 1792.96, icms_st_value: 0, difal_value: 0, fcp_value: 0,
    icms_st_active: false, difal_active: false, st_difal_interestadual: false, difal_base_dupla: false, mva_original_pct: null,
    icms_alq_interna_destino_pct: null, icms_alq_interestadual_origem_pct: null, icms_interna_origem_pct: null, fcp_alq_pct: null,
    recurrence_active: false, recurrence_days: null, recurrence_message: null, destination_snapshot: DESTINO,
}
const DA_TELA_SEM_IVA: Record<string, unknown> = {
    ...COMUM, sale_price: 3105.8, ibs_reference_pct: null, cbs_reference_pct: null, external_ops_coefficient: 0, sale_price_base: 3105.8, sale_price_after_taxes: 3105.8,
}
const DA_TELA_COM_IVA: Record<string, unknown> = {
    ...COMUM, sale_price: 3169.51, ibs_reference_pct: 0.1, cbs_reference_pct: 0.9, external_ops_coefficient: 0.0074645095756014175,
    sale_price_base: 3145.85, sale_price_after_taxes: 3169.51,
}

// a família no CNPJ do Simples (07/12/2026), DAS 6,54%: a tela montada com `aplicarCnpjDaFamilia`. Sem o bloco LR/LP/SH, e o DAS em `custom_tax_percent`
const DO_BLOCO_DO_LUCRO_REAL = [
    'icms_pct', 'pis_cofins_pct', 'iva_dual_reduction_factor', 'cst_ibs_cbs_code', 'cclass_trib', 'cclass_trib_origem', 'cclass_trib_source_published_at',
    'iva_reduction_ibs_pct', 'iva_reduction_cbs_pct', 'taxes_launched', 'is_pct', 'is_value', 'ibs_pct', 'ibs_value', 'cbs_pct', 'cbs_value', 'ipi_pct',
    'ipi_value', 'ibs_base_code', 'cbs_base_code', 'is_base_code', 'ipi_base_code', 'valor_precificado_icms_piscofins', 'icms_st_value', 'difal_value', 'fcp_value',
]
const FORA_DO_BLOCO = Object.fromEntries(Object.entries(COMUM).filter(([k]) => !DO_BLOCO_DO_LUCRO_REAL.includes(k)))
const DA_TELA_SIMPLES_DA_FAMILIA = { ...FORA_DO_BLOCO, sale_price: 1929.81, custom_tax_percent: 6.54 }

// o Simples Híbrido (capturado da mesma tela, com o usuário em SIMPLES_HIBRIDO): o bloco é gravado, o PIS/COFINS fica nulo e o `c` é nulo
const DA_TELA_SIMPLES_HIBRIDO: Record<string, unknown> = {
    ...COMUM, sale_price: 1739.3816000000002, pis_cofins_pct: null, ibs_reference_pct: 0.1, cbs_reference_pct: 0.9, external_ops_coefficient: null,
    sale_price_base: 1722.16, sale_price_after_taxes: 1739.3816000000002, valor_precificado_icms_piscofins: 1722.16,
}

/**
 * A CORREÇÃO DOS TRIBUTOS (dono do produto, 23/12/2026: "a decupagem serve para aferir, auditar exatamente os percentuais e os valores que foram
 * considerados [...] na precificação"). A tela gravava `ibs_pct`/`cbs_pct` 0 e `ibs_value`/`cbs_value` 0 mesmo com a empresa em IBS 0,1 e CBS 0,9 —
 * e o PREÇO tinha usado os dois. Agora o produto leva os tributos EM USO: as alíquotas da empresa, e os R$ que a MESMA tela mandou à precificação no
 * `por_fora` da gravação (capturado junto: 2,37 e 21,29 no Lucro Real; 1,72216 e 15,49944 no Simples Híbrido). É a única diferença contra a tela.
 */
const TRIBUTOS_EM_USO_LR = { ibs_pct: 0.1, cbs_pct: 0.9, ibs_value: 2.37, cbs_value: 21.29 }
const TRIBUTOS_EM_USO_SH = { ibs_pct: 0.1, cbs_pct: 0.9, ibs_value: 1.7221600000000001, cbs_value: 15.499440000000003 }

function noServidor(ibs: number | null, cbs: number | null, cnpjDaFamilia: EmpresaDoPreco['cnpjDaFamilia'] = null, usuario = USUARIO, gravado?: PrecificacaoGravada) {
    const empresa: EmpresaDoPreco = { usuario, calcBase: CALC_BASE, icmsDaUf: 17, ibsDaEmpresa: ibs, cbsDaEmpresa: cbs, cnpjDaFamilia }
    const r = formarPrecoDoOrcamento(ORCAMENTO, empresa)
    if ('faltas' in r) throw new Error(r.faltas.join('; '))
    const campos = camposDoProdutoDoOrcamento({
        tenantId: 'tenant-1', codigo: 'IA-42', nome: '27-PVC — Geronimo Silva', tabelaId: 'tabela-cristiano', itens: ORCAMENTO.itens, conta: r.conta, agora: AGORA, gravado,
    })
    const { updated_at: atualizado, destination_snapshot: destino, ...resto } = campos as { updated_at: string; destination_snapshot: { gravado_em: string } } & Record<string, unknown>
    const { gravado_em: gravadoEm, ...destinoSemRelogio } = destino
    return { campos: { ...resto, destination_snapshot: destinoSemRelogio } as Record<string, unknown>, atualizado, gravadoEm, venda: r.preco.valor_venda }
}

describe('o produto do orçamento: o servidor grava, campo a campo, o que a tela gravava', () => {
    it('empresa com IBS e CBS em zero (a fixture do (H)): todos os campos iguais', () => {
        const s = noServidor(0, 0)
        expect(s.campos).toEqual(DA_TELA_SEM_IVA)
    })
    it('empresa com IBS 0,1 e CBS 0,9: todos os campos iguais — o preço final se separa da base, e o `c` não é zero', () => {
        const s = noServidor(0.1, 0.9)
        expect(s.campos).toEqual({ ...DA_TELA_COM_IVA, ...TRIBUTOS_EM_USO_LR })
    })
    it('a família no CNPJ do Simples (DAS 6,54%): o DAS vai a `custom_tax_percent`, e o bloco do Lucro Real não é gravado — como a tela', () => {
        const s = noServidor(0.1, 0.9, { regime: 'SIMPLES_NACIONAL', dasPct: 6.54 })
        expect(s.campos).toEqual(DA_TELA_SIMPLES_DA_FAMILIA)
    })
    it('o Simples Híbrido: o bloco tributário é gravado (o ICMS, as referências), o PIS/COFINS nulo e o `c` nulo — como a tela', () => {
        const s = noServidor(0.1, 0.9, null, { ...USUARIO, taxableRegime: 'SIMPLES_HIBRIDO' } as EmpresaDoPreco['usuario'])
        expect(s.campos).toEqual({ ...DA_TELA_SIMPLES_HIBRIDO, ...TRIBUTOS_EM_USO_SH })
    })
    it('QUARTA RODADA (23/12/2026): com a precificação GRAVADA diferente da conta de hoje, mudam SÓ o preço, a base, o custo e os percentuais — os tributos são os de sempre', () => {
        const gravado = { valorVenda: 3200, interna: 3150.4, custo: 1046.72, comissao: 6, rt: 2, lucro: 12 }
        const s = noServidor(0.1, 0.9, null, USUARIO, gravado)
        expect(s.campos).toEqual({
            ...DA_TELA_COM_IVA, ...TRIBUTOS_EM_USO_LR,
            // com a base GRAVADA (3.150,40), o por fora é recalculado sobre ela (`computeIvaDualOutside`)
            ibs_value: 2.37296004, cbs_value: 21.356640360000004, sale_price: 3200, sale_price_after_taxes: 3200, sale_price_base: 3150.4, cost_total: 1046.72,
            commission_percent: 6, rt_reserve_percent: 2, profit_percent: 12,
        })
    })
    it('os campos que a pergunta nomeou, um a um (a leitura que um `toEqual` de objeto grande esconde)', () => {
        const s = noServidor(0.1, 0.9).campos as Record<string, unknown>
        for (const k of ['sale_price', 'cost_total', 'sale_price_base', 'external_ops_coefficient', 'icms_pct', 'pis_cofins_pct', 'ibs_value', 'cbs_value', 'destination_snapshot'] as const) {
            expect([k, s[k]]).toEqual([k, ({ ...DA_TELA_COM_IVA, ...TRIBUTOS_EM_USO_LR } as Record<string, unknown>)[k]])
        }
    })
    it('o preço do produto é o valor de venda da precificação, ao centavo — é por ele que o Novo Orçamento confere', () => {
        const s = noServidor(0.1, 0.9)
        expect(s.campos.sale_price).toBe(s.venda)
    })
    it('o relógio: `updated_at` e o `gravado_em` do destino são o instante dado', () => {
        const s = noServidor(0, 0)
        expect(s.atualizado).toBe(AGORA.toISOString())
        expect(s.gravadoEm).toBe(AGORA.toISOString())
    })
})
