/**
 * @jest-environment node
 */
/**
 * PORTÃO — a carga do Motor Alumínio VEZA v1 (migrações 20261201000001 e 20261201000002, pedido 0094, 01/12/2026). O payload é o da PRÓPRIA
 * migração, a fonte do banco. Cada asserção falha sem a correção que ela guarda (mutações em `scripts/harness/motor-veza/`).
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { ARQUIVO_DA_MIGRACAO, lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { avaliarMigracao } = require('../../../scripts/migracoes/portao.js') as { avaliarMigracao: (arquivo: string, sql: string) => string[] }
const DIR = path.dirname(ARQUIVO_DA_MIGRACAO)
const LIGACAO = path.join(DIR, '20261201000002_liga_motor_veza_a_aluminio.sql')
const payload = lerPayloadDaMigracao()

describe('migração do motor VEZA — o que entra', () => {
    it('as 12 linhas, as 98 tipologias, sem tipologia repetida entre as linhas', () => {
        const linhas = [...new Set(payload.detalhes.map((d) => d.linha))].sort()
        expect(linhas).toEqual([
            'VEZA | ACOPLE', 'VEZA | BELÍSSIMA 40', 'VEZA | BELÍSSIMA 65', 'VEZA | LINHA 25', 'VEZA | LINHA 30', 'VEZA | LINHA 42',
            'VEZA | MAXIM-AR BELÍSSIMA', 'VEZA | MINIMALISTA', 'VEZA | PORTÕES', 'VEZA | REVESTIMENTO', 'VEZA | ROMANA 60', 'VEZA | ROMANA 80',
        ])
        const cod = payload.detalhes.map((d) => d.tipologia)
        expect(new Set(cod).size).toBe(cod.length)
        expect(payload.tipologias).toHaveLength(98)
        expect(payload.regras).toHaveLength(3718)
        expect(payload.perfis).toHaveLength(3964)
        expect(payload.contagens).toEqual({ regras: 3718, tipologias: 98, normalizados: 0 })
    })

    it('nenhuma fórmula ou condição ficou com vírgula decimal (o avaliador a recusa); a lista de espessuras segue com vírgula', () => {
        const colunas: Record<string, string[]> = {
            regras: ['formula_medida', 'formula_qtde', 'condicao'], perfis: ['qtd', 'medida', 'condicao'], insumos: ['qtd', 'condicao'],
            vidros: ['largura', 'altura', 'qtd', 'condicao'], formulas_da_tipologia: ['formula'], variaveis_da_tipologia: ['condicao', 'condicao_opcoes'],
        }
        const com: string[] = []
        for (const [aba, cs] of Object.entries(colunas)) for (const l of payload[aba]) for (const c of cs) if (typeof l[c] === 'string' && /\d,\d/.test(l[c])) com.push(`${aba}.${c}: ${l[c]}`)
        expect(com).toEqual([])
        expect(payload.baguetes.some((b) => /\d,\d/.test(b.espessuras_vidro ?? ''))).toBe(true)
        expect(payload.perfis.some((p) => p.medida === '(L-FLEE)/2-92.5')).toBe(true) // 92,5 virou 92.5
    })

    it('as cores do pedido: BRANCO e GRAFITE PEROLIZADO nas opções; nenhum nome antigo sobra; PRETO FOSCO e MADEIRA CEREJEIRA REAL intactos', () => {
        const opcoes = payload.variaveis_da_tipologia.map((v) => v.opcoes ?? '').join('\n')
        expect(opcoes).not.toContain('PINTURA BRANCO BRILHANTE')
        expect(opcoes).not.toContain('PINTURA GRAFITE PEROLIZADO CINZA')
        expect(opcoes).toContain('2 = BRANCO [2]')
        expect(opcoes).toContain('2 = GRAFITE PEROLIZADO [2]')
        expect(opcoes).toContain('PINTURA PRETO FOSCO')
        expect(opcoes).toContain('PINTURA MADEIRA CEREJEIRA REAL')
    })

    it('as duas migrações passam no portão da migração (BEGIN/COMMIT, guarda, verifica, sem DROP/DELETE/TRUNCATE)', () => {
        expect(avaliarMigracao('20261201000001_motor_veza_aluminio.sql', fs.readFileSync(ARQUIVO_DA_MIGRACAO, 'utf8'))).toEqual([])
        expect(avaliarMigracao('20261201000002_liga_motor_veza_a_aluminio.sql', fs.readFileSync(LIGACAO, 'utf8'))).toEqual([])
    })

    it('a carga é só INSERT pela função do importador: não toca motor existente, não escreve AUTORIZADO-PO', () => {
        const sql = fs.readFileSync(ARQUIVO_DA_MIGRACAO, 'utf8')
        const fora = sql.slice(0, sql.indexOf('$veza$')) + sql.slice(sql.indexOf('$veza$::jsonb'))
        expect(fora).toContain('public.superadmin_criar_motor(')
        expect(fora).not.toMatch(/^[ \t]*(UPDATE|INSERT\s+INTO|DELETE)\b/im)
        expect(sql).not.toMatch(/AUTORIZADO-PO/)
        expect(fora).toContain("ARRAY['ALUMINIO']")
    })

    it('a verificação da carga confere as contagens do payload, tabela por tabela', () => {
        const sql = fs.readFileSync(ARQUIVO_DA_MIGRACAO, 'utf8')
        const esperado: Array<[string, string]> = [
            ['orcamentista_motor_regra', 'regras'], ['orcamentista_motor_tipologia', 'tipologias'], ['orcamentista_motor_formula_familia', 'formulas'],
            ['orcamentista_motor_tipologia_detalhe', 'detalhes'], ['orcamentista_motor_tipologia_tempo', 'tempos'], ['orcamentista_motor_formula', 'formulas_da_tipologia'],
            ['orcamentista_motor_perfil', 'perfis'], ['orcamentista_motor_vidro', 'vidros'], ['orcamentista_motor_baguete', 'baguetes'], ['orcamentista_motor_insumo', 'insumos'],
            ['orcamentista_motor_variavel', 'variaveis_da_tipologia'], ['orcamentista_motor_validacao', 'validacoes'], ['orcamentista_motor_otimizacao', 'otimizacao'],
        ]
        for (const [tabela, lista] of esperado) {
            const re = new RegExp(`FROM public\\.${tabela} WHERE motor_id = v_motor;\\s+IF v_n <> (\\d+) THEN`)
            const m = re.exec(sql)
            expect({ tabela, esperado: m ? Number(m[1]) : null }).toEqual({ tabela, esperado: payload[lista].length })
        }
    })
})

describe('migração do motor VEZA — o motor calcula', () => {
    it('as 113 tipologias calculam no meio da faixa, menos a RIPADO 2: recusa NOMEADA pela variável ESPAÇOENTRERIPADO (acento aceito; valor depende do PO)', () => {
        const recusadas: Record<string, string[]> = {}
        for (const d of payload.detalhes) {
            const L = Math.round(((d.larg_min_mm ?? 1000) + (d.larg_max_mm ?? 2000)) / 2)
            const H = Math.round(((d.alt_min_mm ?? 1000) + (d.alt_max_mm ?? 2000)) / 2)
            const r = avaliarTipologia({ tipologia: tipologiaDoPayload(payload, d.tipologia), L_mm: L, H_mm: H, espessura_vidro_mm: 8 })
            if (!('pecas' in r)) recusadas[d.tipologia] = [...new Set(r.recusas.map((x) => x.motivo))]
        }
        expect(recusadas).toEqual({ 'RIPADO 2 /VEZA': ['VARIAVEL_SEM_VALOR'] })
    })
})
