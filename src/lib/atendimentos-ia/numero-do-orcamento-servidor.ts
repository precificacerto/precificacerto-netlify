/**
 * O número exibido de vários orçamentos de uma vez (SÓ SERVIDOR): o número do levantamento de cada um e a sigla da família dele, lidos no tenant
 * do chamador (o levantamento) e no catálogo global (a sigla). A regra mora em `numero-do-orcamento.ts`.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { numeroExibido } from './numero-do-orcamento'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

export type OrcamentoParaONumero = { id: string; numero: number; levantamento_id: string | null; familia?: string | null }

export async function numerosExibidos(tenantId: string, orcs: readonly OrcamentoParaONumero[]): Promise<Map<string, string>> {
    const levs = [...new Set(orcs.map((o) => o.levantamento_id).filter((x): x is string => typeof x === 'string'))]
    const [l, it] = await Promise.all([
        levs.length ? db().from('orcamentista_levantamento').select('id, numero').eq('tenant_id', tenantId).in('id', levs) : Promise.resolve({ data: [], error: null }),
        levs.length ? db().from('orcamentista_levantamento_item').select('levantamento_id, familia').eq('tenant_id', tenantId).in('levantamento_id', levs) : Promise.resolve({ data: [], error: null }),
    ])
    if (l.error) throw new Error(`orcamentista_levantamento: ${l.error.message}`)
    if (it.error) throw new Error(`orcamentista_levantamento_item: ${it.error.message}`)
    // a família do orçamento; sem ela (o de antes do orçamento por família), a ÚNICA família dos itens do levantamento — o vendedor nunca lê o número interno (0061)
    const familiasDoLev = new Map<string, Set<string>>()
    for (const i of (it.data ?? []) as Array<{ levantamento_id: string; familia: string | null }>) {
        const f = texto(i.familia)
        if (f !== null) familiasDoLev.set(i.levantamento_id, (familiasDoLev.get(i.levantamento_id) ?? new Set<string>()).add(f))
    }
    const familiaDe = (o: OrcamentoParaONumero): string | null => {
        const propria = texto(o.familia)
        if (propria !== null) return propria
        const dos = o.levantamento_id ? familiasDoLev.get(o.levantamento_id) : undefined
        return dos && dos.size === 1 ? [...dos][0] : null
    }
    const familias = [...new Set(orcs.map(familiaDe).filter((x): x is string => x !== null))]
    const f = familias.length ? await db().from('orcamentista_familia_catalogo').select('chave, sigla').in('chave', familias) : { data: [], error: null }
    if (f.error) throw new Error(`orcamentista_familia_catalogo: ${f.error.message}`)
    const numeroDoLev = new Map(((l.data ?? []) as Array<{ id: string; numero: number }>).map((x) => [x.id, Number(x.numero)]))
    const siglaDa = new Map(((f.data ?? []) as Array<{ chave: string; sigla?: string | null }>).map((x) => [x.chave, texto(x.sigla)]))
    return new Map(orcs.map((o) => [o.id, numeroExibido({
        numero: Number(o.numero),
        levantamentoNumero: o.levantamento_id ? numeroDoLev.get(o.levantamento_id) ?? null : null,
        sigla: familiaDe(o) ? siglaDa.get(familiaDe(o) as string) ?? null : null,
    })]))
}

/** O número exibido de UM orçamento, pelo id, no tenant. O orçamento que não existe é erro (quem chama cai no número próprio). */
export async function numeroExibidoDoOrcamento(tenantId: string, orcamentoId: string): Promise<string> {
    const { data, error } = await db().from('orcamentista_orcamento').select('id, numero, levantamento_id, familia').eq('tenant_id', tenantId).eq('id', orcamentoId).maybeSingle()
    if (error) throw new Error(`orcamentista_orcamento: ${error.message}`)
    if (!data) throw new Error(`orcamentista_orcamento: o orçamento ${orcamentoId} não existe nesta empresa`)
    const o = data as OrcamentoParaONumero
    return (await numerosExibidos(tenantId, [o])).get(o.id) as string
}

/** As siglas das famílias dadas, do catálogo (global). A família sem sigla não entra no mapa. */
export async function siglasDasFamilias(familias: readonly string[]): Promise<Map<string, string>> {
    const chaves = [...new Set(familias.map(texto).filter((x): x is string => x !== null))]
    if (!chaves.length) return new Map()
    const { data, error } = await db().from('orcamentista_familia_catalogo').select('chave, sigla').in('chave', chaves)
    if (error) throw new Error(`orcamentista_familia_catalogo: ${error.message}`)
    const m = new Map<string, string>()
    for (const x of (data ?? []) as Array<{ chave: string; sigla?: string | null }>) { const s = texto(x.sigla); if (s !== null) m.set(x.chave, s) }
    return m
}

/** Os RÓTULOS das famílias dadas, do catálogo — o nome que a tela mostra (23/11/2026, os relatórios por família). */
export async function rotulosDasFamilias(familias: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
    const chaves = [...new Set(familias.map(texto).filter((x): x is string => x !== null))]
    if (!chaves.length) return new Map()
    const { data, error } = await db().from('orcamentista_familia_catalogo').select('chave, rotulo').in('chave', chaves)
    if (error) throw new Error(`orcamentista_familia_catalogo: ${error.message}`)
    return new Map(((data ?? []) as Array<{ chave: string; rotulo?: string | null }>).filter((x) => texto(x.rotulo) !== null).map((x) => [x.chave, texto(x.rotulo) as string]))
}
