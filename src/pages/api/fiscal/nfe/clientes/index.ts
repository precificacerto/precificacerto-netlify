/**
 * GET /api/fiscal/nfe/clientes — a EMISSÃO POR CLIENTE (dono do produto, 30/12/2026): os clientes com pedidos (vendas efetivadas), quantos, o
 * vendido, o que já está em notas não descartadas e o que falta faturar (informativo). `?cadastro=1`: os clientes do cadastro (id, nome,
 * documento), para a "Nova NF-e manual" escolher o destinatário. `?venda=<id>`: o cliente da venda (o "Emitir NF-e" da venda abre a emissão
 * já no cliente e no pedido). Módulo `fiscal` (ver). O tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { clienteDaVenda, listarClientesAFaturar, listarClientesDoCadastro } from '@/lib/nfe/nfe-servidor'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'ver' })
    if (!caller) return
    try {
        if (req.query.venda !== undefined) {
            if (!ehUuid(req.query.venda)) return res.status(400).json({ error: 'venda: o id da venda (uuid)' })
            return res.status(200).json(await clienteDaVenda(caller.tenant_id, req.query.venda))
        }
        if (req.query.cadastro === '1') return res.status(200).json({ clientes: await listarClientesDoCadastro(caller.tenant_id) })
        return res.status(200).json(await listarClientesAFaturar(caller.tenant_id))
    } catch (e) { return responderErroDaNfe(res, e, 'listar os clientes') }
}
