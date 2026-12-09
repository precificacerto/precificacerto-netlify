import { opcoesDaVariavel } from '@/lib/atendimentos-ia/avaliador-de-formulas'

/**
 * A LINHA "OBS:" de cada item (pedido 0124, dono do produto): SÓ as escolhas individuais que mudam de um item para outro — nunca o padrão
 * (fecho, cremona, roldana, interlock, maçaneta padrão, instalação, arremate). Todo "lado" é olhando de DENTRO para FORA, e o texto diz
 * "(vista interna)". A fonte é a escolha gravada no item, lida pelo dicionário da tipologia (a opção por extenso). Sem nada, "—".
 */
export const OBS_VAZIA = '—'
/** As variáveis que a linha OBS já diz (persiana, tela, abertura): fora das definições. */
export const VARIAVEIS_DA_OBS: readonly string[] = ['AE', 'LA', 'LR', 'MD', 'LF', 'LT']
export const VISTA_INTERNA = '(vista interna)'

type VariavelDoDicionario = { variavel: string; descricao?: string | null; opcoes?: string | null; padrao?: string | null }
type Escolhas = Readonly<Record<string, number | null>>

const forma = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

/** O rótulo da opção escolhida (o valor da escolha, ou nenhum). */
function rotuloEscolhido(variaveis: readonly VariavelDoDicionario[], codigo: string, valor: number | null | undefined): string | null {
    if (typeof valor !== 'number') return null
    const v = variaveis.find((x) => x.variavel === codigo)
    return v ? opcoesDaVariavel(v.opcoes ?? null)?.find((o) => o.valor === valor)?.rotulo ?? null : null
}

/**
 * O lado da opção, olhando de DENTRO: "VISTO DE DENTRO: LADO ESQUERDO" → esquerda; "VISTA EXTERNA: À ESQUERDA" → direita (a vista de fora é o espelho);
 * "LADO ESQUERDO" sem vista → esquerda (a regra do dono do produto: todo lado é visto de dentro). "A DEFINIR" ou sem lado → 'a_definir'.
 */
export function ladoVistoDeDentro(rotulo: string): 'esquerda' | 'direita' | 'a_definir' {
    const t = forma(rotulo)
    const lado = /\bESQUERD/.test(t) ? 'esquerda' : /\bDIREIT/.test(t) ? 'direita' : null
    if (!lado || /A DEFINIR/.test(t)) return 'a_definir'
    const deFora = /VISTA EXTERNA|VISTO DE FORA|VISTA DE FORA|\bEXTERNA?:/.test(t)
    return deFora ? (lado === 'esquerda' ? 'direita' : 'esquerda') : lado
}

const emDois = (lado: 'esquerda' | 'direita') => `à ${lado}`

/** As frases das escolhas individuais do item, na ordem: abertura, persiana, tela, kit da pivotante. */
export function frasesDasVariaveis(escolhas: Escolhas | null, variaveis: readonly VariavelDoDicionario[] | null): string[] {
    if (!variaveis) return []
    const e = escolhas ?? {}
    const tem = (c: string) => variaveis.some((v) => v.variavel === c)
    const frases: string[] = []

    // lado de abertura (giro, pivotante, oscilo-batente): a variável LF, "lado da fechadura" = lado em que a folha abre
    if (tem('LF')) {
        const r = rotuloEscolhido(variaveis, 'LF', e.LF)
        if (r !== null) {
            const lado = ladoVistoDeDentro(r)
            frases.push(lado === 'a_definir' ? 'a definir: lado de abertura' : `abre ${emDois(lado)} ${VISTA_INTERNA}`)
        }
    }

    // persiana: manual (recolhedor/fita) ou motorizada (motor), pelo ACIONAMENTO escolhido
    if (tem('AE')) {
        const ae = variaveis.find((v) => v.variavel === 'AE')
        const valorAe = typeof e.AE === 'number' ? e.AE : Number(ae?.padrao)
        const rAe = rotuloEscolhido(variaveis, 'AE', Number.isFinite(valorAe) ? valorAe : undefined)
        if (rAe !== null) {
            const motor = /^MOTOR/.test(forma(rAe))
            const rLa = rotuloEscolhido(variaveis, 'LA', typeof e.LA === 'number' ? e.LA : Number(variaveis.find((v) => v.variavel === 'LA')?.padrao))
            const ambosOsLados = rLa !== null && /AMBOS/.test(forma(rLa))
            const rLr = rotuloEscolhido(variaveis, 'LR', e.LR)
            const lado = rLr === null ? null : ladoVistoDeDentro(rLr)
            const quem = motor ? 'motor' : 'recolhedor'
            let t = motor ? 'persiana motorizada' : 'persiana manual'
            // 0125: a largura decide — com divisão, dois recolhedores (um de cada lado) ou o acionamento dos dois lados; sem ela, 1 recolhedor/motor e o lado
            const sobrepor = /SOBREPOR/.test(forma(rAe))
            if (ambosOsLados) t += motor ? ', acionamento dos dois lados' : `, divisão ao centro, 2 recolhedores ${sobrepor ? 'de sobrepor' : 'embutidos'}`
            else if (lado && lado !== 'a_definir') t += `, ${quem} ${emDois(lado)} ${VISTA_INTERNA}`
            else if (tem('LR') || motor) t += `, a definir: lado do ${quem}`
            frases.push(t)
        }
    }

    // tela: o lado, olhando de dentro
    if (tem('LT')) {
        const r = rotuloEscolhido(variaveis, 'LT', e.LT)
        if (r !== null) {
            const lado = ladoVistoDeDentro(r)
            frases.push(lado === 'a_definir' ? 'a definir: lado da tela' : `tela ${emDois(lado)} ${VISTA_INTERNA}`)
        }
    }
    // o fechamento da PIVOTANTE (09/12/2026): o puxador é variável do item — rolete + puxador (tamanho e acabamento), ou fechadura com maçaneta
    if (tem('FPP') || tem('TPX') || tem('APX')) {
        const fechadura = rotuloEscolhido(variaveis, 'FPP', e.FPP)
        if (fechadura !== null && /FECHADURA|MA[CÇ]ANETA/.test(forma(fechadura))) frases.push('fechadura com maçaneta')
        else {
            const minusculo = (r: string | null) => (r === null ? null : r.toLocaleLowerCase('pt-BR').replace(/^puxador\s+/, '').replace(/(\d)\s*mm\b/g, '$1 mm').trim())
            const tamanho = tem('TPX') ? minusculo(rotuloEscolhido(variaveis, 'TPX', e.TPX)) : null
            const acabamento = tem('APX') ? minusculo(rotuloEscolhido(variaveis, 'APX', e.APX)) : null
            frases.push(['puxador', tamanho, acabamento].filter((x) => x).join(' ') + ' com rolete')
            if (tem('TPX') && tamanho === null) frases.push('a definir: tamanho do puxador')
            if (tem('APX') && acabamento === null) frases.push('a definir: acabamento do puxador')
        }
    }
    return frases
}

/** O trecho do texto livre do item que é do kit da pivotante (a pergunta do agente) ou uma dúvida "a definir: …". O resto da observação (nome do ambiente etc.) não entra. */
const TRECHO_DA_OBS = /fechadura|puxador|rolete|ma[cç]aneta|a definir/i
export function trechosDaObsLivre(obsLivre: string | null | undefined): string[] {
    return (obsLivre ?? '').split(/\s*[;\n|]+\s*/).map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t !== '' && TRECHO_DA_OBS.test(t))
}

/**
 * Pivotante sem o puxador dito: a dúvida fica no item, nunca um padrão. O puxador é VARIÁVEL do item da pivotante (dono do produto, 09/12/2026):
 * rolete + puxador vêm com a porta, e o que se define é o tamanho e o acabamento do puxador — ou a fechadura com maçaneta, raramente.
 */
export const KIT_A_DEFINIR = 'a definir: puxador (tamanho e acabamento)'

/** A ordem dos assuntos na linha: persiana, tela, pivotante (kit), abertura, dúvida, e o resto. */
function posto(t: string): number {
    if (/^persiana/i.test(t)) return 0
    if (/^tela/i.test(t)) return 1
    if (/^abre/i.test(t)) return 3
    if (/^a definir/i.test(t)) return 4
    if (/fechadura|puxador|rolete|ma[cç]aneta/i.test(t)) return 2
    return 5
}

/**
 * O texto da linha OBS, UMA função para todos os documentos (0126): um trecho por assunto, cada um UMA vez, separados por " · ", sem rótulo de variável;
 * "(vista interna)" uma vez só, no fim, quando algum trecho fala de lado; "—" quando não há nada. `pivotante` sem o kit dito ganha a dúvida "a definir".
 */
export function textoDaObs(frases: readonly string[], obsLivre: string | null | undefined, pivotante = false): string {
    const trechos = trechosDaObsLivre(obsLivre)
    const kit = pivotante && ![...frases, ...trechos].some((t) => /fechadura|puxador/i.test(t)) ? [KIT_A_DEFINIR] : []
    const todos = [...frases, ...trechos, ...kit]
    const comLado = todos.some((t) => t.includes(VISTA_INTERNA))
    const limpos = todos.map((t) => t.replace(` ${VISTA_INTERNA}`, '').trim()).filter((t) => t !== '')
    const unicos = [...new Set(limpos)].map((t, k) => ({ t, k })).sort((a, b) => posto(a.t) - posto(b.t) || a.k - b.k).map((x) => x.t)
    return unicos.length ? `${unicos.join(' · ')}${comLado ? ` ${VISTA_INTERNA}` : ''}` : OBS_VAZIA
}
