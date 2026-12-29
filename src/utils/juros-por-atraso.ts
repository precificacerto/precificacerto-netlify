/**
 * juros-por-atraso.ts — os juros por atraso na baixa de uma conta a pagar (dono do produto, 29/12/2026).
 *
 * > "No lançamento de uma nota, ele vai apresentar o parcelamento no fluxo de caixa. E casualmente aconteça de fazer o pagamento com atraso,
 * > que pode gerar juros, esses juros nós temos que ter um local ali para adicionar o valor dos juros. E esses juros ficarão automaticamente na
 * > categoria dos juros."
 *
 * O QUE ESTE MÓDULO DECIDE (a regra pura; a gravação é a função `registrar_pagamento_com_juros`, migração 20261229000001, pela rota
 * `/api/cash-entries/pagamento-com-juros`):
 *  - o campo vazio (ou zero) é SEM juros: nenhum lançamento, e o "Registrar pagamento" segue pelo caminho de sempre, o UPDATE de
 *    `montarPayloadDaBaixa`. Gravar um lançamento de R$ 0,00 afirmaria que houve juros e eles deram zero (`ausente-vs-falso.md`; a mesma
 *    regra dos juros de compromisso, `separarJurosEPrincipal`);
 *  - com juros, a baixa e o lançamento dos juros vão JUNTOS, numa transação, pela rota. A parcela fica com o valor dela (R$ 1.000 pagos com
 *    R$ 25 de juros continuam R$ 1.000), e os juros viram conta própria em Despesa Financeira › Juros — a categoria que já existe
 *    (`CATEGORIA_JUROS`, a dos compromissos financeiros, e `CASHIER_CATEGORY.JUROS`), nunca uma nova;
 *  - o atraso em dias (pago em − vencimento) é só informação na tela: não decide nada nem é gravado.
 * Juros não geram crédito: a conta dos juros não tem linha no livro, e a seção Créditos não se abre nela.
 */
import { CATEGORIA_JUROS } from '@/utils/compromissos-financeiros'
import type { EntradaDaBaixa, PayloadDaBaixa } from '@/utils/baixa-de-parcela'
import { montarPayloadDaBaixa } from '@/utils/baixa-de-parcela'

/** A ligação dos juros com a conta de origem: `origin_type` (e `origin_id` = a conta), como o espelho do estorno faz com `ESTORNO`. */
export const ORIGEM_DOS_JUROS = 'JUROS_POR_ATRASO'
/** O grupo e a categoria que a função grava — os que já existem para juros. */
export const GRUPO_DOS_JUROS = 'DESPESA_FINANCEIRA'
export const CATEGORIA_DOS_JUROS = CATEGORIA_JUROS
/** O começo da descrição que a função grava: "Juros por atraso · " + a descrição da conta de origem. */
export const PREFIXO_DOS_JUROS = 'Juros por atraso · '

export const ROTULO_DO_CAMPO_DE_JUROS = 'Juros por atraso (R$)'
export const AJUDA_DO_CAMPO_DE_JUROS =
    'Opcional. Os juros viram um lançamento próprio em Despesa Financeira › Juros, pago na mesma data e forma. A parcela fica com o valor dela, e os juros não geram crédito.'
export const AVISO_JUROS_NAO_GERAM_CREDITO = 'Juros por atraso não geram crédito de impostos.'
export const AVISO_JUROS_SEM_ESTRUTURA =
    'Os juros por atraso ainda não estão no banco (migração 20261229000001, aplicada pelo pipeline depois do merge): registre o pagamento sem juros por enquanto.'
export const RECUSA_JUROS_NA_SECAO_CREDITOS = 'Esta conta é de juros por atraso: juros não geram crédito de impostos, e não recebem documento.'

/** As formas do enum `payment_method` de produção (pg_enum, medido em 28/12/2026). */
export const FORMAS_DO_BANCO = ['PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA', 'LANCAMENTOS_A_RECEBER', 'CHEQUE', 'CHEQUE_PRE_DATADO'] as const

/** O valor do campo, ou `null` quando não há juros (vazio, zero, não numérico). Nunca `0`. */
export function jurosInformados(v: unknown): number | null {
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

/** O lançamento é a conta de juros de outra conta? */
export function ehLancamentoDeJuros(e: { origin_type?: string | null } | null | undefined): boolean {
    return e?.origin_type === ORIGEM_DOS_JUROS
}

/** A conta pode receber juros por atraso? Só conta a pagar, ativa, não estornada, que não seja ela mesma juros ou espelho de estorno. */
export function aceitaJuros(e: { type?: string | null; origin_type?: string | null; is_active?: boolean | null; reversed_at?: string | null } | null | undefined): boolean {
    if (!e || e.type !== 'EXPENSE' || e.is_active === false || e.reversed_at) return false
    return e.origin_type !== ORIGEM_DOS_JUROS && e.origin_type !== 'ESTORNO'
}

export interface CorpoDosJuros {
    contaId: string
    pagoEm: string
    forma: string | null
    /** `null` = não mexer no valor da conta. */
    valor: number | null
    /** `null` = não mexer no vencimento. */
    vencimento: string | null
    juros: number
}

export type PlanoDoPagamento =
    | { caminho: 'DIRETO'; payload: PayloadDaBaixa }
    | { caminho: 'COM_JUROS'; corpo: CorpoDosJuros }

/**
 * O caminho do "Registrar pagamento": SEM juros, o UPDATE de sempre (o payload de `montarPayloadDaBaixa`, byte a byte o de antes); COM juros
 * numa conta que os aceita, o corpo da rota, com as mesmas colunas da baixa.
 */
export function planoDoPagamento(
    conta: { id: string; type?: string | null; origin_type?: string | null; is_active?: boolean | null; reversed_at?: string | null },
    baixa: EntradaDaBaixa,
    juros: unknown,
): PlanoDoPagamento {
    const valorDosJuros = jurosInformados(juros)
    if (valorDosJuros === null || !aceitaJuros(conta)) return { caminho: 'DIRETO', payload: montarPayloadDaBaixa(baixa) }
    return {
        caminho: 'COM_JUROS',
        corpo: {
            contaId: conta.id,
            pagoEm: baixa.pagoEm,
            forma: baixa.forma ?? null,
            valor: baixa.corrigirValor ? baixa.corrigirValor.para : null,
            vencimento: baixa.reagendar ? baixa.reagendar.para : null,
            juros: valorDosJuros,
        },
    }
}

const DATA = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const centavos = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6

/** A validação do corpo da rota. Campo a mais é recusado; o tenant nunca vem do corpo. */
export function validarPedidoDosJuros(corpo: unknown, hoje: string): { valor: CorpoDosJuros } | { erro: string } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { erro: 'Corpo inválido.' }
    const c = corpo as Record<string, unknown>
    const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'juros']
    const amais = Object.keys(c).filter((k) => !permitidos.includes(k))
    if (amais.length) return { erro: `Campo não aceito: ${amais.join(', ')}.` }
    if (typeof c.contaId !== 'string' || !UUID.test(c.contaId)) return { erro: 'Conta inválida.' }
    if (typeof c.pagoEm !== 'string' || !DATA.test(c.pagoEm) || Number.isNaN(Date.parse(c.pagoEm))) return { erro: 'Data do pagamento inválida.' }
    if (c.pagoEm > hoje) return { erro: `A data do pagamento (${c.pagoEm}) está no futuro: juros por atraso se lançam no pagamento que já aconteceu.` }
    if (c.forma !== null && c.forma !== undefined && !(FORMAS_DO_BANCO as readonly string[]).includes(String(c.forma))) return { erro: 'Forma de pagamento inválida.' }
    if (typeof c.juros !== 'number' || !Number.isFinite(c.juros) || c.juros <= 0 || !centavos(c.juros)) {
        return { erro: 'Juros por atraso: informe um valor maior que zero, em centavos. Vazio é sem juros, e não passa por aqui.' }
    }
    if (c.valor !== null && c.valor !== undefined && (typeof c.valor !== 'number' || !Number.isFinite(c.valor) || c.valor <= 0 || !centavos(c.valor))) {
        return { erro: 'Valor da conta inválido.' }
    }
    if (c.vencimento !== null && c.vencimento !== undefined && (typeof c.vencimento !== 'string' || !DATA.test(c.vencimento))) return { erro: 'Vencimento inválido.' }
    return {
        valor: {
            contaId: c.contaId, pagoEm: c.pagoEm, forma: (c.forma as string | null | undefined) ?? null,
            valor: (c.valor as number | null | undefined) ?? null, vencimento: (c.vencimento as string | null | undefined) ?? null, juros: c.juros,
        },
    }
}
