/**
 * OS CRÉDITOS DO LIVRO NOVO NA DRE (dono do produto, 28/12/2026). Puro.
 *
 * Formulação do dono do produto, resumida: na liquidação de cada parcela, o total pago se divide em CUSTO LÍQUIDO e CRÉDITO (passível de
 * crédito), e isso abastece a DRE automaticamente. Somados, os dois dão o custo de aquisição. Na DRE é só leitura: a precificação é outra
 * instância, e nada aqui chega ao motor de preço.
 *
 * O bloco CUSTO DOS PRODUTOS da DRE (`custo-produtos-no-dre.ts`) já tem o lugar: "Custo bruto" (o que foi pago), "(−) Créditos recuperáveis sobre
 * compras" (com o detalhe por tributo) e "= Custo dos produtos líquido" (bruto − crédito). Até aqui o crédito vinha só das colunas `valor_*` da
 * conta a pagar (o bloco fiscal antigo, as notas antigas). Este módulo acrescenta o crédito do livro `credito_lancamento` (migrações
 * 20261228000002 e 20261228000003), com o mesmo formato (`TributosDaCompra` por mês), para os quatro leitores somarem do mesmo jeito: a DRE do
 * ano (`dre-ano-entradas.ts`), as duas consultas do Hub (`hub-engine.ts`) e a Análise Financeira (`pages/dfc/index.tsx`) — `copia-divergente.md`.
 *
 * O FILTRO (cada item tem caso que fica vermelho sem ele):
 *  - só o APROPRIADO: o "a apropriar" (a parcela de CBS/IBS ainda não paga) e o ESTORNADO (a conta excluída ou inativada) não entram;
 *  - no mês da COMPETÊNCIA que o livro gravou: a data do pagamento da parcela para CBS e IBS (o gatilho da baixa), a data de entrada para ICMS,
 *    PIS, COFINS e IPI. O livro é a fonte; o vencimento da conta não é relido;
 *  - a conta ATIVA do grupo CUSTO_PRODUTOS, como no caminho antigo: o bloco só existe nesse grupo, e o crédito de outra despesa (a conta de luz,
 *    em DESPESA_FIXA) subtraído do custo dos produtos daria um líquido que não é de compra nenhuma;
 *  - SEM DUPLICAR: a conta com algum `valor_*` diferente de zero segue pelo caminho antigo, e o livro dela não é somado (a função do banco já
 *    recusa essa conta; aqui a leitura não confia só nisso);
 *  - só os seis tributos do livro: o IS nunca credita, e um tributo fora da lista não é lido;
 *  - o REGIME decide o que credita na hora de somar (`creditoRecuperavelDaCompra` e `detalheDoCreditoPorTributo`, as mesmas do caminho antigo):
 *    nada no Simples e no MEI; CBS e IBS no Híbrido; os seis no Presumido e no Real.
 * O CBS e o IBS de 2026 (ano de teste) entram como crédito, como a DRE já trata o CBS e o IBS de 2026 das notas antigas (medido: a DRE os soma).
 * A tela "Créditos de impostos" os mostra à parte; a DRE não tem essa separação, e redesenhá-la não é desta etapa.
 */
import { creditoRecuperavelDaCompra, type RegimeDoBloco, type TributosDaCompra } from '@/utils/custo-produtos-no-dre'

/** Uma linha do livro como a rota `/api/creditos/dre` a devolve: o crédito e a conta a pagar de origem (nula quando a conta foi excluída). */
export type CreditoDoLivroNaDre = {
    tributo: string
    valor: number
    status: string
    competencia: string | null
    conta: {
        grupo: string | null
        ativa: boolean | null
        /** as colunas `valor_*` da conta (o bloco fiscal antigo); algum diferente de zero = a conta segue pelo caminho antigo */
        tributosAntigos: TributosDaCompra
    } | null
}

const DO_LIVRO: Readonly<Record<string, keyof TributosDaCompra>> = { ICMS: 'icms', PIS: 'pis', COFINS: 'cofins', IPI: 'ipi', CBS: 'cbs', IBS: 'ibs' }
const CAMPOS: readonly (keyof TributosDaCompra)[] = ['icms', 'pis', 'cofins', 'ipi', 'cbs', 'ibs']

/** A conta tem crédito no bloco fiscal antigo? Então é o caminho antigo que a conta, e o livro dela não soma. */
export function contaPeloCaminhoAntigo(t: TributosDaCompra): boolean {
    return CAMPOS.some((k) => { const v = Number(t[k]); return Number.isFinite(v) && v !== 0 })
}

/** O livro reduzido ao que a DRE soma: por mês da competência ('AAAA-MM'), os tributos abertos. Os meses sem crédito não aparecem. */
export function creditosDoLivroPorMes(linhas: readonly CreditoDoLivroNaDre[]): Record<string, TributosDaCompra> {
    const saida: Record<string, TributosDaCompra> = {}
    for (const l of linhas) {
        if (l.status !== 'APROPRIADO' || !l.competencia) continue
        const campo = DO_LIVRO[l.tributo]
        if (!campo) continue
        const c = l.conta
        if (!c || c.ativa !== true || c.grupo !== 'CUSTO_PRODUTOS' || contaPeloCaminhoAntigo(c.tributosAntigos)) continue
        const valor = Number(l.valor)
        if (!Number.isFinite(valor) || valor === 0) continue
        const mes = l.competencia.slice(0, 7)
        const acc = saida[mes] ?? (saida[mes] = {})
        acc[campo] = Math.round(((acc[campo] ?? 0) + valor) * 100) / 100
    }
    return saida
}

/**
 * Soma o crédito do livro de UM mês nos dois acumuladores dos leitores: o crédito recuperável (o que o regime credita) e os tributos abertos
 * (para as sub-linhas por tributo, que `detalheDoCreditoPorTributo` filtra pelo regime). É a mesma soma que o caminho antigo faz com os
 * `valor_*` da conta, escrita uma vez para os quatro leitores.
 */
export function acumularCreditoDoLivro(
    creditoPorMes: Record<string, number>,
    tributosPorMes: Record<string, TributosDaCompra>,
    chave: string,
    tributos: TributosDaCompra,
    regime: RegimeDoBloco,
): void {
    creditoPorMes[chave] = (creditoPorMes[chave] || 0) + creditoRecuperavelDaCompra(tributos, regime)
    const acc = tributosPorMes[chave] ?? (tributosPorMes[chave] = {})
    for (const k of CAMPOS) {
        const v = Number(tributos[k])
        if (!Number.isFinite(v) || v === 0) continue
        acc[k] = (acc[k] ?? 0) + v
    }
}
