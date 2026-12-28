/**
 * POST /api/estoque/ajuste — o AJUSTE DE INVENTÁRIO, com motivo (dono do produto, 28/12/2026). Corpo `{ itemId, data, tipo, quantidade,
 * custoUnitario, motivo }`: a entrada exige o custo (o lote nasce com ele); a saída não recebe custo (sai dos lotes, PEPS). Login e o módulo
 * `stock` (editar) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { ajustar, hojeEmSaoPaulo } from '@/lib/estoque/estoque-servidor'
import { validarAjuste } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarAjuste(req.body, hojeEmSaoPaulo())
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const r = await ajustar(caller.tenant_id, caller.user_id, v.valor)
        if ('recusa' in r) return res.status(422).json({ error: r.recusa })
        return res.status(200).json(r)
    } catch (e) { return responderErro(res, e, 'gravar o ajuste') }
}
