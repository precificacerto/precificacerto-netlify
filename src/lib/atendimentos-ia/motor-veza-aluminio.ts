/**
 * 0094 — tratamentos do arquivo do Motor Alumínio VEZA (rev 2026-12-01) ANTES de gravar. Funções PURAS, usadas pelo gerador da carga e provadas em teste.
 *
 * (3) CORES. A cor da peça tem de bater com os 11 tratamentos da família ALUMINIO. Onde o motor traz nome de cor (nas OPÇÕES das variáveis de cor; a coluna
 *     Cor das regras vem vazia nos 12 arquivos), o nome vira o tratamento da família, pelo mapa que o PO decidiu em 01/12/2026. NATURAL, ANODIZADO FOSCO,
 *     PINTURA BRONZE e MARROM RAL8014 ficam como estão. O mapa age no NOME inteiro: "PINTURA MADEIRA CEREJEIRA REAL" (já completo) não é reescrito.
 * (4) A VARIÁVEL COM ACENTO. As fórmulas de quantidade de RP-043 e RP-044 (RIPADO 2 /VEZA) citam `ESPAÇOENTRERIPADO`; o tokenizador do avaliador só lê
 *     [A-Za-z_][A-Za-z0-9_]*, e a variável cadastrada (descrição "ESPAÇO ENTRE RIPADO") é a sigla `EER`. A fórmula passa a citar `EER`: sigla sem acento, e agora
 *     uma variável que existe.
 */

/** Pares [nome do motor → tratamento da família], do mais longo ao mais curto (o mais específico casa primeiro). */
export const MAPA_DE_CORES_VEZA: ReadonlyArray<readonly [string, string]> = [
    ['PINTURA GRAFITE PEROLIZADO CINZA', 'GRAFITE PEROLIZADO'],
    ['PINTURA BRANCO BRILHANTE', 'BRANCO'],
    ['PINTURA MADEIRA CEREJEIRA REAL', 'PINTURA MADEIRA CEREJEIRA REAL'],
    ['PINTURA PRETO FOSCO', 'PINTURA PRETO FOSCO'],
    ['GRAFITE PEROLIZA', 'GRAFITE PEROLIZADO'],
    ['PINTURA MADEIRA', 'PINTURA MADEIRA CEREJEIRA REAL'],
    ['PINTURA BRANCO', 'BRANCO'],
    ['PINTURA PRETO FO', 'PINTURA PRETO FOSCO'],
    ['PINTURA PRETO', 'PINTURA PRETO FOSCO'],
    ['ANODIZADO BRON', 'ANODIZADO BRONZE'],
]

/** O nome de cor de UM trecho: o tratamento da família, ou null quando o trecho não é nome do mapa (fica como está). */
export function tratamentoDaCor(nome: string): string | null {
    const n = nome.trim().replace(/\s+/g, ' ').toUpperCase()
    for (const [de, para] of MAPA_DE_CORES_VEZA) if (n === de) return para
    return n === 'PRETO' ? 'PINTURA PRETO FOSCO' : null
}

/** "1 = PINTURA BRANCO BRILHANTE [1]; 2 = PINTURA PRETO FOSCO [2]" → cada nome de cor trocado, a chave e o [n] intactos. */
export function mapearOpcoesDeCor(opcoes: string): string {
    return opcoes
        .split(';')
        .map((pedaco) => {
            const m = /^(\s*\d+\s*=\s*)(.*?)(\s*\[[^\]]*\]\s*)$/.exec(pedaco)
            if (!m) return pedaco
            const novo = tratamentoDaCor(m[2])
            return novo === null ? pedaco : `${m[1]}${novo}${m[3]}`
        })
        .join(';')
}

export function mapearCoresDoMotorVeza<T extends { opcoes?: string | null }>(variaveis: readonly T[]): T[] {
    return variaveis.map((v) => (typeof v.opcoes === 'string' && v.opcoes ? { ...v, opcoes: mapearOpcoesDeCor(v.opcoes) } : v))
}

export const VARIAVEL_COM_ACENTO = 'ESPAÇOENTRERIPADO'
export const SIGLA_SEM_ACENTO = 'EER'

/** Troca a variável com acento pela sigla em todo campo de texto das linhas (fórmulas de quantidade, medida e condição). */
export function renomearVariavelComAcento<T extends Record<string, unknown>>(linhas: readonly T[]): T[] {
    return linhas.map((l) => {
        let mudou = false
        const novo: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(l)) {
            if (typeof v === 'string' && v.includes(VARIAVEL_COM_ACENTO)) {
                novo[k] = v.split(VARIAVEL_COM_ACENTO).join(SIGLA_SEM_ACENTO)
                mudou = true
            } else novo[k] = v
        }
        return (mudou ? novo : l) as T
    })
}
