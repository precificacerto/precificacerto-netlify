/**
 * @jest-environment node
 *
 * 0104 (02/12/2026) — a REFERÊNCIA numa coluna só, em toda categoria: a migração 20261202000150 só PREENCHE (nenhum preço muda), e a busca do cálculo é
 * referência + cor — o que ainda cai no código do fornecedor é exceção, com aviso no rastro.
 */
import fs from 'fs'
import path from 'path'
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
import { avisoDaQuedaNoCodigo } from '@/lib/atendimentos-ia/custo-do-orcamento-servidor'
import { resolverReferencia, type ContextoDaResolucao, type ItemResolvivel, type ReferenciaProcurada } from '@/lib/atendimentos-ia/resolucao-de-referencia'

const sql = fs.readFileSync(path.join(__dirname, '../../../supabase/migrations/20261202000150_referencia_em_toda_tabela_de_fornecedor_0104.sql'), 'utf8')
const semComentario = sql.replace(/--.*$/gm, '')

describe('migração 20261202000150 — só preenche a referência', () => {
    it('só UPDATE de referencia_perfil, e só onde ela é nula; nenhum preço, cor, código ou crédito no SET; sem apagar nada', () => {
        expect(semComentario).not.toMatch(/\b(DELETE|DROP|TRUNCATE|INSERT)\b/i)
        const sets = [...semComentario.matchAll(/UPDATE public\.(\w+)(?: i)?\s+SET ([^\n]+)/g)].map((m) => `${m[1]}: ${m[2].trim()}`)
        expect(sets).toHaveLength(2)
        for (const s of sets) expect(s).toMatch(/^orcamentista_tabela_item: referencia_perfil = /)
        expect((semComentario.match(/referencia_perfil IS NULL/g) ?? []).length).toBeGreaterThanOrEqual(2)
        for (const u of semComentario.split('UPDATE public.').slice(1)) expect(u.slice(0, u.indexOf(';'))).toMatch(/referencia_perfil IS NULL/)
        expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$verifica\$/)
    })
    it('as contagens medidas no banco: PVC 43 + 212 + 1 + 21 + 13 = 290, e 240 de vidro; a linha com cor no item não é preenchida', () => {
        const esperadas = [...sql.matchAll(/IF n NOT IN \((\d+), 0\)/g)].map((m) => Number(m[1]))
        expect(esperadas).toEqual([43, 212, 1, 21, 13, 240])
        expect(esperadas.slice(0, 5).reduce((a, b) => a + b, 0)).toBe(290)
        expect(semComentario).toMatch(/SET referencia_perfil = regexp_replace\(i\.codigo[^\n]+\n\s+FROM[^;]+i\.cor IS NULL/)
        expect(semComentario).toMatch(/SET referencia_perfil = codigo_wvetro/)
    })
    it('a referência é o código SEM o sufixo do fornecedor, só da linha que um motor da MESMA família pede', () => {
        const re = /regexp_replace\(i\.codigo, '\\s\*\/\\s\*\[A-Za-z\]\+\\s\*\$', ''\)/
        expect(sql).toMatch(re)
        expect(new RegExp('\\s*/\\s*[A-Za-z]+\\s*$')[Symbol.replace]('1326/WOLFF', '')).toBe('1326')
        expect(sql).toMatch(/p\.familia = t\.familia AND p\.ref = /)
    })
})

describe('a busca: referência + cor; a queda no código é exceção com aviso', () => {
    const ctx: ContextoDaResolucao = { cores: [], grupoDeCor: 'ACESSORIOS' }
    const pedido = (codigo: string, cor: string | null): ReferenciaProcurada => ({ codigoDoMotor: codigo, codigoDaPonte: null, ponteDoCodigo: [], descricaoDoMotor: 'ROLDANA DUPLA', corPedida: cor })
    it('a linha preenchida (referência, sem cor) é achada pela referência em qualquer cor — a mesma linha que o código exato achava', () => {
        const antes: ItemResolvivel[] = [{ codigo: '10457', descricao: 'ROLDANA DUPLA COM REGULAGEM' }]
        const depois: ItemResolvivel[] = [{ ...antes[0], referencia_perfil: '10457', cor: null }]
        for (const cor of ['BRANCO', 'PRETO LISO', null]) {
            const a = resolverReferencia(pedido('10457/CELSUS', cor), antes, ctx)
            const d = resolverReferencia(pedido('10457/CELSUS', cor), depois, ctx)
            expect('item' in a && a.como).toBe('exato')
            expect('item' in d && d.como).toBe('referencia')
            expect('item' in a && 'item' in d && a.item.codigo === d.item.codigo).toBe(true)
        }
    })
    it('o aviso do rastro nomeia o caminho, o pedido, o achado e o degrau', () => {
        expect(avisoDaQuedaNoCodigo('insumo', '10457/CELSUS', '10457', 'exato')).toBe('[REFERENCIA] queda_no_codigo caminho=insumo pedido=10457/CELSUS achado=10457 como=exato')
    })
})
