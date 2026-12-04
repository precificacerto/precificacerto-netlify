/**
 * O TEXTO DO FIM DA PROPOSTA por família e por tipologia (dono do produto, 04/12/2026; migração `20261204000200`): "as observações gerais que vão no
 * final da proposta [...] tem que estar dentro da família e, por último, nas tipologias". E: o texto do super admin é o PADRÃO COPIADO.
 *
 * Puro. A montagem: o texto da FAMÍLIA do orçamento (a linha dela; sem linha, o padrão do super admin; a linha com texto nulo é a empresa que limpou,
 * e nada sai) e, depois, o texto de cada TIPOLOGIA do orçamento que tem o seu, uma vez só, na ordem em que a tipologia aparece. Sem a tabela (a
 * migração ainda não aplicada), vale o padrão, como antes.
 */
export type LinhaDoTextoDaProposta = { familia: string; tipologia: string | null; texto: string | null }

export function textoLivreDaProposta(padrao: string | null, linhas: readonly LinhaDoTextoDaProposta[] | null, familia: string | null, tipologias: readonly (string | null)[]): string | null {
    if (linhas === null || familia === null) return padrao
    const daFamilia = linhas.find((l) => l.familia === familia && l.tipologia === null)
    const partes: string[] = []
    const base = daFamilia ? daFamilia.texto : padrao
    if (base !== null && base.trim() !== '') partes.push(base.trim())
    const vistas = new Set<string>()
    for (const t of tipologias) {
        if (t === null || vistas.has(t)) continue
        vistas.add(t)
        const daTipologia = linhas.find((l) => l.familia === familia && l.tipologia === t)
        if (daTipologia?.texto && daTipologia.texto.trim() !== '') partes.push(daTipologia.texto.trim())
    }
    return partes.length ? partes.join('\n') : null
}
