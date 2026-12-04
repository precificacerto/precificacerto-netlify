import { readFileSync } from 'fs'
import { join } from 'path'
import { avaliarTexto } from '@/lib/atendimentos-ia/avaliador-de-formulas'

const valor = (t: string, v: Record<string, number>) => { const r = avaliarTexto(t, v); if (!r.ok) throw new Error(t); return r.valor }
const SQL = readFileSync(join(process.cwd(), 'supabase/migrations/20261204000500_persiana_lamina_com_ventilacao.sql'), 'utf8')

describe('0132 — persiana: lâmina só com ventilação', () => {
    it('DP-69, MD=1: as fórmulas de antes somavam 60 + 14 = 74 lâminas; a nova dá 74 só na 1317 (PLHT=37)', () => {
        const antes = valor('ROUND(PLHT*0.8)*2', { PLHT: 37 }) as number
        const semVent = valor('ROUND(PLHT-(ROUND(PLHT*0.8)))*2', { PLHT: 37 }) as number
        expect([antes, semVent]).toEqual([60, 14])
        expect(valor('PLHT*2', { PLHT: 37 })).toBe(antes + semVent)
    })
    it('MD=2 (um módulo): PLHT é todas as palhetas, e a soma de antes (80% + resto) é a mesma', () => {
        for (const plht of [20, 23, 37, 41]) {
            expect(valor('PLHT', { PLHT: plht })).toBe((valor('ROUND(PLHT*0.8)', { PLHT: plht }) as number) + (valor('ROUND(PLHT-(ROUND(PLHT*0.8)))', { PLHT: plht }) as number))
        }
    })
    it('a migração só faz UPDATE: sem DROP, sem DELETE, sem TRUNCATE, e não toca a tabela de preços nem o catálogo', () => {
        const sem = SQL.replace(/--.*$/gm, '')
        expect(sem).not.toMatch(/\b(DROP|DELETE|TRUNCATE)\b/i)
        expect(sem).not.toMatch(/orcamentista_tabela_item|orcamentista_catalogo/i)
        expect(sem).toMatch(/BEGIN;[\s\S]*DO \$guarda\$[\s\S]*DO \$verifica\$[\s\S]*COMMIT;/)
    })
})
