/**
 * /api/fiscal/nfe/rascunhos — GET: os rascunhos da empresa (sem os descartados), com a situação, o total, o destinatário e quantas pendências.
 * POST `{ saleId }`: cria o rascunho da venda (ou devolve o aberto dela). Módulo `fiscal`: ver para listar, editar para criar. A nota não move o
 * estoque (#649).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { criarRascunho, listarRascunhos } from '@/lib/nfe/nfe-servidor'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'ver', POST: 'editar' })
    if (!caller) return
    try {
        if (req.method === 'GET') return res.status(200).json({ rascunhos: await listarRascunhos(caller.tenant_id) })
        const saleId = (req.body as { saleId?: unknown } | null)?.saleId
        if (!ehUuid(saleId)) return res.status(400).json({ error: 'saleId: o id da venda (uuid)' })
        return res.status(200).json(await criarRascunho(caller.tenant_id, caller.user_id, saleId))
    } catch (e) { return responderErroDaNfe(res, e, req.method === 'GET' ? 'listar os rascunhos' : 'criar o rascunho') }
}
