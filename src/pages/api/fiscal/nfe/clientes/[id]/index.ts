/**
 * GET /api/fiscal/nfe/clientes/[id] — o painel do cliente: os pedidos dele por agrupamento (família) e os itens com o valor PÓS-DESCONTO (os
 * itens reprecificados: gravados na efetivação, ou calculados agora com o aviso), os tributos por dentro e por fora, e o saldo por item. Módulo
 * `fiscal` (ver). O cliente de outra empresa é 404.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { painelDoCliente } from '@/lib/nfe/nfe-servidor'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'ver' })
    if (!caller) return
    const id = req.query.id
    if (!ehUuid(id)) return res.status(400).json({ error: 'id: o id do cliente (uuid)' })
    try { return res.status(200).json(await painelDoCliente(caller.tenant_id, id)) } catch (e) { return responderErroDaNfe(res, e, 'ler o painel do cliente') }
}
