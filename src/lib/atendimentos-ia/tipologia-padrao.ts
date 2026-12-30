/**
 * A TIPOLOGIA PADRÃO NO CÓDIGO, NÃO NO MODELO — ATRIBUTO POR ATRIBUTO (dono do produto, 11/11/2026, fechando a classe do apanhado):
 *
 * > "O vendedor nunca vai vir explicar que é 2 caixilhos ou 2 folhas. Quando a gente traz a descrição do que é, subentende-se 1 módulo ou 2
 * > folhas [...]. Ao contrário, quando tem uma variável a mais, como bandeira, como peitoril, como mais módulos ou divisões, será informado.
 * > Então, ao natural, permanece o padrão."  SILÊNCIO NÃO É DÚVIDA: É A FORMA NATURAL.
 *
 * O DEFEITO QUE ISTO CORRIGE: até aqui o padrão era TUDO OU NADA — bastava o vendedor dizer "persiana" (ou qualquer palavra fora do padrão) e
 * folhas, módulos e o resto perdiam o natural e voltavam a ser pergunta. Agora CADA ATRIBUTO tem o seu natural e só o perde quando ELE é dito:
 * dizer persiana responde PERSIANA, e só ela.
 *
 * A REGRA, por esquadria sem tipologia depois da proposta do modelo:
 *   - a ABERTURA (porta/janela) é a palavra do vendedor para a esquadria; sem ela não há padrão (é outro produto);
 *   - o TIPO é SEMPRE dito (dono do produto: "o tipo não se adivinha"): o tipo do motor que o trecho diz (`tiposDitos`). A porta sem tipo é
 *     de correr (o padrão da porta, 05/11/2026), e a janela sem tipo também (20/11/2026). Dois tipos ditos, ou um tipo que o motor não tem
 *     (basculante, guilhotina, camarão…), também não;
 *   - os ATRIBUTOS de cada candidata saem da DESCRIÇÃO do motor (`atributosDaDescricao`); os ditos, do trecho (`atributosDitos`), pelas
 *     mesmas palavras. A candidata vale quando, atributo por atributo, bate com o dito — e, no que não foi dito, com o NATURAL:
 *       · os EXTRAS (persiana, bandeira, peitoril, veneziana, trilho embutido ou de alumínio, tela, fechamento central, lambri, pinázio…):
 *         o natural é NÃO TER — sem bandeira, sem peitoril, sem persiana, salvo se dito. A candidata tem exatamente os extras ditos;
 *       · a QUANTIDADE, numa REGRA GERAL (dono do produto, 11/11/2026: "Porta, janela de correr, padrão é 2 [...]. Quando for maxim-ar,
 *         porta de giro, oscilo-batente, janela fixa, é tudo um módulo padrão. Quando tiver 2 módulos, aí vai ser dito"):
 *           CORRER (janela ou porta) = 2 folhas / 2 caixilhos; TODO O RESTO = 1 (uma folha, um módulo); mais de um só quando dito
 *         (`naturalDaQuantidade`). Escrita por tipo NENHUM além do correr, para o tipo novo do motor não pedir regra nova;
 *       · os MÓDULOS ditos fora do correr, em número diferente de 1: não há padrão (`MODULOS_DITOS`; o modelo decide);
 *   - o que o vendedor DIZ e não tem como entrar na tipologia (o motor da persiana, o número de panos — são variáveis do motor que a conversa
 *     não captura) tira o padrão daquela esquadria (`DITO_SEM_REPRESENTACAO`): nunca dito em silêncio. EXCEÇÃO (13/11/2026): o dito que
 *     CONFERE com a natureza fixa da tipologia escolhida ("1 pano" na persiana sem QP) é absorvido e escrito; o que a CONTRADIZ é pergunta
 *     (`docs/regras/dito-que-confere-com-a-tipologia.md`);
 *   - sobrando UMA, ela vale, se a medida dita couber nos limites dela (`cabeNosLimites`; fora deles, nunca "a mais próxima");
 *   - sobrando duas ou mais que só diferem pela LINHA DE PRODUTO, o motivo é `LINHA`. Até 30/12/2026 era falta nomeada ("a linha padrão é da base
 *     de conhecimento", 11/11/2026); desde então a conversa ASSUME a da MENOR linha do organograma e diz qual (`compararPelaLinhaMenor`,
 *     `tipologiaAssumida`; dono do produto, 30/12/2026: "O agente começa sempre da linha MENOR para a MAIOR, e caso seja outra linha, vai ser
 *     informado") — nenhuma linha padrão é cadastrada. Medido no motor 022fc55e (11/11/2026): só a maxim-ar tem candidata em
 *     duas linhas (DP-01 DESIGN e DP-128 EUROPA 60), e a DP-128 traz "PERFIL MODULAÇÃO" — um extra a mais —, então a DP-01 sai sozinha.
 *
 *   - a FAMÍLIA DITA na linha do item (30/12/2026, o quadro de esquadrias P2/P3/J1/J2): "porta interna" ou "madeira" deixa só as portas
 *     internas; "alumínio" e "PVC", a família do material (`familiasDitas`). O fixo junto do maxim-ar é a bandeira FIXA (`tipoDaBandeira`); um
 *     módulo é o natural (`modulosHorizontaisDaDescricao`); entre linhas do organograma diferentes, só as que comportam a medida;
 *   - "REMOVA O BLOQUEIO, MANTENHA O QUE JÁ DEU CERTO" (dono do produto, 30/12/2026): o `SEM_NATURAL` que sobra depois de tudo não trava mais a
 *     conversa — ela assume a principal (`tipologiaAssumida`) e diz qual, pelo código da ficha (`fraseDaTipologiaAssumida`). A pergunta que a
 *     etapa 1 nomeia em palavras de obra (o tamanho do lambri, simples ou dupla) continua; a linha, a série, a modulação e o limite também.
 *
 * A família e o motor seguem o caminho de sempre (`resolverFamilias`); a validação da tipologia proposta pelo modelo não muda.
 */
import type { CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'
import type { ItemDoLevantamento } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { ABERTURA_SEM_PALAVRA, aberturaDaDescricao, cabeNosLimites, filtrarPeloAcumulado, linhaDaEsquadria, medidasDaLinha, tipoSoAbertura, tiposDitos, type Abertura, type TrechoDoAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { compararNaSecao, posicaoDaLinha, principalDoGrupo } from '@/lib/atendimentos-ia/ordem-das-tipologias'
import { nomesDasCandidatas } from '@/lib/atendimentos-ia/descricao-para-o-vendedor'

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// ── OS ATRIBUTOS ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * OS EXTRAS: o que a esquadria tem A MAIS. O natural de todos é NÃO TER. Cada um é reconhecido pela mesma palavra na descrição do motor e no
 * que o vendedor disse (sem acento, sem caixa). A lista é o vocabulário das 164 descrições do motor 022fc55e (medido em 11/11/2026).
 */
export const EXTRAS = {
    // a JANELA/PORTA INTEGRADA é a com persiana integrada (o nome da VEZA: BL65-JCI200 "JANELA INTEGRADA SIMPLES", 16/12/2026): a ficha que marca
    // "Persiana + vidros de correr" é ela, nunca a janela de correr sem persiana
    persiana: /\bpersianas?\b|\bintegrad[ao]s?\b/,
    bandeira: /\bbandeiras?\b/,
    peitoril: /\bpeitor(il|is)\b/,
    veneziana: /\b(venezianas?|vz)\b/,
    'trilho embutido': /\bembutid[oa]s?\b/,
    'trilho de alumínio': /\btrilhos?\s+(de\s+)?alumini\w*/,
    'fechamento central': /\bfech\w*\s+central\b/,
    tela: /\btelas?\b/,
    lambri: /\bla(?:m)?bris?\b/,
    pinázio: /\bpinazios?\b/,
    'veneziana japonesa': /\bjaponesa\b/,
    'veneziana ventilada': /\bvent(ilad[oa]s?)?\b/,
    'veneziana cega': /\bcegas?\b/,
    'meio a meio (inferior e superior)': /\binferior\b.*\bsuperior\b/,
    'modulação de travessa': /\btravessas?\b/,
    'perfil de modulação': /\bperfil\s+(de\s+)?modula\w*/,
    coluna: /\bcolunas?\b/,
    'alturas iguais': /\balt\w*\s+iguais\b/,
    'oscilo-batente e giro': /\boscilo\w*\s*(batente)?\s*(\+|e)\s*giro\b/,
} as const
export type Extra = keyof typeof EXTRAS

/**
 * O que o vendedor pode DIZER e não tem como entrar na tipologia: são variáveis do motor que a conversa não captura (o acionamento da persiana
 * — AE, com motor —, a quantidade de panos — QP). Dito, a esquadria não ganha padrão: nunca em silêncio.
 */
export const DITO_SEM_REPRESENTACAO = /\b(motor\w*|motoriza\w*|automatiza\w*|controle remoto|botoeira|panos?)\b/

/**
 * O DITO QUE CONFERE COM A NATUREZA DA TIPOLOGIA (dono do produto, 13/11/2026; `docs/regras/dito-que-confere-com-a-tipologia.md`):
 *
 * > "dito que o motor não representa, mas que CONFERE com a natureza fixa da tipologia, é absorvido e ESCRITO na linha CONSIDERADO — não em
 * > silêncio, e não vira pergunta. Dito que CONTRADIZ a natureza fixa (ex.: '3 panos' numa DP-07, que não tem QP) continua sendo pergunta.
 * > Dito que o motor não representa e sobre o qual a tipologia nada afirma segue na regra atual, DITO_SEM_REPRESENTACAO."
 *
 * Os PANOS: a variável `QP` ("QUANTIDADE DE PANOS DE PERSIANA") só existe nas tipologias cuja persiana varia, e só oferece 2 ou 3 (medido no
 * motor 022fc55e em 13/11/2026: 12 tipologias). A tipologia COM persiana e SEM `QP` tem a persiana de UM pano, por construção. Então:
 *   - "1 pano" nela CONFERE: absorvido, e o CONSIDERADO diz "com persiana (1 pano)";
 *   - outro número nela CONTRADIZ: pergunta (`CONTRADIZ_A_TIPOLOGIA`);
 *   - na tipologia com `QP` (a conversa não captura a variável), na sem persiana, ou sem as variáveis lidas: a regra de antes.
 * "pano" sem número não diz quantos: a regra de antes.
 */
export const VARIAVEL_DOS_PANOS = 'QP'
// o número não pode ser o fim de outro ("1,30 pano" não é "30 panos": a medida antes dele)
const PANOS_COM_NUMERO = /(?<![\d.,])\b(\d+|uma?|dois|duas|tres|quatro)\s+panos?\b/
const PANOS_COM_NUMERO_G = new RegExp(PANOS_COM_NUMERO.source, 'g')
/** Os panos ditos com número ("1 pano", "dois panos"), ou null. */
export function panosDitos(texto: string): number | null {
    const m = PANOS_COM_NUMERO.exec(semAcento(texto))
    return m ? numero(m[1]) : null
}
/** Os panos que a tipologia TEM por construção: 1 quando tem persiana e não tem `QP`; null quando ela não afirma (ou as variáveis não foram lidas). */
export function panosDaNatureza(c: Pick<CandidatoDeTipologia, 'descricao' | 'tipo' | 'linha'>, variaveis: readonly string[] | null): number | null {
    if (variaveis === null || variaveis.includes(VARIAVEL_DOS_PANOS)) return null
    return atributosDaDescricao(c).extras.has('persiana') ? 1 : null
}
/** Tipos que o vendedor pode dizer e que o motor não tem: sem eles no motor, a esquadria não ganha padrão (nunca "porta" vira correr). */
export const TIPO_FORA_DO_MOTOR = /\b(basculantes?|projetantes?|guilhotinas?|camar[ao]o|sanfona\w*|vai e vem)\b/
/**
 * QUALQUER palavra de tipo. Dita, e sem o tipo correspondente NO MOTOR DA EMPRESA (o motor não tem "de abrir", por exemplo), a esquadria não ganha
 * padrão — a porta só é de correr quando o vendedor não disse tipo nenhum, nunca quando disse um que o motor não tem.
 */
export const PALAVRA_DE_TIPO = /\b(correr|abrir|giro|pivotante\w*|oscilo\w*|batente|maxim\w*|fix[oa]s?)\b/

/** "bandeira fixa", "peitoril fixo", "bandeira e peitoril fixo": o fixo que qualifica a bandeira ou o peitoril, não o tipo da esquadria. */
/** O fixo dito EMBAIXO da esquadria: "fixo inferior", "fixo embaixo", "fixo abaixo", "sobreposta ao fixo" (a folha em cima do fixo). */
const FIXO_EMBAIXO = /\bfix[oa]s?\s+(inferior(es)?|embaixo|em\s+baixo|abaixo|de\s+baixo|debaixo)\b|\bsobrepost[oa]s?\s+(a[o]?|sobre\s+o)\s+fix[oa]\b|\bsobre\s+o\s+fix[oa]\b/
const FIXO_DE_ATRIBUTO = /\b(bandeiras?|peitor(il|is))(\s+e\s+(bandeiras?|peitor(il|is)))?\s+fix[oa]s?\b/g

/** O único tipo cujo natural é DOIS: o correr (janela ou porta) = 2 folhas / 2 caixilhos (dono do produto, 05/11 e 11/11/2026). */
export const TIPO_DE_DUAS_FOLHAS = 'correr'
/**
 * O NATURAL DA QUANTIDADE, pela regra geral (dono do produto, 11/11/2026): correr = 2; TODO O RESTO = 1 — uma folha (giro, abrir,
 * oscilo-batente, pivotante) ou um módulo (maxim-ar, fixo). Mais de um só quando o vendedor disser.
 */
export const naturalDaQuantidade = (tipo: string): number => (tipo === TIPO_DE_DUAS_FOLHAS ? 2 : 1)

const NUMEROS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, oito: 8 }
const numero = (t: string): number | null => (/^\d+$/.test(t) ? Number(t) : NUMEROS[t] ?? null)

/** As folhas (ou caixilhos — "o vendedor fala em caixilho para folha") ditas no trecho: o número, ou null quando não há. */
export function folhasDitas(texto: string): number | null {
    const m = /\b(\d+|uma?|duas|dois|tres|quatro|cinco|seis|oito)\s+(folhas?|caixilhos?)\b/.exec(semAcento(texto))
    return m ? numero(m[1]) : null
}
/** Os módulos ditos no trecho ("2 módulos", "dois modulos"): o número, ou null quando não há. */
export function modulosDitos(texto: string): number | null {
    const m = /\b(\d+|uma?|duas|dois|tres|quatro|cinco|seis)\s+modulos?\b/.exec(semAcento(texto))
    return m ? numero(m[1]) : null
}

/** O tipo do motor na forma curta: "Giro / Abrir" → "abrir", "Oscilo-batente" → "oscilo-batente", "Maxim-ar" → "maxim-ar". */
export function tipoCurto(tipo: string | null): string | null {
    if (tipo === null || tipo.trim() === '') return null
    const t = semAcento(tipo)
    if (/correr/.test(t)) return 'correr'
    if (/oscilo/.test(t)) return 'oscilo-batente'
    if (/pivot/.test(t)) return 'pivotante'
    if (/giro|abrir/.test(t)) return 'abrir'
    if (/maxim/.test(t)) return 'maxim-ar'
    if (/fixo/.test(t)) return 'fixo'
    // a abertura escrita no lugar do tipo ("Porta", na VEZA): não diz como abre (15/12/2026)
    if (tipoSoAbertura(t)) return null
    return t.trim()
}
/** O tipo pela DESCRIÇÃO, só quando a coluna do tipo diz apenas a abertura ("Porta" com "PORTA 02 FOLHAS DE CORRER"): um dos tipos conhecidos, ou nada. */
const TIPOS_CONHECIDOS: ReadonlySet<string> = new Set(['correr', 'oscilo-batente', 'pivotante', 'abrir', 'maxim-ar', 'fixo'])
function tipoDaColuna(tipo: string | null, descricao: string | null): string | null {
    const curto = tipoCurto(tipo)
    if (curto !== null || tipo === null || !tipoSoAbertura(tipo)) return curto
    const daDescricao = tipoCurto(descricao)
    return daDescricao !== null && TIPOS_CONHECIDOS.has(daDescricao) ? daDescricao : null
}

export type AtributosDaTipologia = {
    abertura: Abertura | null
    tipo: string | null
    folhas: number | null
    /** Os módulos que a descrição FIXA (o vertical "01 MÓDULO VERTICAL"; "V" e "N" são variáveis): null quando não fixa nenhum. */
    modulos: number | 'variavel' | null
    extras: ReadonlySet<Extra>
}

const extrasDe = (texto: string): Set<Extra> => new Set((Object.keys(EXTRAS) as Extra[]).filter((e) => EXTRAS[e].test(texto)))

/** Os atributos de uma tipologia do motor, lidos da descrição (sem a linha de produto no fim) e do tipo da Detalhe. */
export function atributosDaDescricao(c: Pick<CandidatoDeTipologia, 'descricao' | 'tipo' | 'linha'>): AtributosDaTipologia {
    const partes = (c.descricao ?? '').split('|').map((p) => p.trim())
    // o último trecho é a linha ("EUROPA 42", "DESIGN"): não é atributo
    const corpo = semAcento((partes.length > 1 ? partes.slice(0, -1) : partes).join(' | '))
    const folhas = /\b(\d+)\s+folhas?\b/.exec(corpo)
    const vertical = /(?:^|\s)(\d+|"v")\s+modulos?\s+vertica(l|is)\b/.exec(corpo)
    return {
        abertura: aberturaDaDescricao(c.descricao),
        tipo: tipoDaColuna(c.tipo, c.descricao),
        folhas: folhas ? Number(folhas[1]) : null,
        modulos: vertical ? (vertical[1] === '"v"' ? 'variavel' : Number(vertical[1])) : null,
        extras: extrasDe(corpo),
    }
}

/**
 * A PERSIANA DITA NA LINHA E A TIPOLOGIA QUE NÃO A TEM (dono do produto, 16/12/2026): "Como que o agente vai gravar a janela de correr sem persiana
 * se foi marcado como persiana, vidros de correr?". Verdadeiro quando alguma linha da esquadria diz persiana (ou integrada), sem "sem persiana",
 * e a tipologia não a tem na descrição.
 */
export function persianaContrariada(c: Pick<CandidatoDeTipologia, 'descricao' | 'tipo' | 'linha'>, linhasDaEsquadria: readonly string[]): boolean {
    const t = semAcento(linhasDaEsquadria.join(' '))
    return EXTRAS.persiana.test(t) && !/\bsem\s+persianas?\b/.test(t) && !atributosDaDescricao(c).extras.has('persiana')
}

export type AtributosDitos = {
    folhas: number | null; modulos: number | null; extras: ReadonlySet<Extra>; semRepresentacao: boolean; tipoForaDoMotor: boolean
    /** Os panos ditos COM número: não contam em `semRepresentacao` — a tipologia escolhida decide se conferem (13/11/2026). */
    panos: number | null
}
/** O que o vendedor DISSE da esquadria, pelas mesmas palavras das descrições. */
/** "sem coluna", "nenhuma coluna", "nenhum peitoril": a palavra seguinte é negada, e não conta como extra dito. */
export const EXTRA_NEGADO = /\b(?:sem|nenhum|nenhuma|nenhuns|nenhumas)\s+\S+/g

export function atributosDitos(texto: string): AtributosDitos {
    const t = semAcento(texto)
    return {
        // O EXTRA NEGADO NÃO É DITO (16/12/2026, o caso Anderson: a leitura da ficha escreveu "nenhuma coluna" e o item virou "janela com coluna")
        folhas: folhasDitas(t), modulos: modulosDitos(t), extras: extrasDe(t.replace(EXTRA_NEGADO, ' ')), tipoForaDoMotor: TIPO_FORA_DO_MOTOR.test(t),
        semRepresentacao: DITO_SEM_REPRESENTACAO.test(t.replace(PANOS_COM_NUMERO_G, ' ')), panos: panosDitos(t),
    }
}

const mesmosExtras = (a: ReadonlySet<Extra>, b: ReadonlySet<Extra>) => a.size === b.size && [...a].every((e) => b.has(e))

/**
 * A FAMÍLIA DITA NA LINHA DO ITEM (dono do produto, 30/12/2026, o quadro de esquadrias: "No arquivo enviado estava descrito que era PORTA INTERNA, e
 * nós temos essa seção de portas internas. De resto, a ficha explica qual é o material, qual é a família, qual é a medida"). A linha "P2 | PORTA
 * INTERNA MADEIRA GIRO" perguntava entre portas de giro de ALUMÍNIO; a "J1 | JANELA ALUMÍNIO E VIDRO CORRER" saía DP-02, do PVC. A categoria (porta
 * interna) vence o material; o material (alumínio, PVC) escolhe as famílias cujo nome o diz. "Madeira" é a porta interna (é a categoria das portas de
 * madeira, prontas, de revenda). "Trilho de alumínio" e "trilho de PVC" são extra da esquadria, não o material.
 * Devolve as chaves das famílias da conta que o texto diz; null quando nada é dito, quando o dito não tem família na conta (a regra de antes), ou
 * quando os materiais ditos se contradizem (alumínio e PVC na mesma linha).
 */
const CATEGORIA_DITA: ReadonlyArray<{ dito: RegExp; familia: RegExp }> = [{ dito: /\bporta\s+interna\b|\bmadeira\b/, familia: /\bporta\s+interna\b/ }]
const MATERIAL_DITO: ReadonlyArray<{ dito: RegExp; familia: RegExp }> = [
    { dito: /\balumini\w*/, familia: /\balumini\w*/ },
    { dito: /\bpvc\b/, familia: /\bpvc\b/ },
]
export function familiasDitas(texto: string, candidatos: ReadonlyArray<Pick<CandidatoDeTipologia, 'familia' | 'rotulo'>>): Set<string> | null {
    const t = semAcento(texto).replace(/\btrilhos?\s+(?:de\s+)?(?:alumini\w*|pvc)\b/g, ' ')
    const nomes = [...new Set(candidatos.map((c) => c.familia))].map((f) => ({
        familia: f, nome: semAcento(`${f} ${candidatos.find((c) => c.familia === f)?.rotulo ?? ''}`).replace(/_/g, ' '),
    }))
    const das = (lista: typeof CATEGORIA_DITA) => {
        const ditas = lista.filter((x) => x.dito.test(t)).map((x) => new Set(nomes.filter((n) => x.familia.test(n.nome)).map((n) => n.familia))).filter((s) => s.size > 0)
        return ditas.length === 1 ? ditas[0] : null
    }
    return das(CATEGORIA_DITA) ?? das(MATERIAL_DITO)
}

/**
 * O TIPO DA BANDEIRA (30/12/2026, a J2 "MAXIM-AR / FIXO"): o fixo junto de outra abertura é a bandeira FIXA (15/12/2026), e a "bandeira maxim-ar" é
 * outra esquadria. 'fixa' ou 'maxim-ar' pelo que a descrição (ou o dito) diz; null quando não diz.
 */
export function tipoDaBandeira(texto: string): 'fixa' | 'maxim-ar' | null {
    const t = semAcento(texto)
    if (/\bbandeiras?\s+(?:de\s+)?maxim/.test(t)) return 'maxim-ar'
    if (/\bbandeiras?\s+fix[oa]s?\b/.test(t)) return 'fixa'
    return null
}

/**
 * OS MÓDULOS HORIZONTAIS QUE A DESCRIÇÃO FIXA (30/12/2026): "MAXIM-AR 01 MÓDULO…" é um; "MAXIM-AR "N" MÓDULOS…" é o de vários. Fora do correr, o
 * natural é UM (dono do produto, 11/11/2026: "Quando tiver 2 módulos, aí vai ser dito"). null quando a descrição não diz, ou diz o vertical.
 */
export function modulosHorizontaisDaDescricao(descricao: string | null): 1 | 'variavel' | null {
    const t = semAcento(descricao ?? '')
    if (/"n"\s+modulos?\b(?!\s+vertica)/.test(t)) return 'variavel'
    if (/(?:^|\s)0?1\s+modulo\b(?!\s+vertica)/.test(t)) return 1
    return null
}

// ── A DECISÃO ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type MotivoSemPadrao = 'SEM_ABERTURA' | 'SEM_TRECHO' | 'JANELA_SEM_TIPO' | 'TIPOS_DITOS' | 'TIPO_FORA_DO_MOTOR' | 'DITO_SEM_REPRESENTACAO'
    | 'MODULOS_DITOS' | 'SEM_CANDIDATA' | 'LIMITES'
export type DecisaoDoPadrao =
    | { tipologia: string }
    | { motivo: MotivoSemPadrao }
    /** Duas ou mais candidatas que só diferem pela linha de produto: a linha padrão é da base de conhecimento (falta nomeada). */
    | { motivo: 'LINHA'; candidatas: string[]; linhas: string[] }
    /** Duas ou mais candidatas, na mesma linha, que diferem num atributo SEM natural: falta nomeada, com as descrições — nunca "a primeira". */
    | { motivo: 'SEM_NATURAL'; atributos: string[]; candidatas: string[]; descricoes: string[] }
    /** Com um extra dito (a bandeira), a divisão é atributo DAQUELE extra: as candidatas só diferem pela modulação, e ela se pergunta. */
    | { motivo: 'MODULACAO'; candidatas: string[]; opcoes: string[]; esquadria: string; extras: string[] }
    /** LACUNA DO MOTOR: com o que foi dito, o motor só tem a esquadria COM extras a mais (a porta de giro de 1 folha só existe com veneziana…). */
    | { motivo: 'LACUNA'; esquadria: string; extrasDitos: string[]; existentes: string[]; familia?: string | null }
    /** Duas candidatas iguais em tudo, que só diferem pelo "- LINHA X" no fim da descrição (maxim-ar Linha 30 / Suprema): a LINHA se pergunta, em linguagem de obra (0100). */
    | { motivo: 'LINHA_NA_DESCRICAO'; candidatas: string[]; nomes: string[]; sujeito: string }
    /** O dito CONTRADIZ a natureza fixa da tipologia ("3 panos" na que tem a persiana de 1 pano por construção): pergunta (13/11/2026). */
    | { motivo: 'CONTRADIZ_A_TIPOLOGIA'; tipologia: string; descricao: string; dito: string; natureza: string }
    /** A SÉRIE EM DÚVIDA (dono do produto, 16/12/2026): o tipo existe em mais de uma série da linha, cabe na medida em mais de uma, e nada no item
     * nem no pedido geral diz qual — pergunta-se ANTES do levantamento ("considero a série 40 ou 65?"). */
    | { motivo: 'SERIE'; linha: string; series: string[]; candidatas: string[] }

/**
 * A MODULAÇÃO (dono do produto, 11/11/2026, leitura do PO): o rótulo de como os módulos se dividem — travessa ou perfil de modulação. Com UM
 * módulo e sem extra, ela não decide nada: sendo a única candidata, é a escolha, qualquer que seja o rótulo. Com um extra dito (bandeira,
 * peitoril), há divisão de verdade, e ela vira atributo daquele extra.
 */
export const MODULACOES: readonly Extra[] = ['modulação de travessa', 'perfil de modulação']
const ehModulacao = (e: Extra) => MODULACOES.includes(e)
const semModulacao = (s: ReadonlySet<Extra>): Set<Extra> => new Set([...s].filter((e) => !ehModulacao(e)))
const ROTULO_DA_MODULACAO: Readonly<Record<string, string>> = { 'modulação de travessa': 'travessa', 'perfil de modulação': 'perfil de modulação' }
const TIPO_NA_FRASE: Readonly<Record<string, string>> = { correr: 'de correr', abrir: 'de giro', 'oscilo-batente': 'oscilo-batente', pivotante: 'pivotante', 'maxim-ar': 'maxim-ar', fixo: 'fixa' }

/**
 * O RASTRO DOS ATRIBUTOS (dono do produto, 12/11/2026): "cada atributo que entrou por PADRÃO vai nomeado no rastro, com o valor e a origem
 * (dito na conversa, padrão da tipologia, ou base de conhecimento). [...] Dedução a partir da mensagem não serve como resposta." A folha mostra o
 * CONSIDERADO ao vendedor; o rastro mostra a nós o mesmo, com a origem de cada atributo.
 *   - `dito`: o vendedor disse (o trecho da esquadria);
 *   - `padrao_da_tipologia`: o natural da regra do padrão (o correr da porta sem tipo, a quantidade natural, o extra que a esquadria não tem);
 *   - `base_de_conhecimento`: a cor predominante, o vidro da instrução da categoria VIDRO;
 *   - `padrao_do_apanhado`: a quantidade de unidades não dita (= 1, regra de 03/11/2026) — um padrão da COLETA, não de uma tipologia (dono do
 *     produto, 12/11/2026: "a quantidade 1 é justamente o que ele NÃO falou");
 *   - `escolha_do_modelo`: a tipologia que o MODELO escolheu sem o vendedor dizer o código e sem o padrão do código. Não há regra por trás, e
 *     é por isso que vai nomeada (dono do produto, 12/11/2026: "ausência de origem é informação [...] é a única que não tem regra para auditar").
 */
export type OrigemDoAtributo = 'dito' | 'padrao_da_tipologia' | 'base_de_conhecimento' | 'padrao_do_apanhado' | 'escolha_do_modelo'
    /** a tipologia pedida para a medida fora do limite, que o vendedor AUTORIZOU (18/11/2026, decisão 1) */
    | 'autorizado_fora_do_limite'

/**
 * A ORIGEM DA TIPOLOGIA QUE O MODELO PROPÔS: `dito` só quando o código está na mensagem como está (sem caixa, mas nunca normalizado — "DP-2"
 * não é "DP-02": `codigo-do-motor-nao-se-normaliza.md`); fora disso, `escolha_do_modelo`.
 */
export function origemDaTipologiaProposta(codigo: string, mensagem: string): OrigemDoAtributo {
    const escapado = codigo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(^|[^0-9a-z-])${escapado}($|[^0-9a-z])`, 'i').test(mensagem) ? 'dito' : 'escolha_do_modelo'
}
export type AtributoAssumido = { atributo: string; valor: string; origem: OrigemDoAtributo }
/** Os extras que o CONSIDERADO da folha sempre diz (com ou sem), e que o rastro diz do mesmo jeito. */
export const EXTRAS_DO_CONSIDERADO = ['persiana', 'bandeira', 'peitoril'] as const

/**
 * As variáveis (os nomes da aba Variáveis) da tipologia candidata, ou null quando não foram lidas — aí nada que dependa delas é absorvido.
 * Sem o argumento, ninguém as leu: a regra de antes.
 */
export type VariaveisDaCandidata = (c: CandidatoDeTipologia) => readonly string[] | null

/** A tipologia padrão da esquadria, ou o motivo de não haver. */
export function tipologiaPadrao(item: ItemDoLevantamento, abertura: Abertura | null, trechos: readonly TrechoDoAcumulado[], candidatos: readonly CandidatoDeTipologia[],
    variaveis?: VariaveisDaCandidata): DecisaoDoPadrao {
    return padraoDaEsquadria(item, abertura, trechos, candidatos, variaveis).decisao
}

/** A decisão do padrão e, quando ela dá uma tipologia, os atributos dela com a origem de cada um (a mesma decisão, nunca refeita à parte). */
export function padraoDaEsquadria(item: ItemDoLevantamento, abertura: Abertura | null, trechos: readonly TrechoDoAcumulado[], candidatos: readonly CandidatoDeTipologia[],
    variaveis?: VariaveisDaCandidata, respostaDoVendedor = '', textosDoPedido: readonly string[] = [], seriesDitas: SeriesDitas = SEM_SERIES_DITAS): { decisao: DecisaoDoPadrao; atributos: AtributoAssumido[]; impedimento: string | null; avisoTecnico: string | null; paraAutorizar: { tipologia: string; frase: string } | null } {
    let atributos: AtributoAssumido[] = []
    let impedimento: string | null = null
    // o aviso TÉCNICO (02/12/2026, pedido 0100): o que o vendedor não precisa ler ("a tipologia precisa ser cadastrada no motor") vai para o rastro
    let avisoTecnico: string | null = null
    // a tipologia para a qual se pede a autorização, quando a medida não cabe em nenhuma (dono do produto, 18/11/2026, decisão 1)
    let paraAutorizar: { tipologia: string; frase: string } | null = null
    // os textos do pedido em uso (a preferência pela linha geral, abaixo, decide de novo sem as linhas gerais)
    let textos: readonly string[] = textosDoPedido
    const tentar = (ab: Abertura | null, trs: readonly TrechoDoAcumulado[], sd: SeriesDitas) => {
        atributos = []; impedimento = null; avisoTecnico = null; paraAutorizar = null
        return decisaoDoPadrao(item, ab, trs, candidatos, variaveis ?? (() => null), (a) => { atributos = a }, (f) => { impedimento = f },
            (c, fora) => { paraAutorizar = { tipologia: c.tipologia, frase: fraseDoPedidoDeAutorizacao(item, fora, c) } }, respostaDoVendedor, (t) => { avisoTecnico = t },
            textos, sd)
    }
    // A MEDIDA DECIDE QUANDO A PALAVRA NÃO FOI DITA (dono do produto, 16/12/2026: "a largura e a altura vão definir se ela vai se tornar uma janela
    // ou uma porta-janela"): a linha sem "porta" nem "janela" é janela por presunção; se nenhuma janela cabe na medida e uma porta cabe, é porta.
    // A palavra dita continua decidindo (20/11/2026): só a linha que NÃO a diz é relida como porta
    // nada cabe: o motivo já diz (LIMITES, SEM_CANDIDATA), ou a pergunta é entre candidatas e NENHUMA delas cabe na medida
    const nadaCabe = (d: DecisaoDoPadrao) => 'motivo' in d && (d.motivo === 'LIMITES' || d.motivo === 'SEM_CANDIDATA'
        || ('candidatas' in d && d.candidatas.every((t) => { const c = candidatos.find((x) => x.tipologia === t); return c !== undefined && !cabeNosLimites(c, item) })))
    const decidirCom = (sd: SeriesDitas, trs: readonly TrechoDoAcumulado[] = trechos) => {
        let decisao = tentar(abertura, trs, sd)
        const presumidas = trs.filter((t) => t.aberturaPresumida === true)
        if (abertura === null && presumidas.length > 0 && nadaCabe(decisao)) {
            const salvo = { decisao, atributos, impedimento, avisoTecnico, paraAutorizar }
            const comoPorta = trs.map((t) => (t.aberturaPresumida === true ? { ...t, abertura: 'porta' as const } : t))
            const outra = tentar(null, comoPorta, sd)
            // NEM A JANELA NEM A PORTA CABEM (16/12/2026, o item 5 do caso Anderson, 2000 x 2750): a ALTURA decide (dono do produto: "a altura
            // ultrapassa o padrão? Sim, então ela se torna uma porta-janela") — passou da altura máxima da janela, é a porta, e o limite se pede para ela
            // a JANELA que passa da altura nunca é a oferecida, mesmo quando a porta não tem uma para oferecer (17/12/2026, o item 3 do caso Anderson,
            // 1500 x 2350 na Belíssima 40: a autorização saía para a BL40-JCI200, uma janela): fica a decisão da porta
            // — desde que haja PORTA no motor para esse item (sem nenhuma, SEM_CANDIDATA, a janela continua sendo a entendida)
            const portaExiste = paraAutorizar !== null || !('motivo' in outra) || outra.motivo !== 'SEM_CANDIDATA'
            // as janelas da decisão de janela: a oferecida, ou as candidatas entre as quais se perguntaria ("simples ou dupla?" entre janelas, para
            // uma porta de 2.350) — todas passando da altura, vale a porta
            const daJanela = salvo.paraAutorizar !== null ? [(salvo.paraAutorizar as { tipologia: string }).tipologia]
                : 'candidatas' in salvo.decisao ? salvo.decisao.candidatas : []
            const pelaAltura = nadaCabe(outra) && daJanela.length > 0 && daJanela.every((t) => passaDaAltura({ tipologia: t })) && portaExiste
            if (nadaCabe(outra) && !pelaAltura) ({ decisao, atributos, impedimento, avisoTecnico, paraAutorizar } = salvo)
            else decisao = outra
        }
        return decisao
    }
    // a altura do item passa da altura máxima da tipologia (ausente não é limite)
    const passaDaAltura = (p: { tipologia: string }): boolean => {
        const c = candidatos.find((x) => x.tipologia === p.tipologia)
        return c !== undefined && c.alt_max_mm !== null && item.altura_mm !== null && item.altura_mm > c.alt_max_mm
    }
    // os números das linhas das tipologias de uma decisão (o caminho "LINHA 30 › 100"; a de fora de linha numerada, INDEPENDENTES, não conta)
    const linhasDaDecisao = (d: DecisaoDoPadrao): number[] => {
        const ts = 'tipologia' in d ? [d.tipologia] : 'candidatas' in d ? d.candidatas : []
        return [...new Set(ts.map((t) => numeroDaLinhaDoCaminho(candidatos.find((c) => c.tipologia === t)?.caminho ?? null)).filter((n): n is number => n !== null))].sort((a, b) => a - b)
    }
    // as linhas do ACIONAMENTO da decisão (o `tipo` do motor: "Porta de giro", "Janela de correr"): todas as linhas numeradas do motor que têm esse
    // tipo, em ordem crescente — não só as das candidatas (a escolha natural pode ter deixado uma linha de fora)
    const linhasDoAcionamento = (d: DecisaoDoPadrao): number[] => {
        const ts = 'tipologia' in d ? [d.tipologia] : 'candidatas' in d ? d.candidatas : []
        const tiposDela = new Set(ts.map((t) => candidatos.find((c) => c.tipologia === t)?.tipo).filter((x): x is string => typeof x === 'string' && x !== ''))
        return [...new Set(candidatos.filter((c) => c.tipo !== null && tiposDela.has(c.tipo)).map((c) => numeroDaLinhaDoCaminho(c.caminho ?? null)).filter((n): n is number => n !== null))].sort((a, b) => a - b)
    }
    // decide de novo com a linha N como a linha geral; null quando nela não há o item
    const decidirComALinha = (n: number): DecisaoDoPadrao | null => {
        const salvo = { atributos, impedimento, avisoTecnico, paraAutorizar }
        const antes = textos
        textos = [...textosDoPedido.map((t) => t.split('\n').filter((l) => !ehGeral(l)).join('\n')), `linha ${n}`]
        const d = decidirCom(seriesDitas)
        textos = antes
        if ('tipologia' in d || 'candidatas' in d) return d
        ;({ atributos, impedimento, avisoTecnico, paraAutorizar } = salvo)
        return null
    }
    const ehGeral = (l: string) => l.trim() !== '' && medidasDaLinha(l).length === 0 && !LINHA_DE_ITEM.test(semAcento(l)) && !/\bite(?:m|ns)\s*\d/.test(semAcento(l))
    let decisao = decidirCom(seriesDitas)
    // A SÉRIE "PARA TUDO" É PREFERÊNCIA (16/12/2026): o tipo que não existe na série dita para todos (a porta integrada só existe na 65) fica na
    // série em que existe. A série dita PARA O ITEM não se troca
    if (!('tipologia' in decisao) && seriesDitas.geral !== null && seriesDitas.doItem === null) {
        const salvo = { decisao, atributos, impedimento, avisoTecnico, paraAutorizar }
        const sem = decidirCom(SEM_SERIES_DITAS)
        if ('tipologia' in sem) decisao = sem
        else ({ decisao, atributos, impedimento, avisoTecnico, paraAutorizar } = salvo)
    }
    // A LINHA GERAL DO PEDIDO TAMBÉM É PREFERÊNCIA (dono do produto, 17/12/2026: "a linha prevalece [...] Outros, como porta de giro ou maxim-ar, nem
    // sempre vão ter na linha 40. Então isso permanece como foi feito"; 18/12/2026, o item 11 do caso Anderson: o rodapé "ALUMÍNIO BRANCO LINHA 25"
    // valia para a porta de giro do hall, e a Linha 25 só tem porta de giro com veneziana ou lambri — "Giro" e "porta de giro" não fechavam): o item
    // que não fecha DENTRO da linha geral é decidido de novo sem ela, e vai para a linha que tem o que ele é. A linha dita PARA O ITEM não se troca
    // geral: sem medida e sem item — nem o número no começo ("5)"), nem "item 11" em qualquer lugar (a resposta "Item 11 é porta de giro" é do item)
    if (!('tipologia' in decisao) && textosDoPedido.some((t) => t.split('\n').some(ehGeral))) {
        const salvo = { decisao, atributos, impedimento, avisoTecnico, paraAutorizar }
        textos = textosDoPedido.map((t) => t.split('\n').filter((l) => !ehGeral(l)).join('\n'))
        const sem = decidirCom(seriesDitas)
        // vale a de fora da linha geral só quando dentro dela NÃO HÁ o item (a lacuna, nenhuma candidata): fora dela, a que fecha, ou entre quais
        // escolher — a pergunta passa a ser entre as que existem
        const semNada = 'motivo' in salvo.decisao && (salvo.decisao.motivo === 'LACUNA' || salvo.decisao.motivo === 'SEM_CANDIDATA')
        // (quando ela TEM o item e só passa da medida — o maxim-ar alto da Belíssima —, fica nela: o limite é a etapa 2)
        if (semNada && ('tipologia' in sem || 'candidatas' in sem)) {
            decisao = sem
            // A ORDEM DAS LINHAS PELO ACIONAMENTO (dono do produto, 18/12/2026: "Se ela tem, é ali que vai. Caso não tenha, daí vai para a linha 30.
            // Caso não tenha, daí vai para a linha 42 [...] A mais baixa é sempre um número menor para aquele acionamento"): fora da linha geral, a
            // próxima linha ACIMA dela que tem o item, e só ela — nunca uma pergunta entre linhas
            const dita = Math.min(...textosDoPedido.flatMap((t) => t.split('\n').filter(ehGeral)).map(numeroDaLinhaDita).filter((n): n is number => n !== null))
            const acima = linhasDoAcionamento(sem).filter((n) => !Number.isFinite(dita) || n > dita)
            if (linhasDaDecisao(sem).length > 1) {
                for (const n of acima) {
                    const naLinha = decidirComALinha(n)
                    if (naLinha !== null) { decisao = naLinha; break }
                }
            }
        } else ({ decisao, atributos, impedimento, avisoTecnico, paraAutorizar } = salvo)
        textos = textosDoPedido
    }
    // A LINHA DE OUTRO ITEM É PREFERÊNCIA (dono do produto, 20/12/2026, o item 11 do levantamento 43: "Porta externa giro" não diz linha, e o
    // "Linha 25" escrito nas linhas dos itens 1, 2 e 3 o prendia à Linha 25, que só tem giro com veneziana ou lambri — a pergunta voltava a cada
    // resposta). A linha que o pedido diz em OUTROS itens vale para o item que não diz a sua (o "Jantar | Vidros correr" é Belíssima, como a ficha
    // toda) — mas, quando nela não há o item, ele é decidido só pela linha dele e pelas linhas gerais, e segue a ordem das linhas pelo acionamento
    const semNadaAqui = 'motivo' in decisao && (decisao.motivo === 'LACUNA' || decisao.motivo === 'SEM_CANDIDATA')
    const linhasDoPedido = textosDoPedido.flatMap((t) => t.split('\n'))
    // só a linha do item (a resposta do vendedor entra nela); a linha geral (o rodapé "Linha 25") já teve a vez dela acima, e a prenderia de novo
    const proprias = linhasDoPedido.filter((l) => medidasDaLinha(l).some((m) => m.largura_mm === item.largura_mm && m.altura_mm === item.altura_mm))
    if (semNadaAqui && proprias.length < linhasDoPedido.filter((l) => l.trim() !== '').length) {
        const salvo = { decisao, atributos, impedimento, avisoTecnico, paraAutorizar }
        textos = [proprias.join('\n')]
        const so = decidirCom(seriesDitas)
        if ('tipologia' in so || 'candidatas' in so) decisao = so
        else ({ decisao, atributos, impedimento, avisoTecnico, paraAutorizar } = salvo)
        textos = textosDoPedido
    }
    // "A LINHA MAIS BAIXA" E "A MAIS ALTA" (dono do produto, 18/12/2026: o vendedor não diz o número nem o código — "a linha mais baixa ou a linha mais
    // alta"): entre as linhas das candidatas, a de menor ou a de maior número
    const relativa = /\bmais\s+(baixa|alta)\b/.exec(semAcento(textosDoPedido.join(' ')))
    if (relativa !== null && 'candidatas' in decisao) {
        const linhas = linhasDoAcionamento(decisao)
        for (const n of relativa[1] === 'baixa' ? linhas : [...linhas].reverse()) {
            const naLinha = decidirComALinha(n)
            if (naLinha !== null) { decisao = naLinha; break }
        }
    }
    // A PORTA DE GIRO SEM O MATERIAL DITO (dono do produto, 18/12/2026: "Vamos adotar o padrão de linha 30. Lambri duplo. Para todas. Caso não for,
    // aí será informado"): a linha do item diz giro e não diz o fechamento (vidro, veneziana, lambri, ripado, a espessura do vidro) — sai o lambri,
    // a partir da Linha 30 (a 25, a Belíssima, só tem o lambri simples). O que o vendedor disser prevalece
    const doItem = textosDoPedido.flatMap((t) => t.split('\n')).filter((l) => medidasDaLinha(l).some((m) => m.largura_mm === item.largura_mm && m.altura_mm === item.altura_mm))
    // sem as medidas ("1000 x 2300 mm" não é a espessura do vidro)
    // e sem o vidro NEGADO ("sem vidro dito", "não tem vidro" não é vidro dito — 22/12/2026, o item 11 do caso 07)
    const textoDoItem = semAcento(doItem.join(' ')).replace(/\d[\d.,]*\s*x\s*\d[\d.,]*(\s*mm)?/g, ' ')
        .replace(/\b(?:sem|nao\s+(?:possui|tem|leva|vai|e|usa))\s+(?:o\s+|de\s+)?vidros?\b/g, ' ')
    // "abrir" também é giro ("porta de abrir", dono do produto, 20/12/2026), menos na portinhola; e a PIVOTANTE segue a mesma regra do material
    // (dono do produto, 22/12/2026, perguntado sobre a pivotante sem vidro marcado: "Sim, lambri")
    const ditoGiro = /\bgiro\b/.test(textoDoItem) || /\bpivotante/.test(textoDoItem) || (/\babrir\b/.test(textoDoItem) && !/\bportinhola/.test(textoDoItem))
    // O TAMANHO DO LAMBRI RESPONDIDO É LAMBRI DITO (dono do produto, 21/12/2026, o item 11 do levantamento 43: a linha do item diz "6T", a IA pergunta
    // "é lambri duplo 100, 155 ou 210 mm?", e o vendedor responde "155"): o número que é o tamanho do perfil citado de uma tipologia de lambri, sem
    // vidro dito na resposta, troca o fechamento do item para o lambri — o que o vendedor responde sobre o item vale mais que a ficha
    const tamanhoDeLambri = (texto: string) => !VIDRO_DITO.test(texto.replace(/\b(?:sem|nao\s+(?:possui|tem|leva|vai|e|usa))\s+(?:o\s+|de\s+)?vidros?\b/g, ' '))
        && [...texto.matchAll(/\b(\d{2,4})\b/g)].some(([, n]) => candidatos.some((c) =>
            c.perfilCitado !== undefined && /\blambri/.test(semAcento(c.perfilCitado)) && new RegExp(`\\b${n}\\s*mm\\b`, 'i').test(c.perfilCitado)))
    const lambriPeloTamanho = tamanhoDeLambri(semAcento(respostaDoVendedor))
    if (ditoGiro && (!FECHAMENTO_DITO.test(textoDoItem) || lambriPeloTamanho)) {
        const salvo = { atributos, impedimento, avisoTecnico, paraAutorizar }
        const antes = textos
        textos = [...textosDoPedido.map((t) => t.split('\n').filter((l) => !ehGeral(l)).map((l) => (doItem.includes(l) ? `${l} | ${FECHAMENTO_PADRAO_DO_GIRO}` : l)).join('\n')), `linha ${LINHA_PADRAO_DO_GIRO}`]
        const padrao = decidirCom(SEM_SERIES_DITAS, filtrarPeloAcumulado(candidatos, textos).lidos)
        textos = antes
        if ('tipologia' in padrao || 'candidatas' in padrao) {
            decisao = padrao
            // só o lambri: a de "vidro e lambri" e a de ripado não são o padrão (o vendedor não disse vidro)
            if ('candidatas' in decisao) {
                const soLambri = decisao.candidatas.filter((t) => !OUTRO_FECHAMENTO.test(semAcento(candidatos.find((c) => c.tipologia === t)?.descricao ?? '')))
                if (soLambri.length > 0 && soLambri.length < decisao.candidatas.length) decisao = soLambri.length === 1 ? { tipologia: soLambri[0] } : { ...decisao, candidatas: soLambri }
            }
        } else ({ atributos, impedimento, avisoTecnico, paraAutorizar } = salvo)
    }
    // O VIDRO DITO PELA ESPECIFICAÇÃO ("6T", "8 mm", "temperado"): entre as candidatas, ficam as de vidro — a de ripado não é vidro (o caso
    // Anderson, 18/12/2026: o item 11 com "6T" ficava entre a de vidro sem travessa, a com travessa e a de ripado)
    // A PORTA DE GIRO QUE NÃO CABE NA LINHA DE BAIXO SOBE (dono do produto, 18/12/2026: "Se ela tem, é ali que vai. Caso não tenha, daí vai para a
    // linha 30. Caso não tenha, daí vai para a linha 42"; 21/12/2026, o item 11 do levantamento 43: a giro com lambri da Linha 25 vai até 800 x 2.100,
    // e a porta de 1.000 x 2.300 pedia autorização para ela): sem linha dita para o item, a medida fora do limite tenta as linhas acima, em ordem
    const linhaDitaNoItem = /\blinha\s*\d+|\bmais\s+(baixa|alta)\b/.test(`${textoDoItem} ${semAcento(respostaDoVendedor)}`)
    if (ditoGiro && !linhaDitaNoItem && 'motivo' in decisao && decisao.motivo === 'LIMITES' && paraAutorizar !== null) {
        const atual = numeroDaLinhaDoCaminho(candidatos.find((c) => c.tipologia === (paraAutorizar as { tipologia: string }).tipologia)?.caminho ?? null)
        const acima = [...new Set(candidatos.filter((c) => /\bgiro\b/.test(semAcento(c.tipo ?? ''))).map((c) => numeroDaLinhaDoCaminho(c.caminho ?? null))
            .filter((n): n is number => n !== null && atual !== null && n > atual))].sort((a, b) => a - b)
        for (const n of acima) {
            const naLinha = decidirComALinha(n)
            if (naLinha !== null) { decisao = naLinha; paraAutorizar = null; impedimento = null; break }
        }
    }
    // O FECHAMENTO DA RESPOSTA VALE MAIS QUE O DA FICHA (dono do produto, 21/12/2026, o item 11 do levantamento 43: a ficha diz "6T", e o vendedor
    // responde "lambri sem travessa"): o lambri dito agora, sem vidro na resposta, tira as de vidro, e o "6T" da ficha não as traz de volta
    // o vidro NEGADO não é vidro dito ("Porta de giro não possui vidro, somente lambri", 21/12/2026)
    const resposta = semAcento(respostaDoVendedor).replace(/\b(?:sem|nao\s+(?:possui|tem|leva|vai|e|usa))\s+(?:o\s+|de\s+)?vidros?\b/g, ' ')
    // ("labri", escrito às pressas, é o lambri)
    // E a PORTA DE GIRO COM LAMBRI NÃO TEM VIDRO (dono do produto, 21/12/2026: "Porta de giro não possui vidro, somente lambri" — o "155" à pergunta do
    // tamanho escolhia a "para vidro e lambri", porque o "6T" da ficha valia): com todas as candidatas de lambri (o lambri foi dito antes), a de vidro e
    // lambri só fica quando "vidro e lambri" é dito
    const comLambri = (t: string) => /\blambri/.test(semAcento(candidatos.find((c) => c.tipologia === t)?.descricao ?? ''))
    const vidroELambriDito = /\bvidro\s+e\s+la(?:m)?bri/.test(semAcento(`${textosDoPedido.join(' ')} ${respostaDoVendedor}`))
    const lambriNaResposta = !vidroELambriDito && ((/\bla(?:m)?bris?\b/.test(resposta) && !VIDRO_DITO.test(resposta))
        || ('candidatas' in decisao && decisao.candidatas.length > 1 && decisao.candidatas.every(comLambri)))
    if ('candidatas' in decisao && lambriNaResposta) {
        const soLambri = decisao.candidatas.filter((t) => !OUTRO_FECHAMENTO.test(semAcento(candidatos.find((c) => c.tipologia === t)?.descricao ?? '')))
        if (soLambri.length > 0 && soLambri.length < decisao.candidatas.length) decisao = soLambri.length === 1 ? { tipologia: soLambri[0] } : { ...decisao, candidatas: soLambri }
    }
    // A PORTA DE GIRO COMEÇA NA LINHA 30 (dono do produto, 18/12/2026), também com o fechamento dito: a dúvida só de linha, sem linha dita para o item,
    // fica com as da Linha 30 (21/12/2026, o item 11 do levantamento 43: "lambri sem travessa" perguntava entre a 25, a 30 e a 42)
    if ('candidatas' in decisao && ditoGiro && !linhaDitaNoItem) {
        const na30 = decisao.candidatas.filter((t) => numeroDaLinhaDoCaminho(candidatos.find((c) => c.tipologia === t)?.caminho ?? null) === LINHA_PADRAO_DO_GIRO)
        if (na30.length > 0 && na30.length < decisao.candidatas.length) {
            decisao = na30.length === 1 ? { tipologia: na30[0] }
                : { motivo: 'SEM_NATURAL', atributos: ['descrição'], candidatas: na30, descricoes: nomesDasOpcoes(na30.map((t) => candidatos.find((c) => c.tipologia === t) as CandidatoDeTipologia)) }
        }
    }
    // só quando há fechamento que NÃO é vidro entre elas (lambri, ripado, veneziana): na porta de correr toda é de vidro, e "PARA VIDRO" no nome da
    // Linha 30 não a faz mais de vidro que as outras (30/12/2026, a P3 "ALUMÍNIO E VIDRO CORRER" ficava só com as da Linha 30, nenhuma comportando 3,00 m)
    const semVidroNaLista = 'candidatas' in decisao && decisao.candidatas.some((t) => /\b(la(?:m)?bri|ripad\w*|veneziana)\b/.test(semAcento(candidatos.find((c) => c.tipologia === t)?.descricao ?? '')))
    if ('candidatas' in decisao && semVidroNaLista && VIDRO_DITO.test(textoDoItem) && !lambriNaResposta) {
        const deVidro = decisao.candidatas.filter((t) => /\bvidro\b/.test(semAcento(candidatos.find((c) => c.tipologia === t)?.descricao ?? '')))
        if (deVidro.length > 0 && deVidro.length < decisao.candidatas.length) decisao = deVidro.length === 1 ? { tipologia: deVidro[0] } : { ...decisao, candidatas: deVidro }
    }
    // O TAMANHO DITO ESCOLHE PELO PERFIL CITADO (dono do produto, 18/12/2026: "Tamanho do lambri deve ser perguntado pelo agente"): a resposta
    // "155" ou "155 mm", na linha do item, fica com as candidatas cujo perfil citado tem esse tamanho ("LAMBRI DUPLO 155 MM")
    if ('candidatas' in decisao) {
        const numeros = [...textoDoItem.matchAll(/\b(\d{2,4})\b/g)].map((m) => m[1])
        const doTamanho = decisao.candidatas.filter((t) => {
            const p = candidatos.find((c) => c.tipologia === t)?.perfilCitado
            return p !== undefined && numeros.some((n) => new RegExp(`\\b${n}\\s*mm\\b`, 'i').test(p))
        })
        if (doTamanho.length > 0 && doTamanho.length < decisao.candidatas.length) decisao = doTamanho.length === 1 ? { tipologia: doTamanho[0] } : { ...decisao, candidatas: doTamanho }
    }
    // A TRAVESSA PELO CÓDIGO (dono do produto, 18/12/2026: "O padrão é sempre sem travessa. [...] ST, sem travessa, e com travessa"): duas candidatas
    // com a MESMA descrição que só se distinguem pelo fim do código (L30-PG100ST e L30-PG101CT) — a ST é a padrão; "com travessa" dito, a CT
    const travessa = 'candidatas' in decisao ? travessaDasCandidatas(decisao.candidatas, candidatos) : null
    if (travessa !== null) {
        const comTravessa = /\bcom\s+travessa\b/.test(semAcento(textosDoPedido.join(' ')))
        decisao = !comTravessa ? { tipologia: travessa.st } : travessa.ct.length === 1 ? { tipologia: travessa.ct[0] } : { ...(decisao as { candidatas: string[] }), candidatas: travessa.ct } as DecisaoDoPadrao
        atributos = []; impedimento = null; paraAutorizar = null
    }
    // AS DESCRIÇÕES SÃO AS DAS CANDIDATAS QUE SOBRARAM (30/12/2026): os filtros acima trocam as candidatas, e a frase dizia as de antes — a porta de
    // giro listava as "para vidro e lambri" que o lambri já tinha tirado, e a porta de correr, a porta interna e o PVC que o vidro tinha tirado
    if ('motivo' in decisao && decisao.motivo === 'SEM_NATURAL') {
        const codigos = [...new Set(decisao.candidatas)]
        decisao = { ...decisao, candidatas: codigos, descricoes: nomesDasOpcoes(codigos.map((t) => candidatos.find((c) => c.tipologia === t)).filter((c): c is CandidatoDeTipologia => c !== undefined)) }
    }
    // o registro só acontece quando a decisão é uma tipologia (`comRastro`): um motivo nunca leva atributos
    // `oferecer` só é chamado junto com o LIMITES: a tipologia oferecida existe só nele
    return { decisao, atributos, impedimento: 'motivo' in decisao ? impedimento ?? fraseDoPadraoQueFalta(decisao) : null, avisoTecnico, paraAutorizar }
}

/**
 * O QUE IMPEDE O ITEM, DITO (dono do produto, 18/11/2026, decisão 2): "ele deve comunicar o que impede de fazer o levantamento. Seja falta de
 * informação, seja liberação [...]". Nenhum motivo do padrão fica sem frase: o item que não fecha diz POR QUE não fechou e o que fazer. O caso
 * que originou (Daiane Pilger): o motivo TIPOS_DITOS não tinha frase, a conversa caiu na pergunta genérica da tipologia, e três itens com
 * candidatas no motor receberam "Não achei esse item no catálogo".
 */
const TIPOS_NA_FRASE_DA_PERGUNTA = (tipos: readonly string[]) => eListaOu(tipos.map((t) => { const c = tipoCurto(t); return c ? TIPO_NA_FRASE[c] ?? c : t }))
const eListaOu = (xs: readonly string[]) => { const u = [...new Set(xs)]; return u.length <= 1 ? u.join('') : `${u.slice(0, -1).join(', ')} ou ${u[u.length - 1]}` }
const eListaE = (xs: readonly string[]) => { const u = [...new Set(xs)]; return u.length <= 1 ? u.join('') : `${u.slice(0, -1).join(', ')} e ${u[u.length - 1]}` }
const emMm = (n: number) => n.toLocaleString('pt-BR')
/** O limite de uma tipologia, por extenso: "altura de 364 a 1164 mm"; o lado que o arquivo não traz não é dito (ausente não é zero). */
export function limiteNaFrase(c: Pick<CandidatoDeTipologia, 'larg_min_mm' | 'larg_max_mm' | 'alt_min_mm' | 'alt_max_mm'>): string {
    const lado = (nome: string, min: number | null, max: number | null) =>
        min !== null && max !== null ? `${nome} de ${emMm(min)} a ${emMm(max)} mm` : min !== null ? `${nome} mínima de ${emMm(min)} mm` : max !== null ? `${nome} máxima de ${emMm(max)} mm` : null
    return [lado('largura', c.larg_min_mm, c.larg_max_mm), lado('altura', c.alt_min_mm, c.alt_max_mm)].filter((x): x is string => x !== null).join(' e ')
}
export const FRASE_SEM_ABERTURA = 'Não sei se este item é janela ou porta: qual é?'
export const FRASE_SEM_TRECHO = 'Não achei na mensagem a descrição deste item: me diga como ele é — janela ou porta, e como abre.'
export const FRASE_DITO_SEM_REPRESENTACAO = 'O que foi dito deste item (motor, automação ou número de panos) não tem como entrar na tipologia: me diga como ele fica sem isso, ou qual é a tipologia.'
export const fraseDosTiposDitos = (tipos: readonly string[]) => {
    const n = new Set(tipos.map((t) => tipoCurto(t) ?? t)).size
    return `Para este item foram ditas ${n === 2 ? 'duas aberturas' : 'aberturas diferentes'}, ${TIPOS_NA_FRASE_DA_PERGUNTA(tipos)}: qual delas é?`
}
export const fraseDoTipoForaDoMotor = (tiposDoMotor: readonly string[]) => `O tipo de abertura dito para este item não existe no motor da empresa, que tem ${TIPOS_NA_FRASE_DA_PERGUNTA(tiposDoMotor)}: como ele abre?`
export const fraseDaJanelaSemTipo = (tiposDoMotor: readonly string[]) => `Esta janela abre como: ${TIPOS_NA_FRASE_DA_PERGUNTA(tiposDoMotor)}?`
const NOME_DA_FAMILIA_NA_FRASE: Readonly<Record<string, string>> = { ALUMINIO: 'alumínio', PVC: 'PVC' }
/** A família das candidatas, como o vendedor a diz ("alumínio"), quando é uma só e conhecida; senão nada. */
export const familiaNaFrase = (candidatos: ReadonlyArray<Pick<CandidatoDeTipologia, 'familia'>>): string | null => {
    const fs = [...new Set(candidatos.map((c) => c.familia))]
    return fs.length === 1 ? NOME_DA_FAMILIA_NA_FRASE[fs[0]] ?? null : null
}
const noCatalogo = (familia: string | null | undefined) => `no catálogo${familia ? ` de ${familia}` : ''}`
export const fraseDosModulosDitos = (modulos: number, opcoes: readonly string[], familia: string | null = null) => opcoes.length > 0
    ? `Este item tem ${modulos} módulos, e a divisão entre eles muda a peça: ${opcoes.map((x) => `“${x}”`).join(' ou ')}. Qual é?`
    : `Não encontrei esse modelo ${noCatalogo(familia)}: me descreva como ele abre e quantos módulos tem.`
export const fraseDaSemCandidata = (esquadria: string, extrasDitos: readonly string[] = [], familia: string | null = null) =>
    `Não encontrei ${esquadria}${extrasDitos.length ? ` com ${eListaE(extrasDitos)}` : ''} ${noCatalogo(familia)}: me descreva como ele abre e quantas folhas tem.`
/** O aviso técnico das mesmas faltas: vai para o rastro, nunca para o vendedor. */
export const avisoTecnicoDaSemCandidata = (esquadria: string, extrasDitos: readonly string[] = []) =>
    `sem_candidata: não há tipologia de ${esquadria}${extrasDitos.length ? ` com ${eListaE(extrasDitos)}` : ''} no motor; a tipologia precisa ser cadastrada`
type ComLimites = Pick<CandidatoDeTipologia, 'descricao' | 'larg_min_mm' | 'larg_max_mm' | 'alt_min_mm' | 'alt_max_mm'>
const medidaQuePassa = (item: Pick<ItemDoLevantamento, 'largura_mm' | 'altura_mm'>, fora: readonly ComLimites[]) =>
    `A medida ${item.largura_mm !== null ? emMm(item.largura_mm) : '?'} x ${item.altura_mm !== null ? emMm(item.altura_mm) : '?'} mm passa do limite de `
    + `${fora.map((c, k) => `“${nomesDasTipologias(fora)[k]}” (${limiteNaFrase(c)})`).join(' e de ')}.`
export const fraseDoForaDoLimite = (item: Pick<ItemDoLevantamento, 'largura_mm' | 'altura_mm'>, fora: readonly ComLimites[]) =>
    `${medidaQuePassa(item, fora)} Confirme a medida.`
/**
 * O PEDIDO DE AUTORIZAÇÃO (dono do produto, 18/11/2026, decisão 1): "Você deve questionar como pedindo autorização para fabricar da mesma forma."
 * A medida e o limite, e a tipologia que se fabrica fora dele — com mais de uma, a escolhida é nomeada (a primeira do motor, `paraAutorizar`).
 */
/**
 * A PERGUNTA CURTA (dono do produto, 16/12/2026: "de uma forma bem branda e direta. [...] tal item ultrapassa a medida mínima ou máxima. Posso
 * manter da mesma forma [...] e precificar"): a medida, o limite, e "Posso manter assim e precificar?". Com vários itens fora do limite na mesma
 * resposta, cada um diz a medida (`fraseDaMedidaQuePassa`) e a pergunta sai uma vez (`PERGUNTA_DO_LIMITE`).
 */
export const PERGUNTA_DO_LIMITE = 'Posso manter assim e precificar?'
/**
 * Os limites de TODOS os itens numa frase só, depois do "sim" ao levantamento (dono do produto, 17/12/2026: "Temos alguns itens, você confirma todos
 * os itens, mesmo que ultrapassem o limite máximo ou mínimo da medida da tipologia"): os números dos itens, e a pergunta uma vez.
 */
export function fraseDosLimitesDeTodos(ordens: readonly number[]): string {
    const lista = [...ordens].sort((a, b) => a - b).map(String)
    return lista.length === 1
        ? `O item ${lista[0]} passa da medida mínima ou máxima da tipologia. Confirma assim mesmo?`
        : `Os itens ${eListaE(lista)} passam da medida mínima ou máxima da tipologia. Confirma todos assim mesmo?`
}
export const fraseDaMedidaQuePassa = (item: Pick<ItemDoLevantamento, 'largura_mm' | 'altura_mm'>, fora: readonly ComLimites[]) => medidaQuePassa(item, fora)
export const fraseDoPedidoDeAutorizacao = (item: Pick<ItemDoLevantamento, 'largura_mm' | 'altura_mm'>, fora: readonly ComLimites[], escolhida: ComLimites) =>
    `${medidaQuePassa(item, fora)} ${fora.length > 1 ? `Posso manter como “${nomesDasTipologias(fora)[fora.indexOf(escolhida)] ?? nomesDasTipologias([escolhida])[0]}” e precificar?` : PERGUNTA_DO_LIMITE}`

function decisaoDoPadrao(item: ItemDoLevantamento, abertura_: Abertura | null, trechos: readonly TrechoDoAcumulado[], candidatos: readonly CandidatoDeTipologia[],
    variaveisDe: VariaveisDaCandidata, registrar: (a: AtributoAssumido[]) => void, explicar: (frase: string) => void = () => undefined,
    oferecer: (c: CandidatoDeTipologia, fora: readonly CandidatoDeTipologia[]) => void = () => undefined, respostaDoVendedor = '',
    tecnico: (aviso: string) => void = () => undefined, textosDoPedido: readonly string[] = [], seriesDitas: SeriesDitas = SEM_SERIES_DITAS): DecisaoDoPadrao {
    // o motivo e a frase que diz o que impede o item, juntos (18/11/2026): nenhum motivo sai sem ela
    const falta = <D extends DecisaoDoPadrao>(d: D, frase: string): D => { explicar(frase); return d }
    let familia = familiaNaFrase(candidatos)
    const tiposDaEmpresa = [...new Set(candidatos.map((c) => c.tipo).filter((t): t is string => typeof t === 'string' && t.trim() !== ''))]
    // A LINHA DA ESQUADRIA (13/11/2026): a linha cuja medida é a largura e a altura desta esquadria é dela, e só ela fala por ela — as outras
    // linhas da mensagem (a janela maxim-ar, a de correr) não lhe emprestam tipo. Sem linha ligada pela medida, o de antes: os trechos da abertura.
    // a linha que CITA o item pelo número também é dele (16/12/2026); a que cita OUTRO item nunca fala por este
    const doItem = trechos.filter((t) => linhaDaEsquadria(t, item) || t.item === item.ordem)
    trechos = trechos.filter((t) => t.item === undefined || t.item === item.ordem)
    // O CAMINHO DITO (15/12/2026): a linha e a série do organograma ditas no item (o trecho e o bloco dele) ou, sem isso, no pedido inteiro
    const textosDoCaminho = [doItem.map((t) => `${t.texto} ${t.bloco ?? ''}`).join(' '), textosDoPedido.join('\n')]
    let doCaminho = doCaminhoDito(candidatos, textosDoCaminho)
    // a abertura: a do item; sem ela, a que a linha da esquadria afirma (uma só) — "persiana" afirma janela pelo vocabulário da obra
    const daLinha = new Set(doItem.map((t) => t.abertura).filter((a): a is Abertura => a !== null))
    // sem a linha da esquadria: a abertura que TODOS os trechos dizem (uma só); nenhum dizendo, JANELA (20/11/2026: "sem palavra, janela"); porta
    // numa linha e janela noutra, sem a medida que ligue a esquadria a uma delas, continua sem abertura
    const deTodos = new Set(trechos.map((t) => t.abertura).filter((a): a is Abertura => a !== null))
    // a linha que CITA o item é o vendedor falando dele agora: a abertura dela (uma só) vale sobre a que o modelo propôs (16/12/2026)
    const daCitada = new Set(doItem.filter((t) => t.item === item.ordem).map((t) => t.abertura).filter((a): a is Abertura => a !== null))
    const abertura = (daCitada.size === 1 ? [...daCitada][0] : null) ?? abertura_ ?? (daLinha.size === 1 ? [...daLinha][0] : doItem.length === 0 && deTodos.size === 1 ? [...deTodos][0] : doItem.length === 0 && deTodos.size === 0 && trechos.length > 0 ? ABERTURA_SEM_PALAVRA : null)
    if (abertura === null) return falta({ motivo: 'SEM_ABERTURA' }, FRASE_SEM_ABERTURA)
    const dela = (doItem.length > 0 ? doItem : trechos).filter((t) => t.abertura === abertura)
    if (dela.length === 0) return falta({ motivo: 'SEM_TRECHO' }, FRASE_SEM_TRECHO)
    const texto = dela.map((t) => t.texto).join(' ')
    // A FAMÍLIA DITA NA LINHA DO ITEM (30/12/2026): "PORTA INTERNA", "ALUMÍNIO", "PVC" — só as candidatas dela (`familiasDitas`)
    const daFamiliaDita = familiasDitas(texto, candidatos)
    if (daFamiliaDita !== null) {
        doCaminho = doCaminho.filter((c) => daFamiliaDita.has(c.familia))
        // a frase da falta diz o catálogo da família dita ("no catálogo de alumínio")
        familia = familiaNaFrase(candidatos.filter((c) => daFamiliaDita.has(c.familia)))
    }
    let ditos = atributosDitos(texto)
    // o fixo dito junto de outra abertura virou a bandeira: ela é FIXA (30/12/2026)
    let bandeiraDoFixo = false
    if (ditos.tipoForaDoMotor) return falta({ motivo: 'TIPO_FORA_DO_MOTOR' }, fraseDoTipoForaDoMotor(tiposDaEmpresa))
    const tiposDoMotor = new Set(dela.flatMap((t) => [...t.tipos]))
    // "bandeira FIXA", "peitoril FIXO" são atributo, não o tipo Fixo: o Fixo só conta se a palavra aparece fora dessas expressões
    if ([...tiposDoMotor].some((t) => tipoCurto(t) === 'fixo') && !/\bfix[oa]s?\b/.test(semAcento(texto).replace(FIXO_DE_ATRIBUTO, ' '))) {
        for (const t of [...tiposDoMotor]) if (tipoCurto(t) === 'fixo') tiposDoMotor.delete(t)
    }
    // FIXO É BANDEIRA FIXA (dono do produto, 15/12/2026: "fixo ou bandeira fixa é a mesma coisa"): o fixo dito JUNTO de outro tipo ("porta de
    // correr com fixo") não é a esquadria fixa — é a bandeira fixa dela. Sozinho, o fixo continua sendo o tipo Fixo. E a bandeira não dita não entra.
    // O FIXO EMBAIXO É O PEITORIL (16/12/2026, o caso Anderson: "Maxim ar com fixo inferior (Maxim-ar sobreposta ao fixo)"): a bandeira fica em cima
    if ([...tiposDoMotor].some((t) => tipoCurto(t) === 'fixo') && [...tiposDoMotor].some((t) => { const c = tipoCurto(t); return c !== null && c !== 'fixo' })) {
        for (const t of [...tiposDoMotor]) if (tipoCurto(t) === 'fixo') tiposDoMotor.delete(t)
        const embaixo = FIXO_EMBAIXO.test(semAcento(texto))
        ditos = { ...ditos, extras: new Set<Extra>([...ditos.extras, embaixo ? 'peitoril' : 'bandeira']) }
        if (!embaixo) bandeiraDoFixo = true
    }
    // o tipo dito vale; sem tipo dito, DE CORRER — a porta (05/11/2026) e também a janela (dono do produto, 20/11/2026: "O FORMATO padrão é DE
    // CORRER. Giro/abrir só quando ele disser; se ele não disser, não pergunte")
    let tipo: string | null
    let tipoDito = true
    // dois tipos do motor que abrem igual ("Porta de correr" e "Janela de correr") são UM tipo dito: o que se compara é como abre
    const curtosDitos = new Set([...tiposDoMotor].map(tipoCurto).filter((t): t is string => t !== null))
    if (curtosDitos.size > 1) {
        // A RESPOSTA À PERGUNTA (15/12/2026): o vendedor que diz UMA das aberturas perguntadas resolve o item — sem isso, a pergunta se repetia
        const daResposta = new Set([...tiposDitos(respostaDoVendedor, [...tiposDoMotor])].map(tipoCurto).filter((t): t is string => t !== null))
        if (daResposta.size !== 1) return falta({ motivo: 'TIPOS_DITOS' }, fraseDosTiposDitos([...tiposDoMotor]))
        const escolhido = [...daResposta][0]
        for (const t of [...tiposDoMotor]) if (tipoCurto(t) !== escolhido) tiposDoMotor.delete(t)
    }
    if (tiposDoMotor.size >= 1) tipo = tipoCurto([...tiposDoMotor][0])
    else if (PALAVRA_DE_TIPO.test(semAcento(texto).replace(FIXO_DE_ATRIBUTO, ' '))) return falta({ motivo: 'TIPO_FORA_DO_MOTOR' }, fraseDoTipoForaDoMotor(tiposDaEmpresa))
    else { tipo = 'correr'; tipoDito = false }
    if (ditos.semRepresentacao) return falta({ motivo: 'DITO_SEM_REPRESENTACAO' }, FRASE_DITO_SEM_REPRESENTACAO)
    if (tipo === null) return falta({ motivo: 'JANELA_SEM_TIPO' }, fraseDaJanelaSemTipo(tiposDaEmpresa))
    // fora do correr, o natural é UM; outro número de módulos dito não tem padrão (o modelo decide)
    const comModulos = tipo !== TIPO_DE_DUAS_FOLHAS
    if (comModulos && ditos.modulos !== null && ditos.modulos !== naturalDaQuantidade(tipo)) {
        // as que existem com módulos variáveis ou exatamente os ditos, com os extras ditos: a divisão é o que se pergunta (o modelo também pode)
        const opcoes = daLinhaDita(doCaminho, doItem).map((c) => ({ c, a: atributosDaDescricao(c) }))
            .filter(({ a }) => a.tipo === tipo && (a.abertura === abertura || (a.abertura === null && (abertura === 'janela' || tipo === 'fixo')))
                && (a.modulos === 'variavel' || a.modulos === ditos.modulos || a.modulos === null)
                && mesmosExtras(semModulacao(a.extras), semModulacao(ditos.extras)))
            .map(({ c }) => c)
        if (opcoes.length === 0) tecnico(`modulos_ditos: não há tipologia deste tipo com ${ditos.modulos} módulos no motor; a tipologia precisa ser cadastrada`)
        return falta({ motivo: 'MODULOS_DITOS' }, fraseDosModulosDitos(ditos.modulos, nomesDasOpcoes(opcoes), familia))
    }

    const folhasPedidas = ditos.folhas ?? naturalDaQuantidade(tipo)
    // A LINHA DE PRODUTO DITA (18/11/2026): "Linha: Wolff PVC – Europa 60" no bloco do item deixa só as candidatas dessa linha
    const comAtributos = daLinhaDita(doCaminho, doItem).map((c) => ({ c, a: atributosDaDescricao(c) }))
    // A TRAVESSA PELO CÓDIGO NÃO É EXTRA DA DESCRIÇÃO (21/12/2026: "item 11 é porta de giro com travessa" não achava candidata — a VEZA diz a
    // travessa no fim do código, ST/CT, e não na descrição): sem candidata que a descreva, e com o par ST/CT no motor, quem decide é a regra da travessa
    if (ditos.extras.has('modulação de travessa') && !comAtributos.some(({ a }) => a.extras.has('modulação de travessa'))
        && comAtributos.some(({ c }) => /CT$/i.test(c.tipologia)) && comAtributos.some(({ c }) => /ST$/i.test(c.tipologia))) {
        ditos = { ...ditos, extras: new Set([...ditos.extras].filter((e) => e !== 'modulação de travessa')) }
    }
    // o tipo, a abertura e a QUANTIDADE (folhas ou módulos) — os extras vêm depois, em três passos
    const doTipoTodos = comAtributos.filter(({ a }) =>
        a.tipo === tipo
        // porta nunca vira janela, janela nunca vira porta; a maxim-ar (sem abertura na descrição) é o natural só da JANELA
        // (05/11/2026: "a janela cujo trecho diz só o tipo maxim-ar"). O FIXO É FIXO (dono do produto, 16/12/2026: "se for fixo é fixo"): o fixo
        // "superior à porta" diz porta na linha, e não existe porta fixa — o fixo sem abertura na descrição serve a qualquer abertura
        && (a.abertura === abertura || (a.abertura === null && (abertura === 'janela' || tipo === 'fixo')))
        // as folhas: as ditas, ou o natural (correr 2, o resto 1). A candidata que não descreve folhas (maxim-ar, fixo) só aceita "1 folha"
        // dita — outro número dito nela nunca é ignorado em silêncio
        && (a.folhas === folhasPedidas || (a.folhas === null && (ditos.folhas === null || ditos.folhas === 1)))
        // os módulos: o natural é um (o vertical fixo "01", ou nenhum fixado); o número variável na descrição ("V") não é o natural
        && (!comModulos || a.modulos === null || a.modulos === naturalDaQuantidade(tipo)))
    // a SÉRIE dita (15/12/2026), entre as que já são do tipo: "Belíssima 65" escolhe a janela de correr da 65; o fixo da Belíssima continua
    // A SÉRIE DE OUTRO ITEM NÃO É DESTE (dono do produto, 16/12/2026, o caso Anderson): "Belíssima 65" na linha do item 5 não diz a série do item 1,
    // que só diz "Linha 25". Do pedido inteiro valem só as linhas GERAIS (sem medida e sem número de item: "em alumínio Belíssima 65"). Antes do item,
    // a série que o vendedor deu PARA ELE na resposta à pergunta da série; depois do item, a que deu para todos
    const gerais = textosDoPedido.join('\n').split('\n').filter((l) => l.trim() !== '' && medidasDaLinha(l).length === 0 && !LINHA_DE_ITEM.test(semAcento(l)))
    const textosDaSerie = [...(seriesDitas.doItem ? [`serie ${seriesDitas.doItem}`] : []), textosDoCaminho[0], ...(seriesDitas.geral ? [`serie ${seriesDitas.geral}`] : []), gerais.join('\n')]
    const daSerie = daSerieDita(doTipoTodos.map(({ c }) => c), textosDaSerie)
    let doTipo = doTipoTodos.filter(({ c }) => daSerie.includes(c))
    // A BANDEIRA DITA TEM TIPO (30/12/2026, a J2 "MAXIM-AR / FIXO"): a fixa não é a bandeira maxim-ar, nem o contrário. Só tira a que contradiz, e
    // só quando sobra alguma
    const bandeiraDita = ditos.extras.has('bandeira') ? tipoDaBandeira(texto) ?? (bandeiraDoFixo ? 'fixa' : null) : null
    if (bandeiraDita !== null) {
        const conferem = doTipo.filter(({ c }) => { const b = tipoDaBandeira(c.descricao ?? ''); return b === null || b === bandeiraDita })
        if (conferem.length > 0) doTipo = conferem
    }

    const esquadria = `${abertura} ${TIPO_NA_FRASE[tipo] ?? tipo} de ${quantidadeNaFrase(doTipo.length ? doTipo[0].a : null, folhasPedidas)}`
    // de quem se fala quando a LINHA se pergunta: "O maxim-ar é Linha 30 ou Suprema?" (02/12/2026, pedido 0100)
    const sujeito = tipo === 'maxim-ar' ? 'O maxim-ar' : tipo === 'fixo' ? 'O fixo' : `${abertura === 'porta' ? 'A porta' : 'A janela'} ${TIPO_NA_FRASE[tipo] ?? tipo}`
    const decidirC = (restantes: ReadonlyArray<{ c: CandidatoDeTipologia; a: AtributosDaTipologia }>) => decidir(restantes, item, explicar, oferecer, respostaDoVendedor, sujeito)
    // os atributos da escolhida, com a origem de cada um: o que o trecho disse, ou o natural da regra
    const tipoEscolhido = tipo
    const comRastro = (d: DecisaoDoPadrao): DecisaoDoPadrao => {
        if (!('tipologia' in d)) return d
        const escolhida = doTipo.find(({ c }) => c.tipologia === d.tipologia)
        if (escolhida === undefined) return d
        const a = escolhida.a
        // OS PANOS DITOS (13/11/2026): conferem com a natureza da escolhida (absorvidos e escritos), contradizem (pergunta), ou ela nada afirma
        const panosDela = ditos.panos === null ? null : panosDaNatureza(escolhida.c, variaveisDe(escolhida.c))
        if (ditos.panos !== null && panosDela === null) return { motivo: 'DITO_SEM_REPRESENTACAO' }
        if (ditos.panos !== null && panosDela !== null && ditos.panos !== panosDela) {
            return { motivo: 'CONTRADIZ_A_TIPOLOGIA', tipologia: escolhida.c.tipologia, descricao: nomesDasTipologias([escolhida.c])[0], dito: emPanos(ditos.panos), natureza: emPanos(panosDela) }
        }
        const origem = (dito: boolean): OrigemDoAtributo => (dito ? 'dito' : 'padrao_da_tipologia')
        const lista: AtributoAssumido[] = [
            { atributo: 'abertura', valor: abertura, origem: 'dito' },
            { atributo: 'tipo', valor: tipoEscolhido, origem: origem(tipoDito) },
        ]
        if (a.folhas !== null) lista.push({ atributo: 'folhas', valor: String(a.folhas), origem: origem(ditos.folhas !== null) })
        else if (a.modulos !== 'variavel') lista.push({ atributo: 'modulos', valor: String(a.modulos ?? naturalDaQuantidade(tipoEscolhido)), origem: origem(ditos.modulos !== null) })
        for (const e of EXTRAS_DO_CONSIDERADO) lista.push({ atributo: e, valor: a.extras.has(e) ? 'com' : 'sem', origem: origem(ditos.extras.has(e)) })
        for (const e of a.extras) if (!(EXTRAS_DO_CONSIDERADO as readonly string[]).includes(e)) lista.push({ atributo: e, valor: 'com', origem: origem(ditos.extras.has(e)) })
        if (ditos.panos !== null && panosDela !== null) lista.push({ atributo: 'panos', valor: String(panosDela), origem: 'dito' })
        registrar(lista)
        return d
    }

    // A LINHA PADRÃO (19/11/2026): a escolhida fora da EUROPA 60 que tem a mesma tipologia na 60, cabendo a medida, vira a da 60
    const naLinhaPadrao = (d: DecisaoDoPadrao): DecisaoDoPadrao =>
        ('tipologia' in d ? { tipologia: tipologiaPrincipal(d.tipologia, comAtributos.map(({ c }) => c), item, texto) ?? d.tipologia } : d)
    // 1) EXATAMENTE os extras ditos — o natural de todos é não ter, e a modulação conta (a maxim-ar lisa é a DP-01, sem rótulo nenhum — e,
    //    pela linha padrão, a DP-128 da EUROPA 60 quando a medida cabe nela)
    let exatas = doTipo.filter(({ a }) => mesmosExtras(a.extras, ditos.extras))
    // UM MÓDULO É O NATURAL (dono do produto, 11/11/2026; 30/12/2026, a J2): sem módulos ditos, entre as de extras iguais, a que a descrição fixa em
    // UM vence a de "N" módulos
    if (comModulos && (ditos.modulos === null || ditos.modulos === 1) && exatas.some(({ c }) => modulosHorizontaisDaDescricao(c.descricao) === 1)) {
        exatas = exatas.filter(({ c }) => modulosHorizontaisDaDescricao(c.descricao) !== 'variavel')
    }
    if (exatas.length > 0) return comRastro(naLinhaPadrao(decidirC(exatas)))

    // 2) a MODULAÇÃO como rótulo: as que têm os extras ditos e só diferem pelo rótulo da divisão
    const modulacaoDita = [...ditos.extras].filter(ehModulacao)
    const porModulacao = doTipo.filter(({ a }) => mesmosExtras(semModulacao(a.extras), semModulacao(ditos.extras)) && modulacaoDita.every((e) => a.extras.has(e)))
    // a) uma só: ela é a escolha, qualquer que seja o rótulo (o fixo de 1 módulo: só a DP-143)
    if (porModulacao.length === 1) return comRastro(naLinhaPadrao(decidirC(porModulacao)))
    if (porModulacao.length > 1) {
        const outrosExtras = [...semModulacao(ditos.extras)]
        const rotulos = porModulacao.map(({ a }) => [...a.extras].filter(ehModulacao).map((e) => ROTULO_DA_MODULACAO[e] ?? e).join(' e '))
        // b) com extra dito e uma modulação diferente em cada: a divisão é atributo do extra, e se pergunta
        if (outrosExtras.length > 0 && new Set(rotulos).size === porModulacao.length && rotulos.every((r) => r !== '')) {
            return { motivo: 'MODULACAO', candidatas: porModulacao.map(({ c }) => c.tipologia), opcoes: rotulos, esquadria, extras: outrosExtras }
        }
        // c) UM MÓDULO SÓ (dono do produto, 18/11/2026, medido no motor 259035a9): "maxim-ar de UM módulo só pode ter um caminho". As peças que
        //    distinguem a coluna/tala (DP-128, variável PM) da travessa soldada (DP-132, SE76N + reforço) têm quantidade (N-1), e o marco é 2 nas
        //    duas: com N=1 a lista de peças sai IDÊNTICA, e perguntar é só atrito. A escolha é a primeira do motor em que a medida cabe; nenhuma
        //    cabendo é LIMITES. Com N>=2 (dito) a regra já parou antes, em MODULOS_DITOS, e o modelo pergunta: aí são produtos diferentes
        if (outrosExtras.length === 0 && (ditos.modulos === null || ditos.modulos === 1) && porModulacao.every(({ a }) => a.modulos === null || a.modulos === 1)) {
            const cabem = porModulacao.filter(({ c }) => cabeNosLimites(c, item))
            // nenhuma cabe: a autorização é pedida para a PRIMEIRA do motor — a mesma ordem que escolhe entre as que cabem
            if (cabem.length === 0) { oferecer(porModulacao[0].c, porModulacao.map(({ c }) => c)); return falta({ motivo: 'LIMITES' }, fraseDoForaDoLimite(item, porModulacao.map(({ c }) => c))) }
            return comRastro(naLinhaPadrao({ tipologia: cabem[0].c.tipologia }))
        }
        // d) sem extra dito (ou nada que as distinga): falta nomeada
        return { motivo: 'SEM_NATURAL', atributos: ['modulação'], candidatas: porModulacao.map(({ c }) => c.tipologia), descricoes: nomesDasOpcoes(porModulacao.map(({ c }) => c)) }
    }

    // 3) LACUNA DO MOTOR: a esquadria só existe com extras A MAIS do que foi dito — nomeia a falta e as que existem; nunca outra quantidade
    const comMais = doTipo.filter(({ a }) => [...ditos.extras].every((e) => a.extras.has(e)))
    if (comMais.length > 0) {
        const existentes = [...new Set(comMais.map(({ a }) => [...a.extras].filter((e) => !ditos.extras.has(e)).join(' e ')))]
        tecnico(`lacuna: o motor só tem ${esquadria} com extras a mais (${existentes.join('; ')}); a tipologia precisa ser cadastrada`)
        return { motivo: 'LACUNA', esquadria, extrasDitos: [...ditos.extras], existentes, familia }
    }
    tecnico(avisoTecnicoDaSemCandidata(esquadria, [...ditos.extras]))
    return falta({ motivo: 'SEM_CANDIDATA' }, fraseDaSemCandidata(esquadria, [...ditos.extras], familia))
}

/**
 * A LINHA DE PRODUTO DITA NO BLOCO DO ITEM (dono do produto, 18/11/2026): o caso Daiane escreveu "Linha: Wolff PVC – Europa 60", e a regra
 * escolhia a DP-01 (DESIGN) por ser a única maxim-ar sem rótulo. A parte que DISTINGUE cada linha do motor (sem as palavras que todas têm —
 * "PVC WOLFF") é procurada como expressão inteira no bloco do item. Exatamente UMA linha dita: só as candidatas dela. Nenhuma ou mais de uma:
 * a lista fica como estava (nunca se escolhe uma linha que não foi dita). Só o bloco da FICHA conta — fora dela, nada muda.
 */
/** A linha do caminho do organograma ("LINHA 25 (BELÍSSIMA) › 40" → "LINHA 25 (BELÍSSIMA)"). */
export const linhaDoCaminho = (caminho: string): string => caminho.split(' › ')[0]
/** A série do caminho, quando a árvore tem (alumínio); null no PVC. */
export const serieDoCaminho = (caminho: string): string | null => caminho.split(' › ')[1] ?? null

/**
 * O CAMINHO DITO (dono do produto, 15/12/2026). O caso: "em alumínio Belíssima 65 preto" e, nos itens da ficha, três fixos — o código perguntou entre
 * os sete fixos do VEZA (Linha 25, três da 30, Romana, 42), porque a linha do arquivo do motor é a mesma para todos ("VEZA | FIXO"). O organograma
 * sabe: o fixo da Belíssima é um só. Aqui o vendedor diz a LINHA pelo nome comercial ("Belíssima", "Romana", "Design"), pelo número ("linha 30"),
 * ou pelo nome com o número quando o nome se repete ("Europa 60"); e a SÉRIE pelo número depois do nome ou de "série" ("Belíssima 65", "série 40").
 * Os textos vão do mais próximo ao mais largo (o do item antes do pedido): o primeiro que diz EXATAMENTE UMA linha decide. A série só filtra
 * quando sobra alguma candidata nela (os fixos da Belíssima têm a série FIXO; o "65" do pedido é das janelas). Filtro que zeraria a lista não se
 * aplica: nunca se inventa recusa. INDEPENDENTES nunca é dita. Com uma linha só entre as candidatas, nada se filtra (a sem caminho não sai).
 */
export function doCaminhoDito<C extends Pick<CandidatoDeTipologia, 'caminho'>>(candidatos: readonly C[], textos: readonly string[]): readonly C[] {
    // INDEPENDENTES não se diz: sem "LINHA" no nome, nem número nem nome casam (`partesDaLinha` devolve os dois nulos)
    const linhas = [...new Set(candidatos.map((c) => (c.caminho ? linhaDoCaminho(c.caminho) : null)).filter((l): l is string => l !== null))]
    if (linhas.length < 2) return candidatos
    const partes = partesDaLinha
    const nomes = linhas.map((l) => partes(l).nome).filter((n): n is string => n !== null)
    const escapa = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
    const casa = (linha: string, texto: string): boolean => {
        const { numero, nome } = partes(linha)
        if (numero !== null && new RegExp(`\\blinha\\s*${numero}\\b`).test(texto)) return true
        if (nome === null) return false
        if (nomes.filter((n) => n === nome).length === 1 && new RegExp(`\\b${escapa(nome)}\\b`).test(texto)) return true
        return numero !== null && new RegExp(`\\b${escapa(nome)}\\s*${numero}\\b`).test(texto)
    }
    for (const bruto of textos) {
        const texto = semAcento(bruto)
        if (texto.trim() === '') continue
        const ditas = linhas.filter((l) => casa(l, texto))
        if (ditas.length !== 1) continue
        // a linha dita é a de alguma candidata (a lista de linhas vem delas): o filtro nunca zera a lista
        return candidatos.filter((c) => c.caminho && linhaDoCaminho(c.caminho) === ditas[0])
    }
    return candidatos
}

/** O nome e o número da linha do organograma, sem acento ("LINHA 25 (BELÍSSIMA)" → 25, "belissima"; "LINHA DESIGN" → sem número, "design"). */
function partesDaLinha(linha: string): { numero: string | null; nome: string | null } {
    const comNumero = /^linha\s+(\d+)(?:\s*\((.+)\))?$/.exec(semAcento(linha).trim())
    if (comNumero) return { numero: comNumero[1], nome: comNumero[2]?.trim() ?? null }
    const soNome = /^linha\s+(.+)$/.exec(semAcento(linha).trim())
    return { numero: null, nome: soNome ? soNome[1].trim() : null }
}

/**
 * A SÉRIE DITA (15/12/2026), escolhida DEPOIS do tipo: "Belíssima 65" é da janela de correr; o fixo da Belíssima tem a série FIXO, e o "65" não o
 * tira. Entre as candidatas que já são do tipo do item, a série dita pelo número depois do nome da linha, de "série" ou de "linha N"
 * ("belíssima 65", "série 40", "linha 25 65") deixa só as dela — no primeiro texto (o item antes do pedido) que diz exatamente uma série que
 * alguma delas tem. Nenhuma ou mais de uma: a lista como veio.
 */
export function daSerieDita<C extends Pick<CandidatoDeTipologia, 'caminho'>>(candidatos: readonly C[], textos: readonly string[]): readonly C[] {
    const comSerie = candidatos.filter((c) => c.caminho && /^\d+$/.test(serieDoCaminho(c.caminho) ?? ''))
    if (new Set(comSerie.map((c) => serieDoCaminho(c.caminho as string))).size < 2) return candidatos
    const escapa = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
    const dita = (c: C, texto: string): boolean => {
        const serie = serieDoCaminho(c.caminho as string) as string
        const { numero, nome } = partesDaLinha(linhaDoCaminho(c.caminho as string))
        const antes = ['serie', ...(nome ? [escapa(nome)] : []), ...(numero ? [`linha\\s*${numero}`] : [])]
        return antes.some((a) => new RegExp(`\\b${a}\\s*${serie}\\b`).test(texto))
    }
    for (const bruto of textos) {
        const texto = semAcento(bruto)
        const ditas = [...new Set(comSerie.filter((c) => dita(c, texto)).map((c) => serieDoCaminho(c.caminho as string)))]
        if (ditas.length === 1) return comSerie.filter((c) => serieDoCaminho(c.caminho as string) === ditas[0])
    }
    return candidatos
}

/** A série dita na resposta à pergunta da série: a do item (pelo número) e a de todos. */
export type SeriesDitas = { doItem: string | null; geral: string | null }
export const SEM_SERIES_DITAS: SeriesDitas = { doItem: null, geral: null }
/** A linha que é de um item: começa pelo número dele ("5)", "Item 05", "3 -"). */
const LINHA_DE_ITEM = /^\s*(?:item\s*)?\d+\s*[).:\-–]/

/**
 * As séries em dúvida (16/12/2026): entre as candidatas que CABEM na medida (nenhuma cabendo, entre todas), as séries numéricas de uma linha só.
 * Duas ou mais: a dúvida, com a linha e as séries. Uma série, linhas diferentes, ou sem caminho: null (a decisão segue pelas regras de sempre).
 *
 * A DÚVIDA NÃO É MAIS PERGUNTA (dono do produto, 30/12/2026: "Assumir a 40"; e antes, no mesmo dia: "Por padrão ele já começa na linha de 40. Caso
 * seja de 65, vai ser informado"): o motivo `SERIE` continua saindo daqui, mas a conversa ASSUME a menor série que comporta a medida
 * (`tipologiaAssumida`, pela ordem de `compararPelaLinhaMenor`: 40 antes de 58, 65, 80) e diz qual — substitui a pergunta única da série das
 * decisões de 16/12 e 20/12/2026. A série dita (`daSerieDita`) continua prevalecendo.
 */
export function seriesEmDuvida<C extends Pick<CandidatoDeTipologia, 'tipologia' | 'caminho' | 'larg_min_mm' | 'larg_max_mm' | 'alt_min_mm' | 'alt_max_mm'>>(
    candidatas: readonly C[], item: Pick<ItemDoLevantamento, 'largura_mm' | 'altura_mm'>): { linha: string; series: string[]; candidatas: string[] } | null {
    const comSerie = candidatas.filter((c) => c.caminho && /^\d+$/.test(serieDoCaminho(c.caminho) ?? ''))
    // as que cabem; nenhuma cabendo, todas — a série se pergunta do mesmo jeito, e o limite fica para depois do "sim"
    const cabendo = comSerie.filter((c) => cabeNosLimites(c, item))
    const cabem = cabendo.length ? cabendo : comSerie
    const linhas = new Set(cabem.map((c) => linhaDoCaminho(c.caminho as string)))
    if (linhas.size !== 1) return null
    const series = [...new Set(cabem.map((c) => serieDoCaminho(c.caminho as string) as string))].sort((a, b) => Number(a) - Number(b))
    return series.length < 2 ? null : { linha: [...linhas][0], series, candidatas: cabem.map((c) => c.tipologia) }
}

/**
 * As candidatas que só a SÉRIE separa (dono do produto, 20/12/2026): todas no organograma, na mesma linha, em duas séries ou mais. A linha e as
 * séries, em ordem; null em qualquer outro caso (uma sem caminho, linhas diferentes, uma série só).
 */
export function seriesDasCandidatas(candidatas: readonly string[], candidatos: ReadonlyArray<Pick<CandidatoDeTipologia, 'tipologia' | 'caminho'>>): { linha: string; series: string[] } | null {
    const caminhos = candidatas.map((t) => candidatos.find((c) => c.tipologia === t)?.caminho ?? null)
    if (caminhos.length < 2 || caminhos.some((c) => c === null || !/^\d+$/.test(serieDoCaminho(c) ?? ''))) return null
    const linhas = new Set(caminhos.map((c) => linhaDoCaminho(c as string)))
    if (linhas.size !== 1) return null
    const series = [...new Set(caminhos.map((c) => serieDoCaminho(c as string) as string))].sort((a, b) => Number(a) - Number(b))
    return series.length < 2 ? null : { linha: [...linhas][0], series }
}

/** O nome da linha como o vendedor fala: "LINHA 25 (BELÍSSIMA)" → "Belíssima"; "LINHA 30" → "Linha 30". */
export function linhaParaOVendedor(linha: string): string {
    const nome = /\(([^)]+)\)/.exec(linha)?.[1]
    const cap = (t: string) => t.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase())
    return nome ? cap(nome.trim()) : cap(linha.trim())
}

/** O fim fixo da pergunta da série: é por ele que o turno seguinte sabe que a mensagem do vendedor responde a ela. */
const ouLista = (xs: readonly string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ou ${xs[xs.length - 1]}`)
/**
 * A pergunta da etapa 1 é reconhecida por ELA MESMA (dono do produto, 17/12/2026, mandou tirar "Se algum item for de outra série…" e "Com a sua
 * resposta, eu fecho o levantamento."): termina em "Considero a série … ?" ou em "como ele é/eles são na obra?". É por isso que o turno seguinte
 * continua na etapa 1. Os fins antigos ainda valem, para a pergunta enviada antes da troca.
 */
const FINS_ANTIGOS = ['Com a sua resposta, eu fecho o levantamento.', 'Se algum item for de outra série, me diga o número dele.']
/** Os itens que a pergunta da etapa 1 citou: "O item 11 (1.000 x 2.300): como ele é na obra?" → [11]; "Os itens 3 (…) e 11 (…)" → [3, 11]. */
export function itensDaPergunta(saida: string): number[] {
    const ordens: number[] = []
    for (const m of saida.matchAll(/\b[Ii]te(?:m|ns) ([^:\n]+):\s*(?:como (?:ele é|eles são) na obra|é [^\n]+\?$)/gm)) for (const n of m[1].matchAll(/(?:^|,|\be\b)\s*(\d+)/g)) ordens.push(Number(n[1]))
    return ordens
}
/**
 * As opções numa frase só: as palavras que todas têm no começo e no fim são ditas uma vez, e o que muda vai no meio — "lambri duplo 100 mm",
 * "lambri duplo 155 mm" → "lambri duplo 100, 155 ou 210 mm". Sem nada em comum, a lista como está.
 */
export function opcoesEmUmaFrase(opcoes: readonly string[]): string {
    // sem os parênteses: "(sem travessa)" e "(com travessa)" dividem o "travessa"
    const ps = opcoes.map((o) => o.replace(/[()]/g, ' ').split(/\s+/).filter((w) => w !== ''))
    const menor = Math.min(...ps.map((p) => p.length))
    let ini = 0
    while (ini < menor - 1 && ps.every((p) => p[ini] === ps[0][ini])) ini += 1
    let fim = 0
    while (fim < menor - ini - 1 && ps.every((p) => p[p.length - 1 - fim] === ps[0][ps[0].length - 1 - fim])) fim += 1
    if (ini === 0 && fim === 0) return ouLista([...opcoes])
    const meios = ps.map((p) => p.slice(ini, p.length - fim).join(' '))
    // A ESCOLHA PRIMEIRO quando o que muda são palavras e o comum é longo (22/12/2026, o item 3 do Felipe: "é porta integrada simples ou dupla 02
    // folhas de correr - belíssima 40?" foi lido como "é porta integrada?" e respondido "Sim"): "simples ou dupla (porta integrada 02 folhas…)".
    // Número ou código no meio ("lambri duplo 100, 155 ou 210 mm", "PGX-100A ou PGX-101B") e comum curto ("porta sem ou com travessa") ficam como estavam
    const comum = [...ps[0].slice(0, ini), ...ps[0].slice(ps[0].length - fim)]
    if (comum.length >= 4 && !meios.some((m) => /\d/.test(m))) return `${ouLista(meios)} (${comum.join(' ')})`
    return [ps[0].slice(0, ini).join(' '), ouLista(meios), ps[0].slice(ps[0].length - fim).join(' ')].filter((x) => x !== '').join(' ')
}
/** A pergunta da troca de série que não alcançou todos os itens (17/12/2026): o PDF só sai depois dela. */
export const FICA_ASSIM = 'Fica assim?'
export function ehPerguntaDaEtapaUm(saida: string): boolean {
    const t = saida.trim()
    return /considero a s[ée]rie [^?\n]+\?$/i.test(t) || /como (?:ele é|eles são) na obra(?: — [^\n]+)?\?$/.test(t) || /^Item \d+[^:\n]*: é [^\n]+\?$/m.test(t.split('\n').pop() ?? '') || t.endsWith(FICA_ASSIM) || FINS_ANTIGOS.some((f) => t.endsWith(f))
}
/** O vidro da maioria dos itens (mais da metade dos que têm vidro), como o vendedor fala: "VIDRO TEMPERADO INCOLOR 06MM" → "vidro temperado incolor 6 mm". */
export function vidroDaMaioria(vidros: ReadonlyArray<string | null>): string | null {
    const ditos = vidros.filter((v): v is string => typeof v === 'string' && v.trim() !== '')
    const vezes = new Map<string, number>()
    for (const v of ditos) vezes.set(v, (vezes.get(v) ?? 0) + 1)
    const [mais] = [...vezes].sort((a, b) => b[1] - a[1])
    if (!mais || mais[1] * 2 <= ditos.length) return null
    return mais[0].toLowerCase().replace(/\b0*(\d+)\s*mm\b/, '$1 mm').replace(/^(?!vidro)/, 'vidro ')
}

/**
 * A PERGUNTA DA ETAPA 1, ANTES DO ARQUIVO (dono do produto, 16 e 17/12/2026: "é proibido sair o item sem uma tipologia [...] uma conversa bem curta e
 * direta [...] Eu considero linha Belíssima, 40 ou 65 [...] vidro temperado 6 mm na maioria. Posso seguir desse modelo? [...] Não descrevendo item
 * por item [...] como se fosse uma conversa informal do vendedor com a secretária"): UMA mensagem — a linha, o vidro da maioria e a série numa
 * frase só; os itens que não fecharam, numa frase só, pelo número e pela medida. O levantamento sai uma vez só, depois de tudo respondido.
 */
export function fraseDaEtapaUm(duvidas: ReadonlyArray<{ linha: string; series: readonly string[] }>,
    itens: ReadonlyArray<{ ordem: number; largura_mm: number | null; altura_mm: number | null; opcoes?: readonly string[] }>, vidro: string | null = null): string {
    const partes: string[] = []
    const linhas = new Map<string, Set<string>>()
    for (const d of duvidas) { if (!linhas.has(d.linha)) linhas.set(d.linha, new Set()); for (const x of d.series) linhas.get(d.linha)!.add(x) }
    const ordenadas = (xs: Set<string>) => ouLista([...xs].sort((a, b) => Number(a) - Number(b)))
    for (const [l, xs] of linhas) partes.push(`Vou montar na linha ${linhaParaOVendedor(l)}${vidro ? `, com ${vidro}` : ''}. Considero a série ${ordenadas(xs)}?`)
    const mm = (n: number | null) => (n === null ? '?' : n.toLocaleString('pt-BR'))
    const comMedida = (i: { ordem: number; largura_mm: number | null; altura_mm: number | null }) =>
        `${i.ordem}${i.largura_mm !== null || i.altura_mm !== null ? ` (${mm(i.largura_mm)} x ${mm(i.altura_mm)})` : ''}`
    // o item com opções no motor é perguntado sozinho, com elas; os sem opção, juntos, como antes
    const comOpcoes = itens.filter((i) => (i.opcoes?.length ?? 0) >= 2)
    const abertos = itens.filter((i) => (i.opcoes?.length ?? 0) < 2)
    if (abertos.length === 1) partes.push(`${partes.length ? 'E o' : 'O'} item ${comMedida(abertos[0])}: como ele é na obra?`)
    else if (abertos.length > 1) partes.push(`${partes.length ? 'E os' : 'Os'} itens ${eListaE(abertos.map(comMedida))}: como eles são na obra?`)
    // INFORMAL E DIRETA (dono do produto, 18/12/2026): "Item 11 (1.000 x 2.300): é lambri duplo 100, 155 ou 210 mm?" — o que as opções têm em
    // comum é dito uma vez, e só o que muda vira a escolha
    for (const i of comOpcoes) partes.push(`Item ${comMedida(i)}: é ${opcoesEmUmaFrase(i.opcoes as string[])}?`)
    return partes.join('\n')
}

/** A pergunta da série, antes do levantamento: uma linha por linha de produto em dúvida, e o fim fixo uma vez. */
export function fraseDaSerie(duvidas: ReadonlyArray<{ linha: string; series: readonly string[] }>): string {
    const vistas = new Map<string, Set<string>>()
    for (const d of duvidas) { if (!vistas.has(d.linha)) vistas.set(d.linha, new Set()); for (const x of d.series) vistas.get(d.linha)!.add(x) }
    const linhas = [...vistas].map(([l, xs]) => `Na linha ${linhaParaOVendedor(l)}, considero a série ${ouLista([...xs].sort((a, b) => Number(a) - Number(b)))}?`)
    return linhas.join('\n')
}

/** As séries que a pergunta da série ofereceu, lidas do texto enviado ("considero a série 40 ou 65?"), sem repetir. */
export function seriesDaPergunta(pergunta: string): string[] {
    const series = [...pergunta.matchAll(/considero a s[ée]rie ([^?]+)\?/gi)].flatMap((m): string[] => [...(m[1].match(/\d+/g) ?? [])])
    return [...new Set(series)]
}

/**
 * A RESPOSTA À PERGUNTA DA SÉRIE (dono do produto, 16/12/2026: "Eu vou considerar a linha 40 para tudo, mas menos tal e tal item"): lida pelo
 * código, sem o modelo. Cada trecho (separado por ponto, ponto e vírgula, quebra de linha, "menos", "exceto", "fora", "salvo", "mas") com UMA série
 * conhecida vale para os itens que ele cita pelo número, ou, sem número, para todos. O trecho com itens e sem série, havendo duas séries e a de todos
 * dita, é da outra ("40 para tudo, menos o 3"). Número que é série não é item.
 */
export function seriesDaResposta(textoCru: string, series: readonly string[]): { geral: string | null; porItem: Map<number, string>; semSerie: Set<number> } {
    // a resposta por áudio vem por extenso ("quarenta, exceto o cinco e o dez"): os números das séries e dos itens viram algarismos
    let texto = semAcento(textoCru)
    for (const [de, para] of [...SERIES_POR_EXTENSO, ...ITENS_POR_EXTENSO]) texto = texto.replace(de, para)
    const porItem = new Map<number, string>()
    let geral: string | null = null
    // cada "item N" abre um trecho (17/12/2026: "item 5 e 10 é 65, item 11 é porta pivotante" — o 11 não é 65)
    const trechos = texto.split(/[.;\n]|\b(?=menos\b|exceto\b|fora\b|salvo\b|mas\b)|(?<=\D)\b(?=ite(?:m|ns)\b)/)
    const pendentes: number[][] = []
    const citados: number[] = []
    for (const t of trechos) {
        const ditas = series.filter((x) => new RegExp(`(^|[^\\d])${x}(?![\\d])`).test(t))
        const itens = [...t.matchAll(/\d+/g)].map((m) => m[0]).filter((n) => !series.includes(n)).map(Number).filter((n) => n > 0 && n < 1000)
        // o item citado num trecho sem série só ganha a OUTRA série quando o trecho é a exceção ("menos o 5 e o 10"); citado por outra razão
        // ("o 11 é porta pivotante"), ele fica como está (17/12/2026, o caso Anderson)
        if (ditas.length !== 1) {
            if (ditas.length === 0 && itens.length) { if (/^\s*(menos|exceto|fora|salvo|mas)\b/.test(t)) pendentes.push(itens); else citados.push(...itens) }
            continue
        }
        if (itens.length) for (const n of itens) porItem.set(n, ditas[0])
        else if (geral === null) geral = ditas[0]
    }
    const outra = geral !== null && series.length === 2 ? series.find((x) => x !== geral) ?? null : null
    if (outra) for (const lista of pendentes) for (const n of lista) if (!porItem.has(n)) porItem.set(n, outra)
    // os itens citados num trecho sem série ("menos o 6") e que não ganharam série: a exceção que fica como está
    const semSerie = new Set([...pendentes.flat(), ...citados].filter((n) => !porItem.has(n)))
    return { geral, porItem, semSerie }
}

/** Os números de item por extenso, até vinte (a transcrição do áudio: "exceto o cinco e o dez"). */
const ITENS_POR_EXTENSO: ReadonlyArray<[RegExp, string]> = ([
    ['dezesseis', '16'], ['dezessete', '17'], ['dezoito', '18'], ['dezenove', '19'], ['vinte', '20'], ['onze', '11'], ['doze', '12'], ['treze', '13'],
    ['quatorze', '14'], ['catorze', '14'], ['quinze', '15'], ['dez', '10'], ['um', '1'], ['dois', '2'], ['tres', '3'], ['quatro', '4'], ['cinco', '5'],
    ['seis', '6'], ['sete', '7'], ['oito', '8'], ['nove', '9'],
] as const).map(([p, n]) => [new RegExp(`\\b${p}\\b`, 'g'), n] as [RegExp, string])
/** Os números por extenso que a transcrição do áudio escreve ("sessenta e cinco") e as séries usam. */
const SERIES_POR_EXTENSO: ReadonlyArray<[RegExp, string]> = [
    [/\bcento e vinte e cinco\b/g, '125'], [/\bsessenta e cinco\b/g, '65'], [/\bcinquenta e oito\b/g, '58'], [/\bquarenta\b/g, '40'],
    [/\bsessenta\b/g, '60'], [/\boitenta\b/g, '80'], [/\bcem\b/g, '100'],
]
/** A descrição da tipologia sem o número da série: a "mesma esquadria" em outra série tem a mesma chave. */
function chaveSemSerie(c: Pick<CandidatoDeTipologia, 'descricao' | 'caminho'>): string {
    const serie = c.caminho ? serieDoCaminho(c.caminho) ?? '' : ''
    let t = semAcento(c.descricao ?? '')
    if (serie) t = t.replace(new RegExp(`\\b${serie}\\b`, 'g'), ' ')
    // o NOME da linha sai também (17/12/2026, o caso Anderson: a BL65-PCI202 tem a descrição cortada no motor, "… 01 PARA TELA - ", e a BL40-PCI202 a
    // inteira, "… 01 PARA TELA - BELÍSSIMA 40": sem o nome, as duas são a mesma tipologia em séries diferentes)
    const nome = c.caminho ? /\(([^)]+)\)/.exec(linhaDoCaminho(c.caminho))?.[1] : undefined
    if (nome) for (const w of semAcento(nome).match(/[a-z]{4,}/g) ?? []) t = t.replace(new RegExp(`\\b${w}\\b`, 'g'), ' ')
    return t.replace(/[^a-z0-9]+/g, ' ').trim()
}
export type TrocaDeSerie = {
    trocados: Array<{ ordem: number; de: string; para: string; serie: string }>
    /** Sem a irmã exata na série: a MAIS PARECIDA dela (dono do produto, 16/12/2026: "caso ele não tenha nessa série, ele tem que pegar algo similar ou mais próximo"). */
    aproximados: Array<{ ordem: number; de: string; para: string; serie: string; descricao: string }>
    semIrma: Array<{ ordem: number; tipologia: string; serie: string }>
}
/** As palavras da chave sem a série: a semelhança é a fração de palavras em comum (Jaccard). */
const semelhanca = (a: string, b: string): number => {
    const x = new Set(a.split(' ').filter(Boolean)); const y = new Set(b.split(' ').filter(Boolean))
    const comum = [...x].filter((p) => y.has(p)).length
    return comum / Math.max(1, new Set([...x, ...y]).size)
}
/**
 * A TROCA DE SÉRIE PELO CÓDIGO (dono do produto, 16/12/2026, o caso Anderson: "foi solicitado que fizesse alteração da série de 65 para 40 [...] e
 * o agente não fez essa correção"): o modelo trocou só as portas, e as janelas foram recusadas. A mensagem que diz "série" e uma série conhecida
 * ("série 40", "de 65 para 40", "40 em tudo, menos o 3") troca cada item pela IRMÃ na série dita — a mesma linha, a mesma descrição sem a série.
 * O item sem irmã na série fica como está e é dito. Sem "série" na mensagem, nada (null): número solto não é série.
 */
/**
 * A mensagem fala de SÉRIE (17/12/2026, o caso Anderson: "Item 5 é belissima 65"): a palavra série, ou o nome de uma linha do motor que tem séries
 * (o nome entre parênteses do caminho, "LINHA 25 (BELÍSSIMA)" → "belissima"), junto de um número.
 */
export function falaDeSerie(texto: string, candidatos: readonly CandidatoDeTipologia[]): boolean {
    const t = semAcento(texto)
    if (/\bseries?\b/.test(t)) return true
    const nomes = new Set(candidatos.flatMap((c) => {
        if (!c.caminho || !/^\d+$/.test(serieDoCaminho(c.caminho) ?? '')) return []
        const l = semAcento(linhaDoCaminho(c.caminho))
        return [...l.matchAll(/[a-z]{5,}/g)].map((m) => m[0]).filter((w) => w !== 'linha')
    }))
    return [...nomes].some((n) => new RegExp(`\\b${n}\\b`).test(t)) && /\d|quarenta|sessenta|oitenta|cinquenta|cento/.test(t)
}

export function trocarSerie(itens: ReadonlyArray<{ ordem: number; tipologia: string | null; largura_mm?: number | null; altura_mm?: number | null }>, candidatos: readonly CandidatoDeTipologia[], texto: string): TrocaDeSerie | null {
    let t = semAcento(texto)
    if (!/\bseries?\b/.test(t)) return null
    for (const [de, para] of SERIES_POR_EXTENSO) t = t.replace(de, para)
    t = t.replace(/\b(\d+)\s+(?:para|pra|por)\s+(?:a\s+)?(?:serie\s+)?(\d+)\b/g, 'serie $2')
    const series = [...new Set(candidatos.map((c) => (c.caminho ? serieDoCaminho(c.caminho) : null)).filter((x): x is string => x !== null && /^\d+$/.test(x)))]
    const dita = seriesDaResposta(t, series)
    return trocarParaSeries(itens, candidatos, dita)
}

/**
 * A troca com as séries JÁ LIDAS (17/12/2026, o caso Anderson): a resposta à pergunta da série ("quarenta, exceto o 5 e o 10") vale também para os
 * itens que JÁ têm tipologia — sem isso, os que tinham saído na 65 ficavam na 65, mesmo com o vendedor dizendo 40.
 */
export function trocarParaSeries(itens: ReadonlyArray<{ ordem: number; tipologia: string | null; largura_mm?: number | null; altura_mm?: number | null }>,
    candidatos: readonly CandidatoDeTipologia[], dita: { geral: string | null; porItem: ReadonlyMap<number, string>; semSerie: ReadonlySet<number> },
    // os itens cuja tipologia o vendedor mudou neste turno (17/12/2026): a série GERAL não os leva; só a série dita para eles
    mudadosNoTurno: ReadonlySet<number> = new Set()): TrocaDeSerie | null {
    const troca: TrocaDeSerie = { trocados: [], aproximados: [], semIrma: [] }
    for (const item of itens) {
        const alvo = dita.porItem.get(item.ordem) ?? (dita.semSerie.has(item.ordem) || mudadosNoTurno.has(item.ordem) ? null : dita.geral)
        if (alvo === null || item.tipologia === null) continue
        const atual = candidatos.find((c) => c.tipologia === item.tipologia && c.caminho && /^\d+$/.test(serieDoCaminho(c.caminho) ?? ''))
        if (!atual || serieDoCaminho(atual.caminho as string) === alvo) continue
        const linha = linhaDoCaminho(atual.caminho as string)
        const chave = chaveSemSerie(atual)
        const irmas = candidatos.filter((c) => c.caminho && linhaDoCaminho(c.caminho) === linha && serieDoCaminho(c.caminho) === alvo && chaveSemSerie(c) === chave)
        if (irmas.length === 1) { troca.trocados.push({ ordem: item.ordem, de: item.tipologia, para: irmas[0].tipologia, serie: alvo }); continue }
        // a mais parecida na série dita: a mesma abertura (porta continua porta) e o mesmo tipo do motor; entre elas, a de mais palavras em comum,
        // e no empate a que cabe na medida, depois o menor código. Nunca outra abertura nem outro tipo
        const medida = { largura_mm: item.largura_mm ?? null, altura_mm: item.altura_mm ?? null }
        // O FUNCIONAMENTO É A PRIORIDADE (dono do produto, 21/12/2026: "A gente se atém sempre ao funcionamento como prioridade"; o levantamento 43: a
        // porta de giro do item 11 virava "Porta 03 folhas de correr" da série 40): a mais parecida tem a MESMA abertura e o MESMO funcionamento (correr,
        // giro, pivotante, maxim-ar, fixo), lido da descrição — a coluna Tipo do motor não serve: ela diz "Porta" numa série e "Porta de correr" na outra.
        // Sem nenhuma do mesmo funcionamento na série, o item fica como está e a resposta diz (nunca outro funcionamento)
        const funcionamento = atributosDaDescricao(atual).tipo
        const daSerie = candidatos.filter((c) => c.caminho && linhaDoCaminho(c.caminho) === linha && serieDoCaminho(c.caminho) === alvo
            && aberturaDaDescricao(c.descricao) === aberturaDaDescricao(atual.descricao) && atributosDaDescricao(c).tipo === funcionamento)
            .map((c) => ({ c, nota: semelhanca(chave, chaveSemSerie(c)), cabe: cabeNosLimites(c, medida) }))
            .sort((x, y) => y.nota - x.nota || Number(y.cabe) - Number(x.cabe) || x.c.tipologia.localeCompare(y.c.tipologia))
        if (daSerie.length && daSerie[0].nota > 0) {
            troca.aproximados.push({ ordem: item.ordem, de: item.tipologia, para: daSerie[0].c.tipologia, serie: alvo, descricao: nomesDasCandidatas([daSerie[0].c.descricao])[0] ?? daSerie[0].c.tipologia })
        } else troca.semIrma.push({ ordem: item.ordem, tipologia: item.tipologia, serie: alvo })
    }
    return troca.trocados.length || troca.aproximados.length || troca.semIrma.length ? troca : null
}

export function daLinhaDita<C extends Pick<CandidatoDeTipologia, 'linha'>>(candidatos: readonly C[], doItem: readonly TrechoDoAcumulado[]): readonly C[] {
    const blocos = [...new Set(doItem.map((t) => t.bloco).filter((b): b is string => typeof b === 'string'))]
    if (blocos.length === 0) return candidatos
    const palavras = (t: string) => semAcento(t).split(/[^a-z0-9]+/).filter(Boolean)
    const linhas = [...new Set(candidatos.map((c) => c.linha).filter((l): l is string => typeof l === 'string' && l.trim() !== ''))]
    if (linhas.length < 2) return candidatos
    const comuns = new Set(palavras(linhas[0]).filter((p) => linhas.every((l) => palavras(l).includes(p))))
    const dito = ` ${palavras(blocos.join(' ')).join(' ')} `
    const ditas = linhas.filter((l) => {
        const proprio = palavras(l).filter((p) => !comuns.has(p))
        return proprio.length > 0 && dito.includes(` ${proprio.join(' ')} `)
    })
    return ditas.length === 1 ? candidatos.filter((c) => c.linha === ditas[0]) : candidatos
}

/**
 * A PRINCIPAL PELA ORDEM DETERMINANTE (dono do produto, 20/11/2026; `ordem-das-tipologias.ts`): FAMÍLIA > LINHA > FORMATO > FOLHAS/MÓDULOS >
 * VARIAÇÕES. Substitui a regra só da linha da #306 (19/11/2026: "perfil 60"), que fica DENTRO dela: na maxim-ar, a EUROPA 60 continua ganhando
 * da DESIGN; num empate futuro entre a 42 e a 60, a 42 vem primeiro. E acrescenta a variação: na seção, a de MENOS qualificadores (as partes
 * entre o primeiro e o último `|` da descrição), empate pelo menor código — salvo os qualificadores que o vendedor pediu no `texto`. Nunca a
 * ordem do arquivo.
 */
export function tipologiaPrincipal(codigo: string, candidatos: readonly CandidatoDeTipologia[], item: Pick<ItemDoLevantamento, 'largura_mm' | 'altura_mm'>,
    texto = ''): string | null {
    return principalDoGrupo(codigo, candidatos, item, texto)
}

/**
 * As tipologias de uma frase como o vendedor as lê (24/11/2026, pedido 0023): a descrição resolvida — nunca o código, nunca a linha de perfil, e
 * o tipo de modulação só quando é ele que separa duas delas (`nomesDasCandidatas`).
 */
const nomesDasTipologias = (cs: ReadonlyArray<Pick<CandidatoDeTipologia, 'descricao'>>) => nomesDasCandidatas(cs.map((c) => c.descricao))
/** As opções de uma PERGUNTA ("pode ser A ou B"): o sentido dos módulos em aberto é dito, sem número — é o que separa uma opção da outra. */
/**
 * As opções de uma pergunta com a LINHA quando a descrição se repete (dono do produto, 15/12/2026: "Fixo 01 módulo na horizontal" saía cinco vezes
 * na mesma pergunta — eram os fixos da Linha 25, da 30, da Romana e da 42). A opção repetida ganha a linha do organograma (" — LINHA 30"); a
 * que já é única fica como estava. Sem caminho, nada muda.
 */
const nomesDasOpcoes = (cs: ReadonlyArray<Pick<CandidatoDeTipologia, 'descricao' | 'caminho'>>) => {
    const nomes = nomesDasCandidatas(cs.map((c) => c.descricao), 'aberta')
    const vezes = new Map<string, number>()
    for (const n of nomes) vezes.set(n, (vezes.get(n) ?? 0) + 1)
    return nomes.map((n, i) => ((vezes.get(n) ?? 0) > 1 && cs[i]?.caminho ? `${n} — ${linhaDoCaminho(cs[i].caminho as string)}` : n))
}
/**
 * As opções de um item que a etapa 1 pergunta (dono do produto, 18/12/2026, o item 11 do caso Anderson: "como ele é na obra?" sem dizer entre o quê
 * levava a "Giro" em círculo): as candidatas da decisão, pelo nome; o nome que ainda se repete (a mesma descrição em dois códigos no motor, "Porta de
 * giro para vidro - L-30" na L30-PG100ST e na L30-PG101CT) ganha o código. Até quatro; acima disso, nenhuma (a pergunta aberta).
 */
/** O padrão da porta de giro quando o fechamento não é dito (dono do produto, 18/12/2026): lambri duplo, a partir da Linha 30. */
export const LINHA_PADRAO_DO_GIRO = 30
export const FECHAMENTO_PADRAO_DO_GIRO = 'lambri'
/** O fechamento dito na linha do item (sem acento, minúscula): o material ou o vidro pela espessura ("6T", "8 mm", "MIV"). */
/** Os fechamentos que não são o padrão da giro, na descrição da tipologia (sem acento, minúscula). */
export const OUTRO_FECHAMENTO = /\b(vidro|veneziana|ripad\w*)\b/
/** O vidro dito na linha do item: a palavra ou a especificação (a espessura em mm tem um ou dois dígitos: "8 mm"; "155 mm" é o lambri). */
export const VIDRO_DITO = /\b(vidro|temperad\w*|laminad\w*|incolor|fume|miv|\d+\s*t|\d{1,2}\s*mm)\b/
export const FECHAMENTO_DITO = new RegExp(`${VIDRO_DITO.source}|\\b(veneziana|lam?bri|ripad\\w*)\\b`)
/**
 * As duas candidatas que só a travessa separa: a mesma descrição, um código terminado em ST (sem travessa) e outro em CT (com travessa). Null em
 * qualquer outro caso — mais de duas, descrições diferentes, ou o fim do código sem ST/CT.
 */
export function travessaDasCandidatas(candidatas: readonly string[], candidatos: readonly CandidatoDeTipologia[]): { st: string; ct: string[] } | null {
    if (candidatas.length < 2) return null
    const cs = candidatas.map((t) => candidatos.find((c) => c.tipologia === t))
    if (cs.some((c) => c === undefined)) return null
    // a mesma descrição, sem o nome da linha no fim ("- L-30" e "- LINHA 30" são a mesma linha escrita de dois jeitos)
    const semALinha = (d: string) => semAcento(d).replace(/\s+/g, ' ').replace(/\s*-\s*(?:l-?\s*\d+|linha\s+\d+)\s*$/, '').trim()
    const descricoes = new Set(cs.map((c) => semALinha((c as CandidatoDeTipologia).descricao ?? '')))
    if (descricoes.size !== 1) return null
    // todas são ST ou CT, e uma só é ST (a padrão): mais de uma ST, ou um código sem ST/CT, e a travessa não decide
    // o par também se escreve sem o ST (30/12/2026, a Linha 45 EURODOOR: PC200 e PC200CT): o código cru cuja irmã é ele mesmo + "CT" é o sem travessa
    // — os dois códigos ficam como estão (`codigo-do-motor-nao-se-normaliza.md`); só se reconhece o par
    const st = candidatas.filter((t) => /ST$/i.test(t) || (!/CT$/i.test(t) && candidatas.some((x) => x.toUpperCase() === `${t.toUpperCase()}CT`)))
    const ct = candidatas.filter((t) => /CT$/i.test(t))
    return st.length === 1 && ct.length >= 1 && st.length + ct.length === candidatas.length ? { st: st[0], ct } : null
}
/** O número da linha no caminho do organograma ("LINHA 25 (BELÍSSIMA) › 58" → 25); null fora de linha numerada. */
export function numeroDaLinhaDoCaminho(caminho: string | null): number | null {
    const m = /^\s*linha\s+(\d+)/i.exec(caminho ?? '')
    return m === null ? null : Number(m[1])
}
/** O número da linha dita numa linha geral ("ALUMINIO BRANCO LINHA 25" → 25); null sem "linha N". */
export function numeroDaLinhaDita(texto: string): number | null {
    const m = /\blinha\s+(\d+)\b/.exec(semAcento(texto))
    return m === null ? null : Number(m[1])
}
export function opcoesDoItem(decisao: DecisaoDoPadrao, candidatos: readonly CandidatoDeTipologia[]): string[] {
    if (!('candidatas' in decisao) || decisao.candidatas.length < 2 || decisao.candidatas.length > 4) return []
    const cs = decisao.candidatas.map((t) => candidatos.find((c) => c.tipologia === t)).filter((c): c is CandidatoDeTipologia => c !== undefined)
    if (cs.length !== decisao.candidatas.length) return []
    // o perfil citado diz a opção quando TODAS o têm ("lambri duplo 155 mm"): o vendedor não sabe o código; o mesmo tamanho é uma opção só
    if (cs.every((c) => c.perfilCitado !== undefined)) {
        const porPerfil = [...new Set(cs.map((c) => (c.perfilCitado as string).toLowerCase()))]
        if (porPerfil.length >= 2) return porPerfil
    }
    const nomes = nomesDasOpcoes(cs).map((n) => n.charAt(0).toLowerCase() + n.slice(1))
    const vezes = new Map<string, number>()
    for (const n of nomes) vezes.set(n, (vezes.get(n) ?? 0) + 1)
    const marca = (t: string) => (/ST$/i.test(t) ? 'sem travessa' : /CT$/i.test(t) ? 'com travessa' : t)
    // o mesmo código em dois motores (PI-MARCO-LIVRE na MJ e na NV, 22/12/2026) é UMA opção: "X ou X" não é pergunta; uma só, nenhuma
    const opcoes = [...new Set(nomes.map((n, i) => ((vezes.get(n) ?? 0) > 1 ? `${n} (${marca(cs[i].tipologia)})` : n)))]
    return opcoes.length >= 2 ? opcoes : []
}
const emPanos = (n: number) => `${n} ${n === 1 ? 'pano' : 'panos'}`
const quantidadeNaFrase = (a: AtributosDaTipologia | null, folhas: number) =>
    a !== null && a.folhas === null ? `${folhas} ${folhas === 1 ? 'módulo' : 'módulos'}` : `${folhas} ${folhas === 1 ? 'folha' : 'folhas'}`

/**
 * O "- LINHA X" no fim da descrição: todas as candidatas têm a mesma descrição antes dele e um nome de linha diferente (Linha 30, Suprema). Devolve os
 * nomes como o vendedor os diz e, para cada candidata, se a resposta (sem acento, minúscula) a escolhe: "linha 30" ou o nome próprio ("suprema").
 * Null quando a descrição não é desse jeito (a regra de antes segue).
 */
export function linhasDaDescricao(cs: ReadonlyArray<Pick<CandidatoDeTipologia, 'descricao'>>): { nomes: string[]; casa: Array<(resposta: string) => boolean> } | null {
    const partes = cs.map((c) => /^(.*?)\s*[-–]\s*linha\s+([^|]+?)\s*$/i.exec(c.descricao ?? ''))
    if (partes.some((m) => m === null)) return null
    const base = partes.map((m) => semAcento((m as RegExpExecArray)[1]).replace(/\s+/g, ' ').trim())
    const nomes = partes.map((m) => (m as RegExpExecArray)[2].trim())
    if (new Set(base).size !== 1 || new Set(nomes.map(semAcento)).size !== nomes.length) return null
    return {
        nomes: nomes.map((n) => (/^\d+$/.test(n) ? `Linha ${n}` : n.charAt(0).toUpperCase() + n.slice(1).toLowerCase())),
        casa: nomes.map((n) => {
            const q = semAcento(n)
            const proprio = /^\d+$/.test(q) ? new RegExp(`\\blinha\\s*${q}\\b`) : new RegExp(`\\b${q}\\b`)
            return (resposta: string) => proprio.test(resposta)
        }),
    }
}

/**
 * A MENOR QUE COMPORTA A MEDIDA (dono do produto, 16/12/2026): o raciocínio de quem monta o levantamento — "a largura precisa de 1 ou 2 panos?" —
 * entre candidatas da MESMA linha. Das que cabem na medida, a de menor capacidade (a largura máxima, depois a altura máxima), quando ela é menor
 * ou igual às outras nas duas. Sem limite no arquivo é capacidade sem fim (ausente não é zero). Nada se decide (null) quando: as linhas diferem
 * (a linha tem a regra dela), nenhuma cabe, nenhuma das que cabem tem limite, ou a menor não é a menor nas duas medidas.
 */
export function menorQueComporta<C extends Pick<CandidatoDeTipologia, 'linha' | 'larg_min_mm' | 'larg_max_mm' | 'alt_min_mm' | 'alt_max_mm'>>(
    candidatas: readonly C[], item: Pick<ItemDoLevantamento, 'largura_mm' | 'altura_mm'>): C | null {
    if (candidatas.length < 2 || new Set(candidatas.map((c) => c.linha ?? '')).size > 1) return null
    const cabem = candidatas.filter((c) => cabeNosLimites(c, item))
    if (cabem.length === 0) return null
    const larg = (c: C) => c.larg_max_mm ?? Infinity
    const alt = (c: C) => c.alt_max_mm ?? Infinity
    const menor = [...cabem].sort((x, y) => larg(x) - larg(y) || alt(x) - alt(y))[0]
    const domina = cabem.every((c) => c === menor || (larg(menor) <= larg(c) && alt(menor) <= alt(c) && (larg(menor) < larg(c) || alt(menor) < alt(c))))
    return domina ? menor : null
}

/** Entre as que sobraram: uma só vale (se a medida couber); mais de uma é LINHA (falta nomeada) ou SEM_NATURAL — nunca "a primeira". */
function decidir(restantes: ReadonlyArray<{ c: CandidatoDeTipologia; a: AtributosDaTipologia }>, item: ItemDoLevantamento, explicar: (frase: string) => void = () => undefined,
    oferecer: (c: CandidatoDeTipologia, fora: readonly CandidatoDeTipologia[]) => void = () => undefined, respostaDoVendedor = '', sujeito = 'O item'): DecisaoDoPadrao {
    // O MESMO CÓDIGO EM DUAS FAMÍLIAS É UMA TIPOLOGIA SÓ (30/12/2026, a P2: a PI-GIRO na porta interna MJ e na NV): a família se resolve depois, pelo
    // fornecedor padrão do catálogo (`familiaDaEsquadria`) — nunca "X ou X" ao vendedor
    if (restantes.length > 1 && new Set(restantes.map(({ c }) => c.tipologia)).size === 1) return decidir(restantes.slice(0, 1), item, explicar, oferecer, respostaDoVendedor, sujeito)
    if (restantes.length > 1) {
        // A MEDIDA ENTENDE (dono do produto, 16/12/2026; 30/12/2026, a P3 de 3,00 x 2,65): entre candidatas de LINHAS DO ORGANOGRAMA diferentes, as que
        // COMPORTAM a medida ficam, e as que não comportam saem — só quando alguma comporta (nenhuma comportando, a regra de antes: nunca "a mais
        // próxima"). Dentro de uma linha só, a série segue a regra dela (`seriesEmDuvida`, a pergunta da série de 16/12/2026)
        const linhasDoOrganograma = new Set(restantes.map(({ c }) => (c.caminho ? linhaDoCaminho(c.caminho) : c.linha ?? '')))
        const comportam = restantes.filter(({ c }) => cabeNosLimites(c, item))
        if (linhasDoOrganograma.size > 1 && comportam.length > 0 && comportam.length < restantes.length) return decidir(comportam, item, explicar, oferecer, respostaDoVendedor, sujeito)
        // A MEDIDA ESCOLHE (dono do produto, 16/12/2026: "Qual é a largura? [...] 2 panos, porque ela é muito larga"): na mesma linha, entre as que
        // ainda empatam, fica a MENOR QUE COMPORTA a medida — a simples até onde ela vai, a dupla acima disso
        // a SÉRIE em dúvida (16/12/2026): as que sobraram, na mesma linha, cabem na medida em duas séries ou mais, e nada disse qual — pergunta-se
        const emDuvida = seriesEmDuvida(restantes.map(({ c }) => c), item)
        if (emDuvida !== null) { explicar(fraseDaSerie([{ linha: emDuvida.linha, series: emDuvida.series }])); return { motivo: 'SERIE', ...emDuvida } }
        const pelaMedida = menorQueComporta(restantes.map(({ c }) => c), item)
        if (pelaMedida !== null) return decidir(restantes.filter(({ c }) => c === pelaMedida), item, explicar, oferecer, '', sujeito)
        // o que ainda as distingue: atributo sem natural, ou só a linha de produto
        const diferem: string[] = []
        if (new Set(restantes.map(({ a }) => a.folhas)).size > 1) diferem.push('folhas')
        if (new Set(restantes.map(({ a }) => String(a.modulos))).size > 1) diferem.push('módulos')
        const linhas = new Set(restantes.map(({ c }) => c.linha ?? '(sem linha)'))
        // nada que se meça as distingue e estão na MESMA linha: o que as separa está na descrição e não tem natural — nunca "a primeira"
        // O "- LINHA X" no fim da descrição (maxim-ar Linha 30 / Suprema, 02/12/2026, pedido 0100): é a LINHA de produto — pergunta-se em linguagem de
        // obra; a resposta curta do vendedor ("linha 30") escolhe a candidata, e só uma resposta SEM medida (a lista com medidas fala de outros itens)
        if (diferem.length === 0 && linhas.size < 2) {
            const q = linhasDaDescricao(restantes.map(({ c }) => c))
            if (q !== null) {
                const resposta = semAcento(respostaDoVendedor)
                const ditas = restantes.filter((_, k) => q.casa[k](resposta))
                if (ditas.length === 1) return decidir(ditas, item, explicar, oferecer, '', sujeito)
                return { motivo: 'LINHA_NA_DESCRICAO', candidatas: restantes.map(({ c }) => c.tipologia), nomes: [...q.nomes].sort((x, y) => Number(!/^Linha/.test(x)) - Number(!/^Linha/.test(y)) || x.localeCompare(y, 'pt-BR')), sujeito }
            }
            // A RESPOSTA ESCOLHE PELA PALAVRA QUE SÓ UMA TEM (22/12/2026, o item 3 do Felipe: "é simples ou dupla (porta integrada…)?" — "simples", duas
            // vezes, e a pergunta voltava): a palavra da resposta que está em umas descrições e não em todas separa; a que todas têm ("integrada") não
            // de quatro letras ou mais, sem as de ligação: "com" de "sem travessa com lambri" casava com "PORTA DE GIRO COM RIPADO" (21/12/2026)
            const palavras = (t: string) => new Set(semAcento(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && w !== 'para'))
            const descricoes = restantes.map(({ c }) => palavras(c.descricao ?? ''))
            // a palavra NEGADA não escolhe ("não possui vidro", "sem travessa"): a negação e as duas palavras seguintes saem da resposta
            const respostaSemNegacao = semAcento(respostaDoVendedor).replace(/\b(?:nao|sem|nem)\s+\S+(?:\s+\S+)?/g, ' ')
            const separam = [...palavras(respostaSemNegacao)].filter((w) => descricoes.some((d) => d.has(w)) && !descricoes.every((d) => d.has(w)))
            const pelaResposta = separam.length ? restantes.filter((_, k) => separam.every((w) => descricoes[k].has(w))) : []
            if (pelaResposta.length === 1) return decidir(pelaResposta, item, explicar, oferecer, '', sujeito)
            diferem.push('descrição')
        }
        const codigos = restantes.map(({ c }) => c.tipologia)
        if (diferem.length) return { motivo: 'SEM_NATURAL', atributos: diferem, candidatas: codigos, descricoes: nomesDasOpcoes(restantes.map(({ c }) => c)) }
        // só a linha as distingue: a medida que cabe numa só decide; cabendo em mais de uma, a ORDEM DAS LINHAS (20/11/2026: 42, 60, DESIGN) —
        // a linha não se pergunta; só as linhas que a ordem não conhece (nem a 42, nem a 60, nem a DESIGN), empatadas, ficam como falta nomeada
        const cabem = restantes.filter(({ c }) => cabeNosLimites(c, item))
        if (cabem.length === 1) return { tipologia: cabem[0].c.tipologia }
        const melhor = Math.min(...cabem.map(({ c }) => posicaoDaLinha(c.linha)))
        const naMelhor = cabem.filter(({ c }) => posicaoDaLinha(c.linha) === melhor)
        if (naMelhor.length === 1) return { tipologia: naMelhor[0].c.tipologia }
        return { motivo: 'LINHA', candidatas: codigos, linhas: [...new Set(restantes.map(({ c }) => c.linha ?? '(sem linha)'))] }
    }
    const [unica] = restantes
    if (!cabeNosLimites(unica.c, item)) { explicar(fraseDoForaDoLimite(item, [unica.c])); oferecer(unica.c, [unica.c]); return { motivo: 'LIMITES' } }
    return { tipologia: unica.c.tipologia }
}

// ── O PADRÃO NA FOLHA (dono do produto, 11/11/2026: "aplicar o padrão é certo; aplicar em silêncio não é") ─────────────────────────────
/**
 * O que a esquadria É, escrito ao lado do item na folha do levantamento: o tipo e a quantidade (folhas, ou módulos), e os extras que decidem
 * o natural que ela TEM — "correr, 2 folhas"; "maxim-ar" (com um módulo não se escreve módulo, 24/11/2026); "correr, 2 folhas · com persiana (1 pano)". O que ela
 * não tem não se escreve (25/11/2026: ausência não se escreve).
 * Vale para a tipologia como foi escolhida (pelo vendedor, pelo modelo ou pelo padrão): o vendedor lê e corrige antes do "sim".
 * `modulosDitos` é o número de módulos horizontais (a variável "N" da descrição), o dito ou o padrão da aba Variáveis; null quando não há.
 */
export function oQueAEsquadriaE(c: Pick<CandidatoDeTipologia, 'descricao' | 'tipo' | 'linha'>, modulosHorizontais: number | null, panosDaPersiana: number | null = null): string | null {
    const a = atributosDaDescricao(c)
    if (a.tipo === null) return null
    const partes: string[] = []
    if (a.folhas !== null) partes.push(`${a.tipo}, ${a.folhas} ${a.folhas === 1 ? 'folha' : 'folhas'}`)
    else if (a.modulos !== 'variavel' && modulosHorizontais !== null) {
        const total = modulosHorizontais * (a.modulos ?? 1)
        // com um módulo não se escreve módulo (dono do produto, 24/11/2026): "maxim-ar", e não "maxim-ar, 1 módulo"
        partes.push(total === 1 ? a.tipo : `${a.tipo}, ${total} módulos`)
    } else partes.push(a.tipo)
    for (const e of ['persiana', 'bandeira', 'peitoril'] as const) {
        // AUSÊNCIA NÃO SE ESCREVE (dono do produto, 25/11/2026, pedido 0025: "Remover do Levantamento — Considerado: 'sem persiana · sem bandeira ·
        // sem peitoril'. Essa variável existe quando for mencionada."): só o que a esquadria TEM entra
        if (!a.extras.has(e)) continue
        // a persiana de pano fixo diz quantos (13/11/2026: o "1 pano" dito é absorvido e ESCRITO aqui, e vale para quem não o disse — é o que ela é)
        const panos = e === 'persiana' && panosDaPersiana !== null ? ` (${emPanos(panosDaPersiana)})` : ''
        partes.push(`com ${e}${panos}`)
    }
    return partes.join(' · ')
}

/**
 * O QUE O PADRÃO NÃO RESOLVE E SE DIZ (dono do produto, 11/11/2026: "nomeie a falta [...] em vez de cair em 'sem padrão' mudo"): a frase ao
 * vendedor, sem código, para a linha sem padrão, as descrições que nada distingue, a modulação da bandeira e a lacuna do motor. Os outros
 * motivos não têm frase: o modelo decide, como antes.
 */
export function fraseDoPadraoQueFalta(d: DecisaoDoPadrao): string | null {
    if (!('motivo' in d)) return null
    // os motivos que não precisam de contexto para se dizer (os outros vêm com a frase de `padraoDaEsquadria`, montada onde o contexto existe)
    if (d.motivo === 'SEM_ABERTURA') return FRASE_SEM_ABERTURA
    if (d.motivo === 'SEM_TRECHO') return FRASE_SEM_TRECHO
    if (d.motivo === 'DITO_SEM_REPRESENTACAO') return FRASE_DITO_SEM_REPRESENTACAO
    if (d.motivo === 'LINHA') return fraseDaLinhaSemPadrao(d.linhas)
    if (d.motivo === 'SERIE') return fraseDaSerie([{ linha: d.linha, series: d.series }])
    if (d.motivo === 'LINHA_NA_DESCRICAO') return `${d.sujeito} é ${eListaOu(d.nomes)}?`
    // o mesmo nome uma vez só (30/12/2026: "LINHA 45 (EURODOOR)" e "kit de guarnição" saíam duas vezes na mesma pergunta)
    if (d.motivo === 'SEM_NATURAL') return `Este item pode ser ${[...new Set(d.descricoes)].map((x) => `“${x}”`).join(' ou ')}, e nada do que foi dito separa uma da outra. Qual é?`
    if (d.motivo === 'MODULACAO') return `A ${d.esquadria} com ${d.extras.join(' e ')} existe com divisão por ${d.opcoes.join(' ou por ')}: qual é?`
    if (d.motivo === 'CONTRADIZ_A_TIPOLOGIA') {
        return `A “${d.descricao}” tem a persiana de ${d.natureza}, por construção, e foi dito ${d.dito}. Como é esse item na obra?`
    }
    if (d.motivo === 'LACUNA') {
        const pedida = d.extrasDitos.length ? `só com ${d.extrasDitos.join(' e ')}` : 'lisa'
        return `Não encontrei ${d.esquadria} ${pedida} ${noCatalogo(d.familia)}: o que tenho é com ${d.existentes.join('; com ')}. Me diga qual é.`
    }
    return null
}

/**
 * A DÚVIDA QUE SOBRA NÃO TRAVA (dono do produto, 30/12/2026: "Remova o bloqueio, mantenha o que já deu certo"): o `SEM_NATURAL` — as candidatas que
 * nada do que foi dito separa, depois de todos os filtros (a família dita, a bandeira, a medida, a quantidade natural) — não vira mais a pergunta
 * "Este item pode ser … Qual é?". A conversa assume a PRINCIPAL e segue, dizendo qual assumiu (`fraseDaTipologiaAssumida`). A principal, pelas
 * ordens que já existem: a que comporta a medida; a linha na ordem 42 > 60 > DESIGN (`posicaoDaLinha`); a linha de menor número (dono do produto,
 * 18/12/2026: "A mais baixa é sempre um número menor para aquele acionamento"); na seção, menos qualificadores e o menor código (`compararNaSecao`).
 * Só o SEM_NATURAL: a linha da base de conhecimento, a série, a modulação, o limite e os outros motivos seguem como eram. Sem candidata, null.
 */
export function tipologiaAssumida(d: DecisaoDoPadrao, candidatos: readonly CandidatoDeTipologia[], item: Pick<ItemDoLevantamento, 'largura_mm' | 'altura_mm'>): { tipologia: string; nome: string } | null {
    if (!('motivo' in d) || (d.motivo !== 'SEM_NATURAL' && d.motivo !== 'LINHA' && d.motivo !== 'SERIE')) return null
    const cs = [...new Set(d.candidatas)].map((t) => candidatos.find((c) => c.tipologia === t)).filter((c): c is CandidatoDeTipologia => c !== undefined)
    if (cs.length === 0) return null
    const [principal] = [...cs].sort((a, b) => Number(!cabeNosLimites(a, item)) - Number(!cabeNosLimites(b, item))
        || posicaoDaLinha(a.linha) - posicaoDaLinha(b.linha) || compararPelaLinhaMenor(a, b) || compararNaSecao(a, b))
    // na LINHA e na SÉRIE assumidas, o nome diz a linha (dono do produto: "se é Romana, ele vai trazer a informação que é Romana")
    const nome = nomesDasOpcoes([principal])[0]
    const linha = d.motivo === 'SEM_NATURAL' ? null : linhaDaAssumida(principal)
    if (linha === null) return { tipologia: principal.tipologia, nome }
    // a linha que a descrição já escreve no fim ("… - belíssima 40", "… - belissima") sai, para não sair duas vezes
    const semALinha = nome.replace(/\s*[-–]\s*([^-–]+)$/, (fim, x: string) => (semAcento(linha).startsWith(semAcento(x).trim()) ? '' : fim))
    return { tipologia: principal.tipologia, nome: `${semALinha} — ${linha}` }
}

/**
 * DA LINHA MENOR PARA A MAIOR (dono do produto, 30/12/2026): "Por padrão ele já começa na linha de 40. Caso seja de 65, vai ser informado. Não sei se
 * criar uma linha padrão vai favorecer ou prejudicar — os erros do agente eram justamente porque ele procurava uma referência padrão que, quando não
 * existe, ele não encontrava e travava. O agente começa sempre da linha MENOR para a MAIOR, e caso seja outra linha, vai ser informado. Começando na
 * Belíssima, começa com 40; se é Belíssima 65, ele vai informar que é 65, do contrário é 40; se é Romana, ele vai trazer a informação que é Romana."
 *
 * A ORDEM é a do ORGANOGRAMA do fornecedor (o caminho "LINHA 25 (BELÍSSIMA) › 40"): primeiro o número da LINHA, depois o da SÉRIE, os dois
 * crescentes; o que não tem número (série ÚNICA, MAXIM-AR, FIXO; INDEPENDENTES; sem caminho) vai depois dos numerados. Medido no alumínio da VEZA em
 * 30/12/2026: Linha 25 (Belíssima) › 40, 58, 65, 80 → Linha 30 › 60, 100 → Linha 32 (Romana) › 60, 80, 125 → Linha 42 › 100 → Linha 45 (Eurodoor)
 * › ÚNICA → Independentes. A Belíssima é a menor linha (25), e a 40 a menor série dela: o "2540" do dono do produto é a Linha 25, série 40.
 * Não existe linha padrão cadastrada: a ordem é a regra. O PVC (sem caminho numerado) não muda: vale antes a ordem 42 > 60 > DESIGN (`posicaoDaLinha`).
 */
const numeroOuFim = (t: string | null | undefined) => (t !== null && t !== undefined && /^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.POSITIVE_INFINITY)
const ordemNumerica = (x: number, y: number) => (x === y ? 0 : x < y ? -1 : 1)
export const compararPelaLinhaMenor = (a: Pick<CandidatoDeTipologia, 'caminho'>, b: Pick<CandidatoDeTipologia, 'caminho'>): number => {
    const linha = (c: Pick<CandidatoDeTipologia, 'caminho'>) => numeroDaLinhaDoCaminho(c.caminho ?? null) ?? Number.POSITIVE_INFINITY
    const serie = (c: Pick<CandidatoDeTipologia, 'caminho'>) => (c.caminho ? numeroOuFim(serieDoCaminho(c.caminho)) : Number.POSITIVE_INFINITY)
    return ordemNumerica(linha(a), linha(b)) || ordemNumerica(serie(a), serie(b))
}
/**
 * A linha e a série que a frase da assumida diz: pelo organograma, como o vendedor fala ("LINHA 25 (BELÍSSIMA) › 40" → "Belíssima 40"; "LINHA 30 › 100"
 * → "Linha 30, série 100"; "LINHA 45 (EURODOOR) › ÚNICA" → "Eurodoor"); sem caminho, a linha da Detalhe sem o fornecedor; sem nenhuma, null.
 */
export function linhaDaAssumida(c: Pick<CandidatoDeTipologia, 'caminho' | 'linha'>): string | null {
    if (c.caminho) {
        const nome = linhaParaOVendedor(linhaDoCaminho(c.caminho))
        const serie = serieDoCaminho(c.caminho)
        return serie && /^\d+$/.test(serie.trim()) ? (/\d/.test(nome) ? `${nome}, série ${serie.trim()}` : `${nome} ${serie.trim()}`) : nome
    }
    return c.linha ? linhaNoNome(c.linha) : null
}
/** A linha como o vendedor a lê, sem o fornecedor: "VEZA | BELÍSSIMA 40" → "Belíssima 40"; "VEZA | LINHA 45 EURO DOOR" → "Linha 45 Euro Door". */
export const linhaNoNome = (linha: string) =>
    (linha.split('|').pop() ?? linha).trim().toLocaleLowerCase('pt-BR').replace(/(^|\s)(\S)/g, (_, e: string, l: string) => `${e}${l.toLocaleUpperCase('pt-BR')}`)
/** O código do item na ficha, no começo da linha ("P3 | PORTA JANELA…" → "P3"); null quando a linha não começa por um. */
export function codigoDaFicha(linha: string): string | null {
    const m = /^\s*([A-Za-z]{1,3}\s?-?\d{1,3}[A-Za-z]?)\s*[|:\-–]/.exec(linha)
    return m === null ? null : m[1].replace(/\s+/g, '').toUpperCase()
}
/** O que a conversa diz da tipologia assumida: quem (o código da ficha, ou "Item N"), o nome, e que pode ser trocada — sem listar o catálogo. */
export const fraseDaTipologiaAssumida = (quem: string, nome: string) => `${quem}: assumi “${nome}”; se for outra, me diga.`

/**
 * A FALTA DA LINHA DE PRODUTO PADRÃO (dono do produto, 11/11/2026): a linha da casa é da base de conhecimento da empresa, o agente lê de lá e
 * não pergunta; ENQUANTO NÃO ESTIVER CADASTRADA, é falta nomeada — a esquadria não fecha, e a frase diz em quais linhas ela existe.
 */
export const fraseDaLinhaSemPadrao = (linhas: readonly string[]) =>
    `Falta de configuração — a linha de produto padrão da empresa: este item existe ${linhas.length > 1 ? `nas linhas ${linhas.slice(0, -1).join(', ')} e ${linhas[linhas.length - 1]}` : `na linha ${linhas[0] ?? ''}`}, `
    + 'e a base de conhecimento ainda não diz qual é a da casa. Cadastre a linha padrão na base de conhecimento.'

/**
 * OS ATRIBUTOS NO LOG (12/11/2026): `e<ordem>:<atributo>=<valor>/<origem>;…`, uma esquadria por vírgula, na ordem. O valor não leva espaço, vírgula,
 * ponto e vírgula, igual nem barra (viram `_`), para a linha continuar legível por máquina. Sem nenhum atributo, `-`.
 */
export function atributosNoLog(porEsquadria: ReadonlyMap<number, readonly AtributoAssumido[]>): string {
    const limpo = (v: string) => v.trim().replace(/[\s,;=/]+/g, '_')
    const partes = [...porEsquadria.entries()].filter(([, xs]) => xs.length > 0).sort(([a], [b]) => a - b)
        .map(([ordem, xs]) => `e${ordem}:${xs.map((x) => `${limpo(x.atributo)}=${limpo(x.valor)}/${x.origem}`).join(';')}`)
    return partes.length === 0 ? '-' : partes.join(',')
}
