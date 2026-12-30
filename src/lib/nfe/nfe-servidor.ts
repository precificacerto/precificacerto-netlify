/**
 * O RASCUNHO DA NF-e DE SAÍDA NO SERVIDOR (dono do produto, 29/12/2026). A regra é pura (`src/utils/nfe/`); aqui se lê e se grava, sempre no
 * tenant do chamador, pelo service_role (a migração 20261231000300 fecha as tabelas a anon/authenticated).
 *
 * O que é lido, e de onde (as mesmas fontes do SPED para o emitente — `coletarDados` em `sped-servidor.ts`):
 *  - emitente: `lerEmitenteFiscal` (`src/lib/fiscal/cadastro-fiscal-servidor.ts`), a MESMA leitura do SPED: `tenants`, `tenant_settings` (regime,
 *    segmento, IE, CNAE, CRT do Simples híbrido) e `sped_configuracao` (IBGE, IM);
 *  - venda: `sales` (código, data, situação, total, forma de pagamento, CIF/FOB) e `sale_items` (quantidade, preço, desconto, frete e
 *    acessórios rateados, `tax_breakdown`); os impostos são os que a formação de preço gravou — nada é recalculado;
 *  - produto: a classificação fiscal efetiva (a do produto, ou a herdada da categoria — `produtoFiscalDaLinha`, a mesma do 0200 do SPED);
 *  - destinatário: `customers` (documento, IE, `ind_ie_dest`, endereço, `codigo_municipio_ibge`, e-mail);
 *  - parcelas: as entradas ativas do caixa da venda (`cash_entries`, origem SALE); sem elas, os lançamentos a receber da venda.
 * NADA aqui lê ou escreve estoque (#649: a nota não move o estoque).
 *
 * OS ITENS REPRECIFICADOS (dono do produto, 30/12/2026): a família da Precificação (`IA-<n>`) entra na nota pelos itens reprecificados — o 2º degrau
 * da cascata do desconto, gravado na efetivação da venda (`itens-reprecificados-servidor.ts`) ou calculado agora para a venda anterior, com o
 * aviso. A EMISSÃO POR CLIENTE E FAMÍLIA: a nota por cliente (SELECAO) junta itens escolhidos de um ou mais pedidos do mesmo cliente
 * (`enviarParaNota`), com o pedido por item (xPed/nItemPed); a manual (MANUAL) é construída do zero (`criarNotaManual`). O saldo de cada item é
 * lido das notas da venda inteira (`sale_id`) e das por cliente que listam a venda (`vendas`).
 *
 * FATURAMENTO PARCIAL (dono do produto, 29/12/2026): a nota nova abre com TODOS os itens da venda, quantidades cheias; a confecção exclui itens,
 * muda quantidades e valores. Uma venda PODE gerar várias notas; o saldo a faturar (informativo, aviso) é relido a cada montagem das outras notas NÃO DESCARTADAS da mesma venda (`contextoDaVenda`: referência viva, nunca congelada). Salvar ou
 * descartar uma nota reconfere as outras notas abertas da venda (o saldo mudou). A edição manual grava o HISTÓRICO (quem, quando, de, para,
 * motivo) na coluna `historico`, só por aqui. A nota NÃO grava a venda, o caixa nem a DRE.
 */
import { hojeEmSaoPaulo } from '@/lib/estoque/estoque-servidor'
import {
    montarRascunho, situacaoDoRascunho,
    type Aviso, type DadosDoRascunho, type DestinatarioLido, type EmitenteLido, type EscolhasDoRascunho, type ItemLido, type NumeracaoLida, type OrigemDaNota, type ParcelaLida,
    type Pendencia, type RascunhoDaNfe, type VendaLida,
} from '@/utils/nfe/rascunho-da-nfe'
import { gerarXmlDoRascunho, type XmlDoRascunho } from '@/utils/nfe/xml-da-nfe'
import { emissorDaEmpresa } from '@/utils/nfe/emissor'
import { itemDaNota, familiasDaVenda, type ItemReprecificado } from '@/utils/nfe/itens-reprecificados'
import { escolhaInicialDosItens, mudancasManuais, quantidadesDaNota, type ContextoDaVenda, type EntradaDoHistorico, type OutraNota } from '@/utils/nfe/faturamento-da-nota'
import { CadastroFiscalSemEstrutura, FalhaNoCadastroFiscal, SELECT_DO_PRODUTO_FISCAL, comCategoriaSePuder, lerEmitenteFiscal, produtoFiscalDaLinha } from '@/lib/fiscal/cadastro-fiscal-servidor'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'
import {
    AVISO_NFE_SEM_ESTRUTURA, AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA, FalhaNaNfe, NfeSemEstrutura, RecusaDaNfe, conferir, db, numeroOuNulo, texto,
} from './banco-da-nfe'
import { lerLinhasDaVenda, reprecificacaoDaVenda, type ReprecificacaoLida } from './itens-reprecificados-servidor'

export { AVISO_NFE_SEM_ESTRUTURA, AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA, FalhaNaNfe, NfeSemEstrutura, RecusaDaNfe }

// ── a leitura dos dados ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** O emitente da nota: a MESMA leitura do SPED (`lerEmitenteFiscal`, `src/lib/fiscal/cadastro-fiscal-servidor.ts`). */
export async function lerEmitente(tenantId: string): Promise<EmitenteLido> {
    try {
        const e = await lerEmitenteFiscal(tenantId)
        return {
            razaoSocial: e.razaoSocial, cnpj: e.cnpj, ie: e.ie, regime: e.regime, segmento: e.segmento, logradouro: e.logradouro, numero: e.numero, complemento: e.complemento,
            bairro: e.bairro, municipio: e.municipio, codigoMunicipio: e.codigoMunicipio, uf: e.uf, cep: e.cep, fone: e.fone,
            crtDoSimplesHibrido: e.crtDoSimplesHibrido, inscricaoMunicipal: e.inscricaoMunicipal, cnae: e.cnae,
        }
    } catch (x) {
        if (x instanceof FalhaNoCadastroFiscal) throw new FalhaNaNfe(x.onde, x.message)
        if (x instanceof CadastroFiscalSemEstrutura) throw new NfeSemEstrutura()
        throw x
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

/**
 * A venda como a nota a lê: as linhas comuns como gravadas, e a família da Precificação (`IA-<n>`) nos ITENS REPRECIFICADOS — os gravados na
 * efetivação (fato), ou calculados agora quando a venda é anterior a eles (o aviso diz isso). Cada item leva o pedido (xPed/nItemPed).
 */
export async function lerVenda(tenantId: string, saleId: string): Promise<{ venda: VendaLida; customerId: string | null }> {
    const rep = await reprecificacaoDaVenda(tenantId, saleId)
    const s = rep.cabecalho
    const porLinha = new Map(rep.linhas.map((l) => [l.saleItemId, l]))
    const itens = rep.itens.filter((it) => porLinha.has(it.saleItemId)).map((it) => itemDaNota(it, porLinha.get(it.saleItemId) as ItemLido, { saleId, codigo: s.codigo, nItemPed: it.nItemPed }))
    return {
        venda: {
            id: s.id, codigo: s.codigo, data: s.data, situacao: s.situacao, valorFinal: s.valorFinal, formaPagamento: s.formaPagamento, modoFrete: s.modoFrete,
            itens, parcelas: await lerParcelas(tenantId, saleId), ...(rep.avisos.length ? { avisos: rep.avisos } : {}),
        },
        customerId: s.customerId,
    }
}

/** As parcelas: as entradas ativas do caixa da venda (origem SALE, sem estorno); sem elas, os lançamentos a receber. */
async function lerParcelas(tenantId: string, saleId: string): Promise<ParcelaLida[]> {
    const caixa = conferir('cash_entries', await db().from('cash_entries').select('amount, due_date, is_active, reversal_of_entry_id')
        .eq('tenant_id', tenantId).eq('origin_type', 'SALE').eq('origin_id', saleId).eq('type', 'INCOME')) as Array<Record<string, unknown>>
    let parcelas: ParcelaLida[] = (caixa ?? []).filter((c) => c.is_active !== false && !c.reversal_of_entry_id && c.due_date)
        .map((c) => ({ vencimento: String(c.due_date).slice(0, 10), valor: Number(c.amount) }))
    if (parcelas.length === 0) {
        const pr = conferir('pending_receivables', await db().from('pending_receivables').select('amount, launch_date, is_active').eq('tenant_id', tenantId).eq('sale_id', saleId)) as Array<Record<string, unknown>>
        parcelas = (pr ?? []).filter((x) => x.is_active !== false && x.launch_date).map((x) => ({ vencimento: String(x.launch_date).slice(0, 10), valor: Number(x.amount) }))
    }
    return parcelas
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
    /** VENDA, SELECAO (por cliente e família) ou MANUAL; o cliente e os pedidos da nota por cliente. */
    origem: OrigemDaNota; clienteId: string | null; vendas: string[]
}
export type RascunhoAberto = RascunhoListado & {
    rascunho: RascunhoDaNfe; lista: Pendencia[]; avisos: Aviso[]; escolhas: EscolhasDoRascunho; xml: XmlDoRascunho; historico: EntradaDoHistorico[]
}

/** As colunas: todas (`*`), para ler a origem, o cliente e os pedidos quando a 20261231000500 já está aplicada, e funcionar antes dela. */
const COLUNAS = '*'
/** As notas que ocupam o saldo da venda: tudo o que não foi descartado (rascunho, pronta e emitida). */
const OCUPAM_O_SALDO = ['RASCUNHO', 'PRONTA', 'EMITIDA']
const ABERTAS = ['RASCUNHO', 'PRONTA']

const origemDe = (l: Record<string, unknown>): OrigemDaNota => (l.origem === 'SELECAO' || l.origem === 'MANUAL' ? l.origem : 'VENDA')
const vendasDe = (l: Record<string, unknown>): string[] => (Array.isArray(l.vendas) && l.vendas.length ? (l.vendas as unknown[]).map(String) : l.sale_id ? [String(l.sale_id)] : [])

function listado(l: Record<string, unknown>, notaSituacao: string | null): RascunhoListado {
    const dados = l.dados as DadosDoRascunho | null
    return {
        id: String(l.id), saleId: texto(l.sale_id), vendaCodigo: dados?.venda?.codigo ?? null, situacao: String(l.situacao), valorTotal: numeroOuNulo(l.valor_total),
        destinatario: texto(l.destinatario_nome), pendencias: Array.isArray(l.pendencias) ? l.pendencias.length : 0, atualizadoEm: String(l.atualizado_em),
        notaSaidaId: texto(l.nota_saida_id), notaSituacao, origem: origemDe(l), clienteId: texto(l.customer_id), vendas: vendasDe(l),
    }
}

/** A lista; com `saleId`, só as notas daquela venda (inteira ou por cliente); com `clienteId`, só as daquele cliente. */
export async function listarRascunhos(tenantId: string, saleId?: string | null, clienteId?: string | null): Promise<RascunhoListado[]> {
    let linhas: Array<Record<string, unknown>>
    if (saleId) linhas = (await notasDaVenda(tenantId, saleId, ['RASCUNHO', 'PRONTA', 'EMITIDA'])).map((n) => n.linha)
    else {
        let q = db().from('fiscal_nfe_rascunho').select(COLUNAS).eq('tenant_id', tenantId).neq('situacao', 'DESCARTADA')
        if (clienteId) q = q.eq('customer_id', clienteId)
        linhas = (conferir('fiscal_nfe_rascunho', await q.order('atualizado_em', { ascending: false }).limit(500)) ?? []) as Array<Record<string, unknown>>
    }
    linhas.sort((a, b) => String(b.atualizado_em).localeCompare(String(a.atualizado_em)))
    const ids = linhas.map((l) => texto(l.nota_saida_id)).filter((x): x is string => !!x)
    const situacao = new Map<string, string>()
    if (ids.length) {
        const n = conferir('fiscal_notas_saida', await db().from('fiscal_notas_saida').select('id, situacao').eq('tenant_id', tenantId).in('id', ids)) as Array<{ id: string; situacao: string }>
        for (const x of n ?? []) situacao.set(x.id, x.situacao)
    }
    return linhas.map((l) => listado(l, situacao.get(String(l.nota_saida_id)) ?? null))
}

type NotaDaVenda = { id: string; criadoEm: string; situacao: string; dados: DadosDoRascunho; escolhas: EscolhasDoRascunho; linha: Record<string, unknown> }

const notaDa = (l: Record<string, unknown>): NotaDaVenda => ({ id: String(l.id), criadoEm: String(l.criado_em ?? ''), situacao: String(l.situacao), dados: l.dados as DadosDoRascunho, escolhas: (l.escolhas ?? {}) as EscolhasDoRascunho, linha: l })

/**
 * As notas não descartadas de uma venda (o saldo a faturar sai delas): as da venda inteira (`sale_id`) e as por cliente que a listam
 * (`vendas`). Antes da 20261231000500 (sem a coluna `vendas`), só as primeiras.
 */
async function notasDaVenda(tenantId: string, saleId: string, situacoes: string[] = OCUPAM_O_SALDO): Promise<NotaDaVenda[]> {
    const daVenda = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').select(COLUNAS)
        .eq('tenant_id', tenantId).eq('sale_id', saleId).in('situacao', situacoes)) as Array<Record<string, unknown>>
    const r = await db().from('fiscal_nfe_rascunho').select(COLUNAS).eq('tenant_id', tenantId).contains('vendas', [saleId]).in('situacao', situacoes)
    if (r.error && !ehEstruturaAusente(r.error)) conferir('fiscal_nfe_rascunho', r)
    const porCliente = (r.error ? [] : (r.data ?? [])) as Array<Record<string, unknown>>
    const m = new Map<string, NotaDaVenda>()
    for (const l of [...(daVenda ?? []), ...porCliente]) m.set(String(l.id), notaDa(l))
    return [...m.values()]
}

/** As notas de todas as vendas da nota (sem repetir). */
async function notasDasVendas(tenantId: string, vendas: readonly string[]): Promise<NotaDaVenda[]> {
    const m = new Map<string, NotaDaVenda>()
    for (const v of vendas) for (const n of await notasDaVenda(tenantId, v)) m.set(n.id, n)
    return [...m.values()]
}

const quantidadesDe = (n: NotaDaVenda) => quantidadesDaNota(n.dados?.venda?.itens ?? [], n.escolhas.itens)

/**
 * O contexto de uma nota: as outras notas das vendas dela, com as quantidades e as diferenças da edição manual de cada uma (medidas montando
 * cada outra com o contexto DELA). Referência viva: relido a cada montagem. As quantidades são por item (a chave), então notas de origens
 * diferentes (a venda inteira e a por cliente) dividem o mesmo saldo.
 */
function contextoDaVenda(notas: readonly NotaDaVenda[], esta: { id: string; criadoEm: string }): ContextoDaVenda {
    const outrasNotas = notas.filter((n) => n.id !== esta.id)
    const quantidades = new Map(notas.map((n) => [n.id, quantidadesDe(n)]))
    const outras: OutraNota[] = outrasNotas.map((n) => {
        const ctx: ContextoDaVenda = {
            esta: { id: n.id, criadoEm: n.criadoEm },
            outras: notas.filter((m) => m.id !== n.id).map((m) => ({ id: m.id, criadoEm: m.criadoEm, quantidades: quantidades.get(m.id) ?? {} })),
        }
        const fat = montarRascunho(n.dados, n.escolhas, hojeEmSaoPaulo(), ctx).rascunho.faturamento
        return { id: n.id, criadoEm: n.criadoEm, quantidades: quantidades.get(n.id) ?? {}, diferencas: Object.fromEntries(fat.map((f) => [f.saleItemId, { valor: f.diferencaValor, impostos: f.diferencaImpostos }])) }
    })
    return { esta, outras }
}

async function contextoDe(tenantId: string, l: Record<string, unknown>): Promise<ContextoDaVenda> {
    const esta = { id: String(l.id), criadoEm: String(l.criado_em ?? '') }
    const vendas = vendasDe(l)
    if (!vendas.length) return { esta, outras: [] }
    return contextoDaVenda(await notasDasVendas(tenantId, vendas), esta)
}

async function abrir(tenantId: string, l: Record<string, unknown>): Promise<RascunhoAberto> {
    const dados = l.dados as DadosDoRascunho
    const escolhas = (l.escolhas ?? {}) as EscolhasDoRascunho
    const { rascunho, pendencias, avisos } = montarRascunho(dados, escolhas, hojeEmSaoPaulo(), await contextoDe(tenantId, l))
    return {
        ...listado(l, null), pendencias: pendencias.length, rascunho, lista: pendencias, avisos, escolhas,
        xml: gerarXmlDoRascunho(rascunho, pendencias, String(l.id), agoraEmSaoPaulo()), historico: Array.isArray(l.historico) ? (l.historico as EntradaDoHistorico[]) : [],
    }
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
    return abrir(tenantId, await linhaDoRascunho(tenantId, id))
}

function colunasDoEstado(dados: DadosDoRascunho, escolhas: EscolhasDoRascunho, contexto: ContextoDaVenda) {
    const { rascunho, pendencias } = montarRascunho(dados, escolhas, hojeEmSaoPaulo(), contexto)
    return { situacao: situacaoDoRascunho(pendencias), pendencias, valor_total: rascunho.itens.length ? rascunho.total.vNF : null, destinatario_nome: rascunho.dest?.nome ?? null }
}

/** Quem fez: o id e o nome (o nome é lido de `users`; ausente, fica nulo e o id basta). */
async function autor(tenantId: string, userId: string): Promise<{ por: string; porNome: string | null }> {
    const r = await db().from('users').select('name').eq('id', userId).eq('tenant_id', tenantId).maybeSingle()
    return { por: userId, porNome: r?.error ? null : texto((r?.data ?? {}).name) }
}

/** Depois de uma nota mudar, as outras notas abertas das vendas dela são reconferidas (o saldo delas mudou): situação, pendências e total. */
async function reconferirAsOutras(tenantId: string, vendas: readonly string[], exceto: string): Promise<void> {
    if (!vendas.length) return
    const notas = await notasDasVendas(tenantId, vendas)
    for (const n of notas) {
        if (n.id === exceto || (n.situacao !== 'RASCUNHO' && n.situacao !== 'PRONTA')) continue
        // o contexto de cada outra nota é o das vendas DELA
        const dela = vendasDe(n.linha)
        const ctx = dela.every((v) => vendas.includes(v)) ? contextoDaVenda(notas, { id: n.id, criadoEm: n.criadoEm }) : contextoDaVenda(await notasDasVendas(tenantId, dela), { id: n.id, criadoEm: n.criadoEm })
        const est = colunasDoEstado(n.dados, n.escolhas, ctx)
        conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').update(est).eq('tenant_id', tenantId).eq('id', n.id).select('id').single())
    }
}

/**
 * Cria uma NOVA nota da venda com TODOS os itens e as quantidades cheias (a confecção da nota exclui itens, muda quantidades e valores). Mais
 * de uma nota por venda é possível; o saldo a faturar é só informativo (aviso).
 */
export async function criarRascunho(tenantId: string, userId: string, saleId: string): Promise<RascunhoAberto> {
    const dados = await lerDados(tenantId, saleId)
    const notas = await notasDaVenda(tenantId, saleId)
    const escolhas: EscolhasDoRascunho = { itens: escolhaInicialDosItens(dados.venda.itens) }
    const agora = new Date().toISOString()
    const quem = await autor(tenantId, userId)
    const historico: EntradaDoHistorico[] = [{ em: agora, ...quem, tipo: 'CRIADA', motivo: null }]
    const contexto = contextoDaVenda(notas, { id: '~nova', criadoEm: agora })
    const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').insert({
        tenant_id: tenantId, sale_id: saleId, dados, escolhas, ...colunasDoEstado(dados, escolhas, contexto), historico, criado_por: userId, atualizado_por: userId, criado_em: agora,
    }).select(COLUNAS).single()) as Record<string, unknown>
    await reconferirAsOutras(tenantId, [saleId], String(r.id))
    return abrir(tenantId, r)
}

/** Um item acrescentado à mão na nota manual: um produto do cadastro, a quantidade e o valor unitário. */
export type ItemManualEntrada = { productId: string; quantidade: number; valorUnitario: number }
export type MudancaDoRascunho = { escolhas?: EscolhasDoRascunho; reler?: boolean; descartar?: boolean; adicionarItem?: ItemManualEntrada }

/** Salva as escolhas (com o histórico da edição manual), relê os cadastros (ação explícita), acrescenta um item (manual) ou descarta. */
export async function atualizarRascunho(tenantId: string, userId: string, id: string, m: MudancaDoRascunho): Promise<RascunhoAberto> {
    const l = await linhaDoRascunho(tenantId, id)
    if (l.situacao === 'DESCARTADA' || l.situacao === 'EMITIDA') throw new RecusaDaNfe(409, `O rascunho está ${String(l.situacao).toLowerCase()}: não muda mais.`)
    const historicoAntes = Array.isArray(l.historico) ? (l.historico as EntradaDoHistorico[]) : []
    const agora = new Date().toISOString()
    const vendas = vendasDe(l)
    const origem = origemDe(l)
    if (m.descartar) {
        const quem = await autor(tenantId, userId)
        const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').update({
            situacao: 'DESCARTADA', historico: [...historicoAntes, { em: agora, ...quem, tipo: 'DESCARTADA', motivo: null }], atualizado_por: userId, atualizado_em: agora,
        }).eq('tenant_id', tenantId).eq('id', id).select(COLUNAS).single()) as Record<string, unknown>
        await reconferirAsOutras(tenantId, vendas, id)
        return abrir(tenantId, r)
    }
    let dados = l.dados as DadosDoRascunho
    let escolhas = m.escolhas ?? ((l.escolhas ?? {}) as EscolhasDoRascunho)
    const extras: EntradaDoHistorico[] = []
    if (m.reler) {
        if (origem === 'VENDA') {
            const saleId = texto(l.sale_id)
            if (!saleId) throw new RecusaDaNfe(409, 'A venda deste rascunho foi apagada: não há o que reler.')
            dados = await lerDados(tenantId, saleId)
        } else dados = await relerNotaSemVenda(tenantId, dados, texto(l.customer_id))
    }
    if (m.adicionarItem) {
        if (origem !== 'MANUAL') throw new RecusaDaNfe(409, 'Acrescentar item do cadastro vale só na NF-e manual; a nota por cliente recebe itens dos pedidos ("Enviar para a nota").')
        const novo = await itemManualDoCadastro(tenantId, m.adicionarItem)
        dados = { ...dados, venda: { ...dados.venda, itens: [...dados.venda.itens, novo] } }
        escolhas = { ...escolhas, itens: { ...(escolhas.itens ?? {}), [novo.saleItemId]: { quantidade: novo.quantidade } } }
        extras.push({ em: agora, ...(await autor(tenantId, userId)), tipo: 'ITEM_ACRESCENTADO', saleItemId: novo.saleItemId, item: novo.produto?.nome ?? null, campo: 'quantidade', de: null, para: novo.quantidade, motivo: null })
    }
    const escolhasAntes = (l.escolhas ?? {}) as EscolhasDoRascunho
    // a auditoria da edição manual: uma entrada por campo trocado (ou desfeito), com o motivo; quem e quando são do servidor
    const nomes = Object.fromEntries((dados.venda?.itens ?? []).map((i) => [i.saleItemId, i.produto?.nome ?? i.descricaoManual ?? i.saleItemId]))
    const mudancas = mudancasManuais(escolhasAntes.itens, escolhas.itens, nomes)
    const quem = mudancas.length ? await autor(tenantId, userId) : null
    const historico = [...historicoAntes, ...extras, ...(quem ? mudancas.map((x) => ({ em: agora, ...quem, ...x })) : [])]
    const contexto = await contextoDe(tenantId, l)
    const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').update({
        dados, escolhas, ...colunasDoEstado(dados, escolhas, contexto), ...(historico.length !== historicoAntes.length ? { historico } : {}), atualizado_por: userId, atualizado_em: agora,
    }).eq('tenant_id', tenantId).eq('id', id).select(COLUNAS).single()) as Record<string, unknown>
    await reconferirAsOutras(tenantId, vendas, id)
    return abrir(tenantId, r)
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

// ── a emissão por cliente e família (dono do produto, 30/12/2026) ──────────────────────────────────────────────────────────────────────────

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
const q4 = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000

export type ClienteAFaturar = { clienteId: string; nome: string; pedidos: number; vendido: number; emNotas: number; aFaturar: number }

/**
 * Os clientes com pedidos (vendas efetivadas): quantos, o vendido, o que já está em notas não descartadas (o total delas) e o que falta
 * faturar (informativo: a nota é a última instância). A venda sem cliente não entra (a NF-e de venda exige o destinatário): só a contagem.
 */
export async function listarClientesAFaturar(tenantId: string): Promise<{ clientes: ClienteAFaturar[]; vendasSemCliente: number }> {
    const vendas = conferir('sales', await db().from('sales').select('id, customer_id, final_value, customers(name)')
        .eq('tenant_id', tenantId).eq('status', 'COMPLETED').limit(5000)) as Array<Record<string, unknown>>
    const r = await db().from('fiscal_nfe_rascunho').select(COLUNAS).eq('tenant_id', tenantId).neq('situacao', 'DESCARTADA').limit(5000)
    const notas = (r.error ? (ehEstruturaAusente(r.error) ? [] : conferir('fiscal_nfe_rascunho', r)) : (r.data ?? [])) as Array<Record<string, unknown>>
    const clienteDaVenda = new Map<string, string>()
    const por = new Map<string, ClienteAFaturar>()
    let semCliente = 0
    for (const v of vendas ?? []) {
        const c = texto(v.customer_id)
        if (!c) { semCliente++; continue }
        clienteDaVenda.set(String(v.id), c)
        const x = por.get(c) ?? { clienteId: c, nome: texto((v.customers as { name?: unknown } | null)?.name) ?? '—', pedidos: 0, vendido: 0, emNotas: 0, aFaturar: 0 }
        x.pedidos++; x.vendido = r2(x.vendido + (numeroOuNulo(v.final_value) ?? 0))
        por.set(c, x)
    }
    for (const n of notas) {
        const c = texto(n.customer_id) ?? (texto(n.sale_id) ? clienteDaVenda.get(String(n.sale_id)) ?? null : null)
        const x = c ? por.get(c) : null
        if (x && origemDe(n) !== 'MANUAL') x.emNotas = r2(x.emNotas + (numeroOuNulo(n.valor_total) ?? 0))
    }
    const clientes = [...por.values()].map((x) => ({ ...x, aFaturar: r2(Math.max(0, x.vendido - x.emNotas)) }))
        .sort((a, b) => b.aFaturar - a.aFaturar || a.nome.localeCompare(b.nome))
    return { clientes, vendasSemCliente: semCliente }
}

export type ItemNoPainel = Omit<ItemReprecificado, 'avisos'> & { avisos: string[]; emNotas: number; saldo: number; naNotaAberta: number }
export type PedidoNoPainel = {
    saleId: string; codigo: string | null; data: string | null; valor: number | null; gravado: boolean; avisos: string[]
    familias: Array<{ ordem: number; codigo: string | null; descricao: string; valor: number; itens: ItemNoPainel[] }>
}
export type PainelDoCliente = {
    cliente: { id: string; nome: string | null; documento: string | null }
    pedidos: PedidoNoPainel[]
    /** A nota em construção deste cliente (a por cliente aberta mais recente), com quantos itens e o total. */
    notaAberta: { id: string; itens: number; valorTotal: number | null; pendencias: number } | null
}

/** A nota em construção do cliente: a por cliente (SELECAO) aberta mais recente. Antes da 20261231000500, nenhuma. */
async function notaAbertaDoCliente(tenantId: string, clienteId: string): Promise<Record<string, unknown> | null> {
    const r = await db().from('fiscal_nfe_rascunho').select(COLUNAS).eq('tenant_id', tenantId).eq('customer_id', clienteId).eq('origem', 'SELECAO').in('situacao', ABERTAS)
        .order('atualizado_em', { ascending: false }).limit(1)
    if (r.error) { if (ehEstruturaAusente(r.error)) return null; conferir('fiscal_nfe_rascunho', r) }
    const l = ((r.data ?? []) as Array<Record<string, unknown>>)[0]
    return l ?? null
}

async function clienteDaEmpresa(tenantId: string, clienteId: string): Promise<Record<string, unknown>> {
    const c = conferir('customers', await db().from('customers').select('id, name, document').eq('tenant_id', tenantId).eq('id', clienteId).maybeSingle()) as Record<string, unknown> | null
    if (!c) throw new RecusaDaNfe(404, 'Cliente não encontrado nesta empresa.')
    return c
}

/**
 * O painel do cliente: os pedidos (vendas efetivadas) dele, cada um com os agrupamentos (famílias) e os itens reprecificados — o valor PÓS-
 * DESCONTO de cada item, os tributos por dentro e por fora —, com o saldo por item (vendido / em notas / restante, informativo).
 */
export async function painelDoCliente(tenantId: string, clienteId: string): Promise<PainelDoCliente> {
    const c = await clienteDaEmpresa(tenantId, clienteId)
    const vendas = conferir('sales', await db().from('sales').select('id, sale_code, sale_date, created_at, final_value')
        .eq('tenant_id', tenantId).eq('customer_id', clienteId).eq('status', 'COMPLETED').order('created_at', { ascending: false }).limit(60)) as Array<Record<string, unknown>>
    const aberta = await notaAbertaDoCliente(tenantId, clienteId)
    const naAberta = aberta ? quantidadesDaNota((aberta.dados as DadosDoRascunho)?.venda?.itens ?? [], ((aberta.escolhas ?? {}) as EscolhasDoRascunho).itens) : {}
    const pedidos: PedidoNoPainel[] = []
    for (const v of vendas ?? []) {
        const saleId = String(v.id)
        const rep = await reprecificacaoDaVenda(tenantId, saleId)
        const emNotas: Record<string, number> = {}
        for (const n of await notasDaVenda(tenantId, saleId)) for (const [k, q] of Object.entries(quantidadesDe(n))) emNotas[k] = q4((emNotas[k] ?? 0) + q)
        pedidos.push({
            saleId, codigo: texto(v.sale_code), data: texto(v.sale_date) ?? texto(v.created_at), valor: numeroOuNulo(v.final_value), gravado: rep.gravado, avisos: rep.avisos,
            familias: familiasDaVenda(rep.itens).map((f) => ({
                ordem: f.familia.ordem, codigo: f.familia.codigo, descricao: f.familia.descricao, valor: f.valor,
                itens: f.itens.map((it) => ({ ...it, emNotas: emNotas[it.chave] ?? 0, saldo: q4(it.quantidade - (emNotas[it.chave] ?? 0)), naNotaAberta: naAberta[it.chave] ?? 0 })),
            })),
        })
    }
    return {
        cliente: { id: String(c.id), nome: texto(c.name), documento: texto(c.document) },
        pedidos,
        notaAberta: aberta ? { id: String(aberta.id), itens: Object.values(naAberta).filter((q) => q > 0).length, valorTotal: numeroOuNulo(aberta.valor_total), pendencias: Array.isArray(aberta.pendencias) ? aberta.pendencias.length : 0 } : null,
    }
}

/** O cabeçalho da "venda" da nota por cliente: os códigos dos pedidos, a forma de pagamento e o frete quando são um só (senão a tela escolhe). */
function vendaDaSelecao(base: VendaLida | null, pedidos: ReadonlyArray<{ id: string; codigo: string | null; data: string | null; formaPagamento: string | null; modoFrete: string | null }>, itens: ItemLido[]): VendaLida {
    const um = <T,>(xs: T[]) => (new Set(xs).size === 1 ? xs[0] : null)
    const codigos = [...new Set(pedidos.map((p) => p.codigo ?? p.id.slice(0, 8)))]
    return {
        id: base?.id || pedidos[0]?.id || '', codigo: codigos.join(', ').slice(0, 120) || null, data: pedidos.map((p) => p.data ?? '').sort().pop() || null, situacao: 'COMPLETED',
        valorFinal: null, formaPagamento: um(pedidos.map((p) => p.formaPagamento)), modoFrete: um(pedidos.map((p) => p.modoFrete)), itens, parcelas: [],
        ...(base?.avisos?.length ? { avisos: base.avisos } : {}),
    }
}

export type ItemParaEnviar = { saleId: string; chave: string; quantidade: number | null }

/**
 * "Enviar para a nota": os itens escolhidos (de um ou mais pedidos do MESMO cliente) entram na nota em construção do cliente — a por cliente
 * aberta, ou uma nova. O item que já está na nota troca só a quantidade (os ajustes manuais dele ficam). A quantidade padrão é o saldo
 * (vendido − outras notas); passar dele é aviso na nota. Nada grava a venda, o caixa ou o estoque.
 */
export async function enviarParaNota(tenantId: string, userId: string, clienteId: string, itens: readonly ItemParaEnviar[]): Promise<RascunhoAberto> {
    await clienteDaEmpresa(tenantId, clienteId)
    const porVenda = new Map<string, ItemParaEnviar[]>()
    for (const it of itens) porVenda.set(it.saleId, [...(porVenda.get(it.saleId) ?? []), it])
    const aberta = await notaAbertaDoCliente(tenantId, clienteId)
    const dadosAntes = (aberta?.dados ?? null) as DadosDoRascunho | null
    const escolhasAntes = ((aberta?.escolhas ?? {}) as EscolhasDoRascunho)
    const itensDaNota = [...(dadosAntes?.venda?.itens ?? [])]
    const escolhasItens = { ...(escolhasAntes.itens ?? {}) }
    const pedidos = new Map<string, { id: string; codigo: string | null; data: string | null; formaPagamento: string | null; modoFrete: string | null }>()
    for (const p of (dadosAntes?.venda?.itens ?? []).map((i) => i.pedido).filter((x): x is NonNullable<ItemLido['pedido']> => !!x)) pedidos.set(p.saleId, { id: p.saleId, codigo: p.codigo, data: null, formaPagamento: null, modoFrete: null })
    const avisos = new Set<string>(dadosAntes?.venda?.avisos ?? [])
    const enviados: string[] = []
    for (const [saleId, doPedido] of porVenda) {
        const rep = await reprecificacaoDaVenda(tenantId, saleId)
        const cab = rep.cabecalho
        if (cab.customerId !== clienteId) throw new RecusaDaNfe(422, `O pedido ${cab.codigo ?? saleId} não é deste cliente: a nota por cliente junta só pedidos do mesmo cliente.`)
        if (cab.situacao !== 'COMPLETED') throw new RecusaDaNfe(422, `O pedido ${cab.codigo ?? saleId} está ${cab.situacao ?? 'sem situação'}: só venda efetivada vai à nota.`)
        pedidos.set(saleId, { id: saleId, codigo: cab.codigo, data: cab.data, formaPagamento: cab.formaPagamento, modoFrete: cab.modoFrete })
        for (const a of rep.avisos) avisos.add(`${cab.codigo ?? saleId}: ${a}`)
        const porChave = new Map(rep.itens.map((i) => [i.chave, i]))
        const porLinha = new Map(rep.linhas.map((l) => [l.saleItemId, l]))
        const outras = await notasDaVenda(tenantId, saleId)
        for (const e of doPedido) {
            const it = porChave.get(e.chave)
            if (!it) throw new RecusaDaNfe(422, `O item ${e.chave} não está no pedido ${cab.codigo ?? saleId}.`)
            if (it.servico) throw new RecusaDaNfe(422, `"${it.descricao}" é serviço: não vai à NF-e (vai à NFS-e).`)
            const lido = itemDaNota(it, porLinha.get(it.saleItemId) as ItemLido, { saleId, codigo: cab.codigo, nItemPed: it.nItemPed })
            const k = itensDaNota.findIndex((x) => x.saleItemId === lido.saleItemId)
            if (k >= 0) itensDaNota[k] = lido; else itensDaNota.push(lido)
            // o padrão é o saldo: o vendido menos as OUTRAS notas (a aberta não conta contra ela mesma)
            const jaEmOutras = outras.filter((n) => n.id !== String(aberta?.id ?? '')).reduce((s, n) => s + (quantidadesDe(n)[it.chave] ?? 0), 0)
            const saldo = q4(it.quantidade - jaEmOutras)
            const quantidade = e.quantidade ?? (saldo > 0 ? saldo : it.quantidade)
            escolhasItens[lido.saleItemId] = { ...(escolhasItens[lido.saleItemId] ?? {}), quantidade, excluido: null }
            enviados.push(`${it.descricao} (${cab.codigo ?? saleId}) × ${quantidade}`)
        }
    }
    const listaPedidos = [...pedidos.values()]
    const vendaBase = vendaDaSelecao(dadosAntes?.venda ?? null, listaPedidos, itensDaNota)
    vendaBase.avisos = [...avisos]
    if (!vendaBase.avisos.length) delete vendaBase.avisos
    // a forma e o frete dos pedidos que a nota já tinha continuam valendo quando não se releu o pedido
    if (dadosAntes && listaPedidos.some((p) => p.formaPagamento === null && p.codigo !== null)) { vendaBase.formaPagamento = vendaBase.formaPagamento ?? dadosAntes.venda.formaPagamento; vendaBase.modoFrete = vendaBase.modoFrete ?? dadosAntes.venda.modoFrete }
    const agora = new Date().toISOString()
    const quem = await autor(tenantId, userId)
    const entrada: EntradaDoHistorico = { em: agora, ...quem, tipo: 'ITENS_ENVIADOS', item: enviados.join('; ').slice(0, 2000), motivo: null }
    const vendasDaNota = listaPedidos.map((p) => p.id)
    if (aberta) {
        const dados: DadosDoRascunho = { ...(aberta.dados as DadosDoRascunho), venda: vendaBase, origem: 'SELECAO' }
        const escolhas: EscolhasDoRascunho = { ...escolhasAntes, itens: escolhasItens }
        const contexto = contextoDaVenda(await notasDasVendas(tenantId, vendasDaNota), { id: String(aberta.id), criadoEm: String(aberta.criado_em ?? '') })
        const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').update({
            dados, escolhas, vendas: vendasDaNota, ...colunasDoEstado(dados, escolhas, contexto), historico: [...((aberta.historico as EntradaDoHistorico[]) ?? []), entrada], atualizado_por: userId, atualizado_em: agora,
        }).eq('tenant_id', tenantId).eq('id', String(aberta.id)).select(COLUNAS).single(), AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA) as Record<string, unknown>
        await reconferirAsOutras(tenantId, vendasDaNota, String(r.id))
        return abrir(tenantId, r)
    }
    const [emitente, destinatario, numeracao] = await Promise.all([lerEmitente(tenantId), lerDestinatario(tenantId, clienteId), lerNumeracao(tenantId)])
    const dados: DadosDoRascunho = { emitente, destinatario, numeracao, venda: vendaBase, origem: 'SELECAO' }
    const escolhas: EscolhasDoRascunho = { itens: escolhasItens }
    const contexto = contextoDaVenda(await notasDasVendas(tenantId, vendasDaNota), { id: '~nova', criadoEm: agora })
    const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').insert({
        tenant_id: tenantId, origem: 'SELECAO', customer_id: clienteId, vendas: vendasDaNota, dados, escolhas, ...colunasDoEstado(dados, escolhas, contexto),
        historico: [{ em: agora, ...quem, tipo: 'CRIADA', motivo: null }, entrada], criado_por: userId, atualizado_por: userId, criado_em: agora,
    }).select(COLUNAS).single(), AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA) as Record<string, unknown>
    await reconferirAsOutras(tenantId, vendasDaNota, String(r.id))
    return abrir(tenantId, r)
}

/** "Nova NF-e manual": a nota construída do zero para um cliente do cadastro; os itens entram um a um, do cadastro de produtos. */
export async function criarNotaManual(tenantId: string, userId: string, clienteId: string): Promise<RascunhoAberto> {
    await clienteDaEmpresa(tenantId, clienteId)
    const [emitente, destinatario, numeracao] = await Promise.all([lerEmitente(tenantId), lerDestinatario(tenantId, clienteId), lerNumeracao(tenantId)])
    const hoje = hojeEmSaoPaulo()
    const venda: VendaLida = { id: '', codigo: null, data: hoje, situacao: null, valorFinal: null, formaPagamento: null, modoFrete: null, itens: [], parcelas: [] }
    const dados: DadosDoRascunho = { emitente, destinatario, numeracao, venda, origem: 'MANUAL' }
    const escolhas: EscolhasDoRascunho = { itens: {} }
    const agora = new Date().toISOString()
    const quem = await autor(tenantId, userId)
    const r = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').insert({
        tenant_id: tenantId, origem: 'MANUAL', customer_id: clienteId, dados, escolhas, ...colunasDoEstado(dados, escolhas, { esta: { id: '~nova', criadoEm: agora }, outras: [] }),
        historico: [{ em: agora, ...quem, tipo: 'CRIADA', motivo: null }], criado_por: userId, atualizado_por: userId, criado_em: agora,
    }).select(COLUNAS).single(), AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA) as Record<string, unknown>
    return abrir(tenantId, r)
}

/**
 * O item da nota manual, do cadastro de produtos (a classificação efetiva, a mesma da venda): a quantidade e o valor unitário digitados; os
 * tributos começam VAZIOS (nada gravado): cada um entra à mão na nota, com base, alíquota e motivo — nunca um zero inventado.
 */
async function itemManualDoCadastro(tenantId: string, e: ItemManualEntrada): Promise<ItemLido> {
    const p = conferir('products', await comCategoriaSePuder((comCategoria) => db().from('products').select(SELECT_DO_PRODUTO_FISCAL(comCategoria))
        .eq('tenant_id', tenantId).eq('id', e.productId).maybeSingle())) as Record<string, unknown> | null
    if (!p) throw new RecusaDaNfe(404, 'Produto não encontrado nesta empresa.')
    const chave = `m-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`
    return {
        saleItemId: chave, productId: e.productId, serviceId: null, descricaoManual: null, produto: produtoFiscalDaLinha(p),
        quantidade: e.quantidade, valorUnitario: e.valorUnitario, desconto: null, frete: null, outras: null, regimeDaFormacao: null, tributos: [],
    }
}

/** Reler a nota por cliente ou a manual: o emitente, o destinatário (do cliente), a numeração e, por item, o pedido (ou o produto). */
async function relerNotaSemVenda(tenantId: string, dados: DadosDoRascunho, clienteId: string | null): Promise<DadosDoRascunho> {
    const [emitente, destinatario, numeracao] = await Promise.all([lerEmitente(tenantId), lerDestinatario(tenantId, clienteId), lerNumeracao(tenantId)])
    const itens: ItemLido[] = []
    const cache = new Map<string, ReprecificacaoLida>()
    for (const it of dados.venda.itens) {
        if (it.pedido) {
            const rep = cache.get(it.pedido.saleId) ?? await reprecificacaoDaVenda(tenantId, it.pedido.saleId).catch((): ReprecificacaoLida | null => null)
            if (rep) cache.set(it.pedido.saleId, rep)
            const novo = rep?.itens.find((x) => x.chave === it.saleItemId)
            const linha = novo ? rep?.linhas.find((l) => l.saleItemId === novo.saleItemId) : null
            itens.push(novo && linha && rep ? itemDaNota(novo, linha, { saleId: it.pedido.saleId, codigo: rep.cabecalho.codigo, nItemPed: novo.nItemPed }) : it)
        } else if (it.productId) {
            const p = (await comCategoriaSePuder((comCategoria) => db().from('products').select(SELECT_DO_PRODUTO_FISCAL(comCategoria)).eq('tenant_id', tenantId).eq('id', it.productId).maybeSingle())).data as Record<string, unknown> | null
            itens.push(p ? { ...it, produto: produtoFiscalDaLinha(p) } : it)
        } else itens.push(it)
    }
    return { ...dados, emitente, destinatario, numeracao, venda: { ...dados.venda, itens } }
}

/** Os clientes do cadastro (para a nota manual), do nome. */
export async function listarClientesDoCadastro(tenantId: string): Promise<Array<{ id: string; nome: string | null; documento: string | null }>> {
    const c = conferir('customers', await db().from('customers').select('id, name, document').eq('tenant_id', tenantId).order('name').limit(5000)) as Array<Record<string, unknown>>
    return (c ?? []).map((x) => ({ id: String(x.id), nome: texto(x.name), documento: texto(x.document) }))
}

/** Os produtos do cadastro (para o item da nota manual). */
export async function listarProdutosParaNota(tenantId: string): Promise<Array<{ id: string; codigo: string | null; nome: string; unidade: string | null }>> {
    const p = conferir('products', await db().from('products').select('id, code, name, unit').eq('tenant_id', tenantId).is('deleted_at', null).order('name').limit(5000)) as Array<Record<string, unknown>>
    return (p ?? []).map((x) => ({ id: String(x.id), codigo: texto(x.code), nome: String(x.name ?? ''), unidade: texto(x.unit) }))
}

/** O cliente de uma venda desta empresa (o "Emitir NF-e" da venda abre a emissão já no cliente); a venda de outra empresa é 404. */
export async function clienteDaVenda(tenantId: string, saleId: string): Promise<{ clienteId: string | null; codigo: string | null }> {
    const s = conferir('sales', await db().from('sales').select('id, customer_id, sale_code').eq('tenant_id', tenantId).eq('id', saleId).maybeSingle()) as Record<string, unknown> | null
    if (!s) throw new RecusaDaNfe(404, 'Venda não encontrada nesta empresa.')
    return { clienteId: texto(s.customer_id), codigo: texto(s.sale_code) }
}

export { lerLinhasDaVenda }
