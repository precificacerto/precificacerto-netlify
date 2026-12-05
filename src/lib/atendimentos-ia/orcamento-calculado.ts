/**
 * CALCULAR E GRAVAR o orçamento I.A. (o 1b, dono do produto, 09/11/2026): as esquadrias do orçamento passam pelo caminho completo
 * (`custoDoLevantamento`), e o resultado é gravado NO ORÇAMENTO — nunca na conversa:
 *   1. as linhas de `orcamentista_orcamento_item_material` com um `calculo_id` NOVO (a tabela é só de INSERT: o cálculo de antes fica);
 *   2. cada item: `calculo_id`, `calculado_em` e os valores da 20261109000002 (o par bruto/líquido, os efetivos, a fabricação, o total);
 *   3. o orçamento: o modo de aproveitamento do pedido (o fallback, com origem e motivo) e os totais bruto e líquido. O valor de venda NÃO
 *      se grava aqui: ele sai da precificação final, na tela.
 * Os percentuais da comissão, da reserva técnica e do lucro NÃO são tocados aqui (dono do produto, 11/11/2026): a TRAVESSIA os congela uma
 * vez, pela regra do zero (o levantamento, senão a pré-definição do vendedor, senão zero), e eles podem ser alterados no orçamento. Regravá-los
 * do levantamento a cada cálculo era uma segunda cópia (`copia-divergente.md`): devolvia o NULO que a regra do zero resolveu e apagava a
 * alteração feita na precificação.
 *
 * A ORDEM DA ESCRITA É A QUE NÃO DEIXA NÚMERO ERRADO (dono do produto, 09/11/2026):
 *   0. ANULA, no orçamento, os totais e o valor de venda — o cálculo de antes deixa de valer ANTES de qualquer número novo;
 *   1. o material, com o `calculo_id` novo (o item só aponta um cálculo que já existe);
 *   1a. as PEÇAS do corte (`orcamentista_orcamento_item_peca`, 20261117000001), com o mesmo `calculo_id` — sem a tabela, o cálculo segue;
 *   2. os itens, apontando o cálculo;
 *   3. o orçamento: os totais e os percentuais.
 * As escritas não são uma transação. A falha no meio deixa os totais NULOS — ausentes e visíveis ("cálculo incompleto — recalcule", na
 * tela) — nunca os VELHOS ao lado dos itens novos, que seria número errado em dinheiro. O material de um cálculo interrompido fica sem
 * apontador (legível, nunca lido como vigente): DÍVIDA CONHECIDA e aceita pelo dono do produto; a forma atômica seria uma função no banco.
 *
 * Toda leitura e escrita leva o `tenant_id` do chamador. A recusa do cálculo volta nomeada e nada é gravado.
 *
 * A FALTA NOMEADA (dono do produto, 12/11/2026, 1.4 — substitui o "nada evolui"): o código sem preço não recusa; sai do custo e é gravado em
 * `orcamentista_orcamento_falta` com o `calculo_id` do cálculo (passo 1b). O orçamento é PARCIAL quando o cálculo vigente de algum item tem
 * falta — derivado, sem coluna. Sem a migração 20261112000006 e com falta, o cálculo RECUSA como antes (a falta não pode sumir em silêncio).
 *
 * A TABELA É A VIGENTE (dono do produto, 10/11/2026): o preço é o das tabelas que valem para a família NO MOMENTO DO CÁLCULO
 * (`lerFamiliasDaEmpresa`), nunca a que o levantamento congelou. O `tabela_id` congelado no item de origem só serve para AVISAR
 * (`avisosDeDivergencia`): quando ele não está entre as vigentes, o resultado traz a frase com as duas tabelas e a diferença de custo. Não bloqueia.
 */
import { randomUUID } from 'crypto'
import { supabaseAdmin } from '@/supabase/admin'
import { lerOrcamento, ErroSemMigracao, TABELA_DO_ITEM, TABELA_DO_ORCAMENTO, tabelaAusente } from './orcamentos-ia'
import { custoDoLevantamento } from './custo-do-orcamento-servidor'
import { lerFamiliasDaEmpresa, type EsquadriaGravada } from './levantamento-da-conversa'
import { MODO_DO_FALLBACK, ORIGEM_DO_FALLBACK, MOTIVO_DO_FALLBACK, MODO_DO_PEDIDO_TOTAL, ORIGEM_DO_PEDIDO_TOTAL, MOTIVO_DO_PEDIDO_TOTAL, VERSAO_DO_CALCULO, PERCENTUAIS, type Aproveitamento, type CustoDoItem } from './custo-do-orcamento'
import type { AproximadoDoOrcamento, FaltaDoOrcamento } from './custo-do-orcamento-servidor'
import { avisosDeDivergencia, type LinhaDaTabelaCongelada } from './divergencia-da-tabela'

export const TABELA_DO_MATERIAL = 'orcamentista_orcamento_item_material'
export const TABELA_DA_FALTA = 'orcamentista_orcamento_falta'
/** Os VALORES APROXIMADOS do cálculo (pedido 0116, migração 20261203000500): o componente sem preço que entrou com o do mais próximo. */
export const TABELA_DO_APROXIMADO = 'orcamentista_orcamento_valor_aproximado'
/** As PEÇAS do cálculo (migração 20261117000001): o relatório de corte. */
export const TABELA_DA_PECA = 'orcamentista_orcamento_item_peca'
/** As colunas da fotografia da resolução e do caminho do custo (migração 20261112000006). */
export const COLUNAS_DA_RESOLUCAO = ['codigo_na_tabela', 'resolucao', 'caminho'] as const
export const FRASE_SEM_MIGRACAO_DOS_CAMINHOS =
    'o insumo e o vidro no custo do orçamento: a estrutura do banco (migração 20261112000006) não foi aplicada, e o material deles não tem onde dizer o caminho'
/** O texto que a CHECK aceita: sem espaço nas pontas, até `max` caracteres. */
const cabe = (t: string, max: number) => { const x = t.trim(); return x.length <= max ? x : `${x.slice(0, max - 1).trimEnd()}…` }
export const FRASE_SEM_MIGRACAO_DO_CALCULO =
    'O cálculo do orçamento ainda não está disponível: a estrutura do banco (migrações 20261109000002 e 20261109000003) não foi aplicada.'

export class ErroSemMigracaoDoCalculo extends Error {
    constructor() { super(FRASE_SEM_MIGRACAO_DO_CALCULO) }
}
/** O cálculo recusou: as faltas nomeadas, e nada foi gravado. */
export class ErroDoCalculo extends Error {
    constructor(readonly recusas: string[]) { super(recusas.join(' | ')) }
}

/** Coluna que não existe (a 20261109000002 ou a 20261109000003 pendente): o Postgres diz 42703; o PostgREST, PGRST204. */
const colunaAusente = (e: { code?: string } | null | undefined) => e?.code === '42703' || e?.code === 'PGRST204'
function falhou(tabela: string, error: { code?: string; message: string }): never {
    if (colunaAusente(error) || (tabela === TABELA_DO_MATERIAL && tabelaAusente(error))) throw new ErroSemMigracaoDoCalculo()
    if (tabelaAusente(error)) throw new ErroSemMigracao()
    throw new Error(`${tabela}: ${error.message}`)
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export type ResultadoDoCalculo = {
    calculo_id: string
    calculado_em: string
    itens: Array<{ id: string; ordem: number } & Omit<CustoDoItem, 'materiais'>>
    valor_total_bruto: number
    valor_total_liquido: number
    /** A tabela congelada no levantamento que não é a vigente usada, por item; vazia quando nenhuma divergiu ou nenhuma foi congelada. */
    avisos: string[]
    /**
     * A FOTOGRAFIA DA RESOLUÇÃO (12/11/2026, migração 20261112000006): `gravada` quando o material guardou o código na tabela, o como achou e o
     * caminho; `sem_migracao` quando as colunas ainda não existem e o material — todo de perfil — foi gravado sem elas, e quem chama diz.
     */
    fotografia_da_resolucao: 'gravada' | 'sem_migracao'
    /** As faltas nomeadas deste cálculo, gravadas em `orcamentista_orcamento_falta`; vazia = completo. */
    faltas: Array<FaltaDoOrcamento & { orcamento_item_id: string; ordem: number }>
    /** Algum item ficou com falta: o orçamento é PARCIAL. */
    parcial: boolean
    /** Os valores aproximados deste cálculo (0116), gravados em `orcamentista_orcamento_valor_aproximado`; vazia = nenhum. NÃO tornam o orçamento parcial. */
    aproximados: Array<AproximadoDoOrcamento & { orcamento_item_id: string; ordem: number }>
    /**
     * AS PEÇAS DO CORTE (16/11/2026, migração 20261117000001): `gravadas` quando o cálculo guardou as peças de perfil de cada esquadria;
     * `sem_migracao` quando a tabela ainda não existe — o cálculo vale do mesmo jeito, e o relatório de corte deste cálculo fica sem peças.
     */
    pecas_do_corte: 'gravadas' | 'sem_migracao'
}

/** Os itens do levantamento de onde o orçamento do agente veio: as escolhas, a família e a tabela congelada de cada um. */
async function lerDoLevantamento(tenantId: string, idsDosItens: string[]) {
    let itens: Array<{ id: string; escolhas: unknown; familia: unknown; tabela_id: string | null }> = []
    if (idsDosItens.length) {
        const r = await db().from('orcamentista_levantamento_item').select('id, escolhas, familia, tabela_id').eq('tenant_id', tenantId).in('id', idsDosItens)
        if (r.error) falhou('orcamentista_levantamento_item', r.error)
        itens = r.data ?? []
    }
    return { porItem: new Map(itens.map((i) => [i.id, i])) }
}

/**
 * Calcula o orçamento `id` da empresa `tenantId` e grava o resultado. `agora` e `novoId` existem para o teste; em produção são o relógio e
 * `randomUUID`.
 */
/**
 * QUEM ESCOLHEU O PEDIDO TOTAL (pedido 0034-B): o vendedor, na conversa (o id do remetente), ou o responsável, na tela (o usuário). Sem
 * escolha, o cálculo é pelo CONSUMO de cada item, o padrão. O agente nunca escolhe sozinho.
 */
export type EscolhaDoAproveitamento = { modo: 'pedido_total'; por: string } | { modo: 'consumo' }
/**
 * O MODO DO ORÇAMENTO (dono do produto, 02/12/2026, pedido 0106): APROVEITAMENTO (o consumo de cada item, o padrão) ou BARRA INTEIRA (as barras inteiras
 * do pedido, origem `pedido_total`). A marca é do ORÇAMENTO: o recálculo sem escolha MANTÉM o modo gravado — só a escolha dita (na tela ou pelo vendedor)
 * troca. Sem marca gravada, o padrão.
 */
export async function modoGravadoDoOrcamento(tenantId: string, id: string): Promise<EscolhaDoAproveitamento | null> {
    const { data, error } = await db().from('orcamentista_orcamento').select('aproveitamento_origem, aproveitamento_por').eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (error || !data) return null
    const o = data as { aproveitamento_origem: string | null; aproveitamento_por: string | null }
    return o.aproveitamento_origem === ORIGEM_DO_PEDIDO_TOTAL && typeof o.aproveitamento_por === 'string' ? { modo: 'pedido_total', por: o.aproveitamento_por } : null
}
export const FRASE_SEM_MIGRACAO_DO_PEDIDO_TOTAL =
    'o cálculo pela barra inteira: o banco ainda não aceita o modo (a migração 20261126000001 não está aplicada). O orçamento continua como estava'

export async function calcularOrcamento(tenantId: string, id: string, agora: Date = new Date(), novoId: () => string = randomUUID,
    escolha: EscolhaDoAproveitamento | null = null): Promise<ResultadoDoCalculo> {
    // sem escolha: o modo que o orçamento já tem (0106); a escolha 'consumo' volta ao padrão
    const efetiva = escolha ?? await modoGravadoDoOrcamento(tenantId, id)
    const barraInteira = efetiva?.modo === 'pedido_total' ? efetiva : null
    const { orc, doLevantamento, fonte, custo } = await custoDeAgora(tenantId, id, barraInteira ? 'pedido_total' : 'consumo')
    if ('recusas' in custo) throw new ErroDoCalculo(custo.recusas)
    return gravarOCalculo(tenantId, id, orc, doLevantamento, fonte, custo, agora, novoId, barraInteira)
}

/**
 * O custo do orçamento `id` COMO ELE SAIRIA AGORA (a tabela vigente): só leitura — nada é gravado. Exportado para o ORIENTATIVO DE MONTAGEM
 * (22/11/2026), que roda o MESMO cálculo de novo para mostrar a linha e a Obs. do motor de cada peça (`montagemPorItem`), sem gravar nada.
 */
export async function custoDeAgora(tenantId: string, id: string, aproveitamento: Aproveitamento) {
    const orc = await lerOrcamento(tenantId, id)
    if (orc.itens.length === 0) throw new ErroDoCalculo(['os itens do orçamento: ele não tem nenhum'])
    const doLevantamento = orc.levantamento_id
        ? await lerDoLevantamento(tenantId, orc.itens.map((i) => i.levantamento_item_id).filter((x): x is string => !!x))
        : null
    const vidroCodigo = await lerVidroCodigo(tenantId, id)
    const esquadrias: EsquadriaGravada[] = orc.itens.map((i) => {
        const deOrigem = i.levantamento_item_id ? doLevantamento?.porItem.get(i.levantamento_item_id) : undefined
        return {
            ordem: i.ordem, tipologia: i.tipologia, largura_mm: i.largura_mm, altura_mm: i.altura_mm, quantidade: i.quantidade,
            cor_perfil: i.cor_perfil, vidro: i.vidro, vidro_codigo: vidroCodigo.get(i.id) ?? null,
            // o item SEPARADO num orçamento próprio (0106) não tem levantamento: as escolhas e a família são as copiadas para o item
            escolhas: deOrigem?.escolhas ?? i.escolhas ?? null, familia: deOrigem?.familia ?? i.familia ?? null,
        }
    })
    const fonte = await lerFamiliasDaEmpresa(tenantId)
    // A REGRA DO VALOR APROXIMADO (0116) SÓ LIGA com onde gravá-la: sem a tabela (a migração pendente), o componente sem preço é falta, como antes
    const sondaDoAproximado = await db().from(TABELA_DO_APROXIMADO).select('id').limit(1)
    if (sondaDoAproximado.error && !tabelaAusente(sondaDoAproximado.error)) falhou(TABELA_DO_APROXIMADO, sondaDoAproximado.error)
    const custo = await custoDoLevantamento(tenantId, fonte, { nome: orc.nome, itens: esquadrias }, aproveitamento, { aproximar: !sondaDoAproximado.error })
    return { orc, doLevantamento, fonte, custo }
}

type Lido = Awaited<ReturnType<typeof custoDeAgora>>
async function gravarOCalculo(tenantId: string, id: string, orc: Lido['orc'], doLevantamento: Lido['doLevantamento'], fonte: Lido['fonte'],
    custo: Extract<Lido['custo'], { ok: true }>, agora: Date, novoId: () => string, escolha: Extract<EscolhaDoAproveitamento, { modo: 'pedido_total' }> | null): Promise<ResultadoDoCalculo> {
    const avisos = await avisosDaTabelaCongelada(tenantId, fonte, orc.itens, custo.itens, doLevantamento?.porItem ?? new Map())
    // a falta precisa de onde ser gravada ANTES de qualquer escrita: sem a tabela, ela é recusa, como antes (nunca some em silêncio)
    if (custo.faltas.length) {
        const sonda = await db().from(TABELA_DA_FALTA).select('id').limit(1)
        if (sonda.error && tabelaAusente(sonda.error)) throw new ErroDoCalculo(custo.faltas.map((f) => f.frase))
        if (sonda.error) falhou(TABELA_DA_FALTA, sonda.error)
    }
    const ordemNoItem = new Map<number, number>()
    const faltas = custo.faltas.map((f) => {
        const ordem = (ordemNoItem.get(f.item) ?? 0) + 1
        ordemNoItem.set(f.item, ordem)
        return { ...f, orcamento_item_id: orc.itens[f.item].id, ordem }
    })

    const ordemDoAproximado = new Map<number, number>()
    const aproximados = custo.aproximados.map((a) => {
        const ordem = (ordemDoAproximado.get(a.item) ?? 0) + 1
        ordemDoAproximado.set(a.item, ordem)
        return { ...a, orcamento_item_id: orc.itens[a.item].id, ordem }
    })

    const calculo_id = novoId()
    const calculado_em = agora.toISOString()
    // 0. o cálculo de antes deixa de valer: os totais e o valor de venda ficam nulos até o passo 3
    //
    // O `valor_operacao_interna` SAI JUNTO COM A VENDA (16/11/2026). A CHECK `orcamentista_orcamento_operacao_interna_com_a_venda` exige
    // que os dois sejam nulos juntos: anular só a venda estourava com 23514 em todo orçamento que JÁ TINHA PREÇO FORMADO, e o vendedor
    // recebia "o cálculo do orçamento N falhou". Era defeito latente — o recálculo de um orçamento precificado nunca passava —, e só
    // apareceu quando o cálculo de outra versão (20261116000002) passou a forçar a atualização em vez de reenviar o arquivo velho.
    // Medido em produção em 16/11/2026, no orçamento 6 da De Paula, duas vezes (13:24:13 e 13:25:25 UTC).
    //
    // O MODO DO APROVEITAMENTO vai JÁ AQUI (pedido 0034-B): sem a migração 20261126000001, a CHECK recusa o pedido total (23514) ANTES de
    // qualquer escrita, e o vendedor ou o responsável lê a falta nomeada — o orçamento fica como estava
    const aproveitamento = escolha
        ? { aproveitamento_modo: MODO_DO_PEDIDO_TOTAL, aproveitamento_origem: ORIGEM_DO_PEDIDO_TOTAL, aproveitamento_motivo: MOTIVO_DO_PEDIDO_TOTAL, aproveitamento_por: escolha.por }
        : { aproveitamento_modo: MODO_DO_FALLBACK, aproveitamento_origem: ORIGEM_DO_FALLBACK, aproveitamento_motivo: MOTIVO_DO_FALLBACK, aproveitamento_por: null as string | null }
    {
        const { data, error } = await db().from(TABELA_DO_ORCAMENTO)
            .update({ valor_total_bruto: null, valor_total_liquido: null, valor_venda: null, valor_operacao_interna: null, ...aproveitamento, atualizado_em: calculado_em })
            .eq('tenant_id', tenantId).eq('id', id).select('id')
        if (error && escolha && error.code === '23514') throw new ErroDoCalculo([FRASE_SEM_MIGRACAO_DO_PEDIDO_TOTAL])
        if (error) falhou(TABELA_DO_ORCAMENTO, error)
        if (!data || data.length !== 1) throw new Error(`${TABELA_DO_ORCAMENTO}: o orçamento ${id} não foi atingido ao anular os totais; nada foi gravado`)
    }
    // 1. o material, com o cálculo novo
    const linhas = custo.itens.flatMap((c, k) => c.materiais.map((m) => ({ tenant_id: tenantId, orcamento_item_id: orc.itens[k].id, calculo_id, ...m })))
    let fotografia_da_resolucao: 'gravada' | 'sem_migracao' = 'gravada'
    if (linhas.length) {
        const { error } = await db().from(TABELA_DO_MATERIAL).insert(linhas)
        // A DEFESA QUE NÃO DEPENDE DA ORDEM (`migracao.md`, Parte I): sem a 20261112000006, faltam SÓ as colunas da resolução e do caminho. Se
        // todo o material é de perfil (o único caminho de antes), ele é gravado sem elas, e o resultado diz; com insumo ou vidro, recusa —
        // gravados sem o caminho, eles se leriam como perfil. Qualquer outra falta continua sendo a recusa de sempre
        if (error && colunaAusente(error) && COLUNAS_DA_RESOLUCAO.some((c) => (error.message ?? '').includes(c))) {
            if (linhas.some((l) => l.caminho !== 'perfil')) throw new ErroDoCalculo([FRASE_SEM_MIGRACAO_DOS_CAMINHOS])
            const semAsTres = linhas.map(({ codigo_na_tabela: _c, resolucao: _r, caminho: _k, ...resto }) => { void _c; void _r; void _k; return resto })
            const outra = await db().from(TABELA_DO_MATERIAL).insert(semAsTres)
            if (outra.error) falhou(TABELA_DO_MATERIAL, outra.error)
            fotografia_da_resolucao = 'sem_migracao'
        } else if (error) falhou(TABELA_DO_MATERIAL, error)
    }
    // 1a. AS PEÇAS DO CORTE, com o mesmo cálculo (16/11/2026): só INSERT, como o material. Sem a tabela (a 20261117000001 pendente), o cálculo
    // segue — o preço não depende delas — e o resultado diz; qualquer outro erro é a recusa de sempre
    const pecas = custo.pecasPorItem.flatMap((ps, k) => ps.map((p, j) => ({
        tenant_id: tenantId, orcamento_item_id: orc.itens[k].id, calculo_id, ordem: j + 1,
        perfil: cabe(p.perfil, 60), codigo: cabe(p.codigo, 60), descricao: p.descricao === null || p.descricao.trim() === '' ? null : cabe(p.descricao, 300),
        comprimento_mm: p.comprimento_mm, quantidade_por_esquadria: p.quantidade_por_esquadria, quantidade: p.quantidade,
        corte: p.corte === null || p.corte.trim() === '' ? null : cabe(p.corte, 30), posicao: p.posicao === null || p.posicao.trim() === '' ? null : cabe(p.posicao, 30),
        comprimento_barra_mm: p.comprimento_barra_mm, serra_mm: p.serra_mm,
    })))
    let pecas_do_corte: 'gravadas' | 'sem_migracao' = 'gravadas'
    if (pecas.length) {
        const { error } = await db().from(TABELA_DA_PECA).insert(pecas)
        if (error && tabelaAusente(error)) pecas_do_corte = 'sem_migracao'
        else if (error) throw new Error(`${TABELA_DA_PECA}: ${error.message}`)
    }
    // 1b. as faltas, com o mesmo cálculo: o que ficou fora do custo, nomeado
    if (faltas.length) {
        const { error } = await db().from(TABELA_DA_FALTA).insert(faltas.map((f) => ({
            tenant_id: tenantId, orcamento_item_id: f.orcamento_item_id, calculo_id, ordem: f.ordem, caminho: f.caminho,
            codigo_do_motor: cabe(f.codigo_do_motor, 60), descricao_do_motor: f.descricao_do_motor === null ? null : cabe(f.descricao_do_motor, 300),
            cor: f.cor === null ? null : cabe(f.cor, 80), tipologia: cabe(f.tipologia || '(sem tipologia)', 60), esquadria: f.esquadria,
            motivo: f.motivo, frase: cabe(f.frase, 1000), candidatas: f.candidatas,
        })))
        if (error) falhou(TABELA_DA_FALTA, error)
    }
    // 1c. os valores aproximados, com o mesmo cálculo (0116): o que entrou com o preço do mais próximo, nomeado — nunca em silêncio
    if (aproximados.length) {
        const { error } = await db().from(TABELA_DO_APROXIMADO).insert(aproximados.map((a) => ({
            tenant_id: tenantId, orcamento_item_id: a.orcamento_item_id, calculo_id, ordem: a.ordem, caminho: a.caminho,
            codigo_do_motor: cabe(a.codigo_do_motor, 60), descricao_do_motor: a.descricao_do_motor === null ? null : cabe(a.descricao_do_motor, 300),
            cor: a.cor === null ? null : cabe(a.cor, 80), tipologia: cabe(a.tipologia || '(sem tipologia)', 60), esquadria: a.esquadria,
            regra: a.regra, codigo_usado: cabe(a.codigo_usado, 60), descricao_usada: a.descricao_usada === null ? null : cabe(a.descricao_usada, 300),
            valor_usado: a.valor_usado, frase: cabe(a.frase, 1000),
        })))
        if (error) falhou(TABELA_DO_APROXIMADO, error)
    }
    // 2. cada item aponta o cálculo e guarda os valores — conferido pela contagem atingida
    const itens = custo.itens.map((c, k) => {
        const { materiais: _materiais, ...valores } = c
        void _materiais
        return { id: orc.itens[k].id, ordem: orc.itens[k].ordem, ...valores }
    })
    // A FAMÍLIA COM QUE CADA ITEM FOI CALCULADO (20261113000002): é ela que o "sim" sem mudança compara com a do levantamento (nulo = diferente)
    const familiaDoItem = new Map(orc.itens.map((i) => {
        const f = i.levantamento_item_id ? doLevantamento?.porItem.get(i.levantamento_item_id)?.familia : null
        return [i.id, typeof f === 'string' && f.trim() !== '' ? f.trim() : null] as const
    }))
    for (const it of itens) {
        const { id: idDoItem, ordem: _ordem, ...valores } = it
        void _ordem
        const { data, error } = await db().from(TABELA_DO_ITEM)
            .update({ calculo_id, calculado_em, familia: familiaDoItem.get(idDoItem) ?? null, ...Object.fromEntries(PERCENTUAIS.map((p) => [p, valores[p]])),
                custo_bruto_materiais: valores.custo_bruto_materiais, custo_liquido_materiais: valores.custo_liquido_materiais,
                tempo_fabricacao_min: valores.tempo_fabricacao_min, valor_minuto: valores.valor_minuto, custo_fabricacao: valores.custo_fabricacao,
                custo_liquido_total: valores.custo_liquido_total, atualizado_em: calculado_em })
            .eq('tenant_id', tenantId).eq('orcamento_id', id).eq('id', idDoItem).select('id')
        if (error) falhou(TABELA_DO_ITEM, error)
        if (!data || data.length !== 1) throw new Error(`${TABELA_DO_ITEM}: o item ${idDoItem} não foi atualizado (o cálculo ${calculo_id} ficou gravado no material)`)
    }
    // 3. o orçamento: o modo do pedido e os totais (o bruto é o dos materiais mais a fabricação; o líquido, a soma dos totais dos itens)
    const valor_total_bruto = custo.itens.reduce((t, c) => t + c.custo_bruto_materiais + (c.custo_fabricacao ?? 0), 0)
    const valor_total_liquido = custo.itens.reduce((t, c) => t + c.custo_liquido_total, 0)
    const doOrcamento = {
        ...aproveitamento,
        valor_total_bruto, valor_total_liquido, atualizado_em: calculado_em,
    }
    // A VERSÃO DAS REGRAS DE CUSTO (16/11/2026): é ela que faz o "sim sem mudança" perceber que um cálculo de antes ficou obsoleto.
    // Sem a coluna (a 20261116000002 pendente), o cálculo grava o resto e segue — a versão volta a ficar nula, e o orçamento recalcula
    // no próximo pedido, que é o lado seguro da falta.
    let { data, error } = await db().from(TABELA_DO_ORCAMENTO)
        .update({ ...doOrcamento, calculo_versao: VERSAO_DO_CALCULO })
        .eq('tenant_id', tenantId).eq('id', id).select('id')
    if (error && colunaAusente(error) && (error.message ?? '').includes('calculo_versao')) {
        ;({ data, error } = await db().from(TABELA_DO_ORCAMENTO).update(doOrcamento).eq('tenant_id', tenantId).eq('id', id).select('id'))
    }
    if (error) falhou(TABELA_DO_ORCAMENTO, error)
    if (!data || data.length !== 1) throw new Error(`${TABELA_DO_ORCAMENTO}: o orçamento ${id} não foi atualizado (os itens já apontam o cálculo ${calculo_id})`)
    return { calculo_id, calculado_em, itens, valor_total_bruto, valor_total_liquido, avisos, fotografia_da_resolucao, faltas, parcial: faltas.length > 0, aproximados, pecas_do_corte }
}

/** O código do vidro ESCOLHIDO de cada item (20261112000006); sem a coluna, nenhum foi escolhido e o vidro vai pelo texto. */
async function lerVidroCodigo(tenantId: string, orcamentoId: string): Promise<Map<string, string | null>> {
    const { data, error } = await db().from(TABELA_DO_ITEM).select('id, vidro_codigo').eq('tenant_id', tenantId).eq('orcamento_id', orcamentoId).is('removido_em', null)
    if (error && colunaAusente(error)) return new Map()
    if (error) falhou(TABELA_DO_ITEM, error)
    return new Map(((data ?? []) as Array<{ id: string; vidro_codigo: string | null }>).map((x) => [x.id, x.vidro_codigo]))
}

/**
 * Os avisos da tabela congelada: para cada item cujo item de origem congelou uma tabela que não está entre as vigentes da família dele, as linhas
 * dessa tabela para os códigos do item, e a frase. Só lê; nada aqui muda o cálculo nem é gravado.
 */
async function avisosDaTabelaCongelada(
    tenantId: string, fonte: Awaited<ReturnType<typeof lerFamiliasDaEmpresa>>, itensDoOrcamento: ReadonlyArray<{ ordem: number; levantamento_item_id: string | null }>,
    custos: readonly CustoDoItem[], porItem: ReadonlyMap<string, { familia: unknown; tabela_id: string | null }>,
): Promise<string[]> {
    void tenantId
    const vigentesDa = new Map(('familias' in fonte ? fonte.familias : []).map((f) => [f.familia, f.tabelasDePreco]))
    const itens = itensDoOrcamento.map((i, k) => {
        const origem = i.levantamento_item_id ? porItem.get(i.levantamento_item_id) : undefined
        return { ordem: i.ordem, tabelaCongelada: origem?.tabela_id ?? null, tabelasVigentes: vigentesDa.get(String(origem?.familia ?? '')) ?? [], materiais: custos[k].materiais }
    })
    const divergentes = itens.filter((i) => i.tabelaCongelada !== null && !i.tabelasVigentes.includes(i.tabelaCongelada))
    if (divergentes.length === 0) return []
    const congeladas = new Map<string, LinhaDaTabelaCongelada[]>()
    for (const t of new Set(divergentes.map((i) => i.tabelaCongelada as string))) {
        // o item JÁ RESOLVIDO, pelo código dele na tabela (a fotografia, 12/11/2026): reler a mesma linha, nunca resolver de novo
        const codigos = [...new Set(divergentes.filter((i) => i.tabelaCongelada === t).flatMap((i) => i.materiais.map((m) => m.codigo_na_tabela)))]
        const { data, error } = await db().from('orcamentista_tabela_item').select(`codigo, valor_barra_interno, ${PERCENTUAIS.join(', ')}`).eq('tabela_id', t).in('codigo', codigos)
        if (error) falhou('orcamentista_tabela_item', error)
        congeladas.set(t, (data ?? []) as LinhaDaTabelaCongelada[])
    }
    const ids = [...new Set(divergentes.flatMap((i) => [i.tabelaCongelada as string, ...i.tabelasVigentes]))]
    const { data: tabelas, error } = await db().from('orcamentista_tabela').select('id, arquivo_nome').in('id', ids)
    if (error) falhou('orcamentista_tabela', error)
    const nomes = new Map(((tabelas ?? []) as Array<{ id: string; arquivo_nome: string }>).map((t) => [t.id, t.arquivo_nome]))
    return avisosDeDivergencia(divergentes, congeladas, nomes)
}

/** Uma falta que o cálculo VIGENTE de um item nomeou (`orcamentista_orcamento_falta`). */
export type FaltaNomeada = { caminho: string; codigo_do_motor: string; cor: string | null; frase: string; esquadria: number }
/** A identidade do código que faltou: o caminho, o código do motor e a cor, como a falta os grava (aparados como a CHECK aceita). */
const chaveDaFalta = (f: { caminho: string; codigo_do_motor: string; cor: string | null }) =>
    `${f.caminho}|${cabe(f.codigo_do_motor, 60)}|${f.cor === null ? '' : cabe(f.cor, 80)}`
export type FaltaDoParcial = { parcial: false } | { parcial: true; nomeadas: number; continuam: FaltaNomeada[]; recusas: string[] }
/**
 * O ORÇAMENTO PARCIAL NO "SIM" SEM MUDANÇA (dono do produto, 13/11/2026): "Orçamento COMPLETO é fotografia: preço novo na tabela não reprecifica,
 * nunca. Orçamento PARCIAL não é fotografia acabada: ele é um orçamento com falta NOMEADA pendente." SÓ LEITURA: as faltas que o cálculo
 * VIGENTE de cada item ativo nomeou, e quais delas CONTINUAM no custo de agora (o mesmo caminho do cálculo, sem gravar nada).
 *   - `parcial: false`: nenhuma falta nomeada no cálculo vigente (ou a tabela das faltas não existe) — o orçamento é fotografia;
 *   - `continuam` vazia e `recusas` vazia: TODOS os códigos nomeados têm preço agora — quem chama recalcula;
 *   - senão, o que continua faltando, nomeado; com `recusas`, o custo de agora nem saiu, e todas as nomeadas continuam.
 */
export async function faltaDoParcial(tenantId: string, id: string): Promise<FaltaDoParcial> {
    const it = await db().from(TABELA_DO_ITEM).select('id, calculo_id').eq('tenant_id', tenantId).eq('orcamento_id', id).is('removido_em', null)
    if (it.error) falhou(TABELA_DO_ITEM, it.error)
    const vigente = new Map(((it.data ?? []) as Array<{ id: string; calculo_id: string | null }>).filter((x) => x.calculo_id).map((x) => [x.id, x.calculo_id]))
    if (vigente.size === 0) return { parcial: false }
    const f = await db().from(TABELA_DA_FALTA).select('orcamento_item_id, calculo_id, caminho, codigo_do_motor, cor, frase, esquadria')
        .eq('tenant_id', tenantId).in('orcamento_item_id', [...vigente.keys()])
    if (f.error && tabelaAusente(f.error)) return { parcial: false }
    if (f.error) falhou(TABELA_DA_FALTA, f.error)
    // só as do cálculo VIGENTE de cada item: a falta de um cálculo de antes já foi substituída
    const nomeadas = ((f.data ?? []) as Array<FaltaNomeada & { orcamento_item_id: string; calculo_id: string }>)
        .filter((x) => vigente.get(x.orcamento_item_id) === x.calculo_id)
        .map(({ caminho, codigo_do_motor, cor, frase, esquadria }) => ({ caminho, codigo_do_motor, cor, frase, esquadria }))
    if (nomeadas.length === 0) return { parcial: false }
    const { custo } = await custoDeAgora(tenantId, id, 'consumo')
    if ('recusas' in custo) return { parcial: true, nomeadas: nomeadas.length, continuam: nomeadas, recusas: custo.recusas }
    const faltamAgora = new Set(custo.faltas.map(chaveDaFalta))
    return { parcial: true, nomeadas: nomeadas.length, continuam: nomeadas.filter((x) => faltamAgora.has(chaveDaFalta(x))), recusas: [] }
}
