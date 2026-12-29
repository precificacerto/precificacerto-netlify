/**
 * POST /api/sped/reabrir — REABRE o último mês fechado `{ competencia, motivo }`, com o registro de quem e quando. Só o administrador da empresa
 * (conferido aqui e na função do banco), além do módulo `fiscal` (editar). Nada é apagado: o fechamento fica no histórico, marcado reaberto.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped, ehAdministrador } from '@/lib/sped/rota-do-sped'
import { reabrirMes } from '@/lib/sped/sped-servidor'
import { validarReabertura } from '@/utils/sped/validacao-do-sped'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoSped(req, res, 'POST', 'editar')
    if (!caller) return
    if (!ehAdministrador(caller)) return res.status(403).json({ error: 'Sem permissão: só o administrador da empresa reabre um mês fechado.' })
    const v = validarReabertura(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const r = await reabrirMes(caller.tenant_id, caller.user_id, v.valor.competencia, v.valor.motivo)
        if ('recusa' in r) return res.status(r.proibido ? 403 : 422).json({ error: r.recusa })
        return res.status(200).json(r)
    } catch (e) { return responderErroDoSped(res, e, 'reabrir o mês') }
}
