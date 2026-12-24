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

/**
 * Os marcos de uma categoria para uma entrega. Sem prazo da categoria, todos são SEM_PRAZO. O início da cotação conta a partir do limite de
 * compra: sem compra ou sem dias de cotação, SEM_PRAZO.
 */
export function marcosDaCategoria(entrega: string, categoria: string, prazo: PrazoDaCategoria | undefined, hoje: string): MarcosDaCategoria {
    const compra = marco(entrega, prazo?.diasCompra, hoje)
    const diasCotacao = prazo?.diasCotacao
    return {
        categoria,
        cotacao: compra.estado === 'DATA' && diasCotacao !== null && diasCotacao !== undefined
            ? marco(entrega, (prazo?.diasCompra as number) + diasCotacao, hoje)
            : { estado: 'SEM_PRAZO' },
        compra,
        recebimento: marco(entrega, prazo?.diasRecebimento, hoje),
        preparo: marco(entrega, prazo?.diasPreparo, hoje),
    }
}

/** A obra, como o calendário a mostra: a venda efetivada com a previsão de entrega do orçamento de origem. */
export type ObraDoPcp = {
    vendaId: string
    codigoDaVenda: string | null
    cliente: string | null
    entrega: string
    itens: Array<{ descricao: string; quantidade: number | null; familia: string | null }>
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
            marcos: categorias.map((c) => marcosDaCategoria(o.entrega, c, prazoDe.get(c), hoje)),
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

/**
 * O CALENDÁRIO SEMPRE EXISTE (dono do produto, 24/12/2026): "E o calendário, ele já deve existir. Embora não tenha nada preenchido, o calendário
 * sempre tem que existir. É como se fosse o calendário que eu fosse inserir, ele fosse apresentável com o que já está sendo produzido,
 * construído." Uma linha por DIA do período [inicio, fim] — com as obras daquele dia, ou vazia —, e a contagem das obras que ficaram antes e
 * depois do período (para a tela dizer que existem, em vez de sumirem). Período invertido é erro de quem chama.
 */
export const DIAS_ANTES_DE_HOJE = 7
export const DIAS_DO_PERIODO = 60
export type CalendarioDoPeriodo = { inicio: string; fim: string; dias: DiaDoCalendario[]; antes: number; depois: number }

export function calendarioDoPeriodo(
    obras: readonly ObraDoPcp[], categorias: readonly string[], prazos: readonly PrazoDaCategoria[], hoje: string, inicio: string, fim: string,
): CalendarioDoPeriodo {
    const total = diasAte(fim, inicio)
    if (total < 0) throw new Error(`período invertido: ${inicio} depois de ${fim}`)
    // só os dias do período são lidos do mapa: a obra de fora não vira linha (é contada em `antes`/`depois`)
    const comObra = new Map(montarCalendario(obras, categorias, prazos, hoje).map((d) => [d.data, d]))
    const dias: DiaDoCalendario[] = []
    for (let i = 0; i <= total; i++) {
        const data = diasAntes(inicio, -i)
        dias.push(comObra.get(data) ?? { data, situacao: situacaoDaData(data, hoje), obras: [] })
    }
    return { inicio, fim, dias, antes: obras.filter((o) => o.entrega < inicio).length, depois: obras.filter((o) => o.entrega > fim).length }
}

/** O período padrão: de 7 dias antes de hoje (o que venceu na semana) a 60 dias depois; `deslocamento` anda em dias (a navegação). */
export function periodoPadrao(hoje: string, deslocamento = 0): { inicio: string; fim: string } {
    const inicio = diasAntes(hoje, DIAS_ANTES_DE_HOJE - deslocamento)
    return { inicio, fim: diasAntes(inicio, -(DIAS_ANTES_DE_HOJE + DIAS_DO_PERIODO)) }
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
