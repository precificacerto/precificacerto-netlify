/**
 * A PORTA das rotas do estoque (`seguranca-da-arquitetura.md`, A01): o método, a sessão (`getCallerContext`), o módulo `stock` (ver ou editar,
 * conferido no servidor) e a tradução dos erros. O tenant é sempre o do chamador; nenhuma rota lê `tenant_id` do corpo.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext, type CallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { AVISO_ESTOQUE_SEM_ESTRUTURA, FalhaNoEstoque, SemEstrutura } from './estoque-servidor'

export async function portaDoEstoque(req: NextApiRequest, res: NextApiResponse, metodo: 'GET' | 'POST', acesso: 'ver' | 'editar'): Promise<CallerContext | null> {
    if (req.method !== metodo) { res.setHeader('Allow', metodo); res.status(405).json({ error: 'Método não permitido' }); return null }
    const caller = await getCallerContext(req, res)
    if (!caller) return null
    const pode = acesso === 'ver' ? await podeVerModulo(caller as ChamadorAutorizado, MODULES.STOCK) : await podeEditarModulo(caller as ChamadorAutorizado, MODULES.STOCK)
    if (!pode) { res.status(403).json({ error: acesso === 'ver' ? 'Sem permissão para ver o estoque.' : 'Sem permissão para editar o estoque.' }); return null }
    return caller
}

export function responderErro(res: NextApiResponse, e: unknown, oQue: string) {
    if (e instanceof SemEstrutura) return res.status(409).json({ error: AVISO_ESTOQUE_SEM_ESTRUTURA })
    if (e instanceof FalhaNoEstoque) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
    return res.status(500).json({ error: `Falha ao ${oQue}` })
}
