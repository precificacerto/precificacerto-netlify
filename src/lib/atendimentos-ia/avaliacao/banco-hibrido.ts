/**
 * O BANCO HÍBRIDO DA AVALIAÇÃO DO AGENTE (etapa 0, 08/12/2026). Usado SÓ pelo executor da avaliação (`scripts/avaliacao-do-agente/`), nunca pela
 * aplicação.
 *
 * O problema: o agente monta o prompt a partir de ~80 mil linhas de configuração da conta (motores, tipologias, variáveis, tabelas) e grava a conversa
 * e o levantamento a cada turno. Para rodar o agente DE VERDADE contra um caso real, a configuração tem de ser a de produção, e nenhuma gravação pode
 * chegar a produção (o assistente só lê o banco de produção — CLAUDE.md).
 *
 * A solução, com o mesmo formato do cliente `supabaseAdmin`:
 *   - as TABELAS DA CONVERSA (as que o atendimento grava: conversa, mensagem, levantamento, itens, pergunta em aberto, orçamento…) moram EM MEMÓRIA,
 *     começam vazias (ou com a semente do caso) e recebem toda leitura e escrita delas;
 *   - todas as outras são LIDAS de produção pelo cliente real;
 *   - TODA escrita (insert, update, upsert, delete) e todo `rpc` fora das tabelas da conversa é RECUSADA aqui, antes da rede, e registrada em
 *     `escritasBloqueadas` — a avaliação nunca grava em produção, nem por engano;
 *   - o Storage é em memória.
 * O construtor de consultas em memória cobre o que o código do agente usa (eq, neq, in, is, not is null, gte/lte/gt/lt, ilike, contains, order,
 * limit, range, single, maybeSingle, select com count) e recusa em voz alta o que não conhece.
 */
import { randomUUID } from 'node:crypto'

type Linha = Record<string, unknown>
type Resultado = { data: unknown; error: { code?: string; message: string } | null; count?: number | null }

export const TABELAS_DA_CONVERSA = [
    'orcamentista_conversa', 'orcamentista_mensagem', 'orcamentista_levantamento', 'orcamentista_levantamento_item',
    'orcamentista_levantamento_item_historico', 'orcamentista_levantamento_contador', 'orcamentista_pergunta_em_aberto',
    'orcamentista_tentativa_desconhecida', 'orcamentista_pre_definicao', 'orcamentista_orcamento', 'orcamentista_orcamento_item',
    'orcamentista_orcamento_item_material', 'orcamentista_orcamento_item_peca', 'orcamentista_orcamento_falta', 'orcamentista_orcamento_arquivo',
    'orcamentista_orcamento_valor_aproximado', 'admin_notifications', 'recurrence_dispatch_queue',
] as const

export type EscritaBloqueada = { tabela: string; operacao: string }

/**
 * A SOBREPOSIÇÃO DE LEITURA (08/12/2026): o texto de uma migração que ainda não está em produção, medido NA RODADA sem escrever nada. A linha lida
 * de produção da `tabela` que casa com `onde` sai com os `campos` trocados, em memória; o banco não é tocado. Ex.: a seção CROQUI/UNICO de
 * `orcamentista_agente_secao` com o texto da migração nova. Uma sobreposição que não casou com linha nenhuma fica em `aplicadas` zero: o executor
 * a confere, para a rodada não medir o texto de antes achando que mede o novo.
 */
export type Sobreposicao = { tabela: string; onde: Record<string, unknown>; campos: Record<string, unknown>; aplicadas: number }

export type BancoHibrido = {
    cliente: unknown
    memoria: Record<string, Linha[]>
    escritasBloqueadas: EscritaBloqueada[]
    storage: Map<string, Uint8Array>
}

const ERRO_DA_TRAVA = (tabela: string, op: string) => ({ code: 'AVALIACAO', message: `avaliação: ${op} em ${tabela} recusado — a avaliação só lê produção` })

/** As colunas simples de um select ("a, b, c"); com relação embutida ou "*", null (a linha inteira). */
function colunasSimples(c: string | undefined): string[] | null {
    if (!c || c.trim() === '*' || /[()*:!]/.test(c)) return null
    return c.split(',').map((x) => x.trim()).filter(Boolean)
}

function compara(x: unknown, y: unknown): number {
    if (x === y) return 0
    if (x === null || x === undefined) return 1
    if (y === null || y === undefined) return -1
    if (typeof x === 'number' && typeof y === 'number') return x - y
    return String(x) < String(y) ? -1 : 1
}

/** Os padrões das colunas que o banco dá na inserção (o que o código do agente lê de volta). */
function completarNaInsercao(tabela: string, l: Linha, linhas: Linha[]): Linha {
    const agora = new Date(Date.now() + linhas.length).toISOString()
    const nova: Linha = { id: randomUUID(), criado_em: agora, ...l }
    if (tabela === 'orcamentista_levantamento') {
        const doTenant = linhas.filter((x) => x.tenant_id === nova.tenant_id)
        nova.numero ??= doTenant.reduce((m, x) => Math.max(m, Number(x.numero) || 0), 0) + 1
        nova.atualizado_em ??= agora
    }
    if (tabela === 'orcamentista_levantamento_item') {
        nova.atualizado_em ??= agora
    }
    return nova
}

function consultaEmMemoria(memoria: Record<string, Linha[]>, tabela: string) {
    const predicados: Array<(l: Linha) => boolean> = []
    const ordem: Array<{ coluna: string; asc: boolean }> = []
    let limite: number | null = null
    let faixa: [number, number] | null = null
    let colunas: string[] | null = null
    let contar = false
    let soCabeca = false
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select'
    let carga: Linha | Linha[] | null = null
    let conflito: string[] | null = null
    let devolve = false
    let um: 'single' | 'maybe' | null = null

    const linhas = () => (memoria[tabela] ??= [])
    const casa = (l: Linha) => predicados.every((p) => p(l))
    const projetar = (l: Linha) => (colunas ? Object.fromEntries(colunas.map((c) => [c, l[c] ?? null])) : { ...l })

    const executar = (): Resultado => {
        let afetadas: Linha[] = []
        if (op === 'insert' || op === 'upsert') {
            const novas = (Array.isArray(carga) ? carga : [carga as Linha])
            for (const n of novas) {
                const existente = op === 'upsert' && conflito ? linhas().find((x) => conflito!.every((c) => x[c] === n[c])) : undefined
                if (existente) { Object.assign(existente, n); afetadas.push(existente); continue }
                const l = completarNaInsercao(tabela, n, linhas())
                linhas().push(l)
                afetadas.push(l)
            }
        } else if (op === 'update') {
            afetadas = linhas().filter(casa)
            for (const l of afetadas) Object.assign(l, carga)
        } else if (op === 'delete') {
            afetadas = linhas().filter(casa)
            memoria[tabela] = linhas().filter((l) => !afetadas.includes(l))
        } else {
            afetadas = linhas().filter(casa)
            if (ordem.length) afetadas = [...afetadas].sort((a, b) => ordem.reduce((r, o) => r || compara(a[o.coluna], b[o.coluna]) * (o.asc ? 1 : -1), 0))
        }
        const total = afetadas.length
        if (op === 'select') {
            if (faixa) afetadas = afetadas.slice(faixa[0], faixa[1] + 1)
            if (limite !== null) afetadas = afetadas.slice(0, limite)
        }
        const visiveis = op === 'select' || devolve ? afetadas.map(projetar) : null
        if (um) {
            const lista = visiveis ?? []
            if (lista.length > 1) return { data: null, error: { code: 'PGRST116', message: `${tabela}: mais de uma linha` } }
            if (lista.length === 0 && um === 'single') return { data: null, error: { code: 'PGRST116', message: `${tabela}: nenhuma linha` } }
            return { data: lista[0] ?? null, error: null }
        }
        return { data: soCabeca ? null : visiveis, error: null, ...(contar ? { count: total } : {}) }
    }

    const q: Record<string, unknown> = {}
    const filtro = (f: (l: Linha) => boolean) => { predicados.push(f); return q }
    q.select = (c?: string, o?: { count?: string; head?: boolean }) => {
        if (op !== 'select') devolve = true
        colunas = colunasSimples(c)
        contar = o?.count === 'exact'
        soCabeca = o?.head === true
        return q
    }
    q.insert = (v: Linha | Linha[]) => { op = 'insert'; carga = v; return q }
    q.upsert = (v: Linha | Linha[], o?: { onConflict?: string }) => { op = 'upsert'; carga = v; conflito = o?.onConflict ? o.onConflict.split(',').map((x) => x.trim()) : null; return q }
    q.update = (v: Linha) => { op = 'update'; carga = v; return q }
    q.delete = () => { op = 'delete'; return q }
    q.eq = (c: string, v: unknown) => filtro((l) => l[c] === v)
    q.neq = (c: string, v: unknown) => filtro((l) => l[c] !== v)
    q.in = (c: string, vs: unknown[]) => filtro((l) => vs.includes(l[c]))
    q.is = (c: string, v: unknown) => filtro((l) => (l[c] ?? null) === v)
    q.gte = (c: string, v: unknown) => filtro((l) => compara(l[c], v) >= 0 && l[c] != null)
    q.gt = (c: string, v: unknown) => filtro((l) => compara(l[c], v) > 0 && l[c] != null)
    q.lte = (c: string, v: unknown) => filtro((l) => compara(l[c], v) <= 0 && l[c] != null)
    q.lt = (c: string, v: unknown) => filtro((l) => compara(l[c], v) < 0 && l[c] != null)
    q.ilike = (c: string, padrao: string) => {
        const re = new RegExp(`^${padrao.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, 'i')
        return filtro((l) => typeof l[c] === 'string' && re.test(l[c] as string))
    }
    q.contains = (c: string, vs: unknown[]) => filtro((l) => Array.isArray(l[c]) && vs.every((v) => (l[c] as unknown[]).includes(v)))
    q.not = (c: string, operador: string, v: unknown) => {
        if (operador !== 'is' || v !== null) throw new Error(`banco híbrido: .not(${c}, ${operador}) não suportado em ${tabela}`)
        return filtro((l) => l[c] !== null && l[c] !== undefined)
    }
    q.order = (c: string, o?: { ascending?: boolean }) => { ordem.push({ coluna: c, asc: o?.ascending !== false }); return q }
    q.limit = (n: number) => { limite = n; return q }
    q.range = (de: number, ate: number) => { faixa = [de, ate]; return q }
    q.single = () => { um = 'single'; return Promise.resolve(executar()) }
    q.maybeSingle = () => { um = 'maybe'; return Promise.resolve(executar()) }
    q.then = (ok: (r: Resultado) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve().then(executar).then(ok, erro)
    return q
}

/** O construtor de consulta real, com o resultado passado pela sobreposição: cada método encadeado devolve o mesmo invólucro; o `then` troca os campos. */
function comSobreposicao(construtor: unknown, sobre: Sobreposicao[]): unknown {
    const trocar = (l: unknown) => {
        if (!l || typeof l !== 'object') return l
        const linha = l as Linha
        let saida = linha
        for (const s of sobre) {
            if (!Object.entries(s.onde).every(([c, v]) => linha[c] === v)) continue
            saida = { ...saida, ...Object.fromEntries(Object.keys(s.campos).filter((c) => c in linha).map((c) => [c, s.campos[c]])) }
            s.aplicadas += 1
        }
        return saida
    }
    const envolver = (alvo: unknown): unknown => new Proxy(alvo as object, {
        get(o, prop) {
            const v = (o as Record<string | symbol, unknown>)[prop]
            if (prop === 'then') {
                return (ok?: (r: unknown) => unknown, erro?: (e: unknown) => unknown) => (o as PromiseLike<Resultado>).then((r) => {
                    if (r && Array.isArray(r.data)) return { ...r, data: r.data.map(trocar) }
                    if (r && r.data && typeof r.data === 'object') return { ...r, data: trocar(r.data) }
                    return r
                }).then(ok, erro)
            }
            if (typeof v !== 'function') return v
            return (...a: unknown[]) => {
                const r = (v as (...x: unknown[]) => unknown).apply(o, a)
                return r && typeof r === 'object' ? envolver(r) : r
            }
        },
    })
    return envolver(construtor)
}

/** A consulta de PRODUÇÃO: leitura pelo cliente real; escrita recusada antes da rede. */
function consultaDeProducao(real: { from: (t: string) => Record<string, (...a: unknown[]) => unknown> }, tabela: string, bloqueadas: EscritaBloqueada[], sobre: Sobreposicao[] = []) {
    const recusar = (operacao: string) => {
        bloqueadas.push({ tabela, operacao })
        // o mesmo formato encadeável: qualquer filtro depois devolve a recusa
        const r: Record<string, unknown> = {}
        const resultado: Resultado = { data: null, error: ERRO_DA_TRAVA(tabela, operacao) }
        for (const m of ['select', 'eq', 'neq', 'in', 'is', 'match', 'gte', 'lte', 'order', 'limit']) r[m] = () => r
        r.single = () => Promise.resolve(resultado)
        r.maybeSingle = () => Promise.resolve(resultado)
        r.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve(resultado).then(ok, erro)
        return r
    }
    return {
        select: (...a: unknown[]) => (sobre.length ? comSobreposicao(real.from(tabela).select(...a), sobre) : real.from(tabela).select(...a)),
        insert: () => recusar('insert'),
        update: () => recusar('update'),
        upsert: () => recusar('upsert'),
        delete: () => recusar('delete'),
    }
}

export function criarBancoHibrido(real: unknown, semente: Record<string, Linha[]> = {}, sobreposicoes: Sobreposicao[] = []): BancoHibrido {
    const memoria: Record<string, Linha[]> = Object.fromEntries(TABELAS_DA_CONVERSA.map((t) => [t, (semente[t] ?? []).map((l) => ({ ...l }))]))
    const escritasBloqueadas: EscritaBloqueada[] = []
    const storage = new Map<string, Uint8Array>()
    const daConversa = new Set<string>(TABELAS_DA_CONVERSA)
    const cliente = {
        from: (tabela: string) => (daConversa.has(tabela)
            ? consultaEmMemoria(memoria, tabela)
            : consultaDeProducao(real as Parameters<typeof consultaDeProducao>[0], tabela, escritasBloqueadas, sobreposicoes.filter((x) => x.tabela === tabela))),
        rpc: (nome: string) => {
            escritasBloqueadas.push({ tabela: `rpc:${nome}`, operacao: 'rpc' })
            return Promise.resolve<Resultado>({ data: null, error: ERRO_DA_TRAVA(nome, 'rpc') })
        },
        storage: {
            from: (bucket: string) => ({
                upload: async (caminho: string, bytes: Uint8Array): Promise<Resultado> => { storage.set(`${bucket}/${caminho}`, new Uint8Array(bytes)); return { data: { path: caminho }, error: null } },
                download: async (caminho: string): Promise<Resultado> => {
                    const b = storage.get(`${bucket}/${caminho}`)
                    return b ? { data: new Blob([new Uint8Array(b)]), error: null } : { data: null, error: { message: 'objeto ausente (avaliação)' } }
                },
                remove: async (): Promise<Resultado> => ({ data: [], error: null }),
                createSignedUrl: async (caminho: string): Promise<Resultado> => ({ data: { signedUrl: `memoria://${bucket}/${caminho}` }, error: null }),
            }),
        },
    }
    return { cliente, memoria, escritasBloqueadas, storage }
}
