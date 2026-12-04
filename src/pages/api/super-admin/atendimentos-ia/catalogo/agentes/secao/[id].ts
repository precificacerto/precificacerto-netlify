/**
 * PATCH /api/super-admin/atendimentos-ia/catalogo/agentes/secao/[id] — `{ texto }`: edita o texto de UMA seção do agente (`superadmin_gravar_agente_secao`,
 * migração 20261204001300, com log). Vale na hora para toda empresa. A estrutura (quais seções existem, a ordem) é do código; só o texto se edita.
 * Recusas com frase: seção inexistente (404), texto vazio ou acima de 12.000 caracteres ou igual ao de agora (409/400), só super admin (403).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { requireSuperAdmin } from '@/lib/get-caller-tenant'
import { codigoDoErro, falhaInterna } from '@/lib/atendimentos-ia/repositorio'
import { gravarSecaoDoAgente } from '@/lib/atendimentos-ia/catalogo-de-agentes'
import { ehUuid } from '@/utils/atendimentos-ia-catalogo'
import { LIMITE_DA_SECAO, fraseDoLimiteDaSecao, fraseDoTextoVazio } from '@/utils/atendimentos-ia-agentes'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PATCH') return res.status(405).json({ error: 'Method not allowed' })
  const caller = await requireSuperAdmin(req, res)
  if (!caller) return
  const { id } = req.query as { id?: string }
  if (!ehUuid(id)) return res.status(404).json({ error: 'Seção do agente inexistente.' })
  const texto = (req.body as { texto?: unknown } | null)?.texto
  if (typeof texto !== 'string') return res.status(400).json({ error: 'O corpo precisa de "texto".' })
  const n = [...texto.trim()].length
  if (n === 0) return res.status(400).json({ error: fraseDoTextoVazio })
  if (n > LIMITE_DA_SECAO) return res.status(400).json({ error: fraseDoLimiteDaSecao(n) })
  try {
    return res.status(200).json(await gravarSecaoDoAgente(caller.user_id, id, texto))
  } catch (e) {
    const codigo = codigoDoErro(e)
    if (codigo === 'P0002') return res.status(404).json({ error: 'Seção do agente inexistente.' })
    if (codigo === '42501') return res.status(403).json({ error: 'Só o super admin altera o catálogo.' })
    if (codigo === '22023' && e instanceof Error && e.message.trim() !== '') return res.status(409).json({ error: e.message })
    return falhaInterna(res, 'catalogo de agentes secao PATCH', e, 'Não foi possível gravar a seção do agente.')
  }
}
