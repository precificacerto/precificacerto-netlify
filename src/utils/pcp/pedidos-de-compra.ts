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
import { ehColunaDePorta } from './colunas-de-portas'
import { DIAS_DA_JANELA_PROXIMA, marcoNaData, type ItemAdicional, type ProducaoFinalizada, cronogramaDaObra, dataValida, diasAntes, diasAte, marcosDaCategoria, situacaoDaData, type Marco, type ObraDoPcp, type PrazoDaCategoria } from './datas-do-pcp'

export type StatusDoPedido = 'ABERTO' | 'COMPRADO' | 'RECEBIDO'
export type ModoDaGrade = 'COMPRA' | 'RECEBIMENTO'
export type RegistroDoPedido = { vendaId: string; categoria: string; status: StatusDoPedido; compradoEm: string | null; recebidoEm: string | null }

export type PedidoDeCompra = {
    chave: string
    vendaId: string
    codigoDaVenda: string | null
    cliente: string | null
    entrega: string
    /** Os dias de instalação da obra (do orçamento); nulo = não informado. */
    diasInstalacao: number | null
    /**
     * O cronograma da obra (`cronogramaDaObra`): os dias úteis da instalação (os informados, ou o padrão de 5, marcado em `instalacaoPadrao`) e
     * o fim da produção, de onde os prazos contam.
     */
    inicioInstalacao: string
    diasDaInstalacao: string[]
    diasDeInstalacao: number
    instalacaoPadrao: boolean
    fimProducao: string
    /** O fim da produção calculado (entrega − instalação − 1) e se o `fimProducao` é o manual (`pcp_obra`, 26/12/2026). */
    fimProducaoCalculado: string
    fimProducaoManual: boolean
    categoria: string
    /**
     * A categoria se aplica à obra? Falso só quando a lista de materiais da obra é conhecida (`ObraDoPcp.categoriasComMaterial`) e não tem
     * nenhum material desta categoria: a célula é "—", sem cor, fora da contagem do pedido completo e sem tarefa na agenda.
     */
    seAplica: boolean
    /**
     * A recusa nomeada da célula (26/12/2026): na coluna de porta de uma obra que tem porta de família sem coluna ("Porta sem tipo: FAMÍLIA").
     * Nula quando não há; a célula com recusa não é "—" nem estado, e fica fora da conta.
     */
    recusa: string | null
    /** O item adicional escrito (só na categoria ADICIONAL); nulo nas outras e no pedido sem item. */
    descricao: string | null
    /** O início da cotação: limite de compra − dias de cotação da categoria. */
    inicioCotacao: Marco
    limiteCompra: Marco
    limiteRecebimento: Marco
    status: StatusDoPedido
    compradoEm: string | null
    recebidoEm: string | null
}

export const chaveDoPedido = (vendaId: string, categoria: string) => `${vendaId}/${categoria}`

/** A categoria do ITEM ADICIONAL (a chave do catálogo "Adicional"): o item livre do pedido, escrito à mão com as suas datas (26/12/2026). */
export const CATEGORIA_ADICIONAL = 'ADICIONAL'
/** Os marcos do item adicional: a compra e o recebimento nas datas informadas (o recebimento vazio é o dia da compra); a cotação, pelos dias da categoria. */
export function marcosDoAdicional(item: ItemAdicional, prazo: PrazoDaCategoria | undefined, hoje: string): { cotacao: Marco; compra: Marco; recebimento: Marco } {
    const cotacao = prazo?.diasCotacao
    return {
        cotacao: cotacao !== null && cotacao !== undefined ? marcoNaData(diasAntes(item.limiteCompra, cotacao), hoje) : { estado: 'SEM_PRAZO' },
        compra: marcoNaData(item.limiteCompra, hoje),
        recebimento: marcoNaData(item.limiteRecebimento ?? item.limiteCompra, hoje),
    }
}
/** A ação no ADICIONAL sem item escrito é recusada: não há o que comprar. */
export const RECUSA_DO_ADICIONAL_SEM_ITEM = 'Escreva o item adicional (o que comprar e a data limite) antes de marcar a compra.'

/**
 * Os pedidos: cada obra × cada categoria-coluna do PCP, mais as categorias que já têm registro para a obra (o comprado não some se a categoria
 * deixar de ser coluna). Ordem (dono do produto, 26/12/2026: "ordene as linhas pelo fim da produção"): pelo FIM DA PRODUÇÃO (o manual, se houver),
 * depois pela entrega, pelo cliente, e pela ordem das colunas.
 */
export function montarPedidos(
    obras: readonly ObraDoPcp[], colunas: readonly string[], prazos: readonly PrazoDaCategoria[], registros: readonly RegistroDoPedido[], hoje: string,
): PedidoDeCompra[] {
    const prazoDe = new Map(prazos.map((p) => [p.categoria, p]))
    const registroDe = new Map(registros.map((r) => [chaveDoPedido(r.vendaId, r.categoria), r]))
    const fora: PedidoDeCompra[] = []
    const comCronograma = obras.map((o) => ({ o, cron: cronogramaDaObra(o.entrega, o.diasInstalacao, o.fimProducaoManual) }))
    comCronograma.sort((a, b) => a.cron.fimProducao.localeCompare(b.cron.fimProducao) || a.o.entrega.localeCompare(b.o.entrega)
        || (a.o.cliente ?? '').localeCompare(b.o.cliente ?? '', 'pt-BR') || a.o.vendaId.localeCompare(b.o.vendaId))
    for (const { o, cron } of comCronograma) {
        const extras = registros.filter((r) => r.vendaId === o.vendaId && !colunas.includes(r.categoria)).map((r) => r.categoria).sort()
        for (const categoria of [...colunas, ...extras]) {
            // o ADICIONAL conta das datas que o usuário informou (26/12/2026), não do fim da produção; a cotação, se configurada, antes da compra
            const adicional = categoria === CATEGORIA_ADICIONAL ? o.adicional : null
            const m = adicional ? marcosDoAdicional(adicional, prazoDe.get(categoria), hoje) : marcosDaCategoria(cron.fimProducao, categoria, prazoDe.get(categoria), hoje)
            const r = registroDe.get(chaveDoPedido(o.vendaId, categoria))
            // a coluna de porta sem material conhecido, numa obra com porta de família sem coluna: não é "—" (não se sabe), é a recusa nomeada
            const semTipo = ehColunaDePorta(categoria) && o.portasSemTipo.length > 0 && o.categoriasComMaterial !== null && !o.categoriasComMaterial.includes(categoria) && !r
            fora.push({
                chave: chaveDoPedido(o.vendaId, categoria),
                vendaId: o.vendaId,
                codigoDaVenda: o.codigoDaVenda,
                cliente: o.cliente,
                entrega: o.entrega,
                diasInstalacao: o.diasInstalacao,
                inicioInstalacao: cron.inicioInstalacao,
                diasDaInstalacao: cron.diasDaInstalacao,
                diasDeInstalacao: cron.diasDeInstalacao,
                instalacaoPadrao: cron.instalacaoPadrao,
                fimProducao: cron.fimProducao,
                fimProducaoCalculado: cron.fimProducaoCalculado,
                fimProducaoManual: cron.fimProducaoManual,
                categoria,
                // a categoria já registrada (comprada/recebida) continua valendo, mesmo fora da lista: o fato não some
                // o ADICIONAL só existe quando o item foi escrito; sem ele, "—" (a lista de materiais não diz nada dele)
                seAplica: categoria === CATEGORIA_ADICIONAL ? !!o.adicional : (o.categoriasComMaterial === null || o.categoriasComMaterial.includes(categoria) || !!r) && !semTipo,
                recusa: semTipo ? `Porta sem tipo: ${o.portasSemTipo.join(', ')}` : null,
                descricao: adicional?.descricao ?? null,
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
    diasInstalacao: number | null
    inicioInstalacao: string
    diasDaInstalacao: string[]
    diasDeInstalacao: number
    instalacaoPadrao: boolean
    fimProducao: string
    fimProducaoCalculado: string
    fimProducaoManual: boolean
    celulas: PedidoDeCompra[]
    compradas: number
    recebidas: number
    total: number
    situacao: SituacaoDoPedido
}

/** Agrupa as células (venda × categoria) em pedidos (uma venda), na ordem em que chegam (`montarPedidos` já ordena pelo fim da produção). */
export function pedidosPorVenda(celulas: readonly PedidoDeCompra[]): PedidoDaVenda[] {
    const porVenda = new Map<string, PedidoDaVenda>()
    for (const c of celulas) {
        let p = porVenda.get(c.vendaId)
        if (!p) {
            p = { vendaId: c.vendaId, codigoDaVenda: c.codigoDaVenda, cliente: c.cliente, entrega: c.entrega, diasInstalacao: c.diasInstalacao, inicioInstalacao: c.inicioInstalacao, diasDaInstalacao: c.diasDaInstalacao, diasDeInstalacao: c.diasDeInstalacao, instalacaoPadrao: c.instalacaoPadrao, fimProducao: c.fimProducao, fimProducaoCalculado: c.fimProducaoCalculado, fimProducaoManual: c.fimProducaoManual, celulas: [], compradas: 0, recebidas: 0, total: 0, situacao: 'ABERTO' }
            porVenda.set(c.vendaId, p)
        }
        p.celulas.push(c)
        // a categoria que não se aplica à obra ("—") não entra na conta do pedido completo
        if (!c.seAplica) continue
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
 * O ESTADO DA CÉLULA (do PCP) E DA TAREFA (dos Pedidos) — uma régua só para as duas telas. Dono do produto, 24/12/2026: "verde recebido, azul
 * comprado, [...] vermelho prazo vencido"; e 26/12/2026: "se tiver na época de comprar, fica amarelo [...] Se ele não chegou na época de comprar,
 * tem que ficar na cor transparente, que seria o tom do fundo, só fazendo a bordinha na mesma cor da escrita — no sentido de prazo aguardando".
 *  - RECEBIDO (na empresa): VERDE;
 *  - VENCIDO (algum limite passou sem efetivar: a compra sem comprar, ou o recebimento sem receber — "ir atrás do material"): VERMELHO;
 *  - COMPRADO (aguardando a entrega do fornecedor): AZUL;
 *  - ÉPOCA DE COMPRAR (não comprado, de o início da cotação até o limite de compra; sem dias de cotação, o próprio dia do limite): AMARELO;
 *  - AGUARDANDO (não comprado e ainda antes da época; e também sem prazo configurado, que não tem época a mostrar): TRANSPARENTE — o fundo do
 *    tema, uma borda fina na cor do texto, e o texto neutro.
 */
export type EstadoNoPcp = 'RECEBIDO' | 'VENCIDO' | 'COMPRADO' | 'EPOCA_DE_COMPRAR' | 'AGUARDANDO'
export const ORDEM_DOS_ESTADOS: readonly EstadoNoPcp[] = ['AGUARDANDO', 'EPOCA_DE_COMPRAR', 'COMPRADO', 'RECEBIDO', 'VENCIDO']
/** A cor de fundo de cada estado; a do AGUARDANDO é transparente (o fundo do tema aparece). */
export const COR_DO_ESTADO_NO_PCP: Readonly<Record<EstadoNoPcp, string>> = {
    RECEBIDO: '#16a34a', COMPRADO: '#2563eb', EPOCA_DE_COMPRAR: '#eab308', VENCIDO: '#dc2626', AGUARDANDO: 'transparent',
}
/** A cor do texto sobre cada fundo: o amarelo pede texto escuro; o transparente, o tom neutro do tema (e a borda na mesma cor). */
export const TEXTO_DO_ESTADO_NO_PCP: Readonly<Record<EstadoNoPcp, string>> = {
    RECEBIDO: '#ffffff', COMPRADO: '#ffffff', EPOCA_DE_COMPRAR: '#111827', VENCIDO: '#ffffff', AGUARDANDO: 'var(--color-text-secondary)',
}
export const ROTULO_DO_ESTADO_NO_PCP: Readonly<Record<EstadoNoPcp, string>> = {
    AGUARDANDO: 'aguardando prazo', EPOCA_DE_COMPRAR: 'época de comprar', COMPRADO: 'comprado', RECEBIDO: 'na empresa', VENCIDO: 'prazo vencido',
}
export const corDoEstado = (e: EstadoNoPcp): string => COR_DO_ESTADO_NO_PCP[e]
/**
 * O ESTILO de um estado, o mesmo na célula do PCP, no material dos Pedidos e nas legendas das duas telas. A borda tem sempre 1px (transparente
 * nos estados cheios), para que o transparente não mude o tamanho de nada.
 */
export function estiloDoEstado(e: EstadoNoPcp): { background: string; color: string; border: string } {
    const texto = TEXTO_DO_ESTADO_NO_PCP[e]
    return { background: COR_DO_ESTADO_NO_PCP[e], color: texto, border: `1px solid ${e === 'AGUARDANDO' ? texto : 'transparent'}` }
}

/** Não comprado: a ÉPOCA DE COMPRAR começa no início da cotação (sem cotação, no limite de compra); antes dela, e sem prazo, AGUARDANDO. */
export function epocaDeComprar(p: Pick<PedidoDeCompra, 'inicioCotacao' | 'limiteCompra'>, hoje: string): boolean {
    const inicio = p.inicioCotacao.estado === 'DATA' ? p.inicioCotacao.data : p.limiteCompra.estado === 'DATA' ? p.limiteCompra.data : null
    return inicio !== null && diasAte(inicio, hoje) <= 0
}
export function estadoNoPcp(p: Pick<PedidoDeCompra, 'status' | 'inicioCotacao' | 'limiteCompra' | 'limiteRecebimento'>, hoje: string): EstadoNoPcp {
    if (p.status === 'RECEBIDO') return 'RECEBIDO'
    if (destaqueDoPedido(p, 'COMPRA', hoje) === 'VENCIDO' || destaqueDoPedido(p, 'RECEBIMENTO', hoje) === 'VENCIDO') return 'VENCIDO'
    if (p.status === 'COMPRADO') return 'COMPRADO'
    return epocaDeComprar(p, hoje) ? 'EPOCA_DE_COMPRAR' : 'AGUARDANDO'
}

// ── A AGENDA DO COMPRADOR (a tela dos Pedidos) ────────────────────────────────────────────────────────────────────────────────────────

/**
 * A OBRA ENTREGUE SAI (dono do produto, 25/12/2026: "Quando for entregue, vai subindo [...] a obra que está sendo entregue no exato momento é a
 * mais do topo"). Não há no sistema um registro de "entregue"; a regra usada é a que dá para ler sem inventar: a entrega já passou (antes de
 * hoje) E todas as categorias estão recebidas. A entrega de hoje ainda aparece; a que passou com material faltando continua (há o que cobrar).
 */
export function vendaEntregue(v: Pick<PedidoDaVenda, 'entrega' | 'situacao'>, hoje: string): boolean {
    return v.situacao === 'COMPLETO' && diasAte(v.entrega, hoje) < 0
}

/** As vendas (pedidos inteiros) que ainda estão na agenda: a entregue sai. Ordem: a entrega, o cliente, a venda. */
export function vendasEmAberto(celulas: readonly PedidoDeCompra[], hoje: string): PedidoDaVenda[] {
    return pedidosPorVenda(celulas).filter((v) => !vendaEntregue(v, hoje))
        .sort((a, b) => a.entrega.localeCompare(b.entrega) || (a.cliente ?? '').localeCompare(b.cliente ?? '', 'pt-BR') || a.vendaId.localeCompare(b.vendaId))
}

/**
 * AS TAREFAS (dono do produto, 25/12/2026): "Cada categoria está numa contagem regressiva a partir da data de entrega [...] 15/04 eu entrego o
 * cliente Joãozinho. Em 15/02 vai estar mencionado que deve ser feito o orçamento daquele material. Mas o nome do Joãozinho só aparece em
 * 15/04". Cada categoria de cada obra vira até três tarefas, cada uma no SEU dia:
 *  - ORÇAR/NEGOCIAR: do início da cotação até o limite de compra. A tarefa cai no PRIMEIRO dia do período e diz "até dd/mm" (o último dia do
 *    período é o da tarefa de comprar, que o marca); começada antes de hoje e ainda aberta, cai em hoje com "desde dd/mm". Sem dias de cotação
 *    (ou zero), não há tarefa de orçar;
 *  - COMPRAR: no dia do limite de compra;
 *  - RECEBER: no dia do limite de recebimento.
 * A COR é a da régua do PCP (`estiloDoEstado`): o material recebido é verde em todas; comprado, azul (inclusive a de receber, que aguarda); não
 * comprado, amarelo na época de comprar e transparente antes dela (aguardando prazo); e a tarefa cujo limite passou sem ser feita é VERMELHA e sobe para HOJE com "venceu dd/mm". A de orçar vencida não se
 * repete: o limite dela é o mesmo da de comprar, que já aparece vencida. A tarefa já feita cujo dia passou não aparece.
 */
export type TipoDeTarefa = 'ORCAR' | 'COMPRAR' | 'RECEBER'
export const TIPOS_DE_TAREFA: readonly TipoDeTarefa[] = ['ORCAR', 'COMPRAR', 'RECEBER']
export type Tarefa = {
    chave: string
    tipo: TipoDeTarefa
    pedido: PedidoDeCompra
    /** O dia (a linha da agenda) em que a tarefa aparece. */
    dia: string
    /** ORÇAR: o limite de compra (o fim do período). */
    ate: string | null
    /** ORÇAR começado antes de hoje e ainda em aberto: o início do período. */
    desde: string | null
    /** O limite que passou sem a tarefa feita (a tarefa sobe para hoje). */
    venceu: string | null
    cor: EstadoNoPcp
}

export function tarefasDoPedido(p: PedidoDeCompra, hoje: string): Tarefa[] {
    const data = (m: Marco) => (m.estado === 'DATA' ? m.data : null)
    const compra = data(p.limiteCompra)
    const receb = data(p.limiteRecebimento)
    const cotacao = data(p.inicioCotacao)
    const fora: Tarefa[] = []
    // a categoria que a obra não usa não tem o que orçar, comprar ou receber
    if (!p.seAplica) return fora
    const por = (tipo: TipoDeTarefa, inicio: string, limite: string, ate: string | null) => {
        const feita = tipo === 'RECEBER' ? p.status === 'RECEBIDO' : p.status !== 'ABERTO'
        const vencida = !feita && diasAte(limite, hoje) < 0
        if (vencida && tipo === 'ORCAR') return
        if (feita && diasAte(inicio, hoje) < 0) return
        const cor: EstadoNoPcp = p.status === 'RECEBIDO' ? 'RECEBIDO' : vencida ? 'VENCIDO' : p.status === 'COMPRADO' ? 'COMPRADO' : epocaDeComprar(p, hoje) ? 'EPOCA_DE_COMPRAR' : 'AGUARDANDO'
        const antes = diasAte(inicio, hoje) < 0
        fora.push({
            chave: `${p.chave}/${tipo}`, tipo, pedido: p, dia: antes ? hoje : inicio, ate,
            desde: !vencida && antes ? inicio : null, venceu: vencida ? limite : null, cor,
        })
    }
    if (cotacao && compra && cotacao < compra) por('ORCAR', cotacao, compra, compra)
    if (compra) por('COMPRAR', compra, compra, null)
    if (receb) por('RECEBER', receb, receb, null)
    return fora
}

/**
 * Os MARCOS DA OBRA na agenda (25/12/2026: "A instalação vai ser assim: se for 5 dias, vai ter 5 vezes o nome do cliente [...] E a produção,
 * que representa a finalização dentro da empresa, vai ser aquele último dia"): a INSTALAÇÃO, uma vez em cada um dos N dias anteriores à entrega
 * (`n` de N), e o FIM DA PRODUÇÃO no seu dia (`cronogramaDaObra`). A entrega é a linha do próprio dia (coluna Entrega). Só os de hoje em diante:
 * o que já passou não tem o que fazer.
 */
export type MarcoDaObra = { tipo: 'INSTALACAO' | 'PRODUCAO'; venda: PedidoDaVenda; dia: string; n: number | null }
export function marcosDaObra(v: PedidoDaVenda, hoje: string): MarcoDaObra[] {
    const fora: MarcoDaObra[] = []
    // os dias ÚTEIS da instalação (26/12/2026: "não se trabalha sábado e domingo"); com o padrão de 5 quando a obra não os informa
    v.diasDaInstalacao.forEach((dia, k) => {
        if (diasAte(dia, hoje) >= 0) fora.push({ tipo: 'INSTALACAO', venda: v, dia, n: k + 1 })
    })
    if (diasAte(v.fimProducao, hoje) >= 0) fora.push({ tipo: 'PRODUCAO', venda: v, dia: v.fimProducao, n: null })
    return fora
}

/**
 * A AGENDA: um calendário VERTICAL, uma linha por dia, de HOJE até o último dia com alguma coisa (no mínimo +120; contínuo até um ano), os dias
 * vazios inclusive. Antes de hoje, só os dias de entrega de obra que passou sem estar entregue (há o que cobrar); depois do teto, só os dias com
 * alguma coisa. Em cada dia: as ENTREGAS (as obras), os marcos de INSTALAÇÃO e de PRODUÇÃO, e as tarefas por tipo — as vencidas primeiro (só em
 * hoje), depois pela entrega e pela ordem das colunas do PCP. `codigos`: as vendas que entregam no MESMO dia que outra (o chip leva o código).
 */
export const DIAS_MINIMOS_DA_AGENDA = 120
export const DIAS_MAXIMOS_DA_AGENDA = 366
export type DiaDaAgenda = {
    dia: string
    entregas: PedidoDaVenda[]
    instalacao: MarcoDaObra[]
    producao: MarcoDaObra[]
    tarefas: Record<TipoDeTarefa, Tarefa[]>
}
export function agendaDoComprador(celulas: readonly PedidoDeCompra[], hoje: string): { dias: DiaDaAgenda[]; vendas: PedidoDaVenda[]; codigos: Map<string, string> } {
    const vendas = vendasEmAberto(celulas, hoje)
    const porDia = new Map<string, DiaDaAgenda>()
    const doDia = (dia: string) => {
        let d = porDia.get(dia)
        if (!d) { d = { dia, entregas: [], instalacao: [], producao: [], tarefas: { ORCAR: [], COMPRAR: [], RECEBER: [] } }; porDia.set(dia, d) }
        return d
    }
    // a ordem de cada célula: a da venda (pela entrega) e, dentro dela, a das colunas do PCP
    const ordem = new Map(vendas.flatMap((v) => v.celulas).map((c, i) => [c.chave, i]))
    for (const v of vendas) {
        doDia(v.entrega).entregas.push(v)
        for (const m of marcosDaObra(v, hoje)) (m.tipo === 'INSTALACAO' ? doDia(m.dia).instalacao : doDia(m.dia).producao).push(m)
        for (const c of v.celulas) for (const t of tarefasDoPedido(c, hoje)) doDia(t.dia).tarefas[t.tipo].push(t)
    }
    const ordemDaCategoria = (t: Tarefa) => ordem.get(t.pedido.chave) ?? 0
    for (const d of porDia.values()) for (const tipo of TIPOS_DE_TAREFA) {
        d.tarefas[tipo].sort((a, b) => (a.venceu ? 0 : 1) - (b.venceu ? 0 : 1) || (a.venceu ?? '').localeCompare(b.venceu ?? '') || ordemDaCategoria(a) - ordemDaCategoria(b))
    }
    const maior = Math.max(DIAS_MINIMOS_DA_AGENDA, ...[...porDia.keys()].map((d) => diasAte(d, hoje)))
    const fim = diasAntes(hoje, -Math.min(DIAS_MAXIMOS_DA_AGENDA, maior))
    const continuos: string[] = []
    for (let dia = hoje; dia <= fim; dia = diasAntes(dia, -1)) continuos.push(dia)
    const dias = [...new Set([...[...porDia.keys()].filter((d) => d < hoje), ...continuos, ...[...porDia.keys()].filter((d) => d > fim)])].sort()
    const contagem = new Map<string, number>()
    for (const v of vendas) contagem.set(v.entrega, (contagem.get(v.entrega) ?? 0) + 1)
    const codigos = new Map(vendas.filter((v) => (contagem.get(v.entrega) ?? 0) > 1).map((v) => [v.vendaId, v.codigoDaVenda ?? v.vendaId.slice(0, 8)]))
    return { dias: dias.map((d) => porDia.get(d) ?? { dia: d, entregas: [], instalacao: [], producao: [], tarefas: { ORCAR: [], COMPRAR: [], RECEBER: [] } }), vendas, codigos }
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

// ── A PRODUÇÃO FINALIZADA (dono do produto, 27/12/2026) ────────────────────────────────────────────────────────────────────────────────────
// "Dentro de pedidos, nós temos que criar mais uma aba que é dos pedidos finalizados que estão prontos [...] um botão de finalizar produção [...]
// quando finaliza aqui no quadro [...] ele vai lá para os finalizados. E automaticamente nós vamos construir no futuro que os finalizados já
// reduzem do estoque."

/** A obra finalizada, como a aba Finalizados a mostra: o cliente, o fim da produção previsto, quando e quem finalizou. */
export type ObraFinalizada = {
    vendaId: string
    codigoDaVenda: string | null
    cliente: string | null
    entrega: string
    /** O fim da produção que estava previsto (o manual, se houver; senão o calculado), pelo mesmo motor do quadro. */
    fimProducao: string
    fimProducaoManual: boolean
    finalizada: ProducaoFinalizada
}

/**
 * Separa as obras: as NÃO finalizadas ficam no quadro (e no PCP e na agenda, que leem as mesmas); as finalizadas vão para a aba Finalizados, da
 * finalizada mais recente para a mais antiga.
 */
export function separarFinalizadas<T extends ObraDoPcp>(obras: readonly T[]): { noQuadro: T[]; finalizadas: ObraFinalizada[] } {
    const noQuadro: T[] = []
    const finalizadas: ObraFinalizada[] = []
    for (const o of obras) {
        if (!o.producaoFinalizada) { noQuadro.push(o); continue }
        const c = cronogramaDaObra(o.entrega, o.diasInstalacao, o.fimProducaoManual)
        finalizadas.push({ vendaId: o.vendaId, codigoDaVenda: o.codigoDaVenda, cliente: o.cliente, entrega: o.entrega, fimProducao: c.fimProducao, fimProducaoManual: o.fimProducaoManual !== null, finalizada: o.producaoFinalizada })
    }
    finalizadas.sort((a, b) => b.finalizada.em.localeCompare(a.finalizada.em))
    return { noQuadro, finalizadas }
}

/** As categorias do pedido que ainda NÃO estão na empresa (a célula que se aplica e não foi recebida), pelo rótulo, na ordem das colunas. */
export function categoriasQueFaltam(celulas: ReadonlyArray<Pick<PedidoDeCompra, 'categoria' | 'seAplica' | 'status'>>, rotuloDe: (categoria: string) => string): string[] {
    return celulas.filter((c) => c.seAplica && c.status !== 'RECEBIDO').map((c) => rotuloDe(c.categoria))
}
/** A frase da confirmação: "Faltam: Vidro, Ferragens." — ou que tudo está na empresa. Finalizar é permitido nos dois casos. */
export const fraseDasQueFaltam = (faltam: readonly string[]) =>
    faltam.length ? `Faltam: ${faltam.join(', ')}.` : 'Todas as categorias estão na empresa.'
/** A pergunta do pop-up de finalizar (27/12/2026: "abre um pop-up perguntando se finaliza [...] a produção da obra"). */
export const perguntaDeFinalizar = (cliente: string | null) => `Finalizar a produção da obra de ${cliente ?? 'cliente não informado'}?`
export const ROTULO_FINALIZAR = 'Finalizar produção'

/** O corpo da rota que finaliza ou reabre: `{ vendaId, finalizada }`. Campo a mais, venda fora da forma ou finalizada não booleana: recusa. */
export function validarFinalizacao(corpo: unknown, hoje?: string): { ok: true; vendaId: string; finalizada: boolean; data: string | null; erro?: undefined } | { ok: false; erro: string } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { ok: false, erro: 'O corpo tem de ser { vendaId, finalizada, data? }.' }
    const o = corpo as Record<string, unknown>
    const fora = Object.keys(o).filter((k) => k !== 'vendaId' && k !== 'finalizada' && k !== 'data')
    if (fora.length) return { ok: false, erro: `Campo não aceito: ${fora.join(', ')}.` }
    if (typeof o.vendaId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o.vendaId)) return { ok: false, erro: 'A venda do pedido é inválida.' }
    if (typeof o.finalizada !== 'boolean') return { ok: false, erro: 'Diga se a produção fica finalizada (true) ou reaberta (false).' }
    // a DATA da finalização (dono do produto, 28/12/2026: "o pop-up de finalizar ganha um campo de DATA (padrão hoje, editável para o passado)"):
    // é o dia da baixa do estoque; ausente = hoje; no futuro, recusa
    if (o.data === undefined || o.data === null) return { ok: true, vendaId: o.vendaId, finalizada: o.finalizada, data: null }
    const data = typeof o.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.data) && !Number.isNaN(Date.parse(`${o.data}T00:00:00Z`)) && new Date(`${o.data}T00:00:00Z`).toISOString().slice(0, 10) === o.data ? o.data : null
    if (data === null) return { ok: false, erro: 'A data da finalização é inválida (AAAA-MM-DD).' }
    if (hoje && data > hoje) return { ok: false, erro: `A data da finalização (${data.split('-').reverse().join('/')}) está no futuro.` }
    return { ok: true, vendaId: o.vendaId, finalizada: o.finalizada, data }
}
