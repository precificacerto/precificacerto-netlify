/**
 * A ETAPA 1: A FICHA VOLTA COMO O LEVANTAMENTO (dono do produto, 16/12/2026). Puro.
 *
 * > "A leitura que vai gerar o levantamento não sofre nenhum critério de aprovação. Ela só tem que entender o que foi pedido." E: "Automaticamente
 * > já vem como levantamento. Daí a pessoa confirma o levantamento e aí entra para a segunda etapa, que é verificar as medidas, se tem medida
 * > mínima, máxima, se tem alguma correção a ser feita, alguma coisa que não entra nos parâmetros e nos filtros para precificar."
 *
 * A foto ou o PDF de FICHA (duas linhas de item ou mais) é gravado como levantamento, e a resposta é ele: uma linha por item (quantidade, medida em
 * mm, o tipo entendido, ambiente, cor, vidro), as notas da ficha fora das linhas, e "Confere?". As perguntas de limite e de tipo ficam para o turno
 * seguinte (a etapa 2).
 */
import { linhasNumeradas } from '@/lib/atendimentos-ia/tipologias-candidatas'
import type { ItemDoLevantamento } from '@/lib/atendimentos-ia/levantamento-em-montagem'

const ITEM_DA_FICHA = /^\d{1,2}\)\s/

/** As linhas do texto da foto, com as linhas numeradas coladas separadas. */
function linhasDoTexto(texto: string | null): string[] {
    return texto === null ? [] : texto.split('\n').flatMap(linhasNumeradas).map((l) => l.trim()).filter((l) => l !== '')
}

/** Quantas linhas de item ("N) …") o texto da foto tem. */
export function linhasDeItemDaFicha(texto: string | null): number {
    return linhasDoTexto(texto).filter((l) => ITEM_DA_FICHA.test(l)).length
}

/** O fim da resposta da etapa 1: o turno seguinte sabe que ela foi a última saída (o "sim" a ela não é "resposta que não mudou nada"). */
export const CONFERE_O_LEVANTAMENTO = 'Confere? Responda sim, ou o número do item e o que corrigir.'

const milimetros = (n: number | null) => (n === null ? '?' : n.toLocaleString('pt-BR'))
const texto = (v: string | null | undefined) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

/**
 * O levantamento gravado e "Confere?". `descricaoDe` dá a descrição da tipologia (sem o código, que é do fornecedor); o item sem tipo entendido
 * diz "tipo a confirmar". Ausente não aparece (`ausente-vs-falso.md`).
 */
export function fraseDoLevantamentoLido(nome: string, itens: readonly ItemDoLevantamento[], textoDaImagem: string | null,
    descricaoDe: (codigo: string | null) => string | null): string {
    const corpo = itens.map((it) => {
        const ambientes = (it.ambientes ?? []).map((a) => a.ambiente).filter((a) => a.trim() !== '').join(', ')
        const partes = [`${it.quantidade ?? 1} un`, `${milimetros(it.largura_mm)} x ${milimetros(it.altura_mm)} mm`,
            descricaoDe(it.tipologia) ?? 'tipo a confirmar', texto(ambientes), texto(it.cor_perfil), texto(it.vidro), texto(it.obs)]
        return `${it.ordem}. ${partes.filter((x): x is string => x !== null).join(' · ')}`
    })
    const notas = linhasDoTexto(textoDaImagem).filter((l) => !ITEM_DA_FICHA.test(l))
    return [`Levantamento “${nome}”: ${itens.length} itens.`, '', ...corpo,
        ...(notas.length ? ['', 'Também está escrito na ficha:', ...notas.map((n) => `- ${n}`)] : []),
        '', CONFERE_O_LEVANTAMENTO].join('\n')
}
