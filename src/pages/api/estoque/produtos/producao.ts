import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { lerEsquadriasOrcadas, FalhaNaLeitura } from '@/lib/atendimentos-ia/estoque-da-conta'

/** Estoque › Produtos › Produção: as esquadrias dos orçamentos do agente (ainda sem confirmação de venda). Só leitura. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    try {
        return res.status(200).json({ esquadrias: await lerEsquadriasOrcadas(caller.tenant_id) })
    } catch (e) {
        if (e instanceof FalhaNaLeitura) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao ler a produção' })
    }
}
