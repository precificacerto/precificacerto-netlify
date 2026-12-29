/**
 * multa-por-atraso.ts — a multa por atraso na baixa de uma conta a pagar (dono do produto, 29/12/2026).
 *
 * > "No lançamento de uma nota, ele vai apresentar o parcelamento no fluxo de caixa. E casualmente aconteça de fazer o pagamento com atraso,
 * > que pode gerar juros, esses juros nós temos que ter um local ali para adicionar o valor dos juros."
 * > Depois: "É uma multa de atraso. Não seria juros [...]" E por fim: "Eu entendo que juros e multa é a mesma coisa. A gente pode deixar multa
 * > por atraso, né? Manter só esse." → UM campo, "Multa por atraso", na categoria própria da despesa financeira. A categoria "Juros" continua a
 * > dos compromissos financeiros (`CATEGORIA_JUROS`).
 * > E o estorno: "Ocorrendo um estorno, estorna tudo [...] se ela quiser, ela lança de novo."
 *
 * O QUE ESTE MÓDULO DECIDE (a regra pura; a gravação é a função `registrar_pagamento_com_multa`, migração 20261229000001, pela rota
 * `/api/cash-entries/pagamento-com-multa`):
 *  - o campo vazio (ou zero) é SEM multa: nenhum lançamento, e o "Registrar pagamento" segue pelo caminho de sempre, o UPDATE de
 *    `montarPayloadDaBaixa`. Gravar um lançamento de R$ 0,00 afirmaria que houve multa e ela deu zero (`ausente-vs-falso.md`);
 *  - com multa, a baixa e o lançamento vão JUNTOS, numa transação, pela rota. A parcela fica com o valor dela (R$ 1.000 pagos com R$ 10 de multa
 *    continuam R$ 1.000), e a multa vira conta própria em Despesa Financeira › Multa por atraso (`CASHIER_CATEGORY.MULTA_POR_ATRASO`);
 *  - o atraso em dias (pago em − vencimento) é só informação na tela: não decide nada nem é gravado.
 * A multa não gera crédito: a conta dela não tem linha no livro, e a seção Créditos não se abre nela.
 */
import { CASHIER_CATEGORY } from '@/constants/cashier-category'
import type { EntradaDaBaixa, PayloadDaBaixa } from '@/utils/baixa-de-parcela'
import { montarPayloadDaBaixa } from '@/utils/baixa-de-parcela'

/** A ligação da multa com a conta de origem: `origin_type` (e `origin_id` = a conta), como o espelho do estorno faz com `ESTORNO`. */
export const ORIGEM_DA_MULTA = 'MULTA_POR_ATRASO'
/** O grupo e a categoria que a função grava. */
export const GRUPO_DA_MULTA = CASHIER_CATEGORY.EXPENSE.MULTA_POR_ATRASO.group
export const CATEGORIA_DA_MULTA = CASHIER_CATEGORY.EXPENSE.MULTA_POR_ATRASO.value
/** O começo da descrição que a função grava: "Multa por atraso · " + a descrição da conta de origem. */
export const PREFIXO_DA_MULTA = 'Multa por atraso · '

export const ROTULO_DO_CAMPO_DE_MULTA = 'Multa por atraso (R$)'
export const AJUDA_DO_CAMPO_DE_MULTA =
    'Opcional. A multa vira um lançamento próprio em Despesa Financeira › Multa por atraso, pago na mesma data e forma. A parcela fica com o valor dela, e a multa não gera crédito.'
export const AVISO_MULTA_NAO_GERA_CREDITO = 'Multa por atraso não gera crédito de impostos.'
export const AVISO_MULTA_SEM_ESTRUTURA =
    'A multa por atraso ainda não está no banco (migração 20261229000001, aplicada pelo pipeline depois do merge): registre o pagamento sem multa por enquanto.'
export const RECUSA_MULTA_NA_SECAO_CREDITOS = 'Esta conta é de multa por atraso: multa não gera crédito de impostos, e não recebe documento.'

/** As formas do enum `payment_method` de produção (pg_enum, medido em 28/12/2026). */
export const FORMAS_DO_BANCO = ['PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA', 'LANCAMENTOS_A_RECEBER', 'CHEQUE', 'CHEQUE_PRE_DATADO'] as const

/** O valor do campo, ou `null` quando não há multa (vazio, zero, não numérico). Nunca `0`. */
export function multaInformada(v: unknown): number | null {
    if (v === null || v === undefined || v === '') return null
    const n = Number(v)
    if (!Number.isFinite(n) || n <= 0) return null
    return Math.round(n * 100) / 100
}

/** Dias entre o vencimento e o pagamento (positivo = atraso). `null` sem uma das duas datas. */
export function diasDeAtraso(vencimento: string | null | undefined, pagoEm: string | null | undefined): number | null {
    if (!vencimento || !pagoEm) return null
    const a = Date.parse(`${vencimento.slice(0, 10)}T00:00:00Z`)
    const b = Date.parse(`${pagoEm.slice(0, 10)}T00:00:00Z`)
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null
    return Math.round((b - a) / 86_400_000)
}

/** A frase do atraso, só informação. */
export function textoDoAtraso(dias: number | null): string | null {
    if (dias === null) return null
    if (dias > 0) return `Pago ${dias} ${dias === 1 ? 'dia' : 'dias'} depois do vencimento.`
    if (dias === 0) return 'Pago no dia do vencimento.'
    return `Pago ${-dias} ${dias === -1 ? 'dia' : 'dias'} antes do vencimento.`
}

/** O lançamento é a multa por atraso de outra conta? */
export function ehMultaPorAtraso(e: { origin_type?: string | null } | null | undefined): boolean {
    return e?.origin_type === ORIGEM_DA_MULTA
}

/** A conta pode receber multa? Só conta a pagar, ativa, não estornada, que não seja ela mesma multa ou espelho de estorno. */
export function aceitaMulta(e: { type?: string | null; origin_type?: string | null; is_active?: boolean | null; reversed_at?: string | null } | null | undefined): boolean {
    if (!e || e.type !== 'EXPENSE' || e.is_active === false || e.reversed_at) return false
    return !ehMultaPorAtraso(e) && e.origin_type !== 'ESTORNO'
}

export interface CorpoDaMulta {
    contaId: string
    pagoEm: string
    forma: string | null
    /** `null` = não mexer no valor da conta. */
    valor: number | null
    /** `null` = não mexer no vencimento. */
    vencimento: string | null
    multa: number
}

export type PlanoDoPagamento =
    | { caminho: 'DIRETO'; payload: PayloadDaBaixa }
    | { caminho: 'COM_MULTA'; corpo: CorpoDaMulta }

/**
 * O caminho do "Registrar pagamento": SEM multa, o UPDATE de sempre (o payload de `montarPayloadDaBaixa`, byte a byte o de antes); COM multa
 * numa conta que a aceita, o corpo da rota, com as mesmas colunas da baixa.
 */
export function planoDoPagamento(
    conta: { id: string; type?: string | null; origin_type?: string | null; is_active?: boolean | null; reversed_at?: string | null },
    baixa: EntradaDaBaixa,
    multa: unknown,
): PlanoDoPagamento {
    const valorDaMulta = multaInformada(multa)
    if (valorDaMulta === null || !aceitaMulta(conta)) return { caminho: 'DIRETO', payload: montarPayloadDaBaixa(baixa) }
    return {
        caminho: 'COM_MULTA',
        corpo: {
            contaId: conta.id,
            pagoEm: baixa.pagoEm,
            forma: baixa.forma ?? null,
            valor: baixa.corrigirValor ? baixa.corrigirValor.para : null,
            vencimento: baixa.reagendar ? baixa.reagendar.para : null,
            multa: valorDaMulta,
        },
    }
}

const DATA = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const centavos = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6

/** A validação do corpo da rota. Campo a mais é recusado; o tenant nunca vem do corpo. */
export function validarPedidoDaMulta(corpo: unknown, hoje: string): { valor: CorpoDaMulta } | { erro: string } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { erro: 'Corpo inválido.' }
    const c = corpo as Record<string, unknown>
    const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'multa']
    const amais = Object.keys(c).filter((k) => !permitidos.includes(k))
    if (amais.length) return { erro: `Campo não aceito: ${amais.join(', ')}.` }
    if (typeof c.contaId !== 'string' || !UUID.test(c.contaId)) return { erro: 'Conta inválida.' }
    if (typeof c.pagoEm !== 'string' || !DATA.test(c.pagoEm) || Number.isNaN(Date.parse(c.pagoEm))) return { erro: 'Data do pagamento inválida.' }
    if (c.pagoEm > hoje) return { erro: `A data do pagamento (${c.pagoEm}) está no futuro: a multa por atraso se lança no pagamento que já aconteceu.` }
    if (c.forma !== null && c.forma !== undefined && !(FORMAS_DO_BANCO as readonly string[]).includes(String(c.forma))) return { erro: 'Forma de pagamento inválida.' }
    if (typeof c.multa !== 'number' || !Number.isFinite(c.multa) || c.multa <= 0 || !centavos(c.multa)) {
        return { erro: 'Multa por atraso: informe um valor maior que zero, em centavos. Vazio é sem multa, e não passa por aqui.' }
    }
    if (c.valor !== null && c.valor !== undefined && (typeof c.valor !== 'number' || !Number.isFinite(c.valor) || c.valor <= 0 || !centavos(c.valor))) {
        return { erro: 'Valor da conta inválido.' }
    }
    if (c.vencimento !== null && c.vencimento !== undefined && (typeof c.vencimento !== 'string' || !DATA.test(c.vencimento))) return { erro: 'Vencimento inválido.' }
    return {
        valor: {
            contaId: c.contaId, pagoEm: c.pagoEm, forma: (c.forma as string | null | undefined) ?? null,
            valor: (c.valor as number | null | undefined) ?? null, vencimento: (c.vencimento as string | null | undefined) ?? null, multa: c.multa,
        },
    }
}
