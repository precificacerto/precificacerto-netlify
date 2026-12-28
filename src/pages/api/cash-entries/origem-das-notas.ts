/**
 * POST /api/cash-entries/origem-das-notas — a ORIGEM dos lançamentos do Fluxo de Caixa que vieram de uma nota de compra (dono do produto,
 * 28/12/2026: "as parcelas que vierem com a nota carregam as credenciais de identificação da nota e do fornecedor, bem como o valor"). Corpo
 * `{ lancamentos: uuid[] }` (até 1.000); devolve, por lançamento, a nota (número, série, chave, emissão, total) e o fornecedor (CNPJ, razão
 * social, UF) LIDOS pelo vínculo (`estoque_nota_parcela` → `estoque_nota` → `estoque_fornecedor`), a parcela (i de n) e a duplicata.
 * Login e o módulo `cash_flow` (ver) no servidor; o tenant é o do chamador (o lançamento de outra empresa não volta); campo a mais é recusado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { lerOrigemDosLancamentos } from '@/lib/estoque/estoque-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function validarLancamentos(corpo: unknown): { ok: true; valor: string[] } | { ok: false; erro: string } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { ok: false, erro: 'O corpo tem de ser { lancamentos }.' }
    const fora = Object.keys(corpo).filter((k) => k !== 'lancamentos')
    if (fora.length) return { ok: false, erro: `corpo: campo não aceito: ${fora.join(', ')}.` }
    const l = (corpo as { lancamentos?: unknown }).lancamentos
    if (!Array.isArray(l) || l.length > 1000 || l.some((x) => typeof x !== 'string' || !UUID.test(x))) return { ok: false, erro: 'Os lançamentos têm de ser uma lista de até 1.000 ids.' }
    return { ok: true, valor: [...new Set(l as string[])] }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    if (!(await podeVerModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW))) return res.status(403).json({ error: 'Sem permissão para ver o Fluxo de Caixa.' })
    const v = validarLancamentos(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    if (!v.valor.length) return res.status(200).json({ origens: {} })
    try {
        return res.status(200).json({ origens: await lerOrigemDosLancamentos(caller.tenant_id, v.valor) })
    } catch (e) { return responderErro(res, e, 'ler a origem dos lançamentos') }
}
