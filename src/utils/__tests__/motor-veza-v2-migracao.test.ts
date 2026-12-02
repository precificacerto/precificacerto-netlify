/**
 * @jest-environment node
 */
/**
 * PORTÃO — a carga do Motor Alumínio VEZA v2 (migrações 20261202000001 a 20261202000050, pedido 0099, 02/12/2026). O payload é o das PRÓPRIAS migrações, a fonte do banco.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { ARQUIVOS_DA_CARGA, lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { avaliarMigracao } = require('../../../scripts/migracoes/portao.js') as { avaliarMigracao: (arquivo: string, sql: string) => string[] }
const arquivos = ARQUIVOS_DA_CARGA('v2')
const CONFERENCIA = arquivos.find((f) => f.endsWith('_conferencia.sql')) as string
const SEMENTE = arquivos.find((f) => f.endsWith('000001_motor_veza_aluminio_v2.sql')) as string
const payload = lerPayloadDaMigracao('v2')

describe('migração do motor VEZA v2 — o que entra', () => {
    it('as 15 linhas, 113 tipologias, sem tipologia repetida entre as linhas', () => {
        const linhas = [...new Set(payload.detalhes.map((d) => d.linha))].sort()
        expect(linhas).toHaveLength(15)
        const cod = payload.detalhes.map((d) => d.tipologia)
        expect(cod).toHaveLength(113)
        expect(new Set(cod).size).toBe(cod.length)
    })

    it('nenhuma fórmula ou condição ficou com vírgula decimal (o avaliador a recusa)', () => {
        const colunas: Record<string, string[]> = {
            regras: ['formula_medida', 'formula_qtde', 'condicao'], perfis: ['qtd', 'medida', 'condicao'], insumos: ['qtd', 'condicao'],
            vidros: ['largura', 'altura', 'qtd', 'condicao'], formulas_da_tipologia: ['formula'], variaveis_da_tipologia: ['condicao', 'condicao_opcoes'],
        }
        const com: string[] = []
        for (const [aba, cs] of Object.entries(colunas)) for (const l of payload[aba]) for (const c of cs) if (typeof l[c] === 'string' && /\d,\d/.test(l[c])) com.push(`${aba}.${c}: ${l[c]}`)
        expect(com).toEqual([])
    })

    it('as cores do pedido: nenhum nome antigo de cor nas opções; os tratamentos da família ficam', () => {
        const opcoes = payload.variaveis_da_tipologia.map((v) => v.opcoes ?? '').join('\n')
        expect(opcoes).not.toContain('PINTURA BRANCO BRILHANTE')
        expect(opcoes).not.toContain('PINTURA GRAFITE PEROLIZADO CINZA')
        expect(opcoes).toContain('PINTURA PRETO FOSCO')
    })

    it('todas as migrações da v2 passam no portão da migração e cada uma cabe na API (< 800 KB)', () => {
        expect(arquivos.length).toBeGreaterThanOrEqual(5)
        for (const f of arquivos) {
            const sql = fs.readFileSync(f, 'utf8')
            expect({ f: path.basename(f), problemas: avaliarMigracao(path.basename(f), sql) }).toEqual({ f: path.basename(f), problemas: [] })
            expect({ f: path.basename(f), cabe: Buffer.byteLength(sql, 'utf8') < 800_000 }).toEqual({ f: path.basename(f), cabe: true })
        }
    })

    it('a Otimização entra UMA vez (7), e a Validação só tem as linhas que o arquivo traz', () => {
        expect(payload.otimizacao).toHaveLength(7)
        expect(payload.validacoes.map((v) => v.tipologia).sort()).toEqual(['BELMAX-001', 'MAXL-30-001'])
    })

    it('a semente é a única que chama a função do importador; os lotes são só INSERT em tabelas do motor; a v1 não é tocada nem ligada', () => {
        const semente = fs.readFileSync(SEMENTE, 'utf8')
        expect(semente).toContain('public.superadmin_criar_motor(')
        expect(semente).toContain("ARRAY['ALUMINIO']")
        expect(semente).not.toMatch(/AUTORIZADO-PO/)
        const lotes = arquivos.filter((f) => /_carga_\d+\.sql$/.test(f))
        expect(lotes.length).toBeGreaterThanOrEqual(3)
        for (const f of lotes) {
            const sql = fs.readFileSync(f, 'utf8')
            const fora = sql.replace(/\$veza\$[\s\S]*?\$veza\$/g, '')
            expect(fora).not.toContain('superadmin_criar_motor')
            expect(fora).not.toMatch(/^[ \t]*(UPDATE|DELETE)\b/im)
            const alvos = [...fora.matchAll(/INSERT\s+INTO\s+public\.(\w+)/gi)].map((m) => m[1])
            expect(alvos.length).toBeGreaterThan(0)
            for (const a of alvos) expect(a).toMatch(/^orcamentista_motor_/)
        }
        for (const f of arquivos) expect(fs.readFileSync(f, 'utf8')).not.toMatch(/orcamentista_familia_etapa/)
    })

    it('a conferência confere o TOTAL de cada tabela do motor e não liga etapa', () => {
        const sql = fs.readFileSync(CONFERENCIA, 'utf8')
        const esperado: Array<[string, string]> = [
            ['orcamentista_motor_regra', 'regras'], ['orcamentista_motor_tipologia', 'tipologias'], ['orcamentista_motor_formula_familia', 'formulas'],
            ['orcamentista_motor_tipologia_detalhe', 'detalhes'], ['orcamentista_motor_tipologia_tempo', 'tempos'], ['orcamentista_motor_formula', 'formulas_da_tipologia'],
            ['orcamentista_motor_perfil', 'perfis'], ['orcamentista_motor_vidro', 'vidros'], ['orcamentista_motor_baguete', 'baguetes'], ['orcamentista_motor_insumo', 'insumos'],
            ['orcamentista_motor_variavel', 'variaveis_da_tipologia'], ['orcamentista_motor_validacao', 'validacoes'], ['orcamentista_motor_otimizacao', 'otimizacao'],
        ]
        for (const [tabela, lista] of esperado) {
            const m = new RegExp(`FROM public\\.${tabela} WHERE motor_id = v_motor;\\s+IF v_n <> (\\d+) THEN`).exec(sql)
            expect({ tabela, esperado: m ? Number(m[1]) : null }).toEqual({ tabela, esperado: lista === 'validacoes' ? payload[lista].length : payload[lista].length })
        }
        expect(sql).not.toMatch(/orcamentista_familia_etapa/)
    })
})

describe('migração do motor VEZA v2 — o motor calcula', () => {
    it('112 das 113 tipologias calculam no meio da faixa; a que recusa, recusa nomeado', () => {
        const recusadas: Record<string, string[]> = {}
        for (const d of payload.detalhes) {
            const L = Math.round(((d.larg_min_mm ?? 1000) + (d.larg_max_mm ?? 2000)) / 2)
            const H = Math.round(((d.alt_min_mm ?? 1000) + (d.alt_max_mm ?? 2000)) / 2)
            const r = avaliarTipologia({ tipologia: tipologiaDoPayload(payload, d.tipologia), L_mm: L, H_mm: H, espessura_vidro_mm: 8 })
            if (!('pecas' in r)) recusadas[d.tipologia] = [...new Set(r.recusas.map((x) => x.motivo))]
        }
        // as 112 calculam no meio da faixa; a L30-PG202BCT (porta de giro 2 folhas com bandeira) recusa no meio da faixa com o padrão (medida não positiva em alguma peça): fica registrada,
        // e calcula nas medidas do orçamento 661 (o gabarito usa a L30-PG103CL, não ela). Conferir com o PO/WVetro a faixa dela.
        expect(recusadas).toEqual({ 'L30-PG202BCT': ['COMPRIMENTO_NAO_POSITIVO'] })
    })
})
