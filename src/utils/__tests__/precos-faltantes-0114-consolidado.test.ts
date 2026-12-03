/**
 * @jest-environment node
 */
/**
 * 0114 consolidado (03/12/2026) — o que faltava depois da 20261203000200: reforços 8440/8441 (Wolff), cinco ferragens Celsus, a referência
 * 8431 da cremona Celsus zerada, o tempo da DP - L60 5 FOLHAS e a ROL-129 (VEZA). Os dados vêm DA MIGRAÇÃO; o harness
 * (scripts/harness/precos-0114-consolidado) prova a aplicação num Postgres.
 */
import fs from 'fs'
import path from 'path'
import { avaliarMigracao } from '../../../scripts/migracoes/portao'

const ARQUIVO = '20261203000300_precos_faltantes_0114_consolidado.sql'
const sql = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'supabase', 'migrations', ARQUIVO), 'utf8')
const executavel = sql.replace(/--.*$/gm, '')
const liquido = (bruto: number) => Math.round(bruto * 0.88 * 0.9075 * 100) / 100

describe('0114 consolidado — a migração', () => {
    it('passa no portão da migração (BEGIN/COMMIT, guarda, verificação, nada destrutivo)', () => {
        expect(avaliarMigracao(ARQUIVO, sql)).toEqual([])
        expect([...executavel.matchAll(/\b(DELETE|DROP|TRUNCATE)\b/gi)]).toEqual([])
    })

    it('reforços: custo = barra = 6 × o metro BRUTO informado; líquido pela cascata 46,96 e 114,04', () => {
        const reforcos = [...executavel.matchAll(/\('a3d82a15-e07e-4c47-8509-552b4d58b0e4', '(\d+)', '[^']+', 6, 'MT', 'Reforço', '[^']+', 'barra', ([\d.]+), ([\d.]+), ([\d.]+), 12, 9\.25, 0, NULL, '(\d+)'\)/g)]
            .map((m) => ({ codigo: m[1], custo: Number(m[2]), metro: Number(m[3]), barra: Number(m[4]), ref: m[5] }))
        expect(reforcos).toEqual([
            { codigo: '8440', custo: 58.8, metro: 9.8, barra: 58.8, ref: '8440' },
            { codigo: '8441', custo: 142.8, metro: 23.8, barra: 142.8, ref: '8441' },
        ])
        for (const r of reforcos) expect(Math.round(r.metro * 6 * 100) / 100).toBe(r.custo)
        expect(reforcos.map((r) => liquido(r.custo))).toEqual([46.96, 114.04])
    })

    it('ferragens Celsus com o bruto, referência = código, e os líquidos da cascata', () => {
        const celsus = [...executavel.matchAll(/\('41049655-d22f-473c-be1d-2fea6ee5d348', '(\d+)', '[^']+', 'UN', 'Ferragem', 'Acessório', 'unidade', ([\d.]+), 12, 9\.25, NULL, '(\d+)'\)/g)]
            .map((m) => [m[1], Number(m[2]), m[3]])
        expect(celsus).toEqual([['17506', 120.44, '17506'], ['21500', 221.83, '21500'], ['21501', 264.69, '21501'], ['17725', 70.72, '17725'], ['12058', 1.94, '12058']])
        expect(celsus.map((c) => liquido(c[1] as number))).toEqual([96.18, 177.15, 211.38, 56.48, 1.55])
    })

    it('a correção da cremona Celsus 8431 mexe só na referência, só nela', () => {
        const updates = [...executavel.matchAll(/UPDATE[\s\S]*?;/g)].map((m) => m[0].replace(/\s+/g, ' '))
        expect(updates).toEqual([
            "UPDATE public.orcamentista_tabela_item SET referencia_perfil = NULL WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = '8431' AND referencia_perfil = '8431' AND descricao LIKE 'CREMONA FIXA%';",
        ])
    })

    it('tempo de 400 min da DP - L60 5 FOLHAS no motor vigente, sem tabela', () => {
        expect(executavel).toMatch(/\('259035a9-2448-4b2a-81fa-5626e5fa985b', NULL, 'DP - L60 5 FOLHAS', 400, '[^']+'\)/)
    })

    it('ROL-129 a 63,90 com o resultado da cascata fechando (líquido 51,03)', () => {
        const m = executavel.match(/'ROL-129', '[^']+', 'UN', 'Ferragem', '[^']+', 'unidade', ([\d.]+), 12, 9\.25, 0, 20\.14, ([\d.]+), ([\d.]+), NULL, 'ROL-129', 'ROL-129'\)/)
        expect(m).not.toBeNull()
        const [custo, credito, liq] = [Number(m![1]), Number(m![2]), Number(m![3])]
        expect(custo).toBe(63.9)
        expect(Math.abs(credito - custo * 0.2014)).toBeLessThan(0.00005)
        expect(Math.abs(liq - (custo - credito))).toBeLessThan(0.00005)
        expect(Math.round(liq * 100) / 100).toBe(51.03)
    })
})
