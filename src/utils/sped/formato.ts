/**
 * O FORMATO dos campos da EFD ICMS/IPI (Guia Prático 3.2.5, Capítulo II, Seção 3; NT 2025.001, item 2.1.1 e 2.2):
 *  - data em ddmmaaaa, sem separador;
 *  - número sem separador de milhar, VÍRGULA como separador decimal, no máximo as casas do campo (zeros à direita são opcionais: 10000,00 = 10000);
 *  - texto sem o pipe e sem os caracteres de controle (0 a 31), sem espaço no início ou no fim, até 255 caracteres (ou o tamanho do campo);
 *  - linha: pipe no início e ao fim de cada campo; o arquivo leva CR LF ao fim de cada linha e é codificado em ISO-8859-1 (Latin-1).
 * Puro: sem banco, sem rede.
 */

export const FIM_DE_LINHA = '\r\n'

/** AAAA-MM-DD → ddmmaaaa. Data inválida é erro de programação (as datas vêm do banco). */
export function data(iso: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
    if (!m) throw new Error(`data inválida para a EFD: ${iso}`)
    return `${m[3]}${m[2]}${m[1]}`
}

/** O número com no máximo `casas` decimais, vírgula decimal, sem milhar; zeros à direita do decimal são tirados (o Guia aceita os dois). */
export function numero(v: number, casas: number): string {
    if (!Number.isFinite(v)) throw new Error(`número inválido para a EFD: ${v}`)
    const fixo = (Math.round(v * 10 ** casas) / 10 ** casas).toFixed(casas)
    const [inteiro, frac = ''] = fixo.split('.')
    const limpo = frac.replace(/0+$/, '')
    const sinalLimpo = inteiro === '-0' ? '0' : inteiro
    return limpo ? `${sinalLimpo},${limpo}` : sinalLimpo
}

/** Valor monetário: sempre com duas casas (a forma que as contabilidades leem melhor; o Guia aceita |10000| e |10000,00|). */
export function dinheiro(v: number): string {
    if (!Number.isFinite(v)) throw new Error(`valor inválido para a EFD: ${v}`)
    return (Math.round(v * 100) / 100).toFixed(2).replace('.', ',').replace(/^-0,00$/, '0,00')
}

/** Pontuação comum fora do Latin-1, trocada pela equivalente (o arquivo é ISO-8859-1). */
const TROCAS: Array<[RegExp, string]> = [[/[\u2013\u2014\u2212]/g, '-'], [/[\u2018\u2019\u201A]/g, "'"], [/[\u201C\u201D\u201E]/g, '"'], [/\u2026/g, '...'], [/\u00A0/g, ' ']]

/**
 * O texto pronto para um campo alfanumérico: pontuação comum trocada, controles e o pipe trocados por espaço, espaços repetidos juntos, sem
 * espaço nas pontas, cortado no tamanho. Devolve também o que sobrou fora do Latin-1 (quem chama recusa com o nome do campo, nunca troca às cegas).
 */
export function texto(v: string, tamanho = 255): { valor: string; foraDoLatin1: string[] } {
    let t = v
    for (const [de, para] of TROCAS) t = t.replace(de, para)
    // eslint-disable-next-line no-control-regex -- os caracteres de controle (0 a 31) são justamente o que o Guia proíbe no campo
    t = t.replace(/[\u0000-\u001F\u007F|]/g, ' ').replace(/\s+/g, ' ').trim()
    const fora = [...new Set([...t].filter((c) => c.charCodeAt(0) > 0xff))]
    return { valor: [...t].slice(0, tamanho).join('').trim(), foraDoLatin1: fora }
}

/** Só os dígitos. */
export const digitos = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')

/** Uma linha do arquivo: |REG|campo|...| (sem o CR LF). */
export const linha = (campos: readonly string[]) => `|${campos.join('|')}|`
