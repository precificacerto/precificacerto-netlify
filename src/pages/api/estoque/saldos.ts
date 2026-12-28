/**
 * GET /api/estoque/saldos — o saldo de hoje por CÓDIGO ligado (a coluna Quantidade da aba Componentes). Sem ligação, o código não aparece (a
 * tela continua com "—"). Sem a migração do estoque: `{ saldos: {}, estrutura: false }`, nunca erro. Login e o módulo `stock` (ver).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { lerSaldosPorCodigo, SemEstrutura } from '@/lib/estoque/estoque-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'GET', 'ver')
    if (!caller) return
    try {
        return res.status(200).json({ saldos: await lerSaldosPorCodigo(caller.tenant_id), estrutura: true })
    } catch (e) {
        if (e instanceof SemEstrutura) return res.status(200).json({ saldos: {}, estrutura: false })
        return responderErro(res, e, 'ler os saldos')
    }
}
