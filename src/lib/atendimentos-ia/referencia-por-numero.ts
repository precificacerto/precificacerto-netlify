/**
 * Atendimentos I.A. — A REFERÊNCIA POR NÚMERO a um levantamento ou orçamento que JÁ EXISTE (dono do produto, 27/11/2026, pedido 0050).
 *
 * O caso real (Felipe Klein, 27/11 15:44): "levantamento 13" virou resposta à pergunta pendente ("ainda não consegui fechar o tipo deste item…") e
 * "atualizar levantamento 13", uma lista nova ("Qual é o primeiro item do levantamento 13?"). A regra: "levantamento N" ou "orçamento N", com ou sem
 * verbo (atualizar, finalizar, fechar, calcular, gerar orçamento, recalcular, abrir), é referência ao registro N que já existe nesta empresa; a
 * referência explícita VENCE a pergunta pendente. Aqui só o que é puro: reconhecer a referência e dizer, em frases, o que foi feito. Quem lê o banco é
 * `referencia-por-numero-servidor.ts`.
 *
 * Só é referência a mensagem que NÃO traz conteúdo de esquadria: sobrando só verbos e enchimento. Com medida, tipologia, cor ou qualquer outra palavra
 * ("levantamento 13: janela 1200 x 1000"), a mensagem é alteração — e segue o caminho de sempre.
 */
/** `calcular` (0063): o vendedor PEDIU o orçamento ('orçamento 13-PVC', 'gerar orçamento do levantamento 13'): calcula direto. Sem ele, 'levantamento N' mostra o levantamento e pergunta se gera o orçamento. */
export type ReferenciaPorNumero = { tipo: 'levantamento' | 'orcamento'; numero: number; calcular?: true }

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Verbos e enchimento que não dizem nada de esquadria: sobrando só eles, a mensagem é a referência pura. */
const ENCHIMENTO = new Set([
    'atualizar', 'atualiza', 'atualize', 'finalizar', 'finaliza', 'finalize', 'fechar', 'fecha', 'feche', 'calcular', 'calcula', 'calcule', 'gerar', 'gera', 'gere',
    'recalcular', 'recalcula', 'recalcule', 'abrir', 'abre', 'abra', 'mandar', 'manda', 'mande', 'enviar', 'envia', 'envie', 'ver', 'veja', 'quero', 'queria', 'preciso',
    'pode', 'poderia', 'por', 'favor', 'pfv', 'pf', 'o', 'a', 'os', 'as', 'do', 'da', 'de', 'dos', 'das', 'no', 'na', 'um', 'uma', 'me', 'e', 'para', 'pra', 'ai', 'oi',
    'ola', 'bom', 'boa', 'dia', 'tarde', 'noite', 'numero', 'n', 'no', 'nr', 'num', 'esse', 'essa', 'isso', 'levantamento', 'levantamentos', 'lev', 'orcamento', 'orcamentos', 'pdf', 'arquivo', 'novo',
])

/** O cabeçalho que o PRÓPRIO agente escreveu ("Levantamento 13 (Marinez Flores): orçamento 13-PVC calculado … — completo."), colado de volta pelo vendedor. */
const ECO_DO_AGENTE = /\b(?:levantamento|lev)\s*n?[o.º°]?\s*(\d{1,7})\s*\([^)\n]*\)\s*:[^\n]*/g
/** O cabeçalho NOVO do agente sobre o orçamento (0065): "Orçamento 13-PVC (Marinez Flores) — completo." ou "— PARCIAL, faltam N: …", colado de volta. */
const ECO_DO_ORCAMENTO = /\bor[cç]amento\s*(\d{1,7})-[A-Za-z]{3}\s*\([^)\n]*\)\s*[—–-][^\n]*/gi
/** "orçamento 13-PVC" ou "13-PVC" (sigla em CAIXA ALTA): o orçamento da família do levantamento 13 — a referência é o levantamento. */
function numeroDaSigla(texto: string): number | null {
    const m = /(?:\borçamento\s*|\borcamento\s*)?\b(\d{1,7})-([A-Za-z]{3})\b/i.exec(texto)
    if (!m) return null
    const comPrefixo = /orçamento|orcamento/i.test(m[0])
    return comPrefixo || /^[A-Z]{3}$/.test(m[2]) ? Number(m[1]) : null
}

/**
 * A IDENTIFICAÇÃO DETERMINÍSTICA POR NÚMERO (pedido 0062, 28/11/2026 — regras invioláveis do PO): "levantamento N" / "lev N", "orçamento N-PVC" / "N-PVC" ou o
 * cabeçalho que o próprio agente escreveu, em QUALQUER posição da mensagem, com ou sem verbo, com texto em volta — é o registro do tenant. Nulo quando a
 * mensagem não cita número nenhum. O modelo nunca decide qual levantamento é.
 */
export function numeroCitado(textoCru: string): ReferenciaPorNumero | null {
    // o cabeçalho que o agente escreveu sobre o orçamento, colado de volta, é o levantamento daquele número — não um pedido de cálculo (0065)
    const ecoOrc = new RegExp(ECO_DO_ORCAMENTO.source, 'i').exec(textoCru)
    const texto = textoCru.replace(new RegExp(ECO_DO_ORCAMENTO.source, 'gi'), ' ')
    const t = semAcento(texto)
    // o pedido do ORÇAMENTO (0063): a palavra "orçamento" FORA do cabeçalho que o agente escreveu, ou o nome do orçamento ("13-PVC")
    const semEco = t.replace(new RegExp(ECO_DO_AGENTE.source, 'g'), ' ')
    const pedeOrcamento = /\borcamento/.test(semEco) || numeroDaSigla(texto.replace(new RegExp(ECO_DO_AGENTE.source, 'gi'), ' ')) !== null
    const lev = /\b(levantamento|lev)s?\.?\s*(?:n(?:umero|r|um|o)?\.?\s*)?[#º°]?\s*(\d{1,7})\b/.exec(t)
    if (lev) return { tipo: 'levantamento', numero: Number(lev[2]), ...(pedeOrcamento ? { calcular: true as const } : {}) }
    const sigla = numeroDaSigla(texto)
    if (sigla !== null) return { tipo: 'levantamento', numero: sigla, calcular: true }
    const orc = /\b(orcamento)s?\s*(?:n(?:umero|r|um|o)?\.?\s*)?[#º°]?\s*(\d{1,7})\b/.exec(t)
    if (orc) return { tipo: 'orcamento', numero: Number(orc[2]) }
    return ecoOrc ? { tipo: 'levantamento', numero: Number(ecoOrc[1]) } : null
}

/** O NÚMERO do primeiro "levantamento N" ou "orçamento N"; nulo quando a mensagem não é só a referência. */
export function referenciaPorNumero(texto: string): ReferenciaPorNumero | null {
    const citado = numeroCitado(texto)
    if (!citado) return null
    // o que sobra, tirados o cabeçalho do agente, a sigla e a referência: só verbo e enchimento
    const resto = semAcento(texto.replace(new RegExp(ECO_DO_ORCAMENTO.source, 'gi'), ' ')).replace(new RegExp(ECO_DO_AGENTE.source, 'g'), ' ')
        .replace(/\b(?:orcamento\s*)?\d{1,7}-[a-z]{3}\b/g, ' ')
        .replace(/\b(levantamento|lev|orcamento)s?\.?\s*(?:n(?:umero|r|um|o)?\.?\s*)?[#º°]?\s*\d{1,7}\b/, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
    if (resto.split(/\s+/).filter(Boolean).some((p) => !ENCHIMENTO.has(p))) return null
    return citado
}

export type RegistroDaLista = { tipo: 'levantamento' | 'orcamento'; numero: number; nome: string }

/** N inexistente (0050, item 4): diz que não existe e lista os 5 últimos, com número e nome. */
export function fraseDoNumeroInexistente(ref: ReferenciaPorNumero, ultimos: readonly RegistroDaLista[]): string {
    const base = `Não existe o ${ref.tipo === 'levantamento' ? 'levantamento' : 'orçamento'} ${ref.numero} aqui.`
    if (ultimos.length === 0) return `${base} Você ainda não tem ${ref.tipo === 'levantamento' ? 'levantamentos' : 'orçamentos'} registrados.`
    // o orçamento nunca é listado pelo número interno (0061): o vendedor o pede pelo levantamento de onde ele veio
    return [`${base} ${ref.tipo === 'levantamento' ? 'Os últimos levantamentos são:' : 'Peça pelo número do levantamento; os últimos são:'}`, ...ultimos.slice(0, 5).map((u) => `${u.tipo === 'orcamento' ? 'orçamento' : 'levantamento'} ${u.numero} (${u.nome})`)].join('\n')
}

/** A marca da pergunta em aberto que o "levantamento N" deixa esperando o "sim" (0063): só o "sim" a ELA calcula o orçamento. */
export const MARCA_DO_LEVANTAMENTO_MOSTRADO = 'levantamento-mostrado'
/** "sim", "confirmo", "pode gerar" — a confirmação curta, sozinha na mensagem. */
export const ehConfirmacaoCurta = (texto: string): boolean =>
    /^\s*(sim|s|confirmo|confirmado|pode gerar|pode|gera|gerar|isso|isso mesmo|ok|certo|claro|positivo)[\s.!]*$/.test(semAcento(texto))

/** O cabeçalho do resumo: "Levantamento 13 (Marinez Flores):" — sem quantidade de itens nem cor (a obra pode ter cores diferentes ou bicolor; pedido 0061). */
export const fraseDoResumoDoLevantamento = (l: { numero: number; nome: string }) => `Levantamento ${l.numero} (${nomeComIniciais(l.nome)}):`

const MIUDAS = new Set(['e', 'de', 'da', 'do', 'dos', 'das'])
/** O nome do cliente com as iniciais maiúsculas, menos e, de, da, do, dos, das (pedido 0065): "marcelo e rita preto liso" → "Marcelo e Rita Preto Liso". Só a inicial muda; o resto da palavra fica como veio. */
export function nomeComIniciais(nome: string): string {
    return nome.replace(/\S+/g, (p, i: number) => (i > 0 && MIUDAS.has(p.toLowerCase()) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1)))
}

/** As faltas de preço que o resumo nomeia: quantos códigos e quais. */
export type FaltasNoResumo = { total: number; codigos: readonly string[] }

/**
 * O resumo da resposta do "levantamento N" / "orçamento N" (dono do produto, 28/11/2026, pedido 0061, item 2): "Orçamento 13-PVC (Marinez Flores) — completo." ou "— PARCIAL, faltam N: <lista>." Só isso, e o arquivo.
 */
export function fraseDoResumoCalculado(l: { numero: number; nome: string }, quais: string, saiu: boolean, faltas: FaltasNoResumo | null): string {
    // a resposta sobre ORÇAMENTO abre pelo orçamento (pedido 0065), sem repetir "Levantamento N" nem "calculado com as regras e os preços de hoje"
    const cab = `${quais.charAt(0).toUpperCase()}${quais.slice(1)} (${nomeComIniciais(l.nome)})`
    if (!saiu) return `${cab} não saiu.`
    const estado = faltas && faltas.total > 0 ? `PARCIAL, faltam ${faltas.total}: ${faltas.codigos.join(', ')}` : 'completo'
    return `${cab} — ${estado}.`
}

/**
 * "orçamento 31-PVC": o NOME do orçamento para o vendedor — o número exibido (levantamento + família), quando há; sem ele, o número. O número interno
 * (14) NÃO aparece quando há o exibido (dono do produto, 28/11/2026, pedido 0058, item 4): é do sistema, não do vendedor.
 */
export const nomeDoOrcamento = (o: { numero: number; numeroExibido?: string; levantamentoNumero?: number | null }) => {
    const exibido = o.numeroExibido && o.numeroExibido !== '' ? o.numeroExibido : null
    // o exibido que é o próprio número interno (sem a sigla da família) NÃO se mostra: o vendedor lê o levantamento de onde ele veio (0061)
    if ((exibido === null || exibido === String(o.numero)) && typeof o.levantamentoNumero === 'number') return `orçamento do levantamento ${o.levantamentoNumero}`
    return `orçamento ${exibido ?? o.numero}`
}
