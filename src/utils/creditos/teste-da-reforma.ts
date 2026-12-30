/**
 * O PERÍODO DE TESTE DO CBS E DO IBS NO LIVRO DE CRÉDITOS (dono do produto, 30/12/2026). Puro.
 *
 * Decisão do dono do produto, com as palavras dele: "Janeiro e fevereiro de 2027 permanecem em teste, assim como está sendo 2026."
 * Base oficial: Nota Conjunta RFB/CGIBS de 23/12/2026, item 3.2: "O destaque da CBS e do IBS nesses documentos continuará como teste até
 * 28/02/2027, sem incidência ou recolhimento dos tributos até essa data." A cobrança começa em `INICIO_DA_COBRANCA_DA_REFORMA` (01/03/2027).
 *
 * Até 30/12/2026 a regra era "o ano de 2026" (`emitida_em.slice(0, 4) === '2026'` aqui, e `extract(year FROM emitida_em) = 2026` no banco).
 * Agora é um INTERVALO de datas: [01/01/2026, 01/03/2027). A data é a mesma de antes, em cada leitor: a EMISSÃO do documento no livro e na
 * seção Créditos, e o VENCIMENTO da conta nas notas antigas (o mês em que a DRE as conta). A mesma regra mora no banco, nas funções
 * `estoque_registrar_nota_com_financeiro` e `credito_registrar_documento` (migração 20261231000600), com as mesmas duas datas; o teste
 * `teste-ate-fevereiro-2027.test.ts` confere que o arquivo da migração traz estas duas e não outra (`copia-divergente.md`).
 *
 * O fim do teste NÃO é uma data própria: é a véspera de `INICIO_DA_COBRANCA_DA_REFORMA`. Se a cobrança mudar de data, o teste muda junto.
 */
import { INICIO_DA_COBRANCA_DA_REFORMA } from '@/utils/matriz-fiscal'

/** O primeiro dia do teste (LC 214/2025, art. 343: 2026 é o ano de teste). É também o início da vigência do CBS e do IBS na matriz. */
export const INICIO_DO_TESTE_DA_REFORMA = '2026-01-01'

/** O último dia do teste, AAAA-MM-DD: a véspera do início da cobrança. */
export const FIM_DO_TESTE_DA_REFORMA = vespera(INICIO_DA_COBRANCA_DA_REFORMA)

/** O último dia do teste, como a tela o escreve (DD/MM/AAAA). */
export const FIM_DO_TESTE_DA_REFORMA_NA_TELA = FIM_DO_TESTE_DA_REFORMA.split('-').reverse().join('/')

function vespera(data: string): string {
    const d = new Date(`${data}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() - 1)
    return d.toISOString().slice(0, 10)
}

/**
 * A data (AAAA-MM-DD, ou um instante ISO que comece assim) está no teste do CBS e do IBS? Nula, vazia ou fora do formato: não está (como antes,
 * quando só o prefixo '2026' marcava).
 */
export function dentroDoTesteDaReforma(data: string | null | undefined): boolean {
    if (!data || !/^\d{4}-\d{2}-\d{2}/.test(data)) return false
    const dia = data.slice(0, 10)
    return dia >= INICIO_DO_TESTE_DA_REFORMA && dia < INICIO_DA_COBRANCA_DA_REFORMA
}
