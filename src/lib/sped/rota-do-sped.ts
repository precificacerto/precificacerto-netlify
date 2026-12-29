/**
 * A PORTA das rotas do SPED (`seguranca-da-arquitetura.md`, A01): o método, a sessão (`getCallerContext`), o módulo `fiscal` (ver ou editar,
 * conferido no servidor) e a tradução dos erros. O tenant é sempre o do chamador; nenhuma rota lê `tenant_id` do corpo. Reabrir um mês fechado
 * exige, além do módulo, ser administrador da empresa (conferido aqui e de novo na função do banco).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext, type CallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { SemEstrutura, FalhaNoEstoque } from '@/lib/estoque/estoque-servidor'
import { AVISO_SPED_SEM_ESTRUTURA, FalhaNoSped, SpedSemEstrutura } from './sped-servidor'

export async function portaDoSped(req: NextApiRequest, res: NextApiResponse, metodo: 'GET' | 'POST', acesso: 'ver' | 'editar'): Promise<CallerContext | null> {
    if (req.method !== metodo) { res.setHeader('Allow', metodo); res.status(405).json({ error: 'Método não permitido' }); return null }
    const caller = await getCallerContext(req, res)
    if (!caller) return null
    const pode = acesso === 'ver' ? await podeVerModulo(caller as ChamadorAutorizado, MODULES.FISCAL) : await podeEditarModulo(caller as ChamadorAutorizado, MODULES.FISCAL)
    if (!pode) { res.status(403).json({ error: acesso === 'ver' ? 'Sem permissão para ver o Fiscal.' : 'Sem permissão para editar o Fiscal.' }); return null }
    return caller
}

export const ehAdministrador = (caller: CallerContext) => caller.role === 'admin' || caller.role === 'super_admin' || !!caller.is_super_admin

export function responderErroDoSped(res: NextApiResponse, e: unknown, oQue: string) {
    if (e instanceof SpedSemEstrutura) return res.status(409).json({ error: AVISO_SPED_SEM_ESTRUTURA })
    if (e instanceof SemEstrutura) return res.status(409).json({ error: e.message })
    if (e instanceof FalhaNoSped || e instanceof FalhaNoEstoque) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
    return res.status(500).json({ error: `Falha ao ${oQue}` })
}
