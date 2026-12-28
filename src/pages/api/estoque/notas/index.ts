/**
 * GET /api/estoque/notas?de=AAAA-MM-DD&ate=AAAA-MM-DD — as NOTAS que entraram no período, com o aceite (contas a pagar ou sem financeiro) e,
 * para quem vê o Fluxo de Caixa, as parcelas geradas com o status (em aberto, paga, excluída no Financeiro). A identificação da nota e do
 * fornecedor é a gravada na nota. Também as categorias de despesa do regime (o passo da condição de pagamento da entrada manual).
 * Login e o módulo `stock` (ver) no servidor; as parcelas só com `cash_flow` (ver); o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { podeVerFinanceiro, portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { lerContextoFiscal, lerNotasComFinanceiro } from '@/lib/estoque/estoque-servidor'
import { categoriaPadrao, categoriasDoRegime } from '@/utils/estoque/condicao-de-pagamento'
import { validarPeriodo } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'GET', 'ver')
    if (!caller) return
    const p = validarPeriodo(req.query.de, req.query.ate)
    if ('erro' in p) return res.status(400).json({ error: p.erro })
    try {
        const verFinanceiro = await podeVerFinanceiro(caller)
        const [notas, { fiscal }] = await Promise.all([lerNotasComFinanceiro(caller.tenant_id, p.valor.de, p.valor.ate, verFinanceiro), lerContextoFiscal(caller.tenant_id)])
        return res.status(200).json({ notas, podeVerFinanceiro: verFinanceiro, categorias: categoriasDoRegime(fiscal.regime), categoriaPadrao: categoriaPadrao(fiscal.regime) })
    } catch (e) { return responderErro(res, e, 'ler as notas') }
}
