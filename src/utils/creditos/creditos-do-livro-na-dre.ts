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
 *    em DESPESA_FIXA) subtraído do custo dos produtos daria um líquido que não é de compra nenhuma. O crédito das OUTRAS despesas vai para a
 *    seção "Créditos sobre despesas" (`creditosDeDespesaDoLivro`, abaixo, e `creditos-sobre-despesas.ts`), com o mesmo filtro;
 *  - SEM DUPLICAR: a conta com algum `valor_*` diferente de zero segue pelo caminho antigo, e o livro dela não é somado (a função do banco já
 *    recusa essa conta; aqui a leitura não confia só nisso);
 *  - só os seis tributos do livro: o IS nunca credita, e um tributo fora da lista não é lido;
 *  - o REGIME decide o que credita na hora de somar (`creditoRecuperavelDaCompra` e `detalheDoCreditoPorTributo`, as mesmas do caminho antigo):
 *    nada no Simples e no MEI; CBS e IBS no Híbrido; os seis no Presumido e no Real.
 * O CBS E O IBS EM TESTE NÃO ENTRAM (dono do produto, 30/12/2026: "Tirar da DRE e Hub"): a linha com a marca `ano_teste` (o CBS e o IBS de
 * documento emitido de 01/01/2026 a 28/02/2027, gravada pelas funções do banco, migração 20261231000600) não abate custo em nenhum dos dois
 * destinos. É a MARCA, e não a data, que decide aqui: a competência do CBS/IBS é o pagamento (um documento de fevereiro pago em março tem
 * competência em março e continua em teste), e só a marca guarda a emissão. Até 30/12/2026 o CBS e o IBS de 2026 entravam como crédito, como
 * a DRE tratava os das notas antigas; o caminho antigo agora também os tira (`semCbsIbsEmTeste`, `custo-produtos-no-dre.ts`). A tela
 * "Créditos de impostos" continua mostrando o teste à parte.
 * A tela "Créditos de impostos" os mostra à parte; a DRE não tem essa separação, e redesenhá-la não é desta etapa.
 */
import { creditoRecuperavelDaCompra, type RegimeDoBloco, type TributosDaCompra } from '@/utils/custo-produtos-no-dre'

/** Uma linha do livro como a rota `/api/creditos/dre` a devolve: o crédito e a conta a pagar de origem (nula quando a conta foi excluída). */
export type CreditoDoLivroNaDre = {
    tributo: string
    valor: number
    status: string
    competencia: string | null
    /** A marca gravada do teste do CBS/IBS (`credito_lancamento.ano_teste`). Obrigatória: sem ela o teste abateria custo (`construtor-empobrecido.md`). */
    anoTeste: boolean
    conta: {
        grupo: string | null
        ativa: boolean | null
        /** as colunas `valor_*` da conta (o bloco fiscal antigo); algum diferente de zero = a conta segue pelo caminho antigo */
        tributosAntigos: TributosDaCompra
        /**
         * `expense_category` e `description` da conta: a linha da DRE e do Hub de onde o crédito de uma despesa que NÃO é custo dos produtos sai
         * (a conta de luz líquida fica em Energia elétrica). Obrigatórios: sem eles o crédito não acharia a linha (`construtor-empobrecido.md`).
         */
        categoria: string | null
        descricao: string | null
    } | null
}

const DO_LIVRO: Readonly<Record<string, keyof TributosDaCompra>> = { ICMS: 'icms', PIS: 'pis', COFINS: 'cofins', IPI: 'ipi', CBS: 'cbs', IBS: 'ibs' }
const CAMPOS: readonly (keyof TributosDaCompra)[] = ['icms', 'pis', 'cofins', 'ipi', 'cbs', 'ibs']

/** A conta tem crédito no bloco fiscal antigo? Então é o caminho antigo que a conta, e o livro dela não soma. */
export function contaPeloCaminhoAntigo(t: TributosDaCompra): boolean {
    return CAMPOS.some((k) => { const v = Number(t[k]); return Number.isFinite(v) && v !== 0 })
}

/**
 * O filtro comum aos dois destinos do crédito (o bloco do custo dos produtos e a seção "Créditos sobre despesas"): o APROPRIADO, com
 * competência, de um dos seis tributos, de uma conta ATIVA que não segue pelo caminho antigo. Devolve o campo e o valor, ou nulo.
 */
function lerLinhaDoLivro(l: CreditoDoLivroNaDre): { campo: keyof TributosDaCompra; valor: number; mes: string; conta: NonNullable<CreditoDoLivroNaDre['conta']> } | null {
    if (l.status !== 'APROPRIADO' || !l.competencia) return null
    // o CBS e o IBS em teste não abatem custo (dono do produto, 30/12/2026); só eles levam a marca (as funções do banco a gravam só na liquidação)
    if (l.anoTeste) return null
    const campo = DO_LIVRO[l.tributo]
    if (!campo) return null
    const c = l.conta
    if (!c || c.ativa !== true || contaPeloCaminhoAntigo(c.tributosAntigos)) return null
    const valor = Number(l.valor)
    if (!Number.isFinite(valor) || valor === 0) return null
    return { campo, valor, mes: l.competencia.slice(0, 7), conta: c }
}

/** O livro reduzido ao que a DRE soma: por mês da competência ('AAAA-MM'), os tributos abertos. Os meses sem crédito não aparecem. */
export function creditosDoLivroPorMes(linhas: readonly CreditoDoLivroNaDre[]): Record<string, TributosDaCompra> {
    const saida: Record<string, TributosDaCompra> = {}
    for (const l of linhas) {
        const x = lerLinhaDoLivro(l)
        if (!x || x.conta.grupo !== 'CUSTO_PRODUTOS') continue
        const acc = saida[x.mes] ?? (saida[x.mes] = {})
        acc[x.campo] = Math.round(((acc[x.campo] ?? 0) + x.valor) * 100) / 100
    }
    return saida
}

/**
 * O crédito de uma DESPESA que não é custo dos produtos (a conta de luz, a água, o serviço de terceiro), por mês da competência e pela linha
 * de onde ele sai: o grupo, a categoria e a descrição da conta (dono do produto, 28/12/2026: "o custo líquido da conta de luz vai para a
 * energia elétrica; o crédito do imposto fica no crédito recuperável", numa seção "Créditos sobre despesas"). Mesmo filtro do bloco do custo
 * dos produtos; o CUSTO_PRODUTOS fica de fora aqui (ele tem o bloco próprio, e entrar nos dois o contaria duas vezes). A conta sem grupo
 * também fica de fora: sem grupo não há linha de onde o crédito saia.
 */
export type CreditoDeDespesaDoLivro = { mes: string; grupo: string; categoria: string | null; descricao: string | null; tributos: TributosDaCompra }

export function creditosDeDespesaDoLivro(linhas: readonly CreditoDoLivroNaDre[]): CreditoDeDespesaDoLivro[] {
    const porChave = new Map<string, CreditoDeDespesaDoLivro>()
    for (const l of linhas) {
        const x = lerLinhaDoLivro(l)
        if (!x || !x.conta.grupo || x.conta.grupo === 'CUSTO_PRODUTOS') continue
        const chave = JSON.stringify([x.mes, x.conta.grupo, x.conta.categoria ?? null, x.conta.descricao ?? null])
        const d = porChave.get(chave) ?? { mes: x.mes, grupo: x.conta.grupo, categoria: x.conta.categoria ?? null, descricao: x.conta.descricao ?? null, tributos: {} }
        porChave.set(chave, d)
        d.tributos[x.campo] = Math.round(((d.tributos[x.campo] ?? 0) + x.valor) * 100) / 100
    }
    return [...porChave.values()].sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0))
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
