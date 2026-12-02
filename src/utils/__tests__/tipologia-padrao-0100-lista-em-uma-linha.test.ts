/**
 * @jest-environment node
 */
/**
 * 0100 (02/12/2026) — o caso "davi dutra" (levantamento 36, ALUMINIO): "janela de correr 2 folhas romana 60 preto 1500x1200, porta de giro linha 30 900x2100 preto,
 * maxim-ar 600x400 preto", NUMA linha. Cada item é lido sozinho (a "porta" do item 2 não passa ao 3); o maxim-ar com duas linhas pergunta a LINHA em linguagem
 * de obra; o vendedor nunca lê "Falta no motor"; vidro de item sem tipologia não se pergunta. Candidatas: as tipologias REAIS do motor VEZA v2.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
import { padraoDaEsquadria, fraseDaSemCandidata, fraseDosModulosDitos, fraseDoPadraoQueFalta, linhasDaDescricao, type DecisaoDoPadrao } from '@/lib/atendimentos-ia/tipologia-padrao'
import { trechosDoAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { itemVazio, pendenciasDoLevantamento } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { grupoDaTipologia } from '@/lib/atendimentos-ia/vidro-padrao'
import { formatoDoGrupo } from '@/lib/atendimentos-ia/natureza-da-variavel'
import { lerPayloadDaMigracao } from './fixtures/motor-veza/payload-da-migracao'

const p = lerPayloadDaMigracao('v2')
const candidatos = p.detalhes.map((d) => ({
    tipologia: d.tipologia as string, descricao: d.descricao as string, tipo: d.tipo as string | null, familia: 'ALUMINIO', rotulo: d.tipologia as string, fornecedor: 'VEZA', linha: d.linha as string | null,
    larg_min_mm: d.larg_min_mm ?? null, larg_max_mm: d.larg_max_mm ?? null, alt_min_mm: d.alt_min_mm ?? null, alt_max_mm: d.alt_max_mm ?? null,
}))
const tipos = [...new Set(candidatos.map((c) => c.tipo).filter((t): t is string => typeof t === 'string'))]
const MENSAGEM = 'janela de correr 2 folhas romana 60 preto 1500x1200, porta de giro linha 30 900x2100 preto, maxim-ar 600x400 preto'
const item = (ordem: number, l: number, a: number) => ({ ...itemVazio(ordem), largura_mm: l, altura_mm: a })
const decide = (ordem: number, l: number, a: number, resposta = '', texto = MENSAGEM) => padraoDaEsquadria(item(ordem, l, a), null, trechosDoAcumulado([texto], tipos), candidatos, undefined, resposta)

describe('0100 — a lista numa linha só', () => {
    it('cada item é lido sozinho: o maxim-ar não herda a "porta" do item anterior', () => {
        const t = trechosDoAcumulado([MENSAGEM], tipos)
        expect(t.map((x) => x.abertura)).toEqual(['janela', 'porta', 'janela'])
        expect(t[2].medidas).toEqual([{ largura_mm: 600, altura_mm: 400 }])
    })
    it('as linhas dos itens 1 e 2 (a janela de correr e a porta de giro) seguem com a medida e o tipo delas, como antes', () => {
        const t = trechosDoAcumulado([MENSAGEM], tipos)
        expect(t[0].medidas).toEqual([{ largura_mm: 1500, altura_mm: 1200 }])
        expect(t[1].medidas).toEqual([{ largura_mm: 900, altura_mm: 2100 }])
        expect([...t[0].tipos].some((x) => /correr/i.test(x))).toBe(true)
        expect([...t[1].tipos].some((x) => /giro/i.test(x))).toBe(true)
    })
    it('item 3: pergunta a LINHA, em linguagem de obra, e o motivo/aviso técnico não vão ao vendedor', () => {
        const r = decide(3, 600, 400)
        expect(r.decisao).toMatchObject({ motivo: 'LINHA_NA_DESCRICAO', candidatas: expect.arrayContaining(['MAXL-30-001', 'BELMAX-001']), nomes: ['Linha 30', 'Suprema'] })
        expect(r.impedimento).toBe('O maxim-ar é Linha 30 ou Suprema?')
        expect(r.impedimento).not.toMatch(/motor|cadastrad/i)
    })
    it('respondendo "linha 30" fecha MAXL-30-001; "suprema" fecha BELMAX-001; resposta com medida (lista) não decide', () => {
        for (const [resposta, esperada] of [['linha 30', 'MAXL-30-001'], ['Linha 30 mesmo', 'MAXL-30-001'], ['suprema', 'BELMAX-001'], ['é a Suprema', 'BELMAX-001']] as const) {
            expect(decide(3, 600, 400, resposta).decisao).toEqual({ tipologia: esperada })
        }
        expect('motivo' in decide(3, 600, 400, '').decisao).toBe(true)
    })
    it('o formato do MAXL-30-001 e do BELMAX-001 é "maxim-ar" (janela) para o leitor e o vidro padrão', () => {
        for (const c of candidatos.filter((x) => ['MAXL-30-001', 'BELMAX-001'].includes(x.tipologia))) expect(formatoDoGrupo(grupoDaTipologia(c))).toBe('maxim-ar')
    })
    it('o vidro de item sem tipologia não é pergunta; com tipologia e sem vidro, é', () => {
        const sem: ReturnType<typeof item> = { ...item(3, 600, 400), tipologia: null }
        const faltas = (i: ReturnType<typeof item>) => pendenciasDoLevantamento([i], () => null, () => [] as never).filter((x) => x.tipo === 'CAMPO').map((x) => (x as { campo: string }).campo)
        expect(faltas(sem)).not.toContain('vidro')
        expect(faltas({ ...sem, tipologia: 'MAXL-30-001' })).toContain('vidro')
    })
    it('"Falta no motor" não existe mais para o vendedor: obra, e o técnico à parte', () => {
        expect(fraseDaSemCandidata('janela maxim-ar de 1 módulo', [], 'alumínio')).toBe('Não encontrei janela maxim-ar de 1 módulo no catálogo de alumínio: me descreva como ele abre e quantas folhas tem.')
        expect(fraseDosModulosDitos(3, [], 'alumínio')).not.toMatch(/motor|cadastrad/i)
        const lacuna: DecisaoDoPadrao = { motivo: 'LACUNA', esquadria: 'porta de giro de 1 folha', extrasDitos: [], existentes: ['veneziana'], familia: 'alumínio' }
        expect(fraseDoPadraoQueFalta(lacuna)).not.toMatch(/motor|cadastrad/i)
    })
    it('linhasDaDescricao só vale com o mesmo texto antes do "- LINHA X"', () => {
        expect(linhasDaDescricao([{ descricao: 'MAXIM-AR 01 MÓDULO - LINHA 30' }, { descricao: 'MAXIM-AR 01 MÓDULO COM PEITORIL - LINHA SUPREMA' }])).toBeNull()
        expect(linhasDaDescricao([{ descricao: 'A' }, { descricao: 'B' }])).toBeNull()
    })
})
