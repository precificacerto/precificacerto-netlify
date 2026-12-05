/**
 * 0076 — A COR É SEMPRE O NOME CANÔNICO (dono do produto, 30/11/2026; o caso do levantamento 34: o item 1 gravado com "Golden OAK" — o texto do
 * vendedor — e a aba canônica é "AMADEIRADO GOLDEN OAK": o orçamento ficou PARCIAL, 7 faltas "não existe na aba Golden OAK").
 *
 * A lista canônica é a do fornecedor (`orcamentista_fornecedor_cor`, grupo PERFIS DE PVC). Este módulo é o LEITOR DETERMINÍSTICO (2ª camada): o
 * Dicionário vem antes dele e o modelo (conferido pelo código) depois — as três camadas do 0073. Puro: não lê banco.
 *
 * As regras:
 *   - nome canônico IGUAL (sem caixa, sem acento, sem pontuação): é ele;
 *   - senão, as palavras ditas têm de estar TODAS no nome canônico (e só nele): "golden oak" → AMADEIRADO GOLDEN OAK; "nogueira" → AMADEIRADO NOGUEIRA;
 *   - a cor dita SEM "externo" é a cor TOTAL: as canônicas "EXTERNO …" (a bicolor) só valem quando a palavra "externo" foi dita;
 *   - mais de uma candidata ("preto" → PRETO LISO e PRETO TEXTURADO) é AMBÍGUA: nunca se escolhe, a conversa pergunta com as candidatas;
 *   - nenhuma candidata é NENHUMA: a conversa pergunta, e texto livre de cor nunca é gravado.
 */
export type CorCanonica = { ok: true; cor: string } | { ok: false; motivo: 'AMBIGUA' | 'NENHUMA'; candidatas: string[] }

const SEM_ACENTO = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')
/** As palavras da cor: sem caixa, sem acento, sem pontuação; "branca" é BRANCO (o feminino é a mesma cor). */
export const palavrasDaCor = (t: string): string[] =>
    SEM_ACENTO(t).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter((p) => p !== '').map((p) => (p === 'BRANCA' ? 'BRANCO' : p))

export function resolverCorCanonica(dito: string | null | undefined, canonicas: readonly string[]): CorCanonica {
    const ditas = palavrasDaCor(dito ?? '')
    if (ditas.length === 0 || canonicas.length === 0) return { ok: false, motivo: 'NENHUMA', candidatas: [] }
    const chave = (ps: readonly string[]) => [...ps].sort().join(' ')
    const exata = canonicas.filter((c) => chave(palavrasDaCor(c)) === chave(ditas))
    if (exata.length === 1) return { ok: true, cor: exata[0] }
    const disseExterno = ditas.includes('EXTERNO')
    const candidatas = canonicas.filter((c) => {
        const ps = palavrasDaCor(c)
        if (!ditas.every((p) => ps.includes(p))) return false
        return disseExterno || !ps.includes('EXTERNO')
    })
    if (candidatas.length === 1) return { ok: true, cor: candidatas[0] }
    if (candidatas.length > 1) return { ok: false, motivo: 'AMBIGUA', candidatas: [...candidatas].sort() }
    return { ok: false, motivo: 'NENHUMA', candidatas: [] }
}

/**
 * A cor dita para PORTA INTERNA (revenda: MJ = BRANCO, PRETO, FREIJÓ; NV = BRANCO, PRETO, AMADEIRADO). O "liso" do vendedor ("preto liso") não distingue nada
 * numa lista onde só existe um preto: a palavra sai e a cor se resolve como as demais. PRETO LISO e PRETO TEXTURADO são do PVC (REGRA 0134, item 11).
 */
export function resolverCorDaPorta(dito: string | null | undefined, lista: readonly string[]): CorCanonica {
    const r = resolverCorCanonica(dito, lista)
    if (r.ok) return r
    const ditas = palavrasDaCor(dito ?? '')
    const sem = ditas.filter((p) => p !== 'LISO')
    return sem.length > 0 && sem.length < ditas.length ? resolverCorCanonica(sem.join(' '), lista) : r
}
