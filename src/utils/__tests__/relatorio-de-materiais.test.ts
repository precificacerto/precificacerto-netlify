/**
 * O RELATÓRIO DE MATERIAIS (dono do produto, 16/11/2026): o que o pedido inteiro precisa, por categoria, na ordem da base de conhecimento.
 */
import {
    fraseDoTotalSemCusto, linhasDoCalculoVigente, montarRelatorioDeMateriais, quantidadeNoRelatorio, reaisNoRelatorio, referenciaDoMaterial, unidadeDoConsumo, type MaterialGravado,
} from '@/lib/atendimentos-ia/relatorio-de-materiais'

const m = (codigo: string, consumo: number, caminho = 'perfil', unidade: string | null = 'MT', descricao: string | null = `peça ${codigo}`,
    custo: number | null = 10, doMotor: string = codigo): MaterialGravado =>
    ({ codigo: doMotor, codigo_na_tabela: codigo, descricao, unidade_compra: unidade, consumo_item: consumo, caminho, custo_bruto_material: custo, custo_liquido_material: custo === null ? null : custo / 2 })
const SEM_MOTIVO = new Map<string, string>()
const ROTULOS = new Map([['PERFIL', 'Perfil'], ['PERSIANAS', 'Persianas'], ['REFORCO', 'Reforço'], ['FERRAGENS', 'Ferragens'], ['VIDRO', 'Vidro']])

describe('montarRelatorioDeMateriais', () => {
    it('soma o consumo do mesmo código entre as esquadrias (o total do pedido)', () => {
        const r = montarRelatorioDeMateriais([m('9681', 6.9), m('9681', 3.1), m('9641', 2)], new Map([['9681', ['PERFIL']], ['9641', ['PERFIL']]]), SEM_MOTIVO, ['PERFIL'], ROTULOS)
        expect(r.categorias).toEqual([{ chave: 'PERFIL', rotulo: 'Perfil', materiais: [
            { referencia: '9641', codigo: '9641', descricao: 'peça 9641', unidade: 'm', quantidade: 2, custo_bruto: 10, custo_liquido: 5 },
            { referencia: '9681', codigo: '9681', descricao: 'peça 9681', unidade: 'm', quantidade: 10, custo_bruto: 20, custo_liquido: 10 },
        ], total: { custo_bruto: 30, custo_liquido: 15, codigosSemCusto: [] } }])
    })
    it('as categorias saem na ORDEM DA BASE DE CONHECIMENTO, não na do catálogo nem na alfabética', () => {
        const cats = new Map([['a', ['REFORCO']], ['b', ['PERFIL']], ['c', ['PERSIANAS']]])
        const r = montarRelatorioDeMateriais([m('a', 1), m('b', 1), m('c', 1)], cats, SEM_MOTIVO, ['PERFIL', 'PERSIANAS', 'REFORCO'], ROTULOS)
        expect(r.categorias.map((c) => c.chave)).toEqual(['PERFIL', 'PERSIANAS', 'REFORCO'])
        // a categoria fora da ordem da família vai depois, na ordem do catálogo
        const r2 = montarRelatorioDeMateriais([m('a', 1), m('b', 1), m('v', 1, 'vidro', null)], new Map([...cats, ['v', ['VIDRO']]]), SEM_MOTIVO, ['REFORCO', 'PERFIL'], ROTULOS)
        expect(r2.categorias.map((c) => c.chave)).toEqual(['REFORCO', 'PERFIL', 'VIDRO'])
    })
    it('código sem categoria e código em DUAS categorias não são postos em categoria nenhuma', () => {
        const r = montarRelatorioDeMateriais([m('x', 1), m('y', 2)], new Map([['y', ['FERRAGENS', 'PERFIL']]]), SEM_MOTIVO, ['PERFIL'], ROTULOS)
        expect(r.categorias).toEqual([])
        expect(r.semCategoria.map((x) => x.codigo)).toEqual(['x'])
        expect(r.ambiguos).toEqual([{ referencia: 'y', codigo: 'y', descricao: 'peça y', unidade: 'm', quantidade: 2, custo_bruto: 10, custo_liquido: 5, categorias: ['FERRAGENS', 'PERFIL'],
            motivo: 'sem tabela de preço com categoria' }])
    })
    it('a mesma categoria repetida na lista do código é uma só (não é ambíguo)', () => {
        const r = montarRelatorioDeMateriais([m('z', 1)], new Map([['z', ['VIDRO', 'VIDRO']]]), SEM_MOTIVO, [], ROTULOS)
        expect(r.categorias.map((c) => c.chave)).toEqual(['VIDRO'])
        expect(r.ambiguos).toEqual([])
    })
})

describe('a REFERÊNCIA de cada material (dono do produto, pedido 0104): o que a tipologia pede, sem o sufixo do fornecedor', () => {
    const P: string | undefined = undefined
    it.each([['SF92/WOLFF', 'SF92'], ['1326/VEZA', '1326'], ['AB12/CELSUS', 'AB12'], ['HF88S / wolff', 'HF88S'], ['10457', '10457'], ['1027.1', '1027.1']])('%s → %s', (doMotor, referencia) => {
        expect(referenciaDoMaterial({ codigo: doMotor, caminho: 'perfil' })).toBe(referencia)
        expect(referenciaDoMaterial({ codigo: doMotor, caminho: 'insumo' })).toBe(referencia)
    })
    it('no VIDRO a linha não guarda a referência: fica nula, nunca o código do fornecedor no lugar', () => {
        expect(referenciaDoMaterial({ codigo: 'LJ-VFIN05', caminho: 'vidro' })).toBeNull()
        const r = montarRelatorioDeMateriais([m('LJ-VFIN05', 2, 'vidro', null)], new Map([['LJ-VFIN05', ['VIDRO']]]), SEM_MOTIVO, [], ROTULOS)
        expect(r.categorias[0].materiais.map((x) => [x.referencia, x.codigo])).toEqual([[null, 'LJ-VFIN05']])
    })
    it('a linha leva a referência (do código do motor) E o código do fornecedor (o da tabela), cada um no seu campo', () => {
        const r = montarRelatorioDeMateriais([m('9681', 6, 'perfil', 'MT', 'MARCO', 10, 'SF92/WOLFF'), m('96820', 1, 'perfil', 'MT', 'MARCO PRETO', 10, 'SF92B/WOLFF')],
            new Map([['9681', ['PERFIL']], ['96820', ['PERFIL']]]), SEM_MOTIVO, ['PERFIL'], ROTULOS)
        expect(r.categorias[0].materiais.map((x) => [x.referencia, x.descricao, x.codigo])).toEqual([['SF92', 'MARCO', '9681'], ['SF92B', 'MARCO PRETO', '96820']])
    })
    it('a soma continua por código do fornecedor: duas referências no mesmo código saem as duas, em ordem, e a mesma (com e sem sufixo) uma vez só', () => {
        const r = montarRelatorioDeMateriais([m('1326', 2, 'insumo', 'PC', P, 10, '1326/WOLFF'), m('1326', 3, 'insumo', 'PC', P, 10, '1326'), m('1326', 1, 'insumo', 'PC', P, 10, 'ZB10')],
            new Map([['1326', ['FERRAGENS']]]), SEM_MOTIVO, [], ROTULOS)
        expect(r.categorias[0].materiais.map((x) => [x.referencia, x.codigo, x.quantidade, x.custo_bruto])).toEqual([['1326, ZB10', '1326', 6, 30]])
    })
    it('o sem categoria e o ambíguo também levam a referência', () => {
        const r = montarRelatorioDeMateriais([m('x', 1, 'insumo', 'PC', P, 10, 'RX/WOLFF'), m('y', 2, 'insumo', 'PC', P, 10, 'RY')], new Map([['y', ['FERRAGENS', 'PERFIL']]]), SEM_MOTIVO, ['PERFIL'], ROTULOS)
        expect(r.semCategoria.map((x) => [x.referencia, x.codigo])).toEqual([['RX', 'x']])
        expect(r.ambiguos.map((x) => [x.referencia, x.codigo])).toEqual([['RY', 'y']])
    })
})

describe('a unidade e a quantidade', () => {
    it('perfil em metros, vidro em m², insumo por comprimento (MT) em metros, insumo por peça em unidades', () => {
        expect(unidadeDoConsumo({ caminho: 'perfil', unidade_compra: 'PC' })).toBe('m')
        expect(unidadeDoConsumo({ caminho: 'vidro', unidade_compra: null })).toBe('m²')
        expect(unidadeDoConsumo({ caminho: 'insumo', unidade_compra: 'mt' })).toBe('m')
        expect(unidadeDoConsumo({ caminho: 'insumo', unidade_compra: 'PC' })).toBe('un')
    })
    it('o mesmo código em unidades diferentes não se soma', () => {
        const r = montarRelatorioDeMateriais([m('k', 2, 'insumo', 'MT'), m('k', 3, 'insumo', 'PC')], new Map([['k', ['FERRAGENS']]]), SEM_MOTIVO, [], ROTULOS)
        expect(r.categorias[0].materiais.map((x) => [x.unidade, x.quantidade])).toEqual([['m', 2], ['un', 3]])
    })
    it('a quantidade no formato brasileiro, com a unidade', () => {
        expect(quantidadeNoRelatorio(8.7444, 'm')).toBe('8,74 m')
        expect(quantidadeNoRelatorio(12, 'un')).toBe('12 un')
        expect(quantidadeNoRelatorio(2.5, 'un')).toBe('2,50 un')
        expect(quantidadeNoRelatorio(3.2, 'm²')).toBe('3,20 m²')
    })
})

describe('linhasDoCalculoVigente', () => {
    it('só as linhas do cálculo que o item guarda; item sem cálculo e cálculo anterior não entram', () => {
        const itens = [{ id: 'i1', calculo_id: 'c2' }, { id: 'i2', calculo_id: null }]
        const linhas = [
            { orcamento_item_id: 'i1', calculo_id: 'c1', n: 'antiga' },
            { orcamento_item_id: 'i1', calculo_id: 'c2', n: 'vigente' },
            { orcamento_item_id: 'i2', calculo_id: 'c9', n: 'sem cálculo no item' },
            { orcamento_item_id: 'i3', calculo_id: 'c2', n: 'de outro item' },
        ]
        expect(linhasDoCalculoVigente(itens, linhas).map((l) => l.n)).toEqual(['vigente'])
    })
})

describe('os TOTAIS por categoria e o total geral (dono do produto, 22/11/2026)', () => {
    it('o total da categoria soma o custo bruto e o líquido dos códigos dela; o geral soma tudo, também o sem categoria e o ambíguo', () => {
        const cats = new Map([['a', ['PERFIL']], ['b', ['PERFIL']], ['c', ['REFORCO']], ['y', ['FERRAGENS', 'PERFIL']]])
        const r = montarRelatorioDeMateriais([m('a', 1, 'perfil', 'MT', 'A', 10), m('b', 1, 'perfil', 'MT', 'B', 4), m('c', 1, 'insumo', 'MT', 'C', 6), m('x', 1, 'insumo', 'PC', 'X', 1), m('y', 1, 'insumo', 'PC', 'Y', 2)],
            cats, new Map([['x', 'motivo x'], ['y', 'motivo y']]), ['PERFIL', 'REFORCO'], ROTULOS)
        expect(r.categorias.map((c) => [c.chave, c.total])).toEqual([
            ['PERFIL', { custo_bruto: 14, custo_liquido: 7, codigosSemCusto: [] }],
            ['REFORCO', { custo_bruto: 6, custo_liquido: 3, codigosSemCusto: [] }],
        ])
        expect(r.totalGeral).toEqual({ custo_bruto: 23, custo_liquido: 11.5, codigosSemCusto: [] })
        expect(r.semCategoria).toEqual([expect.objectContaining({ codigo: 'x', motivo: 'motivo x' })])
        expect(r.ambiguos).toEqual([expect.objectContaining({ codigo: 'y', motivo: 'motivo y' })])
    })
    it('a linha sem custo gravado NÃO é somada como zero: o custo do código, o total da categoria e o geral não saem, e o código é nomeado', () => {
        const r = montarRelatorioDeMateriais([m('a', 1, 'perfil', 'MT', 'A', 10), m('a', 1, 'perfil', 'MT', 'A', null), m('b', 1, 'perfil', 'MT', 'B', 4)],
            new Map([['a', ['PERFIL']], ['b', ['PERFIL']]]), SEM_MOTIVO, ['PERFIL'], ROTULOS)
        expect(r.categorias[0].materiais.find((x) => x.codigo === 'a')).toMatchObject({ quantidade: 2, custo_bruto: null, custo_liquido: null })
        expect(r.categorias[0].total).toEqual({ custo_bruto: null, custo_liquido: null, codigosSemCusto: ['a'] })
        expect(r.totalGeral).toEqual({ custo_bruto: null, custo_liquido: null, codigosSemCusto: ['a'] })
        expect(fraseDoTotalSemCusto(['a'])).toBe('o total não sai: o código a não tem o custo gravado pelo cálculo')
        expect(reaisNoRelatorio(null)).toBe('não sai')
        expect(reaisNoRelatorio(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50')
    })
})
