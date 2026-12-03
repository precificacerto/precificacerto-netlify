/**
 * A LISTA GERAL DOS VALORES APROXIMADOS (pedido 0116) — só o super admin, para o apanhado de atualização de preços: de todos os orçamentos, o
 * componente que entrou com o preço de outro, quantas vezes, e a quem pedir o preço real.
 *
 * REGRA INVIOLÁVEL do super admin (`contas/index.ts`): nada do conteúdo da conta. A lista é por COMPONENTE — o código do motor, o que se usou e o
 * valor usado —, com a contagem de orçamentos e os NOMES das empresas; nunca o número do orçamento, o cliente, o valor de venda ou o total.
 * Só vale o cálculo VIGENTE de cada item (o de antes já foi substituído), e o componente cujo preço real já entrou na tabela some sozinho: no
 * recálculo ele deixa de ser aproximado.
 */
import { supabaseAdmin } from '@/supabase/admin'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any
const PAGINA = 1000

export type LinhaDoAproximado = {
    tenant_id: string; orcamento_item_id: string; calculo_id: string; caminho: string; codigo_do_motor: string; descricao_do_motor: string | null
    regra: string; codigo_usado: string; descricao_usada: string | null; valor_usado: number | string
}
export type ValorAproximadoDaLista = {
    caminho: string; codigo_do_motor: string; descricao_do_motor: string | null; regra: string
    codigo_usado: string; descricao_usada: string | null; valor_usado: number
    /** Em quantos orçamentos (itens de orçamento) o componente entrou aproximado, no cálculo vigente. */
    orcamentos: number
    /** As empresas, só pelo nome. */
    empresas: string[]
}

/** Agrupa por (caminho, componente, o usado): só as linhas do cálculo VIGENTE do item; as empresas pelo nome; a maior contagem primeiro. */
export function agruparOsAproximados(linhas: readonly LinhaDoAproximado[], vigente: ReadonlyMap<string, string>, nomeDaEmpresa: ReadonlyMap<string, string>): ValorAproximadoDaLista[] {
    const grupos = new Map<string, ValorAproximadoDaLista & { itens: Set<string>; nomes: Set<string> }>()
    for (const l of linhas) {
        if (vigente.get(l.orcamento_item_id) !== l.calculo_id) continue
        const chave = JSON.stringify([l.caminho, l.codigo_do_motor, l.codigo_usado])
        const g = grupos.get(chave) ?? {
            caminho: l.caminho, codigo_do_motor: l.codigo_do_motor, descricao_do_motor: l.descricao_do_motor, regra: l.regra, codigo_usado: l.codigo_usado,
            descricao_usada: l.descricao_usada, valor_usado: Number(l.valor_usado), orcamentos: 0, empresas: [], itens: new Set<string>(), nomes: new Set<string>(),
        }
        g.itens.add(l.orcamento_item_id)
        g.nomes.add(nomeDaEmpresa.get(l.tenant_id) ?? '(empresa sem nome)')
        grupos.set(chave, g)
    }
    return [...grupos.values()]
        .map(({ itens, nomes, ...g }) => ({ ...g, orcamentos: itens.size, empresas: [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')) }))
        .sort((a, b) => b.orcamentos - a.orcamentos || a.codigo_do_motor.localeCompare(b.codigo_do_motor, 'pt-BR') || a.codigo_usado.localeCompare(b.codigo_usado, 'pt-BR'))
}

async function lerTudo<T>(tabela: string, colunas: string): Promise<T[]> {
    const todas: T[] = []
    for (let de = 0; ; de += PAGINA) {
        const { data, error } = await db().from(tabela).select(colunas).order('id', { ascending: true }).range(de, de + PAGINA - 1)
        if (error) throw new Error(`${tabela}: ${error.message}`)
        todas.push(...((data ?? []) as T[]))
        if (!data || data.length < PAGINA) return todas
    }
}

/** A lista geral. Sem a tabela (a migração 20261203000500 pendente), vazia — e diz isso. */
export async function listarValoresAproximados(): Promise<{ valores: ValorAproximadoDaLista[]; semMigracao: boolean }> {
    const sonda = await db().from('orcamentista_orcamento_valor_aproximado').select('id').limit(1)
    if (sonda.error && ['42P01', 'PGRST205'].includes(sonda.error.code ?? '')) return { valores: [], semMigracao: true }
    if (sonda.error) throw new Error(`orcamentista_orcamento_valor_aproximado: ${sonda.error.message}`)
    const linhas = await lerTudo<LinhaDoAproximado>('orcamentista_orcamento_valor_aproximado', 'id, tenant_id, orcamento_item_id, calculo_id, caminho, codigo_do_motor, descricao_do_motor, regra, codigo_usado, descricao_usada, valor_usado')
    if (linhas.length === 0) return { valores: [], semMigracao: false }
    const itens = await lerTudo<{ id: string; calculo_id: string | null }>('orcamentista_orcamento_item', 'id, calculo_id')
    const vigente = new Map(itens.flatMap((i) => (i.calculo_id ? [[i.id, i.calculo_id] as const] : [])))
    const tenants = await db().from('tenants').select('id, name').in('id', [...new Set(linhas.map((l) => l.tenant_id))])
    if (tenants.error) throw new Error(`tenants: ${tenants.error.message}`)
    const nomes = new Map(((tenants.data ?? []) as Array<{ id: string; name: string | null }>).map((t) => [t.id, t.name ?? '(empresa sem nome)']))
    return { valores: agruparOsAproximados(linhas, vigente, nomes), semMigracao: false }
}
