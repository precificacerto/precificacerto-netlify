/**
 * PUT /api/producao/pcp/finalizar-producao — FINALIZA (ou REABRE) a produção de uma obra (dono do produto, 27/12/2026: "um botão de finalizar
 * produção [...] quando finaliza aqui no quadro [...] ele vai lá para os finalizados"). Corpo `{ vendaId, finalizada }`: `true` grava o instante e
 * quem finalizou; `false` (Reabrir) grava nulo e o pedido volta ao quadro. Login (`getCallerContext`) e o módulo `orders` (editar, a tela Pedidos)
 * conferidos no servidor; o tenant é o do chamador, nunca do corpo (`validarFinalizacao` recusa campo a mais); a venda tem de ser obra efetivada
 * do tenant. `data` (opcional, 28/12/2026): o dia da baixa do estoque — hoje, ou um dia passado; no futuro, 400. Grava pelo service_role
 * (`gravarFinalizacao`: a obra e a BAIXA do estoque na mesma transação; reabrir estorna). Sem a migração 20261224000002: 409; sem a do estoque
 * (20261228000001), finaliza sem baixa e devolve o aviso.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { FalhaNaLeituraDoPcp } from '@/lib/pcp/pcp-servidor'
import { AVISO_FIM_MANUAL_SEM_ESTRUTURA, gravarFinalizacao } from '@/lib/pcp/pedidos-de-compra-servidor'
import { validarFinalizacao } from '@/utils/pcp/pedidos-de-compra'
import { FalhaNoEstoque, hojeEmSaoPaulo } from '@/lib/estoque/estoque-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'PUT') { res.setHeader('Allow', 'PUT'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    if (!(await podeEditarModulo(caller as ChamadorAutorizado, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para editar os pedidos.' })
    const agora = new Date()
    const v = validarFinalizacao(req.body, hojeEmSaoPaulo(agora))
    if (!v.ok) return res.status(400).json({ error: v.erro })
    try {
        const g = await gravarFinalizacao(caller.tenant_id, caller.user_id, v.vendaId, v.finalizada, agora, v.data)
        if (!g.estrutura) return res.status(409).json({ error: AVISO_FIM_MANUAL_SEM_ESTRUTURA })
        if (g.recusa) return res.status(400).json({ error: g.recusa })
        return res.status(200).json({ vendaId: v.vendaId, producaoFinalizadaEm: 'em' in g ? g.em : null, baixa: 'baixa' in g ? g.baixa ?? null : null, avisoDoEstoque: 'avisoDoEstoque' in g ? g.avisoDoEstoque ?? null : null })
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoPcp || e instanceof FalhaNoEstoque) return res.status(502).json({ error: `Falha ao gravar ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao gravar a finalização da produção' })
    }
}
