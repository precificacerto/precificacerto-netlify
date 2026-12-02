/**
 * OS RELATÓRIOS AGRUPADOS POR FAMÍLIA (dono do produto, 02/12/2026, pedido 0111): "pedido de compra grande". Vários orçamentos da MESMA família
 * viram um relatório só — materiais, corte, barras do pedido e orientativo —, somando os itens por código + cor, com a ORIGEM (orçamento nº /
 * cliente) em cada linha somada. SÓ SERVIDOR, SÓ LEITURA.
 *
 * ══ O QUE NÃO MUDA ══
 * É relatório de COMPRA e PRODUÇÃO: não altera custo, preço nem nada gravado nos orçamentos. Cada item continua com o CONSUMO que o cálculo dele
 * gravou (o relatório lê o cálculo VIGENTE de cada item e nada é recalculado para trás). A soma por código é a soma dos individuais.
 *
 * ══ O QUE MUDA, e é o ganho do pedido grande ══
 * As barras do pedido agrupado: o plano de corte é feito sobre o CONJUNTO — os cortes de todos os orçamentos juntos, por perfil + cor (o mesmo
 * `montarBarrasDoPedido`, a mesma regra do WVetro) —, e não orçamento a orçamento.
 *
 * ══ A FAMÍLIA É ÚNICA ══
 * Nunca se misturam famílias: o servidor recusa o conjunto de famílias diferentes (ou de um orçamento sem família) com a frase nomeada — a tela
 * já bloqueia a caixa, mas a regra é daqui.
 */
import { ErroDeValidacao, ErroNaoEncontrado, listarOrcamentos, type LinhaDaLista } from './orcamentos-ia'
import { classificacaoDoRelatorio } from './categoria-do-relatorio-servidor'
import { montarRelatorioDeMateriais } from './relatorio-de-materiais'
import { coletarMateriais, type RelatorioDeMateriaisDoOrcamento } from './relatorio-de-materiais-servidor'
import { montarRelatorioDeCorte } from './relatorio-de-corte'
import { coletarCorte, type RelatorioDeCorteDoOrcamento } from './relatorio-de-corte-servidor'
import { montarBarrasDoPedido } from './barras-do-pedido'
import { coletarBarras, pesosNasTabelasQueValem, type BarrasDoPedidoDoOrcamento } from './barras-do-pedido-servidor'
import { lerOrientativoDeMontagem } from './orientativo-de-montagem-servidor'
import type { EsquadriaDoOrientativo, OrientativoDeMontagem } from './orientativo-de-montagem'
import { FRASE_SEM_MIGRACAO_DO_CORTE } from './relatorio-de-corte-servidor'

export const ABAS_AGRUPADAS = ['materiais', 'corte', 'barras', 'orientativo'] as const
export type AbaAgrupada = (typeof ABAS_AGRUPADAS)[number]
export const MINIMO_PARA_AGRUPAR = 2

/** A frase da regra da família única: o orçamento que não é da família do conjunto. */
export const fraseDaFamiliaDiferente = (familiaDoOrcamento: string) => `agrupamento é por família: este orçamento é ${familiaDoOrcamento}`
export const FRASE_SEM_FAMILIA = 'agrupamento é por família: este orçamento não tem família'
export const FRASE_POUCOS_ORCAMENTOS = `escolha ${MINIMO_PARA_AGRUPAR} ou mais orçamentos para agrupar`

export type OrcamentoDoAgrupado = { id: string; numero_exibido: string; cliente: string }
export type CabecalhoDoAgrupado = { familia: string; familia_rotulo: string; orcamentos: OrcamentoDoAgrupado[] }

/** A origem de uma linha somada: "nº / cliente". */
export const origemDe = (o: Pick<OrcamentoDoAgrupado, 'numero_exibido' | 'cliente'>) => `${o.numero_exibido} / ${o.cliente}`

/**
 * Os orçamentos escolhidos, na ordem do número exibido, e a família única. Recusa (400, frase nomeada): menos de 2, repetido, família diferente
 * ou sem família. 404: algum não é da conta (a lista é a da conta — o isolamento entre contas não muda).
 */
export async function cabecalhoDoAgrupado(tenantId: string, ids: readonly string[]): Promise<CabecalhoDoAgrupado> {
    const unicos = [...new Set(ids)]
    if (unicos.length !== ids.length) throw new ErroDeValidacao(['o mesmo orçamento foi escolhido duas vezes'])
    if (unicos.length < MINIMO_PARA_AGRUPAR) throw new ErroDeValidacao([FRASE_POUCOS_ORCAMENTOS])
    const lista = await listarOrcamentos(tenantId)
    const porId = new Map(lista.map((o) => [o.id, o]))
    const escolhidos: LinhaDaLista[] = unicos.map((id) => porId.get(id) ?? (() => { throw new ErroNaoEncontrado() })())
    const primeiro = escolhidos[0]
    for (const o of escolhidos) {
        if (!o.familia) throw new ErroDeValidacao([FRASE_SEM_FAMILIA])
        if (o.familia !== primeiro.familia) throw new ErroDeValidacao([fraseDaFamiliaDiferente(o.familia_rotulo ?? o.familia)])
    }
    escolhidos.sort((a, b) => a.numero - b.numero)
    return {
        familia: primeiro.familia as string, familia_rotulo: primeiro.familia_rotulo ?? (primeiro.familia as string),
        orcamentos: escolhidos.map((o) => ({ id: o.id, numero_exibido: o.numero_exibido, cliente: o.nome })),
    }
}

/** O aviso de um orçamento (0111): o verbo concorda com o número de itens — "o item 2 não tem cálculo", "os itens 2, 3 não têm cálculo". */
const aviso = (o: OrcamentoDoAgrupado, ordens: readonly number[], depois: { um: string; varios: string }) =>
    `Orçamento ${origemDe(o)}: ${ordens.length === 1 ? `o item ${ordens[0]} ${depois.um}` : `os itens ${ordens.join(', ')} ${depois.varios}`}`
const SEM_CALCULO_MATERIAIS = { um: 'não tem cálculo: os materiais não estão neste relatório.', varios: 'não têm cálculo: os materiais não estão neste relatório.' }
const SEM_CALCULO_PECAS = { um: 'não tem cálculo: as peças não estão neste relatório.', varios: 'não têm cálculo: as peças não estão neste relatório.' }
const SEM_PECAS = { um: 'foi calculado antes do relatório de corte existir: recalcule o orçamento para ver as peças.', varios: 'foram calculados antes do relatório de corte existir: recalcule o orçamento para ver as peças.' }
const SEM_CALCULO_ORIENTATIVO = { um: 'não tem cálculo: não está neste orientativo.', varios: 'não têm cálculo: não estão neste orientativo.' }

export type MateriaisAgrupados = Omit<RelatorioDeMateriaisDoOrcamento, 'modo'> & { avisos: string[] }
export async function lerMateriaisAgrupados(tenantId: string, cab: CabecalhoDoAgrupado): Promise<MateriaisAgrupados> {
    const colhidos = []
    for (const o of cab.orcamentos) colhidos.push({ o, c: await coletarMateriais(tenantId, o.id, origemDe(o)) })
    const materiais = colhidos.flatMap((x) => x.c.materiais)
    const linhas = colhidos.flatMap((x) => x.c.linhas)
    const familias = colhidos.flatMap((x) => x.c.itens.map((i) => i.familia)).filter((f): f is string => !!f)
    const c = await classificacaoDoRelatorio(tenantId, linhas, familias)
    const avisos = colhidos.filter((x) => x.c.itensSemCalculo.length).map((x) => aviso(x.o, x.c.itensSemCalculo, SEM_CALCULO_MATERIAIS))
    // o modo de custo é de cada orçamento (pode diferir): o agrupado não o afirma
    return { ...montarRelatorioDeMateriais(materiais, c.categoriasDoCodigo, c.motivos, c.ordem, c.rotulos), itensSemCalculo: [], avisos }
}

export type CorteAgrupado = Exclude<RelatorioDeCorteDoOrcamento, { semMigracao: string }> & { avisos: string[] }
export async function lerCorteAgrupado(tenantId: string, cab: CabecalhoDoAgrupado): Promise<CorteAgrupado | { semMigracao: string }> {
    const colhidos = []
    for (const o of cab.orcamentos) {
        const c = await coletarCorte(tenantId, o.id, origemDe(o))
        if ('semMigracao' in c) return { semMigracao: FRASE_SEM_MIGRACAO_DO_CORTE }
        colhidos.push({ o, c })
    }
    const linhas = colhidos.flatMap((x) => x.c.linhas)
    const familiaDo = new Map(colhidos.flatMap((x) => x.c.itens.map((i): [string, string | null] => [i.id, i.familia])))
    const cl = await classificacaoDoRelatorio(tenantId, linhas.map((l) => ({ codigo: l.codigo, caminho: 'perfil', familia: familiaDo.get(l.orcamento_item_id) ?? null })),
        colhidos.flatMap((x) => x.c.itens.map((i) => i.familia)).filter((f): f is string => !!f))
    const avisos = colhidos.flatMap((x) => [
        ...(x.c.itensSemCalculo.length ? [aviso(x.o, x.c.itensSemCalculo, SEM_CALCULO_PECAS)] : []),
        ...(x.c.itensSemPecas.length ? [aviso(x.o, x.c.itensSemPecas, SEM_PECAS)] : []),
    ])
    return { ...montarRelatorioDeCorte(linhas, cl.categoriasDoCodigo, cl.ordem, cl.rotulos), itensSemCalculo: [], itensSemPecas: [], avisos }
}

export type BarrasAgrupadas = Exclude<BarrasDoPedidoDoOrcamento, { semMigracao: string }> & { avisos: string[] }
export async function lerBarrasAgrupadas(tenantId: string, cab: CabecalhoDoAgrupado): Promise<BarrasAgrupadas | { semMigracao: string }> {
    const colhidos = []
    for (const o of cab.orcamentos) {
        const c = await coletarBarras(tenantId, o.id, origemDe(o))
        if ('semMigracao' in c) return { semMigracao: FRASE_SEM_MIGRACAO_DO_CORTE }
        colhidos.push({ o, c })
    }
    // as peças de TODOS os orçamentos juntas: o plano é do conjunto (por perfil + cor)
    const pecas = colhidos.flatMap((x) => x.c.pecas)
    const codigos = [...new Set(pecas.map((p) => p.codigo))]
    const familias = [...new Set(colhidos.flatMap((x) => x.c.calculados.map((i) => i.familia)).filter((f): f is string => !!f))]
    const pesos = codigos.length ? await pesosNasTabelasQueValem(tenantId, codigos, familias) : new Map<string, number>()
    const avisos = colhidos.flatMap((x) => [
        ...(x.c.itensSemCalculo.length ? [aviso(x.o, x.c.itensSemCalculo, SEM_CALCULO_PECAS)] : []),
        ...(x.c.itensSemPecas.length ? [aviso(x.o, x.c.itensSemPecas, SEM_PECAS)] : []),
    ])
    return { ...montarBarrasDoPedido(pecas, pesos), itensSemCalculo: [], itensSemPecas: [], codigosSemPeso: codigos.filter((c) => !pesos.has(c)).sort(), avisos }
}

export type OrientativoAgrupado = OrientativoDeMontagem | { semMigracao: string }
/**
 * O orientativo é POR ESQUADRIA (a fábrica monta cada uma): o agrupado reúne as esquadrias de todos os orçamentos, na ordem dos orçamentos, cada uma
 * com a sua origem. O peso acumulado continua o de cada orçamento (a obra de cada cliente).
 */
export async function lerOrientativoAgrupado(tenantId: string, cab: CabecalhoDoAgrupado): Promise<OrientativoAgrupado> {
    const esquadrias: EsquadriaDoOrientativo[] = []
    const avisos: string[] = []
    let rodape: readonly string[] = []
    for (const o of cab.orcamentos) {
        const r = await lerOrientativoDeMontagem(tenantId, o.id)
        if ('semMigracao' in r) return r
        esquadrias.push(...r.esquadrias.map((e) => ({ ...e, origem: origemDe(o) })))
        if (r.itensSemCalculo.length) avisos.push(aviso(o, r.itensSemCalculo, SEM_CALCULO_ORIENTATIVO))
        rodape = r.avisosDoRodape
    }
    return { esquadrias, itensSemCalculo: [], avisosDoRodape: rodape, avisosDoAgrupado: avisos }
}

export async function lerRelatorioAgrupado(tenantId: string, cab: CabecalhoDoAgrupado, aba: AbaAgrupada) {
    switch (aba) {
        case 'materiais': return lerMateriaisAgrupados(tenantId, cab)
        case 'corte': return lerCorteAgrupado(tenantId, cab)
        case 'barras': return lerBarrasAgrupadas(tenantId, cab)
        case 'orientativo': return lerOrientativoAgrupado(tenantId, cab)
    }
}
