/**
 * GET /api/creditos/livro?de=AAAA-MM-DD&ate=AAAA-MM-DD — o LIVRO DE CRÉDITOS resumido por mês × tributo (apropriado, a apropriar, ano de
 * teste, estornado), lido de `credito_lancamento` (migração 20261228000002). É a consulta pronta para a tela "Créditos de impostos", que é o
 * PR seguinte (dono do produto, 28/12/2026); nenhuma tela a usa ainda. Login e o módulo `cash_flow` (ver) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { lerLivroDeCreditos } from '@/lib/estoque/estoque-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'
import { resumirLivro } from '@/utils/creditos/livro-de-creditos'
import { validarPeriodo } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    if (!(await podeVerModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW))) return res.status(403).json({ error: 'Sem permissão para ver o Fluxo de Caixa.' })
    const p = validarPeriodo(req.query.de, req.query.ate)
    if ('erro' in p) return res.status(400).json({ error: p.erro })
    try {
        return res.status(200).json({ resumo: resumirLivro(await lerLivroDeCreditos(caller.tenant_id, p.valor.de, p.valor.ate)) })
    } catch (e) { return responderErro(res, e, 'ler o livro de créditos') }
}
