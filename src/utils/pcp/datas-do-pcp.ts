/**
 * AS DATAS DO PCP (Programa de Controle de Produção) — módulo PURO (sem rede, sem banco, sem relógio: `hoje` é argumento).
 *
 * O pedido do dono do produto (24/12/2026), registrado como está: "o PCP ele existe para organizar esse setor de compras e recebimento de
 * material [...] estipulando uma ideia aqui de vidro, que vai ser uma coluna, ele deve ser comprado 25 dias antes, suponha-se. Ele vai chegar a 10
 * dias antes, 5 dias antes da entrega. Vai ser encaixilhado para que fique ali disponível para carregamento e saída de entrega. [...] O perfil já
 * de PVC ele precisa de estar na empresa, né, em 30 dias. Então ele tem que ser comprado em 50 dias. Cada coluna representa uma categoria de
 * componente, ferragem, vidro, acessórios e coisas desse tipo, e cada uma tem a sua data, limite de compra, que referencia a data limite de
 * recebimento."
 *
 * O FORMATO, de um PCP de empresa grande: é a PROGRAMAÇÃO PARA TRÁS do MRP — parte da data de necessidade (a entrega) e subtrai o lead time de
 * cada material para achar a data limite da ordem de compra e a do recebimento; o quadro olha uma janela curta à frente (o "lookahead" do
 * planejamento de obra) e marca o que venceu, o que vence hoje e o que vence nos próximos dias.
 *
 * AS REGRAS (e por que cada uma):
 *  - limite = entrega − dias, em DIAS DE CALENDÁRIO (o pedido fala em "25 dias antes"; dia útil não foi pedido e não se presume);
 *  - prazo AUSENTE não é zero (`ausente-vs-falso.md`): sem dias configurados o marco é `SEM_PRAZO`, e a tela diz "prazo não configurado";
 *    0 dias é um prazo — o limite é o próprio dia da entrega;
 *  - a data é a do calendário, sem fuso: 'AAAA-MM-DD' entra e sai, e a conta é feita em UTC para que horário de verão nunca mude o dia.
 */

export type Situacao = 'VENCIDO' | 'HOJE' | 'PROXIMO' | 'FUTURO'
export type Marco = { estado: 'DATA'; data: string; situacao: Situacao } | { estado: 'SEM_PRAZO' }
export type PrazoDaCategoria = {
    categoria: string
    diasCompra: number | null
    diasRecebimento: number | null
    diasPreparo: number | null
    /**
     * DIAS DE COTAÇÃO (dono do produto, 24/12/2026: "eu preciso de 5 dias para fazer um orçamento de vidro"): quantos dias ANTES do limite de
     * compra a cotação começa. Não é "dias antes da entrega": o início da cotação = limite de compra − dias de cotação. Nulo = não configurado.
     */
    diasCotacao: number | null
}
export type MarcosDaCategoria = { categoria: string; cotacao: Marco; compra: Marco; recebimento: Marco; preparo: Marco }

/** A janela do "próximo": os 7 dias depois de hoje (uma semana de compras à vista). Hoje é HOJE, não PROXIMO. */
export const DIAS_DA_JANELA_PROXIMA = 7
export const LIMITE_DE_DIAS = 365
export const FRASE_SEM_PRAZO = 'prazo não configurado'

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/

/** A data 'AAAA-MM-DD' válida (o dia existe no mês), ou nulo. */
export function dataValida(texto: unknown): string | null {
    if (typeof texto !== 'string') return null
    const m = DATA.exec(texto.trim())
    if (!m) return null
    const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
    const t = new Date(Date.UTC(a, me - 1, d))
    if (t.getUTCFullYear() !== a || t.getUTCMonth() !== me - 1 || t.getUTCDate() !== d) return null
    return `${m[1]}-${m[2]}-${m[3]}`
}

function paraUtc(data: string): number {
    const m = DATA.exec(data)
    if (!m) throw new Error(`data fora da forma AAAA-MM-DD: ${data}`)
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

function deUtc(ms: number): string {
    const d = new Date(ms)
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

const DIA_MS = 86_400_000

/** A data `dias` dias antes de `data` (dias de calendário). */
export function diasAntes(data: string, dias: number): string {
    return deUtc(paraUtc(data) - dias * DIA_MS)
}

/** Quantos dias de `hoje` até `data` (negativo = já passou). */
export function diasAte(data: string, hoje: string): number {
    return Math.round((paraUtc(data) - paraUtc(hoje)) / DIA_MS)
}

/** Vencido (antes de hoje), hoje, próximo (até a janela) ou futuro. */
export function situacaoDaData(data: string, hoje: string, janela = DIAS_DA_JANELA_PROXIMA): Situacao {
    const d = diasAte(data, hoje)
    if (d < 0) return 'VENCIDO'
    if (d === 0) return 'HOJE'
    if (d <= janela) return 'PROXIMO'
    return 'FUTURO'
}

function marco(entrega: string, dias: number | null | undefined, hoje: string): Marco {
    if (dias === null || dias === undefined) return { estado: 'SEM_PRAZO' }
    const data = diasAntes(entrega, dias)
    return { estado: 'DATA', data, situacao: situacaoDaData(data, hoje) }
}

/** Sábado ou domingo: "lembrando que não se trabalha sábado e domingo" (dono do produto, 26/12/2026). */
export function ehFimDeSemana(data: string): boolean {
    const d = new Date(paraUtc(data)).getUTCDay()
    return d === 0 || d === 6
}
/** O dia útil (seg–sex) anterior a `data`. */
export function diaUtilAnterior(data: string): string {
    let d = diasAntes(data, 1)
    while (ehFimDeSemana(d)) d = diasAntes(d, 1)
    return d
}

/**
 * OS DIAS DE INSTALAÇÃO QUANDO A OBRA NÃO OS INFORMA (dono do produto, 26/12/2026): "sempre existem percalços que se estendem, e a finalização
 * da obra considera 5 dias a mais, em média; lembrando que não se trabalha sábado e domingo." É um PADRÃO dito pelo dono, não um dado da obra:
 * a tela o mostra como "padrão 5 d" (`instalacaoPadrao`), nunca como se tivesse sido informado.
 */
export const DIAS_DE_INSTALACAO_PADRAO = 5

/**
 * O CRONOGRAMA DA OBRA, da FINALIZAÇÃO DA OBRA para trás (dono do produto, 25/12 e 26/12/2026). A finalização da obra é a data informada no
 * orçamento (a previsão de entrega, `entrega` no código). Com N dias de instalação (os do orçamento; sem eles, o padrão de 5):
 *  - a INSTALAÇÃO são os N DIAS ÚTEIS que terminam na finalização da obra (ela inclusa quando cai num dia útil); sábado e domingo não contam;
 *  - a FINALIZAÇÃO DA PRODUÇÃO (a última data dentro da empresa) é o dia útil anterior ao início da instalação. Ex.: a obra finaliza numa
 *    segunda, com 5 dias úteis — a instalação vai de terça a segunda, e a produção finaliza na segunda anterior;
 *  - os prazos de cada categoria (recebimento, compra, cotação, preparo) contam dias CORRIDOS antes da finalização da produção
 *    (`marcosDaCategoria`): são prazos de fornecedor.
 *
 * O FIM DA PRODUÇÃO MANUAL (dono do produto, 26/12/2026: "essa data pode ser alterada manualmente"): quando a obra tem a data informada à mão
 * (`pcp_obra.fim_producao_manual`), ela SUBSTITUI a calculada, e toda a engenharia reversa das compras conta dela (`fimProducao`). A calculada
 * continua em `fimProducaoCalculado` (para a tela oferecer a volta). A instalação não muda: ela é da finalização da obra.
 */
export type CronogramaDaObra = {
    entrega: string
    /** Os dias úteis da instalação, do primeiro ao último. */
    diasDaInstalacao: string[]
    inicioInstalacao: string
    fimInstalacao: string
    /** Quantos dias de instalação valeram, e se foram o padrão (a obra não os informou). */
    diasDeInstalacao: number
    instalacaoPadrao: boolean
    /** De onde os prazos contam: a manual, se houver; senão a calculada. */
    fimProducao: string
    fimProducaoCalculado: string
    fimProducaoManual: boolean
}
export function cronogramaDaObra(entrega: string, diasInstalacao: number | null, fimManual: string | null): CronogramaDaObra {
    const informado = diasInstalacao !== null && Number.isInteger(diasInstalacao) && diasInstalacao >= 1
    const n = informado ? (diasInstalacao as number) : DIAS_DE_INSTALACAO_PADRAO
    const dias: string[] = []
    let d = entrega
    while (ehFimDeSemana(d)) d = diasAntes(d, 1)
    while (dias.length < n) {
        dias.unshift(d)
        d = diaUtilAnterior(d)
    }
    const calculado = d
    const manual = dataValida(fimManual)
    return {
        entrega,
        diasDaInstalacao: dias,
        inicioInstalacao: dias[0],
        fimInstalacao: dias[dias.length - 1],
        diasDeInstalacao: n,
        instalacaoPadrao: !informado,
        fimProducao: manual ?? calculado,
        fimProducaoCalculado: calculado,
        fimProducaoManual: manual !== null,
    }
}

/**
 * A recusa do fim da produção manual (dono do produto, 26/12/2026): "a data manual não pode cair depois do término da instalação" — o término da
 * instalação é a ENTREGA da obra (a previsão do orçamento). No próprio dia vale; depois, a recusa nomeada com as duas datas. Nulo = aceita.
 */
export function recusaDoFimManual(fim: string, entrega: string): string | null {
    return fim > entrega
        ? `O fim da produção (${dataBR(fim)}) não pode cair depois da finalização da obra (${dataBR(entrega)}).`
        : null
}

/** O corpo da gravação do fim manual: `{ vendaId, data }`, a data em AAAA-MM-DD ou nula (nula = voltar à calculada). Nada de tenant no corpo. */
export type FimManualValidado = { vendaId: string; data: string | null }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function validarFimManual(corpo: unknown): { ok: true; fim: FimManualValidado; erro?: undefined } | { ok: false; erro: string; fim?: undefined } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { ok: false, erro: 'Corpo inválido: envie { vendaId, data }.' }
    const c = corpo as Record<string, unknown>
    const extras = Object.keys(c).filter((k) => k !== 'vendaId' && k !== 'data')
    if (extras.length) return { ok: false, erro: `Campo não aceito: ${extras.join(', ')}.` }
    if (typeof c.vendaId !== 'string' || !UUID.test(c.vendaId)) return { ok: false, erro: 'A venda (vendaId) é obrigatória.' }
    if (c.data === null) return { ok: true, fim: { vendaId: c.vendaId, data: null } }
    const data = typeof c.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.data) ? dataValida(c.data) : null
    if (data === null) return { ok: false, erro: 'A data do fim da produção é inválida (AAAA-MM-DD, ou nula para voltar à calculada).' }
    return { ok: true, fim: { vendaId: c.vendaId, data } }
}

/**
 * Os marcos de uma categoria, contados para trás a partir da PRODUÇÃO FINALIZADA da obra (`cronogramaDaObra(...).fimProducao`; sem dias de
 * instalação, a véspera da entrega). Sem prazo da categoria, todos são SEM_PRAZO. O início da cotação conta a partir do limite de compra: sem compra
 * ou sem dias de cotação, SEM_PRAZO.
 */
export function marcosDaCategoria(fimProducao: string, categoria: string, prazo: PrazoDaCategoria | undefined, hoje: string): MarcosDaCategoria {
    const compra = marco(fimProducao, prazo?.diasCompra, hoje)
    const diasCotacao = prazo?.diasCotacao
    return {
        categoria,
        cotacao: compra.estado === 'DATA' && diasCotacao !== null && diasCotacao !== undefined
            ? marco(fimProducao, (prazo?.diasCompra as number) + diasCotacao, hoje)
            : { estado: 'SEM_PRAZO' },
        compra,
        recebimento: marco(fimProducao, prazo?.diasRecebimento, hoje),
        preparo: marco(fimProducao, prazo?.diasPreparo, hoje),
    }
}

/** A obra, como o calendário a mostra: a venda efetivada com a previsão de entrega do orçamento de origem. */
export type ObraDoPcp = {
    vendaId: string
    codigoDaVenda: string | null
    cliente: string | null
    entrega: string
    /** Quantos dias a instalação leva, nos dias anteriores à entrega (`budgets.dias_instalacao`, migração 20261224000002). Nulo = não informado: sem default. */
    diasInstalacao: number | null
    itens: Array<{ descricao: string; quantidade: number | null; familia: string | null }>
    /**
     * As categorias em que a obra TEM material, lidas do relatório de materiais da precificação I.A. de cada item da venda (dono do produto,
     * 26/12/2026: a categoria que a obra não usa aparece como "—"). Nulo quando não dá para saber sem inventar: a venda tem item que não é
     * precificação I.A. (sem lista de materiais), ou o relatório não pôde ser lido — aí toda categoria-coluna vale, como antes.
     */
    categoriasComMaterial: string[] | null
    /**
     * As famílias das precificações da obra com material de PORTA que não estão em nenhuma coluna de porta (`colunas-de-portas.ts`): a célula
     * de porta diz "Porta sem tipo: FAMÍLIA" em vez de "—" (26/12/2026). Vazia quando não há.
     */
    portasSemTipo: string[]
    /**
     * O fim da produção informado à mão (`pcp_obra.fim_producao_manual`, migração 20261224000002; dono do produto, 26/12/2026). Nulo = o calculado
     * (entrega − dias de instalação − 1): sem default.
     */
    fimProducaoManual: string | null
    /**
     * O ITEM ADICIONAL do pedido (dono do produto, 26/12/2026): o que o usuário escreveu que precisa comprar, com a data limite de compra e a de
     * recebimento (opcional), gravado na `pcp_pedido_de_compra` com a categoria ADICIONAL. Nulo = o pedido não tem: a célula é "—" e um "+".
     */
    adicional: ItemAdicional | null
    /**
     * A PRODUÇÃO FINALIZADA (`pcp_obra.producao_finalizada_em/_por`, migração 20261224000002; dono do produto, 27/12/2026: "quando finaliza aqui no
     * quadro [...] ele vai lá para os finalizados"). Ausente ou nula = não finalizada: a obra está no quadro, no PCP e na agenda.
     */
    producaoFinalizada?: ProducaoFinalizada | null
}
/** O instante em que a produção foi finalizada (ISO) e o nome de quem finalizou (nulo: não se sabe — o usuário foi apagado, ou o nome não veio). */
export type ProducaoFinalizada = { em: string; por: string | null }
/** O item adicional (o livre) de um pedido: a descrição e as datas informadas à mão. */
export type ItemAdicional = { descricao: string; limiteCompra: string; limiteRecebimento: string | null }

/** O tamanho do item adicional: de 1 a 500 caracteres, sem contar os espaços das pontas (a CHECK da migração 20261224000002 confere o mesmo). */
export const TAMANHO_MAXIMO_DO_ADICIONAL = 500
/** O corpo da gravação do adicional: `{ vendaId, descricao, limiteCompra, limiteRecebimento }`; nada de tenant no corpo. */
export function validarAdicional(corpo: unknown): { ok: true; vendaId: string; item: ItemAdicional; erro?: undefined } | { ok: false; erro: string } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { ok: false, erro: 'Corpo inválido: envie { vendaId, descricao, limiteCompra, limiteRecebimento }.' }
    const c = corpo as Record<string, unknown>
    const extras = Object.keys(c).filter((k) => !['vendaId', 'descricao', 'limiteCompra', 'limiteRecebimento'].includes(k))
    if (extras.length) return { ok: false, erro: `Campo não aceito: ${extras.join(', ')}.` }
    if (typeof c.vendaId !== 'string' || !UUID.test(c.vendaId)) return { ok: false, erro: 'A venda (vendaId) é obrigatória.' }
    const descricao = typeof c.descricao === 'string' ? c.descricao.trim() : ''
    if (!descricao) return { ok: false, erro: 'Escreva o item adicional: o que precisa ser comprado para este pedido.' }
    if (descricao.length > TAMANHO_MAXIMO_DO_ADICIONAL) return { ok: false, erro: `O item adicional tem ${descricao.length} caracteres; o máximo é ${TAMANHO_MAXIMO_DO_ADICIONAL}.` }
    const forma = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? dataValida(v) : null)
    const limiteCompra = forma(c.limiteCompra)
    if (!limiteCompra) return { ok: false, erro: 'Informe a data limite de compra do item adicional (AAAA-MM-DD).' }
    let limiteRecebimento: string | null = null
    if (c.limiteRecebimento !== null && c.limiteRecebimento !== undefined && c.limiteRecebimento !== '') {
        limiteRecebimento = forma(c.limiteRecebimento)
        if (!limiteRecebimento) return { ok: false, erro: 'A data limite de recebimento é inválida (AAAA-MM-DD, ou vazia para usar a de compra).' }
        if (limiteRecebimento < limiteCompra) return { ok: false, erro: `O recebimento (${dataBR(limiteRecebimento)}) não pode ser antes da compra (${dataBR(limiteCompra)}).` }
    }
    return { ok: true, vendaId: c.vendaId, item: { descricao, limiteCompra, limiteRecebimento } }
}

/** Um marco numa data informada (o do item adicional): a data e a situação dela hoje. */
export function marcoNaData(data: string, hoje: string): Marco {
    return { estado: 'DATA', data, situacao: situacaoDaData(data, hoje) }
}
export type ObraNoCalendario = ObraDoPcp & { marcos: MarcosDaCategoria[]; situacaoDaEntrega: Situacao }
export type DiaDoCalendario = { data: string; situacao: Situacao; obras: ObraNoCalendario[] }

/**
 * O CALENDÁRIO: uma linha por DIA de entrega (os dias em linha, do mais cedo ao mais tarde), e em cada dia as obras, cada uma com os marcos de
 * cada categoria-coluna. Dias sem entrega não viram linha (não há o que comprar por eles).
 */
export function montarCalendario(obras: readonly ObraDoPcp[], categorias: readonly string[], prazos: readonly PrazoDaCategoria[], hoje: string): DiaDoCalendario[] {
    const prazoDe = new Map(prazos.map((p) => [p.categoria, p]))
    const porDia = new Map<string, ObraNoCalendario[]>()
    for (const o of obras) {
        const lista = porDia.get(o.entrega) ?? []
        lista.push({
            ...o,
            marcos: categorias.map((c) => marcosDaCategoria(cronogramaDaObra(o.entrega, o.diasInstalacao, o.fimProducaoManual).fimProducao, c, prazoDe.get(c), hoje)),
            situacaoDaEntrega: situacaoDaData(o.entrega, hoje),
        })
        porDia.set(o.entrega, lista)
    }
    return [...porDia.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([data, lista]) => ({
            data,
            situacao: situacaoDaData(data, hoje),
            obras: lista.sort((x, y) => (x.cliente ?? '').localeCompare(y.cliente ?? '', 'pt-BR') || x.vendaId.localeCompare(y.vendaId)),
        }))
}

/** O resumo do quadro: quantos marcos de COMPRA e de RECEBIMENTO venceram, vencem hoje e vencem na janela. SEM_PRAZO não conta em nenhum. */
export function resumoDasCompras(dias: readonly DiaDoCalendario[]): Record<'compra' | 'recebimento', Record<Exclude<Situacao, 'FUTURO'>, number>> {
    const zero = () => ({ VENCIDO: 0, HOJE: 0, PROXIMO: 0 })
    const fora = { compra: zero(), recebimento: zero() }
    for (const d of dias) for (const o of d.obras) for (const m of o.marcos) {
        for (const k of ['compra', 'recebimento'] as const) {
            const x = m[k]
            if (x.estado === 'DATA' && x.situacao !== 'FUTURO') fora[k][x.situacao] += 1
        }
    }
    return fora
}

/** O dia da semana da data, abreviado em português (25/12/2026: "tem que ter a data, o dia da semana, o cliente"). Calculado em UTC: a data não tem fuso. */
const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const
export function diaDaSemana(data: string): string {
    return DIAS_DA_SEMANA[new Date(paraUtc(data)).getUTCDay()]
}

/** 'AAAA-MM-DD' → 'dd/mm/aaaa'. */
export function dataBR(data: string): string {
    const m = DATA.exec(data)
    return m ? `${m[3]}/${m[2]}/${m[1]}` : data
}

/** Hoje no fuso de São Paulo, como 'AAAA-MM-DD' (o dia de quem compra). */
export function hojeEmSaoPaulo(agora: Date = new Date()): string {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(agora)
    const v = (t: string) => p.find((x) => x.type === t)?.value ?? ''
    return `${v('year')}-${v('month')}-${v('day')}`
}

// ── A ENTRADA DOS PRAZOS (a rota valida antes de gravar; o banco confere de novo pelas CHECKs) ──────────────────────────────────────────

export type ResultadoDaValidacao = { ok: true; prazos: PrazoDaCategoria[]; erro?: undefined } | { ok: false; erro: string; prazos?: undefined }

const ROTULO_DO_CAMPO = { diasCompra: 'compra', diasRecebimento: 'recebimento', diasPreparo: 'preparo', diasCotacao: 'cotação' } as const

/** Um campo de dias: ausente ou nulo é "não configurado" (null); senão inteiro de 0 a 365. Texto, fração e negativo são recusa nomeada. */
function lerDias(v: unknown, categoria: string, campo: keyof typeof ROTULO_DO_CAMPO): number | null | string {
    if (v === undefined || v === null) return null
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > LIMITE_DE_DIAS) {
        return `${categoria}: os dias de ${ROTULO_DO_CAMPO[campo]} têm de ser um número inteiro de 0 a ${LIMITE_DE_DIAS} (ou vazio, para não configurado).`
    }
    return v
}

/**
 * Valida a lista que a tela manda: cada item com a categoria (que tem de estar entre as `conhecidas` — as do catálogo), sem repetir, e os três
 * campos de dias, e os dias de cotação (que exigem a compra). A ordem é a do pedido: compra antes do recebimento, recebimento antes do preparo — em dias ANTES da entrega, compra ≥
 * recebimento ≥ preparo, quando os dois lados estão preenchidos.
 */
export function validarPrazos(corpo: unknown, conhecidas: ReadonlySet<string>): ResultadoDaValidacao {
    const lista = (corpo as { prazos?: unknown } | null)?.prazos
    if (!Array.isArray(lista) || lista.length === 0) return { ok: false, erro: 'Envie a lista de prazos (prazos: [...]).' }
    if (lista.length > 100) return { ok: false, erro: 'No máximo 100 categorias por vez.' }
    const vistas = new Set<string>()
    const prazos: PrazoDaCategoria[] = []
    for (const item of lista) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return { ok: false, erro: 'Cada prazo tem de ser um objeto.' }
        const x = item as Record<string, unknown>
        const extra = Object.keys(x).find((k) => !['categoria', 'diasCompra', 'diasRecebimento', 'diasPreparo', 'diasCotacao'].includes(k))
        if (extra) return { ok: false, erro: `Campo desconhecido "${extra}".` }
        const categoria = typeof x.categoria === 'string' ? x.categoria.trim() : ''
        if (!categoria || !conhecidas.has(categoria)) return { ok: false, erro: `A categoria "${categoria || String(x.categoria)}" não está no catálogo.` }
        if (vistas.has(categoria)) return { ok: false, erro: `A categoria ${categoria} veio duas vezes.` }
        vistas.add(categoria)
        const dias = {} as Record<keyof typeof ROTULO_DO_CAMPO, number | null>
        for (const campo of Object.keys(ROTULO_DO_CAMPO) as Array<keyof typeof ROTULO_DO_CAMPO>) {
            const lido = lerDias(x[campo], categoria, campo)
            if (typeof lido === 'string') return { ok: false, erro: lido }
            dias[campo] = lido
        }
        const { diasCompra: c, diasRecebimento: r, diasPreparo: p, diasCotacao: q } = dias
        if (q !== null && c === null) return { ok: false, erro: `${categoria}: a cotação conta a partir do limite de compra — configure a compra antes dos dias de cotação.` }
        if (c !== null && r !== null && c < r) return { ok: false, erro: `${categoria}: a compra (${c} dias antes) tem de vir antes do recebimento (${r} dias antes).` }
        if (r !== null && p !== null && r < p) return { ok: false, erro: `${categoria}: o recebimento (${r} dias antes) tem de vir antes do preparo (${p} dias antes).` }
        if (c !== null && p !== null && c < p) return { ok: false, erro: `${categoria}: a compra (${c} dias antes) tem de vir antes do preparo (${p} dias antes).` }
        prazos.push({ categoria, diasCompra: c, diasRecebimento: r, diasPreparo: p, diasCotacao: q })
    }
    return { ok: true, prazos }
}

// ── A ESTRUTURA QUE AINDA NÃO FOI APLICADA (a migração 20261224000001 entra pendente e é aplicada depois do merge) ─────────────────────

/** Coluna inexistente (42703, PGRST204) ou tabela inexistente (42P01, PGRST205): a migração ainda não foi aplicada. */
const CODIGOS_DE_ESTRUTURA_AUSENTE = new Set(['42703', 'PGRST204', '42P01', 'PGRST205'])
export const AVISO_ESTRUTURA_AUSENTE =
    'A estrutura do PCP ainda não foi aplicada no banco (migração 20261224000001, aplicada depois do merge): a previsão de entrega e os prazos não são gravados até lá.'

export function ehEstruturaAusente(erro: unknown): boolean {
    const codigo = (erro as { code?: unknown } | null)?.code
    return typeof codigo === 'string' && CODIGOS_DE_ESTRUTURA_AUSENTE.has(codigo)
}
