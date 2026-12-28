/**
 * POST /api/creditos/documento — a seção "Créditos" de uma conta a pagar (dono do produto, 28/12/2026): vincula o DOCUMENTO FISCAL à conta (a
 * série de parcelas inteira) e grava os créditos no livro pelo momento de cada tributo (ICMS, PIS e COFINS na entrada; CBS e IBS na liquidação
 * de cada parcela). Corpo `{ contaId, documento }` (o documento informado à mão, ou o texto do XML, que o servidor relê) ou
 * `{ contaId, estoqueNotaId }` (a nota de material aceita sem financeiro), e o `anexo` opcional (PDF, JPG ou PNG, até 2 MB, conferido pelos
 * bytes). A matriz (regime × destinação × segmento) confere cada crédito; o mesmo documento não entra duas vezes (recusa nomeada, 409).
 * Login e o módulo `cash_flow` (editar) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { registrarDocumento } from '@/lib/creditos/creditos-servidor'
import { hojeEmSaoPaulo } from '@/lib/estoque/estoque-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'
import { validarPedidoDeDocumento } from '@/utils/creditos/validacao-dos-creditos'

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarPedidoDeDocumento(req.body, hojeEmSaoPaulo())
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const r = await registrarDocumento(caller.tenant_id, caller.user_id, v.valor)
        if ('recusa' in r) return res.status(409).json({ error: r.recusa })
        return res.status(200).json(r)
    } catch (e) { return responderErro(res, e, 'gravar o documento e os créditos') }
}
