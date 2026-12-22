/**
 * Atendimentos I.A. — PORTA NÃO É JANELA, e OS LIMITES DO MOTOR (dono do produto, 03/11/2026). Funções PURAS: nem banco, nem rede.
 *
 * O caso que originou: levantamento "Geronimo Silva", 03/11 — "Janela de correr 1,50x1,20" e "porta janela 2,50x2,40" saíram as três como
 * DP-02 = "JANELA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 42", a IA perguntou a quantidade e repetiu dois itens idênticos. Medido no motor da De
 * Paula (164 tipologias): 91 descrições começam com PORTA, 50 com JANELA, 15 MAXIM-AR, 8 FIXO; `alt_min/alt_max` em 130, `larg_min` em 8;
 * as faixas de altura de porta (464 a 3288) e de janela (388 a 2644) se sobrepõem — a altura NÃO separa porta de janela.
 *
 * As decisões, registradas como foram ditas:
 *   1. "PORTA × JANELA: o descarte usa a DESCRIÇÃO (primeira palavra). 'porta', 'porta-janela' e 'porta janela' do vendedor descartam toda
 *      tipologia cuja descrição começa com JANELA; 'janela' descarta as que começam com PORTA. MAXIM-AR e FIXO NÃO entram nessa regra — não são
 *      descartados por ela, só pelos limites. O descarte é no código, antes de o modelo escolher, e a lista enviada ao modelo já vai filtrada."
 *   2. "LIMITES: NULL nunca descarta — ausente não é zero, e nunca invente limite. Quando o item fica fora de todas as faixas, não escolha a
 *      mais próxima: frase própria, nomeando a medida do item e a faixa das tipologias que sobraram, pedindo ao vendedor que confirme a medida ou
 *      diga a tipologia. O aviso LIMITE do cálculo continua existindo para o que passar."
 *   3. "AMBIENTE: não crie campo nenhum. Agrupe por tipologia + medidas + variáveis (escolhas), que é o que existe hoje. Deixe o código preparado
 *      para o ambiente entrar como mais um critério quando existir, mas não o invente agora." (O agrupamento mora em `levantamento-em-montagem.ts`.)
 *   E: a palavra do vendedor chega POR ITEM, pelo campo `abertura` da ferramenta (a IA classifica o texto, não escolhe), e também pela mensagem
 *   inteira quando ela traz uma só das palavras — é assim que "Janela de correr 1,50x1,20 e porta janela 2,50x2,40" separa as duas.
 */

import { MEDIDA_MAXIMA_MM, MEDIDA_MINIMA_MM } from '@/lib/atendimentos-ia/pre-definicao'

export type Abertura = 'porta' | 'janela'
export const ABERTURAS: readonly Abertura[] = ['porta', 'janela']

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** "porta-janela" e "porta janela" são PORTA: viram a palavra "porta" antes de se procurar "janela". */
const comPortaJanelaResolvida = (t: string) => semAcento(t).replace(/\bportas?[\s-]+janelas?\b/g, ' porta ')

/** As palavras de abertura que a mensagem traz, já com "porta janela" contado como porta. */
export function palavrasDeAbertura(texto: string): Set<Abertura> {
    const t = comPortaJanelaResolvida(texto)
    const s = new Set<Abertura>()
    if (/\bportas?\b/.test(t)) s.add('porta')
    if (/\bjanelas?\b/.test(t)) s.add('janela')
    return s
}

/** A abertura que a MENSAGEM inteira diz: uma só das palavras. As duas (fora de "porta janela"), ou nenhuma, é null — aí vale o item. */
export function aberturaDita(texto: string): Abertura | null {
    const s = palavrasDeAbertura(texto)
    return s.size === 1 ? [...s][0] : null
}

/**
 * A PALAVRA DECIDE ENTRE JANELA E PORTA (dono do produto, 20/11/2026 — REVOGA a regra da altura de 19/11/2026, "altura >= 2,00 m é porta-janela"):
 * "QUEM CLASSIFICA É A PALAVRA DO VENDEDOR: se ele escreve PORTA antes da medida, é porta-janela; se escreve JANELA, ou não escreve nem uma coisa
 * nem outra, é janela. Esse é o padrão: sem palavra, janela." A altura NÃO decide tipo de esquadria; o limite de medida da tipologia só VALIDA
 * (a autorização da medida fora do limite), nunca classifica. Escopo: Wolff/PVC.
 */
export const ABERTURA_SEM_PALAVRA: Abertura = 'janela'

/** A abertura que a DESCRIÇÃO da tipologia declara: a PRIMEIRA palavra. MAXIM-AR, FIXO e o resto não declaram (null). */
export function aberturaDaDescricao(descricao: string | null): Abertura | null {
    if (typeof descricao !== 'string') return null
    const primeira = semAcento(descricao).trim().split(/[^a-z]+/)[0]
    return primeira === 'porta' ? 'porta' : primeira === 'janela' ? 'janela' : null
}

/** A tipologia serve à abertura dita? A que não declara (maxim-ar, fixo) serve a qualquer uma; sem abertura dita, todas servem. */
export const aberturaCompativel = (descricao: string | null, dita: Abertura | null): boolean => {
    const declarada = aberturaDaDescricao(descricao)
    return dita === null || declarada === null || declarada === dita
}

export function filtrarPorAbertura<C extends { descricao: string | null }>(candidatos: readonly C[], dita: Abertura | null): C[] {
    return candidatos.filter((c) => aberturaCompativel(c.descricao, dita))
}

/** O campo `abertura` da ferramenta só vale se é uma das duas palavras E o vendedor a escreveu na mensagem — a IA classifica, não inventa. */
export function aberturaDoItem(valor: unknown, ditas: ReadonlySet<Abertura>, daMensagem: Abertura | null): Abertura | null {
    if (typeof valor === 'string' && (ABERTURAS as readonly string[]).includes(valor) && ditas.has(valor as Abertura)) return valor as Abertura
    return daMensagem
}

// ── Os limites ─────────────────────────────────────────────────────────────────────────────
export type Limites = { larg_min_mm: number | null; larg_max_mm: number | null; alt_min_mm: number | null; alt_max_mm: number | null }
export type Medidas = { largura_mm: number | null; altura_mm: number | null }
/** O que `aplicarProposta` precisa de cada candidata: o código, a descrição (a abertura) e os limites. */
export type CandidatoParaAProposta = Limites & { tipologia: string; descricao: string | null }

export const numeroOuNulo = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Cabe? NULL NUNCA descarta (ausente não é zero), e só a medida dita é conferida. */
export function cabeNosLimites(l: Limites, m: Medidas): boolean {
    const fora = (v: number | null, min: number | null, max: number | null) => v !== null && ((min !== null && v < min) || (max !== null && v > max))
    return !fora(m.largura_mm, l.larg_min_mm, l.larg_max_mm) && !fora(m.altura_mm, l.alt_min_mm, l.alt_max_mm)
}

const mm = (n: number) => `${new Intl.NumberFormat('pt-BR').format(n)} mm`
/**
 * Um limite na linha do prompt, COMPACTO (dono do produto, 05/11/2026: a lista enxuta): "A 388-2439", "L ≥300", "A ≤2000"; e NADA quando o
 * arquivo não traz — o cabeçalho da lista diz que a medida sem L ou sem A não tem limite. Medido na De Paula: só 8 das 164 tipologias têm
 * limite de largura, e "largura sem limite no arquivo" se repetia 156 vezes; os limites eram 9.926 dos 25.306 caracteres da lista.
 */
const limiteCompacto = (sigla: 'L' | 'A', min: number | null, max: number | null): string | null => {
    if (min === null && max === null) return null
    if (min !== null && max !== null) return `${sigla} ${min}-${max}`
    return min !== null ? `${sigla} ≥${min}` : `${sigla} ≤${max as number}`
}
/** Os limites como vão ao modelo, na linha da tipologia: "A 388-2439", "L 905-1384 A 464-2054", ou vazio quando o arquivo não traz nenhum. */
export const limitesNoPrompt = (l: Limites): string =>
    [limiteCompacto('L', l.larg_min_mm, l.larg_max_mm), limiteCompacto('A', l.alt_min_mm, l.alt_max_mm)].filter((x): x is string => x !== null).join(' ')

/**
 * A descrição como vai ao modelo: SEM o último trecho quando ele é a LINHA de produto, que já vem numa coluna própria do motor ("JANELA DE
 * CORRER 02 FOLHAS MÓVEIS | EUROPA 42" com linha "PVC WOLFF EUROPA 42" → "JANELA DE CORRER 02 FOLHAS MÓVEIS"). Medido na De Paula: as 164
 * descrições terminam no nome da linha (1.473 caracteres), e sem ele continuam 163 distintas — as mesmas 163 de antes. O trecho que não está
 * na linha fica: nada é tirado por posição.
 */
export function descricaoNoPrompt(descricao: string | null, linha: string | null): string | null {
    if (descricao === null) return null
    const partes = descricao.split('|').map((p) => p.trim())
    if (partes.length < 2 || linha === null) return descricao
    const ultima = partes[partes.length - 1]
    if (ultima === '' || !semAcento(linha).includes(semAcento(ultima))) return descricao
    return partes.slice(0, -1).join(' | ')
}

const descricaoDaAbertura = (a: Abertura | null) => (a === 'porta' ? 'de porta' : a === 'janela' ? 'de janela' : 'do motor')
const medidaDita = (m: Medidas): string =>
    m.largura_mm !== null && m.altura_mm !== null ? `${new Intl.NumberFormat('pt-BR').format(m.largura_mm)} x ${mm(m.altura_mm)}`
        : m.largura_mm !== null ? `${mm(m.largura_mm)} de largura` : m.altura_mm !== null ? `${mm(m.altura_mm)} de altura` : 'a medida dita'

/** A faixa que as tipologias que sobraram cobrem, por medida: do menor mínimo ao maior máximo. A sem limite não conta — e isso é dito. */
function faixaDasQueSobraram(nome: string, mins: number[], maxs: number[]): string | null {
    if (mins.length === 0 && maxs.length === 0) return null
    if (mins.length && maxs.length) return `as ${nome}s vão de ${mm(Math.min(...mins))} a ${mm(Math.max(...maxs))}`
    return mins.length ? `as ${nome}s começam em ${mm(Math.min(...mins))}` : `as ${nome}s chegam a ${mm(Math.max(...maxs))}`
}

export const PEDIDO_DE_CONFIRMAR_A_MEDIDA =
    'Confirme a medida ou descreva o item: janela ou porta, como abre (correr, abrir ou maxim-ar) e se tem persiana.'

/**
 * NENHUMA tipologia cabe (decisão 2): a medida do item e a faixa das que sobraram (depois do filtro porta × janela), por medida; a
 * tipologia sem limite no arquivo não entra na faixa, e a frase diz isso. Nunca "a mais próxima".
 */
export function fraseDeNenhumaTipologiaCabe(m: Medidas, sobraram: readonly Limites[], dita: Abertura | null): string {
    const num = (xs: Array<number | null>) => xs.filter((x): x is number => x !== null)
    const faixas = [
        m.largura_mm !== null ? faixaDasQueSobraram('largura', num(sobraram.map((c) => c.larg_min_mm)), num(sobraram.map((c) => c.larg_max_mm))) : null,
        m.altura_mm !== null ? faixaDasQueSobraram('altura', num(sobraram.map((c) => c.alt_min_mm)), num(sobraram.map((c) => c.alt_max_mm))) : null,
    ].filter((f): f is string => f !== null)
    const faixa = faixas.length ? `${faixas.join(' e ')} (a tipologia sem limite no arquivo não conta)` : 'nenhuma delas tem limite no arquivo'
    return `Nenhuma tipologia ${descricaoDaAbertura(dita)} cabe em ${medidaDita(m)}: ${faixa}. ${PEDIDO_DE_CONFIRMAR_A_MEDIDA}`
}

/** A tipologia escolhida contradiz a palavra do vendedor (decisão 1): descartada, e a pergunta é em linguagem de obra, pela abertura dita. */
export function fraseDaAberturaRecusada(dita: Abertura): string {
    return dita === 'porta'
        ? 'Entendi que é uma PORTA, e a tipologia que coube era de janela: descartei. Para achar a porta certa: como ela abre (correr, abrir ou pivotante), quantas folhas, e tem bandeira ou persiana?'
        : 'Entendi que é uma JANELA, e a tipologia que coube era de porta: descartei. Para achar a janela certa: como ela abre (correr, abrir ou maxim-ar), quantas folhas, e tem persiana?'
}

// ── O FILTRO PELO ACUMULADO (dono do produto, 05/11/2026) ──────────────────────────────────────
/**
 * O CASO QUE ORIGINOU (Jorge Koss, 05/11/2026, 14:04–14:08): "correr" e "maxim-ar" vieram no primeiro turno; os turnos seguintes
 * ("Nome é Jorge Koss", "Branco / Vidro Comum") não traziam palavra nenhuma, e a lista ia inteira (164 linhas) em todos os cinco. A decisão:
 *
 * > "filtro porta/janela lendo o ACUMULADO da conversa (esquadrias em espera + histórico) em vez de só o texto do turno. Com o acumulado,
 * > filtro por ABERTURA (correr, maxim-ar, abrir, giro, pivotante, fixo) pela coluna `tipo` do motor, COM rede de segurança obrigatória:
 * > se nenhuma candidata sobrar para alguma esquadria, refazer com a lista inteira em vez de recusar."
 *
 * O ACUMULADO são as mensagens do VENDEDOR na conversa (as do histórico de 24 h, que é de onde as esquadrias em espera vieram) mais a desta
 * vez. Cada LINHA de cada mensagem é um TRECHO: a esquadria do vendedor costuma ser uma linha ("1 Porta janelas de correr 2 folhas…",
 * "1 janela maxim ar, mini boreal 60 x60"). O trecho que diz porta ou janela (uma só das palavras) ou um TIPO do motor entra no filtro; o que
 * não diz nada não filtra. Por trecho, ficam as tipologias compatíveis com a abertura (`aberturaCompativel`) E do tipo dito; a lista enviada é
 * a UNIÃO dos trechos. A REDE DE SEGURANÇA: o trecho para o qual NENHUMA tipologia sobra ("basculante", "projetante", um tipo que o motor não
 * tem com aquela abertura) traz a lista INTEIRA — o filtro nunca esconde a tipologia certa por não entender a palavra. Sem trecho nenhum, a
 * lista vai inteira, como antes.
 *
 * O TIPO é a coluna `tipo` da Detalhe do motor, lido como dado (De Paula: Correr, Giro / Abrir, Maxim-ar, Oscilo-batente, Fixo, Pivotante),
 * não um mapa escrito à mão: o tipo é dito quando ALGUMA palavra dele (3 letras ou mais, sem acento) começa uma palavra do trecho — "maxim"
 * casa "maxim ar", "maxim-ar" e "maximar"; "giro" ou "abrir" casam o tipo "Giro / Abrir"; "oscilo" casa "oscilo-batente". A tipologia SEM tipo
 * no arquivo passa pelo filtro do tipo (ausente não é diferente — `ausente-vs-falso`). Só a lista do PROMPT é filtrada: a validação da
 * tipologia proposta (`aplicarProposta`) continua contra a lista inteira.
 *
 * LIMITE CONHECIDO, registrado: `DP-167 PORTA OSCILO BATENTE + GIRO` tem tipo Oscilo-batente; "porta de giro" não a traz enquanto sobrar
 * alguma porta de giro. Medido na De Paula (164 tipologias) nos cinco turnos do Jorge Koss: lista inteira hoje em todos; só porta/janela pelo
 * acumulado, 164 (as duas palavras); pelo tipo, 124; por trecho (porta ∧ Correr ∪ janela ∧ Maxim-ar), 87.
 */
export type TrechoDoAcumulado = {
    abertura: Abertura | null; tipos: ReadonlySet<string>; texto: string
    /** As medidas que a LINHA traz (`medidasDaLinha`), em mm: é por elas que a linha se liga à esquadria lida. Ausente nos trechos de antes. */
    medidas?: readonly Medidas[]
    /**
     * O BLOCO DO ITEM a que a linha pertence, quando a mensagem é uma FICHA (`blocosDaFicha`, 18/11/2026): o texto inteiro do bloco, para
     * quem precisa ler o que o vendedor disse do item fora das linhas de abertura e tipo (a linha de produto, "Europa 60"). Ausente fora de ficha.
     */
    bloco?: string
    /**
     * O ITEM QUE A LINHA CITA PELO NÚMERO (dono do produto, 16/12/2026, o caso Anderson): "3 - Porta de correr 2 folhas" / "4 - Maxim ar com fixo
     * inferior", a resposta à pergunta dos itens 3 e 4. Sem medida, a linha não se ligava a item nenhum, e a porta do 3 caiu no 4. Só a linha SEM
     * medida cita pelo número (a que tem medida se liga por ela).
     */
    item?: number
    /** A abertura veio por PRESUNÇÃO (a linha não diz porta nem janela, e "janela" é o padrão): a medida pode relê-la como porta (16/12/2026). */
    aberturaPresumida?: boolean
}
const ITEM_CITADO = /^\s*(?:[-*•]\s*)?(?:item\s*(\d{1,3})\b\s*[-–—:.)]?|(\d{1,3})\s*[-–—:.)])\s*\S/i
/** O número do item que a linha cita no começo ("3 - porta", "item 4: maxim-ar", "4) fixo"), ou null. "2 folhas" não cita item. */
export function itemCitado(linha: string): number | null {
    const m = ITEM_CITADO.exec(semAcento(linha))
    return m ? Number(m[1] ?? m[2]) : null
}

/**
 * OS ITENS QUE A CORREÇÃO REDIZ PELO TIPO (dono do produto, 21/12/2026, o levantamento 43: "item 11 é porta de giro sem travessa", respondido ao
 * arquivo, dava "Não consegui aplicar" — o item tinha a tipologia gravada, e o decisor só decide o item sem tipologia). O número do item que a
 * linha cita, quando a linha diz um tipo do motor, a abertura (porta/janela), o fechamento, a linha, a série, a travessa ou as folhas, depois do
 * vocabulário da obra ("abrir" = giro). Dono do produto, 21/12/2026: "Qualquer item pode ser alterado, trocado, corrigido ou adicionado."
 */
/** O que, sem ser tipo nem abertura, muda o produto do item (21/12/2026, "qualquer item pode ser alterado"): o fechamento, a linha, a série, a travessa e as folhas. */
const REDIZ_O_PRODUTO = /\b(lambri\w*|veneziana\w*|ripad\w*|linha\s*\d+|serie\s*\d+|belissima|travessa|folhas?)\b/
/**
 * AS PARTES DA MENSAGEM: as linhas e, dentro de cada linha, as FRASES que começam por "item N" (21/12/2026, o caso 07: "Item 4 é maxim-ar com fixo
 * inferior. Item 10 é janela. Item 11 é pivotante", tudo numa linha — só o 4 era lido, e a pivotante do 11 se perdia). O corte é no ponto antes de
 * "item", para "1.500" e "Série 40, exceto item 5" ficarem inteiros.
 */
export const partesDaMensagem = (texto: string): string[] => texto.split('\n').flatMap((l) => l.split(/(?<=[.;!])\s+(?=ite(?:m|ns)\b)/i))
export function itensComTipoDito(texto: string, tipos: readonly string[]): Set<number> {
    const itens = new Set<number>()
    const partes = partesDaMensagem(texto)
    const numeros = new Set([...partes.map(itemCitado), ...partes.map(itemSozinho)].filter((n): n is number => n !== null))
    for (const n of numeros) {
        const daObra = giroDaObra(linhasDoItem(texto, n).join(' '), tipos)
        if (tiposDitos(daObra, tipos).size > 0 || palavrasDeAbertura(daObra).size > 0 || REDIZ_O_PRODUTO.test(semAcento(daObra))) itens.add(n)
    }
    return itens
}
/** A linha que é SÓ o número do item ("item 11", "o 11"): a mensagem em rajada que diz o que muda numa linha e o item na outra (21/12/2026). */
const itemSozinho = (linha: string): number | null => {
    const m = /^\s*(?:item|o)\s*(\d{1,3})\s*[.:!]?\s*$/i.exec(semAcento(linha))
    return m ? Number(m[1]) : null
}
/**
 * As linhas da mensagem que falam do item: as que o citam pelo número e, quando uma linha é só o número dele ("item 11", em rajada com "Porta de
 * giro não possui vidro, somente lambri"), também as que não citam item nenhum.
 */
export function linhasDoItem(texto: string, n: number): string[] {
    const linhas = partesDaMensagem(texto)
    const sozinho = linhas.some((l) => itemSozinho(l) === n)
    return linhas.filter((l) => itemCitado(l) === n || (sozinho && itemCitado(l) === null && itemSozinho(l) === null && l.trim() !== ''))
}

// ── A FICHA POR ITEM (dono do produto, 18/11/2026, o caso Daiane Pilger) ─────────────────────────────────
/**
 * MEDIDO em 18/11/2026: o vendedor mandou uma FICHA — "2. Item 02 — Janela maxim-ar", e, cada uma na sua linha, "- Largura: 700 mm." e
 * "- Altura: 600 mm.". Nenhuma linha tinha o par "N x N", e nenhuma se ligava à esquadria: a regra do padrão leu a mensagem inteira, achou
 * "maxim-ar" e "de correr" (de outro item) e desistiu (`TIPOS_DITOS`) — as quatro maxim-ar de um módulo caíram na pergunta.
 *
 * O BLOCO começa numa linha de CABEÇALHO DE ITEM ("2.", "2)", "Item 02") e vai até o próximo; o texto antes do primeiro cabeçalho é um bloco
 * também. O bloco que traz EXATAMENTE UMA largura e UMA altura ROTULADAS ("largura: 700 mm", "altura 1.200") dá essa medida às linhas dele —
 * é o par que a linha não trazia. Duas larguras no mesmo bloco não são de ninguém: o bloco fica sem medida, e nada se liga por ele.
 */
const CABECALHO_DE_ITEM = /^\s*(?:[-*•]\s*)?(?:\d{1,3}\s*[.)º°]\s|item\s*\d)/
const LARGURA_ROTULADA = /\blargura\b\s*(?:[:=-]\s*)?(\d+(?:[.,]\d+)?)/g
const ALTURA_ROTULADA = /\baltura\b\s*(?:[:=-]\s*)?(\d+(?:[.,]\d+)?)/g
type BlocoDaFicha = { linhas: string[]; medida: Medidas | null; texto: string }
/**
 * AS LINHAS NUMERADAS COLADAS (16/12/2026, o caso Anderson: `trechos=3` para uma ficha de 14 itens): o texto da foto pode vir com várias linhas
 * "N) …" numa só. Cada "N) " depois da primeira abre uma linha nova; a linha com um só marcador (ou nenhum) fica como está.
 */
const MARCADOR_DE_ITEM = /(?:^|\s)\d{1,2}\)\s/g
export function linhasNumeradas(linha: string): string[] {
    const inicios = [...linha.matchAll(MARCADOR_DE_ITEM)].map((m) => (m.index ?? 0) + (/^\s/.test(m[0]) ? 1 : 0))
    if (inicios.length < 2) return [linha]
    const partes = [linha.slice(0, inicios[0]), ...inicios.map((ini, i) => linha.slice(ini, inicios[i + 1] ?? linha.length))]
    return partes.map((x) => x.trim()).filter((x) => x !== '')
}
export function blocosDaFicha(texto: string): BlocoDaFicha[] {
    const blocos: string[][] = [[]]
    for (const linha of texto.split('\n').flatMap(linhasNumeradas)) {
        if (CABECALHO_DE_ITEM.test(semAcento(linha)) && blocos[blocos.length - 1].length > 0) blocos.push([])
        blocos[blocos.length - 1].push(linha)
    }
    return blocos.map((linhas) => {
        const t = semAcento(linhas.join('\n'))
        const larguras = [...t.matchAll(LARGURA_ROTULADA)].map((m) => emMilimetros(m[1]))
        const alturas = [...t.matchAll(ALTURA_ROTULADA)].map((m) => emMilimetros(m[1]))
        const medida = larguras.length === 1 && alturas.length === 1 && larguras[0] !== null && alturas[0] !== null
            ? { largura_mm: larguras[0], altura_mm: alturas[0] } : null
        return { linhas, medida, texto: linhas.join('\n') }
    })
}

// ── O VOCABULÁRIO DA OBRA (dono do produto, 13/11/2026) ──────────────────────────────────────────
/**
 * > "'persiana' é apelido de JANELA DE CORRER COM PERSIANA; 'porta persiana' é PORTA DE CORRER COM PERSIANA. Não é falta de informação, é
 * > como se fala na obra. A abertura está dita: é correr." E o porquê, do PO: giro e oscilo-batente não levam persiana — a folha abre para
 * > dentro e bateria nela.
 *
 * A linha que diz persiana (e não "sem persiana") ganha o que o apelido afirma, só no que ela NÃO diz: a abertura JANELA quando não diz porta
 * nem janela, e o tipo de correr do motor quando não diz tipo nenhum. O que a linha diz vence o apelido ("janela de giro com persiana" continua
 * de giro). Sem o tipo de correr no motor, o apelido não se aplica (nunca um tipo que o motor não tem).
 */
const DIZ_PERSIANA = /\bpersianas?\b/
const SEM_PERSIANA = /\bsem\s+persianas?\b/
/**
 * A SETA PARA "FE" (dono do produto, 16/12/2026, o caso Anderson: "o item 4 apresenta maxim-ar com fixo inferior. Existe essa tipologia"): na ficha,
 * a sigla FE, em maiúsculas, é FIXO EMBAIXO — o maxim-ar sobre o fixo, o peitoril fixo. A linha que traz a sigla e não diz "fixo" ganha o que ela é.
 */
// e "M/F" (22/12/2026, outra leitura da mesma ficha: "seta, M/F" — o M em cima, o F embaixo)
const SIGLA_FIXO_EMBAIXO = /\bFE\b|\bM\s*\/\s*F\b/
export function vocabularioDaObra(linhaCrua: string, tipos: readonly string[]): string {
    const comFixo = SIGLA_FIXO_EMBAIXO.test(linhaCrua) && !/\bfix[oa]s?\b/.test(semAcento(linhaCrua)) ? `${linhaCrua} [fixo embaixo]` : linhaCrua
    // a PIVOTANTE é sempre porta (22/12/2026: "asterisco coluna pivotante" ficava sem abertura, e o item era perguntado)
    const giro = giroDaObra(comFixo, tipos)
    const linha = /\bpivotante/.test(semAcento(giro)) && palavrasDeAbertura(giro).size === 0 ? `${giro} [porta]` : giro
    const t = semAcento(linha)
    if (!DIZ_PERSIANA.test(t) || SEM_PERSIANA.test(t)) return linha
    if (!tipos.some((tipo) => palavrasDoTipo(tipo).includes('correr'))) return linha
    const acrescimo: string[] = []
    // a abertura que a linha não diz: JANELA (20/11/2026, a palavra decide; sem palavra, janela — a altura não decide)
    if (palavrasDeAbertura(linha).size === 0) acrescimo.push(ABERTURA_SEM_PALAVRA)
    if (tiposDitos(linha, tipos).size === 0) acrescimo.push('de correr')
    return acrescimo.length === 0 ? linha : `${linha} [${acrescimo.join(' ')} com persiana]`
}

/**
 * O GIRO COMO SE FALA NA OBRA (dono do produto, 20/12/2026: "Porta de abrir, ou giro são a mesma que usam dobradiça"; o item 11 do levantamento
 * 43: "item 11 é giro" virou "janela de giro", que o motor não tem). Duas regras, só quando o motor tem um tipo com "giro":
 * - "abrir" é giro ("porta de abrir" é "porta de giro"), menos na portinhola, que tem o tipo próprio ("Portinhola de abrir");
 * - o giro dito sem porta nem janela é PORTA quando, no motor, todo tipo de giro é de porta (na VEZA, "Porta de giro") — nunca a janela
 *   presumida, que o motor não tem de giro.
 */
export function giroDaObra(linha: string, tipos: readonly string[]): string {
    const deGiro = tipos.filter((tipo) => palavrasDoTipo(tipo).includes('giro'))
    if (deGiro.length === 0) return linha
    const t = semAcento(linha)
    const abrir = /\babrir\b/.test(t) && !/\bportinhola/.test(t) && !/\bgiro\b/.test(t)
    const ditoGiro = abrir || /\bgiro\b/.test(t)
    if (!ditoGiro) return linha
    // o "abrir" é TROCADO por "giro" (21/12/2026, o levantamento 43: acrescentado ao lado, o "Abrir" que ficou no histórico continuava dizendo o
    // tipo "Portinhola de abrir", e o item 11 saiu portinhola) — só a palavra "portinhola" diz a portinhola
    const texto = abrir ? linha.replace(/\babrir\b/gi, 'giro') : linha
    const porta = palavrasDeAbertura(texto).size === 0 && deGiro.every((tipo) => /\bporta\b/.test(semAcento(tipo)))
    return porta ? `${texto} [porta]` : texto
}

/**
 * A LINHA DO ITEM DIZ O TIPO? (dono do produto, 16/12/2026: "é proibido sair o item sem uma tipologia [...] se tiver qualquer dúvida, que seja
 * perguntado"): a linha da ficha que não diz tipo nenhum (a coluna marcada não foi lida, ou não havia X) nem porta ou janela não se presume —
 * "Suíte | Linha 25 | 6T" não é "janela de correr". Com o vocabulário da obra (persiana, FE) aplicado.
 */
export function linhaDizOTipo(linha: string, tipos: readonly string[]): boolean {
    const comVocabulario = vocabularioDaObra(linha, tipos)
    return tiposDitos(comVocabulario, tipos).size > 0 || palavrasDeAbertura(comVocabulario).size > 0
}

// ── A LINHA DE ITEM: a medida "N x N" (dono do produto, 13/11/2026) ───────────────────────────────
/**
 * > "linha com medida N x N é linha de item, e linha de item sem abertura afirmada traz a lista inteira. [...] não deixe virar 'qualquer linha
 * > com dois números'."
 *
 * O número só é medida se a UNIDADE se lê pela grandeza e o resultado cai na faixa que a conversa já aceita para uma medida (`MEDIDA_MINIMA_MM`
 * a `MEDIDA_MAXIMA_MM`, de `pre-definicao.ts`): abaixo de 10, metros ("1,50" = 1500, "2" = 2000); de 10 a 99, centímetros ("60" = 600,
 * "60,5" = 605); de 100 em diante, milímetros ("2000"). Os dois lados têm de ser medida, e o "x" (ou "×") tem de estar entre eles.
 * O ERRO QUE SOBRA vai para o lado seguro: uma linha que não é de item e passa por medida ("2 x 3 unidades") só faz a lista ir inteira —
 * nunca corta candidata. Medida em metros por extenso ("1 metro e meio") não é lida: a linha fica como antes.
 */
const PAR_DE_MEDIDAS = /(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m)?\s*[x×]\s*(\d+(?:[.,]\d+)?)/gi
export function emMilimetros(numero: string): number | null {
    const v = Number(numero.replace(',', '.'))
    if (!Number.isFinite(v) || v <= 0) return null
    const mm = v < 10 ? Math.round(v * 1000) : v >= 100 ? Math.round(v) : Math.round(v * 10)
    return mm >= MEDIDA_MINIMA_MM && mm <= MEDIDA_MAXIMA_MM ? mm : null
}
export function medidasDaLinha(linha: string): Medidas[] {
    const achadas: Medidas[] = []
    for (const m of linha.matchAll(PAR_DE_MEDIDAS)) {
        const largura = emMilimetros(m[1])
        const altura = emMilimetros(m[2])
        if (largura !== null && altura !== null) achadas.push({ largura_mm: largura, altura_mm: altura })
    }
    return achadas
}
/** A linha é a desta esquadria: alguma medida dela é a largura E a altura que a esquadria tem (as duas lidas; nunca uma só). */
export const linhaDaEsquadria = (t: Pick<TrechoDoAcumulado, 'medidas'>, m: Medidas): boolean =>
    m.largura_mm !== null && m.altura_mm !== null && (t.medidas ?? []).some((x) => (x.largura_mm === m.largura_mm && x.altura_mm === m.altura_mm)
        // A FICHA EM CENTÍMETROS (dono do produto, 16/12/2026, o caso Anderson): a linha "150 x 135" da ficha é o item de 1.500 x 1.350 mm. Lido
        // pela grandeza, 150 é milímetro, e a linha não se ligava a item nenhum — cada item via a ficha inteira, porta e janela juntas, e caía na
        // pergunta genérica. Os dois lados ×10 também ligam
        || (x.largura_mm !== null && x.altura_mm !== null && x.largura_mm * 10 === m.largura_mm && x.altura_mm * 10 === m.altura_mm))

/** As palavras de um tipo do motor que contam: 3 letras ou mais, sem acento e sem caixa ("Giro / Abrir" → giro, abrir; "Maxim-ar" → maxim). */
/**
 * A ABERTURA NÃO É TIPO (dono do produto, 15/12/2026, o caso Anderson Mateus Fuhr): o motor da VEZA escreve a abertura na coluna do tipo
 * ("Porta", "Porta de correr", "Janela de correr"). Lida como palavra de tipo, "porta de correr" dizia três tipos, e toda porta caía na pergunta
 * "foram ditas duas aberturas". Porta e janela são a ABERTURA (`palavrasDeAbertura`); do tipo contam só as outras palavras.
 */
const ABERTURA_NO_TIPO: ReadonlySet<string> = new Set(['porta', 'portas', 'janela', 'janelas'])
export const palavrasDoTipo = (tipo: string): string[] => semAcento(tipo).split(/[^a-z]+/).filter((p) => p.length >= 3 && !ABERTURA_NO_TIPO.has(p))
/** O tipo do motor que só diz a abertura ("Porta"): não afirma como abre, e nenhum tipo dito o exclui. */
export const tipoSoAbertura = (tipo: string): boolean => palavrasDoTipo(tipo).length === 0

/**
 * Os tipos do motor que o texto diz: alguma palavra do tipo começa uma palavra do texto. A palavra que termina em "o" vale também no
 * feminino — "janela FIXA" diz o tipo Fixo (defeito anterior ao #263, corrigido em 11/11/2026: "fixo" não começa "fixa").
 */
export function tiposDitos(texto: string, tipos: readonly string[]): Set<string> {
    const t = semAcento(texto)
    const ditos = new Set<string>()
    const comGenero = (p: string) => (p.endsWith('o') ? `${p.slice(0, -1)}[oa]` : p)
    for (const tipo of tipos) {
        const palavras = palavrasDoTipo(tipo)
        const ditas = palavras.filter((p) => new RegExp(`\\b${comGenero(p)}`).test(t))
        // O LAMBRI É FECHAMENTO, NÃO TIPO (dono do produto, 21/12/2026, o item 11 do levantamento 43: "lambri sem travessa" virava o tipo
        // "Revestimento lambri" e a porta de giro com lambri não achava candidata): o tipo só é dito pelo lambri quando a outra palavra dele também é
        if (ditas.length > 0 && !(ditas.every((p) => /^lambris?$/.test(p)) && ditas.length < palavras.length)) ditos.add(tipo)
    }
    return ditos
}

/**
 * Os trechos do acumulado: uma linha de uma mensagem do vendedor que diz a abertura (uma só das palavras), um tipo do motor, ou uma medida
 * (a LINHA DE ITEM, 13/11/2026). A linha passa antes pelo vocabulário da obra ("persiana"). A linha de item que não afirma abertura nem tipo
 * serve a toda candidata — e a lista vai inteira: sem abertura afirmada, nenhuma abertura é excluída.
 */
export function trechosDoAcumulado(textos: readonly string[], tipos: readonly string[]): TrechoDoAcumulado[] {
    const trechos: TrechoDoAcumulado[] = []
    for (const texto of textos) {
        for (const bloco of blocosDaFicha(texto)) {
            for (const crua of bloco.linhas) {
                // A PALAVRA ANTES DA MEDIDA (dono do produto, 20/11/2026: "se ele escreve PORTA antes da medida, é porta-janela. A palavra vem antes
                // da medida e é o único sinal que conta"): a linha que diz porta E janela e traz medidas vira um trecho por medida, cada um com a
                // palavra que vem antes dela ("porta 2500 x 2200; e outra janela 800 x 600" são uma porta e uma janela, nunca "é janela ou porta?")
                const porMedida = trechosPelaPalavraAntesDaMedida(crua, tipos)
                if (porMedida) { trechos.push(...porMedida); continue }
                const linha = vocabularioDaObra(crua, tipos)
                const dita = aberturaDita(linha)
                const ditos = tiposDitos(linha, tipos)
                // a medida da linha como o vendedor a escreveu (o acréscimo do vocabulário não traz número)
                const medidas = medidasDaLinha(crua)
                if (dita === null && ditos.size === 0 && medidas.length === 0) continue
                // a FICHA (18/11/2026): a linha de abertura ou tipo ganha a medida rotulada do bloco dela, e o bloco inteiro
                const daFicha = bloco.medida !== null && !medidas.some((x) => x.largura_mm === bloco.medida?.largura_mm && x.altura_mm === bloco.medida?.altura_mm)
                const todas = daFicha ? [...medidas, bloco.medida as Medidas] : medidas
                // A PALAVRA DECIDE (20/11/2026): a linha que não diz porta nem janela é JANELA — com uma medida, com duas, sem nenhuma; a altura não
                // decide. A linha que diz as duas (fora de "porta janela") fica sem abertura, como antes
                const abertura = dita ?? (palavrasDeAbertura(linha).size === 0 ? ABERTURA_SEM_PALAVRA : null)
                const citado = todas.length === 0 ? itemCitado(crua) : null
                // presumida: nenhuma palavra de abertura na linha crua, e o tipo dito não afirma janela (o maxim-ar é sempre janela)
                const presumida = palavrasDeAbertura(crua).size === 0 && ![...ditos].some((t) => palavrasDoTipo(t).includes('maxim'))
                trechos.push({ abertura, tipos: ditos, texto: linha, medidas: todas, ...(bloco.medida !== null ? { bloco: bloco.texto } : {}), ...(citado !== null ? { item: citado } : {}),
                    ...(presumida ? { aberturaPresumida: true } : {}) })
            }
        }
    }
    return trechos
}

/** A última palavra de abertura no texto: "porta janela"/"porta-janela" e "porta" são porta; "janela" é janela; nenhuma, null. */
function ultimaAbertura(texto: string): Abertura | null {
    let ultima: Abertura | null = null
    for (const m of semAcento(texto).matchAll(/\bporta[\s-]+janelas?\b|\bportas?\b|\bjanelas?\b/g)) ultima = m[0].startsWith('porta') ? 'porta' : 'janela'
    return ultima
}
/** A linha com as DUAS palavras e com medida: um trecho por medida, com a palavra que vem antes dela. Null quando a regra não se aplica. */
function trechosPelaPalavraAntesDaMedida(crua: string, tipos: readonly string[]): TrechoDoAcumulado[] | null {
    if (palavrasDeAbertura(crua).size < 2) return null
    const pares = [...crua.matchAll(PAR_DE_MEDIDAS)]
    if (pares.length === 0) return null
    let inicio = 0
    return pares.map((m) => {
        const fim = (m.index ?? 0) + m[0].length
        const trecho = crua.slice(inicio, fim)
        // CADA ITEM DA LISTA É LIDO SOZINHO (dono do produto, 02/12/2026, pedido 0100): a palavra que vale é a DESTE trecho — a "porta" do item
        // anterior não passa para o seguinte ("..., porta de giro 900 x 2100, maxim-ar 600 x 400": o maxim-ar é janela). O maxim-ar nunca é porta.
        const antes = crua.slice(inicio, m.index ?? 0)
        inicio = fim
        const medidas = medidasDaLinha(m[0])
        const ditos = tiposDitos(trecho, tipos)
        const ehMaximAr = [...ditos].some((t) => palavrasDoTipo(t).includes('maxim'))
        return { abertura: ehMaximAr ? 'janela' as const : ultimaAbertura(antes) ?? ABERTURA_SEM_PALAVRA, tipos: ditos, texto: trecho, medidas }
    })
}

export type ListaFiltrada<C> = {
    candidatos: C[]
    /** Quantos trechos do acumulado filtraram. 0 = a lista foi inteira. */
    trechos: number
    /** Quantos trechos ficaram sem tipologia nenhuma e trouxeram a lista inteira (a rede de segurança). */
    semCandidata: number
    /** O que o acumulado já diz (05/11/2026): alguma abertura (janela/porta) e algum tipo do motor — a pergunta da tipologia não repete isso. */
    jaDito: { abertura: boolean; tipo: boolean }
    /** Os trechos, para quem decide a tipologia padrão por esquadria. */
    lidos: TrechoDoAcumulado[]
}

/** A tipologia serve ao trecho: compatível com a abertura dita, e do tipo dito (a sem tipo no arquivo passa). */
export const serveAoTrecho = <C extends { descricao: string | null; tipo: string | null }>(c: C, t: TrechoDoAcumulado): boolean =>
    aberturaCompativel(c.descricao, t.abertura) && (t.tipos.size === 0 || c.tipo === null || tipoSoAbertura(c.tipo) || t.tipos.has(c.tipo)) && qualificadoresServem(c.descricao, t.texto)

/**
 * OS QUALIFICADORES DECIDEM (dono do produto, 03/12/2026, 0121; `docs/regras-do-agente/REGRA_Codigo_da_Tipologia_Informado_Prevalece.md`): na escolha pela
 * descrição, o que o vendedor disse da esquadria — TELA ("2 vidros + 1 tela"), LAMBRI/RIPADO, TRILHO EMBUTIDO, DESIGN, PEITORIL, BANDEIRA, FECHAMENTO CENTRAL —
 * tem de estar na descrição da tipologia. "3 folhas móveis (2 vidros + 1 tela)" é a tipologia com tela, nunca a de 3 vidros. Com tela dita, a persiana decide: sem persiana dita a
 * "COM PERSIANA" não serve, e com persiana dita só serve a que a tem. Descrição ausente não exclui (nada se sabe dela); o qualificador que o vendedor não disse não exclui ninguém.
 */
const QUALIFICADORES: ReadonlyArray<{ dito: RegExp; naDescricao: RegExp; negado?: RegExp }> = [
    { dito: /\btelas?\b/, negado: /\bsem\s+telas?\b/, naDescricao: /\bTELAS?\b/ },
    { dito: /\blambris?\b|\bripad[oa]s?\b/, naDescricao: /\bLAMBRI\b|\bRIPAD[OA]\b/ },
    { dito: /\btrilho\s+(?:de\s+)?(?:pvc\s+)?embutid[oa]\b/, naDescricao: /\bTRILHO\s+(?:PVC\s+)?EMBUTIDO\b/ },
    { dito: /\bdesign\b/, naDescricao: /\bDESIGN\b/ },
    { dito: /\bpeitoril\b/, naDescricao: /\bPEITORIL\b/ },
    { dito: /\bbandeiras?\b/, naDescricao: /\bBANDEIRA\b/ },
    { dito: /\bfechamento\s+central\b/, naDescricao: /\bFECHAMENTO\s+CENTRAL\b/ },
]
export function qualificadoresServem(descricao: string | null, texto: string): boolean {
    if (descricao === null) return true
    const t = semAcento(texto)
    const d = semAcento(descricao).toUpperCase()
    for (const q of QUALIFICADORES) if (q.dito.test(t) && !(q.negado?.test(t)) && !q.naDescricao.test(d)) return false
    const diz = /\b(\d{1,2})\s*vidros?\s*\+\s*(\d{1,2})\s*telas?\b/.exec(t)
    if (diz) {
        const [vidros, telas] = [Number(diz[1]), Number(diz[2])]
        const m = /\b0*(\d{1,2})\s*VIDROS?\s*-\s*0*(\d{1,2})\s*TELAS?\b/.exec(d)
        if (!m || Number(m[1]) !== vidros || Number(m[2]) !== telas) return false
    }
    if (/\btelas?\b/.test(t) && !/\bsem\s+telas?\b/.test(t)) {
        const persiana = /\bpersianas?\b/.test(t) && !/\bsem\s+persianas?\b/.test(t)
        if (!persiana && /\bCOM PERSIANA\b/.test(d)) return false
        if (persiana && !/\bPERSIANA\b/.test(d)) return false
    }
    return true
}

/** A lista do prompt pelo acumulado: a união do que serve a cada trecho; o trecho sem candidata traz a lista inteira; sem trecho, inteira. */
export function filtrarPeloAcumulado<C extends { descricao: string | null; tipo: string | null }>(candidatos: readonly C[], textos: readonly string[]): ListaFiltrada<C> {
    const tipos = [...new Set(candidatos.map((c) => c.tipo).filter((t): t is string => typeof t === 'string' && t.trim() !== ''))]
    const trechos = trechosDoAcumulado(textos, tipos)
    const jaDito = { abertura: trechos.some((t) => t.abertura !== null), tipo: trechos.some((t) => t.tipos.size > 0) }
    // a linha de item que não afirma nada não é filtro: ela só traz a lista inteira (abaixo, pela candidata que serve a tudo)
    if (trechos.length === 0) return { candidatos: [...candidatos], trechos: 0, semCandidata: 0, jaDito, lidos: trechos }
    const ficam = new Set<C>()
    let semCandidata = 0
    for (const t of trechos) {
        const servem = candidatos.filter((c) => serveAoTrecho(c, t))
        if (servem.length === 0) { semCandidata += 1; for (const c of candidatos) ficam.add(c); continue }
        for (const c of servem) ficam.add(c)
    }
    return { candidatos: candidatos.filter((c) => ficam.has(c)), trechos: trechos.length, semCandidata, jaDito, lidos: trechos }
}

// ── A ALTURA É SEMPRE A SEGUNDA MEDIDA (dono do produto, 19/11/2026) ─────────────────────────────
/**
 * "Em '1,50 x 1,20' a largura é 1,50 e a altura é 1,20. Vale em texto, foto e áudio." O modelo é instruído; o código confere: a esquadria
 * proposta com as medidas TROCADAS em relação a uma linha do vendedor ("1,50 x 1,20" lida como largura 1200 e altura 1500) volta à ordem
 * escrita — só quando nenhuma linha traz o par na ordem proposta (aí a ordem proposta também foi escrita, e fica).
 */
export function medidasNaOrdemEscrita(m: Medidas, textos: readonly string[]): Medidas {
    if (m.largura_mm === null || m.altura_mm === null || m.largura_mm === m.altura_mm) return m
    const escritas = textos.flatMap((t) => t.split('\n').flatMap((l) => medidasDaLinha(l)))
    const naOrdem = escritas.some((x) => x.largura_mm === m.largura_mm && x.altura_mm === m.altura_mm)
    const trocada = escritas.some((x) => x.largura_mm === m.altura_mm && x.altura_mm === m.largura_mm)
    return trocada && !naOrdem ? { largura_mm: m.altura_mm, altura_mm: m.largura_mm } : m
}
