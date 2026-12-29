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

/**
 * O ACEITE que lança contas a pagar escreve no FLUXO DE CAIXA: além do `stock` (editar), o chamador precisa do `cash_flow` (editar), o mesmo
 * módulo que a baixa e a edição de lançamento conferem (`/api/cash-entries/*`). "Sem financeiro" não escreve no caixa e dispensa o segundo.
 * Responde 403 nomeado e devolve false quando falta.
 */
export async function portaDoFinanceiro(res: NextApiResponse, caller: CallerContext, lancaContas: boolean): Promise<boolean> {
    if (!lancaContas) return true
    if (await podeEditarModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW)) return true
    res.status(403).json({ error: 'Sem permissão para lançar no Fluxo de Caixa: as contas a pagar da nota exigem editar o Fluxo de Caixa. Peça a permissão, ou lance sem financeiro com o motivo.' })
    return false
}

/** Quem vê o Fluxo de Caixa vê as parcelas da nota; os outros veem só o aceite. */
export const podeVerFinanceiro = (caller: CallerContext) => podeVerModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW)

export function responderErro(res: NextApiResponse, e: unknown, oQue: string) {
    if (e instanceof SemEstrutura) return res.status(409).json({ error: e.message || AVISO_ESTOQUE_SEM_ESTRUTURA })
    if (e instanceof FalhaNoEstoque) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
    return res.status(500).json({ error: `Falha ao ${oQue}` })
}

/** Responde o arquivo guardado como download (nunca renderizado: `nosniff` e `attachment`), sem cache. */
export function enviarArquivoXml(res: NextApiResponse, a: { chave: string; sha256: string; conteudo: string }) {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="NFe${a.chave}.xml"`)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Xml-Sha256', a.sha256)
    return res.status(200).send(Buffer.from(a.conteudo, 'utf8'))
}
