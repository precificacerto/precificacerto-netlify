/**
 * O CUSTO DO ORÇAMENTO I.A. PELO CAMINHO COMPLETO (o 1b, dono do produto, 09/11/2026): as esquadrias do orçamento passam pelo MESMO
 * cálculo da conversa (`calcularOLevantamento` — a família, o motor, as barras por código, a mão de obra), e o resultado de cada família
 * vira a entrada de `custoDoOrcamento` (o 1a). Um caminho só: a conversa e o orçamento não calculam as barras de dois jeitos.
 *
 * FALTA DE PREÇO NÃO IMPEDE A EVOLUÇÃO (dono do produto, 12/11/2026): o perfil, o insumo e o vidro sem preço ficam FORA do custo e saem em
 * `faltas`, uma por (item, código), com o caminho, o motivo e a frase — o que `orcamentista_orcamento_falta` grava. Continuam recusa: a recusa
 * do levantamento (a frase que o vendedor leria), a família sem etapa de cálculo, a tipologia sem tempo e o valor do minuto ausente.
 *
 * OS ESCOPOS (1.2): o PERFIL resolve no fornecedor do MOTOR (o cálculo das barras já o fez); o INSUMO, nas tabelas do fornecedor PRINCIPAL da
 * CATEGORIA de cada tabela (`principaisDaConta`), fora das categorias PERFIL e VIDRO; o VIDRO, nas tabelas da categoria VIDRO do principal
 * dela, pelo código escolhido (`vidro_codigo`) ou pela tradução do texto (`traduzirVidro`).
 *
 * O VIDRO NOMEADO SEM ESPESSURA (dono do produto, 15/11/2026): "mini boreal" bate com vários itens da tabela. Quando EXATAMENTE UM dos
 * candidatos é um código que a empresa cadastrou como vidro padrão (`orcamentista_vidro_padrao`), ele desempata, e a resolução gravada é
 * `vidro_padrao` (a 20261115000002). Sem padrão entre eles, ou com mais de um, continua falta nomeada — nada se completa, nada se escolhe
 * por ser o mais barato. A tabela que não existe (`sem_migracao`) ou a leitura que falha deixam a lista vazia: o empate volta a ser falta.
 *
 * A DESCIDA DO INSUMO (dono do produto, 14/11/2026, tarefa 0010): não achando no principal, a busca DESCE os outros fornecedores da categoria
 * na ordem do cadastro (`niveisDoInsumo`, `resolverDescendo`) e para no primeiro que resolve. Duas candidatas no mesmo degrau continuam falta
 * nomeada, e a descida para ali; entre degraus, vence o de menor ordem. Não achando em nenhum, a falta diz em quantos fornecedores procurou.
 * O VIDRO não desce nesta tarefa (um fornecedor só de VIDRO na conta medida).
 *
 * O MODO é o fallback SEM aproveitamento: as barras de cada FAMÍLIA são rateadas entre as esquadrias dela (as barras de uma família não
 * entram na otimização da outra — a mesma regra da conversa).
 */
import type { PecaDoCorte } from './relatorio-de-corte'
import { calcularOLevantamento, mensagemDoCalculo, type EsquadriaGravada, type FamiliasDaEmpresa, type ItemDaFamilia } from './levantamento-da-conversa'
import { custoDoOrcamento, insumoPorComprimento, valorDoMinuto, chaveDoMaterial, PERCENTUAIS, type Aproveitamento, type CaminhoDoCusto, type CustoDoItem, type MaterialDaTabela, type Percentuais, type ResolucaoGravada } from './custo-do-orcamento'
import type { ItemDaTabela, PecaDaEsquadria } from './levantamento-de-barras'
import type { InsumoAvaliado, VidroAvaliado } from './avaliador-de-formulas'
import { resolverAcessorioDoAluminio, resolverReferencia, tabelaNoEscopo, GRUPO_DE_COR, type ContextoDaResolucao, type EscopoDoMotor, type ReferenciaProcurada, type ResolucaoDeReferencia } from './resolucao-de-referencia'
import { traduzirVidro } from './vidro-da-tabela'
import { lerVidrosPadraoDaConta, vidroPadraoDaEsquadria } from './vidro-padrao'
import { principaisDaConta, type PrincipaisDaConta } from './tabelas-da-conta'
import { blocoDaFalta, fraseComBloco, type BlocoDaFalta } from './bloco-da-falta'
import { escolherValorAproximado, fraseDoValorAproximado, MOTIVOS_DO_VALOR_APROXIMADO, type RegraDoAproximado } from './valor-aproximado'

/** O valor do minuto e a configuração da empresa de onde ele saiu — o mesmo par que a precificação final usa. */
export type MaoDeObraDaEmpresa = { custoMensal: number; minutosDaEmpresa: number; valorDoMinuto: number }
/**
 * Uma FALTA NOMEADA, como `orcamentista_orcamento_falta` a grava (20261112000006): `item` é o índice em `lev.itens`; `esquadria`, o número dela
 * no levantamento (a partir de 1).
 */
export type FaltaDoOrcamento = {
    item: number
    caminho: CaminhoDoCusto
    codigo_do_motor: string
    descricao_do_motor: string | null
    cor: string | null
    tipologia: string
    esquadria: number
    motivo: string
    /** De qual bloco é a falta (pedido 0032, `bloco-da-falta.ts`); nulo quando o motivo não está na lista fechada — e o log diz. */
    bloco: BlocoDaFalta | null
    /** A frase COM o bloco na frente (`[FORNECEDOR] …`): a mesma vai ao vendedor, ao arquivo e à tabela. */
    frase: string
    candidatas: Array<{ codigo: string; descricao: string | null }>
}
/**
 * Um VALOR APROXIMADO (pedido 0116): o componente sem preço em nenhuma tabela vigente que entrou com o preço do mais próximo. `item` é o índice em
 * `lev.itens`; `codigo_usado` e `valor_usado` dizem de quem foi o preço; a `frase` é a marca que o item e o arquivo levam.
 */
export type AproximadoDoOrcamento = {
    item: number; esquadria: number; tipologia: string; cor: string | null; caminho: CaminhoDoCusto
    codigo_do_motor: string; descricao_do_motor: string | null
    regra: RegraDoAproximado; codigo_usado: string; descricao_usada: string | null; valor_usado: number; frase: string
}
export type CustoDoLevantamento =
    | {
        /** null só quando nenhum item fabrica (o orçamento só de revenda, 23/11/2026): não há mão de obra da empresa a usar. */
        ok: true; itens: CustoDoItem[]; maoDeObra: MaoDeObraDaEmpresa | null; faltas: FaltaDoOrcamento[]
        /** Os valores aproximados deste cálculo (0116); vazia sem a regra ligada ou sem componente nessa situação. */
        aproximados: AproximadoDoOrcamento[]
        /** As peças de perfil de cada item, na ordem de `itens` (o relatório de corte, 16/11/2026): o que o cálculo levantou e com que barra e serra. */
        pecasPorItem: PecaDoCorte[][]
        /**
         * O QUE O AVALIADOR DEU para cada item, na ordem de `itens` (o orientativo de montagem, 22/11/2026): as peças com a linha e a Obs. do
         * motor, os insumos com o item da tabela em que o custo os achou, e os panos de vidro com a fixação. NENHUMA conta lê isto, e nada
         * daqui é gravado: é o mesmo cálculo, mostrado por esquadria.
         */
        montagemPorItem: MontagemDoItem[]
    }
    | { ok: false; recusas: string[] }

/** Um insumo como o orientativo o mostra: o código do motor e, quando o custo o achou, o da tabela, a descrição e a unidade de lá. */
export type InsumoDaMontagem = InsumoAvaliado & {
    codigo_na_tabela: string | null; descricao_na_tabela: string | null; unidade: string | null
    /** O insumo vendido por ROLO/BARRA (`insumoPorComprimento`): a quantidade do avaliador é em mm de comprimento. Nulo = sem o item da tabela, não se sabe. */
    por_comprimento: boolean | null
}
export type MontagemDoItem = {
    pecas: PecaDaEsquadria[]
    insumos: InsumoDaMontagem[]
    vidros: VidroAvaliado[]
    /** O item da tabela de vidro do item (o código e a descrição), quando o custo o achou. */
    vidro: { codigo: string; descricao: string | null } | null
}
export const fraseDaFamiliaSemCalculo = (rotulo: string) =>
    `a etapa de cálculo da família ${rotulo}: sem ela as barras e a mão de obra não saem, e o orçamento não tem custo`
export const CATEGORIAS_FORA_DO_INSUMO: ReadonlySet<string> = new Set(['PERFIL', 'VIDRO'])
export const fraseDaCategoriaSemPrincipal = (categoria: string) => `a categoria ${categoria} tem mais de um fornecedor principal na base de conhecimento`

const numeroOuNulo = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
/**
 * O item da tabela como o custo o lê: o bloco pelos nomes da tabela; o que não veio é nulo, nunca 0. `codigo` é o DO MOTOR (o que as peças
 * citam; no vidro, o do item); o do item vai em `codigo_na_tabela`, e `resolucao` diz como ele foi achado.
 */
export function materialDoItem(caminho: CaminhoDoCusto, codigoDoMotor: string, i: ItemDaTabela, como: ResolucaoGravada): MaterialDaTabela {
    const bloco = Object.fromEntries(PERCENTUAIS.map((p) => [p, numeroOuNulo((i as Record<string, unknown>)[p])])) as Percentuais
    return {
        caminho, codigo: codigoDoMotor, codigo_na_tabela: i.codigo, resolucao: como, descricao: i.descricao ?? null, unidade: i.unidade ?? null,
        medida_barra_m: numeroOuNulo(i.medida_barra_m), valor_barra_interno: numeroOuNulo(i.valor_barra_interno), custo: numeroOuNulo(i.custo), bloco,
        vendido_por: typeof i.vendido_por === 'string' && i.vendido_por.trim() !== '' ? i.vendido_por.trim().toLowerCase() : null,
    }
}

/** As TRAVAS do 0105: o motor não calculou o vidro (ou nenhum perfil) de um item — falta do bloco MOTOR, e o orçamento sai parcial. */
export const MOTIVO_VIDRO_NAO_CALCULADO = 'VIDRO_NAO_CALCULADO'
export const MOTIVO_PERFIL_NAO_CALCULADO = 'PERFIL_NAO_CALCULADO'
export const fraseDoVidroNaoCalculado = (tipologia: string) => `vidro não calculado: a tipologia ${tipologia} não tem regra de vidro para as opções escolhidas`
export const fraseDoPerfilNaoCalculado = (tipologia: string) => `perfis não calculados: a tipologia ${tipologia} não tem nenhuma regra de perfil para as opções escolhidas`

/** O aviso do rastro quando o material NÃO foi achado pela referência + cor (0104): `[REFERENCIA] queda_no_codigo caminho=… pedido=… achado=… como=…`. */
export const avisoDaQuedaNoCodigo = (caminho: 'perfil' | 'insumo', pedido: string, achado: string, como: string): string =>
    `[REFERENCIA] queda_no_codigo caminho=${caminho} pedido=${pedido.replace(/\s+/g, '_')} achado=${achado.replace(/\s+/g, '_')} como=${como}`

/** O que os escopos leem de um item da família: a categoria e o fornecedor da tabela dele. */
export type ItemNoEscopo = Pick<ItemDaFamilia, 'categoria' | 'fornecedor_id'>

/** Os itens do escopo do INSUMO: as tabelas de cada categoria (fora PERFIL e VIDRO) do fornecedor principal dela. */
export function escopoDoInsumo<I extends ItemNoEscopo>(todos: readonly I[], p: PrincipaisDaConta): I[] {
    return todos.filter((i) => i.categoria !== null && !CATEGORIAS_FORA_DO_INSUMO.has(i.categoria) && p.principais.get(i.categoria) === i.fornecedor_id)
}
/**
 * Os DEGRAUS da descida do insumo: o primeiro é `escopoDoInsumo` (os principais); o k-ésimo seguinte junta, de cada categoria, o k-ésimo grupo
 * de `seguintes` (os fornecedores daquela ordem). Uma categoria com menos grupos simplesmente não entra nos degraus de baixo.
 */
export function niveisDoInsumo<I extends ItemNoEscopo>(todos: readonly I[], p: PrincipaisDaConta): I[][] {
    const profundidade = Math.max(0, ...[...p.seguintes.values()].map((g) => g.length))
    const niveis: I[][] = [escopoDoInsumo(todos, p)]
    for (let k = 0; k < profundidade; k++) {
        niveis.push(todos.filter((i) => i.categoria !== null && !CATEGORIAS_FORA_DO_INSUMO.has(i.categoria) && (p.seguintes.get(i.categoria)?.[k] ?? []).includes(i.fornecedor_id)))
    }
    return niveis
}
/** "procurado em 3 fornecedores, na ordem cadastrada" — o que a falta da descida acrescenta à frase. */
export const fraseDosFornecedoresProcurados = (n: number) =>
    n === 0 ? 'nenhum fornecedor das categorias do insumo tem tabela com itens' : `procurado em ${n} fornecedor${n === 1 ? '' : 'es'}, na ordem cadastrada`
/**
 * A RESOLUÇÃO QUE DESCE: degrau a degrau, a mesma `resolverReferencia` (com o guarda da descrição em cada um). Achou → para. `AMBIGUA` → para
 * com a falta (duas candidatas no mesmo degrau não se escolhem). Qualquer outra falta → desce. Sem achar em nenhum, a falta é a primeira que
 * não seja `NAO_ACHADA` (é ela que explica por que um fornecedor quase serviu), ou `NAO_ACHADA`; e a frase diz quantos fornecedores foram vistos.
 */
export function resolverDescendo<I extends ItemDaFamilia>(ref: ReferenciaProcurada, niveis: ReadonlyArray<readonly I[]>, ctx: ContextoDaResolucao, resolver: typeof resolverReferencia = resolverReferencia): ResolucaoDeReferencia<I> {
    const vistos = new Set<string>()
    let primeira: Extract<ResolucaoDeReferencia<I>, { achada: false }> | null = null
    let explica: Extract<ResolucaoDeReferencia<I>, { achada: false }> | null = null
    const comContagem = (f: Extract<ResolucaoDeReferencia<I>, { achada: false }>) => ({ ...f, frase: `${f.frase} — ${fraseDosFornecedoresProcurados(vistos.size)}` })
    for (const nivel of niveis) {
        if (nivel.length === 0) continue
        for (const i of nivel) vistos.add(i.fornecedor_id)
        const r = resolver(ref, nivel, ctx)
        if ('item' in r) return r
        if (r.motivo === 'AMBIGUA') return comContagem(r)
        if (primeira === null) primeira = r
        if (explica === null && r.motivo !== 'NAO_ACHADA') explica = r
    }
    const f = explica ?? primeira ?? resolver(ref, [] as I[], ctx)
    return 'item' in f ? f : comContagem(f)
}
/** Os itens do escopo do VIDRO: as tabelas da categoria VIDRO do fornecedor principal dela. */
export function escopoDoVidro<I extends ItemNoEscopo>(todos: readonly I[], p: PrincipaisDaConta): I[] {
    const principal = p.principais.get('VIDRO')
    return principal === undefined ? [] : todos.filter((i) => i.categoria === 'VIDRO' && i.fornecedor_id === principal)
}
/**
 * DE ONDE O PREÇO SAI (dono do produto, 22/11/2026, o relatório de materiais): das tabelas da família em que o código está, as que o CÁLCULO
 * olha pelo caminho dele — os MESMOS escopos que decidem o custo, sem cópia:
 * - perfil: as tabelas do fornecedor e de uma família do motor do cálculo (`tabelaNoEscopo`, como `lerItensNoEscopo`);
 * - insumo: o primeiro degrau da descida (`niveisDoInsumo`) que tem o código — o principal da categoria, depois os seguintes, na ordem;
 * - vidro: a categoria VIDRO do principal dela (`escopoDoVidro`).
 * O caminho que não é nenhum dos três, ou o perfil sem motor de cálculo, não tem de onde sair: lista vazia (quem chama nomeia o motivo).
 */
export function tabelasDeOndeOPrecoSai<I extends ItemNoEscopo & { familia: string | null }>(
    caminho: string, doCodigo: readonly I[], motor: EscopoDoMotor | null, p: PrincipaisDaConta,
): I[] {
    if (caminho === 'perfil') return motor === null ? [] : doCodigo.filter((i) => tabelaNoEscopo(i, motor))
    if (caminho === 'vidro') return escopoDoVidro(doCodigo, p)
    if (caminho === 'insumo') return niveisDoInsumo(doCodigo, p).find((n) => n.length > 0) ?? []
    return []
}
const textoOuNulo = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

/**
 * O custo de cada esquadria de `lev`, na ordem de `lev.itens`, e as faltas nomeadas; ou as recusas. `itens` do resultado tem o mesmo
 * comprimento e a mesma ordem de `lev.itens`.
 */
/** `aproveitamento`: como o perfil é cobrado (pedido 0034-B) — o consumo de cada item, ou as barras inteiras do pedido rateadas. */
export async function custoDoLevantamento(tenantId: string, fonte: FamiliasDaEmpresa, lev: { nome: string; itens: EsquadriaGravada[] }, aproveitamento: Aproveitamento,
    /** `aproximar`: a regra do valor aproximado (0116) está ligada — o banco tem onde gravá-la. Desligada, o componente sem preço é falta, como antes. */
    opcoes: { aproximar?: boolean } = {}): Promise<CustoDoLevantamento> {
    const c = await calcularOLevantamento(tenantId, fonte, lev)
    if ('recusa' in c) return { ok: false, recusas: [c.recusa.texto] }
    const mensagem = mensagemDoCalculo(c)
    if (mensagem.desfecho !== 'levantou') return { ok: false, recusas: [mensagem.texto] }
    // os principais POR FAMÍLIA do grupo (0102): a conta com PVC Wolf e Alumínio VEZA não tem "dois principais" por categoria — tem um em cada matéria-prima
    const principaisPorFamilia = new Map(await Promise.all([...new Set(c.grupos.map((g) => g.familia.familia))].map(async (f) => [f, await principaisDaConta(tenantId, f)] as const)))
    // o vidro padrão que a empresa cadastrou desempata o texto que bate com vários itens (nunca completa nem escolhe o mais barato) — e SÓ o padrão
    // da PRÓPRIA esquadria: o do grupo dela (abertura + tipo) ou a exceção da tipologia dela, nunca o de outro grupo. Tarefa 0015 (dono do produto,
    // 21/11/2026, saída 1): antes os códigos de TODOS os grupos desempatavam, e o "mini boreal" de uma janela de correr caía calado no VBO3,4 — o
    // padrão da maxim-ar. Agora ele volta a ser falta nomeada na janela de correr, e segue VBO3,4 na maxim-ar
    const padroes = await lerVidrosPadraoDaConta(tenantId)
    const candidatosDoPadrao = fonte.ok ? fonte.candidatos : []
    const codigosDoPadraoDa = (gravada: EsquadriaGravada | undefined): string[] => {
        const tipologia = textoOuNulo(gravada?.tipologia)
        if (!gravada || tipologia === null) return []
        const aplicado = vidroPadraoDaEsquadria(padroes, { tipologia, familia: textoOuNulo(gravada.familia) }, candidatosDoPadrao)
        return aplicado === null ? [] : [aplicado.codigo]
    }

    const porItem: Array<CustoDoItem | undefined> = new Array(lev.itens.length)
    const pecasPorItem: PecaDoCorte[][] = lev.itens.map((): PecaDoCorte[] => [])
    const montagemPorItem: MontagemDoItem[] = lev.itens.map((): MontagemDoItem => ({ pecas: [], insumos: [], vidros: [], vidro: null }))
    const recusas: string[] = []
    const faltas: FaltaDoOrcamento[] = []
    const aproximados: AproximadoDoOrcamento[] = []
    let maoDeObra: MaoDeObraDaEmpresa | null = null
    c.grupos.forEach((g, k) => {
        const calculo = c.calculos[k]
        const principais = principaisPorFamilia.get(g.familia.familia) as PrincipaisDaConta
        if ('semCalculo' in calculo) { recusas.push(fraseDaFamiliaSemCalculo(g.familia.rotulo)); return }
        if ('faltas' in calculo) { recusas.push(...calculo.faltas); return }
        // o valor do minuto é da EMPRESA (o mesmo em toda mão de obra que fechou); sem nenhuma que fechou, não há valor
        const fechada = calculo.maos.find((m): m is Extract<typeof m, { ok: true }> => 'custoMensal' in m)
        const valor = fechada ? valorDoMinuto(fechada.custoMensal, fechada.minutosDaEmpresa) : null
        if (fechada && valor !== null) maoDeObra = { custoMensal: fechada.custoMensal, minutosDaEmpresa: fechada.minutosDaEmpresa, valorDoMinuto: valor }
        const cor = calculo.d.cor
        // a esquadria j do grupo (1 a n, a do levantamento da família) → o item do orçamento e o número dela no levantamento inteiro
        const doGrupo = (j: number) => ({ item: g.indices[j - 1], esquadria: calculo.d.esquadrias[j - 1]?.numero ?? j, tipologia: calculo.d.esquadrias[j - 1]?.tipologia ?? '' })
        // o bloco da falta (pedido 0032): do motivo, pela lista fechada; o motivo sem bloco não ganha um adivinhado, e o log o nomeia
        const faltar = (j: number, f: Omit<FaltaDoOrcamento, 'item' | 'esquadria' | 'tipologia' | 'cor' | 'bloco'>) => {
            const bloco = blocoDaFalta(f.motivo)
            if (bloco === null) console.error(`[FALTA] sem_bloco motivo=${f.motivo} caminho=${f.caminho}`)
            faltas.push({ ...doGrupo(j), cor, ...f, bloco, frase: fraseComBloco(bloco, f.frase) })
        }

        // PERFIL: a resolução do cálculo das barras (nenhuma segunda busca), e as faltas dela
        const materiais: Record<string, MaterialDaTabela> = {}
        for (const [codigo, { item, como }] of Object.entries(calculo.r.resolucoes)) materiais[chaveDoMaterial('perfil', codigo)] = materialDoItem('perfil', codigo, item, como)
        // A QUEDA NO CÓDIGO DO FORNECEDOR É EXCEÇÃO, COM AVISO (dono do produto, 02/12/2026, pedido 0104): a busca é referência + cor; o que ainda é achado pela
        // escada (código exato, ponte, nome técnico) fica no rastro, para a referência ser preenchida na tabela
        for (const [codigo, { item, como }] of Object.entries(calculo.r.resolucoes)) if (como !== 'referencia') console.warn(avisoDaQuedaNoCodigo('perfil', codigo, item.codigo, como))
        for (const f of calculo.r.faltas) faltar(f.esquadria, { caminho: 'perfil', codigo_do_motor: f.codigo_do_motor, descricao_do_motor: f.descricao_do_motor, motivo: f.motivo, frase: f.frase, candidatas: f.candidatas })

        // A TRAVA DO PERFIL (pedido 0105): a esquadria fabricada que o motor calculou SEM NENHUMA peça de perfil é falta visível, nunca custo zero calado
        if (g.familia.formato !== 'REVENDA') calculo.r.esquadrias.forEach((e, j0) => {
            // (a peça que o motor calculou e a TABELA não tem já é falta nomeada do perfil, acima: não se repete aqui)
            if (e.pecas.length === 0 && !calculo.r.faltas.some((f) => f.esquadria === j0 + 1)) faltar(j0 + 1, { caminho: 'perfil', codigo_do_motor: e.tipologia.slice(0, 60).trim(), descricao_do_motor: null, motivo: MOTIVO_PERFIL_NAO_CALCULADO, frase: fraseDoPerfilNaoCalculado(e.tipologia), candidatas: [] })
        })

        // INSUMO: uma resolução por código, descendo a ordem dos fornecedores da categoria (o principal primeiro)
        const niveis = niveisDoInsumo(calculo.daFamilia.todos, principais)
        const contexto = { cores: calculo.cores, grupoDeCor: GRUPO_DE_COR.insumo }
        // ALUMINIO (0101): o acessório pela cor do perfil — a cor única vale para qualquer cor, a com cor pelo mapa; o resto, a escada de sempre
        const resolverDoInsumo: typeof resolverReferencia = g.familia.familia === 'ALUMINIO' ? (ref, itens, ctx) => resolverAcessorioDoAluminio(ref, itens) ?? resolverReferencia(ref, itens, ctx) : resolverReferencia
        const resolvidos = new Map<string, ReturnType<typeof resolverReferencia<ItemDaFamilia>>>()
        const avisados = new Set<string>()
        const escolhidos = new Map<string, ReturnType<typeof escolherValorAproximado<ItemDaFamilia>>>()
        calculo.r.esquadrias.forEach((e, j0) => {
            for (const i of e.insumos) {
                if (!resolvidos.has(i.codigo)) {
                    resolvidos.set(i.codigo, resolverDescendo({ codigoDoMotor: i.codigo, codigoDaPonte: null, ponteDoCodigo: [], descricaoDoMotor: i.descricao, corPedida: cor }, niveis, contexto, resolverDoInsumo))
                }
                const r = resolvidos.get(i.codigo)!
                if ('item' in r && r.como !== 'referencia' && !avisados.has(i.codigo)) { avisados.add(i.codigo); console.warn(avisoDaQuedaNoCodigo('insumo', i.codigo, r.item.codigo, r.como)) }
                if ('item' in r) materiais[chaveDoMaterial('insumo', i.codigo)] = materialDoItem('insumo', i.codigo, r.item, r.como)
                else if (opcoes.aproximar && MOTIVOS_DO_VALOR_APROXIMADO.has(r.motivo) && (() => {
                    // O VALOR APROXIMADO (0116): sem preço em nenhuma tabela da cascata, o mais próximo com preço — e a falta só quando não há do mesmo tipo
                    if (!escolhidos.has(i.codigo)) escolhidos.set(i.codigo, escolherValorAproximado({ codigoDoMotor: i.codigo, descricaoDoMotor: i.descricao, corPedida: cor }, niveis.flat()))
                    const a = escolhidos.get(i.codigo)
                    if (!a) return false
                    materiais[chaveDoMaterial('insumo', i.codigo)] = materialDoItem('insumo', i.codigo, a.item, 'aproximado')
                    if (!aproximados.some((x) => x.item === g.indices[j0] && x.codigo_do_motor === i.codigo)) {
                        aproximados.push({ ...doGrupo(j0 + 1), cor, caminho: 'insumo', codigo_do_motor: i.codigo, descricao_do_motor: i.descricao ?? null, regra: a.regra,
                            codigo_usado: a.item.codigo, descricao_usada: a.item.descricao ?? null, valor_usado: a.valor,
                            frase: fraseDoValorAproximado({ codigo: a.item.codigo, descricao: a.item.descricao ?? null, valor: a.valor }) })
                    }
                    return true
                })()) { /* entrou com o valor aproximado: nada falta */ }
                else if (!faltas.some((f) => f.caminho === 'insumo' && f.codigo_do_motor === i.codigo && f.item === g.indices[j0])) {
                    faltar(j0 + 1, { caminho: 'insumo', codigo_do_motor: i.codigo, descricao_do_motor: i.descricao, motivo: r.motivo, frase: r.frase,
                        candidatas: r.candidatas.map((x) => ({ codigo: x.item.codigo, descricao: x.item.descricao ?? null })) })
                }
            }
            // a linha de insumo ou de vidro que o avaliador não fechou: falta nomeada, sem código de tabela
            for (const f of e.faltasDoAvaliador) {
                faltar(j0 + 1, { caminho: f.aba === 'Vidros' ? 'vidro' : 'insumo', codigo_do_motor: f.codigo, descricao_do_motor: null, motivo: 'LINHA_NAO_AVALIADA', frase: f.mensagem, candidatas: [] })
            }
        })

        // VIDRO: o item de cada esquadria (o código escolhido vence o texto) e a área dos panos dela
        const vidros = escopoDoVidro(calculo.daFamilia.todos, principais)
        const vidroDoItem: Array<{ codigo: string } | null> = calculo.r.esquadrias.map((e, j0) => {
            const gravada = lev.itens[g.indices[j0]]
            const texto = textoOuNulo(gravada?.vidro)
            if (e.vidros.length === 0) {
                // A TRAVA DO VIDRO (dono do produto, 02/12/2026, pedido 0105): o item com vidro definido e NENHUM vidro calculado pelo motor não sai calado
                // sem vidro — é falta visível, e o orçamento sai PARCIAL (o 36-ALU saiu sem vidro em dois itens, com zero faltas)
                const definido = textoOuNulo(gravada?.vidro_codigo) ?? texto
                if (definido !== null) faltar(j0 + 1, { caminho: 'vidro', codigo_do_motor: definido.slice(0, 60).trim(), descricao_do_motor: texto, motivo: MOTIVO_VIDRO_NAO_CALCULADO, frase: fraseDoVidroNaoCalculado(e.tipologia), candidatas: [] })
                return null
            }
            if (principais.ambiguas.includes('VIDRO')) {
                faltar(j0 + 1, { caminho: 'vidro', codigo_do_motor: texto ?? 'VIDRO', descricao_do_motor: texto, motivo: 'VIDRO_PRINCIPAL_AMBIGUO', frase: fraseDaCategoriaSemPrincipal('VIDRO'), candidatas: [] })
                return null
            }
            const t = traduzirVidro(texto, textoOuNulo(gravada?.vidro_codigo), vidros, codigosDoPadraoDa(gravada))
            if (!('item' in t)) {
                faltar(j0 + 1, { caminho: 'vidro', codigo_do_motor: textoOuNulo(gravada?.vidro_codigo) ?? texto ?? 'VIDRO', descricao_do_motor: texto, motivo: t.motivo, frase: t.frase,
                    candidatas: t.candidatos.map((x) => ({ codigo: x.codigo, descricao: x.descricao ?? null })) })
                return null
            }
            materiais[chaveDoMaterial('vidro', t.item.codigo)] = materialDoItem('vidro', t.item.codigo, t.item, t.como === 'codigo' ? 'vidro_escolhido' : t.como === 'padrao' ? 'vidro_padrao' : 'vidro_traduzido')
            return { codigo: t.item.codigo }
        })

        const r = custoDoOrcamento({
            itens: calculo.r.esquadrias.map((e, j) => {
                const m = calculo.maos[j]
                const v = vidroDoItem[j]
                return {
                    referencia: `item ${calculo.d.esquadrias[j].numero} (${e.tipologia})`,
                    minutos: m && 'minutosPorUnidade' in m ? m.minutosPorUnidade * m.quantidade : null,
                    revenda: g.familia.formato === 'REVENDA',
                    pecas: e.pecas.map((p) => ({ codigo: p.codigo, comprimento_mm: p.comprimento_mm, quantidade: p.quantidade })),
                    insumos: e.insumos.map((i) => ({ codigo: i.codigo, quantidade: i.quantidade * e.quantidade })),
                    // a área: largura × altura (mm → m²) × os panos por esquadria × as esquadrias
                    vidros: v === null ? [] : e.vidros.map((p) => ({ codigo: v.codigo, m2: (p.largura_mm * p.altura_mm / 1e6) * p.quantidade * e.quantidade })),
                }
            }),
            barras_por_codigo: calculo.r.total.barras_por_codigo,
            materiais,
            valor_minuto: valor,
            aproveitamento,
        })
        if ('recusas' in r) { recusas.push(...r.recusas); return }
        r.itens.forEach((it, j) => { porItem[g.indices[j]] = it })
        // O CORTE (16/11/2026): as peças de cada esquadria como o motor as deu, com a barra do código e a serra com que o agrupador as juntou
        const barraDoCodigo = new Map(calculo.r.por_codigo.map((c) => [c.codigo, c.comprimento_barra_mm]))
        calculo.r.esquadrias.forEach((e, j) => {
            pecasPorItem[g.indices[j]] = e.pecas.map((p) => ({
                perfil: p.perfil, codigo: p.codigo, descricao: p.descricao, comprimento_mm: p.comprimento_mm,
                quantidade_por_esquadria: p.quantidade_por_esquadria, quantidade: p.quantidade, corte: p.corte, posicao: p.posicao,
                comprimento_barra_mm: barraDoCodigo.get(p.codigo) ?? null, serra_mm: calculo.r.serra_mm, cor,
            }))
            const v = vidroDoItem[j]
            montagemPorItem[g.indices[j]] = {
                pecas: e.pecas,
                insumos: e.insumos.map((i) => {
                    const m = materiais[chaveDoMaterial('insumo', i.codigo)]
                    return { ...i, codigo_na_tabela: m?.codigo_na_tabela ?? null, descricao_na_tabela: m?.descricao ?? null, unidade: m?.unidade ?? null, por_comprimento: m ? insumoPorComprimento(m) : null }
                }),
                vidros: e.vidros,
                vidro: v === null ? null : { codigo: v.codigo, descricao: materiais[chaveDoMaterial('vidro', v.codigo)]?.descricao ?? null },
            }
        })
        // o que o custo deixou de fora por valor ausente (o item existe, o número não)
        for (const f of r.faltas) {
            faltar(f.item + 1, { caminho: f.caminho, codigo_do_motor: f.codigo, descricao_do_motor: materiais[chaveDoMaterial(f.caminho, f.codigo)]?.descricao ?? null, motivo: f.motivo, frase: f.frase, candidatas: [] })
        }
    })
    if (recusas.length) return { ok: false, recusas }
    const algumFabrica = c.grupos.some((g) => g.familia.formato !== 'REVENDA')
    if ((algumFabrica && maoDeObra === null) || porItem.some((i) => i === undefined)) return { ok: false, recusas: ['o custo de todos os itens: algum ficou sem cálculo'] }
    return { ok: true, itens: porItem as CustoDoItem[], maoDeObra, faltas, aproximados, pecasPorItem, montagemPorItem }
}
