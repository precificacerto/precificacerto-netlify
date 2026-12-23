/**
 * POST /api/orcamentos/precificacoes-ia/produto — `{ orcamentoId }`: a precificação I.A. escolhida no Novo Orçamento vira (ou é atualizada como) o
 * produto `IA-<número>` na tabela do vendedor, pelo gravador único do servidor (dono do produto, 23/12/2026: "fez um levantamento, precificou, e já tem
 * que estar disponível lá dentro dos orçamentos [...] Não precisa de nenhuma liberação").
 *
 * Responde `{ produto: { id, code, sale_price, commission_table_id } }`, ou a recusa nomeada: 404 a que não existe nesta empresa, 403 a de outro
 * vendedor (o vendedor que não é administrador só leva as dele), 422 a que o gravador recusa (o preço não se forma, sem tabela, código repetido).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import {
    chamadorDasPrecificacoes, FRASE_PRECIFICACAO_DE_OUTRO_VENDEDOR, FRASE_PRECIFICACAO_NAO_ENCONTRADA,
} from '@/lib/atendimentos-ia/precificacoes-para-o-orcamento-servidor'
import { gravarProdutosDasPrecificacoes } from '@/lib/atendimentos-ia/produto-do-orcamento-servidor'

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const config = { maxDuration: 60 }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const id = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>).orcamentoId : undefined
    if (typeof id !== 'string' || !UUID.test(id)) return res.status(400).json({ error: 'Informe a precificação (orcamentoId).' })
    try {
        const [r] = await gravarProdutosDasPrecificacoes(caller.tenant_id, await chamadorDasPrecificacoes(caller), [id])
        if ('produto' in r) return res.status(200).json({ produto: r.produto })
        const status = r.recusa === FRASE_PRECIFICACAO_NAO_ENCONTRADA ? 404 : r.recusa === FRASE_PRECIFICACAO_DE_OUTRO_VENDEDOR ? 403 : 422
        return res.status(status).json({ error: r.recusa })
    } catch (e) {
        console.error('[precificacoes-ia produto]', e instanceof Error ? e.message : e)
        return res.status(502).json({ error: 'Falha ao gravar o produto da precificação.' })
    }
}
