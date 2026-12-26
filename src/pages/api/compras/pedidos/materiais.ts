/**
 * GET /api/compras/pedidos/materiais?venda=<uuid>&categoria=<CHAVE> — os materiais (componentes, perfis) de UMA obra numa categoria, do cálculo
 * das esquadrias da precificação I.A. (dono do produto, 24/12/2026: "vinculadas aos pedidos, aos componentes, aos perfis daquele cliente").
 * Login e o módulo `pcp` OU o `orders` (ver: a agenda do PCP e o quadro dos Pedidos abrem o mesmo relatório) conferidos no servidor; a venda tem de ser obra efetivada do tenant do chamador (senão 404, sem dizer de quem é).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { FalhaNaLeituraDoPcp, lerCategoriasDoPcp } from '@/lib/pcp/pcp-servidor'
import { lerMateriaisDaObra } from '@/lib/pcp/pedidos-de-compra-servidor'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    // 26/12/2026: o relatório da categoria abre das duas telas — a agenda (PCP) e o quadro (Pedidos); ver uma delas basta
    const chamador = caller as ChamadorAutorizado
    if (!(await podeVerModulo(chamador, MODULES.PCP)) && !(await podeVerModulo(chamador, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para ver os materiais da obra.' })
    const venda = typeof req.query.venda === 'string' ? req.query.venda.trim() : ''
    const categoria = typeof req.query.categoria === 'string' ? req.query.categoria.trim() : ''
    if (!UUID.test(venda)) return res.status(400).json({ error: 'A venda do pedido é inválida.' })
    try {
        const categorias = await lerCategoriasDoPcp(caller.tenant_id)
        if (!categorias.some((c) => c.chave === categoria)) return res.status(400).json({ error: `A categoria "${categoria}" não está no catálogo.` })
        const m = await lerMateriaisDaObra(caller.tenant_id, venda, categoria)
        if (!m) return res.status(404).json({ error: 'Obra não encontrada.' })
        return res.status(200).json(m)
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoPcp) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao ler os materiais da obra' })
    }
}
