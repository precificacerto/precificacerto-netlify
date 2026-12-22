/**
 * A ABA ATUALIZAÇÕES (dono do produto, 22/12/2026): "lá dentro da conectividade, vai ter uma aba, depois de agentes e setores [...] Atualizações.
 * E ali vai ser uma caixinha onde todas as questões do agente deverão estar ali. Todas as dúvidas, todos os materiais que não tiver preço ou
 * qualquer dúvida deverão estar ali [...] fazendo com que o agente não envie na conversa o que está faltando".
 *
 * O que entra hoje: a FALTA DE PREÇO (`orcamentista_orcamento_falta`) e o VALOR APROXIMADO (`orcamentista_orcamento_valor_aproximado`) do CÁLCULO
 * VIGENTE de cada item — o `calculo_id` gravado no item, a mesma regra do arquivo do orçamento. A falta de um cálculo já refeito não entra.
 */

export type TipoDaAtualizacao = 'falta' | 'aproximado'
export type Atualizacao = {
    orcamentoId: string
    /** O número exibido ("43-ALU"); sem ele, o nome do orçamento — nunca o número interno (pedido 0058). */
    orcamento: string
    cliente: string
    quando: string
    tipo: TipoDaAtualizacao
    codigo: string
    frase: string
    /** Os itens do orçamento (a ordem) em que o código aparece. */
    itens: number[]
}
type Orcamento = { id: string; nome: string | null; atualizado_em: string | null }
type Item = { id: string; orcamento_id: string; ordem: number; calculo_id: string | null }
type Linha = { orcamento_item_id: string; calculo_id: string; codigo_do_motor: string; frase: string }

/** Junta, por orçamento e código, o que está no cálculo vigente; o orçamento atualizado por último primeiro. */
export function montarAtualizacoes(orcs: readonly Orcamento[], itens: readonly Item[], faltas: readonly Linha[], aproximados: readonly Linha[],
    exibidos: ReadonlyMap<string, string>): Atualizacao[] {
    const doItem = new Map(itens.filter((i) => i.calculo_id).map((i) => [i.id, i]))
    const doOrc = new Map(orcs.map((o) => [o.id, o]))
    const porChave = new Map<string, Atualizacao>()
    const juntar = (tipo: TipoDaAtualizacao, linhas: readonly Linha[]) => {
        for (const l of linhas) {
            const it = doItem.get(l.orcamento_item_id)
            if (!it || it.calculo_id !== l.calculo_id) continue
            const o = doOrc.get(it.orcamento_id)
            if (!o) continue
            const chave = `${o.id}|${tipo}|${l.codigo_do_motor}`
            const x = porChave.get(chave) ?? {
                orcamentoId: o.id, orcamento: exibidos.get(o.id) ?? (o.nome ?? ''), cliente: o.nome ?? '', quando: o.atualizado_em ?? '',
                tipo, codigo: l.codigo_do_motor, frase: l.frase, itens: [],
            }
            if (!x.itens.includes(it.ordem)) x.itens.push(it.ordem)
            porChave.set(chave, x)
        }
    }
    juntar('falta', faltas)
    juntar('aproximado', aproximados)
    return [...porChave.values()]
        .map((x) => ({ ...x, itens: [...x.itens].sort((a, b) => a - b) }))
        .sort((a, b) => b.quando.localeCompare(a.quando) || (a.tipo === b.tipo ? a.codigo.localeCompare(b.codigo) : a.tipo === 'falta' ? -1 : 1))
}
