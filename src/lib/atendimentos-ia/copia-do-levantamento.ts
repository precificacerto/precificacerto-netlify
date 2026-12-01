/**
 * 0083 (30/11/2026) — COPIAR o levantamento N (com troca de cor opcional). Puro: reconhece o pedido e resolve a cor; quem grava é
 * `copia-do-levantamento-servidor.ts`.
 *
 * "copia o orçamento 34 e faz na cor preto", "duplica o 34 em preto", "faz igual o levantamento 34", "mesmo orçamento 34 na cor do professor"
 * (o áudio entra pela transcrição: "preto" virou "professor"). O número dito é SEMPRE o do LEVANTAMENTO. A cor desconhecida nunca vira cor:
 * resolve pelo dicionário e pela lista canônica; senão pela aproximação (a palavra mais parecida, com folga sobre a segunda); senão pergunta com as
 * 2 ou 3 mais próximas — nunca "qual item vai para a cor <palavra desconhecida>".
 */
import { corrigirAsPalavras } from './referencia-por-numero'
import { palavrasDaCor, resolverCorCanonica } from './cor-canonica'

export type PedidoDeCopia = { numero: number; cor: string | null; soItens: number[] | null }

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** O pedido de cópia, ou null. */
export function pedidoDeCopia(textoOriginal: string): PedidoDeCopia | null {
    const t = semAcento(corrigirAsPalavras(textoOriginal)).replace(/[,;!?]+/g, ' ').replace(/\s+/g, ' ').trim()
    const verbo = /\b(copi\w*|duplic\w*|clon\w*|faz\w*\s+igual|fazer\s+igual|refaz\w*\s+igual|mesmo\s+(?:levantamento|orcamento))\b/.test(t)
    let numero: number | null = null
    const a = /\b(?:levantamento|lev|orcamento)s?\s*(?:n(?:umero|r|um|o)?\.?\s*)?[#º°]?\s*(\d{1,7})\b/.exec(t)
    if (verbo && a) numero = Number(a[1])
    if (verbo && numero === null) { const b = /\b(?:copi\w*|duplic\w*|clon\w*|igual)\s+(?:o|a|do|da)?\s*(\d{1,7})\b/.exec(t); if (b) numero = Number(b[1]) }
    // "o 34 em preto" / "34 na cor preto": só sem verbo se a mensagem é só isso
    if (numero === null) { const c = /^(?:o\s+|a\s+)?(\d{1,7})\s+(?:em|na cor|de cor)\s+\S/.exec(t); if (c) numero = Number(c[1]) }
    if (numero === null) return null
    const m = /\b(?:na\s+cor|de\s+cor|em|cor)\s+(?:d[oae]s?\s+|o\s+|a\s+)?(.+)$/.exec(t.replace(/\bso\s+(?:o\s+)?(?:items|item|itens)\s+[\d\s,e]+/g, ' ').trim())
    const cor = m ? m[1].replace(/\b(por favor|pfv|pf|ai|ta|ok)\b/g, ' ').replace(/\s+/g, ' ').trim() : ''
    const so = /\bso\s+(?:o\s+)?(?:items|item|itens)\s+((?:\d+(?:\s*(?:,|e)\s*)?)+)/.exec(t)
    return { numero, cor: cor === '' ? null : cor, soItens: so ? (so[1].match(/\d+/g) ?? []).map(Number) : null }
}

// ── a cor aproximada ────────────────────────────────────────────────────────────────────────────────────────────────────
function lcs(a: string, b: string): number {
    const m = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0))
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = a[i - 1] === b[j - 1] ? m[i - 1][j - 1] + 1 : Math.max(m[i - 1][j], m[i][j - 1])
    return m[a.length][b.length]
}
/** Quanto da palavra da cor (a canônica) está contida, em ordem, na palavra dita; a primeira letra tem de ser a mesma. */
const cobertura = (dita: string, canonica: string): number => (dita[0] !== canonica[0] || canonica.length < 4 ? 0 : lcs(dita, canonica) / canonica.length)

export type CorDaCopia =
    | { ok: true; cor: string; como: 'canonica' | 'dicionario' | 'preto_liso' | 'aproximada' }
    | { ok: false; candidatas: string[] }

/** `dicionario`: a referência que o Dicionário (geral + empresa) dá para a palavra, se der. */
export function resolverCorDaCopia(ditoOriginal: string, canonicas: readonly string[], dicionario: string | null = null): CorDaCopia {
    // o feminino é a mesma cor (preta = preto), como branca = branco
    const dito = ditoOriginal.replace(/\bpreta\b/gi, 'preto')
    if (dicionario !== null && dicionario.trim() !== '') {
        const r = resolverCorCanonica(dicionario, canonicas)
        if ('cor' in r) return { ok: true, cor: r.cor, como: 'dicionario' }
    }
    const r = resolverCorCanonica(dito, canonicas)
    if ('cor' in r) return { ok: true, cor: r.cor, como: 'canonica' }
    // "preto" (ou "preta") sem mais nada é a PRETO LISO: a decisão do PO (0083)
    const ditas = palavrasDaCor(dito)
    if (r.motivo === 'AMBIGUA' && ditas.length === 1 && ditas[0].startsWith('PRET') && r.candidatas.includes('PRETO LISO')) return { ok: true, cor: 'PRETO LISO', como: 'preto_liso' }
    if (r.motivo === 'AMBIGUA') return { ok: false, candidatas: r.candidatas.slice(0, 3) }
    // a aproximação: a palavra dita contra as palavras das cores canônicas
    const palavra = ditas.length === 1 ? ditas[0] : null
    if (palavra === null) return { ok: false, candidatas: [] }
    const pontos = new Map<string, number>()
    for (const c of canonicas) for (const p of palavrasDaCor(c)) pontos.set(p, Math.max(pontos.get(p) ?? 0, cobertura(palavra, p)))
    const ordenadas = [...pontos.entries()].filter(([, s]) => s > 0).sort((x, y) => y[1] - x[1])
    const [melhor, segunda] = [ordenadas[0], ordenadas[1]]
    if (melhor && melhor[1] >= 0.75 && (!segunda || melhor[1] - segunda[1] >= 0.25)) {
        const viaPalavra = resolverCorDaCopia(melhor[0], canonicas, null)
        if ('cor' in viaPalavra) return { ok: true, cor: viaPalavra.cor, como: 'aproximada' }
    }
    const candidatas = [...new Set(ordenadas.slice(0, 3).flatMap(([p]) => canonicas.filter((c) => palavrasDaCor(c).includes(p))))].slice(0, 3)
    return { ok: false, candidatas }
}

export const fraseDaCorEntendida = (cor: string) => `Entendi ${cor}.`
export const fraseDaCorSemResolver = (dito: string, candidatas: readonly string[]) =>
    candidatas.length > 0 ? `Não tenho certeza de qual cor é “${dito}”: ${candidatas.join(', ')}? Me diga qual e eu copio.` : `Não reconheci a cor “${dito}”. Me diga a cor do perfil e eu copio.`
export const fraseDaCopiaFeita = (de: number, novo: number, cor: string | null) =>
    `Copiei o levantamento ${de} no levantamento ${novo}${cor ? `, todos os itens em ${cor}` : ', idêntico'}. O ${de} ficou como estava.`
export const fraseDaPalhetaNaCopia = (palheta: 'aluminio' | 'padrao' | null) =>
    palheta === 'aluminio' ? 'Persiana: alumínio 45 mm (PVC só existe em branco).' : palheta === 'padrao' ? 'Persiana: volta ao padrão PVC (a esquadria é branca).' : ''
export const fraseDaCopiaInexistente = (n: number) => `Não existe o levantamento ${n} aqui para copiar.`
