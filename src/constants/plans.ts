/**
 * Planos de assinatura por faixa de faturamento.
 * O cadastro público nunca cria super_admin: usuário informa faturamento → escolhe plano → paga → é criado como admin de uma tenant.
 */

export type RevenueTier = 'ate_200k' | 'acima_200k'

export type PlanSlug = 'individual' | 'intermediario' | 'pro' | 'advanced' | 'premium'

export interface PlanOption {
  slug: PlanSlug
  name: string
  price: number
  description: string
  maxUsers: number | null
  features: string[]
}

/**
 * Premium (Agente): mesmo preço e mesmo price ID do Stripe nas duas faixas
 * (produto "Precifica Certo - Premium (Agente)", sem distinção de faturamento).
 * O agente (Atendimentos I.A.) é ligado pelo super admin depois da assinatura.
 */
export const PLAN_PREMIUM: PlanOption = {
  slug: 'premium',
  name: 'Premium (Agente)',
  price: 1500,
  description: 'Usuários ilimitados • Com agente de atendimento I.A.',
  maxUsers: null,
  features: [
    'Usuários ilimitados',
    'Tudo do plano Advanced',
    'Agente de atendimento I.A. no WhatsApp (Atendimentos I.A.)',
    'Levantamento e orçamento gerados pelo agente',
    'Ativação e configuração do agente pela equipe Precifica Certo',
  ],
}

export const PLANS_ATE_200K: PlanOption[] = [
  {
    slug: 'individual',
    name: 'Individual',
    price: 99.9,
    description: '1 usuário • Ideal para quem está começando',
    maxUsers: 1,
    features: [
      '1 usuário',
      'Controle de preços de venda e margens',
      'Cadastro de produtos, clientes e fornecedores',
      'Gestão básica de estoque e do caixa do dia a dia',
      'Relatórios simples de vendas e lucratividade por produto',
    ],
  },
  {
    slug: 'intermediario',
    name: 'Intermediário',
    price: 239.9,
    description: 'Até 3 usuários • Para pequenos times',
    maxUsers: 3,
    features: [
      'Até 3 usuários',
      'Tudo do plano Individual',
      'Multiusuário com permissões por função (caixa, gestor, etc.)',
      'Agenda e lembretes para orçamentos e serviços',
      'Relatórios avançados de vendas, caixa e recebimentos',
      'Suporte prioritário em horário comercial',
    ],
  },
  {
    slug: 'pro',
    name: 'Pro',
    price: 299.9,
    description: 'Até 5 usuários • Para times maiores',
    maxUsers: 5,
    features: [
      'Até 5 usuários',
      'Tudo do plano Intermediário',
      'Controle detalhado de permissões por usuário',
      'Centros de custo e categorias de despesas mais detalhadas',
      'Relatórios gerenciais completos (produtos, áreas, equipes)',
      'Exportação de dados para contabilidade e planilhas',
    ],
  },
  {
    slug: 'advanced',
    name: 'Advanced',
    price: 349.9,
    description: 'Usuários ilimitados • Para equipes em crescimento',
    maxUsers: null,
    features: [
      'Usuários ilimitados',
      'Tudo do plano Pro',
      'Acompanhamento detalhado por centro de lucro',
      'Suporte dedicado para implantação e treinamento',
      'Prioridade no roadmap e novas funcionalidades',
    ],
  },
  PLAN_PREMIUM,
]

export const PLANS_ACIMA_200K: PlanOption[] = [
  {
    slug: 'individual',
    name: 'Individual',
    price: 299.9,
    description: 'Até 3 usuários • Para operações maiores',
    maxUsers: 3,
    features: [
      'Até 3 usuários',
      'Tudo do plano Advanced (até 200k)',
      'Gestão avançada de estoque com movimentações detalhadas',
      'Simulações tributárias (Simples, Lucro Presumido, Lucro Real)',
      'Metas de faturamento e margem por período',
      'Suporte prioritário com onboarding assistido',
    ],
  },
  {
    slug: 'intermediario',
    name: 'Intermediário',
    price: 399.9,
    description: 'Até 5 usuários • Para times comerciais',
    maxUsers: 5,
    features: [
      'Até 5 usuários',
      'Tudo do plano Individual (acima 200k)',
      'Dashboards avançados para acompanhamento diário',
      'Múltiplos caixas e pontos de venda',
      'Controle de equipes e comissionamento por vendedor',
    ],
  },
  {
    slug: 'pro',
    name: 'Pro',
    price: 499.9,
    description: 'Até 7 usuários • Para equipes comerciais maiores',
    maxUsers: 7,
    features: [
      'Até 7 usuários',
      'Tudo do plano Intermediário (acima 200k)',
      'Relatórios consolidados por loja/unidade',
      'Controle de equipes e comissionamento avançado',
      'Múltiplos centros de custo',
    ],
  },
  {
    slug: 'advanced',
    name: 'Advanced',
    price: 999.9,
    description: 'Usuários ilimitados • Para grandes operações',
    maxUsers: null,
    features: [
      'Usuários ilimitados e times ilimitados',
      'Tudo do plano Pro (acima 200k)',
      'Acompanhamento detalhado de centros de lucro e unidades de negócio',
      'Suporte dedicado para implantação e treinamento da equipe',
      'Prioridade no roadmap e novas funcionalidades',
    ],
  },
  PLAN_PREMIUM,
]

export function getPlansByTier(tier: RevenueTier): PlanOption[] {
  return tier === 'ate_200k' ? PLANS_ATE_200K : PLANS_ACIMA_200K
}

export function getPlanBySlug(slug: PlanSlug, tier: RevenueTier): PlanOption | undefined {
  return getPlansByTier(tier).find((p) => p.slug === slug)
}

export function getUserLimitForPlan(slug: PlanSlug, tier: RevenueTier): number | null {
  return getPlanBySlug(slug, tier)?.maxUsers ?? null
}

export function getUpgradeOptions(currentSlug: PlanSlug, tier: RevenueTier): PlanOption[] {
  const plans = getPlansByTier(tier)
  const currentIndex = plans.findIndex((p) => p.slug === currentSlug)
  if (currentIndex < 0) return plans
  return plans.slice(currentIndex + 1)
}

export function formatPrice(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}
