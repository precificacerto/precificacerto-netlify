/**
 * POST /api/fiscal/nfe/itens-reprecificados `{ saleId }` — grava os ITENS REPRECIFICADOS da venda efetivada (o 2º degrau da cascata do desconto;
 * fato histórico: a segunda chamada devolve os gravados sem mudar nada). Chamada pela efetivação da venda (Comercial › Vendas e Orçamentos),
 * logo depois de os itens da venda serem gravados com o desconto repartido. Quem efetiva a venda pode gravar: editar Vendas, Orçamentos ou o
 * Fiscal (conferido aqui). O tenant é o do chamador; a venda de outra empresa é 404. Sem a migração 20261231000500: 409 com o aviso.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { gravarReprecificacao } from '@/lib/nfe/itens-reprecificados-servidor'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export const RECUSA_SEM_EFETIVAR = 'Gravar os itens reprecificados exige editar Vendas, Orçamentos ou o Fiscal.'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const c = caller as ChamadorAutorizado
    const pode = (await podeEditarModulo(c, MODULES.SALES)) || (await podeEditarModulo(c, MODULES.BUDGETS)) || (await podeEditarModulo(c, MODULES.FISCAL))
    if (!pode) return res.status(403).json({ error: RECUSA_SEM_EFETIVAR })
    const saleId = (req.body as { saleId?: unknown } | null)?.saleId
    if (!ehUuid(saleId)) return res.status(400).json({ error: 'saleId: o id da venda (uuid)' })
    try {
        const r = await gravarReprecificacao(caller.tenant_id, caller.user_id, saleId)
        return res.status(200).json({ jaGravado: r.jaGravado, itens: r.itens.length, avisos: r.avisos })
    } catch (e) { return responderErroDaNfe(res, e, 'gravar os itens reprecificados') }
}
