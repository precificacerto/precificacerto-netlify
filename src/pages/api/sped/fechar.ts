/**
 * POST /api/sped/fechar — FECHA o mês do estoque `{ competencia: 'AAAA-MM' }`: congela o saldo de cada item no último dia (a base do K200 e do
 * H010) e, a partir daí, nenhum lançamento com data naquele mês ou antes dele entra. Só mês já terminado. Módulo `fiscal` (editar).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped } from '@/lib/sped/rota-do-sped'
import { fecharMes } from '@/lib/sped/sped-servidor'
import { validarFechamento } from '@/utils/sped/validacao-do-sped'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoSped(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarFechamento(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const r = await fecharMes(caller.tenant_id, caller.user_id, v.valor.competencia)
        if ('recusa' in r) return res.status(422).json({ error: r.recusa })
        return res.status(200).json(r)
    } catch (e) { return responderErroDoSped(res, e, 'fechar o mês') }
}
