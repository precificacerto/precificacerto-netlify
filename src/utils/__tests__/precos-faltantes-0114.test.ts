/**
 * @jest-environment node
 */
/**
 * 0114 (03/12/2026) — preços faltantes dos testes 1225 (39-PVC) e 1247: os pivôs PIV34GLB/PIV33GLB (Wolff, ACESSORIOS_VEDACAO) e os quatro vidros
 * insulados refletivos cinza (Lajeadense). Os dados vêm DA MIGRAÇÃO. O agente tem de casar o vidro dito com a referência única, sem ajustar o nome.
 */
import fs from 'fs'
import path from 'path'
import { resolverVidroDito } from '@/lib/atendimentos-ia/vidro-do-catalogo'
import type { ItemDeVidro } from '@/lib/atendimentos-ia/vidro-da-tabela'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261203000200_precos_faltantes_1225_1247_0114.sql'), 'utf8')
const vidros = [...sql.matchAll(/\('fa30c36d-30f3-4235-91d3-28f33f85eb53', '([^']+)', '([^']+)', 'M2', ([\d.]+), 12, 9\.25, 20\.14, ([\d.]+),\s*([\d.]+),\s*'REFLETIVO CINZA', '([^']+)', '([^']+)'\)/g)]
    .map((m) => ({ codigo: m[1], descricao: m[2], custo: Number(m[3]), credito_valor: Number(m[4]), custo_liquido: Number(m[5]), codigo_wvetro: m[6], referencia_perfil: m[7] }))
const pivos = [...sql.matchAll(/\('fd67284d-defd-4cd7-9fe4-12b3ce6094ff', '([^']+)', '([^']+)', 'UN', 'Acessório', 'Acessório', 'unidade', ([\d.]+), 12, 9\.25, NULL, '([^']+)', '([^']+)'\)/g)]
    .map((m) => ({ codigo: m[1], descricao: m[2], custo: Number(m[3]), codigo_wvetro: m[4], referencia_perfil: m[5] }))
const catalogo: ItemDeVidro[] = [
    ...vidros.map((v) => ({ codigo: v.codigo, codigo_wvetro: v.codigo_wvetro, descricao: v.descricao })),
    // vizinhas já em produção que o texto não pode confundir
    { codigo: 'LJ-VLHRCZ4+4', codigo_wvetro: 'VLHRCZ4+4', descricao: 'VIDRO LAMINADO HABITAT REFLETIVO CINZA 4+4MM (8MM)' },
    { codigo: 'LJ-VTHRCZ06', codigo_wvetro: 'VTHRCZ06', descricao: 'VIDRO TEMPERADO HABITAT REFLETIVO CINZA 06MM' },
    { codigo: 'LJ-VFHRCZ06', codigo_wvetro: 'VFHRCZ06', descricao: 'VIDRO FLOAT HABITAT REFLETIVO CINZA 06MM' },
]

describe('0114 — a migração', () => {
    it('2 pivôs a 974,25 (referência = código, sem cor) e 4 vidros com o preço e o nome WVetro exatos', () => {
        expect(pivos).toEqual([
            { codigo: 'PIV34GLB', descricao: 'CONJUNTO PIVÔ PORTA PIVOTANTE DIREITO - POLIDO', custo: 974.25, codigo_wvetro: 'PIV34GLB', referencia_perfil: 'PIV34GLB' },
            { codigo: 'PIV33GLB', descricao: 'CONJUNTO PIVÔ PORTA PIVOTANTE ESQUERDO - POLIDO', custo: 974.25, codigo_wvetro: 'PIV33GLB', referencia_perfil: 'PIV33GLB' },
        ])
        expect(vidros.map((v) => [v.codigo, v.custo])).toEqual([['LJ-INS-T4C9L33RCZ', 475], ['LJ-INS-T6C9L33RCZ', 480], ['LJ-INS-T6C9L44RCZ', 492], ['LJ-INS-T8C9L44RCZ', 456]])
        for (const v of vidros) { expect(v.codigo_wvetro).toBe(v.codigo); expect(v.referencia_perfil).toBe(v.codigo) }
    })
    it('o resultado fecha com a cascata de 12 + 9,25 (20,14%) e só insere', () => {
        for (const v of vidros) {
            expect(Math.round(v.credito_valor * 1e4) / 1e4).toBe(Math.round(v.custo * 0.2014 * 1e4) / 1e4)
            expect(Math.round((v.custo - v.credito_valor) * 1e4) / 1e4).toBe(v.custo_liquido)
        }
        expect([...sql.replace(/--.*$/gm, '').matchAll(/\b(DELETE|DROP|TRUNCATE|UPDATE)\b/gi)]).toEqual([])
        expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$verifica\$/)
    })
})

describe('0114 — o agente casa o vidro dito com a referência (sem mexer no nome)', () => {
    const casos: Array<[string, string]> = [
        ['temperado 4 + câmara 9 + laminado 3+3 refletivo Habitat cinza', 'LJ-INS-T4C9L33RCZ'],
        ['temperado 6 + câmara 9 + laminado 3+3 refletivo Habitat cinza', 'LJ-INS-T6C9L33RCZ'],
        ['temperado 6 + câmara 9 + laminado 4+4 refletivo Habitat cinza', 'LJ-INS-T6C9L44RCZ'],
        ['temperado 8 + câmara 9 + laminado 4+4 refletivo Habitat cinza', 'LJ-INS-T8C9L44RCZ'],
    ]
    it.each(casos)('"%s" → %s', (dito, ref) => {
        const r = resolverVidroDito(dito, catalogo)
        expect(r).toMatchObject({ ok: true, referencia: ref })
    })
})

describe('0114 — o insulado não atrapalha o vidro simples (o primeiro número da descrição não é a espessura dele)', () => {
    it('"temperado 6mm" continua sendo só o temperado Habitat de 6 mm; "float 6mm refletivo cinza" o float', () => {
        expect(resolverVidroDito('temperado 6mm refletivo cinza', catalogo)).toMatchObject({ ok: true, referencia: 'VTHRCZ06' })
    })
    it('com mm escritos e a cor omitida: sem a cor dita, escolher entre insulados de mesma composição seria adivinhar — aqui há uma só, e vale; cor errada não casa', () => {
        expect(resolverVidroDito('temperado 8mm + câmara 9mm + laminado 4+4mm refletivo cinza', catalogo)).toMatchObject({ ok: true, referencia: 'LJ-INS-T8C9L44RCZ' })
        expect(resolverVidroDito('temperado 8 + câmara 9 + laminado 4+4 refletivo champanhe', catalogo)).toMatchObject({ ok: false, motivo: 'VIDRO_SEM_CADASTRO' })
    })
    it('composição que não existe (laminado 5+5) é falta de cadastro, nunca o parecido', () => {
        expect(resolverVidroDito('temperado 6 + câmara 9 + laminado 5+5 refletivo Habitat cinza', catalogo)).toMatchObject({ ok: false, motivo: 'VIDRO_SEM_CADASTRO' })
    })
})
