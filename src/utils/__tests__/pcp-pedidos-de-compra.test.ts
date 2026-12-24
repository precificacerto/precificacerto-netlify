/**
 * OS PEDIDOS DE COMPRA (dono do produto, 24/12/2026): um por obra × categoria, nascido da venda efetivada, com a data limite de compra e de
 * recebimento do PCP; a grade com as LINHAS = cliente + material e as COLUNAS = dias, em dois modos ("data limite de compra" e "data limite de
 * recebimento") — "o material não chegou, então eu tenho que ir atrás desse material". Ver `src/utils/pcp/pedidos-de-compra.ts`.
 */
import { diasAte, type ObraDoPcp, type PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'
import {
    AVISO_PEDIDOS_SEM_ESTRUTURA, destaqueDoPedido, limiteNoModo, COR_DO_ESTADO_NO_PCP, acoesPorDia, bandeirasDoPedido, barraDoDia, corDoEstado, faixasDaObra, segmentosDoPedido, vendaEntregue, diasDaLinhaDoTempo, ehAtrasada, estadoNoPcp, linhaDoTempo, linhasDoCalendario, montarPedidos, periodoDaInstalacao, pedidosPorVenda, proximoEstado, validarAcao,
    type EstadoNoPcp, type PedidoDeCompra,
} from '@/utils/pcp/pedidos-de-compra'

const HOJE = '2026-12-24'
const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'
const VIDRO: PrazoDaCategoria = { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }
const PERFIL: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null, diasCotacao: null }
const obra = (vendaId: string, cliente: string, entrega: string, diasInstalacao: number | null = null): ObraDoPcp => ({ vendaId, codigoDaVenda: `VD-${cliente}`, cliente, entrega, diasInstalacao, itens: [] })

describe('montarPedidos — um por obra × categoria, com as datas do PCP', () => {
    it('cada obra × cada coluna, pela entrega e pelo cliente; os limites = entrega − dias; sem registro é ABERTO', () => {
        const p = montarPedidos([obra(V2, 'Zeca', '2027-02-10'), obra(V1, 'Ana', '2027-01-18')], ['PERFIL', 'VIDRO', 'FERRAGENS'], [VIDRO, PERFIL], [], HOJE)
        expect(p.map((x) => x.chave)).toEqual([`${V1}/PERFIL`, `${V1}/VIDRO`, `${V1}/FERRAGENS`, `${V2}/PERFIL`, `${V2}/VIDRO`, `${V2}/FERRAGENS`])
        expect(p[1]).toEqual({
            chave: `${V1}/VIDRO`, vendaId: V1, codigoDaVenda: 'VD-Ana', cliente: 'Ana', entrega: '2027-01-18', diasInstalacao: null, categoria: 'VIDRO',
            inicioCotacao: { estado: 'DATA', data: '2026-12-19', situacao: 'VENCIDO' },
            limiteCompra: { estado: 'DATA', data: '2026-12-24', situacao: 'HOJE' },
            limiteRecebimento: { estado: 'DATA', data: '2027-01-08', situacao: 'FUTURO' },
            status: 'ABERTO', compradoEm: null, recebidoEm: null,
        })
        expect(p[2].limiteCompra).toEqual({ estado: 'SEM_PRAZO' })
        expect(p[3].limiteCompra).toEqual({ estado: 'DATA', data: '2026-12-22', situacao: 'VENCIDO' })
    })

    it('o registro gravado dá o status e as datas efetivas; a categoria registrada que saiu das colunas continua (o comprado não some)', () => {
        const p = montarPedidos([obra(V1, 'Ana', '2027-01-18')], ['VIDRO'], [VIDRO], [
            { vendaId: V1, categoria: 'VIDRO', status: 'COMPRADO', compradoEm: '2026-12-20', recebidoEm: null },
            { vendaId: V1, categoria: 'ACESSORIOS', status: 'RECEBIDO', compradoEm: '2026-12-01', recebidoEm: '2026-12-10' },
            { vendaId: V2, categoria: 'VIDRO', status: 'RECEBIDO', compradoEm: '2026-12-01', recebidoEm: '2026-12-10' },
            // o registro de OUTRA obra numa categoria fora das colunas não cria linha nesta obra
            { vendaId: V2, categoria: 'PERFIL', status: 'COMPRADO', compradoEm: '2026-12-01', recebidoEm: null },
        ], HOJE)
        expect(p.map((x) => [x.categoria, x.status, x.compradoEm, x.recebidoEm])).toEqual([
            ['VIDRO', 'COMPRADO', '2026-12-20', null],
            ['ACESSORIOS', 'RECEBIDO', '2026-12-01', '2026-12-10'],
        ])
        expect(p[1].limiteCompra).toEqual({ estado: 'SEM_PRAZO' })
    })
})

describe('destaqueDoPedido — a regra da cor, por modo', () => {
    const base = (status: PedidoDeCompra['status'], compra: string | null, receb: string | null) => ({
        status,
        limiteCompra: compra ? { estado: 'DATA' as const, data: compra, situacao: 'FUTURO' as const } : { estado: 'SEM_PRAZO' as const },
        limiteRecebimento: receb ? { estado: 'DATA' as const, data: receb, situacao: 'FUTURO' as const } : { estado: 'SEM_PRAZO' as const },
    })
    it('no modo COMPRA: vencido, hoje, próximo (até 7 dias), futuro, sem prazo — e comprado ou recebido é EFETIVADO', () => {
        expect(destaqueDoPedido(base('ABERTO', '2026-12-23', null), 'COMPRA', HOJE)).toBe('VENCIDO')
        expect(destaqueDoPedido(base('ABERTO', '2026-12-24', null), 'COMPRA', HOJE)).toBe('HOJE')
        expect(destaqueDoPedido(base('ABERTO', '2026-12-25', null), 'COMPRA', HOJE)).toBe('PROXIMO')
        expect(destaqueDoPedido(base('ABERTO', '2026-12-31', null), 'COMPRA', HOJE)).toBe('PROXIMO')
        expect(destaqueDoPedido(base('ABERTO', '2027-01-01', null), 'COMPRA', HOJE)).toBe('FUTURO')
        expect(destaqueDoPedido(base('ABERTO', null, '2026-12-01'), 'COMPRA', HOJE)).toBe('SEM_PRAZO')
        expect(destaqueDoPedido(base('COMPRADO', '2026-12-01', '2026-12-02'), 'COMPRA', HOJE)).toBe('EFETIVADO')
        expect(destaqueDoPedido(base('RECEBIDO', '2026-12-01', '2026-12-02'), 'COMPRA', HOJE)).toBe('EFETIVADO')
    })
    it('no modo RECEBIMENTO: comprado mas não recebido e vencido é VENCIDO ("ir atrás do material"); só o recebido é EFETIVADO', () => {
        expect(destaqueDoPedido(base('COMPRADO', '2026-12-01', '2026-12-20'), 'RECEBIMENTO', HOJE)).toBe('VENCIDO')
        expect(destaqueDoPedido(base('ABERTO', '2026-12-01', '2026-12-24'), 'RECEBIMENTO', HOJE)).toBe('HOJE')
        expect(destaqueDoPedido(base('COMPRADO', '2026-12-01', '2026-12-28'), 'RECEBIMENTO', HOJE)).toBe('PROXIMO')
        expect(destaqueDoPedido(base('COMPRADO', '2026-12-01', '2027-02-28'), 'RECEBIMENTO', HOJE)).toBe('FUTURO')
        expect(destaqueDoPedido(base('COMPRADO', '2026-12-01', null), 'RECEBIMENTO', HOJE)).toBe('SEM_PRAZO')
        expect(destaqueDoPedido(base('RECEBIDO', '2026-12-01', '2026-12-20'), 'RECEBIMENTO', HOJE)).toBe('EFETIVADO')
    })
    it('o limite do modo', () => {
        const p = base('ABERTO', '2026-12-01', '2026-12-10')
        expect(limiteNoModo(p, 'COMPRA')).toBe('2026-12-01')
        expect(limiteNoModo(p, 'RECEBIMENTO')).toBe('2026-12-10')
        expect(limiteNoModo(base('ABERTO', null, null), 'COMPRA')).toBeNull()
    })
})

describe('validarAcao e proximoEstado — comprado e recebido', () => {
    const conhecidas = new Set(['VIDRO', 'PERFIL'])
    it('aceita COMPRAR e RECEBER com data até hoje, e REABRIR sem data', () => {
        expect(validarAcao({ vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR', data: '2026-12-24' }, conhecidas, HOJE))
            .toEqual({ ok: true, acao: { vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR', data: '2026-12-24' } })
        expect(validarAcao({ vendaId: V1, categoria: 'VIDRO', acao: 'REABRIR' }, conhecidas, HOJE))
            .toEqual({ ok: true, acao: { vendaId: V1, categoria: 'VIDRO', acao: 'REABRIR', data: null } })
    })
    it('recusa nomeada: corpo, campo extra (tenant no corpo), venda, categoria, ação, data ausente, data futura, reabrir com data', () => {
        const r = (c: unknown) => validarAcao(c, conhecidas, HOJE).erro
        expect(r(null)).toBe('Envie o pedido (vendaId, categoria, acao, data).')
        expect(r({ vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR', data: '2026-12-24', tenant_id: 'x' })).toBe('Campo desconhecido "tenant_id".')
        expect(r({ vendaId: 'abc', categoria: 'VIDRO', acao: 'COMPRAR', data: '2026-12-24' })).toBe('A venda do pedido é inválida.')
        expect(r({ vendaId: V1, categoria: 'MADEIRA', acao: 'COMPRAR', data: '2026-12-24' })).toBe('A categoria "MADEIRA" não está no catálogo.')
        expect(r({ vendaId: V1, categoria: 'VIDRO', acao: 'APAGAR', data: '2026-12-24' })).toBe('A ação tem de ser COMPRAR, RECEBER ou REABRIR.')
        expect(r({ vendaId: V1, categoria: 'VIDRO', acao: 'RECEBER' })).toBe('Informe a data em que foi recebido (AAAA-MM-DD).')
        expect(r({ vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR', data: '2026-02-30' })).toBe('Informe a data em que foi comprado (AAAA-MM-DD).')
        expect(r({ vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR', data: '2026-12-25' })).toBe('A data em que foi comprado não pode ser depois de hoje.')
        expect(r({ vendaId: V1, categoria: 'VIDRO', acao: 'REABRIR', data: '2026-12-24' })).toBe('Reabrir não leva data.')
    })
    it('as transições: comprar de aberto; corrigir a data da compra; receber depois da compra; reabrir limpa; o que não pode, recusa', () => {
        const aberto = { status: 'ABERTO' as const, compradoEm: null as string | null, recebidoEm: null as string | null }
        const acao = (a: 'COMPRAR' | 'RECEBER' | 'REABRIR', data: string | null) => ({ vendaId: V1, categoria: 'VIDRO', acao: a, data })
        expect(proximoEstado(aberto, acao('COMPRAR', '2026-12-20')).estado).toEqual({ status: 'COMPRADO', compradoEm: '2026-12-20', recebidoEm: null })
        const comprado = { status: 'COMPRADO' as const, compradoEm: '2026-12-20', recebidoEm: null as string | null }
        expect(proximoEstado(comprado, acao('COMPRAR', '2026-12-21')).estado).toEqual({ status: 'COMPRADO', compradoEm: '2026-12-21', recebidoEm: null })
        expect(proximoEstado(comprado, acao('RECEBER', '2026-12-20')).estado).toEqual({ status: 'RECEBIDO', compradoEm: '2026-12-20', recebidoEm: '2026-12-20' })
        expect(proximoEstado(comprado, acao('RECEBER', '2026-12-19')).erro).toBe('O recebimento não pode ser antes da compra.')
        expect(proximoEstado(aberto, acao('RECEBER', '2026-12-20')).erro).toBe('Registre a compra antes do recebimento.')
        const recebido = { status: 'RECEBIDO' as const, compradoEm: '2026-12-20', recebidoEm: '2026-12-22' }
        expect(proximoEstado(recebido, acao('COMPRAR', '2026-12-21')).erro).toBe('O pedido já foi recebido: reabra para mudar a compra.')
        expect(proximoEstado(recebido, acao('RECEBER', '2026-12-23')).estado).toEqual({ status: 'RECEBIDO', compradoEm: '2026-12-20', recebidoEm: '2026-12-23' })
        expect(proximoEstado(recebido, acao('REABRIR', null)).estado).toEqual(aberto)
        expect(AVISO_PEDIDOS_SEM_ESTRUTURA).toContain('20261224000002')
    })
})

describe('pedidosPorVenda — um pedido por venda, considerado inteiro', () => {
    const cel = (vendaId: string, categoria: string, status: 'ABERTO' | 'COMPRADO' | 'RECEBIDO') => ({
        chave: `${vendaId}/${categoria}`, vendaId, codigoDaVenda: `VD-${vendaId.slice(0, 2)}`, cliente: `C${vendaId.slice(0, 2)}`, entrega: '2027-01-18', diasInstalacao: null as number | null, categoria,
        inicioCotacao: { estado: 'SEM_PRAZO' as const }, limiteCompra: { estado: 'SEM_PRAZO' as const }, limiteRecebimento: { estado: 'SEM_PRAZO' as const }, status,
        compradoEm: status === 'ABERTO' ? null : '2026-12-20', recebidoEm: status === 'RECEBIDO' ? '2026-12-22' : null,
    })
    it('agrupa as células da venda na ordem recebida; completo só com TODAS recebidas; com alguma comprada, em andamento', () => {
        const p = pedidosPorVenda([
            cel(V1, 'PERFIL', 'RECEBIDO'), cel(V1, 'VIDRO', 'RECEBIDO'),
            cel(V2, 'PERFIL', 'RECEBIDO'), cel(V2, 'VIDRO', 'COMPRADO'), cel(V2, 'FERRAGENS', 'ABERTO'),
        ])
        expect(p.map((x) => [x.vendaId, x.celulas.map((c) => c.categoria), x.compradas, x.recebidas, x.total, x.situacao])).toEqual([
            [V1, ['PERFIL', 'VIDRO'], 2, 2, 2, 'COMPLETO'],
            [V2, ['PERFIL', 'VIDRO', 'FERRAGENS'], 2, 1, 3, 'EM_ANDAMENTO'],
        ])
        expect(p[0]).toMatchObject({ codigoDaVenda: 'VD-11', cliente: 'C11', entrega: '2027-01-18' })
    })
    it('nada comprado é ABERTO; comprado sem recebido é EM_ANDAMENTO; lista vazia, nenhum pedido', () => {
        expect(pedidosPorVenda([cel(V1, 'PERFIL', 'ABERTO'), cel(V1, 'VIDRO', 'ABERTO')])[0].situacao).toBe('ABERTO')
        expect(pedidosPorVenda([cel(V1, 'PERFIL', 'COMPRADO')])[0].situacao).toBe('EM_ANDAMENTO')
        expect(pedidosPorVenda([cel(V1, 'PERFIL', 'RECEBIDO')])[0].situacao).toBe('COMPLETO')
        expect(pedidosPorVenda([])).toEqual([])
    })
})

describe('a engenharia de cronograma: as bandeiras, a linha do tempo e o estado no PCP', () => {
    // a entrega em 10/02/2027, vidro: cotação 5 dias antes da compra (25) → 11/01; compra 16/01; recebimento 31/01; entrega 10/02
    const vidro = (status: 'ABERTO' | 'COMPRADO' | 'RECEBIDO', entrega = '2027-02-10', vendaId = V1, hoje = HOJE) => {
        const [p] = montarPedidos([obra(vendaId, 'Ana', entrega)], ['VIDRO'], [VIDRO], status === 'ABERTO' ? [] : [
            { vendaId, categoria: 'VIDRO', status, compradoEm: '2026-12-20', recebidoEm: status === 'RECEBIDO' ? '2026-12-22' : null },
        ], hoje)
        return p
    }
    it('as quatro bandeiras, cada uma no seu dia; a cotação e a compra efetivam com o comprado; o recebimento com o recebido; a entrega nunca', () => {
        expect(bandeirasDoPedido(vidro('ABERTO'), HOJE)).toEqual([
            { tipo: 'COTACAO', data: '2027-01-11', efetivada: false, situacao: 'FUTURO' },
            { tipo: 'COMPRA', data: '2027-01-16', efetivada: false, situacao: 'FUTURO' },
            { tipo: 'RECEBIMENTO', data: '2027-01-31', efetivada: false, situacao: 'FUTURO' },
            { tipo: 'ENTREGA', data: '2027-02-10', efetivada: false, situacao: 'FUTURO' },
        ])
        expect(bandeirasDoPedido(vidro('COMPRADO'), HOJE).map((b) => [b.tipo, b.efetivada])).toEqual([['COTACAO', true], ['COMPRA', true], ['RECEBIMENTO', false], ['ENTREGA', false]])
        expect(bandeirasDoPedido(vidro('RECEBIDO'), HOJE).map((b) => [b.tipo, b.efetivada])).toEqual([['COTACAO', true], ['COMPRA', true], ['RECEBIMENTO', true], ['ENTREGA', false]])
        // sem prazo: só a entrega
        const [sem] = montarPedidos([obra(V1, 'Ana', '2027-02-10')], ['FERRAGENS'], [], [], HOJE)
        expect(bandeirasDoPedido(sem, HOJE).map((b) => b.tipo)).toEqual(['ENTREGA'])
    })
    it('atrasada = antes de hoje e não efetivada; a efetivada no passado não é atrasada', () => {
        const aberto = bandeirasDoPedido(vidro('ABERTO', '2027-01-18'), HOJE)
        expect(aberto.filter(ehAtrasada).map((b) => b.tipo)).toEqual(['COTACAO'])
        expect(bandeirasDoPedido(vidro('COMPRADO', '2027-01-18'), HOJE).filter(ehAtrasada)).toEqual([])
    })
    // 25/12/2026: "um pouco diferente o modelo [...] o nome do cliente e o time, que é a data da entrega" — a ordem é a da ENTREGA
    it('o funil: um bloco por venda na ordem da ENTREGA (depois o cliente), as sublinhas na ordem das colunas', () => {
        const ana = montarPedidos([obra(V1, 'Ana', '2027-03-30')], ['VIDRO', 'PERFIL'], [VIDRO, PERFIL], [], HOJE)
        const bia = montarPedidos([obra(V2, 'Bia', '2027-02-10')], ['VIDRO', 'PERFIL'], [VIDRO, PERFIL], [
            { vendaId: V2, categoria: 'PERFIL', status: 'RECEBIDO', compradoEm: '2026-12-01', recebidoEm: '2026-12-10' },
        ], HOJE)
        const caio = montarPedidos([obra('33333333-3333-4333-8333-333333333333', 'Caio', '2027-02-10')], ['VIDRO'], [VIDRO], [], HOJE)
        const t = linhaDoTempo([...ana, ...caio, ...bia], HOJE)
        expect(t.map((x) => [x.venda.cliente, x.venda.entrega])).toEqual([['Bia', '2027-02-10'], ['Caio', '2027-02-10'], ['Ana', '2027-03-30']])
        expect(t[0].sublinhas.map((x) => x.pedido.categoria)).toEqual(['VIDRO', 'PERFIL'])
        expect(t[0].sublinhas[1].bandeiras.map((b) => [b.tipo, b.efetivada])).toEqual([['COMPRA', true], ['RECEBIMENTO', true], ['ENTREGA', false]])
        expect(t[0].venda.situacao).toBe('EM_ANDAMENTO')
    })
    it('os dias: de HOJE até a maior entrega das vendas ABERTAS, no mínimo +90, no máximo um ano', () => {
        const bloco = (entrega: string, recebido = false) => linhaDoTempo(montarPedidos([obra(V1, 'Ana', entrega)], ['VIDRO'], [VIDRO], recebido ? [
            { vendaId: V1, categoria: 'VIDRO', status: 'RECEBIDO', compradoEm: '2026-12-01', recebidoEm: '2026-12-02' },
        ] : [], HOJE), HOJE)
        const d = diasDaLinhaDoTempo(HOJE)
        expect(d[0]).toBe(HOJE)
        expect(d).toHaveLength(91)
        expect(d[90]).toBe('2027-03-24')
        // a entrega em 30/04 (127 dias) estica até ela; a completa (tudo recebido) não estica
        expect(diasDaLinhaDoTempo(HOJE, bloco('2027-04-30')).slice(-1)[0]).toBe('2027-04-30')
        expect(diasDaLinhaDoTempo(HOJE, bloco('2027-04-30', true))).toHaveLength(91)
        expect(diasDaLinhaDoTempo(HOJE, bloco('2027-01-10'))).toHaveLength(91)
        expect(diasDaLinhaDoTempo(HOJE, bloco('2029-01-01'))).toHaveLength(367)
    })
    it('25/12/2026: a INSTALAÇÃO vem depois da entrega e dura os dias do orçamento; sem os dias, não há período; o horizonte vai até o fim dela', () => {
        expect(periodoDaInstalacao('2027-04-12', 9)).toEqual({ inicio: '2027-04-13', fim: '2027-04-21' })
        expect(periodoDaInstalacao('2027-04-12', 1)).toEqual({ inicio: '2027-04-13', fim: '2027-04-13' })
        for (const sem of [null, 0, -3, 2.5]) expect(periodoDaInstalacao('2027-04-12', sem)).toBeNull()
        // o dado do orçamento chega na célula e no pedido inteiro (a venda)
        const p = montarPedidos([obra(V1, 'Ana', '2027-04-30', 6)], ['VIDRO'], [VIDRO], [], HOJE)
        expect(p[0].diasInstalacao).toBe(6)
        const t = linhaDoTempo(p, HOJE)
        expect(t[0].venda.diasInstalacao).toBe(6)
        // entrega 30/04 + 6 dias de instalação: as colunas vão até 06/05 (o último dia da instalação)
        expect(diasDaLinhaDoTempo(HOJE, t).slice(-1)[0]).toBe('2027-05-06')
        expect(diasDaLinhaDoTempo(HOJE, linhaDoTempo(montarPedidos([obra(V1, 'Ana', '2027-04-30')], ['VIDRO'], [VIDRO], [], HOJE), HOJE)).slice(-1)[0]).toBe('2027-04-30')
    })
    it('25/12/2026: o EIXO VERTICAL — um dia por linha de hoje até a maior entrega (mínimo +120), os dias sem entrega vazios, uma linha por obra no dia', () => {
        const t = linhaDoTempo(montarPedidos([
            obra(V1, 'Ana', '2026-12-26'), obra(V2, 'Bia', '2026-12-26'), obra('33333333-3333-4333-8333-333333333333', 'Caio', '2026-12-20'),
            obra('44444444-4444-4444-8444-444444444444', 'Duda', '2027-06-01'),
        ], ['VIDRO'], [VIDRO], [], HOJE), HOJE)
        const l = linhasDoCalendario(t, HOJE)
        const resumo = (x: typeof l[number]) => [x.dia, x.bloco?.venda.cliente ?? null, x.primeiraDoDia]
        // a obra com a entrega já passada (e material faltando) no topo; depois hoje e 25/12, sem entrega (vazios); 26/12 com duas obras
        expect(l.slice(0, 5).map(resumo)).toEqual([
            ['2026-12-20', 'Caio', true], [HOJE, null, true], ['2026-12-25', null, true], ['2026-12-26', 'Ana', true], ['2026-12-26', 'Bia', false],
        ])
        // contínuo até a maior entrega (01/06/2027 = +159), que é a última linha
        expect(l[l.length - 1].dia).toBe('2027-06-01')
        expect(l[l.length - 1].bloco?.venda.cliente).toBe('Duda')
        // 160 dias (de hoje a +159), e a segunda obra de 26/12 numa linha a mais
        expect(l.filter((x) => x.dia >= HOJE)).toHaveLength(160 + 1)
        // sem obra: o mínimo de 120 dias, todas vazias
        const vazio = linhasDoCalendario([], HOJE)
        expect(vazio).toHaveLength(121)
        expect(vazio[120].dia).toBe('2027-04-23')
        expect(vazio.every((x) => x.bloco === null && x.primeiraDoDia)).toBe(true)
        // além do teto de um ano: a obra vem no fim, só com a sua linha (sem os dias vazios entre o teto e ela)
        const longe = linhasDoCalendario(linhaDoTempo(montarPedidos([obra(V1, 'Ana', '2029-01-01')], ['VIDRO'], [VIDRO], [], HOJE), HOJE), HOJE)
        expect(longe).toHaveLength(367 + 1)
        expect(longe.slice(-2).map(resumo)).toEqual([['2027-12-25', null, true], ['2029-01-01', 'Ana', true]])
    })
    it('as ações de cada dia: cotação, compra e recebimento não efetivados; a entrega não conta; as atrasadas à parte', () => {
        const ana = montarPedidos([obra(V1, 'Ana', '2027-01-18')], ['VIDRO', 'PERFIL'], [VIDRO, PERFIL], [
            { vendaId: V1, categoria: 'PERFIL', status: 'COMPRADO', compradoEm: '2026-11-25', recebidoEm: null },
        ], HOJE)
        const { porDia, atrasadas } = acoesPorDia(linhaDoTempo(ana, HOJE))
        // vidro: cotação 19/12 (atrasada), compra 24/12, recebimento 08/01; perfil: compra efetivada, recebimento 19/12 (atrasado)
        expect(Object.fromEntries(porDia)).toEqual({ '2026-12-24': 1, '2027-01-08': 1 })
        expect(atrasadas).toBe(2)
    })
    it('o estado no PCP: verde recebido, vermelho com limite vencido, azul comprado, cinza não comprado', () => {
        expect(estadoNoPcp(vidro('RECEBIDO', '2027-01-01'), HOJE)).toBe('RECEBIDO')
        expect(estadoNoPcp(vidro('ABERTO', '2027-01-10'), HOJE)).toBe('VENCIDO')
        expect(estadoNoPcp(vidro('COMPRADO', '2027-01-01'), HOJE)).toBe('VENCIDO')
        expect(estadoNoPcp(vidro('COMPRADO'), HOJE)).toBe('COMPRADO')
        expect(estadoNoPcp(vidro('ABERTO'), HOJE)).toBe('NAO_COMPRADO')
        // o limite de compra vence só se não comprado; comprado com a compra vencida e o recebimento no prazo é azul
        expect(estadoNoPcp(vidro('COMPRADO', '2027-01-15'), HOJE)).toBe('COMPRADO')
    })
})

// 25/12/2026: "O perfil da obra fica dentro das colunas dos dias, a partir do dia em que deve iniciar a compra até a data limite em que deve
// efetivar a compra" — e "o perfil, o componente, a ferragem não têm uma única linha [...] Existe a tabela que funciona todos os dias"
describe('as barras (segmentos) de cada categoria, e as faixas da obra', () => {
    const cel = (status: 'ABERTO' | 'COMPRADO' | 'RECEBIDO', entrega: string, prazo: PrazoDaCategoria = PERFIL_COM_COTACAO, registro: { compradoEm?: string; recebidoEm?: string } = {}) => {
        const [p] = montarPedidos([obra(V1, 'Ana', entrega)], [prazo.categoria], [prazo], status === 'ABERTO' ? [] : [
            { vendaId: V1, categoria: prazo.categoria, status, compradoEm: registro.compradoEm ?? '2026-12-20', recebidoEm: status === 'RECEBIDO' ? (registro.recebidoEm ?? '2026-12-22') : null },
        ], HOJE)
        return p
    }
    const PERFIL_COM_COTACAO: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 60, diasRecebimento: 45, diasPreparo: 30, diasCotacao: 5 }
    it('o caso dele: entrega em hoje + 65, perfil com 5 dias de cotação — a negociação COMEÇA HOJE e vai 5 dias até o limite de compra, cinza', () => {
        const entrega = '2027-02-27' // 24/12 + 65
        const s = segmentosDoPedido(cel('ABERTO', entrega), HOJE)
        expect(s).toEqual([
            { fase: 'COMPRA', inicio: HOJE, fim: '2026-12-29', cor: 'NAO_COMPRADO', previsto: false, vencido: false },
            { fase: 'RECEBIMENTO_PREVISTO', inicio: '2026-12-30', fim: '2027-01-13', cor: 'NAO_COMPRADO', previsto: true, vencido: false },
        ])
        expect(diasAte('2026-12-29', HOJE)).toBe(5)
    })
    it('comprado: o recebimento da data da compra até o limite, azul; vencido sem receber, vermelho; recebido: verde até a entrega', () => {
        expect(segmentosDoPedido(cel('COMPRADO', '2027-03-30'), HOJE)).toEqual([{ fase: 'RECEBIMENTO', inicio: '2026-12-20', fim: '2027-02-13', cor: 'COMPRADO', previsto: false, vencido: false }])
        expect(segmentosDoPedido(cel('COMPRADO', '2027-01-30', PERFIL_COM_COTACAO, { compradoEm: '2026-11-01' }), HOJE)).toEqual([
            { fase: 'RECEBIMENTO', inicio: '2026-11-01', fim: '2026-12-16', cor: 'VENCIDO', previsto: false, vencido: true },
        ])
        expect(segmentosDoPedido(cel('RECEBIDO', '2027-01-30'), HOJE)).toEqual([{ fase: 'RECEBIDO', inicio: '2026-12-22', fim: '2027-01-30', cor: 'RECEBIDO', previsto: false, vencido: false }])
    })
    it('não comprado com o limite de compra vencido: vermelho; sem prazo: nenhuma barra; sem cotação, a negociação é só o dia do limite', () => {
        expect(segmentosDoPedido(cel('ABERTO', '2027-02-01'), HOJE)[0]).toMatchObject({ fase: 'COMPRA', fim: '2026-12-03', cor: 'VENCIDO', vencido: true })
        const [sem] = montarPedidos([obra(V1, 'Ana', '2027-02-01')], ['FERRAGENS'], [], [], HOJE)
        expect(segmentosDoPedido(sem, HOJE)).toEqual([])
        expect(segmentosDoPedido(cel('ABERTO', '2027-02-10', PERFIL), HOJE)[0]).toMatchObject({ fase: 'COMPRA', inicio: '2026-12-22', fim: '2026-12-22' })
    })
    it('a cor da barra e a da célula do PCP são a MESMA função, nos quatro estados', () => {
        const casos: Array<[ReturnType<typeof cel>, EstadoNoPcp]> = [
            [cel('ABERTO', '2027-03-30'), 'NAO_COMPRADO'],
            [cel('ABERTO', '2027-02-01'), 'VENCIDO'],
            [cel('COMPRADO', '2027-03-30'), 'COMPRADO'],
            [cel('RECEBIDO', '2027-03-30'), 'RECEBIDO'],
        ]
        for (const [p, esperado] of casos) {
            expect(estadoNoPcp(p, HOJE)).toBe(esperado)
            expect(segmentosDoPedido(p, HOJE)[0].cor).toBe(esperado)
            expect(corDoEstado(segmentosDoPedido(p, HOJE)[0].cor)).toBe(corDoEstado(estadoNoPcp(p, HOJE)))
        }
        expect(COR_DO_ESTADO_NO_PCP).toEqual({ RECEBIDO: '#16a34a', COMPRADO: '#2563eb', NAO_COMPRADO: '#9ca3af', VENCIDO: '#dc2626' })
    })
    it('as faixas da obra: as barras de todas as categorias numa linha, empilhadas só quando se sobrepõem; a que começou antes leva "desde"; a vencida vai para o atrasado', () => {
        const pedidos = montarPedidos([obra(V1, 'Ana', '2027-02-27')], ['PERFIL', 'VIDRO', 'FERRAGENS'], [PERFIL_COM_COTACAO, VIDRO, { categoria: 'FERRAGENS', diasCompra: 70, diasRecebimento: 66, diasPreparo: null, diasCotacao: null }], [
            { vendaId: V1, categoria: 'VIDRO', status: 'COMPRADO', compradoEm: '2026-12-10', recebidoEm: null },
        ], HOJE)
        const [t] = linhaDoTempo(pedidos, HOJE)
        const { faixas, atrasadas } = faixasDaObra(t.sublinhas, HOJE)
        // perfil: compra 24/12–29/12 e previsto 30/12–13/01 (mesma faixa); vidro comprado: recebimento 10/12 (antes de hoje) – 17/02: começa hoje, "desde 10/12"
        expect(faixas.map((f) => f.map((b) => [b.categoria, b.fase, b.inicioVisivel, b.fim]))).toEqual([
            [['PERFIL', 'COMPRA', '2026-12-24', '2026-12-29'], ['PERFIL', 'RECEBIMENTO_PREVISTO', '2026-12-30', '2027-01-13']],
            [['VIDRO', 'RECEBIMENTO', '2026-12-24', '2027-02-17']],
        ])
        expect(faixas[1][0].desde).toBe('2026-12-10')
        expect(faixas[0][0].desde).toBeNull()
        // ferragens: compra em 19/12 vencida, recebimento previsto 20/12–23/12 (já passado): só a vencida aparece, no atrasado
        expect(atrasadas.map((b) => [b.categoria, b.fase, b.fim])).toEqual([['FERRAGENS', 'COMPRA', '2026-12-19']])
        expect(barraDoDia(faixas[0], '2026-12-31')?.fase).toBe('RECEBIMENTO_PREVISTO')
        expect(barraDoDia(faixas[0], '2027-01-14')).toBeNull()
        // o filtro de fases tira barras
        expect(faixasDaObra(t.sublinhas, HOJE, (f) => f === 'COMPRA').faixas.map((f) => f.map((b) => b.fase))).toEqual([['COMPRA']])
    })
    it('a obra entregue sai: entrega antes de hoje e tudo recebido; a entrega de hoje e a passada com material faltando ficam', () => {
        const venda = (entrega: string, recebido: boolean) => montarPedidos([obra(V1, 'Ana', entrega)], ['VIDRO'], [VIDRO], recebido ? [
            { vendaId: V1, categoria: 'VIDRO', status: 'RECEBIDO', compradoEm: '2026-11-01', recebidoEm: '2026-11-10' },
        ] : [], HOJE)
        expect(linhaDoTempo(venda('2026-12-20', true), HOJE)).toHaveLength(0)
        expect(linhaDoTempo(venda(HOJE, true), HOJE)).toHaveLength(1)
        expect(linhaDoTempo(venda('2026-12-20', false), HOJE)).toHaveLength(1)
        expect(vendaEntregue({ entrega: '2026-12-23', situacao: 'COMPLETO' }, HOJE)).toBe(true)
        expect(vendaEntregue({ entrega: '2026-12-24', situacao: 'COMPLETO' }, HOJE)).toBe(false)
    })
})
