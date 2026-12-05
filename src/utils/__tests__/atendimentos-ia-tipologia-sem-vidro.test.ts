/**
 * 0074 — a tipologia sem vidro (o caso do levantamento 34: DP-153 lambri recebeu o vidro padrão da empresa). VERMELHO antes da correção:
 * o padrão de vidro era aplicado sem olhar o `n_vidros` da Detalhe do motor.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: jest.fn() } }))
import { nVidrosDaDetalhe, textoSemVidro, tipologiaSemVidro } from '@/lib/atendimentos-ia/tipologia-sem-vidro'
import { vidroPadraoDaEsquadria, vidroCodigoDaEsquadria, vidroNoConsiderado } from '@/lib/atendimentos-ia/vidro-padrao'

const DP153 = { tipologia: 'DP-153', familia: 'PVC', descricao: 'PORTA DE GIRO 01 FOLHA | LAMBRI | EUROPA 60', tipo: 'PORTA', linha: 'EUROPA 60', n_vidros: 0 }
const DP155 = { tipologia: 'DP-155', familia: 'PVC', descricao: 'PORTA DE GIRO 01 FOLHA | LAMBRI INFERIOR + VIDRO SUPERIOR | EUROPA 60', tipo: 'PORTA', linha: 'EUROPA 60', n_vidros: 1 }
const SEM_N = { tipologia: 'DP-99', familia: 'PVC', descricao: 'PORTA X', tipo: 'PORTA', linha: null as string | null }
const CANDIDATAS: Array<{ tipologia: string; familia: string; descricao: string | null; tipo: string | null; linha: string | null; n_vidros?: number | null }> = [DP153, DP155, SEM_N]

describe('0074 — n_vidros da Detalhe', () => {
    it('só o número vale; o que não é número é AUSENTE (nunca zero)', () => {
        expect(nVidrosDaDetalhe(0)).toBe(0)
        expect(nVidrosDaDetalhe('0')).toBe(0)
        expect(nVidrosDaDetalhe(2)).toBe(2)
        for (const v of [null, undefined, '', '  ', 'x', -1, NaN]) expect(nVidrosDaDetalhe(v)).toBeNull()
    })
})

describe('0074 — tipologia sem vidro', () => {
    it('DP-153 (n_vidros 0) é sem vidro; DP-155 (n_vidros 1) tem vidro; n_vidros ausente NÃO é sem vidro', () => {
        expect(tipologiaSemVidro({ tipologia: 'DP-153', familia: null }, CANDIDATAS)).toBe(true)
        expect(tipologiaSemVidro({ tipologia: 'DP-155', familia: 'PVC' }, CANDIDATAS)).toBe(false)
        expect(tipologiaSemVidro({ tipologia: 'DP-99', familia: null }, CANDIDATAS)).toBe(false)
        expect(tipologiaSemVidro({ tipologia: null, familia: null }, CANDIDATAS)).toBe(false)
        expect(tipologiaSemVidro({ tipologia: 'DP-777', familia: null }, CANDIDATAS)).toBe(false)
    })
    it('o mesmo código em duas famílias, uma com vidro: não é sem vidro enquanto a família não resolve; resolvida a sem vidro, é', () => {
        const duas = [{ ...DP153, familia: 'PVC' }, { ...DP153, familia: 'AL', n_vidros: 1 }]
        expect(tipologiaSemVidro({ tipologia: 'DP-153', familia: null }, duas)).toBe(false)
        expect(tipologiaSemVidro({ tipologia: 'DP-153', familia: 'PVC' }, duas)).toBe(true)
        expect(tipologiaSemVidro({ tipologia: 'DP-153', familia: 'AL' }, duas)).toBe(false)
    })
    it('o texto: "sem vidro (lambri)" quando a descrição diz lambri, "sem vidro" senão', () => {
        expect(textoSemVidro(DP153.descricao)).toBe('sem vidro (lambri)')
        expect(textoSemVidro('JANELA FIXA')).toBe('sem vidro')
        expect(textoSemVidro(null)).toBe('sem vidro')
    })
})

describe('0074 — o padrão de vidro da empresa só se aplica a tipologia que TEM vidro', () => {
    // o padrão da empresa para porta de giro (DP-153 e DP-155 o recebem pela exceção da tipologia — o mesmo efeito do grupo)
    const CONTA = {
        ok: true as const,
        porFamilia: new Map([['PVC', [
            { materia_prima_id: '', abertura: null, tipo: null, tipologia: 'DP-153', item_codigo: 'VTIN08' },
            { materia_prima_id: '', abertura: null, tipo: null, tipologia: 'DP-155', item_codigo: 'VTIN08' },
            { materia_prima_id: '', abertura: null, tipo: null, tipologia: 'DP-99', item_codigo: 'VTIN08' },
        ]]]),
        descricaoDo: new Map([['VTIN08', 'VIDRO TEMPERADO INCOLOR 08MM']]),
    }
    it('DP-155 (tem vidro) RECEBE o vidro padrão — o controle: o padrão está ativo e funciona', () => {
        const item = { tipologia: 'DP-155', familia: 'PVC', vidro: 'VIDRO TEMPERADO INCOLOR 08MM' }
        expect(vidroPadraoDaEsquadria(CONTA, item, CANDIDATAS)).toMatchObject({ codigo: 'VTIN08', texto: 'VIDRO TEMPERADO INCOLOR 08MM' })
        expect(vidroCodigoDaEsquadria(CONTA, item, CANDIDATAS)).toBe('VTIN08')
    })
    it('o n_vidros ausente (DP-99) segue como antes: recebe o padrão (ausente não é zero)', () => {
        expect(vidroPadraoDaEsquadria(CONTA, { tipologia: 'DP-99', familia: 'PVC' }, CANDIDATAS)).toMatchObject({ codigo: 'VTIN08' })
    })
    it('DP-153 (n_vidros = 0) com o padrão ATIVO: nulo — sem vidro, sem código, sem "considerado"', () => {
        const item = { tipologia: 'DP-153', familia: 'PVC', vidro: 'VIDRO TEMPERADO INCOLOR 08MM' }
        expect(vidroPadraoDaEsquadria(CONTA, item, CANDIDATAS)).toBeNull()
        expect(vidroCodigoDaEsquadria(CONTA, item, CANDIDATAS)).toBeNull()
        expect(vidroNoConsiderado(CONTA, item, CANDIDATAS)).toBeNull()
    })
})

// ── o agente não pergunta vidro, a folha diz "sem vidro (lambri)", e o modelo sabe quem tem vidro ──
import { itemVazio, pendenciasDoLevantamento } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { montarDadosDaFolha } from '@/lib/atendimentos-ia/arquivo-do-levantamento'
import { linhaDoCandidato } from '@/lib/atendimentos-ia/levantamento-da-conversa'
import { PROMPT_BASE } from '@/utils/__tests__/fixtures/agentes-do-catalogo'

describe('0074 — pendências, folha e lista', () => {
    const completo = (ordem: number, tipologia: string) => ({ ...itemVazio(ordem), tipologia, largura_mm: 900, altura_mm: 2100, quantidade: 1, cor_perfil: 'BRANCO', familia: 'PVC' })
    const semDef = (): null => null
    const unica = (): never[] => []
    it('DP-153 completa e sem vidro: NENHUMA pendência de vidro (o agente não pergunta); DP-155 sem vidro: pergunta o vidro', () => {
        const semVidro = (i: { tipologia: string | null; familia: string | null }) => tipologiaSemVidro(i, CANDIDATAS)
        const p153 = pendenciasDoLevantamento([completo(1, 'DP-153')], semDef, unica, semVidro)
        expect(p153).toEqual([])
        const p155 = pendenciasDoLevantamento([completo(1, 'DP-155')], semDef, unica, semVidro)
        expect(p155).toEqual([{ tipo: 'CAMPO', ordem: 1, campo: 'vidro' }])
        // sem a função (o comportamento de antes), o vidro continua sendo pendência
        expect(pendenciasDoLevantamento([completo(1, 'DP-153')], semDef, unica)).toEqual([{ tipo: 'CAMPO', ordem: 1, campo: 'vidro' }])
    })
    it('a folha: a célula do vidro da tipologia sem vidro diz "sem vidro (lambri)"; a que tem vidro sem vidro dito segue em branco; o vidro dito é o dito', () => {
        const detalhe = (t: string) => { const c = CANDIDATAS.find((x) => x.tipologia === t); return c ? { descricao: c.descricao ?? null, linha: null as string | null, tipo: null as string | null, semVidro: c.n_vidros === 0 } : null }
        const folha = (itens: ReturnType<typeof completo>[]) => montarDadosDaFolha({ empresa: 'X', levantamento: { numero: 34, nome: 'Alexandre Ortigara' } as never, itens, definicao: semDef as never, detalhe: detalhe as never, geradoEm: new Date('2026-11-30T12:00:00Z'), doVendedor: null }).itens
        expect(folha([completo(1, 'DP-153')])[0].vidro).toBe('sem vidro (lambri)')
        expect(folha([completo(1, 'DP-155')])[0].vidro).toBeNull()
        expect(folha([{ ...completo(1, 'DP-155'), vidro: 'VIDRO TEMPERADO INCOLOR 08MM' }])[0].vidro).toBe('VIDRO TEMPERADO INCOLOR 08MM')
    })
    it('a lista ao modelo marca SÓ a tipologia sem vidro; sem n_vidros no arquivo, nada é dito', () => {
        const cand = (n: number | null | undefined) => ({ tipologia: 'DP-153', descricao: 'PORTA', tipo: 'PORTA', familia: 'PVC', rotulo: 'PVC', fornecedor: 'Wolff', linha: null as string | null, larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: null as number | null, n_vidros: n })
        expect(linhaDoCandidato(cand(0), false)).toContain(' | sem vidro')
        expect(linhaDoCandidato(cand(1), false)).not.toMatch(/vidro/) // a que tem vidro não leva marca: a ausência da marca diz que tem
        expect(linhaDoCandidato(cand(null), false)).not.toMatch(/vidro/)
        expect(linhaDoCandidato(cand(undefined), false)).not.toMatch(/vidro/)
    })
    it('o prompt: tipologia "sem vidro" não leva nem pergunta vidro; "sem vidro" para tipologia COM vidro vira pergunta pela variante, não obs', () => {
        expect(PROMPT_BASE).toMatch(/marcada "sem vidro" \(lambri\) NÃO leva vidro/)
        expect(PROMPT_BASE).toMatch(/NÃO guarde só na observação: pergunte se ele quer a variante SEM vidro/)
    })
})
