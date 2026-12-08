/**
 * O DICIONARIO DO AGENTE, do lado do servidor (pedido 0060, 28/11/2026; migracao 20261128000001, PENDENTE ate o dono do produto aplicar).
 * Tudo por `service_role`: o escopo e conferido AQUI, nunca pelo corpo da requisicao — o geral (`tenant_id` nulo) so o super admin escreve; o da
 * empresa so o admin dela, e o `tenant_id` e sempre o do chamador. A referencia tem de EXISTIR no catalogo (conferida na gravacao, com a lista que a
 * tela oferece). Desativa, nunca apaga: nenhuma funcao daqui faz DELETE. Sem a tabela, a leitura devolve "sem migracao" e o agente segue como hoje.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { derivarTabelasDaConta, principaisDaConta } from '@/lib/atendimentos-ia/tabelas-da-conta'
import {
    fraseDaExpressaoRepetida, fraseDaReferenciaForaDoCatalogo, FRASE_SEM_MIGRACAO_DO_DICIONARIO, normalizarExpressao,
    type CorpoDoDicionario, type LinhaDoDicionario, type TipoDoDicionario,
} from '@/utils/atendimentos-ia-dicionario'

export const TABELA_DO_DICIONARIO = 'orcamentista_dicionario'
const COLUNAS = 'id, tenant_id, tipo, expressao, expressao_normalizada, referencia, ativo, criado_por, criado_em, atualizado_em'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabaseAdmin as any
const semTabela = (e: { code?: string } | null | undefined) => e?.code === '42P01' || e?.code === 'PGRST205'

export class ErroDoDicionario extends Error {
    constructor(readonly status: number, mensagem: string) { super(mensagem) }
}

export type LeituraDoDicionario = { ok: true; linhas: LinhaDoDicionario[] } | { ok: false; motivo: 'sem_migracao' | 'falhou'; detalhe: string }

/** As linhas ATIVAS que valem para a empresa: as dela e as gerais. Sem a tabela: `sem_migracao` (o agente segue como hoje). */
export async function lerDicionarioDaConta(tenantId: string): Promise<LeituraDoDicionario> {
    // 07/12/2026 (dono do produto): o Dicionário deixa de existir — o agente não o lê mais (a tabela some na etapa 2). Sem linha, o agente segue
    // como antes dele (vidro e cor pelo leitor de atributos e pelo modelo conferido; tipologia pelo catálogo)
    if (tenantId !== '') return { ok: true, linhas: [] }
    // duas leituras (o geral e o da empresa), e nenhuma filtra o escopo por texto livre: o tenant e sempre o do chamador
    const [geral, daEmpresa] = await Promise.all([
        db().from(TABELA_DO_DICIONARIO).select(COLUNAS).eq('ativo', true).is('tenant_id', null).limit(5000),
        db().from(TABELA_DO_DICIONARIO).select(COLUNAS).eq('ativo', true).eq('tenant_id', tenantId).limit(5000),
    ])
    const erro = geral.error ?? daEmpresa.error
    if (erro) return semTabela(erro) ? { ok: false, motivo: 'sem_migracao', detalhe: FRASE_SEM_MIGRACAO_DO_DICIONARIO } : { ok: false, motivo: 'falhou', detalhe: `${TABELA_DO_DICIONARIO}: ${erro.code ?? erro.message}` }
    return { ok: true, linhas: [...((geral.data ?? []) as LinhaDoDicionario[]), ...((daEmpresa.data ?? []) as LinhaDoDicionario[])] }
}

/** A lista das telas: o escopo (geral ou a empresa), o tipo e a busca (por pedaco da expressao ou da referencia, sem acento nem caixa), as inativas tambem. */
export async function listarDoDicionario(escopo: { tenantId: string | null }, filtro: { tipo?: TipoDoDicionario | null; busca?: string | null }): Promise<LinhaDoDicionario[]> {
    let q = db().from(TABELA_DO_DICIONARIO).select(COLUNAS)
    q = escopo.tenantId === null ? q.is('tenant_id', null) : q.eq('tenant_id', escopo.tenantId)
    if (filtro.tipo) q = q.eq('tipo', filtro.tipo)
    const r = await q.order('tipo', { ascending: true }).order('expressao_normalizada', { ascending: true }).limit(5000)
    if (r.error) {
        if (semTabela(r.error)) throw new ErroDoDicionario(503, FRASE_SEM_MIGRACAO_DO_DICIONARIO)
        throw new ErroDoDicionario(500, 'Não foi possível ler o dicionário.')
    }
    const linhas = (r.data ?? []) as LinhaDoDicionario[]
    const busca = filtro.busca ? normalizarExpressao(filtro.busca) : ''
    return busca === '' ? linhas : linhas.filter((l) => l.expressao_normalizada.includes(busca) || normalizarExpressao(l.referencia).includes(busca))
}

export type OpcaoDeReferencia = { referencia: string; descricao: string | null }

/** A lista do CATALOGO de onde a tela escolhe a referencia (e contra a qual a gravacao confere). Geral: o catalogo todo; empresa: o do fornecedor principal (vidro). */
export async function opcoesDeReferencia(tipo: TipoDoDicionario, tenantId: string | null): Promise<OpcaoDeReferencia[]> {
    if (tipo === 'ABERTURA') return [{ referencia: 'porta', descricao: 'Porta (inclui porta-janela)' as string | null }, { referencia: 'janela', descricao: 'Janela' as string | null }]
    if (tipo === 'COR') {
        const r = await db().from('orcamentista_fornecedor_cor').select('nome').eq('grupo', 'PERFIS DE PVC').order('nome')
        if (r.error) throw new ErroDoDicionario(500, 'Não foi possível ler as cores do catálogo.')
        return [...new Set(((r.data ?? []) as Array<{ nome: string }>).map((c) => c.nome))].map((nome) => ({ referencia: nome, descricao: null as string | null }))
    }
    if (tipo === 'TIPOLOGIA') {
        const motores = await db().from('orcamentista_motor').select('id').is('arquivado_em', null)
        if (motores.error) throw new ErroDoDicionario(500, 'Não foi possível ler os motores do catálogo.')
        const ids = ((motores.data ?? []) as Array<{ id: string }>).map((m) => m.id)
        if (ids.length === 0) return []
        const r = await db().from('orcamentista_motor_tipologia_detalhe').select('tipologia, descricao').in('motor_id', ids).limit(5000)
        if (r.error) throw new ErroDoDicionario(500, 'Não foi possível ler as tipologias do catálogo.')
        const por = new Map<string, string | null>()
        for (const t of (r.data ?? []) as Array<{ tipologia: string; descricao: string | null }>) if (!por.has(t.tipologia)) por.set(t.tipologia, t.descricao)
        return [...por].map(([referencia, descricao]) => ({ referencia, descricao })).sort((a, b) => a.referencia.localeCompare(b.referencia, 'pt-BR', { numeric: true }))
    }
    if (tipo === 'VIDRO') {
        let tabelas: string[]
        if (tenantId === null) {
            const r = await db().from('orcamentista_tabela').select('id').eq('categoria_chave', 'VIDRO').eq('vigente', true)
            if (r.error) throw new ErroDoDicionario(500, 'Não foi possível ler as tabelas de vidro.')
            tabelas = ((r.data ?? []) as Array<{ id: string }>).map((t) => t.id)
        } else {
            const [principais, derivacao] = await Promise.all([principaisDaConta(tenantId, null), derivarTabelasDaConta(tenantId)])
            const principal = principais.principais.get('VIDRO')
            tabelas = principal ? derivacao.tabelas.filter((t) => t.fornecedorId === principal && t.categoria === 'VIDRO' && t.vale).map((t) => t.tabelaId) : []
        }
        if (tabelas.length === 0) return []
        const r = await db().from('orcamentista_tabela_item').select('codigo_wvetro, descricao').in('tabela_id', tabelas).not('codigo_wvetro', 'is', null).limit(5000)
        if (r.error) throw new ErroDoDicionario(500, 'Não foi possível ler os vidros do catálogo.')
        const por = new Map<string, string | null>()
        for (const v of (r.data ?? []) as Array<{ codigo_wvetro: string; descricao: string | null }>) if (!v.codigo_wvetro.startsWith('DUP-') && !por.has(v.codigo_wvetro)) por.set(v.codigo_wvetro, v.descricao)
        return [...por].map(([referencia, descricao]) => ({ referencia, descricao })).sort((a, b) => a.referencia.localeCompare(b.referencia, 'pt-BR', { numeric: true }))
    }
    return [] // ACIONAMENTO: ainda não há lista no catálogo
}

async function conferirReferencia(tipo: TipoDoDicionario, referencia: string, tenantId: string | null): Promise<void> {
    if (tipo === 'ACIONAMENTO') throw new ErroDoDicionario(400, 'Ainda não há lista de acionamentos no catálogo: o dicionário de acionamento será aberto quando houver.')
    const opcoes = await opcoesDeReferencia(tipo, tenantId)
    if (!opcoes.some((o) => o.referencia === referencia)) throw new ErroDoDicionario(400, fraseDaReferenciaForaDoCatalogo(tipo, referencia))
}

const traduzir = (e: { code?: string; message?: string }): never => {
    if (e.code === '23505') throw new ErroDoDicionario(409, 'Essa expressão já está ativa neste dicionário.')
    if (e.code === '42501') throw new ErroDoDicionario(403, 'Sem permissão para alterar este dicionário.')
    if (semTabela(e)) throw new ErroDoDicionario(503, FRASE_SEM_MIGRACAO_DO_DICIONARIO)
    throw new ErroDoDicionario(500, 'Não foi possível gravar o dicionário.')
}

/** Cria a linha no escopo dado (o geral: `tenantId` nulo; o da empresa: o do chamador). A referencia tem de existir no catalogo; a expressao ativa e unica no escopo e tipo. */
export async function criarNoDicionario(escopo: { tenantId: string | null }, por: string, corpo: CorpoDoDicionario): Promise<LinhaDoDicionario> {
    await conferirReferencia(corpo.tipo, corpo.referencia, escopo.tenantId)
    const norma = normalizarExpressao(corpo.expressao)
    let q = db().from(TABELA_DO_DICIONARIO).select('id, referencia').eq('tipo', corpo.tipo).eq('expressao_normalizada', norma).eq('ativo', true)
    q = escopo.tenantId === null ? q.is('tenant_id', null) : q.eq('tenant_id', escopo.tenantId)
    const igual = await q.limit(1)
    if (igual.error) return traduzir(igual.error)
    if ((igual.data ?? []).length > 0) throw new ErroDoDicionario(409, fraseDaExpressaoRepetida(corpo.expressao, (igual.data as Array<{ referencia: string }>)[0].referencia))
    const r = await db().from(TABELA_DO_DICIONARIO).insert({ tenant_id: escopo.tenantId, tipo: corpo.tipo, expressao: corpo.expressao, referencia: corpo.referencia, ativo: true, criado_por: por }).select(COLUNAS).single()
    if (r.error || !r.data) return traduzir(r.error ?? {})
    return r.data as LinhaDoDicionario
}

export type MudancaDoDicionario = { expressao?: unknown; referencia?: unknown; ativo?: unknown }

/** Edita a expressao, a referencia ou desativa/reativa (nunca apaga). A linha tem de ser DO escopo do chamador (a de outro escopo e 404, nunca 403: nao diz que existe). */
export async function alterarNoDicionario(escopo: { tenantId: string | null }, por: string, id: string, m: MudancaDoDicionario): Promise<LinhaDoDicionario> {
    let q = db().from(TABELA_DO_DICIONARIO).select(COLUNAS).eq('id', id)
    q = escopo.tenantId === null ? q.is('tenant_id', null) : q.eq('tenant_id', escopo.tenantId)
    const atual = await q.maybeSingle()
    if (atual.error) return traduzir(atual.error)
    if (!atual.data) throw new ErroDoDicionario(404, 'Linha do dicionário não encontrada.')
    const l = atual.data as LinhaDoDicionario
    const mudanca: Record<string, unknown> = {}
    if (m.expressao !== undefined) {
        const e = typeof m.expressao === 'string' ? m.expressao.trim().replace(/\s+/g, ' ') : ''
        if (e === '' || e.length > 120) throw new ErroDoDicionario(400, 'A expressão tem de ter de 1 a 120 caracteres.')
        mudanca.expressao = e
    }
    if (m.referencia !== undefined) {
        const r = typeof m.referencia === 'string' ? m.referencia.trim() : ''
        if (r === '') throw new ErroDoDicionario(400, 'Escolha a referência do catálogo.')
        await conferirReferencia(l.tipo, r, escopo.tenantId)
        mudanca.referencia = r
    }
    if (m.ativo !== undefined) {
        if (typeof m.ativo !== 'boolean') throw new ErroDoDicionario(400, 'ativo é verdadeiro ou falso.')
        mudanca.ativo = m.ativo
    }
    if (Object.keys(mudanca).length === 0) throw new ErroDoDicionario(400, 'Nada a alterar.')
    const nova = normalizarExpressao(String(mudanca.expressao ?? l.expressao))
    const fica = (mudanca.ativo ?? l.ativo) === true
    if (fica) {
        let c = db().from(TABELA_DO_DICIONARIO).select('id, referencia').eq('tipo', l.tipo).eq('expressao_normalizada', nova).eq('ativo', true).neq('id', id)
        c = escopo.tenantId === null ? c.is('tenant_id', null) : c.eq('tenant_id', escopo.tenantId)
        const igual = await c.limit(1)
        if (igual.error) return traduzir(igual.error)
        if ((igual.data ?? []).length > 0) throw new ErroDoDicionario(409, fraseDaExpressaoRepetida(String(mudanca.expressao ?? l.expressao), (igual.data as Array<{ referencia: string }>)[0].referencia))
    }
    let u = db().from(TABELA_DO_DICIONARIO).update({ ...mudanca, atualizado_por: por }).eq('id', id)
    u = escopo.tenantId === null ? u.is('tenant_id', null) : u.eq('tenant_id', escopo.tenantId)
    const r = await u.select(COLUNAS)
    if (r.error) return traduzir(r.error)
    if ((r.data ?? []).length !== 1) throw new ErroDoDicionario(500, 'A alteração não atingiu exatamente uma linha; nada foi gravado.')
    return (r.data as LinhaDoDicionario[])[0]
}

/**
 * 0073 — O QUE O AGENTE APRENDEU: a resolução que deu certo pelo leitor de atributos ou pelo modelo vira linha NOVA no dicionário da EMPRESA, para não
 * depender do modelo de novo. Marcada "aprendida" pelo autor ausente (`criado_por` nulo: só o agente grava assim; o PO revisa na tela e, ao editar, a
 * linha passa a ter autor). Não substitui a que existe (a expressão ativa repetida é ignorada) e NUNCA derruba a conversa: toda falha é só falso.
 */
export async function aprenderNoDicionario(tenantId: string, tipo: TipoDoDicionario, expressao: string, referencia: string): Promise<boolean> {
    // 07/12/2026: o agente não grava mais no dicionário
    if (tenantId !== '') return false
    try {
        const exp = expressao.trim().replace(/\s+/g, ' ')
        if (exp === '' || exp.length > 120 || referencia.trim() === '') return false
        const r = await db().from(TABELA_DO_DICIONARIO).insert({ tenant_id: tenantId, tipo, expressao: exp, referencia: referencia.trim(), ativo: true, criado_por: null })
        return !r.error
    } catch {
        return false
    }
}

/**
 * 0076 — A LISTA CANÔNICA DE COR: os nomes do fornecedor (`orcamentista_fornecedor_cor`, grupo PERFIS DE PVC), contra a qual a cor do item é resolvida e
 * gravada. Nunca lança: sem a lista (falha ou tabela ausente) devolve vazio, e a conversa segue como antes (a cor que a lista da empresa aceita).
 */
export async function lerCoresCanonicas(): Promise<string[]> {
    try {
        const r = await db().from('orcamentista_fornecedor_cor').select('nome').eq('grupo', 'PERFIS DE PVC').order('nome')
        if (r.error) return []
        return [...new Set(((r.data ?? []) as Array<{ nome: string | null }>).map((c) => String(c.nome ?? '').trim()).filter((n) => n !== ''))]
    } catch {
        return []
    }
}
