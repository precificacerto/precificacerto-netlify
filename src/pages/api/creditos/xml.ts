/**
 * POST /api/creditos/xml — a LEITURA do XML de um documento de despesa, antes de salvar: a identificação e a sugestão de crédito de cada tributo
 * (NF-e, pelo leitor seguro do estoque). NFS-e, NF3e e NFCom são recusados com o nome e o caminho do anexo. Nada é gravado: ao salvar, o
 * servidor relê o mesmo texto. Corpo `{ xml }` (até 1 MB). Login e o módulo `cash_flow` (editar) no servidor.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { lerDocumentoDoXml } from '@/utils/creditos/documento-do-xml'
import { LIMITE_DO_XML } from '@/utils/creditos/validacao-dos-creditos'

export const config = { api: { bodyParser: { sizeLimit: '2mb' } } }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'POST', 'editar')
    if (!caller) return
    const b = req.body as Record<string, unknown> | null
    if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => k !== 'xml')) return res.status(400).json({ error: 'Corpo: { xml }, e nada mais.' })
    if (typeof b.xml !== 'string' || !b.xml.trim() || b.xml.length > LIMITE_DO_XML) return res.status(400).json({ error: 'xml: o texto do XML, até 1 MB.' })
    const l = lerDocumentoDoXml(b.xml)
    if ('motivo' in l) return res.status(422).json({ error: l.motivo })
    return res.status(200).json({ documento: l.documento })
}
