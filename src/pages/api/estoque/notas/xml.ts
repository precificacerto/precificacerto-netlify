/**
 * /api/estoque/notas/xml — o ARQUIVO XML da nota (a guarda de 5 anos do destinatário, dono do produto, 29/12/2026; migração 20261229000002).
 *  - GET `?nota=<id>`: o "Baixar XML". Devolve o arquivo guardado, como foi recebido (o sha256 dos bytes é o gravado no aceite), em anexo.
 *    Login e o módulo `stock` (ver) no servidor; a nota é procurada no tenant do chamador: a de outra empresa é "não encontrado", igual à que não tem.
 *  - POST `{ notaId, xml }`: o "Anexar XML" da nota importada antes da guarda (só com o hash). O arquivo só entra se o sha256 e a chave forem os
 *    da nota; nada além do arquivo e dos totais destacados que estavam nulos muda. Login e o módulo `stock` (editar); campo a mais é recusado.
 * Nenhuma rota apaga: a guarda é imutável.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { enviarArquivoXml, portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { anexarXml, lerArquivoXml } from '@/lib/estoque/estoque-servidor'
import { LIMITE_DO_XML } from '@/utils/creditos/validacao-dos-creditos'

export const config = { api: { bodyParser: { sizeLimit: '2mb' } } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const metodo = req.method === 'POST' ? 'POST' : 'GET'
    const caller = await portaDoEstoque(req, res, metodo, metodo === 'GET' ? 'ver' : 'editar')
    if (!caller) return
    try {
        if (metodo === 'GET') {
            const id = typeof req.query.nota === 'string' ? req.query.nota : ''
            if (!UUID.test(id)) return res.status(400).json({ error: 'nota: o id da nota.' })
            const a = await lerArquivoXml(caller.tenant_id, { estoqueNotaId: id })
            if (!a) return res.status(404).json({ error: 'Esta nota não tem o arquivo XML guardado.' })
            return enviarArquivoXml(res, a)
        }
        const b = req.body as Record<string, unknown> | null
        if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => k !== 'notaId' && k !== 'xml')) return res.status(400).json({ error: 'Corpo: { notaId, xml }, e nada mais.' })
        if (typeof b.notaId !== 'string' || !UUID.test(b.notaId)) return res.status(400).json({ error: 'notaId: o id da nota.' })
        if (typeof b.xml !== 'string' || !b.xml.trim() || b.xml.length > LIMITE_DO_XML) return res.status(400).json({ error: 'xml: o texto do XML, até 1 MB.' })
        const r = await anexarXml(caller.tenant_id, caller.user_id, b.notaId, b.xml)
        if ('recusa' in r) return res.status(409).json({ error: r.recusa })
        return res.status(200).json(r)
    } catch (e) { return responderErro(res, e, metodo === 'GET' ? 'ler o arquivo XML' : 'anexar o arquivo XML') }
}
