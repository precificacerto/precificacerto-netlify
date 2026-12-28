/**
 * A PORTA das rotas de créditos (`seguranca-da-arquitetura.md`, A01): o método, a sessão (`getCallerContext`) e o módulo do FLUXO DE CAIXA
 * (`cash_flow`: ver para ler, editar para gravar — o mesmo que a baixa e a edição de lançamento conferem em `/api/cash-entries/*`), no servidor.
 * O tenant é sempre o do chamador; nenhuma rota lê `tenant_id` do corpo.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext, type CallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'

export async function portaDosCreditos(req: NextApiRequest, res: NextApiResponse, metodo: 'GET' | 'POST', acesso: 'ver' | 'editar'): Promise<CallerContext | null> {
    if (req.method !== metodo) { res.setHeader('Allow', metodo); res.status(405).json({ error: 'Método não permitido' }); return null }
    const caller = await getCallerContext(req, res)
    if (!caller) return null
    const pode = acesso === 'ver' ? await podeVerModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW) : await podeEditarModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW)
    if (!pode) { res.status(403).json({ error: acesso === 'ver' ? 'Sem permissão para ver o Fluxo de Caixa.' : 'Sem permissão para editar o Fluxo de Caixa.' }); return null }
    return caller
}
