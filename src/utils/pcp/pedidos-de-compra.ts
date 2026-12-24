/**
 * OS PEDIDOS DE COMPRA — módulo PURO (sem rede, sem banco, sem relógio: `hoje` é argumento).
 *
 * O pedido do dono do produto (24/12/2026), registrado como foi dito: "o menu de compra. De compras, ele vai ter pedidos e vai ter compras. Esses
 * pedidos, eles vão existir a partir do PCP. Então, efetivou a venda lá dentro do comercial das vendas, foi para o PCP já definiu ali as datas de
 * necessidade de compra, de período, e essas datas de necessidade para a entrega devem estar vinculadas aos pedidos, aos componentes, aos perfis
 * daquele cliente que vai estar lá dentro dos pedidos." E, no mesmo dia: "Dentro de pedidos, que vai ser o local onde vamos guardar a informação
 * das compras: em que momento tem que estar o limite de compra, limite de receber o material e limite de efetivar a compra. Vamos fazer aquela
 * tabela, que seria um calendário, numa versão em que a LINHA representa o CLIENTE e o MATERIAL, e a COLUNA representa o DIA, com 2 filtros:
 * data limite de compra, e o outro é data limite de recebimento — com ele já fica ajustado para a pessoa saber: o material não chegou, então eu
 * tenho que ir atrás desse material."
 *
 * A DECISÃO (dono do produto, 24/12/2026, depois do #639): "é um pedido por cada venda fechada [...] deve ser considerado inteiro". UM PEDIDO
 * = UMA VENDA efetivada, com a entrega do orçamento; as CÉLULAS dele são as categorias (venda × categoria), cada uma com as datas limite do PCP
 * e o ciclo ABERTO → COMPRADO → RECEBIDO. O pedido está completo quando todas as células estão recebidas (`pedidosPorVenda`).
 *
 * AS REGRAS (e por que cada uma):
 *  - as DATAS LIMITE não são gravadas no pedido: são a referência viva do PCP (entrega do orçamento − dias da categoria), lidas na hora
 *    (`fato-vs-referencia.md`): mudar a previsão de entrega ou o prazo da categoria muda o limite de todo pedido em aberto, sem segunda cópia
 *    (`copia-divergente.md`). O que o pedido GRAVA são os FATOS: a data em que a compra foi efetivada e a do recebimento;
 *  - o pedido em aberto não precisa de linha no banco: obra × categoria sem registro é ABERTO (a linha nasce na primeira ação);
 *  - prazo não configurado é SEM_PRAZO, nunca 0 (`ausente-vs-falso.md`): a linha aparece, sem marca no calendário;
 *  - o destaque por modo: na COMPRA, efetivado = comprado ou recebido; no RECEBIMENTO, efetivado = recebido. O que não foi efetivado leva a
 *    situação da data limite (vencido, hoje, próximos 7 dias, no prazo) — vencido no recebimento é "ir atrás do material".
 */
import { DIAS_DA_JANELA_PROXIMA, dataValida, diasAntes, diasAte, marcosDaCategoria, situacaoDaData, type Marco, type ObraDoPcp, type PrazoDaCategoria, type Situacao } from './datas-do-pcp'

export type StatusDoPedido = 'ABERTO' | 'COMPRADO' | 'RECEBIDO'
export type ModoDaGrade = 'COMPRA' | 'RECEBIMENTO'
export type RegistroDoPedido = { vendaId: string; categoria: string; status: StatusDoPedido; compradoEm: string | null; recebidoEm: string | null }

export type PedidoDeCompra = {
    chave: string
    vendaId: string
    codigoDaVenda: string | null
    cliente: string | null
    entrega: string
    categoria: string
    /** O início da cotação: limite de compra − dias de cotação da categoria. */
    inicioCotacao: Marco
    limiteCompra: Marco
    limiteRecebimento: Marco
    status: StatusDoPedido
    compradoEm: string | null
    recebidoEm: string | null
}

export const chaveDoPedido = (vendaId: string, categoria: string) => `${vendaId}/${categoria}`

/**
 * Os pedidos: cada obra × cada categoria-coluna do PCP, mais as categorias que já têm registro para a obra (o comprado não some se a categoria
 * deixar de ser coluna). Ordem: pela entrega, depois pelo cliente, depois pela ordem das colunas.
 */
export function montarPedidos(
    obras: readonly ObraDoPcp[], colunas: readonly string[], prazos: readonly PrazoDaCategoria[], registros: readonly RegistroDoPedido[], hoje: string,
): PedidoDeCompra[] {
    const prazoDe = new Map(prazos.map((p) => [p.categoria, p]))
    const registroDe = new Map(registros.map((r) => [chaveDoPedido(r.vendaId, r.categoria), r]))
    const fora: PedidoDeCompra[] = []
    for (const o of [...obras].sort((a, b) => (a.entrega < b.entrega ? -1 : a.entrega > b.entrega ? 1 : (a.cliente ?? '').localeCompare(b.cliente ?? '', 'pt-BR') || a.vendaId.localeCompare(b.vendaId)))) {
        const extras = registros.filter((r) => r.vendaId === o.vendaId && !colunas.includes(r.categoria)).map((r) => r.categoria).sort()
        for (const categoria of [...colunas, ...extras]) {
            const m = marcosDaCategoria(o.entrega, categoria, prazoDe.get(categoria), hoje)
            const r = registroDe.get(chaveDoPedido(o.vendaId, categoria))
            fora.push({
                chave: chaveDoPedido(o.vendaId, categoria),
                vendaId: o.vendaId,
                codigoDaVenda: o.codigoDaVenda,
                cliente: o.cliente,
                entrega: o.entrega,
                categoria,
                inicioCotacao: m.cotacao,
                limiteCompra: m.compra,
                limiteRecebimento: m.recebimento,
                status: r?.status ?? 'ABERTO',
                compradoEm: r?.compradoEm ?? null,
                recebidoEm: r?.recebidoEm ?? null,
            })
        }
    }
    return fora
}

/**
 * O PEDIDO INTEIRO (dono do produto, 24/12/2026): "é um pedido por cada venda fechada. E cada venda pode ser um agrupamento de 3 ou 4 famílias
 * [...] Tudo tem que ser entregue naquela data, ou começar a ser entregue naquela data, e por isso deve ser considerado inteiro." Um pedido = uma
 * venda efetivada; as categorias são as células dele (a linha do cliente, as colunas das categorias). O pedido só está COMPLETO quando TODAS
 * as categorias estão recebidas; com alguma comprada ou recebida, EM_ANDAMENTO; senão, ABERTO.
 */
export type SituacaoDoPedido = 'ABERTO' | 'EM_ANDAMENTO' | 'COMPLETO'
export type PedidoDaVenda = {
    vendaId: string
    codigoDaVenda: string | null
    cliente: string | null
    entrega: string
    celulas: PedidoDeCompra[]
    compradas: number
    recebidas: number
    total: number
    situacao: SituacaoDoPedido
}

/** Agrupa as células (venda × categoria) em pedidos (uma venda), na ordem em que chegam (`montarPedidos` já ordena pela entrega). */
export function pedidosPorVenda(celulas: readonly PedidoDeCompra[]): PedidoDaVenda[] {
    const porVenda = new Map<string, PedidoDaVenda>()
    for (const c of celulas) {
        let p = porVenda.get(c.vendaId)
        if (!p) {
            p = { vendaId: c.vendaId, codigoDaVenda: c.codigoDaVenda, cliente: c.cliente, entrega: c.entrega, celulas: [], compradas: 0, recebidas: 0, total: 0, situacao: 'ABERTO' }
            porVenda.set(c.vendaId, p)
        }
        p.celulas.push(c)
        p.total += 1
        if (c.status !== 'ABERTO') p.compradas += 1
        if (c.status === 'RECEBIDO') p.recebidas += 1
    }
    for (const p of porVenda.values()) {
        p.situacao = p.total > 0 && p.recebidas === p.total ? 'COMPLETO' : p.compradas > 0 ? 'EM_ANDAMENTO' : 'ABERTO'
    }
    return [...porVenda.values()]
}

export type Destaque = 'EFETIVADO' | 'VENCIDO' | 'HOJE' | 'PROXIMO' | 'FUTURO' | 'SEM_PRAZO'

/** O destaque da linha no modo da grade. Efetivado vence a data (o que foi comprado em atraso não é mais "ir atrás"). */
export function destaqueDoPedido(p: Pick<PedidoDeCompra, 'status' | 'limiteCompra' | 'limiteRecebimento'>, modo: ModoDaGrade, hoje: string): Destaque {
    const efetivado = modo === 'COMPRA' ? p.status !== 'ABERTO' : p.status === 'RECEBIDO'
    if (efetivado) return 'EFETIVADO'
    const marco = modo === 'COMPRA' ? p.limiteCompra : p.limiteRecebimento
    if (marco.estado === 'SEM_PRAZO') return 'SEM_PRAZO'
    return situacaoDaData(marco.data, hoje, DIAS_DA_JANELA_PROXIMA)
}

/** A data limite do modo, ou nulo sem prazo. */
export function limiteNoModo(p: Pick<PedidoDeCompra, 'limiteCompra' | 'limiteRecebimento'>, modo: ModoDaGrade): string | null {
    const m = modo === 'COMPRA' ? p.limiteCompra : p.limiteRecebimento
    return m.estado === 'DATA' ? m.data : null
}


/**
 * A CÉLULA DO PCP (dono do produto, 24/12/2026): "Cada célula diz se o material daquela categoria JÁ ESTÁ NA EMPRESA ou não" e "o PCP já fica
 * verde, já recebido". VERDE = recebido; VERMELHO = algum limite vencido sem efetivar (compra vencida sem comprar, ou recebimento vencido sem
 * receber — "ir atrás do material"); AZUL = comprado, aguardando; CINZA = não comprado (no prazo, ou sem prazo configurado).
 */
export type EstadoNoPcp = 'RECEBIDO' | 'VENCIDO' | 'COMPRADO' | 'NAO_COMPRADO'
export function estadoNoPcp(p: Pick<PedidoDeCompra, 'status' | 'limiteCompra' | 'limiteRecebimento'>, hoje: string): EstadoNoPcp {
    if (p.status === 'RECEBIDO') return 'RECEBIDO'
    if (destaqueDoPedido(p, 'COMPRA', hoje) === 'VENCIDO' || destaqueDoPedido(p, 'RECEBIMENTO', hoje) === 'VENCIDO') return 'VENCIDO'
    return p.status === 'COMPRADO' ? 'COMPRADO' : 'NAO_COMPRADO'
}

// ── A LINHA DO TEMPO DOS PEDIDOS (a tela do comprador) ──────────────────────────────────────────────────────────────────────────────────

/**
 * As BANDEIRAS de uma categoria (dono do produto, 24/12/2026): a "engenharia de cronograma" a partir da entrega e dos prazos — o início da
 * cotação, o limite de compra, o limite de recebimento e a entrega/instalação. Cada uma no seu dia. Efetivada: a cotação e a compra quando
 * comprado; o recebimento quando recebido; a entrega nunca (é a data do cliente). A que não tem data (prazo não configurado) não vira bandeira.
 */
export type TipoDeBandeira = 'COTACAO' | 'COMPRA' | 'RECEBIMENTO' | 'ENTREGA'
export const ORDEM_DAS_BANDEIRAS: readonly TipoDeBandeira[] = ['COTACAO', 'COMPRA', 'RECEBIMENTO', 'ENTREGA']
export const ROTULO_DA_BANDEIRA: Record<TipoDeBandeira, string> = {
    COTACAO: 'início da cotação', COMPRA: 'limite de compra', RECEBIMENTO: 'limite de recebimento', ENTREGA: 'entrega / instalação',
}
export type Bandeira = { tipo: TipoDeBandeira; data: string; efetivada: boolean; situacao: Situacao }

export function bandeirasDoPedido(p: PedidoDeCompra, hoje: string): Bandeira[] {
    const comprado = p.status !== 'ABERTO'
    const datas: Record<TipoDeBandeira, { marco: Marco; efetivada: boolean }> = {
        COTACAO: { marco: p.inicioCotacao, efetivada: comprado },
        COMPRA: { marco: p.limiteCompra, efetivada: comprado },
        RECEBIMENTO: { marco: p.limiteRecebimento, efetivada: p.status === 'RECEBIDO' },
        ENTREGA: { marco: { estado: 'DATA', data: p.entrega, situacao: situacaoDaData(p.entrega, hoje) }, efetivada: false },
    }
    const fora: Bandeira[] = []
    for (const tipo of ORDEM_DAS_BANDEIRAS) {
        const { marco, efetivada } = datas[tipo]
        if (marco.estado === 'DATA') fora.push({ tipo, data: marco.data, efetivada, situacao: situacaoDaData(marco.data, hoje) })
    }
    return fora
}

/** Atrasada: antes de hoje e não efetivada (vai para a coluna "Atrasado", junto ao nome). */
export const ehAtrasada = (b: Bandeira) => !b.efetivada && b.situacao === 'VENCIDO'

export type SublinhaDoTempo = { pedido: PedidoDeCompra; bandeiras: Bandeira[] }
export type LinhaDoTempo = { venda: PedidoDaVenda; sublinhas: SublinhaDoTempo[] }

/**
 * O FUNIL DOS PEDIDOS (dono do produto, 25/12/2026: "vai ter que ser um pouco diferente o modelo que eu havia dito [...] Do lado esquerdo vai ser
 * o dia, vai ser o nome do cliente e o time, que é a data da entrega [...] lá na última coluna nós temos que ter a data de saída, é a data de
 * entrega"). Um bloco por venda (o pedido inteiro) com uma sublinha por categoria, na ORDEM DA DATA DE ENTREGA (depois o cliente); as sublinhas
 * na ordem das colunas do PCP. A cascata reversa de cada sublinha (cotação → compra → recebimento → entrega) anda para a entrega da venda.
 */
export function linhaDoTempo(celulas: readonly PedidoDeCompra[], hoje: string): LinhaDoTempo[] {
    return pedidosPorVenda(celulas)
        .map((venda) => ({ venda, sublinhas: venda.celulas.map((pedido) => ({ pedido, bandeiras: bandeirasDoPedido(pedido, hoje) })) }))
        .sort((a, b) => a.venda.entrega.localeCompare(b.venda.entrega) || (a.venda.cliente ?? '').localeCompare(b.venda.cliente ?? '', 'pt-BR') || a.venda.vendaId.localeCompare(b.venda.vendaId))
}

/**
 * Os dias das colunas: de HOJE até a maior entrega das vendas ABERTAS (as que ainda não estão completas), no mínimo +90, para que a entrega de
 * cada venda caia na sua coluna. Teto de um ano (`DIAS_MAXIMOS_DA_LINHA_DO_TEMPO`): a entrega mais distante que isso fica fora, e a tela o diz.
 */
export const DIAS_DA_LINHA_DO_TEMPO = 90
export const DIAS_MAXIMOS_DA_LINHA_DO_TEMPO = 366
export function diasDaLinhaDoTempo(hoje: string, blocos: readonly LinhaDoTempo[] = []): string[] {
    const abertas = blocos.filter((b) => b.venda.situacao !== 'COMPLETO').map((b) => diasAte(b.venda.entrega, hoje))
    const dias = Math.min(DIAS_MAXIMOS_DA_LINHA_DO_TEMPO, Math.max(DIAS_DA_LINHA_DO_TEMPO, ...abertas))
    return Array.from({ length: dias + 1 }, (_, i) => diasAntes(hoje, -i))
}

/**
 * O RESUMO DE CADA DIA ("na coluna do dia 1 eu tenho que comprar, orçar o pedido tal"): quantas AÇÕES do comprador caem no dia — as bandeiras de
 * cotação, compra e recebimento não efetivadas. A entrega não é ação do comprador e não conta. As atrasadas contam em `atrasadas`.
 */
export function acoesPorDia(blocos: readonly LinhaDoTempo[]): { porDia: Map<string, number>; atrasadas: number } {
    const porDia = new Map<string, number>()
    let atrasadas = 0
    for (const b of blocos) for (const s of b.sublinhas) for (const x of s.bandeiras) {
        if (x.tipo === 'ENTREGA' || x.efetivada) continue
        if (ehAtrasada(x)) { atrasadas += 1; continue }
        porDia.set(x.data, (porDia.get(x.data) ?? 0) + 1)
    }
    return { porDia, atrasadas }
}

// ── AS AÇÕES (a rota valida antes de gravar; o banco confere de novo pelas CHECKs) ───────────────────────────────────────────────────────

export type Acao = 'COMPRAR' | 'RECEBER' | 'REABRIR'
export type AcaoValidada = { vendaId: string; categoria: string; acao: Acao; data: string | null }
export type ResultadoDaAcao = { ok: true; acao: AcaoValidada; erro?: undefined } | { ok: false; erro: string; acao?: undefined }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Valida o corpo do PUT: a venda (uuid), a categoria do catálogo, a ação e a data (obrigatória em COMPRAR e RECEBER, ausente em REABRIR). */
export function validarAcao(corpo: unknown, conhecidas: ReadonlySet<string>, hoje: string): ResultadoDaAcao {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { ok: false, erro: 'Envie o pedido (vendaId, categoria, acao, data).' }
    const x = corpo as Record<string, unknown>
    const extra = Object.keys(x).find((k) => !['vendaId', 'categoria', 'acao', 'data'].includes(k))
    if (extra) return { ok: false, erro: `Campo desconhecido "${extra}".` }
    const vendaId = typeof x.vendaId === 'string' ? x.vendaId.trim() : ''
    if (!UUID.test(vendaId)) return { ok: false, erro: 'A venda do pedido é inválida.' }
    const categoria = typeof x.categoria === 'string' ? x.categoria.trim() : ''
    if (!categoria || !conhecidas.has(categoria)) return { ok: false, erro: `A categoria "${categoria || String(x.categoria)}" não está no catálogo.` }
    const acao = x.acao
    if (acao !== 'COMPRAR' && acao !== 'RECEBER' && acao !== 'REABRIR') return { ok: false, erro: 'A ação tem de ser COMPRAR, RECEBER ou REABRIR.' }
    if (acao === 'REABRIR') {
        if (x.data !== undefined && x.data !== null) return { ok: false, erro: 'Reabrir não leva data.' }
        return { ok: true, acao: { vendaId, categoria, acao, data: null } }
    }
    const data = dataValida(x.data)
    if (!data) return { ok: false, erro: `Informe a data em que foi ${acao === 'COMPRAR' ? 'comprado' : 'recebido'} (AAAA-MM-DD).` }
    if (diasAte(data, hoje) > 0) return { ok: false, erro: `A data em que foi ${acao === 'COMPRAR' ? 'comprado' : 'recebido'} não pode ser depois de hoje.` }
    return { ok: true, acao: { vendaId, categoria, acao, data } }
}

export type EstadoGravado = { status: StatusDoPedido; compradoEm: string | null; recebidoEm: string | null }

/**
 * A transição. COMPRAR: de aberto (ou corrige a data de quem está comprado); RECEBER: de comprado (ou corrige a data), nunca antes da compra;
 * REABRIR: volta a aberto e limpa as duas datas (o desfazer). Aberto não recebe sem a compra registrada; recebido não volta a "comprar".
 */
export function proximoEstado(atual: EstadoGravado, acao: AcaoValidada): { ok: true; estado: EstadoGravado; erro?: undefined } | { ok: false; erro: string; estado?: undefined } {
    if (acao.acao === 'REABRIR') return { ok: true, estado: { status: 'ABERTO', compradoEm: null, recebidoEm: null } }
    if (acao.acao === 'COMPRAR') {
        if (atual.status === 'RECEBIDO') return { ok: false, erro: 'O pedido já foi recebido: reabra para mudar a compra.' }
        return { ok: true, estado: { status: 'COMPRADO', compradoEm: acao.data, recebidoEm: null } }
    }
    if (atual.status === 'ABERTO' || !atual.compradoEm) return { ok: false, erro: 'Registre a compra antes do recebimento.' }
    if (diasAte(acao.data as string, atual.compradoEm) < 0) return { ok: false, erro: 'O recebimento não pode ser antes da compra.' }
    return { ok: true, estado: { status: 'RECEBIDO', compradoEm: atual.compradoEm, recebidoEm: acao.data } }
}

// ── A ESTRUTURA QUE AINDA NÃO FOI APLICADA (a migração 20261224000002 entra pendente e é aplicada depois do merge) ─────────────────────

export const AVISO_PEDIDOS_SEM_ESTRUTURA =
    'A tabela dos pedidos de compra ainda não foi aplicada no banco (migração 20261224000002, aplicada depois do merge): os pedidos aparecem em aberto e as ações de comprado e recebido não gravam até lá.'
