/**
 * A CONDIÇÃO DE PAGAMENTO DA NOTA DE COMPRA — o ACEITE de entrada que nutre o fluxo de caixa (dono do produto, 28/12/2026): "As condições de
 * pagamento estão atreladas a cada XML. O arquivo precisa de uma confirmação, um ACEITE de entrada, e pode gerar um pop-up para inserir a
 * condição de pagamento acordada, com os vencimentos. Os vencimentos são muito importantes para nutrir o fluxo de caixa. A pessoa compra os
 * materiais, vem o XML, ele é lançado e já nutre o fluxo de caixa e o estoque." Módulo PURO (sem rede, sem banco, sem relógio).
 *
 * AS REGRAS (e por que cada uma):
 *  - O VALOR A PAGAR é o TOTAL DA NOTA (`vNF`): é o que o fornecedor cobra, e é o que o Fluxo de Caixa já registra na nota de compra digitada
 *    ("§5 — o TOTAL DA NOTA, não o valor dos produtos", `fluxo-de-caixa/index.tsx`). O `vLiq` da fatura é o líquido da FATURA (vOrig − vDesc)
 *    e cobre só a parte faturada: com entrada paga no ato, ele é menor que a nota. Por isso ele não define o total; quando difere do `vNF`, a
 *    tela avisa com os dois números. Nota sem `vNF` é recusa nomeada (`faltou-dado-recusa-nomeada.md`): não se soma item para inventar o total.
 *  - COM DUPLICATAS (`cobr/dup`), as parcelas já vêm preenchidas (número, vencimento, valor) e são editáveis. SEM duplicatas, nada é sugerido:
 *    o usuário informa a forma, as parcelas e os vencimentos (com os atalhos 30, 30/60, 30/60/90, 28 dias e à vista).
 *  - A SOMA DAS PARCELAS fecha o valor a pagar ao centavo, ou é recusa com os dois valores — a mesma conferência do parcelamento do orçamento
 *    (`conferirParcelas`, uma regra só: `copia-divergente.md`).
 *  - A FORMA de pagamento é uma das do caixa (`payment_method`). O meio da nota (`tPag`) só a sugere quando ela é inequívoca; "depósito",
 *    "vale", "crédito loja", "sem pagamento" e "outros" não têm forma no caixa e ficam para o usuário escolher (`ausente-vs-falso.md`).
 *  - A CATEGORIA da despesa é uma das do regime (`expense-categories-by-regime.ts`, a lista do Fluxo de Caixa); o padrão é a matéria-prima do
 *    grupo Custo dos Produtos quando o regime a tem; sem ela, o usuário escolhe (nada se chuta).
 *  - "LANÇAR SEM FINANCEIRO" é escolha explícita, com o motivo, e fica marcada na nota: nota aceita sem condição de pagamento não existe.
 *  - CADA PARCELA CARREGA A IDENTIFICAÇÃO DA NOTA E DO FORNECEDOR (dono do produto, 28/12/2026: "as parcelas que vierem com a nota carregam as
 *    credenciais de identificação da nota e do fornecedor, bem como o valor"): o lançamento aponta a nota (`origin_type` ESTOQUE_NOTA +
 *    `origin_id`) e a ligação `estoque_nota_parcela` guarda a parcela (i de n) e o número da duplicata; a chave, o CNPJ, a razão social, a UF, a
 *    emissão e o total são LIDOS da nota e do fornecedor pelo vínculo, nunca copiados. A descrição em texto ("NF 124-1 · Dup 001 (1/3) ·
 *    Fornecedor X Ltda · CNPJ 12.345.678/0001-90") é a que o Fluxo de Caixa e a exportação já mostram; a tela do fluxo lê a origem do vínculo.
 *    O número da duplicata enviado tem de ser um dos da nota (XML); na entrada manual ele é informado.
 */
import { conferirParcelas, dividirEmCentavos, somarDiasNaData, type Parcela } from '@/utils/parcelamento-do-orcamento'
import { getExpenseCategoryOptionsForRegime, getGroupForCategoryByRegime } from '@/constants/expense-categories-by-regime'
import type { FaturaDaNota, PagamentoDaNota } from './nfe'

/** As formas de pagamento do caixa que uma compra pode ter (o enum `payment_method`, menos "Lançamentos a Receber", que é de venda). */
export const FORMAS_DO_CAIXA = ['BOLETO', 'PIX', 'TRANSFERENCIA', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'CHEQUE', 'CHEQUE_PRE_DATADO'] as const
export type FormaDoCaixa = (typeof FORMAS_DO_CAIXA)[number]
export const ROTULO_DA_FORMA: Record<FormaDoCaixa, string> = {
    BOLETO: 'Boleto', PIX: 'PIX', TRANSFERENCIA: 'Transferência', DINHEIRO: 'Dinheiro', CARTAO_CREDITO: 'Cartão de crédito',
    CARTAO_DEBITO: 'Cartão de débito', CHEQUE: 'Cheque', CHEQUE_PRE_DATADO: 'Cheque pré-datado',
}

/** Os meios de pagamento da NF-e (`tPag`, leiaute 4.00 e notas técnicas até 2023) e a forma do caixa que cada um é, quando é uma só. */
export const MEIOS_DA_NFE: Readonly<Record<string, { nome: string; forma: FormaDoCaixa | null }>> = {
    '01': { nome: 'Dinheiro', forma: 'DINHEIRO' },
    '02': { nome: 'Cheque', forma: 'CHEQUE' },
    '03': { nome: 'Cartão de crédito', forma: 'CARTAO_CREDITO' },
    '04': { nome: 'Cartão de débito', forma: 'CARTAO_DEBITO' },
    '05': { nome: 'Crédito loja', forma: null },
    '10': { nome: 'Vale alimentação', forma: null },
    '11': { nome: 'Vale refeição', forma: null },
    '12': { nome: 'Vale presente', forma: null },
    '13': { nome: 'Vale combustível', forma: null },
    '15': { nome: 'Boleto bancário', forma: 'BOLETO' },
    '16': { nome: 'Depósito bancário', forma: null },
    '17': { nome: 'PIX (dinâmico)', forma: 'PIX' },
    '18': { nome: 'Transferência bancária ou carteira digital', forma: 'TRANSFERENCIA' },
    '19': { nome: 'Programa de fidelidade, cashback ou crédito virtual', forma: null },
    '20': { nome: 'PIX (estático)', forma: 'PIX' },
    '21': { nome: 'Crédito em loja', forma: null },
    '22': { nome: 'Pagamento eletrônico não informado (falha de hardware)', forma: null },
    '90': { nome: 'Sem pagamento', forma: null },
    '99': { nome: 'Outros', forma: null },
}
export const nomeDoMeio = (codigo: string): string => MEIOS_DA_NFE[codigo]?.nome ?? `código ${codigo} (fora da tabela do leiaute)`

/** Os atalhos de prazo (dias a partir da data base, uma parcela por prazo). */
export const PRAZOS_COMUNS: ReadonlyArray<{ rotulo: string; dias: readonly number[] }> = [
    { rotulo: 'À vista', dias: [0] },
    { rotulo: '28 dias', dias: [28] },
    { rotulo: '30 dias', dias: [30] },
    { rotulo: '30/60', dias: [30, 60] },
    { rotulo: '30/60/90', dias: [30, 60, 90] },
]
export const PARCELAS_MAXIMAS = 60

/** As parcelas de um prazo (ex.: 30/60/90 a partir da emissão): o valor dividido em centavos, a sobra na última. */
export function parcelasPorPrazos(total: number, dias: readonly number[], dataBase: string): Parcela[] {
    if (!dias.length || dias.some((d) => !Number.isInteger(d) || d < 0)) throw new Error(`prazos inválidos: ${dias.join('/')}`)
    return dividirEmCentavos(total, dias.length).map((valor, i) => ({ data: somarDiasNaData(dataBase, dias[i]), valor }))
}

const reais = (v: number) => `R$ ${v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
const centavos = (v: number) => Math.round(v * 100)

export type MeioExibido = { codigo: string; nome: string; indicador: '0' | '1' | null; valor: number | null }
export type CondicaoSugerida = {
    /** O total da nota (`vNF`); nulo = a nota não o traz, e a condição é recusada até ele existir. */
    valorAPagar: number | null
    /** 'DUPLICATAS': a tabela veio da nota; 'INFORMAR': a nota não traz duplicatas, e o usuário informa. */
    origem: 'DUPLICATAS' | 'INFORMAR'
    parcelas: Array<Parcela & { duplicata: string | null }>
    /** A forma sugerida pelo meio da nota; nula quando a nota não diz, ou diz mais de uma, ou diz uma que o caixa não tem. */
    forma: FormaDoCaixa | null
    meios: MeioExibido[]
    fatura: FaturaDaNota | null
    avisos: string[]
}

/** O que o passo "Condição de pagamento" mostra ao abrir, a partir do que a nota traz. */
export function sugerirCondicao(nota: { valorTotal: number | null; pagamento: PagamentoDaNota | null }): CondicaoSugerida {
    const pg = nota.pagamento
    const avisos: string[] = []
    const meios: MeioExibido[] = (pg?.formas ?? []).map((f) => ({ codigo: f.codigo, nome: nomeDoMeio(f.codigo), indicador: f.indicador, valor: f.valor }))
    const formas = [...new Set(meios.map((m) => MEIOS_DA_NFE[m.codigo]?.forma).filter((f): f is FormaDoCaixa => !!f))]
    const forma = formas.length === 1 ? formas[0] : null
    if (formas.length > 1) avisos.push(`A nota declara mais de um meio de pagamento (${meios.map((m) => m.nome).join(', ')}): escolha a forma das parcelas.`)
    if (meios.length && meios.every((m) => m.codigo === '90')) avisos.push('A nota declara "sem pagamento" (tPag 90): confirme se há o que pagar, ou lance sem financeiro com o motivo.')
    const valorAPagar = nota.valorTotal
    if (valorAPagar === null) avisos.push('A nota não traz o valor total (vNF): sem ele as contas a pagar não podem ser lançadas.')
    const fat = pg?.fatura ?? null
    if (fat?.valorLiquido !== null && fat?.valorLiquido !== undefined && valorAPagar !== null && centavos(fat.valorLiquido) !== centavos(valorAPagar)) {
        avisos.push(`O líquido da fatura (vLiq ${reais(fat.valorLiquido)}) difere do total da nota (vNF ${reais(valorAPagar)}): a diferença pode ter sido paga no ato. As parcelas fecham o total da nota.`)
    }
    const dups = pg?.duplicatas ?? null
    if (!dups) return { valorAPagar, origem: 'INFORMAR', parcelas: [], forma, meios, fatura: fat, avisos }
    const parcelas = dups.map((d) => ({ data: d.vencimento, valor: d.valor, duplicata: d.numero }))
    const soma = dups.reduce((s, d) => s + centavos(d.valor), 0)
    if (valorAPagar !== null && soma !== centavos(valorAPagar)) {
        avisos.push(`As duplicatas da nota somam ${reais(soma / 100)} e o total da nota é ${reais(valorAPagar)}: ajuste as parcelas até a soma fechar.`)
    }
    return { valorAPagar, origem: 'DUPLICATAS', parcelas, forma, meios, fatura: fat, avisos }
}

/** A categoria padrão da compra de material no regime: a matéria-prima do Custo dos Produtos; nula quando o regime não a tem (o usuário escolhe). */
export function categoriaPadrao(regime: string | null | undefined): string | null {
    const opcoes = getExpenseCategoryOptionsForRegime(regime).flatMap((g) => g.options.map((o) => o.value))
    return opcoes.find((c) => getGroupForCategoryByRegime(regime, c) === 'CUSTO_PRODUTOS' && /^mat[ée]ria[\s-]*prima/i.test(c)) ?? null
}

/** As categorias de despesa do regime (as do Fluxo de Caixa), em grupos, para o seletor. */
export const categoriasDoRegime = (regime: string | null | undefined) => getExpenseCategoryOptionsForRegime(regime)

export type CondicaoEnviada =
    | { modo: 'CONTAS_A_PAGAR'; forma: string; categoria: string; parcelas: Array<{ vencimento: string; valor: number; duplicata: string | null }> }
    | { modo: 'SEM_FINANCEIRO'; motivo: string }

/** O que a função do banco recebe (`p_financeiro`), conferido; nenhum número vem do cliente sem passar pela conferência contra a nota. */
export type FinanceiroParaGravar =
    | { modo: 'CONTAS_A_PAGAR'; valor_a_pagar: number; forma: FormaDoCaixa; grupo: string; categoria: string; parcelas: Array<{ numero: number; vencimento: string; valor: number; duplicata: string | null; descricao: string }> }
    | { modo: 'SEM_FINANCEIRO'; motivo: string }

/** O CNPJ formatado (12.345.678/0001-90); o que não tem 14 dígitos volta como está. */
export const cnpjFormatado = (cnpj: string): string =>
    /^\d{14}$/.test(cnpj) ? `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}` : cnpj

export type IdentificacaoDaNota = { numero: string; serie: string; fornecedor: string; cnpj: string }

/** A descrição da parcela no Fluxo de Caixa: "NF 124-1 · Dup 001 (1/3) · Fornecedor X Ltda · CNPJ 12.345.678/0001-90". */
export function descricaoDaParcela(nota: IdentificacaoDaNota, duplicata: string | null, i: number, n: number): string {
    return `NF ${nota.numero}-${nota.serie}${duplicata ? ` · Dup ${duplicata}` : ''} (${i}/${n}) · ${nota.fornecedor.trim()} · CNPJ ${cnpjFormatado(nota.cnpj)}`
}

/**
 * Confere a condição contra a nota e o regime. Recusa nomeada: o valor a pagar que falta, a forma que o caixa não tem, a categoria fora do
 * regime, a parcela sem data ou sem valor, e a soma que não fecha (com os dois valores).
 */
export function conferirCondicao(
    c: CondicaoEnviada,
    nota: IdentificacaoDaNota & { valorAPagar: number | null; duplicatas: readonly string[] | null },
    regime: string | null | undefined,
): { ok: true; financeiro: FinanceiroParaGravar } | { ok: false; erro: string } {
    if (c.modo === 'SEM_FINANCEIRO') {
        const motivo = c.motivo.trim()
        if (motivo.length < 3 || motivo.length > 500) return { ok: false, erro: 'Lançar sem financeiro exige o motivo (3 a 500 caracteres).' }
        return { ok: true, financeiro: { modo: 'SEM_FINANCEIRO', motivo } }
    }
    if (nota.valorAPagar === null) return { ok: false, erro: `A nota ${nota.numero}-${nota.serie} não traz o valor total (vNF): as contas a pagar não podem ser lançadas sem ele.` }
    if (!(nota.valorAPagar > 0)) return { ok: false, erro: `A nota ${nota.numero}-${nota.serie} tem o total ${reais(nota.valorAPagar)}: não há o que pagar; lance sem financeiro, com o motivo.` }
    if (!(FORMAS_DO_CAIXA as readonly string[]).includes(c.forma)) return { ok: false, erro: `A forma de pagamento "${c.forma}" não é uma das do caixa (${FORMAS_DO_CAIXA.join(', ')}).` }
    const nasOpcoes = getExpenseCategoryOptionsForRegime(regime).some((g) => g.options.some((o) => o.value === c.categoria))
    const grupo = nasOpcoes ? getGroupForCategoryByRegime(regime, c.categoria) : undefined
    if (!grupo) return { ok: false, erro: `A categoria "${c.categoria}" não é uma das categorias de despesa do regime da empresa.` }
    if (c.parcelas.length > PARCELAS_MAXIMAS) return { ok: false, erro: `No máximo ${PARCELAS_MAXIMAS} parcelas (vieram ${c.parcelas.length}).` }
    // a duplicata enviada tem de ser uma da nota (XML); na manual (duplicatas nulas), ela é informada; uma duplicata, uma parcela
    for (const [i, p] of c.parcelas.entries()) {
        if (p.duplicata === null) continue
        if (nota.duplicatas && !nota.duplicatas.includes(p.duplicata)) return { ok: false, erro: `A parcela ${i + 1} aponta a duplicata ${p.duplicata}, que não está na nota (${nota.duplicatas.join(', ') || 'a nota não traz duplicatas'}).` }
        if (c.parcelas.findIndex((x) => x.duplicata === p.duplicata) !== i) return { ok: false, erro: `A duplicata ${p.duplicata} está em duas parcelas.` }
    }
    const conf = conferirParcelas(c.parcelas.map((p) => ({ data: p.vencimento, valor: p.valor })), nota.valorAPagar, 'da nota')
    if (!conf.ok) return { ok: false, erro: conf.erro }
    const n = c.parcelas.length
    return {
        ok: true,
        financeiro: {
            modo: 'CONTAS_A_PAGAR', valor_a_pagar: nota.valorAPagar, forma: c.forma as FormaDoCaixa, grupo, categoria: c.categoria,
            parcelas: c.parcelas.map((p, i) => ({ numero: i + 1, vencimento: p.vencimento, valor: centavos(p.valor) / 100, duplicata: p.duplicata, descricao: descricaoDaParcela(nota, p.duplicata, i + 1, n) })),
        },
    }
}
