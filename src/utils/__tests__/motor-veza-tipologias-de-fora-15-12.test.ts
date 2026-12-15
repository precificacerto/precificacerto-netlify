/**
 * @jest-environment node
 */
/**
 * PORTÃO — as 5 tipologias de fora carregadas com as leituras do WVetro de 15/12/2026 (migração 20261215000900): PCI403CT, BELMAX-200, ROMAX-200,
 * ACOPLE. PVN02 LBA e BL65-PCI201. O payload vem da MIGRAÇÃO, o cálculo é o avaliador de produção, e o gabarito
 * (`fixtures/motor-veza/gabarito-wvetro-de-fora-15-12.json`) são as 14 leituras do pedido teste 1: o motor reproduz cada uma peça a peça, nos DOIS
 * sentidos (±1 mm, nenhuma a menos e nenhuma a mais — na BL65 de 2400, o 2º corte da SU-102 não foi lido), e os vidros onde foram lidos.
 *   - a variante que o WVetro não testou recusa nomeando QTD_A_LER_NO_WVETRO (nunca some a peça);
 *   - a cor fixa (20261215000800): NATURAL na peça sem pintura, ANODIZADO FOSCO na MR-2076; o código sem a cor (AM/NAT);
 *   - a PCI403CT sem o eixo 78-472 (dono do produto, 15/12/2026).
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import gabarito from './fixtures/motor-veza/gabarito-wvetro-de-fora-15-12.json'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const ARQUIVO = '20261215000900_veza_tipologias_de_fora_15_12.sql'
const p: Record<string, Linha[]> = {}
for (const parte of fs.readFileSync(path.join(DIR_DAS_MIGRACOES, ARQUIVO), 'utf8').split('-- @@LISTA ').slice(1)) {
    const chave = parte.slice(0, parte.indexOf(' '))
    const a = parte.indexOf('$veza$') + '$veza$'.length
    ;(p[chave] ||= []).push(...JSON.parse(parte.slice(a, parte.indexOf('$veza$::jsonb'))))
}
type Caso = { t: string; L: number; H: number; esc: Record<string, number>; perfis: [string, number, number][]; vidros: number[][] | null; parcial: boolean; nome: string }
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
const sem = (c: string) => c.replace(/\/VEZA$/, '')
const TIPOLOGIAS = ['PCI403CT', 'BELMAX-200', 'ROMAX-200', 'ACOPLE. PVN02 LBA', 'BL65-PCI201']

describe('VEZA — as 5 tipologias de fora, com as leituras do WVetro de 15/12/2026', () => {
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
        const motor: [string, number][] = []
        for (const x of r.pecas) for (let i = 0; i < x.quantidade; i++) motor.push([sem(x.codigo), x.comprimento_mm])
        const faltam: string[] = []
        for (const [c, q, mm] of g.perfis) for (let i = 0; i < q; i++) {
            const k = motor.findIndex(([cc, m]) => cc === c && Math.abs(m - mm) <= 1)
            if (k < 0) faltam.push(`${c} ${mm}`); else motor.splice(k, 1)
        }
        expect(faltam).toEqual([])
        expect(motor.filter(([c]) => !(g.parcial && c === 'SU-102'))).toEqual([])
        if (g.vidros) {
            const vidros = (xs: number[][]) => xs.map(([l, h, q]) => `${q}x${Math.round(l)}x${Math.round(h)}`).sort()
            expect(vidros(r.vidros.map((v) => [v.largura_mm, v.altura_mm, v.quantidade]))).toEqual(vidros(g.vidros))
        }
    })

    it.each([
        ['BELMAX-200', { P: 2, N: 2, F: 500 }],
        ['ROMAX-200', { C: 1, D: 1, M: 3, N: 2, P: 500 }],
        ['ACOPLE. PVN02 LBA', { C: 1, LB: 2, T: 1 }],
    ] as const)('%s na variante que o WVetro não testou (%j): recusa nomeando QTD_A_LER_NO_WVETRO', (t, esc) => {
        const r = avaliarTipologia({ tipologia: tipologia(t), L_mm: 3380, H_mm: 1500, escolhas: esc as Record<string, number>, espessura_vidro_mm: 6 })
        expect('recusas' in r ? r.recusas.map((x) => x.variavel) : []).toContain('QTD_A_LER_NO_WVETRO')
    })

    it('a cor fixa: NATURAL na peça sem pintura, ANODIZADO FOSCO na MR-2076, e mais nenhuma', () => {
        const fixas = new Set((p.perfis ?? []).filter((x) => x.cor_fixa).map((x) => `${sem(x.perfil)}=${x.cor_fixa}`))
        expect([...fixas].sort()).toEqual(['78-472=NATURAL', 'CL-006=NATURAL', 'CL-011=NATURAL', 'MR-2076=ANODIZADO FOSCO', 'SU-107=NATURAL', 'VRA-009=NATURAL'])
        for (const x of p.perfis ?? []) if (/^(CL-006|CL-011|VRA-009|78-472|SU-107)(\/VEZA)?$/.test(x.perfil)) expect([x.perfil, x.cor_fixa]).toEqual([x.perfil, 'NATURAL'])
    })

    it('nenhum código com a cor (AM/NAT), e a PCI403CT sem o eixo 78-472', () => {
        expect((p.perfis ?? []).filter((x) => /\s(AM|NAT)$/.test(x.perfil)).map((x) => x.perfil)).toEqual([])
        expect(da('perfis', 'PCI403CT').filter((x) => x.perfil.startsWith('78-472'))).toEqual([])
        expect(da('perfis', 'BL65-PCI201').filter((x) => x.perfil.startsWith('78-472')).length).toBe(1)
    })

    it('a altura da bandeira entra sem padrão (F na BELMAX-200, P na ROMAX-200): o agente pergunta', () => {
        expect(da('variaveis_da_tipologia', 'BELMAX-200').find((x) => x.variavel === 'F')?.padrao ?? null).toBeNull()
        expect(da('variaveis_da_tipologia', 'ROMAX-200').find((x) => x.variavel === 'P')?.padrao ?? null).toBeNull()
    })
})
