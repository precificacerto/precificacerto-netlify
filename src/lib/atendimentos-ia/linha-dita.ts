/**
 * A LISTA PELA LINHA DITA (dono do produto, 16/12/2026: "esse formato de entendimento que ele vai puxar a linha e a série já não reduz bastante o
 * custo? Porque daí ele sabe exatamente aonde buscar a informação e não precisa analisar todas as tipologias"). Puro.
 *
 * A linha de cada tipologia é a do organograma do fornecedor (o `caminho`: "LINHA 25 (BELÍSSIMA) › 65"). Uma linha é DITA quando o vendedor
 * escreve o número dela depois de "linha" ou como "L25"/"L-25", ou o nome entre parênteses ("belíssima", "romana", "europa"), ou o nome sem número
 * ("LINHA DESIGN" → "design"). Com alguma linha dita, a lista ao modelo leva só as tipologias dela (e as sem caminho, de que nada se sabe).
 * A escolha e a validação continuam com a lista inteira: o filtro só encurta o que o modelo lê.
 */
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** A linha do caminho: o trecho antes de " › ". */
export const linhaDoCaminho = (caminho: string | null | undefined): string | null => {
    const l = (caminho ?? '').split('›')[0].trim()
    return l === '' ? null : l
}

/** Os jeitos de dizer a linha: o número ("linha 25", "l25", "l-25") e o nome ("belissima"; "design" quando não há número). */
function ditaNoTexto(linha: string, texto: string): boolean {
    const l = semAcento(linha)
    const numero = /\blinha\s+(\d{2,3})\b/.exec(l)?.[1] ?? null
    const nome = /\(([^)]+)\)/.exec(l)?.[1]?.trim() ?? (numero === null ? l.replace(/^linha\s+/, '').trim() : null)
    if (numero !== null && new RegExp(`\\blinha\\s*${numero}\\b|\\bl-?${numero}\\b`).test(texto)) return true
    if (nome && nome.length >= 4 && new RegExp(`\\b${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(texto)) return true
    return false
}

/** As linhas do organograma ditas nos textos do vendedor. */
export function linhasDitas(caminhos: readonly (string | null | undefined)[], textos: readonly string[]): Set<string> {
    const texto = semAcento(textos.join('\n'))
    const linhas = [...new Set(caminhos.map(linhaDoCaminho).filter((l): l is string => l !== null))]
    return new Set(linhas.filter((l) => ditaNoTexto(l, texto)))
}

/**
 * A lista encurtada pela linha dita: das `lista`, as da linha dita e as sem caminho. Sem linha dita, ou se nada sobrar, a `lista` como veio;
 * se a `lista` filtrada pelo texto não tiver nenhuma da linha dita, as da linha dita na `todas`.
 */
export function pelaLinhaDita<C extends { caminho?: string | null }>(lista: readonly C[], todas: readonly C[], textos: readonly string[]): { candidatos: C[]; linhas: string[] } {
    const ditas = linhasDitas(todas.map((c) => c.caminho), textos)
    if (ditas.size === 0) return { candidatos: [...lista], linhas: [] }
    const serve = (c: C) => { const l = linhaDoCaminho(c.caminho); return l === null || ditas.has(l) }
    const daLista = lista.filter(serve)
    const temDaLinha = (cs: readonly C[]) => cs.some((c) => linhaDoCaminho(c.caminho) !== null && ditas.has(linhaDoCaminho(c.caminho) as string))
    const candidatos = temDaLinha(daLista) ? daLista : todas.filter(serve)
    return { candidatos: temDaLinha(candidatos) ? candidatos : [...lista], linhas: [...ditas] }
}

/**
 * A ÁRVORE DE LINHAS E SÉRIES (bloco 3, dono do produto, 16/12/2026: "a partir de um arquivo recebido ou de qualquer informação, se gera o
 * levantamento, que é algo muito prático e direto, sem analisar nenhum critério, parâmetro ou motor"): no lugar da lista de tipologias, uma linha
 * por linha do organograma com as séries dela, em ordem — "LINHA 25 (BELÍSSIMA): séries 40, 58, 65, 80, FIXO, MAXIM-AR". Poucas linhas: é o que o
 * modelo precisa para dizer de que linha e série é cada item.
 */
export function arvoreDasLinhas(caminhos: readonly (string | null | undefined)[]): string[] {
    const series = new Map<string, Set<string>>()
    for (const c of caminhos) {
        const linha = linhaDoCaminho(c)
        if (linha === null) continue
        if (!series.has(linha)) series.set(linha, new Set())
        const serie = (c ?? '').split('›').slice(1).join(' › ').trim()
        if (serie !== '') series.get(linha)!.add(serie)
    }
    return [...series.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
        .map(([linha, s]) => (s.size ? `${linha}: séries ${[...s].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })).join(', ')}` : linha))
}
