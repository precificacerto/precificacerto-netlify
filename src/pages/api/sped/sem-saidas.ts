/**
 * POST /api/sped/sem-saidas — `{ competencia, declarar }`: declara "Não houve saídas neste mês" (quem e quando ficam gravados) ou a desfaz
 * (`declarar: false`; nada é apagado). O mês com NF-e de saída importada não se declara. Módulo `fiscal` (editar); o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped } from '@/lib/sped/rota-do-sped'
import { declararSemSaidas } from '@/lib/sped/sped-servidor'
import { validarDeclaracaoSemSaidas } from '@/utils/sped/validacao-do-sped'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoSped(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarDeclaracaoSemSaidas(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const r = await declararSemSaidas(caller.tenant_id, caller.user_id, v.valor.competencia, v.valor.declarar)
        if ('recusa' in r) return res.status(422).json({ error: r.recusa })
        return res.status(200).json({ ok: true })
    } catch (e) { return responderErroDoSped(res, e, 'gravar a declaração') }
}
