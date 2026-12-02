/**
 * Atendimentos I.A. — as TABELAS DA CONTA, DERIVADAS da base de conhecimento. SÓ SERVIDOR (`service_role`).
 *
 * ══ A DECISÃO (dono do produto, 26/10/2026) ══
 * "Tabelas em uso" saiu da tela da conta. As tabelas de uma conta são as tabelas dos fornecedores que a base
 * de conhecimento DELA vincula (matéria-prima → categoria → fornecedores: `orcamentista_mp_categoria` e
 * `orcamentista_mp_categoria_fornecedor`, filtradas pelo tenant). Não há segunda escolha a fazer.
 *
 * `orcamentista_conta_tabela` deixou de ser lida e escrita, e FICA no banco, parada, com as FKs e as
 * policies — apagar é decisão do dono do produto. A proteção que o RESTRICT dela dava (não excluir tabela
 * em uso) mudou de lugar: a rota da tabela confere o uso DERIVADO (`contasQueVinculam`) antes de apagar.
 *
 * ══ QUAL TABELA VALE — por (fornecedor, família, CATEGORIA) ══
 * A chave ganhou a categoria em 27/10/2026 (migração 20261027000006): Perfil, Reforço e Acessórios da Wolff são três tabelas e
 * podem ser vigentes ao mesmo tempo, uma por categoria. A tabela SEM categoria (as de antes) é um grupo à parte, como sempre foi.
 *   - UMA tabela no grupo: ela vale, marcada ou não — não há o que escolher;
 *   - MAIS de uma: vale a VIGENTE (`orcamentista_tabela.vigente`, no máximo uma por grupo, pelo índice único
 *     `orcamentista_tabela_uma_vigente` sobre (fornecedor, família, categoria)). Nenhuma marcada: nenhuma vale, e o grupo vai para
 *     `paresSemVigente` — quem usa a derivação recusa nomeando. O sistema não escolhe "a mais recente".
 * `vigente` só decide o que um levantamento NOVO usa: o antigo aponta a tabela dele em
 * `orcamentista_levantamento_item.tabela_id`. A `vigencia` é só texto, e não é lida aqui.
 *
 * ══ A TABELA É SÓ PREÇO (PR D, dono do produto, 02/11/2026) ══
 * Até o PR D, a contagem de `orcamentista_motor_tipologia_detalhe` POR `tabela_id` dizia se a tabela "tinha motor" e entrava na
 * conversa. O motor passou a vir da FAMÍLIA (as etapas da base de conhecimento → `motor_id`, `motor-da-familia.ts`), e a contagem é
 * por `motor_id`, lá. Esta derivação não conta tipologias: ela só diz quais tabelas de PREÇO a conta tem e qual vale.
 */
import { supabaseAdmin } from '@/supabase/admin'

export class FalhaNaDerivacao extends Error {
    constructor(public onde: string, public codigo: string | null) { super(`leitura de ${onde}`) }
}

// O cliente admin não tem os tipos destas tabelas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Linha = Record<string, any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabaseAdmin as any

async function ler(onde: string, p: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<Linha[]> {
    const { data, error } = await p
    if (error) throw new FalhaNaDerivacao(onde, error.code ?? null)
    return (data ?? []) as Linha[]
}

export type TabelaDaConta = {
    tabelaId: string
    fornecedorId: string
    fornecedor: string
    /** O RÓTULO da família, do catálogo; null quando a tabela não a informa. */
    familia: string | null
    /** A CHAVE da família (a que `orcamentista_materia_prima.familia` e `orcamentista_motor_familia.familia` guardam); null quando não informada. */
    familiaChave: string | null
    /** A chave da categoria da tabela (20261027000005); null = a tabela de antes, sem categoria. */
    categoria: string | null
    arquivo_nome: string
    vigente: boolean
    /** As categorias da base de conhecimento pelas quais a conta vincula o fornecedor, em ordem. */
    categorias: string[]
    /** É a tabela que um levantamento NOVO usa no grupo (fornecedor, família, categoria). */
    vale: boolean
}
export type FornecedorSemTabela = { fornecedorId: string; fornecedor: string; categorias: string[] }
export type ParSemVigente = { fornecedor: string; familia: string | null; categoria: string | null; arquivos: string[] }
export type DerivacaoDaConta = { tabelas: TabelaDaConta[]; fornecedoresSemTabela: FornecedorSemTabela[]; paresSemVigente: ParSemVigente[] }

/** O fornecedor que o banco não devolveu (a FK impede; o texto não fica vazio se acontecer). */
export const FORNECEDOR_SEM_NOME = '(fornecedor sem nome)'
const porTexto = (a: string, b: string) => a.localeCompare(b, 'pt-BR')

/** fornecedor → as categorias pelas quais ESTA conta o vincula. */
async function vinculosDaConta(tenantId: string): Promise<Map<string, string[]>> {
    // as duas só dependem da conta: vão juntas (04/11/2026)
    const [categorias, vinculos] = await Promise.all([
        ler('orcamentista_mp_categoria', db().from('orcamentista_mp_categoria').select('id, categoria_chave').eq('tenant_id', tenantId)),
        ler('orcamentista_mp_categoria_fornecedor', db().from('orcamentista_mp_categoria_fornecedor').select('mp_categoria_id, fornecedor_id').eq('tenant_id', tenantId)),
    ])
    const chaveDa = new Map(categorias.map((c) => [String(c.id), String(c.categoria_chave)]))
    const porFornecedor = new Map<string, Set<string>>()
    for (const v of vinculos) {
        const chave = chaveDa.get(String(v.mp_categoria_id))
        if (!chave) continue
        const f = String(v.fornecedor_id)
        if (!porFornecedor.has(f)) porFornecedor.set(f, new Set())
        porFornecedor.get(f)!.add(chave)
    }
    return new Map([...porFornecedor].map(([f, cs]) => [f, [...cs].sort(porTexto)]))
}

/**
 * O FORNECEDOR PRINCIPAL DE CADA CATEGORIA desta conta (dono do produto, 12/11/2026, 1.2: "o escopo do insumo é o fornecedor principal da
 * CATEGORIA"): categoria → fornecedor, pelo `principal` de `orcamentista_mp_categoria_fornecedor`. A categoria com DOIS principais (duas
 * matérias-primas que discordam) não entra em `principais`: vai para `ambiguas`, e o insumo dela é falta nomeada — nunca o primeiro.
 *
 * OS SEGUINTES (dono do produto, 14/11/2026, tarefa 0010: "pesquisar na tabela principal; se não, vai para a segunda; se não, vai para a
 * terceira"): categoria → os OUTROS fornecedores dela, em grupos pela `ordem` do cadastro, do menor para o maior. Cada grupo é um degrau da
 * descida; dois fornecedores com a MESMA ordem ficam no mesmo grupo (nenhum é escolhido sobre o outro). O fornecedor que aparece em mais de uma
 * matéria-prima vale pela menor ordem; o principal não entra nos seguintes. A categoria ambígua não tem seguintes: sem principal, não há por
 * onde começar a ordem. Ordem nula vai para o fim, sem inventar posição.
 */
export type PrincipaisDaConta = { principais: Map<string, string>; ambiguas: string[]; seguintes: Map<string, string[][]> }
export async function principaisDaConta(tenantId: string, familia: string | null): Promise<PrincipaisDaConta> {
    // 0102: a conta com DUAS matérias-primas (PVC Wolf e Alumínio VEZA) tem a mesma categoria duas vezes, cada uma com o seu principal. Com a família dita,
    // só valem as categorias da matéria-prima DESSA família — senão Wolf e VEZA viram "dois principais" e o insumo não acha tabela nenhuma. `null` = todas
    // (o vidro padrão e o relatório, que olham a conta inteira).
    const daFamilia = familia === null ? null : new Set((await ler('orcamentista_materia_prima', db().from('orcamentista_materia_prima').select('id').eq('tenant_id', tenantId).eq('familia', familia))).map((m) => String(m.id)))
    const [todasAsCategorias, vinculos] = await Promise.all([
        ler('orcamentista_mp_categoria', db().from('orcamentista_mp_categoria').select('id, categoria_chave, materia_prima_id').eq('tenant_id', tenantId)),
        ler('orcamentista_mp_categoria_fornecedor', db().from('orcamentista_mp_categoria_fornecedor').select('mp_categoria_id, fornecedor_id, principal, ordem').eq('tenant_id', tenantId)),
    ])
    // a conta sem matéria-prima dessa família (cadastro de antes da família na matéria-prima): todas, como sempre foi
    const dela = daFamilia === null || daFamilia.size === 0 ? todasAsCategorias : todasAsCategorias.filter((c) => daFamilia.has(String(c.materia_prima_id)))
    // nenhuma categoria ligada à matéria-prima da família (cadastro sem o vínculo): todas, como sempre foi — a família nunca fica sem fornecedor por isso
    const categorias = dela.length === 0 ? todasAsCategorias : dela
    const chaveDa = new Map(categorias.map((c) => [String(c.id), String(c.categoria_chave)]))
    const porCategoria = new Map<string, Set<string>>()
    for (const v of vinculos) {
        const chave = chaveDa.get(String(v.mp_categoria_id))
        if (!chave || v.principal !== true) continue
        if (!porCategoria.has(chave)) porCategoria.set(chave, new Set())
        porCategoria.get(chave)!.add(String(v.fornecedor_id))
    }
    const principais = new Map<string, string>()
    const ambiguas: string[] = []
    for (const [c, fs] of porCategoria) { if (fs.size === 1) principais.set(c, [...fs][0]); else ambiguas.push(c) }

    // os seguintes: os não principais de cada categoria que tem principal, pela menor ordem de cada fornecedor
    const ordemDe = new Map<string, Map<string, number>>()
    for (const v of vinculos) {
        const chave = chaveDa.get(String(v.mp_categoria_id))
        if (!chave || v.principal === true || !principais.has(chave)) continue
        const f = String(v.fornecedor_id)
        if (f === principais.get(chave)) continue
        const o = typeof v.ordem === 'number' && Number.isFinite(v.ordem) ? v.ordem : Number.POSITIVE_INFINITY
        if (!ordemDe.has(chave)) ordemDe.set(chave, new Map())
        const m = ordemDe.get(chave)!
        m.set(f, Math.min(m.get(f) ?? Number.POSITIVE_INFINITY, o))
    }
    const seguintes = new Map<string, string[][]>()
    for (const [c, m] of ordemDe) {
        const grupos = new Map<number, string[]>()
        for (const [f, o] of m) grupos.set(o, [...(grupos.get(o) ?? []), f].sort(porTexto))
        seguintes.set(c, [...grupos.keys()].sort((a, b) => a - b).map((o) => grupos.get(o)!))
    }
    return { principais, ambiguas: ambiguas.sort(porTexto), seguintes }
}

export async function derivarTabelasDaConta(tenantId: string): Promise<DerivacaoDaConta> {
    const vinculos = await vinculosDaConta(tenantId)
    const fIds = [...vinculos.keys()]
    if (fIds.length === 0) return { tabelas: [], fornecedoresSemTabela: [], paresSemVigente: [] }

    // os fornecedores, as tabelas deles e o catálogo de famílias só dependem dos vínculos: vão juntos (04/11/2026)
    const [fornecedores, linhas, catalogo] = await Promise.all([
        ler('orcamentista_fornecedor', db().from('orcamentista_fornecedor').select('id, nome').in('id', fIds)),
        ler('orcamentista_tabela', db().from('orcamentista_tabela').select('id, fornecedor_id, arquivo_nome, familia, categoria_chave, vigente').in('fornecedor_id', fIds)),
        ler('orcamentista_familia_catalogo', db().from('orcamentista_familia_catalogo').select('chave, rotulo')),
    ])
    const nomeDo = new Map(fornecedores.map((f) => [String(f.id), (f.nome as string | null)?.trim() || FORNECEDOR_SEM_NOME]))
    const nome = (id: string) => nomeDo.get(id) ?? FORNECEDOR_SEM_NOME
    const rotuloDa = new Map(catalogo.map((f) => [String(f.chave), String(f.rotulo)]))

    // o grupo (fornecedor, família, categoria): a família e a categoria sem informar também são um grupo
    const par = (t: Linha) => `${t.fornecedor_id}|${t.familia ?? ''}|${t.categoria_chave ?? ''}`
    const doPar = new Map<string, Linha[]>()
    for (const t of linhas) doPar.set(par(t), [...(doPar.get(par(t)) ?? []), t])
    const vale = (t: Linha) => { const ts = doPar.get(par(t))!; return ts.length === 1 || t.vigente === true }

    const tabelas: TabelaDaConta[] = []
    for (const t of linhas) {
        tabelas.push({
            tabelaId: String(t.id),
            fornecedorId: String(t.fornecedor_id),
            fornecedor: nome(String(t.fornecedor_id)),
            familia: t.familia == null ? null : rotuloDa.get(String(t.familia)) ?? String(t.familia),
            familiaChave: t.familia == null ? null : String(t.familia),
            categoria: t.categoria_chave == null ? null : String(t.categoria_chave),
            arquivo_nome: String(t.arquivo_nome),
            vigente: t.vigente === true,
            categorias: vinculos.get(String(t.fornecedor_id)) ?? [],
            vale: vale(t),
        })
    }
    tabelas.sort((a, b) => porTexto(a.fornecedor, b.fornecedor) || porTexto(a.familia ?? '', b.familia ?? '') || porTexto(a.arquivo_nome, b.arquivo_nome))

    const comTabela = new Set(linhas.map((t) => String(t.fornecedor_id)))
    const fornecedoresSemTabela = fIds
        .filter((f) => !comTabela.has(f))
        .map((f) => ({ fornecedorId: f, fornecedor: nome(f), categorias: vinculos.get(f) ?? [] }))
        .sort((a, b) => porTexto(a.fornecedor, b.fornecedor))

    const paresSemVigente: ParSemVigente[] = []
    const vistos = new Set<string>()
    for (const t of tabelas) {
        const chave = `${t.fornecedorId}|${t.familia ?? ''}|${t.categoria ?? ''}`
        const doMesmo = tabelas.filter((o) => o.fornecedorId === t.fornecedorId && o.familia === t.familia && o.categoria === t.categoria)
        if (vistos.has(chave) || doMesmo.length < 2 || doMesmo.some((o) => o.vale)) continue
        vistos.add(chave)
        paresSemVigente.push({ fornecedor: t.fornecedor, familia: t.familia, categoria: t.categoria, arquivos: doMesmo.map((o) => o.arquivo_nome) })
    }
    return { tabelas, fornecedoresSemTabela, paresSemVigente }
}

/** A tabela é DESTA conta — o fornecedor dela é vinculado na base de conhecimento? Sem contar tipologias. */
export async function contaTemATabela(tenantId: string, tabelaId: string): Promise<boolean> {
    const vinculos = await vinculosDaConta(tenantId)
    if (vinculos.size === 0) return false
    const ts = await ler('orcamentista_tabela', db().from('orcamentista_tabela').select('id, fornecedor_id').eq('id', tabelaId))
    return ts.length > 0 && vinculos.has(String(ts[0].fornecedor_id))
}

/** O fornecedor é vinculado por ESTA conta na base de conhecimento? É a guarda das rotas da planilha. */
export async function contaVinculaOFornecedor(tenantId: string, fornecedorId: string): Promise<boolean> {
    return (await vinculosDaConta(tenantId)).has(fornecedorId)
}

/**
 * fornecedor → os tenants cuja base de conhecimento o vincula. É o USO derivado: a tabela de um fornecedor
 * vinculado é tabela daquela conta, e a rota da tabela recusa apagá-la.
 */
export async function contasQueVinculam(fornecedorIds: string[]): Promise<Map<string, string[]>> {
    const ids = [...new Set(fornecedorIds)]
    if (ids.length === 0) return new Map()
    const vinculos = await ler('orcamentista_mp_categoria_fornecedor', db().from('orcamentista_mp_categoria_fornecedor').select('tenant_id, fornecedor_id').in('fornecedor_id', ids))
    const out = new Map<string, string[]>()
    for (const v of vinculos) {
        const f = String(v.fornecedor_id)
        const ts = out.get(f) ?? []
        if (!ts.includes(String(v.tenant_id))) out.set(f, [...ts, String(v.tenant_id)])
    }
    return out
}

/**
 * As FAMÍLIAS que esta conta usa (as chaves), para a planilha da FAMÍLIA — a que não tem fornecedor (20261027000006) — aparecer no
 * bloco Motor: a família de alguma matéria-prima da conta (`orcamentista_materia_prima.familia`) ou a família de alguma tabela dos
 * fornecedores que a conta vincula. Família não informada não conta: não se deduz.
 */
export async function familiasDaConta(tenantId: string): Promise<Set<string>> {
    const familias = new Set<string>()
    const materias = await ler('orcamentista_materia_prima', db().from('orcamentista_materia_prima').select('familia').eq('tenant_id', tenantId).not('familia', 'is', null))
    for (const m of materias) familias.add(String(m.familia))
    const fIds = [...(await vinculosDaConta(tenantId)).keys()]
    if (fIds.length > 0) {
        const tabelas = await ler('orcamentista_tabela', db().from('orcamentista_tabela').select('familia').in('fornecedor_id', fIds).not('familia', 'is', null))
        for (const t of tabelas) familias.add(String(t.familia))
    }
    return familias
}

/** Os tenants que usam a família (pelo mesmo critério de `familiasDaConta`): quem perde a planilha da família se ela for arquivada. */
export async function contasQueUsamAFamilia(familia: string): Promise<string[]> {
    const tenants = new Set<string>()
    for (const m of await ler('orcamentista_materia_prima', db().from('orcamentista_materia_prima').select('tenant_id').eq('familia', familia))) tenants.add(String(m.tenant_id))
    const fornecedores = [...new Set((await ler('orcamentista_tabela', db().from('orcamentista_tabela').select('fornecedor_id').eq('familia', familia))).map((t) => String(t.fornecedor_id)))]
    for (const ts of (await contasQueVinculam(fornecedores)).values()) for (const t of ts) tenants.add(t)
    return [...tenants]
}
