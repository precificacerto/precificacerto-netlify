/**
 * /api/fiscal/nfe/rascunhos — GET: os rascunhos da empresa (sem os descartados), com a situação, o total, o destinatário e quantas pendências;
 * `?venda=<uuid>` só os daquela venda. POST `{ saleId }`: cria uma NOVA nota da venda com TODOS os itens e as quantidades cheias (a confecção
 * ajusta; uma venda pode gerar várias, e o saldo a faturar é só aviso). Módulo `fiscal`: ver para listar, editar para criar. A nota não move o estoque (#649).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { criarRascunho, listarRascunhos } from '@/lib/nfe/nfe-servidor'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'ver', POST: 'editar' })
    if (!caller) return
    try {
        if (req.method === 'GET') {
            const venda = req.query.venda
            if (venda !== undefined && !ehUuid(venda)) return res.status(400).json({ error: 'venda: o id da venda (uuid)' })
            return res.status(200).json({ rascunhos: await listarRascunhos(caller.tenant_id, typeof venda === 'string' ? venda : null) })
        }
        const saleId = (req.body as { saleId?: unknown } | null)?.saleId
        if (!ehUuid(saleId)) return res.status(400).json({ error: 'saleId: o id da venda (uuid)' })
        return res.status(200).json(await criarRascunho(caller.tenant_id, caller.user_id, saleId))
    } catch (e) { return responderErroDaNfe(res, e, req.method === 'GET' ? 'listar os rascunhos' : 'criar o rascunho') }
}
