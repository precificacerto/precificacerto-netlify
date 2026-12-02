/**
 * @jest-environment node
 */
/** 0112 — a cor da porta interna vale contra a lista `cores` da categoria PORTA, somada às do Perfil, numa leitura só; a predominante é do Perfil. */
const linhas: Array<{ tenant_id: string; categoria_chave: string; config: Record<string, unknown> | null }> = []
const consultas: string[] = []
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (t: string) => {
            const f: Array<[string, unknown]> = []; let em: string[] | null = null
            const q: Record<string, unknown> = {}
            q.select = () => q
            q.eq = (c: string, v: unknown) => { f.push([c, v]); return q }
            q.in = (_c: string, vs: string[]) => { em = vs; return q }
            q.then = (ok: (v: unknown) => unknown) => { consultas.push(t); return Promise.resolve({ data: linhas.filter((l) => f.every(([c, v]) => (l as Record<string, unknown>)[c] === v) && (em === null || em.includes(l.categoria_chave))), error: null }).then(ok) }
            return q
        },
    },
}))
import { lerPerfilDaEmpresa } from '@/lib/atendimentos-ia/levantamento-da-conversa'

describe('0112 — as cores da PORTA', () => {
    beforeEach(() => { linhas.length = 0; consultas.length = 0 })
    it('soma as cores da PORTA às do Perfil, sem repetir, em UMA leitura; a predominante continua a do Perfil', async () => {
        linhas.push({ tenant_id: 't', categoria_chave: 'PERFIL', config: { cores: ['BRANCO'], cor_predominante: 'branco' } })
        linhas.push({ tenant_id: 't', categoria_chave: 'PORTA', config: { cores: ['BRANCO', 'PRETO', 'FREIJÓ'], cor_predominante: 'PRETO' } })
        linhas.push({ tenant_id: 'outra', categoria_chave: 'PORTA', config: { cores: ['VERMELHO'] } })
        expect(await lerPerfilDaEmpresa('t')).toEqual({ cores: ['BRANCO', 'PRETO', 'FREIJÓ'], corPredominante: 'BRANCO' })
        expect(consultas).toEqual(['orcamentista_mp_categoria'])
    })
    it('sem categoria PORTA (config nula ou ausente), só as do Perfil; sem nada, lista vazia', async () => {
        linhas.push({ tenant_id: 't', categoria_chave: 'PORTA', config: null })
        expect(await lerPerfilDaEmpresa('t')).toEqual({ cores: [], corPredominante: null })
        linhas.push({ tenant_id: 't', categoria_chave: 'PERFIL', config: { cores: ['PRETO'] } })
        expect((await lerPerfilDaEmpresa('t')).cores).toEqual(['PRETO'])
    })
})
