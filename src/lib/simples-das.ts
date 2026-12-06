/**
 * A alíquota EFETIVA do Simples Nacional (o DAS), calculada do Anexo e do faturamento dos últimos 12 meses (dono do produto, 06/12/2026: "calculada").
 * A mesma fórmula do onboarding e da tela de Configurações: (RBT12 × alíquota nominal − parcela a deduzir) ÷ RBT12, na faixa que contém o RBT12.
 * Faltou dado (Anexo fora de I a V, faturamento vazio ou não positivo, nenhuma faixa que o contenha): `null`, nunca zero (`ausente-vs-falso`) — quem usa
 * recusa nomeando a falta (`FALTA_DA_ALIQUOTA_DO_DAS`).
 */
export type FaixaDoSimples = { anexo: string; revenue_min: number; revenue_max: number; nominal_rate: number; deduction: number }
export const ANEXOS_DO_SIMPLES = ['I', 'II', 'III', 'IV', 'V'] as const
export type AnexoDoSimples = (typeof ANEXOS_DO_SIMPLES)[number]

/** O Anexo como as faixas o guardam ('I' a 'V'); aceita o formato da configuração da conta ('ANEXO_I'). Fora disso, `null`. */
export function anexoDasFaixas(bruto: unknown): AnexoDoSimples | null {
    if (typeof bruto !== 'string') return null
    const a = bruto.trim().toUpperCase().replace(/^ANEXO_/, '')
    return (ANEXOS_DO_SIMPLES as readonly string[]).includes(a) ? (a as AnexoDoSimples) : null
}

/** A alíquota efetiva em % (ex.: 9.37), com 2 casas, ou `null` quando falta dado. Pura. */
export function aliquotaEfetivaDoSimples(anexo: unknown, receita12m: unknown, faixas: FaixaDoSimples[]): number | null {
    const a = anexoDasFaixas(anexo)
    const rbt12 = typeof receita12m === 'number' ? receita12m : typeof receita12m === 'string' && receita12m.trim() !== '' ? Number(receita12m) : NaN
    if (!a || !Number.isFinite(rbt12) || rbt12 <= 0) return null
    const f = faixas.find((x) => x.anexo === a && rbt12 >= Number(x.revenue_min) && rbt12 <= Number(x.revenue_max))
    if (!f) return null
    const efetiva = (rbt12 * Number(f.nominal_rate) - Number(f.deduction)) / rbt12
    if (!Number.isFinite(efetiva) || efetiva <= 0 || efetiva >= 1) return null
    return Math.round(efetiva * 10000) / 100
}
