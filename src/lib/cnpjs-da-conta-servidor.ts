/**
 * Leitura dos CNPJs da empresa com a alíquota do DAS CALCULADA (06/12/2026): do Anexo e do faturamento de 12 meses que a conta informou, nas faixas de
 * `simples_nacional_brackets`. Sempre pelo `tenant_id` do chamador. Tabela ou coluna ainda não aplicada (migrações 000300/000500): `undefined`, e a tela
 * não mostra o cartão. Qualquer outra falha é erro com o código. Alíquota que não se calcula = `null` (nunca zero).
 */
import { supabaseAdmin } from '@/supabase/admin'
import { aliquotaEfetivaDoSimples, type FaixaDoSimples } from '@/lib/simples-das'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o cliente do servidor não carrega o `Database` tipado do navegador
const db = () => supabaseAdmin as any

export type CnpjDaConta = {
    id: string; cnpj: string; nome: string | null; regime_tributario: 'LUCRO_REAL' | 'SIMPLES_NACIONAL'
    simples_anexo: string | null; simples_receita_12m: number | null; das_calculado_pct: number | null
}
export class FalhaDosCnpjs extends Error { constructor(public onde: string, public codigo?: string) { super(`${onde}: ${codigo ?? 'falha'}`) } }
const AINDA_NAO_APLICADA = ['42P01', '42703', 'PGRST205', 'PGRST204']

export async function lerCnpjsDaConta(tenantId: string): Promise<CnpjDaConta[] | undefined> {
    const { data, error } = await db().from('orcamentista_empresa_cnpj').select('id, cnpj, nome, regime_tributario, simples_anexo, simples_receita_12m').eq('tenant_id', tenantId)
    if (error) {
        if (AINDA_NAO_APLICADA.includes((error as { code?: string }).code ?? '')) return undefined
        throw new FalhaDosCnpjs('orcamentista_empresa_cnpj', (error as { code?: string }).code)
    }
    const linhas = (data ?? []) as Array<Record<string, unknown>>
    const precisaDeFaixas = linhas.some((l) => l.regime_tributario === 'SIMPLES_NACIONAL' && l.simples_anexo && l.simples_receita_12m !== null && l.simples_receita_12m !== undefined)
    let faixas: FaixaDoSimples[] = []
    if (precisaDeFaixas) {
        const f = await db().from('simples_nacional_brackets').select('anexo, revenue_min, revenue_max, nominal_rate, deduction')
        if (f.error) throw new FalhaDosCnpjs('simples_nacional_brackets', (f.error as { code?: string }).code)
        faixas = (f.data ?? []) as FaixaDoSimples[]
    }
    return linhas.map((l) => ({
        id: String(l.id), cnpj: String(l.cnpj), nome: (l.nome as string | null) ?? null, regime_tributario: l.regime_tributario as CnpjDaConta['regime_tributario'],
        simples_anexo: (l.simples_anexo as string | null) ?? null,
        simples_receita_12m: l.simples_receita_12m === null || l.simples_receita_12m === undefined ? null : Number(l.simples_receita_12m),
        das_calculado_pct: l.regime_tributario === 'SIMPLES_NACIONAL' ? aliquotaEfetivaDoSimples(l.simples_anexo, l.simples_receita_12m, faixas) : null,
    })).sort((a, b) => a.regime_tributario.localeCompare(b.regime_tributario, 'pt-BR') || a.cnpj.localeCompare(b.cnpj))
}
