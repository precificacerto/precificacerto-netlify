/**
 * O FECHAMENTO DO MÊS E O ARQUIVO EFD ICMS/IPI NO SERVIDOR (dono do produto, 28 e 29/12/2026). A regra é pura (`src/utils/sped/`); aqui se lê
 * e se grava, sempre no tenant do chamador, pelo service_role (a migração 20261229000100 fecha as tabelas a anon/authenticated).
 *
 *  - FECHAR o mês: o saldo de cada item no último dia pelo PEPS (`lerMovimentacoes`), e a função `estoque_fechar_mes` confere a quantidade
 *    contra a soma dos movimentos e a contagem deles (nada entrou no meio) antes de gravar;
 *  - REABRIR: `estoque_reabrir_mes` (só o último mês fechado, só administrador, com o motivo);
 *  - COLETAR os dados do arquivo: a empresa, a configuração, os itens com o tipo, as conversões, o fechamento do mês e o de dezembro (inventário),
 *    e a produção (as baixas por obra do mês, com os produtos da venda); o que impede o arquivo vira falta nomeada (nota de entrada no mês sem o
 *    Bloco C, estorno de produção de mês anterior);
 *  - GERAR: o gerador puro, o validador estrutural, e o histórico (quem, quando, sha256 dos bytes ISO-8859-1, contagem).
 * Sem a migração, cada leitura diz `estrutura: false` com o aviso nomeado — nunca 500.
 */
import { createHash } from 'crypto'
import { supabaseAdmin } from '@/supabase/admin'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'
import { numeroDoCodigo } from '@/lib/atendimentos-ia/precificacoes-para-o-orcamento-servidor'
import { lerMovimentacoes, hojeEmSaoPaulo } from '@/lib/estoque/estoque-servidor'
import { gerarEfd, ultimoDia, dataDoInventario, type ArquivoEfd, type ConfiguracaoDoSped, type DadosDoSped, type Falta, type ItemDoSped, type ProducaoDoMes, type FechamentoDoSped } from '@/utils/sped/gerador'
import { validarEfd, type ErroDoArquivo } from '@/utils/sped/validador'
import { digitos } from '@/utils/sped/formato'
import { lerNfe } from '@/utils/estoque/nfe'
import { lerComplementoDaNfe } from '@/utils/sped/nfe-para-efd'
import type { NotaDeEntrada } from '@/utils/sped/bloco-c'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export const AVISO_SPED_SEM_ESTRUTURA =
    'O fechamento do mês e o SPED ainda não estão no banco (migração 20261229000100, aplicada pelo pipeline depois do merge): nada é fechado nem gerado.'
export class SpedSemEstrutura extends Error { constructor() { super(AVISO_SPED_SEM_ESTRUTURA); this.name = 'SpedSemEstrutura' } }
export class FalhaNoSped extends Error { constructor(public onde: string, mensagem: string) { super(`${onde}: ${mensagem}`); this.name = 'FalhaNoSped' } }

type Erro = { code?: string; message?: string } | null
function conferir<T>(onde: string, r: { data: T; error: Erro }): T {
    if (r.error) {
        if (ehEstruturaAusente(r.error) || r.error.code === 'PGRST202' || r.error.code === '42883') throw new SpedSemEstrutura()
        throw new FalhaNoSped(onde, r.error.message ?? 'erro')
    }
    return r.data
}
const PAGINA = 1000
async function lerTudo<T>(onde: string, consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: Erro }>): Promise<T[]> {
    const todas: T[] = []
    for (let de = 0; ; de += PAGINA) {
        const pagina = conferir(onde, await consulta(de, de + PAGINA - 1)) ?? []
        todas.push(...pagina)
        if (pagina.length < PAGINA) return todas
    }
}
const num = (v: unknown) => Number(v)
const ehCompetencia = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
export const mesPorExtenso = (competencia: string) => competencia.split('-').reverse().join('/')


// ── a configuração ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ConfiguracaoGravada = ConfiguracaoDoSped & { inscricaoEstadual: string | null }

const COLUNAS_DA_CONFIGURACAO = 'perfil, leiaute_bloco_k, ind_ativ, clas_estab_ind, cod_mun, fantasia, inscricao_municipal, contador_nome, contador_cpf, contador_crc, contador_cnpj, contador_cep, contador_end, contador_num, contador_compl, contador_bairro, contador_fone, contador_email, contador_cod_mun, inventario_mes, inventario_motivo, conta_contabil_estoque'

function configuracaoDaLinha(l: Record<string, unknown> | null): ConfiguracaoDoSped {
    const s = (k: string) => (l && typeof l[k] === 'string' && (l[k] as string).trim() ? (l[k] as string) : null)
    return {
        perfil: s('perfil') as ConfiguracaoDoSped['perfil'], leiauteBlocoK: s('leiaute_bloco_k') as ConfiguracaoDoSped['leiauteBlocoK'], indAtiv: s('ind_ativ') as ConfiguracaoDoSped['indAtiv'],
        clasEstabInd: s('clas_estab_ind'), codMun: s('cod_mun'), fantasia: s('fantasia'), inscricaoMunicipal: s('inscricao_municipal'),
        contador: {
            nome: s('contador_nome'), cpf: s('contador_cpf'), crc: s('contador_crc'), cnpj: s('contador_cnpj'), cep: s('contador_cep'), endereco: s('contador_end'), numero: s('contador_num'),
            complemento: s('contador_compl'), bairro: s('contador_bairro'), fone: s('contador_fone'), email: s('contador_email'), codMun: s('contador_cod_mun'),
        },
        inventarioMes: l && l.inventario_mes !== null && l.inventario_mes !== undefined ? num(l.inventario_mes) : null,
        inventarioMotivo: s('inventario_motivo'), contaContabilEstoque: s('conta_contabil_estoque'),
    }
}

export async function lerConfiguracao(tenantId: string): Promise<ConfiguracaoGravada> {
    const [c, t] = await Promise.all([
        db().from('sped_configuracao').select(COLUNAS_DA_CONFIGURACAO).eq('tenant_id', tenantId).maybeSingle(),
        db().from('tenant_settings').select('inscricao_estadual').eq('tenant_id', tenantId).maybeSingle(),
    ])
    const linha = conferir('sped_configuracao', c) as Record<string, unknown> | null
    const ajustes = conferir('tenant_settings', t) as { inscricao_estadual: string | null } | null
    return { ...configuracaoDaLinha(linha), inscricaoEstadual: ajustes?.inscricao_estadual?.trim() || null }
}

/** O corpo já validado (`validacao-do-sped.ts`): grava a linha da empresa e a IE (que mora em tenant_settings, a mesma da Configuração fiscal). */
export async function salvarConfiguracao(tenantId: string, userId: string, colunas: Record<string, string | number | null>, inscricaoEstadual: string | null | undefined): Promise<void> {
    conferir('sped_configuracao', await db().from('sped_configuracao').upsert({ tenant_id: tenantId, ...colunas, atualizado_por: userId, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' }))
    if (inscricaoEstadual !== undefined) {
        conferir('tenant_settings', await db().from('tenant_settings').update({ inscricao_estadual: inscricaoEstadual }).eq('tenant_id', tenantId))
    }
}

// ── os fechamentos ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type FechamentoListado = { id: string; competencia: string; fechadoEm: string; fechadoPor: string | null; reabertoEm: string | null; reabertoPor: string | null; motivo: string | null; itens: number }

export async function lerFechamentos(tenantId: string): Promise<FechamentoListado[]> {
    const f = await lerTudo<Record<string, unknown>>('estoque_fechamento', (a, b) => db().from('estoque_fechamento')
        .select('id, competencia, fechado_em, fechado_por, reaberto_em, reaberto_por, reaberto_motivo').eq('tenant_id', tenantId).order('competencia', { ascending: false }).order('fechado_em', { ascending: false }).range(a, b))
    const ids = [...new Set(f.flatMap((x) => [x.fechado_por, x.reaberto_por]).filter((x): x is string => typeof x === 'string'))]
    const nomes = new Map<string, string>()
    if (ids.length) {
        const u = conferir('users', await db().from('users').select('id, name').eq('tenant_id', tenantId).in('id', ids)) as Array<{ id: string; name: string }>
        for (const x of u) nomes.set(x.id, x.name)
    }
    const saldos = f.length ? (conferir('estoque_fechamento_saldo', await db().from('estoque_fechamento_saldo').select('fechamento_id').eq('tenant_id', tenantId).in('fechamento_id', f.map((x) => x.id))) as Array<{ fechamento_id: string }>) : []
    return f.map((x) => ({
        id: String(x.id), competencia: String(x.competencia).slice(0, 7), fechadoEm: String(x.fechado_em), fechadoPor: nomes.get(String(x.fechado_por)) ?? null,
        reabertoEm: (x.reaberto_em as string | null) ?? null, reabertoPor: x.reaberto_por ? nomes.get(String(x.reaberto_por)) ?? null : null, motivo: (x.reaberto_motivo as string | null) ?? null,
        itens: saldos.filter((s) => s.fechamento_id === x.id).length,
    }))
}

async function fechamentoAtivo(tenantId: string, competencia: string): Promise<FechamentoDoSped | null> {
    const f = conferir('estoque_fechamento', await db().from('estoque_fechamento').select('id').eq('tenant_id', tenantId).eq('competencia', `${competencia}-01`).is('reaberto_em', null).maybeSingle()) as { id: string } | null
    if (!f) return null
    const s = await lerTudo<Record<string, unknown>>('estoque_fechamento_saldo', (a, b) => db().from('estoque_fechamento_saldo').select('item_id, quantidade, valor').eq('tenant_id', tenantId).eq('fechamento_id', f.id).range(a, b))
    return { competencia, saldos: s.map((x) => ({ codigo: String(x.item_id), quantidade: num(x.quantidade), valor: num(x.valor) })) }
}

export async function fecharMes(tenantId: string, userId: string, competencia: string): Promise<{ itens: number } | { recusa: string }> {
    if (!ehCompetencia(competencia)) return { recusa: 'Competência inválida (AAAA-MM).' }
    const fim = ultimoDia(competencia)
    if (fim >= hojeEmSaoPaulo()) return { recusa: `O mês ${mesPorExtenso(competencia)} ainda não terminou: o fechamento congela o saldo de ${fim.split('-').reverse().join('/')} e só entra depois desse dia.` }
    const m = await lerMovimentacoes(tenantId, `${competencia}-01`, fim)
    const contagem = await db().from('estoque_movimento').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).lte('data', fim)
    conferir('estoque_movimento', contagem)
    const saldos = m.panorama.map((p) => ({ item_id: p.itemId, quantidade: p.final.quantidade, valor: p.final.valor, custo_unitario: p.final.quantidade > 0 ? Math.round((p.final.valor / p.final.quantidade) * 1e6) / 1e6 : null }))
    const r = await db().rpc('estoque_fechar_mes', { p_tenant: tenantId, p_por: userId, p_competencia: `${competencia}-01`, p_movimentos: Number(contagem.count ?? 0), p_saldos: saldos })
    if (r.error) {
        if (ehEstruturaAusente(r.error) || r.error.code === 'PGRST202' || r.error.code === '42883') throw new SpedSemEstrutura()
        if (r.error.code === '23505') return { recusa: `O mês ${mesPorExtenso(competencia)} já está fechado.` }
        if (r.error.code === '40001') return { recusa: 'O estoque mudou durante o fechamento (entrou um lançamento). Feche de novo.' }
        if (r.error.code === '22023') return { recusa: r.error.message }
        throw new FalhaNoSped('estoque_fechar_mes', r.error.message)
    }
    return { itens: Number(r.data?.itens ?? 0) }
}

export async function reabrirMes(tenantId: string, userId: string, competencia: string, motivo: string): Promise<{ reaberto: true } | { recusa: string; proibido?: true }> {
    if (!ehCompetencia(competencia)) return { recusa: 'Competência inválida (AAAA-MM).' }
    const r = await db().rpc('estoque_reabrir_mes', { p_tenant: tenantId, p_por: userId, p_competencia: `${competencia}-01`, p_motivo: motivo })
    if (r.error) {
        if (ehEstruturaAusente(r.error) || r.error.code === 'PGRST202' || r.error.code === '42883') throw new SpedSemEstrutura()
        if (r.error.code === '42501') return { recusa: 'Sem permissão: só o administrador da empresa reabre um mês fechado.', proibido: true }
        if (r.error.code === '22023') return { recusa: r.error.message.replace(/^reabra antes (\S+): so o ultimo mes fechado se reabre.*$/, 'Reabra antes $1: só o último mês fechado se reabre.').replace(/^o mes (\S+) nao esta fechado$/, 'O mês $1 não está fechado.') }
        throw new FalhaNoSped('estoque_reabrir_mes', r.error.message)
    }
    return { reaberto: true }
}

// ── o tipo e o NCM do item ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function definirItem(tenantId: string, userId: string, itemId: string, tipo: string | undefined, ncm: string | null | undefined): Promise<{ ok: true } | { recusa: string }> {
    const it = conferir('estoque_item', await db().from('estoque_item').select('id').eq('tenant_id', tenantId).eq('id', itemId).maybeSingle())
    if (!it) return { recusa: 'O item não é desta empresa.' }
    if (tipo !== undefined) conferir('estoque_item_fiscal', await db().from('estoque_item_fiscal').upsert({ item_id: itemId, tenant_id: tenantId, tipo_item: tipo, atualizado_por: userId, updated_at: new Date().toISOString() }, { onConflict: 'item_id' }))
    if (ncm !== undefined) conferir('estoque_item', await db().from('estoque_item').update({ ncm, updated_at: new Date().toISOString() }).eq('tenant_id', tenantId).eq('id', itemId))
    return { ok: true }
}

// ── a coleta dos dados do arquivo ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const ONDE_ITEM = 'Fiscal › SPED › Pendências (tipo e NCM do item)'
const ONDE_PRODUTO = 'Cadastros › Produtos'

export async function coletarDados(tenantId: string, competencia: string, finalidade: '0' | '1'): Promise<DadosDoSped> {
    const inicio = `${competencia}-01`
    const fim = ultimoDia(competencia)
    const [t, s, config] = await Promise.all([
        db().from('tenants').select('name, cnpj_cpf, cep, street, number, complement, neighborhood, phone, email, state_code').eq('id', tenantId).maybeSingle(),
        db().from('tenant_settings').select('tax_regime, calc_type, inscricao_estadual, state_code').eq('tenant_id', tenantId).maybeSingle(),
        lerConfiguracao(tenantId),
    ])
    const tenant = (conferir('tenants', t) ?? {}) as Record<string, string | null>
    const ajustes = (conferir('tenant_settings', s) ?? {}) as Record<string, string | null>
    const impedimentos: Falta[] = []

    const fechamentoDoMes = await fechamentoAtivo(tenantId, competencia)
    const dtInv = config.inventarioMes !== null && [12, 1, 2].includes(config.inventarioMes) ? dataDoInventario(competencia, config.inventarioMes) : null
    const fechamentoDoInventario = dtInv ? await fechamentoAtivo(tenantId, dtInv.slice(0, 7)) : null

    // os itens do estoque com o tipo, e as conversões (a ligação do fornecedor)
    const itensDb = await lerTudo<Record<string, unknown>>('estoque_item', (a, b) => db().from('estoque_item').select('id, descricao, unidade_estoque, ncm, cest, ean').eq('tenant_id', tenantId).order('id').range(a, b))
    const fiscal = await lerTudo<Record<string, unknown>>('estoque_item_fiscal', (a, b) => db().from('estoque_item_fiscal').select('item_id, tipo_item').eq('tenant_id', tenantId).range(a, b))
    const tipoDe = new Map(fiscal.map((f) => [String(f.item_id), String(f.tipo_item)]))
    const itens: ItemDoSped[] = itensDb.map((i) => ({
        codigo: String(i.id), descricao: String(i.descricao), unidade: String(i.unidade_estoque), tipo: tipoDe.get(String(i.id)) ?? null,
        ncm: (i.ncm as string | null) ?? null, cest: (i.cest as string | null) ?? null, ean: (i.ean as string | null) ?? null, onde: ONDE_ITEM,
    }))
    const ligacoes = await lerTudo<Record<string, unknown>>('estoque_item_fornecedor', (a, b) => db().from('estoque_item_fornecedor').select('item_id, unidade_comercial, fator_conversao').eq('tenant_id', tenantId).range(a, b))
    const conversoes = ligacoes.map((l) => ({ codigo: String(l.item_id), unidade: String(l.unidade_comercial).trim().toUpperCase(), fator: num(l.fator_conversao) }))

    const entradas = await lerEntradas(tenantId, inicio, fim, itens, impedimentos)

    // a produção do mês: as baixas por obra com data no mês (as estornadas no próprio mês não contam); estorno de baixa de mês anterior é recusa
    const producoes: ProducaoDoMes[] = []
    const baixas = await lerTudo<Record<string, unknown>>('estoque_baixa', (a, b) => db().from('estoque_baixa').select('id, sale_id, data, geracao').eq('tenant_id', tenantId).gte('data', inicio).lte('data', fim).order('data').range(a, b))
    const estornosDoMes = await lerTudo<Record<string, unknown>>('estoque_movimento', (a, b) => db().from('estoque_movimento').select('baixa_id, data').eq('tenant_id', tenantId).eq('tipo', 'ESTORNO').gte('data', inicio).lte('data', fim).range(a, b))
    const baixasDoMes = new Set(baixas.map((b) => String(b.id)))
    const antigas = [...new Set(estornosDoMes.map((e) => String(e.baixa_id)).filter((id) => !baixasDoMes.has(id)))]
    if (antigas.length) {
        impedimentos.push({ registro: 'K270', campo: 'COD_DOC_OP', oQue: `${antigas.length} obra(s) finalizada(s) em mês anterior foram reabertas neste mês: a correção da produção já apontada pede o K270/K275, que este gerador não escreve`, onde: 'a contabilidade (correção de apontamento)' })
    }
    const estornadasNoMes = new Set(estornosDoMes.map((e) => String(e.baixa_id)))
    const ativas = baixas.filter((b) => !estornadasNoMes.has(String(b.id)))
    if (ativas.length) {
        const ids = ativas.map((b) => String(b.id))
        const movs = await lerTudo<Record<string, unknown>>('estoque_movimento', (a, b) => db().from('estoque_movimento').select('baixa_id, item_id, data, quantidade').eq('tenant_id', tenantId).eq('tipo', 'BAIXA').in('baixa_id', ids).range(a, b))
        const vendas = [...new Set(ativas.map((b) => b.sale_id).filter((x): x is string => typeof x === 'string'))]
        const codigoDaVenda = new Map<string, string | null>()
        const produtosDaVenda = new Map<string, Array<{ codigo: string; quantidade: number }>>()
        // o produto entra uma vez no 0200, pelo id (um conjunto, não a busca de item de tabela de preço)
        const codigosDosItens = new Set(itens.map((i) => i.codigo))
        if (vendas.length) {
            const v = conferir('sales', await db().from('sales').select('id, sale_code').eq('tenant_id', tenantId).in('id', vendas)) as Array<{ id: string; sale_code: string | null }>
            for (const x of v) codigoDaVenda.set(x.id, x.sale_code)
            const si = conferir('sale_items', await db().from('sale_items').select('sale_id, quantity, products(id, code, name, unit, ncm_code)').in('sale_id', vendas)) as Array<{ sale_id: string; quantity: number; products: { id: string; code: string | null; name: string; unit: string | null; ncm_code: string | null } | null }>
            for (const l of si) {
                const p = l.products
                if (!p || !p.code || numeroDoCodigo(p.code) === null) continue
                if (!codigosDosItens.has(p.id)) { codigosDosItens.add(p.id); itens.push({ codigo: p.id, descricao: p.name, unidade: (p.unit ?? '').toUpperCase(), tipo: '04', ncm: digitos(p.ncm_code) || null, cest: null, ean: null, onde: ONDE_PRODUTO }) }
                const lista = produtosDaVenda.get(l.sale_id) ?? []
                const ja = lista.find((x) => x.codigo === p.id)
                if (ja) ja.quantidade += num(l.quantity); else lista.push({ codigo: p.id, quantidade: num(l.quantity) })
                produtosDaVenda.set(l.sale_id, lista)
            }
        }
        for (const b of ativas) {
            const venda = typeof b.sale_id === 'string' ? b.sale_id : null
            const geracao = num(b.geracao)
            const op = `${(venda && codigoDaVenda.get(venda)) || 'venda apagada'}${geracao > 1 ? `-G${geracao}` : ''}`
            producoes.push({
                op, data: String(b.data), produtos: venda ? produtosDaVenda.get(venda) ?? [] : [],
                consumos: movs.filter((m) => m.baixa_id === b.id).map((m) => ({ codigo: String(m.item_id), data: String(m.data), quantidade: num(m.quantidade) })),
            })
        }
    }
    return {
        competencia, finalidade, regime: ajustes.tax_regime ?? null, segmento: ajustes.calc_type ?? null,
        empresa: {
            nome: tenant.name ?? null, cnpj: tenant.cnpj_cpf ?? null, uf: (tenant.state_code ?? ajustes.state_code ?? null), ie: ajustes.inscricao_estadual ?? null,
            cep: tenant.cep ?? null, logradouro: tenant.street ?? null, numero: tenant.number ?? null, complemento: tenant.complement ?? null, bairro: tenant.neighborhood ?? null,
            fone: tenant.phone ?? null, email: tenant.email ?? null,
        },
        config, itens, conversoes, fechamentoDoMes, fechamentoDoInventario, producoes, entradas, impedimentos,
    }
}

/**
 * As NF-e de ENTRADA do mês (data de entrada no mês) com o XML guardado (`nota_fiscal_xml`, migração 20261229000002), relidas pelo leitor seguro,
 * e o crédito que cada lote apropriou (o direito do adquirente). A nota manual (sem XML) e a importada antes da guarda e ainda sem o arquivo
 * anexado são recusa nomeada: o C170 pede o CST e o CFOP de cada item, que só o XML traz.
 */
async function lerEntradas(tenantId: string, inicio: string, fim: string, itens: ItemDoSped[], impedimentos: Falta[]): Promise<NotaDeEntrada[]> {
    const notas = await lerTudo<Record<string, unknown>>('estoque_nota', (a, b) => db().from('estoque_nota')
        .select('id, origem, chave, numero, serie, emitida_em, data_entrada, valor_total, fornecedor:estoque_fornecedor(cnpj, razao_social)')
        .eq('tenant_id', tenantId).gte('data_entrada', inicio).lte('data_entrada', fim).order('data_entrada').range(a, b))
    if (!notas.length) return []
    const ids = notas.map((n) => String(n.id))
    const xmls = new Map<string, string>()
    const lotes = new Map<string, Map<number, { item: string; icms: number; ipi: number }>>()
    for (let i = 0; i < ids.length; i += 100) {
        const parte = ids.slice(i, i + 100)
        for (const x of conferir('nota_fiscal_xml', await db().from('nota_fiscal_xml').select('estoque_nota_id, conteudo').eq('tenant_id', tenantId).in('estoque_nota_id', parte)) as Array<{ estoque_nota_id: string; conteudo: string }>) xmls.set(x.estoque_nota_id, x.conteudo)
        const l = await lerTudo<Record<string, unknown>>('estoque_lote', (a, b) => db().from('estoque_lote').select('nota_id, nota_item, item_id, credito_icms, credito_ipi').eq('tenant_id', tenantId).in('nota_id', parte).range(a, b))
        for (const x of l) {
            const m = lotes.get(String(x.nota_id)) ?? new Map()
            m.set(num(x.nota_item), { item: String(x.item_id), icms: num(x.credito_icms), ipi: num(x.credito_ipi) })
            lotes.set(String(x.nota_id), m)
        }
    }
    const itemDe = new Map(itens.map((i) => [i.codigo, i]))
    const saida: NotaDeEntrada[] = []
    for (const n of notas) {
        const f = n.fornecedor as { cnpj: string; razao_social: string } | null
        const rotulo = `NF ${n.numero}-${n.serie} de ${f?.razao_social ?? 'fornecedor'}`
        const xml = xmls.get(String(n.id))
        if (n.origem === 'MANUAL') { impedimentos.push({ registro: 'C170', campo: 'CST_ICMS', oQue: `a ${rotulo} foi lançada à mão, sem XML: o C170 pede o CST e o CFOP de cada item, que só o XML traz`, onde: 'Produção › Movimentações › Notas (troque pela importação do XML)' }); continue }
        if (!xml) { impedimentos.push({ registro: 'C100', campo: 'CHV_NFE', oQue: `a ${rotulo} (chave ${n.chave}) foi importada antes da guarda do XML e o arquivo não está anexado`, onde: 'Produção › Movimentações › Notas e contas a pagar › Anexar XML' }); continue }
        const lida = lerNfe(xml)
        const comp = lerComplementoDaNfe(xml)
        if (!('nota' in lida) || !comp) { impedimentos.push({ registro: 'C100', campo: 'CHV_NFE', oQue: `o XML guardado da ${rotulo} não foi lido${'motivo' in lida ? `: ${lida.motivo}` : ''}`, onde: 'Produção › Movimentações › Notas e contas a pagar' }); continue }
        const nota = lida.nota
        const pg = nota.pagamento
        const indPgto: '0' | '1' | '2' = (pg.duplicatas?.length || pg.formas?.some((x) => x.indicador === '1')) ? '1' : pg.formas?.length && pg.formas.every((x) => x.indicador === '0') ? '0' : '2'
        const doLote = lotes.get(String(n.id)) ?? new Map()
        saida.push({
            rotulo, chave: String(n.chave), numero: String(n.numero), serie: String(n.serie), emitidaEm: String(n.emitida_em), dataEntrada: String(n.data_entrada),
            valorTotal: nota.valorTotal, indPgto, modFrete: comp.modFrete,
            participante: { cnpj: nota.emitente.cnpj, nome: nota.emitente.nome, ...comp.emitente },
            itens: nota.itens.map((it) => {
                const l = doLote.get(it.numero)
                const doItem = l ? itemDe.get(l.item) : undefined
                return {
                    numero: it.numero, codigoItem: l?.item ?? null, tipoDoItem: doItem?.tipo ?? null, unidadeDoItem: doItem?.unidade ?? null, descricao: it.descricao,
                    quantidade: it.quantidade, unidade: it.unidade, valorProduto: it.valorProduto, desconto: it.desconto, frete: it.frete, seguro: it.seguro, outras: it.outras,
                    cfop: it.cfop, origem: comp.origemDoItem[it.numero] ?? null, cst: it.tributos.icmsCst, csosn: it.tributos.icmsCsosn, bcIcms: it.tributos.icmsBase,
                    aliqIcms: it.tributos.icmsAliquota, vIcms: it.tributos.icmsValor,
                    vSt: it.tributos.icmsStValor === null && it.tributos.fcpStValor === null ? null : (it.tributos.icmsStValor ?? 0) + (it.tributos.fcpStValor ?? 0),
                    cstIpi: it.tributos.ipiCst, vIpi: it.tributos.ipiValor, creditoIcms: l?.icms ?? 0, creditoIpi: l?.ipi ?? 0,
                }
            }),
        })
    }
    return saida
}

// ── a geração e o histórico ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ArquivoPronto = { ok: true; nome: string; bytes: Buffer; sha256: string; linhas: number; contagem: Record<string, number>; avisos: string[] }
export type GeracaoRecusada = { ok: false; faltas: Falta[]; avisos: string[]; errosDoValidador?: ErroDoArquivo[] }

export async function gerarArquivo(tenantId: string, userId: string, competencia: string, finalidade: '0' | '1'): Promise<ArquivoPronto | GeracaoRecusada> {
    const dados = await coletarDados(tenantId, competencia, finalidade)
    const r = gerarEfd(dados)
    if ('faltas' in r) return { ok: false, faltas: r.faltas, avisos: r.avisos }
    const v = validarEfd((r as ArquivoEfd).texto)
    if (!v.ok) return { ok: false, faltas: [], avisos: r.avisos, errosDoValidador: v.erros }
    const bytes = Buffer.from(r.texto, 'latin1')
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    conferir('sped_geracao', await db().from('sped_geracao').insert({
        tenant_id: tenantId, competencia: `${competencia}-01`, cod_ver: r.codVer, sha256, linhas: r.linhas.length, bytes: bytes.length, contagem: r.contagem, gerado_por: userId,
    }))
    const cnpj = digitos(dados.empresa.cnpj)
    return { ok: true, nome: `EFD-ICMS-IPI_${cnpj}_${competencia.replace('-', '')}.txt`, bytes, sha256, linhas: r.linhas.length, contagem: r.contagem, avisos: [...r.avisos, ...v.avisos] }
}

export type GeracaoListada = { id: string; competencia: string; geradoEm: string; geradoPor: string | null; sha256: string; linhas: number; codVer: string }

export async function lerHistorico(tenantId: string): Promise<GeracaoListada[]> {
    const g = conferir('sped_geracao', await db().from('sped_geracao').select('id, competencia, gerado_em, gerado_por, sha256, linhas, cod_ver').eq('tenant_id', tenantId).order('gerado_em', { ascending: false }).limit(50)) as Array<Record<string, unknown>>
    const ids = [...new Set(g.map((x) => x.gerado_por).filter((x): x is string => typeof x === 'string'))]
    const nomes = new Map<string, string>()
    if (ids.length) for (const u of conferir('users', await db().from('users').select('id, name').eq('tenant_id', tenantId).in('id', ids)) as Array<{ id: string; name: string }>) nomes.set(u.id, u.name)
    return g.map((x) => ({ id: String(x.id), competencia: String(x.competencia).slice(0, 7), geradoEm: String(x.gerado_em), geradoPor: nomes.get(String(x.gerado_por)) ?? null, sha256: String(x.sha256), linhas: num(x.linhas), codVer: String(x.cod_ver) }))
}

/** As pendências do mês: o gerador rodado sem gravar nada (o que falta e onde preencher), e os itens do estoque sem tipo ou sem NCM. */
export async function lerPendencias(tenantId: string, competencia: string): Promise<{ faltas: Falta[]; avisos: string[]; itens: Array<ItemDoSped & { id: string }> }> {
    const dados = await coletarDados(tenantId, competencia, '0')
    const r = gerarEfd(dados)
    const itens = dados.itens.filter((i) => i.onde === ONDE_ITEM).map((i) => ({ ...i, id: i.codigo }))
    return { faltas: 'faltas' in r ? r.faltas : [], avisos: r.avisos, itens }
}

export { ehCompetencia }
