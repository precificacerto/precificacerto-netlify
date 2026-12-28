/**
 * O PARCELAMENTO DO ORÇAMENTO — módulo PURO (sem rede, sem banco, sem relógio: a data base é argumento).
 *
 * O pedido do dono do produto (24/12/2026), registrado como foi dito: "fazer a definição primeiro do formato de pagamento, se é dinheiro, se é
 * cartão, se é boleto, e depois a gente tem uma seção dentro do método de pagamento que é parcelamento. Vai ser com entrada ou sem entrada, e
 * depois em quantidade de vezes. Uma vez, 2 vezes, 3 vezes, 4 vezes, 5 vezes, que caracteriza exatamente a informação anterior, que é entrada
 * mais 2, né? Se tem entrada, com entrada ou sem entrada, definiu com entrada, então é 1 mais 2, né? Sem entrada seria 3 corridos, e aí ele já
 * considera ali os dias, né? Que podem ser alterados também manualmente."
 *
 * AS REGRAS (e por que cada uma):
 *  - a QUANTIDADE é o total de parcelas ("com entrada [e 3 vezes] é 1 mais 2; sem entrada seria 3 corridos");
 *  - com entrada, a 1ª parcela é a ENTRADA, na data base (no ato), e as demais a cada 30 dias; sem entrada, todas a cada 30 dias a partir da
 *    data base (30, 60, 90...) — o mesmo passo de 30 dias dos presets que o sistema já tinha (`buildInstallmentsByPreset`);
 *  - o valor é dividido em CENTAVOS, e a sobra do arredondamento vai para a ÚLTIMA parcela: a soma fecha o total exato, sem centavo perdido;
 *  - a tabela gerada é editável (data e valor); a conferência recusa, com o nome e o número, a soma que não fecha o total, a data que falta e o
 *    valor que não é positivo (`faltou-dado-recusa-nomeada.md`: nunca se aproxima).
 *
 * O FORMATO decide se há parcelamento, e o que ele grava (a cadeia até o fluxo de caixa, medida em 24/12/2026 em `vendas/index.tsx`,
 * `handleRegisterSaleFromBudget`, e `orcamentos/index.tsx`, `handleFinalizeBudget`):
 *  - CARTAO_CREDITO: só a quantidade de vezes (`budgets.installments`); a venda lança uma parcela por mês a partir do mês seguinte, como já
 *    lançava — a data é da operadora, não do orçamento, e uma tabela de datas aqui seria um número que a venda não usa;
 *  - CARTAO_DEBITO: à vista (débito não parcela); LANCAMENTOS_A_RECEBER: vai para "a receber", sem parcela;
 *  - os demais (dinheiro, Pix, transferência, cheque, boleto, cheque pré-datado): com entrada ou sem entrada, quantidade, e a tabela, gravada
 *    em `budget_installment_rows` — a mesma tabela que o boleto e o cheque pré-datado já usavam, e que a efetivação da venda já lê.
 */

export type ModoDoFormato = 'PARCELAS' | 'SO_QUANTIDADE' | 'A_VISTA' | 'A_RECEBER'

/** Os formatos que o sistema já tinha (`PAYMENT_METHODS` do orçamento e da venda), cada um com o que o parcelamento faz nele. */
const MODO_DO_FORMATO: Readonly<Record<string, ModoDoFormato>> = {
    PIX: 'PARCELAS',
    DINHEIRO: 'PARCELAS',
    TRANSFERENCIA: 'PARCELAS',
    CHEQUE: 'PARCELAS',
    BOLETO: 'PARCELAS',
    CHEQUE_PRE_DATADO: 'PARCELAS',
    CARTAO_CREDITO: 'SO_QUANTIDADE',
    CARTAO_DEBITO: 'A_VISTA',
    LANCAMENTOS_A_RECEBER: 'A_RECEBER',
}

/** O que o parcelamento faz no formato; formato desconhecido ou vazio não parcela (nada se inventa para ele). */
export function modoDoFormato(formato: string | null | undefined): ModoDoFormato {
    return (formato && MODO_DO_FORMATO[formato]) || 'A_VISTA'
}

/** Boleto e cheque pré-datado EXIGEM as datas (já exigiam na efetivação da venda: "Informe ao menos uma data e valor de recebimento"). */
export function formatoExigeParcelas(formato: string | null | undefined): boolean {
    return formato === 'BOLETO' || formato === 'CHEQUE_PRE_DATADO'
}

export const QUANTIDADE_MAXIMA = 12
export const DIAS_ENTRE_PARCELAS = 30
export const QUANTIDADES: readonly number[] = Array.from({ length: QUANTIDADE_MAXIMA }, (_, i) => i + 1)

export type Parcela = { data: string | null; valor: number }

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/
const DIA_MS = 86_400_000

function somarDias(data: string, dias: number): string {
    const m = DATA.exec(data)
    if (!m) throw new Error(`data base fora da forma AAAA-MM-DD: ${data}`)
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + dias * DIA_MS)
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

const emCentavos = (v: number) => Math.round(v * 100)

/**
 * Gera as parcelas. `quantidade` é o total de parcelas (1..12); `comEntrada` põe a 1ª na data base. O valor se divide em centavos e a sobra
 * vai para a última. Quantidade fora de 1..12, ou total negativo, é erro de quem chama (a tela só oferece 1..12).
 */
export function gerarParcelas(p: { total: number; quantidade: number; comEntrada: boolean; dataBase: string }): Parcela[] {
    const { total, quantidade, comEntrada, dataBase } = p
    if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > QUANTIDADE_MAXIMA) {
        throw new Error(`quantidade de parcelas fora de 1 a ${QUANTIDADE_MAXIMA}: ${quantidade}`)
    }
    const valores = dividirEmCentavos(total, quantidade)
    return valores.map((valor, i) => ({ data: somarDias(dataBase, (comEntrada ? i : i + 1) * DIAS_ENTRE_PARCELAS), valor }))
}

/**
 * Divide o total em `quantidade` valores, em CENTAVOS, com a sobra do arredondamento na ÚLTIMA parcela: a soma fecha o total exato. Uma regra só
 * para o parcelamento do orçamento e a condição de pagamento da nota de compra (`copia-divergente.md`).
 */
export function dividirEmCentavos(total: number, quantidade: number): number[] {
    if (!Number.isInteger(quantidade) || quantidade < 1) throw new Error(`quantidade de parcelas inválida: ${quantidade}`)
    if (!Number.isFinite(total) || total < 0) throw new Error(`total inválido: ${total}`)
    const centavos = emCentavos(total)
    const base = Math.floor(centavos / quantidade)
    const sobra = centavos - base * quantidade
    return Array.from({ length: quantidade }, (_, i) => (base + (i === quantidade - 1 ? sobra : 0)) / 100)
}

/** A data base somada de `dias` (AAAA-MM-DD, em UTC: sem fuso e sem horário de verão). */
export const somarDiasNaData = (data: string, dias: number): string => somarDias(data, dias)

export type Conferencia = { ok: true; erro?: undefined } | { ok: false; erro: string }

const reais = (centavos: number) => `R$ ${(centavos / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.')}`

/** Confere a tabela (gerada ou editada à mão) contra o total: toda parcela com data e valor positivo, e a soma igual ao total, ao centavo. */
export function conferirParcelas(parcelas: readonly Parcela[], total: number, doQue = 'do orçamento'): Conferencia {
    if (parcelas.length === 0) return { ok: false, erro: 'Informe ao menos uma parcela (data e valor).' }
    for (let i = 0; i < parcelas.length; i++) {
        const x = parcelas[i]
        if (!x.data || !DATA.test(x.data)) return { ok: false, erro: `A parcela ${i + 1} está sem data.` }
        if (!Number.isFinite(x.valor) || emCentavos(x.valor) <= 0) return { ok: false, erro: `A parcela ${i + 1} está sem valor (tem de ser maior que zero).` }
    }
    const soma = parcelas.reduce((s, x) => s + emCentavos(x.valor), 0)
    const alvo = emCentavos(total)
    if (soma !== alvo) {
        return { ok: false, erro: `A soma das parcelas (${reais(soma)}) não fecha o total ${doQue} (${reais(alvo)}): diferença de ${reais(Math.abs(soma - alvo))}.` }
    }
    return { ok: true }
}

/**
 * O que a EFETIVAÇÃO da venda faz com as parcelas do orçamento, por formato (a decisão que as duas telas que efetivam leem — `vendas` e
 * `orcamentos` —, para que não existam duas cópias da regra, `copia-divergente.md`):
 *  - 'PARCELAS': lança uma entrada de caixa por parcela (data e valor da tabela), em aberto, como o boleto já lançava;
 *  - 'EXIGE_PARCELAS': boleto/cheque pré-datado sem parcela válida — recusa, como já recusava;
 *  - 'NAO': o caminho de antes do formato (cartão de crédito por mês, à vista pago no dia, a receber).
 * O à vista de Pix/dinheiro/transferência/cheque sem parcelas salvas segue o caminho de antes (uma entrada paga no dia): a tabela só existe
 * quando o orçamento definiu 2 ou mais vezes.
 */
export function efetivacaoDasParcelas(formato: string | null | undefined, parcelasValidas: number): 'PARCELAS' | 'EXIGE_PARCELAS' | 'NAO' {
    if (modoDoFormato(formato) !== 'PARCELAS') return 'NAO'
    if (parcelasValidas > 0) return 'PARCELAS'
    return formatoExigeParcelas(formato) ? 'EXIGE_PARCELAS' : 'NAO'
}

/**
 * O orçamento grava a tabela de parcelas? Boleto e cheque pré-datado sempre (como já gravavam); os outros formatos de parcelas só com 2 ou mais
 * vezes. Uma vez só, com ou sem entrada, é à vista: segue o caminho de antes (uma entrada paga no dia da efetivação).
 */
export function gravaAsParcelas(formato: string | null | undefined, quantidade: number): boolean {
    if (modoDoFormato(formato) !== 'PARCELAS') return false
    return formatoExigeParcelas(formato) || quantidade > 1
}

/** As colunas do orçamento que o parcelamento grava, e as linhas de `budget_installment_rows`. */
export type ParcelamentoParaGravar =
    | { ok: false; erro: string; colunas?: undefined; linhas?: undefined }
    | {
          ok: true
          erro?: undefined
          colunas: { installment_preset: 'customizado' | null; installments: number; parcelamento_com_entrada: boolean | null }
          linhas: Array<{ data: string; valor: number }>
      }

/**
 * O que o orçamento grava do parcelamento, conferido. Uma função só para o novo e para a edição (`copia-divergente.md`):
 *  - `installments`: a quantidade de vezes nos formatos que parcelam (é o que o cartão de crédito já lia na efetivação); 1 nos demais;
 *  - `installment_preset`: 'customizado' quando há tabela — a efetivação lê as LINHAS e só cai no preset quando não há linha; nulo sem tabela;
 *  - `parcelamento_com_entrada`: só nos formatos com tabela (nulo = não se aplica, nunca falso inventado — `ausente-vs-falso.md`);
 *  - as linhas: só quando `gravaAsParcelas`, e só depois de `conferirParcelas` (a soma que não fecha o total recusa o salvar).
 */
export function parcelamentoParaGravar(p: { formato: string | null | undefined; comEntrada: boolean; quantidade: number; parcelas: readonly Parcela[]; total: number }): ParcelamentoParaGravar {
    const modo = modoDoFormato(p.formato)
    const quantidade = modo === 'PARCELAS' || modo === 'SO_QUANTIDADE' ? p.quantidade : 1
    if (!gravaAsParcelas(p.formato, quantidade)) {
        return { ok: true, colunas: { installment_preset: null, installments: quantidade, parcelamento_com_entrada: null }, linhas: [] }
    }
    const c = conferirParcelas(p.parcelas, p.total)
    if (!c.ok) return { ok: false, erro: `Parcelamento: ${c.erro}` }
    return {
        ok: true,
        colunas: { installment_preset: 'customizado', installments: p.parcelas.length, parcelamento_com_entrada: p.comEntrada },
        linhas: p.parcelas.map((x) => ({ data: x.data as string, valor: x.valor })),
    }
}
