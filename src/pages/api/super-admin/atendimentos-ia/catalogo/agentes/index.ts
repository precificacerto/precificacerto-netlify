/**
 * GET /api/super-admin/atendimentos-ia/catalogo/agentes — o CATÁLOGO DE AGENTES (PO, 04/12/2026, pedido 0135): os agentes com as seções do texto de cada um
 * (papel, regras, o que perguntar e não perguntar, tarefa) e, por família, a instrução da etapa de levantamento com as empresas que a leem (quem não alterou e
 * quem alterou, com o aviso de catálogo novo). Só super admin. Só leitura: escrever é `agentes/secao/[id]` e `agentes/familia`.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { requireSuperAdmin } from '@/lib/get-caller-tenant'
import { falhaInterna } from '@/lib/atendimentos-ia/repositorio'
import { lerPainelDosAgentes } from '@/lib/atendimentos-ia/catalogo-de-agentes'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const caller = await requireSuperAdmin(req, res)
  if (!caller) return
  try {
    return res.status(200).json(await lerPainelDosAgentes())
  } catch (e) {
    return falhaInterna(res, 'catalogo de agentes GET', e, 'Não foi possível ler o catálogo de agentes.')
  }
}
