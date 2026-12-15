/**
 * Atendimentos I.A. — A ÁRVORE DO MOTOR: Fornecedor → Linha → Série → Tipologia (dono do produto, 15/12/2026).
 *
 * Formulação dele, registrada como está: "A pasta mãe seria Vesa. Dentro da pasta Vesa nós teríamos uma outra pasta que é a linha belíssima
 * [...] Dentro dessa pasta nós teríamos as tabelas 40, 65 e 80. E dentro de cada tabela as abas que representam uma tipologia." E o nome do
 * terceiro nível: "Usar Série" ("família" já é o tipo de produto do catálogo).
 *
 * O BANCO NÃO MUDA: a coluna `linha` das abas do motor guarda o texto do arquivo ("VEZA | BELÍSSIMA 40"), e a árvore é só a LEITURA dele:
 *   - o que vem antes do primeiro " | " é o fornecedor, como o arquivo o escreve, e sai do rótulo;
 *   - o NÚMERO no fim é a série ("BELÍSSIMA 40" → linha BELÍSSIMA, série 40; "LINHA 25" → linha LINHA, série 25);
 *   - sem número no fim, não há série: a linha é o texto inteiro ("MAXIM-AR", "LINHA 45 EURO DOOR") e a tela vai da linha direto à tipologia.
 * Os 19 valores distintos do motor VEZA v2 em produção (medidos em 15/12/2026) são o portão desta leitura
 * (`a-coluna-que-parece-enumeracao.md`: o nome da coluna é a hipótese, os valores distintos são a medição).
 *
 * A tipologia sem `linha` (nula ou vazia) não some: fica na linha "Sem linha no arquivo" (`ausente-vs-falso.md`).
 * O código da tipologia é o do motor, cru (`codigo-do-motor-nao-se-normaliza.md`). Só leitura; nada aqui calcula.
 */

export const SEM_LINHA = 'Sem linha no arquivo'

export type LinhaESerie = { linha: string; serie: string | null }

/** "VEZA | BELÍSSIMA 40" → { linha: 'BELÍSSIMA', serie: '40' }. */
export function linhaESerie(texto: string | null): LinhaESerie {
    const bruto = (texto ?? '').trim()
    if (bruto === '') return { linha: SEM_LINHA, serie: null }
    const barra = bruto.indexOf(' |')
    const semFornecedor = (barra >= 0 ? bruto.slice(barra + 2) : bruto).trim()
    const m = /^(.*\S)\s+(\d+)$/.exec(semFornecedor)
    if (m) return { linha: m[1], serie: m[2] }
    return { linha: semFornecedor === '' ? SEM_LINHA : semFornecedor, serie: null }
}

export type TipologiaDaArvore = { tipologia: string; descricao: string | null }
export type SerieDaArvore = { serie: string | null; tipologias: TipologiaDaArvore[] }
export type LinhaDaArvore = { linha: string; series: SerieDaArvore[]; total: number }

const porNumeroOuTexto = (a: string | null, b: string | null) => {
    if (a === b) return 0
    if (a === null) return -1
    if (b === null) return 1
    return Number(a) - Number(b) || a.localeCompare(b)
}

/** Agrupa as tipologias do motor em linhas e séries, na ordem alfabética da linha, numérica da série e alfabética do código. */
export function montarArvore(tipologias: ReadonlyArray<{ tipologia: string; linha: string | null; descricao: string | null }>): LinhaDaArvore[] {
    const linhas = new Map<string, Map<string | null, TipologiaDaArvore[]>>()
    for (const t of tipologias) {
        const { linha, serie } = linhaESerie(t.linha)
        if (!linhas.has(linha)) linhas.set(linha, new Map())
        const series = linhas.get(linha)!
        if (!series.has(serie)) series.set(serie, [])
        series.get(serie)!.push({ tipologia: t.tipologia, descricao: t.descricao })
    }
    return [...linhas.entries()]
        .sort(([a], [b]) => (a === SEM_LINHA ? 1 : b === SEM_LINHA ? -1 : a.localeCompare(b, 'pt-BR')))
        .map(([linha, series]) => {
            const lista = [...series.entries()].sort(([a], [b]) => porNumeroOuTexto(a, b))
                .map(([serie, ts]) => ({ serie, tipologias: [...ts].sort((x, y) => x.tipologia.localeCompare(y.tipologia, 'pt-BR')) }))
            return { linha, series: lista, total: lista.reduce((s, x) => s + x.tipologias.length, 0) }
        })
}
