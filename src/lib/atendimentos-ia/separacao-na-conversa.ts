/**
 * 0106 (02/12/2026) — SEPARAR UM ITEM pelo vendedor: "separa a porta marrom num orçamento próprio", "separa o item 3 num orçamento só dele". Puro: reconhece o
 * pedido e escolhe o item; quem grava é `separar-item-do-orcamento.ts`. O número dito é SEMPRE o do LEVANTAMENTO (0080). O item é o dito pelo número ("item 3")
 * ou o ÚNICO cuja descrição tem todas as palavras ditas ("porta marrom"); nenhum ou mais de um: pergunta, listando — nunca o primeiro.
 */
import { corrigirAsPalavras } from './referencia-por-numero'

export type PedidoDeSeparacao = { levantamento: number | null; item: number | null; termos: string[] }

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** As palavras do pedido que não descrevem o item. */
const DO_PEDIDO = new Set([
    'separa', 'separar', 'separe', 'separem', 'separando', 'separado', 'separada', 'por', 'favor', 'pfv', 'pf', 'o', 'a', 'os', 'as', 'um', 'uma', 'num', 'numa', 'no', 'na', 'em', 'de', 'do', 'da',
    'dos', 'das', 'e', 'com', 'para', 'pra', 'orcamento', 'orcamentos', 'proprio', 'propria', 'so', 'dele', 'dela', 'parte', 'novo', 'nova', 'outro', 'outra', 'esse', 'essa', 'este', 'esta',
    'item', 'itens', 'levantamento', 'lev', 'barra', 'barras', 'inteira', 'inteiras', 'ai', 'ta', 'ok', 'que', 'ele', 'ela', 'seu', 'sua', 'favor',
])

export function pedidoDeSeparacao(textoOriginal: string): PedidoDeSeparacao | null {
    const t = semAcento(corrigirAsPalavras(textoOriginal)).replace(/[,;!?.:]+/g, ' ').replace(/\s+/g, ' ').trim()
    if (!/\bsepar\w*\b/.test(t)) return null
    // o destino tem de ser um orçamento à parte: "orçamento próprio / só dele / separado / à parte / novo", "outro orçamento"
    if (!/\b(?:orcamento\s+(?:proprio|propria|so\s+del[ea]|separado|a\s+parte|novo|dele|dela)|outro\s+orcamento|novo\s+orcamento|orcamento\s+a\s+parte)\b/.test(t)) return null
    const lev = /\b(?:levantamento|lev|orcamento)s?\s*(?:n(?:umero|r|um|o)?\.?\s*)?[#º°]?\s*(\d{1,7})\b/.exec(t)
    const item = /\bitem\s*(?:n(?:umero|r|o)?\.?\s*)?[#º°]?\s*(\d{1,3})\b/.exec(t)
    const termos = t.replace(/\b(?:levantamento|lev|orcamento|item)s?\s*(?:n(?:umero|r|um|o)?\.?\s*)?[#º°]?\s*\d{1,7}\b/g, ' ')
        .split(/\s+/).filter((p) => p.length >= 3 && !DO_PEDIDO.has(p) && !/^\d+$/.test(p))
    return { levantamento: lev ? Number(lev[1]) : null, item: item ? Number(item[1]) : null, termos }
}

export type ItemSeparavel = { id: string; orcamento_id: string; orcamento: string; ordem: number; tipologia: string | null; descricao: string | null; cor_perfil: string | null }
export type EscolhaDoItem = { item: ItemSeparavel } | { pergunta: string }

const textoDoItem = (i: ItemSeparavel) => semAcento([i.descricao, i.tipologia, i.cor_perfil].filter(Boolean).join(' '))
const rotulo = (i: ItemSeparavel, varios: boolean) => `${varios ? `${i.orcamento}, ` : ''}item ${i.ordem}: ${[i.descricao ?? i.tipologia, i.cor_perfil].filter(Boolean).join(', ')}`

/** O item a separar: pelo número (num orçamento só) ou pelas palavras ditas (todas na descrição, na tipologia ou na cor); senão a pergunta, listando. */
export function escolherItemParaSeparar(itens: readonly ItemSeparavel[], p: PedidoDeSeparacao): EscolhaDoItem {
    const orcamentos = [...new Set(itens.map((i) => i.orcamento_id))]
    const varios = orcamentos.length > 1
    let candidatos = [...itens]
    if (p.item !== null) candidatos = candidatos.filter((i) => i.ordem === p.item)
    if (p.termos.length > 0) candidatos = candidatos.filter((i) => p.termos.every((termo) => new RegExp(`\\b${termo}`).test(textoDoItem(i))))
    if (candidatos.length === 1 && (p.item !== null || p.termos.length > 0)) return { item: candidatos[0] }
    const lista = (candidatos.length > 1 ? candidatos : itens).map((i) => `• ${rotulo(i, varios)}`).join('\n')
    const porque = candidatos.length > 1 ? 'Mais de um item serve ao que foi dito' : p.item === null && p.termos.length === 0 ? 'Não foi dito qual item' : 'Nenhum item serve ao que foi dito'
    return { pergunta: `${porque}. Qual item separo num orçamento próprio (calculado pela barra inteira)? Responda, por exemplo, "separa o item 2 num orçamento próprio".\n${lista}` }
}
