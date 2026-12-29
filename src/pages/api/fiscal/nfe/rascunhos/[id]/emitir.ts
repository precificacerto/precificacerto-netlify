/**
 * POST /api/fiscal/nfe/rascunhos/[id]/emitir — entrega o XML do rascunho PRONTO ao emissor da empresa. Hoje nenhuma empresa tem a API de
 * emissão contratada: o emissor "não configurado" recusa com a frase nomeada (409) e nada é enviado. Rascunho com pendência: 422 com o motivo.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { emitirRascunho } from '@/lib/nfe/nfe-servidor'
import { RECUSA_EMISSOR_NAO_CONFIGURADO } from '@/utils/nfe/emissor'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { POST: 'editar' })
    if (!caller) return
    const id = req.query.id
    if (!ehUuid(id)) return res.status(400).json({ error: 'id: uuid' })
    try {
        const r = await emitirRascunho(caller.tenant_id, id)
        if ('recusa' in r) return res.status(r.recusa === RECUSA_EMISSOR_NAO_CONFIGURADO ? 409 : 422).json({ error: r.recusa })
        return res.status(200).json(r.resultado)
    } catch (e) { return responderErroDaNfe(res, e, 'emitir') }
}
