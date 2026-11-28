import { referenciaDaDescricao, resolverVidroDito } from '@/lib/atendimentos-ia/vidro-do-catalogo'
import type { ItemDeVidro } from '@/lib/atendimentos-ia/vidro-da-tabela'

/**
 * O VIDRO DITO VIRA A REFERÊNCIA DO CATÁLOGO (pedido 0056, 28/11/2026): "mini boreal 4 mm" → VBO04, com a descrição do catálogo; o que não
 * resolve não vira texto livre. O catálogo abaixo é o da tabela de vidro do principal (descrição, referência `codigo_wvetro`).
 */
const item = (codigo_wvetro: string | null, descricao: string, codigo = `LJ-${codigo_wvetro ?? 'X'}`): ItemDeVidro => ({ codigo, codigo_wvetro, descricao })
const CATALOGO: ItemDeVidro[] = [
    item('VBO04', 'VIDRO MINI BOREAL COMUM 04MM'),
    item('VBO06', 'VIDRO MINI BOREAL COMUM 06MM'),
    item('VCIN06', 'VIDRO COMUM INCOLOR 06MM'),
    item('VTIN06', 'VIDRO TEMPERADO INCOLOR 06MM'),
    item('VTIN08', 'VIDRO TEMPERADO INCOLOR 08MM'),
    item(null, 'VIDRO FUME COMUM 04MM', 'LJ-SEM-REF'),
]

describe('resolverVidroDito (0056)', () => {
    it('"mini boreal 4 mm" → VBO04, com a descrição do catálogo', () => {
        expect(resolverVidroDito('mini boreal 4 mm', CATALOGO)).toEqual({ ok: true, referencia: 'VBO04', descricao: 'VIDRO MINI BOREAL COMUM 04MM' })
    })
    it('a espessura decide entre as do mesmo tipo: "mini boreal 6mm" → VBO06; "temperado 8mm" → VTIN08', () => {
        expect(resolverVidroDito('mini boreal 6mm', CATALOGO)).toMatchObject({ ok: true, referencia: 'VBO06' })
        expect(resolverVidroDito('temperado 8mm', CATALOGO)).toMatchObject({ ok: true, referencia: 'VTIN08' })
    })
    it('AMBÍGUO não escolhe: "mini boreal" sem espessura acha dois, e "6mm" acha três — falta nomeada, nunca texto livre', () => {
        const a = resolverVidroDito('mini boreal', CATALOGO)
        expect(a).toMatchObject({ ok: false, motivo: 'VIDRO_AMBIGUO', deObra: '“mini boreal” serve para mais de um vidro da tabela' })
        expect(JSON.stringify((a as { deObra: string }).deObra)).not.toMatch(/LJ-|VBO/) // a frase do vendedor não leva código
        expect(resolverVidroDito('vidro 6mm', CATALOGO)).toMatchObject({ ok: false, motivo: 'VIDRO_AMBIGUO' })
    })
    it('SEM CADASTRO: "temperado 10mm" não existe no catálogo — não resolve', () => {
        expect(resolverVidroDito('temperado 10mm', CATALOGO)).toMatchObject({ ok: false, motivo: 'VIDRO_SEM_CADASTRO' })
    })
    it('o item achado SEM referência não resolve (o código do fornecedor nunca faz as vezes dela)', () => {
        expect(resolverVidroDito('fumê 4mm', CATALOGO)).toMatchObject({ ok: false, motivo: 'VIDRO_SEM_REFERENCIA' })
    })
    it('texto que não diz vidro nenhum não resolve', () => {
        expect(resolverVidroDito('bonito', CATALOGO)).toMatchObject({ ok: false, motivo: 'VIDRO_NAO_TRADUZIDO' })
    })
})

describe('referenciaDaDescricao (0056)', () => {
    it('a descrição gravada volta à referência; o texto antigo (livre) não ganha código', () => {
        expect(referenciaDaDescricao(CATALOGO, 'VIDRO MINI BOREAL COMUM 04MM')).toBe('VBO04')
        expect(referenciaDaDescricao(CATALOGO, ' VIDRO MINI BOREAL COMUM 04MM ')).toBe('VBO04')
        expect(referenciaDaDescricao(CATALOGO, 'mini boreal 4 mm')).toBeNull()
        expect(referenciaDaDescricao(CATALOGO, null)).toBeNull()
        expect(referenciaDaDescricao([], 'VIDRO MINI BOREAL COMUM 04MM')).toBeNull()
    })
    it('a descrição do catálogo com espaço nas pontas ainda acha a gravada', () => {
        expect(referenciaDaDescricao([item('VX1', 'VIDRO X ')], 'VIDRO X')).toBe('VX1')
    })
    it('duas referências para a mesma descrição não escolhem nenhuma', () => {
        expect(referenciaDaDescricao([item('A1', 'VIDRO X'), item('A2', 'VIDRO X')], 'VIDRO X')).toBeNull()
    })
})
