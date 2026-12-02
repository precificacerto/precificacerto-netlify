/**
 * @jest-environment node
 */
/**
 * 0099, parte 2 — as tabelas de preço ALUMINIO da VEZA (20261202000100..110) e o vidro ALUMINIO (20261202000120), lidas DOS PRÓPRIOS ARQUIVOS (a mesma fonte do banco).
 * Custo = BRUTO; crédito em cascata: ICMS 12% sobre o bruto, PIS/COFINS 9,25% sobre (bruto − ICMS), IPI 0. ICMS-ST (CFOP 1401/1403) NÃO muda a regra (decisão do PO, 02/12/2026).
 */
import fs from 'fs'
import path from 'path'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Item = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const arquivos = fs.readdirSync(DIR_DAS_MIGRACOES).filter((f) => /^202612020001[0-2]\d_/.test(f)).sort()
const lerLista = (sql: string): Item[] => {
    const a = sql.indexOf('$veza$') + 6
    const b = sql.indexOf('$veza$::jsonb')
    return JSON.parse(sql.slice(a, b))
}
const porTabela: Record<string, Item[]> = {}
for (const f of arquivos.filter((x) => /_veza_aluminio_/.test(x))) {
    const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')
    const tab = /-- @@LISTA (\w+) \d+/.exec(sql)![1]
    ;(porTabela[tab] ||= []).push(...lerLista(sql))
}
const r = (x: number, n: number) => Math.round((x + Number.EPSILON) * 10 ** n) / 10 ** n

describe('tabelas VEZA ALUMINIO (0099 parte 2)', () => {
    it('cada migração: portão (BEGIN/COMMIT, guarda, verifica), < 600 KB, sem DELETE/DROP/TRUNCATE; só UPDATE de vigente', () => {
        expect(arquivos.length).toBeGreaterThanOrEqual(9)
        for (const f of arquivos) {
            const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')
            expect(sql.length).toBeLessThan(600 * 1024)
            expect(sql).toMatch(/\bBEGIN;/); expect(sql).toMatch(/\bCOMMIT;/); expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$verifica\$/)
            expect(sql).not.toMatch(/\b(DELETE|DROP|TRUNCATE)\b/i)
            for (const u of sql.match(/UPDATE public\.\w+ SET \w+/g) ?? []) expect(u).toBe('UPDATE public.orcamentista_tabela SET vigente')
        }
    })
    it('as contagens: PERFIL 2175, INSTALACAO 12, ACESSORIOS_VEDACAO 54 (20 peças de 1 m + 34 da NF), FERRAGENS 30; as tabelas só viram vigentes na última', () => {
        expect(Object.fromEntries(Object.entries(porTabela).map(([k, v]) => [k, v.length]))).toEqual({ PERFIL: 2175, INSTALACAO: 12, ACESSORIOS_VEDACAO: 54, FERRAGENS: 30 })
        const ultima = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261202000110_veza_tabelas_aluminio_0099_vigentes.sql'), 'utf8')
        expect(ultima).toMatch(/SET vigente = true/)
        expect(fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261202000100_veza_tabelas_aluminio_0099_cabecalho.sql'), 'utf8')).toMatch(/'01\/12\/2026', false/)
        for (const [k, v] of Object.entries(porTabela)) expect(ultima).toContain(`<> ${v.length} THEN`) && k
    })
    it('crédito em cascata em TODA linha (inclusive CFOP 1401/1403): ICMS 12 e PIS/COFINS 9,25, sem IPI, líquido = bruto − crédito', () => {
        let n = 0
        for (const itens of Object.values(porTabela)) for (const i of itens) {
            expect(i.cred_icms_pct).toBe(12); expect(i.cred_pis_cofins_pct).toBe(9.25); expect(i.cred_ipi_pct).toBe(0)
            const icms = i.custo * 0.12
            const credito = icms + (i.custo - icms) * 0.0925
            expect(Math.abs(i.credito_valor - credito)).toBeLessThan(0.00006)
            expect(Math.abs(i.custo_liquido - (i.custo - credito))).toBeLessThan(0.00011)
            expect(i.credito_pct).toBeCloseTo(20.14, 2)
            expect(i.nc_icms_st_pct).toBeUndefined()
            n++
        }
        expect(n).toBe(2271)
    })
    it('BRA-705 (ICMS-ST na NF, CFOP 1401): bruto 35,90 → ICMS 4,31; PIS/COFINS 2,92; líquido 28,67; e sem marca "pendente do contador"', () => {
        const i = porTabela.FERRAGENS.find((x) => x.codigo_wvetro === 'BRA-705')!
        expect(i.custo).toBe(35.9)
        const icms = r(i.custo * 0.12, 2)
        const pis = r((i.custo - i.custo * 0.12) * 0.0925, 2)
        expect([icms, pis, r(i.custo_liquido, 2)]).toEqual([4.31, 2.92, 28.67])
        for (const f of arquivos) expect(fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')).not.toMatch(/pendente do contador|conferir com o contador/i)
    })
    it('PERFIL: 30-054 BRANCO bruto 131,355 → líquido 104,90; cor = nome da aba; referência+cor únicas; só as 4 cores com R$/kg', () => {
        const i = porTabela.PERFIL.find((x) => x.referencia_perfil === '30-054' && x.cor === 'BRANCO')!
        expect(i.custo).toBeCloseTo(131.355, 3)
        expect(r(i.custo_liquido, 2)).toBe(104.9)
        expect(new Set(porTabela.PERFIL.map((x) => x.cor))).toEqual(new Set(['NATURAL', 'BRANCO', 'PINTURA PRETO FOSCO', 'PINTURA MADEIRA CEREJEIRA REAL']))
        for (const itens of [porTabela.PERFIL, porTabela.INSTALACAO, porTabela.ACESSORIOS_VEDACAO]) {
            const chaves = itens.filter((x) => x.referencia_perfil).map((x) => `${x.referencia_perfil}|${x.cor}`)
            expect(new Set(chaves).size).toBe(chaves.length)
        }
        for (const x of porTabela.PERFIL) { expect(x.vendido_por).toBe('barra'); expect(x.valor_barra_interno).toBe(x.custo); expect(x.referencia_perfil).not.toContain('/') }
    })
    it('não inventa preço: toda linha tem custo > 0', () => {
        for (const itens of Object.values(porTabela)) for (const i of itens) expect(i.custo).toBeGreaterThan(0)
    })
})

describe('vidro ALUMINIO (20261202000120)', () => {
    const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261202000120_vidro_aluminio_0099.sql'), 'utf8')
    it('copia as vigentes do PVC (98 e 22 itens) com familia ALUMINIO; o PVC não é tocado', () => {
        expect(sql).toMatch(/<> 98 THEN/); expect(sql).toMatch(/<> 22 THEN/)
        expect(sql).toMatch(/'ALUMINIO', t\.categoria_chave/)
        expect(sql).not.toMatch(/UPDATE public\.orcamentista_tabela SET vigente = true WHERE id IN \('(fa30c36d|4cf12fb8)/)
    })
    it('vidro padrão: maxim-ar VBO04; fixo e porta pivotante VTIN08; os outros 8 formatos VTIN06', () => {
        const linhas = [...sql.matchAll(/\('([a-z -]+)', '(V[A-Z0-9]+)', '([^']+)'\)/g)].map((m) => [m[1], m[2]])
        const mapa = Object.fromEntries(linhas)
        expect(Object.keys(mapa)).toHaveLength(11)
        expect(mapa['maxim-ar']).toBe('VBO04'); expect(mapa.fixo).toBe('VTIN08'); expect(mapa['porta pivotante']).toBe('VTIN08')
        expect(Object.entries(mapa).filter(([, v]) => v === 'VTIN06')).toHaveLength(8)
    })
})
