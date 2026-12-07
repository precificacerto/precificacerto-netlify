/**
 * Estoque › Materiais e Produtos — a ligação entre o código que a tipologia pede e o material da conta.
 * Cada asserção cai se a regra mudar: o sufixo do fornecedor sai, a referência do perfil vence a do WVetro,
 * e texto vazio é ausente (nulo), nunca uma referência vazia.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: {} }))
import { referenciaDoItem, numeroOuNulo } from '@/lib/atendimentos-ia/estoque-da-conta'
import { chaveDaReferencia } from '@/page-parts/estoque/catalogo-da-conta.component'

describe('referenciaDoItem', () => {
    it('tira o sufixo do fornecedor', () => {
        expect(referenciaDoItem({ referencia_perfil: '30-054/VEZA' })).toBe('30-054')
        expect(referenciaDoItem({ referencia_perfil: '1318/WOLFF' })).toBe('1318')
    })
    it('usa a do perfil antes da do WVetro', () => {
        expect(referenciaDoItem({ referencia_perfil: 'NYL-190', codigo_wvetro: 'OUTRO/VEZA' })).toBe('NYL-190')
    })
    it('cai no código WVetro quando não há referência do perfil (vidro)', () => {
        expect(referenciaDoItem({ referencia_perfil: '  ', codigo_wvetro: 'INCOLOR 06MM - TEMPERADO' })).toBe('INCOLOR 06MM - TEMPERADO')
    })
    it('sem nenhuma, é nulo (ausente, não vazio)', () => {
        expect(referenciaDoItem({ referencia_perfil: null, codigo_wvetro: '' })).toBeNull()
    })
})

describe('chaveDaReferencia', () => {
    it('liga o código do motor ao material: sem sufixo, sem espaço, caixa alta', () => {
        expect(chaveDaReferencia('30-054/VEZA')).toBe('30-054')
        expect(chaveDaReferencia('kit pc/VEZA')).toBe('KITPC')
        expect(chaveDaReferencia('DOB 692')).toBe('DOB692')
    })
})

describe('numeroOuNulo', () => {
    it('zero é zero; vazio e lixo são nulos', () => {
        expect(numeroOuNulo(0)).toBe(0)
        expect(numeroOuNulo('12.5')).toBe(12.5)
        expect(numeroOuNulo('')).toBeNull()
        expect(numeroOuNulo(null)).toBeNull()
        expect(numeroOuNulo('abc')).toBeNull()
    })
})

// ── 02/12/2026: Produtos ganha Produção e Tipologias por bloco ─────────────────────────────
import { blocoDaTipologia, AVISO_DA_PRODUCAO } from '@/page-parts/estoque/catalogo-da-conta.component'
import { vendaDoItem } from '@/lib/atendimentos-ia/estoque-da-conta'

describe('blocoDaTipologia — o bloco pela palavra da descrição do motor (descrições reais, 02/12/2026)', () => {
    it.each([
        ['JANELA DE CORRER 02 FOLHAS MÓVEIS | BANDEIRA FIXA | EUROPA 42', 'Correr'],
        ['PORTA SANFONADA ITALIANA 02 FOLHAS DE CORRER - BELÍSSIMA 65', 'Correr'],
        ['PORTA DE GIRO COM LAMBRI LB-030 - LINHA 30', 'Girar'],
        ['PORTA PIVOTANTE COM LAMBRI RIPADO - LINHA 30', 'Girar'],
        ['PORTINHOLA DE ABRIR PARA VIDRO - L-30', 'Abrir'],
        ['JANELA OSCILO BATENTE 01 FOLHA | EUROPA 60', 'Abrir'],
        ['MAXIM-AR 01 MÓDULO COM PEITORIL FIXO - LINHA 30', 'Abrir'],
        ['JANELA ACOPLE SANFONADA ITALIANA 02 FOLHAS VIDRO,ABRE PRA FORA', 'Abrir'],
        ['PORTA ACOPLE SANFONADA ITALIANA 04 FOLHAS RIPADO', 'Abrir'],
        ['FIXO 01 MÓDULO NA HORIZONTAL', 'Fixo'],
        ['JB-008 (LAMBRI NA VERTICAL)', 'Outros'],
    ])('%s → %s', (descricao, bloco) => {
        expect(blocoDaTipologia(descricao)).toBe(bloco)
    })
    it('sem descrição é Outros, nunca um bloco inventado', () => {
        expect(blocoDaTipologia(null)).toBe('Outros')
    })
})

describe('vendaDoItem — a venda da linha é por dentro + por fora, só com os dois', () => {
    it('soma os dois, ao centavo', () => {
        expect(vendaDoItem('1000.10', 200.205)).toBe(1200.31)
    })
    it('sem o por fora (orçamento não precificado), é nulo — ausente não é zero', () => {
        expect(vendaDoItem(1000, null)).toBeNull()
        expect(vendaDoItem(null, 10)).toBeNull()
    })
})

describe('a aba Produção não chama de produzido o que é só orçado', () => {
    it('o aviso diz que a confirmação da venda ainda não existe', () => {
        expect(AVISO_DA_PRODUCAO).toContain('A confirmação da venda ainda não existe')
        expect(AVISO_DA_PRODUCAO).toContain('nenhuma esquadria aparece como produzida')
    })
})

// ── 03/12/2026: Produção — uma linha por pedido, e o pedido abre com os itens ─────────────
import { pedidosDaProducao } from '@/page-parts/estoque/catalogo-da-conta.component'
import type { EsquadriaOrcada } from '@/lib/atendimentos-ia/estoque-da-conta'

describe('pedidosDaProducao', () => {
    const e = (id: string, orc: string, numero: string, em: string, venda: number | null, q: number | null = 1): EsquadriaOrcada => ({
        id, orcamentoId: orc, orcamentoNumero: numero, orcamentoNome: 'C', orcadoEm: em, familia: 'PVC', tipologia: 'DP-02', larguraMm: 1000, alturaMm: 1000,
        quantidade: q, cor: null, vidro: null, valorVenda: venda, lucroPct: null, comissaoPct: null, confirmada: false,
    })
    it('agrupa por pedido, do mais recente, com itens, unidades e venda', () => {
        const r = pedidosDaProducao([e('a', 'o1', '35-PVC', '2026-11-30', 100, 2), e('b', 'o2', '37-PVC', '2026-12-03', 10), e('c', 'o1', '35-PVC', '2026-11-30', 50.5)])
        expect(r.map((p) => [p.numero, p.itens.length, p.unidades, p.valorVenda])).toEqual([['37-PVC', 1, 1, 10], ['35-PVC', 2, 3, 150.5]])
    })
    it('um item sem preço deixa a venda do pedido nula; quantidade ausente não conta', () => {
        const r = pedidosDaProducao([e('a', 'o1', '35-PVC', 'x', 100, null), e('b', 'o1', '35-PVC', 'x', null)])
        expect(r[0].valorVenda).toBeNull()
        expect(r[0].unidades).toBe(1)
    })
})
