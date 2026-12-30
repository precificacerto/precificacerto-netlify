/**
 * A SEÇÃO "CRÉDITOS SOBRE DESPESAS" (dono do produto, 28/12/2026). Puro.
 *
 * Formulação do dono do produto, resumida: a premissa da reforma (Lucro Real) é que tudo gera crédito — luz, água, telefone, serviço de
 * terceiro. Na DRE faz-se a distribuição: o CUSTO LÍQUIDO da conta vai para a categoria dela (a conta de luz líquida vai para Energia
 * elétrica) e o CRÉDITO vai para uma seção própria, "Créditos sobre despesas", que agrupa o crédito de toda despesa que o gera — fixa,
 * variável ou financeira — para ficar tangível. A água paga R$ 200,00 com R$ 50,00 de imposto creditável: a linha da água mostra R$ 150,00,
 * a seção mostra R$ 50,00, e a soma das duas é o que foi pago.
 *
 * E, para o Hub (mesma data): o percentual de despesa fixa, variável e financeira que vai à precificação considera o CUSTO DE VERDADE (o
 * líquido), não o valor pago que gerou crédito. Por isso o Hub tira o crédito do total do grupo; o crédito vai para o grupo derivado
 * `CREDITOS_SOBRE_DESPESAS`, que nenhum percentual da precificação lê.
 *
 * Este módulo é a regra escrita uma vez para os três leitores (a DRE do ano, as duas consultas do Hub e a Análise Financeira —
 * `copia-divergente.md`): quanto sai de cada linha e quais linhas a seção tem. Cada leitor só decide ONDE fica a linha de onde o crédito sai,
 * porque cada um já classifica a despesa do seu jeito (o compromisso financeiro, por exemplo).
 *
 * O que credita é o REGIME, pelas mesmas funções do custo dos produtos (`creditoRecuperavelDaCompra`, `detalheDoCreditoPorGrupo`): nada no
 * Simples e no MEI; CBS e IBS no Híbrido; os seis no Presumido e no Real. IS, ICMS-ST, DIFAL e FCP nunca chegam aqui: o livro só tem os seis
 * tributos (`creditosDeDespesaDoLivro`). O CBS e o IBS em teste (01/01/2026 a 28/02/2027) não chegam aqui: o
 * leitor do livro os tira pela marca `ano_teste` (dono do produto, 30/12/2026: "Tirar da DRE e Hub").
 */
import { EXPENSE_GROUP_META, GRUPOS_SO_DA_LEITURA, type ExpenseGroupKey } from '@/constants/expense-groups'
import { creditoRecuperavelDaCompra, detalheDoCreditoPorGrupo, GRUPOS_DO_CREDITO, DETALHE_DO_CREDITO_POR_TRIBUTO, type RegimeDoBloco, type TributosDaCompra } from '@/utils/custo-produtos-no-dre'
import type { CreditoDeDespesaDoLivro } from './creditos-do-livro-na-dre'

/** O grupo derivado da seção. Nunca é gravado numa conta (`GRUPOS_SO_DA_LEITURA`): quem o produz é a leitura. */
export const GRUPO_CREDITOS_SOBRE_DESPESAS = 'CREDITOS_SOBRE_DESPESAS' as const satisfies keyof typeof GRUPOS_SO_DA_LEITURA

/**
 * As linhas da seção. O total é a única que soma (na DRE do ano, no resultado do mês; no Hub, no Total Despesas): ela é o que saiu das linhas
 * das despesas, e o resultado do mês continua o que foi pago. As outras decompõem o total e são apresentação.
 *
 * Os rótulos são PRÓPRIOS, diferentes dos do bloco do custo dos produtos ("ICMS", "CBS"…): a DRE do ano junta linhas pelo rótulo, e o mesmo
 * rótulo juntaria o crédito das despesas ao das compras.
 */
export const LINHAS_DA_SECAO = {
    total: { key: 'CRED_DESP_TOTAL', label: 'Créditos sobre despesas', ordem: 20_000 },
    porDentro: { key: 'CRED_DESP_POR_DENTRO', label: 'Créditos sobre despesas · por dentro (ICMS, PIS/COFINS)', ordem: 20_001 },
    porFora: { key: 'CRED_DESP_POR_FORA', label: 'Créditos sobre despesas · por fora (IPI, CBS, IBS)', ordem: 20_004 },
} as const

/** O detalhe por tributo da seção, na mesma ordem do bloco do custo dos produtos e com o grupo de cada um. */
export const TRIBUTOS_DA_SECAO = {
    icms: { key: 'CRED_DESP_ICMS', label: 'Crédito de ICMS sobre despesas', ordem: 20_002, de: DETALHE_DO_CREDITO_POR_TRIBUTO.icms.key },
    pisCofins: { key: 'CRED_DESP_PIS_COFINS', label: 'Crédito de PIS/COFINS sobre despesas', ordem: 20_003, de: DETALHE_DO_CREDITO_POR_TRIBUTO.pisCofins.key },
    ipi: { key: 'CRED_DESP_IPI', label: 'Crédito de IPI sobre despesas', ordem: 20_005, de: DETALHE_DO_CREDITO_POR_TRIBUTO.ipi.key },
    cbs: { key: 'CRED_DESP_CBS', label: 'Crédito de CBS sobre despesas', ordem: 20_006, de: DETALHE_DO_CREDITO_POR_TRIBUTO.cbs.key },
    ibs: { key: 'CRED_DESP_IBS', label: 'Crédito de IBS sobre despesas', ordem: 20_007, de: DETALHE_DO_CREDITO_POR_TRIBUTO.ibs.key },
} as const

/** A linha "por grupo de despesa" da seção (Despesas Fixas, Despesas Variáveis, Despesas Financeiras…). */
const PREFIXO_DO_GRUPO = 'CRED_DESP_GRUPO_'
const ORDEM_DO_GRUPO = 20_010
export function linhaDoGrupoNaSecao(grupo: string): { key: string; label: string; ordem: number } {
    const meta = EXPENSE_GROUP_META[grupo as ExpenseGroupKey]
    const i = Object.keys(EXPENSE_GROUP_META).indexOf(grupo)
    return { key: `${PREFIXO_DO_GRUPO}${grupo}`, label: `Crédito de ${meta?.labelHub ?? meta?.label ?? grupo}`, ordem: ORDEM_DO_GRUPO + (i < 0 ? 99 : i) }
}

/** A chave (ou o rótulo) é uma linha da seção? Para a ordem e o `apenasApresentacao` das telas. */
export function ordemDaLinhaDaSecao(chaveOuRotulo: string): number | null {
    for (const l of [...Object.values(LINHAS_DA_SECAO), ...Object.values(TRIBUTOS_DA_SECAO)]) {
        if (l.key === chaveOuRotulo || l.label === chaveOuRotulo) return l.ordem
    }
    if (chaveOuRotulo.startsWith(PREFIXO_DO_GRUPO)) return linhaDoGrupoNaSecao(chaveOuRotulo.slice(PREFIXO_DO_GRUPO.length)).ordem
    if (chaveOuRotulo.startsWith('Crédito de ')) {
        for (const g of Object.keys(EXPENSE_GROUP_META)) {
            const l = linhaDoGrupoNaSecao(g)
            if (l.label === chaveOuRotulo) return l.ordem
        }
    }
    return null
}

/** As linhas que DECOMPÕEM o total (subtotais e detalhe): nenhuma soma. */
export function ehDetalheDaSecao(chaveOuRotulo: string): boolean {
    return chaveOuRotulo !== LINHAS_DA_SECAO.total.key && chaveOuRotulo !== LINHAS_DA_SECAO.total.label && ordemDaLinhaDaSecao(chaveOuRotulo) != null
}

const cent = (v: number) => Math.round(v * 100) / 100

export type AbatimentoDaDespesa = {
    /** a chave do mês no leitor ('mar', '2026-03'…) */
    mes: string
    grupo: string
    categoria: string | null
    descricao: string | null
    /** o crédito que o regime dá a esta linha no mês: sai da linha da despesa e entra na seção */
    credito: number
}

export type LinhaDaSecao = { key: string; label: string; ordem: number; valor: number; total: boolean }

export type SecaoDeCreditosSobreDespesas = {
    /** de cada linha de despesa, o crédito a tirar dela (o leitor acha a linha pelo grupo, categoria e descrição) */
    abatimentos: AbatimentoDaDespesa[]
    /** por mês do leitor: o total da seção (positivo: é parte do que foi pago) e o detalhe (por dentro, por fora, por tributo, por grupo) */
    linhasPorMes: Record<string, LinhaDaSecao[]>
}

/**
 * Monta a seção a partir do crédito das despesas do livro. `chaveDoMes` traduz o mês da competência ('AAAA-MM') para a chave do leitor, ou
 * devolve nulo quando o mês está fora do que o leitor mostra (outro ano, o mês corrente no Hub). Crédito zero pelo regime não gera nada
 * (`ausente-vs-falso.md`): no Simples a seção não existe e as linhas das despesas ficam como estão.
 */
export function montarSecaoDeCreditosSobreDespesas(
    despesas: readonly CreditoDeDespesaDoLivro[],
    regime: RegimeDoBloco,
    chaveDoMes: (mesIso: string) => string | null,
): SecaoDeCreditosSobreDespesas {
    const abatimentos: AbatimentoDaDespesa[] = []
    const tributosPorMes: Record<string, TributosDaCompra> = {}
    const porGrupoPorMes: Record<string, Record<string, number>> = {}

    for (const d of despesas) {
        const mes = chaveDoMes(d.mes)
        if (mes == null) continue
        const credito = cent(creditoRecuperavelDaCompra(d.tributos, regime))
        if (credito === 0) continue
        abatimentos.push({ mes, grupo: d.grupo, categoria: d.categoria, descricao: d.descricao, credito })
        const acc = tributosPorMes[mes] ?? (tributosPorMes[mes] = {})
        for (const [k, v] of Object.entries(d.tributos) as [keyof TributosDaCompra, number | null | undefined][]) {
            const n = Number(v)
            if (Number.isFinite(n) && n !== 0) acc[k] = cent((acc[k] ?? 0) + n)
        }
        const g = porGrupoPorMes[mes] ?? (porGrupoPorMes[mes] = {})
        g[d.grupo] = cent((g[d.grupo] ?? 0) + credito)
    }

    const linhasPorMes: Record<string, LinhaDaSecao[]> = {}
    for (const [mes, tributos] of Object.entries(tributosPorMes)) {
        const total = cent(Object.values(porGrupoPorMes[mes] ?? {}).reduce((a, v) => a + v, 0))
        if (total === 0) continue
        const linhas: LinhaDaSecao[] = [{ ...LINHAS_DA_SECAO.total, valor: total, total: true }]
        // por dentro e por fora, cada um com os seus tributos — as mesmas regras do bloco do custo dos produtos, com os rótulos da seção
        for (const d of detalheDoCreditoPorGrupo(tributos, regime)) {
            const grupo = d.key === GRUPOS_DO_CREDITO.porDentro.key ? LINHAS_DA_SECAO.porDentro : d.key === GRUPOS_DO_CREDITO.porFora.key ? LINHAS_DA_SECAO.porFora : null
            const tributo = Object.values(TRIBUTOS_DA_SECAO).find((t) => t.de === d.key)
            const def = grupo ?? tributo
            if (!def) continue
            linhas.push({ key: def.key, label: def.label, ordem: def.ordem, valor: cent(d.valor), total: false })
        }
        // por grupo de despesa (fixa, variável, financeira…)
        for (const [grupo, valor] of Object.entries(porGrupoPorMes[mes] ?? {})) {
            if (valor === 0) continue
            linhas.push({ ...linhaDoGrupoNaSecao(grupo), valor, total: false })
        }
        linhasPorMes[mes] = linhas.sort((a, b) => a.ordem - b.ordem)
    }
    return { abatimentos, linhasPorMes }
}
