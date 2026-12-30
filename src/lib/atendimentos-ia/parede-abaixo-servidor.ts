/**
 * A PAREDE ABAIXO DA JANELA no banco (`orcamentista_levantamento_item.parede_abaixo_mm`, migração 20261231000700; a regra em `parede-abaixo.ts`).
 * Gravada por um UPDATE próprio, depois do levantamento — fora de `camposDoItem`, como o pedido do item: o UPDATE do item não a toca, e a conversa
 * só a escreve quando a mensagem a disse. Sem a migração aplicada (42703 / PGRST204), nada quebra: a gravação devolve 'sem_migracao' e a leitura,
 * um mapa vazio (a folha sai sem a linha, como antes).
 */
import { supabaseAdmin } from '@/supabase/admin'

const colunaAusente = (e: { code?: string } | null | undefined) => e?.code === '42703' || e?.code === 'PGRST204'

/** Grava a parede abaixo de cada item (por ordem), só no levantamento e na empresa dados. Devolve quantos gravou, ou 'sem_migracao'. */
export async function gravarParedesAbaixo(tenantId: string, levantamentoId: string, paredes: ReadonlyMap<number, number>): Promise<number | 'sem_migracao'> {
    let n = 0
    for (const [ordem, parede_abaixo_mm] of paredes) {
        const { data, error } = await supabaseAdmin.from('orcamentista_levantamento_item').update({ parede_abaixo_mm })
            .eq('tenant_id', tenantId).eq('levantamento_id', levantamentoId).eq('ordem', ordem).select('id')
        if (colunaAusente(error)) return 'sem_migracao'
        if (error) throw new Error(`orcamentista_levantamento_item (parede_abaixo_mm, item ${ordem}): ${error.message}`)
        // R1: o update atinge a linha do item, e só ela
        if ((data ?? []).length !== 1) throw new Error(`orcamentista_levantamento_item (parede_abaixo_mm, item ${ordem}): o update atingiu ${(data ?? []).length} linha(s), e devia atingir 1`)
        n += 1
    }
    return n
}

/** As paredes gravadas do levantamento, por ordem (só as informadas). Sem a coluna, vazio. */
export async function lerParedesAbaixo(tenantId: string, levantamentoId: string): Promise<Map<number, number>> {
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento_item').select('ordem, parede_abaixo_mm')
        .eq('tenant_id', tenantId).eq('levantamento_id', levantamentoId)
    if (colunaAusente(error)) return new Map()
    if (error) throw new Error(`orcamentista_levantamento_item (parede_abaixo_mm): ${error.message}`)
    const r = new Map<number, number>()
    for (const l of (data ?? []) as Array<{ ordem: number; parede_abaixo_mm: number | null }>) if (typeof l.parede_abaixo_mm === 'number') r.set(Number(l.ordem), l.parede_abaixo_mm)
    return r
}

/** As paredes dos itens do levantamento pelo id do item (o orçamento lê pelo `levantamento_item_id`). Sem a coluna, vazio. */
export async function lerParedesAbaixoPorItem(tenantId: string, ids: readonly string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map()
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento_item').select('id, parede_abaixo_mm').eq('tenant_id', tenantId).in('id', [...ids])
    if (colunaAusente(error)) return new Map()
    if (error) throw new Error(`orcamentista_levantamento_item (parede_abaixo_mm): ${error.message}`)
    const r = new Map<string, number>()
    for (const l of (data ?? []) as Array<{ id: string; parede_abaixo_mm: number | null }>) if (typeof l.parede_abaixo_mm === 'number') r.set(String(l.id), l.parede_abaixo_mm)
    return r
}

/**
 * Os itens com a parede gravada: o item que não a traz (a leitura do item não pede a coluna) a recebe do banco, por ordem. É o MESMO caminho para
 * as duas montagens da folha — o arquivo enviado (`gerarArquivoDoLevantamento`) e o resumo refeito do gravado (`dadosDaFolhaGravada`) —, para o
 * resumo do "nada mudou" (R2) ler o mesmo nas duas (`copia-divergente.md`). Nenhum item sem parede, nenhuma leitura.
 */
export async function comAsParedesGravadas<I extends { ordem: number; parede_abaixo_mm?: number | null }>(tenantId: string, levantamentoId: string, itens: readonly I[]): Promise<I[]> {
    if (!itens.some((i) => typeof i.parede_abaixo_mm !== 'number')) return [...itens]
    const paredes = await lerParedesAbaixo(tenantId, levantamentoId)
    return itens.map((i) => (typeof i.parede_abaixo_mm === 'number' || !paredes.has(i.ordem) ? i : { ...i, parede_abaixo_mm: paredes.get(i.ordem) as number }))
}
