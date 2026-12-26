/**
 * PUT /api/compras/pedidos/adicional — o ITEM ADICIONAL de um pedido (dono do produto, 26/12/2026: "é interessante para que eu consiga escrever
 * alguma coisa importante que eu sei que aquele pedido tem. E aí a gente consegue mensurar com a data"). Corpo `{ vendaId, descricao,
 * limiteCompra, limiteRecebimento }` (o recebimento vazio = a data de compra). Login, o módulo `pcp` OU o `orders` (editar: o mesmo das ações de
 * comprado e recebido), o tenant do chamador (nunca do corpo; campo a mais é recusado) e a venda obra efetivada do tenant. Um item por pedido:
 * gravar de novo corrige o item. Sem a migração 20261224000002: 409 com o aviso.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { FalhaNaLeituraDoPcp } from '@/lib/pcp/pcp-servidor'
import { gravarAdicional } from '@/lib/pcp/pedidos-de-compra-servidor'
import { validarAdicional } from '@/utils/pcp/datas-do-pcp'
import { AVISO_PEDIDOS_SEM_ESTRUTURA } from '@/utils/pcp/pedidos-de-compra'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'PUT') { res.setHeader('Allow', 'PUT'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const chamador = caller as ChamadorAutorizado
    const [pcp, pedidos] = await Promise.all([podeEditarModulo(chamador, MODULES.PCP), podeEditarModulo(chamador, MODULES.ORDERS)])
    if (!pcp && !pedidos) return res.status(403).json({ error: 'Sem permissão para escrever o item adicional (editar o PCP ou os Pedidos).' })
    const v = validarAdicional(req.body)
    if (!v.ok) return res.status(400).json({ error: v.erro })
    try {
        const g = await gravarAdicional(caller.tenant_id, caller.user_id, v.vendaId, v.item)
        if (!g.estrutura) return res.status(409).json({ error: AVISO_PEDIDOS_SEM_ESTRUTURA })
        if (g.recusa) return res.status(400).json({ error: g.recusa })
        return res.status(200).json({ vendaId: v.vendaId, adicional: v.item })
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoPcp) return res.status(502).json({ error: `Falha ao gravar ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao gravar o item adicional' })
    }
}
