/**
 * POST /api/fiscal/nfe/clientes/[id]/enviar `{ itens: [{ saleId, chave, quantidade? }] }` — "Enviar para a nota": os itens escolhidos entram na
 * nota em construção do cliente (a por cliente aberta, ou uma nova); devolve a nota montada. Módulo `fiscal` (editar). Pedido de outro cliente
 * ou de outra empresa é recusado; nada grava a venda, o caixa ou o estoque.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { enviarParaNota } from '@/lib/nfe/nfe-servidor'
import { ehUuid, validarEnvio } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { POST: 'editar' })
    if (!caller) return
    const id = req.query.id
    if (!ehUuid(id)) return res.status(400).json({ error: 'id: o id do cliente (uuid)' })
    const v = validarEnvio(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try { return res.status(200).json(await enviarParaNota(caller.tenant_id, caller.user_id, id, v.valor)) } catch (e) { return responderErroDaNfe(res, e, 'enviar os itens para a nota') }
}
