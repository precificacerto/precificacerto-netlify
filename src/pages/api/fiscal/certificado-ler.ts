import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { lerCertificadoA1, FalhaNaLeituraDoCertificado } from '@/lib/fiscal/ler-certificado'

/**
 * Configurações › Notas fiscais — lê o certificado A1 enviado no onboarding (04/12/2026).
 * POST { arquivoBase64, senha } → { cnpj, razaoSocial, validoDe, validoAte, emissor }.
 * Só lê: nada é gravado, a senha não é guardada nem registrada. O envio ao provedor de emissão é um passo seguinte.
 */
export const config = { api: { bodyParser: { sizeLimit: '256kb' } } }

const TAMANHO_MAXIMO = 64 * 1024 // um .pfx A1 tem poucos KB

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return

    const { arquivoBase64, senha } = (req.body ?? {}) as { arquivoBase64?: unknown; senha?: unknown }
    if (typeof arquivoBase64 !== 'string' || !arquivoBase64) return res.status(400).json({ error: 'Envie o arquivo do certificado (.pfx).' })
    if (typeof senha !== 'string' || !senha) return res.status(400).json({ error: 'Informe a senha do certificado.' })

    const arquivo = Buffer.from(arquivoBase64, 'base64')
    if (arquivo.length === 0 || arquivo.length > TAMANHO_MAXIMO) return res.status(400).json({ error: 'Arquivo de certificado inválido.' })

    try {
        return res.status(200).json(lerCertificadoA1(arquivo, senha))
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoCertificado) return res.status(422).json({ error: e.message, motivo: e.motivo })
        return res.status(500).json({ error: 'Falha ao ler o certificado.' })
    }
}
