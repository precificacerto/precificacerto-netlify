/**
 * A PORTA das rotas do cadastro fiscal (`seguranca-da-arquitetura.md`, A01): o método, a sessão e o módulo `fiscal` — VER para ler, EDITAR
 * para gravar —, conferidos no servidor. A empresa emitente (razão social, CNPJ, endereço, IE) exige também o ADMIN da conta, como a tela de
 * Configurações que grava as mesmas colunas. O tenant é sempre o do chamador; nenhuma rota lê `tenant_id` do corpo.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext, type CallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { AVISO_CADASTRO_FISCAL_SEM_ESTRUTURA, CadastroFiscalSemEstrutura, FalhaNoCadastroFiscal, RecusaDoCadastroFiscal } from './cadastro-fiscal-servidor'

export const RECUSA_SEM_FISCAL_VER = 'Sem permissão para ver o Fiscal.'
export const RECUSA_SEM_FISCAL_EDITAR = 'Gravar o cadastro fiscal exige permissão de edição no módulo Fiscal.'
export const RECUSA_SEM_ADMIN = 'Os dados da empresa emitente só o administrador da conta grava (os mesmos de Configurações › Empresa).'

type Acesso = 'ver' | 'editar' | 'admin'

export async function portaDoCadastroFiscal(req: NextApiRequest, res: NextApiResponse, acessos: Partial<Record<'GET' | 'PUT', Acesso>>): Promise<CallerContext | null> {
    const acesso = acessos[req.method as 'GET' | 'PUT']
    if (!acesso) { res.setHeader('Allow', Object.keys(acessos).join(', ')); res.status(405).json({ error: 'Método não permitido' }); return null }
    const caller = await getCallerContext(req, res)
    if (!caller) return null
    if (!caller.tenant_id) { res.status(403).json({ error: 'Sem empresa na sessão.' }); return null }
    if (acesso === 'admin' && !(caller.role === 'admin' || caller.is_super_admin)) { res.status(403).json({ error: RECUSA_SEM_ADMIN }); return null }
    const pode = acesso === 'ver' ? await podeVerModulo(caller as ChamadorAutorizado, MODULES.FISCAL) : await podeEditarModulo(caller as ChamadorAutorizado, MODULES.FISCAL)
    if (!pode) { res.status(403).json({ error: acesso === 'ver' ? RECUSA_SEM_FISCAL_VER : RECUSA_SEM_FISCAL_EDITAR }); return null }
    return caller
}

export function responderErroDoCadastroFiscal(res: NextApiResponse, e: unknown, oQue: string) {
    if (e instanceof RecusaDoCadastroFiscal) return res.status(e.status).json({ error: e.message })
    if (e instanceof CadastroFiscalSemEstrutura) return res.status(409).json({ error: AVISO_CADASTRO_FISCAL_SEM_ESTRUTURA })
    if (e instanceof FalhaNoCadastroFiscal) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
    return res.status(500).json({ error: `Falha ao ${oQue}` })
}
