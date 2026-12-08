import { COLUNA_DA_CATEGORIA_DO_FORNECEDOR, type CategoriaDoFornecedor } from '@/utils/atendimentos-ia-importacao-celula'
import { duploDoTexto, lerVidro } from '@/lib/atendimentos-ia/vidro'
import { duploSemComposicao } from '@/lib/atendimentos-ia/cabecalho-do-bloco'

/**
 * A TRADUÇÃO DO VIDRO (dono do produto, 12/11/2026, o comando único, 3.4): o texto que o vendedor disse ("comum 6 mm incolor", "5mm", "mini
 * boreal") vira o ITEM da tabela de vidro — só quando o que foi dito fecha num item ÚNICO.
 *
 * Do texto saem três atributos, e só os que foram DITOS contam (nada se assume):
 *   - TIPO: COMUM, TEMPERADO (ou TEMP.) ou LAMINADO;
 *   - ESPESSURA em mm: "6 mm", "8mm", "incolor 4" (o número solto), "7,5", e o laminado "3+3";
 *   - FAMÍLIA: INCOLOR, FUME (FUMÊ), MINI BOREAL (BOREAL), ACIDATO, REFLECT, SG NEUTRAL.
 * Do item, os mesmos três, lidos da DESCRIÇÃO. O item COMPOSTO (duplo `DP…`, laminado montado `LAM…+…` — a descrição tem "/" ou " + ") não tem
 * UMA espessura nem UM tipo: ele só é candidato quando o texto não diz espessura nem tipo, e a família dita está entre as dele. Por isso "mini
 * boreal" acha CINCO itens (os três de mini boreal e os dois compostos com ele) e "5mm" acha só o VIN05.
 *
 * O resultado: UM item → o item; mais de um → AMBÍGUO, com os candidatos (nunca o primeiro); nenhum → SEM CADASTRO ("temperado 5mm", "vidro
 * comum 8 mm incolor"), para o dono do produto ver o que falta na tabela; nada reconhecível no texto → NÃO TRADUZIDO. Tudo é falta nomeada.
 *
 * O PADRÃO DA EMPRESA DESEMPATA (15/11/2026): “mini boreal”, sem espessura, acha vários itens; se EXATAMENTE UM deles for um código que a
 * empresa cadastrou como vidro padrão, é ele, e `como` é `padrao`. Mais de um padrão entre os candidatos, ou nenhum: segue AMBÍGUO.
 *
 * O CÓDIGO ESCOLHIDO VENCE O TEXTO (3.5): quando o item da esquadria tem `vidro_codigo`, quem chama acha o item por ele e não traduz nada.
 *
 * A REFERÊNCIA ÚNICA DO VIDRO É O `codigo_wvetro` (dono do produto, 24/11/2026; migração 20261124000001): o padrão da empresa e o vidro escolhido
 * (`vidro_codigo`) guardam a REFERÊNCIA — tipo + cor + espessura, "a grafia coerência com a descrição" (VFIN05 = Float INcolor 05), a mesma em
 * todos os fornecedores —, e ela é procurada, IGUAL, na coluna `codigo_wvetro` dos itens do fornecedor principal. Nunca no código do fornecedor
 * (LJ-VFIN05) e nunca no vidro parecido: referência que o principal não tem é falta nomeada. O que o vendedor DIZ segue pelo texto, como antes.
 * Puro: não lê banco.
 */

export type TipoDoVidro = 'COMUM' | 'TEMPERADO' | 'LAMINADO'
export type FamiliaDoVidro = 'INCOLOR' | 'FUME' | 'MINI BOREAL' | 'ACIDATO' | 'REFLECT' | 'SG NEUTRAL'
/** O que o texto diz: cada atributo, ou null quando não foi dito. */
export type VidroDito = { tipo: TipoDoVidro | null; espessura: string | null; familia: FamiliaDoVidro | null }
/** O que o item diz: o composto tem vários tipos e famílias, e nenhuma espessura única. */
export type VidroDoItem = { tipos: TipoDoVidro[]; espessura: string | null; familias: FamiliaDoVidro[]; composto: boolean }

const normal = (t: string | null | undefined) => (t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
const FAMILIAS: Array<[FamiliaDoVidro, RegExp]> = [
    ['MINI BOREAL', /\b(MINI\s+)?BOREAL\b/],
    ['SG NEUTRAL', /\bSG\s+NEUTRAL\b/],
    ['INCOLOR', /\bINCOLOR\b/],
    ['FUME', /\bFUME\b/],
    ['ACIDATO', /\bACIDATO\b/],
    ['REFLECT', /\bREFLECT\b/],
]
const TIPOS: Array<[TipoDoVidro, RegExp]> = [
    ['TEMPERADO', /\bTEMP(ERADO|\.|\b)/],
    ['LAMINADO', /\bLAMINADO\b/],
    ['COMUM', /\bCOMUM\b/],
]
/** "04" → "4", "7,5" → "7.5", "3+3" fica "3+3". */
function espessuraNormal(bruta: string): string {
    if (bruta.includes('+')) return bruta.split('+').map((x) => String(Number(x.replace(',', '.')))).join('+')
    return String(Number(bruta.replace(',', '.')))
}

/**
 * O VIDRO INSULADO (pedido 0114, 03/12/2026): "TEMP 4+CAM 9+LAM 3+3 REFLETIVO HABITAT CINZA" é UM vidro de três partes — o temperado de 4 mm, a câmara de 9 mm e o
 * laminado 3+3 —, e o primeiro número da descrição NÃO é a espessura dele. Sem esta leitura, "temperado 6 mm" achava o insulado de 6 mm de temperado, e
 * "temperado 6 + câmara 9 + laminado 3+3" achava o de 6 mm de temperado com laminado 4+4: o item e o texto só se casam pela composição inteira.
 */
export type Insulado = { temperado: string; camara: string; laminado: string }
const COMPOSICAO_DO_ITEM = /\bTEMP(?:ERADO|\.)?\s*(\d+(?:[.,]\d+)?)\s*\+\s*CAM(?:ARA)?\s*(\d+(?:[.,]\d+)?)\s*\+\s*LAM(?:INADO)?\s*(\d+(?:[.,]\d+)?)\s*\+\s*(\d+(?:[.,]\d+)?)/
const COMPOSICAO_DITA = /\bTEMP(?:ERADO|\.)?\s*(\d+(?:[.,]\d+)?)\s*(?:MM)?\s*\+?\s*CAMARA\s*(\d+(?:[.,]\d+)?)\s*(?:MM)?\s*\+?\s*LAMINADO\s*(\d+(?:[.,]\d+)?)\s*(?:MM)?\s*\+\s*(\d+(?:[.,]\d+)?)/
const num = (x: string) => String(Number(x.replace(',', '.')))
const insuladoDe = (re: RegExp, texto: string | null | undefined): (Insulado & { resto: string }) | null => {
    const t = ` ${normal(texto)} `
    const m = re.exec(t)
    if (!m) return null
    return { temperado: num(m[1]), camara: num(m[2]), laminado: `${num(m[3])}+${num(m[4])}`, resto: `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim() }
}
/** A composição que a descrição do item diz, ou null (o vidro simples e o duplo `DP…` de antes não são insulado). */
export const insuladoDoItem = (descricao: string | null | undefined) => insuladoDe(COMPOSICAO_DO_ITEM, descricao)
/** A composição que o texto do vendedor diz ("temperado 6 + câmara 9 + laminado 4+4 …"), com o que sobra do texto; null se ele não a diz inteira. */
export const insuladoDito = (texto: string | null | undefined) => insuladoDe(COMPOSICAO_DITA, texto)
/**
 * O VIDRO DUPLO dito pela composição (dono do produto, 07/12/2026): "6/9/6" é o vidro de 6 mm + a câmara de 9 + o vidro de 6 mm, "6 milímetros
 * comum" e, "pelo fato de não ter uma cor como variável agregada nessa informação, ele é incolor". O item casa pela COMPOSIÇÃO INTEIRA (a câmara é
 * exata: 9 não é 9,5) e pelas duas lâminas: a primeira é sempre INCOLOR COMUM; o tipo dito (senão COMUM) e a cor dita (senão INCOLOR) são da
 * SEGUNDA ("6/9/6 temperado" = incolor comum 6 / câmara 9 / incolor temperado 6; "6/9/6 fumê" = incolor comum 6 / câmara 9 / fumê comum 6). A cor dita que a tabela
 * não conhece como família ("verde") não vira incolor: não casa nada. Nunca o simples de 6 mm, nunca o parecido: o que não fecha é falta nomeada.
 */
const N = '(\\d+(?:[.,]\\d+)?)'
const COMPOSICAO_DUPLA_DO_ITEM = new RegExp(`(?<![\\d.,]|[\\d.,]\\s*\\/\\s*)${N}\\s*(?:MM)?\\s*\\/\\s*${N}\\s*(?:MM)?\\s*\\/\\s*([A-Z.\\s]*?)${N}(?![\\d.,]|\\s*(?:MM)?\\s*\\/\\s*\\d)`)
type Lamina = { tipos: TipoDoVidro[]; familias: FamiliaDoVidro[] }
type DuploDoItem = { composicao: string; laminas: [Lamina, Lamina] }
const laminaDe = (t: string, corDoItem: string | null | undefined): Lamina => {
    const tipos = TIPOS.filter(([, re]) => re.test(t)).map(([x]) => x)
    const familias = FAMILIAS.filter(([, re]) => re.test(t)).map(([f]) => f)
    const daCor = FAMILIAS.filter(([, re]) => re.test(normal(corDoItem))).map(([f]) => f)
    // a lâmina sem tipo escrito é Float (comum); sem família escrita, a da coluna cor do item
    return { tipos: tipos.length ? tipos : ['COMUM'], familias: familias.length ? familias : daCor }
}
/** O duplo que a descrição do item diz ("TEMPERADO INCOLOR 06/9,5/TEMPERADO INCOLOR 06 DP"), ou null. */
export function duploDoItem(descricao: string | null | undefined, corDoItem?: string | null): DuploDoItem | null {
    const d = normal(descricao)
    const m = COMPOSICAO_DUPLA_DO_ITEM.exec(d)
    if (!m) return null
    return { composicao: `${num(m[1])}/${num(m[2])}/${num(m[4])}`, laminas: [laminaDe(d.slice(0, m.index), corDoItem), laminaDe(m[3], corDoItem)] }
}
/** O duplo que o texto do vendedor diz: a composição, o tipo e a família ditos (cada um, ou null) e se disse uma cor que não é família. */
export function duploDito(texto: string | null | undefined): { composicao: string; tipo: TipoDoVidro | null; familia: FamiliaDoVidro | null; corForaDasFamilias: boolean } | null {
    const d = duploDoTexto(texto)
    if (d === null) return null
    const t = normal(texto)
    const familia = FAMILIAS.find(([, re]) => re.test(t))?.[0] ?? null
    const tipo = TIPOS.find(([, re]) => re.test(t))?.[0] ?? null
    const cor = lerVidro(texto).cor
    return { composicao: `${num(String(d.externo))}/${num(String(d.camara))}/${num(String(d.interno))}`, tipo, familia, corForaDasFamilias: familia === null && cor !== null && cor !== 'incolor' }
}
const PALAVRAS_SEM_PESO =new Set(['DE', 'DO', 'DA', 'COM', 'E', 'VIDRO', 'MM', 'UM', 'UMA'])
const palavrasDe = (t: string) => t.split(/[^A-Z0-9]+/).filter((w) => w !== '' && !PALAVRAS_SEM_PESO.has(w))

/** Os atributos que o TEXTO do vendedor diz. */
export function vidroDito(texto: string | null | undefined): VidroDito {
    const t = normal(texto)
    const familia = FAMILIAS.find(([, re]) => re.test(t))?.[0] ?? null
    const tipo = TIPOS.find(([, re]) => re.test(t))?.[0] ?? null
    // a espessura: "3+3", "6 mm", "8MM", "7,5", ou o número solto ("incolor 4"); o "14" do SG NEUTRAL 14 não é espessura
    const semSG = t.replace(/\bSG\s+NEUTRAL\s+\d+\b/, 'SG NEUTRAL')
    const m = /(\d+(?:[.,]\d+)?\s*\+\s*\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*MM\b|(?<![\d.,])(\d+(?:[.,]\d+)?)(?![\d.,])/.exec(semSG)
    const bruta = m ? (m[1] ?? m[2] ?? m[3]).replace(/\s+/g, '') : null
    return { tipo: tipo ?? (bruta?.includes('+') ? 'LAMINADO' : null), espessura: bruta === null ? null : espessuraNormal(bruta), familia }
}

/** Os atributos que a DESCRIÇÃO do item diz. */
export function vidroDoItem(descricao: string | null | undefined): VidroDoItem {
    const d = normal(descricao)
    const composto = /\/|\s\+\s/.test(d) || insuladoDoItem(descricao) !== null
    const familias = FAMILIAS.filter(([, re]) => re.test(d)).map(([f]) => f)
    const tipos = TIPOS.filter(([, re]) => re.test(d)).map(([t]) => t)
    if (composto) return { tipos, espessura: null, familias, composto }
    const dito = vidroDito(descricao)
    return { tipos: dito.tipo === null ? tipos : [dito.tipo], espessura: dito.espessura, familias, composto }
}

/**
 * O item da tabela de vidro. A coluna da categoria do fornecedor (`COLUNA_DA_CATEGORIA_DO_FORNECEDOR`, que no vidro traz a VARIANTE) e a `cor`
 * são colunas do arquivo (o layout único, 20261123000004): quando o item traz as DUAS, ele é achado por VARIANTE + COR + ESPESSURA
 * (`candidatosPorAtributo`); sem elas (a tabela de antes, a Estrela), pela descrição, como sempre.
 */
export type ItemDeVidro = { codigo: string; descricao?: string | null; cor?: string | null; codigo_wvetro?: string | null } & Partial<CategoriaDoFornecedor>
/** A referência do item (`codigo_wvetro`), crua: é identidade, não se apara nem se troca a caixa. Sem ela, null. */
export const referenciaDo = (i: ItemDeVidro): string | null => i.codigo_wvetro ?? null
const varianteDo = (i: ItemDeVidro) => i[COLUNA_DA_CATEGORIA_DO_FORNECEDOR]
export type MotivoDoVidro = 'VIDRO_NAO_DITO' | 'VIDRO_NAO_TRADUZIDO' | 'VIDRO_DUPLO_SEM_COMPOSICAO' | 'VIDRO_AMBIGUO' | 'VIDRO_SEM_CADASTRO' | 'VIDRO_CODIGO_FORA_DA_TABELA'
export type TraducaoDoVidro<I> = { item: I; como: 'codigo' | 'texto' | 'padrao' } | { motivo: MotivoDoVidro; frase: string; candidatos: I[] }

// ══ O VIDRO POR VARIANTE + COR + ESPESSURA (dono do produto, 23/11/2026) ══
// A categoria é o vidro; aramado, pontilhado, canelado são variantes; e depois a cor. A chave que acha a linha de preço é a VARIANTE (Float,
// Temperado, Laminado PVB opaco…), a COR (INCOLOR, NEUTRO CINZA CLARO…) e a ESPESSURA. A variante e a cor DITAS são procuradas
// no vocabulário da PRÓPRIA tabela (os valores distintos dos itens), do mais longo para o mais curto — "NEUTRO CINZA CLARO" antes de "NEUTRO
// CINZA", "TEMPERADO LAMINADO" antes de "TEMPERADO" —, nunca numa lista do código. O único sinônimo fixo é o do PO: Float é o Comum.
// O item sem espessura identificável (as linhas de duplagem de hoje, adicionais por m²) NÃO é candidato: a duplagem entra quando o fornecedor
// trouxer a composição pronta, como uma linha de vidro (decisão do PO); nada é somado por fora.

/** O item que é achado pelos atributos: traz a variante e a cor. */
export const temAtributos = (i: ItemDeVidro) => normal(varianteDo(i)).trim() !== '' && normal(i.cor).trim() !== ''
/** A espessura do item, da descrição: o total entre parênteses ("4+4MM (8MM)" → 8), senão a medida em mm; sem ela, null. */
export function espessuraDoItem(descricao: string | null | undefined): { total: string | null; composicao: string | null } {
    const d = normal(descricao)
    const comp = /(\d+(?:[.,]\d+)?\s*\+\s*\d+(?:[.,]\d+)?)\s*MM\b/.exec(d)
    const parenteses = /\(\s*(\d+(?:[.,]\d+)?)\s*MM\s*\)/.exec(d)
    const solta = /(?<![\d.,+])(\d+(?:[.,]\d+)?)\s*MM\b/.exec(d)
    const composicao = comp ? espessuraNormal(comp[1].replace(/\s+/g, '')) : null
    const total = parenteses ? espessuraNormal(parenteses[1]) : composicao === null && solta ? espessuraNormal(solta[1]) : null
    return { total, composicao }
}
const SINONIMOS_DA_VARIANTE: ReadonlyArray<[string, string]> = [['COMUM', 'FLOAT']]
const semEspacoSobrando = (t: string) => t.replace(/\s+/g, ' ').trim()
/** A frase mais longa do vocabulário que aparece no texto (palavra inteira), e o texto sem ela. */
function acharNoTexto(texto: string, vocabulario: readonly string[]): { valor: string | null; resto: string } {
    for (const v of [...vocabulario].sort((a, b) => b.length - a.length)) {
        const re = new RegExp(`(^|[^A-Z0-9])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}(?=$|[^A-Z0-9])`)
        const m = re.exec(texto)
        if (m) return { valor: v, resto: texto.slice(0, m.index) + m[1] + ' ' + texto.slice(m.index + m[0].length) }
    }
    return { valor: null, resto: texto }
}
/** O que o texto diz nos termos da tabela: a variante, a cor e a espessura — cada uma, ou null quando não foi dita. */
export type VidroDitoPorAtributo = { variante: string | null; cor: string | null; espessura: string | null }
export function vidroDitoPorAtributo(texto: string | null | undefined, itens: readonly ItemDeVidro[]): VidroDitoPorAtributo {
    const variantes = [...new Set(itens.filter(temAtributos).map((i) => semEspacoSobrando(normal(varianteDo(i)))))]
    const cores = [...new Set(itens.filter(temAtributos).map((i) => semEspacoSobrando(normal(i.cor))))]
    let t = ` ${semEspacoSobrando(normal(texto))} `
    for (const [dito, daTabela] of SINONIMOS_DA_VARIANTE) if (variantes.includes(daTabela)) t = t.replace(new RegExp(`([^A-Z0-9])${dito}(?=[^A-Z0-9])`, 'g'), `$1${daTabela}`)
    const vari = acharNoTexto(t, variantes)
    const cor = acharNoTexto(vari.resto, cores)
    return { variante: vari.valor, cor: cor.valor, espessura: vidroDito(cor.resto).espessura }
}
/** Os candidatos pelos atributos: a variante e a cor exatas (sem caixa, sem acento), a espessura pelo total ou pela composição. */
export function candidatosPorAtributo<I extends ItemDeVidro>(dito: VidroDitoPorAtributo, itens: readonly I[]): I[] {
    return itens.filter((i) => {
        if (!temAtributos(i)) return false
        const e = espessuraDoItem(i.descricao)
        if (e.total === null && e.composicao === null) return false
        if (dito.variante !== null && semEspacoSobrando(normal(varianteDo(i))) !== dito.variante) return false
        if (dito.cor !== null && semEspacoSobrando(normal(i.cor)) !== dito.cor) return false
        if (dito.espessura !== null && dito.espessura !== e.total && dito.espessura !== e.composicao) return false
        return true
    })
}

/** Os candidatos: todo atributo DITO tem de bater; o que não foi dito não filtra. O composto só sem espessura e sem tipo ditos. */
export function candidatosDoVidro<I extends ItemDeVidro>(dito: VidroDito, itens: readonly I[]): I[] {
    return itens.filter((i) => {
        if (temAtributos(i)) return false
        const v = vidroDoItem(i.descricao)
        if (v.composto && (dito.espessura !== null || dito.tipo !== null)) return false
        if (dito.familia !== null && !v.familias.includes(dito.familia)) return false
        if (dito.tipo !== null && !v.tipos.includes(dito.tipo)) return false
        if (dito.espessura !== null && v.espessura !== dito.espessura) return false
        return true
    })
}

/**
 * O PADRÃO DA EMPRESA DESEMPATA (dono do produto, 15/11/2026): quando o texto bate com vários itens e EXATAMENTE UM deles tem a REFERÊNCIA que a
 * empresa cadastrou como vidro padrão (24/11/2026: o padrão guarda a referência, `codigo_wvetro`), é ele. Nada se completa e nada se escolhe por ser o mais barato: o padrão
 * só decide entre os candidatos que o TEXTO já elegeu, e o texto gravado continua sendo o do vendedor (a regra de 04/11/2026). Nenhum padrão
 * entre os candidatos, ou mais de um, continua AMBÍGUO — falta nomeada.
 */
export function desempatarPeloPadrao<I extends ItemDeVidro>(candidatos: readonly I[], codigosPadrao: readonly string[]): I | null {
    const padrao = new Set(codigosPadrao.filter((c) => c !== ''))
    if (padrao.size === 0) return null
    const dos = candidatos.filter((c) => { const r = referenciaDo(c); return r !== null && padrao.has(r) })
    return dos.length === 1 ? dos[0] : null
}

/** A frase da referência escolhida que o principal não tem — ou que ele tem em mais de um item, ou que ele não tem como ter (tabela sem referência). */
export function fraseDaReferenciaForaDaTabela(referencia: string, itens: readonly ItemDeVidro[], achados: number): string {
    if (achados > 1) return `o vidro ${referencia} aparece em ${achados} itens da tabela de vidro do fornecedor principal, e nenhum é escolhido`
    if (itens.length > 0 && !itens.some((i) => referenciaDo(i) !== null)) {
        return `o vidro ${referencia} não tem como ser achado: a tabela de vidro do fornecedor principal não traz a referência (codigo_wvetro) em nenhum item`
    }
    return `o vidro ${referencia} não existe na tabela de vidro do fornecedor principal (a referência é a coluna codigo_wvetro)`
}

/** O item é FLOAT (o vidro comum): a variante Float da tabela com atributos, ou, pela descrição, o tipo COMUM que não é composto. */
const ehFloat = (i: ItemDeVidro): boolean => (temAtributos(i) ? semEspacoSobrando(normal(varianteDo(i))) === 'FLOAT' : (() => { const v = vidroDoItem(i.descricao); return !v.composto && v.tipos.includes('COMUM') })())

/**
 * O Float só desempata o TIPO: entre candidatos que são a MESMA cor e a MESMA espessura e só diferem no tipo (Float × Temperado), fica o Float. A espessura
 * ou a cor que o vendedor não disse NÃO se resolve por isso: "mini boreal" sem espessura continua ambíguo entre as espessuras (nada se escolhe por ser o primeiro).
 */
function desempatarOTipoPeloFloat<I extends ItemDeVidro>(candidatos: readonly I[]): I[] {
    const chave = (i: I): string => {
        if (temAtributos(i)) return `A|${semEspacoSobrando(normal(i.cor))}|${espessuraDoItem(i.descricao).total ?? ''}`
        const v = vidroDoItem(i.descricao)
        return v.composto ? `C|${i.codigo}` : `L|${v.familias.join('+')}|${v.espessura ?? ''}`
    }
    const grupos = new Map<string, I[]>()
    for (const i of candidatos) grupos.set(chave(i), [...(grupos.get(chave(i)) ?? []), i])
    return candidatos.filter((i) => { const g = grupos.get(chave(i)) as I[]; return g.length === 1 || !g.some(ehFloat) || ehFloat(i) })
}

/**
 * 0073 — A COR OMITIDA É INCOLOR (padrão do PO): entre candidatos de cores diferentes, quando o texto não diz cor, ficam os INCOLOR (se houver).
 * Só desempata a cor omitida; a cor dita nunca passa por aqui, e sem nenhum incolor entre os candidatos nada muda.
 */
function desempatarACorPeloIncolor<I extends ItemDeVidro>(candidatos: readonly I[], corDita: boolean): I[] {
    if (corDita) return [...candidatos]
    const incolores = candidatos.filter((i) => (temAtributos(i) ? semEspacoSobrando(normal(i.cor)) === 'INCOLOR' : vidroDoItem(i.descricao).familias.includes('INCOLOR')))
    return incolores.length > 0 && incolores.length < candidatos.length ? incolores : [...candidatos]
}
/** 0073 — a mesma REFERÊNCIA em mais de uma linha da tabela (o mesmo vidro com duas descrições) é UM vidro só: fica o primeiro. */
function colapsarPelaReferencia<I extends ItemDeVidro>(candidatos: readonly I[]): I[] {
    const refs = candidatos.map((i) => referenciaDo(i))
    if (candidatos.length > 1 && refs.every((r) => r !== null && r.trim() !== '') && new Set(refs).size === 1) return [candidatos[0]]
    return [...candidatos]
}

/** O item do vidro: pela referência escolhida, quando há; senão, pelo texto — e, no empate, pelo padrão da empresa. */
export function traduzirVidro<I extends ItemDeVidro>(texto: string | null | undefined, codigoEscolhido: string | null | undefined, itens: readonly I[], codigosPadrao: readonly string[] = []): TraducaoDoVidro<I> {
    if (codigoEscolhido) {
        // pela REFERÊNCIA, igual — nunca pelo código do fornecedor nem pelo parecido (24/11/2026)
        const achados = itens.filter((i) => referenciaDo(i) === codigoEscolhido)
        if (achados.length === 1) return { item: achados[0], como: 'codigo' }
        return { motivo: 'VIDRO_CODIGO_FORA_DA_TABELA', frase: fraseDaReferenciaForaDaTabela(codigoEscolhido, itens, achados.length), candidatos: achados }
    }
    if (texto === null || texto === undefined || texto.trim() === '') return { motivo: 'VIDRO_NAO_DITO', frase: 'o vidro do item não foi dito', candidatos: [] }
    const insulado = insuladoDito(texto)
    if (insulado !== null) {
        // a composição inteira decide, e o resto do texto (cor, "Habitat"…) tem de estar TODO na descrição do item — nada se completa nem se escolhe por parecido
        const palavrasDoResto = palavrasDe(insulado.resto)
        const achados = itens.filter((i) => {
            const c = insuladoDoItem(i.descricao)
            if (c === null || c.temperado !== insulado.temperado || c.camara !== insulado.camara || c.laminado !== insulado.laminado) return false
            const nasDoItem = new Set(palavrasDe(c.resto))
            return palavrasDoResto.every((w) => nasDoItem.has(w))
        })
        const candidatos = colapsarPelaReferencia(achados)
        if (candidatos.length === 1) return { item: candidatos[0], como: 'texto' }
        if (candidatos.length > 1) {
            const doPadrao = desempatarPeloPadrao(candidatos, codigosPadrao)
            if (doPadrao !== null) return { item: doPadrao, como: 'padrao' }
            return { motivo: 'VIDRO_AMBIGUO', candidatos, frase: `o vidro “${texto.trim()}” bate com ${candidatos.length} itens da tabela de vidro, e nenhum é escolhido: ${candidatos.map((c) => `${c.codigo}${c.descricao ? ` (${c.descricao})` : ''}`).join('; ')}` }
        }
        return { motivo: 'VIDRO_SEM_CADASTRO', candidatos: [], frase: `o vidro “${texto.trim()}” não existe na tabela de vidro da conta (falta de cadastro)` }
    }
    const duplo = duploDito(texto)
    if (duplo !== null) {
        // o duplo dito NUNCA cai no caminho do vidro simples: "6/9/6" leria a espessura 6 e acharia o vidro de 6 mm
        // o tipo e a cor DITOS são do SEGUNDO vidro; o primeiro é sempre incolor comum (dono do produto, 07/12/2026: "6/9/6 temperado" =
        // incolor comum float 6 mm / câmara 9 / incolor temperado 6 mm; "6/9/6 fumê" = incolor comum float 6 mm / câmara 9 / fumê comum float 6 mm)
        const tipo = duplo.tipo ?? 'COMUM'
        const familia = duplo.familia ?? 'INCOLOR'
        const casa = (l: Lamina, t: TipoDoVidro, f: FamiliaDoVidro) => l.tipos.includes(t) && l.familias.includes(f)
        const achados = duplo.corForaDasFamilias ? [] : itens.filter((i) => {
            const d = duploDoItem(i.descricao, i.cor)
            return d !== null && d.composicao === duplo.composicao && casa(d.laminas[0], 'COMUM', 'INCOLOR') && casa(d.laminas[1], tipo, familia)
        })
        const candidatos = colapsarPelaReferencia(achados)
        if (candidatos.length === 1) return { item: candidatos[0], como: 'texto' }
        if (candidatos.length > 1) {
            const doPadrao = desempatarPeloPadrao(candidatos, codigosPadrao)
            if (doPadrao !== null) return { item: doPadrao, como: 'padrao' }
            return { motivo: 'VIDRO_AMBIGUO', candidatos, frase: `o vidro “${texto.trim()}” bate com ${candidatos.length} itens da tabela de vidro, e nenhum é escolhido: ${candidatos.map((c) => `${c.codigo}${c.descricao ? ` (${c.descricao})` : ''}`).join('; ')}` }
        }
        return { motivo: 'VIDRO_SEM_CADASTRO', candidatos: [], frase: `o vidro “${texto.trim()}” (duplo ${duplo.composicao}, ${tipo.toLowerCase()}, ${duplo.familia === null && !duplo.corForaDasFamilias ? 'incolor' : 'cor dita'}) não existe na tabela de vidro da conta (falta de cadastro)` }
    }
    // "DUPLO" sem a composição (dono do produto, 08/12/2026 — o levantamento 42): nunca cai no caminho do simples nem no padrão; a conversa pergunta
    if (duploSemComposicao(texto)) {
        return { motivo: 'VIDRO_DUPLO_SEM_COMPOSICAO', frase: `o vidro “${texto.trim()}” é duplo e não diz a composição (por exemplo 6/9/6)`, candidatos: [] }
    }
    const dito = vidroDito(texto)
    const porAtributo = vidroDitoPorAtributo(texto, itens)
    const algoPorAtributo = porAtributo.variante !== null || porAtributo.cor !== null || porAtributo.espessura !== null
    if (dito.tipo === null && dito.espessura === null && dito.familia === null && !algoPorAtributo) {
        return { motivo: 'VIDRO_NAO_TRADUZIDO', frase: `o vidro “${texto.trim()}” não diz tipo, espessura nem família que a tabela de vidro tenha`, candidatos: [] }
    }
    // os itens com variante e cor (a tabela do layout único) pelos atributos; os de antes, pela descrição — os dois juntos, e o empate é nomeado
    const legado = dito.tipo === null && dito.espessura === null && dito.familia === null ? [] : candidatosDoVidro(dito, itens)
    const todosOsCandidatos = [...(algoPorAtributo ? candidatosPorAtributo(porAtributo, itens) : []), ...legado]
    // O VIDRO SEM O TIPO É FLOAT (COMUM) — dono do produto, 28/11/2026, pedido 0059: "incolor 6 mm" é o vidro FLOAT incolor de 6 mm (VFIN06), não o
    // temperado (VTIN06); temperado só quando o vendedor diz "temperado". Vale quando o texto não diz tipo nenhum e há candidato Float entre os achados
    // (com o tipo dito, os candidatos já são só dele: o desempate não muda nada)
    const comCor = todosOsCandidatos.length > 1 ? desempatarACorPeloIncolor(todosOsCandidatos, dito.familia !== null || porAtributo.cor !== null) : todosOsCandidatos
    const comTipo = comCor.length > 1 ? desempatarOTipoPeloFloat(comCor) : comCor
    const candidatos = colapsarPelaReferencia(comTipo)
    if (candidatos.length === 1) return { item: candidatos[0], como: 'texto' }
    if (candidatos.length > 1) {
        const doPadrao = desempatarPeloPadrao(candidatos, codigosPadrao)
        if (doPadrao !== null) return { item: doPadrao, como: 'padrao' }
        return { motivo: 'VIDRO_AMBIGUO', candidatos,
            frase: `o vidro “${texto.trim()}” bate com ${candidatos.length} itens da tabela de vidro, e nenhum é escolhido: ${candidatos.map((c) => `${c.codigo}${c.descricao ? ` (${c.descricao})` : ''}`).join('; ')}` }
    }
    return { motivo: 'VIDRO_SEM_CADASTRO', candidatos: [], frase: `o vidro “${texto.trim()}” não existe na tabela de vidro da conta (falta de cadastro)` }
}
