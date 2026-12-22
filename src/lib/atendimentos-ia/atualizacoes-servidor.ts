/**
 * A leitura da aba Atualizações (dono do produto, 22/12/2026): os orçamentos da empresa atualizados por último, os itens deles, e a falta de preço e
 * o valor aproximado de cada item — juntados por `montarAtualizacoes` (só o cálculo vigente). Toda consulta leva o `tenant_id`.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { numerosExibidos } from './numero-do-orcamento-servidor'
import { montarAtualizacoes, type Atualizacao } from './atualizacoes'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any
/** Os orçamentos atualizados por último que a aba lê. */
export const ORCAMENTOS_DA_ABA = 60
const semMigracao = (e: { code?: string } | null | undefined) => ['42P01', 'PGRST205', '42703', 'PGRST204'].includes(e?.code ?? '')
type Linha = Record<string, unknown>
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

async function pendencias(tabela: string, tenantId: string, itens: string[]): Promise<Linha[]> {
    if (itens.length === 0) return []
    const { data, error } = await db().from(tabela).select('orcamento_item_id, calculo_id, codigo_do_motor, frase').eq('tenant_id', tenantId).in('orcamento_item_id', itens)
    if (error && semMigracao(error)) return []
    if (error) throw new Error(`${tabela}: ${error.message}`)
    return (data ?? []) as Linha[]
}

export async function lerAtualizacoes(tenantId: string): Promise<Atualizacao[]> {
    const o = await db().from('orcamentista_orcamento').select('id, numero, nome, levantamento_id, familia, atualizado_em')
        .eq('tenant_id', tenantId).order('atualizado_em', { ascending: false }).limit(ORCAMENTOS_DA_ABA)
    if (o.error) throw new Error(`orcamentista_orcamento: ${o.error.message}`)
    const orcs = (o.data ?? []) as Linha[]
    if (orcs.length === 0) return []
    const i = await db().from('orcamentista_orcamento_item').select('id, orcamento_id, ordem, calculo_id')
        .eq('tenant_id', tenantId).in('orcamento_id', orcs.map((x) => String(x.id))).is('removido_em', null)
    if (i.error) throw new Error(`orcamentista_orcamento_item: ${i.error.message}`)
    const itens = ((i.data ?? []) as Linha[]).map((x) => ({ id: String(x.id), orcamento_id: String(x.orcamento_id), ordem: Number(x.ordem), calculo_id: texto(x.calculo_id) }))
    const comCalculo = itens.filter((x) => x.calculo_id !== null).map((x) => x.id)
    const [faltas, aproximados, exibidos] = await Promise.all([
        pendencias('orcamentista_orcamento_falta', tenantId, comCalculo),
        pendencias('orcamentista_orcamento_valor_aproximado', tenantId, comCalculo),
        numerosExibidos(tenantId, orcs.map((x) => ({ id: String(x.id), numero: Number(x.numero), levantamento_id: texto(x.levantamento_id), familia: texto(x.familia) }))),
    ])
    const linha = (x: Linha) => ({ orcamento_item_id: String(x.orcamento_item_id), calculo_id: String(x.calculo_id), codigo_do_motor: String(x.codigo_do_motor), frase: String(x.frase) })
    return montarAtualizacoes(orcs.map((x) => ({ id: String(x.id), nome: texto(x.nome), atualizado_em: texto(x.atualizado_em) })), itens, faltas.map(linha), aproximados.map(linha), exibidos)
}
