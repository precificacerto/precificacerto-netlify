/**
 * @jest-environment node
 */
/**
 * PORTÃO — as 8 tipologias BL40 PORTA INTEGRADA (migração 20261217000100), da planilha de decupagem do WVetro do dono do produto (17/12/2026).
 * O payload vem da MIGRAÇÃO, o cálculo é o avaliador de produção, e o gabarito (`fixtures/motor-veza/gabarito-wvetro-bl40-porta-integrada.json`)
 * é o que o WVetro calculou: os perfis e os insumos em 1100 x 2100 (FEL 5, FEH 4, C=1 D=1 M=1 TI=1), peça a peça e nos DOIS sentidos
 * (±1 mm; o insumo ±0,001), e os vidros nas duas medidas (1100 x 2100 e 1000 x 1900 com FEL 0 FEH 0).
 *   - as fitas, a guarnição e a tela em METROS (a fórmula do WVetro dá mm);
 *   - os limites da tela "Altera Medida" (largura 1200 ou 3600, altura 2320; sem mínimo);
 *   - A, B, CMM, ARR e PVV em 0 e sem opções (o agente não os pergunta).
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import gabarito from './fixtures/motor-veza/gabarito-wvetro-bl40-porta-integrada.json'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const ARQUIVO = '20261217000100_veza_bl40_porta_integrada.sql'
const SQL = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, ARQUIVO), 'utf8')
const p: Record<string, Linha[]> = {}
for (const parte of SQL.split('-- @@LISTA ').slice(1)) {
    const chave = parte.slice(0, parte.indexOf(' '))
    const a = parte.indexOf('$veza$') + '$veza$'.length
    ;(p[chave] ||= []).push(...JSON.parse(parte.slice(a, parte.indexOf('$veza$::jsonb'))))
}
type Caso = { t: string; perfis: [string, number, number][]; insumos: [string, number][]; vidros: Record<string, [number, number, number][]> }
const G = gabarito as unknown as Caso[]
const da = (k: string, t: string) => (p[k] ?? []).filter((x) => x.tipologia === t)
function tipologia(t: string): Tipologia {
    return {
        codigo: t, detalhe: { larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null },
        variaveis: da('variaveis_da_tipologia', t).map((x) => ({ variavel: x.variavel, descricao: x.descricao, padrao: x.padrao ?? null, condicao: x.condicao, opcoes: x.opcoes ?? null, condicao_opcoes: null as string | null })),
        formulas: [], validacoes: [],
        perfis: da('perfis', t).map((x) => ({ perfil: x.perfil, descricao: x.descricao ?? '', corte: x.corte ?? '', qtd: x.qtd, medida: x.medida, posicao: x.posicao ?? '', esp_vidro: null as string | null, condicao: x.condicao, obs: x.obs })),
        insumos: da('insumos', t).map((x) => ({ insumo: x.insumo, descricao: x.descricao, qtd: x.qtd, condicao: x.condicao ?? 'sempre', esp_vidro: null as string | null, obs: x.obs ?? null })),
        vidros: da('vidros', t).map((x) => ({ vidro: x.vidro, largura: x.largura, altura: x.altura, qtd: x.qtd, fixacao: x.fixacao ?? null, condicao: x.condicao ?? 'sempre', esp_vidro: null as string | null })),
    } as unknown as Tipologia
}
const TIPOLOGIAS = ['BL40-PCI200', 'BL40-PCI201', 'BL40-PCI202', 'BL40-PCI203', 'BL40-PCI400', 'BL40-PCI401', 'BL40-PCI402', 'BL40-PCI403']
const LEITURA = { C: 1, D: 1, M: 1, TI: 1 }
const avaliar = (t: string, L: number, H: number, esc: Record<string, number>) => {
    const r = avaliarTipologia({ tipologia: tipologia(t), L_mm: L, H_mm: H, escolhas: esc, espessura_vidro_mm: 6 })
    if (!('pecas' in r)) throw new Error(r.recusas.map((x) => x.mensagem).join(' | '))
    return r
}

describe('VEZA — as 8 tipologias BL40 porta integrada (planilha de decupagem do WVetro, 17/12/2026)', () => {
    it('as 8, cada uma com detalhe, tipologia, tempo, organograma (Belíssima 40) e uma regra de-para por perfil', () => {
        expect(G.map((g) => g.t)).toEqual(TIPOLOGIAS)
        expect((p.tipologias ?? []).map((x) => x.tipologia)).toEqual(TIPOLOGIAS)
        for (const t of TIPOLOGIAS) {
            expect([t, da('detalhes', t).length, da('tempos', t).length, da('organograma', t).length]).toEqual([t, 1, 1, 1])
            expect(da('organograma', t)[0]).toMatchObject({ linha: 'LINHA 25 (BELÍSSIMA)', serie: '40' })
            const perfis = da('perfis', t)
            const regras = (p.regras ?? []).filter((r) => r.tipologias.includes(t))
            expect(regras.map((r) => `${r.codigo_wvetro}=${r.codigo}`)).toEqual(perfis.map((x) => `${x.perfil}=${x.perfil.replace(/\/VEZA$/, '')}`))
            expect(da('tipologias', t)[0].n_regras).toBe(regras.length)
        }
        expect([p.perfis.length, p.insumos.length, p.vidros.length]).toEqual([497, 246, 10])
    })

    it.each(G.map((g) => [g.t, g] as const))('%s: perfis e insumos iguais aos do WVetro em 1100 x 2100, nos dois sentidos', (_t, g) => {
        const r = avaliar(g.t, 1100, 2100, { ...LEITURA })
        const motor: [string, number][] = []
        for (const x of r.pecas) for (let i = 0; i < x.quantidade; i++) motor.push([x.codigo, x.comprimento_mm])
        const faltam: string[] = []
        for (const [c, q, mm] of g.perfis) for (let i = 0; i < q; i++) {
            const k = motor.findIndex(([cc, m]) => cc === c && Math.abs(m - mm) <= 1)
            if (k < 0) faltam.push(`${c} ${mm}`); else motor.splice(k, 1)
        }
        expect(faltam).toEqual([])
        expect(motor).toEqual([])
        const insumos = r.insumos.filter((x) => x.quantidade > 0).map((x) => [x.codigo, x.quantidade] as [string, number])
        const sobra = [...insumos]
        const faltamI: string[] = []
        for (const [c, q] of g.insumos) {
            const k = sobra.findIndex(([cc, qq]) => cc === c && Math.abs(qq - q) <= 0.001)
            if (k < 0) faltamI.push(`${c} ${q}`); else sobra.splice(k, 1)
        }
        expect(faltamI).toEqual([])
        expect(sobra).toEqual([])
        expect(r.faltas).toEqual([])
    })

    it.each(G.flatMap((g) => Object.entries(g.vidros).map(([m, v]) => [g.t, m, v] as const)))('%s: o vidro em %s, igual ao do WVetro', (t, m, v) => {
        const [L, H] = m.split('x').map(Number)
        const esc = m === '1000x1900' ? { ...LEITURA, FEL: 0, FEH: 0 } : { ...LEITURA }
        const r = avaliar(t, L, H, esc)
        const fmt = (xs: number[][]) => xs.map(([l, h, q]) => `${q}x${l}x${h}`).sort()
        expect(fmt(r.vidros.map((x) => [x.largura_mm, x.altura_mm, x.quantidade]))).toEqual(fmt(v))
    })

    it.each(TIPOLOGIAS)('%s com motor (M=2, variante não testada no WVetro): sai o recolhedor e o eixo 78-472, entram o motor e o eixo MN-015', (t) => {
        const r = avaliar(t, 1100, 2100, { ...LEITURA, M: 2 })
        const perfis = new Set(r.pecas.map((x) => x.codigo)), insumos = new Set(r.insumos.filter((x) => x.quantidade > 0).map((x) => x.codigo))
        expect([perfis.has('78-472/VEZA'), perfis.has('IV-013/VEZA'), perfis.has('MN-015/VEZA')]).toEqual([false, false, true])
        expect([insumos.has('REC-120/VEZA'), insumos.has('MOTOR-01/VEZA')]).toEqual([false, true])
    })

    it('as fitas, a guarnição e a tela em metros (a fórmula do WVetro dá mm), e nenhum outro insumo dividido', () => {
        const divididos = new Set(p.insumos.filter((x) => /\/1000$/.test(x.qtd)).map((x) => x.insumo))
        expect([...divididos].sort()).toEqual(['FIT-401/VEZA', 'FIT-410/VEZA', 'FIT-414/VEZA', 'FIT-446/VEZA', 'GUA-006/VEZA', 'TELA/VEZA'])
        for (const x of p.insumos) if (divididos.has(x.insumo)) expect([x.insumo, x.qtd]).toEqual([x.insumo, expect.stringMatching(/\/1000$/)])
    })

    it('os limites da tela "Altera Medida": largura 1200 (PCI200 a PCI203) ou 3600 (PCI400 a PCI403), altura 2320, sem mínimo', () => {
        expect(p.detalhes.map((d) => [d.tipologia, d.larg_min_mm ?? null, d.larg_max_mm, d.alt_min_mm ?? null, d.alt_max_mm, d.tipo])).toEqual(
            TIPOLOGIAS.map((t) => [t, null, /PCI2/.test(t) ? 1200 : 3600, null, 2320, 'Porta']))
        for (const d of p.detalhes) expect(d.descricao).toMatch(/^PORTA INTEGRADA .* - BELÍSSIMA 40$/)
    })

    it('A, B, CMM, ARR e PVV ficam 0 e sem opções; C, D, M e TI com opções e padrão 1', () => {
        for (const t of TIPOLOGIAS) {
            const v = Object.fromEntries(da('variaveis_da_tipologia', t).map((x) => [x.variavel, [x.padrao, x.opcoes ?? null]]))
            for (const n of ['A', 'B', 'CMM', 'ARR', 'PVV']) expect([t, n, v[n]]).toEqual([t, n, ['0', null]])
            for (const n of ['C', 'D', 'M', 'TI']) expect([t, n, v[n][0], typeof v[n][1]]).toEqual([t, n, '1', 'string'])
        }
    })

    it('a cor fixa: NATURAL só no eixo 78-472 e no SU-107, como a planilha diz', () => {
        expect([...new Set(p.perfis.filter((x) => x.cor_fixa).map((x) => `${x.perfil}=${x.cor_fixa}`))].sort()).toEqual(['78-472/VEZA=NATURAL', 'SU-107/VEZA=NATURAL'])
    })

    it('a migração confere as contagens de 17/12/2026 antes e as de depois, e não apaga nada', () => {
        expect(SQL).toMatch(/regras tem % linhas \(esperado 7646\)\. Nada foi gravado\./)
        expect(SQL).toMatch(/regras tem % linhas \(esperado 8143\)\./)
        const codigo = SQL.split('\n').filter((l) => !l.startsWith('--')).join('\n')
        expect(codigo).toMatch(/\bINSERT INTO\b/)
        expect(codigo).not.toMatch(/\b(DELETE|DROP|TRUNCATE)\b/)
    })
})
