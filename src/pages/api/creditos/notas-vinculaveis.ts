/**
 * GET /api/creditos/notas-vinculaveis — as notas de material aceitas "sem financeiro" (o pagamento já estava no caixa) e ainda sem despesa
 * vinculada: as que podem ser o documento de uma conta a pagar. As que geraram contas a pagar no aceite não entram (já têm as parcelas).
 * Login e o módulo `cash_flow` (ver) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { lerNotasVinculaveis } from '@/lib/creditos/creditos-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'GET', 'ver')
    if (!caller) return
    try {
        return res.status(200).json({ notas: await lerNotasVinculaveis(caller.tenant_id) })
    } catch (e) { return responderErro(res, e, 'ler as notas de material') }
}
