/**
 * OS PEDIDOS DE COMPRA NO SERVIDOR (dono do produto, 24/12/2026). A regra é pura e mora em `src/utils/pcp/pedidos-de-compra.ts`; aqui se lê e se
 * grava, sempre no tenant do chamador:
 *  - os REGISTROS (`pcp_pedido_de_compra`, migração 20261224000002): só os pedidos que já tiveram ação (comprado, recebido); sem a tabela,
 *    `estrutura` falso e todo pedido aparece ABERTO, com o aviso nomeado — nunca 500;
 *  - a GRAVAÇÃO de uma ação: a venda tem de ser uma obra do PCP DESTE tenant (efetivada, ativa, de orçamento); lê o registro atual, aplica a
 *    transição (`proximoEstado`) e grava por (empresa, venda, categoria);
 *  - os MATERIAIS de uma obra numa categoria: venda → itens → produto `IA-<número>` (a precificação I.A.) → orçamento I.A. → o relatório de
 *    materiais do cálculo vigente (`lerRelatorioDeMateriais`, o mesmo da tela de relatórios) → a categoria pedida. O que não se lê sem inventar
 *    (item que não é precificação I.A., código sem categoria ou em mais de uma) é nomeado, não posto na categoria.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { numeroDoCodigo } from '@/lib/atendimentos-ia/precificacoes-para-o-orcamento-servidor'
import { lerRelatorioDeMateriais } from '@/lib/atendimentos-ia/relatorio-de-materiais-servidor'
import { numerosExibidos } from '@/lib/atendimentos-ia/numero-do-orcamento-servidor'
import type { MaterialDoRelatorio } from '@/lib/atendimentos-ia/relatorio-de-materiais'
import { AVISO_ESTRUTURA_AUSENTE, dataValida, ehEstruturaAusente, recusaDoFimManual, type FimManualValidado, type ItemAdicional, type ObraDoPcp, type PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'
import { categoriasDoCatalogo, colunaDeExibicao, parteDaColunaDePorta } from '@/utils/pcp/colunas-de-portas'
import { AVISO_PEDIDOS_SEM_ESTRUTURA, CATEGORIA_ADICIONAL, RECUSA_DO_ADICIONAL_SEM_ITEM, montarPedidos, separarFinalizadas, type ObraFinalizada, proximoEstado, type AcaoValidada, type EstadoGravado, type PedidoDeCompra, type RegistroDoPedido, type StatusDoPedido } from '@/utils/pcp/pedidos-de-compra'
import { AVISO_ESTOQUE_SEM_ESTRUTURA, SemEstrutura, hojeEmSaoPaulo, prepararBaixa } from '@/lib/estoque/estoque-servidor'
import { AVISO_COTACAO_SEM_ESTRUTURA, AVISO_INSTALACAO_SEM_ESTRUTURA, FalhaNaLeituraDoPcp, colunasDoCalendario, lerCategoriasDoPcp, lerObrasDoPcp, lerPrazosDoPcp, type CategoriaDoPcp } from './pcp-servidor'
import { ehMesFechado, traduzirMesFechado } from '@/utils/sped/mes-fechado'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export async function lerRegistrosDosPedidos(tenantId: string): Promise<{ estrutura: boolean; registros: RegistroDoPedido[]; adicionais: Map<string, ItemAdicional> }> {
    const { data, error } = await db().from('pcp_pedido_de_compra').select('sale_id, categoria_chave, status, comprado_em, recebido_em, descricao, limite_compra, limite_recebimento').eq('tenant_id', tenantId)
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false, registros: [], adicionais: new Map() }
        throw new FalhaNaLeituraDoPcp('pcp_pedido_de_compra', error.message)
    }
    // o item ADICIONAL (26/12/2026): a descrição e as datas informadas, por venda
    const adicionais = new Map<string, ItemAdicional>()
    for (const l of (data ?? []) as Array<Record<string, unknown>>) {
        const compra = dataValida(l.limite_compra)
        if (String(l.categoria_chave) === CATEGORIA_ADICIONAL && typeof l.descricao === 'string' && compra) {
            adicionais.set(String(l.sale_id), { descricao: l.descricao, limiteCompra: compra, limiteRecebimento: dataValida(l.limite_recebimento) })
        }
    }
    return {
        estrutura: true,
        adicionais,
        registros: ((data ?? []) as Array<Record<string, unknown>>).map((l) => ({
            vendaId: String(l.sale_id),
            categoria: String(l.categoria_chave),
            status: String(l.status) as StatusDoPedido,
            compradoEm: l.comprado_em ? String(l.comprado_em) : null,
            recebidoEm: l.recebido_em ? String(l.recebido_em) : null,
        })),
    }
}

/** A venda é uma obra do PCP deste tenant: efetivada, ativa, de orçamento. */
export async function ehObraDoTenant(tenantId: string, vendaId: string): Promise<boolean> {
    const { data, error } = await db().from('sales').select('id').eq('tenant_id', tenantId).eq('id', vendaId)
        .eq('status', 'COMPLETED').eq('is_active', true).not('budget_id', 'is', null).maybeSingle()
    if (error) throw new FalhaNaLeituraDoPcp('sales', error.message)
    return !!data
}

export type ResultadoDaGravacao =
    | { estrutura: false; recusa?: undefined; estado?: undefined }
    | { estrutura: true; recusa: string; estado?: undefined }
    | { estrutura: true; recusa?: undefined; estado: EstadoGravado }

export async function gravarAcaoDoPedido(tenantId: string, userId: string, acao: AcaoValidada): Promise<ResultadoDaGravacao> {
    if (!(await ehObraDoTenant(tenantId, acao.vendaId))) return { estrutura: true, recusa: 'A venda não é uma obra efetivada desta empresa.' }
    const atual = await db().from('pcp_pedido_de_compra').select('status, comprado_em, recebido_em')
        .eq('tenant_id', tenantId).eq('sale_id', acao.vendaId).eq('categoria_chave', acao.categoria).maybeSingle()
    if (atual.error) {
        if (ehEstruturaAusente(atual.error)) return { estrutura: false }
        throw new FalhaNaLeituraDoPcp('pcp_pedido_de_compra', atual.error.message)
    }
    const linha = atual.data as { status: StatusDoPedido; comprado_em: string | null; recebido_em: string | null } | null
    // o ADICIONAL só existe depois de escrito (a linha nasce na gravação do item, com a descrição e a data): sem ela, não há o que comprar
    if (acao.categoria === CATEGORIA_ADICIONAL && !linha) return { estrutura: true, recusa: RECUSA_DO_ADICIONAL_SEM_ITEM }
    const estadoAtual: EstadoGravado = linha ? { status: linha.status, compradoEm: linha.comprado_em, recebidoEm: linha.recebido_em } : { status: 'ABERTO', compradoEm: null, recebidoEm: null }
    const t = proximoEstado(estadoAtual, acao)
    if (!t.ok) return { estrutura: true, recusa: t.erro }
    const { error } = await db().from('pcp_pedido_de_compra').upsert({
        tenant_id: tenantId,
        sale_id: acao.vendaId,
        categoria_chave: acao.categoria,
        status: t.estado.status,
        comprado_em: t.estado.compradoEm,
        recebido_em: t.estado.recebidoEm,
        atualizado_por: userId,
        updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id,sale_id,categoria_chave' })
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false }
        if (error.code === '23514') return { estrutura: true, recusa: 'O pedido não passou na conferência do banco (o status e as datas).' }
        throw new FalhaNaLeituraDoPcp('pcp_pedido_de_compra', error.message)
    }
    return { estrutura: true, estado: t.estado }
}

/**
 * O FIM DA PRODUÇÃO MANUAL de cada obra (`pcp_obra`, migração 20261224000002; dono do produto, 26/12/2026). Só as linhas com a data entram no
 * mapa (nula = a calculada). Sem a tabela, `estrutura` falso: todas ficam com a calculada e a tela avisa — nunca 500.
 */
export const AVISO_FIM_MANUAL_SEM_ESTRUTURA =
    'O fim da produção manual e a produção finalizada ainda não são lidos nem gravados: a tabela nova (pcp_obra) ainda não foi aplicada no banco (migração 20261224000002, aplicada depois do merge). Até lá vale o fim calculado, e nenhum pedido sai do quadro.'
/** O que a `pcp_obra` guarda de cada obra: o fim da produção manual e a PRODUÇÃO FINALIZADA (o instante e o id de quem finalizou). */
export async function lerFinsManuaisDasObras(tenantId: string): Promise<{ estrutura: boolean; fins: Map<string, string>; finalizadas: Map<string, { em: string; porId: string | null }> }> {
    const { data, error } = await db().from('pcp_obra').select('sale_id, fim_producao_manual, producao_finalizada_em, producao_finalizada_por').eq('tenant_id', tenantId)
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false, fins: new Map(), finalizadas: new Map() }
        throw new FalhaNaLeituraDoPcp('pcp_obra', error.message)
    }
    const fins = new Map<string, string>()
    const finalizadas = new Map<string, { em: string; porId: string | null }>()
    for (const l of (data ?? []) as Array<{ sale_id: string; fim_producao_manual: string | null; producao_finalizada_em?: string | null; producao_finalizada_por?: string | null }>) {
        const d = dataValida(l.fim_producao_manual)
        if (d) fins.set(String(l.sale_id), d)
        if (typeof l.producao_finalizada_em === 'string' && l.producao_finalizada_em) finalizadas.set(String(l.sale_id), { em: l.producao_finalizada_em, porId: l.producao_finalizada_por ?? null })
    }
    return { estrutura: true, fins, finalizadas }
}

/** Os nomes de quem finalizou (só para exibir): a leitura que falha não derruba o quadro — o nome fica nulo ("não se sabe"), nunca inventado. */
async function nomesDosUsuarios(tenantId: string, ids: readonly string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map()
    const { data, error } = await db().from('users').select('id, name').eq('tenant_id', tenantId).in('id', [...new Set(ids)])
    if (error) return new Map()
    return new Map(((data ?? []) as Array<{ id: string; name: string | null }>).filter((u) => u.name?.trim()).map((u) => [String(u.id), String(u.name).trim()]))
}

/**
 * FINALIZA (ou REABRE) a produção de uma obra (dono do produto, 27/12/2026): grava o instante e quem finalizou na `pcp_obra`, por (empresa,
 * venda); reabrir grava nulo nas duas (não apaga a linha, e o fim manual fica como está). A venda tem de ser obra efetivada deste tenant.
 *
 * A BAIXA DO ESTOQUE (dono do produto, 28/12/2026: "BAIXA na FINALIZAÇÃO da obra [...] Tudo numa função SQL transacional chamada por
 * gravarFinalizacao"): finalizar prepara a baixa (os materiais do cálculo vigente de cada precificação I.A. da venda, o plano de barras e as
 * ligações; `prepararBaixa`) e chama `estoque_finalizar_obra`, que grava a `pcp_obra` E a baixa na MESMA transação — idempotente por venda +
 * geração. Reabrir chama `estoque_reabrir_obra`, que reabre a obra e estorna a baixa ativa (movimentos opostos; nada é apagado). `data` é o dia
 * da baixa (o pop-up: hoje, ou um dia passado). Sem a migração do estoque (20261228000001), a finalização segue como antes, sem baixa, com o
 * aviso nomeado em `avisoDoEstoque`.
 */
export async function gravarFinalizacao(tenantId: string, userId: string, vendaId: string, finalizada: boolean, agora: Date = new Date(), data: string | null = null):
    Promise<{ estrutura: false; recusa?: undefined } | { estrutura: true; recusa: string } | { estrutura: true; recusa?: undefined; em: string | null; baixa?: { movimentos: number; pendencias: number; jaExistia: boolean } | null; avisoDoEstoque?: string | null }> {
    if (!(await ehObraDoTenant(tenantId, vendaId))) return { estrutura: true, recusa: 'A venda não é uma obra efetivada desta empresa.' }
    const em = finalizada ? agora.toISOString() : null
    const dia = data ?? hojeEmSaoPaulo(agora)
    let preparada: Awaited<ReturnType<typeof prepararBaixa>> | null = null
    let semEstoque = false
    if (finalizada) {
        try { preparada = await prepararBaixa(tenantId, vendaId) } catch (e) { if (e instanceof SemEstrutura) semEstoque = true; else throw e }
    }
    const r = semEstoque ? { error: { code: 'PGRST202', message: 'sem o estoque' }, data: null }
        : finalizada && preparada
        ? await db().rpc('estoque_finalizar_obra', {
            p_tenant: tenantId, p_por: userId, p_venda: vendaId, p_em: em, p_data: dia,
            p_calculos: preparada.calculos.map((c) => ({ orcamento_id: c.orcamentoId, numero: c.numero, orcamento_item_id: c.orcamentoItemId, calculo_id: c.calculoId })),
            p_itens: preparada.itens.map((i) => ({ item_id: i.itemId, codigo: i.codigo, quantidade: i.quantidade })),
            p_pendencias: preparada.pendencias.map((p) => ({ codigo: p.codigo, descricao: p.descricao, unidade: p.unidade, unidade_compra: p.unidadeCompra, quantidade: p.quantidade, motivo: p.motivo, detalhe: p.detalhe, plano: p.plano })),
        })
        : await db().rpc('estoque_reabrir_obra', { p_tenant: tenantId, p_por: userId, p_venda: vendaId, p_em: agora.toISOString(), p_data: dia })
    if (!r.error) {
        const d = (r.data ?? {}) as { movimentos?: number; pendencias?: number; ja_existia?: boolean }
        return { estrutura: true, em, baixa: finalizada ? { movimentos: Number(d.movimentos ?? 0), pendencias: Number(d.pendencias ?? 0), jaExistia: !!d.ja_existia } : null, avisoDoEstoque: null }
    }
    if (ehEstruturaAusente(r.error) && r.error.code !== 'PGRST202' && r.error.code !== '42883') return { estrutura: false }
    // o mês do estoque fechado (migração 20261229000100): a finalização ou a reabertura com data nele é recusa nomeada, e nada muda
    if (r.error.code === '22023' && ehMesFechado(r.error.message)) return { estrutura: true, recusa: traduzirMesFechado(r.error.message) }
    if (r.error.code !== 'PGRST202' && r.error.code !== '42883') throw new FalhaNaLeituraDoPcp(finalizada ? 'estoque_finalizar_obra' : 'estoque_reabrir_obra', r.error.message)
    // sem as funções do estoque: a finalização de antes, sem baixa, e o aviso
    const { error } = await db().from('pcp_obra').upsert({
        tenant_id: tenantId, sale_id: vendaId, producao_finalizada_em: em, producao_finalizada_por: finalizada ? userId : null,
        atualizado_por: userId, updated_at: agora.toISOString(),
    }, { onConflict: 'tenant_id,sale_id' })
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false }
        throw new FalhaNaLeituraDoPcp('pcp_obra', error.message)
    }
    return { estrutura: true, em, baixa: null, avisoDoEstoque: AVISO_ESTOQUE_SEM_ESTRUTURA }
}

/**
 * Grava (ou volta à calculada, com nulo) o fim da produção de uma obra. A venda tem de ser obra efetivada DESTE tenant, com a previsão de entrega
 * no orçamento; a data manual não cai depois da entrega (o término da instalação; `recusaDoFimManual`). Upsert por (empresa, venda): voltar à
 * calculada grava nulo, não apaga.
 */
export async function gravarFimManual(tenantId: string, userId: string, fim: FimManualValidado):
    Promise<{ estrutura: false; recusa?: undefined } | { estrutura: true; recusa: string } | { estrutura: true; recusa?: undefined }> {
    const v = await db().from('sales').select('id, budget:budgets!sales_budget_id_fkey(tenant_id, delivery_forecast)')
        .eq('tenant_id', tenantId).eq('id', fim.vendaId).eq('status', 'COMPLETED').eq('is_active', true).not('budget_id', 'is', null).maybeSingle()
    if (v.error) throw new FalhaNaLeituraDoPcp('sales', v.error.message)
    const venda = v.data as { budget: { tenant_id: string; delivery_forecast: string | null } | null } | null
    if (!venda || !venda.budget || venda.budget.tenant_id !== tenantId) return { estrutura: true, recusa: 'A venda não é uma obra efetivada desta empresa.' }
    const entrega = dataValida(venda.budget.delivery_forecast)
    if (entrega === null) return { estrutura: true, recusa: 'A obra não tem previsão de entrega no orçamento: o fim da produção não tem de onde ser conferido.' }
    if (fim.data !== null) {
        const recusa = recusaDoFimManual(fim.data, entrega)
        if (recusa) return { estrutura: true, recusa }
    }
    const { error } = await db().from('pcp_obra').upsert({
        tenant_id: tenantId, sale_id: fim.vendaId, fim_producao_manual: fim.data, atualizado_por: userId, updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id,sale_id' })
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false }
        throw new FalhaNaLeituraDoPcp('pcp_obra', error.message)
    }
    return { estrutura: true }
}

/**
 * Grava (escreve ou corrige) o ITEM ADICIONAL de um pedido (dono do produto, 26/12/2026): a descrição e as datas, na linha ADICIONAL da
 * `pcp_pedido_de_compra`, por (empresa, venda, categoria). Na primeira gravação a linha nasce ABERTA; depois, só a descrição e as datas mudam
 * (o status e as datas de compra e recebimento ficam como estão). A venda tem de ser obra efetivada deste tenant.
 */
export async function gravarAdicional(tenantId: string, userId: string, vendaId: string, item: ItemAdicional):
    Promise<{ estrutura: false; recusa?: undefined } | { estrutura: true; recusa: string } | { estrutura: true; recusa?: undefined }> {
    if (!(await ehObraDoTenant(tenantId, vendaId))) return { estrutura: true, recusa: 'A venda não é uma obra efetivada desta empresa.' }
    const { error } = await db().from('pcp_pedido_de_compra').upsert({
        tenant_id: tenantId, sale_id: vendaId, categoria_chave: CATEGORIA_ADICIONAL,
        descricao: item.descricao, limite_compra: item.limiteCompra, limite_recebimento: item.limiteRecebimento,
        atualizado_por: userId, updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id,sale_id,categoria_chave' })
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false }
        if (error.code === '23514') return { estrutura: true, recusa: 'O item adicional não passou na conferência do banco (1 a 500 caracteres, a data de compra, e o recebimento não antes dela).' }
        throw new FalhaNaLeituraDoPcp('pcp_pedido_de_compra', error.message)
    }
    return { estrutura: true }
}

export type MateriaisDaObra = {
    /**
     * A categoria pedida, em cada orçamento I.A. da obra (com o número exibido como origem) e a FAMÍLIA do orçamento (dono do produto, 26/12/2026:
     * "a obra pode conter PVC e alumínio ao mesmo tempo [...] abre as opções Perfis de PVC, Perfis de alumínio"); nula quando o orçamento não a tem.
     * E o PRODUTO da venda que levou aquela precificação (o nome do produto `IA-<número>` no item da venda; nulo quando não tem nome): a tela
     * mostra a origem de cada linha pelo número e por ele.
     */
    materiais: Array<MaterialDoRelatorio & { origem: string; familia: string | null; produto: string | null; parte: string | null }>
    /** Itens da venda que não são precificação I.A.: não têm lista de materiais calculada. */
    itensSemCalculo: string[]
    /** Códigos sem categoria ou em mais de uma, nos orçamentos da obra: não se põem nesta categoria. */
    semCategoria: string[]
    /** Os rótulos das famílias, do catálogo de famílias (o que a tela mostra em "Perfis de …"); a família fora do catálogo aparece pela chave. */
    familias: Array<{ chave: string; rotulo: string }>
    /**
     * AS PRECIFICAÇÕES QUE TÊM A CATEGORIA (dono do produto, 26/12/2026: "o relatório dos perfis eu acesso clicando num botão [...] é o MESMO
     * relatório gerado na produção [...] É o mesmo arquivo"): uma por orçamento I.A. da obra com material nesta coluna, na ordem do número. A tela
     * abre com elas o PDF que os Relatórios I.A. já geram (a mesma rota e a mesma função), pelo id; `numero` e `cliente` são os do cabeçalho
     * daquele PDF (o número exibido e o nome do orçamento), como os Relatórios I.A. os mostram.
     */
    precificacoes: Array<{ orcamentoId: string; origem: string; numero: string; cliente: string | null; familia: string | null }>
}

/** Os materiais de uma obra numa categoria. A venda é conferida no tenant antes de tudo; a de outra empresa devolve nulo. */
export async function lerMateriaisDaObra(tenantId: string, vendaId: string, categoria: string): Promise<MateriaisDaObra | null> {
    if (!(await ehObraDoTenant(tenantId, vendaId))) return null
    const v = await db().from('sale_items').select('description, products(code, name)').eq('sale_id', vendaId)
    if (v.error) throw new FalhaNaLeituraDoPcp('sale_items', v.error.message)
    const itens = (v.data ?? []) as Array<{ description: string | null; products: { code: string | null; name: string | null } | null }>
    const numeros = [...new Set(itens.map((i) => (i.products?.code ? numeroDoCodigo(i.products.code) : null)).filter((n): n is number => n !== null))]
    const itensSemCalculo = itens.filter((i) => !(i.products?.code && numeroDoCodigo(i.products.code) !== null))
        .map((i) => (i.products?.name ?? '').trim() || (i.description ?? '').trim() || 'item sem descrição')
    const materiais: MateriaisDaObra['materiais'] = []
    const precificacoes: MateriaisDaObra['precificacoes'] = []
    const semCategoria = new Set<string>()
    if (numeros.length) {
        const o = await db().from('orcamentista_orcamento').select('id, numero, familia, nome, levantamento_id').eq('tenant_id', tenantId).in('numero', numeros).is('deleted_at', null)
        if (o.error) throw new FalhaNaLeituraDoPcp('orcamentista_orcamento', o.error.message)
        const lidos = ((o.data ?? []) as Array<{ id: string; numero: number; familia: string | null; nome?: string | null; levantamento_id?: string | null }>).sort((a, b) => a.numero - b.numero)
        // o NÚMERO EXIBIDO do cabeçalho do PDF, o mesmo dos Relatórios I.A.; a leitura que falha cai no número próprio (o PDF abre do mesmo jeito)
        let exibidos = new Map<string, string>()
        try { exibidos = await numerosExibidos(tenantId, lidos.map((x) => ({ id: x.id, numero: x.numero, levantamento_id: x.levantamento_id ?? null, familia: x.familia }))) } catch { /* o número próprio */ }
        for (const orc of lidos) {
            const r = await lerRelatorioDeMateriais(tenantId, orc.id)
            const antes = materiais.length
            const produto = itens.find((i) => i.products?.code && numeroDoCodigo(i.products.code) === Number(orc.numero))?.products?.name?.trim() || null
            // a coluna lê as categorias do catálogo dela (Portas internas: a PORTA e o MARCO), e só o que o mapeamento põe nela (a PORTA, pela
            // família da precificação; `colunaDeExibicao`); nas colunas de porta, cada material diz a parte ("Porta" ou "Marco")
            for (const cat of categoriasDoCatalogo(categoria)) {
                if (colunaDeExibicao(cat, orc.familia ?? null).coluna !== categoria) continue
                for (const m of r.categorias.find((c) => c.chave === cat)?.materiais ?? []) {
                    materiais.push({ ...m, origem: `IA-${orc.numero}`, familia: orc.familia ?? null, produto, parte: parteDaColunaDePorta(categoria, cat) })
                }
            }
            if (materiais.length > antes) {
                precificacoes.push({ orcamentoId: orc.id, origem: `IA-${orc.numero}`, numero: exibidos.get(orc.id) ?? String(orc.numero), cliente: orc.nome?.trim() || null, familia: orc.familia ?? null })
            }
            for (const m of [...r.semCategoria, ...r.ambiguos]) semCategoria.add(m.codigo)
        }
    }
    const chaves = [...new Set(materiais.map((m) => m.familia).filter((f): f is string => !!f))]
    let familias: MateriaisDaObra['familias'] = []
    if (chaves.length) {
        const f = await db().from('orcamentista_familia_catalogo').select('chave, rotulo').in('chave', chaves)
        if (f.error) throw new FalhaNaLeituraDoPcp('orcamentista_familia_catalogo', f.error.message)
        familias = ((f.data ?? []) as Array<{ chave: string; rotulo: string }>).map((l) => ({ chave: String(l.chave), rotulo: String(l.rotulo) }))
    }
    return { materiais, itensSemCalculo, semCategoria: [...semCategoria].sort(), familias, precificacoes }
}

/**
 * AS CATEGORIAS EM QUE CADA OBRA TEM MATERIAL (dono do produto, 26/12/2026: a coluna da categoria que a obra não usa mostra "—"). Pelo MESMO caminho
 * dos Materiais (`lerMateriaisDaObra`): venda → itens → produto `IA-<número>` → orçamento I.A. → o relatório de materiais do cálculo vigente.
 * Fica NULO (não se sabe; toda coluna vale, como antes) quando a venda tem item que não é precificação I.A. — não tem lista de materiais —, quando
 * não tem nenhum orçamento I.A. lido, ou quando a leitura falha: nunca uma lista inventada.
 */
export async function categoriasComMaterialDasObras(tenantId: string, vendaIds: readonly string[]): Promise<{ categorias: Map<string, string[] | null>; portasSemTipo: Map<string, string[]> }> {
    const fora = new Map<string, string[] | null>(vendaIds.map((id): [string, string[] | null] => [id, null]))
    const portasSemTipo = new Map<string, string[]>()
    const resultado = { categorias: fora, portasSemTipo }
    if (!vendaIds.length) return resultado
    const v = await db().from('sale_items').select('sale_id, products(code)').in('sale_id', [...vendaIds])
    if (v.error) return resultado
    const itens = (v.data ?? []) as Array<{ sale_id: string; products: { code: string | null } | null }>
    const numerosDa = new Map<string, number[]>()
    const semCalculo = new Set<string>()
    for (const i of itens) {
        const n = i.products?.code ? numeroDoCodigo(i.products.code) : null
        if (n === null) { semCalculo.add(i.sale_id); continue }
        numerosDa.set(i.sale_id, [...(numerosDa.get(i.sale_id) ?? []), n])
    }
    const numeros = [...new Set([...numerosDa.values()].flat())]
    if (!numeros.length) return resultado
    const o = await db().from('orcamentista_orcamento').select('id, numero, familia').eq('tenant_id', tenantId).in('numero', numeros).is('deleted_at', null)
    if (o.error) return resultado
    const categoriasDoNumero = new Map<number, Set<string>>()
    const semTipoDoNumero = new Map<number, string[]>()
    for (const orc of (o.data ?? []) as Array<{ id: string; numero: number; familia?: string | null }>) {
        try {
            const r = await lerRelatorioDeMateriais(tenantId, orc.id)
            // as COLUNAS do quadro: a PORTA vira a coluna da família (portas internas, em ACM, portão); a família sem coluna é nomeada
            const colunas = new Set<string>()
            for (const c of r.categorias.filter((x) => x.materiais.length > 0)) {
                const e = colunaDeExibicao(c.chave, orc.familia ?? null)
                if (e.coluna) colunas.add(e.coluna); else semTipoDoNumero.set(Number(orc.numero), [orc.familia ?? 'sem família'])
            }
            categoriasDoNumero.set(Number(orc.numero), colunas)
        } catch {
            // a leitura que falha deixa o número sem lista: a obra fica "não se sabe"
        }
    }
    for (const [venda, nums] of numerosDa) {
        const semTipo = [...new Set(nums.flatMap((n) => semTipoDoNumero.get(n) ?? []))].sort()
        if (semTipo.length) portasSemTipo.set(venda, semTipo)
        if (semCalculo.has(venda) || nums.some((n) => !categoriasDoNumero.has(n))) continue
        fora.set(venda, [...new Set(nums.flatMap((n) => [...(categoriasDoNumero.get(n) as Set<string>)]))].sort())
    }
    return resultado
}

/**
 * O QUADRO — o MESMO leitor do PCP e dos Pedidos (dono do produto, 24/12/2026: "o pedido vai ser efetivado, comprado, vai ter a confirmação de
 * compra, e automaticamente o PCP já fica verde, já recebido"). As obras, as colunas, os prazos e o estado de cada célula (venda × categoria)
 * saem daqui para as duas telas: a ação gravada em Pedidos aparece no PCP na próxima leitura, sem segunda cópia e sem ação no PCP.
 */
export type QuadroDoPcp = {
    hoje: string
    categorias: CategoriaDoPcp[]
    colunas: string[]
    prazos: PrazoDaCategoria[]
    obras: ObraDoPcp[]
    pedidos: PedidoDeCompra[]
    /** As obras com a produção finalizada (a aba Finalizados): fora do quadro, do PCP e da agenda. */
    finalizadas: ObraFinalizada[]
    estrutura: { previsao: boolean; prazos: boolean; cotacao: boolean; pedidos: boolean; instalacao: boolean; fimManual: boolean; finalizacao: boolean }
    avisos: string[]
}

export async function lerQuadroDoPcp(tenantId: string, hoje: string): Promise<QuadroDoPcp> {
    const [categorias, prazos, obras, registros, fins] = await Promise.all([
        lerCategoriasDoPcp(tenantId), lerPrazosDoPcp(tenantId), lerObrasDoPcp(tenantId), lerRegistrosDosPedidos(tenantId), lerFinsManuaisDasObras(tenantId),
    ])
    const conhecidas = new Set(categorias.map((c) => c.chave))
    const prazosDoCatalogo = prazos.prazos.filter((p) => conhecidas.has(p.categoria))
    const colunas = colunasDoCalendario(categorias)
    // as categorias que cada obra usa, do relatório de materiais (a que a obra não usa vira "—")
    const usadas = await categoriasComMaterialDasObras(tenantId, obras.obras.map((o) => o.vendaId))
    // e o fim da produção manual (nulo = o calculado)
    const nomes = await nomesDosUsuarios(tenantId, [...fins.finalizadas.values()].map((f) => f.porId).filter((x): x is string => !!x))
    const todas = obras.obras.map((o) => {
        const f = fins.finalizadas.get(o.vendaId)
        return {
            ...o, categoriasComMaterial: usadas.categorias.get(o.vendaId) ?? null, portasSemTipo: usadas.portasSemTipo.get(o.vendaId) ?? [], fimProducaoManual: fins.fins.get(o.vendaId) ?? null,
            adicional: registros.adicionais.get(o.vendaId) ?? null,
            producaoFinalizada: f ? { em: f.em, por: f.porId ? nomes.get(f.porId) ?? null : null } : null,
        }
    })
    // a produção finalizada sai do quadro (e do PCP e da agenda, que leem estas obras) e vai para a aba Finalizados (27/12/2026)
    const { noQuadro: obrasComCategorias, finalizadas } = separarFinalizadas(todas)
    const avisos: string[] = []
    if (!prazos.estrutura || !obras.estrutura) avisos.push(AVISO_ESTRUTURA_AUSENTE)
    if (prazos.estrutura && !prazos.cotacao) avisos.push(AVISO_COTACAO_SEM_ESTRUTURA)
    if (!registros.estrutura) avisos.push(AVISO_PEDIDOS_SEM_ESTRUTURA)
    if (obras.estrutura && !obras.instalacao) avisos.push(AVISO_INSTALACAO_SEM_ESTRUTURA)
    if (!fins.estrutura) avisos.push(AVISO_FIM_MANUAL_SEM_ESTRUTURA)
    if (obras.semPrevisao > 0) {
        avisos.push(`${obras.semPrevisao} venda(s) efetivada(s) sem previsão de entrega no orçamento (os de antes de 24/12/2026): não entram no PCP nem nos pedidos até a previsão ser preenchida no orçamento.`)
    }
    return {
        hoje,
        categorias,
        colunas,
        prazos: prazosDoCatalogo,
        obras: obrasComCategorias,
        pedidos: montarPedidos(obrasComCategorias, colunas, prazosDoCatalogo, registros.registros.filter((r) => conhecidas.has(r.categoria)), hoje),
        finalizadas,
        estrutura: { previsao: obras.estrutura, prazos: prazos.estrutura, cotacao: prazos.cotacao, pedidos: registros.estrutura, instalacao: obras.instalacao, fimManual: fins.estrutura, finalizacao: fins.estrutura },
        avisos,
    }
}
