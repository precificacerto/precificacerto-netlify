/**
 * @jest-environment node
 */
/**
 * PORTÃO — as 5 tipologias de fora da 2ª rodada de leituras do WVetro de 15/12/2026 (migração 20261215001000): BELMAX-204, ACOPLE. PVNRIPADO, PCP
 * JUMBO/VEZA, CF e CP. O payload vem da MIGRAÇÃO, o cálculo é o avaliador de produção (com as fórmulas padrão do PCP), e o gabarito
 * (`fixtures/motor-veza/gabarito-wvetro-de-fora-15-12-b.json`) são as 17 leituras do pedido teste 1: o motor reproduz cada uma peça a peça, nos DOIS
 * sentidos (±1 mm; onde só uma peça foi lida, só ela), e os vidros onde foram lidos.
 *   - a variante que o WVetro não testou recusa nomeando QTD_A_LER_NO_WVETRO (nunca some a peça);
 *   - a cor fixa (20261215000800): NATURAL na peça sem pintura; o código sem a cor (NAT);
 *   - o PCP: as 8 fórmulas padrão (T não existe no WVetro e vale 0).
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import gabarito from './fixtures/motor-veza/gabarito-wvetro-de-fora-15-12-b.json'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const ARQUIVO = '20261215001000_veza_tipologias_de_fora_15_12_b.sql'
const p: Record<string, Linha[]> = {}
for (const parte of fs.readFileSync(path.join(DIR_DAS_MIGRACOES, ARQUIVO), 'utf8').split('-- @@LISTA ').slice(1)) {
    const chave = parte.slice(0, parte.indexOf(' '))
    const a = parte.indexOf('$veza$') + '$veza$'.length
    ;(p[chave] ||= []).push(...JSON.parse(parte.slice(a, parte.indexOf('$veza$::jsonb'))))
}
type Caso = { t: string; L: number; H: number; esc: Record<string, number>; perfis: [string, number, number][]; vidros: number[][] | null; so: string[] | null; nome: string }
const G = gabarito as unknown as Caso[]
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
const sem = (c: string) => c.replace(/\/VEZA$/, '')
const TIPOLOGIAS = ['BELMAX-204', 'ACOPLE. PVNRIPADO', 'PCP JUMBO/VEZA', 'PCP JUMBO/VEZA CF', 'PCP JUMBO/VEZA CP']

describe('VEZA — as 5 tipologias de fora da 2ª rodada de leituras do WVetro de 15/12/2026', () => {
    it('uma migração, as 5, cada uma com detalhe, tipologia, tempo e regra de-para', () => {
        expect(new Set((p.tipologias ?? []).map((x) => x.tipologia))).toEqual(new Set(TIPOLOGIAS))
        for (const t of TIPOLOGIAS) {
            expect([t, da('detalhes', t).length, da('tipologias', t).length, da('tempos', t).length]).toEqual([t, 1, 1, 1])
            expect((p.regras ?? []).some((r) => r.tipologias.includes(t))).toBe(true)
        }
    })

    it.each(G.map((g) => [g.nome, g] as const))('%s: igual à leitura do WVetro, nos dois sentidos', (_n, g) => {
        const r = avaliarTipologia({ tipologia: tipologia(g.t), L_mm: g.L, H_mm: g.H, escolhas: g.esc, espessura_vidro_mm: 6 })
        if (!('pecas' in r)) throw new Error(r.recusas.map((x) => x.mensagem).join(' | '))
        let motor: [string, number][] = []
        for (const x of r.pecas) for (let i = 0; i < x.quantidade; i++) motor.push([sem(x.codigo), x.comprimento_mm])
        if (g.so) motor = motor.filter(([c]) => g.so!.includes(c))
        const faltam: string[] = []
        for (const [c, q, mm] of g.perfis) for (let i = 0; i < q; i++) {
            const k = motor.findIndex(([cc, m]) => cc === c && Math.abs(m - mm) <= 1)
            if (k < 0) faltam.push(`${c} ${mm}`); else motor.splice(k, 1)
        }
        expect(faltam).toEqual([])
        expect(motor).toEqual([])
        if (g.vidros) {
            const vidros = (xs: number[][]) => xs.map(([l, h, q]) => `${q}x${Math.round(l)}x${Math.round(h)}`).sort()
            expect(vidros(r.vidros.map((v) => [v.largura_mm, v.altura_mm, v.quantidade]))).toEqual(vidros(g.vidros))
        }
    })

    it.each([
        ['BELMAX-204', { C: 1, D: 2, M: 500, N: 2 }],
        ['ACOPLE. PVNRIPADO', { C: 1, T: 1, V: 2 }],
        ['PCP JUMBO/VEZA', { LB: 2, K: 1 }],
        ['PCP JUMBO/VEZA CF', { R: 500, LB: 3, K: 1 }],
        ['PCP JUMBO/VEZA CP', { F: 800, LB: 2, K: 1 }],
    ] as const)('%s na variante que o WVetro não testou (%j): recusa nomeando QTD_A_LER_NO_WVETRO', (t, esc) => {
        const r = avaliarTipologia({ tipologia: tipologia(t), L_mm: 3000, H_mm: 2200, escolhas: esc as Record<string, number>, espessura_vidro_mm: 6 })
        expect('recusas' in r ? r.recusas.map((x) => x.variavel) : []).toContain('QTD_A_LER_NO_WVETRO')
    })

    it('a cor fixa: NATURAL na peça sem pintura, e mais nenhuma; nenhum código com a cor (NAT/AM)', () => {
        const fixas = new Set((p.perfis ?? []).filter((x) => x.cor_fixa).map((x) => `${sem(x.perfil)}=${x.cor_fixa}`))
        expect([...fixas].sort()).toEqual(['CL-006=NATURAL', 'CL-011=NATURAL', 'VRA-009=NATURAL'])
        for (const x of p.perfis ?? []) if (/^(CL-006|CL-011|VRA-009)(\/VEZA)?$/.test(x.perfil)) expect([x.perfil, x.cor_fixa]).toEqual([x.perfil, 'NATURAL'])
        expect((p.perfis ?? []).filter((x) => /\s(AM|NAT)$/.test(x.perfil)).map((x) => x.perfil)).toEqual([])
    })

    it('o PCP: as 8 fórmulas padrão nas três, e T = 0 (não existe no WVetro)', () => {
        for (const t of ['PCP JUMBO/VEZA', 'PCP JUMBO/VEZA CF', 'PCP JUMBO/VEZA CP']) {
            expect(da('formulas_da_tipologia', t).map((x) => `${x.variavel}=${x.formula}`)).toEqual(['HFOL=(H-FEH-130)', 'HMC=(H-FEH)', 'LFOL=(L-FEL-470)', 'LMC=(L-FEL-20)',
                'LRV=(L-FEL-570)', 'PASSO=IIF(LB=1,150,IIF(LB=2,145,IIF(LB=3,100,IIF(LB=4,155,210))))', 'TRAV=TRUNC((L-FEL-470)/1000)', 'T=0'])
        }
    })

    it('a altura da maxim-ar (M, BELMAX-204) entra sem padrão: o agente pergunta', () => {
        expect(da('variaveis_da_tipologia', 'BELMAX-204').find((x) => x.variavel === 'M')?.padrao ?? null).toBeNull()
    })
})
