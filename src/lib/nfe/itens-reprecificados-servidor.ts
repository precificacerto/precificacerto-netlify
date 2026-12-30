/**
 * OS ITENS REPRECIFICADOS DA VENDA NO SERVIDOR (dono do produto, 30/12/2026). A regra é pura (`src/utils/nfe/itens-reprecificados.ts`); aqui se
 * lê a venda e a Precificação, e se grava o resultado em `sale_item_reprecificado` (migração 20261231000500), sempre no tenant do chamador.
 *
 *  - GRAVAR (`gravarReprecificacao`): chamado quando a venda é efetivada, no mesmo caminho que reparte o desconto entre as linhas
 *    (`distributeDiscountToItems`). FATO HISTÓRICO: se a venda já tem os itens gravados, nada muda (devolve os gravados); a gravação é um INSERT
 *    só (atômico), e a segunda chamada simultânea cai no UNIQUE e lê os da primeira. Nada aqui escreve a venda, o caixa ou o estoque.
 *  - LER (`reprecificacaoDaVenda`): os gravados; sem eles (venda anterior, gravação que falhou, ou a migração ainda não aplicada), calcula NA
 *    HORA só para exibir e levar à nota, e diz isso ("calculado agora, não gravado"; decisão do dono do produto a confirmar no PR).
 */
import { SELECT_DO_PRODUTO_FISCAL, comCategoriaSePuder, produtoFiscalDaLinha } from '@/lib/fiscal/cadastro-fiscal-servidor'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'
import { numeroDaPrecificacao } from '@/utils/nfe/itens-do-orcamento-ia'
import { reprecificarVenda, tributosDaDecupagem, type ItemDaPrecificacaoGravado, type ItemReprecificado, type TributoPorFora, type TributosDaFamilia } from '@/utils/nfe/itens-reprecificados'
import { buildBudgetDecompositionInput } from '@/utils/budget-decomposition-input'
import { buildDecomposition } from '@/utils/decomposition-dre'
import { DESPESAS_DA_VENDA_GRAVADA, itensDaVendaGravada } from '@/utils/decomposicao-da-venda-gravada'
import type { ItemLido, ProdutoFiscal, TributoGravado } from '@/utils/nfe/rascunho-da-nfe'
import { AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA, NfeSemEstrutura, RecusaDaNfe, conferir, db, numeroOuNulo, texto } from './banco-da-nfe'

export const AVISO_CALCULADO_AGORA =
    'calculado agora, não gravado: esta venda não tem os itens reprecificados gravados na efetivação (venda anterior a eles, ou a gravação falhou); os valores saem da Precificação e da venda como estão hoje'

export type CabecalhoDaVenda = {
    id: string; codigo: string | null; data: string | null; situacao: string | null; valorFinal: number | null
    formaPagamento: string | null; modoFrete: string | null; customerId: string | null
}

function tributosDoBreakdown(tb: unknown): TributoGravado[] | null {
    if (!tb || typeof tb !== 'object') return null
    const o = tb as { taxes_inside?: unknown; taxes_outside?: unknown }
    const linhas = [...(Array.isArray(o.taxes_inside) ? o.taxes_inside : []), ...(Array.isArray(o.taxes_outside) ? o.taxes_outside : [])] as Array<Record<string, unknown>>
    return linhas.map((l) => ({ type: String(l.type), base: Number(l.base), rate_pct: Number(l.rate_pct), amount: Number(l.amount) }))
}

/** O cabeçalho da venda e as linhas como a nota as lê (o produto com a classificação efetiva, a mesma do 0200 do SPED). */
export async function lerLinhasDaVenda(tenantId: string, saleId: string): Promise<{ cabecalho: CabecalhoDaVenda; linhas: ItemLido[]; brutas: Array<Record<string, unknown>> }> {
    const s = conferir('sales', await db().from('sales')
        .select('id, sale_code, sale_date, created_at, status, final_value, payment_method, freight_mode, customer_id')
        .eq('tenant_id', tenantId).eq('id', saleId).maybeSingle()) as Record<string, unknown> | null
    // a venda de outra empresa é "não encontrada" (a mesma resposta da que não existe: nada vaza)
    if (!s) throw new RecusaDaNfe(404, 'Venda não encontrada nesta empresa.')
    const itens = conferir('sale_items', await comCategoriaSePuder((comCategoria) => db().from('sale_items')
        .select(`id, product_id, service_id, description, quantity, unit_price, discount, freight_allocated_value, accessories_allocated_value, tax_breakdown, products(${SELECT_DO_PRODUTO_FISCAL(comCategoria)})`)
        .eq('sale_id', saleId).order('created_at'))) as Array<Record<string, unknown>>
    const linhas: ItemLido[] = (itens ?? []).map((i) => {
        const p = i.products as Record<string, unknown> | null
        const produto: ProdutoFiscal | null = p ? produtoFiscalDaLinha(p) : null
        const tb = i.tax_breakdown as Record<string, unknown> | null
        return {
            saleItemId: String(i.id), productId: texto(i.product_id), serviceId: texto(i.service_id), descricaoManual: texto(i.description), produto,
            quantidade: Number(i.quantity), valorUnitario: Number(i.unit_price), desconto: numeroOuNulo(i.discount), frete: numeroOuNulo(i.freight_allocated_value),
            outras: numeroOuNulo(i.accessories_allocated_value), regimeDaFormacao: texto(tb?.regime), tributos: tributosDoBreakdown(tb),
        }
    })
    return {
        cabecalho: {
            id: String(s.id), codigo: texto(s.sale_code), data: texto(s.sale_date) ?? texto(s.created_at), situacao: texto(s.status), valorFinal: numeroOuNulo(s.final_value),
            formaPagamento: texto(s.payment_method), modoFrete: texto(s.freight_mode), customerId: texto(s.customer_id),
        },
        linhas,
        brutas: itens ?? [],
    }
}

/**
 * A DECUPAGEM DA VENDA (rodada 2, dono do produto, 30/12/2026): a MESMA decomposição que a tela da venda monta do `decomposition_input`
 * congelado em cada item (`itensDaVendaGravada` → `buildBudgetDecompositionInput` → `buildDecomposition`), com o regime da empresa; dela saem
 * os tributos pós-desconto de cada agrupamento (`tributosDaDecupagem`). Nula quando a venda é anterior ao congelamento (algum item sem o
 * congelado) ou no Simples híbrido (a dedução da base do IBS/CBS vem do anexo e do RBT12 do tenant, que a tela lê do motor e o servidor não
 * tem: recalcular sem ela seria outro número — `faltou-dado-recusa-nomeada.md`).
 */
async function decupagemDaVenda(tenantId: string, brutas: Array<Record<string, unknown>>): Promise<{ decupagem: Map<string, TributosDaFamilia> | null; aviso: string | null }> {
    const g = itensDaVendaGravada(brutas)
    if (g.estado !== 'CONGELADA') return { decupagem: null, aviso: null }
    const ts = await db().from('tenant_settings').select('tax_regime').eq('tenant_id', tenantId).maybeSingle()
    const regime = ts.error ? null : texto((ts.data ?? {}).tax_regime)
    if (regime === 'SIMPLES_HIBRIDO') return { decupagem: null, aviso: 'Simples híbrido: a dedução da base do IBS/CBS (anexo e RBT12) não está no servidor; os tributos dos itens são os gravados na linha, sem o recálculo pós-desconto' }
    const params = buildBudgetDecompositionInput({ items: g.itens, discountPct: 0, despesas: DESPESAS_DA_VENDA_GRAVADA, regime })
    if (params.isEmpty) return { decupagem: null, aviso: null }
    const resultado = buildDecomposition(params.input)
    return { decupagem: tributosDaDecupagem(resultado, params.input.items.map((i) => i.id), new Map(g.itens.map((i) => [i.key, i.rates ?? null]))), aviso: null }
}

/** Os itens gravados de cada precificação `IA-<n>` citada nas linhas (sem os removidos); nulo = não achada nesta empresa (ou sem a seção). */
async function lerPrecificacoes(tenantId: string, linhas: readonly ItemLido[]): Promise<Map<number, ItemDaPrecificacaoGravado[] | null>> {
    const m = new Map<number, ItemDaPrecificacaoGravado[] | null>()
    for (const l of linhas) {
        const numero = l.serviceId ? null : numeroDaPrecificacao(l.produto?.codigo)
        if (numero === null || m.has(numero)) continue
        const o = await db().from('orcamentista_orcamento').select('id').eq('tenant_id', tenantId).eq('numero', numero).is('deleted_at', null).maybeSingle()
        let gravados: ItemDaPrecificacaoGravado[] | null = null
        if (!o.error && o.data) {
            const r = await db().from('orcamentista_orcamento_item').select('ordem, quantidade, tipologia, largura_mm, altura_mm, valor_por_dentro, valor_por_fora, componentes')
                .eq('tenant_id', tenantId).eq('orcamento_id', String((o.data as { id: string }).id)).is('removido_em', null).order('ordem')
            if (!r.error) gravados = ((r.data ?? []) as Array<Record<string, unknown>>).map((x) => {
                const pf = (x.componentes as { por_fora?: Record<string, unknown> } | null)?.por_fora ?? null
                const porFora = pf && ['ibs', 'cbs', 'is', 'ipi'].every((k) => Number.isFinite(Number(pf[k])))
                    ? { ibs: Number(pf.ibs), cbs: Number(pf.cbs), is: Number(pf.is), ipi: Number(pf.ipi) } : null
                return {
                    ordem: Number(x.ordem), quantidade: Number(x.quantidade), tipologia: texto(x.tipologia), largura_mm: numeroOuNulo(x.largura_mm), altura_mm: numeroOuNulo(x.altura_mm),
                    valor_por_dentro: numeroOuNulo(x.valor_por_dentro), valor_por_fora: numeroOuNulo(x.valor_por_fora), porFora,
                }
            })
        }
        m.set(numero, gravados)
    }
    return m
}

const listaDeTributos = (v: unknown): TributoGravado[] | null => (Array.isArray(v) ? (v as Array<Record<string, unknown>>).map((t) => ({ type: String(t.type), base: Number(t.base), rate_pct: Number(t.rate_pct), amount: Number(t.amount) })) : null)
const listaPorFora = (v: unknown): TributoPorFora[] | null => (Array.isArray(v) ? (v as Array<Record<string, unknown>>).map((t) => ({ type: String(t.type), base: numeroOuNulo(t.base), rate_pct: numeroOuNulo(t.rate_pct), amount: Number(t.amount) })) : null)

/** A linha gravada como o item da regra (a mesma forma que o cálculo devolve). */
export function itemDaLinhaGravada(x: Record<string, unknown>): ItemReprecificado {
    return {
        chave: String(x.chave), saleItemId: String(x.sale_item_id),
        familia: { codigo: texto(x.familia_codigo), descricao: String(x.familia_descricao ?? ''), ordem: Number(x.familia_ordem) },
        itemOrdem: numeroOuNulo(x.item_ordem), codigo: texto(x.codigo), descricao: String(x.descricao ?? ''), quantidade: Number(x.quantidade), unidade: texto(x.unidade),
        valorUnitarioAntes: numeroOuNulo(x.valor_unitario_antes), fator: numeroOuNulo(x.fator), valorUnitario: Number(x.valor_unitario), valorTotal: Number(x.valor_total),
        desconto: numeroOuNulo(x.desconto), frete: numeroOuNulo(x.frete), outras: numeroOuNulo(x.outras),
        tributosPorDentro: listaDeTributos(x.tributos_por_dentro), tributosPorFora: listaPorFora(x.tributos_por_fora),
        valorPorFora: numeroOuNulo(x.valor_por_fora), valorTotalComPorFora: Number(x.valor_total_com_por_fora),
        origem: String(x.origem) as ItemReprecificado['origem'], servico: x.servico === true, nItemPed: Number(x.n_item_ped),
        avisos: Array.isArray(x.avisos) ? (x.avisos as unknown[]).map(String) : [],
    }
}

function linhaParaGravar(tenantId: string, saleId: string, userId: string | null, it: ItemReprecificado): Record<string, unknown> {
    return {
        tenant_id: tenantId, sale_id: saleId, sale_item_id: it.saleItemId, chave: it.chave, n_item_ped: it.nItemPed,
        familia_ordem: it.familia.ordem, familia_codigo: it.familia.codigo, familia_descricao: it.familia.descricao, item_ordem: it.itemOrdem,
        codigo: it.codigo, descricao: it.descricao, quantidade: it.quantidade, unidade: it.unidade, valor_unitario_antes: it.valorUnitarioAntes, fator: it.fator,
        valor_unitario: it.valorUnitario, valor_total: it.valorTotal, desconto: it.desconto, frete: it.frete, outras: it.outras,
        tributos_por_dentro: it.tributosPorDentro, tributos_por_fora: it.tributosPorFora, valor_por_fora: it.valorPorFora, valor_total_com_por_fora: it.valorTotalComPorFora,
        origem: it.origem, servico: it.servico, avisos: it.avisos, criado_por: userId,
    }
}

export type ReprecificacaoLida = {
    cabecalho: CabecalhoDaVenda; linhas: ItemLido[]; itens: ItemReprecificado[]; avisos: string[]
    /** true = os itens gravados na efetivação (fato); false = calculados agora, não gravados. */
    gravado: boolean
}

/** Os gravados da venda, ou nulo quando não há (ou a tabela ainda não existe). */
async function lerGravados(tenantId: string, saleId: string): Promise<ItemReprecificado[] | null> {
    const r = await db().from('sale_item_reprecificado').select('*').eq('tenant_id', tenantId).eq('sale_id', saleId).order('n_item_ped')
    if (r.error) { if (ehEstruturaAusente(r.error)) return null; conferir('sale_item_reprecificado', r) }
    const linhas = (r.data ?? []) as Array<Record<string, unknown>>
    return linhas.length ? linhas.map(itemDaLinhaGravada).sort((a, b) => a.nItemPed - b.nItemPed) : null
}

/** Calcula a reprecificação da venda como ela está hoje (a regra pura sobre a venda e a Precificação lidas agora). */
async function calcular(tenantId: string, saleId: string) {
    const { cabecalho, linhas, brutas } = await lerLinhasDaVenda(tenantId, saleId)
    const precificacoes = await lerPrecificacoes(tenantId, linhas)
    const { decupagem, aviso } = await decupagemDaVenda(tenantId, brutas)
    const r = reprecificarVenda({ saleId, valorFinal: cabecalho.valorFinal, linhas, precificacoes, decupagem })
    return { cabecalho, linhas, ...r, avisos: aviso ? [aviso, ...r.avisos] : r.avisos }
}

export async function reprecificacaoDaVenda(tenantId: string, saleId: string): Promise<ReprecificacaoLida> {
    const gravados = await lerGravados(tenantId, saleId)
    if (gravados) {
        const { cabecalho, linhas } = await lerLinhasDaVenda(tenantId, saleId)
        const avisos = [...new Set(gravados.flatMap((i) => i.avisos))]
        return { cabecalho, linhas, itens: gravados, avisos, gravado: true }
    }
    const c = await calcular(tenantId, saleId)
    // o aviso do "calculado agora" só importa onde a reprecificação muda alguma coisa: a família da Precificação (ou a que não se desdobrou)
    const temFamilia = c.itens.some((i) => i.origem !== 'LINHA')
    return { cabecalho: c.cabecalho, linhas: c.linhas, itens: c.itens, avisos: temFamilia ? [AVISO_CALCULADO_AGORA, ...c.avisos] : c.avisos, gravado: false }
}

/**
 * Grava os itens reprecificados da venda efetivada (fato histórico): se já estão gravados, devolve-os sem mudar nada. Só venda COMPLETED desta
 * empresa. Sem a migração 20261231000500: 409 com o aviso nomeado (a tela calcula na hora).
 */
export async function gravarReprecificacao(tenantId: string, userId: string | null, saleId: string): Promise<{ jaGravado: boolean; itens: ItemReprecificado[]; avisos: string[] }> {
    const r0 = await db().from('sale_item_reprecificado').select('*').eq('tenant_id', tenantId).eq('sale_id', saleId).order('n_item_ped')
    if (r0.error) conferir('sale_item_reprecificado', r0, AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA)
    const ja = (r0.data ?? []) as Array<Record<string, unknown>>
    if (ja.length) { const its = ja.map(itemDaLinhaGravada); return { jaGravado: true, itens: its, avisos: [...new Set(its.flatMap((i) => i.avisos))] } }
    const c = await calcular(tenantId, saleId)
    if (c.cabecalho.situacao !== 'COMPLETED') throw new RecusaDaNfe(409, `A venda ${c.cabecalho.codigo ?? saleId} está ${c.cabecalho.situacao ?? 'sem situação'}: os itens reprecificados se gravam só na venda efetivada.`)
    if (!c.itens.length) return { jaGravado: false, itens: [], avisos: c.avisos }
    const ins = await db().from('sale_item_reprecificado').insert(c.itens.map((it) => linhaParaGravar(tenantId, saleId, userId, it))).select('id')
    if (ins.error) {
        // a outra chamada gravou primeiro (o UNIQUE da chave por venda): o fato é o dela
        if (ins.error.code === '23505') return gravarReprecificacao(tenantId, userId, saleId)
        if (ehEstruturaAusente(ins.error)) throw new NfeSemEstrutura(AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA)
        conferir('sale_item_reprecificado', ins)
    }
    return { jaGravado: false, itens: c.itens, avisos: c.avisos }
}
