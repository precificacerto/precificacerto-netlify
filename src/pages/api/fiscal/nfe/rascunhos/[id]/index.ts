/**
 * /api/fiscal/nfe/rascunhos/[id] — GET: o rascunho montado (seções, pendências nomeadas, XML quando não há pendência). PUT `{ escolhas }`,
 * `{ reler: true }` (relê emitente, destinatário, produto e venda) ou `{ descartar: true }` (descartar não apaga). Módulo `fiscal`.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { atualizarRascunho, lerRascunho } from '@/lib/nfe/nfe-servidor'
import { ehUuid, validarMudanca } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'ver', PUT: 'editar' })
    if (!caller) return
    const id = req.query.id
    if (!ehUuid(id)) return res.status(400).json({ error: 'id: uuid' })
    try {
        if (req.method === 'GET') return res.status(200).json(await lerRascunho(caller.tenant_id, id))
        const m = validarMudanca(req.body)
        if ('erro' in m) return res.status(400).json({ error: m.erro })
        return res.status(200).json(await atualizarRascunho(caller.tenant_id, caller.user_id, id, m.valor))
    } catch (e) { return responderErroDaNfe(res, e, req.method === 'GET' ? 'ler o rascunho' : 'salvar o rascunho') }
}
