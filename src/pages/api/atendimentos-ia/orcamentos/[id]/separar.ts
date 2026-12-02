/**
 * POST /api/atendimentos-ia/orcamentos/[id]/separar — SEPARAR UM ITEM num orçamento próprio, por BARRA INTEIRA (pedido 0106). Corpo: `{ item_id }`.
 * 201 `{ novo: { id, numero_exibido }, calculos: { original, novo }, frase }`. Nada é apagado: no original o item fica removido, com a referência.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chamadorDoOrcamentista, MODULO_DO_ORCAMENTISTA } from '@/lib/atendimentos-ia/orcamentista-da-empresa'
import { ErroNaoEncontrado, ErroSemMigracao, lerOrcamento } from '@/lib/atendimentos-ia/orcamentos-ia'
import { responderErroDoOrcamento } from '@/lib/atendimentos-ia/orcamentos-ia-rota'
import { FRASE_SEM_MIGRACAO_DA_SEPARACAO, fraseDaSeparacao, separarItem } from '@/lib/atendimentos-ia/separar-item-do-orcamento'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const FRASE_DO_ITEM_INVALIDO = 'Diga qual item separar (item_id).'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    const caller = await chamadorDoOrcamentista(req, res, 'editar', MODULO_DO_ORCAMENTISTA)
    if (!caller) return
    const id = typeof req.query.id === 'string' ? req.query.id : ''
    const itemId = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>).item_id : undefined
    try {
        if (!UUID.test(id)) throw new ErroNaoEncontrado()
        if (typeof itemId !== 'string' || !UUID.test(itemId)) return res.status(400).json({ error: FRASE_DO_ITEM_INVALIDO })
        const antes = await lerOrcamento(caller.tenant_id, id)
        const item = antes.itens.find((i) => i.id === itemId)
        const r = await separarItem(caller.tenant_id, caller.user_id, id, itemId)
        return res.status(201).json({ ...r, frase: fraseDaSeparacao(r, { ordem: item?.ordem ?? 0, tipologia: item?.tipologia ?? null }, antes.numero_exibido) })
    } catch (e) {
        if (e instanceof ErroSemMigracao) return res.status(503).json({ error: FRASE_SEM_MIGRACAO_DA_SEPARACAO, sem_migracao: true })
        return responderErroDoOrcamento(res, e, 'separar')
    }
}
