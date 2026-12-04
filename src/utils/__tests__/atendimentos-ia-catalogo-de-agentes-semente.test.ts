/**
 * @jest-environment node
 *
 * PORTÃO — a SEMENTE do catálogo de agentes (0135, 04/12/2026, migração 20261204001300): o texto que a migração grava é o texto que o código tinha, byte a byte.
 * É a "paridade da semente": a fixture dos testes (`fixtures/agentes-do-catalogo.ts`) e o SQL contam a mesma coisa; se um mudar sem o outro, este portão fica vermelho.
 * Cada asserção falha sem a correção: tirar uma seção do SQL, ou mudar uma letra do texto, derruba a linha que a contém.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { TEXTOS_DOS_AGENTES } from '@/utils/__tests__/fixtures/agentes-do-catalogo'

const SQL = readFileSync(join(__dirname, '../../../supabase/migrations/20261204001300_catalogo_de_agentes.sql'), 'utf8').replace(/\r\n/g, '\n')
const BLOCOS = [...SQL.matchAll(/\$t\$([\s\S]*?)\$t\$/g)].map((m) => m[1])

describe('a semente do catálogo de agentes é o texto do código', () => {
    it('a migração tem os 19 textos de seção + as 4 instruções da família entre $t$…$t$', () => {
        // 19 seções semeadas dos quatro agentes + as 4 instruções (as 4 etapas 1 da De Paula, copiadas por SELECT, não entram como bloco): o piso protege contra seção perdida
        expect(BLOCOS.length).toBeGreaterThanOrEqual(19)
    })

    it.each(Object.entries(TEXTOS_DOS_AGENTES))('o texto "%s" da fixture: toda linha dele está num bloco da semente, e nenhum bloco é só ruído', (_campo, texto) => {
        const doSql = BLOCOS.join('\n')
        const faltam = texto.split('\n').filter((l) => l.trim() !== '').filter((l) => !doSql.includes(l))
        expect(faltam).toEqual([])
    })

    it('o inverso: toda linha de bloco da semente que é de agente existe em algum texto da fixture (nada semeado a mais)', () => {
        const juntos = Object.values(TEXTOS_DOS_AGENTES).join('\n')
        // os blocos de instrução da família (levantamento da empresa) não são texto de agente: ficam fora desta conta
        const blocosDeAgente = BLOCOS.filter((b) => juntos.includes(b.split('\n').find((l) => l.trim() !== '') ?? '\u0000'))
        expect(blocosDeAgente.length).toBeGreaterThanOrEqual(19)
        const sobras = blocosDeAgente.flatMap((b) => b.split('\n')).filter((l) => l.trim() !== '').filter((l) => !juntos.includes(l))
        expect(sobras).toEqual([])
    })

    it('sem a razão social da empresa de origem no texto semeado, e sem CR', () => {
        expect(SQL.toLowerCase().replace(/--.*$/gm, '')).not.toMatch(/\$t\$[^$]*de paula[^$]*\$t\$/)
        expect(BLOCOS.some((b) => b.includes('\r'))).toBe(false)
    })

    it('não apaga nada: a migração não tem DROP, TRUNCATE nem DELETE', () => {
        const semComentario = SQL.replace(/--.*$/gm, '')
        // instruções destrutivas: `ON DELETE …` (FK) e `FOR DELETE` (política) não apagam nada e ficam de fora
        expect(semComentario).not.toMatch(/\b(DELETE\s+FROM|DROP\s+(TABLE|COLUMN|CONSTRAINT|FUNCTION|TRIGGER|POLICY|INDEX|SCHEMA)|TRUNCATE|ALTER\s+TABLE[^;]*\bDROP\b)/i)
    })
})
