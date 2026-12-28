/**
 * GET /api/producao/pcp — o calendário do PCP (dono do produto, 24/12/2026): as obras (vendas efetivadas com a previsão de entrega do orçamento),
 * as categorias-coluna e os prazos de cada categoria, no tenant do chamador. Login (`getCallerContext`) e o módulo `orders` (ver, desde 26/12/2026: a tela se chama Pedidos) conferidos no
 * servidor: esconder o menu não é proteger. Sem a migração 20261224000001, responde 200 com `estrutura` falso e o aviso nomeado — nunca 500.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeVerModulo, podeEditarModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { FalhaNaLeituraDoPcp } from '@/lib/pcp/pcp-servidor'
import { lerQuadroDoPcp } from '@/lib/pcp/pedidos-de-compra-servidor'
import { hojeEmSaoPaulo } from '@/utils/pcp/datas-do-pcp'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const chamador = caller as ChamadorAutorizado
    if (!(await podeVerModulo(chamador, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para ver os pedidos.' })
    try {
        // o MESMO leitor dos Pedidos (`lerQuadroDoPcp`): o estado de cada célula é o que Pedidos grava
        const [quadro, podeEditar, podeVerPcp] = await Promise.all([
            lerQuadroDoPcp(caller.tenant_id, hojeEmSaoPaulo()), podeEditarModulo(chamador, MODULES.ORDERS), podeVerModulo(chamador, MODULES.PCP),
        ])
        return res.status(200).json({ ...quadro, podeEditar, podeVerPcp })
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoPcp) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao ler o PCP' })
    }
}
