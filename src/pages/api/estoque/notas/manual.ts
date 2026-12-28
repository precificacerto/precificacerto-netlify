/**
 * POST /api/estoque/notas/manual — a ENTRADA MANUAL, sem XML (dono do produto, 28/12/2026: "para nota em papel ou acerto: um formulário com
 * fornecedor, número da nota, data e itens (item, quantidade, valor e impostos), que cria o lote igual. Marque a origem 'manual' no
 * movimento."). O custo sai da mesma matriz da nota XML. A manual ganha o mesmo ACEITE da XML (28/12/2026): o total da nota e a condição de
 * pagamento (as parcelas, ou "sem financeiro" com o motivo), gravados na mesma transação do lote. Login, o módulo `stock` (editar) e, quando
 * lança contas a pagar, o `cash_flow` (editar), no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, portaDoFinanceiro, responderErro } from '@/lib/estoque/rota-do-estoque'
import { hojeEmSaoPaulo, registrarNotaManual } from '@/lib/estoque/estoque-servidor'
import { validarNotaManual } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarNotaManual(req.body, hojeEmSaoPaulo())
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    if (!(await portaDoFinanceiro(res, caller, v.valor.condicao.modo === 'CONTAS_A_PAGAR'))) return
    try {
        const r = await registrarNotaManual(caller.tenant_id, caller.user_id, v.valor)
        if ('recusa' in r) return res.status(422).json({ error: r.recusa, previa: r.previa ?? null })
        return res.status(200).json(r)
    } catch (e) { return responderErro(res, e, 'gravar a nota manual') }
}
