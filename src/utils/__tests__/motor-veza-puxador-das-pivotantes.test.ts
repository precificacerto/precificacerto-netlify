/**
 * @jest-environment node
 */
/**
 * PORTÃO — o puxador e o rolete nas pivotantes do motor VEZA (migração 20261214000100; dono do produto, 14/12/2026): "o padrão é o rolete 1710 [...]
 * a 4910 [...] muito raramente [...] O puxador [...] é a unidade do par. O puxador sempre anda em par." A pivotante é a L30-PPILB-020 e a
 * L30-PV201ST como estavam em produção em 14/12/2026 (`fixtures/motor-veza/pivotantes-14-12-2026.json`), com as linhas que a MIGRAÇÃO acrescenta
 * (lidas do SQL, a mesma fonte do banco) e a condição nova da FRA-323. O cálculo é o avaliador de produção.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import base from './fixtures/motor-veza/pivotantes-14-12-2026.json'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const SQL = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261214000100_puxador_e_rolete_das_pivotantes.sql'), 'utf8')
/** As tuplas ('<tipologia>', ...) dos VALUES da migração: 5 campos = variável, 6 = insumo. */
function tuplas(t: string): string[][] {
    const re = new RegExp(`\\('${t.replace(/[-]/g, '\\-')}', ((?:'(?:[^']|'')*'|NULL)(?:, (?:'(?:[^']|'')*'|NULL))*)\\)`, 'g')
    return ([...SQL.matchAll(re)].map((m) => [t, ...[...m[1].matchAll(/'((?:[^']|'')*)'|NULL/g)].map((x) => (x[1] === undefined ? null : x[1].replace(/''/g, "'")))]) as string[][])
        // só as linhas de VALUES (a variável começa por FPP/TPX/RLT; o insumo, pelo código) — não a lista das 11 tipologias do IN (...)
        .filter((x) => (x.length === 5 && ['FPP', 'TPX', 'RLT'].includes(x[1])) || (x.length === 6 && /^(ROLETE-|\d{5}$)/.test(x[1])))
}
function tipologia(t: string): Tipologia {
    const b = base as unknown as Record<string, Linha[]>
    const da = (k: string) => b[k].filter((x) => x.tipologia === t)
    const novas = tuplas(t)
    const variaveis = [...da('variavel'), ...novas.filter((x) => x.length === 5).map(([, variavel, descricao, padrao, opcoes]) => ({ variavel, descricao, padrao, opcoes, condicao: 'sempre' }) as Linha)]
    const insumos = [
        ...da('insumo').map((x) => (x.insumo === 'FRA-323/VEZA' ? { ...x, condicao: x.condicao === 'sempre' ? '(FPP=2)' : `${x.condicao} and (FPP=2)` } : x)),
        ...novas.filter((x) => x.length === 6).map(([, insumo, descricao, qtd, condicao]) => ({ insumo, descricao, qtd, condicao }) as Linha),
    ]
    return {
        codigo: t, detalhe: { larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null },
        variaveis: variaveis.map((x) => ({ variavel: x.variavel, descricao: x.descricao, padrao: x.padrao ?? null, condicao: x.condicao ?? 'sempre', opcoes: x.opcoes ?? null, condicao_opcoes: x.condicao_opcoes ?? null })),
        formulas: da('formula').map((x) => ({ variavel: x.variavel, formula: x.formula })), validacoes: [],
        perfis: da('perfil').map((x) => ({ perfil: x.perfil, descricao: x.descricao ?? '', corte: x.corte ?? '', qtd: x.qtd, medida: x.medida, posicao: x.posicao ?? '', esp_vidro: x.esp_vidro ?? null, condicao: x.condicao, obs: x.obs ?? null })),
        insumos: insumos.map((x) => ({ insumo: x.insumo, descricao: x.descricao, qtd: x.qtd, condicao: x.condicao ?? 'sempre', esp_vidro: x.esp_vidro ?? null, obs: x.obs ?? null })),
        vidros: [],
    } as unknown as Tipologia
}
const calcular = (t: string, escolhas: Record<string, number>) => {
    const r = avaliarTipologia({ tipologia: tipologia(t), L_mm: 1000, H_mm: 2300, espessura_vidro_mm: 6, escolhas })
    if (!('pecas' in r)) throw new Error(r.recusas.map((x) => x.mensagem).join(' | '))
    return r
}
const insumos = (t: string, escolhas: Record<string, number>) => Object.fromEntries(calcular(t, escolhas).insumos.map((x) => [x.codigo, x.quantidade]))

describe('o puxador e o rolete das pivotantes VEZA', () => {
    it('a migração traz as 3 variáveis e os 11 insumos (2 roletes + 9 puxadores) em cada uma das 11 pivotantes', () => {
        expect(tuplas('L30-PPILB-020').map((x) => x.length).sort()).toEqual([...Array(3).fill(5), ...Array(11).fill(6)].sort())
        expect((SQL.match(/\('L42-PPVLB-030', 'TPX'/g) ?? []).length).toBe(1)
    })

    it('padrão (rolete + puxador, rolete 1710) com o puxador de 1000 mm: 1 par Perfix 22039, 1 rolete 1710, e a FRA-323 sai', () => {
        const i = insumos('L30-PPILB-020', { TPX: 1000 })
        expect([i['22039'], i['ROLETE-1710'], i['ROLETE-4910'], i['FRA-323/VEZA']]).toEqual([1, 1, undefined, undefined])
        expect(Object.keys(i).filter((c) => /^2\d{4}$/.test(c))).toEqual(['22039'])
    })

    it('o rolete 4910 só quando informado (RLT = 2)', () => {
        const i = insumos('L30-PPILB-020', { TPX: 1200, RLT: 2 })
        expect([i['22053'], i['ROLETE-4910'], i['ROLETE-1710']]).toEqual([1, 1, undefined])
    })

    it('fechadura com maçaneta (FPP = 2): a FRA-323 volta, sem puxador e sem rolete', () => {
        const i = insumos('L30-PPILB-020', { FPP: 2 })
        expect([i['FRA-323/VEZA'], i['ROLETE-1710'], i['22039']]).toEqual([1, undefined, undefined])
    })

    it('sem o tamanho do puxador nenhum puxador entra, e as 9 linhas dele viram falta nomeada — nunca um puxador escolhido sozinho', () => {
        const r = calcular('L30-PPILB-020', {})
        expect(r.insumos.filter((x) => /^2\d{4}$/.test(x.codigo))).toEqual([])
        expect(r.faltas.filter((f) => /^2\d{4}$/.test(f.codigo) && /TPX/.test(f.mensagem))).toHaveLength(9)
        expect(r.insumos.map((x) => x.codigo)).toContain('ROLETE-1710')
    })

    it('a pivotante de 2 folhas leva 2 pares de puxador e 1 rolete', () => {
        const i = insumos('L30-PV201ST', { TPX: 2000 })
        expect([i['22466'], i['ROLETE-1710']]).toEqual([2, 1])
    })
})
