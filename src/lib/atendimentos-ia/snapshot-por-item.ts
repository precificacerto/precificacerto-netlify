/**
 * 0071 item 4 — O SNAPSHOT POR ITEM da precificação do orçamento (`valor_por_dentro`, `valor_por_fora`, `componentes`; migração 20261130000001, aplicada
 * em 30/11/2026). Puro: recebe o rateio final (por dentro + por fora de cada item, em centavos) e o que a tela formou, e devolve o que se grava.
 *
 *   - `valor_por_dentro` e `valor_por_fora` do item são o TOTAL do item (unitário × quantidade) por dentro e por fora, em reais: Σ por dentro = a
 *     operação interna e Σ por fora = IBS + CBS + IS + IPI, ao centavo.
 *   - `componentes.por_fora` reparte o por fora do item entre IBS, CBS, IS e IPI na proporção em que a tela os formou (maior resto, em centavos,
 *     desempate pela ordem fixa ibs, cbs, is, ipi): a soma dos quatro de cada item é o `valor_por_fora` dele. Se a tela não mandou os tributos, ou se
 *     eles não fecham com a venda − interna (mais de 2 centavos), o detalhe fica AUSENTE — nunca um zero inventado (`ausente-vs-falso.md`).
 *   - `componentes.percentuais` são os critérios da precificação do produto com que o preço saiu (comissão, reserva técnica, lucro; ICMS e PIS/Cofins ficam de fora: o orçamento grava a venda e a interna, não os dois).
 */
import type { ItemComPorFora } from './rateio-do-orcamento'

export type TributosPorFora = { ibs: number; cbs: number; is: number; ipi: number }
const TRIBUTOS = ['ibs', 'cbs', 'is', 'ipi'] as const
export type PercentuaisDoPreco = { comissao: number; reserva_tecnica: number; lucro: number }
export type SnapshotDoItem = { ordem: number; valor_por_dentro: number; valor_por_fora: number; componentes: Record<string, unknown> }

const cents = (v: number) => Math.round(v * 100)
const reais = (c: number) => c / 100

/** Reparte `total` centavos entre pesos, pelo maior resto (empate: a menor posição). Σ = total. Sem peso nenhum, devolve null. */
function repartir(total: number, pesos: readonly number[]): number[] | null {
    const W = pesos.reduce((s, p) => s + p, 0)
    if (W <= 0) return null
    const base = pesos.map((p, k) => ({ k, q: Math.floor((total * p) / W), resto: (total * p) % W }))
    let sobra = total - base.reduce((s, b) => s + b.q, 0)
    for (const b of [...base].sort((a, b2) => (a.resto === b2.resto ? a.k - b2.k : b2.resto - a.resto))) { if (sobra <= 0) break; base[b.k].q += 1; sobra -= 1 }
    return base.map((b) => b.q)
}

export function snapshotDosItens(itens: readonly ItemComPorFora[], porFora: TributosPorFora | null, percentuais: PercentuaisDoPreco): SnapshotDoItem[] {
    const totalFora = itens.reduce((s, i) => s + i.porFora, 0)
    const dosTributos = porFora ? TRIBUTOS.map((t) => cents(porFora[t])) : null
    const consistente = !!dosTributos && Math.abs(dosTributos.reduce((s, c) => s + c, 0) - totalFora) <= 2 && dosTributos.every((c) => c >= 0)
    return itens.map((i) => {
        const partes = consistente && i.porFora > 0 ? repartir(i.porFora, dosTributos as number[]) : null
        const por_fora = consistente
            ? Object.fromEntries(TRIBUTOS.map((t, k) => [t, reais(i.porFora === 0 ? 0 : partes ? partes[k] : 0)]))
            : null
        return {
            ordem: i.ordem,
            valor_por_dentro: reais(i.porDentro),
            valor_por_fora: reais(i.porFora),
            componentes: { ...(por_fora ? { por_fora } : {}), percentuais },
        }
    })
}
