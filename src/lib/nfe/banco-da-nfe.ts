/**
 * O acesso ao banco da NF-e (o service_role, sempre no tenant do chamador) e as recusas nomeadas, num lugar só: lidos pelo rascunho
 * (`nfe-servidor.ts`) e pelos itens reprecificados (`itens-reprecificados-servidor.ts`), sem um importar o outro em círculo.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
export const db = () => supabaseAdmin as any

export const AVISO_NFE_SEM_ESTRUTURA =
    'O rascunho da NF-e ainda não está no banco (migração 20261231000300, aplicada pelo pipeline depois do merge): nada é salvo.'
export const AVISO_NOTA_POR_CLIENTE_SEM_ESTRUTURA =
    'A nota por cliente e família ainda não está no banco (migração 20261231000500, aplicada pelo pipeline depois do merge): nada é salvo.'
export class NfeSemEstrutura extends Error {
    constructor(mensagem: string = AVISO_NFE_SEM_ESTRUTURA) { super(mensagem); this.name = 'NfeSemEstrutura' }
}
export class FalhaNaNfe extends Error { constructor(public onde: string, mensagem: string) { super(`${onde}: ${mensagem}`); this.name = 'FalhaNaNfe' } }
/** Recusa nomeada que a rota devolve como 4xx (venda de outra empresa, rascunho descartado...). */
export class RecusaDaNfe extends Error { constructor(public status: number, mensagem: string) { super(mensagem); this.name = 'RecusaDaNfe' } }

export type Erro = { code?: string; message?: string } | null
export function conferir<T>(onde: string, r: { data: T; error: Erro }, aviso: string = AVISO_NFE_SEM_ESTRUTURA): T {
    if (r.error) {
        if (ehEstruturaAusente(r.error)) throw new NfeSemEstrutura(aviso)
        throw new FalhaNaNfe(onde, r.error.message ?? 'erro')
    }
    return r.data
}
export const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
export const numeroOuNulo = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)
