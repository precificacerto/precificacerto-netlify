/**
 * O CUSTO POR LOTES, PEPS/FIFO (dono do produto, 28/12/2026). Puro: recebe os movimentos gravados e REPRODUZ o consumo dos lotes, na ordem das
 * datas. Nada do consumo é gravado: gravado é só o FATO (a entrada com o lote e o custo; a saída com a quantidade; o estorno apontando a saída).
 * Por isso o lançamento RETROATIVO recalcula sozinho — a nota de 05/07 lançada em 10/07 entra antes da baixa de 08/07 na próxima leitura — e nada
 * precisa ser apagado ou regravado.
 *
 * AS REGRAS:
 *  - cada entrada (nota, ajuste de entrada) é um LOTE: data, quantidade e custo unitário líquido;
 *  - a saída (baixa da produção, ajuste de saída, NF-e de saída) consome os lotes MAIS ANTIGOS primeiro; o valor da saída é a soma do que tirou de cada lote;
 *  - o valor do estoque é Σ (saldo do lote × custo do lote), nunca um preço único;
 *  - ORDEM: pela data; no mesmo dia, as entradas antes das saídas; depois, a ordem em que foram lançados;
 *  - SALDO NEGATIVO É PERMITIDO (nunca cortado em zero): a parte da saída que não achou lote fica "sem custo" e é coberta pela PRÓXIMA entrada,
 *    que a paga no instante em que entra (o valor dessa cobertura conta como saída do período da entrada, para que o valor feche:
 *    inicial + entradas − saídas = final);
 *  - o ESTORNO devolve aos MESMOS lotes exatamente o que a saída tirou de cada um (e cancela o que ainda estava sem custo).
 */

/**
 * SAIDA_NFE (dono do produto, 31/12/2026, migração 20261231000100): o item de NF-e de saída classificado como mercadoria do estoque; sai dos
 * lotes mais antigos como as outras saídas, e o ESTORNO dele (a nota cancelada) devolve aos mesmos lotes.
 */
export type TipoDeMovimento = 'ENTRADA' | 'BAIXA' | 'ESTORNO' | 'AJUSTE_ENTRADA' | 'AJUSTE_SAIDA' | 'SAIDA_NFE'
export const TIPOS_DE_ENTRADA: readonly TipoDeMovimento[] = ['ENTRADA', 'AJUSTE_ENTRADA']
export const TIPOS_DE_SAIDA: readonly TipoDeMovimento[] = ['BAIXA', 'AJUSTE_SAIDA', 'SAIDA_NFE']

export type MovimentoGravado = {
    id: string
    itemId: string
    data: string
    tipo: TipoDeMovimento
    /** Sempre positiva: o sentido é do tipo. */
    quantidade: number
    /** O lote que a entrada criou (ENTRADA, AJUSTE_ENTRADA). */
    lote: { id: string; custoUnitario: number; rotulo: string } | null
    /** A saída que este estorno desfaz. */
    estornoDe: string | null
    /** Para desempatar no mesmo dia: o instante do lançamento. */
    criadoEm: string
}

export type Consumo = { loteId: string; rotulo: string; quantidade: number; custoUnitario: number; valor: number; /** a data do evento que fez o consumo */ em: string }

export type LinhaDaFicha = {
    movimento: MovimentoGravado
    /** Com sinal: entrada positiva, saída negativa. */
    quantidade: number
    /** Entrada: o valor do lote; saída: o valor tirado dos lotes até agora (negativo); estorno: o devolvido. */
    valor: number
    custoUnitario: number | null
    consumos: Consumo[]
    /** A parte da saída que ainda não achou lote (saldo negativo). */
    semCusto: number
    /** Na entrada: o que ela pagou de saídas que estavam sem custo. */
    cobriu: Array<{ movimentoId: string; quantidade: number; valor: number }>
    saldoQuantidade: number
    saldoValor: number
}

type Lote = { id: string; rotulo: string; custo: number; restante: number }
type Pendente = { movimentoId: string; quantidade: number }

const q6 = (v: number) => Math.round(v * 1e6) / 1e6
const c2 = (v: number) => Math.round(v * 100) / 100
const ehEntrada = (t: TipoDeMovimento) => t === 'ENTRADA' || t === 'AJUSTE_ENTRADA'

/** A ordem do PEPS: data; no mesmo dia, entradas antes; depois o lançamento. */
export function ordenar(movs: readonly MovimentoGravado[]): MovimentoGravado[] {
    const peso = (t: TipoDeMovimento) => (ehEntrada(t) ? 0 : t === 'ESTORNO' ? 2 : 1)
    return [...movs].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : peso(a.tipo) - peso(b.tipo) || (a.criadoEm < b.criadoEm ? -1 : a.criadoEm > b.criadoEm ? 1 : a.id < b.id ? -1 : 1)))
}

/**
 * A ficha (kardex) de UM item: cada movimento, na ordem do PEPS, com o consumo e o saldo depois dele. `ate` (opcional, AAAA-MM-DD): só os
 * movimentos até aquela data entram (o estado no fim do dia).
 */
export function fichaDoItem(movimentos: readonly MovimentoGravado[], ate?: string): LinhaDaFicha[] {
    const lotes: Lote[] = []
    const pendentes: Pendente[] = []
    const linhas: LinhaDaFicha[] = []
    const linhaDe = new Map<string, LinhaDaFicha>()
    let saldoQuantidade = 0
    const valorEmLotes = () => c2(lotes.reduce((s, l) => s + l.restante * l.custo, 0))
    for (const m of ordenar(movimentos)) {
        if (ate !== undefined && m.data > ate) break
        const linha: LinhaDaFicha = { movimento: m, quantidade: 0, valor: 0, custoUnitario: null, consumos: [], semCusto: 0, cobriu: [], saldoQuantidade: 0, saldoValor: 0 }
        if (ehEntrada(m.tipo)) {
            if (!m.lote) throw new Error(`a entrada ${m.id} não tem lote`)
            const lote: Lote = { id: m.lote.id, rotulo: m.lote.rotulo, custo: m.lote.custoUnitario, restante: m.quantidade }
            lotes.push(lote)
            linha.quantidade = m.quantidade
            linha.custoUnitario = lote.custo
            linha.valor = c2(m.quantidade * lote.custo)
            saldoQuantidade = q6(saldoQuantidade + m.quantidade)
            // a entrada paga primeiro o que estava sem custo (as saídas mais antigas primeiro)
            while (pendentes.length && lote.restante > 0) {
                const p = pendentes[0]
                const q = Math.min(p.quantidade, lote.restante)
                const valor = c2(q * lote.custo)
                const saida = linhaDe.get(p.movimentoId) as LinhaDaFicha
                saida.consumos.push({ loteId: lote.id, rotulo: lote.rotulo, quantidade: q6(q), custoUnitario: lote.custo, valor, em: m.data })
                saida.semCusto = q6(saida.semCusto - q)
                linha.cobriu.push({ movimentoId: p.movimentoId, quantidade: q6(q), valor })
                lote.restante = q6(lote.restante - q)
                p.quantidade = q6(p.quantidade - q)
                if (p.quantidade <= 0) pendentes.shift()
            }
        } else if (m.tipo === 'ESTORNO') {
            const original = m.estornoDe ? linhaDe.get(m.estornoDe) : undefined
            if (!original) throw new Error(`o estorno ${m.id} aponta uma saída que não existe antes dele (${m.estornoDe})`)
            for (const c of original.consumos) {
                const lote = lotes.find((l) => l.id === c.loteId) as Lote
                lote.restante = q6(lote.restante + c.quantidade)
                linha.consumos.push({ ...c, em: m.data })
                linha.valor = c2(linha.valor + c.valor)
            }
            const i = pendentes.findIndex((p) => p.movimentoId === original.movimento.id)
            if (i >= 0) pendentes.splice(i, 1)
            linha.quantidade = m.quantidade
            saldoQuantidade = q6(saldoQuantidade + m.quantidade)
        } else {
            let falta = m.quantidade
            for (const lote of lotes) {
                if (falta <= 0) break
                if (lote.restante <= 0) continue
                const q = Math.min(falta, lote.restante)
                linha.consumos.push({ loteId: lote.id, rotulo: lote.rotulo, quantidade: q6(q), custoUnitario: lote.custo, valor: c2(q * lote.custo), em: m.data })
                lote.restante = q6(lote.restante - q)
                falta = q6(falta - q)
            }
            if (falta > 0) { linha.semCusto = falta; pendentes.push({ movimentoId: m.id, quantidade: falta }) }
            linha.quantidade = -m.quantidade
            saldoQuantidade = q6(saldoQuantidade - m.quantidade)
        }
        linha.saldoQuantidade = saldoQuantidade
        linha.saldoValor = valorEmLotes()
        linhas.push(linha)
        linhaDe.set(m.id, linha)
    }
    // o valor e o custo médio da saída (e do estorno) com tudo o que ela consumiu até o fim
    for (const l of linhas) {
        if (TIPOS_DE_SAIDA.includes(l.movimento.tipo)) {
            const valor = c2(l.consumos.reduce((s, c) => s + c.valor, 0))
            const comCusto = q6(l.consumos.reduce((s, c) => s + c.quantidade, 0))
            l.valor = -valor
            l.custoUnitario = comCusto > 0 ? Math.round((valor / comCusto) * 1e6) / 1e6 : null
        } else if (l.movimento.tipo === 'ESTORNO') {
            const comCusto = q6(l.consumos.reduce((s, c) => s + c.quantidade, 0))
            l.custoUnitario = comCusto > 0 ? Math.round((l.valor / comCusto) * 1e6) / 1e6 : null
        }
    }
    return linhas
}

export type LinhaDoPanorama = {
    itemId: string
    inicial: { quantidade: number; valor: number }
    entradas: { quantidade: number; valor: number }
    saidas: { quantidade: number; valor: number }
    final: { quantidade: number; valor: number }
    /** Quantidade de saída ainda sem lote no fim do período (saldo negativo): sem custo, nunca valorada por aproximação. */
    semCusto: number
}

/**
 * O PANORAMA de um item num período [de, ate] (AAAA-MM-DD, inclusivos): o saldo no fim do dia anterior, o que entrou e saiu, e o saldo no fim.
 * Entradas: as notas, os ajustes de entrada e os estornos. Saídas: a quantidade das baixas e dos ajustes de saída DO PERÍODO; o valor das saídas é
 * o que os lotes pagaram DENTRO do período (inclusive a cobertura de uma saída antiga que estava sem custo). Fecha: inicial + entradas − saídas =
 * final, em quantidade e em R$.
 */
export function panoramaDoItem(itemId: string, movimentos: readonly MovimentoGravado[], de: string, ate: string): LinhaDoPanorama {
    const ficha = fichaDoItem(movimentos, ate)
    const antes = ficha.filter((l) => l.movimento.data < de)
    const no = ficha.filter((l) => l.movimento.data >= de)
    const ultimo = antes[antes.length - 1]
    const inicial = { quantidade: ultimo?.saldoQuantidade ?? 0, valor: ultimo?.saldoValor ?? 0 }
    const fim = ficha[ficha.length - 1]
    const final = { quantidade: fim?.saldoQuantidade ?? 0, valor: fim?.saldoValor ?? 0 }
    const entradas = { quantidade: 0, valor: 0 }
    const saidas = { quantidade: 0, valor: 0 }
    for (const l of no) {
        if (l.quantidade > 0) { entradas.quantidade = q6(entradas.quantidade + l.quantidade); entradas.valor = c2(entradas.valor + l.valor) }
        else saidas.quantidade = q6(saidas.quantidade - l.quantidade)
    }
    // o valor das saídas: o que saiu dos lotes no período, pela conta que fecha (o consumo atribuído a cada saída pode ter acontecido depois)
    saidas.valor = c2(inicial.valor + entradas.valor - final.valor)
    const semCusto = q6(ficha.reduce((s, l) => s + l.semCusto, 0))
    return { itemId, inicial, entradas, saidas, final, semCusto }
}
