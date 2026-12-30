/**
 * /api/fiscal/consulta/cep?cep=00000000 — o endereço e o código IBGE do município pelo CEP (ViaCEP), para a ficha do cliente, o cadastro
 * rápido do orçamento e a empresa emitente. Qualquer usuário com sessão e empresa; limite por usuário, timeout e cache no servidor
 * (`consulta-publica-servidor.ts`). Só o CEP vai ao provedor. Falha do provedor → 502 com a frase, e a tela segue com o preenchimento manual.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { buscarCep, dentroDoLimite } from '@/lib/fiscal/consulta-publica-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    if (!caller.tenant_id) return res.status(403).json({ error: 'Sem empresa na sessão.' })
    const cep = typeof req.query.cep === 'string' ? req.query.cep.replace(/\D/g, '') : ''
    if (cep.length !== 8) return res.status(400).json({ error: 'cep: 8 dígitos' })
    if (!dentroDoLimite(caller.user_id)) return res.status(429).json({ error: 'Muitas buscas em um minuto: aguarde ou preencha à mão.' })
    const r = await buscarCep(cep)
    if ('achado' in r) return res.status(200).json({ endereco: r.achado })
    if ('naoEncontrado' in r) return res.status(404).json({ error: `O CEP ${cep.slice(0, 5)}-${cep.slice(5)} não foi encontrado: confira ou preencha à mão.` })
    return res.status(502).json({ error: r.falha })
}
