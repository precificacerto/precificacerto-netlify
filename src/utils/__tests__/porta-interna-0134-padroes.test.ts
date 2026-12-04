/**
 * 0134 (PO, 04/12/2026) — o fornecedor padrão sai do CATÁLOGO (nada fixo no código) e a cor da porta nunca é "a cor do perfil".
 */
import { familiaDaEsquadria, familiaPadraoDoCodigo, itemVazio, pendenciasDoLevantamento, perguntaDasPendencias, type FamiliaDoCodigo } from '@/lib/atendimentos-ia/levantamento-em-montagem'

const MJ: FamiliaDoCodigo = { familia: 'PORTA_INTERNA_MJ', rotulo: 'Porta Interna MJ', fornecedor: 'MJ', motorId: 'm-mj', formato: 'REVENDA', ordem: 3 }
const NV: FamiliaDoCodigo = { familia: 'PORTA_INTERNA_NV', rotulo: 'Porta Interna NV', fornecedor: 'NV', motorId: 'm-nv', formato: 'REVENDA', ordem: 4 }
const PVC: FamiliaDoCodigo = { familia: 'PVC', rotulo: 'PVC Wolff', fornecedor: 'Wolff', motorId: 'm-pvc', formato: 'FABRICACAO', ordem: 1 }
const ALU: FamiliaDoCodigo = { familia: 'ALUMINIO', rotulo: 'Alumínio VEZA', fornecedor: 'Veza', motorId: 'm-alu', formato: 'FABRICACAO', ordem: 2 }
const doCodigo = (opcoes: FamiliaDoCodigo[]) => () => opcoes
const item = (o: Partial<ReturnType<typeof itemVazio>>) => ({ ...itemVazio(1), ...o })

describe('0134 — o fornecedor padrão é a primeira família de REVENDA pela ordem do catálogo', () => {
    it('MJ (ordem 3) antes de NV (ordem 4), em qualquer ordem de leitura', () => {
        expect(familiaPadraoDoCodigo([NV, MJ])?.familia).toBe('PORTA_INTERNA_MJ')
        expect(familiaPadraoDoCodigo([MJ, NV])?.familia).toBe('PORTA_INTERNA_MJ')
    })
    it('a ordem vem do catálogo, não do nome: invertida a ordem, vale a NV', () => {
        expect(familiaPadraoDoCodigo([{ ...MJ, ordem: 9 }, NV])?.familia).toBe('PORTA_INTERNA_NV')
    })
    it('com o código em duas famílias de FABRICAÇÃO a pergunta de qual família continua', () => {
        expect(familiaPadraoDoCodigo([PVC, ALU])).toBeNull()
        const f = familiaDaEsquadria(item({ tipologia: 'DP-02' }), doCodigo([PVC, ALU]))
        expect(f).not.toBeNull(); expect(f && 'opcoes' in f).toBe(true)
    })
    it('REVENDA misturada com fabricação, ou sem ordem/formato conhecido: pergunta (ausente não é default)', () => {
        expect(familiaPadraoDoCodigo([MJ, PVC])).toBeNull()
        expect(familiaPadraoDoCodigo([{ ...MJ, ordem: undefined }, NV])).toBeNull()
        expect(familiaPadraoDoCodigo([{ ...MJ, formato: undefined }, NV])).toBeNull()
    })
    it('o item sem fornecedor dito resolve para a MJ; o que o vendedor disse (NV) vale', () => {
        const sem = familiaDaEsquadria(item({ tipologia: 'PI-GIRO' }), doCodigo([MJ, NV]))
        expect(sem && 'familia' in sem ? sem.familia : null).toBe('PORTA_INTERNA_MJ')
        const dito = familiaDaEsquadria(item({ tipologia: 'PI-GIRO', familia: 'PORTA_INTERNA_NV' }), doCodigo([MJ, NV]))
        expect(dito && 'familia' in dito ? dito.familia : null).toBe('PORTA_INTERNA_NV')
    })
})

describe('0134 — a porta nunca pede "a cor do perfil"', () => {
    const faltaCor = (opcoes: FamiliaDoCodigo[], tipologia: string) => {
        const itens = [item({ tipologia, largura_mm: 800, altura_mm: 2100, quantidade: 2, vidro: 'x' })]
        return perguntaDasPendencias(pendenciasDoLevantamento(itens, () => null, doCodigo(opcoes)), 1)
    }
    it('porta interna: "a cor da porta"', () => {
        const p = faltaCor([MJ, NV], 'PI-GIRO')
        expect(p).toMatch(/cor da porta/i)
        expect(p).not.toMatch(/cor do perfil/i)
    })
    it('esquadria de fabricação continua pedindo a cor do perfil', () => {
        expect(faltaCor([PVC], 'DP-02')).toMatch(/cor do perfil/i)
    })
    it('várias faltas juntas na porta: a lista diz "a cor da porta"', () => {
        const itens = [item({ tipologia: 'PI-GIRO', quantidade: 2 })]
        const p = perguntaDasPendencias(pendenciasDoLevantamento(itens, () => null, doCodigo([MJ, NV])), 1)
        expect(p).toMatch(/cor da porta/i)
        expect(p).not.toMatch(/cor do perfil/i)
    })
})

import { resolverCorCanonica } from '@/lib/atendimentos-ia/cor-canonica'
describe('0134 — a cor lida contra a lista da família da porta', () => {
    const MJ_CORES = ['BRANCO', 'PRETO', 'FREIJÓ']
    it('"branca" e "preto" resolvem na lista da MJ; contra a lista do PVC "preto" é ambíguo (o defeito do caso real)', () => {
        expect(resolverCorCanonica('branca', MJ_CORES)).toEqual({ ok: true, cor: 'BRANCO' })
        expect(resolverCorCanonica('preto', MJ_CORES)).toEqual({ ok: true, cor: 'PRETO' })
        expect(resolverCorCanonica('preto', ['BRANCO', 'PRETO LISO', 'PRETO TEXTURADO'])).toMatchObject({ ok: false, motivo: 'AMBIGUA' })
    })
    it('a cor que a família não tem não resolve: AMADEIRADO não é da MJ, FREIJÓ não é da NV', () => {
        expect(resolverCorCanonica('amadeirado', MJ_CORES)).toMatchObject({ ok: false, motivo: 'NENHUMA' })
        expect(resolverCorCanonica('freijó', ['BRANCO', 'PRETO', 'AMADEIRADO'])).toMatchObject({ ok: false, motivo: 'NENHUMA' })
    })
})
