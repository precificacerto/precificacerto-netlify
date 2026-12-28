/**
 * POST /api/creditos/duplicidade — o aviso de POSSÍVEL DUPLICIDADE antes de salvar uma despesa manual (dono do produto, 28/12/2026): as
 * despesas da empresa com o mesmo valor (± R$ 0,05) e data a até 5 dias, inclusive as parcelas de nota de material, ordenadas pelo fornecedor,
 * pelo número e pelo CNPJ do documento. Não bloqueia nada: a tela decide com a pessoa. Corpo `{ parcelas: [{ valor, data }], fornecedor?,
 * numero?, cnpj?, ignorar? }`. Login e o módulo `cash_flow` (ver) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { buscarDuplicidades } from '@/lib/creditos/creditos-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'
import { validarPedidoDeDuplicidade } from '@/utils/creditos/validacao-dos-creditos'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'POST', 'ver')
    if (!caller) return
    const v = validarPedidoDeDuplicidade(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        return res.status(200).json({ possiveis: await buscarDuplicidades(caller.tenant_id, v.valor) })
    } catch (e) { return responderErro(res, e, 'procurar duplicidade') }
}
