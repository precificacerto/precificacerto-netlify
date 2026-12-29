/**
 * POST /api/sped/configuracao — a configuração do arquivo EFD (perfil, leiaute do Bloco K, atividade, município, contador, inventário, conta do
 * estoque) e a inscrição estadual (a mesma de tenant_settings). Campo vazio grava nulo; campo a mais é recusado. Módulo `fiscal` (editar).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped } from '@/lib/sped/rota-do-sped'
import { salvarConfiguracao, lerConfiguracao } from '@/lib/sped/sped-servidor'
import { validarConfiguracao } from '@/utils/sped/validacao-do-sped'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoSped(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarConfiguracao(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        await salvarConfiguracao(caller.tenant_id, caller.user_id, v.valor.colunas, v.valor.inscricaoEstadual)
        return res.status(200).json({ configuracao: await lerConfiguracao(caller.tenant_id) })
    } catch (e) { return responderErroDoSped(res, e, 'gravar a configuração') }
}
