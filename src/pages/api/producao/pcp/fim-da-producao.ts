/**
 * PUT /api/producao/pcp/fim-da-producao — o FIM DA PRODUÇÃO MANUAL de uma obra (dono do produto, 26/12/2026: "essa data pode ser alterada
 * manualmente"). Corpo `{ vendaId, data }`: a data em AAAA-MM-DD substitui a calculada (e as compras da obra passam a contar dela); `data: null`
 * volta à calculada. Login (`getCallerContext`) e o módulo `orders` (editar, a tela Pedidos) conferidos no servidor; o tenant é o do chamador,
 * nunca do corpo (`validarFimManual` recusa campo a mais); a venda tem de ser obra efetivada do tenant; a data não cai depois da entrega
 * (400 com a recusa nomeada). Grava pelo service_role (`gravarFimManual`). Sem a migração 20261224000002: 409 com o aviso, nada gravado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { FalhaNaLeituraDoPcp } from '@/lib/pcp/pcp-servidor'
import { AVISO_FIM_MANUAL_SEM_ESTRUTURA, gravarFimManual } from '@/lib/pcp/pedidos-de-compra-servidor'
import { validarFimManual } from '@/utils/pcp/datas-do-pcp'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'PUT') { res.setHeader('Allow', 'PUT'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    if (!(await podeEditarModulo(caller as ChamadorAutorizado, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para editar os pedidos.' })
    const v = validarFimManual(req.body)
    if (!v.ok) return res.status(400).json({ error: v.erro })
    try {
        const g = await gravarFimManual(caller.tenant_id, caller.user_id, v.fim)
        if (!g.estrutura) return res.status(409).json({ error: AVISO_FIM_MANUAL_SEM_ESTRUTURA })
        if (g.recusa) return res.status(400).json({ error: g.recusa })
        return res.status(200).json({ vendaId: v.fim.vendaId, fimProducaoManual: v.fim.data })
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoPcp) return res.status(502).json({ error: `Falha ao gravar ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao gravar o fim da produção' })
    }
}
