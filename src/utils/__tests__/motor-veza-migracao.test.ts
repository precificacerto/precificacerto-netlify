/**
 * @jest-environment node
 */
/**
 * PORTÃO — a carga do Motor Alumínio VEZA v1 (migrações 20261201000001, 10-49, 50 e 90, pedido 0094, 01/12/2026). O payload é remontado dos
 * PRÓPRIOS arquivos de migração, a fonte do banco (a Management API recusa um corpo de 3,4 MB com 413: a carga vai em lotes). Cada asserção falha sem a correção que ela guarda (mutações em `scripts/harness/motor-veza/`).
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { ARQUIVOS_DA_CARGA, ARQUIVO_DA_CRIACAO, DIR_DAS_MIGRACOES, lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { avaliarMigracao } = require('../../../scripts/migracoes/portao.js') as { avaliarMigracao: (arquivo: string, sql: string) => string[] }
const LER = (f: string) => fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')
const LIGACAO = '20261201000090_liga_motor_veza_a_aluminio.sql'
const CONFERENCIA = '20261201000050_motor_veza_conferencia.sql'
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

    it('todos os arquivos passam no portão da migração (BEGIN/COMMIT, guarda, verifica, sem DROP/DELETE/TRUNCATE) e nenhum passa de 300 mil caracteres', () => {
        const todos = [...ARQUIVOS_DA_CARGA(), LIGACAO]
        expect(todos.length).toBeGreaterThan(20)
        for (const f of todos) {
            expect({ f, problemas: avaliarMigracao(f, LER(f)) }).toEqual({ f, problemas: [] })
            expect({ f, grande: LER(f).length > 300_000 }).toEqual({ f, grande: false })
        }
    })

    it('a criação é só a função do importador, com UMA tipologia; os lotes só INSERT; ninguém escreve AUTORIZADO-PO', () => {
        const criacao = LER(ARQUIVO_DA_CRIACAO)
        const fora = criacao.slice(0, criacao.indexOf('$veza$')) + criacao.slice(criacao.indexOf('$veza$::jsonb'))
        expect(fora).toContain('public.superadmin_criar_motor(')
        expect(fora).toContain("ARRAY['ALUMINIO']")
        expect(fora).not.toMatch(/^[ \t]*(UPDATE|INSERT\s+INTO|DELETE)\b/im)
        const inicial = JSON.parse(criacao.slice(criacao.indexOf('$veza$') + 6, criacao.indexOf('$veza$::jsonb')))
        expect(inicial.detalhes).toHaveLength(1)
        for (const f of ARQUIVOS_DA_CARGA().filter((x) => /_carga_/.test(x))) {
            const sql = LER(f)
            const semDados = sql.slice(0, sql.indexOf('$veza$')) + sql.slice(sql.indexOf('$veza$::jsonb'))
            expect({ f, ok: /\bUPDATE\b|\bDELETE\b|\bsuperadmin_criar_motor\b/i.test(semDados.replace(/^--.*$/gm, '')) }).toEqual({ f, ok: false })
            expect(semDados).toMatch(/INSERT INTO public\.orcamentista_motor_\w+ \(motor_id, /)
        }
        for (const f of [...ARQUIVOS_DA_CARGA(), LIGACAO]) expect(LER(f)).not.toMatch(/AUTORIZADO-PO/)
    })

    it('cada lote espera exatamente o que o anterior deixou: o cumulativo fecha com o payload', () => {
        const porTabela: Record<string, number> = { detalhes: 1, tempos: payload.tempos.filter((t) => t.tipologia === payload.detalhes[0].tipologia).length }
        for (const f of ARQUIVOS_DA_CARGA().filter((x) => /_carga_/.test(x))) {
            const sql = LER(f)
            const lista = /^-- LISTA: (\w+)$/m.exec(sql)![1]
            const linhas = (JSON.parse(sql.slice(sql.indexOf('$veza$') + 6, sql.indexOf('$veza$::jsonb'))) as unknown[]).length
            const antes = porTabela[lista] ?? 0
            const guarda = /<> (\d+) THEN\s+RAISE EXCEPTION 'guarda: [\w.]+ do motor nao tem as (\d+)/.exec(sql)!
            const verifica = /<> (\d+) THEN\s+RAISE EXCEPTION 'verifica/.exec(sql.slice(sql.indexOf('$verifica$')))!
            expect({ f, guarda: Number(guarda[1]), verifica: Number(verifica[1]) }).toEqual({ f, guarda: antes, verifica: antes + linhas })
            porTabela[lista] = antes + linhas
        }
        for (const lista of ['regras', 'tipologias', 'formulas', 'detalhes', 'tempos', 'formulas_da_tipologia', 'perfis', 'vidros', 'baguetes', 'insumos', 'variaveis_da_tipologia', 'validacoes', 'otimizacao']) {
            expect({ lista, n: porTabela[lista] ?? 0 }).toEqual({ lista, n: payload[lista].length })
        }
    })

    it('a conferência confere as contagens do payload, tabela por tabela, e acerta o registro da importação', () => {
        const sql = LER(CONFERENCIA)
        const esperado: Array<[string, string]> = [
            ['orcamentista_motor_regra', 'regras'], ['orcamentista_motor_tipologia', 'tipologias'], ['orcamentista_motor_formula_familia', 'formulas'],
            ['orcamentista_motor_tipologia_detalhe', 'detalhes'], ['orcamentista_motor_tipologia_tempo', 'tempos'], ['orcamentista_motor_formula', 'formulas_da_tipologia'],
            ['orcamentista_motor_perfil', 'perfis'], ['orcamentista_motor_vidro', 'vidros'], ['orcamentista_motor_baguete', 'baguetes'], ['orcamentista_motor_insumo', 'insumos'],
            ['orcamentista_motor_variavel', 'variaveis_da_tipologia'], ['orcamentista_motor_validacao', 'validacoes'], ['orcamentista_motor_otimizacao', 'otimizacao'],
        ]
        for (const [tabela, lista] of esperado) {
            const m = new RegExp(`FROM public\\.${tabela} WHERE motor_id = v_motor\\) <> (\\d+) THEN`).exec(sql)
            expect({ tabela, esperado: m ? Number(m[1]) : null }).toEqual({ tabela, esperado: payload[lista].length })
        }
        expect(sql).toContain(`SET regras = ${payload.regras.length}, tipologias = ${payload.tipologias.length}`)
        // a ligação só roda com o motor completo: as MESMAS contagens que a conferência grava
        const liga = LER(LIGACAO)
        expect(liga).toContain(`i.regras = ${payload.regras.length} AND i.tipologias = ${payload.tipologias.length}`)
        expect(liga).toContain(`<> ${payload.perfis.length} THEN`)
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
