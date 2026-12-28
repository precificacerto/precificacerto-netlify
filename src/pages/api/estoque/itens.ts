/**
 * GET /api/estoque/itens — os itens do estoque da empresa (para ligar, ajustar e lançar). POST — cria um item (descrição, NCM, CEST, EAN, unidade
 * de estoque e, opcional, o código da tabela de preço que liga a baixa da produção). Login e o módulo `stock` (ver / editar); o tenant é o do
 * chamador; campo a mais é recusado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { criarItem, lerItensDoEstoque } from '@/lib/estoque/estoque-servidor'
import { validarItemNovo } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, req.method === 'POST' ? 'POST' : 'GET', req.method === 'POST' ? 'editar' : 'ver')
    if (!caller) return
    try {
        if (req.method === 'GET') return res.status(200).json({ itens: await lerItensDoEstoque(caller.tenant_id) })
        const v = validarItemNovo(req.body, 'item')
        if ('erro' in v) return res.status(400).json({ error: v.erro })
        const r = await criarItem(caller.tenant_id, caller.user_id, v.valor)
        if ('recusa' in r) return res.status(409).json({ error: r.recusa })
        return res.status(200).json(r)
    } catch (e) { return responderErro(res, e, 'ler ou gravar os itens') }
}
