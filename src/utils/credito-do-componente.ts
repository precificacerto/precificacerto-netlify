/**
 * O crédito e o custo líquido de um componente, para a tela de Componentes (dono do produto, 04/12/2026: "na família PVC temos o código do
 * sistema, o do fornecedor e o valor bruto. Está faltando créditos, o custo líquido efetivo e as quantidades").
 *
 * Medido em 04/12/2026 (só leitura): as tabelas da família PVC trazem os PERCENTUAIS do bloco tributário (ICMS 12, PIS/COFINS 9,25 e o IPI
 * creditável) em todos os itens, mas NÃO o resultado (`credito_pct` e `custo_liquido` nulos em todos). O orçamento já calcula o líquido pela
 * cascata a partir desses percentuais (`liquidoDaUnidade`). A tela passa a mostrar o MESMO número, marcado como "calculado", quando o arquivo não
 * trouxe o resultado. O que o arquivo trouxe vale e é mostrado como veio. Sem os percentuais, nada é inventado: fica sem valor, com o que faltou.
 * Nada é gravado.
 */
import { liquidoDaUnidade } from '@/lib/atendimentos-ia/custo-do-orcamento'

type Bloco = {
    codigoFornecedor: string; custoBruto: number | null; custoLiquido: number | null; creditoPct: number | null
    credIcmsPct: number | null; credPisCofinsPct: number | null; credIpiPct: number | null; ncIpiPct: number | null
    credIbsPct: number | null; credCbsPct: number | null
}

export type CreditoDoComponente =
    | { fonte: 'arquivo'; creditoPct: number | null; custoLiquido: number }
    | { fonte: 'calculado'; creditoPct: number; custoLiquido: number; naoApurado: string | null }
    | { fonte: 'sem_dado'; motivo: string }

export function creditoDoComponente(m: Bloco): CreditoDoComponente {
    if (m.custoLiquido !== null) return { fonte: 'arquivo', creditoPct: m.creditoPct, custoLiquido: m.custoLiquido }
    if (m.custoBruto === null) return { fonte: 'sem_dado', motivo: 'sem valor bruto na tabela' }
    if (m.credIcmsPct === null) return { fonte: 'sem_dado', motivo: 'a tabela não traz o crédito de ICMS' }
    const r = liquidoDaUnidade(m.codigoFornecedor, m.custoBruto, {
        cred_icms_pct: m.credIcmsPct, cred_pis_cofins_pct: m.credPisCofinsPct, cred_ipi_pct: m.credIpiPct,
        nc_ipi_pct: m.ncIpiPct, cred_ibs_pct: m.credIbsPct, cred_cbs_pct: m.credCbsPct,
    })
    if ('recusa' in r) return { fonte: 'sem_dado', motivo: r.recusa }
    // o IPI sem crédito compõe o custo, não é crédito: tirado do líquido antes de medir o crédito efetivo
    const ipiSemCredito = m.ncIpiPct === null ? 0 : (m.custoBruto * m.ncIpiPct) / 100
    const credito = m.custoBruto - (r.liquido - ipiSemCredito)
    return { fonte: 'calculado', creditoPct: m.custoBruto === 0 ? 0 : (credito / m.custoBruto) * 100, custoLiquido: r.liquido, naoApurado: r.nao_apurado }
}

/** O peso da barra (dono do produto, 04/12/2026): o peso por metro da tabela × a medida da barra. Falta um dos dois: nulo, nunca o do metro. */
export function pesoDaBarra(pesoKgM: number | null, medidaBarraM: number | null): number | null {
    if (pesoKgM === null || medidaBarraM === null || medidaBarraM <= 0) return null
    return pesoKgM * medidaBarraM
}
