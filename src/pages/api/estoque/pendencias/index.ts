/**
 * GET /api/estoque/pendencias — os materiais das baixas que ficaram sem item ligado (ou sem unidade que converta), para ligar depois. Login e o
 * módulo `stock` (ver); o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { lerPendencias } from '@/lib/estoque/estoque-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'GET', 'ver')
    if (!caller) return
    try {
        return res.status(200).json({ pendencias: await lerPendencias(caller.tenant_id) })
    } catch (e) { return responderErro(res, e, 'ler as pendências') }
}
