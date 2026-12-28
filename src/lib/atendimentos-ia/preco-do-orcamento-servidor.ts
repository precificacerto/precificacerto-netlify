/**
 * A PRECIFICAÇÃO DO ORÇAMENTO PELO AGENTE (a cadeia do "sim", dono do produto, 11/11/2026): lê a empresa como a tela a lê, forma o preço pelos
 * MESMOS dois módulos (`formarPrecoDoOrcamento`) e grava pelo MESMO gravador da tela (`gravarPrecificacao`), com autor nulo — a gravação do
 * agente não é edição manual, e o arquivo sai com `gerado_origem 'agente'`.
 *
 * O que a empresa dá ao preço, lido com o cliente do servidor e o `tenant_id`:
 * - `tenant_settings`: o usuário do cálculo (`usuarioDoCalculo`, o mesmo mapa do `auth.context`), a UF e as referências de IBS e CBS;
 * - `brazilian_states`: o ICMS interno da UF da empresa;
 * - `tenant_expense_config` + `fetchTaxPreview` → `buildCalcBase`, como a página da precificação do orçamento.
 *
 * 0077: o agente roda `mergeExpenseConfig` antes de ler, como a página (recalcula as despesas do fluxo de caixa e grava em `tenant_expense_config`):
 * atualizar o orçamento é refazer a cadeia com os dados de HOJE. (Antes, a DIFERENÇA DECLARADA: o agente lia o último merge de quem abriu uma tela.)
 *
 * Quando o preço não se forma, nada é gravado: a resposta traz as faltas nomeadas (as mesmas frases da tela).
 *
 * 23/12/2026: depois da precificação, o PRODUTO do orçamento (`IA-<número>`, na tabela do vendedor) é gravado pelo gravador único
 * (`produto-do-orcamento-servidor.ts`) — antes, só o salvar da tela o criava, e o que o agente precificava não chegava ao Novo Orçamento.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { buildCalcBase } from '@/utils/build-calc-base'
import { fetchTaxPreview } from '@/utils/calc-tax-preview'
import { usuarioDoCalculo } from '@/utils/usuario-do-calculo'
import { mergeExpenseConfig } from '@/utils/recalc-expense-config'
import { lerLivroDoHubNoServidor } from '@/lib/creditos/creditos-servidor'
import { gravarPrecificacao, lerOrcamentoParaPrecificar, type ResultadoDaGravacao } from './orcamento-precificado'
import { formarPrecoDoOrcamento, type EmpresaDoPreco } from './preco-do-orcamento'
import { aliquotaEfetivaDoSimples, type FaixaDoSimples } from '@/lib/simples-das'
import { gravarProdutoComOPreco } from './produto-do-orcamento-servidor'
import { rastroDoProduto, type ResultadoDoProdutoDoOrcamento } from './produto-do-orcamento'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o cliente do servidor não carrega o `Database` tipado do navegador
const db = () => supabaseAdmin as any

const numeroOuNulo = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null
    const n = Number(v)
    return Number.isFinite(n) ? n : null
}

/** A empresa como a tela a lê no modo orçamento. A falha de leitura é erro (nunca um preço com a empresa pela metade). */
export async function lerEmpresaDoPreco(tenantId: string): Promise<EmpresaDoPreco> {
    // 0077 — ATUALIZAR É REFAZER A CADEIA COM OS DADOS DE HOJE (dono do produto, 30/11/2026): as despesas e os coeficientes do mês são refeitos do fluxo de
    // caixa como a tela faz ao abrir (`mergeExpenseConfig`), e não lidos como o último merge de alguém que abriu uma tela deixou. Revoga a "DIFERENÇA
    // DECLARADA" do cabeçalho. Falha do merge não derruba o preço: a configuração gravada é a que vale (e o log diz que o merge falhou)
    try { await mergeExpenseConfig(tenantId, supabaseAdmin as unknown as Parameters<typeof mergeExpenseConfig>[1], (ate) => lerLivroDoHubNoServidor(tenantId, ate)) } catch (e) {
        console.error(`[ATUALIZAR] merge das despesas falhou: ${e instanceof Error ? e.message : String(e)}`)
    }
    const [settings, despesas] = await Promise.all([
        db().from('tenant_settings').select('*').eq('tenant_id', tenantId).single(),
        db().from('tenant_expense_config').select('*').eq('tenant_id', tenantId).single(),
    ])
    if (settings.error) throw new Error(`tenant_settings: ${settings.error.message}`)
    if (despesas.error) throw new Error(`tenant_expense_config: ${despesas.error.message}`)
    const s = settings.data as Record<string, unknown>
    const uf = typeof s.state_code === 'string' ? s.state_code.trim() : ''
    let icmsDaUf: number | null = null
    if (uf !== '') {
        const { data, error } = await db().from('brazilian_states').select('icms_internal_rate').eq('code', uf).maybeSingle()
        if (error) throw new Error(`brazilian_states: ${error.message}`)
        const taxa = numeroOuNulo((data as { icms_internal_rate?: unknown } | null)?.icms_internal_rate)
        icmsDaUf = taxa === null ? null : taxa * 100
    }
    const taxPreview = await fetchTaxPreview(tenantId, supabaseAdmin as unknown as Parameters<typeof fetchTaxPreview>[1])
    return {
        usuario: usuarioDoCalculo(s),
        calcBase: buildCalcBase(despesas.data, taxPreview),
        icmsDaUf,
        ibsDaEmpresa: numeroOuNulo(s.ibs_reference_pct),
        cbsDaEmpresa: numeroOuNulo(s.cbs_reference_pct),
    }
}

/** Sem a migração aplicada a tabela/coluna não existe (42P01/42703, ou PGRST205/PGRST204 pelo PostgREST): o preço segue como sempre, sem CNPJ vinculado. */
const aindaNaoAplicada = (e: { code?: string } | null): boolean => ['42P01', '42703', 'PGRST205', 'PGRST204'].includes(e?.code ?? '')

/**
 * O CNPJ a que a(s) família(s) do orçamento pertence(m) (dono do produto, 06/12/2026), lido da base de conhecimento DESTA empresa. Nenhuma família
 * vinculada: `null` (vale o regime da empresa, como sempre). Famílias do mesmo orçamento em CNPJs diferentes (ou parte vinculada, parte não): recusa
 * nomeada — um orçamento tem um regime só, e a média entre dois nunca é o preço de nenhum.
 */
export async function lerCnpjDasFamilias(tenantId: string, familias: string[]): Promise<{ cnpj: EmpresaDoPreco['cnpjDaFamilia'] } | { recusa: string }> {
    const chaves = [...new Set(familias.filter((f) => f !== ''))]
    if (chaves.length === 0) return { cnpj: null }
    const { data, error } = await db().from('orcamentista_materia_prima').select('familia, cnpj_id').eq('tenant_id', tenantId).in('familia', chaves)
    if (error) {
        if (aindaNaoAplicada(error)) return { cnpj: null }
        throw new Error(`orcamentista_materia_prima: ${error.message}`)
    }
    const ids = new Set(((data ?? []) as Array<{ cnpj_id: string | null }>).map((m) => m.cnpj_id ?? ''))
    if (ids.size > 1) return { recusa: `as famílias deste orçamento (${chaves.join(', ')}) pertencem a CNPJs diferentes (ou parte delas a nenhum): um orçamento tem um regime só` }
    const [id] = [...ids]
    if (!id) return { cnpj: null }
    const { data: c, error: e2 } = await db().from('orcamentista_empresa_cnpj').select('regime_tributario, simples_anexo, simples_receita_12m').eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (e2 && aindaNaoAplicada(e2)) return { cnpj: null }
    if (e2) throw new Error(`orcamentista_empresa_cnpj: ${e2.message}`)
    if (!c) return { recusa: `o CNPJ vinculado à família ${chaves.join(', ')} não está cadastrado na empresa` }
    const regime = (c as { regime_tributario: string }).regime_tributario
    if (regime !== 'LUCRO_REAL' && regime !== 'SIMPLES_NACIONAL') return { recusa: `o regime do CNPJ da família ${chaves.join(', ')} (${regime}) não é conhecido` }
    if (regime === 'LUCRO_REAL') return { cnpj: { regime, dasPct: null } }
    // O DAS é CALCULADO do Anexo e do faturamento de 12 meses que a empresa informou em Configurações (06/12/2026); faltou um deles, `null` (nunca zero)
    const { simples_anexo: anexo, simples_receita_12m: receita } = c as { simples_anexo?: unknown; simples_receita_12m?: unknown }
    if (!anexo || numeroOuNulo(receita) === null) return { cnpj: { regime, dasPct: null } }
    const { data: faixas, error: e3 } = await db().from('simples_nacional_brackets').select('anexo, revenue_min, revenue_max, nominal_rate, deduction').eq('anexo', String(anexo).replace(/^ANEXO_/i, ''))
    if (e3) throw new Error(`simples_nacional_brackets: ${e3.message}`)
    return { cnpj: { regime, dasPct: aliquotaEfetivaDoSimples(anexo, receita, (faixas ?? []) as FaixaDoSimples[]) } }
}

/**
 * `produto`: o produto `IA-<número>` na tabela do vendedor, gravado logo depois da precificação (23/12/2026) — ou a recusa nomeada. A falha do
 * produto NÃO desfaz a precificação: ela já está gravada, e o arquivo segue; o rastro `[IA]` diz o que houve.
 */
export type PrecificacaoDoAgente = { gravado: ResultadoDaGravacao; produto: ResultadoDoProdutoDoOrcamento } | { faltas: string[]; orcamento: { numero: number; nome: string } }

/** Forma e grava o preço do orçamento como o agente — e o produto dele na tabela do vendedor; sem preço formado, devolve as faltas e não grava nada. */
export async function precificarComoAgente(tenantId: string, orcamentoId: string, agora: Date = new Date()): Promise<PrecificacaoDoAgente> {
    const [orcamento, empresa] = await Promise.all([lerOrcamentoParaPrecificar(tenantId, orcamentoId), lerEmpresaDoPreco(tenantId)])
    const vinculo = await lerCnpjDasFamilias(tenantId, orcamento.itens.map((i) => String((i as { familia?: unknown }).familia ?? '')))
    if ('recusa' in vinculo) return { faltas: [vinculo.recusa], orcamento: { numero: orcamento.numero, nome: orcamento.nome } }
    const r = formarPrecoDoOrcamento(orcamento, { ...empresa, cnpjDaFamilia: vinculo.cnpj })
    if ('faltas' in r) return { faltas: r.faltas, orcamento: { numero: orcamento.numero, nome: orcamento.nome } }
    const gravado = await gravarPrecificacao(tenantId, orcamentoId, { ...r.preco }, null, agora)
    // O PRODUTO NASCE COM A PRECIFICAÇÃO (23/12/2026), pelo gravador único; a falha dele vira recusa nomeada, nunca desfaz o preço gravado
    let produto: ResultadoDoProdutoDoOrcamento
    try {
        produto = await gravarProdutoComOPreco(tenantId, gravado.orcamento, r, agora)
    } catch (e) {
        produto = { recusa: `o produto do orçamento não foi gravado: ${e instanceof Error ? e.message : String(e)}`, tipo: 'FALHA' }
    }
    console.log(`[IA] orcamento=${orcamentoId} ${rastroDoProduto(produto)}`)
    return { gravado, produto }
}
