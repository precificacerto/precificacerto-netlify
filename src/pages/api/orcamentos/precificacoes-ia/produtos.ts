/**
 * POST /api/orcamentos/precificacoes-ia/produtos — `{ orcamentoIds: [...] }` (até 50): o LOTE do Novo Orçamento (dono do produto, 23/12/2026: "dentro
 * dessa tabela deve estar todos os produtos precificados [...] A tabela é só uma"). Ao abrir a lista de precificações, a página manda as que estão sem
 * produto ou com produto desatualizado, e o gravador único grava todas — idempotente: o produto é achado pelo código `IA-<número>` na empresa.
 *
 * Responde 200 `{ resultados: [{ orcamentoId, produto } | { orcamentoId, recusa }] }`, um por orçamento pedido (a recusa nomeada é a do gravador, ou
 * "não encontrada" / "de outro vendedor"). 400 para o corpo que não é uma lista de ids, ou passa do limite.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { chamadorDasPrecificacoes } from '@/lib/atendimentos-ia/precificacoes-para-o-orcamento-servidor'
import { gravarProdutosDasPrecificacoes, LIMITE_DO_LOTE } from '@/lib/atendimentos-ia/produto-do-orcamento-servidor'
import { tabelaDoCorpo, UUID } from './produto'

export const config = { maxDuration: 90 }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const ids = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>).orcamentoIds : undefined
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every((i) => typeof i === 'string' && UUID.test(i))) {
        return res.status(400).json({ error: 'Informe as precificações (orcamentoIds).' })
    }
    if (ids.length > LIMITE_DO_LOTE) return res.status(400).json({ error: `No máximo ${LIMITE_DO_LOTE} precificações por vez.` })
    const tabelaReserva = tabelaDoCorpo(req.body as Record<string, unknown>)
    if (tabelaReserva === false) return res.status(400).json({ error: 'A tabela do vendedor (tabelaId) não é um id.' })
    try {
        return res.status(200).json({ resultados: await gravarProdutosDasPrecificacoes(caller.tenant_id, await chamadorDasPrecificacoes(caller), ids as string[], new Date(), { tabelaReserva }) })
    } catch (e) {
        console.error('[precificacoes-ia produtos]', e instanceof Error ? e.message : e)
        return res.status(502).json({ error: 'Falha ao gravar os produtos das precificações.' })
    }
}
