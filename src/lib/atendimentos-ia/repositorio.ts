/**
 * Atendimentos I.A. — o acesso ao banco e ao Storage do catálogo. SÓ SERVIDOR: usa
 * `supabaseAdmin` (`service_role`), e só as rotas de `src/pages/api/super-admin/atendimentos-ia/`
 * o importam. É o único lugar fora das rotas onde as quatro tabelas são lidas — portão
 * `atendimentos-ia-a-tela-nao-fala-com-o-banco.test.ts`.
 *
 * As leituras são consultas SIMPLES, juntadas aqui, e não `select` com embutido do PostgREST: um
 * embutido ambíguo vira erro em produção que nenhum teste com cliente falso enxerga. As tabelas
 * são pequenas — catálogo da plataforma, não dado de conta.
 *
 * QUEM USA uma tabela é DERIVADO (dono do produto, 26/10/2026): as contas cuja base de conhecimento
 * vincula o fornecedor dela (`tabelas-da-conta.ts`). `orcamentista_conta_tabela` não é lida nem escrita
 * por ninguém: fica no banco, parada.
 *
 * Todo erro do banco SOBE com o `code` do Postgres (`ErroDoBanco`): é a rota que decide o que
 * fazer com um 23503, e ela nunca o engole.
 */
import { supabaseAdmin } from '@/supabase/admin'
import {
    BUCKET_DO_CATALOGO,
    type Categoria,
    type CategoriaDoCatalogo,
    type ContaLigada,
    type CorpoDaTabela,
    type Familia,
    type FornecedorComTabelas,
    type FornecedorDaLista,
    type Modelo,
    type Nicho,
    type TabelaDoFornecedor,
    type TabelaEmUso,
} from '@/utils/atendimentos-ia-catalogo'
import { COLUNA_DA_CATEGORIA_DO_FORNECEDOR } from '@/utils/atendimentos-ia-importacao-celula'
import { itemDaAbaDoBanco, type ItemDaAba } from '@/utils/atendimentos-ia-abas-por-cor'
import { contasQueVinculam, derivarTabelasDaConta } from '@/lib/atendimentos-ia/tabelas-da-conta'

export class ErroDoBanco extends Error {
    code: string | null
    constructor(e: { message?: string; code?: string } | null) {
        super(e?.message ?? 'erro do banco')
        this.code = e?.code ?? null
    }
}

// O cliente admin não tem os tipos destas tabelas (`database.types.ts` é anterior a elas).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Linha = Record<string, any>

async function q<T = Linha[]>(p: PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>): Promise<T> {
    const { data, error } = await p
    if (error) throw new ErroDoBanco(error)
    return data as T
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabaseAdmin as any

// ── Nomes das contas — a resposta de "quem usa" é sempre por NOME ──────────────────────────
async function nomesDasContas(tenantIds: string[]): Promise<Record<string, string>> {
    const ids = [...new Set(tenantIds)]
    if (ids.length === 0) return {}
    const linhas = await q(db().from('tenants').select('id, name').in('id', ids))
    return Object.fromEntries(linhas.map((l: Linha) => [l.id, l.name as string]))
}

/** tabela → os NOMES das contas que vinculam o fornecedor dela na base de conhecimento. */
async function usoPorTabela(tabelas: Array<{ id: string; fornecedor_id: string }>): Promise<Record<string, string[]>> {
    if (tabelas.length === 0) return {}
    const porFornecedor = await contasQueVinculam(tabelas.map((t) => t.fornecedor_id))
    const nomes = await nomesDasContas([...porFornecedor.values()].flat())
    const nomeados = (f: string) => (porFornecedor.get(f) ?? []).map((t) => nomes[t] ?? t).sort((a, b) => a.localeCompare(b, 'pt-BR'))
    return Object.fromEntries(tabelas.map((t) => [t.id, nomeados(t.fornecedor_id)]))
}

// ── Nichos ─────────────────────────────────────────────────────────────────────────────────
export async function listarNichos(): Promise<Nicho[]> {
    return q(db().from('orcamentista_nicho').select('id, modelo, nome, ativo').order('modelo').order('nome'))
}

export async function criarNicho(n: { modelo: Modelo; nome: string; criado_por: string }): Promise<Nicho> {
    return q(db().from('orcamentista_nicho').insert(n).select('id, modelo, nome, ativo').single())
}

export async function excluirNicho(id: string): Promise<number> {
    const linhas = await q(db().from('orcamentista_nicho').delete().eq('id', id).select('id'))
    return linhas.length
}

/** Um nicho pelo id — para a rota dizer o que segura quando o banco recusa o par (modelo, nicho). */
export async function obterNicho(id: string): Promise<{ id: string; modelo: Modelo; nome: string } | null> {
    const ns = await q(db().from('orcamentista_nicho').select('id, modelo, nome').eq('id', id))
    return (ns[0] as { id: string; modelo: Modelo; nome: string } | undefined) ?? null
}

/** Quem SEGURA um nicho: fornecedores dele e contas configuradas com ele. */
export async function quemSeguraONicho(id: string): Promise<{ fornecedores: string[]; contas: string[] }> {
    const fs = await q(db().from('orcamentista_fornecedor').select('nome').eq('nicho_id', id))
    const cfg = await q(db().from('orcamentista_config').select('tenant_id').eq('nicho_id', id))
    const nomes = await nomesDasContas(cfg.map((c: Linha) => c.tenant_id))
    return { fornecedores: fs.map((f: Linha) => f.nome), contas: cfg.map((c: Linha) => nomes[c.tenant_id] ?? c.tenant_id) }
}

// ── Contas ligadas (bloco 2C.1) ────────────────────────────────────────────────────────────
/**
 * As contas com o Atendimentos I.A. LIGADO, com o nome, o modelo e o nicho.
 *
 * REGRA INVIOLÁVEL: a lista de contas e a tela de configuração mostram APENAS o
 * nome/identificação da conta e a configuração do Atendimentos I.A. NADA do conteúdo da conta —
 * nem clientes, nem orçamentos, nem funcionários, nem valores. O super admin não tem tenant e não
 * pode enxergar dado de cliente por construção. Exceção nominal: id e nome de funcionário, só para
 * atribuir perfil de vendedor — ver o cabeçalho de `pages/super-admin/atendimentos-ia/contas/[tenantId].tsx`.
 *
 * Por isso a linha é MONTADA campo a campo, e não espalhada de uma consulta: de `tenants` só se
 * lê `id, name` (`nomesDasContas`), de `orcamentista_config` só o modelo e o nicho. Valor do adicional,
 * teto e quem ligou ficam de fora — não são desta tela.
 */
export async function listarContasLigadas(): Promise<ContaLigada[]> {
    const cfg = await q(db().from('orcamentista_config').select('tenant_id, modelo, nicho_id').eq('ativo', true))
    const nomes = await nomesDasContas(cfg.map((c: Linha) => c.tenant_id))
    const nichoIds = [...new Set(cfg.map((c: Linha) => c.nicho_id).filter((id: string | null) => id != null))]
    const nichos = nichoIds.length ? await q(db().from('orcamentista_nicho').select('id, nome').in('id', nichoIds)) : []
    const nomeDoNicho = Object.fromEntries(nichos.map((n: Linha) => [n.id, n.nome as string]))
    return cfg
        .map((c: Linha): ContaLigada => ({
            tenant_id: c.tenant_id,
            nome: nomes[c.tenant_id] ?? c.tenant_id,
            modelo: c.modelo ?? null,
            nicho_id: c.nicho_id ?? null,
            nicho_nome: c.nicho_id ? (nomeDoNicho[c.nicho_id] ?? null) : null,
        }))
        .sort((a: ContaLigada, b: ContaLigada) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

// ── As tabelas da conta, DERIVADAS ─────────────────────────────────────────────────────────
/*
 * REGRA INVIOLÁVEL: a tela mostra apenas o nome da conta e a configuração do Atendimentos I.A.
 * Nada do conteúdo da conta. Estas leituras não tocam `tenants` e devolvem só o catálogo.
 */

/** O modelo e o nicho SALVOS da conta, ou `null` se a conta não tem configuração do Atendimentos I.A. */
export async function obterModeloENichoDaConta(tenantId: string): Promise<{ modelo: Modelo | null; nicho_id: string | null } | null> {
    const cfg = await q(db().from('orcamentista_config').select('tenant_id, modelo, nicho_id').eq('tenant_id', tenantId))
    if (cfg.length === 0) return null
    return { modelo: cfg[0].modelo ?? null, nicho_id: cfg[0].nicho_id ?? null }
}

/**
 * As tabelas da conta — as dos fornecedores que a base de conhecimento dela vincula —, com fornecedor e
 * arquivo. É o que segura a troca de modelo e nicho.
 */
export async function listarTabelasDaConta(tenantId: string): Promise<Array<Pick<TabelaEmUso, 'tabela_id' | 'fornecedor_id' | 'fornecedor_nome' | 'arquivo_nome'>>> {
    const { tabelas } = await derivarTabelasDaConta(tenantId)
    return tabelas.map((t) => ({ tabela_id: t.tabelaId, fornecedor_id: t.fornecedorId, fornecedor_nome: t.fornecedor, arquivo_nome: t.arquivo_nome }))
}

// ── Fornecedores ───────────────────────────────────────────────────────────────────────────
async function montarLista(fornecedores: Linha[]): Promise<FornecedorComTabelas[]> {
    const nichoIds = [...new Set(fornecedores.map((f) => f.nicho_id))]
    const nichos: Linha[] = nichoIds.length ? await q(db().from('orcamentista_nicho').select('id, modelo, nome').in('id', nichoIds)) : []
    const fIds = fornecedores.map((f) => f.id)
    const tabelas: Linha[] = fIds.length
        ? await q(db().from('orcamentista_tabela').select('id, fornecedor_id, arquivo_nome, arquivo_path, motor_nome, motor_path, vigencia, familia, categoria_chave, vigente, criado_em, arquivo_em').in('fornecedor_id', fIds).order('criado_em', { ascending: false }))
        : []
    const uso = await usoPorTabela(tabelas.map((t) => ({ id: t.id, fornecedor_id: t.fornecedor_id })))
    // os itens GRAVADOS de cada tabela (02/11/2026): é o que diz "não importada" no cartão — a contagem do banco, não a da última importação
    const itens = Object.fromEntries(await Promise.all(tabelas.map(async (t): Promise<[string, number]> => [t.id, await contarItensDaTabela(t.id)])))
    return fornecedores.map((f) => {
        const nicho = nichos.find((n) => n.id === f.nicho_id)
        const daqui: TabelaDoFornecedor[] = tabelas.filter((t) => t.fornecedor_id === f.id).map((t) => ({ ...(t as TabelaDoFornecedor), contas_usando: uso[t.id] ?? [], itens: itens[t.id] }))
        return {
            id: f.id,
            nome: f.nome,
            nicho_id: f.nicho_id,
            nicho_nome: nicho?.nome ?? '—',
            modelo: nicho?.modelo,
            tabelas: daqui.length,
            contas_usando: [...new Set(daqui.flatMap((t) => t.contas_usando))],
            categorias_das_tabelas: [...new Set(daqui.map((t) => t.categoria_chave).filter((c): c is string => typeof c === 'string' && c.trim() !== ''))].sort(),
            familias_do_perfil: [...new Set(daqui.filter((t) => t.categoria_chave === 'PERFIL').map((t) => t.familia).filter((f): f is string => typeof f === 'string' && f.trim() !== ''))].sort(),
            tabelas_da_lista: daqui,
        }
    })
}

export async function listarFornecedores(): Promise<FornecedorDaLista[]> {
    const fs = await q(db().from('orcamentista_fornecedor').select('id, nome, nicho_id').order('nome'))
    return (await montarLista(fs)).map((f) => ({
        id: f.id, nome: f.nome, nicho_id: f.nicho_id, nicho_nome: f.nicho_nome, modelo: f.modelo, tabelas: f.tabelas, contas_usando: f.contas_usando,
        categorias_das_tabelas: f.categorias_das_tabelas, familias_do_perfil: f.familias_do_perfil,
    }))
}

export async function obterFornecedor(id: string): Promise<FornecedorComTabelas | null> {
    const fs = await q(db().from('orcamentista_fornecedor').select('id, nome, nicho_id').eq('id', id))
    if (fs.length === 0) return null
    return (await montarLista(fs))[0]
}

export async function criarFornecedor(f: { nome: string; nicho_id: string; criado_por: string }): Promise<{ id: string }> {
    return q(db().from('orcamentista_fornecedor').insert(f).select('id').single())
}

export async function atualizarFornecedor(id: string, f: { nome: string; nicho_id: string }): Promise<number> {
    const linhas = await q(db().from('orcamentista_fornecedor').update(f).eq('id', id).select('id'))
    return linhas.length
}

// ── Famílias (migração 20261026000004) ───────────────────────────────────────────────────────
/** O catálogo das famílias, SEM ordem — quem ordena é a rota. */
export async function listarFamilias(): Promise<Familia[]> {
    return q(db().from('orcamentista_familia_catalogo').select('chave, rotulo, ordem, sigla'))
}

/** As ramificações de TODAS as famílias, sem ordem — quem agrupa e ordena é a rota. */
export async function listarRamificacoes(): Promise<Array<{ familia: string; categoria_chave: string; ordem: number }>> {
    return q(db().from('orcamentista_familia_ramificacao').select('familia, categoria_chave, ordem'))
}

/**
 * As famílias do catálogo (migração 20261029000004): criar, editar (nome e ramificações) e remover — cada uma uma função do banco, com log, que
 * confere de novo o que a rota já conferiu (nome repetido, ramificação do catálogo, uso). Falha LANÇA `ErroDoBanco` com o código.
 */
async function rpc(nome: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const { data, error } = await db().rpc(nome, args)
    if (error) throw new ErroDoBanco(error)
    return data as Record<string, unknown>
}
/** A importação do índice dos desenhos (migração 20261111000001): apaga e regrava a tabela numa transação; a trava do encolhimento é da função. */
export const importarDesenhos = (a: { por: string; sha256: string; linhas: unknown[]; permitirEncolher: boolean }) =>
    rpc('superadmin_importar_desenhos', { p_por: a.por, p_sha256: a.sha256, p_linhas: a.linhas, p_permitir_encolher: a.permitirEncolher })

/** Todos os caminhos no Storage que o índice dos desenhos aponta (sem os nulos), em páginas de 1000 — o PostgREST corta em 1000. */
export async function caminhosDoIndiceDeDesenhos(): Promise<string[]> {
    const caminhos: string[] = []
    const PAGINA = 1000
    for (let de = 0; ; de += PAGINA) {
        const linhas = await q(db().from('orcamentista_tipologia_desenho').select('id, caminho_no_storage').not('caminho_no_storage', 'is', null)
            .order('id').range(de, de + PAGINA - 1))
        for (const l of linhas) caminhos.push(String(l.caminho_no_storage))
        if (linhas.length < PAGINA) return caminhos
    }
}

export const criarFamilia = (a: { por: string; chave: string; rotulo: string; sigla: string; ramificacoes: string[] }) =>
    rpc('superadmin_criar_familia', { p_por: a.por, p_chave: a.chave, p_rotulo: a.rotulo, p_ramificacoes: a.ramificacoes, p_sigla: a.sigla })
export const editarFamilia = (a: { por: string; chave: string; rotulo: string; ramificacoes: string[] }) =>
    rpc('superadmin_editar_familia', { p_por: a.por, p_chave: a.chave, p_rotulo: a.rotulo, p_ramificacoes: a.ramificacoes })

// ── A remoção soberana do catálogo (migração 20261031000003) ─────────────────────────────────
/** MEDE o arrasto, sem apagar nada: por passo, a quantidade e até dez nomes; o que fica; os avisos; os impedimentos; a assinatura. */
export const medirArrastoDoCatalogo = (a: { tipo: string; chave: string }) => rpc('superadmin_arrasto_do_catalogo', { p_tipo: a.tipo, p_chave: a.chave })
/** REMOVE o que foi medido, se a assinatura ainda é a mostrada; apaga explicitamente, em ordem, logando cada linha. */
export const removerDoCatalogo = (a: { por: string; tipo: string; chave: string; assinatura: string }) =>
    rpc('superadmin_remover_do_catalogo', { p_por: a.por, p_tipo: a.tipo, p_chave: a.chave, p_assinatura: a.assinatura })

// ── Categorias (migração 20261027000005; a aba, 20261102000002) ──────────────────────────────
/** O catálogo das categorias da plataforma, SEM ordem — quem ordena é a rota. */
export async function listarCategorias(): Promise<Categoria[]> {
    return q(db().from('orcamentista_categoria_catalogo').select('chave, rotulo, ordem'))
}
/** `superadmin_criar_categoria` (20261102000002): a chave derivada do nome, a ordem no fim, o log. */
export const criarCategoria = (a: { por: string; chave: string; rotulo: string }) =>
    rpc('superadmin_criar_categoria', { p_por: a.por, p_chave: a.chave, p_rotulo: a.rotulo })
/** `superadmin_editar_categoria` (20261102000002): SÓ o rótulo — a chave não se renomeia (decisão 1, 02/11/2026). */
export const editarCategoria = (a: { por: string; chave: string; rotulo: string }) =>
    rpc('superadmin_editar_categoria', { p_por: a.por, p_chave: a.chave, p_rotulo: a.rotulo })
/**
 * QUEM USA cada categoria, para a aba: as tabelas e os motores do catálogo com a categoria, as famílias que a declaram como ramificação e as
 * EMPRESAS com a categoria na base de conhecimento (`orcamentista_mp_categoria`). É leitura de contagem; o arrasto de verdade é a medição da remoção.
 */
export async function usosDasCategorias(): Promise<Map<string, CategoriaDoCatalogo['usos']>> {
    const [tabelas, motores, ramos, contas] = await Promise.all([
        q(db().from('orcamentista_tabela').select('categoria_chave')) as Promise<Array<{ categoria_chave: string | null }>>,
        q(db().from('orcamentista_motor').select('categoria_chave')) as Promise<Array<{ categoria_chave: string | null }>>,
        q(db().from('orcamentista_familia_ramificacao').select('familia, categoria_chave, ordem')) as Promise<Array<{ familia: string; categoria_chave: string; ordem: number }>>,
        q(db().from('orcamentista_mp_categoria').select('categoria_chave, tenant_id')) as Promise<Array<{ categoria_chave: string; tenant_id: string }>>,
    ])
    const tenants = [...new Set(contas.map((c) => c.tenant_id))]
    const nomes = new Map<string, string>()
    if (tenants.length > 0) for (const t of await q(db().from('tenants').select('id, name').in('id', tenants)) as Array<{ id: string; name: string | null }>) nomes.set(t.id, t.name || '(sem nome)')
    const usos = new Map<string, CategoriaDoCatalogo['usos']>()
    const de = (chave: string) => { const u = usos.get(chave) ?? { tabelas: 0, motores: 0, familias: [], empresas: [] }; usos.set(chave, u); return u }
    for (const t of tabelas) if (t.categoria_chave) de(t.categoria_chave).tabelas += 1
    for (const m of motores) if (m.categoria_chave) de(m.categoria_chave).motores += 1
    for (const r of ramos) { const u = de(r.categoria_chave); if (!u.familias.includes(r.familia)) u.familias.push(r.familia) }
    for (const c of contas) { const u = de(c.categoria_chave); const n = nomes.get(c.tenant_id) ?? '(sem nome)'; if (!u.empresas.includes(n)) u.empresas.push(n) }
    for (const u of usos.values()) { u.familias.sort((a, b) => a.localeCompare(b, 'pt-BR')); u.empresas.sort((a, b) => a.localeCompare(b, 'pt-BR')) }
    return usos
}

// ── Tabelas ────────────────────────────────────────────────────────────────────────────────
export async function obterTabela(id: string): Promise<{ id: string; fornecedor_id: string; arquivo_path: string; motor_path: string | null; categoria_chave: string | null; familia: string | null } | null> {
    const ts = await q(db().from('orcamentista_tabela').select('id, fornecedor_id, arquivo_path, motor_path, categoria_chave, familia').eq('id', id))
    return (ts[0] as { id: string; fornecedor_id: string; arquivo_path: string; motor_path: string | null; categoria_chave: string | null; familia: string | null } | undefined) ?? null
}

/** Os dois arquivos da tabela — caminho no bucket e nome original —, para a importação. */
export async function obterArquivosDaTabela(id: string): Promise<{ id: string; fornecedor_id: string; arquivo_path: string; arquivo_nome: string; motor_path: string | null; motor_nome: string | null; categoria_chave: string | null } | null> {
    const ts = await q(db().from('orcamentista_tabela').select('id, fornecedor_id, arquivo_path, arquivo_nome, motor_path, motor_nome, categoria_chave').eq('id', id))
    return (ts[0] as { id: string; fornecedor_id: string; arquivo_path: string; arquivo_nome: string; motor_path: string | null; motor_nome: string | null; categoria_chave: string | null } | undefined) ?? null
}

/**
 * A IMPORTAÇÃO NO MESMO LUGAR (dono do produto, 12/11/2026; migração `20261112000003`, aplicada): UMA chamada a `superadmin_importar_tabela`,
 * que trava a tabela, conta antes, recusa ENCOLHER sem `p_permitir_encolher` (23514), chama `importar_conteudo_da_tabela`, confere depois, troca
 * o arquivo (quando vem `arquivo`) e loga com o sha256 e quem importou — numa transação só. Devolve o que a de dentro devolve, mais
 * `itens_antes`, `itens_depois`, `sha256` e `arquivo_trocado`.
 */
export async function importarTabela(entrada: { por: string; tabelaId: string; sha256: string; payload: unknown; permitirEncolher: boolean; arquivo: { path: string; nome: string } | null }): Promise<{ importacao_id: string; itens: number; regras: number; tipologias: number; formulas: number; itens_antes: number; itens_depois: number; sha256: string; arquivo_trocado: boolean } & Record<string, number | string | boolean>> {
    return q(db().rpc('superadmin_importar_tabela', {
        p_por: entrada.por, p_tabela_id: entrada.tabelaId, p_sha256: entrada.sha256, p_payload: entrada.payload,
        p_permitir_encolher: entrada.permitirEncolher, p_arquivo_path: entrada.arquivo?.path ?? null, p_arquivo_nome: entrada.arquivo?.nome ?? null,
    }))
}

/** A tabela, para a tela da importação: os nomes dos arquivos e o fornecedor. Sem os caminhos do bucket. */
export async function obterDadosDaTabela(id: string): Promise<{ id: string; fornecedor_id: string; fornecedor_nome: string | null; arquivo_nome: string; motor_nome: string | null; vigencia: string | null; categoria_chave: string | null; categoria_rotulo: string | null } | null> {
    const ts = await q(db().from('orcamentista_tabela').select('id, fornecedor_id, arquivo_nome, motor_nome, vigencia, categoria_chave').eq('id', id))
    if (ts.length === 0) return null
    const fs = await q(db().from('orcamentista_fornecedor').select('id, nome').eq('id', ts[0].fornecedor_id))
    const categoria_chave: string | null = ts[0].categoria_chave ?? null
    const cs = categoria_chave ? await q(db().from('orcamentista_categoria_catalogo').select('rotulo').eq('chave', categoria_chave)) : []
    return {
        id: ts[0].id, fornecedor_id: ts[0].fornecedor_id, fornecedor_nome: fs[0]?.nome ?? null, arquivo_nome: ts[0].arquivo_nome, motor_nome: ts[0].motor_nome ?? null, vigencia: ts[0].vigencia ?? null,
        categoria_chave, categoria_rotulo: cs[0]?.rotulo ?? null,
    }
}

/**
 * Os códigos dos itens gravados para a tabela, paginados de mil em mil — a leitura padrão do
 * PostgREST corta em mil linhas, e cortar aqui esconderia justamente o item que a trava procura.
 */
export async function codigosDosItensGravados(tabelaId: string): Promise<string[]> {
    const PAGINA = 1000
    const codigos: string[] = []
    for (let de = 0; ; de += PAGINA) {
        const linhas = await q(db().from('orcamentista_tabela_item').select('codigo').eq('tabela_id', tabelaId).order('id').range(de, de + PAGINA - 1)) as Array<{ codigo: string }>
        codigos.push(...linhas.map((l) => l.codigo))
        if (linhas.length < PAGINA) return codigos
    }
}

/**
 * A categoria do fornecedor de CADA item gravado para a tabela (`COLUNA_DA_CATEGORIA_DO_FORNECEDOR`), `null` onde o
 * arquivo não a trazia — paginada de mil em mil, pelo mesmo motivo de `codigosDosItensGravados`: cortar em mil
 * esconderia justamente a categoria a mais que a recusa procura.
 */
export async function categoriasDoFornecedorDosItensGravados(tabelaId: string): Promise<Array<string | null>> {
    const PAGINA = 1000
    const valores: Array<string | null> = []
    for (let de = 0; ; de += PAGINA) {
        const linhas = await q(db().from('orcamentista_tabela_item').select(COLUNA_DA_CATEGORIA_DO_FORNECEDOR).eq('tabela_id', tabelaId).order('id').range(de, de + PAGINA - 1)) as Linha[]
        valores.push(...linhas.map((l) => (l[COLUNA_DA_CATEGORIA_DO_FORNECEDOR] as string | null) ?? null))
        if (linhas.length < PAGINA) return valores
    }
}

/** O resumo por tipologia gravado para a tabela, SEM ordem — quem ordena é a rota. */
export async function listarTipologias(tabelaId: string): Promise<Array<{ tipologia: string; linha: string | null; n_regras: number; n_condicionais: number; variaveis: string[] }>> {
    return q(db().from('orcamentista_motor_tipologia').select('tipologia, linha, n_regras, n_condicionais, variaveis').eq('tabela_id', tabelaId))
}

/** Quantas fórmulas da linha (`orcamentista_motor_formula_familia`, nome vencido) estão gravadas para a tabela — contadas no banco. */
export async function contarFormulas(tabelaId: string): Promise<number> {
    const { count, error } = await db().from('orcamentista_motor_formula_familia').select('id', { count: 'exact', head: true }).eq('tabela_id', tabelaId)
    if (error) throw new ErroDoBanco(error)
    return count ?? 0
}

/** O nome de quem importou — o super admin, nunca dado de cliente. NULL quando o usuário não existe mais. */
export async function nomeDoUsuario(id: string): Promise<string | null> {
    const us = await q(db().from('users').select('id, name').eq('id', id))
    return us[0]?.name ?? null
}

/** A última importação da tabela, ou null quando nunca houve. */
export async function ultimaImportacao(tabelaId: string): Promise<Linha | null> {
    const ls = await q(db().from('orcamentista_importacao').select('*').eq('tabela_id', tabelaId).order('importado_em', { ascending: false }).limit(1))
    return ls[0] ?? null
}

export async function criarTabela(t: CorpoDaTabela & { criado_por: string }): Promise<{ id: string }> {
    return q(db().from('orcamentista_tabela').insert(t).select('id').single())
}

/**
 * A tabela que JÁ é a vigente do mesmo fornecedor, família e CATEGORIA da tabela dada — para a recusa nomeá-la. O índice único é
 * sobre os três (migração 20261027000006): a vigente de OUTRA categoria não é a que bloqueia, e nomeá-la mandaria desmarcar a errada.
 */
export async function tabelaVigenteDoPar(tabelaId: string): Promise<{ id: string; arquivo_nome: string; familia: string | null; categoria_chave: string | null } | null> {
    const ts = await q(db().from('orcamentista_tabela').select('id, fornecedor_id, familia, categoria_chave').eq('id', tabelaId))
    if (ts.length === 0) return null
    const doFornecedor = await q(db().from('orcamentista_tabela').select('id, arquivo_nome, familia, categoria_chave, vigente').eq('fornecedor_id', ts[0].fornecedor_id).eq('vigente', true))
    const par = doFornecedor.find((t: Linha) => t.id !== tabelaId && (t.familia ?? null) === (ts[0].familia ?? null) && (t.categoria_chave ?? null) === (ts[0].categoria_chave ?? null))
    return par ? { id: par.id, arquivo_nome: par.arquivo_nome, familia: par.familia ?? null, categoria_chave: par.categoria_chave ?? null } : null
}

export async function atualizarTabela(id: string, campos: Record<string, string | boolean | null>): Promise<number> {
    const linhas = await q(db().from('orcamentista_tabela').update(campos).eq('id', id).select('id'))
    return linhas.length
}

// ── Storage — sempre o bucket do catálogo, sempre com `service_role` ───────────────────────
const bucket = () => supabaseAdmin.storage.from(BUCKET_DO_CATALOGO)

/** Assina UM envio para UM caminho que a rota escolheu. O token vale para esse caminho só. */
export async function assinarEnvio(caminho: string): Promise<{ signedUrl: string; path: string }> {
    const { data, error } = await bucket().createSignedUploadUrl(caminho)
    if (error || !data) throw new ErroDoBanco({ message: error?.message ?? 'sem url de envio' })
    return { signedUrl: data.signedUrl, path: data.path }
}

/** Baixa UM objeto do bucket, com `service_role`. Falha do Storage LANÇA — quem confere se existe é `objetoExiste`. */
export async function baixarObjeto(caminho: string): Promise<Uint8Array> {
    const { data, error } = await bucket().download(caminho)
    if (error || !data) throw new ErroDoBanco({ message: error?.message ?? 'objeto sem conteúdo' })
    return new Uint8Array(await data.arrayBuffer())
}

/**
 * Os NOMES dos objetos de uma pasta do bucket (sem as subpastas), todas as páginas. É a retomada do envio dos desenhos: o que já está na
 * pasta não sobe de novo. Falha do Storage LANÇA — sem saber o que existe, nada se assina.
 */
export async function nomesNaPasta(pasta: string): Promise<Set<string>> {
    const nomes = new Set<string>()
    const PAGINA = 1000
    for (let offset = 0; ; offset += PAGINA) {
        const { data, error } = await bucket().list(pasta, { limit: PAGINA, offset, sortBy: { column: 'name', order: 'asc' } })
        if (error || !data) throw new ErroDoBanco({ message: error?.message ?? 'sem lista da pasta' })
        // a subpasta vem com id nulo: não é objeto
        for (const o of data) if (o.id !== null) nomes.add(o.name)
        if (data.length < PAGINA) return nomes
    }
}

/** As SUBPASTAS de uma pasta do bucket (o que a lista devolve com id nulo), todas as páginas. Falha do Storage LANÇA. */
export async function pastasEm(pasta: string): Promise<string[]> {
    const pastas: string[] = []
    const PAGINA = 1000
    for (let offset = 0; ; offset += PAGINA) {
        const { data, error } = await bucket().list(pasta, { limit: PAGINA, offset, sortBy: { column: 'name', order: 'asc' } })
        if (error || !data) throw new ErroDoBanco({ message: error?.message ?? 'sem lista da pasta' })
        for (const o of data) if (o.id === null) pastas.push(o.name)
        if (data.length < PAGINA) return pastas
    }
}

export async function objetoExiste(caminho: string): Promise<boolean> {
    const { data, error } = await bucket().exists(caminho)
    if (error) return false
    return data === true
}

/**
 * Dos caminhos dados, os que uma PLANILHA do motor referencia (`orcamentista_motor.arquivo_path`). O motor da Wolff
 * foi copiado para a planilha (20261027000004) apontando o MESMO objeto do bucket que `orcamentista_tabela.motor_path`:
 * apagar ou trocar o motor da TABELA não pode levar o arquivo da PLANILHA. LANÇA se a leitura falhar — quem chama
 * decide, e o que decide é não remover nada.
 */
export async function caminhosDaPlanilha(caminhos: string[]): Promise<Set<string>> {
    if (caminhos.length === 0) return new Set()
    const ls = await q(db().from('orcamentista_motor').select('arquivo_path').in('arquivo_path', caminhos))
    return new Set(ls.map((l: Linha) => String(l.arquivo_path)))
}

/** Os caminhos, entre os dados, que alguma TABELA referencia (arquivo ou motor). LANÇA se a leitura falhar — quem chama não remove nada. */
export async function caminhosDeTabela(caminhos: string[]): Promise<Set<string>> {
    if (caminhos.length === 0) return new Set()
    const [doArquivo, doMotor] = await Promise.all([
        q(db().from('orcamentista_tabela').select('arquivo_path').in('arquivo_path', caminhos)),
        q(db().from('orcamentista_tabela').select('motor_path').in('motor_path', caminhos)),
    ])
    return new Set([...doArquivo.map((l: Linha) => String(l.arquivo_path)), ...doMotor.map((l: Linha) => String(l.motor_path))])
}

/** Quantos itens importados a tabela tem — contados no banco (a edição recusa trocar o arquivo da tabela que tem algum). */
export async function contarItensDaTabela(tabelaId: string): Promise<number> {
    const { count, error } = await db().from('orcamentista_tabela_item').select('id', { count: 'exact', head: true }).eq('tabela_id', tabelaId)
    if (error) throw new ErroDoBanco(error)
    return count ?? 0
}

/**
 * Os itens de preço da tabela com a cor e a referência do perfil, paginados de mil em mil (cortar em mil esconderia cor). A tela das abas por cor
 * (pedido 0055) os agrupa; `custo` e `medida_barra_m` vêm como número ou nulo — nunca zero.
 */
export async function itensDePerfisDaTabela(tabelaId: string): Promise<ItemDaAba[]> {
    const PAGINA = 1000
    const itens: ItemDaAba[] = []
    for (let de = 0; ; de += PAGINA) {
        const linhas = await q(db().from('orcamentista_tabela_item').select('codigo, descricao, cor, referencia_perfil, custo, medida_barra_m').eq('tabela_id', tabelaId).order('id').range(de, de + PAGINA - 1)) as Linha[]
        itens.push(...linhas.map(itemDaAbaDoBanco))
        if (linhas.length < PAGINA) return itens
    }
}

/** Copia UM objeto dentro do bucket (o motor que muda de fornecedor leva o arquivo para a pasta do novo). Falha LANÇA. */
export async function copiarObjeto(de: string, para: string): Promise<void> {
    const { error } = await bucket().copy(de, para)
    if (error) throw new ErroDoBanco({ message: error.message ?? 'erro do Storage ao copiar' })
}

/** Remove objetos. NÃO lança: devolve o erro, para a rota decidir — ver a exclusão da tabela. */
export async function removerObjetos(caminhos: string[]): Promise<{ erro: string | null }> {
    if (caminhos.length === 0) return { erro: null }
    const { error } = await bucket().remove(caminhos)
    return { erro: error ? (error.message ?? 'erro do Storage') : null }
}

export async function fornecedorExiste(id: string): Promise<boolean> {
    const fs = await q(db().from('orcamentista_fornecedor').select('id').eq('id', id))
    return fs.length > 0
}

// ── Para as rotas: o código do erro, e o 500 que nunca engole a causa no log ───────────────
export const codigoDoErro = (e: unknown): string | null => (e instanceof ErroDoBanco ? e.code : ((e as { code?: string })?.code ?? null))

export function falhaInterna(res: { status: (n: number) => { json: (b: unknown) => unknown } }, contexto: string, e: unknown, mensagem: string) {
    console.error(`atendimentos-ia ${contexto}:`, (e as { message?: string })?.message ?? 'erro', codigoDoErro(e) ?? '')
    return res.status(500).json({ error: mensagem })
}

// ── A conferência de referências do motor (dono do produto, 12/11/2026) ─────────────────────────────────────────────────────────
/**
 * O que a conferência lê: o motor (com o FORNECEDOR e as FAMÍLIAS dele — o escopo da resolução), as regras dele e TODOS os itens das tabelas de
 * preço (com a tabela, o fornecedor e a família). Paginado de mil em mil — o PostgREST corta em mil linhas, e cortar aqui faria o código aparecer
 * como "não achado" sem estar. Só leitura. `null` quando o motor não existe. Todos os itens vêm, também os de fora do escopo: o escopo é aplicado
 * pela conferência (`tabelaNoEscopo`), e a contagem dos dois lados aparece na tela.
 */
export async function lerParaConferirReferencias(motorId: string): Promise<{
    motor: { id: string; nome: string | null; arquivado: boolean; fornecedor_id: string; fornecedor: string | null; familias: string[] }
    regras: Array<{ codigo: string; codigo_wvetro: string | null; descricao: string | null; cor: string | null; tipologias: string[] | null }>
    itens: Array<{
        codigo: string; descricao: string | null; custo: number | null; valor_barra_interno: number | null; valor_metro_interno: number | null
        cred_icms_pct: number | null; cred_pis_cofins_pct: number | null; cred_ipi_pct: number | null; nc_ipi_pct: number | null; ncm: string | null
        tabela_id: string; tabela_arquivo: string | null; fornecedor_id: string; fornecedor: string | null; familia: string | null; categoria: string | null
        /** A referência do perfil e a cor (20261124000002): é por elas que a resolução acha o item que as tem. Sem a coluna no banco, nulas. */
        referencia_perfil: string | null; cor: string | null
    }>
} | null> {
    const ms = await q(db().from('orcamentista_motor').select('id, nome, arquivado_em, fornecedor_id').eq('id', motorId))
    if (ms.length === 0) return null
    const familias = (await q(db().from('orcamentista_motor_familia').select('familia').eq('motor_id', motorId))).map((f: Linha) => f.familia as string).sort()
    const PAGINA = 1000
    const todas = async (consulta: (de: number) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>) => {
        const out: Linha[] = []
        for (let de = 0; ; de += PAGINA) {
            const linhas = await q(consulta(de))
            out.push(...linhas)
            if (linhas.length < PAGINA) return out
        }
    }
    const regras = await todas((de) => db().from('orcamentista_motor_regra').select('codigo, codigo_wvetro, descricao, cor, tipologias').eq('motor_id', motorId).order('id').range(de, de + PAGINA - 1))
    const COLUNAS_DO_ITEM = 'codigo, descricao, custo, valor_barra_interno, valor_metro_interno, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, nc_ipi_pct, ncm, tabela_id'
    const itensCom = (colunas: string) => todas((de) => db().from('orcamentista_tabela_item').select(colunas).order('id').range(de, de + PAGINA - 1))
    // a referência do perfil e a cor (20261124000002): antes de a migração entrar a coluna não existe, e a conferência segue sem ela (a escada de antes)
    const itens = await itensCom(`${COLUNAS_DO_ITEM}, cor, referencia_perfil`).catch((e: unknown) => {
        const erro = e as { code?: string; message?: string }
        if ((erro.code === '42703' || erro.code === 'PGRST204') && /\breferencia_perfil\b/.test(erro.message ?? '')) return itensCom(COLUNAS_DO_ITEM)
        throw e
    })
    const tabelas = await q(db().from('orcamentista_tabela').select('id, arquivo_nome, categoria_chave, fornecedor_id, familia'))
    const fornecedores = await q(db().from('orcamentista_fornecedor').select('id, nome'))
    const nomeDo = new Map(fornecedores.map((f: Linha) => [f.id as string, f.nome as string]))
    const tabelaDe = new Map(tabelas.map((t: Linha) => [t.id as string, t]))
    const numero = (v: unknown) => (v === null || v === undefined ? null : Number(v))
    return {
        motor: { id: ms[0].id, nome: ms[0].nome ?? null, arquivado: ms[0].arquivado_em !== null, fornecedor_id: ms[0].fornecedor_id, fornecedor: nomeDo.get(ms[0].fornecedor_id) ?? null, familias },
        regras: regras.map((r) => ({ codigo: r.codigo, codigo_wvetro: r.codigo_wvetro ?? null, descricao: r.descricao ?? null, cor: r.cor ?? null, tipologias: r.tipologias ?? null })),
        itens: itens.map((i) => {
            const t = tabelaDe.get(i.tabela_id)
            return {
                codigo: i.codigo, descricao: i.descricao ?? null,
                custo: numero(i.custo), valor_barra_interno: numero(i.valor_barra_interno), valor_metro_interno: numero(i.valor_metro_interno),
                cred_icms_pct: numero(i.cred_icms_pct), cred_pis_cofins_pct: numero(i.cred_pis_cofins_pct), cred_ipi_pct: numero(i.cred_ipi_pct), nc_ipi_pct: numero(i.nc_ipi_pct),
                ncm: i.ncm ?? null, tabela_id: i.tabela_id, tabela_arquivo: t?.arquivo_nome ?? null,
                fornecedor_id: t?.fornecedor_id ?? '', fornecedor: t ? nomeDo.get(t.fornecedor_id) ?? null : null, familia: t?.familia ?? null, categoria: t?.categoria_chave ?? null,
                referencia_perfil: i.referencia_perfil ?? null, cor: i.cor ?? null,
            }
        }),
    }
}

// ── A árvore do motor e uma tipologia (dono do produto, 15/12/2026): só leitura, por `motor_id` ─────────────────────────
/** As colunas de cada aba que a tela de uma tipologia mostra, na ordem do arquivo (`ABAS_DO_MOTOR`). `cor_fixa` só nos Perfis. */
export const COLUNAS_DA_TIPOLOGIA = {
    perfis: ['ordem', 'perfil', 'descricao', 'corte', 'qtd', 'medida', 'posicao', 'esp_vidro', 'condicao', 'obs', 'cor_fixa'],
    insumos: ['ordem', 'insumo', 'descricao', 'qtd', 'condicao', 'obs', 'esp_vidro'],
    vidros: ['ordem', 'vidro', 'largura', 'altura', 'qtd', 'fixacao', 'condicao', 'esp_vidro'],
    variaveis: ['ordem', 'variavel', 'descricao', 'padrao', 'min_max', 'condicao', 'opcoes', 'condicao_opcoes'],
    formulas: ['ordem', 'variavel', 'descricao', 'formula'],
} as const
const TABELA_DA_ABA: Record<keyof typeof COLUNAS_DA_TIPOLOGIA, string> = {
    perfis: 'orcamentista_motor_perfil', insumos: 'orcamentista_motor_insumo', vidros: 'orcamentista_motor_vidro',
    variaveis: 'orcamentista_motor_variavel', formulas: 'orcamentista_motor_formula',
}
export type AbaDaTipologia = keyof typeof COLUNAS_DA_TIPOLOGIA
export type LinhaDaAba = Record<string, string | number | null>

async function motorDoCatalogo(motorId: string): Promise<{ id: string; nome: string | null; arquivado: boolean; fornecedor: string | null } | null> {
    const ms = await q(db().from('orcamentista_motor').select('id, nome, arquivado_em, fornecedor_id').eq('id', motorId))
    if (ms.length === 0) return null
    const fs = await q(db().from('orcamentista_fornecedor').select('id, nome').eq('id', ms[0].fornecedor_id))
    return { id: ms[0].id, nome: ms[0].nome ?? null, arquivado: ms[0].arquivado_em !== null, fornecedor: fs[0]?.nome ?? null }
}

/** Todas as linhas de uma consulta, de mil em mil (o PostgREST corta em mil, e a tipologia cortada sumiria da árvore). */
async function todasAsLinhas(consulta: (de: number) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>): Promise<Linha[]> {
    const PAGINA = 1000
    const out: Linha[] = []
    for (let de = 0; ; de += PAGINA) {
        const linhas = await q(consulta(de))
        out.push(...linhas)
        if (linhas.length < PAGINA) return out
    }
}

/** O motor e as tipologias dele (código, linha do arquivo e a descrição da Detalhe). Nulo: o motor não existe. */
export async function lerTipologiasDoMotor(motorId: string): Promise<{
    motor: { id: string; nome: string | null; arquivado: boolean; fornecedor: string | null }
    tipologias: Array<{ tipologia: string; linha: string | null; descricao: string | null }>
} | null> {
    const motor = await motorDoCatalogo(motorId)
    if (motor === null) return null
    const tips = await todasAsLinhas((de) => db().from('orcamentista_motor_tipologia').select('tipologia, linha').eq('motor_id', motorId).order('id').range(de, de + 999))
    const dets = await todasAsLinhas((de) => db().from('orcamentista_motor_tipologia_detalhe').select('tipologia, descricao').eq('motor_id', motorId).order('id').range(de, de + 999))
    const descricao = new Map(dets.map((d) => [d.tipologia as string, (d.descricao as string | null) ?? null]))
    return { motor, tipologias: tips.map((t) => ({ tipologia: t.tipologia, linha: t.linha ?? null, descricao: descricao.get(t.tipologia) ?? null })) }
}

/** Uma tipologia do motor: a Detalhe e as cinco abas, cada uma na ordem do arquivo. Nulo: o motor ou a tipologia não existe. */
export async function lerTipologiaDoMotor(motorId: string, tipologia: string): Promise<{
    motor: { id: string; nome: string | null; arquivado: boolean; fornecedor: string | null }
    tipologia: string; linha: string | null
    detalhe: { descricao: string | null; tipo: string | null; larg_min_mm: number | null; larg_max_mm: number | null; alt_min_mm: number | null; alt_max_mm: number | null } | null
    abas: Record<AbaDaTipologia, LinhaDaAba[]>
} | null> {
    const motor = await motorDoCatalogo(motorId)
    if (motor === null) return null
    const tips = await q(db().from('orcamentista_motor_tipologia').select('tipologia, linha').eq('motor_id', motorId).eq('tipologia', tipologia))
    if (tips.length === 0) return null
    const dets = await q(db().from('orcamentista_motor_tipologia_detalhe').select('descricao, tipo, larg_min_mm, larg_max_mm, alt_min_mm, alt_max_mm').eq('motor_id', motorId).eq('tipologia', tipologia))
    const abas = {} as Record<AbaDaTipologia, LinhaDaAba[]>
    for (const aba of Object.keys(COLUNAS_DA_TIPOLOGIA) as AbaDaTipologia[]) {
        abas[aba] = await todasAsLinhas((de) => db().from(TABELA_DA_ABA[aba]).select(COLUNAS_DA_TIPOLOGIA[aba].join(', ')).eq('motor_id', motorId).eq('tipologia', tipologia).order('ordem').range(de, de + 999))
    }
    const d = dets[0]
    return {
        motor, tipologia, linha: tips[0].linha ?? null,
        detalhe: d ? { descricao: d.descricao ?? null, tipo: d.tipo ?? null, larg_min_mm: d.larg_min_mm ?? null, larg_max_mm: d.larg_max_mm ?? null, alt_min_mm: d.alt_min_mm ?? null, alt_max_mm: d.alt_max_mm ?? null } : null,
        abas,
    }
}
