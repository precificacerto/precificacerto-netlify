/**
 * POST /api/fiscal/nfe/manual `{ clienteId }` — "Nova NF-e manual": a nota construída do zero para um cliente do cadastro (os itens entram pelo
 * PUT do rascunho, `{ adicionarItem }`, um a um, do cadastro de produtos). GET: os produtos do cadastro (id, código, nome, unidade) para escolher.
 * Módulo `fiscal` (editar). O cliente de outra empresa é 404.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { criarNotaManual, listarProdutosParaNota } from '@/lib/nfe/nfe-servidor'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'editar', POST: 'editar' })
    if (!caller) return
    try {
        if (req.method === 'GET') return res.status(200).json({ produtos: await listarProdutosParaNota(caller.tenant_id) })
        const clienteId = (req.body as { clienteId?: unknown } | null)?.clienteId
        if (!ehUuid(clienteId)) return res.status(400).json({ error: 'clienteId: o id do cliente (uuid)' })
        return res.status(200).json(await criarNotaManual(caller.tenant_id, caller.user_id, clienteId))
    } catch (e) { return responderErroDaNfe(res, e, req.method === 'GET' ? 'listar os produtos' : 'criar a nota manual') }
}
