/**
 * @jest-environment node
 */
/**
 * PORTÃO — o puxador e o rolete nas pivotantes de PVC do motor Wolf (migração 20261214000300; dono do produto, 14/12/2026): "as ferragens do PVC são
 * as mesmas do alumínio, na porta pivotante, rolete e puxador". A DP-168 e a DP-169 como estavam em produção em 14/12/2026
 * (`fixtures/motor-veza/pivotantes-pvc-14-12-2026.json`), com as linhas que a MIGRAÇÃO acrescenta (lidas do SQL, a mesma fonte do banco) e a condição
 * nova da fechadura Celsus (MF) e do PUXPIV (UP): só com FPP = 2. O cálculo é o avaliador de produção.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import base from './fixtures/motor-veza/pivotantes-pvc-14-12-2026.json'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const SQL = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261214000300_puxador_pvc_embalagens_e_cor_do_aluminio.sql'), 'utf8')
function tuplas(t: string): string[][] {
    const re = new RegExp(`\\('${t.replace(/[-]/g, '\\-')}', ((?:'(?:[^']|'')*'|NULL)(?:, (?:'(?:[^']|'')*'|NULL))*)\\)`, 'g')
    return ([...SQL.matchAll(re)].map((m) => [t, ...[...m[1].matchAll(/'((?:[^']|'')*)'|NULL/g)].map((x) => (x[1] === undefined ? null : x[1].replace(/''/g, "'")))]) as string[][])
        .filter((x) => (x.length === 5 && ['FPP', 'TPX', 'RLT'].includes(x[1])) || (x.length === 6 && /^(ROLETE-|\d{5}$)/.test(x[1])))
}
/** A mesma regra da migração: a linha com MF na condição, ou o PUXPIV com (UP=1), ganha " and (FPP=2)". */
const comFechadura = (x: Linha): Linha => (String(x.condicao).includes('MF') || (x.insumo === 'PUXPIV' && x.condicao === '(UP=1)') ? { ...x, condicao: `${x.condicao} and (FPP=2)` } : x)

function tipologia(t: string): Tipologia {
    const b = base as unknown as Record<string, Linha[]>
    const da = (k: string) => b[k].filter((x) => x.tipologia === t)
    const novas = tuplas(t)
    const variaveis: Linha[] = [...da('variavel'), ...novas.filter((x) => x.length === 5).map(([, variavel, descricao, padrao, opcoes]) => ({ variavel, descricao, padrao, opcoes, condicao: 'sempre' }) as Linha)]
    const insumos: Linha[] = [...da('insumo').map(comFechadura), ...novas.filter((x) => x.length === 6).map(([, insumo, descricao, qtd, condicao]) => ({ insumo, descricao, qtd, condicao }) as Linha)]
    return {
        codigo: t, detalhe: { larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null },
        variaveis: variaveis.map((x) => ({ variavel: x.variavel, descricao: x.descricao, padrao: x.padrao ?? null, condicao: x.condicao ?? 'sempre', opcoes: x.opcoes ?? null, condicao_opcoes: x.condicao_opcoes ?? null })),
        formulas: da('formula').map((x) => ({ variavel: x.variavel, formula: x.formula })), validacoes: [],
        perfis: da('perfil').map((x) => ({ perfil: x.perfil, descricao: x.descricao ?? '', corte: x.corte ?? '', qtd: x.qtd, medida: x.medida, posicao: x.posicao ?? '', esp_vidro: x.esp_vidro ?? null, condicao: x.condicao, obs: x.obs ?? null })),
        insumos: insumos.map((x) => ({ insumo: x.insumo, descricao: x.descricao, qtd: x.qtd, condicao: x.condicao ?? 'sempre', esp_vidro: x.esp_vidro ?? null, obs: x.obs ?? null })),
        vidros: da('vidro').map((x) => ({ vidro: x.vidro, largura: x.largura, altura: x.altura, qtd: x.qtd, fixacao: x.fixacao ?? null, condicao: x.condicao, esp_vidro: x.esp_vidro ?? null })),
    } as unknown as Tipologia
}
const calcular = (t: string, escolhas: Record<string, number>) => {
    const r = avaliarTipologia({ tipologia: tipologia(t), L_mm: 1000, H_mm: 2300, espessura_vidro_mm: 6, escolhas })
    if (!('pecas' in r)) throw new Error(r.recusas.map((x) => x.mensagem).join(' | '))
    return r
}
const insumos = (t: string, escolhas: Record<string, number>) => Object.fromEntries(calcular(t, escolhas).insumos.map((x) => [x.codigo, x.quantidade]))
const FECHADURA_CELSUS = ['15407', '4886', '15416', '9979', '15547']

describe('o puxador e o rolete das pivotantes de PVC (Wolf)', () => {
    it('a migração traz as 3 variáveis e os 11 insumos (2 roletes + 9 puxadores) em cada uma das 3 pivotantes', () => {
        for (const t of ['DP-168', 'DP-169', 'DP-170']) expect(tuplas(t).map((x) => x.length).sort()).toEqual([...Array(3).fill(5), ...Array(11).fill(6)].sort())
    })

    it('padrão (rolete + puxador) com o puxador de 1000 mm: 1 par 22039 e 1 rolete 1710; a fechadura Celsus e o PUXPIV saem', () => {
        for (const t of ['DP-168', 'DP-169']) {
            const i = insumos(t, { TPX: 1000 })
            expect([i['22039'], i['ROLETE-1710'], i['ROLETE-4910'], i.PUXPIV]).toEqual([1, 1, undefined, undefined])
            expect(FECHADURA_CELSUS.filter((c) => c in i)).toEqual([])
        }
    })

    it('o rolete 4910 só quando informado (RLT = 2)', () => {
        const i = insumos('DP-168', { TPX: 600, RLT: 2 })
        expect([i['22015'], i['ROLETE-4910'], i['ROLETE-1710']]).toEqual([1, 1, undefined])
    })

    it('fechadura (FPP = 2): volta a fechadura Celsus do MF (monoponto, o padrão) e o PUXPIV, sem rolete nem puxador Perfix', () => {
        const i = insumos('DP-168', { FPP: 2 })
        expect(FECHADURA_CELSUS.filter((c) => c in i)).toEqual(FECHADURA_CELSUS)
        expect([i.PUXPIV, i['ROLETE-1710'], i['22039']]).toEqual([1, undefined, undefined])
    })

    it('fechadura multiponto (FPP = 2, MF = 2): a 18156 e os 4 contrafechos', () => {
        const i = insumos('DP-169', { FPP: 2, MF: 2, RL: 1 })
        expect([i['18156'], i['19012'], i['15407']]).toEqual([1, 4, undefined])
    })

    it('sem o tamanho do puxador nenhum puxador entra, e as 9 linhas dele viram falta nomeada', () => {
        const r = calcular('DP-168', {})
        expect(r.insumos.filter((x) => /^2\d{4}$/.test(x.codigo))).toEqual([])
        expect(r.faltas.filter((f) => /^2\d{4}$/.test(f.codigo) && /TPX/.test(f.mensagem))).toHaveLength(9)
        expect(r.insumos.map((x) => x.codigo)).toContain('ROLETE-1710')
    })
})
