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
