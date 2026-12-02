/**
 * @jest-environment node
 */
/** 0099, parte 1 — a última migração (20261202000090) só troca o motor das etapas 1 e 2 do ALUMINIO da De Paula, e os totais que ela confere são os do payload v2. */
import fs from 'fs'
import path from 'path'
import { DIR_DAS_MIGRACOES, lerPayloadDaMigracao } from './fixtures/motor-veza/payload-da-migracao'

const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261202000090_troca_etapas_aluminio_para_motor_v2.sql'), 'utf8')

describe('migração 20261202000090 — etapas do ALUMINIO passam ao motor v2', () => {
    it('é a maior da v2; só UPDATE de motor_id/motor_familia_exigida com tenant, família e número no WHERE; sem DELETE/DROP', () => {
        const arquivos = fs.readdirSync(DIR_DAS_MIGRACOES).filter((f) => f.startsWith('20261202')).sort()
        expect(arquivos[arquivos.length - 1] >= '20261202000090').toBe(true)
        const updates = sql.match(/UPDATE public\.\w+/g) ?? []
        expect(updates).toEqual(['UPDATE public.orcamentista_familia_etapa'])
        expect(sql).toMatch(/e\.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'\s+AND e\.familia = 'ALUMINIO' AND e\.numero IN \(1, 2\)/)
        expect(sql).not.toMatch(/\b(DELETE|DROP|TRUNCATE)\b/i)
        expect(sql).toMatch(/'VEZA Alumínio v2'/)
        expect(sql).not.toMatch(/SET motor_id[^;]*'VEZA Alumínio v1'/)
    })
    it('a guarda aceita etapa na v1 (a troca de verdade) e só aborta com outro motor', () => {
        expect(sql).toMatch(/e\.motor_id <> v_motor AND e\.motor_id IS DISTINCT FROM \(SELECT m1\.id[^)]*'VEZA Alumínio v1'/)
    })
    it('os totais conferidos são os do payload da v2 (guarda e verificação)', () => {
        const p = lerPayloadDaMigracao('v2')
        const quer: Array<[string, number]> = [
            ['orcamentista_motor_regra', p.contagens.regras], ['orcamentista_motor_tipologia', p.contagens.tipologias],
            ['orcamentista_motor_formula_familia', p.formulas.length], ['orcamentista_motor_tipologia_detalhe', p.detalhes.length],
            ['orcamentista_motor_formula', p.formulas_da_tipologia.length], ['orcamentista_motor_perfil', p.perfis.length], ['orcamentista_motor_vidro', p.vidros.length],
            ['orcamentista_motor_baguete', p.baguetes.length], ['orcamentista_motor_insumo', p.insumos.length], ['orcamentista_motor_variavel', p.variaveis_da_tipologia.length],
            ['orcamentista_motor_validacao', p.validacoes.length], ['orcamentista_motor_otimizacao', p.otimizacao.length],
        ]
        for (const [tabela, n] of quer) {
            const re = new RegExp(`FROM public\\.${tabela} WHERE motor_id = v_motor;\\s+IF v_n <> (\\d+) THEN`, 'g')
            const achados = [...sql.matchAll(re)].map((m) => Number(m[1]))
            expect({ tabela, achados }).toEqual({ tabela, achados: [n, n] })
        }
    })
})
