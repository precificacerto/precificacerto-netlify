/**
 * GET /api/super-admin/atendimentos-ia/valores-aproximados — a lista geral dos componentes que entraram em orçamento com o VALOR APROXIMADO
 * (pedido 0116), para o apanhado de atualização de preços. Só o super admin, checado antes de qualquer leitura. Por componente, com a contagem
 * e o nome das empresas: nada do conteúdo da conta (ver `valores-aproximados-servidor.ts`).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { requireSuperAdmin } from '@/lib/get-caller-tenant'
import { falhaInterna } from '@/lib/atendimentos-ia/repositorio'
import { listarValoresAproximados } from '@/lib/atendimentos-ia/valores-aproximados-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const caller = await requireSuperAdmin(req, res)
  if (!caller) return
  try {
    return res.status(200).json(await listarValoresAproximados())
  } catch (e) {
    return falhaInterna(res, 'valores-aproximados GET', e, 'Não foi possível ler os valores aproximados.')
  }
}
