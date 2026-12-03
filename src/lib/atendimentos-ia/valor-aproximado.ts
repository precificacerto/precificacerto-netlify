/**
 * O VALOR APROXIMADO — dono do produto, 03/12/2026, pedido 0116.
 *
 * REGRA: o componente (braço, ferragem, acessório…) SEM PREÇO em nenhuma tabela vigente, depois de a cascata de fornecedores ter descido na
 * ordem cadastrada, usa o preço do componente MAIS PRÓXIMO que tem preço, nesta ordem:
 *   a) o MESMO CÓDIGO BASE em outra cor ou outro fornecedor (a mesma referência do perfil, ou o mesmo código do fornecedor);
 *   b) o MESMO TIPO de peça — o mesmo nome técnico (as duas primeiras palavras significativas da descrição: BRAÇO MAXIM, CREMONA, ROLDANA…) ou o
 *      mesmo prefixo de referência (BRA-…, com três letras ou mais) —, na MESMA LINHA quando houver (L-25) e com a MEDIDA mais próxima lida da
 *      descrição (mm, kg ou o maior número); empate = o de MAIOR preço;
 *   c) a COR: a do orçamento (ou a do acessório que ela pede); sem ela, o item sem cor; sem ele, o de maior preço. Na regra a, a cor decide entre as
 *      variantes do mesmo código; na b, ela desempata depois da linha e da medida (a medida mais próxima vale mais que a cor).
 * Só é falta (PARCIAL) quando não existe peça do mesmo tipo com preço. O valor aproximado NÃO é gravado na tabela do fornecedor: é escolhido na
 * hora do cálculo e deixa de valer sozinho quando o preço real entra na tabela (o componente passa a ser achado pela escada de sempre).
 *
 * Só o que a escada NÃO acha entra aqui: `NAO_ACHADA` (nenhuma peça com a referência) e `REFERENCIA_SEM_A_COR` (a referência existe, mas não na cor).
 * `AMBIGUA` nunca (duas candidatas não se escolhem), nem `SEM_COR` (a cor não foi dita: não se assume).
 *
 * Puro: não lê banco. Quem chama traz os itens de todos os degraus da cascata.
 */
import { corDoAcessorioDoAluminio, descricaoNormalizada, referenciaDoMotor, PALAVRAS_DE_LIGACAO, type MotivoDaFalta } from './resolucao-de-referencia'

/** Os motivos de falta em que a regra vale. */
export const MOTIVOS_DO_VALOR_APROXIMADO: ReadonlySet<MotivoDaFalta> = new Set<MotivoDaFalta>(['NAO_ACHADA', 'REFERENCIA_SEM_A_COR'])

export type RegraDoAproximado = 'mesmo_codigo' | 'mesmo_tipo'
/** O que a regra lê de um item da tabela. */
export interface ItemParaAproximar { codigo: string; descricao?: string | null; cor?: string | null; referencia_perfil?: string | null; custo?: number | null }
export interface ValorAproximado<I extends ItemParaAproximar> { item: I; regra: RegraDoAproximado; valor: number }
export interface PecaSemPreco { codigoDoMotor: string; descricaoDoMotor: string | null; corPedida: string | null }

const temPreco = (i: ItemParaAproximar): boolean => typeof i.custo === 'number' && Number.isFinite(i.custo) && i.custo > 0
const cor = (c: string | null | undefined): string | null => { const n = descricaoNormalizada(c); return n === '' ? null : n }

/** As palavras que dizem O QUE a peça é: sem ligação, sem número nem medida, sem a linha (L-25) e sem "PAR/UNI". Na ordem em que aparecem. */
export function palavrasDoTipo(descricao: string | null | undefined): string[] {
    return descricaoNormalizada(descricao).split(' ').filter((p) => p.length > 1 && !PALAVRAS_DE_LIGACAO.has(p) && !/\d/.test(p) && !['PAR', 'UNI', 'UN', 'MM', 'KG'].includes(p))
}
/** O nome técnico do tipo: as duas primeiras palavras do tipo (BRAÇO MAXIM, TAMPA NYL, CREMONA…). */
const nomeDoTipo = (descricao: string | null | undefined): string[] => palavrasDoTipo(descricao).slice(0, 2)
/** O prefixo de letras da referência (`BRA-211` → `BRA`), em caixa alta; vazio para o código só de números. */
export function prefixoDaReferencia(codigo: string): string { const m = /^[A-Za-z]+/.exec(codigo.trim()); return m ? m[0].toUpperCase() : '' }
/** A linha do produto na descrição (`L-25`, `L30`), normalizada; null quando não há. */
export function linhaDaDescricao(descricao: string | null | undefined): string | null {
    const m = /(?:^|[^A-Za-z0-9])L\s*-?\s*(\d{2,3})(?![0-9])/i.exec(descricao ?? '')
    return m ? `L${m[1]}` : null
}
/** A medida lida da descrição: o número com unidade (mm, kg), senão o maior número fora da linha. Null quando não há. */
export function medidaDaDescricao(descricao: string | null | undefined): number | null {
    const d = (descricao ?? '').replace(/(?:^|[^A-Za-z0-9])L\s*-?\s*\d{2,3}(?![0-9])/gi, ' ')
    const numeros = [...d.matchAll(/(\d+(?:[.,]\d+)?)\s*(mm|kg|m)?\b/gi)].map((m) => ({ n: Number(m[1].replace(',', '.')), un: (m[2] ?? '').toLowerCase() })).filter((x) => Number.isFinite(x.n))
    if (numeros.length === 0) return null
    const comUnidade = numeros.filter((x) => x.un === 'mm' || x.un === 'kg')
    return (comUnidade.length ? comUnidade : numeros).reduce((a, x) => Math.max(a, x.n), -Infinity)
}

/** O tom da cor, para a "cor mais próxima": escuro (PRETO, GRAFITE, CHUMBO…) ou claro (BRANCO, NATURAL, PRATA…); null quando a cor não diz. */
export function tomDaCor(c: string | null | undefined): 'escuro' | 'claro' | null {
    const n = cor(c)
    if (n === null) return null
    if (/\b(PRETO|GRAFITE|CHUMBO|ONIX|ANTRACITE|ESCUR[OA])\b/.test(n)) return 'escuro'
    if (/\b(BRANCO|NATURAL|PRATA|INOX|CHAMPANHE|CLARO|CINZA)\b/.test(n)) return 'claro'
    return null
}
/**
 * Dentro do conjunto: a cor do orçamento (ou a do acessório que ela pede); sem ela, a COR MAIS PRÓXIMA — a do mesmo tom (GRAFITE → PRETO, não
 * BRANCO); sem ela, os itens sem cor; sem eles, o conjunto todo.
 */
function daCor<I extends ItemParaAproximar>(xs: readonly I[], corPedida: string | null): I[] {
    const pedida = cor(corPedida)
    const doAcessorio = cor(corDoAcessorioDoAluminio(corPedida))
    for (const c of [pedida, doAcessorio]) {
        if (c === null) continue
        const g = xs.filter((i) => cor(i.cor) === c)
        if (g.length) return g
    }
    const tom = tomDaCor(corPedida)
    if (tom !== null) {
        const g = xs.filter((i) => tomDaCor(i.cor) === tom)
        if (g.length) return g
    }
    const semCor = xs.filter((i) => cor(i.cor) === null)
    return semCor.length ? semCor : [...xs]
}
/** O de maior preço (o empate da regra). */
const maisCaro = <I extends ItemParaAproximar>(xs: readonly I[]): I => xs.reduce((a, x) => ((x.custo as number) > (a.custo as number) ? x : a))

/**
 * A escolha. `itens` são os itens de TODOS os degraus da cascata (os que a resolução viu e não aceitou). Devolve null quando não há peça do mesmo
 * tipo com preço — e aí a falta continua falta.
 */
export function escolherValorAproximado<I extends ItemParaAproximar>(peca: PecaSemPreco, itens: readonly I[]): ValorAproximado<I> | null {
    const comPreco = itens.filter(temPreco)
    const base = referenciaDoMotor(peca.codigoDoMotor)
    // a) o mesmo código base: a mesma referência (outra cor) ou o mesmo código (outro fornecedor)
    const mesmo = comPreco.filter((i) => i.referencia_perfil === base || i.codigo === peca.codigoDoMotor || i.codigo === base)
    if (mesmo.length) { const e = maisCaro(daCor(mesmo, peca.corPedida)); return { item: e, regra: 'mesmo_codigo', valor: e.custo as number } }
    // b) o mesmo tipo de peça
    const nome = nomeDoTipo(peca.descricaoDoMotor)
    const prefixo = prefixoDaReferencia(base)
    const doTipo = comPreco.filter((i) => {
        const palavras = new Set(palavrasDoTipo(i.descricao))
        const peloNome = nome.length > 0 && nome.every((p) => palavras.has(p))
        const peloPrefixo = prefixo.length >= 3 && prefixoDaReferencia(i.referencia_perfil ?? i.codigo) === prefixo && (nome.length === 0 || palavras.size === 0 || nome.some((p) => palavras.has(p)))
        return peloNome || peloPrefixo
    })
    if (doTipo.length === 0) return null
    // c) a linha, a medida mais próxima e, entre as empatadas, a cor do orçamento; o último empate é o de maior preço
    let g: I[] = [...doTipo]
    const linha = linhaDaDescricao(peca.descricaoDoMotor)
    if (linha !== null) { const daLinha = g.filter((i) => linhaDaDescricao(i.descricao) === linha); if (daLinha.length) g = daLinha }
    const medida = medidaDaDescricao(peca.descricaoDoMotor)
    if (medida !== null) {
        const dist = (i: I) => { const m = medidaDaDescricao(i.descricao); return m === null ? Infinity : Math.abs(m - medida) }
        const menor = Math.min(...g.map(dist))
        g = g.filter((i) => dist(i) === menor)
    }
    const e = maisCaro(daCor(g, peca.corPedida))
    return { item: e, regra: 'mesmo_tipo', valor: e.custo as number }
}

const brl = (v: number) => v.toFixed(2).replace('.', ',')
/** A marca que o item leva: "VALOR APROXIMADO — usado: <código> <descrição> R$ x". */
export function fraseDoValorAproximado(a: { codigo: string; descricao: string | null; valor: number }): string {
    return `VALOR APROXIMADO — usado: ${a.codigo}${a.descricao ? ` ${a.descricao}` : ''} R$ ${brl(a.valor)}`
}
/** O aviso do orçamento. */
export const AVISO_DO_ORCAMENTO_COM_APROXIMADOS = 'contém valores aproximados'
