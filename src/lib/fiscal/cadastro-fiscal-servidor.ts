/**
 * O CADASTRO FISCAL NO SERVIDOR (dono do produto, 29/12/2026: "se está faltando alguma coisa, faça e deixe pronto, para depois só integrar a
 * API do emissor"). Sempre no tenant do chamador, pelo service_role.
 *
 * UMA FONTE SÓ PARA O EMITENTE: `lerEmitenteFiscal` é a leitura que a NF-e (`lerEmitente`) e o SPED (`coletarDados`, 0000/0005) usam. As
 * colunas são as de sempre: `tenants` (razão social, CNPJ, endereço, município, UF, fone, e-mail), `tenant_settings` (regime, segmento, IE,
 * CNAE e a resposta do CRT do Simples híbrido) e `sped_configuracao` (código IBGE, inscrição municipal e nome fantasia). A
 * `fiscal_estabelecimentos` (20261208000100) não é lida por ninguém e continua fora.
 *
 * UMA FONTE SÓ PARA A CLASSIFICAÇÃO DO PRODUTO: `SELECT_DO_PRODUTO_FISCAL` + `produtoFiscalDaLinha`, lidos pela NF-e (os itens da venda) e pelo
 * SPED (o 0200 dos produtos da produção). A categoria é a seção do produto; a herança é a de `classificacao-do-produto.ts`.
 *
 * ANTES DA MIGRAÇÃO 20261231000400 (o pipeline aplica depois do merge): sem as colunas da categoria, a leitura cai para a do produto sozinho
 * (nada herdado) e diz isso (`categoriaAusente`); sem `crt_do_simples_hibrido`, o CRT do híbrido fica sem resposta (pendência). Nunca 500.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'
import { CAMPOS_FISCAIS, classificacaoEfetiva, valorEfetivo, type ValoresFiscais } from '@/utils/fiscal/classificacao-do-produto'
import type { EmitenteLido, ProdutoFiscal } from '@/utils/nfe/rascunho-da-nfe'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as colunas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export const AVISO_CADASTRO_FISCAL_SEM_ESTRUTURA =
    'A classificação fiscal da categoria ainda não está no banco (migração 20261231000400, aplicada pelo pipeline depois do merge): nada é salvo nela até lá.'
export class CadastroFiscalSemEstrutura extends Error { constructor() { super(AVISO_CADASTRO_FISCAL_SEM_ESTRUTURA); this.name = 'CadastroFiscalSemEstrutura' } }
export class FalhaNoCadastroFiscal extends Error { constructor(public onde: string, mensagem: string) { super(`${onde}: ${mensagem}`); this.name = 'FalhaNoCadastroFiscal' } }
export class RecusaDoCadastroFiscal extends Error { constructor(public status: number, mensagem: string) { super(mensagem); this.name = 'RecusaDoCadastroFiscal' } }

type Erro = { code?: string; message?: string } | null
function conferir<T>(onde: string, r: { data: T; error: Erro }): T {
    if (r.error) throw ehEstruturaAusente(r.error) ? new CadastroFiscalSemEstrutura() : new FalhaNoCadastroFiscal(onde, r.error.message ?? 'erro')
    return r.data
}
const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const numeroOuNulo = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)

// ── o emitente ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type EmitenteFiscal = EmitenteLido & { email: string | null; fantasia: string | null; crtRespondido: boolean }

const COLUNAS_DO_TENANT = 'name, cnpj_cpf, cep, street, number, complement, neighborhood, city, state_code, phone, email'
const COLUNAS_DOS_AJUSTES = 'tax_regime, calc_type, inscricao_estadual, state_code, cnae_code'

/** A leitura do emitente que a NF-e e o SPED fazem. */
export async function lerEmitenteFiscal(tenantId: string): Promise<EmitenteFiscal> {
    const [t, s, c] = await Promise.all([
        db().from('tenants').select(COLUNAS_DO_TENANT).eq('id', tenantId).maybeSingle(),
        db().from('tenant_settings').select(`${COLUNAS_DOS_AJUSTES}, crt_do_simples_hibrido`).eq('tenant_id', tenantId).maybeSingle(),
        db().from('sped_configuracao').select('cod_mun, inscricao_municipal, fantasia').eq('tenant_id', tenantId).maybeSingle(),
    ])
    const tenant = (conferir('tenants', t) ?? {}) as Record<string, unknown>
    let ajustesLidos = s as { data: unknown; error: Erro }
    // sem a 20261231000400, a coluna do CRT não existe: relê sem ela (o híbrido fica sem resposta, e é pendência)
    if (ajustesLidos.error && ehEstruturaAusente(ajustesLidos.error)) ajustesLidos = await db().from('tenant_settings').select(COLUNAS_DOS_AJUSTES).eq('tenant_id', tenantId).maybeSingle()
    const ajustes = (conferir('tenant_settings', ajustesLidos) ?? {}) as Record<string, unknown>
    // sem a sped_configuracao (migração do SPED pendente), IBGE, IM e fantasia ficam ausentes e viram pendência nomeada
    const config = (c.error ? {} : (c.data ?? {})) as Record<string, unknown>
    const crt = numeroOuNulo(ajustes.crt_do_simples_hibrido)
    return {
        razaoSocial: texto(tenant.name), cnpj: texto(tenant.cnpj_cpf), ie: texto(ajustes.inscricao_estadual), regime: texto(ajustes.tax_regime), segmento: texto(ajustes.calc_type),
        logradouro: texto(tenant.street), numero: texto(tenant.number), complemento: texto(tenant.complement), bairro: texto(tenant.neighborhood), municipio: texto(tenant.city),
        codigoMunicipio: texto(config.cod_mun), uf: texto(tenant.state_code) ?? texto(ajustes.state_code), cep: texto(tenant.cep), fone: texto(tenant.phone),
        crtDoSimplesHibrido: crt, inscricaoMunicipal: texto(config.inscricao_municipal), cnae: texto(ajustes.cnae_code),
        email: texto(tenant.email), fantasia: texto(config.fantasia), crtRespondido: crt !== null,
    }
}

/** O corpo já validado (`validarEmpresaEmitente`): só as chaves presentes são gravadas, cada uma na sua tabela de sempre. */
export type MudancaDoEmitente = Partial<{
    razaoSocial: string | null; cnpj: string; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; municipio: string | null
    uf: string | null; cep: string | null; fone: string | null; email: string | null; codigoMunicipio: string | null; inscricaoMunicipal: string | null; fantasia: string | null
    ie: string | null; cnae: string | null; crtDoSimplesHibrido: 1 | 2 | null
}>

export async function gravarEmitenteFiscal(tenantId: string, userId: string, m: MudancaDoEmitente): Promise<EmitenteFiscal> {
    const doTenant: Record<string, unknown> = {}
    const mapaT = { razaoSocial: 'name', cnpj: 'cnpj_cpf', logradouro: 'street', numero: 'number', complemento: 'complement', bairro: 'neighborhood', municipio: 'city', uf: 'state_code', cep: 'cep', fone: 'phone', email: 'email' } as const
    for (const [k, col] of Object.entries(mapaT)) if (k in m) doTenant[col] = (m as Record<string, unknown>)[k]
    const dosAjustes: Record<string, unknown> = {}
    if ('ie' in m) dosAjustes.inscricao_estadual = m.ie
    if ('cnae' in m) dosAjustes.cnae_code = m.cnae
    if ('crtDoSimplesHibrido' in m) dosAjustes.crt_do_simples_hibrido = m.crtDoSimplesHibrido
    const daConfig: Record<string, unknown> = {}
    if ('codigoMunicipio' in m) daConfig.cod_mun = m.codigoMunicipio
    if ('inscricaoMunicipal' in m) daConfig.inscricao_municipal = m.inscricaoMunicipal
    if ('fantasia' in m) daConfig.fantasia = m.fantasia
    if (Object.keys(doTenant).length) conferir('tenants', await db().from('tenants').update({ ...doTenant, updated_at: new Date().toISOString() }).eq('id', tenantId))
    if (Object.keys(dosAjustes).length) conferir('tenant_settings', await db().from('tenant_settings').update(dosAjustes).eq('tenant_id', tenantId))
    if (Object.keys(daConfig).length) conferir('sped_configuracao', await db().from('sped_configuracao').upsert({ tenant_id: tenantId, ...daConfig, atualizado_por: userId, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' }))
    return lerEmitenteFiscal(tenantId)
}

// ── a classificação do produto ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const COLUNAS_FISCAIS = CAMPOS_FISCAIS.join(', ')
/** O embed do produto com a categoria (a NF-e e o SPED leem por aqui). Sem a categoria, a mesma coisa sem o embed dela. */
export const SELECT_DO_PRODUTO_FISCAL = (comCategoria: boolean) =>
    `id, code, name, unit, product_type, gtin, section_id, ${COLUNAS_FISCAIS}${comCategoria ? `, product_sections(id, name, ${COLUNAS_FISCAIS})` : ''}`

const valores = (l: Record<string, unknown> | null | undefined): ValoresFiscais | null => {
    if (!l) return null
    const v: ValoresFiscais = {}
    for (const c of CAMPOS_FISCAIS) v[c] = (l[c] as string | number | null | undefined) ?? null
    return v
}

/** A linha do produto (com o embed da categoria, se houver) → a classificação efetiva que a nota lê, com a origem de cada campo. */
export function produtoFiscalDaLinha(p: Record<string, unknown>): ProdutoFiscal {
    const cat = p.product_sections as Record<string, unknown> | null | undefined
    const e = classificacaoEfetiva(valores(p), valores(cat))
    return {
        codigo: texto(p.code), nome: String(p.name ?? ''), ncm: valorEfetivo(e, 'ncm_code'), unidade: valorEfetivo(e, 'unidade_fiscal') ?? texto(p.unit), tipo: texto(p.product_type),
        origem: numeroOuNulo(e.origem_mercadoria.valor), cstIcms: valorEfetivo(e, 'cst_icms'), cstPisCofins: valorEfetivo(e, 'cst_pis_cofins'), cstIpi: valorEfetivo(e, 'cst_ipi'),
        ipiEnquadramento: valorEfetivo(e, 'ipi_enquadramento'), cstIbsCbs: valorEfetivo(e, 'cst_ibs_cbs_code'), cclassTrib: valorEfetivo(e, 'cclass_trib'), cest: valorEfetivo(e, 'cest'),
        gtin: texto(p.gtin), origemDosCampos: Object.fromEntries(CAMPOS_FISCAIS.map((c) => [c, e[c].origem])), categoria: texto(cat?.name),
    }
}

/**
 * Roda uma consulta que embute o produto com a categoria; se a categoria ainda não tem as colunas (migração pendente), roda sem ela. Devolve
 * também se a categoria ficou de fora, para quem quiser avisar.
 */
export async function comCategoriaSePuder<T>(consulta: (comCategoria: boolean) => Promise<{ data: T; error: Erro }>): Promise<{ data: T; error: Erro; categoriaAusente: boolean }> {
    const r = await consulta(true)
    if (r.error && ehEstruturaAusente(r.error) && /product_sections/.test(r.error.message ?? '')) return { ...(await consulta(false)), categoriaAusente: true }
    return { ...r, categoriaAusente: false }
}

// ── as categorias e os produtos na tela fiscal ─────────────────────────────────────────────────────────────────────────────────────────────

export type CategoriaFiscal = { id: string; nome: string; valores: ValoresFiscais; produtos: number }

export async function listarCategorias(tenantId: string): Promise<CategoriaFiscal[]> {
    const cats = conferir('product_sections', await db().from('product_sections').select(`id, name, ${COLUNAS_FISCAIS}`).eq('tenant_id', tenantId).order('name')) as Array<Record<string, unknown>>
    const prods = conferir('products', await db().from('products').select('section_id').eq('tenant_id', tenantId).is('deleted_at', null)) as Array<{ section_id: string | null }>
    const conta = new Map<string, number>()
    for (const p of prods ?? []) if (p.section_id) conta.set(p.section_id, (conta.get(p.section_id) ?? 0) + 1)
    return (cats ?? []).map((c) => ({ id: String(c.id), nome: String(c.name), valores: valores(c) ?? {}, produtos: conta.get(String(c.id)) ?? 0 }))
}

/** Grava a classificação da categoria (os valores já validados). A categoria de outra empresa é "não encontrada". */
export async function gravarCategoria(tenantId: string, id: string, v: ValoresFiscais): Promise<CategoriaFiscal> {
    const ja = conferir('product_sections', await db().from('product_sections').select('id').eq('tenant_id', tenantId).eq('id', id).maybeSingle())
    if (!ja) throw new RecusaDoCadastroFiscal(404, 'Categoria não encontrada nesta empresa.')
    conferir('product_sections', await db().from('product_sections').update({ ...v, updated_at: new Date().toISOString() }).eq('tenant_id', tenantId).eq('id', id))
    const todas = await listarCategorias(tenantId)
    return todas.find((c) => c.id === id) as CategoriaFiscal
}

export type ProdutoNaTelaFiscal = { id: string; nome: string; codigo: string | null; tipo: string | null; categoria: { id: string; nome: string } | null; proprio: ValoresFiscais; daCategoria: ValoresFiscais | null }

/** Os produtos ativos (não apagados), com o próprio e o da categoria. */
export async function listarProdutosFiscais(tenantId: string): Promise<{ produtos: ProdutoNaTelaFiscal[]; categoriaAusente: boolean }> {
    const r = await comCategoriaSePuder((comCategoria) => db().from('products').select(SELECT_DO_PRODUTO_FISCAL(comCategoria)).eq('tenant_id', tenantId).is('deleted_at', null).order('name').limit(2000))
    const linhas = conferir('products', r) as Array<Record<string, unknown>>
    return {
        categoriaAusente: r.categoriaAusente,
        produtos: (linhas ?? []).map((p) => {
            const cat = p.product_sections as Record<string, unknown> | null | undefined
            return {
                id: String(p.id), nome: String(p.name ?? ''), codigo: texto(p.code), tipo: texto(p.product_type),
                categoria: cat ? { id: String(cat.id), nome: String(cat.name) } : null, proprio: valores(p) ?? {}, daCategoria: valores(cat),
            }
        }),
    }
}

/** Grava o que o produto sobrescreve (nulo = volta a herdar da categoria). O produto de outra empresa é "não encontrado". */
export async function gravarProdutoFiscal(tenantId: string, id: string, v: ValoresFiscais): Promise<void> {
    const ja = conferir('products', await db().from('products').select('id').eq('tenant_id', tenantId).eq('id', id).is('deleted_at', null).maybeSingle())
    if (!ja) throw new RecusaDoCadastroFiscal(404, 'Produto não encontrado nesta empresa.')
    conferir('products', await db().from('products').update({ ...v, updated_at: new Date().toISOString() }).eq('tenant_id', tenantId).eq('id', id))
}

// ── o painel ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Os clientes ativos com os campos que a nota lê (os mesmos de `lerDestinatario` da NF-e). */
export async function listarClientesFiscais(tenantId: string): Promise<Array<{ id: string; nome: string | null; documento: string | null; ehPj: boolean | null; ie: string | null; indIEDest: number | null; email: string | null; logradouro: string | null; numero: string | null; bairro: string | null; municipio: string | null; codigoMunicipio: string | null; uf: string | null; cep: string | null }>> {
    const c = conferir('customers', await db().from('customers')
        .select('id, name, document, is_pj, customer_type, ie, ind_ie_dest, email, street, number, neighborhood, city, codigo_municipio_ibge, state_code, cep, is_active, status')
        .eq('tenant_id', tenantId).order('name').limit(5000)) as Array<Record<string, unknown>>
    return (c ?? []).filter((x) => x.is_active !== false && x.status !== 'INACTIVE').map((x) => ({
        id: String(x.id), nome: texto(x.name), documento: texto(x.document), ehPj: typeof x.is_pj === 'boolean' ? x.is_pj : x.customer_type === 'PJ' ? true : x.customer_type === 'PF' ? false : null,
        ie: texto(x.ie), indIEDest: numeroOuNulo(x.ind_ie_dest), email: texto(x.email), logradouro: texto(x.street), numero: texto(x.number), bairro: texto(x.neighborhood),
        municipio: texto(x.city), codigoMunicipio: texto(x.codigo_municipio_ibge), uf: texto(x.state_code), cep: texto(x.cep),
    }))
}
