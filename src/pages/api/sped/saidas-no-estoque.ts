/**
 * /api/sped/saidas-no-estoque — RETIRADA (dono do produto, 31/12/2026, que substitui o desenho do #648): "Nota não faz abatimento nenhum do
 * estoque." A classificação dos itens das NF-e de saída e a baixa PEPS pela nota deixaram de existir; o estoque só baixa na finalização da
 * produção em Pedidos. A rota continua respondendo, para que uma tela antiga aberta receba a frase nomeada em vez de um 404 mudo: com a sessão
 * válida (qualquer método), 410 com a recusa; sem sessão, a porta do SPED responde como em toda rota (401). Não lê nem grava nada.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { NOTA_DE_SAIDA_NAO_MOVE_O_ESTOQUE } from '@/utils/sped/nota-de-saida-e-estoque'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await getCallerContext(req, res)
    if (!caller) return
    return res.status(410).json({ error: `Recusado: ${NOTA_DE_SAIDA_NAO_MOVE_O_ESTOQUE}. O estoque só baixa na finalização da produção em Pedidos.` })
}
