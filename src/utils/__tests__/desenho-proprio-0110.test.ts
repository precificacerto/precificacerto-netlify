/**
 * 0110 (02/12/2026) — o desenho próprio das esquadrias: a migração aponta 1.231 linhas do catálogo de desenhos para os 498 PNG gravados em
 * tipologias/proprio-{aluminio|pvc}/, e guarda o caminho WVetro de cada uma. Nada é apagado.
 */
import fs from 'fs'
import path from 'path'
import { avaliarMigracao } from '../../../scripts/migracoes/portao'
import { escolherDesenho, type DesenhoDoCatalogo } from '@/lib/atendimentos-ia/desenho-do-catalogo'

const ARQUIVO = '20261202000190_desenho_proprio_das_esquadrias.sql'
const SQL = fs.readFileSync(path.join(__dirname, '../../../supabase/migrations', ARQUIVO), 'utf8')
const MAPA = [...SQL.matchAll(/\('([0-9a-f-]{36})'::uuid, (NULL|'[^']*'), '([^']*)'\)/g)].map((m) => ({ id: m[1], antigo: m[2] === 'NULL' ? null : m[2].slice(1, -1), novo: m[3] }))

describe('a migração', () => {
    it('o caminho novo cabe na CHECK do banco (orcamentista_tipologia_desenho_caminho_forma): uma pasta depois de tipologias/', () => {
        const FORMA = /^tipologias\/[a-z0-9]+(-[a-z0-9]+)*\/[^/]+$/
        expect(MAPA.filter((m) => !FORMA.test(m.novo))).toEqual([])
        expect(FORMA.test('tipologias/proprio/pvc/x.png')).toBe(false)
    })
    it('passa no portão, sem DROP/DELETE; guarda, verificação e a tabela da volta', () => {
        expect(avaliarMigracao(ARQUIVO, SQL)).toEqual([])
        expect(SQL.replace(/--.*$/gm, '')).not.toMatch(/\b(DROP|DELETE|TRUNCATE)\b/i)
        expect(SQL).toMatch(/CREATE TABLE IF NOT EXISTS public\.orcamentista_tipologia_desenho_wvetro/)
        expect(SQL).toMatch(/REVOKE ALL ON public\.orcamentista_tipologia_desenho_wvetro FROM PUBLIC, anon, authenticated/)
        expect(SQL).toMatch(/nao estao no bucket atendimentos-ia/)
    })
    it('1.231 linhas, ids únicos, 498 desenhos próprios em tipologias/proprio-{aluminio|pvc}/*.png; o antigo nunca é próprio', () => {
        expect(MAPA.length).toBe(1231)
        expect(new Set(MAPA.map((m) => m.id)).size).toBe(1231)
        expect(new Set(MAPA.map((m) => m.novo)).size).toBe(498)
        expect(MAPA.every((m) => /^tipologias\/proprio-(aluminio|pvc)\/[^/]+\.png$/.test(m.novo))).toBe(true)
        expect(MAPA.some((m) => (m.antigo ?? '').startsWith('tipologias/proprio-'))).toBe(false)
        // as 18 linhas por_variavel sem desenho no WVetro: caminho NULL no banco, NULL no mapa (nunca '')
        expect(MAPA.filter((m) => m.antigo === null).length).toBe(18)
        expect(MAPA.some((m) => m.antigo === '')).toBe(false)
    })
})

describe('o 36-ALU com o desenho próprio', () => {
    const NOVO = Object.fromEntries(MAPA.map((m) => [m.id, m.novo]))
    // as três linhas do catálogo como estão em produção (ids lidos em 02/12/2026), com o caminho que a migração grava
    const L = (id: string, codigo: string, descricao: string): DesenhoDoCatalogo =>
        ({ fonte: 'principal', grupo: 'Alumínio', codigo, descricao, condicao: null, caminho_no_storage: NOVO[id] ?? null })
    it('os 3 itens no desenho próprio: RO60-JC200, L30-PG100ST e o MAXL-30-001 = BELMAX-001__padrao__e975464bcd.png', () => {
        const cat = [
            L('a0816410-50ca-4ae9-b05c-05e2c80233f4', 'RO60-JC200', 'JANELA 02 FOLHAS DE CORRER - ROMANA 60'),
            L('d3b43b0d-e98c-4600-9632-2bfadae34621', 'L30-PG100ST', 'PORTA DE GIRO SEM TRAVESSA - LINHA 30'),
            L('0be055da-3f12-49ab-92f5-63837c605b75', 'MAXL-30-001', 'MAXIM-AR 01 MÓDULO - LINHA 30'),
        ]
        const de = (t: string) => { const e = escolherDesenho({ tipologia: t, descricao: null, familia: 'ALUMINIO', valores: {} }, cat); return 'caminho' in e ? e.caminho : e.frase }
        expect([de('RO60-JC200'), de('L30-PG100ST'), de('MAXL-30-001')]).toEqual([
            'tipologias/proprio-aluminio/BL65-JC200__padrao__5a10fc6b93.png',
            'tipologias/proprio-aluminio/L30-PG100ST__padrao__fa023d5284.png',
            'tipologias/proprio-aluminio/BELMAX-001__padrao__e975464bcd.png',
        ])
    })
})
