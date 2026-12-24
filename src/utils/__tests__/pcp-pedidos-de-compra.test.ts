/**
 * OS PEDIDOS DE COMPRA (dono do produto, 24/12/2026): um por obra × categoria, nascido da venda efetivada, com a data limite de compra e de
 * recebimento do PCP; a grade com as LINHAS = cliente + material e as COLUNAS = dias, em dois modos ("data limite de compra" e "data limite de
 * recebimento") — "o material não chegou, então eu tenho que ir atrás desse material". Ver `src/utils/pcp/pedidos-de-compra.ts`.
 */
import type { ObraDoPcp, PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'
import {
    AVISO_PEDIDOS_SEM_ESTRUTURA, FRASE_DO_DESTAQUE, destaqueDoPedido, diasDaGrade, limiteNoModo, montarPedidos, pedidosPorVenda, proximoEstado, validarAcao,
    type PedidoDeCompra,
} from '@/utils/pcp/pedidos-de-compra'

const HOJE = '2026-12-24'
const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'
const VIDRO: PrazoDaCategoria = { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5 }
const PERFIL: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null }
const obra = (vendaId: string, cliente: string, entrega: string): ObraDoPcp => ({ vendaId, codigoDaVenda: `VD-${cliente}`, cliente, entrega, itens: [] })

describe('montarPedidos — um por obra × categoria, com as datas do PCP', () => {
    it('cada obra × cada coluna, pela entrega e pelo cliente; os limites = entrega − dias; sem registro é ABERTO', () => {
        const p = montarPedidos([obra(V2, 'Zeca', '2027-02-10'), obra(V1, 'Ana', '2027-01-18')], ['PERFIL', 'VIDRO', 'FERRAGENS'], [VIDRO, PERFIL], [], HOJE)
        expect(p.map((x) => x.chave)).toEqual([`${V1}/PERFIL`, `${V1}/VIDRO`, `${V1}/FERRAGENS`, `${V2}/PERFIL`, `${V2}/VIDRO`, `${V2}/FERRAGENS`])
        expect(p[1]).toEqual({
            chave: `${V1}/VIDRO`, vendaId: V1, codigoDaVenda: 'VD-Ana', cliente: 'Ana', entrega: '2027-01-18', categoria: 'VIDRO',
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
        expect(FRASE_DO_DESTAQUE.VENCIDO.RECEBIMENTO).toBe('não chegou: ir atrás do material')
        expect(FRASE_DO_DESTAQUE.EFETIVADO.COMPRA).toBe('comprado')
    })
    it('o limite do modo; os dias da grade; o período fora de 0..120 é erro', () => {
        const p = base('ABERTO', '2026-12-01', '2026-12-10')
        expect(limiteNoModo(p, 'COMPRA')).toBe('2026-12-01')
        expect(limiteNoModo(p, 'RECEBIMENTO')).toBe('2026-12-10')
        expect(limiteNoModo(base('ABERTO', null, null), 'COMPRA')).toBeNull()
        expect(diasDaGrade('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
        expect(diasDaGrade('2026-12-30', '2026-12-30')).toEqual(['2026-12-30'])
        expect(() => diasDaGrade('2026-12-30', '2026-12-29')).toThrow('fora de 0 a 120')
        expect(() => diasDaGrade('2026-01-01', '2026-05-02')).toThrow('fora de 0 a 120')
        expect(diasDaGrade('2026-01-01', '2026-05-01')).toHaveLength(121)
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
        chave: `${vendaId}/${categoria}`, vendaId, codigoDaVenda: `VD-${vendaId.slice(0, 2)}`, cliente: `C${vendaId.slice(0, 2)}`, entrega: '2027-01-18', categoria,
        limiteCompra: { estado: 'SEM_PRAZO' as const }, limiteRecebimento: { estado: 'SEM_PRAZO' as const }, status,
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
