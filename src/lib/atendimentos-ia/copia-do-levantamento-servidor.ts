/**
 * 0083 — a gravação da CÓPIA do levantamento N: um levantamento NOVO (o próximo número da empresa, que o banco dá), do remetente que pediu, com os
 * itens do N inteiros (tipologia, medidas, quantidade, vidro, vidro_codigo, escolhas, ambientes, obs, família, motor…), e a cor trocada quando pedida.
 * O N não é tocado: só leitura nele. Todo acesso leva o tenant; quem não é admin só copia o que é dele.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { normalizarNome } from './nome-do-levantamento'
import { palhetaNaTrocaDeCor } from './fronteira-das-escolhas'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabaseAdmin as any
/** As colunas que NÃO vão para a cópia: a identidade, o dono, o estado e os carimbos. */
const FORA_DO_LEVANTAMENTO = new Set(['id', 'numero', 'nome', 'nome_normalizado', 'estado', 'remetente_id', 'criado_em', 'atualizado_em', 'tenant_id'])
const FORA_DO_ITEM = new Set(['id', 'levantamento_id', 'tenant_id', 'criado_em', 'atualizado_em'])
const sem = (linha: Record<string, unknown>, fora: Set<string>) => Object.fromEntries(Object.entries(linha).filter(([k]) => !fora.has(k)))

export type CopiaFeita = { ok: true; origem: { numero: number; nome: string }; novo: { id: string; numero: number; nome: string }; itens: number; palheta: 'aluminio' | 'padrao' | null }
export type CopiaRecusada = { ok: false; motivo: 'INEXISTENTE' | 'SEM_ITENS' }

export async function copiarLevantamento(args: {
    tenantId: string; remetenteId: string; admin: boolean; numero: number; cor: string | null; soItens: number[] | null
}): Promise<CopiaFeita | CopiaRecusada> {
    const { tenantId, remetenteId, admin, numero, cor, soItens } = args
    let q = db().from('orcamentista_levantamento').select('*').eq('tenant_id', tenantId).eq('numero', numero)
    if (!admin) q = q.eq('remetente_id', remetenteId)
    const o = await q.maybeSingle()
    if (o.error) throw new Error(`cópia do levantamento: ${o.error.message}`)
    if (!o.data) return { ok: false, motivo: 'INEXISTENTE' }
    const origem = o.data as Record<string, unknown>
    const it = await db().from('orcamentista_levantamento_item').select('*').eq('tenant_id', tenantId).eq('levantamento_id', origem.id).order('ordem', { ascending: true })
    if (it.error) throw new Error(`cópia do levantamento: ${it.error.message}`)
    const itens = (it.data ?? []) as Array<Record<string, unknown>>
    if (itens.length === 0) return { ok: false, motivo: 'SEM_ITENS' }
    // o nome é único por empresa (índice do banco): "<nome> - <COR>", ou "<nome> - cópia" sem cor; se já existe (a segunda cópia), "… 2", "… 3"
    const base = `${String(origem.nome)} - ${cor ?? 'cópia'}`
    let nome = base
    for (let k = 2; k < 50; k++) {
        const existe = await db().from('orcamentista_levantamento').select('id').eq('tenant_id', tenantId).eq('nome_normalizado', normalizarNome(nome)).limit(1)
        if (existe.error) throw new Error(`cópia do levantamento: ${existe.error.message}`)
        if ((existe.data ?? []).length === 0) break
        nome = `${base} ${k}`
    }
    const novo = await db().from('orcamentista_levantamento')
        .insert({ ...sem(origem, FORA_DO_LEVANTAMENTO), tenant_id: tenantId, remetente_id: remetenteId, nome, nome_normalizado: normalizarNome(nome), estado: origem.estado })
        .select('id, numero').single()
    if (novo.error || !novo.data) throw new Error(`cópia do levantamento: ${novo.error?.message ?? 'sem linha'}`)
    const novoId = String((novo.data as { id: string }).id)
    // 0085: a cor nova vence a palheta herdada — cor não branca: PP 37/57 → 45; BRANCO: PP 45 sai (volta ao padrão PVC)
    let palheta: 'aluminio' | 'padrao' | null = null
    const linhas = itens.map((i) => {
        const trocaCor = cor !== null && (soItens === null || soItens.includes(Number(i.ordem)))
        const base: Record<string, unknown> = { ...sem(i, FORA_DO_ITEM), tenant_id: tenantId, levantamento_id: novoId }
        if (!trocaCor) return base
        base.cor_perfil = cor
        const esc = i.escolhas && typeof i.escolhas === 'object' && !Array.isArray(i.escolhas) ? (i.escolhas as Record<string, number | null>) : null
        const r = palhetaNaTrocaDeCor(esc, cor)
        if (r.mudou) { base.escolhas = r.escolhas; palheta = palheta ?? r.mudou }
        return base
    })
    const ins = await db().from('orcamentista_levantamento_item').insert(linhas)
    if (ins.error) throw new Error(`cópia do levantamento: ${ins.error.message}`)
    return { ok: true, origem: { numero, nome: String(origem.nome) }, novo: { id: novoId, numero: Number((novo.data as { numero: number }).numero), nome }, itens: linhas.length, palheta }
}
