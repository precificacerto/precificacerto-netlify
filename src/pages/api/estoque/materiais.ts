import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { lerMateriaisDaConta, FalhaNaLeitura } from '@/lib/atendimentos-ia/estoque-da-conta'
import { FalhaNaDerivacao } from '@/lib/atendimentos-ia/tabelas-da-conta'

/** Estoque › Materiais: os itens das tabelas de preço que a conta usa. Só leitura; o tenant é sempre o do chamador. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    try {
        return res.status(200).json(await lerMateriaisDaConta(caller.tenant_id))
    } catch (e) {
        if (e instanceof FalhaNaLeitura || e instanceof FalhaNaDerivacao) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao ler os materiais' })
    }
}
