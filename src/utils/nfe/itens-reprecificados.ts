/**
 * OS ITENS REPRECIFICADOS DA VENDA — o 2º DEGRAU DA CASCATA DO DESCONTO (dono do produto, 30/12/2026). PURO.
 *
 * O dono do produto: "Depois de aplicar o desconto da decupagem lá em orçamentos, podem existir alumínio, PVC, porta interna, ACM… várias
 * famílias. Cada uma deve ter o seu valor proporcional ao agrupamento, após desconto. E esse proporcional é dividido pelos itens na mesma
 * proporção. É uma cascata de proporções para encontrar o valor unitário de cada item." E: "é como se os itens tivessem um novo preço […] ali vai
 * carregar a individualidade do valor de cada item, já precificado na operação por dentro, com o valor do IBS/CBS calculado por fora."
 *
 * O que já existia (medido no #652): o 1º degrau — o total com desconto repartido entre as LINHAS da venda (`distributeDiscountToItems`: uma linha
 * por família, o produto `IA-<n>` da Precificação, ou um produto comum) — é gravado em `sale_items.unit_price`. O 2º degrau — a linha da família
 * repartida entre os ITENS da Precificação — não existia: o valor por item gravado na Precificação (`orcamentista_orcamento_item.valor_por_dentro`
 * e `valor_por_fora`, o total do item; `componentes.por_fora` com IBS, CBS, IS e IPI) é o de ANTES do desconto.
 *
 * A regra daqui, em CENTAVOS e pelo MAIOR RESTO em cada degrau (Σ fecha ao centavo):
 *  1. o valor de cada família é a linha da venda: `unit_price × quantidade − discount`. A soma das famílias é o total da venda: quando a soma das
 *     linhas difere do `final_value` só pelo arredondamento das 4 casas do 1º degrau (até um centavo por linha), o `final_value` é repartido entre
 *     as linhas pelo valor delas; diferença maior não é escondida — fica a soma das linhas, com o aviso nomeado.
 *  2. a família `IA-<n>` se reparte entre os itens da Precificação pelo total gravado de cada um (por dentro + por fora): Σ itens = a família.
 *     O fator da família é valor da família ÷ (Σ gravado × quantidade da linha); o unitário de antes é o total gravado do item ÷ a quantidade dele.
 *  3. o total de cada item se reparte entre a OPERAÇÃO POR DENTRO e o POR FORA na proporção gravada do item; o por fora, entre IBS, CBS, IS e IPI
 *     na proporção de `componentes.por_fora`. O valor unitário reprecificado é o por dentro ÷ a quantidade (o vProd da nota).
 *  4. os tributos POR DENTRO (ICMS, PIS, COFINS, ISS) são os que a formação de preço gravou na LINHA (`tax_breakdown.taxes_inside`), base e valor
 *     repartidos pelo por dentro de cada item; a alíquota não se reparte. Nada é recalculado.
 *  5. O IPI NÃO DOBRA. O preço do produto `IA-<n>` já CONTÉM o por fora da Precificação; o por fora do item vem de `componentes.por_fora` × o
 *     fator. Se a formação de preço da linha também gravou por fora (`taxes_outside`), o VALOR dele não é somado de novo (só a alíquota e a base,
 *     quando existem, são lidas para a nota), e o aviso diz isso.
 *  6. a linha que não é `IA-<n>` (produto comum) vira UM item com o próprio `unit_price` efetivado, o `discount` e os tributos gravados.
 *  7. FALTOU DADO (`faltou-dado-recusa-nomeada.md`): a precificação não achada, sem o valor por item (anterior a 30/11/2026), com quantidade
 *     inválida ou sem total → a família vai como LINHA INTEIRA, com o aviso nomeado, editável à mão na nota. Por fora sem o detalhe por tributo
 *     → o item fica sem o por fora detalhado (ausente, nunca zero — `ausente-vs-falso.md`), com o aviso.
 *
 * FATO HISTÓRICO (`fato-vs-referencia.md`): o resultado é GRAVADO quando a venda é efetivada (`sale_item_reprecificado`) e não muda depois. Para
 * a venda anterior a isso, o servidor calcula na hora SÓ para exibir e levar à nota, marcado "calculado agora, não gravado".
 */
import type { ItemLido, TributoGravado } from './rascunho-da-nfe'
import { numeroDaPrecificacao, repartirCentavos } from './itens-do-orcamento-ia'

/** Um item da Precificação como o servidor o lê (sem os removidos), com o detalhe do por fora. */
export type ItemDaPrecificacaoGravado = {
    ordem: number; quantidade: number; tipologia: string | null; largura_mm: number | null; altura_mm: number | null
    valor_por_dentro: number | null; valor_por_fora: number | null
    /** `componentes.por_fora` (ibs, cbs, is, ipi, em reais, o total do item); nulo quando a Precificação não o gravou. */
    porFora: { ibs: number; cbs: number; is: number; ipi: number } | null
}

export const TRIBUTOS_POR_DENTRO = ['ICMS', 'PIS', 'COFINS', 'ISS'] as const
export const TRIBUTOS_POR_FORA = ['IPI', 'IBS', 'CBS', 'IS'] as const
const ehPorDentro = (t: string) => (TRIBUTOS_POR_DENTRO as readonly string[]).includes(t)
const ehPorFora = (t: string) => (TRIBUTOS_POR_FORA as readonly string[]).includes(t)

/** Uma linha de tributo POR FORA do item: o valor sempre; a base e a alíquota só quando a formação de preço da linha as gravou. */
export type TributoPorFora = { type: string; base: number | null; rate_pct: number | null; amount: number }

export type OrigemDoItem = 'PRECIFICACAO' | 'LINHA' | 'LINHA_INTEIRA'

export type ItemReprecificado = {
    /** A chave do item na nota: o `sale_item_id` (linha comum ou inteira) ou `<sale_item_id>-i<ordem>` (item da Precificação). */
    chave: string
    saleItemId: string
    familia: { codigo: string | null; descricao: string; ordem: number }
    itemOrdem: number | null
    codigo: string | null
    descricao: string
    quantidade: number
    unidade: string | null
    /** O unitário de ANTES do desconto (o gravado na Precificação); ausente na linha comum (o 1º degrau já está no `unit_price`). */
    valorUnitarioAntes: number | null
    /** valor da família ÷ (Σ gravado × quantidade da linha); ausente na linha comum e na inteira. */
    fator: number | null
    /** OPERAÇÃO POR DENTRO: o unitário reprecificado (10 casas, a precisão do vUnCom) e o total do item. */
    valorUnitario: number
    valorTotal: number
    /** O desconto do item (`sale_items.discount`) na linha comum; no item da Precificação ele já está no valor da família. */
    desconto: number | null
    frete: number | null
    outras: number | null
    tributosPorDentro: TributoGravado[] | null
    tributosPorFora: TributoPorFora[] | null
    /** O total por fora do item; ausente quando não se sabe (a linha inteira sem o detalhe). */
    valorPorFora: number | null
    valorTotalComPorFora: number
    origem: OrigemDoItem
    servico: boolean
    /** A posição do item na venda (1..N): o `nItemPed` da nota. */
    nItemPed: number
    avisos: string[]
}

export type EntradaDaReprecificacao = {
    saleId: string
    valorFinal: number | null
    /** As linhas da venda como `lerVenda` as lê (o produto com o código; os tributos de dentro e de fora juntos). */
    linhas: readonly ItemLido[]
    /** Os itens gravados de cada precificação citada (`IA-<n>` → itens); nulo = não achada nesta empresa. */
    precificacoes: ReadonlyMap<number, readonly ItemDaPrecificacaoGravado[] | null>
    /** Os tributos pós-desconto de cada linha (agrupamento) pela regra da decupagem (`tributosDaDecupagem`); ausente = venda sem a decupagem congelada. */
    decupagem?: ReadonlyMap<string, TributosDaFamilia> | null
}

/** Os tributos de um agrupamento (uma coluna da decupagem), pós-desconto: base, alíquota e valor de cada um. */
export type TributosDaFamilia = { porDentro: TributoGravado[]; porFora: TributoPorFora[] }

/**
 * OS TRIBUTOS PÓS-DESCONTO DE CADA AGRUPAMENTO PELA REGRA DA DECUPAGEM (dono do produto, 30/12/2026, rodada 2 do #654: "após o desconto é
 * OBRIGATÓRIO recalcular o ICMS, o PIS e COFINS e todos os outros impostos, porque muda a base de cálculo; é só respeitar a regra que já existe
 * lá na decupagem"). Lê as linhas que a MESMA função da tela produz (`buildDecomposition`, R15–R20 de `cascata-lucro-real.md`) — nenhuma
 * conta de imposto aqui (`copia-divergente.md`):
 *  - ICMS e ISS: o valor da coluna, a base (a receita de produtos pós-desconto) e a alíquota do item (`pctPerItem`);
 *  - PIS/COFINS: a decupagem tem UMA linha (a nominal somada, sobre `P − ICMS − ISS`); a NF-e pede as duas, então o valor se reparte pelas
 *    alíquotas cadastradas do item (`rates.pis_pct` e `cofins_pct`), com a mesma base; sem elas, a linha não se abre (ausente, com o aviso);
 *  - IBS, CBS, IS e IPI: o valor da coluna, a base do código 4 (`basePerItem`) e a alíquota efetiva, quando a construção as trouxe; sem
 *    elas, base e alíquota ficam ausentes (a nota pede à mão), nunca um par derivado.
 * `ids` é paralelo às colunas (`input.items[k].id`); `rates`, as alíquotas de cada coluna.
 */
export function tributosDaDecupagem(
    resultado: { rows: ReadonlyArray<{ key: string; perItem: number[]; basePerItem: number[]; pctPerItem: number[] }> },
    ids: readonly string[],
    rates: ReadonlyMap<string, { pis_pct?: number | null; cofins_pct?: number | null } | null>,
): Map<string, TributosDaFamilia> {
    const linha = (k: string) => resultado.rows.find((x) => x.key === k) ?? null
    const out = new Map<string, TributosDaFamilia>()
    ids.forEach((id, k) => {
        const porDentro: TributoGravado[] = []
        for (const [chave, tipo] of [['icms', 'ICMS'], ['iss', 'ISS']] as const) {
            const l = linha(chave)
            if (l && (l.pctPerItem[k] ?? 0) > 0) porDentro.push({ type: tipo, base: r(c(l.basePerItem[k])), rate_pct: l.pctPerItem[k], amount: r(c(-l.perItem[k])) })
        }
        const pc = linha('pis_cofins')
        const rt = rates.get(id) ?? null
        const pis = Number(rt?.pis_pct) || 0, cofins = Number(rt?.cofins_pct) || 0
        if (pc && (pc.pctPerItem[k] ?? 0) > 0 && pis > 0 && cofins > 0) {
            const pesos = [Math.round(pis * 1e6), Math.round(cofins * 1e6)]
            const [vp, vc] = repartirCentavos(c(-pc.perItem[k]), pesos)
            const base = r(c(pc.basePerItem[k]))
            porDentro.push({ type: 'PIS', base, rate_pct: pc.pctPerItem[k] * pis / (pis + cofins), amount: r(vp) })
            porDentro.push({ type: 'COFINS', base, rate_pct: pc.pctPerItem[k] * cofins / (pis + cofins), amount: r(vc) })
        }
        const porFora: TributoPorFora[] = []
        for (const t of ['ibs', 'cbs', 'is', 'ipi'] as const) {
            const l = linha(`por_fora_${t}`)
            if (!l || c(-l.perItem[k]) === 0) continue
            porFora.push({ type: t.toUpperCase(), base: l.basePerItem.length ? r(c(l.basePerItem[k])) : null, rate_pct: l.pctPerItem.length ? l.pctPerItem[k] : null, amount: r(c(-l.perItem[k])) })
        }
        out.set(id, { porDentro, porFora })
    })
    return out
}

export type Reprecificacao = { itens: ItemReprecificado[]; avisos: string[] }

const c = (v: number) => Math.round((v + Number.EPSILON) * 100)
const r = (cent: number) => cent / 100
const reais = (cent: number) => (cent / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const r10 = (v: number) => Math.round(v * 1e10) / 1e10
/** quantidade × unitário ao centavo, sem o erro binário (12,5 × 37,37 = 467,13). */
const produtoEmCentavos = (unitario: number, quantidade: number) => Math.round(Number((unitario * quantidade * 100).toPrecision(15)))

/** O valor da linha em centavos: unitário × quantidade − desconto. */
export const valorDaLinha = (l: ItemLido) => produtoEmCentavos(l.valorUnitario, l.quantidade) - c(l.desconto ?? 0)

/** Por que a precificação não se desdobra (a família vai inteira), ou nulo quando dá. */
export function faltaNaPrecificacao(numero: number, itens: readonly ItemDaPrecificacaoGravado[] | null | undefined): string | null {
    const nome = `IA-${numero}`
    if (!itens || itens.length === 0) return `a precificação ${nome} não foi achada nesta empresa (ou não tem itens): a família vai como linha inteira, editável na nota`
    const semValor = itens.filter((i) => i.valor_por_dentro === null || i.valor_por_fora === null).map((i) => i.ordem)
    if (semValor.length) return `a precificação ${nome} não tem o valor por item gravado (item${semValor.length > 1 ? 's' : ''} ${semValor.join(', ')}; precificação anterior a 30/11/2026 — salve a precificação de novo): a família vai como linha inteira, editável na nota`
    if (itens.some((i) => !Number.isInteger(i.quantidade) || i.quantidade < 1)) return `a precificação ${nome} tem item com quantidade inválida: a família vai como linha inteira`
    const soma = itens.reduce((s, i) => s + c(i.valor_por_dentro as number) + c(i.valor_por_fora as number), 0)
    if (soma <= 0) return `a precificação ${nome} tem total zero: a família vai como linha inteira`
    return null
}

/** Os tributos de uma linha da venda, separados em por dentro e por fora (o que não é nenhum dos dois fica com o por dentro, como gravado). */
function separar(tributos: readonly TributoGravado[] | null) {
    if (tributos === null) return { dentro: null as TributoGravado[] | null, fora: null as TributoGravado[] | null }
    return { dentro: tributos.filter((t) => !ehPorFora(t.type)), fora: tributos.filter((t) => ehPorFora(t.type)) }
}

/** A linha como UM item (comum, ou a família que não se desdobra). */
function itemDaLinha(l: ItemLido, familia: ItemReprecificado['familia'], valorCent: number, origem: OrigemDoItem, nItemPed: number, avisos: string[]): ItemReprecificado {
    const { dentro, fora } = separar(l.tributos)
    const porFora = fora ? fora.reduce((s, t) => s + c(t.amount), 0) : null
    return {
        chave: l.saleItemId, saleItemId: l.saleItemId, familia, itemOrdem: null,
        codigo: l.produto?.codigo ?? null, descricao: l.produto?.nome ?? l.descricaoManual ?? '—', quantidade: l.quantidade, unidade: l.produto?.unidade ?? null,
        valorUnitarioAntes: null, fator: null, valorUnitario: l.valorUnitario, valorTotal: r(valorCent), desconto: l.desconto, frete: l.frete, outras: l.outras,
        tributosPorDentro: dentro, tributosPorFora: fora ? fora.map((t) => ({ type: t.type, base: t.base, rate_pct: t.rate_pct, amount: t.amount })) : null,
        valorPorFora: porFora === null ? null : r(porFora), valorTotalComPorFora: r(valorCent + (porFora ?? 0)),
        origem, servico: !!l.serviceId, nItemPed, avisos,
    }
}

/** A linha como UM item, com os tributos pós-desconto da decupagem: o por dentro é o valor da linha menos o por fora da coluna. */
function itemDaLinhaPelaDecupagem(l: ItemLido, familia: ItemReprecificado['familia'], valorCent: number, origem: OrigemDoItem, nItemPed: number, avisos: string[], dec: TributosDaFamilia): ItemReprecificado {
    const fora = dec.porFora.reduce((s, t) => s + c(t.amount), 0)
    const dentro = valorCent - fora
    return {
        chave: l.saleItemId, saleItemId: l.saleItemId, familia, itemOrdem: null,
        codigo: l.produto?.codigo ?? null, descricao: l.produto?.nome ?? l.descricaoManual ?? '—', quantidade: l.quantidade, unidade: l.produto?.unidade ?? null,
        valorUnitarioAntes: null, fator: null, valorUnitario: r10(r(dentro) / l.quantidade), valorTotal: r(dentro), desconto: null, frete: l.frete, outras: l.outras,
        tributosPorDentro: dec.porDentro.map((t) => ({ ...t })), tributosPorFora: dec.porFora.map((t) => ({ ...t })),
        valorPorFora: r(fora), valorTotalComPorFora: r(valorCent), origem, servico: !!l.serviceId, nItemPed, avisos,
    }
}

/** Reparte cada linha de tributo (base e valor) pelos pesos; a alíquota fica. */
function repartirTributos(linhas: readonly TributoGravado[] | null, pesos: readonly number[]): Array<TributoGravado[] | null> {
    if (linhas === null) return pesos.map((): TributoGravado[] | null => null)
    const partes = linhas.map((t) => ({ t, bases: repartirCentavos(c(t.base), pesos), valores: repartirCentavos(c(t.amount), pesos) }))
    return pesos.map((_, k) => partes.map(({ t, bases, valores }) => ({ type: t.type, base: r(bases[k]), rate_pct: t.rate_pct, amount: r(valores[k]) })))
}

export function reprecificarVenda(e: EntradaDaReprecificacao): Reprecificacao {
    const avisos: string[] = []
    const linhas = [...e.linhas]
    // ── 1º degrau, conferido: Σ famílias = total da venda
    const brutos = linhas.map(valorDaLinha)
    const soma = brutos.reduce((s, x) => s + x, 0)
    let familias = brutos
    if (e.valorFinal !== null && linhas.length) {
        const alvo = c(e.valorFinal)
        const dif = alvo - soma
        if (dif !== 0 && Math.abs(dif) <= linhas.length && brutos.every((b) => b >= 0) && soma > 0) familias = repartirCentavos(alvo, brutos)
        // a diferença só importa onde há família a reprecificar (a venda comum soma o IPI por cima das linhas, como sempre somou)
        else if (dif !== 0 && linhas.some((l) => !l.serviceId && numeroDaPrecificacao(l.produto?.codigo) !== null)) avisos.push(`a soma das linhas da venda (${reais(soma)}) difere do total da venda (${reais(alvo)}) em ${reais(dif)}: os itens somam as linhas, e a diferença não é repartida`)
    }

    const itens: ItemReprecificado[] = []
    let n = 0
    let semDecupagem = false
    linhas.forEach((l, k) => {
        const familia = { codigo: l.produto?.codigo ?? null, descricao: l.produto?.nome ?? l.descricaoManual ?? '—', ordem: k + 1 }
        const V = familias[k]
        const numero = l.serviceId ? null : numeroDaPrecificacao(l.produto?.codigo)
        const dec = e.decupagem?.get(l.saleItemId) ?? null
        if (numero === null) { itens.push(dec ? itemDaLinhaPelaDecupagem(l, familia, V, 'LINHA', ++n, [], dec) : itemDaLinha(l, familia, V, 'LINHA', ++n, [])); return }
        const gravados = e.precificacoes.get(numero)
        const falta = faltaNaPrecificacao(numero, gravados)
        if (falta) {
            const foraNaLinha = (l.tributos ?? []).filter((t) => (t.type === 'IPI' || t.type === 'IS') && c(t.amount) > 0)
            const dobra = foraNaLinha.length ? [`a linha inteira IA-${numero} leva os tributos por fora que a venda gravou (${foraNaLinha.map((t) => t.type).join(', ')}); confira na nota se o preço da linha já os contém (o IPI não pode contar duas vezes)`] : []
            if (dec) { avisos.push(falta); itens.push(itemDaLinhaPelaDecupagem(l, familia, V, 'LINHA_INTEIRA', ++n, [falta], dec)); return }
            avisos.push(falta, ...dobra); itens.push(itemDaLinha(l, familia, V, 'LINHA_INTEIRA', ++n, [falta, ...dobra])); return
        }
        const its = gravados as readonly ItemDaPrecificacaoGravado[]
        const nome = `IA-${numero}`
        const Q = l.quantidade
        const avisosDaFamilia: string[] = []
        // o por fora que a formação de preço da linha gravou por cima não é somado: o preço da Precificação já o contém (o IPI não dobra)
        const { dentro: dentroDaLinha, fora: foraDaLinha } = separar(l.tributos)
        // (o IBS/CBS não soma no vNF de 2026; o que dobraria a nota é o IPI, e o IS)
        const somaNoTotal = (foraDaLinha ?? []).filter((t) => (t.type === 'IPI' || t.type === 'IS') && c(t.amount) > 0)
        const foraGravadoNaLinha = somaNoTotal.reduce((s, t) => s + c(t.amount), 0)
        if (foraGravadoNaLinha > 0 && !dec) avisosDaFamilia.push(`a linha ${nome} gravou ${reais(foraGravadoNaLinha)} de tributos por fora (${somaNoTotal.map((t) => t.type).join(', ')}) por cima do preço; o preço da Precificação já contém o por fora, então os itens levam o por fora da Precificação e o da linha não é somado de novo (o IPI não dobra)`)

        // ── 2º degrau: a família entre os itens, pelo total gravado de cada um
        const gDentro = its.map((i) => c(i.valor_por_dentro as number))
        const gFora = its.map((i) => c(i.valor_por_fora as number))
        const gTotal = its.map((_, j) => gDentro[j] + gFora[j])
        const somaGravada = gTotal.reduce((s, x) => s + x, 0)
        const totais = repartirCentavos(V, gTotal)
        const fator = Math.round((V / (somaGravada * Q)) * 1e8) / 1e8
        // ── 3º: dentro × fora em cada item; o por fora entre IBS, CBS, IS e IPI
        const TIPOS = ['IBS', 'CBS', 'IS', 'IPI'] as const
        let dentro: number[], fora: number[], trDentro: Array<TributoGravado[] | null>
        let foraPelaDecupagem: Array<Record<string, { v: number; base: number | null; rate: number | null }>> | null = null
        if (dec) {
            // PELA DECUPAGEM: cada tributo da coluna (pós-desconto), por dentro e por fora, base e valor, se reparte pelo TOTAL pós-desconto de
            // cada item — a mesma conta da decupagem aplicada ao item: na família as alíquotas são as do produto, e cada base é linear na receita
            // (o ICMS sobre ela; o PIS/COFINS sobre P − ICMS; o IBS/CBS sobre a base do código 4). Um peso só para todos: o IBS e a CBS, com a
            // mesma base na coluna, ficam com a mesma base em cada item (a NF-e tem uma só), e base × alíquota fecha. O por dentro do item (o
            // vProd) é o total menos o por fora
            foraPelaDecupagem = its.map(() => ({}))
            for (const t of dec.porFora) {
                const w = totais
                const vs = repartirCentavos(c(t.amount), w)
                const bs = t.base === null ? null : repartirCentavos(c(t.base), w)
                its.forEach((_, j) => { (foraPelaDecupagem as Array<Record<string, { v: number; base: number | null; rate: number | null }>>)[j][t.type] = { v: vs[j], base: bs ? bs[j] : null, rate: t.rate_pct } })
            }
            fora = foraPelaDecupagem.map((x) => Object.values(x).reduce((s2, y) => s2 + y.v, 0))
            dentro = totais.map((t, j) => t - fora[j])
            trDentro = repartirTributos(dec.porDentro, totais)
        } else {
            const partes = totais.map((t, j) => repartirCentavos(t, [gDentro[j], gFora[j]]))
            dentro = partes.map((p) => p[0])
            fora = partes.map((p) => p[1])
            // ── os por dentro da linha (ICMS, PIS, COFINS) repartidos pelo por dentro de cada item
            trDentro = repartirTributos(dentroDaLinha, dentro)
        }
        const frete = l.frete === null ? null : repartirCentavos(c(l.frete), totais)
        const outras = l.outras === null ? null : repartirCentavos(c(l.outras), totais)
        // o por fora de cada item, por tributo (centavos): o total por fora do item repartido como a Precificação gravou
        const valoresFora: Array<Record<string, number> | null> = its.map((i, j) => {
            if (fora[j] === 0) return {}
            if (!i.porFora || i.porFora.ibs + i.porFora.cbs + i.porFora.is + i.porFora.ipi <= 0) return null
            const v = repartirCentavos(fora[j], [c(i.porFora.ibs), c(i.porFora.cbs), c(i.porFora.is), c(i.porFora.ipi)])
            return Object.fromEntries(TIPOS.map((t, k) => [t, v[k]]))
        })
        // a base e a alíquota do por fora, quando a linha as gravou. A base acompanha o valor reprecificado com UM fator comum a todos os
        // tributos por fora (Σ por fora dos itens ÷ Σ por fora da linha) e se reparte pelo por fora de cada item — o IBS e a CBS, com a mesma
        // base na linha, ficam com a mesma base em cada item (a NF-e tem uma base só); a alíquota é a da linha
        const foraDaLinhaTotal = (foraDaLinha ?? []).reduce((s2, t) => s2 + c(t.amount), 0)
        const foraDosItens = fora.reduce((s2, x) => s2 + x, 0)
        const baseFora = new Map((foraDaLinha ?? []).map((t) => {
            const baseTotal = foraDaLinhaTotal > 0 ? Math.round((c(t.base) * foraDosItens) / foraDaLinhaTotal) : c(t.base)
            return [t.type, { rate: t.rate_pct, bases: foraDosItens > 0 ? repartirCentavos(baseTotal, fora) : repartirCentavos(c(t.base), totais) }] as const
        }))
        let semDetalhe = 0
        its.forEach((i, j) => {
            const q = i.quantidade * Q
            const avisosDoItem: string[] = []
            let porFora: TributoPorFora[] | null = null
            const vf = valoresFora[j]
            if (foraPelaDecupagem) {
                const fd = foraPelaDecupagem[j]
                porFora = TIPOS.filter((t) => fd[t] && fd[t].v > 0).map((tipo) => ({ type: tipo, base: fd[tipo].base === null ? null : r(fd[tipo].base as number), rate_pct: fd[tipo].rate, amount: r(fd[tipo].v) }))
            } else if (vf) {
                porFora = TIPOS.filter((t) => (vf[t] ?? 0) > 0).map((tipo) => {
                    const b = baseFora.get(tipo)
                    return { type: tipo, base: b ? r(b.bases[j]) : null, rate_pct: b ? b.rate : null, amount: r(vf[tipo]) }
                })
            } else {
                semDetalhe++
                avisosDoItem.push(`o item ${i.ordem} de ${nome} tem ${reais(fora[j])} por fora sem o detalhe por tributo (IBS, CBS, IS, IPI) na Precificação: informe os tributos por fora à mão na nota`)
            }
            const medidas = i.largura_mm && i.altura_mm ? ` ${i.largura_mm} x ${i.altura_mm} mm` : ''
            itens.push({
                chave: `${l.saleItemId}-i${i.ordem}`, saleItemId: l.saleItemId, familia, itemOrdem: i.ordem,
                codigo: `${l.produto?.codigo ?? nome}-${i.ordem}`, descricao: `Item ${i.ordem} — ${i.tipologia ?? 'sem tipologia'}${medidas}`,
                quantidade: q, unidade: l.produto?.unidade ?? null,
                valorUnitarioAntes: r10(r(gTotal[j]) / i.quantidade), fator,
                valorUnitario: r10(r(dentro[j]) / q), valorTotal: r(dentro[j]), desconto: null,
                frete: frete ? r(frete[j]) : null, outras: outras ? r(outras[j]) : null,
                tributosPorDentro: trDentro[j], tributosPorFora: porFora, valorPorFora: r(fora[j]), valorTotalComPorFora: r(totais[j]),
                origem: 'PRECIFICACAO', servico: false, nItemPed: ++n, avisos: [...avisosDaFamilia, ...avisosDoItem],
            })
        })
        avisos.push(...avisosDaFamilia)
        if (semDetalhe) avisos.push(`${semDetalhe} item(ns) de ${nome} sem o detalhe do por fora: informe os tributos por fora à mão na nota`)
        if (!dec) semDecupagem = true
        if (dentroDaLinha === null && !dec) avisos.push(`a linha ${nome} não tem a formação de preço gravada (tax_breakdown): os itens vão sem ICMS, PIS e COFINS lidos`)
    })
    // a família da Precificação sem a decupagem congelada: os tributos não se recalculam (não há a regra da tela para reaplicar) — dito uma vez
    if (semDecupagem) avisos.push(AVISO_SEM_DECUPAGEM)
    return { itens, avisos }
}

export const AVISO_SEM_DECUPAGEM = 'a venda não tem a decupagem congelada (anterior ao congelamento da decomposição): os tributos dos itens são os gravados na linha, repartidos, sem o recálculo pós-desconto'

export type ReferenciaDoPedido = { saleId: string; codigo: string | null; nItemPed: number }

/**
 * O item reprecificado como a NOTA o lê (`ItemLido`): o vProd é o por dentro (o unitário reprecificado × a quantidade); os tributos são os por
 * dentro repartidos e os por fora COM base e alíquota (o por fora sem elas fica fora do item: a nota o pede à mão, nunca um zero).
 */
export function itemDaNota(it: ItemReprecificado, linha: ItemLido, pedido: ReferenciaDoPedido): ItemLido {
    const fora = (it.tributosPorFora ?? []).filter((t) => t.base !== null && t.rate_pct !== null)
        .map((t) => ({ type: t.type, base: t.base as number, rate_pct: t.rate_pct as number, amount: t.amount }))
    const tributos = it.tributosPorDentro === null && it.tributosPorFora === null ? null : [...(it.tributosPorDentro ?? []), ...fora]
    return {
        ...linha,
        saleItemId: it.chave,
        produto: linha.produto ? { ...linha.produto, codigo: it.codigo ?? linha.produto.codigo, nome: it.descricao } : null,
        descricaoManual: linha.produto ? linha.descricaoManual : it.descricao,
        quantidade: it.quantidade, valorUnitario: it.valorUnitario,
        desconto: it.desconto, frete: it.frete, outras: it.outras, tributos,
        pedido: { saleId: pedido.saleId, codigo: pedido.codigo, nItemPed: pedido.nItemPed },
    }
}

/** Agrupa os itens por família, na ordem da venda (o painel do cliente). */
export function familiasDaVenda(itens: readonly ItemReprecificado[]): Array<{ familia: ItemReprecificado['familia']; itens: ItemReprecificado[]; valor: number }> {
    const m = new Map<number, { familia: ItemReprecificado['familia']; itens: ItemReprecificado[]; valor: number }>()
    for (const it of itens) {
        const g = m.get(it.familia.ordem) ?? { familia: it.familia, itens: [], valor: 0 }
        // o valor da família é a linha da venda: o item da Precificação com o por fora (o preço o contém); a linha comum, o valor dela
        g.itens.push(it); g.valor = r(c(g.valor) + c(it.origem === 'PRECIFICACAO' ? it.valorTotalComPorFora : it.valorTotal))
        m.set(it.familia.ordem, g)
    }
    return [...m.values()].sort((a, b) => a.familia.ordem - b.familia.ordem)
}

export const ehTributoPorDentro = ehPorDentro
