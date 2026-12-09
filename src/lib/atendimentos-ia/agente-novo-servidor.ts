/**
 * O AGENTE NOVO POR EMPRESA, lido do banco (etapa 4 do plano, 09/12/2026). SÓ SERVIDOR. A parte pura e a razão estão em `agente-novo.ts`.
 *
 * `orcamentista_config.agente_novo` (migração 20261209000100) liga o modo novo para UMA empresa. FALHA FECHADA: a coluna ausente (antes da migração),
 * a linha ausente ou qualquer erro de leitura dão o modo de hoje — nunca o novo por engano. NUNCA LANÇA: a leitura não pode parar a conversa.
 */
import { supabaseAdmin } from '@/supabase/admin'

export type ModoNovoLido = 'sim' | 'nao' | 'sem_coluna' | 'falhou'

const colunaAusente = (e: { code?: string }) => e.code === '42703' || e.code === 'PGRST204'

export async function lerModoNovoDaEmpresa(tenantId: string): Promise<ModoNovoLido> {
    try {
        const { data, error } = await supabaseAdmin
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a coluna não está em `database.types.ts`
            .from('orcamentista_config' as any).select('agente_novo').eq('tenant_id', tenantId).maybeSingle()
        if (error) return colunaAusente(error) ? 'sem_coluna' : 'falhou'
        return (data as { agente_novo?: unknown } | null)?.agente_novo === true ? 'sim' : 'nao'
    } catch {
        return 'falhou'
    }
}
