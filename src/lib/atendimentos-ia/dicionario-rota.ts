/**
 * As rotas do DICIONARIO DO AGENTE (pedido 0060): uma logica so, dois escopos. O GERAL (`/api/super-admin/atendimentos-ia/dicionario`, so o super admin) e o da EMPRESA
 * (`/api/atendimentos-ia/dicionario`, so o admin dela, e o tenant e sempre o do chamador — o corpo e a query nunca o dizem). Desativa, nunca apaga: sem DELETE.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { requireSuperAdmin, requireTenantAdmin, type CallerContext } from '@/lib/get-caller-tenant'
import { alterarNoDicionario, criarNoDicionario, ErroDoDicionario, listarDoDicionario, opcoesDeReferencia } from '@/lib/atendimentos-ia/dicionario-servidor'
import { ehTipoDoDicionario, lerCorpoDoDicionario } from '@/utils/atendimentos-ia-dicionario'

export type EscopoDoDicionario = 'geral' | 'empresa'

async function chamador(escopo: EscopoDoDicionario, req: NextApiRequest, res: NextApiResponse): Promise<{ caller: CallerContext; tenantId: string | null } | null> {
    if (escopo === 'geral') { const c = await requireSuperAdmin(req, res); return c ? { caller: c, tenantId: null } : null }
    const c = await requireTenantAdmin(req, res)
    return c ? { caller: c, tenantId: c.tenant_id } : null
}
const responder = (res: NextApiResponse, e: unknown) => {
    if (e instanceof ErroDoDicionario) return res.status(e.status).json({ error: e.message })
    console.error('[DICIONARIO]', e instanceof Error ? e.message : 'erro')
    return res.status(500).json({ error: 'Não foi possível concluir.' })
}

/** GET (lista, com ?tipo e ?q) e POST (cria). */
export async function rotaDoDicionario(escopo: EscopoDoDicionario, req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    const c = await chamador(escopo, req, res)
    if (!c) return
    try {
        if (req.method === 'GET') {
            const tipo = ehTipoDoDicionario(req.query.tipo) ? req.query.tipo : null
            const busca = typeof req.query.q === 'string' ? req.query.q : null
            return res.status(200).json(await listarDoDicionario({ tenantId: c.tenantId }, { tipo, busca }))
        }
        const leitura = lerCorpoDoDicionario(req.body)
        if (leitura.ok === false) return res.status(400).json({ error: leitura.erro })
        return res.status(201).json(await criarNoDicionario({ tenantId: c.tenantId }, c.caller.user_id, leitura.corpo))
    } catch (e) { return responder(res, e) }
}

/** PATCH de uma linha: edita a expressao ou a referencia, ou desativa/reativa. */
export async function rotaDaLinhaDoDicionario(escopo: EscopoDoDicionario, req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'PATCH') return res.status(405).json({ error: 'Method not allowed' })
    const c = await chamador(escopo, req, res)
    if (!c) return
    const id = typeof req.query.id === 'string' ? req.query.id : ''
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Linha inválida.' })
    const corpo = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
    try {
        return res.status(200).json(await alterarNoDicionario({ tenantId: c.tenantId }, c.caller.user_id, id, { expressao: corpo.expressao, referencia: corpo.referencia, ativo: corpo.ativo }))
    } catch (e) { return responder(res, e) }
}

/** GET ?tipo=: a lista do catalogo de onde a tela escolhe a referencia. */
export async function rotaDasReferenciasDoDicionario(escopo: EscopoDoDicionario, req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
    const c = await chamador(escopo, req, res)
    if (!c) return
    if (!ehTipoDoDicionario(req.query.tipo)) return res.status(400).json({ error: 'Diga o tipo.' })
    try { return res.status(200).json(await opcoesDeReferencia(req.query.tipo, c.tenantId)) } catch (e) { return responder(res, e) }
}
