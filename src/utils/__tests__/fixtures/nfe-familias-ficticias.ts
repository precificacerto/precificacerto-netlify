/**
 * As famílias fictícias da emissão por cliente e família (dono do produto, 30/12/2026): uma precificação de alumínio (IA-7) e uma de PVC (IA-8),
 * repartidas como a faixa da Precificação reparte e gravadas como o salvar grava (com o detalhe do por fora). Dados fictícios.
 */
import { ratearOperacaoInterna, ratearPrecoFinal } from '@/lib/atendimentos-ia/rateio-do-orcamento'
import { snapshotDosItens } from '@/lib/atendimentos-ia/snapshot-por-item'
import type { ItemDaPrecificacaoGravado } from '@/utils/nfe/itens-reprecificados'
import type { ItemLido } from '@/utils/nfe/rascunho-da-nfe'
import { ITEM_ESQUADRIA } from './nfe-rascunho-ficticio'

export type Esquadria = { ordem: number; quantidade: number; peso: number; tipologia: string; largura_mm: number; altura_mm: number }
/** Uma precificação fictícia: o rateio da faixa e o que o salvar grava por item (com o detalhe do por fora). */
export function precificar(esquadrias: Esquadria[], interna: number, venda: number, porFora: { ibs: number; cbs: number; ipi?: number }): ItemDaPrecificacaoGravado[] {
    const dentro = ratearOperacaoInterna(interna, esquadrias)
    if (!dentro.ok) throw new Error('rateio da interna')
    const final = ratearPrecoFinal(venda, dentro.itens)
    if (!final.ok) throw new Error('rateio final')
    const snap = snapshotDosItens(final.itens, { ibs: porFora.ibs, cbs: porFora.cbs, is: 0, ipi: porFora.ipi ?? 0 }, { comissao: 5, reserva_tecnica: 0, lucro: 10 })
    return esquadrias.map((p) => {
        const s = snap.find((x) => x.ordem === p.ordem)!
        return { ordem: p.ordem, quantidade: p.quantidade, tipologia: p.tipologia, largura_mm: p.largura_mm, altura_mm: p.altura_mm, valor_por_dentro: s.valor_por_dentro, valor_por_fora: s.valor_por_fora,
            porFora: (s.componentes.por_fora as ItemDaPrecificacaoGravado['porFora']) ?? null }
    })
}
export const linhaIa = (n: number, saleItemId: string, valor: number, interna: number, ipiPorCima = 0): ItemLido => ({
    ...ITEM_ESQUADRIA, saleItemId, productId: `p-ia-${n}`,
    produto: { ...ITEM_ESQUADRIA.produto!, codigo: `IA-${n}`, nome: `Orçamento IA-${n}`, cstIpi: '50', ipiEnquadramento: '999' },
    quantidade: 1, valorUnitario: valor, desconto: 0, frete: 0, outras: 0,
    tributos: [
        { type: 'ICMS', base: interna, rate_pct: 0.17, amount: Math.round(interna * 17) / 100 },
        { type: 'PIS', base: interna, rate_pct: 0.0165, amount: Math.round(interna * 1.65) / 100 },
        { type: 'COFINS', base: interna, rate_pct: 0.076, amount: Math.round(interna * 7.6) / 100 },
        { type: 'IBS', base: interna, rate_pct: 0.001, amount: Math.round(interna * 0.1) / 100 },
        { type: 'CBS', base: interna, rate_pct: 0.009, amount: Math.round(interna * 0.9) / 100 },
        ...(ipiPorCima ? [{ type: 'IPI', base: interna, rate_pct: 0.05, amount: ipiPorCima }] : []),
    ],
})

export const ALUMINIO: Esquadria[] = [
    { ordem: 1, quantidade: 2, peso: 1234.567, tipologia: 'JANELA DE CORRER 2 FOLHAS', largura_mm: 1200, altura_mm: 1000 },
    { ordem: 2, quantidade: 1, peso: 2789.1, tipologia: 'PORTA DE GIRO', largura_mm: 800, altura_mm: 2100 },
    { ordem: 3, quantidade: 3, peso: 456.78, tipologia: 'MAXIM-AR', largura_mm: 600, altura_mm: 400 },
]
export const PVC: Esquadria[] = [
    { ordem: 1, quantidade: 4, peso: 812.34, tipologia: 'JANELA PVC', largura_mm: 1000, altura_mm: 1200 },
    { ordem: 2, quantidade: 1, peso: 1999.99, tipologia: 'PORTA PVC', largura_mm: 900, altura_mm: 2100 },
]
