/**
 * @jest-environment node
 *
 * PORTÃO — a LEITURA do catálogo de instruções por família (0135, 04/12/2026): antes da migração a tabela não existe e a leitura devolve vazio (vale o texto
 * da empresa, como era); qualquer outro erro do banco NÃO é calado.
 */
let resposta: { data: unknown; error: { code: string; message: string } | null }
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: { from: () => ({ select: () => Promise.resolve(resposta) }) },
}))
import { lerInstrucoesDasFamilias } from '@/lib/atendimentos-ia/catalogo-de-agentes'

describe('lerInstrucoesDasFamilias', () => {
    it.each(['42P01', 'PGRST205'])('tabela inexistente (%s, antes da migração): lista vazia, sem erro', async (code) => {
        resposta = { data: null, error: { code, message: 'relation does not exist' } }
        expect(await lerInstrucoesDasFamilias()).toEqual([])
    })
    it('outro erro do banco sobe, nomeando a tabela — nunca vira "sem instrução" em silêncio', async () => {
        resposta = { data: null, error: { code: '57014', message: 'statement timeout' } }
        await expect(lerInstrucoesDasFamilias()).rejects.toThrow('orcamentista_familia_instrucao_catalogo: statement timeout')
    })
    it('lê as linhas no formato do código', async () => {
        resposta = { data: [{ familia: 'PVC', etapa_catalogo_id: 'e1', instrucao: 'texto', versao: 3, atualizado_em: '2026-12-04T00:00:00Z' }], error: null }
        expect(await lerInstrucoesDasFamilias()).toEqual([{ familia: 'PVC', etapaCatalogoId: 'e1', instrucao: 'texto', versao: 3, atualizadoEm: '2026-12-04T00:00:00Z' }])
    })
})
