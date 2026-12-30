/**
 * /api/fiscal/consulta/cnpj?cnpj=00000000000000 — a razão social, o nome fantasia, o endereço e o CNAE pelo CNPJ (BrasilAPI, dado público
 * da Receita). Sem o código IBGE na resposta, completa pelo CEP (ViaCEP). A IE não é dado da Receita: não vem. O CNPJ é conferido pelo
 * dígito antes de sair. Qualquer usuário com sessão e empresa; limite, timeout e cache no servidor. Só o CNPJ (e o CEP) vão ao provedor.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { buscarCep, buscarCnpj, dentroDoLimite } from '@/lib/fiscal/consulta-publica-servidor'
import { cnpjValido } from '@/utils/sped/documentos'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    if (!caller.tenant_id) return res.status(403).json({ error: 'Sem empresa na sessão.' })
    const cnpj = typeof req.query.cnpj === 'string' ? req.query.cnpj.replace(/\D/g, '') : ''
    if (!cnpjValido(cnpj)) return res.status(400).json({ error: 'cnpj: 14 dígitos que conferem pelos verificadores' })
    if (!dentroDoLimite(caller.user_id)) return res.status(429).json({ error: 'Muitas buscas em um minuto: aguarde ou preencha à mão.' })
    const r = await buscarCnpj(cnpj)
    if ('naoEncontrado' in r) return res.status(404).json({ error: 'O CNPJ não foi encontrado na base pública: confira ou preencha à mão.' })
    if ('falha' in r) return res.status(502).json({ error: r.falha })
    const empresa = { ...r.achado }
    let aviso: string | null = null
    if (!empresa.codigoMunicipio && empresa.cep) {
        const c = await buscarCep(empresa.cep.replace(/\D/g, ''))
        if ('achado' in c && c.achado.codigoMunicipio && (!empresa.uf || c.achado.uf === empresa.uf)) empresa.codigoMunicipio = c.achado.codigoMunicipio
        else aviso = 'O código IBGE do município não veio: busque pelo CEP ou preencha à mão.'
    }
    return res.status(200).json({ empresa, aviso })
}
