/**
 * O QUE O NOVO ORÇAMENTO PRECISA SABER DE CADA PRECIFICAÇÃO I.A. (SÓ SERVIDOR; dono do produto, 23/12/2026): "ele já vai carregar o nome do
 * cliente, vai carregar o vendedor e automaticamente vai agrupar aqueles produtos". O produto `IA-<número>` aponta o orçamento I.A. de número
 * próprio <número>; dele saem o NÚMERO EXIBIDO (43-ALU), o cliente e o vendedor do levantamento de origem — as mesmas credenciais que o PDF
 * imprime (`lerClienteEVendedor`). Tudo no tenant do chamador.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { numerosExibidos } from './numero-do-orcamento-servidor'
import { lerClienteEVendedor } from './arquivo-do-orcamento-servidor'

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
