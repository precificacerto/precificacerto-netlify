/**
 * O RASCUNHO DA NF-e DE SAÍDA NO SERVIDOR (dono do produto, 29/12/2026). A regra é pura (`src/utils/nfe/`); aqui se lê e se grava, sempre no
 * tenant do chamador, pelo service_role (a migração 20261231000300 fecha as tabelas a anon/authenticated).
 *
 * O que é lido, e de onde (as mesmas fontes do SPED para o emitente — `coletarDados` em `sped-servidor.ts`):
 *  - emitente: `tenants` (razão social, CNPJ, endereço, cidade, fone), `tenant_settings` (regime, segmento, IE, UF) e `sped_configuracao.cod_mun`;
 *  - venda: `sales` (código, data, situação, total, forma de pagamento, CIF/FOB) e `sale_items` (quantidade, preço, desconto, frete e
 *    acessórios rateados, `tax_breakdown`); os impostos são os que a formação de preço gravou — nada é recalculado;
 *  - produto: a classificação fiscal do cadastro (NCM, unidade, tipo, origem, CSTs, enquadramento do IPI, cClassTrib, CEST, GTIN);
 *  - destinatário: `customers` (documento, IE, `ind_ie_dest`, endereço, `codigo_municipio_ibge`, e-mail);
 *  - parcelas: as entradas ativas do caixa da venda (`cash_entries`, origem SALE); sem elas, os lançamentos a receber da venda.
 * NADA aqui lê ou escreve estoque (#649: a nota não move o estoque).
 */
import { supabaseAdmin } from '@/supabase/admin'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'
import { hojeEmSaoPaulo } from '@/lib/estoque/estoque-servidor'
import {
    montarRascunho, situacaoDoRascunho,
    type DadosDoRascunho, type DestinatarioLido, type EmitenteLido, type EscolhasDoRascunho, type ItemLido, type NumeracaoLida, type ParcelaLida,
    type Pendencia, type ProdutoFiscal, type RascunhoDaNfe, type TributoGravado, type VendaLida,
} from '@/utils/nfe/rascunho-da-nfe'
import { gerarXmlDoRascunho, type XmlDoRascunho } from '@/utils/nfe/xml-da-nfe'
import { emissorDaEmpresa } from '@/utils/nfe/emissor'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export const AVISO_NFE_SEM_ESTRUTURA =
    'O rascunho da NF-e ainda não está no banco (migração 20261231000300, aplicada pelo pipeline depois do merge): nada é salvo.'
export class NfeSemEstrutura extends Error { constructor() { super(AVISO_NFE_SEM_ESTRUTURA); this.name = 'NfeSemEstrutura' } }
export class FalhaNaNfe extends Error { constructor(public onde: string, mensagem: string) { super(`${onde}: ${mensagem}`); this.name = 'FalhaNaNfe' } }
/** Recusa nomeada que a rota devolve como 4xx (venda de outra empresa, rascunho descartado...). */
export class RecusaDaNfe extends Error { constructor(public status: number, mensagem: string) { super(mensagem); this.name = 'RecusaDaNfe' } }

type Erro = { code?: string; message?: string } | null
function conferir<T>(onde: string, r: { data: T; error: Erro }): T {
    if (r.error) {
        if (ehEstruturaAusente(r.error)) throw new NfeSemEstrutura()
        throw new FalhaNaNfe(onde, r.error.message ?? 'erro')
    }
    return r.data
}
const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const numeroOuNulo = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)

// ── a leitura dos dados ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function lerEmitente(tenantId: string): Promise<EmitenteLido> {
    const [t, s, c] = await Promise.all([
        db().from('tenants').select('name, cnpj_cpf, cep, street, number, complement, neighborhood, city, state_code, phone').eq('id', tenantId).maybeSingle(),
        db().from('tenant_settings').select('tax_regime, calc_type, inscricao_estadual, state_code').eq('tenant_id', tenantId).maybeSingle(),
        db().from('sped_configuracao').select('cod_mun').eq('tenant_id', tenantId).maybeSingle(),
    ])
    const tenant = (conferir('tenants', t) ?? {}) as Record<string, unknown>
    const ajustes = (conferir('tenant_settings', s) ?? {}) as Record<string, unknown>
    // sem a sped_configuracao (migração do SPED pendente), o IBGE fica ausente e vira pendência nomeada
    const cod = c.error ? null : ((c.data ?? {}) as Record<string, unknown>).cod_mun
    return {
        razaoSocial: texto(tenant.name), cnpj: texto(tenant.cnpj_cpf), ie: texto(ajustes.inscricao_estadual), regime: texto(ajustes.tax_regime), segmento: texto(ajustes.calc_type),
        logradouro: texto(tenant.street), numero: texto(tenant.number), complemento: texto(tenant.complement), bairro: texto(tenant.neighborhood), municipio: texto(tenant.city),
        codigoMunicipio: texto(cod), uf: texto(tenant.state_code) ?? texto(ajustes.state_code), cep: texto(tenant.cep), fone: texto(tenant.phone),
    }
}

export async function lerNumeracao(tenantId: string): Promise<NumeracaoLida> {
    const r = conferir('fiscal_nfe_configuracao', await db().from('fiscal_nfe_configuracao').select('serie, proximo_numero').eq('tenant_id', tenantId).maybeSingle()) as Record<string, unknown> | null
    return { serie: numeroOuNulo(r?.serie), proximoNumero: numeroOuNulo(r?.proximo_numero) }
}

export async function gravarNumeracao(tenantId: string, userId: string, serie: number | null, proximoNumero: number | null): Promise<NumeracaoLida> {
    conferir('fiscal_nfe_configuracao', await db().from('fiscal_nfe_configuracao').upsert({ tenant_id: tenantId, serie, proximo_numero: proximoNumero, atualizado_por: userId, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' }))
    return lerNumeracao(tenantId)
}

async function lerDestinatario(tenantId: string, customerId: string | null): Promise<DestinatarioLido | null> {
    if (!customerId) return null
    const c = conferir('customers', await db().from('customers')
        .select('id, name, document, is_pj, ie, ind_ie_dest, is_icms_contributor, email, street, number, complement, neighborhood, city, codigo_municipio_ibge, state_code, cep')
        .eq('tenant_id', tenantId).eq('id', customerId).maybeSingle()) as Record<string, unknown> | null
    if (!c) return null
    return {
        clienteId: String(c.id), nome: texto(c.name), documento: texto(c.document), ehPj: typeof c.is_pj === 'boolean' ? c.is_pj : null, ie: texto(c.ie),
        indIEDest: numeroOuNulo(c.ind_ie_dest), contribuinteIcms: typeof c.is_icms_contributor === 'boolean' ? c.is_icms_contributor : null, email: texto(c.email),
        logradouro: texto(c.street), numero: texto(c.number), complemento: texto(c.complement), bairro: texto(c.neighborhood), municipio: texto(c.city),
        codigoMunicipio: texto(c.codigo_municipio_ibge), uf: texto(c.state_code), cep: texto(c.cep),
    }
}

function tributosDoBreakdown(tb: unknown): TributoGravado[] | null {
    if (!tb || typeof tb !== 'object') return null
    const o = tb as { taxes_inside?: unknown; taxes_outside?: unknown }
    const linhas = [...(Array.isArray(o.taxes_inside) ? o.taxes_inside : []), ...(Array.isArray(o.taxes_outside) ? o.taxes_outside : [])] as Array<Record<string, unknown>>
    return linhas.map((l) => ({ type: String(l.type), base: Number(l.base), rate_pct: Number(l.rate_pct), amount: Number(l.amount) }))
}

export async function lerVenda(tenantId: string, saleId: string): Promise<{ venda: VendaLida; customerId: string | null }> {
    const s = conferir('sales', await db().from('sales')
        .select('id, sale_code, sale_date, created_at, status, final_value, payment_method, freight_mode, customer_id')
        .eq('tenant_id', tenantId).eq('id', saleId).maybeSingle()) as Record<string, unknown> | null
    // a venda de outra empresa é "não encontrada" (a mesma resposta da que não existe: nada vaza)
    if (!s) throw new RecusaDaNfe(404, 'Venda não encontrada nesta empresa.')
    const itens = conferir('sale_items', await db().from('sale_items')
        .select('id, product_id, service_id, description, quantity, unit_price, discount, freight_allocated_value, accessories_allocated_value, tax_breakdown, products(code, name, ncm_code, unit, unidade_fiscal, product_type, origem_mercadoria, cst_icms, cst_pis_cofins, cst_ipi, ipi_enquadramento, cst_ibs_cbs_code, cclass_trib, cest, gtin)')
        .eq('sale_id', saleId).order('created_at')) as Array<Record<string, unknown>>
    const lidos: ItemLido[] = (itens ?? []).map((i) => {
        const p = i.products as Record<string, unknown> | null
        const produto: ProdutoFiscal | null = p ? {
            codigo: texto(p.code), nome: String(p.name ?? ''), ncm: texto(p.ncm_code), unidade: texto(p.unidade_fiscal) ?? texto(p.unit), tipo: texto(p.product_type),
            origem: numeroOuNulo(p.origem_mercadoria), cstIcms: texto(p.cst_icms), cstPisCofins: texto(p.cst_pis_cofins), cstIpi: texto(p.cst_ipi), ipiEnquadramento: texto(p.ipi_enquadramento),
            cstIbsCbs: texto(p.cst_ibs_cbs_code), cclassTrib: texto(p.cclass_trib), cest: texto(p.cest), gtin: texto(p.gtin),
        } : null
        const tb = i.tax_breakdown as Record<string, unknown> | null
        return {
            saleItemId: String(i.id), productId: texto(i.product_id), serviceId: texto(i.service_id), descricaoManual: texto(i.description), produto,
            quantidade: Number(i.quantity), valorUnitario: Number(i.unit_price), desconto: numeroOuNulo(i.discount), frete: numeroOuNulo(i.freight_allocated_value),
            outras: numeroOuNulo(i.accessories_allocated_value), regimeDaFormacao: texto(tb?.regime), tributos: tributosDoBreakdown(tb),
        }
    })
    const caixa = conferir('cash_entries', await db().from('cash_entries').select('amount, due_date, is_active, reversal_of_entry_id')
        .eq('tenant_id', tenantId).eq('origin_type', 'SALE').eq('origin_id', saleId).eq('type', 'INCOME')) as Array<Record<string, unknown>>
    let parcelas: ParcelaLida[] = (caixa ?? []).filter((c) => c.is_active !== false && !c.reversal_of_entry_id && c.due_date)
        .map((c) => ({ vencimento: String(c.due_date).slice(0, 10), valor: Number(c.amount) }))
    if (parcelas.length === 0) {
        const pr = conferir('pending_receivables', await db().from('pending_receivables').select('amount, launch_date, is_active').eq('tenant_id', tenantId).eq('sale_id', saleId)) as Array<Record<string, unknown>>
        parcelas = (pr ?? []).filter((x) => x.is_active !== false && x.launch_date).map((x) => ({ vencimento: String(x.launch_date).slice(0, 10), valor: Number(x.amount) }))
    }
    return {
        venda: {
            id: String(s.id), codigo: texto(s.sale_code), data: texto(s.sale_date) ?? texto(s.created_at), situacao: texto(s.status), valorFinal: numeroOuNulo(s.final_value),
            formaPagamento: texto(s.payment_method), modoFrete: texto(s.freight_mode), itens: lidos, parcelas,
        },
        customerId: texto(s.customer_id),
    }
}

export async function lerDados(tenantId: string, saleId: string): Promise<DadosDoRascunho> {
    const { venda, customerId } = await lerVenda(tenantId, saleId)
    const [emitente, destinatario, numeracao] = await Promise.all([lerEmitente(tenantId), lerDestinatario(tenantId, customerId), lerNumeracao(tenantId)])
    return { emitente, destinatario, venda, numeracao }
}

// ── o rascunho ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RascunhoListado = {
    id: string; saleId: string | null; vendaCodigo: string | null; situacao: string; valorTotal: number | null; destinatario: string | null
    pendencias: number; atualizadoEm: string; notaSaidaId: string | null; notaSituacao: string | null
}
export type RascunhoAberto = RascunhoListado & { rascunho: RascunhoDaNfe; lista: Pendencia[]; escolhas: EscolhasDoRascunho; xml: XmlDoRascunho }

const COLUNAS = 'id, sale_id, situacao, dados, escolhas, pendencias, valor_total, destinatario_nome, nota_saida_id, atualizado_em'

function listado(l: Record<string, unknown>, notaSituacao: string | null): RascunhoListado {
    const dados = l.dados as DadosDoRascunho | null
    return {
        id: String(l.id), saleId: texto(l.sale_id), vendaCodigo: dados?.venda?.codigo ?? null, situacao: String(l.situacao), valorTotal: numeroOuNulo(l.valor_total),
        destinatario: texto(l.destinatario_nome), pendencias: Array.isArray(l.pendencias) ? l.pendencias.length : 0, atualizadoEm: String(l.atualizado_em),
        notaSaidaId: texto(l.nota_saida_id), notaSituacao,
    }
}

export async function listarRascunhos(tenantId: string): Promise<RascunhoListado[]> {
    const linhas = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').select(COLUNAS).eq('tenant_id', tenantId).neq('situacao', 'DESCARTADA').order('atualizado_em', { ascending: false }).limit(500)) as Array<Record<string, unknown>>
    const ids = (linhas ?? []).map((l) => texto(l.nota_saida_id)).filter((x): x is string => !!x)
    const situacao = new Map<string, string>()
    if (ids.length) {
        const n = conferir('fiscal_notas_saida', await db().from('fiscal_notas_saida').select('id, situacao').eq('tenant_id', tenantId).in('id', ids)) as Array<{ id: string; situacao: string }>
        for (const x of n ?? []) situacao.set(x.id, x.situacao)
    }
    return (linhas ?? []).map((l) => listado(l, situacao.get(String(l.nota_saida_id)) ?? null))
}

function abrir(l: Record<string, unknown>): RascunhoAberto {
    const dados = l.dados as DadosDoRascunho
    const escolhas = (l.escolhas ?? {}) as EscolhasDoRascunho
    const { rascunho, pendencias } = montarRascunho(dados, escolhas, hojeEmSaoPaulo())
    return { ...listado(l, null), pendencias: pendencias.length, rascunho, lista: pendencias, escolhas, xml: gerarXmlDoRascunho(rascunho, pendencias, String(l.id), agoraEmSaoPaulo()) }
}

/** dhEmi do rascunho: agora, no fuso de Brasília (o leiaute pede AAAA-MM-DDThh:mm:ss-03:00). */
export function agoraEmSaoPaulo(): string {
    const d = new Date(Date.now() - 3 * 3600 * 1000)
    return `${d.toISOString().slice(0, 19)}-03:00`
}

async function linhaDoRascunho(tenantId: string, id: string): Promise<Record<string, unknown>> {
    const l = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').select(COLUNAS).eq('tenant_id', tenantId).eq('id', id).maybeSingle()) as Record<string, unknown> | null
    if (!l) throw new RecusaDaNfe(404, 'Rascunho não encontrado nesta empresa.')
    return l
}

export async function lerRascunho(tenantId: string, id: string): Promise<RascunhoAberto> {
    return abrir(await linhaDoRascunho(tenantId, id))
}

function colunasDoEstado(dados: DadosDoRascunho, escolhas: EscolhasDoRascunho) {
    const { rascunho, pendencias } = montarRascunho(dados, escolhas, hojeEmSaoPaulo())
    return { situacao: situacaoDoRascunho(pendencias), pendencias, valor_total: rascunho.itens.length ? rascunho.total.vNF : null, destinatario_nome: rascunho.dest?.nome ?? null }
}

/** Cria o rascunho da venda; se a venda já tem um aberto, devolve esse (um aberto por venda). */
export async function criarRascunho(tenantId: string, userId: string, saleId: string): Promise<RascunhoAberto> {
    const aberto = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').select('id').eq('tenant_id', tenantId).eq('sale_id', saleId).in('situacao', ['RASCUNHO', 'PRONTA']).maybeSingle()) as { id: string } | null
    if (aberto) return lerRascunho(tenantId, aberto.id)
    const dados = await lerDados(tenantId, saleId)
    const escolhas: EscolhasDoRascunho = {}
    const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').insert({
        tenant_id: tenantId, sale_id: saleId, dados, escolhas, ...colunasDoEstado(dados, escolhas), criado_por: userId, atualizado_por: userId,
    }).select(COLUNAS).single()) as Record<string, unknown>
    return abrir(r)
}

export type MudancaDoRascunho = { escolhas?: EscolhasDoRascunho; reler?: boolean; descartar?: boolean }

/** Salva as escolhas, relê os cadastros (ação explícita) ou descarta (descartar não apaga). */
export async function atualizarRascunho(tenantId: string, userId: string, id: string, m: MudancaDoRascunho): Promise<RascunhoAberto> {
    const l = await linhaDoRascunho(tenantId, id)
    if (l.situacao === 'DESCARTADA' || l.situacao === 'EMITIDA') throw new RecusaDaNfe(409, `O rascunho está ${String(l.situacao).toLowerCase()}: não muda mais.`)
    if (m.descartar) {
        const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').update({ situacao: 'DESCARTADA', atualizado_por: userId, atualizado_em: new Date().toISOString() }).eq('tenant_id', tenantId).eq('id', id).select(COLUNAS).single()) as Record<string, unknown>
        return abrir(r)
    }
    let dados = l.dados as DadosDoRascunho
    if (m.reler) {
        if (!l.sale_id) throw new RecusaDaNfe(409, 'A venda deste rascunho foi apagada: não há o que reler.')
        dados = await lerDados(tenantId, String(l.sale_id))
    }
    const escolhas = m.escolhas ?? ((l.escolhas ?? {}) as EscolhasDoRascunho)
    const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').update({
        dados, escolhas, ...colunasDoEstado(dados, escolhas), atualizado_por: userId, atualizado_em: new Date().toISOString(),
    }).eq('tenant_id', tenantId).eq('id', id).select(COLUNAS).single()) as Record<string, unknown>
    return abrir(r)
}

/** Emitir: só rascunho PRONTO, e quem responde é o emissor da empresa (hoje o "não configurado", que recusa com a frase nomeada). */
export async function emitirRascunho(tenantId: string, id: string): Promise<{ ok: false; recusa: string } | { ok: true; resultado: unknown }> {
    const a = await lerRascunho(tenantId, id)
    if ('motivo' in a.xml) return { ok: false, recusa: a.xml.motivo }
    const r = await emissorDaEmpresa().emitir(a.xml.xml)
    if ('recusa' in r) return { ok: false, recusa: r.recusa }
    return { ok: true, resultado: r }
}

export type VendaParaNota = { id: string; codigo: string | null; data: string | null; cliente: string | null; valor: number | null }

/** As vendas efetivadas, das mais recentes (até 200), para o "Nova NF-e". */
export async function listarVendasParaNota(tenantId: string): Promise<VendaParaNota[]> {
    const v = conferir('sales', await db().from('sales').select('id, sale_code, sale_date, created_at, final_value, customers(name)')
        .eq('tenant_id', tenantId).eq('status', 'COMPLETED').order('created_at', { ascending: false }).limit(200)) as Array<Record<string, unknown>>
    return (v ?? []).map((s) => ({
        id: String(s.id), codigo: texto(s.sale_code), data: texto(s.sale_date) ?? texto(s.created_at),
        cliente: texto((s.customers as { name?: unknown } | null)?.name), valor: numeroOuNulo(s.final_value),
    }))
}
