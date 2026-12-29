/**
 * POST /api/cash-entries/pagamento-com-acrescimos — o "Registrar pagamento" de uma conta a pagar COM juros e/ou multa por atraso (dono do
 * produto, 29/12/2026).
 *
 * A baixa e os lançamentos dos acréscimos vão juntos, numa transação, pela função `registrar_pagamento_com_acrescimos` (migração
 * 20261229000001, EXECUTE só do service_role). Sem juros nem multa, a tela nem chama esta rota: o pagamento segue pelo caminho de sempre.
 *
 * Login e o módulo `cash_flow` (editar), no servidor; o tenant e o autor vêm da sessão, nunca do corpo. Corpo validado por
 * `validarPedidoDosAcrescimos` (campo a mais é recusado). As recusas nomeadas da função (22023, 23505) voltam como 409; sem a migração, 409
 * com o aviso nomeado, nunca 500.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseAdmin } from '@/supabase/admin'
import { exigirPermissaoDeEdicao } from '@/lib/permissao-do-modulo'
import { hojeNoFusoDoNegocio } from '@/utils/dia-de-hoje'
import { AVISO_ACRESCIMOS_SEM_ESTRUTURA, validarPedidoDosAcrescimos } from '@/utils/juros-por-atraso'

export const SEM_PERMISSAO_DOS_ACRESCIMOS = 'Sem permissão para registrar pagamentos no Fluxo de Caixa.'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    const caller = await exigirPermissaoDeEdicao(req, res, 'cash_flow', SEM_PERMISSAO_DOS_ACRESCIMOS)
    if (!caller) return

    const v = validarPedidoDosAcrescimos(req.body, hojeNoFusoDoNegocio())
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    const p = v.valor
    try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a função é posterior a `database.types.ts`
        const { data, error } = await (supabaseAdmin as any).rpc('registrar_pagamento_com_acrescimos', {
            p_tenant: caller.tenant_id,
            p_por: caller.user_id,
            p_conta: p.contaId,
            p_pago_em: p.pagoEm,
            p_forma: p.forma,
            p_valor: p.valor,
            p_vencimento: p.vencimento,
            p_juros: p.juros,
            p_multa: p.multa,
        })
        if (error) {
            const codigo = String(error.code ?? '')
            if (codigo === '22023' || codigo === '23505') return res.status(409).json({ error: String(error.message) })
            if (codigo === 'PGRST202' || codigo === '42883') return res.status(409).json({ error: AVISO_ACRESCIMOS_SEM_ESTRUTURA })
            console.error('Pagamento com acréscimos:', error.message ?? 'erro desconhecido')
            return res.status(500).json({ error: 'Erro ao registrar o pagamento com juros e multa.' })
        }
        return res.status(200).json({ ok: true, resultado: data })
    } catch (e: unknown) {
        console.error('Pagamento com acréscimos:', (e as { message?: string })?.message ?? 'erro desconhecido')
        return res.status(500).json({ error: 'Erro ao registrar o pagamento com juros e multa.' })
    }
}
