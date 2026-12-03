/**
 * Fluxo da venda — DEMONSTRAÇÃO DE TELA (dono do produto, 03/12/2026). Nada é gravado; estas são as regras que a demonstração
 * mostra, e que a versão real terá de manter: o congelado da efetivação, o acréscimo com o mesmo desconto, a medição final que
 * muda o custo e não a venda nem a comissão, e o custo médio do estoque.
 */
import {
    orcamentosDasEsquadrias, alocarPedidos, listaDeCompra, recebimentoDasCompras, etapaDoPedido, saldoAComprar, comissaoDaEfetivacao, valorDoAcrescimo, lucroReal, custoPelaMedicao, saldoECustoMedio,
    type Movimento, type Compra,
} from '@/page-parts/fluxo-da-venda/demonstracao.component'
import type { EsquadriaOrcada } from '@/lib/atendimentos-ia/estoque-da-conta'

const esq = (id: string, orc: string, venda: number | null, l = 1000, a = 1000, q = 1): EsquadriaOrcada => ({
    id, orcamentoId: orc, orcamentoNumero: `${orc}-PVC`, orcamentoNome: `Cliente ${orc}`, orcadoEm: '2026-12-01T12:00:00Z', familia: 'PVC',
    tipologia: 'DP-02', larguraMm: l, alturaMm: a, quantidade: q, cor: 'BRANCO', vidro: null, valorVenda: venda, lucroPct: 10, comissaoPct: 5, confirmada: false,
})

describe('orcamentosDasEsquadrias', () => {
    it('agrupa por orçamento e soma a venda', () => {
        const r = orcamentosDasEsquadrias([esq('a', 'o1', 100), esq('b', 'o1', 50.5), esq('c', 'o2', 10)])
        expect(r.map((o) => [o.id, o.valorVenda, o.esquadrias.length])).toEqual([['o1', 150.5, 2], ['o2', 10, 1]])
        expect(r[0].comissaoPct).toBe(5)
    })
    it('uma esquadria sem preço deixa a venda do orçamento nula (ausente não é zero)', () => {
        expect(orcamentosDasEsquadrias([esq('a', 'o1', 100), esq('b', 'o1', null)])[0].valorVenda).toBeNull()
    })
})

describe('o congelado da efetivação', () => {
    it('a comissão é sobre a venda com desconto', () => {
        expect(comissaoDaEfetivacao(900, 5)).toBe(45)
        expect(comissaoDaEfetivacao(900, null)).toBeNull()
    })
    it('o acréscimo leva o mesmo desconto', () => {
        expect(valorDoAcrescimo(1000, 10)).toBe(900)
    })
})

describe('medição final e lucro real', () => {
    const pedido: Parameters<typeof lucroReal>[0] = { valorVenda: 900, acrescimos: [], comissaoValor: 45, custoPrevisto: 600, medicaoFinal: null }
    it('lucro = venda congelada − custo − comissão congelada', () => {
        expect(lucroReal(pedido)).toBe(255)
    })
    it('a medição muda o custo; a venda e a comissão não mudam', () => {
        expect(lucroReal({ ...pedido, medicaoFinal: { em: '', medidas: [], custoReal: 660 } })).toBe(195)
    })
    it('o acréscimo entra na venda', () => {
        expect(lucroReal({ ...pedido, acrescimos: [{ id: 'x', descricao: '', valorCheio: 100, valorComDesconto: 90, em: '' }] })).toBe(345)
    })
    it('sem custo, o lucro é nulo', () => {
        expect(lucroReal({ ...pedido, custoPrevisto: null })).toBeNull()
    })
    it('custo pela medição: escala pela área medida', () => {
        const orc = [esq('a', 'o1', 100, 1000, 1000, 1)]
        expect(custoPelaMedicao(600, orc, [{ esquadriaId: 'a', larguraMm: 1100, alturaMm: null }])).toBe(660)
        expect(custoPelaMedicao(600, orc, [])).toBe(600)
        expect(custoPelaMedicao(null, orc, [])).toBeNull()
    })
})

describe('saldoECustoMedio', () => {
    const m = (em: string, tipo: 'ENTRADA' | 'BAIXA', q: number, c: number | null): Movimento => ({
        id: em, chave: 'k', codigoSistema: '25-001', cor: 'BRANCO', descricao: '', codigoFornecedor: '25-001 BRANCO', tipo, documento: '', em, quantidade: q, custoUnitario: c,
    })
    it('custo médio ponderado nas entradas; a baixa não muda o custo', () => {
        expect(saldoECustoMedio([m('2026-12-01', 'ENTRADA', 10, 100), m('2026-12-02', 'ENTRADA', 10, 120), m('2026-12-03', 'BAIXA', -5, null)]))
            .toEqual({ saldo: 15, custoMedio: 110 })
    })
    it('a ordem é a da data, não a da lista', () => {
        expect(saldoECustoMedio([m('2026-12-02', 'ENTRADA', 10, 120), m('2026-12-01', 'ENTRADA', 30, 100)]).custoMedio).toBe(105)
    })
    it('sem entrada com custo, o custo médio é nulo', () => {
        expect(saldoECustoMedio([m('2026-12-01', 'BAIXA', -1, null)])).toEqual({ saldo: -1, custoMedio: null })
    })
})

describe('alocarPedidos — a provisão (dono do produto, 03/12/2026)', () => {
    const nec = (q: number) => [{ codigo: 'X', referencia: '25-001', descricao: 'folha', unidade: 'm', quantidade: q }]
    const saldo = new Map([['X', 10]])
    it('o primeiro alocado reserva; o seguinte vê o que sobrou e o que falta', () => {
        const r = alocarPedidos([
            { id: 'p1', alocadoEm: '2026-12-01', baixadoEm: null, necessidade: nec(6) },
            { id: 'p2', alocadoEm: '2026-12-02', baixadoEm: null, necessidade: nec(6) },
        ], saldo)
        expect(r.get('p1')?.[0]).toMatchObject({ emEstoque: 10, alocadoAntes: 0, alocado: 6, falta: 0 })
        expect(r.get('p2')?.[0]).toMatchObject({ alocadoAntes: 6, alocado: 4, falta: 2 })
    })
    it('a ordem é a da alocação, não a da lista', () => {
        const r = alocarPedidos([
            { id: 'p2', alocadoEm: '2026-12-02', baixadoEm: null, necessidade: nec(6) },
            { id: 'p1', alocadoEm: '2026-12-01', baixadoEm: null, necessidade: nec(6) },
        ], saldo)
        expect(r.get('p1')?.[0].falta).toBe(0)
        expect(r.get('p2')?.[0].falta).toBe(2)
    })
    it('o pedido não alocado vê a projeção depois de todos os alocados, e não reserva nada', () => {
        const r = alocarPedidos([
            { id: 'livre', alocadoEm: null, baixadoEm: null, necessidade: nec(5) },
            { id: 'p1', alocadoEm: '2026-12-01', baixadoEm: null, necessidade: nec(8) },
            { id: 'p2', alocadoEm: '2026-12-02', baixadoEm: null, necessidade: nec(1) },
        ], saldo)
        expect(r.get('p2')?.[0]).toMatchObject({ alocadoAntes: 8, alocado: 1, falta: 0 })
        expect(r.get('livre')?.[0]).toMatchObject({ alocadoAntes: 9, alocado: 1, falta: 4 })
    })
    it('o pedido baixado já saiu do saldo: não reserva de novo', () => {
        const r = alocarPedidos([
            { id: 'b', alocadoEm: '2026-12-01', baixadoEm: '2026-12-02', necessidade: nec(6) },
            { id: 'p', alocadoEm: '2026-12-03', baixadoEm: null, necessidade: nec(6) },
        ], new Map([['X', 4]]))
        expect(r.has('b')).toBe(false)
        expect(r.get('p')?.[0]).toMatchObject({ alocadoAntes: 0, alocado: 4, falta: 2 })
    })
    it('sem saldo do código, falta tudo; saldo negativo não aloca', () => {
        expect(alocarPedidos([{ id: 'p', alocadoEm: '2026-12-01', baixadoEm: null, necessidade: nec(3) }], new Map())?.get('p')?.[0].falta).toBe(3)
        expect(alocarPedidos([{ id: 'p', alocadoEm: '2026-12-01', baixadoEm: null, necessidade: nec(3) }], new Map([['X', -2]]))?.get('p')?.[0].alocado).toBe(0)
    })
})

describe('compras: recebimento, saldo a comprar e etapa do pedido (dono do produto, 03/12/2026)', () => {
    const f = (codigo: string, falta: number) => ({ codigo, referencia: null as string | null, descricao: null as string | null, unidade: 'm', falta })
    const entrada = (codigo: string, q: number, em: string): Movimento => ({ id: em + codigo, chave: codigo, codigoSistema: codigo, cor: null, descricao: '', codigoFornecedor: codigo, tipo: 'ENTRADA', documento: '', em, quantidade: q, custoUnitario: 1 })
    const compra = (id: string, em: string, itens: Array<[string, number]>, pedidoIds: string[] = []): Compra => ({ id, em, pedidoIds, itens: itens.map(([codigo, quantidade]) => ({ codigo, referencia: null as string | null, descricao: null as string | null, unidade: 'm', quantidade })) })

    it('a nota abate a compra em aberto mais antiga do mesmo código, e só as feitas até a data da nota', () => {
        const r = recebimentoDasCompras([compra('c2', '2026-12-02', [['X', 5]]), compra('c1', '2026-12-01', [['X', 3], ['Y', 2]])], [entrada('X', 6, '2026-12-03')])
        expect(r.get('c1')?.get('X')).toBe(3)
        expect(r.get('c2')?.get('X')).toBe(3)
        expect(r.get('c1')?.get('Y')).toBeUndefined()
    })
    it('a nota de antes da compra não a abate', () => {
        expect(recebimentoDasCompras([compra('c', '2026-12-02', [['X', 5]])], [entrada('X', 5, '2026-12-01')]).get('c')?.get('X')).toBeUndefined()
    })
    it('soma a falta dos pedidos por código', () => {
        expect(listaDeCompra([f('X', 2), f('X', 3), f('Y', 1)], [], []).map((l) => [l.codigo, l.falta, l.aComprar])).toEqual([['X', 5, 5], ['Y', 1, 1]])
    })
    it('o comprado em aberto sai do a comprar; um pedido novo mostra só o saldo', () => {
        expect(listaDeCompra([f('X', 8)], [compra('c', '2026-12-02', [['X', 5]])], [])[0]).toMatchObject({ falta: 8, emTransito: 5, aComprar: 3 })
    })
    it('a compra avulsa (sem pedido) também conta como em aberto', () => {
        expect(listaDeCompra([f('X', 2)], [compra('c', '2026-12-02', [['X', 10]])], [])[0]).toMatchObject({ emTransito: 10, aComprar: 0 })
    })
    it('o que chegou baixa o em aberto', () => {
        expect(listaDeCompra([f('X', 6)], [compra('c', '2026-12-02', [['X', 5]])], [entrada('X', 3, '2026-12-03')])[0]).toMatchObject({ emTransito: 2, aComprar: 4 })
    })
    it('sem falta, a linha sai da lista', () => {
        expect(listaDeCompra([f('X', 0)], [compra('c', '2026-12-02', [['X', 5]])], [])).toEqual([])
    })
    const lin = (falta: number) => [{ codigo: 'X', referencia: null as string | null, descricao: null as string | null, unidade: 'm', quantidade: 5, emEstoque: 0, alocadoAntes: 0, alocado: 5 - falta, falta }]
    it('as etapas: a capturar → capturado → comprado → recebido → concluído', () => {
        expect(etapaDoPedido({ alocadoEm: null, baixadoEm: null }, lin(5), 5)).toBe('A_CAPTURAR')
        expect(etapaDoPedido({ alocadoEm: 'x', baixadoEm: null }, lin(5), 5)).toBe('CAPTURADO')
        expect(etapaDoPedido({ alocadoEm: 'x', baixadoEm: null }, lin(5), 0)).toBe('COMPRADO')
        expect(etapaDoPedido({ alocadoEm: 'x', baixadoEm: null }, lin(0), 0)).toBe('RECEBIDO')
        expect(etapaDoPedido({ alocadoEm: 'x', baixadoEm: 'y' }, lin(0), 0)).toBe('CONCLUIDO')
    })
})

describe('saldoAComprar — filtros por categoria, fornecedor e período (dono do produto, 03/12/2026)', () => {
    const linha = (codigo: string, falta: number, categoria: string) => ({ codigo, referencia: null as string | null, descricao: null as string | null, unidade: 'm', quantidade: falta, emEstoque: 0, alocadoAntes: 0, alocado: 0, falta, categoria })
    const pedidos = [
        { id: 'p1', alocadoEm: '2026-12-01T10:00:00Z', baixadoEm: null as string | null },
        { id: 'p2', alocadoEm: '2026-12-03T10:00:00Z', baixadoEm: null as string | null },
        { id: 'p3', alocadoEm: null as string | null, baixadoEm: null as string | null },
    ]
    const alocacao = new Map([
        ['p1', [linha('X', 2, 'Perfil'), linha('Y', 1, 'Ferragens')]],
        ['p2', [linha('X', 3, 'Perfil')]],
        ['p3', [linha('Z', 9, 'Vidro')]],
    ])
    const forn = (c: string) => (c === 'Y' ? 'Celsus' : 'Wolf')
    it('sem filtro: só os capturados, somados, com o mais antigo primeiro', () => {
        const r = saldoAComprar(pedidos, alocacao, [], [], forn, {})
        expect(r.map((l) => [l.codigo, l.aComprar, l.pedidos, l.desde?.slice(0, 10)])).toEqual([['X', 5, ['p1', 'p2'], '2026-12-01'], ['Y', 1, ['p1'], '2026-12-01']])
    })
    it('por categoria e por fornecedor', () => {
        expect(saldoAComprar(pedidos, alocacao, [], [], forn, { categoria: 'Ferragens' }).map((l) => l.codigo)).toEqual(['Y'])
        expect(saldoAComprar(pedidos, alocacao, [], [], forn, { fornecedor: 'Wolf' }).map((l) => l.codigo)).toEqual(['X'])
    })
    it('por período da captura: o pedido de fora não entra na soma', () => {
        const r = saldoAComprar(pedidos, alocacao, [], [], forn, { de: '2026-12-02', ate: '2026-12-31' })
        expect(r.map((l) => [l.codigo, l.aComprar, l.pedidos])).toEqual([['X', 3, ['p2']]])
    })
})
