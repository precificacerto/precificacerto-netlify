/**
 * OS ITENS DA PRECIFICAÇÃO NA NOTA (dono do produto, 29/12/2026): "Os valores não são exatamente proporcionais. Na Precificação, na parte
 * inferior, tem o VALOR UNITÁRIO: a precificação e o orçamento chegam a um valor, que é dividido proporcionalmente entre os itens; cada item
 * carrega o seu valor de venda efetivado, e ESSE valor é o que vai para a nota." PURO.
 *
 * O que foi medido (29/12/2026, código e produção, REST só leitura):
 *  - A faixa "Total do orçamento — cada item precificado" da Precificação (`itens-precificados.component.tsx`) mostra, por esquadria, "unitário ×
 *    quantidade = total": o rateio exato da operação interna pelo custo de cada item (`ratearOperacaoInterna`) e, por cima, o do preço final com
 *    os tributos por fora (`ratearPrecoFinal`). Ao salvar, o rateio é GRAVADO por item em `orcamentista_orcamento_item.valor_por_dentro` e
 *    `valor_por_fora` (o TOTAL do item, unitário × quantidade, em reais; migração 20261130000001) — fato histórico, não conta de tela.
 *  - A venda NÃO carrega esses itens: a precificação inteira vira UM produto, `IA-<número>` (`produto-do-orcamento.ts`, `sale_price` = a venda
 *    gravada), que o Novo Orçamento põe como UMA linha do orçamento comercial, e a venda como UM `sale_items` (`unit_price` = o preço do produto).
 *    Em produção: 24 produtos `IA-`, nenhum ainda em orçamento comercial ou venda.
 *  - Nas vendas comuns (um produto por linha), o valor unitário efetivado É o `sale_items.unit_price` (com o desconto do item em
 *    `sale_items.discount`), e é o que a nota já usava.
 *
 * A regra daqui: a linha `IA-<n>` da venda se DESDOBRA, na nota, nos itens da precificação, cada um com o seu total GRAVADO (por dentro + por
 * fora) — o valor unitário da nota é esse total ÷ a quantidade do item, o mesmo da Precificação. Só quando a linha da venda vale exatamente a
 * soma gravada (ao centavo, por unidade vendida): se o orçamento comercial mudou o preço da linha, desdobrar seria inventar a repartição — a
 * linha vai inteira, com o AVISO nomeado, e a nota a deixa ser editada à mão. Sem o valor por item gravado (precificação anterior a 30/11/2026),
 * a linha também vai inteira, com o aviso. Nada é recalculado: o desconto, o frete e os tributos da linha (a base e o valor de cada um; a
 * alíquota é a mesma de todos os itens da precificação) se repartem pelos totais gravados, em centavos, pelo maior resto (Σ = o da linha).
 */
import type { ItemLido, TributoGravado } from './rascunho-da-nfe'

/** Um item da precificação como o servidor o lê de `orcamentista_orcamento_item` (sem os removidos). */
export type ItemDaPrecificacao = {
    ordem: number; quantidade: number; tipologia: string | null; largura_mm: number | null; altura_mm: number | null
    valor_por_dentro: number | null; valor_por_fora: number | null
}

/** O código do produto da precificação (`codigoDoProdutoDoOrcamento`): `IA-<número>`. */
export const CODIGO_DA_PRECIFICACAO = /^IA-(\d+)$/
export const numeroDaPrecificacao = (codigo: string | null | undefined): number | null => {
    const m = CODIGO_DA_PRECIFICACAO.exec((codigo ?? '').trim())
    return m ? Number(m[1]) : null
}

const centavos = (v: number) => Math.round((v + Number.EPSILON) * 100)
const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Reparte `total` centavos pelos pesos, pelo maior resto (empate: a menor posição). Σ = total. */
export function repartirCentavos(total: number, pesos: readonly number[]): number[] {
    const W = pesos.reduce((s, p) => s + p, 0)
    if (W <= 0) return pesos.map(() => 0)
    const sinal = total < 0 ? -1 : 1
    const T = Math.abs(total)
    const base = pesos.map((p, k) => ({ k, q: Math.floor((T * p) / W), resto: (T * p) % W }))
    let sobra = T - base.reduce((s, b) => s + b.q, 0)
    for (const b of [...base].sort((a, c) => (a.resto === c.resto ? a.k - c.k : c.resto - a.resto))) { if (sobra <= 0) break; base[b.k].q += 1; sobra -= 1 }
    return base.map((b) => sinal * b.q)
}

export type Desdobramento = { itens: ItemLido[] } | { aviso: string }

/** Desdobra a linha `IA-<n>` da venda nos itens gravados da precificação; o aviso nomeado quando não dá para desdobrar sem inventar. */
export function desdobrarPrecificacao(linha: ItemLido, numero: number, itens: readonly ItemDaPrecificacao[] | null): Desdobramento {
    const nome = `IA-${numero}`
    if (!itens || itens.length === 0) return { aviso: `a precificação ${nome} não foi achada (ou não tem itens): a linha vai inteira` }
    const semValor = itens.filter((i) => i.valor_por_dentro === null || i.valor_por_fora === null).map((i) => i.ordem)
    if (semValor.length) return { aviso: `a precificação ${nome} não tem o valor por item gravado (item${semValor.length > 1 ? 's' : ''} ${semValor.join(', ')}; precificação anterior a 30/11/2026 — salve a precificação de novo): a linha vai inteira` }
    if (itens.some((i) => !Number.isInteger(i.quantidade) || i.quantidade < 1)) return { aviso: `a precificação ${nome} tem item com quantidade inválida: a linha vai inteira` }
    const totais = itens.map((i) => centavos(i.valor_por_dentro as number) + centavos(i.valor_por_fora as number))
    const soma = totais.reduce((s, t) => s + t, 0)
    const unitDaLinha = centavos(linha.valorUnitario)
    if (Math.abs(linha.valorUnitario * 100 - unitDaLinha) > 1e-6 || unitDaLinha !== soma) {
        return { aviso: `a venda leva a precificação ${nome} por ${reais(centavos(linha.valorUnitario))} a unidade, e os itens gravados na Precificação somam ${reais(soma)}: os itens não se desdobram (seria inventar a repartição) — a linha vai inteira, editável à mão` }
    }
    const Q = linha.quantidade
    const parte = (v: number | null) => (v === null ? null : repartirCentavos(centavos(v), totais).map((c) => c / 100))
    const desc = parte(linha.desconto)
    const frete = parte(linha.frete)
    const outras = parte(linha.outras)
    const tributos = linha.tributos?.map((t) => ({ t, bases: repartirCentavos(centavos(t.base), totais), valores: repartirCentavos(centavos(t.amount), totais) })) ?? null
    return {
        itens: itens.map((i, k) => {
            const medidas = i.largura_mm && i.altura_mm ? ` ${i.largura_mm} x ${i.altura_mm} mm` : ''
            const trib: TributoGravado[] | null = tributos ? tributos.map(({ t, bases, valores }) => ({ type: t.type, base: bases[k] / 100, rate_pct: t.rate_pct, amount: valores[k] / 100 })) : null
            return {
                ...linha,
                saleItemId: `${linha.saleItemId}-i${i.ordem}`,
                produto: linha.produto ? { ...linha.produto, codigo: `${linha.produto.codigo ?? nome}-${i.ordem}`, nome: `Item ${i.ordem} — ${i.tipologia ?? 'sem tipologia'}${medidas}` } : null,
                quantidade: i.quantidade * Q,
                // o valor unitário da Precificação: o total gravado do item ÷ a quantidade dele (10 casas, a precisão do vUnCom)
                valorUnitario: Math.round((totais[k] / 100 / i.quantidade) * 1e10) / 1e10,
                desconto: desc ? desc[k] : null, frete: frete ? frete[k] : null, outras: outras ? outras[k] : null,
                tributos: trib,
            }
        }),
    }
}
