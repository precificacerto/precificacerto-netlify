/**
 * O PCP NO SERVIDOR (dono do produto, 24/12/2026). Lê, no tenant do chamador, o que o calendário e a aba de prazos mostram:
 *
 *  - AS OBRAS: as vendas EFETIVADAS. "Efetivar venda" (`src/pages/vendas/index.tsx`, `handleOpenRegisterSale` → `handleRegisterSale`) grava a
 *    venda com `status = 'COMPLETED'`, `is_active = true`, `sale_type = 'FROM_BUDGET'` e `budget_id`, e marca o orçamento `PAID` com `sale_id`.
 *    Só elas entram. A previsão de entrega é a do ORÇAMENTO de origem, lida pela ligação `sales.budget_id` (FK `sales_budget_id_fkey`): a venda
 *    não guarda cópia (migração 20261224000001, cabeçalho). Venda avulsa (sem orçamento) não tem previsão e não entra; a efetivada de orçamento
 *    sem previsão (os de antes) é contada e nomeada no aviso, nunca posta numa data inventada.
 *  - OS ITENS de cada obra: os da venda (`sale_items`), com a família quando o produto é uma precificação I.A. (`IA-<número>` → o orçamento I.A.
 *    de número próprio → `familia`).
 *  - AS COLUNAS: as categorias do catálogo (`orcamentista_categoria_catalogo`, decisão do dono do produto) que a empresa usa
 *    (`orcamentista_mp_categoria`) ou para as quais configurou prazo; sem nenhuma das duas, o catálogo inteiro.
 *  - OS PRAZOS: `pcp_prazo_categoria`. A categoria que saiu do catálogo é ignorada (a tabela não tem FK para ele, de propósito).
 *
 * SEM A MIGRAÇÃO (aplicada depois do merge): a coluna ou a tabela ausente (42703, PGRST204, 42P01, PGRST205) não é 500 — a leitura devolve
 * `estrutura` falso naquela parte e a tela mostra `AVISO_ESTRUTURA_AUSENTE`.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { numeroDoCodigo } from '@/lib/atendimentos-ia/precificacoes-para-o-orcamento-servidor'
import { dataValida, ehEstruturaAusente, type ItemAdicional, type ObraDoPcp, type PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'
import { categoriasDeExibicao } from '@/utils/pcp/colunas-de-portas'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export class FalhaNaLeituraDoPcp extends Error {
    constructor(readonly onde: string, mensagem: string) { super(`${onde}: ${mensagem}`) }
}

export type CategoriaDoPcp = { chave: string; rotulo: string; ordem: number; usada: boolean }

export async function lerCategoriasDoPcp(tenantId: string): Promise<CategoriaDoPcp[]> {
    const [cat, uso] = await Promise.all([
        db().from('orcamentista_categoria_catalogo').select('chave, rotulo, ordem').order('ordem', { ascending: true }),
        db().from('orcamentista_mp_categoria').select('categoria_chave').eq('tenant_id', tenantId),
    ])
    if (cat.error) throw new FalhaNaLeituraDoPcp('orcamentista_categoria_catalogo', cat.error.message)
    if (uso.error) throw new FalhaNaLeituraDoPcp('orcamentista_mp_categoria', uso.error.message)
    const usadas = new Set(((uso.data ?? []) as Array<{ categoria_chave: string }>).map((u) => u.categoria_chave))
    // 26/12/2026: a PORTA do catálogo aparece no quadro como três colunas (portas internas, em ACM, portão de garagem; `categoriasDeExibicao`)
    return categoriasDeExibicao(((cat.data ?? []) as Array<{ chave: string; rotulo: string; ordem: number }>)
        .map((c) => ({ chave: c.chave, rotulo: c.rotulo, ordem: Number(c.ordem), usada: usadas.has(c.chave) }))
        .sort((a, b) => a.ordem - b.ordem))
}

const inteiroOuNulo = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

/**
 * A coluna dos DIAS DE COTAÇÃO (`dias_cotacao`) chega na migração 20261224000002, depois da tabela (20261224000001, aplicada). Na janela entre as
 * duas, ler ou gravar com ela daria "coluna não existe": o leitor relê sem ela (a cotação fica nula = não configurada) e o gravador grava sem ela,
 * dizendo que os dias de cotação ficaram de fora — a tabela não some por causa de uma coluna nova.
 */
const COLUNA_DA_COTACAO = 'dias_cotacao'
function faltaAColuna(erro: unknown, coluna: string): boolean {
    if (!ehEstruturaAusente(erro)) return false
    const e = erro as { message?: unknown; details?: unknown; hint?: unknown }
    return [e.message, e.details, e.hint].some((t) => typeof t === 'string' && t.includes(coluna))
}
const faltaACotacao = (erro: unknown) => faltaAColuna(erro, COLUNA_DA_COTACAO)

/** Os dias de instalação da obra (`budgets.dias_instalacao`, migração 20261224000002): sem a coluna, as obras vêm sem eles e a tela avisa. */
const COLUNA_DA_INSTALACAO = 'dias_instalacao'
export const AVISO_INSTALACAO_SEM_ESTRUTURA =
    'Os dias de instalação ainda não são lidos: a coluna nova do orçamento ainda não foi aplicada no banco (migração 20261224000002, aplicada depois do merge). A coluna Instalação fica vazia até lá.'
export const AVISO_COTACAO_SEM_ESTRUTURA =
    'Os dias de cotação ainda não são gravados: a coluna nova ainda não foi aplicada no banco (migração 20261224000002, aplicada depois do merge). Os outros prazos foram gravados.'

export async function lerPrazosDoPcp(tenantId: string): Promise<{ estrutura: boolean; cotacao: boolean; prazos: PrazoDaCategoria[] }> {
    const colunas = 'categoria_chave, dias_compra_antes, dias_recebimento_antes, dias_preparo_antes'
    let cotacao = true
    let r = await db().from('pcp_prazo_categoria').select(`${colunas}, ${COLUNA_DA_COTACAO}`).eq('tenant_id', tenantId)
    if (r.error && faltaACotacao(r.error)) {
        cotacao = false
        r = await db().from('pcp_prazo_categoria').select(colunas).eq('tenant_id', tenantId)
    }
    const { data, error } = r
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false, cotacao: false, prazos: [] }
        throw new FalhaNaLeituraDoPcp('pcp_prazo_categoria', error.message)
    }
    return {
        estrutura: true,
        cotacao,
        prazos: ((data ?? []) as Array<Record<string, unknown>>).map((l) => ({
            categoria: String(l.categoria_chave),
            diasCompra: inteiroOuNulo(l.dias_compra_antes),
            diasRecebimento: inteiroOuNulo(l.dias_recebimento_antes),
            diasPreparo: inteiroOuNulo(l.dias_preparo_antes),
            diasCotacao: inteiroOuNulo(l.dias_cotacao),
        })),
    }
}

type LinhaDaVenda = {
    id: string
    tenant_id: string
    sale_code: string | null
    description: string | null
    customer: { name: string | null } | null
    budget: { id: string; tenant_id: string; delivery_forecast: string | null; dias_instalacao?: number | string | null } | null
    sale_items: Array<{ quantity: number | string | null; description: string | null; products: { code: string | null; name: string | null } | null }> | null
}

export async function lerObrasDoPcp(tenantId: string): Promise<{ estrutura: boolean; instalacao: boolean; obras: ObraDoPcp[]; semPrevisao: number }> {
    const ler = (comInstalacao: boolean) => db().from('sales')
        .select(`id, tenant_id, sale_code, description, customer:customers(name), budget:budgets!sales_budget_id_fkey(id, tenant_id, delivery_forecast${comInstalacao ? `, ${COLUNA_DA_INSTALACAO}` : ''}), sale_items(quantity, description, products(code, name))`)
        .eq('tenant_id', tenantId).eq('status', 'COMPLETED').eq('is_active', true).not('budget_id', 'is', null)
    let instalacao = true
    let r = await ler(true)
    if (r.error && faltaAColuna(r.error, COLUNA_DA_INSTALACAO)) {
        instalacao = false
        r = await ler(false)
    }
    const { data, error } = r
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false, instalacao: false, obras: [], semPrevisao: 0 }
        throw new FalhaNaLeituraDoPcp('sales', error.message)
    }
    // o orçamento é do mesmo tenant da venda (medido em 20 de 20 em produção, 24/12/2026); o de outro tenant não é lido, por defesa
    const vendas = ((data ?? []) as LinhaDaVenda[]).filter((v) => v.tenant_id === tenantId && v.budget && v.budget.tenant_id === tenantId)
    const comData = vendas.map((v) => ({ v, entrega: dataValida(v.budget?.delivery_forecast) }))
    const semPrevisao = comData.filter((x) => x.entrega === null).length

    const numeros = [...new Set(vendas.flatMap((v) => (v.sale_items ?? []).map((i) => (i.products?.code ? numeroDoCodigo(i.products.code) : null)))
        .filter((n): n is number => n !== null))]
    const familiaDoNumero = new Map<number, string | null>()
    if (numeros.length) {
        const r = await db().from('orcamentista_orcamento').select('numero, familia').eq('tenant_id', tenantId).in('numero', numeros).is('deleted_at', null)
        if (r.error) throw new FalhaNaLeituraDoPcp('orcamentista_orcamento', r.error.message)
        for (const o of (r.data ?? []) as Array<{ numero: number; familia: string | null }>) familiaDoNumero.set(Number(o.numero), o.familia ?? null)
    }

    const obras: ObraDoPcp[] = comData.filter((x): x is { v: LinhaDaVenda; entrega: string } => x.entrega !== null).map(({ v, entrega }) => ({
        vendaId: v.id,
        codigoDaVenda: v.sale_code ?? null,
        cliente: (v.customer?.name ?? '').trim() || (v.description ?? '').trim() || null,
        entrega,
        diasInstalacao: inteiroOuNulo(v.budget?.dias_instalacao),
        // preenchidas depois, pelo relatório de materiais (`categoriasComMaterialDasObras`); até lá, não se sabe
        categoriasComMaterial: null as string[] | null,
        portasSemTipo: [] as string[],
        // preenchido depois, pela pcp_obra (`lerFinsManuaisDasObras`); até lá, o calculado
        fimProducaoManual: null as string | null,
        // preenchido depois, pelo registro do ADICIONAL (`lerRegistrosDosPedidos`)
        adicional: null as ItemAdicional | null,
        itens: (v.sale_items ?? []).map((i) => {
            const numero = i.products?.code ? numeroDoCodigo(i.products.code) : null
            const quantidade = i.quantity === null || i.quantity === undefined ? null : Number(i.quantity)
            return {
                descricao: (i.products?.name ?? '').trim() || (i.description ?? '').trim() || (i.products?.code ?? '').trim() || 'item sem descrição',
                quantidade: Number.isFinite(quantidade) ? quantidade : null,
                familia: numero !== null ? familiaDoNumero.get(numero) ?? null : null,
            }
        }),
    }))
    return { estrutura: true, instalacao, obras, semPrevisao }
}

/**
 * As colunas: TODAS as categorias do catálogo, na ordem dele, sempre presentes (dono do produto, 26/12/2026: "Todas as categorias que foram
 * previamente inseridas lá no início devem estar presentes nessas colunas"). Antes eram só as usadas pela empresa ou com prazo. A categoria que a
 * obra não usa aparece como "—" na célula (`PedidoDeCompra.seAplica`).
 */
export function colunasDoCalendario(categorias: readonly CategoriaDoPcp[]): string[] {
    return categorias.map((c) => c.chave)
}

/**
 * Grava os prazos (upsert por empresa e categoria). Sem a tabela, devolve `estrutura: false` sem gravar nada. Sem só a coluna da cotação, grava
 * sem ela e devolve `semCotacao` (a tela avisa).
 */
export async function gravarPrazosDoPcp(tenantId: string, userId: string, prazos: readonly PrazoDaCategoria[]): Promise<{ estrutura: boolean; recusa?: string; semCotacao?: boolean }> {
    const agora = new Date().toISOString()
    const linhas = prazos.map((p) => ({
        tenant_id: tenantId,
        categoria_chave: p.categoria,
        dias_compra_antes: p.diasCompra,
        dias_recebimento_antes: p.diasRecebimento,
        dias_preparo_antes: p.diasPreparo,
        dias_cotacao: p.diasCotacao,
        atualizado_por: userId,
        updated_at: agora,
    }))
    let semCotacao = false
    let { error } = await db().from('pcp_prazo_categoria').upsert(linhas, { onConflict: 'tenant_id,categoria_chave' })
    if (error && faltaACotacao(error)) {
        semCotacao = true
        ;({ error } = await db().from('pcp_prazo_categoria').upsert(linhas.map((l) => { const resto: Record<string, unknown> = { ...l }; delete resto.dias_cotacao; return resto }), { onConflict: 'tenant_id,categoria_chave' }))
    }
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false }
        // a CHECK do banco (faixa, ordem, forma) é a segunda trava: a validação da rota já recusa antes, e o que passar dela vira 400, não 500
        if (error.code === '23514') return { estrutura: true, recusa: 'Os prazos não passaram na conferência do banco (faixa de 0 a 365, compra ≥ recebimento ≥ preparo, cotação só com a compra).' }
        throw new FalhaNaLeituraDoPcp('pcp_prazo_categoria', error.message)
    }
    return { estrutura: true, ...(semCotacao ? { semCotacao: true } : {}) }
}
