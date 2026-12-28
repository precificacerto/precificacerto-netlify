/**
 * GET /api/creditos/quadro?de=AAAA-MM-DD&ate=AAAA-MM-DD — a tela "Créditos de impostos": por mês × tributo, o saldo inicial, os créditos na
 * entrada, os liquidados, os estornados e o saldo disponível; à parte, o que está a apropriar e o ano de teste (2026). Cada célula sai de
 * `resumirLivro`, a mesma função de `/api/creditos/livro`. As `linhas` trazem a origem de cada valor (a conta a pagar, a parcela, o documento e o
 * fornecedor). Entram também as NOTAS ANTIGAS (o crédito do bloco fiscal antigo, lido das colunas `valor_*` da conta, como a DRE), marcadas.
 * Login e o módulo `cash_flow` (ver) no servidor; o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { lerLinhasDasNotasAntigas, lerLinhasDoQuadro } from '@/lib/creditos/creditos-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'
import { montarQuadro } from '@/utils/creditos/quadro-de-creditos'
import { validarPeriodo } from '@/utils/estoque/validacao'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'GET', 'ver')
    if (!caller) return
    const p = validarPeriodo(req.query.de, req.query.ate)
    if ('erro' in p) return res.status(400).json({ error: p.erro })
    try {
        // o livro novo e as NOTAS ANTIGAS (o crédito do bloco fiscal antigo, o mesmo que a DRE lê), marcadas e somente leitura
        const [doLivro, antigas] = await Promise.all([lerLinhasDoQuadro(caller.tenant_id, p.valor.ate), lerLinhasDasNotasAntigas(caller.tenant_id, p.valor.ate)])
        const linhas = [...doLivro, ...antigas]
        const quadro = montarQuadro(linhas, p.valor.de, p.valor.ate)
        const usadas = new Set([...quadro.linhas.flatMap((l) => Object.values(l.ids).flat()), ...quadro.pendentes.flatMap((x) => [...x.idsAApropriar, ...x.idsAnoTeste]),
            ...quadro.anoTesteNoPeriodo.flatMap((x) => x.ids)])
        return res.status(200).json({ quadro, linhas: linhas.filter((l) => usadas.has(l.id)) })
    } catch (e) { return responderErro(res, e, 'ler o quadro de créditos') }
}
