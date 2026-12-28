/**
 * GET /api/creditos/dre?de=AAAA-MM-DD&ate=AAAA-MM-DD — o crédito APROPRIADO do livro novo (`credito_lancamento`) com competência no período, com
 * a conta a pagar de origem, para a DRE do ano, o Hub e a Análise Financeira (dono do produto, 28/12/2026: na liquidação de cada parcela o
 * total pago se divide em custo líquido e crédito, e isso abastece a DRE). Quem decide o que entra no bloco é `creditosDoLivroPorMes`, no
 * cliente, sobre estas linhas.
 *
 * Login no servidor e o módulo do FLUXO DE CAIXA ou o da ANÁLISE FINANCEIRA (ver): as três telas leem o caixa por um deles. O tenant é o do
 * chamador; nenhum parâmetro o escolhe. Sem a tabela no banco: 409 com o aviso nomeado, nunca 500.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { lerCreditosDoLivroParaDre } from '@/lib/creditos/creditos-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'
import { validarPeriodo } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const pode = await podeVerModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW) || await podeVerModulo(caller as ChamadorAutorizado, MODULES.DFC)
    if (!pode) return res.status(403).json({ error: 'Sem permissão para ver o Fluxo de Caixa nem a Análise Financeira.' })
    const p = validarPeriodo(req.query.de, req.query.ate)
    if ('erro' in p) return res.status(400).json({ error: p.erro })
    try {
        return res.status(200).json({ linhas: await lerCreditosDoLivroParaDre(caller.tenant_id, p.valor.de, p.valor.ate) })
    } catch (e) { return responderErro(res, e, 'ler os créditos do livro para a DRE') }
}
