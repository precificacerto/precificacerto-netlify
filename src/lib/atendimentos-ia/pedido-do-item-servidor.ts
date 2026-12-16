/**
 * O PEDIDO DO ITEM no banco (20261216000600): gravado na etapa 1 (a ficha), lido depois do "sim" (o motor) e pelo arquivo para conferir.
 * Sem a migração aplicada (42703 / PGRST204), nada quebra: a gravação devolve 'sem_migracao' e a leitura, um mapa vazio.
 */
import { supabaseAdmin } from '@/supabase/admin'

const colunaAusente = (e: { code?: string } | null | undefined) => e?.code === '42703' || e?.code === 'PGRST204'

/** Grava o pedido de cada item (por ordem), só no levantamento e na empresa dados. Devolve quantos gravou, ou 'sem_migracao'. */
export async function gravarPedidos(tenantId: string, levantamentoId: string, pedidos: ReadonlyMap<number, string>): Promise<number | 'sem_migracao'> {
    let n = 0
    for (const [ordem, pedido] of pedidos) {
        const { data, error } = await supabaseAdmin.from('orcamentista_levantamento_item').update({ pedido })
            .eq('tenant_id', tenantId).eq('levantamento_id', levantamentoId).eq('ordem', ordem).select('id')
        if (colunaAusente(error)) return 'sem_migracao'
        if (error) throw new Error(`orcamentista_levantamento_item (pedido, item ${ordem}): ${error.message}`)
        // R1: o update atinge a linha do item, e só ela
        if ((data ?? []).length !== 1) throw new Error(`orcamentista_levantamento_item (pedido, item ${ordem}): o update atingiu ${(data ?? []).length} linha(s), e devia atingir 1`)
        n += 1
    }
    return n
}

/** Os pedidos gravados do levantamento, por ordem. Sem a coluna, vazio. */
export async function lerPedidos(tenantId: string, levantamentoId: string): Promise<Map<number, string>> {
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento_item').select('ordem, pedido')
        .eq('tenant_id', tenantId).eq('levantamento_id', levantamentoId)
    if (colunaAusente(error)) return new Map()
    if (error) throw new Error(`orcamentista_levantamento_item (pedido): ${error.message}`)
    const r = new Map<number, string>()
    for (const l of (data ?? []) as Array<{ ordem: number; pedido: string | null }>) if (typeof l.pedido === 'string' && l.pedido.trim() !== '') r.set(l.ordem, l.pedido)
    return r
}
