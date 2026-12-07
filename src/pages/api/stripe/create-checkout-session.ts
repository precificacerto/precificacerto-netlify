import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { isValidEmailFormat, isValidBrazilianMobile, phoneDigits } from '@/utils/contact-validation'
import { verifyEmailDomainHasMx } from '@/utils/verify-email-domain'

/**
 * Cria sessão do Stripe Checkout via API REST (sem pacote 'stripe').
 * Price IDs lidos em tempo de requisição (env) com fallback dos IDs criados no Stripe.
 *
 * Bifurcação de fluxo (CRÍT-5, Founder 2026-05-27):
 *   - Cadastro novo (sem tenantId no body): público, webhook cria tenant após pagamento.
 *   - Upgrade tenant existente (com tenantId): exige sessão autenticada, tenantId
 *     deve corresponder ao caller.tenant_id (derivado do JWT). Caso contrário 401/403.
 */
type RevenueTier = 'ate_200k' | 'acima_200k'
type PlanSlug = 'individual' | 'intermediario' | 'pro' | 'advanced' | 'premium'

/** Premium (Agente): um único preço, sem distinção de faixa de faturamento (R$ 1.500,00/mês). */
const PRICE_PREMIUM_FALLBACK = 'price_1UjsUQC91Syy1O809jPLXxJf'

/** Fallback: IDs dos preços criados no Stripe. Use env para produção. */
const PRICE_IDS_FALLBACK: Record<RevenueTier, Record<PlanSlug, string>> = {
  ate_200k: {
    individual: 'price_1TYZYcC91Syy1O80XCdZdF3h',    // R$ 99,90
    intermediario: 'price_1TYZYcC91Syy1O80JFpqEcsg', // R$ 239,90
    pro: 'price_1TYZYdC91Syy1O80yaiVO8PQ',           // R$ 299,90
    advanced: 'price_1TYZYdC91Syy1O80pWnr70WP',      // R$ 349,90
    premium: PRICE_PREMIUM_FALLBACK,                  // R$ 1.500,00 (agente)
  },
  acima_200k: {
    individual: 'price_1TYZYdC91Syy1O80KC8tv9ZJ',    // R$ 299,90 (até 3 usuários)
    intermediario: 'price_1TYZYeC91Syy1O80kVRDudtx', // R$ 399,90 (até 5 usuários)
    pro: 'price_1TYZYeC91Syy1O80I6pMn3rj',           // R$ 499,90 (até 7 usuários)
    advanced: 'price_1TrH68C91Syy1O80CF0nxRsi',      // R$ 999,90 (ilimitado)
    premium: PRICE_PREMIUM_FALLBACK,                  // R$ 1.500,00 (agente)
  },
}

function getPriceIds(): Record<RevenueTier, Record<PlanSlug, string>> {
  return {
    ate_200k: {
      individual: process.env.STRIPE_PRICE_ATE_200K_INDIVIDUAL ?? PRICE_IDS_FALLBACK.ate_200k.individual,
      intermediario: process.env.STRIPE_PRICE_ATE_200K_INTERMEDIARIO ?? PRICE_IDS_FALLBACK.ate_200k.intermediario,
      pro: process.env.STRIPE_PRICE_ATE_200K_PRO ?? PRICE_IDS_FALLBACK.ate_200k.pro,
      advanced: process.env.STRIPE_PRICE_ATE_200K_ADVANCED ?? PRICE_IDS_FALLBACK.ate_200k.advanced,
      premium: process.env.STRIPE_PRICE_PREMIUM ?? PRICE_IDS_FALLBACK.ate_200k.premium,
    },
    acima_200k: {
      individual: process.env.STRIPE_PRICE_ACIMA_200K_INDIVIDUAL ?? PRICE_IDS_FALLBACK.acima_200k.individual,
      intermediario: process.env.STRIPE_PRICE_ACIMA_200K_INTERMEDIARIO ?? PRICE_IDS_FALLBACK.acima_200k.intermediario,
      pro: process.env.STRIPE_PRICE_ACIMA_200K_PRO ?? PRICE_IDS_FALLBACK.acima_200k.pro,
      advanced: process.env.STRIPE_PRICE_ACIMA_200K_ADVANCED ?? PRICE_IDS_FALLBACK.acima_200k.advanced,
      premium: process.env.STRIPE_PRICE_PREMIUM ?? PRICE_IDS_FALLBACK.acima_200k.premium,
    },
  }
}

function getPriceId(revenueTier: RevenueTier, planSlug: PlanSlug): string | null {
  const ids = getPriceIds()
  const id = ids[revenueTier][planSlug]
  return id && id.startsWith('price_') ? id : null
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { name, email, phone, revenueTier, planSlug, tenantId } = req.body as {
    name?: string
    email?: string
    phone?: string
    revenueTier?: RevenueTier
    planSlug?: PlanSlug
    tenantId?: string
  }

  if (!name?.trim() || !email?.trim()) {
    return res.status(400).json({ error: 'Nome e email são obrigatórios.' })
  }
  if (!isValidEmailFormat(email)) {
    return res.status(400).json({ error: 'Email inválido. Verifique o endereço digitado.' })
  }
  if (!revenueTier || !planSlug) {
    return res.status(400).json({ error: 'Faixa de faturamento e plano são obrigatórios.' })
  }
  if (revenueTier !== 'ate_200k' && revenueTier !== 'acima_200k') {
    return res.status(400).json({ error: 'Faixa de faturamento inválida.' })
  }

  // CRÍT-5 (Founder 2026-05-27): bifurcação inteligente.
  //   A) Cadastro novo (sem tenantId) — público; webhook cria tenant após pagamento.
  //   B) Upgrade tenant existente (com tenantId) — autenticado; tenantId deve bater
  //      com o caller.tenant_id derivado da sessão JWT.
  // Sem essa validação, atacante poderia passar tenantId alheio e via webhook
  // substituir stripe_customer_id/stripe_subscription_id da vítima.
  let effectiveTenantId: string | undefined
  const hasTenantId = typeof tenantId === 'string' && tenantId.length > 0
  if (hasTenantId) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(tenantId!)) {
      return res.status(400).json({ error: 'tenantId inválido' })
    }
    const caller = await getCallerContext(req, res)
    if (!caller) return // getCallerContext já enviou 401/403
    if (caller.tenant_id !== tenantId) {
      // eslint-disable-next-line no-console
      console.warn('[CRÍT-5] Tentativa de cross-tenant checkout', {
        caller_tenant: caller.tenant_id,
        body_tenant: tenantId,
        caller_user: caller.user_id,
        ip: req.headers['x-forwarded-for'] || req.socket?.remoteAddress,
      })
      return res.status(403).json({
        error: 'tenant_id no body diverge da sessão autenticada',
      })
    }
    effectiveTenantId = caller.tenant_id
  }

  // Pré-cadastro NOVO (sem tenantId): telefone obrigatório (celular BR) + verificação
  // de que o domínio do e-mail existe/recebe mensagens (registro MX). No upgrade o
  // contato já é conhecido, então só normaliza o telefone se vier no body.
  let adminPhone = ''
  if (!effectiveTenantId) {
    adminPhone = phoneDigits(phone || '')
    if (!isValidBrazilianMobile(adminPhone)) {
      return res.status(400).json({ error: 'Telefone inválido. Informe um celular com DDD, ex.: (11) 91234-5678.' })
    }
    const mx = await verifyEmailDomainHasMx(email)
    if (!mx.ok) {
      return res.status(400).json({ error: 'O domínio do e-mail não recebe mensagens. Confira o endereço digitado.' })
    }
  } else if (phone) {
    adminPhone = phoneDigits(phone)
  }

  const priceId = getPriceId(revenueTier, planSlug)
  if (!priceId) {
    return res.status(400).json({ error: 'Plano não encontrado. Tente novamente.' })
  }

  const key = process.env.STRIPE_SECRET_KEY
  if (!key) {
    return res.status(500).json({ error: 'Stripe não configurado (STRIPE_SECRET_KEY).' })
  }

  const rawOrigin = process.env.NEXT_PUBLIC_APP_URL
  const origin =
    rawOrigin && !rawOrigin.includes('localhost')
      ? rawOrigin
      : 'https://app.precificacerto.com'
  const adminEmail = email.trim().toLowerCase()
  const adminName = name.trim()

  const cancelUrl = effectiveTenantId ? `${origin}/assinar` : `${origin}/cadastro`

  const params = new URLSearchParams({
    mode: 'subscription',
    'line_items[0][price]': priceId,
    'line_items[0][quantity]': '1',
    customer_email: adminEmail,
    success_url: `${origin}/cadastro/sucesso?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: cancelUrl,
    'metadata[admin_name]': adminName,
    'metadata[admin_email]': adminEmail,
    'metadata[admin_phone]': adminPhone,
    'metadata[revenue_tier]': revenueTier,
    'metadata[plan_slug]': planSlug,
    'subscription_data[metadata][admin_name]': adminName,
    'subscription_data[metadata][admin_email]': adminEmail,
    'subscription_data[metadata][admin_phone]': adminPhone,
    'subscription_data[metadata][revenue_tier]': revenueTier,
    'subscription_data[metadata][plan_slug]': planSlug,
    'subscription_data[trial_period_days]': String(
      Number(process.env.STRIPE_TRIAL_DAYS) || 7
    ),
    // FEAT-CONTRACT-EMAIL: coleta o CPF/CNPJ do cliente no checkout do Stripe para
    // preencher o contrato enviado após o 1º pagamento. Fica salvo no customer e no
    // snapshot da invoice (invoice.customer_tax_ids). Se o cliente não informar, o
    // contrato sai com o campo em branco para preenchimento manual.
    'tax_id_collection[enabled]': 'true',
  })

  if (effectiveTenantId) {
    params.set('metadata[tenant_id]', effectiveTenantId)
    params.set('subscription_data[metadata][tenant_id]', effectiveTenantId)
  }

  try {
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    })

    const data = await response.json()

    if (data.error) {
      console.error('Stripe API error:', data.error?.type || 'Unknown')
      return res.status(500).json({
        error: data.error.message || 'Erro ao criar sessão de pagamento.',
      })
    }

    if (!data.url) {
      return res.status(500).json({ error: 'Stripe não retornou URL de checkout.' })
    }

    return res.status(200).json({ url: data.url })
  } catch (err: unknown) {
    console.error('Stripe create-checkout-session:', err instanceof Error ? err.message : 'Unknown')
    const message = err instanceof Error ? err.message : 'Erro ao criar sessão de pagamento.'
    return res.status(500).json({ error: message })
  }
}
