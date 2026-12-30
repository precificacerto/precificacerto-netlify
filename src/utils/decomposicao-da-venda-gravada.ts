/**
 * A DECOMPOSIÇÃO (DECUPAGEM) DA VENDA GRAVADA — os itens dela como a decomposição os lê, do `decomposition_input` CONGELADO no item
 * (`fato-vs-referencia.md`: nunca do cadastro vivo). Um lugar só, lido pela tela da venda (Comercial › Vendas, o card da decomposição) e pelos
 * itens reprecificados da NF-e (`itens-reprecificados-servidor.ts`), que recalculam os tributos pós-desconto pela MESMA decomposição (dono do
 * produto, 30/12/2026: "é só respeitar a regra que já existe lá na decupagem") — `copia-divergente.md`: uma montagem só.
 *
 * TUDO OU NADA: basta um item sem `decomposition_input` para a decomposição ficar de fora (ANTERIOR_AO_CONGELAMENTO).
 */
import type { BudgetDecompositionItem } from './budget-decomposition-input'

/** R18 — a despesa CONGELADA vai POR ITEM; os baldes do documento ficam zerados (nada aqui é recalculado). */
export const DESPESAS_DA_VENDA_GRAVADA = { fixa: 0, compromisso: 0, variavel: 0, financeira: 0, indireta: 0, moProdutiva: 0 }

export type ItensDaVendaGravada = { estado: 'SEM_ITENS' } | { estado: 'ANTERIOR_AO_CONGELAMENTO' } | { estado: 'CONGELADA'; itens: BudgetDecompositionItem[] }

/* eslint-disable @typescript-eslint/no-explicit-any -- a linha de `sale_items` com o `tax_breakdown` gravado (jsonb) */
export function itensDaVendaGravada(itens: readonly any[]): ItensDaVendaGravada {
    if (!itens || itens.length === 0) return { estado: 'SEM_ITENS' }
    const congelados = itens.map((it: any) => it?.tax_breakdown?.decomposition_input ?? null)
    if (congelados.some((c: any) => c == null)) return { estado: 'ANTERIOR_AO_CONGELAMENTO' }
    return { estado: 'CONGELADA', itens: mapear(itens, congelados) }
}

function mapear(itens: readonly any[], congelados: any[]): BudgetDecompositionItem[] {
    return itens.map((it: any, idx: number) => {
        const congelado = congelados[idx]
        return {
            key: it.id ?? `sale-item-${idx}`,
            label: it.products?.name ?? it.services?.name ?? it.manual_description ?? 'Item',
            isManual: congelado.isManual,
            isService: congelado.isService,
            productType: it.products?.product_type ?? null,
            // R18 — o que ESTE item congelou. Vence o cálculo por segmento.
            despesasOperacionaisPctCongelado: congelado.despesasOperacionaisPct ?? null,
            quantity: Number(it.quantity) || 0,
            unitPrice: Number(it.unit_price) || 0,
            costUnit: Number(congelado.costUnit) || 0,
            productiveLaborUnit: Number(congelado.productiveLaborUnit) || 0,
            commissionPct: Number(congelado.commissionPct) || 0,
            profitPct: Number(congelado.profitPct) || 0,
            rtPct: Number(congelado.rtPct) || 0,
            rates: congelado.rates ?? null,
            // R21 — a parcela CONGELADA que veio do documento de origem. Colunas
            // nulas são NÃO COTADO, e não zero.
            acrescimos: (it.freight_allocated_value != null || it.accessories_allocated_value != null)
                ? (Number(it.freight_allocated_value) || 0) + (Number(it.accessories_allocated_value) || 0)
                : 0,
        }
    })
}
/* eslint-enable @typescript-eslint/no-explicit-any */
