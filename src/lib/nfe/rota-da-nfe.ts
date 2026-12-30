/**
 * A PORTA das rotas da NF-e (`seguranca-da-arquitetura.md`, A01): o método, a sessão (`getCallerContext`) e o módulo `fiscal` — VER para ler a
 * lista e o rascunho, EDITAR para criar, mudar, descartar, emitir e mudar a numeração —, conferidos no servidor. O tenant é sempre o do
 * chamador; nenhuma rota lê `tenant_id` do corpo. Quem só tem `sales` vê o botão "Emitir NF-e" desabilitado, e esta porta recusa com 403.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext, type CallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { AVISO_NFE_SEM_ESTRUTURA, FalhaNaNfe, NfeSemEstrutura, RecusaDaNfe } from './nfe-servidor'

export const RECUSA_SEM_FISCAL_VER = 'Sem permissão para ver o Fiscal.'
export const RECUSA_SEM_FISCAL_EDITAR = 'Emitir NF-e exige permissão de edição no módulo Fiscal.'

export async function portaDaNfe(req: NextApiRequest, res: NextApiResponse, acessos: Partial<Record<'GET' | 'POST' | 'PUT', 'ver' | 'editar'>>): Promise<CallerContext | null> {
    const acesso = acessos[req.method as 'GET' | 'POST' | 'PUT']
    if (!acesso) { res.setHeader('Allow', Object.keys(acessos).join(', ')); res.status(405).json({ error: 'Método não permitido' }); return null }
    const caller = await getCallerContext(req, res)
    if (!caller) return null
    const pode = acesso === 'ver' ? await podeVerModulo(caller as ChamadorAutorizado, MODULES.FISCAL) : await podeEditarModulo(caller as ChamadorAutorizado, MODULES.FISCAL)
    if (!pode) { res.status(403).json({ error: acesso === 'ver' ? RECUSA_SEM_FISCAL_VER : RECUSA_SEM_FISCAL_EDITAR }); return null }
    return caller
}

export function responderErroDaNfe(res: NextApiResponse, e: unknown, oQue: string) {
    if (e instanceof RecusaDaNfe) return res.status(e.status).json({ error: e.message })
    if (e instanceof NfeSemEstrutura) return res.status(409).json({ error: e.message || AVISO_NFE_SEM_ESTRUTURA })
    if (e instanceof FalhaNaNfe) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
    return res.status(500).json({ error: `Falha ao ${oQue}` })
}
