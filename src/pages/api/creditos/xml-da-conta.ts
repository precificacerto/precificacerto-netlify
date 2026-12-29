/**
 * GET /api/creditos/xml-da-conta?id=<conta> — o "Baixar XML" da seção Créditos de uma conta a pagar: o arquivo XML guardado do documento da
 * conta (o "Enviar XML", documento_fiscal) ou da nota de material de que ela é parcela (migração 20261229000002). Login e o módulo `cash_flow`
 * (ver) no servidor; a conta é procurada no tenant do chamador: a de outra empresa é "não encontrado", igual à que não tem arquivo.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { lerXmlDaConta } from '@/lib/creditos/creditos-servidor'
import { enviarArquivoXml, responderErro } from '@/lib/estoque/rota-do-estoque'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'GET', 'ver')
    if (!caller) return
    const id = typeof req.query.id === 'string' ? req.query.id : ''
    if (!UUID.test(id)) return res.status(400).json({ error: 'id: o id do lançamento.' })
    try {
        const a = await lerXmlDaConta(caller.tenant_id, id)
        if (!a) return res.status(404).json({ error: 'O documento desta conta não tem o arquivo XML guardado.' })
        return enviarArquivoXml(res, a)
    } catch (e) { return responderErro(res, e, 'ler o arquivo XML') }
}
