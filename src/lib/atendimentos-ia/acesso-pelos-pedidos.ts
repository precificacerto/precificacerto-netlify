/**
 * OS RELATÓRIOS I.A. ABERTOS PELOS PEDIDOS (dono do produto, 26/12/2026): "Esses relatórios estão dentro do menu, não precisa do agente
 * orçamentista. Depois que o levantamento existe, o orçamentista define os perfis e os componentes, e com esses custos se precifica. São
 * exatamente esses relatórios, gerados antes da precificação, que serão usados nos relatórios do pedido. É o mesmo."
 *
 * As rotas de LEITURA dos Relatórios I.A. que o pop-up dos Pedidos abre (materiais, corte, barras do pedido e o agrupado) aceitam, além de quem
 * vê o orçamentista (o caminho de sempre, `autorizarNoOrcamentista`), quem vê o PCP (`pcp`) ou os Pedidos (`orders`). Por esse segundo caminho,
 * TODO orçamento pedido tem de ser do tenant do chamador E estar numa obra efetivada dele: o produto `IA-<número>` do orçamento num item de uma
 * venda `COMPLETED`, ativa, de orçamento — o mesmo elo que o leitor dos Pedidos usa (`lerMateriaisDaObra`). Senão, 404 sem dizer de quem é.
 * Só leitura: nada aqui grava. Quem não vê nenhum dos três recebe a mesma recusa de antes.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseAdmin } from '@/supabase/admin'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { MODULO_DO_ORCAMENTISTA, autorizarNoOrcamentista } from './orcamentista-da-empresa'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas do orçamentista são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const FRASE_DO_ORCAMENTO_FORA_DAS_OBRAS = 'Orçamento não encontrado.'
export const FRASE_DA_LEITURA_DO_ELO = 'Não foi possível conferir o orçamento nas obras desta empresa.'

/** Todo id é orçamento do tenant, não apagado, com o produto `IA-<número>` num item de obra efetivada do tenant. Lista vazia ou id inválido: falso. */
export async function orcamentosEmObrasDoTenant(tenantId: string, ids: readonly string[]): Promise<boolean> {
    const unicos = [...new Set(ids)]
    if (!unicos.length || unicos.some((id) => !UUID.test(id))) return false
    const o = await db().from('orcamentista_orcamento').select('id, numero').eq('tenant_id', tenantId).in('id', unicos).is('deleted_at', null)
    if (o.error) throw new Error(`orcamentista_orcamento: ${o.error.message}`)
    const orcs = (o.data ?? []) as Array<{ id: string; numero: number }>
    if (orcs.length !== unicos.length) return false
    const codigos = [...new Set(orcs.map((x) => `IA-${Number(x.numero)}`))]
    const p = await db().from('products').select('id, code').eq('tenant_id', tenantId).in('code', codigos)
    if (p.error) throw new Error(`products: ${p.error.message}`)
    const produtos = (p.data ?? []) as Array<{ id: string; code: string }>
    if (!produtos.length) return false
    const i = await db().from('sale_items').select('sale_id, product_id').in('product_id', produtos.map((x) => x.id))
    if (i.error) throw new Error(`sale_items: ${i.error.message}`)
    const itens = (i.data ?? []) as Array<{ sale_id: string; product_id: string }>
    if (!itens.length) return false
    const v = await db().from('sales').select('id').eq('tenant_id', tenantId).in('id', [...new Set(itens.map((x) => x.sale_id))])
        .eq('status', 'COMPLETED').eq('is_active', true).not('budget_id', 'is', null)
    if (v.error) throw new Error(`sales: ${v.error.message}`)
    const obras = new Set(((v.data ?? []) as Array<{ id: string }>).map((x) => x.id))
    const codigoDoProduto = new Map(produtos.map((x) => [x.id, x.code]))
    const emObra = new Set(itens.filter((x) => obras.has(x.sale_id)).map((x) => codigoDoProduto.get(x.product_id)))
    return codigos.every((c) => emObra.has(c))
}

async function secaoLigada(tenantId: string): Promise<boolean> {
    const { data, error } = await db().from('orcamentista_config').select('ativo').eq('tenant_id', tenantId).maybeSingle()
    return !error && !!data && data.ativo === true
}

/**
 * O chamador de uma rota de leitura dos Relatórios I.A.: pelo orçamentista (como sempre) ou pelos Pedidos/PCP, com os `ids` dos orçamentos que a
 * rota vai ler. Escreve a resposta da recusa e devolve nulo; autorizado, devolve o chamador (o tenant é o dele, nunca o do pedido).
 */
export async function chamadorDosRelatoriosIA(req: NextApiRequest, res: NextApiResponse, ids: readonly string[]): Promise<ChamadorAutorizado | null> {
    const caller = await getCallerContext(req, res)
    if (!caller) return null
    const c = caller as ChamadorAutorizado
    const vePedidos = (await podeVerModulo(c, MODULES.ORDERS)) || (await podeVerModulo(c, MODULES.PCP))
    // sem os Pedidos nem o PCP: exatamente o caminho (e as recusas) de antes
    if (!vePedidos) return autorizarNoOrcamentista(c, res, 'ver', MODULO_DO_ORCAMENTISTA)
    if ((await podeVerModulo(c, MODULO_DO_ORCAMENTISTA)) && (await secaoLigada(c.tenant_id))) return c
    try {
        if (await orcamentosEmObrasDoTenant(c.tenant_id, ids)) return c
    } catch {
        res.status(502).json({ error: FRASE_DA_LEITURA_DO_ELO })
        return null
    }
    res.status(404).json({ error: FRASE_DO_ORCAMENTO_FORA_DAS_OBRAS })
    return null
}
