/**
 * SEPARAR UM ITEM NUM ORÇAMENTO PRÓPRIO (dono do produto, 02/12/2026, pedido 0106): "o orçamento sai por APROVEITAMENTO. Item diferente no meio do pedido
 * (ripado, porta marrom numa obra branca) é separado num orçamento só dele, marcado por barra inteira; o resto segue por aproveitamento."
 *
 * A separação é UMA transação no banco (`orcamentista_separar_item`, migração 20261202000170): o orçamento novo (manual — um só orçamento do agente por
 * levantamento e família —, mesmo nome, família, condições comerciais e fiscais, já marcado BARRA INTEIRA por quem separou) e o item copiado com as
 * escolhas; no original o item fica REMOVIDO, com a referência para o novo. Nada é apagado. Depois, os DOIS recalculam: o original no modo que ele tem,
 * o novo por barra inteira. A recusa de um cálculo (falta de tempo, de valor do minuto) não desfaz a separação: ela é dita.
 *
 * Só servidor (`service_role`).
 */
import { supabaseAdmin } from '@/supabase/admin'
import { calcularOrcamento, ErroDoCalculo } from './orcamento-calculado'
import { ErroDeValidacao, ErroNaoEncontrado, ErroSemMigracao, tabelaAusente } from './orcamentos-ia'
import { numeroExibidoDoOrcamento } from './numero-do-orcamento-servidor'
import { escolherItemParaSeparar, type ItemSeparavel, type PedidoDeSeparacao } from './separacao-na-conversa'
import { lerOrcamento } from './orcamentos-ia'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a função é posterior a `database.types.ts`
const db = () => supabaseAdmin as any

export const FUNCAO_DA_SEPARACAO = 'orcamentista_separar_item'
export const FRASE_SEM_MIGRACAO_DA_SEPARACAO = 'Separar item ainda não está disponível: a estrutura do banco (migração 20261202000170) não foi aplicada.'

export type CalculoDepoisDaSeparacao = { ok: true; parcial: boolean; faltas: number } | { ok: false; recusas: string[] }
export type ResultadoDaSeparacao = {
    novo: { id: string; numero_exibido: string }
    calculos: { original: CalculoDepoisDaSeparacao; novo: CalculoDepoisDaSeparacao }
}

/** A recusa da função, na língua do vendedor (a função recusa com a frase `separar: …`). */
export function fraseDaRecusaDaSeparacao(mensagem: string): string {
    const m = /separar:\s*(.+)$/i.exec(mensagem)
    const s = (m ? m[1] : mensagem).trim()
    return `O item não foi separado: ${s.replace(/orcamento/g, 'orçamento')}.`
}

async function recalcular(tenantId: string, id: string, escolha: Parameters<typeof calcularOrcamento>[4]): Promise<CalculoDepoisDaSeparacao> {
    try {
        const c = await calcularOrcamento(tenantId, id, new Date(), undefined, escolha)
        return { ok: true, parcial: c.parcial, faltas: c.faltas.length }
    } catch (e) {
        if (e instanceof ErroDoCalculo) return { ok: false, recusas: e.recusas }
        throw e
    }
}

export async function separarItem(tenantId: string, por: string, orcamentoId: string, itemId: string): Promise<ResultadoDaSeparacao> {
    const { data, error } = await db().rpc(FUNCAO_DA_SEPARACAO, { p_tenant: tenantId, p_orcamento: orcamentoId, p_item: itemId, p_por: por })
    if (error) {
        if (error.code === 'PGRST202' || error.code === '42883' || tabelaAusente(error)) throw new ErroSemMigracao()
        if (error.code === 'P0002') throw new ErroNaoEncontrado()
        if (error.code === 'P0001') throw new ErroDeValidacao([fraseDaRecusaDaSeparacao(String(error.message ?? ''))])
        throw new Error(`${FUNCAO_DA_SEPARACAO}: ${error.code ?? ''} ${error.message ?? ''}`.trim())
    }
    const novoId = String(data)
    // os dois recalculam: o original no modo dele (sem escolha = o modo gravado), o novo por barra inteira (já marcado; a escolha repete quem separou)
    const original = await recalcular(tenantId, orcamentoId, null)
    const novo = await recalcular(tenantId, novoId, { modo: 'pedido_total', por })
    const numero = await numeroExibidoDoOrcamento(tenantId, novoId).catch(() => '?')
    return { novo: { id: novoId, numero_exibido: numero }, calculos: { original, novo } }
}

/** A frase do resultado, para o vendedor e para a tela. */
export function fraseDaSeparacao(r: ResultadoDaSeparacao, item: { ordem: number; tipologia: string | null }, numeroDoOriginal: string): string {
    const dito = (c: CalculoDepoisDaSeparacao, n: string) =>
        (c.ok ? `o orçamento ${n} foi recalculado${c.parcial ? ` (parcial: ${c.faltas} ${c.faltas === 1 ? 'falta' : 'faltas'})` : ''}` : `o orçamento ${n} não foi recalculado: ${(c as { recusas: string[] }).recusas.join('; ')}`)
    return `O item ${item.ordem}${item.tipologia ? ` (${item.tipologia})` : ''} saiu do orçamento ${numeroDoOriginal} e virou o orçamento ${r.novo.numero_exibido}, calculado PELA BARRA INTEIRA. `
        + `${dito(r.calculos.original, numeroDoOriginal)}; ${dito(r.calculos.novo, r.novo.numero_exibido)}.`
}

/**
 * A SEPARAÇÃO PEDIDA NA CONVERSA (0106): o levantamento dito (ou o mais recente de quem fala; o não admin só alcança os dele), os orçamentos dele, o item
 * escolhido (`escolherItemParaSeparar`) e a separação. Devolve a frase para o vendedor, o desfecho e o rastro. Nunca separa o que não foi apontado.
 */
export async function separarPelaConversa(tenantId: string, remetenteId: string, admin: boolean, p: PedidoDeSeparacao): Promise<{ frase: string; desfecho: 'separou' | 'perguntou' | 'referencia-inexistente'; rastro: string }> {
    let q = db().from('orcamentista_levantamento').select('id, numero, nome').eq('tenant_id', tenantId)
    if (!admin) q = q.eq('remetente_id', remetenteId)
    if (p.levantamento !== null) q = q.eq('numero', p.levantamento)
    const lv = await q.order('criado_em', { ascending: false }).limit(1)
    if (lv.error) throw new Error(`separar: ${lv.error.message}`)
    const lev = ((lv.data ?? []) as Array<{ id: string; numero: number; nome: string }>)[0]
    if (!lev) return { frase: p.levantamento !== null ? `Não achei o levantamento ${p.levantamento} para separar o item.` : 'Não achei um levantamento seu para separar o item: diga o número dele.', desfecho: 'referencia-inexistente', rastro: `separar=sem_levantamento` }
    const orcs = await db().from('orcamentista_orcamento').select('id').eq('tenant_id', tenantId).eq('levantamento_id', lev.id).is('deleted_at', null)
    if (orcs.error) throw new Error(`separar: ${orcs.error.message}`)
    const lidos = await Promise.all(((orcs.data ?? []) as Array<{ id: string }>).map((o) => lerOrcamento(tenantId, o.id)))
    if (lidos.length === 0) return { frase: `O levantamento ${lev.numero} ainda não tem orçamento: gere o orçamento antes de separar um item.`, desfecho: 'referencia-inexistente', rastro: `separar=sem_orcamento lev=${lev.numero}` }
    const codigos = [...new Set(lidos.flatMap((o) => o.itens.map((i) => i.tipologia)).filter((t): t is string => !!t))]
    const det = codigos.length ? await db().from('orcamentista_motor_tipologia_detalhe').select('tipologia, descricao').in('tipologia', codigos) : { data: [], error: null }
    const descricaoDe = new Map(((det.data ?? []) as Array<{ tipologia: string; descricao: string | null }>).map((d) => [d.tipologia, d.descricao]))
    const itens: ItemSeparavel[] = lidos.flatMap((o) => o.itens.map((i) => ({
        id: i.id, orcamento_id: o.id, orcamento: `orçamento ${o.numero_exibido}`, ordem: i.ordem, tipologia: i.tipologia, descricao: i.tipologia ? descricaoDe.get(i.tipologia) ?? null : null, cor_perfil: i.cor_perfil,
    })))
    const escolha = escolherItemParaSeparar(itens, p)
    if ('pergunta' in escolha) return { frase: escolha.pergunta, desfecho: 'perguntou', rastro: `separar=perguntou lev=${lev.numero} itens=${itens.length}` }
    const orc = lidos.find((o) => o.id === escolha.item.orcamento_id)!
    try {
        const r = await separarItem(tenantId, remetenteId, orc.id, escolha.item.id)
        return { frase: fraseDaSeparacao(r, escolha.item, orc.numero_exibido), desfecho: 'separou', rastro: `separar=ok lev=${lev.numero} item=${escolha.item.ordem} novo=${r.novo.numero_exibido}` }
    } catch (e) {
        if (e instanceof ErroDeValidacao) return { frase: e.erros.join(' '), desfecho: 'perguntou', rastro: `separar=recusou lev=${lev.numero}` }
        if (e instanceof ErroSemMigracao) return { frase: FRASE_SEM_MIGRACAO_DA_SEPARACAO, desfecho: 'perguntou', rastro: 'separar=sem_migracao' }
        throw e
    }
}
