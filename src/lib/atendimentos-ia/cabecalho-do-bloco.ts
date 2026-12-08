/**
 * O CABEÇALHO DO BLOCO (dono do produto, 08/12/2026 — o levantamento 42, "Candice"): "contexto é o rei". Na mensagem
 *
 *     Janelas PVC Amadeirado Vidro DUPLO
 *     1 2.00x1.40
 *     2 1.60x1.40
 *     Janelas PVC Amadeirado Vidro SIMPLES
 *     2 0.60x0.80
 *
 * a linha sem medida que vem ANTES das linhas de item é o cabeçalho delas: o que ela diz (o vidro) vale para cada linha abaixo, até o próximo
 * cabeçalho. O modelo não devolveu o vidro por item, e o código pôs o vidro padrão da empresa nos oito — o duplo dito virou float de 5 mm.
 *
 * Parte pura: lê os blocos, o vidro de cada cabeçalho e o vidro do bloco de uma medida. Quem aplica é a conversa.
 */
import { duploDoTexto } from '@/lib/atendimentos-ia/vidro'

/** Um bloco da mensagem: o cabeçalho (null para as linhas de item antes de qualquer cabeçalho) e as medidas das linhas de item dele, em mm. */
export type BlocoDaMensagem = { cabecalho: string | null; medidas: Array<{ largura_mm: number; altura_mm: number; linha: string }> }

/**
 * O que o cabeçalho diz do vidro:
 * - `DITO`: um vidro com algo a traduzir (composição, tipo, cor, espessura) — vale como se estivesse escrito em cada linha;
 * - `DUPLO_SEM_COMPOSICAO`: "Vidro DUPLO" sem 6/9/6 — nunca cai no simples nem no padrão: a conversa pergunta a composição;
 * - `SIMPLES`: só "vidro simples"/"comum" — o padrão da empresa confere com ele quando o padrão é simples (o dito que confere absorve).
 */
export type VidroDoCabecalho = { texto: string; tipo: 'DITO' | 'DUPLO_SEM_COMPOSICAO' | 'SIMPLES' }

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')
const MEDIDA = /(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)/
/** A linha de dado ("Cliente: Candice", "Local: São José"): um rótulo curto, dois-pontos e conteúdo. O cabeçalho que termina em ":" não é dado. */
const ROTULO = /^\s*[\p{L}][\p{L} ]{0,24}:\s*\S/u

/** O número da medida em mm: com casa decimal ou abaixo de 10 é metro; de 10 a 399 é centímetro; dali para cima é milímetro. */
function emMilimetros(bruto: string): number {
    const n = Number(bruto.replace(',', '.'))
    if (!Number.isFinite(n) || n <= 0) return NaN
    if (/[.,]/.test(bruto) || n < 10) return Math.round(n * 1000)
    if (n < 400) return Math.round(n * 10)
    return Math.round(n)
}

/** A medida da linha de item ("1 2.00x1.40", "2,00 x 1,40", "2000x1400"), ou null se a linha não tem medida. */
export function medidaDaLinha(linha: string): { largura_mm: number; altura_mm: number } | null {
    const m = MEDIDA.exec(linha)
    if (!m) return null
    const largura_mm = emMilimetros(m[1])
    const altura_mm = emMilimetros(m[2])
    return Number.isFinite(largura_mm) && Number.isFinite(altura_mm) ? { largura_mm, altura_mm } : null
}

/** Os blocos da mensagem, na ordem: cada cabeçalho com as linhas de item que vêm depois dele, até o próximo. */
export function blocosDaMensagem(texto: string | null | undefined): BlocoDaMensagem[] {
    const blocos: BlocoDaMensagem[] = []
    let atual: BlocoDaMensagem | null = null
    for (const linha of String(texto ?? '').split(/\r?\n/)) {
        if (linha.trim() === '') continue
        const medida = medidaDaLinha(linha)
        if (medida !== null) {
            if (atual === null) { atual = { cabecalho: null, medidas: [] }; blocos.push(atual) }
            atual.medidas.push({ ...medida, linha: linha.trim() })
            continue
        }
        if (ROTULO.test(linha) || !/\p{L}/u.test(linha)) continue
        atual = { cabecalho: linha.trim(), medidas: [] }
        blocos.push(atual)
    }
    return blocos.filter((b) => b.medidas.length > 0)
}

const PALAVRAS_DO_DUPLO = /\b(duplos?|duplas?|insulados?)\b/
const SEM_PESO = new Set(['vidro', 'vidros', 'de', 'do', 'da', 'com', 'o', 'a', 'e'])
const DO_SIMPLES = new Set(['simples', 'comum', 'comuns'])

/** O que o cabeçalho diz do vidro: o trecho a partir da palavra "vidro" (ou da composição do duplo), ou null se ele não fala de vidro. */
export function vidroDoCabecalho(cabecalho: string | null | undefined): VidroDoCabecalho | null {
    const c = String(cabecalho ?? '')
    // a ÚLTIMA palavra "vidro": em "Vidro fixo PVC Amadeirado Vidro DUPLO" a primeira é o tipo da esquadria
    const pela = [...c.matchAll(/\bvidros?\b/gi)].pop() ??/\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?/.exec(c)
    if (!pela) return null
    const texto = c.slice(pela.index).replace(/[\s:;,.-]+$/, '').trim()
    const n = semAcento(texto).toLowerCase()
    if (duploDoTexto(texto) !== null) return { texto, tipo: 'DITO' }
    if (PALAVRAS_DO_DUPLO.test(n)) return { texto, tipo: 'DUPLO_SEM_COMPOSICAO' }
    const palavras = n.split(/[^a-z0-9/+]+/).filter((p) => p !== '' && !SEM_PESO.has(p))
    if (palavras.length === 0) return null
    if (palavras.every((p) => DO_SIMPLES.has(p))) return { texto, tipo: 'SIMPLES' }
    return { texto, tipo: 'DITO' }
}

/** "DUPLO" (ou insulado) sem a composição: o texto não serve para achar o vidro, e o padrão não o substitui. */
export function duploSemComposicao(texto: string | null | undefined): boolean {
    return duploDoTexto(texto) === null && PALAVRAS_DO_DUPLO.test(semAcento(String(texto ?? '')).toLowerCase())
}

/**
 * O vidro do bloco da esquadria de medida (largura × altura): o do cabeçalho do bloco que tem a linha dessa medida. Mais de um bloco com a
 * mesma medida e vidros diferentes é `AMBIGUO` (nem um nem outro, nem o padrão: a conversa pergunta); sem bloco com vidro no cabeçalho, null.
 */
export function vidroDoBlocoDaMedida(texto: string | null | undefined, largura_mm: number | null | undefined, altura_mm: number | null | undefined): VidroDoCabecalho | 'AMBIGUO' | null {
    if (typeof largura_mm !== 'number' || typeof altura_mm !== 'number') return null
    const blocos = blocosDaMensagem(texto).filter((b) => b.medidas.some((m) => m.largura_mm === largura_mm && m.altura_mm === altura_mm))
    const vidros = blocos.map((b) => vidroDoCabecalho(b.cabecalho)).filter((v): v is VidroDoCabecalho => v !== null)
    if (vidros.length === 0) return null
    const distintos = new Set(vidros.map((v) => semAcento(v.texto).toLowerCase().replace(/\s+/g, ' ')))
    return distintos.size === 1 ? vidros[0] : 'AMBIGUO'
}

/**
 * A LINHA do item diz um vidro ("DP-02 1200 x 1000, vidro DUPLO")? O padrão não o substitui: nem quando o vidro dito não resolveu, nem quando o
 * modelo não o devolveu. Só o "vidro simples" deixa o padrão (simples) entrar.
 */
export function vidroDitoNaLinhaDaMedida(texto: string | null | undefined, largura_mm: number | null | undefined, altura_mm: number | null | undefined): boolean {
    if (typeof largura_mm !== 'number' || typeof altura_mm !== 'number') return false
    return blocosDaMensagem(texto).some((b) => b.medidas.some((m) => {
        if (m.largura_mm !== largura_mm || m.altura_mm !== altura_mm) return false
        const v = vidroDoCabecalho(m.linha)
        return v !== null && v.tipo !== 'SIMPLES'
    }))
}
