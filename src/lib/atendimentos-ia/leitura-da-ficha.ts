/**
 * A ETAPA 1 É SÓ ENTENDER (dono do produto, 16/12/2026). Puro.
 *
 * > "A leitura que vai gerar o levantamento não sofre nenhum critério de aprovação. Ela só tem que entender o que foi pedido. Depois da
 * > confirmação do vendedor, aí ele vai evoluir para a precificação. E a precificação, sim, vai procurar os critérios que podem ou não podem ser
 * > aplicados."
 *
 * A FICHA (foto ou PDF com duas linhas de item ou mais) volta ao vendedor como a TABELA LIDA, antes de qualquer critério: nenhum limite do motor,
 * nenhuma tipologia, nenhum catálogo. Cada linha diz o item, a quantidade, a medida em mm e o que a ficha diz dele (ambiente, coluna marcada, o que
 * está escrito, vidro). As notas fora das linhas (rodapé, círculo) vêm depois. O "sim" segue para o levantamento; a correção volta à tabela.
 */
import { linhasNumeradas } from '@/lib/atendimentos-ia/tipologias-candidatas'
import type { EsquadriaProposta } from '@/lib/atendimentos-ia/pergunta-em-aberto'

const ITEM_DA_FICHA = /^(\d{1,2})\)\s*(.*)$/

/** As linhas do texto da foto, com as linhas numeradas coladas separadas. */
function linhasDoTexto(texto: string | null): string[] {
    return texto === null ? [] : texto.split('\n').flatMap(linhasNumeradas).map((l) => l.trim()).filter((l) => l !== '')
}

/** Quantas linhas de item ("N) …") o texto da foto tem. */
export function linhasDeItemDaFicha(texto: string | null): number {
    return linhasDoTexto(texto).filter((l) => ITEM_DA_FICHA.test(l)).length
}

const milimetros = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('pt-BR') : '?')

/** O que a linha N da ficha diz do item, sem o número, a quantidade e a medida (as do item valem: a correção do vendedor vence a foto). */
function descricaoDaLinha(linhas: readonly string[], ordem: number): string[] {
    const linha = linhas.map((l) => ITEM_DA_FICHA.exec(l)).find((m) => m !== null && Number(m[1]) === ordem)
    if (!linha) return []
    const colunas = linha[2].split('|').map((x) => x.trim()).filter((x) => x !== '' && x !== '—' && x !== '-')
    // a 1ª coluna é a quantidade e a 2ª a medida, quando a linha segue o formato pedido ("qtd | largura x altura | …")
    const semQtdNemMedida = colunas.filter((x, i) => !(i === 0 && /^\d+$/.test(x)) && !/\d\s*[x×]\s*\d/i.test(x))
    return semQtdNemMedida
}

/** A tabela lida e o "Confere?". `itens` na ordem da ficha; a medida e a quantidade vêm do item, o resto da linha da ficha. */
export function fraseDaLeitura(nome: string, itens: readonly EsquadriaProposta[], textoDaImagem: string | null): string {
    const linhas = linhasDoTexto(textoDaImagem)
    const corpo = itens.map((it, i) => {
        const ordem = typeof it.ordem === 'number' ? it.ordem : i + 1
        const qtd = typeof it.quantidade === 'number' ? it.quantidade : 1
        const partes = [`${qtd} un`, `${milimetros(it.largura_mm)} x ${milimetros(it.altura_mm)} mm`, ...descricaoDaLinha(linhas, ordem)]
        if (descricaoDaLinha(linhas, ordem).length === 0) {
            for (const k of ['cor_perfil', 'vidro'] as const) if (typeof it[k] === 'string' && (it[k] as string).trim() !== '') partes.push(String(it[k]))
        }
        return `${ordem}. ${partes.join(' · ')}`
    })
    const notas = linhas.filter((l) => !ITEM_DA_FICHA.test(l))
    return [`Li a ficha de “${nome}”: ${itens.length} itens.`, '', ...corpo,
        ...(notas.length ? ['', 'Também está escrito:', ...notas.map((n) => `- ${n}`)] : []),
        '', 'Confere? Responda sim, ou o número do item e o que corrigir.'].join('\n')
}

/**
 * A CORREÇÃO PELO NÚMERO DO ITEM: "o item 2 é 1150 de largura" muda o item 2 da tabela, campo a campo (só o que a correção diz), e nunca vira um
 * item novo. A linha sem número de item que a tabela tem entra no fim.
 */
export function corrigirPelaOrdem(lidos: readonly EsquadriaProposta[], correcoes: unknown): EsquadriaProposta[] {
    const r = lidos.map((x) => ({ ...x }))
    for (const c of Array.isArray(correcoes) ? correcoes : []) {
        if (!c || typeof c !== 'object') continue
        const { ordem, ...campos } = c as Record<string, unknown>
        const ditos = Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== null && v !== undefined && v !== ''))
        if (Object.keys(ditos).length === 0) continue
        if (typeof ordem === 'number' && Number.isInteger(ordem) && ordem >= 1 && ordem <= r.length) Object.assign(r[ordem - 1], ditos)
        else r.push(ditos)
    }
    return r
}
