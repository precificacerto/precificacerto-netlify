/**
 * @jest-environment node
 */
/**
 * PORTÃO — as 52 tipologias novas do motor VEZA v2 tiradas dos arquivos do WVetro "com fórmulas" (dono do produto, 12/12/2026; migrações
 * 20261212000010, 20261212000020 e 20261212000030). O payload vem das MIGRAÇÕES (a fonte do banco), o cálculo é o avaliador de produção, e o
 * gabarito (`fixtures/motor-veza/gabarito-wvetro-52.json`) é a simulação do WVetro que os arquivos trazem, tipologia a tipologia:
 *   - PERFIS: cada peça casada por código, quantidade e comprimento a ±1 mm (o WVetro arredonda o meio milímetro; o avaliador guarda o exato);
 *   - VIDROS: largura × altura × quantidade;
 *   - INSUMOS: a quantidade de cada código (a fita em metros);
 *   - e nenhuma recusa nem falta em 1500 x 1300, 900 x 2100 e 2400 x 2200.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import gabarito from './fixtures/motor-veza/gabarito-wvetro-52.json'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const LOTES = fs.readdirSync(DIR_DAS_MIGRACOES).filter((f) => /^20261212\d+_veza_tipologias_wvetro_lote_\d+\.sql$/.test(f)).sort()
const p: Record<string, Linha[]> = {}
for (const f of LOTES) {
    const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')
    for (const parte of sql.split('-- @@LISTA ').slice(1)) {
        const chave = parte.slice(0, parte.indexOf(' '))
        const a = parte.indexOf('$veza$') + '$veza$'.length
        ;(p[chave] ||= []).push(...JSON.parse(parte.slice(a, parte.indexOf('$veza$::jsonb'))))
    }
}
const G = gabarito as unknown as Record<string, { L: number; H: number; perfis: [string, number, number][]; vidros: [number, number, number][]; insumos: [string, number][] }>
const da = (k: string, t: string) => (p[k] ?? []).filter((x) => x.tipologia === t)
function tipologia(t: string): Tipologia {
    return {
        codigo: t, detalhe: { larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null },
        variaveis: da('variaveis_da_tipologia', t).map((x) => ({ variavel: x.variavel, descricao: x.descricao, padrao: x.padrao ?? null, condicao: x.condicao, opcoes: x.opcoes ?? null, condicao_opcoes: null as string | null })),
        formulas: da('formulas_da_tipologia', t).map((x) => ({ variavel: x.variavel, formula: x.formula })), validacoes: [],
        perfis: da('perfis', t).map((x) => ({ perfil: x.perfil, descricao: x.descricao ?? '', corte: x.corte ?? '', qtd: x.qtd, medida: x.medida, posicao: x.posicao ?? '', esp_vidro: null as string | null, condicao: x.condicao, obs: x.obs })),
        insumos: da('insumos', t).map((x) => ({ insumo: x.insumo, descricao: x.descricao, qtd: x.qtd, condicao: x.condicao ?? 'sempre', esp_vidro: null as string | null, obs: x.obs ?? null })),
        vidros: da('vidros', t).map((x) => ({ vidro: x.vidro, largura: x.largura, altura: x.altura, qtd: x.qtd, fixacao: x.fixacao ?? null, condicao: x.condicao ?? 'sempre', esp_vidro: null as string | null })),
    } as unknown as Tipologia
}
const calcular = (t: string, L: number, H: number) => avaliarTipologia({ tipologia: tipologia(t), L_mm: L, H_mm: H, espessura_vidro_mm: 6, escolhas: {} })
const TIPOLOGIAS = Object.keys(G)

describe('VEZA — as 52 tipologias dos arquivos do WVetro', () => {
    it('três lotes, 52 tipologias, cada uma com detalhe, tipologia, tempo e regra de-para', () => {
        expect(LOTES).toHaveLength(3)
        expect(TIPOLOGIAS).toHaveLength(52)
        for (const t of TIPOLOGIAS) {
            expect([t, da('detalhes', t).length, da('tipologias', t).length, da('tempos', t).length]).toEqual([t, 1, 1, 1])
            expect((p.regras ?? []).some((r) => r.tipologias.includes(t))).toBe(true)
        }
    })

    it.each(TIPOLOGIAS)('%s: perfis, vidros e insumos iguais à simulação do WVetro', (t) => {
        const g = G[t]
        const r = calcular(t, g.L, g.H)
        if (!('pecas' in r)) throw new Error(r.recusas.map((x) => x.mensagem).join(' | '))
        const unidades = (xs: Array<[string, number, number]>) => {
            const m = new Map<string, number[]>()
            for (const [c, mm, q] of xs) for (let i = 0; i < Math.round(q); i++) m.set(c, [...(m.get(c) ?? []), mm])
            return new Map([...m].map(([c, v]) => [c, v.sort((a, b) => a - b)]))
        }
        const mot = unidades(r.pecas.map((x) => [x.codigo, x.comprimento_mm, x.quantidade]))
        const wv = unidades(g.perfis)
        const dif: string[] = []
        for (const c of new Set([...mot.keys(), ...wv.keys()])) {
            const a = mot.get(c) ?? [], b = wv.get(c) ?? []
            if (a.length !== b.length || a.some((x, i) => Math.abs(x - b[i]) > 1)) dif.push(c)
        }
        expect(dif).toEqual([])
        const vidros = (xs: Array<[number, number, number]>) => xs.map(([l, h, q]) => `${Math.round(l + 1e-6)}x${Math.round(h + 1e-6)}x${q}`).sort()
        expect(vidros(r.vidros.map((v) => [v.largura_mm, v.altura_mm, v.quantidade]))).toEqual(vidros(g.vidros))
        const ins = new Map<string, number>()
        for (const x of r.insumos) ins.set(x.codigo, (ins.get(x.codigo) ?? 0) + x.quantidade)
        const insW = new Map<string, number>()
        for (const [c, q] of g.insumos) insW.set(c, (insW.get(c) ?? 0) + q)
        for (const [c, q] of insW) expect([c, Math.abs((ins.get(c) ?? 0) - q) <= 0.011 * Math.max(1, q)]).toEqual([c, true])
    })

    it.each(TIPOLOGIAS)('%s: calcula sem recusa nem falta em três outras medidas', (t) => {
        for (const [L, H] of [[1500, 1300], [900, 2100], [2400, 2200]]) {
            const r = calcular(t, L, H)
            expect('pecas' in r ? r.faltas.map((f) => f.mensagem) : r.recusas.map((x) => x.mensagem)).toEqual([])
        }
    })
})
