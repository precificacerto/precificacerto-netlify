/**
 * @jest-environment node
 */
/**
 * PORTÃO — a BL40-JCI201 completa (migração 20261218000100), da planilha de decupagem do WVetro do dono do produto (17/12/2026). O payload vem da
 * MIGRAÇÃO; as variáveis e as fórmulas que a tipologia JÁ TINHA no motor (a "casca", medida em produção em 18/12/2026) entram como estão, com as
 * opções de M e P como a migração as deixa; o cálculo é o avaliador de produção; o gabarito
 * (`fixtures/motor-veza/gabarito-wvetro-bl40-jci201.json`) é o que o WVetro calculou em 1600 x 1400 (FEL 5, FEH 4) e 1200 x 1100 (FEL 0, FEH 0),
 * C=1 M=1 P=1 TI=1: perfis peça a peça e insumos nos DOIS sentidos (±1 mm; ±0,001), e o vidro.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, opcoesDaVariavel, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import gabarito from './fixtures/motor-veza/gabarito-wvetro-bl40-jci201.json'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const SQL = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261218000100_veza_bl40_jci201.sql'), 'utf8')
const p: Record<string, Linha[]> = {}
for (const parte of SQL.split('-- @@LISTA ').slice(1)) {
    const chave = parte.slice(0, parte.indexOf(' '))
    const a = parte.indexOf('$veza$') + '$veza$'.length
    ;(p[chave] ||= []).push(...JSON.parse(parte.slice(a, parte.indexOf('$veza$::jsonb'))))
}
const T = 'BL40-JCI201'
const novaOpcao = (v: string) => [...SQL.matchAll(/SET opcoes = '([^']+)' WHERE motor_id = v_motor AND tipologia = 'BL40-JCI201' AND variavel = '(\w+)'/g)].find((m) => m[2] === v)?.[1] ?? null
// a casca, como está em produção (18/12/2026): as 10 variáveis e as 3 fórmulas da BL40-JCI201
const CASCA = [
    { variavel: 'B', descricao: 'ARREMATE', padrao: '1', condicao: 'sempre', opcoes: '1 = RO-014 [1]' },
    { variavel: 'C', descricao: 'BAGUETE', padrao: '1', condicao: 'sempre', opcoes: '1 = SU-102 (PARA VIDRO ATÉ 6MM) [1]' },
    { variavel: 'M', descricao: 'KITS', padrao: '1', condicao: 'sempre', opcoes: '1 = COM 02 RECOLHEDORES [1]; 2 = COM 1 MOTOR [2]' },
    { variavel: 'P', descricao: 'TIPO DE CAIXA', padrao: '1', condicao: 'sempre', opcoes: '1 = CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM) [1]; 2 = CAIXA 210 MM [2]' },
    { variavel: 'TI', descricao: 'TAMPA INTERNA REDONDA OU QUADRADA', padrao: '1', condicao: 'sempre', opcoes: '1 = TAMPÁ REDONDA [1]' },
    { variavel: 'FEL', descricao: 'FOLGA NA LARGURA PARA ENCAIXE DA ESQUADRIA', padrao: '5', condicao: 'sempre', opcoes: null },
    { variavel: 'FEH', descricao: 'FOLGA NA ALTURA PARA ENCAIXE DA ESQUADRIA', padrao: '4', condicao: 'sempre', opcoes: null },
    { variavel: 'A', descricao: 'CONTRAMARCO', padrao: '1', condicao: 'CMM=1', opcoes: null },
    { variavel: 'Mh', descricao: 'QUANTIDADE DE MÓDULOS/FOLHAS NA HORIZONTAL (entrada)', padrao: '1', condicao: 'sempre', opcoes: null },
    { variavel: 'Mv', descricao: 'QUANTIDADE DE MÓDULOS NA VERTICAL (entrada)', padrao: '1', condicao: 'sempre', opcoes: null },
]
const FORMULAS = [{ variavel: 'LMC', formula: '(L-FEL)' }, { variavel: 'HMC', formula: '(H-FEH)' }, { variavel: 'DCM', formula: '24 / 24' }]
const variaveis = () => [
    ...CASCA.map((v) => ({ ...v, opcoes: novaOpcao(v.variavel) ?? v.opcoes })),
    ...(p.variaveis_da_tipologia ?? []).map((x) => ({ variavel: x.variavel, descricao: x.descricao, padrao: x.padrao, condicao: x.condicao, opcoes: x.opcoes ?? null })),
].map((v) => ({ ...v, condicao_opcoes: null as string | null }))
const tipologia = (): Tipologia => ({
    codigo: T, detalhe: { larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null }, variaveis: variaveis(), formulas: FORMULAS, validacoes: [],
    perfis: (p.perfis ?? []).map((x) => ({ perfil: x.perfil, descricao: x.descricao ?? '', corte: x.corte ?? '', qtd: x.qtd, medida: x.medida, posicao: x.posicao ?? '', esp_vidro: null as string | null, condicao: x.condicao, obs: x.obs })),
    insumos: (p.insumos ?? []).map((x) => ({ insumo: x.insumo, descricao: x.descricao, qtd: x.qtd, condicao: x.condicao ?? 'sempre', esp_vidro: null as string | null, obs: x.obs ?? null })),
    vidros: (p.vidros ?? []).map((x) => ({ vidro: x.vidro, largura: x.largura, altura: x.altura, qtd: x.qtd, fixacao: x.fixacao ?? null, condicao: x.condicao ?? 'sempre', esp_vidro: null as string | null })),
} as unknown as Tipologia)
type Caso = { medida: string; L: number; H: number; esc: Record<string, number>; perfis: [string, number, number][]; insumos: [string, number][]; vidros: number[][] }
const G = gabarito as unknown as Caso[]

describe('VEZA — a BL40-JCI201 completa (planilha de decupagem do WVetro, 17/12/2026)', () => {
    it.each(G.map((g) => [g.medida, g] as const))('%s: perfis, insumos e vidro iguais aos do WVetro, nos dois sentidos', (_m, g) => {
        const r = avaliarTipologia({ tipologia: tipologia(), L_mm: g.L, H_mm: g.H, escolhas: { C: 1, M: 1, P: 1, TI: 1, ...g.esc }, espessura_vidro_mm: 6 })
        if (!('pecas' in r)) throw new Error(r.recusas.map((x) => x.mensagem).join(' | '))
        const motor: [string, number][] = []
        for (const x of r.pecas) for (let i = 0; i < x.quantidade; i++) motor.push([x.codigo, x.comprimento_mm])
        const faltam: string[] = []
        for (const [c, q, mm] of g.perfis) for (let i = 0; i < q; i++) {
            const k = motor.findIndex(([cc, m]) => cc === c && Math.abs(m - mm) <= 1)
            if (k < 0) faltam.push(`${c} ${mm}`); else motor.splice(k, 1)
        }
        expect(faltam).toEqual([])
        expect(motor).toEqual([])
        const sobra = r.insumos.filter((x) => x.quantidade > 0).map((x) => [x.codigo, x.quantidade] as [string, number])
        const faltamI: string[] = []
        for (const [c, q] of g.insumos) {
            const k = sobra.findIndex(([cc, qq]) => cc === c && Math.abs(qq - q) <= 0.001)
            if (k < 0) faltamI.push(`${c} ${q}`); else sobra.splice(k, 1)
        }
        expect(faltamI).toEqual([])
        expect(sobra).toEqual([])
        expect(r.vidros.map((v) => [v.largura_mm, v.altura_mm, v.quantidade])).toEqual(g.vidros)
        expect(r.faltas).toEqual([])
    })

    it('as opções NÃO medidas saem: o motor (M=2) e a caixa 210 (P=2) não são oferecidos, e pedidos recusam', () => {
        expect(novaOpcao('M')).toBe('1 = COM 02 RECOLHEDORES [1]')
        expect(novaOpcao('P')).toBe('1 = CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM) [1]')
        const v = variaveis()
        expect(opcoesDaVariavel(v.find((x) => x.variavel === 'M')!.opcoes)?.map((o) => o.valor)).toEqual([1])
        expect(opcoesDaVariavel(v.find((x) => x.variavel === 'P')!.opcoes)?.map((o) => o.valor)).toEqual([1])
        for (const esc of [{ M: 2 }, { P: 2 }]) {
            const r = avaliarTipologia({ tipologia: tipologia(), L_mm: 1600, H_mm: 1400, escolhas: { C: 1, M: 1, P: 1, TI: 1, ...esc }, espessura_vidro_mm: 6 })
            expect('recusas' in r).toBe(true)
        }
    })

    it('a lista, a série 40 no organograma, uma regra de-para por perfil, a cor fixa, e as fitas em metros', () => {
        expect(p.tipologias.map((x) => [x.tipologia, x.linha])).toEqual([[T, 'VEZA | BELÍSSIMA 40']])
        expect(p.organograma).toEqual([{ linha: 'LINHA 25 (BELÍSSIMA)', serie: '40', tipologia: T, rotulo: `JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER - BELÍSSIMA 40 — ${T}` }])
        expect(p.regras.map((r) => `${r.codigo_wvetro}=${r.codigo}`)).toEqual(p.perfis.map((x) => `${x.perfil}=${x.perfil.replace(/\/VEZA$/, '')}`))
        expect([...new Set(p.perfis.filter((x) => x.cor_fixa).map((x) => x.perfil))].sort()).toEqual(['78-472/VEZA', 'SU-107/VEZA'])
        expect([...new Set(p.insumos.filter((x) => /\/1000$/.test(x.qtd)).map((x) => x.insumo))].sort()).toEqual(['FIT-401/VEZA', 'FIT-410/VEZA', 'FIT-414/VEZA', 'FIT-446/VEZA', 'GUA-006/VEZA'])
        expect(p.variaveis_da_tipologia.map((x) => [x.variavel, x.padrao, x.opcoes ?? null])).toEqual([['PVV', '0', null]])
    })

    it('a migração confere a casca antes, as contagens depois, e não apaga nada', () => {
        expect(SQL).toMatch(/n_perfis = 0 AND n_vidros = 0 AND n_insumos = 0/)
        expect(SQL).toMatch(/regras tem % linhas \(esperado 8143\)\. Nada foi gravado\./)
        expect(SQL).toMatch(/regras tem % linhas \(esperado 8162\)\./)
        const codigo = SQL.split('\n').filter((l) => !l.startsWith('--')).join('\n')
        expect(codigo).not.toMatch(/\b(DELETE|DROP|TRUNCATE)\b/)
    })
})
