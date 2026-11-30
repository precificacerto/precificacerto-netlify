/**
 * 0074 — A TIPOLOGIA SEM VIDRO (dono do produto, 30/11/2026; o caso do levantamento 34, Alexandre Ortigara: DP-153 "PORTA DE GIRO 01 FOLHA | LAMBRI"
 * saiu com VIDRO TEMPERADO INCOLOR 08MM porque o padrão da empresa "vidro para porta de giro" foi aplicado sem olhar se a tipologia tem vidro).
 *
 * Tipologia sem vidro = a Detalhe do motor diz `n_vidros = 0` (ZERO, medido; `null` é "o arquivo não traz" e NÃO é sem vidro — `ausente-vs-falso.md`).
 * O item dela NÃO recebe vidro: `vidro` e `vidro_codigo` nulos (ausente, nunca default); o agente não pergunta vidro; e a tela e a proposta dizem
 * "sem vidro" (com "(lambri)" quando a descrição da tipologia diz lambri), sem linha de vidro. Puro: não lê banco.
 */
export type CandidataComVidro = { tipologia: string; familia: string; descricao?: string | null; n_vidros?: number | null }

/** O n_vidros da Detalhe como número: só o número vale; o que não é número é nulo (ausente, nunca zero). */
export const nVidrosDaDetalhe = (v: unknown): number | null => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
    return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * A tipologia do item não tem vidro: ela está entre as candidatas (na família dela, quando já resolvida) e TODAS as candidatas do código dizem n_vidros = 0.
 * Se o código está em mais de uma família e uma delas tem vidro, não é "sem vidro" (a família resolve depois); sem candidata ou com n_vidros ausente, não é.
 */
export function tipologiaSemVidro(item: { tipologia: string | null; familia: string | null }, candidatas: readonly CandidataComVidro[]): boolean {
    if (item.tipologia === null) return false
    const delas = candidatas.filter((c) => c.tipologia === item.tipologia && (item.familia === null || c.familia === item.familia))
    return delas.length > 0 && delas.every((c) => c.n_vidros === 0)
}

/** A célula do vidro quando a tipologia não tem: "sem vidro (lambri)" — o "(lambri)" só quando a descrição da tipologia o diz. */
export function textoSemVidro(descricaoDaTipologia: string | null | undefined): string {
    return /\blambri\b/i.test(descricaoDaTipologia ?? '') ? 'sem vidro (lambri)' : 'sem vidro'
}
