/**
 * POST /api/estoque/pendencias/resolver — liga a pendência a um item (o código passa a ser do item) e baixa, na data da baixa, a quantidade
 * convertida na unidade do item; unidade que não converte é recusa nomeada. Corpo `{ pendenciaId, itemId }`. Login e o módulo `stock` (editar).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { resolverPendencia } from '@/lib/estoque/estoque-servidor'
import { validarResolucao } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarResolucao(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const r = await resolverPendencia(caller.tenant_id, caller.user_id, v.valor.pendenciaId, v.valor.itemId)
        if ('recusa' in r) return res.status(422).json({ error: r.recusa })
        return res.status(200).json(r)
    } catch (e) { return responderErro(res, e, 'resolver a pendência') }
}
