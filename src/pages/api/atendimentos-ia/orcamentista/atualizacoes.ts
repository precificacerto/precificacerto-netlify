/**
 * GET /api/atendimentos-ia/orcamentista/atualizacoes — a aba Atualizações da Conectividade I.A. (dono do produto, 22/12/2026): a falta de preço e o
 * valor aproximado dos orçamentos da empresa de quem chama. O acesso é o do painel do Orçamentista: o módulo, com "ver".
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chamadorDoOrcamentista, MODULO_DO_ORCAMENTISTA } from '@/lib/atendimentos-ia/orcamentista-da-empresa'
import { lerAtualizacoes } from '@/lib/atendimentos-ia/atualizacoes-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const caller = await chamadorDoOrcamentista(req, res, 'ver', MODULO_DO_ORCAMENTISTA)
  if (!caller) return
  try {
    return res.status(200).json({ atualizacoes: await lerAtualizacoes(caller.tenant_id) })
  } catch (e) {
    console.error('orcamentista atualizacoes:', e instanceof Error ? e.message : e)
    return res.status(500).json({ error: 'Não foi possível ler as atualizações.' })
  }
}
