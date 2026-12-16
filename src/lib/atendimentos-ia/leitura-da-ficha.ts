/**
 * A ETAPA 1: A FICHA VOLTA COMO O LEVANTAMENTO (dono do produto, 16/12/2026). Puro.
 *
 * > "A leitura que vai gerar o levantamento não sofre nenhum critério de aprovação. Ela só tem que entender o que foi pedido." E: "Automaticamente
 * > já vem como levantamento. Daí a pessoa confirma o levantamento e aí entra para a segunda etapa, que é verificar as medidas, se tem medida
 * > mínima, máxima, se tem alguma correção a ser feita, alguma coisa que não entra nos parâmetros e nos filtros para precificar."
 * > E: "eu proíbo escrever no corpo da mensagem o levantamento. Ele deve ser enviado em arquivo."
 *
 * A foto ou o PDF de FICHA (duas linhas de item ou mais) é gravado como levantamento, e a resposta é o ARQUIVO do levantamento com uma frase curta e
 * "Confere?". O levantamento nunca é escrito no corpo. As perguntas de limite e de tipo ficam para o turno seguinte (a etapa 2).
 */
import { linhasNumeradas } from '@/lib/atendimentos-ia/tipologias-candidatas'

const ITEM_DA_FICHA = /^\d{1,2}\)\s/

/** Quantas linhas de item ("N) …") o texto da foto tem, com as linhas numeradas coladas separadas. */
export function linhasDeItemDaFicha(texto: string | null): number {
    if (texto === null) return 0
    return texto.split('\n').flatMap(linhasNumeradas).map((l) => l.trim()).filter((l) => ITEM_DA_FICHA.test(l)).length
}

/** O fim da resposta da etapa 1: o turno seguinte sabe que ela foi a última saída (o "sim" a ela não é "resposta que não mudou nada"). */
export const CONFERE_O_LEVANTAMENTO = 'Confere? Responda sim, ou o número do item e o que corrigir.'

/** A frase que acompanha o arquivo do levantamento da ficha: o número, o cliente e "Confere?" — nunca a lista. */
export const fraseDoLevantamentoEmArquivo = (numero: number, nome: string) => `Levantamento ${numero} “${nome}”: o arquivo está acima.\n\n${CONFERE_O_LEVANTAMENTO}`

/** "A x B" com os números como escritos ("150 x 135", "1.500 x 1.350", "1500x1350"). */
const MEDIDA_CRUA = /(\d+(?:[.,]\d+)*)\s*[x×]\s*(\d+(?:[.,]\d+)*)/gi
/** Sem `g`: o `test` de uma regex global guarda a posição entre chamadas. */
const TEM_MEDIDA = /\d\s*[x×]\s*\d/i
/** O máximo do pedido gravado (a CHECK da 20261216000600). */
export const MAXIMO_DO_PEDIDO = 500

/**
 * O PEDIDO DO ITEM (20261216000600): o que a linha da ficha diz dele, como foi lido — as colunas depois da quantidade e da medida ("Persiana +
 * vidros de correr | Linha 25 | 6T"). A linha é a do item pela medida (em mm, ou ×10 numa ficha em cm), e entre as de mesma medida a de mesmo
 * número. Sem linha que case, nulo: nada se inventa.
 */
export function pedidoDaLinha(textoDaImagem: string | null, item: { ordem: number; largura_mm: number | null; altura_mm: number | null }): string | null {
    if (textoDaImagem === null || item.largura_mm === null || item.altura_mm === null) return null
    const linhas = textoDaImagem.split('\n').flatMap(linhasNumeradas).map((l) => l.trim()).filter((l) => ITEM_DA_FICHA.test(l))
    // os números CRUS de cada "A x B" da linha: iguais aos do item (mm), ou os dois ×10 (a ficha em cm — "75 x 150" é 750 x 1500)
    const numero = (t: string) => Number(t.replace(/\./g, '').replace(',', '.'))
    const medidaCasa = (l: string) => [...l.matchAll(MEDIDA_CRUA)].some((m) => {
        const [a, b] = [numero(m[1]), numero(m[2])]
        return (a === item.largura_mm && b === item.altura_mm) || (a * 10 === item.largura_mm && b * 10 === item.altura_mm)
    })
    const casam = linhas.filter(medidaCasa)
    const linha = casam.find((l) => Number(/^(\d{1,2})\)/.exec(l)?.[1]) === item.ordem) ?? casam[0]
    if (!linha) return null
    const colunas = linha.replace(ITEM_DA_FICHA, '').split('|').map((x) => x.trim()).filter((x) => x !== '' && x !== '—' && x !== '-')
    const descricao = colunas.filter((x, i) => !(i === 0 && /^\d+$/.test(x)) && !TEM_MEDIDA.test(x)).join(' | ').trim()
    return descricao === '' ? null : descricao.slice(0, MAXIMO_DO_PEDIDO).trim()
}

/** A linha que o motor lê depois do "sim": o item com a medida em mm e o pedido guardado, no formato da ficha. */
export const linhaDoPedido = (i: { ordem: number; quantidade: number | null; largura_mm: number | null; altura_mm: number | null }, pedido: string) =>
    `${i.ordem}) ${i.quantidade ?? 1} | ${i.largura_mm ?? '?'} x ${i.altura_mm ?? '?'} mm | ${pedido}`
