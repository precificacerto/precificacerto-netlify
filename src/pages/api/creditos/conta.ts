/**
 * GET /api/creditos/conta?id=<lançamento> — a seção "Créditos" de uma conta a pagar: a situação do documento (sem documento, documento,
 * nota de material, parcela de nota ou nota de compra antiga), o documento, as parcelas e os créditos de cada uma no livro. Login e o módulo
 * `cash_flow` (ver) no servidor; o tenant é o do chamador (a conta de outra empresa responde 404).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { lerSecaoDaConta } from '@/lib/creditos/creditos-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'GET', 'ver')
    if (!caller) return
    const id = req.query.id
    if (typeof id !== 'string' || !UUID.test(id)) return res.status(400).json({ error: 'id: o id do lançamento.' })
    try {
        const s = await lerSecaoDaConta(caller.tenant_id, id)
        if (!s) return res.status(404).json({ error: 'Despesa não encontrada nesta empresa.' })
        return res.status(200).json(s)
    } catch (e) { return responderErro(res, e, 'ler os créditos da conta') }
}
