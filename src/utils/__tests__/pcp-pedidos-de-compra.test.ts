/**
 * OS PEDIDOS DE COMPRA (dono do produto, 24/12/2026): um por obra × categoria, nascido da venda efetivada, com a data limite de compra e de
 * recebimento do PCP; a grade com as LINHAS = cliente + material e as COLUNAS = dias, em dois modos ("data limite de compra" e "data limite de
 * recebimento") — "o material não chegou, então eu tenho que ir atrás desse material". Ver `src/utils/pcp/pedidos-de-compra.ts`.
 */
import { type ItemAdicional, type ObraDoPcp, type PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'
import {
    AVISO_PEDIDOS_SEM_ESTRUTURA, ORDEM_DOS_ESTADOS, estiloDoEstado, destaqueDoPedido, limiteNoModo, COR_DO_ESTADO_NO_PCP, agendaDoComprador, corDoEstado, marcosDaObra, tarefasDoPedido, vendaEntregue, vendasEmAberto, estadoNoPcp, montarPedidos, pedidosPorVenda, proximoEstado, validarAcao, CATEGORIA_ADICIONAL, RECUSA_DO_ADICIONAL_SEM_ITEM, marcosDoAdicional,
    type EstadoNoPcp, type PedidoDeCompra, type RegistroDoPedido,
} from '@/utils/pcp/pedidos-de-compra'

const HOJE = '2026-12-24'
const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'
const VIDRO: PrazoDaCategoria = { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }
const PERFIL: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null, diasCotacao: null }
const obra = (vendaId: string, cliente: string, entrega: string, diasInstalacao: number | null = null, categoriasComMaterial: string[] | null = null, fimProducaoManual: string | null = null, portasSemTipo: string[] = []): ObraDoPcp => ({ vendaId, codigoDaVenda: `VD-${cliente}`, cliente, entrega, diasInstalacao, itens: [], categoriasComMaterial, portasSemTipo, fimProducaoManual, adicional: null })

describe('montarPedidos — um por obra × categoria, com as datas do PCP', () => {
    it('cada obra × cada coluna, pelo fim da produção e pelo cliente; os limites = fim da produção − dias corridos (sem instalação: o padrão de 5 dias úteis); sem registro é ABERTO', () => {
        const p = montarPedidos([obra(V2, 'Zeca', '2027-02-10'), obra(V1, 'Ana', '2027-01-18')], ['PERFIL', 'VIDRO', 'FERRAGENS'], [VIDRO, PERFIL], [], HOJE)
        expect(p.map((x) => x.chave)).toEqual([`${V1}/PERFIL`, `${V1}/VIDRO`, `${V1}/FERRAGENS`, `${V2}/PERFIL`, `${V2}/VIDRO`, `${V2}/FERRAGENS`])
        expect(p[1]).toEqual({
            chave: `${V1}/VIDRO`, vendaId: V1, codigoDaVenda: 'VD-Ana', cliente: 'Ana', entrega: '2027-01-18', diasInstalacao: null,
            // a obra (seg 18/01) sem dias de instalação: o padrão de 5 dias úteis (12 a 18/01, sem o fim de semana); a produção finaliza seg 11/01
            inicioInstalacao: '2027-01-12', diasDaInstalacao: ['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-18'], diasDeInstalacao: 5, instalacaoPadrao: true,
            fimProducao: '2027-01-11', fimProducaoCalculado: '2027-01-11', fimProducaoManual: false, categoria: 'VIDRO', seAplica: true, recusa: null, descricao: null,
            inicioCotacao: { estado: 'DATA', data: '2026-12-12', situacao: 'VENCIDO' },
            limiteCompra: { estado: 'DATA', data: '2026-12-17', situacao: 'VENCIDO' },
            limiteRecebimento: { estado: 'DATA', data: '2027-01-01', situacao: 'FUTURO' },
            status: 'ABERTO', compradoEm: null, recebidoEm: null,
        })
        expect(p[2].limiteCompra).toEqual({ estado: 'SEM_PRAZO' })
        // Zeca (qua 10/02): a produção finaliza qua 03/02; o perfil compra 50 dias corridos antes = 15/12
        expect(p[3].limiteCompra).toEqual({ estado: 'DATA', data: '2026-12-15', situacao: 'VENCIDO' })
        // com 5 dias úteis de instalação informados, a obra de qui 15/04 instala de 09/04 a 15/04 e a produção finaliza qui 08/04: o vidro compra em 14/03
        const [comInstalacao] = montarPedidos([obra(V1, 'Ana', '2027-04-15', 5)], ['VIDRO'], [VIDRO], [], HOJE)
        expect([comInstalacao.inicioInstalacao, comInstalacao.fimProducao, comInstalacao.instalacaoPadrao, comInstalacao.limiteCompra]).toEqual(['2027-04-09', '2027-04-08', false, { estado: 'DATA', data: '2027-03-14', situacao: 'FUTURO' }])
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

// 26/12/2026 (dono do produto): "a data de entrega da produção [...] pode ser alterada manualmente" — e "ordene as linhas pelo fim da produção"
describe('o fim da produção MANUAL no montador: os limites contam dele, e as obras se ordenam por ele', () => {
    it('a obra com o fim manual: fimProducao é o manual, o calculado fica ao lado, e os limites do vidro contam do manual', () => {
        const [calc] = montarPedidos([obra(V1, 'Ana', '2027-04-15', 5)], ['VIDRO'], [VIDRO], [], HOJE)
        const [man] = montarPedidos([obra(V1, 'Ana', '2027-04-15', 5, null, '2027-04-01')], ['VIDRO'], [VIDRO], [], HOJE)
        expect([calc.fimProducao, calc.fimProducaoCalculado, calc.fimProducaoManual]).toEqual(['2027-04-08', '2027-04-08', false])
        expect([man.fimProducao, man.fimProducaoCalculado, man.fimProducaoManual]).toEqual(['2027-04-01', '2027-04-08', true])
        // 25 dias antes de 01/04 = 07/03 (a calculada daria 14/03); cotação 5 dias antes da compra; recebimento 10 antes
        expect([man.limiteCompra, man.inicioCotacao, man.limiteRecebimento].map((m) => (m.estado === 'DATA' ? m.data : null))).toEqual(['2027-03-07', '2027-03-02', '2027-03-22'])
        // a instalação é da entrega: não muda com o fim manual
        expect(man.inicioInstalacao).toBe('2027-04-09')
    })
    it('as obras se ordenam pelo FIM DA PRODUÇÃO, não pela entrega: a de entrega mais tarde com o fim manual mais cedo vem antes', () => {
        const p = montarPedidos([
            obra(V1, 'Ana', '2027-02-10'), // fim calculado 03/02 (o padrão de 5 dias úteis)
            obra(V2, 'Zeca', '2027-03-10', null, null, '2027-02-01'), // entrega depois, fim manual antes
        ], ['VIDRO'], [VIDRO], [], HOJE)
        expect(p.map((x) => [x.cliente, x.fimProducao])).toEqual([['Zeca', '2027-02-01'], ['Ana', '2027-02-03']])
        expect(pedidosPorVenda(p).map((v) => [v.cliente, v.fimProducao, v.fimProducaoCalculado, v.fimProducaoManual])).toEqual([
            ['Zeca', '2027-02-01', '2027-03-03', true], ['Ana', '2027-02-03', '2027-02-03', false],
        ])
    })
    it('o mesmo fim: desempata pela entrega e depois pelo cliente', () => {
        const p = montarPedidos([
            obra(V1, 'Bia', '2027-02-20', null, null, '2027-02-03'), obra(V2, 'Ana', '2027-02-10'),
        ], ['VIDRO'], [VIDRO], [], HOJE)
        expect(p.map((x) => x.cliente)).toEqual(['Ana', 'Bia'])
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

// 26/12/2026: a categoria que a obra não usa (lista de materiais conhecida, sem material dela) é "—": fora da conta e sem tarefa
describe('a categoria que não se aplica à obra', () => {
    it('com a lista de materiais conhecida, a categoria fora dela não se aplica; sem a lista (nulo), todas se aplicam; a já registrada continua', () => {
        const [perfil, vidro, ferragens] = montarPedidos([obra(V1, 'Ana', '2027-02-10', null, ['PERFIL'])], ['PERFIL', 'VIDRO', 'FERRAGENS'], [VIDRO, PERFIL], [
            { vendaId: V1, categoria: 'FERRAGENS', status: 'COMPRADO', compradoEm: '2026-12-20', recebidoEm: null },
        ], HOJE)
        expect([perfil.seAplica, vidro.seAplica, ferragens.seAplica]).toEqual([true, false, true])
        expect(montarPedidos([obra(V1, 'Ana', '2027-02-10')], ['PERFIL', 'VIDRO'], [VIDRO], [], HOJE).map((c) => c.seAplica)).toEqual([true, true])
        // fora da conta do pedido: 2 de 2 (o vidro não entra); e sem tarefa na agenda
        const [v] = pedidosPorVenda([perfil, vidro, ferragens])
        expect([v.total, v.compradas, v.recebidas]).toEqual([2, 1, 0])
        expect(tarefasDoPedido(vidro, HOJE)).toEqual([])
        expect(tarefasDoPedido(perfil, HOJE).length).toBeGreaterThan(0)
        // tudo o que se aplica recebido = completo, mesmo com a categoria "—" sem nada
        const recebidos = montarPedidos([obra(V1, 'Ana', '2027-02-10', null, ['PERFIL'])], ['PERFIL', 'VIDRO'], [VIDRO, PERFIL], [
            { vendaId: V1, categoria: 'PERFIL', status: 'RECEBIDO', compradoEm: '2026-12-01', recebidoEm: '2026-12-10' },
        ], HOJE)
        expect(pedidosPorVenda(recebidos)[0].situacao).toBe('COMPLETO')
    })
})

describe('pedidosPorVenda — um pedido por venda, considerado inteiro', () => {
    const cel = (vendaId: string, categoria: string, status: 'ABERTO' | 'COMPRADO' | 'RECEBIDO') => ({
        chave: `${vendaId}/${categoria}`, vendaId, codigoDaVenda: `VD-${vendaId.slice(0, 2)}`, cliente: `C${vendaId.slice(0, 2)}`, entrega: '2027-01-18', diasInstalacao: null as number | null, inicioInstalacao: '2027-01-12', diasDaInstalacao: ['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-18'], diasDeInstalacao: 5, instalacaoPadrao: true, fimProducao: '2027-01-11', fimProducaoCalculado: '2027-01-11', fimProducaoManual: false, categoria, seAplica: true, recusa: null as string | null, descricao: null as string | null,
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


describe('o estado no PCP (a régua das duas telas)', () => {
    // a obra em qua 10/02/2027 sem dias de instalação: o padrão de 5 dias úteis, a produção finaliza qua 03/02; vidro: cotação 04/01, compra 09/01, recebimento 24/01
    const vidro = (status: 'ABERTO' | 'COMPRADO' | 'RECEBIDO', entrega = '2027-02-10', vendaId = V1, hoje = HOJE) => {
        const [p] = montarPedidos([obra(vendaId, 'Ana', entrega)], ['VIDRO'], [VIDRO], status === 'ABERTO' ? [] : [
            { vendaId, categoria: 'VIDRO', status, compradoEm: '2026-12-20', recebidoEm: status === 'RECEBIDO' ? '2026-12-22' : null },
        ], hoje)
        return p
    }
    it('verde recebido, vermelho com limite vencido, azul comprado, cinza não comprado', () => {
        expect(estadoNoPcp(vidro('RECEBIDO', '2027-01-01'), HOJE)).toBe('RECEBIDO')
        expect(estadoNoPcp(vidro('ABERTO', '2027-01-10'), HOJE)).toBe('VENCIDO')
        expect(estadoNoPcp(vidro('COMPRADO', '2027-01-01'), HOJE)).toBe('VENCIDO')
        expect(estadoNoPcp(vidro('COMPRADO'), HOJE)).toBe('COMPRADO')
        // não comprado: antes do início da cotação (04/01), AGUARDANDO; da cotação ao limite de compra, ÉPOCA DE COMPRAR (a obra de ter 26/01
        // finaliza a produção ter 19/01: cotação 20/12, compra 25/12)
        expect(estadoNoPcp(vidro('ABERTO'), HOJE)).toBe('AGUARDANDO')
        expect(estadoNoPcp(vidro('ABERTO', '2027-01-26'), HOJE)).toBe('EPOCA_DE_COMPRAR')
        expect(estadoNoPcp(vidro('ABERTO', '2027-01-26'), '2026-12-19')).toBe('AGUARDANDO')
        expect(estadoNoPcp(vidro('ABERTO', '2027-01-26'), '2026-12-20')).toBe('EPOCA_DE_COMPRAR')
        // sem dias de cotação, a época é o próprio dia do limite de compra; sem prazo nenhum, aguarda
        const [perfil] = montarPedidos([obra(V1, 'Ana', '2027-02-10')], ['PERFIL'], [PERFIL], [], HOJE)
        expect([estadoNoPcp(perfil, '2026-12-14'), estadoNoPcp(perfil, '2026-12-15')]).toEqual(['AGUARDANDO', 'EPOCA_DE_COMPRAR'])
        const [sem] = montarPedidos([obra(V1, 'Ana', '2027-02-10')], ['FERRAGENS'], [], [], HOJE)
        expect(estadoNoPcp(sem, HOJE)).toBe('AGUARDANDO')
        // o limite de compra vence só se não comprado; comprado com a compra vencida e o recebimento no prazo é azul
        expect(estadoNoPcp(vidro('COMPRADO', '2027-01-15'), HOJE)).toBe('COMPRADO')
        expect(COR_DO_ESTADO_NO_PCP).toEqual({ RECEBIDO: '#16a34a', COMPRADO: '#2563eb', EPOCA_DE_COMPRAR: '#eab308', VENCIDO: '#dc2626', AGUARDANDO: 'transparent' })
        // 26/12/2026: o aguardando é transparente, com a borda fina na MESMA cor do texto; os cheios têm a borda transparente (o mesmo tamanho)
        expect(estiloDoEstado('AGUARDANDO')).toEqual({ background: 'transparent', color: 'var(--color-text-secondary)', border: '1px solid var(--color-text-secondary)' })
        expect(estiloDoEstado('EPOCA_DE_COMPRAR')).toEqual({ background: '#eab308', color: '#111827', border: '1px solid transparent' })
        expect(estiloDoEstado('VENCIDO')).toEqual({ background: '#dc2626', color: '#ffffff', border: '1px solid transparent' })
        expect(ORDEM_DOS_ESTADOS).toEqual(['AGUARDANDO', 'EPOCA_DE_COMPRAR', 'COMPRADO', 'RECEBIDO', 'VENCIDO'])
    })
})

// 25/12/2026: "15/04 eu entrego o cliente Joãozinho. Em 15/02 vai estar mencionado que deve ser feito o orçamento daquele material. Mas o
// nome do Joãozinho só aparece em 15/04" — e a instalação de 5 dias (10 a 14/04), a produção fechando em 09/04, de onde os prazos contam
describe('as tarefas do comprador: orçar, comprar e receber, cada uma no seu dia', () => {
    const PERFIL_EX: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 48, diasRecebimento: 35, diasPreparo: 20, diasCotacao: 5 }
    const cel = (entrega: string, dias: number | null, status: 'ABERTO' | 'COMPRADO' | 'RECEBIDO' = 'ABERTO', prazo: PrazoDaCategoria = PERFIL_EX) => {
        const [p] = montarPedidos([obra(V1, 'Joãozinho', entrega, dias)], [prazo.categoria], [prazo], status === 'ABERTO' ? [] : [
            { vendaId: V1, categoria: prazo.categoria, status, compradoEm: '2026-12-20', recebidoEm: status === 'RECEBIDO' ? '2026-12-22' : null },
        ], HOJE)
        return p
    }
    const resumo = (p: PedidoDeCompra) => tarefasDoPedido(p, HOJE).map((t) => [t.tipo, t.dia, t.ate, t.desde, t.venceu, t.cor])
    it('o caso dele: a obra finaliza qui 15/04, 5 dias úteis de instalação (09 a 15/04) → produção qui 08/04; orçar de 14/02 até 19/02, comprar 19/02, receber 04/03 — aguardando prazo', () => {
        const p = cel('2027-04-15', 5)
        expect([p.inicioInstalacao, p.fimProducao]).toEqual(['2027-04-09', '2027-04-08'])
        expect(resumo(p)).toEqual([
            ['ORCAR', '2027-02-14', '2027-02-19', null, null, 'AGUARDANDO'],
            ['COMPRAR', '2027-02-19', null, null, null, 'AGUARDANDO'],
            ['RECEBER', '2027-03-04', null, null, null, 'AGUARDANDO'],
        ])
    })
    it('comprado: as tarefas que ainda vêm ficam AZUIS (a de receber aguarda); recebido: VERDES', () => {
        expect(resumo(cel('2027-04-15', 5, 'COMPRADO')).map((x) => [x[0], x[5]])).toEqual([['ORCAR', 'COMPRADO'], ['COMPRAR', 'COMPRADO'], ['RECEBER', 'COMPRADO']])
        expect(resumo(cel('2027-04-15', 5, 'RECEBIDO')).map((x) => [x[0], x[5]])).toEqual([['ORCAR', 'RECEBIDO'], ['COMPRAR', 'RECEBIDO'], ['RECEBER', 'RECEBIDO']])
    })
    it('o que venceu sem ser feito sobe para HOJE, vermelho, com "venceu"; o orçar vencido não se repete (o comprar já diz); o feito que passou some', () => {
        // obra qua 20/01 sem dias de instalação (padrão 5 úteis): produção qua 13/01; compra 26/11, recebimento 09/12 — os dois vencidos
        expect(resumo(cel('2027-01-20', null))).toEqual([
            ['COMPRAR', HOJE, null, null, '2026-11-26', 'VENCIDO'],
            ['RECEBER', HOJE, null, null, '2026-12-09', 'VENCIDO'],
        ])
        // comprado: o orçar e o comprar já feitos e passados somem; o receber vencido fica, vermelho
        expect(resumo(cel('2027-01-20', null, 'COMPRADO'))).toEqual([['RECEBER', HOJE, null, null, '2026-12-09', 'VENCIDO']])
    })
    it('o orçar começado antes de hoje, ainda aberto, cai em hoje com "desde"; sem dias de cotação, não há orçar; sem prazo, nenhuma tarefa', () => {
        // a compra em 26/12: produção sex 12/02 (obra sex 19/02 com o padrão de 5 dias úteis); a cotação desde 21/12
        expect(resumo(cel('2027-02-19', null))[0]).toEqual(['ORCAR', HOJE, '2026-12-26', '2026-12-21', null, 'EPOCA_DE_COMPRAR'])
        expect(resumo(cel('2027-04-15', 5, 'ABERTO', PERFIL)).map((x) => x[0])).toEqual(['COMPRAR', 'RECEBER'])
        const [sem] = montarPedidos([obra(V1, 'Ana', '2027-02-01')], ['FERRAGENS'], [], [], HOJE)
        expect(tarefasDoPedido(sem, HOJE)).toEqual([])
    })
    it('a cor da tarefa e a da célula do PCP são a MESMA função, nos cinco estados', () => {
        const casos: Array<[PedidoDeCompra, EstadoNoPcp]> = [
            [cel('2027-04-15', 5), 'AGUARDANDO'], [cel('2027-02-19', null), 'EPOCA_DE_COMPRAR'], [cel('2027-01-20', null), 'VENCIDO'], [cel('2027-04-15', 5, 'COMPRADO'), 'COMPRADO'], [cel('2027-04-15', 5, 'RECEBIDO'), 'RECEBIDO'],
        ]
        for (const [p, esperado] of casos) {
            const comprar = tarefasDoPedido(p, HOJE).find((t) => t.tipo === 'COMPRAR')!
            expect(estadoNoPcp(p, HOJE)).toBe(esperado)
            expect(comprar.cor).toBe(esperado)
            expect(corDoEstado(comprar.cor)).toBe(corDoEstado(estadoNoPcp(p, HOJE)))
            expect(estiloDoEstado(comprar.cor)).toEqual(estiloDoEstado(estadoNoPcp(p, HOJE)))
        }
    })
})

describe('a agenda do comprador: um dia por linha, o cliente só nos marcos da obra', () => {
    const V3 = '33333333-3333-4333-8333-333333333333'
    const V4 = '44444444-4444-4444-8444-444444444444'
    const PERFIL_EX: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 48, diasRecebimento: 35, diasPreparo: 20, diasCotacao: 5 }
    const pedidos = montarPedidos([
        obra(V1, 'Joãozinho', '2027-04-15', 5), obra(V2, 'Bia', '2027-04-15'), obra(V3, 'Caio', '2026-12-20'), obra(V4, 'Duda', '2026-12-21'),
    ], ['PERFIL'], [PERFIL_EX], [{ vendaId: V4, categoria: 'PERFIL', status: 'RECEBIDO', compradoEm: '2026-11-01', recebidoEm: '2026-11-10' }], HOJE)
    const a = agendaDoComprador(pedidos, HOJE)
    const doDia = (d: string) => a.dias.find((x) => x.dia === d)!
    it('as linhas: a entrega passada sem entregar no topo; depois hoje, contínuo até no mínimo +120 (dias vazios inclusive); a obra entregue sai', () => {
        expect(a.dias[0].dia).toBe('2026-12-20')
        expect(a.dias[0].entregas.map((v) => v.cliente)).toEqual(['Caio'])
        expect(a.dias[1].dia).toBe(HOJE)
        expect(a.dias.slice(1).map((d) => d.dia)).toHaveLength(121)
        expect(a.dias[a.dias.length - 1].dia).toBe('2027-04-23')
        expect(a.vendas.map((v) => v.cliente)).toEqual(['Caio', 'Bia', 'Joãozinho'])
        expect(a.dias.some((d) => d.entregas.some((v) => v.vendaId === V4))).toBe(false)
        expect(doDia('2026-12-25')).toEqual({ dia: '2026-12-25', entregas: [], instalacao: [], producao: [], tarefas: { ORCAR: [], COMPRAR: [], RECEBER: [] } })
    })
    it('Joãozinho: a finalização da obra em 15/04 (com a Bia, no mesmo dia); a instalação nos dias úteis 09, 12, 13, 14 e 15/04 (1/5 a 5/5, sem sábado e domingo); a produção em 08/04; a Bia, sem dias informados, no padrão de 5 — os mesmos dias', () => {
        expect(doDia('2027-04-15').entregas.map((v) => v.cliente)).toEqual(['Bia', 'Joãozinho'])
        const inst = ['2027-04-09', '2027-04-10', '2027-04-11', '2027-04-12', '2027-04-13', '2027-04-14', '2027-04-15'].map((d) => doDia(d).instalacao.map((m) => [m.venda.cliente, m.n]).sort())
        expect(inst).toEqual([
            [['Bia', 1], ['Joãozinho', 1]], [], [], [['Bia', 2], ['Joãozinho', 2]], [['Bia', 3], ['Joãozinho', 3]], [['Bia', 4], ['Joãozinho', 4]], [['Bia', 5], ['Joãozinho', 5]],
        ])
        expect(doDia('2027-04-08').producao.map((m) => m.venda.cliente).sort()).toEqual(['Bia', 'Joãozinho'])
        expect(a.vendas.map((v) => [v.cliente, v.instalacaoPadrao, v.diasDeInstalacao])).toEqual([['Caio', true, 5], ['Bia', true, 5], ['Joãozinho', false, 5]])
        // as duas entregam no mesmo dia: o código curto distingue os materiais
        expect([...a.codigos.entries()].sort()).toEqual([[V1, 'VD-Joãozinho'], [V2, 'VD-Bia']].sort())
    })
    it('as tarefas no seu dia: o orçar do Perfil do Joãozinho em 15/02; as vencidas da obra do Caio em HOJE, primeiro', () => {
        // a Bia (o padrão de 5 dias úteis) finaliza a produção no mesmo dia do Joãozinho (08/04): os dois orçam em 14/02 e compram em 19/02
        expect(doDia('2027-02-14').tarefas.ORCAR.map((t) => t.pedido.vendaId).sort()).toEqual([V1, V2].sort())
        expect(doDia('2027-02-19').tarefas.COMPRAR.map((t) => t.pedido.vendaId).sort()).toEqual([V1, V2].sort())
        // o Caio (obra dom 20/12, padrão: instalação de 14 a 18/12, produção sex 11/12): compra 24/10 e recebimento 06/11, vencidos, em HOJE
        const hoje = doDia(HOJE)
        expect(hoje.tarefas.COMPRAR.map((t) => [t.pedido.vendaId, t.venceu])).toEqual([[V3, '2026-10-24']])
        expect(hoje.tarefas.RECEBER.map((t) => [t.pedido.vendaId, t.venceu])).toEqual([[V3, '2026-11-06']])
    })
    it('em HOJE, as vencidas vêm antes do que é para hoje, a mais antiga primeiro', () => {
        // Ana (obra seg 25/01, produção seg 18/01): vidro compra HOJE (no prazo), perfil compra 29/11 (vencida); Bia (qua 10/02, produção 03/02): perfil compra 15/12 (vencida)
        const ag = agendaDoComprador(montarPedidos([obra(V1, 'Ana', '2027-01-25'), obra(V2, 'Bia', '2027-02-10')], ['VIDRO', 'PERFIL'], [VIDRO, PERFIL], [], HOJE), HOJE)
        const hoje = ag.dias.find((d) => d.dia === HOJE)!
        expect(hoje.tarefas.COMPRAR.map((t) => [t.pedido.chave, t.venceu])).toEqual([
            [`${V1}/PERFIL`, '2026-11-29'], [`${V2}/PERFIL`, '2026-12-15'], [`${V1}/VIDRO`, null],
        ])
    })
    it('a instalação começada antes de hoje mostra só os dias que faltam; a produção que passou não aparece', () => {
        const [v] = pedidosPorVenda(montarPedidos([obra(V1, 'Ana', '2026-12-26', 5)], ['PERFIL'], [PERFIL_EX], [], HOJE))
        expect(marcosDaObra(v, HOJE).map((m) => [m.tipo, m.dia, m.n])).toEqual([['INSTALACAO', '2026-12-24', 4], ['INSTALACAO', '2026-12-25', 5]])
    })
    it('a obra entregue sai: entrega antes de hoje e tudo recebido; a entrega de hoje e a passada com material faltando ficam', () => {
        const venda = (entrega: string, recebido: boolean) => montarPedidos([obra(V1, 'Ana', entrega)], ['VIDRO'], [VIDRO], recebido ? [
            { vendaId: V1, categoria: 'VIDRO', status: 'RECEBIDO', compradoEm: '2026-11-01', recebidoEm: '2026-11-10' },
        ] : [], HOJE)
        expect(vendasEmAberto(venda('2026-12-20', true), HOJE)).toHaveLength(0)
        expect(vendasEmAberto(venda(HOJE, true), HOJE)).toHaveLength(1)
        expect(vendasEmAberto(venda('2026-12-20', false), HOJE)).toHaveLength(1)
        expect(vendaEntregue({ entrega: '2026-12-23', situacao: 'COMPLETO' }, HOJE)).toBe(true)
        expect(vendaEntregue({ entrega: '2026-12-24', situacao: 'COMPLETO' }, HOJE)).toBe(false)
    })
})

// 26/12/2026 (dono do produto): "na última coluna ali é adicional, é interessante para que eu consiga escrever alguma coisa importante que eu sei
// que aquele pedido tem. E aí a gente consegue mensurar com a data. E aí ele ativa, no mesmo formato dos outros"
describe('o ITEM ADICIONAL: o item livre do pedido, com as datas informadas', () => {
    const ADIC: PrazoDaCategoria = { categoria: 'ADICIONAL', diasCompra: null, diasRecebimento: null, diasPreparo: null, diasCotacao: 3 }
    const comItem = (item: ItemAdicional | null) => ({ ...obra(V1, 'Ana', '2027-04-12'), adicional: item })
    const adicional = (item: ItemAdicional | null, registros: RegistroDoPedido[] = [], prazos: PrazoDaCategoria[] = []) =>
        montarPedidos([comItem(item)], ['VIDRO', 'ADICIONAL'], prazos, registros, HOJE).find((p) => p.categoria === 'ADICIONAL')!
    it('sem item escrito, a coluna não se aplica ("—"), mesmo com a lista de materiais desconhecida; com item, aplica-se e leva a descrição', () => {
        expect(adicional(null)).toMatchObject({ seAplica: false, descricao: null })
        const p = adicional({ descricao: 'Fechadura eletrônica', limiteCompra: '2027-01-10', limiteRecebimento: null })
        expect(p).toMatchObject({ seAplica: true, descricao: 'Fechadura eletrônica', limiteCompra: { estado: 'DATA', data: '2027-01-10', situacao: 'FUTURO' } })
        // o recebimento vazio é o dia da compra; sem dias de cotação, sem início de cotação
        expect([p.limiteRecebimento, p.inicioCotacao]).toEqual([{ estado: 'DATA', data: '2027-01-10', situacao: 'FUTURO' }, { estado: 'SEM_PRAZO' }])
        // as datas do adicional não contam do fim da produção: o mesmo item numa obra de outra data tem os mesmos limites
        const outra = montarPedidos([{ ...obra(V1, 'Ana', '2027-09-01'), adicional: { descricao: 'X', limiteCompra: '2027-01-10', limiteRecebimento: '2027-01-20' } }], ['ADICIONAL'], [], [], HOJE)[0]
        expect([outra.limiteCompra, outra.limiteRecebimento].map((m) => (m.estado === 'DATA' ? m.data : null))).toEqual(['2027-01-10', '2027-01-20'])
    })
    it('o estado pela data, como as outras categorias: aguardando, época de comprar (com a cotação da categoria), vencido; depois comprado e recebido', () => {
        const item = (limiteCompra: string): ItemAdicional => ({ descricao: 'Item', limiteCompra, limiteRecebimento: null })
        expect(estadoNoPcp(adicional(item('2027-01-10'), [], [ADIC]), HOJE)).toBe('AGUARDANDO')
        expect(estadoNoPcp(adicional(item('2026-12-26'), [], [ADIC]), HOJE)).toBe('EPOCA_DE_COMPRAR')
        expect(adicional(item('2026-12-26'), [], [ADIC]).inicioCotacao).toEqual({ estado: 'DATA', data: '2026-12-23', situacao: 'VENCIDO' })
        expect(estadoNoPcp(adicional(item('2026-12-20')), HOJE)).toBe('VENCIDO')
        const reg = (status: 'COMPRADO' | 'RECEBIDO'): RegistroDoPedido => ({ vendaId: V1, categoria: 'ADICIONAL', status, compradoEm: '2026-12-20', recebidoEm: status === 'RECEBIDO' ? '2026-12-22' : null })
        expect(estadoNoPcp(adicional(item('2027-01-10'), [reg('COMPRADO')]), HOJE)).toBe('COMPRADO')
        expect(estadoNoPcp(adicional(item('2027-01-10'), [reg('RECEBIDO')]), HOJE)).toBe('RECEBIDO')
        // e entra na conta do pedido só quando escrito
        expect(pedidosPorVenda(montarPedidos([comItem(null)], ['VIDRO', 'ADICIONAL'], [], [], HOJE))[0].total).toBe(1)
        expect(pedidosPorVenda(montarPedidos([comItem(item('2027-01-10'))], ['VIDRO', 'ADICIONAL'], [], [], HOJE))[0].total).toBe(2)
    })
    it('na agenda do PCP, o item adicional vira as tarefas de comprar e receber nas datas dele', () => {
        const p = adicional({ descricao: 'Item', limiteCompra: '2027-01-10', limiteRecebimento: '2027-01-20' })
        expect(tarefasDoPedido(p, HOJE).map((t) => [t.tipo, t.dia])).toEqual([['COMPRAR', '2027-01-10'], ['RECEBER', '2027-01-20']])
        expect(tarefasDoPedido(adicional(null), HOJE)).toEqual([])
    })
    it('marcosDoAdicional e a recusa da ação sem item', () => {
        expect(marcosDoAdicional({ descricao: 'X', limiteCompra: '2027-01-10', limiteRecebimento: null }, ADIC, HOJE)).toEqual({
            cotacao: { estado: 'DATA', data: '2027-01-07', situacao: 'FUTURO' }, compra: { estado: 'DATA', data: '2027-01-10', situacao: 'FUTURO' }, recebimento: { estado: 'DATA', data: '2027-01-10', situacao: 'FUTURO' },
        })
        expect(CATEGORIA_ADICIONAL).toBe('ADICIONAL')
        expect(RECUSA_DO_ADICIONAL_SEM_ITEM).toBe('Escreva o item adicional (o que comprar e a data limite) antes de marcar a compra.')
    })
})
