/**
 * /api/sped/saidas-no-estoque — AS SAÍDAS NO ESTOQUE (dono do produto, 31/12/2026: "Saídas no estoque"). A NF-e de saída baixa o estoque só no
 * que o usuário classificou como mercadoria do estoque: o produto da obra já foi baixado na finalização da produção, e baixar de novo seria
 * duplicar.
 *  - GET ?competencia=AAAA-MM: cada item das NF-e de saída do mês com a situação (baixado, não baixa, estornado ou pendente com o motivo) e os
 *    itens do estoque para escolher (módulo `fiscal`, ver);
 *  - POST `{ acao: 'classificar', codigo, classe, itemId?, descricao? }`: grava a classificação do código (lembrada) e aplica os pendentes com
 *    ele; `{ acao: 'aplicar', competencia }`: aplica de novo os pendentes do mês (depois de uma entrada, por exemplo). Módulo `fiscal`, editar.
 * O tenant é sempre o do chamador; campo a mais é recusado. Sem a migração 20261231000100, 409 com o aviso nomeado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped } from '@/lib/sped/rota-do-sped'
import { aplicarPendentes, classificarCodigo, situacaoDasSaidas, SaidasSemEstrutura, AVISO_SAIDAS_SEM_ESTRUTURA } from '@/lib/estoque/saidas-no-estoque'
import { validarCompetencia, validarSaidaNoEstoque } from '@/utils/sped/validacao-do-sped'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method === 'GET') {
        const caller = await portaDoSped(req, res, 'GET', 'ver')
        if (!caller) return
        const c = validarCompetencia(req.query.competencia)
        if ('erro' in c) return res.status(400).json({ error: c.erro })
        try {
            const s = await situacaoDasSaidas(caller.tenant_id, c.valor)
            return 'aviso' in s ? res.status(409).json({ error: s.aviso }) : res.status(200).json(s)
        } catch (e) { return responderErroDoSped(res, e, 'ler as saídas no estoque') }
    }
    const caller = await portaDoSped(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarSaidaNoEstoque(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        if (v.valor.acao === 'aplicar') return res.status(200).json({ resultado: await aplicarPendentes(caller.tenant_id, caller.user_id, { competencia: v.valor.competencia }) })
        const r = await classificarCodigo(caller.tenant_id, caller.user_id, v.valor)
        return 'recusa' in r ? res.status(422).json({ error: r.recusa }) : res.status(200).json(r)
    } catch (e) {
        if (e instanceof SaidasSemEstrutura) return res.status(409).json({ error: AVISO_SAIDAS_SEM_ESTRUTURA })
        return responderErroDoSped(res, e, 'classificar a saída')
    }
}
