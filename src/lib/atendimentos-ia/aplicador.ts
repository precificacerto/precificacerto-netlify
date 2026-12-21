/**
 * O APLICADOR (dono do produto, 21/12/2026, o passo 4 do plano): "o código vai ler o que ele receber do agente, vai extrair as informações e aí já
 * vai estar tudo definido". Puro.
 *
 * O agente entende a correção do vendedor e a entrega em campos, item por item (a série, a abertura, a persiana); o código aplica, aqui, com UMA
 * regra: a partir da tipologia que o item tem, a IRMÃ no motor que tem o que foi pedido e conserva o resto — o funcionamento, as folhas, o
 * peitoril, a bandeira, a tela, a travessa. Nunca troca o funcionamento ("o funcionamento como prioridade", 21/12/2026). Sem irmã, nada muda, e
 * a resposta diz.
 *
 * O caso que originou (o caso 07, a ficha de 14 itens): "Série 40, exceto item 5 e 10 que serão 65. Itens 1 a 3 com persiana integrada simples.
 * Item 10 é janela." — lido por expressão regular, a série dos itens citados por outro motivo se perdia, "1 a 3" não era intervalo, e o "é janela"
 * do item 10 não trocava a porta.
 */
import type { CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'
import { serieDoCaminho } from '@/lib/atendimentos-ia/tipologia-padrao'

/** O que foi pedido para um item, já conferido: cada campo ausente conserva o que a tipologia atual tem. */
export type PedidoDoItem = { serie?: string; abertura?: 'porta' | 'janela'; persiana?: boolean }

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()

/** A assinatura de uma tipologia pela descrição: o que precisa ser igual na irmã. */
export type Assinatura = { abertura: 'PORTA' | 'JANELA' | null; folhas: string | null; integrada: 'SIMPLES' | 'DUPLA' | null; resto: string }

const PALAVRAS_DO_RESTO = ['PEITORIL', 'BANDEIRA', 'TELA', 'VENEZIANA', 'FIXAS', 'MESMO LADO', 'SANFONADA', 'GUILHOTINA'] as const

export function assinatura(descricao: string | null): Assinatura {
    const d = semAcento(descricao ?? '')
    const abertura = /^\s*PORTA\b/.test(d) ? 'PORTA' : /^\s*JANELA\b/.test(d) ? 'JANELA' : null
    const folhas = d.match(/\b(\d{1,2})\s+FOLHAS?\b/)?.[1]?.replace(/^0+/, '') ?? null
    const integrada = /\bINTEGRADA\s+DUPLA\b/.test(d) ? 'DUPLA' : /\bINTEGRADA\b/.test(d) ? 'SIMPLES' : null
    // a travessa: "COM TRAVESSA" é traço; "SEM TRAVESSA" é o mesmo que não dizer (a BL40-PC201 diz "sem travessa", a BL65-PC201 não diz nada)
    const resto = [...PALAVRAS_DO_RESTO.filter((p) => d.includes(p)), ...(/\bCOM\s+TRAVESSA\b/.test(d) ? ['TRAVESSA'] : [])].sort().join('+')
    return { abertura, folhas, integrada, resto }
}

/** A medida cabe nos limites da candidata: o lado sem limite no arquivo não descarta (ausente não é zero). */
const cabe = (c: CandidatoDeTipologia, l: number | null, a: number | null) =>
    (l === null || ((c.larg_min_mm ?? -Infinity) <= l && l <= (c.larg_max_mm ?? Infinity))) && (a === null || ((c.alt_min_mm ?? -Infinity) <= a && a <= (c.alt_max_mm ?? Infinity)))

export type Aplicacao = { para: string } | { semIrma: true; motivo: string }

/**
 * A IRMÃ PEDIDA: entre as candidatas do motor, a da série pedida (ou a da atual), com a abertura pedida (ou a atual), com a persiana pedida (a
 * integrada SIMPLES quando a persiana é pedida e a atual não tem; sem persiana quando ela é negada), e o resto da assinatura igual. Mais de uma: a
 * que cabe na medida; nenhuma cabendo, a primeira (o limite é conferido depois da confirmação, 16/12/2026).
 */
export function irmaPedida(atual: string, candidatos: readonly CandidatoDeTipologia[], pedido: PedidoDoItem, medida: { largura_mm: number | null; altura_mm: number | null }): Aplicacao {
    const daAtual = candidatos.find((c) => c.tipologia === atual)
    if (!daAtual) return { semIrma: true, motivo: `a tipologia ${atual} não está no motor` }
    const base = assinatura(daAtual.descricao)
    const serie = pedido.serie ?? serieDoCaminho(daAtual.caminho ?? '')
    const linha = (daAtual.caminho ?? '').split('›')[0].trim()
    const abertura = pedido.abertura ? (pedido.abertura === 'porta' ? 'PORTA' : 'JANELA') : base.abertura
    const integrada = pedido.persiana === true ? base.integrada ?? 'SIMPLES' : pedido.persiana === false ? null : base.integrada
    const alvo: Assinatura = { abertura, folhas: base.folhas, integrada, resto: base.resto }
    const iguais = candidatos.filter((c) => {
        if (!c.caminho || c.caminho.split('›')[0].trim() !== linha || serieDoCaminho(c.caminho) !== serie) return false
        // o funcionamento não muda: correr continua correr (o tipo do motor, sem a palavra porta ou janela)
        if (funcionamentoDe(c) !== funcionamentoDe(daAtual)) return false
        const a = assinatura(c.descricao)
        return a.abertura === alvo.abertura && a.folhas === alvo.folhas && a.integrada === alvo.integrada && a.resto === alvo.resto
    })
    const codigos = [...new Set(iguais.map((c) => c.tipologia))]
    if (codigos.length === 0) return { semIrma: true, motivo: `sem irmã de ${atual} na série ${serie ?? '?'}` }
    const cabendo = codigos.filter((t) => iguais.some((c) => c.tipologia === t && cabe(c, medida.largura_mm, medida.altura_mm)))
    return { para: (cabendo[0] ?? codigos[0]) }
}

/**
 * O FUNCIONAMENTO de uma candidata: pela DESCRIÇÃO primeiro (o tipo do motor "Porta" é a de correr na Belíssima 65 e pode ser outra noutra
 * linha), e pelo tipo só quando a descrição não diz.
 */
export function funcionamentoDe(c: Pick<CandidatoDeTipologia, 'descricao' | 'tipo'>): string {
    for (const t of [semAcento(c.descricao ?? ''), semAcento(c.tipo ?? '')]) {
        if (/\bCORRER\b/.test(t)) return 'CORRER'
        if (/\bGIRO\b|\bABRIR\b/.test(t)) return 'GIRO'
        if (/\bPIVOT/.test(t)) return 'PIVOTANTE'
        if (/\bMAXI?M[\s-]?AR\b/.test(t)) return 'MAXIM-AR'
        if (/\bOSCILO/.test(t)) return 'OSCILOBATENTE'
        if (/\bSANFONAD/.test(t)) return 'SANFONADA'
        if (/\bGUILHOTINA\b/.test(t)) return 'GUILHOTINA'
        if (/\bFIX[OA]\b/.test(t)) return 'FIXO'
    }
    return semAcento(c.tipo ?? '')
}

/**
 * OS ITENS QUE A MENSAGEM CITA, com os intervalos: "item 5", "itens 1 a 3", "5 e 10", "1, 2 e 3", "do 6 ao 8". O pedido de um item que a mensagem
 * não cita não vale (o modelo não inventa a quem a correção se aplica).
 */
export function itensCitados(texto: string): Set<number> {
    const t = semAcento(texto).toLowerCase()
    const citados = new Set<number>()
    for (const m of t.matchAll(/\b(?:ite(?:m|ns)|do|o|os)?\s*(\d{1,3})\s*(?:a|ao|ate)\s*(\d{1,3})\b/g)) {
        const [de, ate] = [Number(m[1]), Number(m[2])]
        if (de >= 1 && ate >= de && ate - de <= 50) for (let n = de; n <= ate; n++) citados.add(n)
    }
    for (const m of t.matchAll(/\bite(?:m|ns)\s+((?:\d{1,3}\s*(?:,|e)\s*)*\d{1,3})\b/g)) for (const n of m[1].match(/\d{1,3}/g) ?? []) citados.add(Number(n))
    for (const m of t.matchAll(/\bexceto\s+(?:o\s+|os\s+|item\s+|itens\s+)?((?:\d{1,3}\s*(?:,|e)\s*)*\d{1,3})\b/g)) for (const n of m[1].match(/\d{1,3}/g) ?? []) citados.add(Number(n))
    return citados
}

/**
 * OS PEDIDOS DA CORREÇÃO, conferidos contra o texto: a série de todos (`serie_de_todos`) vale para todo item que não tem a sua; o pedido de um
 * item vale só se a mensagem o cita ("item 10", "itens 1 a 3", "exceto o 5"); a série só se o número está escrito e é série do motor; a abertura só
 * se a palavra está escrita; a persiana só se "persiana" ou "integrada" está escrita. O que não passa na conferência não vale (o modelo não inventa).
 */
export function pedidosDaCorrecao(proposta: unknown, texto: string, seriesDoMotor: readonly string[], ordens: readonly number[]): Map<number, PedidoDoItem> {
    const p = (proposta && typeof proposta === 'object' ? proposta : {}) as Record<string, unknown>
    const t = semAcento(texto).toLowerCase()
    const serieValida = (v: unknown): string | undefined => {
        const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
        return /^\d{1,3}$/.test(s) && seriesDoMotor.includes(s) && new RegExp(`(^|\\D)${s}(\\D|$)`).test(t) ? s : undefined
    }
    const geral = serieValida(p.serie_de_todos)
    const citados = itensCitados(texto)
    const doItem = new Map<number, PedidoDoItem>()
    for (const raw of Array.isArray(p.itens) ? p.itens : []) {
        const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
        const ordem = r.ordem
        if (typeof ordem !== 'number' || !citados.has(ordem)) continue
        const pedido: PedidoDoItem = {}
        const serie = serieValida(r.serie)
        if (serie) pedido.serie = serie
        if ((r.abertura === 'porta' || r.abertura === 'janela') && new RegExp(`\\b${r.abertura}\\b`).test(t)) pedido.abertura = r.abertura
        if (Array.isArray(r.extras) && r.extras.includes('persiana') && /\bpersiana|\bintegrada/.test(t)) pedido.persiana = true
        if (Object.keys(pedido).length) doItem.set(ordem, pedido)
    }
    const pedidos = new Map<number, PedidoDoItem>()
    for (const o of ordens) {
        const proprio = doItem.get(o)
        const serie = proprio?.serie ?? geral
        const pedido: PedidoDoItem = { ...(serie ? { serie } : {}), ...(proprio?.abertura ? { abertura: proprio.abertura } : {}), ...(proprio?.persiana ? { persiana: true } : {}) }
        if (Object.keys(pedido).length) pedidos.set(o, pedido)
    }
    return pedidos
}

/**
 * AS FRASES DA RESPOSTA QUE SÃO DO ITEM (21/12/2026, o item 11 do caso 07): a resposta que fala de vários itens ("Item 4 é maxim-ar com fixo
 * inferior. [...] Item 11 é pivotante") entra na linha de cada um só pela frase que o cita — senão a maxim-ar do item 4 entrava na linha do 11, e
 * o padrão via dois tipos ditos. A resposta que não cita item nenhum é toda do item perguntado ("Giro").
 */
export function frasesDoItem(texto: string, ordem: number): string {
    const frases = texto.split(/[.;\n]+/).map((f) => f.trim()).filter((f) => f !== '')
    const comItem = frases.filter((f) => itensCitados(f).size > 0)
    if (comItem.length === 0) return texto.trim()
    return comItem.filter((f) => itensCitados(f).has(ordem)).join('. ')
}
