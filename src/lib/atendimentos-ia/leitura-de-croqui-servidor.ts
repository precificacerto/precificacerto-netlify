/**
 * Atendimentos I.A. — o PADRÃO POR AMBIENTE da empresa, lido do banco (dono do produto, 08/12/2026). SÓ SERVIDOR. A parte pura e a razão estão
 * em `leitura-de-croqui.ts`.
 *
 * NUNCA LANÇA: o padrão é ponto de partida, e a falta dele não pode parar a conversa. A tabela ausente é `sem_tabela`; outra falha é `falhou`
 * (a linha [IA] diz qual); nos dois casos, nenhuma seção no prompt.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { padroesPreenchidos, type PadraoDoAmbiente } from '@/lib/atendimentos-ia/leitura-de-croqui'

export type PadroesLidos = { padroes: PadraoDoAmbiente[]; estado: 'sim' | 'vazio' | 'sem_tabela' | 'falhou' }

const tabelaAusente = (e: { code?: string }) => e.code === '42P01' || e.code === 'PGRST205'

export async function lerPadroesDoAmbiente(tenantId: string): Promise<PadroesLidos> {
    try {
        const { data, error } = await supabaseAdmin
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a tabela não está em `database.types.ts`
            .from('orcamentista_padrao_ambiente' as any).select('ambiente, tipologia_usual, vidro_padrao').eq('tenant_id', tenantId)
        if (error) return { padroes: [], estado: tabelaAusente(error) ? 'sem_tabela' : 'falhou' }
        const padroes = padroesPreenchidos((data ?? []) as unknown as Array<Record<string, unknown>>)
        return { padroes, estado: padroes.length ? 'sim' : 'vazio' }
    } catch {
        return { padroes: [], estado: 'falhou' }
    }
}
