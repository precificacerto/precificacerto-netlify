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
import type { MaterialDoRelatorio } from '@/lib/atendimentos-ia/relatorio-de-materiais'
import { AVISO_ESTRUTURA_AUSENTE, ehEstruturaAusente, type ObraDoPcp, type PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'
import { AVISO_PEDIDOS_SEM_ESTRUTURA, montarPedidos, proximoEstado, type AcaoValidada, type EstadoGravado, type PedidoDeCompra, type RegistroDoPedido, type StatusDoPedido } from '@/utils/pcp/pedidos-de-compra'
import { AVISO_COTACAO_SEM_ESTRUTURA, AVISO_INSTALACAO_SEM_ESTRUTURA, FalhaNaLeituraDoPcp, colunasDoCalendario, lerCategoriasDoPcp, lerObrasDoPcp, lerPrazosDoPcp, type CategoriaDoPcp } from './pcp-servidor'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export async function lerRegistrosDosPedidos(tenantId: string): Promise<{ estrutura: boolean; registros: RegistroDoPedido[] }> {
    const { data, error } = await db().from('pcp_pedido_de_compra').select('sale_id, categoria_chave, status, comprado_em, recebido_em').eq('tenant_id', tenantId)
    if (error) {
        if (ehEstruturaAusente(error)) return { estrutura: false, registros: [] }
        throw new FalhaNaLeituraDoPcp('pcp_pedido_de_compra', error.message)
    }
    return {
        estrutura: true,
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
async function ehObraDoTenant(tenantId: string, vendaId: string): Promise<boolean> {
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

export type MateriaisDaObra = {
    /** A categoria pedida, em cada orçamento I.A. da obra (com o número exibido como origem). */
    materiais: Array<MaterialDoRelatorio & { origem: string }>
    /** Itens da venda que não são precificação I.A.: não têm lista de materiais calculada. */
    itensSemCalculo: string[]
    /** Códigos sem categoria ou em mais de uma, nos orçamentos da obra: não se põem nesta categoria. */
    semCategoria: string[]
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
    const semCategoria = new Set<string>()
    if (numeros.length) {
        const o = await db().from('orcamentista_orcamento').select('id, numero').eq('tenant_id', tenantId).in('numero', numeros).is('deleted_at', null)
        if (o.error) throw new FalhaNaLeituraDoPcp('orcamentista_orcamento', o.error.message)
        for (const orc of ((o.data ?? []) as Array<{ id: string; numero: number }>).sort((a, b) => a.numero - b.numero)) {
            const r = await lerRelatorioDeMateriais(tenantId, orc.id)
            for (const m of r.categorias.find((c) => c.chave === categoria)?.materiais ?? []) materiais.push({ ...m, origem: `IA-${orc.numero}` })
            for (const m of [...r.semCategoria, ...r.ambiguos]) semCategoria.add(m.codigo)
        }
    }
    return { materiais, itensSemCalculo, semCategoria: [...semCategoria].sort() }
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
    estrutura: { previsao: boolean; prazos: boolean; cotacao: boolean; pedidos: boolean; instalacao: boolean }
    avisos: string[]
}

export async function lerQuadroDoPcp(tenantId: string, hoje: string): Promise<QuadroDoPcp> {
    const [categorias, prazos, obras, registros] = await Promise.all([
        lerCategoriasDoPcp(tenantId), lerPrazosDoPcp(tenantId), lerObrasDoPcp(tenantId), lerRegistrosDosPedidos(tenantId),
    ])
    const conhecidas = new Set(categorias.map((c) => c.chave))
    const prazosDoCatalogo = prazos.prazos.filter((p) => conhecidas.has(p.categoria))
    const colunas = colunasDoCalendario(categorias, prazosDoCatalogo)
    const avisos: string[] = []
    if (!prazos.estrutura || !obras.estrutura) avisos.push(AVISO_ESTRUTURA_AUSENTE)
    if (prazos.estrutura && !prazos.cotacao) avisos.push(AVISO_COTACAO_SEM_ESTRUTURA)
    if (!registros.estrutura) avisos.push(AVISO_PEDIDOS_SEM_ESTRUTURA)
    if (obras.estrutura && !obras.instalacao) avisos.push(AVISO_INSTALACAO_SEM_ESTRUTURA)
    if (obras.semPrevisao > 0) {
        avisos.push(`${obras.semPrevisao} venda(s) efetivada(s) sem previsão de entrega no orçamento (os de antes de 24/12/2026): não entram no PCP nem nos pedidos até a previsão ser preenchida no orçamento.`)
    }
    return {
        hoje,
        categorias,
        colunas,
        prazos: prazosDoCatalogo,
        obras: obras.obras,
        pedidos: montarPedidos(obras.obras, colunas, prazosDoCatalogo, registros.registros.filter((r) => conhecidas.has(r.categoria)), hoje),
        estrutura: { previsao: obras.estrutura, prazos: prazos.estrutura, cotacao: prazos.cotacao, pedidos: registros.estrutura, instalacao: obras.instalacao },
        avisos,
    }
}
