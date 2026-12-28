/**
 * GET /api/creditos/sem-documento?de=AAAA-MM-DD&ate=AAAA-MM-DD — as despesas do período (pelo vencimento) SEM documento fiscal: nem documento
 * vinculado, nem parcela de nota, nem nota de compra antiga. Cada uma pode receber o documento depois ("Vincular documento") e passa a gerar
 * crédito. Login e o módulo `cash_flow` (ver) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { lerSemDocumento } from '@/lib/creditos/creditos-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'
import { validarPeriodo } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'GET', 'ver')
    if (!caller) return
    const p = validarPeriodo(req.query.de, req.query.ate)
    if ('erro' in p) return res.status(400).json({ error: p.erro })
    try {
        return res.status(200).json({ despesas: await lerSemDocumento(caller.tenant_id, p.valor.de, p.valor.ate) })
    } catch (e) { return responderErro(res, e, 'ler as despesas sem documento') }
}
