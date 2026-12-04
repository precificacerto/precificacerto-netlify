/**
 * @jest-environment node
 */
/**
 * 0115 (03/12/2026) — alumínio VEZA: a cor GRAFITE PEROLIZADO CINZA (regra do WVetro: (43,90 + 8,00) x peso x barra), os braços do MAXL-30-001 pelo
 * cadastro do WVetro (BRA-202/208/211/442 por faixa de AF = H − FEH, 1 par por módulo) e o NCM das linhas do 0114. Tudo vem DA MIGRAÇÃO.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { DIR_DAS_MIGRACOES, lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261203000400_veza_grafite_bracos_maxl30001_ncm_0115.sql'), 'utf8')
const semComentario = sql.replace(/--.*$/gm, '')

const bracos = [...sql.matchAll(/\('f0c69f9a-a650-49d7-a430-0401bb72779f', (\d+), 'VEZA \| MAXIM-AR', 'MAXL-30-001', '(BRA-\d+)\/VEZA', '[^']+',\s*'Mh', '([^']+)',\s*'[^']+'\)/g)]
    .map((m) => ({ ordem: Number(m[1]), insumo: `${m[2]}/VEZA`, condicao: m[3].trim() }))

describe('0115 — a migração', () => {
    it('os 4 braços do WVetro, 1 par por módulo (qtd Mh), só pela altura da folha (H − FEH)', () => {
        expect(bracos.map((b) => [b.insumo, b.condicao])).toEqual([
            ['BRA-202/VEZA', '((H-FEH)>250) and ((H-FEH)<510)'],
            ['BRA-208/VEZA', '((H-FEH)>509) and ((H-FEH)<710)'],
            ['BRA-211/VEZA', '((H-FEH)>709) and ((H-FEH)<1009)'],
            ['BRA-442/VEZA', '(H-FEH)>1008'],
        ])
        for (const b of bracos) expect(b.condicao).not.toMatch(/\bM\s*=/)
    })
    it('o DELETE é só dos 6 braços do MAXL-30-001 (por id), com a linha AUTORIZADO-PO; o resto é INSERT e UPDATE de ncm/n_insumos', () => {
        expect(sql).toMatch(/^-- AUTORIZADO-PO: 2026-12-03 \S+/m)
        const deletes = [...semComentario.matchAll(/DELETE FROM public\.(\w+)\s+WHERE ([^;]+);/gi)]
        expect(deletes).toHaveLength(1)
        expect(deletes[0][1]).toBe('orcamentista_motor_insumo')
        expect(deletes[0][2]).toContain("motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'MAXL-30-001'")
        expect([...deletes[0][2].matchAll(/'[0-9a-f]{8}-[0-9a-f-]{27}'/g)].length).toBe(7) // o motor + os 6 ids
        expect([...semComentario.matchAll(/\b(DROP|TRUNCATE)\b/gi)]).toEqual([])
        const updates = [...semComentario.matchAll(/UPDATE public\.(\w+) SET (\w+) = /g)].map((m) => `${m[1]}.${m[2]}`)
        expect(updates).toEqual(['orcamentista_motor_tipologia_detalhe.n_insumos', 'orcamentista_tabela_item.ncm', 'orcamentista_tabela_item.ncm'])
    })
    it('a cor: 51,90 = 43,90 + 8,00 sobre as NATURAL das 3 tabelas por cor, sem peso/medida não cria, 553 linhas conferidas', () => {
        expect(sql).toContain('round((43.90 + 8.00) * n.peso * n.medida_barra_m, 4)')
        expect(sql).toContain('n.cor = \'NATURAL\' AND n.peso > 0 AND n.medida_barra_m > 0')
        expect(sql).toContain("n.referencia_perfil || ' GRAFITE PEROLIZADO CINZA'") // 14 códigos NATURAL têm sufixo abreviado (NAT/NT): a base é a referência
        expect(sql).toContain("codigo NOT LIKE referencia_perfil || ' %'")
        for (const id of ['769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', 'bf7b283d-d5a7-57fa-bfd3-04a99aba2cff', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc']) expect(sql).toContain(id)
        expect(Math.round(51.9 * 0.417 * 6 * 1e4) / 1e4).toBe(129.8538); expect(Math.round(51.9 * 0.417 * 6 * 100) / 100).toBe(129.85)
        expect(sql).toContain('v_n <> 553'); expect(sql).toContain('v_n <> 2720'); expect(sql).toContain('v_n <> 72'); expect(sql).toContain('v_n <> 15')
        expect(sql).toMatch(/ja existem % linhas GRAFITE/)
    })
    it('NCM: 8440/8441 = 72169100; 17506, 17725, 21500, 21501 = 83024100; 12058 fica sem', () => {
        expect(sql).toContain("SET ncm = '72169100'"); expect(sql).toContain("codigo IN ('8440', '8441') AND ncm IS NULL")
        expect(sql).toContain("SET ncm = '83024100'"); expect(sql).toContain("codigo IN ('17506', '17725', '21500', '21501') AND ncm IS NULL")
        expect(semComentario).not.toMatch(/SET ncm = [^;]*12058/)
    })
})

describe('0115 — o MAXL-30-001 com os braços novos (gabarito do 1248, M=1, FEH 4)', () => {
    const payload = lerPayloadDaMigracao('v2')
    const base = tipologiaDoPayload(payload, 'MAXL-30-001')
    const antigos = base.insumos.filter((i) => i.insumo.startsWith('BRA-'))
    const tip = { ...base, insumos: [...base.insumos.filter((i) => !i.insumo.startsWith('BRA-')), ...bracos.map((b) => ({ insumo: b.insumo, descricao: 'braço', qtd: 'Mh', condicao: b.condicao, esp_vidro: null as string | null, obs: null as string | null }))] }
    const bra = (H: number, Mh: number, M = 1) => {
        const r = avaliarTipologia({ tipologia: tip, L_mm: 1500 * Mh, H_mm: H, espessura_vidro_mm: 8, escolhas: { M, Mh, FEH: 4, FEL: 5 } })
        if (!('insumos' in r)) throw new Error('recusado: ' + JSON.stringify(r))
        return r.insumos.filter((i) => i.codigo.startsWith('BRA-')).map((i) => [i.codigo, i.quantidade])
    }
    it('o motor de antes tinha 6 braços por M; agora são 4 por faixa', () => {
        expect(antigos.length).toBeGreaterThanOrEqual(6)
        expect(tip.insumos.filter((i) => i.insumo.startsWith('BRA-'))).toHaveLength(4)
    })
    it('item 1 (H 650, 6 módulos) → 6 × BRA-208; item 2 (H 700) → BRA-208; item 3 (H 450) → BRA-202 por módulo; item 4 (H 700) → BRA-208 por módulo', () => {
        expect(bra(650, 6)).toEqual([['BRA-208/VEZA', 6]])
        expect(bra(700, 1)).toEqual([['BRA-208/VEZA', 1]])
        expect(bra(450, 3)).toEqual([['BRA-202/VEZA', 3]])
        expect(bra(700, 2)).toEqual([['BRA-208/VEZA', 2]])
    })
    it.each([[250, []], [251, 'BRA-202/VEZA'], [509, 'BRA-202/VEZA'], [510, 'BRA-208/VEZA'], [709, 'BRA-208/VEZA'], [710, 'BRA-211/VEZA'], [1008, 'BRA-211/VEZA'], [1009, 'BRA-442/VEZA']] as Array<[number, string | never[]]>)(
        'AF %i → %s, para M = 1, 2, 3 e 4 (a faixa não depende de M)', (af, esperado) => {
            for (const M of [1, 2, 3, 4]) expect(bra(af + 4, 2, M)).toEqual(esperado === undefined || Array.isArray(esperado) ? [] : [[esperado, 2]])
        })
})
