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
export type ReferenciaPorNumero = { tipo: 'levantamento' | 'orcamento'; numero: number; calcular?: true; /** 0137: a família dita na frase ("as portas internas do 39"): só os orçamentos dela. */ familia?: 'PORTA_INTERNA' }

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Verbos e enchimento que não dizem nada de esquadria: sobrando só eles, a mensagem é a referência pura. */
const ENCHIMENTO = new Set([
    'atualizar', 'atualiza', 'atualize', 'finalizar', 'finaliza', 'finalize', 'fechar', 'fecha', 'feche', 'calcular', 'calcula', 'calcule', 'gerar', 'gera', 'gere',
    'recalcular', 'recalcula', 'recalcule', 'abrir', 'abre', 'abra', 'mandar', 'manda', 'mande', 'enviar', 'envia', 'envie', 'ver', 'veja', 'quero', 'queria', 'preciso',
    'pode', 'poderia', 'por', 'favor', 'pfv', 'pf', 'o', 'a', 'os', 'as', 'do', 'da', 'de', 'dos', 'das', 'no', 'na', 'um', 'uma', 'me', 'e', 'para', 'pra', 'ai', 'oi',
    'ola', 'bom', 'boa', 'dia', 'tarde', 'noite', 'numero', 'n', 'no', 'nr', 'num', 'esse', 'essa', 'isso', 'levantamento', 'levantamentos', 'lev', 'orcamento', 'orcamentos', 'pdf', 'arquivo', 'novo',
])

/** Distância de edição (Levenshtein) entre duas palavras curtas. */
function distancia(a: string, b: string): number {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
    for (let j = 1; j <= b.length; j++) m[0][j] = j
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    return m[a.length][b.length]
}
const ehSubsequencia = (curta: string, longa: string) => { let k = 0; for (const ch of longa) if (ch === curta[k]) k++; return k === curta.length }
/**
 * IDENTIFICAÇÃO TOLERANTE (0079, 30/11/2026): "levamento", "levantameto", "levant", "lev", "orcamento", "orç", "orcam" são as palavras LEVANTAMENTO e ORÇAMENTO escritas
 * com erro de digitação ou abreviadas — não uma lista de frases: a palavra começa por "lev"/"orc" (3 letras) e é subsequência da palavra certa (letra faltando,
 * abreviação) ou está a até 2 edições dela (letra trocada, a mais). Devolve o texto com essas palavras já escritas certo.
 */
export function corrigirAsPalavras(texto: string): string {
    return texto.replace(/[\p{L}]+/gu, (palavra) => {
        const t = semAcento(palavra)
        for (const [prefixo, certa, canonica] of [['lev', 'levantamento', 'levantamento'], ['orc', 'orcamento', 'orçamento']] as const) {
            if (!t.startsWith(prefixo) || t.length > certa.length + 2) continue
            if (t === certa || t === `${certa}s`) return palavra
            if (ehSubsequencia(t, certa) || distancia(t, certa) <= 2 || distancia(t, `${certa}s`) <= 1) return canonica
        }
        return palavra
    })
}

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
/**
 * O COMPLEMENTO (0134, PO 04/12/2026): "complemento 39", "complemento ao levantamento 39", "adicional ao 39" — o número é o do levantamento que o vendedor
 * quer completar, e o nome do cliente na mesma mensagem é só o nome. Nulo quando a mensagem não diz isso. "adicional" sozinho (o adicional da porta:
 * bicolor, laca) não conta: só "adicional ao/do N".
 */
export function numeroDoComplemento(textoOriginal: string): number | null {
    const t = semAcento(textoOriginal)
    const n = String.raw`(?:(?:levantamento|lev)\s+)?(?:n(?:umero|r|um|o)?\.?\s*)?[#º°]?\s*(\d{1,7})\b`
    const m = new RegExp(String.raw`\bcomplemento\s+(?:(?:ao|do|de|no|a)\s+)?${n}`).exec(t) ?? new RegExp(String.raw`\badicional\s+(?:ao|do)\s+${n}`).exec(t)
    return m ? Number(m[1]) : null
}

export function numeroCitado(textoOriginal: string): ReferenciaPorNumero | null {
    const textoCru = corrigirAsPalavras(textoOriginal)
    // o cabeçalho que o agente escreveu sobre o orçamento, colado de volta, é o levantamento daquele número — não um pedido de cálculo (0065)
    const ecoOrc = new RegExp(ECO_DO_ORCAMENTO.source, 'i').exec(textoCru)
    const texto = textoCru.replace(new RegExp(ECO_DO_ORCAMENTO.source, 'gi'), ' ')
    const t = semAcento(texto)
    // o pedido do ORÇAMENTO (0063): a palavra "orçamento" FORA do cabeçalho que o agente escreveu, ou o nome do orçamento ("13-PVC")
    const semEco = t.replace(new RegExp(ECO_DO_AGENTE.source, 'g'), ' ')
    const pedeOrcamento = /\borcamento/.test(semEco) || numeroDaSigla(texto.replace(new RegExp(ECO_DO_AGENTE.source, 'gi'), ' ')) !== null
    const lev = /\b(levantamento|lev)s?\.?\s*(?:n(?:umero|r|um|o)?\.?\s*)?[#º°]?\s*(\d{1,7})\b/.exec(t)
    if (lev) return { tipo: 'levantamento', numero: Number(lev[2]), ...(pedeOrcamento ? { calcular: true as const } : {}) }
    // 0134: "complemento 39", "complemento ao 39", "adicional ao 39": os itens vão para o levantamento 39 que já existe, nunca para um novo
    const complemento = numeroDoComplemento(texto)
    if (complemento !== null) return { tipo: 'levantamento', numero: complemento, ...(pedeOrcamento ? { calcular: true as const } : {}) }
    const sigla = numeroDaSigla(texto)
    if (sigla !== null) return { tipo: 'levantamento', numero: sigla, calcular: true }
    // o número tem de estar na MESMA linha da palavra e ser o fim do pedido ("orçamento 34", "orçamento 34 por favor"): "quero orçamento\n1 Porta…" e "orçamento 3 janelas" são conteúdo, não referência
    const orc = /\b(orcamento)s?[ \t]*(?:n(?:umero|r|um|o)?\.?[ \t]*)?[#º°]?[ \t]*(\d{1,7})\b(?=[ \t]*(?:$|[.,;:!?)\n]|(?:por favor|pfv|pf|ai)\b))/.exec(t)
    // 0080 (30/11/2026): o número que o vendedor diz é SEMPRE o do LEVANTAMENTO — "orçamento 34" é o orçamento do levantamento 34 (o número interno nunca entra em busca)
    if (orc) return { tipo: 'levantamento', numero: Number(orc[2]), calcular: true }
    return ecoOrc ? { tipo: 'levantamento', numero: Number(ecoOrc[1]) } : null
}

/** Os verbos de AÇÃO que, com um número sozinho, fazem dele o levantamento N (0078). `calcula`: o vendedor PEDIU a conta (a cadeia inteira, 0077). */
const ACAO_QUE_CALCULA = new Set(['atualizar', 'atualiza', 'atualize', 'finalizar', 'finaliza', 'finalize', 'fechar', 'fecha', 'feche', 'calcular', 'calcula', 'calcule',
    'gerar', 'gera', 'gere', 'recalcular', 'recalcula', 'recalcule'])
const ACAO_QUE_MOSTRA = new Set(['abrir', 'abre', 'abra', 'ver', 'veja', 'mandar', 'manda', 'mande', 'enviar', 'envia', 'envie'])
/**
 * NÚMERO SOZINHO (0078, 30/11/2026): "atualizar 34", "atualizar o 34", "34 atualizar", "recalcula 34", "gerar 34", "abrir 34" são o levantamento 34 da empresa
 * (e o orçamento 34-PVC dele). Só vale a mensagem cujas palavras são UM número, verbos e enchimento — com qualquer outra palavra ("2 janelas") é conteúdo de
 * esquadria. O número NU ("34", sem verbo) só vale quando `aceitaNu` (nenhuma pergunta em aberto: com ela, "34" é a resposta dela, não um levantamento).
 */
export function numeroComVerbo(texto: string, aceitaNu: boolean): ReferenciaPorNumero | null {
    const palavras = semAcento(texto).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean)
    const numeros = palavras.filter((p) => /^\d{1,7}$/.test(p))
    if (numeros.length !== 1) return null
    const demais = palavras.filter((p) => !/^\d{1,7}$/.test(p))
    if (demais.some((p) => !ENCHIMENTO.has(p))) return null
    const calcula = demais.some((p) => ACAO_QUE_CALCULA.has(p))
    const mostra = demais.some((p) => ACAO_QUE_MOSTRA.has(p))
    if (!calcula && !mostra && !(aceitaNu && demais.every((p) => p === 'levantamento' || p === 'lev' || p === 'n' || p === 'numero' || p === 'no' || p === 'o' || p === 'a'))) return null
    if (!calcula && !mostra && demais.length > 0 && !aceitaNu) return null
    return { tipo: 'levantamento', numero: Number(numeros[0]), ...(calcula ? { calcular: true as const } : {}) }
}

/**
 * O NÚMERO NA FRASE, COM VERBO DE AÇÃO (0137, PO 05/12/2026): "atualize as portas internas do 39", "atualizar o 39", "gera as portas do 39" são o levantamento 39 — o verbo
 * de ação e o número, com a família no meio. Só vale quando TODAS as outras palavras são verbo, enchimento ou o nome de uma família/produto (porta interna, PVC, PMJ…):
 * com qualquer outra ("gera duas portas de 800 por 2100"), é conteúdo de esquadria e segue o caminho de sempre. A família dita, quando é a porta interna, restringe o
 * orçamento a ela.
 */
const PALAVRAS_DE_FAMILIA = new Set(['porta', 'portas', 'interna', 'internas', 'janela', 'janelas', 'esquadria', 'esquadrias', 'pvc', 'pmj', 'pnv', 'mj', 'nv', 'aluminio', 'persiana', 'persianas'])
const PALAVRAS_DE_PORTA_INTERNA = new Set(['pmj', 'pnv', 'mj', 'nv'])
export function numeroNaFrase(texto: string): ReferenciaPorNumero | null {
    const palavras = semAcento(texto).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean)
    const numeros = palavras.filter((p) => /^\d{1,7}$/.test(p))
    if (numeros.length !== 1) return null
    const demais = palavras.filter((p) => !/^\d{1,7}$/.test(p))
    if (demais.some((p) => !ENCHIMENTO.has(p) && !PALAVRAS_DE_FAMILIA.has(p))) return null
    if (!demais.some((p) => ACAO_QUE_CALCULA.has(p) || ACAO_QUE_MOSTRA.has(p))) return null
    // o número é o do levantamento quando vem depois de "do/da/de/ao/no/o/n" — nunca no início do enchimento solto de uma medida
    const i = palavras.indexOf(numeros[0])
    if (i === 0 || !['do', 'da', 'de', 'ao', 'no', 'na', 'o', 'a', 'n', 'numero', 'nr', 'num', 'levantamento', 'lev', 'orcamento'].includes(palavras[i - 1]) && !ACAO_QUE_CALCULA.has(palavras[i - 1]) && !ACAO_QUE_MOSTRA.has(palavras[i - 1])) return null
    // a família logo DEPOIS do número é a quantidade ('atualizar 2 janelas', 'gera 4 portas'), nunca o levantamento
    if (PALAVRAS_DE_FAMILIA.has(palavras[i + 1] ?? '')) return null
    const calcula = demais.some((p) => ACAO_QUE_CALCULA.has(p))
    const portaInterna = palavras.some((p, k) => (p === 'interna' || p === 'internas') && /^portas?$/.test(palavras[k - 1] ?? '')) || demais.some((p) => PALAVRAS_DE_PORTA_INTERNA.has(p))
    return { tipo: 'levantamento', numero: Number(numeros[0]), ...(calcula ? { calcular: true as const } : {}), ...(portaInterna ? { familia: 'PORTA_INTERNA' as const } : {}) }
}

/**
 * A TRAVA DE COERÊNCIA (0078): a resposta que abre por "Levantamento N (Cliente)" ou "Orçamento N-PVC (Cliente)" JÁ identificou o registro — é PROIBIDO conter
 * pergunta do nome do cliente ou de "qual levantamento". A trava descarta essa pergunta (o parágrafo ou a frase) e deixa o resto.
 */
const ABRE_IDENTIFICADA = /^\s*(?:Levantamento\s+\d+\s*\(|Or[cç]amento\s+\d+(?:-[A-Za-z]{3})?\s*\()/
const PERGUNTA_DE_IDENTIDADE = /(?:de qual (?:cliente|levantamento|or[cç]amento)|qual (?:é )?o (?:nome do )?cliente|qual (?:é )?o levantamento|qual levantamento|qual or[cç]amento|(?:me )?(?:diga|dizer|diz|passa|informe|fala|falar)\b[^.?!\n]{0,40}\b(?:nome|cliente|quem|levantamento)|nome do cliente|nome do levantamento|de quem (?:é|e|seria)|quem é (?:o|a|esse|essa)|a quem pertence|se for de um levantamento|para eu anotar|pra eu anotar|que cliente|qual(?:is)? (?:o )?nome|cliente novo|cliente é esse|é de qual)/i
export function travaDeCoerencia(texto: string): { texto: string; descartou: boolean } {
    const abre = ABRE_IDENTIFICADA.exec(texto)
    if (!abre) return { texto, descartou: false }
    let descartou = false
    const paragrafos = texto.split(/\n{2,}/).map((par) => {
        const frases = par.match(/[^.!?\n]+(?:[.!?]+|$)\s*/g) ?? [par]
        const ficam = frases.flatMap((f) => {
            if (!PERGUNTA_DE_IDENTIDADE.test(f)) return [f]
            descartou = true
            // a frase que abre pelo cabeçalho identificado: fica o cabeçalho ("Levantamento 34 (Cliente)"), sai a pergunta
            const cab = /^\s*(?:Levantamento\s+\d+\s*\([^)]*\)|Or[cç]amento\s+\d+(?:-[A-Za-z]{3})?\s*\([^)]*\))/.exec(f)
            return cab ? [`${cab[0].trim()}. `] : []
        })
        return ficam.join('').trim()
    }).filter((par) => par !== '')
    return { texto: paragrafos.join('\n\n'), descartou }
}

/** O NÚMERO do primeiro "levantamento N" ou "orçamento N"; nulo quando a mensagem não é só a referência. */
export function referenciaPorNumero(textoOriginal: string, opcoes: { numeroNu?: boolean } = {}): ReferenciaPorNumero | null {
    const texto = corrigirAsPalavras(textoOriginal)
    const citado = numeroCitado(texto)
    // 0078: o número sozinho (com verbo de ação) já é a mensagem inteira: não sobra palavra a conferir
    if (!citado) return numeroComVerbo(texto, opcoes.numeroNu === true) ?? numeroNaFrase(texto)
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
/** "sim", "confirmo", "pode gerar" — a confirmação curta, sozinha na mensagem. "autorizo", "pode fabricar" (ponta a ponta, 21/12/2026): a resposta
 *  à pergunta dos limites ("Posso manter assim e precificar?") — sem elas, o "autorizo" virava correção e o arquivo saía de novo. */
export const ehConfirmacaoCurta = (texto: string): boolean =>
    /^\s*(sim|s|confirmo|confirmado|autorizo|autorizado|pode gerar|pode fabricar|pode seguir|pode manter|pode|gera|gerar|isso|isso mesmo|ok|certo|claro|positivo)[\s.!]*$/.test(semAcento(texto))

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
    // o que falta não vai à conversa (dono do produto, 22/12/2026): fica em Conectividade › Atualizações
    const estado = faltas && faltas.total > 0 ? 'PARCIAL: as pendências estão em Conectividade › Atualizações' : 'completo'
    return `${cab} — ${estado}.`
}

/**
 * O RESUMO SIMPLES depois dos arquivos (dono do produto, 07/12/2026): o nome do cliente, uma linha por orçamento (o número exibido, que já traz a sigla da família, e o valor)
 * e, com mais de um, uma linha em branco e o TOTAL. Só isso:
 *
 *   Cassiano José Steffen
 *
 *   39-PVC: R$ 12.345,67
 *   39-PMJ: R$ 1.234,56
 *
 *   Total: R$ 13.580,23
 *
 * Só vale quando todos os orçamentos têm valor; sem valor, quem chama volta ao resumo de sempre (completo, PARCIAL ou "não saiu"), nunca um valor inventado.
 */
export type OrcamentoDoResumo = { numeroExibido: string | null; familias: readonly string[]; valor: number }
/** O número que o vendedor lê (0058): o exibido (39-PVC); o orçamento de antes, sem sigla, usa o número do LEVANTAMENTO — nunca o interno. Sem nenhum dos dois, nulo. */
export const numeroDoResumo = (o: { numero: number; numeroExibido?: string; levantamentoNumero?: number | null }): string | null =>
    o.numeroExibido && o.numeroExibido !== '' && o.numeroExibido !== String(o.numero) ? o.numeroExibido : typeof o.levantamentoNumero === 'number' ? String(o.levantamentoNumero) : null
const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
export function fraseDoResumoSimples(nome: string, orcamentos: readonly OrcamentoDoResumo[]): string | null {
    if (orcamentos.length === 0 || orcamentos.some((o) => o.numeroExibido === null || !Number.isFinite(o.valor) || o.valor <= 0)) return null
    const linhas = orcamentos.map((o) => `${o.numeroExibido}: ${reais(o.valor)}`)
    const total = orcamentos.length > 1 ? [`Total: ${reais(Math.round(orcamentos.reduce((t, o) => t + o.valor, 0) * 100) / 100)}`] : []
    return [nomeComIniciais(nome), linhas.join('\n'), ...total].join('\n\n')
}
/** O aviso da atualização sem a frase dos percentuais mantidos (o resumo simples não a leva); as outras avisos (a edição manual substituída) continuam. */
export const avisoSemOsPercentuaisMantidos = (aviso: string | null | undefined): string | null =>
    (aviso ?? '').split('\n\n').filter((p) => p.trim() !== '' && !/percentuais mantidos/.test(p)).join('\n\n') || null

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

/**
 * O PEDIDO SEM NÚMERO (0140, PO 05/12/2026): "então pode me atualizar o arquivo do levantamento?" — verbo de ação, a palavra levantamento/orçamento/arquivo/pdf e
 * mais nada que seja conteúdo. Sem número, o levantamento é o do CONTEXTO do turno (o que a última resposta tratou); quem chama resolve o número. Nunca vale
 * com dígito na frase (aí é numeroComVerbo/numeroNaFrase) nem com palavra de esquadria.
 */
const ALVO_DO_PEDIDO_SEM_NUMERO = new Set(['levantamento', 'levantamentos', 'lev', 'orcamento', 'orcamentos', 'arquivo', 'pdf'])
const ENCHIMENTO_DO_PEDIDO_SEM_NUMERO = new Set(['entao', 'agora', 'tambem', 'ja', 'la', 'isso', 'esse', 'essa', 'dele', 'desse', 'dessa'])
export function pedidoSemNumero(texto: string): { calcular: boolean } | null {
    const palavras = semAcento(texto).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean)
    if (palavras.some((p) => /\d/.test(p))) return null
    if (palavras.some((p) => !ENCHIMENTO.has(p) && !ENCHIMENTO_DO_PEDIDO_SEM_NUMERO.has(p))) return null
    if (!palavras.some((p) => ALVO_DO_PEDIDO_SEM_NUMERO.has(p))) return null
    const calcula = palavras.some((p) => ACAO_QUE_CALCULA.has(p))
    if (!calcula && !palavras.some((p) => ACAO_QUE_MOSTRA.has(p))) return null
    return { calcular: calcula }
}
