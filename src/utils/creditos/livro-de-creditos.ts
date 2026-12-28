/**
 * O LIVRO DE CRÉDITOS — o resumo por mês × tributo (dono do produto, 28/12/2026). Puro: as linhas chegam lidas de `credito_lancamento`
 * (migração 20261228000002). É a consulta pronta para a tela "Créditos de impostos" do PR seguinte; aqui só a leitura e o resumo.
 *
 *  - APROPRIADO entra no mês da COMPETÊNCIA (a data de entrada da nota, para ICMS, PIS, COFINS e IPI; a data do pagamento, para CBS e IBS);
 *  - A APROPRIAR não tem competência: fica numa linha própria, "a apropriar", até a baixa da conta a pagar;
 *  - ESTORNADO não soma em nada (a conta foi excluída ou inativada), e é contado à parte;
 *  - ANO DE TESTE (CBS e IBS de 2026) é somado à parte e nunca no apropriado: em 2026 eles não têm efeito.
 */
export type TributoDoLivro = 'ICMS' | 'PIS' | 'COFINS' | 'IPI' | 'CBS' | 'IBS'
export type LinhaDoLivro = {
    tributo: TributoDoLivro; valor: number; momento: 'ENTRADA' | 'LIQUIDACAO'; status: 'A_APROPRIAR' | 'APROPRIADO' | 'ESTORNADO'
    competencia: string | null; anoTeste: boolean
}
export type CelulaDoLivro = { apropriado: number; aApropriar: number; anoTeste: number; estornado: number }
/** `periodo`: 'AAAA-MM' (a competência) ou 'A_APROPRIAR'. */
export type ResumoDoLivro = Array<{ periodo: string; tributo: TributoDoLivro; celula: CelulaDoLivro }>

const c2 = (v: number) => Math.round(v * 100) / 100

export function resumirLivro(linhas: readonly LinhaDoLivro[]): ResumoDoLivro {
    const mapa = new Map<string, { periodo: string; tributo: TributoDoLivro; celula: CelulaDoLivro }>()
    for (const l of linhas) {
        const periodo = l.status === 'APROPRIADO' && l.competencia ? l.competencia.slice(0, 7) : 'A_APROPRIAR'
        const k = `${periodo}|${l.tributo}`
        const atual = mapa.get(k) ?? { periodo, tributo: l.tributo, celula: { apropriado: 0, aApropriar: 0, anoTeste: 0, estornado: 0 } }
        const c = atual.celula
        if (l.status === 'ESTORNADO') c.estornado = c2(c.estornado + l.valor)
        else if (l.anoTeste) c.anoTeste = c2(c.anoTeste + l.valor)
        else if (l.status === 'APROPRIADO') c.apropriado = c2(c.apropriado + l.valor)
        else c.aApropriar = c2(c.aApropriar + l.valor)
        mapa.set(k, atual)
    }
    const ordem: TributoDoLivro[] = ['ICMS', 'PIS', 'COFINS', 'IPI', 'CBS', 'IBS']
    return [...mapa.values()].sort((a, b) => (a.periodo === b.periodo ? ordem.indexOf(a.tributo) - ordem.indexOf(b.tributo) : a.periodo < b.periodo ? -1 : 1))
}
