/**
 * A BAIXA DA PRODUÇÃO (dono do produto, 28/12/2026): ao finalizar a obra, os materiais do CÁLCULO VIGENTE de cada precificação I.A. da venda saem
 * do estoque. Puro: recebe os materiais, o plano de barras e as ligações, e devolve o que baixar de cada item e o que fica PENDENTE.
 *
 *  - PERFIL baixa em BARRAS INTEIRAS, pelo plano de barras do pedido (é o que sai da prateleira; `barras-do-pedido.ts`, o mesmo do relatório):
 *    item em barras (BR) baixa as barras; item em metros (M) baixa barras × comprimento da barra. Perfil sem plano é pendência nomeada.
 *  - Os demais baixam o CONSUMO gravado, na unidade dele: metros (insumo por comprimento) só em item de metros; m² (vidro) só em item de M2;
 *    unidades só em item cuja unidade de estoque é a unidade de compra do material (UN, PC, PAR — a caixa não conta). Unidade que não fecha é
 *    pendência nomeada, nunca uma conversão adivinhada.
 *  - A LIGAÇÃO é pelo código da tabela de preço que o cálculo fotografou (`codigo_na_tabela`, o "Cód. fornecedor" dos Componentes): ele é o da
 *    peça física (a cor faz parte dele no perfil); o código do motor (`SF92/WOLFF`) junta as cores e não identifica o que está na prateleira. O
 *    código é comparado CRU (`codigo-do-motor-nao-se-normaliza.md`). Material sem código da tabela (o cálculo não achou preço) é pendência.
 *  - MATERIAL SEM ITEM LIGADO vira PENDÊNCIA (a obra finaliza assim mesmo): a confirmação lista "N materiais sem cadastro: códigos…", e a
 *    pendência é ligada depois, em Movimentações — sem chute.
 */

export type MaterialDaObra = {
    /** O código da tabela de preço (o que o cálculo fotografou); nulo quando o cálculo não achou preço. */
    codigoTabela: string | null
    /** O código como o motor pediu (para nomear a pendência quando não há o da tabela). */
    codigoMotor: string
    descricao: string | null
    caminho: string
    /** 'm', 'un' ou 'm²' (`unidadeDoConsumo`). */
    unidade: 'm' | 'un' | 'm²'
    /** A unidade de compra gravada no material (UN, PC, PAR, MT, BR, M2). */
    unidadeCompra: string | null
    quantidade: number
}
export type PlanoDoCodigo = { codigo: string; barras: number; barraMm: number }
export type PerfilSemPlano = { codigo: string; motivo: string }
export type ItemLigado = { itemId: string; unidadeEstoque: string }

export type MotivoDaPendencia = 'SEM_ITEM' | 'SEM_CODIGO' | 'UNIDADE' | 'SEM_PLANO'
export type PendenciaDaBaixa = { codigo: string; descricao: string | null; unidade: string; quantidade: number; motivo: MotivoDaPendencia; detalhe: string }
export type BaixaDoItem = { itemId: string; codigo: string; quantidade: number; origem: string }
export type BaixaCalculada = { itens: BaixaDoItem[]; pendencias: PendenciaDaBaixa[] }

const q6 = (v: number) => Math.round(v * 1e6) / 1e6
const up = (v: string | null) => (v ?? '').trim().toUpperCase()

/**
 * A quantidade na unidade de estoque, ou o motivo de não sair. `barras`: o plano do perfil (só no perfil).
 */
export function quantidadeNaUnidade(m: MaterialDaObra, unidadeEstoque: string, plano: PlanoDoCodigo[] | null):
    { ok: true; quantidade: number; origem: string } | { ok: false; detalhe: string } {
    const u = up(unidadeEstoque)
    if (m.caminho === 'perfil') {
        if (!plano || !plano.length) return { ok: false, detalhe: 'sem plano de barras' }
        const barras = plano.reduce((s, p) => s + p.barras, 0)
        if (u === 'BR') return { ok: true, quantidade: barras, origem: `${barras} barra(s) inteira(s) do plano` }
        if (u === 'M') {
            const metros = q6(plano.reduce((s, p) => s + (p.barras * p.barraMm) / 1000, 0))
            return { ok: true, quantidade: metros, origem: `${barras} barra(s) inteira(s) do plano = ${metros} m` }
        }
        return { ok: false, detalhe: `perfil baixa em barras inteiras: a unidade de estoque ${u} não é BR nem M` }
    }
    if (m.unidade === 'm') return u === 'M' ? { ok: true, quantidade: q6(m.quantidade), origem: 'consumo em metros' } : { ok: false, detalhe: `o consumo é em metros e a unidade de estoque é ${u}` }
    if (m.unidade === 'm²') return u === 'M2' ? { ok: true, quantidade: q6(m.quantidade), origem: 'consumo em m²' } : { ok: false, detalhe: `o consumo é em m² e a unidade de estoque é ${u}` }
    const compra = up(m.unidadeCompra)
    if (compra && compra === u) return { ok: true, quantidade: q6(m.quantidade), origem: `consumo em ${compra}` }
    return { ok: false, detalhe: `o consumo é em ${compra || 'unidade não informada'} e a unidade de estoque é ${u}` }
}

/**
 * Monta a baixa. `materiais`: os de TODAS as precificações da venda (o cálculo vigente). `planos`: as barras do plano por código da tabela;
 * `semPlano`: os perfis sem plano, com o motivo. `ligados`: o item de estoque de cada código da tabela.
 */
export function calcularBaixa(materiais: readonly MaterialDaObra[], planos: readonly PlanoDoCodigo[], semPlano: readonly PerfilSemPlano[], ligados: ReadonlyMap<string, ItemLigado>): BaixaCalculada {
    // o mesmo código pode vir de várias precificações: soma por (código, unidade do consumo); o perfil sai do plano (uma vez por código)
    const somados = new Map<string, MaterialDaObra>()
    for (const m of materiais) {
        if (!(m.quantidade > 0)) continue
        const chave = `${m.codigoTabela ?? `\u0000${m.codigoMotor}`}\u0000${m.caminho === 'perfil' ? 'perfil' : m.unidade}`
        const atual = somados.get(chave)
        if (atual) atual.quantidade = q6(atual.quantidade + m.quantidade)
        else somados.set(chave, { ...m })
    }
    const planoDe = new Map<string, PlanoDoCodigo[]>()
    for (const p of planos) planoDe.set(p.codigo, [...(planoDe.get(p.codigo) ?? []), p])
    const motivoSemPlano = new Map(semPlano.map((s) => [s.codigo, s.motivo]))
    const porItem = new Map<string, BaixaDoItem>()
    const pendencias: PendenciaDaBaixa[] = []
    for (const m of [...somados.values()].sort((a, b) => ((a.codigoTabela ?? a.codigoMotor) < (b.codigoTabela ?? b.codigoMotor) ? -1 : 1))) {
        const unidade = m.caminho === 'perfil' ? 'm' : m.unidade
        if (m.codigoTabela === null) {
            pendencias.push({ codigo: m.codigoMotor, descricao: m.descricao, unidade, quantidade: m.quantidade, motivo: 'SEM_CODIGO', detalhe: 'o cálculo não achou o código na tabela de preço' })
            continue
        }
        const ligado = ligados.get(m.codigoTabela)
        if (!ligado) {
            pendencias.push({ codigo: m.codigoTabela, descricao: m.descricao, unidade, quantidade: m.quantidade, motivo: 'SEM_ITEM', detalhe: 'sem item de estoque ligado' })
            continue
        }
        const plano = m.caminho === 'perfil' ? planoDe.get(m.codigoTabela) ?? null : null
        if (m.caminho === 'perfil' && !plano) {
            pendencias.push({ codigo: m.codigoTabela, descricao: m.descricao, unidade, quantidade: m.quantidade, motivo: 'SEM_PLANO', detalhe: motivoSemPlano.get(m.codigoTabela) ?? 'o plano de barras não saiu para este perfil' })
            continue
        }
        const r = quantidadeNaUnidade(m, ligado.unidadeEstoque, plano)
        if ('detalhe' in r) {
            pendencias.push({ codigo: m.codigoTabela, descricao: m.descricao, unidade, quantidade: m.quantidade, motivo: 'UNIDADE', detalhe: r.detalhe })
            continue
        }
        const atual = porItem.get(ligado.itemId)
        if (atual) { atual.quantidade = q6(atual.quantidade + r.quantidade); atual.origem = `${atual.origem}; ${r.origem}` }
        else porItem.set(ligado.itemId, { itemId: ligado.itemId, codigo: m.codigoTabela, quantidade: r.quantidade, origem: r.origem })
    }
    return { itens: [...porItem.values()].filter((i) => i.quantidade > 0), pendencias }
}

/** A frase da confirmação: "N materiais sem cadastro: códigos…" (até 12 códigos e "e mais N"). Nula quando não há pendência. */
export function fraseDasPendencias(pendencias: readonly PendenciaDaBaixa[]): string | null {
    if (!pendencias.length) return null
    const codigos = [...new Set(pendencias.map((p) => p.codigo))]
    const lista = codigos.slice(0, 12).join(', ') + (codigos.length > 12 ? ` e mais ${codigos.length - 12}` : '')
    return `${codigos.length} ${codigos.length === 1 ? 'material sem cadastro no estoque' : 'materiais sem cadastro no estoque'}: ${lista}. A obra finaliza assim mesmo; ${codigos.length === 1 ? 'ele vira pendência' : 'eles viram pendência'} em Movimentações, para ligar depois.`
}
