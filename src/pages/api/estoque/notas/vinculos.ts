/**
 * POST /api/estoque/notas/vinculos — as contas que JÁ EXISTEM no Fluxo de Caixa e podem ser as parcelas da nota (dono do produto, 28/12/2026:
 * "se importar uma nota de 2 ou 3 meses atrás, não pode criar tudo de novo; sempre vai existir um passado"). Corpo `{ numero, fornecedor,
 * parcelas: [{ vencimento, valor }] }`; devolve, por parcela, até 3 despesas da empresa com valor igual (± R$ 0,05) e vencimento ou pagamento a
 * até 5 dias, sem nota e sem estorno. Nada é gravado: quem escolhe é o usuário, no passo da condição de pagamento.
 * Login, o módulo `stock` (editar) e o `cash_flow` (ver, porque mostra lançamentos do caixa) no servidor; o tenant é o do chamador; campo a mais
 * é recusado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { podeVerFinanceiro, portaDoEstoque, responderErro } from '@/lib/estoque/rota-do-estoque'
import { buscarVinculos } from '@/lib/estoque/estoque-servidor'
import { PARCELAS_MAXIMAS } from '@/utils/estoque/condicao-de-pagamento'
import { dataValidaIso } from '@/utils/estoque/validacao'

type Pedido = { numero: string; fornecedor: string; parcelas: Array<{ vencimento: string; valor: number }> }
export function validarPedidoDeVinculos(c: unknown): { ok: true; valor: Pedido } | { ok: false; erro: string } {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return { ok: false, erro: 'O corpo tem de ser { numero, fornecedor, parcelas }.' }
    const o = c as Record<string, unknown>
    const fora = Object.keys(o).filter((k) => !['numero', 'fornecedor', 'parcelas'].includes(k))
    if (fora.length) return { ok: false, erro: `corpo: campo não aceito: ${fora.join(', ')}.` }
    if (typeof o.numero !== 'string' || !/^\d{1,9}$/.test(o.numero)) return { ok: false, erro: 'O número da nota tem de ter de 1 a 9 dígitos.' }
    if (typeof o.fornecedor !== 'string' || o.fornecedor.trim().length < 1 || o.fornecedor.length > 200) return { ok: false, erro: 'O fornecedor é obrigatório (até 200).' }
    if (!Array.isArray(o.parcelas) || !o.parcelas.length || o.parcelas.length > PARCELAS_MAXIMAS) return { ok: false, erro: `Informe de 1 a ${PARCELAS_MAXIMAS} parcelas.` }
    const parcelas: Pedido['parcelas'] = []
    for (const [i, p] of o.parcelas.entries()) {
        const x = p as Record<string, unknown>
        if (!x || typeof x !== 'object' || Object.keys(x).some((k) => k !== 'vencimento' && k !== 'valor')) return { ok: false, erro: `parcela ${i + 1}: só vencimento e valor.` }
        const vencimento = dataValidaIso(x.vencimento)
        if (!vencimento || typeof x.valor !== 'number' || !(x.valor > 0)) return { ok: false, erro: `parcela ${i + 1}: o vencimento (AAAA-MM-DD) e o valor positivo são obrigatórios.` }
        parcelas.push({ vencimento, valor: x.valor })
    }
    return { ok: true, valor: { numero: o.numero, fornecedor: o.fornecedor.trim(), parcelas } }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoEstoque(req, res, 'POST', 'editar')
    if (!caller) return
    if (!(await podeVerFinanceiro(caller))) return res.status(403).json({ error: 'Sem permissão para ver o Fluxo de Caixa: as sugestões mostram lançamentos do caixa.' })
    const v = validarPedidoDeVinculos(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        return res.status(200).json({ sugestoes: await buscarVinculos(caller.tenant_id, v.valor.parcelas, { numero: v.valor.numero, fornecedor: v.valor.fornecedor }) })
    } catch (e) { return responderErro(res, e, 'procurar os lançamentos existentes') }
}
