/**
 * /api/atendimentos-ia/levantamentos/manual — o LEVANTAMENTO MANUAL (dono do produto, 04/12/2026). GET: o contexto da janela (tipologias com
 * limites e variáveis, vendedores liberados, cores). POST: grava o levantamento (`criarLevantamentoManual`). A permissão é a do módulo do
 * orçamentista ('ver' para ler, 'editar' para gravar), com a seção ligada; o tenant é o do usuário logado, nunca o do corpo.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chamadorDoOrcamentista, MODULO_DO_ORCAMENTISTA } from '@/lib/atendimentos-ia/orcamentista-da-empresa'
import { contextoDoLevantamentoManual, criarLevantamentoManual } from '@/lib/atendimentos-ia/levantamento-manual-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    const caller = await chamadorDoOrcamentista(req, res, req.method === 'GET' ? 'ver' : 'editar', MODULO_DO_ORCAMENTISTA)
    if (!caller) return
    try {
        if (req.method === 'GET') {
            const r = await contextoDoLevantamentoManual(caller.tenant_id)
            return 'recusa' in r ? res.status(422).json({ error: r.recusa }) : res.status(200).json(r.contexto)
        }
        const corpo = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
        const r = await criarLevantamentoManual(caller.tenant_id, { nome: corpo.nome, remetente_id: corpo.remetente_id, itens: corpo.itens })
        if ('erros' in r) return res.status(r.status).json({ error: 'O levantamento não foi gravado.', erros: r.erros })
        return res.status(201).json(r)
    } catch (e) {
        console.error('[levantamento-manual]', e instanceof Error ? e.message : e)
        return res.status(500).json({ error: 'Não foi possível gravar o levantamento.' })
    }
}
