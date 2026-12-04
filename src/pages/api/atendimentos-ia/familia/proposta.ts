/**
 * /api/atendimentos-ia/familia/proposta — o TEXTO DO FIM DA PROPOSTA da empresa, por família e por tipologia (dono do produto, 04/12/2026; migração
 * `20261204000200`). GET: o padrão do super admin (`tenant_settings.orcamento_observacoes`) e as linhas da empresa. PUT: `superadmin_gravar_texto_da_proposta`
 * com `{ familia, tipologia?, texto }`, no tenant e com o autor da sessão. Sem a migração aplicada, o GET diz `pendente` e o PUT recusa nomeando.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseAdmin } from '@/supabase/admin'
import { chamadorDoOrcamentista, MODULO_DO_ORCAMENTISTA } from '@/lib/atendimentos-ia/orcamentista-da-empresa'
import { gravarPelaFuncaoComAMensagemDela, metodoNaoPermitido } from '@/lib/atendimentos-ia/base-de-conhecimento-servidor'

export const FRASE_SEM_A_MIGRACAO = 'O texto da proposta por família ainda não está disponível: a migração 20261204000200 não foi aplicada.'
const semTabela = (e: { code?: string } | null) => ['42P01', 'PGRST205'].includes(e?.code ?? '')
const textoOuNulo = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET' && req.method !== 'PUT') return metodoNaoPermitido(res, ['GET', 'PUT'])
    const caller = await chamadorDoOrcamentista(req, res, req.method === 'GET' ? 'ver' : 'editar', MODULO_DO_ORCAMENTISTA)
    if (!caller) return
    try {
        const linhas = await supabaseAdmin.from('orcamentista_texto_da_proposta').select('familia, tipologia, texto').eq('tenant_id', caller.tenant_id)
        if (linhas.error && semTabela(linhas.error)) return req.method === 'GET' ? res.status(200).json({ pendente: true, padrao: null, linhas: [] }) : res.status(409).json({ error: FRASE_SEM_A_MIGRACAO })
        if (linhas.error) throw new Error(linhas.error.message)
        if (req.method === 'GET') {
            const s = await supabaseAdmin.from('tenant_settings').select('orcamento_observacoes').eq('tenant_id', caller.tenant_id).maybeSingle()
            return res.status(200).json({ pendente: false, padrao: textoOuNulo((s.data as { orcamento_observacoes?: unknown } | null)?.orcamento_observacoes), linhas: linhas.data ?? [] })
        }
        const corpo = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
        const alvo: Record<string, unknown> = { familia: corpo.familia, texto: corpo.texto ?? null }
        if (corpo.tipologia !== undefined && corpo.tipologia !== null) alvo.tipologia = corpo.tipologia
        return gravarPelaFuncaoComAMensagemDela(res, 'superadmin_gravar_texto_da_proposta', { p_tenant: caller.tenant_id, p_por: caller.user_id, p_alvo: alvo })
    } catch (e) {
        console.error('[texto-da-proposta]', e instanceof Error ? e.message : e)
        return res.status(500).json({ error: 'Não foi possível ler o texto da proposta.' })
    }
}
