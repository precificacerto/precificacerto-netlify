/**
 * A SEÇÃO DO ITEM — o contrato entre o agente e o código (dono do produto, 21/12/2026).
 *
 * "Nós vamos fazer o código decidindo [...] e nós temos que entregar as informações corretas ao código. [...] Cada item, lendo o arquivo em PDF,
 * cada item ele é um bloco, é uma seção." O agente ENTENDE e entrega, de cada item, o que foi dito ou marcado, em campos; o código aplica as
 * pré-definições (a linha, a série, a tipologia e as variáveis) sobre esses campos, e não sobre o texto solto relido por expressão regular.
 *
 * Este módulo é a leitura CONFERIDA da seção: o que a IA propõe só vale quando está na fonte (a mensagem e o texto lido da foto ou do PDF).
 * Nenhum padrão é aplicado aqui — ausente fica ausente (`ausente-vs-falso.md`). Quem aplica as pré-definições é o aplicador (etapa seguinte).
 * Mapa: `docs/agente/03-anotacao.md`, seção "A seção do item".
 */

/** O funcionamento marcado ou dito: como a folha se move. É o primeiro critério da tipologia ("o funcionamento como prioridade", 21/12/2026). */
export const FUNCIONAMENTOS = ['correr', 'giro', 'pivotante', 'maxim-ar', 'fixo', 'oscilobatente', 'basculante', 'camarao'] as const
export type Funcionamento = (typeof FUNCIONAMENTOS)[number]

/** Os extras marcados ou ditos, que mudam a tipologia dentro do mesmo funcionamento. */
export const EXTRAS = ['persiana', 'bandeira', 'peitoril'] as const
export type Extra = (typeof EXTRAS)[number]

export type VariavelDita = { nome: string; valor: string }

export type SecaoDoItem = {
    ordem: number | null
    funcionamento: Funcionamento | null
    abertura: 'porta' | 'janela' | null
    linha: string | null
    serie: string | null
    extras: Extra[]
    variaveis: VariavelDita[]
}

/** As notas que valem para a ficha toda (o rodapé, o cabeçalho, a legenda), como foram escritas. */
export type NotasGerais = { familia: string | null; linha: string | null; serie: string | null; cor: string | null; vidro: string | null }

/** A palavra que, na fonte, sustenta cada funcionamento: a IA não marca um funcionamento que não está escrito. */
const SINAL_DO_FUNCIONAMENTO: Record<Funcionamento, RegExp> = {
    correr: /\bcorrer\b|\bcorredi[cç]/,
    giro: /\bgiro\b|\babrir\b/,
    pivotante: /\bpivot/,
    'maxim-ar': /\bmaxi?m[\s-]?ar\b|\bmaximar\b/,
    fixo: /\bfixo\b|\bfixa\b/,
    oscilobatente: /\boscilo[\s-]?batente\b/,
    basculante: /\bbascul/,
    camarao: /\bcamar[aã]o\b/,
}
const SINAL_DO_EXTRA: Record<Extra, RegExp> = { persiana: /\bpersiana/, bandeira: /\bbandeira/, peitoril: /\bpeitoril|\bfixo\s+(embaixo|inferior)|\bfe\b/ }

const minusculoSemAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** As palavras (letras e números) de um texto, para conferir que o dito está na fonte palavra por palavra. */
const palavras = (s: string) => minusculoSemAcento(s).match(/[a-z0-9]+/g) ?? []
/** O texto proposto vale quando cada palavra dele está na fonte (a ordem não importa; a pontuação não conta). */
export function ditoNaFonte(proposto: string, fonte: string): boolean {
    const p = palavras(proposto)
    if (p.length === 0) return false
    const f = new Set(palavras(fonte))
    return p.every((x) => f.has(x))
}

const textoOuNulo = (v: unknown, fonte: string): string | null => (typeof v === 'string' && v.trim() !== '' && ditoNaFonte(v, fonte) ? v.trim() : null)

/** A seção de UM item proposto pela IA, conferida contra a fonte. */
export function secaoDoItem(entrada: unknown, fonte: string): SecaoDoItem {
    const e = (entrada && typeof entrada === 'object' ? entrada : {}) as Record<string, unknown>
    const f = minusculoSemAcento(fonte)
    const funcionamento = FUNCIONAMENTOS.find((x) => x === e.funcionamento && SINAL_DO_FUNCIONAMENTO[x].test(f)) ?? null
    const abertura = (e.abertura === 'porta' || e.abertura === 'janela') && new RegExp(`\\b${e.abertura}\\b`).test(f) ? e.abertura : null
    const extras = Array.isArray(e.extras) ? [...new Set(EXTRAS.filter((x) => (e.extras as unknown[]).includes(x) && SINAL_DO_EXTRA[x].test(f)))] : []
    const variaveis = Array.isArray(e.variaveis_ditas)
        ? (e.variaveis_ditas as unknown[]).flatMap((v) => {
            const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
            const nome = typeof o.nome === 'string' ? o.nome.trim() : ''
            const valor = textoOuNulo(o.valor, fonte)
            return nome !== '' && valor !== null ? [{ nome, valor }] : []
        })
        : []
    return {
        ordem: Number.isInteger(e.ordem) && (e.ordem as number) > 0 ? (e.ordem as number) : null,
        funcionamento, abertura, linha: textoOuNulo(e.linha, fonte), serie: textoOuNulo(e.serie, fonte), extras, variaveis,
    }
}

/** As seções de todos os itens propostos, na ordem. */
export function secoesDaProposta(itens: unknown, fonte: string): SecaoDoItem[] {
    return Array.isArray(itens) ? itens.map((i) => secaoDoItem(i, fonte)) : []
}

/** As notas gerais propostas, conferidas contra a fonte. */
export function notasGerais(entrada: unknown, fonte: string): NotasGerais {
    const e = (entrada && typeof entrada === 'object' ? entrada : {}) as Record<string, unknown>
    return { familia: textoOuNulo(e.familia, fonte), linha: textoOuNulo(e.linha, fonte), serie: textoOuNulo(e.serie, fonte), cor: textoOuNulo(e.cor, fonte), vidro: textoOuNulo(e.vidro, fonte) }
}

/** Quantos campos de seção vieram preenchidos (para o rastro: mede se o modelo está entregando o contrato). */
export function camposDaSecao(s: SecaoDoItem): number {
    return [s.funcionamento, s.abertura, s.linha, s.serie].filter((x) => x !== null).length + s.extras.length + s.variaveis.length
}
