/**
 * A TRAVESSIA do levantamento para o orçamento I.A. (dono do produto, 10/11/2026): o levantamento COMPLETO vira um `orcamentista_orcamento`
 * do agente, com um item por item do levantamento. Dois gatilhos, ESTE código: o "sim" da confirmação na conversa e a ação manual da seção
 * Orçamentos I.A. (um levantamento por vez, o selecionado).
 *
 * O que vai, e de onde:
 *   - o orçamento: `origem = 'agente'`, `levantamento_id` = a origem, `nome` = o nome do levantamento, `criado_por` NULO (a CHECK
 *     `orcamentista_orcamento_origem_amarrada`: o do agente não tem autor humano — por isso a ação manual também não grava quem clicou);
 *   - CONGELADO, nunca relido depois — SÓ o que muda preço, e todos já têm coluna: `comissao_percentual`, `comissao_modo`,
 *     `reserva_tecnica_percentual`, `reserva_tecnica_responsavel`, `lucro_projetado_percentual`;
 *   - o APROVEITAMENTO é do orçamento, não do levantamento (dono do produto, 10/11/2026): primeiro a base de conhecimento; sem resposta, o
 *     fallback SEM, origem `fallback_barra_inteira`, com o motivo, e sem autor. Medido em 10/11/2026: a base não tem o campo do modo em
 *     nenhuma das quatro tabelas (esquadrias base, padrão, base de conhecimento, nicho) — ela não responde, e o fallback é o que vale;
 *   - os itens: `levantamento_item_id`, a ordem, `tipologia`, `largura_mm`, `altura_mm`, `quantidade`, `cor_perfil`, `vidro`, `ambientes` e
 *     `escolhas`, como estão no levantamento;
 *   - NÃO forma preço: `valor_venda` e `valor_operacao_interna` ficam nulos; o custo é o "Calcular" (`calcularOrcamento`).
 *
 * O CLIENTE E O VENDEDOR NÃO SÃO COPIADOS (dono do produto, 10/11/2026): a tela os lê do levantamento, por `levantamento_id`, no mesmo tenant;
 * o congelamento do que o cliente recebeu é o arquivo "Orçamento" (`orcamentista_orcamento_arquivo`, com o sha256).
 *
 * VAZIO NÃO É ZERO: o percentual que o levantamento não tem nasce NULO no orçamento, e a falta é nomeada (`faltasDoCongelado`) — nada é lido
 * do tenant, nada vira 0. IDEMPOTENTE por levantamento: o orçamento que já existe (o índice `orcamentista_orcamento_um_por_levantamento`) é
 * recusa que diz qual é — salvo o que existe SEM nenhum item (a travessia interrompida entre as duas escritas), que recebe os itens agora.
 * ISOLAMENTO: toda leitura e escrita leva o `tenant_id` do chamador; o levantamento de outra empresa é "não encontrado". NADA no levantamento
 * é alterado: esta travessia só lê `orcamentista_levantamento` e `orcamentista_levantamento_item`.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { separarBloco } from './bloco-da-falta'
import { ErroNaoEncontrado, ErroSemMigracao, TABELA_DO_ITEM, TABELA_DO_ORCAMENTO, tabelaAusente } from './orcamentos-ia'
import { lerPerfilDoVendedor, lerPerfisDoVendedor } from './arquivo-do-levantamento'
import { perfilComum, type PerfilDoVendedor } from './dados-do-levantamento'
import { EXPLICACAO_DO_MODO, PELA_BARRA_INTEIRA, PELO_CONSUMO } from './modo-do-custo'
import { calcularOrcamento, type EscolhaDoAproveitamento, ErroDoCalculo, faltaDoParcial, type FaltaDoParcial } from './orcamento-calculado'
import { VERSAO_DO_CALCULO } from './custo-do-orcamento'
import type { ResultadoDaEtapa } from './cadeia-do-sim'
import { fraseDoArquivoQueNaoChegou } from './arquivo-que-nao-chegou'
import { numeroExibido } from './numero-do-orcamento'
import { siglasDasFamilias } from './numero-do-orcamento-servidor'
import {
    CABECALHO_SINCRONIZADO, condicoesDoOrcamento, diferencaDoOrcamento, ESTADO_COMPLETO, ErroDaTravessia, ErroJaAtravessado, ErroOrcamentoArquivado, faltasDoCongelado, fraseDoOrcamentoDeAntes, orcamentoDaFamilia, origemNaTela, separarPorFamilia, planoDaTravessia, PERCENTUAIS_COM_ZERO,
    type ClienteDoLevantamento, type ItemAtivoDoOrcamento, type ItemDaTravessia, type ItemDoLevantamentoNaTravessia, type LevantamentoNaTravessia, type ModoDaBase,
    type OrcamentoDaTravessia, type OrcamentoExistente, type OrigensDosPercentuais, type PercentualComZero, type PercentualNaTela,
} from './travessia-do-levantamento-plano'

export * from './travessia-do-levantamento-plano'

const TENTATIVAS_DO_NUMERO = 5
const numeroOuNulo = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null
    const n = Number(v)
    return Number.isFinite(n) ? n : null
}
const textoOuNulo = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

// ── A ESCRITA ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any
function falhou(tabela: string, error: { code?: string; message: string }): never {
    if (tabelaAusente(error)) throw new ErroSemMigracao()
    throw new Error(`${tabela}: ${error.message}`)
}
const COLUNAS_DO_LEVANTAMENTO = 'id, tenant_id, numero, nome, estado, comissao_percentual, comissao_modo, reserva_tecnica_percentual, reserva_tecnica_responsavel, lucro_projetado_percentual, vendedor_employee_id'
const COLUNAS_DO_ITEM_DO_LEVANTAMENTO = 'id, ordem, tipologia, largura_mm, altura_mm, quantidade, cor_perfil, vidro, ambientes, escolhas, familia'
/**
 * Os índices que fazem a unicidade no banco: o de antes (um por levantamento, sai na 20261123000003, depois do merge) e o novo (um por
 * levantamento E família, 20261123000002). A violação de qualquer um é a segunda travessia que perdeu a corrida.
 */
const INDICES_DA_TRAVESSIA = ['orcamentista_orcamento_um_por_levantamento', 'orcamentista_orcamento_um_por_familia'] as const

/**
 * O modo de aproveitamento da base de conhecimento para o orçamento. A base NÃO tem o campo hoje (medido em 10/11/2026): não há o que ler,
 * e a resposta é nula — o fallback. Quando o campo existir, é aqui que ele é lido; nunca um nome de chave inventado antes.
 */
export async function modoDaBaseDeConhecimento(_tenantId: string): Promise<ModoDaBase> {
    void _tenantId
    return null
}

export type ResultadoDaTravessia = { orcamento: { id: string; numero: number }; familia: string; itens: number; faltas: string[]; retomada: boolean; origens: OrigensDosPercentuais }

/** Os orçamentos que já existem para o levantamento (um por família; o de antes, com a família nula), com quantos itens cada um tem. */
async function orcamentosDoLevantamento(tenantId: string, levantamentoId: string): Promise<OrcamentoExistente[]> {
    const { data, error } = await db().from(TABELA_DO_ORCAMENTO).select('id, numero, familia').eq('tenant_id', tenantId).eq('levantamento_id', levantamentoId)
    if (error) falhou(TABELA_DO_ORCAMENTO, error)
    const orcs = (data ?? []) as Array<{ id: string; numero: number; familia?: string | null }>
    if (orcs.length === 0) return []
    // TODOS os itens, os removidos também (medido pela mutação L5, 13/11/2026): esta contagem só reconhece a travessia que parou entre as duas
    // escritas — o orçamento SEM item nenhum. O orçamento com todos os itens removidos é um orçamento real: vai à ATUALIZAÇÃO (que confere o
    // arquivado, relê os percentuais e avisa da edição manual), nunca à retomada, que só insere
    const r = await db().from(TABELA_DO_ITEM).select('id, orcamento_id').eq('tenant_id', tenantId).in('orcamento_id', orcs.map((o) => o.id))
    if (r.error) falhou(TABELA_DO_ITEM, r.error)
    const itens = (r.data ?? []) as Array<{ orcamento_id: string }>
    return orcs.map((o) => ({ id: o.id, numero: Number(o.numero), familia: textoOuNulo(o.familia), itens: itens.filter((i) => i.orcamento_id === o.id).length }))
}

/** A segunda família de um levantamento enquanto o banco ainda tem o índice de antes (um orçamento por levantamento). */
export const fraseDoIndiceDeAntes = (familia: string) =>
    `o orçamento da família ${familia}: o banco ainda aceita um orçamento só por levantamento (falta aplicar a migração 20261123000003)`

/** O levantamento separado por família, com os orçamentos que já existem: o que a travessia manual e o "sim" percorrem. */
async function familiasDoLevantamento(tenantId: string, levantamentoId: string) {
    const lido = await lerPlanoDoLevantamento(tenantId, levantamentoId)
    const sep = separarPorFamilia(lido.plano.itens, lido.familias)
    if ('recusas' in sep) throw new ErroDaTravessia(sep.recusas)
    const existentes = await orcamentosDoLevantamento(tenantId, levantamentoId)
    const chaves = sep.grupos.map((g) => g.familia)
    return {
        ...lido,
        grupos: sep.grupos.map((g) => {
            const e = orcamentoDaFamilia(existentes, g.familia, chaves)
            if (e !== null && 'recusa' in e) throw new ErroDaTravessia([e.recusa])
            const daFamilia = comAsDaFamilia(lido.plano, lido.lev, lido.perfis, g.familia)
            return { familia: g.familia, plano: { ...daFamilia, itens: g.itens, orcamento: { ...daFamilia.orcamento, familia: g.familia } }, existente: e as OrcamentoExistente | null }
        }),
    }
}

async function gravarItens(tenantId: string, orcamentoId: string, itens: readonly ItemDaTravessia[]) {
    if (itens.length === 0) return
    const { error } = await db().from(TABELA_DO_ITEM).insert(itens.map((i) => ({ ...i, tenant_id: tenantId, orcamento_id: orcamentoId })))
    if (error) falhou(TABELA_DO_ITEM, error)
}

/**
 * Atravessa o levantamento `levantamentoId` da empresa `tenantId`: UM ORÇAMENTO POR FAMÍLIA (dono do produto, 23/11/2026), cada um com o seu
 * número próprio e a família gravada. Recusa nomeada (`ErroDaTravessia`), já atravessado (`ErroJaAtravessado`: TODAS as famílias já têm o seu),
 * ou os orçamentos criados (a família nova num levantamento já atravessado ganha o dela). Só LÊ o levantamento; só ESCREVE em
 * `orcamentista_orcamento` e `orcamentista_orcamento_item`.
 */
export async function atravessarLevantamento(tenantId: string, levantamentoId: string): Promise<ResultadoDaTravessia[]> {
    const { lev, grupos } = await familiasDoLevantamento(tenantId, levantamentoId)
    const criados: ResultadoDaTravessia[] = []
    for (const g of grupos) {
        if (g.existente && g.existente.itens > 0) continue
        criados.push(await criarOuRetomar(tenantId, levantamentoId, lev, g.familia, g.plano, g.existente, grupos.map((x) => x.familia)))
    }
    if (criados.length === 0) {
        const primeiro = grupos[0].existente as OrcamentoExistente
        throw new ErroJaAtravessado(lev.numero, primeiro.id, primeiro.numero)
    }
    return criados
}

/** O levantamento lido e o PLANO dele (o que a primeira travessia grava), e a família de cada item — o mesmo para criar e para atualizar. */
async function lerPlanoDoLevantamento(tenantId: string, levantamentoId: string) {
    const { data: lev, error } = await db().from('orcamentista_levantamento').select(COLUNAS_DO_LEVANTAMENTO).eq('tenant_id', tenantId).eq('id', levantamentoId).maybeSingle()
    if (error) falhou('orcamentista_levantamento', error)
    if (!lev || lev.tenant_id !== tenantId) throw new ErroNaoEncontrado()
    const lerItens = (colunas: string) => db().from('orcamentista_levantamento_item').select(colunas).eq('tenant_id', tenantId).eq('levantamento_id', levantamentoId)
    // o código do vidro ESCOLHIDO (20261112000006) viaja junto; sem a coluna, nenhum foi escolhido
    let r = await lerItens(`${COLUNAS_DO_ITEM_DO_LEVANTAMENTO}, vidro_codigo`)
    if (r.error && (r.error.code === '42703' || r.error.code === 'PGRST204')) r = await lerItens(COLUNAS_DO_ITEM_DO_LEVANTAMENTO)
    if (r.error) falhou('orcamentista_levantamento_item', r.error)
    const vidroCodigo = new Map(((r.data ?? []) as Array<{ id: string; vidro_codigo?: string | null }>).flatMap((i) => (textoOuNulo(i.vidro_codigo) ? [[i.id, textoOuNulo(i.vidro_codigo) as string]] : [])))
    // a pré-definição de contexto da base (o perfil do vendedor em CADA FAMÍLIA do levantamento, 04/12/2026), lida no tenant do chamador — o (b) da
    // regra do zero. O plano do levantamento inteiro usa o comum às famílias; o orçamento de cada família troca pelas condições dela (`comAsDaFamilia`)
    const familiasDosItens = ((r.data ?? []) as Array<{ familia?: unknown }>).map((i) => textoOuNulo(i.familia))
    const perfis = await lerPerfisDoVendedor(tenantId, textoOuNulo(lev.vendedor_employee_id), familiasDosItens)
    const plano = planoDaTravessia(lev as LevantamentoNaTravessia, (r.data ?? []) as ItemDoLevantamentoNaTravessia[], await modoDaBaseDeConhecimento(tenantId), perfilComum(perfis, familiasDosItens))
    // `'recusas' in`, e não `ok`: com `strictNullChecks: false` (o tsconfig daqui) o tsc não estreita a união pelo booleano
    if ('recusas' in plano) throw new ErroDaTravessia(plano.recusas)
    // a coluna só vai no INSERT quando algum item tem o código: sem escolha, o insert é o de antes (e não depende da migração)
    if (vidroCodigo.size) plano.itens = plano.itens.map((i) => ({ ...i, vidro_codigo: vidroCodigo.get(String(i.levantamento_item_id)) ?? null }))
    const familias = new Map(((r.data ?? []) as Array<{ id: string; familia?: unknown }>).map((i) => [String(i.id), textoOuNulo(i.familia)]))
    return { lev: lev as LevantamentoNaTravessia, plano, familias, temVidroCodigo: vidroCodigo.size > 0, perfis }
}

/** O plano com as condições comerciais da FAMÍLIA (o perfil do vendedor nela): o orçamento, as origens e as faltas. Sem família, o plano como veio. */
function comAsDaFamilia<P extends { orcamento: OrcamentoDaTravessia; origens: OrigensDosPercentuais; faltas: string[] }>(
    plano: P, lev: LevantamentoNaTravessia, perfis: ReadonlyMap<string, PerfilDoVendedor>, familia: string | null,
): P {
    if (familia === null) return plano
    const c = condicoesDoOrcamento(lev, perfis.get(familia) ?? null)
    return { ...plano, orcamento: { ...plano.orcamento, ...c.campos }, origens: c.origens, faltas: c.faltas }
}

type PlanoDaFamilia = Awaited<ReturnType<typeof lerPlanoDoLevantamento>>['plano'] & { orcamento: { familia: string } }
async function criarOuRetomar(
    tenantId: string, levantamentoId: string, lev: LevantamentoNaTravessia, familia: string,
    plano: PlanoDaFamilia, existente: OrcamentoExistente | null, familiasDoLevantamento: readonly string[],
): Promise<ResultadoDaTravessia> {
    if (existente) {
        // a travessia que parou entre as duas escritas: o orçamento existe sem item nenhum, e recebe os itens agora
        await gravarItens(tenantId, existente.id, plano.itens)
        return { orcamento: { id: existente.id, numero: existente.numero }, familia, itens: plano.itens.length, faltas: plano.faltas, retomada: true, origens: plano.origens }
    }
    for (let tentativa = 1; tentativa <= TENTATIVAS_DO_NUMERO; tentativa++) {
        const { data: ultimo, error: e1 } = await db().from(TABELA_DO_ORCAMENTO).select('numero').eq('tenant_id', tenantId).order('numero', { ascending: false }).limit(1)
        if (e1) falhou(TABELA_DO_ORCAMENTO, e1)
        const numero = (((ultimo ?? []) as Array<{ numero: number }>)[0]?.numero ?? 0) + 1
        const { data: criado, error: e2 } = await db().from(TABELA_DO_ORCAMENTO).insert({ ...plano.orcamento, numero }).select('id, numero').single()
        if (!e2) {
            try {
                await gravarItens(tenantId, criado.id, plano.itens)
            } catch (e) {
                throw new Error(`o orçamento ${criado.numero} foi criado sem os itens (atravesse de novo para gravá-los): ${e instanceof Error ? e.message : e}`)
            }
            return { orcamento: { id: criado.id, numero: criado.numero }, familia, itens: plano.itens.length, faltas: plano.faltas, retomada: false, origens: plano.origens }
        }
        if (e2.code === '23505' && INDICES_DA_TRAVESSIA.some((x) => `${e2.message} ${e2.details ?? ''}`.includes(x))) {
            const outro = orcamentoDaFamilia(await orcamentosDoLevantamento(tenantId, levantamentoId), familia, familiasDoLevantamento)
            if (outro !== null && 'recusa' in outro) throw new ErroDaTravessia([outro.recusa])
            if (outro) throw new ErroJaAtravessado(lev.numero, (outro as OrcamentoExistente).id, (outro as OrcamentoExistente).numero)
            // o índice DE ANTES ainda no banco (a 20261123000003 entra depois do merge): a segunda família não cabe — recusa nomeada, nunca "falhou"
            if (`${e2.message} ${e2.details ?? ''}`.includes(INDICES_DA_TRAVESSIA[0])) throw new ErroDaTravessia([fraseDoIndiceDeAntes(familia)])
        }
        if (e2.code === '23505' && tentativa < TENTATIVAS_DO_NUMERO) continue
        falhou(TABELA_DO_ORCAMENTO, e2)
    }
    throw new Error(`${TABELA_DO_ORCAMENTO}: o número não foi reservado em ${TENTATIVAS_DO_NUMERO} tentativas`)
}

/** Os levantamentos COMPLETOS da empresa, com os orçamentos de cada um (um por família; vazio quando ainda não atravessou) — para a ação manual. */
export async function levantamentosParaAtravessar(tenantId: string): Promise<Array<{ id: string; numero: number; nome: string; orcamentos: Array<{ id: string; numero: number; familia: string | null }> }>> {
    const { data, error } = await db().from('orcamentista_levantamento').select('id, numero, nome').eq('tenant_id', tenantId).eq('estado', ESTADO_COMPLETO).order('numero', { ascending: false })
    if (error) falhou('orcamentista_levantamento', error)
    const levs = (data ?? []) as Array<{ id: string; numero: number; nome: string }>
    if (levs.length === 0) return []
    const o = await db().from(TABELA_DO_ORCAMENTO).select('id, numero, levantamento_id, familia').eq('tenant_id', tenantId).in('levantamento_id', levs.map((l) => l.id))
    if (o.error) falhou(TABELA_DO_ORCAMENTO, o.error)
    const orcs = ((o.data ?? []) as Array<{ id: string; numero: number; levantamento_id: string; familia?: string | null }>).sort((a, b) => a.numero - b.numero)
    return levs.map((l) => ({ ...l, orcamentos: orcs.filter((x) => x.levantamento_id === l.id).map((x) => ({ id: x.id, numero: x.numero, familia: textoOuNulo(x.familia) })) }))
}

const COLUNAS_DO_CLIENTE = 'numero, nome, telefone, email, endereco, edificacao, obs_obra, data_entrega, vendedor_nome, vendedor_employee_id'

/** O cliente do levantamento `levantamentoId`, no tenant do chamador; nulo quando não há levantamento (o orçamento manual) ou ele não é achado. */
export async function lerClienteDoLevantamento(tenantId: string, levantamentoId: string | null): Promise<ClienteDoLevantamento | null> {
    if (!levantamentoId) return null
    const { data, error } = await db().from('orcamentista_levantamento').select(COLUNAS_DO_CLIENTE).eq('tenant_id', tenantId).eq('id', levantamentoId).maybeSingle()
    if (error) falhou('orcamentista_levantamento', error)
    if (!data) return null
    const { numero, ...resto } = data as { numero: number } & Omit<ClienteDoLevantamento, 'levantamento_numero'>
    return { levantamento_numero: numero, ...resto }
}

/** As faltas do que o orçamento `id` congelou, lidas das colunas dele (nulo é falta; nunca o default). Vazia para o orçamento manual. */
export async function faltasDoOrcamento(tenantId: string, id: string): Promise<string[]> {
    const { data, error } = await db().from(TABELA_DO_ORCAMENTO).select('origem, comissao_modo').eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (error) falhou(TABELA_DO_ORCAMENTO, error)
    if (!data || data.origem !== 'agente') return []
    return faltasDoCongelado({ comissao_modo: textoOuNulo(data.comissao_modo) })
}

/**
 * Os três percentuais do orçamento do agente com a ORIGEM ao lado, derivada por comparação com o levantamento e com a pré-definição do
 * vendedor (`origemNaTela`) — sem coluna. Vazia para o orçamento manual. Tudo no tenant do chamador.
 */
export async function percentuaisDoOrcamento(tenantId: string, id: string): Promise<PercentualNaTela[]> {
    const { data: orc, error } = await db().from(TABELA_DO_ORCAMENTO).select(`origem, levantamento_id, familia, ${PERCENTUAIS_COM_ZERO.join(', ')}`)
        .eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (error) falhou(TABELA_DO_ORCAMENTO, error)
    if (!orc || orc.origem !== 'agente' || !orc.levantamento_id) return []
    const { data: lev, error: e2 } = await db().from('orcamentista_levantamento').select(`vendedor_employee_id, ${PERCENTUAIS_COM_ZERO.join(', ')}`)
        .eq('tenant_id', tenantId).eq('id', orc.levantamento_id).maybeSingle()
    if (e2) falhou('orcamentista_levantamento', e2)
    // o perfil do vendedor na FAMÍLIA deste orçamento (04/12/2026); o orçamento de antes, sem família, não tem de qual família ler
    const familia = textoOuNulo((orc as { familia?: unknown }).familia)
    const doVendedor = lev && familia ? await lerPerfilDoVendedor(tenantId, textoOuNulo(lev.vendedor_employee_id), [familia]) : null
    return PERCENTUAIS_COM_ZERO.map((campo) => ({
        campo, valor: numeroOuNulo(orc[campo]), origem: origemNaTela(orc[campo], lev?.[campo], doVendedor?.[campo]),
    }))
}

/**
 * O GATILHO DO "SIM" na conversa: atravessa, calcula e roda a ETAPA DO PREÇO (precificar, gerar o PDF, enviá-lo ao dono do levantamento —
 * `cadeia-do-sim.ts`), e devolve o que vai ao log [IA] e o texto que acompanha a resposta ao vendedor — nunca lança. "O sim do levantamento
 * dispara TUDO, sem intervenção humana" (dono do produto, 11/11/2026; a cadeia ligada em 11/11/2026, depois do relógio aprovado). A falha de um
 * passo não desfaz o anterior: fica nomeada no log, e a ação manual da seção Orçamentos I.A. retoma depois.
 */
// ── A ATUALIZAÇÃO DO ORÇAMENTO N, COM O MESMO NÚMERO (dono do produto, 13/11/2026) ─────────────────────────────────────────────────────
export type ResultadoDaAtualizacao = {
    orcamento: { id: string; numero: number; nome: string }
    /**
     * NADA MUDOU — no levantamento E nas REGRAS DE CUSTO (16/11/2026). Um orçamento calculado com uma versão anterior
     * (`calculo_versao` diferente da de hoje, ou nula) NÃO está atualizado, por mais que o levantamento esteja igual: ele recalcula.
     */
    semMudanca: boolean
    /** A versão das regras de custo com que o orçamento gravado foi calculado; nula = antes da 20261116000002, ou coluna ausente. */
    calculoDeOutraVersao: boolean
    novos: number; mudados: number; removidos: number; cabecalhoMudou: boolean
    /** A edição manual (a tela) MAIS NOVA que a última atualização foi substituída por esta — a conversa avisa, nunca em silêncio. */
    edicaoManualSubstituida: boolean
    /** 0130: o orçamento tem percentuais editados à mão (ISO de `editado_manualmente_em`): a atualização NÃO os substitui. Nulo = sem edição manual. */
    percentuaisMantidosDesde: string | null
    itens: number
    origens: OrigensDosPercentuais
}
const COLUNAS_DO_ITEM_ATIVO = 'id, levantamento_item_id, familia, ordem, tipologia, largura_mm, altura_mm, quantidade, cor_perfil, vidro, ambientes, escolhas, vidro_codigo'
/** A edição manual mais nova que a última atualização: `editado_manualmente_em` depois de `atualizado_em` (sem `atualizado_em`, ela é a mais nova). */
export const edicaoManualMaisNova = (o: { editado_manualmente_em?: unknown; atualizado_em?: unknown }) => {
    const editado = typeof o.editado_manualmente_em === 'string' ? Date.parse(o.editado_manualmente_em) : NaN
    if (!Number.isFinite(editado)) return false
    const atualizado = typeof o.atualizado_em === 'string' ? Date.parse(o.atualizado_em) : NaN
    return !Number.isFinite(atualizado) || editado > atualizado
}
/**
 * ATUALIZA o orçamento `orcamentoId` pelo levantamento — o mesmo número, nada de segundo orçamento, NADA APAGADO (zero DELETE): o item que saiu
 * do levantamento ganha a MARCA de removido; o mudado é atualizado no lugar; o acrescentado é inserido; o nome e os percentuais são RELIDOS do
 * levantamento. O "sim" SEM MUDANÇA não grava nada (`semMudanca`). O arquivado RECUSA (`ErroOrcamentoArquivado`), e continua arquivado. A
 * edição manual NÃO é apagada (nem a data nem o autor): `atualizado_em` passa a ser o mais novo, e o aviso para sozinho.
 */
export async function atualizarOrcamento(tenantId: string, levantamentoId: string, orcamentoId: string, agora: Date = new Date()): Promise<ResultadoDaAtualizacao> {
    const colunas = `id, numero, familia, deleted_at, editado_manualmente_em, atualizado_em, ${CABECALHO_SINCRONIZADO.join(', ')}`
    // sem a 20261116000002 a coluna não existe: lê-se sem ela, e a versão fica nula — "de antes", que recalcula
    let { data: orc, error } = await db().from(TABELA_DO_ORCAMENTO)
        .select(`${colunas}, calculo_versao`).eq('tenant_id', tenantId).eq('id', orcamentoId).maybeSingle()
    if (error && (error.code === '42703' || error.code === 'PGRST204')) {
        ;({ data: orc, error } = await db().from(TABELA_DO_ORCAMENTO).select(colunas).eq('tenant_id', tenantId).eq('id', orcamentoId).maybeSingle())
    }
    if (error) falhou(TABELA_DO_ORCAMENTO, error)
    if (!orc) throw new ErroNaoEncontrado()
    if (orc.deleted_at) throw new ErroOrcamentoArquivado(Number(orc.numero))
    const lido = await lerPlanoDoLevantamento(tenantId, levantamentoId)
    const { familias, temVidroCodigo } = lido
    // UM ORÇAMENTO POR FAMÍLIA (23/11/2026): o orçamento compara SÓ com os itens da família dele — os de outra família são do orçamento dela, não
    // "novos" deste. O de antes (família nula) é o do levantamento inteiro quando ele tem uma família só; com mais de uma, recusa nomeada
    const sep = separarPorFamilia(lido.plano.itens, familias)
    if ('recusas' in sep) throw new ErroDaTravessia(sep.recusas)
    const daFamilia = textoOuNulo((orc as { familia?: unknown }).familia)
    if (daFamilia === null && sep.grupos.length > 1) throw new ErroDaTravessia([fraseDoOrcamentoDeAntes(sep.grupos.map((g) => g.familia))])
    const plano = { ...comAsDaFamilia(lido.plano, lido.lev, lido.perfis, daFamilia), itens: daFamilia === null ? lido.plano.itens : (sep.grupos.find((g) => g.familia === daFamilia)?.itens ?? []) }
    const r = await db().from(TABELA_DO_ITEM).select(COLUNAS_DO_ITEM_ATIVO).eq('tenant_id', tenantId).eq('orcamento_id', orcamentoId).is('removido_em', null)
    if (r.error) falhou(TABELA_DO_ITEM, r.error)
    const ativos = (r.data ?? []) as ItemAtivoDoOrcamento[]
    const comparado = plano.itens.map((i) => ({ ...i, familia: familias.get(String(i.levantamento_item_id)) ?? null }))
    // 0130: o que o usuário editou à mão é mantido. Os percentuais (comissão, lucro, reserva técnica) vêm do levantamento SÓ no primeiro orçamento;
    // com `editado_manualmente_em`, os do orçamento valem — na comparação e na gravação. (Os tributos manuais ficam em coluna própria, que esta atualização não toca.)
    const manualDesde = textoOuNulo((orc as { editado_manualmente_em?: unknown }).editado_manualmente_em)
    const orcamentoNovo = manualDesde === null ? plano.orcamento : {
        ...plano.orcamento, ...Object.fromEntries(PERCENTUAIS_DO_ORCAMENTO.map((c) => [c, (orc as Record<string, unknown>)[c]])),
    } as typeof plano.orcamento
    const d = diferencaDoOrcamento(orc, orcamentoNovo, ativos, comparado)
    const numero = Number(orc.numero)
    // A VERSÃO DAS REGRAS DE CUSTO (16/11/2026): o levantamento igual não basta — um cálculo feito com outra versão está obsoleto e
    // refaz-se. A coluna ausente lê como nula, e nula é "de antes": recalcula, que é o lado seguro da falta.
    const calculoDeOutraVersao = textoOuNulo((orc as { calculo_versao?: unknown }).calculo_versao) !== VERSAO_DO_CALCULO
    const semMudanca = d.semMudanca && !calculoDeOutraVersao
    const resultado: ResultadoDaAtualizacao = {
        orcamento: { id: orcamentoId, numero, nome: plano.orcamento.nome }, semMudanca, calculoDeOutraVersao,
        novos: d.novos.length, mudados: d.mudados.length, removidos: d.removidos.length, cabecalhoMudou: d.cabecalhoMudou,
        edicaoManualSubstituida: false, percentuaisMantidosDesde: manualDesde, itens: plano.itens.length, origens: plano.origens,
    }
    if (semMudanca) return resultado
    const quando = agora.toISOString()
    // 1. o REMOVIDO, primeiro: a marca (nunca DELETE) — e ela libera a ordem para o item novo (o índice único é só entre os que valem)
    if (d.removidos.length) {
        const ids = d.removidos.map((x) => x.id)
        const { data: marcados, error: e } = await db().from(TABELA_DO_ITEM).update({ removido_em: quando, atualizado_em: quando })
            .eq('tenant_id', tenantId).eq('orcamento_id', orcamentoId).in('id', ids).is('removido_em', null).select('id')
        if (e) falhou(TABELA_DO_ITEM, e)
        if ((marcados ?? []).length !== ids.length) throw new Error(`${TABELA_DO_ITEM}: a marca de removido atingiu ${(marcados ?? []).length} item(ns), e devia atingir ${ids.length}`)
    }
    // 2. o MUDADO, no lugar: os mesmos campos da primeira travessia (o código do vidro sempre, para não ficar o de antes)
    for (const m of d.mudados) {
        const { data: tocados, error: e } = await db().from(TABELA_DO_ITEM).update({ ...m.item, vidro_codigo: m.item.vidro_codigo ?? null, atualizado_em: quando })
            .eq('tenant_id', tenantId).eq('orcamento_id', orcamentoId).eq('id', m.id).is('removido_em', null).select('id')
        if (e) falhou(TABELA_DO_ITEM, e)
        if ((tocados ?? []).length !== 1) throw new Error(`${TABELA_DO_ITEM}: a atualização do item ${m.item.ordem} atingiu ${(tocados ?? []).length} linha(s), e devia atingir 1`)
    }
    // 3. o ACRESCENTADO
    await gravarItens(tenantId, orcamentoId, temVidroCodigo ? d.novos : d.novos.map(({ vidro_codigo: _v, ...i }) => { void _v; return i }))
    // 4. o cabeçalho: o nome e os percentuais RELIDOS do levantamento; `atualizado_em` passa a ser o mais novo (a edição manual fica registrada)
    const cabecalho = Object.fromEntries(CABECALHO_SINCRONIZADO.map((c) => [c, orcamentoNovo[c]]))
    const { data: atingido, error: e4 } = await db().from(TABELA_DO_ORCAMENTO).update({ ...cabecalho, atualizado_em: quando })
        .eq('tenant_id', tenantId).eq('id', orcamentoId).select('id')
    if (e4) falhou(TABELA_DO_ORCAMENTO, e4)
    if ((atingido ?? []).length !== 1) throw new Error(`${TABELA_DO_ORCAMENTO}: a atualização do orçamento ${numero} atingiu ${(atingido ?? []).length} linha(s), e devia atingir 1`)
    return resultado
}

export type EtapaDoPrecoNoSim = (orcamentoId: string) => Promise<ResultadoDaEtapa>
/** O "sim" SEM MUDANÇA: manda o arquivo que JÁ existe (nada recalculado, nada gerado). `semArquivo`: não há arquivo — a atualização roda. */
export type ReenvioNoSim = (orcamento: { id: string; numero: number; nome: string }) => Promise<ResultadoDaEtapa & { semArquivo?: true }>
/**
 * `enviadoPara`: o número que recebeu o arquivo (a etapa do preço o diz). `questionamentos`: as faltas nomeadas do cálculo (12/11/2026, 4.3) —
 * a ÚNICA coisa que a conversa manda por texto quando o arquivo chegou; o resto (barras, aproveitamento, mão de obra) está no PDF.
 */
export type ResultadoDoSim = { rastro: string; paraOVendedor: string | null; enviadoPara?: string; idDoEnvio?: string | null; questionamentos?: string; aviso?: string; faltasDePreco?: { total: number; codigos: string[] } }
/** Os códigos que faltam, sem repetir (o resumo do 0061 nomeia quantos e quais). */
export const resumoDasFaltas = (faltas: ReadonlyArray<{ codigo_do_motor: string }>): { total: number; codigos: string[] } | undefined => {
    const codigos = [...new Set(faltas.map((f) => f.codigo_do_motor))]
    return codigos.length ? { total: codigos.length, codigos } : undefined
}
/**
 * O QUE O VENDEDOR RECEBE quando a cadeia PARA antes do arquivo (dono do produto, 13/11/2026): o arquivo não chegou, e por quê — a falta
 * nomeada, e nada mais. Nunca o resultado por texto (`arquivo-que-nao-chegou.ts`).
 */
const naoChegou = fraseDoArquivoQueNaoChegou
/** O orçamento arquivado: a falta nomeada, e ele continua arquivado (nada é reativado). */
export const fraseDoOrcamentoArquivado = (numero: number | string) =>
    naoChegou(null, `o orçamento ${numero} está arquivado: a atualização não foi feita, e ele continua arquivado`)
/** O "sim" sem mudança: o orçamento já está atualizado (nada recalculado), e o arquivo vai de novo, refeito agora (pedido 0037). */
export const fraseDoOrcamentoJaAtualizado = (numero: number | string) =>
    `O orçamento ${numero} já está atualizado: nada mudou no levantamento desde a última vez. O arquivo dele foi refeito agora e vai de novo.`
const PERCENTUAIS_DO_ORCAMENTO = ['comissao_percentual', 'comissao_modo', 'reserva_tecnica_percentual', 'reserva_tecnica_responsavel', 'lucro_projetado_percentual'] as const
/** 0130: os percentuais editados à mão ficam — dito com a data da edição (dd/mm hh:mm, Brasília), nunca em silêncio. */
export const fraseDosPercentuaisMantidos = (numero: number | string, editadoEm: string) => {
    const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(editadoEm))
    const g = (t: string) => p.find((x) => x.type === t)?.value ?? ''
    return `O orçamento ${numero}: percentuais mantidos (editados à mão em ${g('day')}/${g('month')} ${g('hour')}:${g('minute')}).`
}
/** A edição manual substituída — dita, nunca em silêncio. (Antes do 0130; hoje a atualização mantém os percentuais e usa `fraseDosPercentuaisMantidos`.) */
export const fraseDaEdicaoManualSubstituida = (numero: number | string) =>
    `O orçamento ${numero} tinha edição manual na seção Precificação, e ela foi substituída por esta atualização do levantamento.`
/** Os questionamentos de um orçamento PARCIAL: uma linha por código, com o que falta. Sem falta, nulo — nada a perguntar. */
export function fraseDosQuestionamentos(numero: number | string, faltas: ReadonlyArray<{ codigo_do_motor: string; frase: string; esquadria: number }>): string | null {
    if (faltas.length === 0) return null
    const { codigos, linhas } = linhasDasFaltas(faltas)
    return [`O orçamento ${numero} saiu PARCIAL — ${codigos > 1 ? `faltam ${codigos} valores` : 'falta 1 valor'}. Para completar, preciso de:`, ...linhas].join('\n')
}
/** Uma linha por código que falta, com as esquadrias onde ele falta. */
function linhasDasFaltas(faltas: ReadonlyArray<{ codigo_do_motor: string; frase: string; esquadria: number }>) {
    const porCodigo = new Map<string, { frase: string; esquadrias: Set<number> }>()
    for (const f of faltas) {
        const x = porCodigo.get(f.codigo_do_motor) ?? { frase: f.frase, esquadrias: new Set<number>() }
        x.esquadrias.add(f.esquadria)
        porCodigo.set(f.codigo_do_motor, x)
    }
    const linhas = [...porCodigo.entries()].map(([codigo, x]) => {
        const es = [...x.esquadrias].sort((a, b) => a - b)
        const onde = `${es.length > 1 ? 'itens' : 'item'} ${es.join(', ')}`
        // a frase que já começa pelo código não o repete: o código vai uma vez, e as esquadrias no fim
        // o bloco da falta (pedido 0032) vai no começo da linha, antes do código
        const { bloco, resto } = separarBloco(x.frase)
        return resto.startsWith(codigo) ? `• ${bloco}${resto.replace(/\.$/, '')} (${onde}).` : `• ${bloco}${codigo} (${onde}): ${resto.replace(/\.$/, '')}.`
    })
    return { codigos: porCodigo.size, linhas }
}
/**
 * O PARCIAL que CONTINUA no "sim" sem mudança (dono do produto, 13/11/2026): nada é recalculado, o arquivo vai de novo, e o que continua
 * faltando vai NOMEADO — nunca o "já está atualizado" seco, que esconde a razão.
 */
export function fraseDoParcialQueContinua(numero: number | string, faltas: ReadonlyArray<{ codigo_do_motor: string; frase: string; esquadria: number }>, recusas: readonly string[] = []): string {
    const { codigos, linhas } = linhasDasFaltas(faltas)
    const quantos = codigos > 1 ? `${codigos} valores continuam` : '1 valor continua'
    return [
        `O orçamento ${numero} continua PARCIAL: nada mudou no levantamento, e ${quantos} sem preço. O arquivo dele foi refeito agora e vai de novo, sem recálculo.`,
        ...(recusas.length ? [`O custo de agora também recusou. Falta: ${recusas.join('; ')}.`] : []),
        ['Para completar, preciso de:', ...linhas].join('\n'),
    ].join('\n')
}
/**
 * O "SIM" DA CONVERSA, UM ORÇAMENTO POR FAMÍLIA (dono do produto, 23/11/2026): cada família do levantamento percorre a cadeia de sempre — criar
 * ou atualizar, calcular, precificar e mandar o arquivo DELA — e a resposta junta as das famílias, na ordem. Com uma família só, a resposta é
 * exatamente a de antes.
 */
/**
 * `escolha` (pedido 0034-B): o vendedor pediu, na mesma mensagem do "sim", o orçamento PELO PEDIDO TOTAL — o cálculo grava o modo e quem
 * escolheu, e o "sim sem mudança" não reenvia o arquivo de antes: recalcula. Nulo: o consumo, o padrão.
 */
export async function atravessarNoSim(tenantId: string, levantamentoId: string, etapaDoPreco: EtapaDoPrecoNoSim, reenviar?: ReenvioNoSim,
    escolha: EscolhaDoAproveitamento | null = null, soAFamilia?: (familia: string) => boolean): Promise<ResultadoDoSim> {
    let lido: Awaited<ReturnType<typeof familiasDoLevantamento>>
    try {
        lido = await familiasDoLevantamento(tenantId, levantamentoId)
    } catch (e) {
        return recusaDaTravessia(e)
    }
    // 0137: "as portas internas do 39" calcula só a família dita; sem item dela, a resposta diz isso — nunca um cabeçalho solto
    const todasAsFamilias = lido.grupos.map((x) => x.familia)
    if (soAFamilia) {
        const grupos = lido.grupos.filter((g) => soAFamilia(g.familia))
        if (grupos.length === 0) return { rastro: `familia_dita=sem_item familias=${todasAsFamilias.join(',')}`, paraOVendedor: 'Esse levantamento não tem item dessa família: não há orçamento a atualizar.' }
        lido = { ...lido, grupos }
    }
    // a sigla de cada família, para o NÚMERO EXIBIDO nos textos (23/11/2026); sem ela, vale o número próprio do orçamento
    let siglas: Map<string, string>
    try {
        siglas = await siglasDasFamilias(lido.grupos.map((x) => x.familia))
    } catch {
        siglas = new Map()
    }
    const resultados: Array<{ familia: string; r: ResultadoDoSim }> = []
    for (const g of lido.grupos) {
        const familiaDoOrcamento = (g.existente ? g.existente.familia : null) ?? g.familia
        const exibido = (numero: number) => numeroExibido({ numero, levantamentoNumero: lido.lev.numero, sigla: familiaDoOrcamento ? siglas.get(familiaDoOrcamento) ?? null : null })
        resultados.push({ familia: g.familia, r: await simDaFamilia(tenantId, levantamentoId, lido.lev, g, todasAsFamilias, etapaDoPreco, exibido, reenviar, escolha) })
    }
    return juntarResultados(resultados)
}

/** As respostas das famílias juntas: uma só, intacta; várias, cada texto em bloco e o rastro com a família de cada um. */
export function juntarResultados(resultados: ReadonlyArray<{ familia: string; r: ResultadoDoSim }>): ResultadoDoSim {
    if (resultados.length === 1) return resultados[0].r
    const textos = (f: (r: ResultadoDoSim) => string | null | undefined) => {
        const xs = resultados.map((x) => f(x.r)).filter((t): t is string => typeof t === 'string' && t.trim() !== '')
        return xs.length ? xs.join('\n\n') : null
    }
    const enviado = resultados.find((x) => x.r.enviadoPara)
    const questionamentos = textos((r) => r.questionamentos)
    // FALHA DE UMA FAMÍLIA NUNCA SOME (PO, 06/12/2026): quando uma família enviou o arquivo e outra não, o texto da que não chegou vai junto no aviso —
    // quem mostra só o aviso (o arquivo já foi entregue) não pode deixar o vendedor achar que o orçamento da outra família saiu
    const quemNaoChegou = enviado ? resultados.filter((x) => !x.r.enviadoPara).map((x) => x.r.paraOVendedor).filter((s): s is string => typeof s === 'string' && s.trim() !== '') : []
    const aviso = [textos((r) => r.aviso), ...quemNaoChegou].filter(Boolean).join('\n\n') || null
    const todasAsFaltas = resultados.flatMap((x) => x.r.faltasDePreco?.codigos ?? [])
    const faltasDePreco = todasAsFaltas.length ? { total: new Set(todasAsFaltas).size, codigos: [...new Set(todasAsFaltas)] } : null
    return {
        rastro: resultados.map((x) => `familia=${x.familia} ${x.r.rastro}`).join(' | '),
        paraOVendedor: textos((r) => r.paraOVendedor),
        ...(enviado ? { enviadoPara: enviado.r.enviadoPara, idDoEnvio: enviado.r.idDoEnvio ?? null } : {}),
        ...(questionamentos ? { questionamentos } : {}),
        ...(aviso ? { aviso } : {}),
        ...(faltasDePreco ? { faltasDePreco } : {}),
    }
}

function recusaDaTravessia(e: unknown, exibido: (numero: number) => string | number = (x) => x): ResultadoDoSim {
    if (e instanceof ErroOrcamentoArquivado) return { rastro: `orcamento=${e.orcamentoNumero} atualizacao=arquivado parou=travessia`, paraOVendedor: fraseDoOrcamentoArquivado(exibido(e.orcamentoNumero)) }
    if (e instanceof ErroDaTravessia) {
        return { rastro: `recusou=${e.recusas.length} parou=travessia`, paraOVendedor: naoChegou(null, `o levantamento não passou para o orçamento. Falta: ${e.recusas.join('; ')}. Corrija isso no levantamento: o arquivo volta para você conferir, e o "sim" faz o orçamento`) }
    }
    return { rastro: `falhou parou=travessia motivo="${motivoDoLog(e)}"`, paraOVendedor: naoChegou(null, 'a passagem do levantamento para o orçamento falhou. Para tentar de novo, diga o nome do levantamento: o arquivo volta para você conferir, e o "sim" faz o orçamento') }
}

type GrupoDoLevantamento = Awaited<ReturnType<typeof familiasDoLevantamento>>['grupos'][number]
async function simDaFamilia(
    tenantId: string, levantamentoId: string, lev: LevantamentoNaTravessia, g: GrupoDoLevantamento, familias: readonly string[],
    etapaDoPreco: EtapaDoPrecoNoSim, exibido: (numero: number) => string, reenviar: ReenvioNoSim | undefined, escolha: EscolhaDoAproveitamento | null,
): Promise<ResultadoDoSim> {
    let r: ResultadoDaTravessia
    let atualizacao: ResultadoDaAtualizacao | null = null
    let parcial: FaltaDoParcial | null = null
    try {
        if (!g.existente || g.existente.itens === 0) {
            r = await criarOuRetomar(tenantId, levantamentoId, lev, g.familia, g.plano, g.existente, familias)
        } else {
            // O ORÇAMENTO N JÁ EXISTE: a parada de antes é o caminho da ATUALIZAÇÃO, com o mesmo número (13/11/2026)
            atualizacao = await atualizarOrcamento(tenantId, levantamentoId, g.existente.id)
            const a = atualizacao
            // o pedido do PEDIDO TOTAL (0034-B) é mudança: recalcula em vez de reenviar
            // 0077 (dono do produto, 30/11/2026): ATUALIZAR É REFAZER A CADEIA INTEIRA, SEMPRE, com os dados de hoje — o atalho de 13/11 ("sem mudança: nada
            // recalculado, o arquivo que existe vai de novo") SAIU: o levantamento igual não prova que as tabelas de preço, os percentuais e os coeficientes de hoje
            // são os de quando o orçamento foi calculado. A função de reenvio continua existindo para o arquivo pedido (`reenviarOArquivo`), não para a atualização
            if (false as boolean && a.semMudanca && reenviar && !escolha) {
                // SEM MUDANÇA: o COMPLETO é fotografia — nada recalculado, nada gerado, o arquivo que existe vai de novo. O PARCIAL cujas faltas
                // nomeadas TODAS têm preço agora é a ÚNICA exceção: recalcula, com o mesmo número (dono do produto, 13/11/2026). Sem arquivo, a
                // atualização roda inteira
                parcial = await faltaDoParcial(tenantId, a.orcamento.id)
                const resolvido = parcial.parcial && parcial.continuam.length === 0 && parcial.recusas.length === 0
                if (!resolvido) {
                    const env = await reenviar(a.orcamento)
                    if (!env.semArquivo) {
                        const p = parcial.parcial ? parcial : null
                        return {
                            rastro: `orcamento=${a.orcamento.numero} atualizacao=sem_mudanca${p ? ` parcial=continua faltas_de_preco=${p.continuam.length}/${p.nomeadas}` : ''} ${env.rastro}`,
                            paraOVendedor: env.paraOVendedor,
                            ...(p && resumoDasFaltas(p.continuam) ? { faltasDePreco: resumoDasFaltas(p.continuam) } : {}),
                            aviso: p ? fraseDoParcialQueContinua(exibido(a.orcamento.numero), p.continuam, p.recusas) : fraseDoOrcamentoJaAtualizado(exibido(a.orcamento.numero)),
                            ...(env.enviadoPara ? { enviadoPara: env.enviadoPara, idDoEnvio: env.idDoEnvio ?? null } : {}),
                        }
                    }
                }
            }
            r = { orcamento: { id: a.orcamento.id, numero: a.orcamento.numero }, familia: g.familia, itens: a.itens, faltas: [], retomada: false, origens: a.origens }
        }
    } catch (e) {
        if (e instanceof ErroJaAtravessado) {
            // a corrida: outra travessia criou o desta família no meio — o "sim" seguinte o atualiza
            return { rastro: `orcamento=${e.orcamentoNumero} atravessado_em_paralelo parou=travessia`, paraOVendedor: naoChegou(null, `o orçamento ${exibido(e.orcamentoNumero)} acabou de ser criado por outro caminho. Diga "sim" de novo para ele seguir`) }
        }
        return recusaDaTravessia(e, exibido)
    }
    const origens = PERCENTUAIS_COM_ZERO.map((p) => `${ROTULO_NO_LOG[p]}:${r.origens[p]}`).join(',')
    const doAtualizado = atualizacao
        ? ` atualizacao=sim novos=${atualizacao.novos} mudados=${atualizacao.mudados} removidos=${atualizacao.removidos} cabecalho=${atualizacao.cabecalhoMudou ? 'sim' : 'nao'}${atualizacao.percentuaisMantidosDesde ? ' percentuais=mantidos_da_edicao_manual' : ''}${parcial?.parcial ? ` parcial=resolvido faltas_de_preco=0/${parcial.nomeadas}` : ''}`
        : ''
    const travessia = `orcamento=${r.orcamento.numero} itens=${r.itens} faltas=${r.faltas.length}${r.retomada ? ' retomada=sim' : ''}${doAtualizado} origens=${origens}`
    // a EDIÇÃO MANUAL substituída é dita, em todo desfecho daqui para frente (13/11/2026: "Nunca em silêncio")
    const comAviso = <T extends ResultadoDoSim>(x: T): T => (atualizacao?.percentuaisMantidosDesde ? { ...x, aviso: fraseDosPercentuaisMantidos(exibido(atualizacao.orcamento.numero), atualizacao.percentuaisMantidosDesde) } : x)
    const n = exibido(r.orcamento.numero)
    // 0077: o custo e o preço de venda de ANTES (a versão anterior fica guardada: os arquivos e os cálculos não se apagam), para a resposta dizer o que mudou
    const antes = atualizacao ? await fotoDoOrcamento(tenantId, r.orcamento.id) : null
    let doCalculo: string
    let questionamentos: string | null = null
    let faltasDePreco: ResultadoDoSim['faltasDePreco']
    try {
        const c = await calcularOrcamento(tenantId, r.orcamento.id, undefined, undefined, escolha)
        doCalculo = `${travessia} calculo=ok liquido=${c.valor_total_liquido.toFixed(2)}${c.parcial ? ` parcial=sim faltas_de_preco=${c.faltas.length}` : ''}`
        questionamentos = fraseDasPendencias(n, c.faltas.length + (c.aproximados?.length ?? 0))
        faltasDePreco = resumoDasFaltas(c.faltas)
        // a resposta diz o modo, em uma linha, quando não é o padrão (0034-B)
        if (escolha?.modo === 'pedido_total') questionamentos = [fraseDoPedidoTotal(n), questionamentos].filter(Boolean).join('\n\n')
        if (escolha?.modo === 'consumo') questionamentos = [fraseDoAproveitamento(n), questionamentos].filter(Boolean).join('\n\n')
    } catch (e) {
        if (e instanceof ErroDoCalculo) return comAviso({ rastro: `${travessia} calculo=recusou recusas=${e.recusas.length} parou=calculo motivo="${e.recusas.join(' | ').slice(0, 120)}"`, paraOVendedor: naoChegou(null, `o cálculo do orçamento ${n} recusou. Falta: ${e.recusas.join('; ')}. Com isso cadastrado, abra o orçamento ${n} na seção Precificação e use Calcular`) })
        return comAviso({ rastro: `${travessia} calculo=falhou parou=calculo motivo="${erroCompletoDoLog(e)}"`, paraOVendedor: naoChegou(null, fraseDoErroDoSistema('o cálculo', n)) })
    }
    try {
        const etapa = await etapaDoPreco(r.orcamento.id)
        // 0077: o que mudou, em uma frase: custo anterior → novo e preço de venda anterior → novo (só na atualização de orçamento que já tinha números)
        const depois = antes ? await fotoDoOrcamento(tenantId, r.orcamento.id) : null
        const mudou = antes && depois ? fraseDoQueMudou(n, antes, depois) : null
        if (mudou) {
            questionamentos = [mudou, ...(questionamentos ? [questionamentos] : [])].join('\n\n')
        }
        return comAviso({
            rastro: `${doCalculo} ${etapa.rastro}`, paraOVendedor: etapa.paraOVendedor,
            ...(etapa.enviadoPara ? { enviadoPara: etapa.enviadoPara, idDoEnvio: etapa.idDoEnvio ?? null } : {}), ...(questionamentos ? { questionamentos } : {}),
            ...(faltasDePreco ? { faltasDePreco } : {}),
        })
    } catch (e) {
        return comAviso({ rastro: `${doCalculo} precificacao=falhou parou=precificacao motivo="${erroCompletoDoLog(e)}"`, paraOVendedor: naoChegou(null, fraseDoErroDoSistema('a precificação', n)) })
    }
}
/**
 * 0117 (dono do produto, 03/12/2026): "ATUALIZAR ORÇAMENTO" PELO PEDIDO DO ARQUIVO refaz a cadeia inteira, como o "sim": recalcula os materiais (tabelas
 * vigentes + o valor mais próximo), refaz a precificação com os percentuais de hoje e regera o arquivo (a etapa do preço). A resposta diz o que mudou
 * contra a versão anterior (custo, percentuais, preço de venda), as FALTAS e os VALORES APROXIMADOS. A versão anterior fica guardada (os cálculos e os
 * arquivos não se apagam). Nunca só reenviar o PDF de um cálculo velho.
 */
export async function atualizarPeloPedido(
    tenantId: string, orcamento: { id: string; numero: number; nome: string }, etapaDoPreco: EtapaDoPrecoNoSim, n: string,
): Promise<ResultadoDoSim & { calculoOk: boolean }> {
    const antes = await fotoDoOrcamento(tenantId, orcamento.id)
    let doCalculo: string
    let questionamentos: string | null
    let faltasDePreco: ResultadoDoSim['faltasDePreco']
    try {
        const c = await calcularOrcamento(tenantId, orcamento.id)
        doCalculo = `orcamento=${orcamento.numero} atualizacao=pedido calculo=ok liquido=${c.valor_total_liquido.toFixed(2)}${c.parcial ? ` parcial=sim faltas_de_preco=${c.faltas.length}` : ''}${c.aproximados?.length ? ` aproximados=${c.aproximados.length}` : ''}`
        questionamentos = fraseDasPendencias(n, c.faltas.length + (c.aproximados?.length ?? 0))
        faltasDePreco = resumoDasFaltas(c.faltas)
    } catch (e) {
        if (e instanceof ErroDoCalculo) return { calculoOk: false, rastro: `orcamento=${orcamento.numero} atualizacao=pedido calculo=recusou recusas=${e.recusas.length} parou=calculo motivo="${e.recusas.join(' | ').slice(0, 120)}"`, paraOVendedor: naoChegou(null, `o cálculo do orçamento ${n} recusou. Falta: ${e.recusas.join('; ')}`) }
        return { calculoOk: false, rastro: `orcamento=${orcamento.numero} atualizacao=pedido calculo=falhou parou=calculo motivo="${erroCompletoDoLog(e)}"`, paraOVendedor: naoChegou(null, fraseDoErroDoSistema('o cálculo', n)) }
    }
    try {
        const etapa = await etapaDoPreco(orcamento.id)
        const depois = antes ? await fotoDoOrcamento(tenantId, orcamento.id) : null
        const mudou = antes && depois ? fraseDoQueMudou(n, antes, depois) : null
        const texto = [mudou, questionamentos].filter(Boolean).join('\n\n') || null
        return {
            calculoOk: true, rastro: `${doCalculo} ${etapa.rastro}`, paraOVendedor: etapa.paraOVendedor,
            ...(etapa.enviadoPara ? { enviadoPara: etapa.enviadoPara, idDoEnvio: etapa.idDoEnvio ?? null } : {}), ...(texto ? { questionamentos: texto } : {}), ...(faltasDePreco ? { faltasDePreco } : {}),
        }
    } catch (e) {
        return { calculoOk: false, rastro: `${doCalculo} precificacao=falhou parou=precificacao motivo="${erroCompletoDoLog(e)}"`, paraOVendedor: naoChegou(null, fraseDoErroDoSistema('a precificação', n)) }
    }
}
/** 0077: custo e preço de venda gravados no orçamento (nulos = ainda não havia). 0117: e os percentuais vigentes (comissão, reserva técnica, lucro), quando lidos. */
export type FotoDoOrcamento = { custo: number | null; venda: number | null; comissao?: number | null; reserva?: number | null; lucro?: number | null }
export async function fotoDoOrcamento(tenantId: string, orcamentoId: string): Promise<FotoDoOrcamento | null> {
    const { data, error } = await db().from(TABELA_DO_ORCAMENTO).select('valor_total_liquido, valor_venda, comissao_percentual, reserva_tecnica_percentual, lucro_projetado_percentual').eq('tenant_id', tenantId).eq('id', orcamentoId).maybeSingle()
    if (error || !data) return null
    const n = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
    const d = data as Record<string, unknown>
    return { custo: n(d.valor_total_liquido), venda: n(d.valor_venda), comissao: n(d.comissao_percentual), reserva: n(d.reserva_tecnica_percentual), lucro: n(d.lucro_projetado_percentual) }
}
const reaisDoQueMudou = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const pctDoQueMudou = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
/**
 * 0077: "Atualizei o orçamento N com os dados de hoje: custo R$ A → R$ B; preço de venda R$ C → R$ D." Sem número anterior (nunca calculado), nada a comparar.
 * 0117: os percentuais (comissão, reserva técnica, lucro) entram quando MUDARAM — igual não se repete.
 */
export function fraseDoQueMudou(n: string, antes: FotoDoOrcamento, depois: FotoDoOrcamento): string | null {
    const par = (rotulo: string, a: number | null, b: number | null) => (a === null || b === null ? null : a === b ? `${rotulo} ${reaisDoQueMudou(b)} (igual)` : `${rotulo} ${reaisDoQueMudou(a)} → ${reaisDoQueMudou(b)}`)
    const pct = (rotulo: string, a: number | null | undefined, b: number | null | undefined) => (a == null || b == null || a === b ? null : `${rotulo} ${pctDoQueMudou(a)} → ${pctDoQueMudou(b)}`)
    const partes = [par('custo', antes.custo, depois.custo), par('preço de venda', antes.venda, depois.venda),
        pct('comissão', antes.comissao, depois.comissao), pct('reserva técnica', antes.reserva, depois.reserva), pct('lucro', antes.lucro, depois.lucro)].filter((x): x is string => x !== null)
    return partes.length === 0 ? null : `Atualizei o orçamento ${n} com os dados de hoje: ${partes.join('; ')}.`
}
/** Onde ficam as pendências dos orçamentos (dono do produto, 22/12/2026): a aba Atualizações da Conectividade. */
export const ONDE_FICAM_AS_ATUALIZACOES = 'Conectividade › Atualizações'
/**
 * O QUE FALTA NÃO VAI À CONVERSA (dono do produto, 22/12/2026: "todas as dúvidas, todos os materiais que não tiver preço [...] deverão estar ali,
 * nessas atualizações [...] fazendo com que o agente não envie na conversa o que está faltando"): a falta de preço e o valor aproximado ficam na
 * aba Atualizações; a conversa leva só esta linha, sem código nem frase — para o vendedor saber que o orçamento tem pendência. Sem nenhuma, nulo.
 */
export function fraseDasPendencias(numero: number | string, quantas: number): string | null {
    return quantas > 0 ? `O orçamento ${numero} tem pendências: elas estão em ${ONDE_FICAM_AS_ATUALIZACOES}.` : null
}
/** 0117: os VALORES APROXIMADOS do cálculo, uma linha por código; sem nenhum, nulo. A resposta de toda atualização os diz. */
export function fraseDosAproximados(numero: number | string, aproximados: ReadonlyArray<{ codigo_do_motor: string; frase: string; esquadria: number }>): string | null {
    if (aproximados.length === 0) return null
    const { codigos, linhas } = linhasDasFaltas(aproximados)
    return [`O orçamento ${numero} contém valores aproximados (${codigos} ${codigos > 1 ? 'códigos' : 'código'}), a atualizar quando o preço real entrar:`, ...linhas].join('\n')
}
/** Pedido 0034-B: a linha que diz ao vendedor o modo usado, quando é o pedido total. */
export const fraseDoPedidoTotal = (n: string) => `O orçamento ${n} foi calculado PELA BARRA INTEIRA: ${EXPLICACAO_DO_MODO[PELA_BARRA_INTEIRA].toLowerCase()}`
/** 0106: a volta ao padrão, dita em uma linha. */
export const fraseDoAproveitamento = (n: string) => `O orçamento ${n} foi calculado PELO CONSUMO: ${EXPLICACAO_DO_MODO[PELO_CONSUMO].replace(/^C/, 'c')}`
const ROTULO_NO_LOG: Readonly<Record<PercentualComZero, string>> = { comissao_percentual: 'comissao', reserva_tecnica_percentual: 'rt', lucro_projetado_percentual: 'lucro' }
const motivoDoLog = (e: unknown) => (e instanceof Error ? e.message.slice(0, 120) : 'desconhecido')
/**
 * PEDIDO 0039-A, item 3 (dono do produto, 26/11/2026): "Nunca o vendedor sem orçamento por erro nosso". A FALHA (não a recusa por falta de dado,
 * que continua dizendo o que falta) é do SISTEMA: a frase diz isso e que o erro ficou registrado para a equipe, e não manda o vendedor abrir a tela
 * e calcular — ele não tem o que corrigir. O executor do ciclo e o chat conferem `calculo=falhou` nos logs a cada deploy (item 2).
 */
export const fraseDoErroDoSistema = (etapa: 'o cálculo' | 'a precificação', n: string) =>
    `${etapa} do orçamento ${n} não foi gravad${etapa === 'o cálculo' ? 'o' : 'a'} por um erro do sistema, não por algo que você fez. O erro já ficou registrado e a equipe foi avisada; quando for corrigido, diga "sim" de novo e o orçamento segue`
/**
 * O ERRO COMPLETO no log (0039-A, item 3): a mensagem inteira do banco — a CHECK com o nome, sem corte —, para a correção não depender de adivinhar
 * o que faltou nos 120 caracteres. É a mensagem do erro (`tabela: message`), nunca o `details` do PostgREST, que traz a linha recusada e poderia
 * levar texto do vendedor ao log. As aspas viram apóstrofo para a linha do log continuar legível pelo `motivo="…"`.
 */
const erroCompletoDoLog = (e: unknown) => (e instanceof Error ? e.message.replace(/"/g, "'").replace(/\s+/g, ' ').trim() : 'desconhecido')
