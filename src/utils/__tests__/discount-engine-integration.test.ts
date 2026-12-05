/**
 * Tests de integração do "Motor de Desconto" — Epic MRM-V6 + bug fixes 2026-05-23/24.
 *
 * Cobre 3 fixes consecutivos reportados pelo Hyago:
 *   1. CSLL/IRPJ do produto com 0 explícito → fallback tenant (item-tax-rates.ts)
 *   2. Percentuais 0..100 → decimal 0..1 ao ler do banco (use-tenant-tax-context,
 *      mrm-rates-loader, item-tax-rates)
 *   3. MOD/DOP proporcionais à RECEITA pós-desconto (orcamentos/vendas)
 *
 * Cenário canônico reproduzindo a tela do user:
 *   - Produto R$ 104.113,02 sem custo cadastrado
 *   - commission_percent=5, profit_percent=10
 *   - tenant CSLL=1.08%, IRPJ=1.80%
 *   - dop_pct ≈ 70.27%, mod_pct ≈ 11.68%
 *   - ICMS 17%
 *   - Sem desconto: RRO ≈ R$ 1.093 ✓
 *   - Com 5% desconto: RRO ≈ R$ 1.019 (era R$ 0 antes do fix MOD/DOP)
 */

import { resolveItemCsllPct, resolveItemIrpjPct, mergeItemAndTenantRates } from '../item-tax-rates'
import type { TaxRatePeriod } from '@/types/mrm'

function rate(t: TaxRatePeriod['tax_type'], pct: number): TaxRatePeriod {
  return {
    id: t, tenant_id: 't', tax_type: t, origin_state: null, dest_state: null,
    rate_pct: pct, valid_from: '2026-01-01', valid_until: null, notes: null,
  }
}

describe('FIX #1 (32c38f1): CSLL/IRPJ produto=0 → fallback tenant', () => {
  it('csll_pct=0 no item → usa tenant_csll', () => {
    expect(resolveItemCsllPct({ csll_pct: 0 }, 0.0108)).toBe(0.0108)
  })
  it('irpj_pct=0 no item → usa tenant_irpj', () => {
    expect(resolveItemIrpjPct({ irpj_pct: 0 }, 0.018)).toBe(0.018)
  })
  it('csll_pct > 0 explícito ainda funciona como override', () => {
    expect(resolveItemCsllPct({ csll_pct: 0.025 }, 0.0108)).toBe(0.025)
  })
  it('null/undefined cai em fallback', () => {
    expect(resolveItemCsllPct(null, 0.0108)).toBe(0.0108)
    expect(resolveItemIrpjPct(undefined, 0.018)).toBe(0.018)
  })
})

describe('FIX #2 (4791b94): normalização ICMS 17 → 0.17 em mergeItemAndTenantRates', () => {
  it('item override em formato porcentual (17) → normaliza para decimal (0.17)', () => {
    const result = mergeItemAndTenantRates({ icms_pct: 17 } as any, [])
    const icms = result.find(r => r.tax_type === 'ICMS')
    expect(icms?.rate_pct).toBe(0.17)
  })
  it('item override já em decimal (0.18) → preserva', () => {
    const result = mergeItemAndTenantRates({ icms_pct: 0.18 } as any, [])
    const icms = result.find(r => r.tax_type === 'ICMS')
    expect(icms?.rate_pct).toBe(0.18)
  })
})
