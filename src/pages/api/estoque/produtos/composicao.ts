import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { lerComposicaoDaTipologia, FalhaNaLeitura } from '@/lib/atendimentos-ia/estoque-da-conta'

/** Estoque › Produtos: o que uma tipologia carrega (perfis, insumos, vidros), do motor do cálculo da família. Só leitura. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const motorId = typeof req.query.motor === 'string' ? req.query.motor : ''
    const tipologia = typeof req.query.tipologia === 'string' ? req.query.tipologia : ''
    if (!/^[0-9a-f-]{36}$/i.test(motorId) || tipologia.trim() === '') return res.status(400).json({ error: 'Informe o motor e a tipologia' })
    try {
        const c = await lerComposicaoDaTipologia(caller.tenant_id, motorId, tipologia)
        if (!c) return res.status(404).json({ error: 'Tipologia não encontrada nos motores da conta' })
        return res.status(200).json(c)
    } catch (e) {
        if (e instanceof FalhaNaLeitura) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao ler a composição' })
    }
}
