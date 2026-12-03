/**
 * Fluxo da venda — DEMONSTRAÇÃO DE TELA (dono do produto, 03/12/2026). Nada é gravado; estas são as regras que a demonstração
 * mostra, e que a versão real terá de manter: o congelado da efetivação, o acréscimo com o mesmo desconto, a medição final que
 * muda o custo e não a venda nem a comissão, e o custo médio do estoque.
 */
import {
    orcamentosDasEsquadrias, alocarPedidos, listaDeCompra, comissaoDaEfetivacao, valorDoAcrescimo, lucroReal, custoPelaMedicao, saldoECustoMedio,
    type Movimento,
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

describe('listaDeCompra — a falta menos o já comprado (dono do produto, 03/12/2026)', () => {
    const f = (codigo: string, falta: number) => ({ codigo, referencia: null as string | null, descricao: null as string | null, unidade: 'm', falta })
    const entrada = (codigo: string, q: number, em: string): Movimento => ({ id: em, chave: codigo, codigoSistema: codigo, cor: null, descricao: '', codigoFornecedor: codigo, tipo: 'ENTRADA', documento: '', em, quantidade: q, custoUnitario: 1 })
    it('soma a falta dos pedidos por código', () => {
        expect(listaDeCompra([f('X', 2), f('X', 3), f('Y', 1)], [], [])).toEqual([
            { codigo: 'X', referencia: null, descricao: null, unidade: 'm', falta: 5, emTransito: 0, aComprar: 5 },
            { codigo: 'Y', referencia: null, descricao: null, unidade: 'm', falta: 1, emTransito: 0, aComprar: 1 },
        ])
    })
    it('o comprado e não chegado sai do a comprar; um pedido novo mostra só o saldo', () => {
        const compras = [{ id: 'c', codigo: 'X', quantidade: 5, em: '2026-12-02' }]
        expect(listaDeCompra([f('X', 8)], compras, [])[0]).toMatchObject({ falta: 8, emTransito: 5, aComprar: 3 })
    })
    it('a nota que chega depois da compra baixa o em trânsito; a de antes, não', () => {
        const compras = [{ id: 'c', codigo: 'X', quantidade: 5, em: '2026-12-02' }]
        const r = listaDeCompra([f('X', 6)], compras, [entrada('X', 4, '2026-12-01'), entrada('X', 3, '2026-12-03')])
        expect(r[0]).toMatchObject({ emTransito: 2, aComprar: 4 })
    })
    it('o que chegou todo some da lista', () => {
        const compras = [{ id: 'c', codigo: 'X', quantidade: 5, em: '2026-12-02' }]
        expect(listaDeCompra([f('X', 0)], compras, [entrada('X', 5, '2026-12-03')])).toEqual([])
    })
})
