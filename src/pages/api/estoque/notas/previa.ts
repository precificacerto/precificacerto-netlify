/**
 * POST /api/estoque/notas/previa — a PRÉ-VISUALIZAÇÃO do lote de XMLs (dono do produto, 28/12/2026). Corpo `{ arquivos: [{ nome, texto }] }` (até
 * 50, até 3,8 milhões de caracteres por envio; a tela divide o lote). Nada é gravado: cada nota volta com o status (pronta, itens a ligar,
 * duplicada, inválida), o motivo, o custo por item pela matriz e os avisos (assinatura não verificada, cancelamento não consultado); e o passo da
 * CONDIÇÃO DE PAGAMENTO de cada nota (as duplicatas do XML, o meio, o valor a pagar) com as categorias de despesa do regime.
 * Login e o módulo `stock` (editar) conferidos no servidor; o tenant é o do chamador; campo a mais é recusado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { lerItensDoEstoque, passoDaCondicao, previaDasNotas } from '@/lib/estoque/estoque-servidor'
import { validarImportacao } from '@/utils/estoque/validacao'

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarImportacao(req.body, true)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const [{ previas, fiscal }, itens] = await Promise.all([previaDasNotas(caller.tenant_id, v.valor.arquivos, v.valor.ligacoes), lerItensDoEstoque(caller.tenant_id)])
        return res.status(200).json({ previas, fiscal, itens, passo: passoDaCondicao(previas, fiscal) })
    } catch (e) { return responderErro(res, e, 'ler as notas') }
}
