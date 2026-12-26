/**
 * AS COLUNAS DE PORTAS do quadro (dono do produto, 26/12/2026: "preciso saber se aquele pedido tem portas internas, se é portas em ACM, se é
 * portão de garagem"). O catálogo global não muda: a PORTA vira três colunas de exibição pela FAMÍLIA da precificação; a família sem coluna é
 * recusada com o nome, nunca adivinhada.
 */
import {
    CATEGORIA_PORTA, COLUNAS_DE_PORTA, FAMILIAS_DA_COLUNA_DE_PORTA, categoriasDoCatalogo, parteDaColunaDePorta, CATEGORIA_MARCO, categoriasDeExibicao, colunaDaPorta, colunaDeExibicao, ehColunaDePorta, rotuloCurtoDaPorta,
} from '@/utils/pcp/colunas-de-portas'
import { montarPedidos, pedidosPorVenda } from '@/utils/pcp/pedidos-de-compra'
import type { ObraDoPcp } from '@/utils/pcp/datas-do-pcp'

describe('o mapeamento categoria + família → coluna', () => {
    it('as famílias de porta interna medidas (MJ e NV) vão para "Portas internas"; ACM e portão ainda sem família; as colunas na ordem', () => {
        expect(COLUNAS_DE_PORTA.map((c) => [c.chave, c.rotulo])).toEqual([['PORTA_INTERNA', 'Portas internas'], ['PORTA_ACM', 'Portas em ACM'], ['PORTAO_GARAGEM', 'Portão de garagem']])
        // na folha impressa, três rótulos curtos DIFERENTES (a abreviação comum daria "Port." nas três)
        expect(['PORTA_INTERNA', 'PORTA_ACM', 'PORTAO_GARAGEM', 'VIDRO'].map(rotuloCurtoDaPorta)).toEqual(['P. int.', 'P. ACM', 'Portão', null])
        expect(FAMILIAS_DA_COLUNA_DE_PORTA).toEqual({ PORTA_INTERNA: ['PORTA_INTERNA_MJ', 'PORTA_INTERNA_NV'], PORTA_ACM: [], PORTAO_GARAGEM: [] })
        expect([colunaDaPorta('PORTA_INTERNA_MJ'), colunaDaPorta('PORTA_INTERNA_NV')]).toEqual(['PORTA_INTERNA', 'PORTA_INTERNA'])
    })
    it('a família fora das listas não é adivinhada: nem pelo nome parecido, nem pela caixa, nem pelo espaço', () => {
        for (const f of ['ACM', 'PORTA_ACM', 'PORTAO', 'porta_interna_mj', 'PORTA_INTERNA_MJ ', 'PORTA_INTERNA', 'PVC', null]) expect(colunaDaPorta(f)).toBeNull()
    })
    it('colunaDeExibicao: fora da Porta, a própria categoria (a família não importa); na Porta, a coluna da família ou a recusa nomeada', () => {
        expect(colunaDeExibicao('VIDRO', 'PORTA_INTERNA_MJ')).toEqual({ coluna: 'VIDRO' })
        expect(colunaDeExibicao('PERFIL', null)).toEqual({ coluna: 'PERFIL' })
        expect(colunaDeExibicao(CATEGORIA_PORTA, 'PORTA_INTERNA_NV')).toEqual({ coluna: 'PORTA_INTERNA' })
        expect(colunaDeExibicao(CATEGORIA_PORTA, 'ACM_FACHADA')).toEqual({ recusa: 'Porta sem tipo: ACM_FACHADA' })
        expect(colunaDeExibicao(CATEGORIA_PORTA, null)).toEqual({ recusa: 'Porta sem tipo: sem família' })
    })
    it('categoriasDeExibicao: a Porta vira as três, na posição dela e com o uso dela; o resto do catálogo não muda; o caminho de volta', () => {
        const cat = [
            { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true }, { chave: 'PORTA', rotulo: 'Porta', ordem: 9, usada: false }, { chave: 'MARCO', rotulo: 'Marco', ordem: 10, usada: true },
        ]
        expect(categoriasDeExibicao(cat)).toEqual([
            { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true },
            { chave: 'PORTA_INTERNA', rotulo: 'Portas internas', ordem: 9, usada: false },
            { chave: 'PORTA_ACM', rotulo: 'Portas em ACM', ordem: 9, usada: false },
            { chave: 'PORTAO_GARAGEM', rotulo: 'Portão de garagem', ordem: 9, usada: false },
        ])
        // 26/12/2026: "Marco entra na mesma categoria das portas internas" — sem coluna própria; sem a Porta no catálogo, o Marco vira Portas internas
        expect(categoriasDeExibicao(cat.filter((c) => c.chave !== 'PORTA')).map((c) => [c.chave, c.rotulo])).toEqual([['VIDRO', 'Vidro'], ['PORTA_INTERNA', 'Portas internas']])
        expect(['PORTA_INTERNA', 'PORTA_ACM', 'PORTAO_GARAGEM', 'VIDRO', 'PORTA'].map(categoriasDoCatalogo)).toEqual([['PORTA', 'MARCO'], ['PORTA'], ['PORTA'], ['VIDRO'], ['PORTA']])
        // o Marco vai sempre para Portas internas, de qualquer família; e no relatório das colunas de porta cada linha diz a parte
        expect([colunaDeExibicao(CATEGORIA_MARCO, 'PORTA_INTERNA_NV'), colunaDeExibicao(CATEGORIA_MARCO, null)]).toEqual([{ coluna: 'PORTA_INTERNA' }, { coluna: 'PORTA_INTERNA' }])
        expect([parteDaColunaDePorta('PORTA_INTERNA', 'MARCO'), parteDaColunaDePorta('PORTA_INTERNA', 'PORTA'), parteDaColunaDePorta('PORTA_ACM', 'PORTA'), parteDaColunaDePorta('VIDRO', 'VIDRO')]).toEqual(['Marco', 'Porta', 'Porta', null])
        expect(['PORTA_INTERNA', 'PORTA', 'MARCO'].map(ehColunaDePorta)).toEqual([true, false, false])
        // as chaves cabem na forma da categoria_chave dos prazos e dos pedidos (^[A-Z][A-Z0-9_]{0,39}$)
        for (const c of COLUNAS_DE_PORTA) expect(c.chave).toMatch(/^[A-Z][A-Z0-9_]{0,39}$/)
    })
})

describe('no montador: a coluna de porta da obra com porta sem tipo é a recusa nomeada, fora da conta', () => {
    const COLUNAS = ['VIDRO', 'PORTA_INTERNA', 'PORTA_ACM', 'PORTAO_GARAGEM']
    const obra = (categoriasComMaterial: string[] | null, portasSemTipo: string[]): ObraDoPcp => ({
        vendaId: 'v1', codigoDaVenda: 'VD-1', cliente: 'Ana', entrega: '2027-04-12', diasInstalacao: 5, itens: [], categoriasComMaterial, portasSemTipo, fimProducaoManual: null, adicional: null,
    })
    const ver = (o: ObraDoPcp) => montarPedidos([o], COLUNAS, [], [], '2026-12-24').map((p) => [p.categoria, p.seAplica, p.recusa])
    it('portas internas conhecidas: a coluna se aplica; ACM e portão, "—"', () => {
        expect(ver(obra(['PORTA_INTERNA', 'VIDRO'], []))).toEqual([['VIDRO', true, null], ['PORTA_INTERNA', true, null], ['PORTA_ACM', false, null], ['PORTAO_GARAGEM', false, null]])
    })
    it('com porta de família sem coluna: as colunas de porta sem material dizem "Porta sem tipo: FAMÍLIA" (não "—"), e saem da conta', () => {
        const p = montarPedidos([obra(['PORTA_INTERNA', 'VIDRO'], ['ACM_FACHADA'])], COLUNAS, [], [], '2026-12-24')
        expect(p.map((x) => [x.categoria, x.seAplica, x.recusa])).toEqual([
            ['VIDRO', true, null], ['PORTA_INTERNA', true, null], ['PORTA_ACM', false, 'Porta sem tipo: ACM_FACHADA'], ['PORTAO_GARAGEM', false, 'Porta sem tipo: ACM_FACHADA'],
        ])
        expect(pedidosPorVenda(p)[0].total).toBe(2)
        // sem a lista de materiais (não se sabe), toda coluna vale e não há recusa
        expect(ver(obra(null, ['ACM_FACHADA'])).every(([, aplica, recusa]) => aplica === true && recusa === null)).toBe(true)
    })
    it('o registro gravado na coluna de porta vale mesmo com a porta sem tipo (o fato não some)', () => {
        const p = montarPedidos([obra(['VIDRO'], ['X'])], COLUNAS, [], [{ vendaId: 'v1', categoria: 'PORTA_ACM', status: 'COMPRADO', compradoEm: '2026-12-20', recebidoEm: null }], '2026-12-24')
        expect(p.find((x) => x.categoria === 'PORTA_ACM')).toMatchObject({ seAplica: true, recusa: null, status: 'COMPRADO' })
        expect(p.find((x) => x.categoria === 'PORTAO_GARAGEM')).toMatchObject({ seAplica: false, recusa: 'Porta sem tipo: X' })
    })
})
