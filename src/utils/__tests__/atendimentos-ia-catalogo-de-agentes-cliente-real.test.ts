/**
 * @jest-environment node
 *
 * PORTÃO — o leitor do catálogo usa o cliente REAL de `@/supabase/admin` (URGENTE 0136, 05/12/2026): o `require` dinâmico do #466 devolvia `undefined` no bundle de
 * produção e TODA mensagem caía em "Cannot read properties of undefined (reading 'from')". Os outros testes trocam o módulo inteiro por um fake e não viam.
 * Aqui o módulo NÃO é mockado: só o método `from` do cliente exportado é trocado, então o leitor só funciona se importar `supabaseAdmin` de verdade.
 */
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { supabaseAdmin } from '@/supabase/admin'
// o setup troca `lerTextosDosAgentes` por um fake em todo teste: aqui vale o módulo REAL
const { lerTextosDosAgentes, lerInstrucoesDasFamilias, FaltaDeConfiguracao } = jest.requireActual('@/lib/atendimentos-ia/catalogo-de-agentes') as typeof import('@/lib/atendimentos-ia/catalogo-de-agentes')

const tabelas: string[] = []
function fingir(linhas: Record<string, unknown[]>) {
    return jest.spyOn(supabaseAdmin, 'from').mockImplementation(((t: string) => {
        tabelas.push(t)
        const r = Promise.resolve({ data: linhas[t] ?? [], error: null })
        const q: Record<string, unknown> = { select: () => q, order: () => q, then: r.then.bind(r) }
        return q
    }) as never)
}
beforeEach(() => { tabelas.length = 0 })
afterEach(() => jest.restoreAllMocks())

describe('o leitor do catálogo passa pelo cliente real exportado', () => {
    it('o cliente existe (a carga do módulo não depende de mock) e o leitor das instruções chega nele', async () => {
        expect(supabaseAdmin).toBeDefined()
        fingir({ orcamentista_familia_instrucao_catalogo: [{ familia: 'PVC', etapa_catalogo_id: 'e', instrucao: 'x', versao: 1, atualizado_em: 'd' }] })
        expect(await lerInstrucoesDasFamilias()).toHaveLength(1)
        expect(tabelas).toEqual(['orcamentista_familia_instrucao_catalogo'])
    })
    it('o leitor dos textos lê agentes e seções pelo cliente real; catálogo vazio é falta nomeada, não "reading from"', async () => {
        fingir({})
        await expect(lerTextosDosAgentes()).rejects.toBeInstanceOf(FaltaDeConfiguracao)
        expect(tabelas.sort()).toEqual(['orcamentista_agente_catalogo', 'orcamentista_agente_secao'])
    })
})

describe('nenhum arquivo do lib puxa o cliente de serviço por require', () => {
    const pasta = join(__dirname, '../../lib/atendimentos-ia')
    it.each(readdirSync(pasta).filter((f) => f.endsWith('.ts')))('%s', (arquivo) => {
        expect(readFileSync(join(pasta, arquivo), 'utf8')).not.toMatch(/require\(\s*['"]@\/supabase\/admin['"]\s*\)/)
    })
})
