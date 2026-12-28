/**
 * O QUADRO DA TELA "CRÉDITOS DE IMPOSTOS" (dono do produto, 28/12/2026): por mês × tributo, o saldo inicial, os créditos na entrada, os
 * liquidados (apropriados na baixa), os estornados e o saldo disponível; à parte, o que está a apropriar (sem competência até a baixa) e o
 * ano de teste (CBS e IBS de 2026, sem efeito). Puro.
 *
 * >>> A TELA NÃO TEM UMA SEGUNDA CONTA <<< (`copia-divergente.md`) Cada célula sai de `resumirLivro` — a MESMA função da rota
 * `GET /api/creditos/livro` —, aplicada às linhas da entrada e às da liquidação em separado; a soma das duas é o "apropriado" da rota, centavo a
 * centavo (o teste confere). O saldo é só a soma acumulada do apropriado: o sistema não compensa crédito com débito (a apuração é de outro
 * módulo), e por isso o saldo disponível não desconta nada além do que o livro já tirou (o estornado).
 *
 * O ESTORNADO é a exceção, e por uma razão de `resumirLivro`: lá a linha estornada não tem período próprio (vai para "a apropriar"), e a tela
 * precisa dela no mês. Aqui ela entra no mês da competência que tinha (o crédito que saiu); a estornada sem competência (saiu antes da baixa)
 * não tem mês e fica fora do quadro. A soma dos meses é o estornado que a rota do livro devolve para o período (o teste confere).
 *
 * Cada valor leva os ids das linhas do livro que o compõem: é por eles que a tela mostra a ORIGEM (a conta a pagar, a parcela, o documento e o
 * fornecedor) ao clicar.
 */
import { resumirLivro, type LinhaDoLivro, type TributoDoLivro } from './livro-de-creditos'

export type OrigemDoCredito = {
    conta: { id: string; descricao: string | null; vencimento: string | null; valor: number; pagoEm: string | null; parcela: number | null; de: number | null } | null
    documento: { tipo: string; numero: string | null; serie: string | null; chave: string | null; emitenteCnpj: string | null; emitenteNome: string | null } | null
    /**
     * Não nulo = a linha é de NOTA ANTIGA (o crédito do bloco fiscal antigo, `creditos-das-notas-antigas.ts`), somente leitura; o número, o
     * fornecedor e o CNPJ da nota de compra, cada um nulo quando a nota não os tem.
     */
    notaAntiga: { numero: string | null; fornecedor: string | null; cnpj: string | null } | null
}
export type LinhaComOrigem = LinhaDoLivro & { id: string; origem: OrigemDoCredito }

export const COLUNAS_DO_QUADRO = ['saldoInicial', 'entrada', 'liquidado', 'estornado', 'saldoDisponivel'] as const
export type ColunaDoQuadro = (typeof COLUNAS_DO_QUADRO)[number]
export type LinhaDoQuadro = { mes: string; tributo: TributoDoLivro } & Record<ColunaDoQuadro, number> & { ids: Partial<Record<ColunaDoQuadro, string[]>> }
export type PendenteDoQuadro = { tributo: TributoDoLivro; aApropriar: number; anoTeste: number; idsAApropriar: string[]; idsAnoTeste: string[] }
export type Quadro = { linhas: LinhaDoQuadro[]; pendentes: PendenteDoQuadro[]; anoTesteNoPeriodo: Array<{ mes: string; tributo: TributoDoLivro; valor: number; ids: string[] }> }

export const ORDEM_DOS_TRIBUTOS: readonly TributoDoLivro[] = ['ICMS', 'PIS', 'COFINS', 'IPI', 'CBS', 'IBS']
const c2 = (v: number) => Math.round(v * 100) / 100

/** Os meses AAAA-MM de `de` a `ate` (inclusive). */
export function mesesDoPeriodo(de: string, ate: string): string[] {
    const saida: string[] = []
    let [a, m] = de.slice(0, 7).split('-').map(Number)
    const fim = ate.slice(0, 7)
    for (let i = 0; i < 240; i++) {
        const mes = `${a}-${String(m).padStart(2, '0')}`
        if (mes > fim) break
        saida.push(mes)
        m += 1; if (m > 12) { m = 1; a += 1 }
    }
    return saida
}

const periodoDa = (l: LinhaDoLivro) => (l.status === 'APROPRIADO' && l.competencia ? l.competencia.slice(0, 7) : 'A_APROPRIAR')

/**
 * O quadro do período. `linhas`: TODAS as linhas do livro com competência até `ate` (as anteriores a `de` formam o saldo inicial) e as a
 * apropriar. A célula de cada mês × tributo vem de `resumirLivro`.
 */
export function montarQuadro(linhas: readonly LinhaComOrigem[], de: string, ate: string): Quadro {
    const meses = mesesDoPeriodo(de, ate)
    const inicio = meses[0]
    const celula = (subconjunto: readonly LinhaDoLivro[], periodo: string, tributo: TributoDoLivro) =>
        resumirLivro(subconjunto).find((r) => r.periodo === periodo && r.tributo === tributo)?.celula ?? { apropriado: 0, aApropriar: 0, anoTeste: 0, estornado: 0 }
    const ids = (f: (l: LinhaComOrigem) => boolean) => linhas.filter(f).map((l) => l.id)
    const naEntrada = linhas.filter((l) => l.momento === 'ENTRADA')
    const naLiquidacao = linhas.filter((l) => l.momento === 'LIQUIDACAO')
    const tributos = ORDEM_DOS_TRIBUTOS.filter((t) => linhas.some((l) => l.tributo === t))

    const saida: LinhaDoQuadro[] = []
    for (const tributo of tributos) {
        // o saldo antes do período: o apropriado (sem o ano de teste) com competência anterior ao primeiro mês
        const antes = resumirLivro(linhas.filter((l) => l.tributo === tributo && periodoDa(l) !== 'A_APROPRIAR' && periodoDa(l) < inicio))
        let saldo = c2(antes.reduce((s, r) => s + r.celula.apropriado, 0))
        const idsAntes = ids((l) => l.tributo === tributo && periodoDa(l) !== 'A_APROPRIAR' && periodoDa(l) < inicio && l.status === 'APROPRIADO' && !l.anoTeste)
        for (const mes of meses) {
            const e = celula(naEntrada, mes, tributo)
            const q = celula(naLiquidacao, mes, tributo)
            const doMes = (momento: string, f: (l: LinhaComOrigem) => boolean) => ids((l) => l.tributo === tributo && periodoDa(l) === mes && l.momento === momento && f(l))
            const inicial = saldo
            const disponivel = c2(inicial + e.apropriado + q.apropriado)
            saida.push({
                mes, tributo, saldoInicial: inicial, entrada: e.apropriado, liquidado: q.apropriado, saldoDisponivel: disponivel,
                estornado: c2(linhas.filter((l) => l.tributo === tributo && l.status === 'ESTORNADO' && l.competencia?.slice(0, 7) === mes).reduce((s, l) => s + l.valor, 0)),
                ids: {
                    saldoInicial: mes === inicio ? idsAntes : undefined,
                    entrada: doMes('ENTRADA', (l) => l.status === 'APROPRIADO' && !l.anoTeste),
                    liquidado: doMes('LIQUIDACAO', (l) => l.status === 'APROPRIADO' && !l.anoTeste),
                    estornado: ids((l) => l.tributo === tributo && l.status === 'ESTORNADO' && l.competencia?.slice(0, 7) === mes),
                },
            })
            saldo = disponivel
        }
    }
    const pendentes: PendenteDoQuadro[] = tributos.map((tributo) => {
        const c = celula(linhas, 'A_APROPRIAR', tributo)
        return {
            tributo, aApropriar: c.aApropriar, anoTeste: c.anoTeste,
            idsAApropriar: ids((l) => l.tributo === tributo && periodoDa(l) === 'A_APROPRIAR' && l.status === 'A_APROPRIAR' && !l.anoTeste),
            idsAnoTeste: ids((l) => l.tributo === tributo && periodoDa(l) === 'A_APROPRIAR' && l.status === 'A_APROPRIAR' && l.anoTeste),
        }
    }).filter((p) => p.aApropriar > 0 || p.anoTeste > 0)
    const anoTesteNoPeriodo = meses.flatMap((mes) => tributos.map((tributo) => ({
        mes, tributo, valor: celula(linhas, mes, tributo).anoTeste,
        ids: ids((l) => l.tributo === tributo && periodoDa(l) === mes && l.anoTeste && l.status === 'APROPRIADO'),
    }))).filter((x) => x.valor > 0)
    return { linhas: saida, pendentes, anoTesteNoPeriodo }
}
