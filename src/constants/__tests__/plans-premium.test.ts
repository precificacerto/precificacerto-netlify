import {
  PLAN_PREMIUM,
  getPlansByTier,
  getPlanBySlug,
  getUserLimitForPlan,
  getUpgradeOptions,
} from '../plans'

describe('plano Premium (Agente)', () => {
  it('existe nas duas faixas com o mesmo preço de R$ 1.500', () => {
    expect(getPlanBySlug('premium', 'ate_200k')?.price).toBe(1500)
    expect(getPlanBySlug('premium', 'acima_200k')?.price).toBe(1500)
  })

  it('é o último plano de cada faixa (topo do upgrade)', () => {
    expect(getPlansByTier('ate_200k').at(-1)).toBe(PLAN_PREMIUM)
    expect(getPlansByTier('acima_200k').at(-1)).toBe(PLAN_PREMIUM)
  })

  it('tem usuários ilimitados', () => {
    expect(getUserLimitForPlan('premium', 'ate_200k')).toBeNull()
    expect(getUserLimitForPlan('premium', 'acima_200k')).toBeNull()
  })

  it('aparece como upgrade para quem está no Advanced e não há upgrade acima dele', () => {
    expect(getUpgradeOptions('advanced', 'acima_200k').map((p) => p.slug)).toEqual(['premium'])
    expect(getUpgradeOptions('premium', 'ate_200k')).toEqual([])
  })
})
