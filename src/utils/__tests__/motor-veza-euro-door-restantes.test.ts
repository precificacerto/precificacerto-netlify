/**
 * @jest-environment node
 */
/**
 * PORTÃO — as 83 tipologias da Linha 45 Euro Door que ficaram de fora do #532 (migrações 20261215000100 a 20261215000600, 6 lotes), com a leitura
 * de cada tipologia no WVetro de 14/12/2026 (Linha VEZA | EURODOOR, pedido teste 51). O payload vem das MIGRAÇÕES, o cálculo é o avaliador de produção,
 * e o gabarito (`fixtures/motor-veza/gabarito-wvetro-euro-door-83.json`) é o comprimento de cada perfil sem condição como o WVetro o calculou no teste,
 * na medida do teste (L, H e, onde há, a altura do peitoril P/F digitada no teste).
 *   - a leitura do WVetro: CR, MA, NYL800 e NYL900 não existem na Euro Door; onde o arquivo punha as opções do reforço no P, elas são o G, e o P é a
 *     altura digitada; R é a roldana de 200/350 kg por folha;
 *   - nenhuma recusa em 800 x 1200, 1500 x 1300, 900 x 2100, 2400 x 2200 e 3600 x 2400 (P e F digitados em 45% da altura).
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import gabarito from './fixtures/motor-veza/gabarito-wvetro-euro-door-83.json'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const LOTES = fs.readdirSync(DIR_DAS_MIGRACOES).filter((f) => /^20261215000[1-6]00_veza_euro_door_lote_[1-6]\.sql$/.test(f)).sort()
const p: Record<string, Linha[]> = {}
for (const f of LOTES) {
    const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')
    for (const parte of sql.split('-- @@LISTA ').slice(1)) {
        const chave = parte.slice(0, parte.indexOf(' '))
        const a = parte.indexOf('$veza$') + '$veza$'.length
        ;(p[chave] ||= []).push(...JSON.parse(parte.slice(a, parte.indexOf('$veza$::jsonb'))))
    }
}
const G = gabarito as unknown as Record<string, { L: number; H: number; P?: number; comprimentos: [string, number][] }>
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
/** A altura digitada (P ou F sem opções): o vendedor a diz; sem padrão no motor, o teste a dá. */
const digitadas = (t: string) => da('variaveis_da_tipologia', t).filter((x) => (x.variavel === 'P' || x.variavel === 'F') && !x.opcoes).map((x) => x.variavel as string)
const calcular = (t: string, L: number, H: number, P: number) =>
    avaliarTipologia({ tipologia: tipologia(t), L_mm: L, H_mm: H, espessura_vidro_mm: 8, escolhas: Object.fromEntries(digitadas(t).map((v) => [v, P])) })
const TIPOLOGIAS = Object.keys(G)
/** As 6 em que o arquivo do WVetro punha as opções do reforço na variável P (a leitura de 14/12/2026 diz que são o G). */
const P_ERA_G = ['JC230', 'JC232', 'JC432', 'JCP310', 'JCP610', 'PCB310']

describe('VEZA — as 83 tipologias restantes da Euro Door', () => {
    it('6 lotes, 83 tipologias, cada uma com detalhe, tipologia, tempo e regra de-para', () => {
        expect(LOTES).toHaveLength(6)
        expect(TIPOLOGIAS).toHaveLength(83)
        expect(new Set((p.tipologias ?? []).map((x) => x.tipologia))).toEqual(new Set(TIPOLOGIAS))
        for (const t of TIPOLOGIAS) {
            expect([t, da('detalhes', t).length, da('tipologias', t).length, da('tempos', t).length]).toEqual([t, 1, 1, 1])
            expect((p.regras ?? []).some((r) => r.tipologias.includes(t))).toBe(true)
        }
    })

    it('a leitura do WVetro: nenhuma variável nem condição com CR, MA, NYL800 ou NYL900', () => {
        const citam = (s: unknown) => /\b(CR|MA|NYL800|NYL900)\s*=/.test(String(s ?? ''))
        expect((p.insumos ?? []).filter((x) => citam(x.condicao)).map((x) => `${x.tipologia} ${x.insumo}`)).toEqual([])
        expect((p.variaveis_da_tipologia ?? []).filter((x) => ['CR', 'MA', 'NYL800', 'NYL900'].includes(x.variavel)).map((x) => x.tipologia)).toEqual([])
    })

    it('o reforço é o G, e o P é a altura digitada, nas 6 em que o arquivo os trocava', () => {
        for (const t of P_ERA_G) {
            const g = da('variaveis_da_tipologia', t).find((x) => x.variavel === 'G')
            const pp = da('variaveis_da_tipologia', t).find((x) => x.variavel === 'P')
            expect([t, g?.padrao, /^1 = SEM REFORÇO\b/.test(g?.opcoes ?? ''), /; 2 = COM REFORÇO MR-2100\b/.test(g?.opcoes ?? '')]).toEqual([t, '1', true, true])
            expect([t, pp?.padrao ?? null, pp?.opcoes ?? null]).toEqual([t, null, null])
        }
    })

    it('R é a roldana de 200/350 kg por folha, e a ROL-19808 só entra com R=2', () => {
        const r = new Set((p.variaveis_da_tipologia ?? []).filter((x) => x.variavel === 'R').map((x) => x.opcoes))
        expect([...r]).toEqual(['1 = ROLDANA 200 KG POR FOLHA [1]; 2 = ROLDANA 350 KG POR FOLHA [2]'])
        expect(new Set((p.insumos ?? []).filter((x) => x.insumo === 'ROL-19808').map((x) => x.condicao))).toEqual(new Set(['(R=2)']))
    })

    it.each(TIPOLOGIAS)('%s: igual à leitura do teste do WVetro', (t) => {
        const g = G[t]
        const r = calcular(t, g.L, g.H, g.P ?? 1000)
        if (!('pecas' in r)) throw new Error(r.recusas.map((x) => x.mensagem).join(' | '))
        expect(g.comprimentos.length).toBeGreaterThanOrEqual(3)
        const sobra = r.pecas.map((x) => [x.codigo, x.comprimento_mm] as [string, number])
        const faltam: string[] = []
        for (const [c, mm] of g.comprimentos) {
            const i = sobra.findIndex(([cc, m]) => cc === c && Math.abs(m - mm) <= 1)
            if (i < 0) faltam.push(`${c} ${mm}`); else sobra.splice(i, 1)
        }
        expect(faltam).toEqual([])
    })

    it.each(TIPOLOGIAS)('%s: calcula sem recusa em cinco medidas', (t) => {
        for (const [L, H] of [[800, 1200], [1500, 1300], [900, 2100], [2400, 2200], [3600, 2400]]) {
            const r = calcular(t, L, H, Math.round(H * 0.45))
            expect('pecas' in r ? [] : r.recusas.map((x) => x.mensagem)).toEqual([])
        }
    })
})

describe('PCT406 — a condição do PAR4265N corrigida (migração 20261215000700)', () => {
    const correcao = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261215000700_pct406_condicao_pvv.sql'), 'utf8')
    const nova = /SET condicao = '([^']*)'/.exec(correcao)?.[1]
    const calcularPCT406 = (condicao: string) => {
        const tip = tipologia('PCT406')
        const ins = (tip.insumos ?? []).map((x) => (x.insumo === 'PAR4265N' ? { ...x, condicao } : x))
        return avaliarTipologia({ tipologia: { ...tip, insumos: ins }, L_mm: 2400, H_mm: 2200, espessura_vidro_mm: 8, escolhas: {} })
    }
    it('a carga trouxe "(PVV-0)", e a correção grava "(PVV=0)", como na PCT406CT', () => {
        expect(da('insumos', 'PCT406').filter((x) => x.insumo === 'PAR4265N').map((x) => x.condicao)).toEqual(['(PVV-0)'])
        expect(da('insumos', 'PCT406CT').filter((x) => x.insumo === 'PAR4265N').map((x) => x.condicao)).toEqual(['(PVV=0)'])
        expect(nova).toBe('(PVV=0)')
    })
    it('com a correção, os 20 parafusos entram e a falta some', () => {
        const antes = calcularPCT406('(PVV-0)')
        const depois = calcularPCT406(nova as string)
        if (!('pecas' in antes) || !('pecas' in depois)) throw new Error('recusa')
        expect(antes.faltas.map((f) => f.codigo)).toContain('PAR4265N')
        expect(depois.faltas.map((f) => f.codigo)).not.toContain('PAR4265N')
        expect(depois.insumos.filter((x) => x.codigo === 'PAR4265N').map((x) => x.quantidade)).toEqual([20])
    })
})
