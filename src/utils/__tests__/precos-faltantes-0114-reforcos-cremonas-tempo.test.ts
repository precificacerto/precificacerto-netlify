/**
 * @jest-environment node
 */
/**
 * 0114 consolidado (03/12/2026), itens 1, 2 e 5: reforços 8440/8441 (Wolff REFORCO), cremonas e calço Celsus (FERRAGENS), a referência da Celsus 8431
 * zerada, e o tempo de 400 min da "DP - L60 5 FOLHAS". Os dados vêm DA MIGRAÇÃO; o preço é o BRUTO e o líquido sai da cascata (12 + 9,25).
 */
import fs from 'fs'
import path from 'path'
import { resolverPelaReferencia } from '@/lib/atendimentos-ia/resolucao-de-referencia'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261203000300_precos_faltantes_1247_reforcos_cremonas_tempo_0114.sql'), 'utf8')
const semComentario = sql.replace(/--.*$/gm, '')
const reforcos = [...sql.matchAll(/\('a3d82a15-e07e-4c47-8509-552b4d58b0e4', '(\d+)', '([^']+)',\s*6, 'MT', 'Reforço', '[^']+', 'barra', ([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*12, 9\.25, 0, NULL, '(\d+)'\)/g)]
    .map((m) => ({ codigo: m[1], descricao: m[2], custo: Number(m[3]), metro: Number(m[4]), barra: Number(m[5]), referencia_perfil: m[6] }))
const ferragens = [...sql.matchAll(/\('41049655-d22f-473c-be1d-2fea6ee5d348', '(\d+)', '([^']+)',\s*'UN', 'Ferragem', 'Acessório', 'unidade', ([\d.]+),\s*12, 9\.25, NULL, (NULL|'\d+'),\s*'(\d+)'\)/g)]
    .map((m) => ({ codigo: m[1], descricao: m[2], custo: Number(m[3]), codigo_wvetro: m[4] === 'NULL' ? null : m[4].replace(/'/g, ''), referencia_perfil: m[5] }))
const rol = [...sql.matchAll(/\('df6ca6da-fce3-5b27-b57f-6639d030ceeb', '([^']+)', '([^']+)', 'UN', 'Ferragem', 'cadastro WVetro \(tabela VEZA\)', 'unidade', ([\d.]+), 12, 9\.25, 0, 20\.14, ([\d.]+), ([\d.]+), NULL, '([^']+)', '([^']+)'\)/g)]
    .map((m) => ({ codigo: m[1], descricao: m[2], custo: Number(m[3]), credito_valor: Number(m[4]), custo_liquido: Number(m[5]), codigo_wvetro: m[6], referencia_perfil: m[7] }))
const liquido = (bruto: number) => Math.round(bruto * (1 - 0.12) * (1 - 0.0925) * 100) / 100

describe('0114 consolidado — a migração', () => {
    it('reforços 8440 e 8441: barra de 6 m, o BRUTO na coluna custo (= valor da barra), referência = código, sem cor', () => {
        expect(reforcos).toEqual([
            { codigo: '8440', descricao: 'REFORÇO MARCO 39X13MM ESP. 1,55MM', custo: 58.8, metro: 9.8, barra: 58.8, referencia_perfil: '8440' },
            { codigo: '8441', descricao: 'REFORÇO FOLHA 40X55X35MM ESP. 1,95MM', custo: 142.8, metro: 23.8, barra: 142.8, referencia_perfil: '8441' },
        ])
        expect(reforcos.map((r) => Math.round(r.metro * 6 * 100) / 100)).toEqual(reforcos.map((r) => r.barra))
    })
    it('5 ferragens Celsus a custo bruto; codigo_wvetro só nas duas "(WVetro)"; referência = código', () => {
        expect(ferragens.map((f) => [f.codigo, f.custo, f.codigo_wvetro, f.referencia_perfil])).toEqual([
            ['17506', 120.44, null, '17506'], ['21500', 221.83, null, '21500'], ['21501', 264.69, null, '21501'],
            ['17725', 70.72, '17725', '17725'], ['12058', 1.94, '12058', '12058'],
        ])
    })
    it('ROL-129 (VEZA FERRAGENS alumínio): no formato da ROL-440, 63,90 bruto, referência = código, líquido 51,03', () => {
        expect(rol).toEqual([{ codigo: 'ROL-129', descricao: 'ROLDANA', custo: 63.9, credito_valor: 12.86946, custo_liquido: 51.03054, codigo_wvetro: 'ROL-129', referencia_perfil: 'ROL-129' }])
        expect(Math.round(rol[0].custo * 0.2014 * 1e5) / 1e5).toBe(rol[0].credito_valor)
        expect(liquido(63.9)).toBe(51.03)
    })
    it('o líquido da cascata (12 + 9,25) fecha com os números do PO — e nunca é gravado', () => {
        expect(liquido(58.8)).toBe(46.96); expect(liquido(142.8)).toBe(114.04)
        expect(liquido(120.44)).toBe(96.18); expect(liquido(1.94)).toBe(1.55); expect(Math.abs(liquido(70.72) - 56.47)).toBeLessThan(0.011); // PO: 56,47 (centavos nos passos); a cascata exata dá 56,477 expect(liquido(221.83)).toBe(177.15); expect(liquido(264.69)).toBe(211.38)
        expect(semComentario.split('DO $verifica$')[0].split('DO $guarda$')[1].split('INSERT INTO').filter((b) => /'(8440|8441|17506|21500|21501|17725|12058)'/.test(b)).join()).not.toMatch(/custo_liquido|credito_valor/)
    })
    it('só INSERT, mais UM UPDATE: zera a referencia_perfil da Celsus 8431 (e só ela); tempo 400 na tabela que a conversa lê', () => {
        expect([...semComentario.matchAll(/\b(DELETE|DROP|TRUNCATE)\b/gi)]).toEqual([])
        const updates = [...semComentario.matchAll(/UPDATE\s+public\.(\w+)\s+SET\s+([^;]+);/gi)]
        expect(updates).toHaveLength(1)
        expect(updates[0][1]).toBe('orcamentista_tabela_item')
        expect(updates[0][2]).toMatch(/^referencia_perfil = NULL\s+WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND codigo = '8431' AND referencia_perfil = '8431'$/)
        expect(sql).toMatch(/INSERT INTO public\.orcamentista_motor_tipologia_tempo \(motor_id, tipologia, tempo_fabricacao_min, tempo_origem\)\s*VALUES \('259035a9-2448-4b2a-81fa-5626e5fa985b', 'DP - L60 5 FOLHAS', 400, /)
    })
    it('a guarda e a verificação conferem as contagens (74 e 256 itens) e a referência da 8431', () => {
        expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$verifica\$/)
        expect(sql).toContain('v_n <> 74'); expect(sql).toContain('v_n <> 256'); expect(sql).toContain('v_n <> 33')
        expect(sql).toContain("codigo = '8431' AND referencia_perfil = '8431'")
        expect(sql).toMatch(/guarda: algum dos 8 codigos ja existe/)
        expect(sql).toMatch(/ja tem tempo/)
    })
})

type Linha = { codigo: string; referencia_perfil: string | null; cor: string | null; descricao: string; categoria: string }

describe('0114 consolidado — a cascata resolve cada código para o item certo, e a 8431 não troca reforço por cremona', () => {
    const wolff: Linha[] = [
        { codigo: '8431', referencia_perfil: '8431', cor: null, descricao: 'REFORÇO MARCO BR60', categoria: 'REFORCO' },
        ...reforcos.map((r): Linha => ({ codigo: r.codigo, referencia_perfil: r.referencia_perfil, cor: null, descricao: r.descricao, categoria: 'REFORCO' })),
    ]
    const celsus: Linha[] = [
        { codigo: '8431', referencia_perfil: null, cor: null, descricao: 'CREMONA FIXA E6,5 BALANCIM', categoria: 'FERRAGENS' },
        ...ferragens.map((f): Linha => ({ codigo: f.codigo, referencia_perfil: f.referencia_perfil, cor: null, descricao: f.descricao, categoria: 'FERRAGENS' })),
    ]
    const todos = [...wolff, ...celsus]
    it.each(['8440', '8441', '17506', '21500', '21501', '17725', '12058'])('%s resolve para um item só', (c) => {
        const r = resolverPelaReferencia({ codigoDoMotor: `${c}/WOLFF`, descricaoDoMotor: null, corPedida: 'BRANCO' }, todos as never)
        expect(r).toMatchObject({ achada: true })
    })
    it('8431 resolve para o REFORÇO Wolff; com a referência antiga da cremona seria ambígua (a falha que a correção evita)', () => {
        const r = resolverPelaReferencia({ codigoDoMotor: '8431/WOLFF', descricaoDoMotor: null, corPedida: 'BRANCO' }, todos as never) as { achada: boolean; item: { descricao: string } }
        expect(r.achada).toBe(true); expect(r.item.descricao).toMatch(/REFORÇO/)
        const antes = todos.map((i): Linha => (i.categoria === 'FERRAGENS' && i.codigo === '8431' ? { ...i, referencia_perfil: '8431' } : i))
        expect(resolverPelaReferencia({ codigoDoMotor: '8431/WOLFF', descricaoDoMotor: null, corPedida: 'BRANCO' }, antes as never)).toMatchObject({ achada: false, motivo: 'AMBIGUA' })
    })
})
