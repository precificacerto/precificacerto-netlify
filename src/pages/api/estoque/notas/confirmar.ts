/**
 * POST /api/estoque/notas/confirmar — grava as notas PRONTAS do lote (dono do produto, 28/12/2026: "O usuário confirma todas as prontas de uma
 * vez. As outras ficam pendentes com o motivo."). Corpo `{ arquivos, ligacoes }`: o servidor RELÊ cada XML e recalcula o custo (nada do cliente
 * vira custo); as ligações dizem só que item (existente ou novo) e que fator valem para cada CNPJ + cProd + uCom ainda sem ligação. Cada nota é
 * uma transação (`estoque_registrar_nota`). Login e o módulo `stock` (editar) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { confirmarNotas } from '@/lib/estoque/estoque-servidor'
import { validarImportacao } from '@/utils/estoque/validacao'

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarImportacao(req.body, true)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        return res.status(200).json(await confirmarNotas(caller.tenant_id, caller.user_id, v.valor.arquivos, v.valor.ligacoes))
    } catch (e) { return responderErro(res, e, 'gravar as notas') }
}
