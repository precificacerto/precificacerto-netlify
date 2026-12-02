/**
 * 0108 (02/12/2026) — o VIDRO do motor "VEZA Alumínio v2": as regras cuja condição não tem relação com o vidro passam a 'sempre' e as duplicadas
 * saem (AUTORIZADO-PO na migração). A correção vem da MIGRAÇÃO (o VALUES de `correcao_0108`), aplicada sobre o payload da carga v2 — sem segunda cópia.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { DIR_DAS_MIGRACOES, lerPayloadDaMigracao, tipologiaDoPayload, type Payload } from './fixtures/motor-veza/payload-da-migracao'
import { avaliarMigracao } from '../../../scripts/migracoes/portao'

const ARQUIVO = '20261202000180_vidro_do_motor_v2_0108.sql'
const SQL = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, ARQUIVO), 'utf8')
type Linha = { id: string; acao: 'remover' | 'sempre'; tipologia: string; condicao: string; largura: string; altura: string }
const CORRECAO: Linha[] = [...SQL.slice(SQL.indexOf('INSERT INTO correcao_0108 VALUES'), SQL.indexOf('DO $guarda$'))
    .matchAll(/\('([^']+)', '([^']+)', '([^']+)', '([^']+)', '([^']+)', '([^']+)'\)/g)]
    .map((m) => ({ id: m[1], acao: m[2] as Linha['acao'], tipologia: m[3], condicao: m[4], largura: m[5], altura: m[6] }))

/** O payload v2 com a correção da migração: a linha casa por tipologia, condição e fórmula, uma vez só. */
function corrigido(p: Payload): Payload {
    const vidros = p.vidros.map((v) => ({ ...v }))
    for (const c of CORRECAO) {
        const k = vidros.findIndex((v) => v.tipologia === c.tipologia && v.condicao === c.condicao && v.largura === c.largura && v.altura === c.altura)
        if (k < 0) throw new Error(`a linha ${c.id} (${c.tipologia}, ${c.condicao}) não está no payload da carga v2`)
        if (c.acao === 'remover') vidros.splice(k, 1)
        else vidros[k].condicao = 'sempre'
    }
    return { ...p, vidros } as unknown as Payload
}

const v2 = lerPayloadDaMigracao('v2')
const v3 = corrigido(v2)
const vidrosDe = (p: Payload, t: string, L: number, H: number) => {
    const r = avaliarTipologia({ tipologia: tipologiaDoPayload(p, t), L_mm: L, H_mm: H, espessura_vidro_mm: 6, escolhas: {} })
    if (!('vidros' in r)) throw new Error(`${t} não calculou`)
    return r.vidros.map((v) => ({ largura: v.largura_mm, altura: v.altura_mm, qtd: v.quantidade }))
}

describe('a migração', () => {
    it('passa no portão, com a linha AUTORIZADO-PO do dono do produto; 4 a remover e 9 a "sempre"', () => {
        expect(avaliarMigracao(ARQUIVO, SQL)).toEqual([])
        expect(SQL).toContain('-- AUTORIZADO-PO: 2026-12-02 remove 2 regras de vidro duplicadas da RO60-JC200 no motor v2 (pedido 0108)')
        expect([CORRECAO.filter((c) => c.acao === 'remover').length, CORRECAO.filter((c) => c.acao === 'sempre').length]).toEqual([4, 9])
        expect(v2.vidros.length - v3.vidros.length).toBe(4)
    })
    it('não toca nas que o pedido manda deixar: L-30-PCVI, ACOPLE. JVD04, L30-PG107VVZ, MAXL-30-001', () => {
        for (const t of ['L-30-PCVI', 'ACOPLE. JVD04', 'L30-PG107VVZ', 'MAXL-30-001']) expect([t, v3.vidros.filter((v) => v.tipologia === t)]).toEqual([t, v2.vidros.filter((v) => v.tipologia === t)])
    })
    it('JC200 com 1 regra e JC230 com 2, todas "sempre"', () => {
        expect(v3.vidros.filter((v) => v.tipologia === 'RO60-JC200').map((v) => [v.condicao, v.largura, v.altura, String(v.qtd)])).toEqual([['sempre', 'ROUND((L-FEL)/2-95.5)', '(H-FEH)-136', '2']])
        expect(v3.vidros.filter((v) => v.tipologia === 'RO60-JC230').map((v) => [v.condicao, v.largura, v.altura])).toEqual([['sempre', '(L-FEL)/2-97.5', '(H-FEH)-P-146'], ['sempre', 'ROUND((L-FEL)/2-74.5)', 'P-61']])
    })
})

describe('ACEITE — o 36-ALU, na escolha padrão', () => {
    it('ANTES (v2): os itens 1 e 2 saem SEM vidro', () => {
        expect([vidrosDe(v2, 'RO60-JC200', 1500, 1200), vidrosDe(v2, 'L30-PG100ST', 900, 2100)]).toEqual([[], []])
    })
    it('DEPOIS: item 1 (RO60-JC200 1500x1200) 2 vidros 652x1060; item 2 (L30-PG100ST 900x2100) 1 vidro 622x1852; item 3 (MAXL-30-001) com vidro, igual', () => {
        expect(vidrosDe(v3, 'RO60-JC200', 1500, 1200)).toEqual([{ largura: 652, altura: 1060, qtd: 2 }])
        expect(vidrosDe(v3, 'L30-PG100ST', 900, 2100)).toEqual([{ largura: 622, altura: 1852, qtd: 1 }])
        const maxim = vidrosDe(v3, 'MAXL-30-001', 600, 400)
        expect(maxim.length).toBeGreaterThan(0)
        expect(maxim).toEqual(vidrosDe(v2, 'MAXL-30-001', 600, 400))
    })
    it('as outras 6 corrigidas também passam a ter vidro na escolha padrão', () => {
        for (const [t, L, H] of [['RO60-JC230', 1500, 1500], ['RO60-JC401', 2400, 1200], ['RO60-PC201', 1500, 2200], ['RO60-PCTS303', 2400, 2200], ['BL65-PC201', 1500, 2200], ['L30-PPIVVID', 1000, 2200]] as const) {
            expect([t, vidrosDe(v3, t, L, H).length > 0]).toEqual([t, true])
        }
    })
})
