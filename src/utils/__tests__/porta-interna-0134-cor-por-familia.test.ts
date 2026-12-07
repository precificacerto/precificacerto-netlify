/**
 * @jest-environment node
 */
/** 0134 — a cor da porta é validada pela tabela da FAMÍLIA do item: MJ = BRANCO, PRETO, FREIJÓ; NV = BRANCO, PRETO, AMADEIRADO; só desta empresa. */
type L = Record<string, unknown>
const tabelas: Record<string, L[]> = {}
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (t: string) => {
            const f: Array<[string, unknown]> = []
            const q: Record<string, unknown> = {}
            q.select = () => q
            q.eq = (c: string, v: unknown) => { f.push([c, v]); return q }
            q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: (tabelas[t] ?? []).filter((l) => f.every(([c, v]) => l[c] === v)), error: null }).then(ok)
            return q
        },
    },
}))
import { lerCoresDaPortaPorFamilia } from '@/lib/atendimentos-ia/levantamento-da-conversa'

describe('0134 — as cores de cada família de porta', () => {
    beforeEach(() => {
        tabelas.orcamentista_materia_prima = [
            { id: 'mp-mj', tenant_id: 't', familia: 'PORTA_INTERNA_MJ' }, { id: 'mp-nv', tenant_id: 't', familia: 'PORTA_INTERNA_NV' },
            { id: 'mp-pvc', tenant_id: 't', familia: 'PVC' }, { id: 'mp-x', tenant_id: 'outra', familia: 'PORTA_INTERNA_MJ' },
        ]
        tabelas.orcamentista_mp_categoria = [
            { tenant_id: 't', materia_prima_id: 'mp-mj', categoria_chave: 'PORTA', config: { cores: ['BRANCO', 'PRETO', 'FREIJÓ'] } },
            { tenant_id: 't', materia_prima_id: 'mp-nv', categoria_chave: 'PORTA', config: { cores: ['BRANCO', 'PRETO', 'AMADEIRADO'] } },
            { tenant_id: 't', materia_prima_id: 'mp-pvc', categoria_chave: 'PERFIL', config: { cores: ['PRETO LISO', 'PRETO TEXTURADO'] } },
            { tenant_id: 'outra', materia_prima_id: 'mp-x', categoria_chave: 'PORTA', config: { cores: ['VERMELHO'] } },
        ]
    })
    it('MJ e NV têm cada uma a sua lista; PRETO LISO/TEXTURADO (PVC) não entram', async () => {
        const m = await lerCoresDaPortaPorFamilia('t')
        expect(m.get('PORTA_INTERNA_MJ')).toEqual(['BRANCO', 'PRETO', 'FREIJÓ'])
        expect(m.get('PORTA_INTERNA_NV')).toEqual(['BRANCO', 'PRETO', 'AMADEIRADO'])
        expect(m.has('PVC')).toBe(false)
    })
    it('a lista de outra empresa nunca aparece', async () => {
        expect((await lerCoresDaPortaPorFamilia('t')).get('PORTA_INTERNA_MJ')).not.toContain('VERMELHO')
    })
    it('família sem lista de cores (config nula ou sem cores) fica de fora: não há o que validar', async () => {
        tabelas.orcamentista_mp_categoria[0].config = null
        expect((await lerCoresDaPortaPorFamilia('t')).has('PORTA_INTERNA_MJ')).toBe(false)
    })
})
