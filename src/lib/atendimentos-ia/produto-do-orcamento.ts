/**
 * OS CAMPOS DO PRODUTO DO ORÇAMENTO I.A. (dono do produto, 23/12/2026: "fez um levantamento, precificou, e já tem que estar disponível lá dentro dos
 * orçamentos [...] Não precisa de nenhuma liberação"). O orçamento I.A. precificado vira o produto `IA-<número>` na tabela do vendedor (16/11/2026),
 * e é desse produto que o orçamento comercial e a decomposição leem custo e tributos.
 *
 * ESTE É O ÚNICO MAPEAMENTO desse produto (`copia-divergente.md`). Até 23/12/2026 ele morava no salvar da tela de Produtos, no caminho `alvo` de
 * `gravarComoProduto` (`content.component.tsx`), e só a tela o escrevia: o agente precificava pelo servidor e nunca gravava produto — medido em
 * produção, 24 precificações e só 4 produtos, exatamente as que alguém abriu e salvou. Agora a tela, o agente e o Novo Orçamento chamam o mesmo
 * gravador do servidor (`produto-do-orcamento-servidor.ts`), e ele monta a linha AQUI.
 *
 * A REGRA DESTE MÓDULO É REPRODUZIR A TELA, CAMPO A CAMPO: a prova é `produto-do-orcamento-paridade.test.ts`, com o que a tela gravava ANTES desta
 * mudança congelado como esperado. A ÚNICA exceção, decidida pelo dono do produto em 23/12/2026 ("a decupagem serve para aferir [...] os percentuais e
 * os valores que foram considerados [...] na precificação"): os TRIBUTOS. A tela gravava os sugeridos das credenciais e IBS/CBS/IS/IPI em 0, embora o
 * preço tivesse usado outros (o editado à mão, a referência da empresa); o produto grava agora os EM USO, e a paridade afirma essa diferença campo a
 * campo. `product_type` PRODUZIDO na família de revenda continua como a tela gravava.
 *
 * Puro: as entradas vêm de `formarPrecoDoOrcamento` (a conta que a tela também faz, provada igual por `o-servidor-forma-o-preco-da-tela.test.tsx`).
 */
import { buildDestinationSnapshot } from '@/utils/destination-snapshot'
import { computeIvaDualOutside } from '@/utils/iva-dual-outside'
import { resolveIvaDualEffectiveRate } from '@/utils/item-tax-rates'
import { resolveReducoesDoItem } from '@/utils/classificacao-fiscal'
import { resolveProductTaxPercentToPersist } from '@/utils/product-tax-percent'
import { paraGravar } from '@/utils/tributo-por-dentro-informado'
import { externalOpsCoefficientToFreeze } from '@/utils/product-price-construction'
import { fabricacaoDoOrcamento, type ItemNaPrecificacao } from './precificacao-do-orcamento'
import type { ContaDoPrecoDoOrcamento } from './preco-do-orcamento'
import type { TabelaDoVendedor } from './tabela-do-vendedor'

/** O produto gravado, como as rotas e o Novo Orçamento o recebem. */
export type ProdutoDoOrcamentoGravado = { id: string; code: string; sale_price: number; commission_table_id: string }
/** O resultado do gravador (`produto-do-orcamento-servidor.ts`): o produto e a tabela, ou a recusa nomeada (nada gravado). */
export type ResultadoDoProdutoDoOrcamento =
    | { produto: ProdutoDoOrcamentoGravado; tabela: TabelaDoVendedor; /** o produto levou a precificação GRAVADA, e por quê (23/12/2026) */ aviso?: string; /** já estava assim: nada escrito */ inalterado?: true }
    | { recusa: string; tipo?: TipoDaRecusaDoProduto }
/** O TIPO da recusa, para o log: a frase nomeia o vendedor e as tabelas, e nome de pessoa não vai ao log (a regra dos testes da conversa). */
export type TipoDaRecusaDoProduto = 'VINCULO' | 'PRECO_NAO_SE_FORMA' | 'SEM_PRECIFICACAO' | 'SEM_INTERNA' | 'SEM_TABELA' | 'CODIGO_REPETIDO' | 'FALHA'

/** A parte do rastro `[IA]` do produto: `produto=IA-<n>` gravado, ou `produto=recusado tipo=<TIPO>` — sem a frase, que pode trazer o nome do vendedor. */
export const rastroDoProduto = (r: ResultadoDoProdutoDoOrcamento): string =>
    ('produto' in r ? `produto=${r.produto.code}${r.aviso ? ' preco=gravado' : ''}` : `produto=recusado tipo=${r.tipo ?? 'FALHA'}`)

export type EntradaDoProdutoDoOrcamento = {
    tenantId: string
    /** `codigoDoProdutoDoOrcamento(numero)`: `IA-<número>`. */
    codigo: string
    /** `nomeDoProdutoDoOrcamento(numeroExibido, cliente)`. */
    nome: string
    /** A tabela de produtos do vendedor (`decidirTabela`). */
    tabelaId: string
    itens: readonly ItemNaPrecificacao[]
    conta: ContaDoPrecoDoOrcamento
    agora: Date
    /**
     * A PRECIFICAÇÃO GRAVADA, quando ela não é o preço que a conta forma hoje (dono do produto, 23/12/2026: "o que tiver lá tem que estar disponível
     * para selecionar"). A precificação gravada é o FATO (`fato-vs-referencia.md`): o produto leva o preço dela — `sale_price` e `sale_price_after_taxes`
     * = a venda gravada, `sale_price_base` = a interna gravada (e o por fora é recalculado sobre ela) —, o custo das linhas gravadas do orçamento e os
     * percentuais gravados. Os tributos e o resto vêm da conta de hoje, como sempre. Ausente: o preço formado hoje (é o mesmo da precificação).
     */
    gravado?: PrecificacaoGravada
}

/** O que a precificação gravou no orçamento: a venda, a interna, o custo das linhas e os três percentuais. */
export type PrecificacaoGravada = { valorVenda: number; interna: number; custo: number; comissao: number; rt: number; lucro: number }

/** As colunas de `products` que o produto do orçamento grava (a tela as gravava em quatro escritas; aqui é uma linha só). */
export function camposDoProdutoDoOrcamento(e: EntradaDoProdutoDoOrcamento): Record<string, unknown> {
    const { info, p, em, das, usuario, calcBase } = e.conta
    const regime = usuario.taxableRegime
    const isLRorLP = regime === 'LUCRO_REAL' || regime === 'LUCRO_PRESUMIDO'
    const isLRorLPorSH = isLRorLP || regime === 'SIMPLES_HIBRIDO'
    // A tela mantinha o tipo do CABEÇALHO, PRODUZIDO, em todo orçamento (`productType`); o tipo do motor (REVENDA na família de revenda) não chegava
    // ao produto. Reproduzido como era: o `product_type`, o divisor do rendimento e a construção do destino.
    const productType = 'PRODUZIDO' as const
    const yieldQty = 1
    const yieldDivisor = yieldQty
    // os acréscimos não existem no orçamento (frete, seguro e acessórias da tela ficam em 0)
    const terceirizadas = 0
    const totalProductPrice = Number(info.totalProductPrice) || 0
    const salePriceToSave = (totalProductPrice + terceirizadas) / yieldDivisor
    // o que o `ProductPrice` emitia (`PrecoEmitido`): `finalPrice` = `finalPriceWithTaxes`, `basePrice` = `finalSalePrice`, por unidade (÷ 1)
    const finalPrice = p.finalPriceWithTaxes / yieldDivisor
    const basePrice = p.finalSalePrice / yieldDivisor
    const g = e.gravado
    const salePrice = g ? g.valorVenda : finalPrice > 0 ? finalPrice : salePriceToSave

    const campos: Record<string, unknown> = {
        tenant_id: e.tenantId,
        code: e.codigo,
        name: e.nome,
        description: null,
        section_id: null,
        commission_table_id: e.tabelaId,
        yield_quantity: yieldQty,
        yield_unit: 'UN',
        unit: 'UN',
        sale_price: salePrice,
        cost_total: g ? g.custo : Number(info.productCost) || 0,
        profit_percent: g ? g.lucro : Number(info.productProfitPercent) || 0,
        commission_percent: g ? g.comissao : Number(info.salesCommissionPercent) || 0,
        rt_reserve_percent: g ? g.rt : Number(info.rtReservePercent) || 0,
        product_type: productType,
        // PRODUZIDO não tem item base (`derivarBaseItemId`)
        base_item_id: null,
        ncm_code: null,
        nbs_code: null,
        updated_at: e.agora.toISOString(),
        // a FABRICAÇÃO das esquadrias é a mão de obra produtiva, na coluna que o orçamento comercial lê primeiro
        productive_labor_total: fabricacaoDoOrcamento(e.itens),
        // o DAS: no Simples, a alíquota do CNPJ da família (a tela a recebia como a automática da base); fora dele, nulo
        custom_tax_percent: resolveProductTaxPercentToPersist({
            isMei: das === null ? !!calcBase.isMei : false,
            isSimples: regime === 'SIMPLES_NACIONAL',
            customTaxPercent: null,
            autoTaxPercent: das ?? calcBase.taxPct,
        }),
        additional_irpj_percent: 0,
    }

    if (isLRorLPorSH) {
        // OS TRIBUTOS QUE O PREÇO USOU (dono do produto, 23/12/2026: "a decupagem serve para aferir, auditar exatamente os percentuais e os
        // valores que foram considerados [...] na precificação"). A tela gravava os SUGERIDOS das credenciais, e o editado à mão só entrava no
        // preço: medido no IA-24 (ICMS 10 e PIS/COFINS 5 à mão), a decupagem lia 17% e 7,6775% e mostrava lucro de R$ 736,69 onde a precificação
        // formou R$ 4.110,20. Agora o produto leva os tributos EM USO (`em`), e a decupagem com desconto zero devolve os números da precificação.
        campos.icms_pct = paraGravar(em.icms)
        campos.pis_cofins_pct = paraGravar(em.pisCofinsEfetivo)
        campos.iva_dual_reduction_factor = null
        campos.cst_ibs_cbs_code = null
        campos.cclass_trib = null
        campos.cclass_trib_origem = null
        campos.cclass_trib_source_published_at = null
        // as reduções do IVA em uso (a tela não tinha onde guardá-las: o editado à mão ia só ao preço)
        campos.iva_reduction_ibs_pct = em.reducaoIbs ?? null
        campos.iva_reduction_cbs_pct = em.reducaoCbs ?? null
        const ibsRef = e.conta.ibsDaEmpresa ?? 0
        const cbsRef = e.conta.cbsDaEmpresa ?? 0
        campos.ibs_reference_pct = ibsRef > 0 ? ibsRef : null
        campos.cbs_reference_pct = cbsRef > 0 ? cbsRef : null
        const saleBase = g ? g.interna : basePrice > 0 ? basePrice : salePriceToSave
        const opDentro = Math.max(0, saleBase - terceirizadas)
        // IBS, CBS, IS e IPI EM USO (a tela gravava 0 aqui: os do produto, que o orçamento não tem). A alíquota não informada (nula) não entrou no
        // preço; o produto a guarda como 0, que é o que a coluna sempre recebeu
        const reducoes = resolveReducoesDoItem({ iva_reduction_ibs_pct: em.reducaoIbs ?? null, iva_reduction_cbs_pct: em.reducaoCbs ?? null, iva_dual_reduction_factor: null })
        const ibsPct = em.ibs ?? 0
        const cbsPct = em.cbs ?? 0
        const isPct = em.is ?? 0
        const ipiPct = em.ipi ?? 0
        const iva = computeIvaDualOutside({
            opInterna: opDentro,
            despAcessorias: terceirizadas,
            icmsPct: isLRorLP ? (em.icms as number) : 0,
            pisCofinsPct: isLRorLP ? (em.pisCofinsEfetivo as number) : 0,
            issPct: 0,
            isPct,
            ibsPct: resolveIvaDualEffectiveRate(ibsPct, reducoes.ibs) || 0,
            cbsPct: resolveIvaDualEffectiveRate(cbsPct, reducoes.cbs) || 0,
            ipiPct,
        })
        campos.taxes_launched = true
        campos.is_pct = isPct
        // os R$ por fora: os que o PREÇO usou (`p`, a matriz); com a precificação gravada (outra base), recalculados sobre a interna gravada
        campos.is_value = g ? iva.isValue : p.taxIsValue
        campos.ibs_pct = ibsPct
        campos.ibs_value = g ? iva.ibsValue : p.taxIbsValue
        campos.cbs_pct = cbsPct
        campos.cbs_value = g ? iva.cbsValue : p.taxCbsValue
        campos.ipi_pct = ipiPct
        campos.ipi_value = g ? iva.ipiValue : p.taxIpiValue
        campos.ibs_base_code = null
        campos.cbs_base_code = null
        campos.is_base_code = null
        campos.ipi_base_code = null
        // R3 — o `c` desta construção, congelado com o preço (fato histórico); nulo quando a matriz não governou
        campos.external_ops_coefficient = externalOpsCoefficientToFreeze(p._matriz)
        campos.sale_price_base = saleBase
        campos.sale_price_after_taxes = salePrice
        campos.valor_precificado_icms_piscofins = totalProductPrice / yieldDivisor
        // ICMS-ST e DIFAL não existem no orçamento (os acionadores da tela ficam desligados)
        campos.icms_st_value = 0
        campos.difal_value = 0
        campos.fcp_value = 0
    }

    campos.icms_st_active = false
    campos.difal_active = false
    campos.st_difal_interestadual = false
    campos.difal_base_dupla = false
    campos.mva_original_pct = null
    campos.icms_alq_interna_destino_pct = null
    campos.icms_alq_interestadual_origem_pct = null
    campos.icms_interna_origem_pct = null
    campos.fcp_alq_pct = null
    campos.recurrence_active = false
    campos.recurrence_days = null
    campos.recurrence_message = null
    // D-A: o destino de cada categoria, congelado junto com o preço
    campos.destination_snapshot = buildDestinationSnapshot({
        construction: 'INDUSTRIALIZACAO', tenantCalcType: usuario.calcType, gravadoEm: e.agora.toISOString(),
    })
    return campos
}
