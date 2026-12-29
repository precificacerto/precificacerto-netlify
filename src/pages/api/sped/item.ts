/**
 * POST /api/sped/item — o TIPO do item (0200, TIPO_ITEM) e o NCM de um item do estoque `{ itemId, tipo?, ncm? }`, a partir das pendências do
 * SPED. O item tem de ser da empresa do chamador. Módulo `fiscal` (editar).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped } from '@/lib/sped/rota-do-sped'
import { definirItem } from '@/lib/sped/sped-servidor'
import { validarItemFiscal } from '@/utils/sped/validacao-do-sped'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoSped(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarItemFiscal(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const r = await definirItem(caller.tenant_id, caller.user_id, v.valor.itemId, v.valor.tipo, v.valor.ncm)
        if ('recusa' in r) return res.status(422).json({ error: r.recusa })
        return res.status(200).json(r)
    } catch (e) { return responderErroDoSped(res, e, 'gravar o item') }
}
