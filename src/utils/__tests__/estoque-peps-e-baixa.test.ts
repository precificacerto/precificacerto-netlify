/**
 * O ESTOQUE (dono do produto, 28/12/2026): o CUSTO POR LOTES, PEPS (os lotes mais antigos primeiro; o valor é Σ saldo do lote × custo do lote;
 * o retroativo recalcula; o estorno volta aos mesmos lotes; o saldo negativo aparece e nunca é cortado) e a BAIXA DA PRODUÇÃO (o perfil em barras
 * inteiras pelo plano; o resto na unidade; o material sem item ligado vira pendência nomeada).
 */
import { fichaDoItem, panoramaDoItem, type MovimentoGravado } from '@/utils/estoque/peps'
import { calcularBaixa, fraseDasPendencias, quantidadeNaUnidade, type MaterialDaObra } from '@/utils/estoque/baixa-da-producao'

let seq = 0
const entrada = (data: string, q: number, custo: number, id = `e${++seq}`): MovimentoGravado =>
    ({ id, itemId: 'I', data, tipo: 'ENTRADA', quantidade: q, lote: { id: `L-${id}`, custoUnitario: custo, rotulo: `lote ${id}` }, estornoDe: null, criadoEm: `2026-12-28T00:00:${String(seq).padStart(2, '0')}Z` })
const saida = (data: string, q: number, id = `s${++seq}`): MovimentoGravado =>
    ({ id, itemId: 'I', data, tipo: 'BAIXA', quantidade: q, lote: null, estornoDe: null, criadoEm: `2026-12-28T00:00:${String(seq).padStart(2, '0')}Z` })
const estorno = (data: string, de: MovimentoGravado, id = `x${++seq}`): MovimentoGravado =>
    ({ id, itemId: 'I', data, tipo: 'ESTORNO', quantidade: de.quantidade, lote: null, estornoDe: de.id, criadoEm: `2026-12-28T00:00:${String(seq).padStart(2, '0')}Z` })

describe('PEPS: os lotes mais antigos primeiro', () => {
    it('10 a R$ 100 e 10 a R$ 110, saída de 12 = R$ 1.220; sobram 8 (do segundo lote) valendo R$ 880', () => {
        const a = entrada('2026-12-01', 10, 100); const b = entrada('2026-12-02', 10, 110); const s = saida('2026-12-03', 12)
        const f = fichaDoItem([a, b, s])
        const linha = f.find((l) => l.movimento.id === s.id)!
        expect(linha.valor).toBe(-1220)
        expect(linha.consumos.map((c) => [c.loteId, c.quantidade, c.valor])).toEqual([[`L-${a.id}`, 10, 1000], [`L-${b.id}`, 2, 220]])
        expect([linha.saldoQuantidade, linha.saldoValor]).toEqual([8, 880])
        expect(linha.custoUnitario).toBeCloseTo(101.666667, 6)
    })
    it('a ordem é a da DATA, não a do lançamento: no mesmo dia, a entrada antes da saída', () => {
        const s = saida('2026-12-05', 5); const a = entrada('2026-12-05', 10, 100)
        const f = fichaDoItem([s, a])
        expect(f.map((l) => l.movimento.id)).toEqual([a.id, s.id])
        expect(f[1].semCusto).toBe(0)
        expect(f[1].valor).toBe(-500)
    })
    it('RETROATIVO: a nota de 05/12 lançada depois da baixa de 08/12 é consumida por ela na próxima leitura (nada regravado)', () => {
        const a = entrada('2026-12-01', 10, 100); const s = saida('2026-12-08', 12)
        const antes = fichaDoItem([a, s])
        expect(antes.at(-1)!.semCusto).toBe(2)                      // faltavam 2: saldo −2, sem custo
        const retro = entrada('2026-12-05', 10, 110)                  // lançada depois, com data anterior
        const depois = fichaDoItem([a, s, retro])
        const linha = depois.find((l) => l.movimento.id === s.id)!
        expect(depois.map((l) => l.movimento.id)).toEqual([a.id, retro.id, s.id])
        expect([linha.semCusto, linha.valor, linha.saldoQuantidade, linha.saldoValor]).toEqual([0, -1220, 8, 880])
    })
    it('ESTORNO: devolve aos MESMOS lotes o que a saída tirou de cada um, e o saldo volta ao de antes', () => {
        const a = entrada('2026-12-01', 10, 100); const b = entrada('2026-12-02', 10, 110); const s = saida('2026-12-03', 12)
        const e = estorno('2026-12-04', s)
        const novo = saida('2026-12-05', 15)                          // depois do estorno, o PEPS recomeça do lote 1
        const f = fichaDoItem([a, b, s, e, novo])
        const le = f.find((l) => l.movimento.id === e.id)!
        expect(le.consumos.map((c) => [c.loteId, c.quantidade])).toEqual([[`L-${a.id}`, 10], [`L-${b.id}`, 2]])
        expect([le.valor, le.saldoQuantidade, le.saldoValor]).toEqual([1220, 20, 2100])
        const ln = f.find((l) => l.movimento.id === novo.id)!
        expect(ln.consumos.map((c) => [c.loteId, c.quantidade])).toEqual([[`L-${a.id}`, 10], [`L-${b.id}`, 5]])
        expect(ln.valor).toBe(-1550)
    })
    it('SALDO NEGATIVO é mostrado (nunca cortado em zero); a parte sem lote fica sem custo e a próxima entrada a paga', () => {
        const a = entrada('2026-12-01', 5, 100); const s = saida('2026-12-02', 8); const b = entrada('2026-12-03', 10, 120)
        const f = fichaDoItem([a, s, b])
        expect([f[1].saldoQuantidade, f[1].saldoValor]).toEqual([-3, 0])
        expect(f[2].cobriu).toEqual([{ movimentoId: s.id, quantidade: 3, valor: 360 }])
        expect([f[2].saldoQuantidade, f[2].saldoValor]).toEqual([7, 840])
        expect(f[1].valor).toBe(-860)                                  // 5 × 100 + 3 × 120, com o que pagou depois
        expect(fichaDoItem([a, s]).at(-1)!.semCusto).toBe(3)
    })
    it('o estorno de uma saída que estava sem custo só cancela a falta (não devolve lote que ela não tirou)', () => {
        const a = entrada('2026-12-01', 2, 100); const s = saida('2026-12-02', 5); const e = estorno('2026-12-03', s); const b = entrada('2026-12-04', 10, 50)
        const f = fichaDoItem([a, s, e, b])
        expect(f.find((l) => l.movimento.id === e.id)!.saldoQuantidade).toBe(2)
        expect(f.at(-1)!.cobriu).toEqual([])
        expect([f.at(-1)!.saldoQuantidade, f.at(-1)!.saldoValor]).toEqual([12, 700])
    })
})

describe('o PANORAMA do período fecha: inicial + entradas − saídas = final, em quantidade e em R$', () => {
    it('o mês de dezembro com uma entrada de novembro, a saída e o estorno', () => {
        const nov = entrada('2026-11-20', 10, 100); const a = entrada('2026-12-02', 10, 110); const s = saida('2026-12-10', 12); const depois = entrada('2027-01-02', 5, 200)
        const p = panoramaDoItem('I', [nov, a, s, depois], '2026-12-01', '2026-12-31')
        expect(p).toEqual({ itemId: 'I', inicial: { quantidade: 10, valor: 1000 }, entradas: { quantidade: 10, valor: 1100 }, saidas: { quantidade: 12, valor: 1220 }, final: { quantidade: 8, valor: 880 }, semCusto: 0 })
        const p2 = panoramaDoItem('I', [nov, a, s, estorno('2026-12-15', s)], '2026-12-01', '2026-12-31')
        expect(p2.entradas).toEqual({ quantidade: 22, valor: 2320 })
        expect(p2.final).toEqual({ quantidade: 20, valor: 2100 })
        expect(p2.inicial.valor + p2.entradas.valor - p2.saidas.valor).toBeCloseTo(p2.final.valor, 2)
    })
})

const mat = (o: Partial<MaterialDaObra>): MaterialDaObra => ({ codigoTabela: 'X', codigoMotor: 'X', descricao: null, caminho: 'insumo', unidade: 'un', unidadeCompra: 'UN', quantidade: 1, ...o })

describe('a BAIXA DA PRODUÇÃO', () => {
    it('o PERFIL baixa em barras inteiras pelo plano: BR baixa as barras; M baixa barras × comprimento (não o consumo)', () => {
        const perfil = mat({ codigoTabela: '9641', codigoMotor: '9641', caminho: 'perfil', unidade: 'm', unidadeCompra: 'MT', quantidade: 31.27 })
        const plano = [{ codigo: '9641', barras: 6, barraMm: 6000 }]
        expect(calcularBaixa([perfil], plano, [], new Map([['9641', { itemId: 'P', unidadeEstoque: 'BR' }]])).itens).toEqual([{ itemId: 'P', codigo: '9641', quantidade: 6, origem: '6 barra(s) inteira(s) do plano' }])
        expect(calcularBaixa([perfil], plano, [], new Map([['9641', { itemId: 'P', unidadeEstoque: 'M' }]])).itens[0].quantidade).toBe(36)
        // o mesmo perfil em duas precificações da venda: o plano é um só (das peças juntas), nunca somado duas vezes
        expect(calcularBaixa([perfil, { ...perfil, quantidade: 4 }], plano, [], new Map([['9641', { itemId: 'P', unidadeEstoque: 'BR' }]])).itens[0].quantidade).toBe(6)
    })
    it('os demais na unidade: metros em M, m² em M2, unidades só quando a unidade de estoque é a de compra; a que não fecha é pendência', () => {
        const ligados = new Map([['V', { itemId: 'iv', unidadeEstoque: 'M2' }], ['G', { itemId: 'ig', unidadeEstoque: 'M' }], ['P', { itemId: 'ip', unidadeEstoque: 'PAR' }], ['U', { itemId: 'iu', unidadeEstoque: 'UN' }]])
        const r = calcularBaixa([
            mat({ codigoTabela: 'V', caminho: 'vidro', unidade: 'm²', unidadeCompra: 'M2', quantidade: 3.5 }),
            mat({ codigoTabela: 'G', unidade: 'm', unidadeCompra: 'MT', quantidade: 12.25 }),
            mat({ codigoTabela: 'P', unidadeCompra: 'PAR', quantidade: 4 }),
            mat({ codigoTabela: 'U', unidadeCompra: 'PC', quantidade: 9 }),
        ], [], [], ligados)
        expect(r.itens.map((i) => [i.itemId, i.quantidade])).toEqual([['ig', 12.25], ['ip', 4], ['iv', 3.5]])
        expect(r.pendencias).toEqual([{ codigo: 'U', descricao: null, unidade: 'un', quantidade: 9, motivo: 'UNIDADE', detalhe: 'o consumo é em PC e a unidade de estoque é UN' }])
    })
    it('MATERIAL SEM ITEM LIGADO vira PENDÊNCIA nomeada (e o sem código da tabela também); a obra finaliza assim mesmo', () => {
        const r = calcularBaixa([mat({ codigoTabela: '8432', quantidade: 2 }), mat({ codigoTabela: null, codigoMotor: 'SF92/WOLFF', quantidade: 1 }), mat({ codigoTabela: 'L', quantidade: 3 })],
            [], [], new Map([['L', { itemId: 'il', unidadeEstoque: 'UN' }]]))
        expect(r.itens).toEqual([{ itemId: 'il', codigo: 'L', quantidade: 3, origem: 'consumo em UN' }])
        expect(r.pendencias.map((p) => [p.codigo, p.motivo])).toEqual([['8432', 'SEM_ITEM'], ['SF92/WOLFF', 'SEM_CODIGO']])
        expect(fraseDasPendencias(r.pendencias)).toBe('2 materiais sem cadastro no estoque: 8432, SF92/WOLFF. A obra finaliza assim mesmo; eles viram pendência em Movimentações, para ligar depois.')
        expect(fraseDasPendencias([])).toBeNull()
    })
    it('o código é comparado CRU: "8432 " e "8432/WOLFF" não ligam ao item do "8432"', () => {
        const ligados = new Map([['8432', { itemId: 'i', unidadeEstoque: 'UN' }]])
        const r = calcularBaixa([mat({ codigoTabela: '8432/WOLFF' }), mat({ codigoTabela: '8432 ' })], [], [], ligados)
        expect(r.itens).toEqual([])
        expect(r.pendencias.map((p) => p.codigo)).toEqual(['8432 ', '8432/WOLFF'])
    })
    it('o perfil sem plano de barras é pendência com o motivo do plano; a unidade de estoque que não é BR nem M também', () => {
        const perfil = mat({ codigoTabela: '9641', caminho: 'perfil', unidade: 'm', quantidade: 10 })
        expect(calcularBaixa([perfil], [], [{ codigo: '9641', motivo: 'sem a cor no item' }], new Map([['9641', { itemId: 'P', unidadeEstoque: 'BR' }]])).pendencias[0])
            .toMatchObject({ motivo: 'SEM_PLANO', detalhe: 'sem a cor no item' })
        expect(quantidadeNaUnidade(perfil, 'KG', [{ codigo: '9641', barras: 2, barraMm: 6000 }])).toEqual({ ok: false, detalhe: 'perfil baixa em barras inteiras: a unidade de estoque KG não é BR nem M' })
    })
})
