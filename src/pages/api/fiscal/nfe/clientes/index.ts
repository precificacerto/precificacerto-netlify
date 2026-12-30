/**
 * GET /api/fiscal/nfe/clientes — a EMISSÃO POR CLIENTE (dono do produto, 30/12/2026): os clientes com pedidos (vendas efetivadas), quantos, o
 * vendido, o que já está em notas não descartadas e o que falta faturar (informativo). `?cadastro=1`: os clientes do cadastro (id, nome,
 * documento), para a "Nova NF-e manual" escolher o destinatário. Módulo `fiscal` (ver). O tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { listarClientesAFaturar, listarClientesDoCadastro } from '@/lib/nfe/nfe-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'ver' })
    if (!caller) return
    try {
        if (req.query.cadastro === '1') return res.status(200).json({ clientes: await listarClientesDoCadastro(caller.tenant_id) })
        return res.status(200).json(await listarClientesAFaturar(caller.tenant_id))
    } catch (e) { return responderErroDaNfe(res, e, 'listar os clientes') }
}
