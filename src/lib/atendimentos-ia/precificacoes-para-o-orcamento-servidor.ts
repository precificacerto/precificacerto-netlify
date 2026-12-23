/**
 * O QUE O NOVO ORÇAMENTO PRECISA SABER DE CADA PRECIFICAÇÃO I.A. (SÓ SERVIDOR; dono do produto, 23/12/2026): "ele já vai carregar o nome do
 * cliente, vai carregar o vendedor e automaticamente vai agrupar aqueles produtos". O produto `IA-<número>` aponta o orçamento I.A. de número
 * próprio <número>; dele saem o NÚMERO EXIBIDO (43-ALU), o cliente e o vendedor do levantamento de origem — as mesmas credenciais que o PDF
 * imprime (`lerClienteEVendedor`). Tudo no tenant do chamador.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { numerosExibidos } from './numero-do-orcamento-servidor'
import { lerClienteEVendedor } from './arquivo-do-orcamento-servidor'
import { nomeDoProdutoDoOrcamento } from './nome-do-produto-do-orcamento'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export type PrecificacaoParaOOrcamento = {
    codigo: string
    numeroExibido: string
    cliente: { nome: string; telefone: string | null; email: string | null; endereco: string | null }
    vendedorEmployeeId: string | null
}

/** O número próprio do código `IA-<número>`; nulo para o que não é código de precificação I.A. */
export function numeroDoCodigo(codigo: string): number | null {
    const m = /^IA-(\d+)$/.exec(codigo.trim())
    return m ? Number(m[1]) : null
}

export async function lerPrecificacoesParaOOrcamento(tenantId: string, codigos: readonly string[]): Promise<PrecificacaoParaOOrcamento[]> {
    const numeros = [...new Set(codigos.map(numeroDoCodigo).filter((n): n is number => n !== null))]
    if (numeros.length === 0) return []
    const { data, error } = await db().from('orcamentista_orcamento').select('id, numero, nome, levantamento_id, familia')
        .eq('tenant_id', tenantId).in('numero', numeros).is('deleted_at', null)
    if (error) throw new Error(`orcamentista_orcamento: ${error.message}`)
    const orcs = (data ?? []) as Array<{ id: string; numero: number; nome: string | null; levantamento_id: string | null; familia: string | null }>
    const exibidos = await numerosExibidos(tenantId, orcs)
    return Promise.all(orcs.map(async (o) => {
        const cv = await lerClienteEVendedor(tenantId, o.levantamento_id, String(o.nome ?? ''))
        return {
            codigo: `IA-${o.numero}`,
            numeroExibido: exibidos.get(o.id) ?? String(o.numero),
            cliente: { nome: cv.cliente.nome, telefone: cv.cliente.celular ?? cv.cliente.telFixo, email: cv.cliente.email, endereco: cv.cliente.endereco },
            vendedorEmployeeId: cv.vendedorEmployeeId,
        }
    }))
}

/**
 * O vendedor só lê as precificações DELE (dono do produto, 23/12/2026: "a permissão do vendedor é somente para ele, diferente do superadmin").
 * Administrador e super admin leem todas. O vendedor sem funcionário vinculado não lê nenhuma.
 */
export function filtrarPeloChamador<T extends { vendedorEmployeeId: string | null }>(lista: readonly T[], chamador: { administrador: boolean; employeeId: string | null }): T[] {
    if (chamador.administrador) return [...lista]
    if (!chamador.employeeId) return []
    return lista.filter((p) => p.vendedorEmployeeId === chamador.employeeId)
}

/** Uma precificação da conta, como o Novo Orçamento a lista (23/12/2026: "tem que aparecer tudo que foi precificado"). */
export type PrecificacaoDaConta = {
    orcamentoId: string
    codigo: string
    numeroExibido: string
    cliente: string
    /** O valor de venda que a precificação gravou; nulo = ainda não precificado (não entra na lista). */
    valorVenda: number
    /** O NOME que o gravador dá ao produto (`nomeDoProdutoDoOrcamento`): o produto com outro nome está desatualizado (23/12/2026). */
    nomeDoProduto: string
    vendedorEmployeeId: string | null
}

/**
 * TODAS as precificações da conta: os orçamentos I.A. (não apagados) com valor de venda gravado, do mais novo ao mais antigo, com o número
 * exibido, o cliente e o vendedor do levantamento — lidos em lote, no tenant do chamador.
 */
export async function lerPrecificacoesDaConta(tenantId: string): Promise<PrecificacaoDaConta[]> {
    const { data, error } = await db().from('orcamentista_orcamento').select('id, numero, nome, levantamento_id, familia, valor_venda')
        .eq('tenant_id', tenantId).is('deleted_at', null).not('valor_venda', 'is', null).order('numero', { ascending: false })
    if (error) throw new Error(`orcamentista_orcamento: ${error.message}`)
    const orcs = ((data ?? []) as Array<{ id: string; numero: number; nome: string | null; levantamento_id: string | null; familia: string | null; valor_venda: number | string | null }>)
        .filter((o) => o.valor_venda !== null && Number.isFinite(Number(o.valor_venda)))
    if (orcs.length === 0) return []
    const levs = [...new Set(orcs.map((o) => o.levantamento_id).filter((x): x is string => typeof x === 'string'))]
    const [exibidos, l] = await Promise.all([
        numerosExibidos(tenantId, orcs),
        levs.length ? db().from('orcamentista_levantamento').select('id, nome, vendedor_employee_id').eq('tenant_id', tenantId).in('id', levs) : Promise.resolve({ data: [], error: null }),
    ])
    if (l.error) throw new Error(`orcamentista_levantamento: ${l.error.message}`)
    const levDe = new Map(((l.data ?? []) as Array<{ id: string; nome: string | null; vendedor_employee_id: string | null }>).map((x) => [x.id, x]))
    return orcs.map((o) => {
        const lev = o.levantamento_id ? levDe.get(o.levantamento_id) : undefined
        return {
            orcamentoId: o.id,
            codigo: `IA-${o.numero}`,
            numeroExibido: exibidos.get(o.id) ?? String(o.numero),
            cliente: String(lev?.nome ?? o.nome ?? '').trim(),
            valorVenda: Number(o.valor_venda),
            nomeDoProduto: nomeDoProdutoDoOrcamento(exibidos.get(o.id) ?? String(o.numero), String(o.nome ?? '')),
            vendedorEmployeeId: lev?.vendedor_employee_id ?? null,
        }
    })
}

/** Quem pede as precificações: o administrador (e o super admin) vê todas; o vendedor, as dele (pelo funcionário vinculado ao usuário). */
export type ChamadorDasPrecificacoes = { administrador: boolean; employeeId: string | null }
export async function chamadorDasPrecificacoes(caller: { tenant_id: string; user_id: string; role: string; is_super_admin: boolean }): Promise<ChamadorDasPrecificacoes> {
    const administrador = caller.is_super_admin || String(caller.role).toLowerCase() === 'admin'
    if (administrador) return { administrador, employeeId: null }
    const { data, error } = await db().from('employees').select('id').eq('tenant_id', caller.tenant_id).eq('user_id', caller.user_id).maybeSingle()
    if (error) throw new Error(`employees: ${error.message}`)
    return { administrador, employeeId: (data as { id: string } | null)?.id ?? null }
}

/**
 * O vendedor (o do levantamento de origem) de cada orçamento I.A. pedido, no tenant. O orçamento que não existe nesta empresa (ou está apagado) NÃO
 * entra no mapa — quem chama o recusa como não encontrado.
 */
export async function vendedoresDosOrcamentos(tenantId: string, ids: readonly string[]): Promise<Map<string, { numero: number; vendedorEmployeeId: string | null }>> {
    if (ids.length === 0) return new Map()
    const { data, error } = await db().from('orcamentista_orcamento').select('id, numero, levantamento_id').eq('tenant_id', tenantId).in('id', [...ids]).is('deleted_at', null)
    if (error) throw new Error(`orcamentista_orcamento: ${error.message}`)
    const orcs = (data ?? []) as Array<{ id: string; numero: number; levantamento_id: string | null }>
    const levs = [...new Set(orcs.map((o) => o.levantamento_id).filter((x): x is string => typeof x === 'string'))]
    const l = levs.length ? await db().from('orcamentista_levantamento').select('id, vendedor_employee_id').eq('tenant_id', tenantId).in('id', levs) : { data: [], error: null }
    if (l.error) throw new Error(`orcamentista_levantamento: ${l.error.message}`)
    const vendedorDo = new Map(((l.data ?? []) as Array<{ id: string; vendedor_employee_id: string | null }>).map((x) => [x.id, x.vendedor_employee_id]))
    return new Map(orcs.map((o) => [o.id, { numero: Number(o.numero), vendedorEmployeeId: o.levantamento_id ? vendedorDo.get(o.levantamento_id) ?? null : null }]))
}

export const FRASE_PRECIFICACAO_NAO_ENCONTRADA = 'a precificação não foi encontrada nesta empresa'
export const FRASE_PRECIFICACAO_DE_OUTRO_VENDEDOR = 'a precificação é de outro vendedor: só ele (ou um administrador) a leva ao orçamento'
