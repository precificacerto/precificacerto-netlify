/**
 * AS SAÍDAS NO ESTOQUE NO SERVIDOR (dono do produto, 31/12/2026: "Saídas no estoque"). A regra é pura (`src/utils/estoque/saida-da-nfe.ts`);
 * aqui se lê e se grava, sempre no tenant do chamador, pelo service_role (a migração 20261231000100 fecha as tabelas a anon/authenticated e a
 * escrita é só pelas funções).
 *
 *  - a SITUAÇÃO de cada item das NF-e de saída do mês: baixado do estoque, não baixa (produto da obra; não controla estoque), estornado ou
 *    PENDENTE com o motivo (sem classificação, sem fator, saldo insuficiente, mês fechado);
 *  - CLASSIFICAR um código (cProd, cru): grava o vínculo (lembrado) e aplica de uma vez os itens pendentes com esse código, na ordem das datas;
 *  - APLICAR os pendentes (depois da importação, ou de novo depois de uma entrada): cada item numa transação (`estoque_registrar_saida`), que
 *    confere o saldo e o mês fechado sob a trava da empresa;
 *  - as PENDÊNCIAS que o SPED do mês e o fechamento recusam;
 *  - o ESTORNO de uma nota (a cancelada): pronto e testado, sem tela.
 * Nada do passado muda sem ação do usuário: a nota importada antes desta etapa fica com os itens pendentes de classificar.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'
import { FalhaNoEstoque, lerItensDoEstoque, movimentosPorItem, type ItemDoEstoque } from '@/lib/estoque/estoque-servidor'
import {
    disponivelAPartirDe, lerSaidaParaOEstoque, planejarItem, traduzirRecusaDaSaida, CLASSES_DA_SAIDA,
    type ClasseDaSaida, type ConversaoDoItem, type NotaDeSaidaParaOEstoque, type VinculoDaSaida,
} from '@/utils/estoque/saida-da-nfe'
import type { MovimentoGravado } from '@/utils/estoque/peps'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export const AVISO_SAIDAS_SEM_ESTRUTURA =
    'As saídas no estoque ainda não estão no banco (migração 20261231000100, aplicada pelo pipeline depois do merge): as NF-e de saída ficam importadas, mas não são classificadas nem baixam o estoque.'
export class SaidasSemEstrutura extends Error { constructor() { super(AVISO_SAIDAS_SEM_ESTRUTURA); this.name = 'SaidasSemEstrutura' } }

type Erro = { code?: string; message?: string } | null
const ausente = (e: Erro) => !!e && (ehEstruturaAusente(e) || e.code === 'PGRST202' || e.code === '42883' || e.code === '42703' || e.code === 'PGRST204')
function conferir<T>(onde: string, r: { data: T; error: Erro }): T {
    if (r.error) {
        if (ausente(r.error)) throw new SaidasSemEstrutura()
        throw new FalhaNoEstoque(onde, r.error.message ?? 'erro')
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
const dataBR = (iso: string) => iso.split('-').reverse().join('/')
const ultimoDia = (competencia: string) => { const [a, m] = competencia.split('-').map(Number); return `${competencia}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}` }

async function cnpjDoTenant(tenantId: string): Promise<string | null> {
    const t = conferir('tenants', await db().from('tenants').select('cnpj_cpf').eq('id', tenantId).maybeSingle()) as { cnpj_cpf: string | null } | null
    const d = (t?.cnpj_cpf ?? '').replace(/\D/g, '')
    return d.length === 14 ? d : null
}

type NotaGuardada = { id: string; lida: NotaDeSaidaParaOEstoque | null; motivo: string | null; numero: string; serie: string; chave: string }

/** As NF-e de saída guardadas (do mês, até uma data de emissão, ou pelos ids), relidas pelo leitor seguro, na ordem da data de saída. */
async function lerNotas(tenantId: string, filtro: { competencia?: string; emitidasAte?: string; ids?: readonly string[] }): Promise<NotaGuardada[]> {
    const linhas = await lerTudo<Record<string, unknown>>('sped_nota_saida', (a, b) => {
        let q = db().from('sped_nota_saida').select('id, numero, serie, chave, conteudo, emitida_em').eq('tenant_id', tenantId)
        if (filtro.competencia) q = q.eq('competencia', `${filtro.competencia}-01`)
        if (filtro.emitidasAte) q = q.lte('emitida_em', filtro.emitidasAte)
        if (filtro.ids) q = q.in('id', [...filtro.ids])
        return q.order('emitida_em').order('numero').range(a, b)
    })
    if (!linhas.length) return []
    const cnpj = await cnpjDoTenant(tenantId)
    const notas = linhas.map((l) => {
        const r = lerSaidaParaOEstoque(String(l.conteudo), cnpj)
        return { id: String(l.id), numero: String(l.numero), serie: String(l.serie), chave: String(l.chave), lida: 'nota' in r ? r.nota : null, motivo: 'nota' in r ? null : r.motivo }
    })
    return notas.sort((x, y) => ((x.lida?.data ?? '') < (y.lida?.data ?? '') ? -1 : (x.lida?.data ?? '') > (y.lida?.data ?? '') ? 1 : 0))
}

async function lerVinculos(tenantId: string, itens: readonly ItemDoEstoque[]): Promise<Map<string, VinculoDaSaida & { descricao: string | null }>> {
    const l = await lerTudo<Record<string, unknown>>('estoque_saida_vinculo', (a, b) => db().from('estoque_saida_vinculo').select('codigo, classe, item_id, descricao').eq('tenant_id', tenantId).range(a, b))
    const itemDe = new Map(itens.map((i) => [i.id, i]))
    return new Map(l.map((v) => {
        const it = v.item_id ? itemDe.get(String(v.item_id)) : undefined
        return [String(v.codigo), { codigo: String(v.codigo), classe: v.classe as ClasseDaSaida, itemId: (v.item_id as string | null) ?? null,
            item: it ? { descricao: it.descricao, unidadeEstoque: it.unidadeEstoque } : null, descricao: (v.descricao as string | null) ?? null }]
    }))
}

/** As conversões (o 0220) de cada item: as ligações do fornecedor, com a unidade comercial e o fator. */
async function lerConversoes(tenantId: string): Promise<Map<string, ConversaoDoItem[]>> {
    const l = await lerTudo<Record<string, unknown>>('estoque_item_fornecedor', (a, b) => db().from('estoque_item_fornecedor').select('item_id, unidade_comercial, fator_conversao').eq('tenant_id', tenantId).range(a, b))
    const m = new Map<string, ConversaoDoItem[]>()
    for (const x of l) m.set(String(x.item_id), [...(m.get(String(x.item_id)) ?? []), { unidade: String(x.unidade_comercial), fator: num(x.fator_conversao) }])
    return m
}

type Aplicada = { id: string; classe: ClasseDaSaida; itemId: string | null; quantidade: number | null; estornada: boolean }
async function lerAplicadas(tenantId: string, notaIds: readonly string[]): Promise<Map<string, Aplicada>> {
    const m = new Map<string, Aplicada>()
    for (let i = 0; i < notaIds.length; i += 200) {
        const l = conferir('estoque_saida', await db().from('estoque_saida').select('id, nota_saida_id, n_item, classe, item_id, quantidade').eq('tenant_id', tenantId).in('nota_saida_id', notaIds.slice(i, i + 200))) as Array<Record<string, unknown>>
        const ids = l.map((x) => String(x.id))
        const est = ids.length ? (conferir('estoque_saida_estorno', await db().from('estoque_saida_estorno').select('saida_id').eq('tenant_id', tenantId).in('saida_id', ids)) as Array<{ saida_id: string }>) : []
        const estornadas = new Set(est.map((x) => x.saida_id))
        for (const x of l) m.set(`${x.nota_saida_id}|${x.n_item}`, { id: String(x.id), classe: x.classe as ClasseDaSaida, itemId: (x.item_id as string | null) ?? null, quantidade: x.quantidade === null ? null : num(x.quantidade), estornada: estornadas.has(String(x.id)) })
    }
    return m
}

/** O último mês fechado (ativo) da empresa: o fim dele, ou nulo. */
async function fimDoUltimoFechado(tenantId: string): Promise<string | null> {
    const f = conferir('estoque_fechamento', await db().from('estoque_fechamento').select('competencia').eq('tenant_id', tenantId).is('reaberto_em', null).order('competencia', { ascending: false }).limit(1)) as Array<{ competencia: string }>
    return f.length ? ultimoDia(String(f[0].competencia).slice(0, 7)) : null
}

export type SituacaoDoItem = 'BAIXADO' | 'NAO_BAIXA' | 'ESTORNADO' | 'PENDENTE'
export type ItemDaSaidaNaTela = {
    notaId: string; nota: { numero: string; serie: string; chave: string; data: string | null }
    nItem: number; codigo: string; descricao: string; quantidade: number; unidade: string
    situacao: SituacaoDoItem; classe: ClasseDaSaida | null; item: { id: string; descricao: string; unidade: string } | null
    quantidadeNoEstoque: number | null; motivo: string | null
}
export type SaidasNoEstoque = { estrutura: true; itens: ItemDaSaidaNaTela[]; estoque: ItemDoEstoque[] } | { estrutura: false; aviso: string }

/**
 * A situação de cada item das NF-e de saída do mês. O motivo do pendente é a prévia (o banco decide de novo ao aplicar): sem classificação, sem
 * fator, mês fechado, ou o saldo que falta.
 */
export async function situacaoDasSaidas(tenantId: string, competencia: string): Promise<SaidasNoEstoque> {
    try {
        const notas = await lerNotas(tenantId, { competencia })
        const estoque = await lerItensDoEstoque(tenantId)
        if (!notas.length) return { estrutura: true, itens: [], estoque }
        const [vinculos, conversoes, aplicadas, fechadoAte] = await Promise.all([lerVinculos(tenantId, estoque), lerConversoes(tenantId), lerAplicadas(tenantId, notas.map((n) => n.id)), fimDoUltimoFechado(tenantId)])
        const itemDe = new Map(estoque.map((i) => [i.id, i]))
        let movs: Map<string, MovimentoGravado[]> | null = null
        const itens: ItemDaSaidaNaTela[] = []
        for (const n of notas) {
            const cab = { numero: n.numero, serie: n.serie, chave: n.chave, data: n.lida?.data ?? null }
            if (!n.lida) { itens.push({ notaId: n.id, nota: cab, nItem: 0, codigo: '—', descricao: '—', quantidade: 0, unidade: '', situacao: 'PENDENTE', classe: null, item: null, quantidadeNoEstoque: null, motivo: `o XML guardado não é lido: ${n.motivo}` }); continue }
            for (const it of n.lida.itens) {
                const base = { notaId: n.id, nota: cab, nItem: it.numero, codigo: it.codigo, descricao: it.descricao, quantidade: it.quantidade, unidade: it.unidade }
                const a = aplicadas.get(`${n.id}|${it.numero}`)
                if (a) {
                    const i = a.itemId ? itemDe.get(a.itemId) : undefined
                    itens.push({ ...base, situacao: a.estornada ? 'ESTORNADO' : a.classe === 'ESTOQUE' ? 'BAIXADO' : 'NAO_BAIXA', classe: a.classe,
                        item: i ? { id: i.id, descricao: i.descricao, unidade: i.unidadeEstoque } : null, quantidadeNoEstoque: a.quantidade, motivo: null })
                    continue
                }
                const v = vinculos.get(it.codigo)
                const plano = planejarItem(n.lida, it, v, v?.itemId ? conversoes.get(v.itemId) ?? [] : [])
                const i = v?.itemId ? itemDe.get(v.itemId) : undefined
                const comum = { ...base, situacao: 'PENDENTE' as const, classe: v?.classe ?? null, item: i ? { id: i.id, descricao: i.descricao, unidade: i.unidadeEstoque } : null }
                if ('detalhe' in plano) { itens.push({ ...comum, quantidadeNoEstoque: null, motivo: plano.detalhe }); continue }
                let motivo = `classificado como "${CLASSES_DA_SAIDA[plano.classe].rotulo}", ainda não aplicado`
                if (plano.classe === 'ESTOQUE' && fechadoAte && n.lida.data <= fechadoAte) {
                    motivo = `Mês fechado: a saída de ${dataBR(n.lida.data)} cai no estoque fechado até ${dataBR(fechadoAte)}. Reabra o mês (administrador, com o motivo) para baixar.`
                } else if (plano.classe === 'ESTOQUE' && v?.itemId) {
                    movs = movs ?? (await movimentosPorItem(tenantId, '9999-12-31'))
                    const disp = disponivelAPartirDe(movs.get(v.itemId) ?? [], n.lida.data)
                    const q = plano.quantidadeNoEstoque as number
                    if (disp < q) motivo = `Saldo insuficiente: o item "${i?.descricao ?? v.itemId}" tem ${Math.max(disp, 0).toLocaleString('pt-BR')} ${i?.unidadeEstoque ?? ''} disponível(is) a partir de ${dataBR(n.lida.data)} e a NF-e pede ${q.toLocaleString('pt-BR')}; faltam ${(Math.round((q - Math.max(disp, 0)) * 1e6) / 1e6).toLocaleString('pt-BR')} ${i?.unidadeEstoque ?? ''}.`
                }
                itens.push({ ...comum, quantidadeNoEstoque: plano.quantidadeNoEstoque, motivo })
            }
        }
        return { estrutura: true, itens, estoque }
    } catch (e) {
        if (e instanceof SaidasSemEstrutura) return { estrutura: false, aviso: AVISO_SAIDAS_SEM_ESTRUTURA }
        throw e
    }
}

export type ResultadoDaAplicacao = { nota: string; nItem: number; codigo: string; status: 'BAIXADO' | 'NAO_BAIXA' | 'PENDENTE'; motivo: string | null }

/**
 * Aplica os itens ainda não aplicados das notas escolhidas (todas as do mês, as de uma importação, ou as que têm um código), na ordem das datas
 * de saída: cada um pela classificação gravada, numa transação. O que não entra fica pendente com o motivo.
 */
export async function aplicarPendentes(tenantId: string, userId: string, filtro: { competencia?: string; notaIds?: readonly string[]; codigo?: string }): Promise<ResultadoDaAplicacao[]> {
    const notas = await lerNotas(tenantId, { competencia: filtro.competencia, ids: filtro.notaIds })
    if (!notas.length) return []
    const estoque = await lerItensDoEstoque(tenantId)
    const [vinculos, conversoes, aplicadas] = await Promise.all([lerVinculos(tenantId, estoque), lerConversoes(tenantId), lerAplicadas(tenantId, notas.map((n) => n.id))])
    const saida: ResultadoDaAplicacao[] = []
    for (const n of notas) {
        if (!n.lida) continue
        const rotulo = `${n.numero}-${n.serie}`
        for (const it of n.lida.itens) {
            if (aplicadas.has(`${n.id}|${it.numero}`)) continue
            if (filtro.codigo !== undefined && it.codigo !== filtro.codigo) continue
            const v = vinculos.get(it.codigo)
            const plano = planejarItem(n.lida, it, v, v?.itemId ? conversoes.get(v.itemId) ?? [] : [])
            if ('detalhe' in plano) { saida.push({ nota: rotulo, nItem: it.numero, codigo: it.codigo, status: 'PENDENTE', motivo: plano.detalhe }); continue }
            const r = await db().rpc('estoque_registrar_saida', { p_tenant: tenantId, p_por: userId, p_nota: n.id, p_item: plano.corpo })
            if (r.error) {
                if (ausente(r.error)) throw new SaidasSemEstrutura()
                if (['22023', '42501'].includes(r.error.code)) { saida.push({ nota: rotulo, nItem: it.numero, codigo: it.codigo, status: 'PENDENTE', motivo: traduzirRecusaDaSaida(String(r.error.message)) }); continue }
                if (r.error.code === '23505') continue // aplicado por outra aba no meio: já está lá
                throw new FalhaNoEstoque('estoque_registrar_saida', r.error.message)
            }
            saida.push({ nota: rotulo, nItem: it.numero, codigo: it.codigo, status: plano.classe === 'ESTOQUE' ? 'BAIXADO' : 'NAO_BAIXA', motivo: null })
        }
    }
    return saida
}

/** Grava (ou corrige) a classificação de um código e aplica, de uma vez, os itens pendentes com ele (de todas as notas, na ordem das datas). */
export async function classificarCodigo(tenantId: string, userId: string, c: { codigo: string; classe: ClasseDaSaida; itemId: string | null; descricao: string | null }): Promise<{ resultado: ResultadoDaAplicacao[] } | { recusa: string }> {
    if (c.itemId) {
        const it = conferir('estoque_item', await db().from('estoque_item').select('id').eq('tenant_id', tenantId).eq('id', c.itemId).maybeSingle())
        if (!it) return { recusa: 'O item não é desta empresa.' }
    }
    const r = await db().rpc('estoque_classificar_saida', { p_tenant: tenantId, p_por: userId, p_codigo: c.codigo, p_classe: c.classe, p_item: c.itemId, p_descricao: c.descricao })
    if (r.error) {
        if (ausente(r.error)) throw new SaidasSemEstrutura()
        if (r.error.code === '23503') return { recusa: 'O item não é desta empresa.' }
        if (r.error.code === '22023') return { recusa: 'A classe "Mercadoria do estoque" pede o item do estoque; as outras não recebem item.' }
        throw new FalhaNoEstoque('estoque_classificar_saida', r.error.message)
    }
    return { resultado: await aplicarPendentes(tenantId, userId, { codigo: c.codigo }) }
}

export type PendenciaDeSaida = { nota: string; chave: string; nItem: number; codigo: string; descricao: string; motivo: string }

/**
 * Os itens de NF-e de saída ainda não aplicados (o SPED do mês e o fechamento recusam até resolver): das notas do mês (`competencia`), ou das
 * emitidas até o fim de um mês com a data de saída até ele (`ate`, o fechamento). Sem notas, nada (mesmo sem a migração).
 */
export async function pendenciasDeSaida(tenantId: string, filtro: { competencia: string } | { ate: string }): Promise<PendenciaDeSaida[]> {
    const notas = await lerNotas(tenantId, 'competencia' in filtro ? { competencia: filtro.competencia } : { emitidasAte: filtro.ate })
    if (!notas.length) return []
    const aplicadas = await lerAplicadas(tenantId, notas.map((n) => n.id))
    const saida: PendenciaDeSaida[] = []
    for (const n of notas) {
        const rotulo = `${n.numero}-${n.serie}`
        if (!n.lida) { saida.push({ nota: rotulo, chave: n.chave, nItem: 0, codigo: '—', descricao: '—', motivo: `o XML guardado não é lido: ${n.motivo}` }); continue }
        if ('ate' in filtro && n.lida.data > filtro.ate) continue
        for (const it of n.lida.itens) {
            if (!aplicadas.has(`${n.id}|${it.numero}`)) saida.push({ nota: rotulo, chave: n.chave, nItem: it.numero, codigo: it.codigo, descricao: it.descricao, motivo: 'não classificado ou não aplicado ao estoque' })
        }
    }
    return saida
}

/**
 * O ESTORNO de uma NF-e de saída (a nota cancelada depois de importada): devolve aos mesmos lotes cada item baixado dela, na data informada,
 * com o motivo. Sem tela nesta etapa (o COD_SIT 02 do C100 ainda não existe); pronto e testado. Os itens que não baixaram não têm o que estornar.
 */
export async function estornarNotaDeSaida(tenantId: string, userId: string, notaId: string, data: string, motivo: string): Promise<{ estornados: number } | { recusa: string }> {
    const l = conferir('estoque_saida', await db().from('estoque_saida').select('id').eq('tenant_id', tenantId).eq('nota_saida_id', notaId).eq('classe', 'ESTOQUE')) as Array<{ id: string }>
    if (!l.length) return { recusa: 'Nenhum item desta NF-e de saída baixou o estoque: nada a estornar.' }
    const ja = conferir('estoque_saida_estorno', await db().from('estoque_saida_estorno').select('saida_id').eq('tenant_id', tenantId).in('saida_id', l.map((x) => x.id))) as Array<{ saida_id: string }>
    const feitos = new Set(ja.map((x) => x.saida_id))
    let n = 0
    for (const s of l) {
        if (feitos.has(s.id)) continue
        const r = await db().rpc('estoque_estornar_saida', { p_tenant: tenantId, p_por: userId, p_saida: s.id, p_data: data, p_motivo: motivo })
        if (r.error) {
            if (ausente(r.error)) throw new SaidasSemEstrutura()
            if (['22023', '42501'].includes(r.error.code)) return { recusa: traduzirRecusaDaSaida(String(r.error.message)) }
            if (r.error.code === '23505') continue
            throw new FalhaNoEstoque('estoque_estornar_saida', r.error.message)
        }
        n++
    }
    return { estornados: n }
}

/**
 * Depois da importação das NF-e de saída: aplica os itens das notas que acabaram de entrar (pelas chaves IMPORTADAS), com o que já está
 * classificado. Sem a migração, as notas ficam importadas e o aviso diz por que não baixaram.
 */
export async function aplicarSaidasImportadas(tenantId: string, userId: string, chaves: readonly string[]): Promise<{ resultado: ResultadoDaAplicacao[] } | { aviso: string }> {
    if (!chaves.length) return { resultado: [] }
    try {
        const ids = (conferir('sped_nota_saida', await db().from('sped_nota_saida').select('id').eq('tenant_id', tenantId).in('chave', [...chaves])) as Array<{ id: string }>).map((x) => x.id)
        return { resultado: ids.length ? await aplicarPendentes(tenantId, userId, { notaIds: ids }) : [] }
    } catch (e) {
        if (e instanceof SaidasSemEstrutura) return { aviso: AVISO_SAIDAS_SEM_ESTRUTURA }
        throw e
    }
}
