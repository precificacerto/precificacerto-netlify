/**
 * GET /api/estoque/movimentacoes?de=AAAA-MM-DD&ate=AAAA-MM-DD — o PANORAMA do período (por item: saldo inicial, entradas, saídas e saldo final,
 * em quantidade e R$) e a FICHA de cada item (o kardex, com os lotes consumidos), pelo PEPS reproduzido na leitura. Login e o módulo `stock`
 * (ver) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { lerMovimentacoes } from '@/lib/estoque/estoque-servidor'
import { validarPeriodo } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'GET', 'ver')
    if (!caller) return
    const p = validarPeriodo(req.query.de, req.query.ate)
    if ('erro' in p) return res.status(400).json({ error: p.erro })
    try {
        return res.status(200).json(await lerMovimentacoes(caller.tenant_id, p.valor.de, p.valor.ate))
    } catch (e) { return responderErro(res, e, 'ler as movimentações') }
}
