/**
 * resumo-da-parcela.ts — o "Resumo da parcela" do Registrar pagamento, só leitura (dono do produto, 29/12/2026).
 *
 * > "Existe a operação interna por dentro, que estabelece o ICMS, o PIS e COFINS nessa base. E existe a operação por fora, que é o IBS e CBS
 * > [e o IPI] [...] Normalmente a nota ela carrega em valores." E: "Parta da premissa que no lançamento existe o total da nota e todos os
 * > impostos [...] você divide ela proporcional ao valor que gerou aquela parcela de pagamento. Então, quando chegar no final, a conta sempre
 * > vai fechar."
 *
 * A ESTRUTURA (cada linha só aparece quando o dado existe; nada é recalculado por alíquota — `ausente-vs-falso.md`):
 *    Valor dos produtos (operação por dentro), com ICMS, PIS e COFINS contidos
 *  + Impostos por fora: IPI, CBS, IBS
 *  = Valor da parcela (o boleto)
 *  − Créditos por dentro (ICMS, PIS, COFINS) e − Créditos por fora (IPI, CBS, IBS): só os que o regime credita (`tributosCreditaveisDoRegime`)
 *  = Custo líquido
 *  + Multa por atraso (se informada)
 *  = Total pago
 *
 * O RATEIO É UM SÓ, O DO LIVRO (`copia-divergente.md`): cada valor da nota inteira é dividido por `fatiasPorParcela` — proporcional ao valor de
 * cada parcela (valor ÷ soma das parcelas), arredondado ao centavo, e a ÚLTIMA parcela (pela ordem número → vencimento → id, a mesma da função
 * do banco) leva o resíduo. É a regra que a 20261228000002 e a 20261228000003 usam para o CBS/IBS de cada parcela; por isso a fatia de CBS/IBS
 * mostrada aqui é a que o livro apropria, e a soma das fatias de cada valor nas N parcelas é o valor da nota, ao centavo.
 *
 * O CRÉDITO NÃO MUDA DE REGRA: ICMS, PIS, COFINS e IPI entram na entrada (o livro guarda o da nota inteira; aqui aparece a fatia da parcela, só
 * para leitura); CBS e IBS são apropriados na liquidação desta parcela (a linha do livro desta parcela). Estornado não entra; o ano de teste
 * (CBS/IBS de 2026) não abate o custo e aparece numa nota à parte.
 */
import { fatiasPorParcela } from '@/utils/creditos/credito-da-despesa'
import { tributosCreditaveisDoRegime, type TributosDaCompra } from '@/utils/custo-produtos-no-dre'

export type TributoDoResumo = 'icms' | 'pis' | 'cofins' | 'ipi' | 'cbs' | 'ibs'
export const POR_DENTRO: readonly TributoDoResumo[] = ['icms', 'pis', 'cofins']
export const POR_FORA: readonly TributoDoResumo[] = ['ipi', 'cbs', 'ibs']
const ROTULO: Record<TributoDoResumo, string> = { icms: 'ICMS', pis: 'PIS', cofins: 'COFINS', ipi: 'IPI', cbs: 'CBS', ibs: 'IBS' }

export const MARCA_PROPORCIONAL = 'proporcional à parcela, só leitura'
export const AVISO_RESUMO_SEM_DOCUMENTO = 'Sem documento fiscal: este lançamento não gera crédito de impostos.'

export interface ParcelaDoResumo {
    id: string
    valor: number
    numero: number | null
    vencimento: string | null
}

/** Os valores da NOTA INTEIRA, como foram gravados. Nulo = não gravado (a linha some). */
export interface NotaDoResumo {
    valorDosProdutos: number | null
    contidos: Partial<Record<'icms' | 'pis' | 'cofins', number | null>>
    porFora: Partial<Record<'ipi' | 'cbs' | 'ibs', number | null>>
}

export interface CreditoDoResumo {
    tributo: string
    valor: number
    momento: string
    status: string
    anoTeste: boolean
    /** O lançamento a que a linha do livro pertence (na liquidação, a parcela). */
    lancamento: string | null
    /** A data em que o crédito foi apropriado (nulo enquanto está a apropriar). */
    competencia?: string | null
}

export interface EntradaDoResumo {
    parcelaId: string
    parcelas: ParcelaDoResumo[]
    regime: string | null
    /** Sem documento (ou com a nota de compra antiga, cujo crédito mora no bloco antigo): só parcela, multa e total. */
    comDocumento: boolean
    nota: NotaDoResumo | null
    creditos: CreditoDoResumo[]
    multa: number | null
    /**
     * O valor digitado no "Registrar pagamento", quando difere da parcela (dono do produto, 29/12/2026): os créditos continuam os da nota (a
     * fatia da parcela não é recalculada nem redistribuída), e por dentro, por fora e créditos usam o valor ORIGINAL da parcela; só o "Total
     * pago" usa o digitado. Ausente ou igual = a parcela.
     */
    valorPago?: number | null
}

export interface LinhaDoResumo {
    chave: string
    rotulo: string
    valor: number
    tipo: 'base' | 'detalhe' | 'soma' | 'subtracao' | 'total'
    proporcional?: boolean
    /** A situação do crédito da liquidação (CBS/IBS): antes da baixa, vira crédito ao pagar; paga, apropriado na data. */
    situacao?: string
}

export const ROTULO_CBS_IBS_A_APROPRIAR = 'vira crédito ao registrar o pagamento'
export const rotuloCbsIbsApropriado = (competencia: string) => `crédito apropriado em ${competencia.slice(8, 10)}/${competencia.slice(5, 7)}`

export interface ResumoDaParcela {
    linhas: LinhaDoResumo[]
    semDocumento: boolean
    /** O CBS/IBS em teste desta parcela (01/01/2026 a 28/02/2027, `teste-da-reforma.ts`): gravado, sem efeito no custo. */
    anoDeTeste: number
}

const c2 = (n: number) => Math.round(n * 100) / 100
/** Até 3 centavos de diferença na parcela é arredondamento das fatias (uma por valor da nota); acima disso, há valor na nota que não foi lido. */
const CENTAVOS_DO_ARREDONDAMENTO = 0.03

/** A série na ordem do livro: número → vencimento → id. */
export function ordemDoLivro(parcelas: readonly ParcelaDoResumo[]): ParcelaDoResumo[] {
    return [...parcelas].sort((a, b) =>
        (a.numero ?? Number.MAX_SAFE_INTEGER) - (b.numero ?? Number.MAX_SAFE_INTEGER)
        || String(a.vencimento ?? '').localeCompare(String(b.vencimento ?? ''))
        || a.id.localeCompare(b.id))
}

/** A fatia desta parcela de um valor da nota inteira, pelo rateio do livro. */
export function fatiaDaParcela(valorDaNota: number, parcelas: readonly ParcelaDoResumo[], parcelaId: string): number {
    const ordem = ordemDoLivro(parcelas)
    const i = ordem.findIndex((p) => p.id === parcelaId)
    if (i < 0) return 0
    return fatiasPorParcela(valorDaNota, ordem.map((p) => p.valor))[i] ?? 0
}

export function resumoDaParcela(e: EntradaDoResumo): ResumoDaParcela | null {
    const parcela = e.parcelas.find((p) => p.id === e.parcelaId)
    if (!parcela) return null
    const valorDaParcela = c2(parcela.valor)
    const multa = e.multa !== null && e.multa > 0 ? c2(e.multa) : null
    // o total pago é a parcela mais a multa: o crédito abate o custo, não o que sai do caixa
    const pago = e.valorPago !== null && e.valorPago !== undefined && e.valorPago > 0 ? c2(e.valorPago) : valorDaParcela
    const fechamento = (): LinhaDoResumo[] => [
        ...(pago !== valorDaParcela ? [{ chave: 'valor_pago', rotulo: 'Valor pago da parcela (digitado)', valor: pago, tipo: 'base' as const }] : []),
        ...(multa !== null ? [{ chave: 'multa', rotulo: '(+) Multa por atraso', valor: multa, tipo: 'soma' as const }] : []),
        { chave: 'total_pago', rotulo: '= Total pago', valor: c2(pago + (multa ?? 0)), tipo: 'total' },
    ]
    if (!e.comDocumento) {
        return {
            semDocumento: true, anoDeTeste: 0,
            linhas: [{ chave: 'parcela', rotulo: 'Valor da parcela', valor: valorDaParcela, tipo: 'total' }, ...fechamento()],
        }
    }
    const fatia = (v: number) => fatiaDaParcela(v, e.parcelas, e.parcelaId)
    const linhas: LinhaDoResumo[] = []

    // a operação por dentro e por fora (o que a nota carrega, rateado à parcela)
    const fora = POR_FORA.flatMap((t) => {
        const v = e.nota?.porFora[t as 'ipi' | 'cbs' | 'ibs']
        return v === null || v === undefined ? [] : [{ t, valor: fatia(v) }]
    })
    const somaFora = c2(fora.reduce((s, x) => s + x.valor, 0))
    if (e.nota && (e.nota.valorDosProdutos !== null || fora.length)) {
        // as fatias são arredondadas uma a uma; o centavo que sobra na soma da parcela fica no valor por dentro (a soma das parcelas continua a nota)
        let porDentro = e.nota.valorDosProdutos !== null ? fatia(e.nota.valorDosProdutos) : c2(valorDaParcela - somaFora)
        const sobra = c2(valorDaParcela - porDentro - somaFora)
        if (Math.abs(sobra) > 0 && Math.abs(sobra) <= CENTAVOS_DO_ARREDONDAMENTO) porDentro = c2(porDentro + sobra)
        linhas.push({ chave: 'por_dentro', rotulo: e.nota.valorDosProdutos !== null ? 'Valor dos produtos (operação por dentro)' : 'Valor dos produtos (operação por dentro: a parcela menos os impostos por fora)',
            valor: porDentro, tipo: 'base', proporcional: true })
        for (const t of POR_DENTRO) {
            const v = e.nota.contidos[t as 'icms' | 'pis' | 'cofins']
            if (v !== null && v !== undefined) linhas.push({ chave: `contido_${t}`, rotulo: `${ROTULO[t]} contido`, valor: fatia(v), tipo: 'detalhe', proporcional: true })
        }
        for (const x of fora) linhas.push({ chave: `fora_${x.t}`, rotulo: `(+) ${ROTULO[x.t]} (por fora)`, valor: x.valor, tipo: 'soma', proporcional: true })
        const diferenca = c2(valorDaParcela - porDentro - somaFora)
        if (Math.abs(diferenca) >= 0.01) linhas.push({ chave: 'outros', rotulo: 'Outros valores da nota (frete, seguro, desconto, ST)', valor: diferenca, tipo: 'soma', proporcional: true })
    }
    linhas.push({ chave: 'parcela', rotulo: '= Valor da parcela (boleto)', valor: valorDaParcela, tipo: 'total' })

    // os créditos: só os que o regime credita; estornado não entra; o ano de teste fica à parte
    const creditaveis = new Set<string>(tributosCreditaveisDoRegime(e.regime) as (keyof TributosDaCompra)[])
    const porTributo = new Map<TributoDoResumo, number>()
    let anoDeTeste = 0
    const daEntrada = new Map<TributoDoResumo, { valor: number; anoTeste: boolean }>()
    // o crédito da liquidação não é pré-definido no modal: o gatilho do livro o apropria na baixa; aqui só a fatia e a situação dela
    const situacaoDaLiquidacao = new Map<TributoDoResumo, string>()
    for (const c of e.creditos) {
        const t = c.tributo.toLowerCase() as TributoDoResumo
        if (c.status === 'ESTORNADO' || !(t in ROTULO)) continue
        if (c.momento === 'LIQUIDACAO') {
            if (c.lancamento !== e.parcelaId) continue
            if (c.anoTeste) { anoDeTeste = c2(anoDeTeste + c.valor); continue }
            if (creditaveis.has(t)) {
                porTributo.set(t, c2((porTributo.get(t) ?? 0) + c.valor))
                situacaoDaLiquidacao.set(t, c.status === 'APROPRIADO' && c.competencia ? rotuloCbsIbsApropriado(c.competencia) : ROTULO_CBS_IBS_A_APROPRIAR)
            }
        } else {
            const atual = daEntrada.get(t) ?? { valor: 0, anoTeste: c.anoTeste }
            daEntrada.set(t, { valor: c2(atual.valor + c.valor), anoTeste: atual.anoTeste && c.anoTeste })
        }
    }
    for (const [t, x] of daEntrada) {
        const v = fatia(x.valor)
        if (x.anoTeste) { anoDeTeste = c2(anoDeTeste + v); continue }
        if (creditaveis.has(t)) porTributo.set(t, c2((porTributo.get(t) ?? 0) + v))
    }
    let creditos = 0
    for (const [grupo, tributos, rotulo] of [['dentro', POR_DENTRO, '(−) Créditos por dentro'], ['fora', POR_FORA, '(−) Créditos por fora']] as const) {
        const presentes = tributos.filter((t) => porTributo.has(t))
        if (!presentes.length) continue
        const soma = c2(presentes.reduce((s, t) => s + (porTributo.get(t) ?? 0), 0))
        creditos = c2(creditos + soma)
        linhas.push({ chave: `creditos_${grupo}`, rotulo, valor: soma, tipo: 'subtracao', proporcional: true })
        for (const t of presentes) {
            const situacao = situacaoDaLiquidacao.get(t)
            linhas.push({ chave: `credito_${t}`, rotulo: situacao ? `${ROTULO[t]}: ${situacao}` : ROTULO[t], valor: porTributo.get(t) ?? 0, tipo: 'detalhe', proporcional: true,
                ...(situacao ? { situacao } : {}) })
        }
    }
    const custo = c2(valorDaParcela - creditos)
    linhas.push({ chave: 'custo_liquido', rotulo: '= Custo líquido', valor: custo, tipo: 'total' })
    linhas.push(...fechamento())
    return { linhas, semDocumento: false, anoDeTeste }
}

/**
 * O aviso, não bloqueante, quando o valor digitado no "Registrar pagamento" difere da parcela de uma nota ou de um documento (dono do produto,
 * 29/12/2026: "mantém a regra atual: o crédito acompanha a nota"). Nulo quando não há documento, quando falta um dos valores ou quando são
 * iguais ao centavo.
 */
export function avisoDoValorAlterado(a: { comDocumento: boolean; valorDaParcela: number | null; valorDigitado: number | null; formatar: (v: number) => string }): string | null {
    if (!a.comDocumento || a.valorDaParcela === null || a.valorDigitado === null || !(a.valorDigitado > 0)) return null
    const original = c2(a.valorDaParcela)
    const digitado = c2(a.valorDigitado)
    if (digitado === original) return null
    const comeco = `O valor difere da parcela da nota (${a.formatar(original)}). Os créditos continuam os da nota.`
    return digitado > original
        ? `${comeco} Se pagou a mais por atraso, use o campo Multa por atraso.`
        : `${comeco} Se houve desconto, ele não gera crédito a menos.`
}
