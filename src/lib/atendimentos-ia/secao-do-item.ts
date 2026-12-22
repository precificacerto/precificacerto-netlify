/**
 * A SEÇÃO DO ITEM — o contrato entre o agente e o código (dono do produto, 21/12/2026). Puro.
 *
 * "Nós vamos fazer o código decidindo [...] e nós temos que entregar as informações corretas ao código. [...] Cada item, lendo o arquivo em PDF,
 * cada item ele é um bloco, é uma seção." O agente ENTENDE; o código DECIDE. Na foto e no PDF, o agente já escreve uma LINHA FIXA por item
 * (`N) qtd | largura x altura | ambiente | coluna marcada | o que está escrito | adicionais`, o guia `FICHA_EM_GRADE`). Esta é a seção: o
 * código a lê COLUNA POR COLUNA, sem nada a mais na saída do modelo (21/12/2026: os campos por item na ferramenta pesaram — a ficha de 14 itens
 * estourou o prazo e leu 9).
 *
 * Nada de padrão aqui: ausente fica ausente (`ausente-vs-falso.md`). A coluna marcada é traduzida pelo DICIONÁRIO DE COLUNAS (o nome do
 * cabeçalho → o funcionamento e os extras); as pré-definições (a linha pelo funcionamento, porta ou janela pela altura, o lambri da porta de
 * giro) são do aplicador, a etapa seguinte. Mapa: `docs/agente/03-anotacao.md`, "A seção do item".
 */
import { linhaDoCaminho } from '@/lib/atendimentos-ia/linha-dita'
import { linhasNumeradas, medidasDaLinha } from '@/lib/atendimentos-ia/tipologias-candidatas'

/** Como a folha se move. É o primeiro critério da tipologia ("o funcionamento como prioridade", 21/12/2026). */
export const FUNCIONAMENTOS = ['correr', 'giro', 'pivotante', 'maxim-ar', 'fixo', 'oscilobatente', 'basculante', 'camarao'] as const
export type Funcionamento = (typeof FUNCIONAMENTOS)[number]

/** Os extras que mudam a tipologia dentro do mesmo funcionamento. */
export const EXTRAS = ['persiana', 'bandeira', 'peitoril'] as const
export type Extra = (typeof EXTRAS)[number]

export type VariavelDita = { nome: string; valor: string }

export type SecaoDoItem = {
    ordem: number
    quantidade: number | null
    largura_mm: number | null
    altura_mm: number | null
    ambiente: string | null
    /** A coluna marcada, como foi lida ("Persiana + vidros de correr"). */
    coluna: string | null
    /** A chave da família no catálogo (ALUMINIO, PVC, PORTA_INTERNA_MJ), pelo grupo escrito na coluna ou na linha. */
    familia: string | null
    /** A coluna que não é esquadria do orçamento (portão contrapeso, marco livre): o item fica fora, dito ao vendedor. */
    foraDoOrcamento: boolean
    funcionamento: Funcionamento | null
    abertura: 'porta' | 'janela' | null
    linha: string | null
    serie: string | null
    extras: Extra[]
    variaveis: VariavelDita[]
    /** O vidro dos adicionais, como foi lido ("6T", "MIV"). */
    vidro: string | null
    /** O que estava escrito na linha e não virou campo: fica para o vendedor ver e para a pergunta. */
    resto: string | null
}

/**
 * UMA ENTRADA DO DICIONÁRIO DE COLUNAS: o nome do cabeçalho (ou o termo do vendedor) → o que ele diz. A primeira que casa vence, então a mais
 * específica vem antes ("Persiana + vidros de correr" antes de "correr").
 */
export type EntradaDoDicionario = { casa: RegExp; funcionamento: Funcionamento | null; extras?: readonly Extra[]; abertura?: 'porta' | 'janela'; fora?: true }

/**
 * O DICIONÁRIO GERAL (dono do produto, 21/12/2026): o vocabulário de obra comum a toda ficha e a todo fornecedor — "não se ater à De Paula". Mora
 * aqui, com teste, e não numa tabela (o Dicionário do banco saiu em 07/12/2026, PR #500: o contexto mora no prompt e no motor). O que é de cada
 * família — os nomes de linha e de série — vem do ORGANOGRAMA do motor (`linhasDoMotor`), o padrão do fornecedor (Wolff, Veza) que toda empresa
 * herda. Respostas do dono do produto, 21/12/2026: "Porta externa" (sem mais nada) é porta de giro; "Portinhola" é de giro; "Portão contrapeso" e
 * "Marco livre" ficam fora do orçamento.
 */
export const DICIONARIO_GERAL: readonly EntradaDoDicionario[] = [
    { casa: /\bport[aã]o\s+(?:de\s+)?contrapeso\b|\bmarco\s+livre\b/, funcionamento: null, fora: true },
    { casa: /\bpersiana\b.*\bcorrer\b|\bcorrer\b.*\bpersiana\b|\bpersiana\s*\+\s*vidros?\b/, funcionamento: 'correr', extras: ['persiana'] },
    { casa: /\bporta\s+(?:externa\s+|interna\s+)?(?:de\s+)?(?:giro|abrir)\b/, funcionamento: 'giro', abertura: 'porta' },
    { casa: /\bporta\s+(?:externa\s+|interna\s+)?(?:de\s+)?correr\b/, funcionamento: 'correr', abertura: 'porta' },
    { casa: /\bpivotante\b/, funcionamento: 'pivotante', abertura: 'porta' },
    { casa: /\bportinhola\b/, funcionamento: 'giro' },
    { casa: /\bporta\s+(?:externa|interna)\b/, funcionamento: 'giro', abertura: 'porta' },
    { casa: /\bmaxi?m[\s-]?ar\b|\bmaximar\b/, funcionamento: 'maxim-ar' },
    { casa: /\boscilo[\s-]?batente\b/, funcionamento: 'oscilobatente' },
    { casa: /\bbasculante\b/, funcionamento: 'basculante' },
    { casa: /\bcamar[aã]o\b/, funcionamento: 'camarao' },
    { casa: /\bvidros?\s+(?:de\s+)?correr\b|\bcorrer\b/, funcionamento: 'correr' },
    { casa: /\bgiro\b|\babrir\b/, funcionamento: 'giro' },
    { casa: /\bfixo\b|\bfixa\b/, funcionamento: 'fixo' },
]

const semAcentoMinusculo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** O peitoril escrito: "peitoril", "fixo embaixo", "FE", e o desenho lido "M (em cima) e F (embaixo)" — o F embaixo é o fixo inferior. */
const PEITORIL_ESCRITO = /\bpeitoril\b|\bfixo\s+(?:embaixo|em baixo|inferior)\b|"fe"|\bfe\b|\bf\s*\(?\s*(?:embaixo|em baixo|inferior)\b/
/** A MARCA na coluna ("asterisco na coluna X (circulado)") não é esquadria: sem ela, "coluna" viraria o extra coluna (o item 11 do caso 07). */
// ("asterisco coluna pivotante", sem o "na", 22/12/2026: outra leitura da mesma ficha)
const MARCA_NA_COLUNA = /^\s*(?:(?:um|o)\s+)?(?:asterisco|x|marca(?:do|da)?|tique|check)\s+(?:(?:na|em|da)\s+)?coluna\s+|\s*\((?:circulad[oa]|marcad[oa])\)/gi
const semAMarca = (coluna: string) => coluna.replace(MARCA_NA_COLUNA, '').trim()
const ITEM = /^\s*(\d{1,3})\)\s*(.*)$/
const VAZIO = /^[\s—–\-.]*$|^nenhuma coluna marcada$/i

/** O que a coluna marcada (ou o termo) diz, pelo dicionário: a primeira entrada que casa. */
export function traduzirColuna(coluna: string, dicionario: readonly EntradaDoDicionario[] = DICIONARIO_GERAL): EntradaDoDicionario | null {
    const t = semAcentoMinusculo(coluna)
    return dicionario.find((e) => e.casa.test(t)) ?? null
}

/**
 * A família pelo GRUPO escrito na coluna ou na linha, como a chave do catálogo. "Pet" é a Porta Interna MJ (dono do produto, 21/12/2026: o grupo
 * "Pet" da ficha, sobre Marco Livre, Porta interna giro e Porta interna correr).
 */
function familiaDe(t: string): string | null {
    if (/\balumini?o\b/.test(t)) return 'ALUMINIO'
    if (/\bpvc\b/.test(t)) return 'PVC'
    if (/\bpet\b/.test(t)) return 'PORTA_INTERNA_MJ'
    return null
}

/** Uma linha do organograma do motor: o nome como o motor o escreve, os apelidos pelos quais a ficha a chama, e as séries dela. */
export type LinhaDoMotor = { nome: string; apelidos: string[]; series: string[] }

/**
 * AS LINHAS DO MOTOR, pelo organograma (os caminhos das tipologias: "LINHA 25 (BELÍSSIMA) › 40"). Apelidos: o nome inteiro, o de fora do
 * parêntese ("LINHA 25") e o de dentro ("BELÍSSIMA"). É o padrão do fornecedor: a ficha de qualquer empresa que usa a família casa por ele.
 */
export function linhasDoMotor(caminhos: readonly (string | null | undefined)[]): LinhaDoMotor[] {
    const porNome = new Map<string, Set<string>>()
    for (const c of caminhos) {
        const nome = linhaDoCaminho(c ?? null)
        if (nome === null) continue
        if (!porNome.has(nome)) porNome.set(nome, new Set())
        const serie = (c ?? '').split('›').slice(1).join(' › ').trim()
        if (serie !== '') porNome.get(nome)!.add(serie)
    }
    return [...porNome.entries()].map(([nome, series]) => {
        const dentro = nome.match(/\(([^)]+)\)/)?.[1]?.trim()
        const fora = nome.replace(/\([^)]*\)/g, '').trim()
        return { nome, apelidos: [...new Set([nome, fora, dentro].filter((x): x is string => !!x && x.length >= 3))], series: [...series] }
    })
}

/** As variáveis que a linha escreve: o puxador e o lambri com o número, a travessa com "com" ou "sem". */
function variaveisDe(t: string): VariavelDita[] {
    const v: VariavelDita[] = []
    const puxador = t.match(/\bpuxador\s*(?:de\s*)?(\d{2,4})\s*mm\b|\b(\d{2,4})\s*mm\b[^|]*\bpuxador\b/)
    if (puxador) v.push({ nome: 'puxador', valor: `${puxador[1] ?? puxador[2]} mm` })
    const lambri = t.match(/\bla(?:m)?bri\b(?:\s*(?:duplo|simples))?\s*(\d{2,3})?/)
    if (lambri) v.push({ nome: 'lambri', valor: lambri[1] ?? 'sim' })
    const travessa = t.match(/\b(com|sem)\s+travessa\b/)
    if (travessa) v.push({ nome: 'travessa', valor: travessa[1] })
    return v
}

/**
 * A linha e a série escritas, pelo organograma do motor: "Linha 25" e "Belíssima" → a linha "LINHA 25 (BELÍSSIMA)"; o número depois do apelido é a
 * série quando é uma série dela ("Belíssima 65" → 65). O apelido mais longo casa primeiro. Fora do motor, "Linha N" fica como foi escrito.
 */
function linhaESerieDe(texto: string, linhas: readonly LinhaDoMotor[]): { linha: string | null; serie: string | null } {
    const t = semAcentoMinusculo(texto)
    const escapar = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const apelidos = linhas.flatMap((l) => l.apelidos.map((a) => ({ l, a: semAcentoMinusculo(a).trim() }))).sort((x, y) => y.a.length - x.a.length)
    for (const { l, a } of apelidos) {
        const m = t.match(new RegExp(`(?<![a-z0-9])${escapar(a)}(?![a-z0-9])(?:\\s*(\\d{2,3})\\b)?`))
        if (m) return { linha: l.nome, serie: m[1] !== undefined && l.series.includes(m[1]) ? m[1] : null }
    }
    const numero = t.match(/\blinha\s*(\d{1,3})\b/)
    return { linha: numero ? `Linha ${numero[1]}` : null, serie: null }
}

/**
 * A SEÇÃO DE UMA LINHA FIXA DA FICHA. Nula quando a linha não é de item ("N) …"). As colunas, na ordem do guia: a quantidade (junto do número),
 * a medida, o ambiente, a coluna marcada, o que está escrito, os adicionais. A medida é a em milímetros (a última da coluna: "150 x 135 (1500 x 1350
 * mm)").
 */
export function secaoDaLinha(linha: string, linhas: readonly LinhaDoMotor[] = [], dicionario: readonly EntradaDoDicionario[] = DICIONARIO_GERAL): SecaoDoItem | null {
    const m = linha.match(ITEM)
    if (!m) return null
    const colunas = m[2].split('|').map((c) => c.trim())
    const ordem = Number(m[1])
    const quantidade = /^\d{1,3}$/.test(colunas[0] ?? '') ? Number(colunas[0]) : null
    const medidas = medidasDaLinha(colunas[1] ?? '')
    const medida = medidas.length ? medidas[medidas.length - 1] : null
    const util = (c: string | undefined) => (c === undefined || VAZIO.test(c) ? null : c)
    const ambiente = util(colunas[2])
    const coluna = util(colunas[3])
    const escrito = util(colunas[4])
    const adicionais = util(colunas.slice(5).join(' | ') || undefined)
    // O ESCRITO À MÃO PREVALECE SOBRE A COLUNA (dono do produto, 21/12/2026): "FIXO" escrito na linha da coluna "Vidros Correr" é fixo
    const doEscritoTraduzido = escrito ? traduzirColuna(escrito, dicionario) : null
    const daColuna = coluna ? traduzirColuna(semAMarca(coluna), dicionario) : null
    const traducao = doEscritoTraduzido?.funcionamento || doEscritoTraduzido?.fora ? doEscritoTraduzido : daColuna
    const doEscrito = escrito ? semAcentoMinusculo(escrito) : ''
    const tudo = semAcentoMinusculo([coluna, escrito, adicionais].filter(Boolean).join(' | '))
    const extras = new Set<Extra>(traducao?.extras ?? [])
    if (/\bbandeira\b/.test(doEscrito)) extras.add('bandeira')
    if (PEITORIL_ESCRITO.test(doEscrito)) extras.add('peitoril')
    // a palavra porta ou janela ESCRITA na linha vence a do dicionário; "porta janela" é porta
    const abertura = /\bporta[\s-]?janela\b|\bporta\b/.test(doEscrito) ? 'porta' : /\bjanela\b/.test(doEscrito) ? 'janela' : traducao?.abertura ?? null
    const { linha: linhaDita, serie } = linhaESerieDe(escrito ?? '', linhas)
    const vidro = adicionais?.match(/\b\d{1,2}\s*[tT]\b|\bMIV\b|\b\d{1,2}\s*mm\b/i)?.[0].replace(/\s+/g, '') ?? null
    return {
        ordem, quantidade, largura_mm: medida?.largura_mm ?? null, altura_mm: medida?.altura_mm ?? null, ambiente, coluna,
        familia: familiaDe(tudo), foraDoOrcamento: traducao?.fora === true, funcionamento: traducao?.funcionamento ?? null, abertura, linha: linhaDita, serie,
        extras: EXTRAS.filter((x) => extras.has(x)), variaveis: variaveisDe(tudo), vidro, resto: escrito,
    }
}

/** As seções do texto lido da foto ou do PDF: uma por linha de item, na ordem em que vieram. */
export function secoesDaFicha(texto: string | null, linhas: readonly LinhaDoMotor[] = [], dicionario: readonly EntradaDoDicionario[] = DICIONARIO_GERAL): SecaoDoItem[] {
    if (texto === null) return []
    return texto.split('\n').flatMap(linhasNumeradas).map((l) => secaoDaLinha(l, linhas, dicionario)).filter((s): s is SecaoDoItem => s !== null)
}

/** Quantas seções saíram com o funcionamento entendido (para o rastro: mede se a leitura entrega o contrato). */
export const secoesComFuncionamento = (ss: readonly SecaoDoItem[]) => ss.filter((s) => s.funcionamento !== null).length

/** As palavras de funcionamento que a coluna traz e que o escrito à mão desmente (a família — "Alumínio" — fica). */
const FUNCIONAMENTO_NA_COLUNA = /\b(?:vidros?\s+)?(?:de\s+)?(?:correr|giro|abrir|pivotante|maxi?m[\s-]?ar|maximar|fix[oa]|basculante|oscilo[\s-]?batente|camar[aã]o)\b/gi

/**
 * A LINHA COM O ESCRITO PREVALECENDO (dono do produto, 21/12/2026: "esses 5 deveriam trazer a observação manual, que daí faria com que o
 * entendimento acontecesse"). É a linha que o padrão lê para decidir o tipo:
 *  · a marca da coluna sai ("asterisco na coluna … (circulado)" — senão "coluna" vira o extra coluna);
 *  · o funcionamento que vale é o ÚLTIMO dito depois da coluna: o escrito à mão vence a coluna, e a resposta do vendedor sobre o item (que vem
 *    depois, `linha | resposta`) vence os dois; nas outras células, as palavras de funcionamento que o desmentem saem (a família, "Alumínio", e a
 *    abertura, "Porta externa", ficam);
 *  · o fixo inferior escrito ("F (embaixo)", "fixo inferior") vira "com peitoril fixo".
 * O resto volta como veio; a linha que não é de item, ou que não muda, volta igual.
 */
export function linhaComOEscritoPrevalecendo(linha: string, dicionario: readonly EntradaDoDicionario[] = DICIONARIO_GERAL): string {
    const m = linha.match(ITEM)
    if (!m) return linha
    const colunas = m[2].split('|')
    if (colunas.length < 5) return linha
    const celulas = colunas.map((c) => c.trim())
    const novas = [...celulas]
    novas[3] = semAMarca(celulas[3])
    const funcionamentoDe = (c: string) => (VAZIO.test(c) ? null : traduzirColuna(c, dicionario)?.funcionamento ?? null)
    let decisiva = -1
    for (let k = 4; k < novas.length; k++) if (funcionamentoDe(novas[k]) !== null) decisiva = k
    if (decisiva >= 0) {
        const vale = funcionamentoDe(novas[decisiva])
        for (let k = 3; k < novas.length; k++) {
            if (k === decisiva) continue
            const f = funcionamentoDe(novas[k])
            if (f !== null && f !== vale) novas[k] = novas[k].replace(FUNCIONAMENTO_NA_COLUNA, '').replace(/\s{2,}/g, ' ').trim()
        }
    }
    for (let k = 4; k < novas.length; k++) {
        if (!VAZIO.test(novas[k]) && PEITORIL_ESCRITO.test(semAcentoMinusculo(novas[k])) && !/\bpeitoril\b/i.test(novas[k])) novas[k] = `${novas[k]}, com peitoril fixo`
    }
    if (novas.every((c, k) => c === celulas[k])) return linha
    const lado = (orig: string, novo: string) => (orig.trim() === '' ? orig : orig.replace(orig.trim(), novo))
    return `${linha.slice(0, linha.length - m[2].length)}${colunas.map((c, k) => lado(c, novas[k])).join('|')}`
}

/** O texto inteiro (o lido da foto, os pedidos guardados): cada linha de item pela regra, as outras como vieram. */
export const textoComOEscritoPrevalecendo = (texto: string, dicionario: readonly EntradaDoDicionario[] = DICIONARIO_GERAL): string =>
    texto.split('\n').map((l) => linhaComOEscritoPrevalecendo(l, dicionario)).join('\n')

/**
 * A RESPOSTA DO VENDEDOR SOBRE O ITEM FICA NA LINHA DELE (dono do produto, 22/12/2026, o item 11 do levantamento 43: "porta de giro" respondido
 * às 09:38 não valia na correção das 09:48, e o agente perguntava de novo "como ele é na obra?"). A frase entra no fim do pedido gravado, depois
 * da ficha — e o funcionamento dito por último na linha prevalece (`linhaComOEscritoPrevalecendo`). A mesma frase não entra duas vezes.
 */
export function pedidoComAResposta(pedido: string, frase: string): string {
    const f = frase.replace(/\s+/g, ' ').replace(/[|]/g, '/').trim()
    if (f === '') return pedido
    const partes = pedido.split('|').map((p) => semAcentoMinusculo(p.trim()))
    return partes.includes(semAcentoMinusculo(f)) ? pedido : `${pedido} | ${f}`
}

/** Uma coluna da ficha como o cabeçalho a imprime: o nome e o grupo (PVC, Alumínio…). */
export type ColunaDaFicha = { nome: string; grupo: string | null }

/**
 * OS CABEÇALHOS DA FICHA (dono do produto, 22/12/2026: "existem colunas e linhas que devem ser respeitadas nos arquivos recebidos [...] que
 * determinam a largura, a altura e a tipologia"). O modelo escreve, antes dos itens, a linha `COLUNAS: nome (grupo); nome (grupo); …` com as colunas
 * de X exatamente como a ficha as imprime. É a LISTA FECHADA de onde a coluna de cada item é escolhida.
 */
export function colunasDaFicha(texto: string | null): ColunaDaFicha[] {
    const linha = (texto ?? '').split('\n').find((l) => /^\s*COLUNAS\s*:/i.test(l))
    if (!linha) return []
    return linha.replace(/^\s*COLUNAS\s*:/i, '').split(';').map((p) => p.trim()).filter((p) => p !== '').map((p) => {
        const m = p.match(/^(.*?)\s*\(([^()]+)\)\s*$/)
        return m ? { nome: m[1].trim(), grupo: m[2].trim() } : { nome: p, grupo: null }
    })
}

const comparavel = (s: string) => semAcentoMinusculo(s).replace(/[^a-z0-9+]+/g, ' ').trim()

/**
 * A COLUNA DE CADA ITEM, CONFERIDA CONTRA A LISTA (22/12/2026: o item 11 saiu "asterisco na coluna Porta externa giro (circulado)", "asterisco
 * coluna pivotante" e "* pivotante/giro" em três leituras da mesma foto). A célula que contém UM nome da lista, e nenhum outro funcionamento
 * além dele, vira esse nome, com o grupo na frente ("PVC Porta externa giro"). A que contém dois funcionamentos, ou nenhum nome, fica como veio:
 * o código não escolhe por ela, e a dúvida vira pergunta. Sem a linha COLUNAS, nada muda.
 */
export function padronizarColunas(texto: string): { texto: string; conferidas: number; itens: number; comCabecalho: boolean } {
    const colunas = colunasDaFicha(texto)
    let conferidas = 0
    let itens = 0
    const linhas = texto.split('\n').map((linha) => {
        const m = linha.match(ITEM)
        if (!m) return linha
        const celulas = m[2].split('|')
        if (celulas.length < 4) return linha
        itens += 1
        if (colunas.length === 0) return linha
        const crua = celulas[3].trim()
        if (/^nenhuma coluna marcada$/i.test(crua)) return linha
        const c = ` ${comparavel(semAMarca(crua))} `
        const achadas = colunas.filter((k) => c.includes(` ${comparavel(k.nome)} `))
        // a mais longa vence a contida nela ("Persiana + vidros de correr" contém "vidros de correr")
        const unicas = achadas.filter((k) => !achadas.some((o) => o !== k && comparavel(o.nome).length > comparavel(k.nome).length && ` ${comparavel(o.nome)} `.includes(` ${comparavel(k.nome)} `)))
        // o mesmo nome em dois grupos ("Vidros Correr" no PVC e no Alumínio): vale o grupo escrito na célula; sem ele, o nome sem grupo
        const nomes = new Set(unicas.map((k) => comparavel(k.nome)))
        if (nomes.size !== 1) return linha
        const doGrupo = unicas.filter((k) => k.grupo !== null && c.includes(` ${comparavel(k.grupo)} `))
        const escolhida = unicas.length === 1 ? unicas[0] : doGrupo.length === 1 ? doGrupo[0] : { nome: unicas[0].nome, grupo: null }
        const resto = c.replace(` ${comparavel(escolhida.nome)} `, ' ')
        if (FUNCIONAMENTO_NA_COLUNA.test(resto)) { FUNCIONAMENTO_NA_COLUNA.lastIndex = 0; return linha }
        FUNCIONAMENTO_NA_COLUNA.lastIndex = 0
        conferidas += 1
        celulas[3] = ` ${escolhida.grupo ? `${escolhida.grupo} ` : ''}${escolhida.nome} `
        return `${linha.slice(0, linha.length - m[2].length)}${celulas.join('|')}`
    })
    return { texto: linhas.join('\n'), conferidas, itens, comCabecalho: colunas.length > 0 }
}

/**
 * Os funcionamentos que a linha do item diz, na ordem e sem repetir (22/12/2026, o item 11: "Porta externa giro" na coluna e "pivotante" na legenda —
 * com dois, a pergunta nomeia a dúvida, "é de giro ou pivotante?", em vez de "como ele é na obra?"). O nome é o de obra, nunca o código.
 */
export function funcionamentosDaLinha(linha: string): string[] {
    const nome = (w: string) => {
        const s = w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^vidros?\s+/, '').replace(/^de\s+/, '')
        if (/^(giro|abrir)$/.test(s)) return 'de giro'
        if (/^maxi?m[\s-]?ar$|^maximar$/.test(s)) return 'maxim-ar'
        if (/^fix[oa]$/.test(s)) return 'fixo'
        if (s === 'correr') return 'de correr'
        if (/^oscilo/.test(s)) return 'oscilo-batente'
        if (/^camar/.test(s)) return 'camarão'
        return s
    }
    const vistos: string[] = []
    for (const m of linha.matchAll(FUNCIONAMENTO_NA_COLUNA)) { const n = nome(m[0]); if (!vistos.includes(n)) vistos.push(n) }
    return vistos
}
