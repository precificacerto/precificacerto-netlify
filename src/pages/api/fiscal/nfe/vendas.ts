/**
 * GET /api/fiscal/nfe/vendas — as vendas efetivadas (COMPLETED) da empresa, das mais recentes, para o "Nova NF-e" escolher de qual venda a
 * nota sai (os itens e os impostos vêm dela). Módulo `fiscal` (editar: é o passo de criar).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { listarVendasParaNota } from '@/lib/nfe/nfe-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'editar' })
    if (!caller) return
    try { return res.status(200).json({ vendas: await listarVendasParaNota(caller.tenant_id) }) } catch (e) { return responderErroDaNfe(res, e, 'listar as vendas') }
}
