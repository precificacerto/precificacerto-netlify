/**
 * juros-por-atraso.ts — os juros e a multa por atraso na baixa de uma conta a pagar (dono do produto, 29/12/2026).
 *
 * > "No lançamento de uma nota, ele vai apresentar o parcelamento no fluxo de caixa. E casualmente aconteça de fazer o pagamento com atraso,
 * > que pode gerar juros, esses juros nós temos que ter um local ali para adicionar o valor dos juros. E esses juros ficarão automaticamente na
 * > categoria dos juros."
 * > E a multa: "É uma multa de atraso. Não seria juros, mas de fato é uma taxa [...] veja qual que se encaixa melhor." → a categoria própria
 * > "Multa por atraso" (multa moratória) na despesa financeira.
 * > E o estorno: "Ocorrendo um estorno, estorna tudo [...] se ela quiser, ela lança de novo."
 *
 * O QUE ESTE MÓDULO DECIDE (a regra pura; a gravação é a função `registrar_pagamento_com_acrescimos`, migração 20261229000001, pela rota
 * `/api/cash-entries/pagamento-com-acrescimos`):
 *  - cada campo vazio (ou zero) é SEM aquele acréscimo. Os dois vazios: nenhum lançamento, e o "Registrar pagamento" segue pelo caminho de
 *    sempre, o UPDATE de `montarPayloadDaBaixa`. Gravar um lançamento de R$ 0,00 afirmaria que houve juros e eles deram zero
 *    (`ausente-vs-falso.md`; a mesma regra dos juros de compromisso, `separarJurosEPrincipal`);
 *  - com juros e/ou multa, a baixa e os lançamentos vão JUNTOS, numa transação, pela rota. A parcela fica com o valor dela (R$ 1.000 pagos com
 *    R$ 25 de juros e R$ 10 de multa continuam R$ 1.000), e cada acréscimo vira conta própria na despesa financeira: os juros na categoria que
 *    já existe (`CATEGORIA_JUROS`, a dos compromissos, e `CASHIER_CATEGORY.JUROS`), a multa em `CASHIER_CATEGORY.MULTA_POR_ATRASO`;
 *  - o atraso em dias (pago em − vencimento) é só informação na tela: não decide nada nem é gravado.
 * Os acréscimos não geram crédito: a conta deles não tem linha no livro, e a seção Créditos não se abre nela.
 */
import { CATEGORIA_JUROS } from '@/utils/compromissos-financeiros'
import { CASHIER_CATEGORY } from '@/constants/cashier-category'
import type { EntradaDaBaixa, PayloadDaBaixa } from '@/utils/baixa-de-parcela'
import { montarPayloadDaBaixa } from '@/utils/baixa-de-parcela'

/** A ligação de cada acréscimo com a conta de origem: `origin_type` (e `origin_id` = a conta), como o espelho do estorno faz com `ESTORNO`. */
export const ORIGEM_DOS_JUROS = 'JUROS_POR_ATRASO'
export const ORIGEM_DA_MULTA = 'MULTA_POR_ATRASO'
export const ORIGENS_DOS_ACRESCIMOS = [ORIGEM_DOS_JUROS, ORIGEM_DA_MULTA] as const
/** O grupo e as categorias que a função grava. */
export const GRUPO_DOS_ACRESCIMOS = 'DESPESA_FINANCEIRA'
export const CATEGORIA_DOS_JUROS = CATEGORIA_JUROS
export const CATEGORIA_DA_MULTA = CASHIER_CATEGORY.EXPENSE.MULTA_POR_ATRASO.value
/** O começo da descrição que a função grava: o prefixo + a descrição da conta de origem. */
export const PREFIXO_DOS_JUROS = 'Juros por atraso · '
export const PREFIXO_DA_MULTA = 'Multa por atraso · '

export const ROTULO_DO_CAMPO_DE_JUROS = 'Juros por atraso (R$)'
export const ROTULO_DO_CAMPO_DE_MULTA = 'Multa por atraso (R$)'
export const AJUDA_DOS_CAMPOS =
    'Opcionais. Cada valor vira um lançamento próprio em Despesa Financeira (Juros ou Multa por atraso), pago na mesma data e forma. A parcela fica com o valor dela, e juros e multa não geram crédito.'
export const AVISO_ACRESCIMO_NAO_GERA_CREDITO = 'Juros e multa por atraso não geram crédito de impostos.'
export const AVISO_ACRESCIMOS_SEM_ESTRUTURA =
    'Os juros e a multa por atraso ainda não estão no banco (migração 20261229000001, aplicada pelo pipeline depois do merge): registre o pagamento sem eles por enquanto.'
export const RECUSA_ACRESCIMO_NA_SECAO_CREDITOS = 'Esta conta é de juros ou multa por atraso: eles não geram crédito de impostos, e não recebem documento.'

/** As formas do enum `payment_method` de produção (pg_enum, medido em 28/12/2026). */
export const FORMAS_DO_BANCO = ['PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'BOLETO', 'TRANSFERENCIA', 'LANCAMENTOS_A_RECEBER', 'CHEQUE', 'CHEQUE_PRE_DATADO'] as const

/** O valor do campo, ou `null` quando não há acréscimo (vazio, zero, não numérico). Nunca `0`. */
export function valorInformado(v: unknown): number | null {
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

/** O lançamento é o juros ou a multa por atraso de outra conta? */
export function ehAcrescimoPorAtraso(e: { origin_type?: string | null } | null | undefined): boolean {
    return (ORIGENS_DOS_ACRESCIMOS as readonly string[]).includes(String(e?.origin_type ?? ''))
}

/** A conta pode receber acréscimos? Só conta a pagar, ativa, não estornada, que não seja ela mesma acréscimo ou espelho de estorno. */
export function aceitaAcrescimos(e: { type?: string | null; origin_type?: string | null; is_active?: boolean | null; reversed_at?: string | null } | null | undefined): boolean {
    if (!e || e.type !== 'EXPENSE' || e.is_active === false || e.reversed_at) return false
    return !ehAcrescimoPorAtraso(e) && e.origin_type !== 'ESTORNO'
}

export interface CorpoDosAcrescimos {
    contaId: string
    pagoEm: string
    forma: string | null
    /** `null` = não mexer no valor da conta. */
    valor: number | null
    /** `null` = não mexer no vencimento. */
    vencimento: string | null
    /** `null` = sem juros. */
    juros: number | null
    /** `null` = sem multa. */
    multa: number | null
}

export type PlanoDoPagamento =
    | { caminho: 'DIRETO'; payload: PayloadDaBaixa }
    | { caminho: 'COM_ACRESCIMOS'; corpo: CorpoDosAcrescimos }

/**
 * O caminho do "Registrar pagamento": SEM juros nem multa, o UPDATE de sempre (o payload de `montarPayloadDaBaixa`, byte a byte o de antes);
 * com algum dos dois numa conta que os aceita, o corpo da rota, com as mesmas colunas da baixa.
 */
export function planoDoPagamento(
    conta: { id: string; type?: string | null; origin_type?: string | null; is_active?: boolean | null; reversed_at?: string | null },
    baixa: EntradaDaBaixa,
    acrescimos: { juros?: unknown; multa?: unknown },
): PlanoDoPagamento {
    const juros = valorInformado(acrescimos.juros)
    const multa = valorInformado(acrescimos.multa)
    if ((juros === null && multa === null) || !aceitaAcrescimos(conta)) return { caminho: 'DIRETO', payload: montarPayloadDaBaixa(baixa) }
    return {
        caminho: 'COM_ACRESCIMOS',
        corpo: {
            contaId: conta.id,
            pagoEm: baixa.pagoEm,
            forma: baixa.forma ?? null,
            valor: baixa.corrigirValor ? baixa.corrigirValor.para : null,
            vencimento: baixa.reagendar ? baixa.reagendar.para : null,
            juros,
            multa,
        },
    }
}

const DATA = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const centavos = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6
const acrescimoValido = (v: unknown) => v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v) && v > 0 && centavos(v))

/** A validação do corpo da rota. Campo a mais é recusado; o tenant nunca vem do corpo. */
export function validarPedidoDosAcrescimos(corpo: unknown, hoje: string): { valor: CorpoDosAcrescimos } | { erro: string } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { erro: 'Corpo inválido.' }
    const c = corpo as Record<string, unknown>
    const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'juros', 'multa']
    const amais = Object.keys(c).filter((k) => !permitidos.includes(k))
    if (amais.length) return { erro: `Campo não aceito: ${amais.join(', ')}.` }
    if (typeof c.contaId !== 'string' || !UUID.test(c.contaId)) return { erro: 'Conta inválida.' }
    if (typeof c.pagoEm !== 'string' || !DATA.test(c.pagoEm) || Number.isNaN(Date.parse(c.pagoEm))) return { erro: 'Data do pagamento inválida.' }
    if (c.pagoEm > hoje) return { erro: `A data do pagamento (${c.pagoEm}) está no futuro: juros e multa por atraso se lançam no pagamento que já aconteceu.` }
    if (c.forma !== null && c.forma !== undefined && !(FORMAS_DO_BANCO as readonly string[]).includes(String(c.forma))) return { erro: 'Forma de pagamento inválida.' }
    if (!acrescimoValido(c.juros)) return { erro: 'Juros por atraso: informe um valor maior que zero, em centavos, ou deixe vazio.' }
    if (!acrescimoValido(c.multa)) return { erro: 'Multa por atraso: informe um valor maior que zero, em centavos, ou deixe vazio.' }
    if ((c.juros ?? null) === null && (c.multa ?? null) === null) return { erro: 'Informe os juros, a multa ou os dois. Sem nenhum, o pagamento não passa por aqui.' }
    if (c.valor !== null && c.valor !== undefined && (typeof c.valor !== 'number' || !Number.isFinite(c.valor) || c.valor <= 0 || !centavos(c.valor))) {
        return { erro: 'Valor da conta inválido.' }
    }
    if (c.vencimento !== null && c.vencimento !== undefined && (typeof c.vencimento !== 'string' || !DATA.test(c.vencimento))) return { erro: 'Vencimento inválido.' }
    return {
        valor: {
            contaId: c.contaId, pagoEm: c.pagoEm, forma: (c.forma as string | null | undefined) ?? null,
            valor: (c.valor as number | null | undefined) ?? null, vencimento: (c.vencimento as string | null | undefined) ?? null,
            juros: (c.juros as number | null | undefined) ?? null, multa: (c.multa as number | null | undefined) ?? null,
        },
    }
}
