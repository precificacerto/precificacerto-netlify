/**
 * O ESTOQUE NO SERVIDOR (dono do produto, 28/12/2026). A regra é pura e mora em `src/utils/estoque/`; aqui se lê e se grava, sempre no tenant do
 * chamador, pelo service_role (a migração 20261228000001 fecha as tabelas a anon/authenticated e a escrita é só pelas funções).
 *
 *  - a PRÉ-VISUALIZAÇÃO das notas (XML): relê cada arquivo com o leitor seguro, confere duplicidade (chave; fornecedor + série + número), o
 *    destinatário, calcula o custo pela matriz e diz o status de cada uma;
 *  - a CONFIRMAÇÃO: refaz a pré-visualização (nada do cliente vira custo), aplica as ligações enviadas e grava cada nota PRONTA numa transação
 *    (`estoque_registrar_nota`). As outras ficam com o motivo;
 *  - a ENTRADA MANUAL (nota em papel ou acerto): o mesmo caminho, com a origem MANUAL;
 *  - o ACEITE com a CONDIÇÃO DE PAGAMENTO (28/12/2026): cada nota gravada leva as contas a pagar ao Fluxo de Caixa (ou o "sem financeiro", com o
 *    motivo), na MESMA transação do estoque (`estoque_registrar_nota_com_financeiro`, migração 20261228000002); a condição é conferida contra
 *    a nota relida (o total, as duplicatas) e o regime (as categorias) antes de ir ao banco, que confere de novo;
 *  - as MOVIMENTAÇÕES: o panorama e a ficha de cada item, pelo PEPS reproduzido na leitura (`peps.ts`);
 *  - a BAIXA DA PRODUÇÃO: os materiais do cálculo vigente de cada precificação I.A. da venda + o plano de barras → o que baixar e o que fica
 *    pendente (`baixa-da-producao.ts`); a gravação é a da finalização da obra (`gravarFinalizacao`).
 * Sem a migração (as tabelas ou as funções não existem), cada leitura diz `estrutura: false` com o aviso nomeado — nunca 500.
 */
import { createHash } from 'crypto'
import { supabaseAdmin } from '@/supabase/admin'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'
import { numeroDoCodigo } from '@/lib/atendimentos-ia/precificacoes-para-o-orcamento-servidor'
import { coletarMateriais } from '@/lib/atendimentos-ia/relatorio-de-materiais-servidor'
import { coletarBarras } from '@/lib/atendimentos-ia/barras-do-pedido-servidor'
import { montarBarrasDoPedido } from '@/lib/atendimentos-ia/barras-do-pedido'
import { unidadeDoConsumo } from '@/lib/atendimentos-ia/relatorio-de-materiais'
import { lerNfe, type ItemDaNfe, type NotaFiscalLida } from '@/utils/estoque/nfe'
import type { ContextoFiscal } from '@/utils/estoque/custo-da-entrada'
import { aplicarLigacoes, chaveDaLigacao, corpoDaNota, montarPrevia, type LigacaoGravada, type PreviaDaNota } from '@/utils/estoque/previa-da-nota'
import { fichaDoItem, panoramaDoItem, type LinhaDaFicha, type LinhaDoPanorama, type MovimentoGravado, type TipoDeMovimento } from '@/utils/estoque/peps'
import { calcularBaixa, quantidadeNaUnidade, type BaixaCalculada, type ItemLigado, type MaterialDaObra, type PlanoDoCodigo } from '@/utils/estoque/baixa-da-producao'
import type { AjusteValidado, ArquivoEnviado, CondicaoDaNota, ItemNovo, LigacaoEnviada, NotaManual } from '@/utils/estoque/validacao'
import type { LinhaDoLivro } from '@/utils/creditos/livro-de-creditos'
import { traduzirMesFechado } from '@/utils/sped/mes-fechado'
import {
    TOLERANCIA_DO_VALOR, TOLERANCIA_EM_DIAS, categoriaPadrao, categoriasDoRegime, conferirCondicao, sugerirCondicao, sugerirVinculos,
    type CondicaoEnviada, type CondicaoSugerida, type FinanceiroParaGravar, type LancamentoCandidato, type SugestaoDeVinculo,
} from '@/utils/estoque/condicao-de-pagamento'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export const AVISO_ESTOQUE_SEM_ESTRUTURA =
    'O estoque por lotes ainda não está no banco (migração 20261228000001, aplicada depois do merge): as notas não são gravadas e a finalização da obra não baixa o estoque.'

export class FalhaNoEstoque extends Error {
    constructor(public onde: string, mensagem: string) { super(`${onde}: ${mensagem}`); this.name = 'FalhaNoEstoque' }
}
export const AVISO_CONTAS_SEM_ESTRUTURA =
    'As contas a pagar da nota ainda não estão no banco (migração 20261228000002, aplicada depois do merge): a nota não é gravada sem elas.'
export class SemEstrutura extends Error { constructor(aviso: string = AVISO_ESTOQUE_SEM_ESTRUTURA) { super(aviso); this.name = 'SemEstrutura' } }
export const AVISO_XML_SEM_ESTRUTURA =
    'A guarda do arquivo XML ainda não está no banco (migração 20261229000002, aplicada pelo pipeline depois do merge): a nota XML não é gravada sem o arquivo.'
/** O arquivo guardado (`nota_fiscal_xml`, CHECK `nota_fiscal_xml_tamanho`): de 1 byte a 1 MB, em UTF-8. */
export const LIMITE_DO_ARQUIVO_XML = 1_048_576
/** O que impede guardar o texto do arquivo como ele é (nulo = pode guardar). */
export function motivoDoArquivo(texto: string): string | null {
    const bytes = Buffer.byteLength(texto, 'utf8')
    if (bytes > LIMITE_DO_ARQUIVO_XML) return `o arquivo tem ${bytes} bytes: o limite da guarda do XML é ${LIMITE_DO_ARQUIVO_XML} (1 MB)`
    if (texto.includes('\u0000')) return 'o arquivo tem um caractere nulo (não é um XML de NF-e)'
    return null
}
const estruturaAusente = (e: Erro) => !!e && (ehEstruturaAusente(e) || e.code === 'PGRST202' || e.code === '42883' || e.code === '42703' || e.code === 'PGRST204')
/** A guarda do XML existe no banco? (sem ela, a nota XML não é gravada: nada entra sem o arquivo) */
async function exigirGuardaDoXml(tenantId: string): Promise<void> {
    const r = await db().from('nota_fiscal_xml').select('id').eq('tenant_id', tenantId).range(0, 0)
    if (r.error) {
        if (estruturaAusente(r.error)) throw new SemEstrutura(AVISO_XML_SEM_ESTRUTURA)
        throw new FalhaNoEstoque('nota_fiscal_xml', r.error.message ?? 'erro')
    }
}

type Erro = { code?: string; message?: string } | null
function conferir<T>(onde: string, r: { data: T; error: Erro }): T {
    if (r.error) {
        if (ehEstruturaAusente(r.error) || r.error.code === 'PGRST202' || r.error.code === '42883') throw new SemEstrutura()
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
const num = (v: unknown): number => Number(v)
export const hojeEmSaoPaulo = (agora: Date = new Date()) => agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

// ── o contexto fiscal ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function lerContextoFiscal(tenantId: string): Promise<{ fiscal: ContextoFiscal; cnpjDaEmpresa: string | null }> {
    const [s, t] = await Promise.all([
        db().from('tenant_settings').select('tax_regime, calc_type').eq('tenant_id', tenantId).maybeSingle(),
        db().from('tenants').select('cnpj_cpf').eq('id', tenantId).maybeSingle(),
    ])
    const ajustes = conferir('tenant_settings', s) as { tax_regime: string | null; calc_type: string | null } | null
    const empresa = conferir('tenants', t) as { cnpj_cpf: string | null } | null
    const digitos = (empresa?.cnpj_cpf ?? '').replace(/\D/g, '')
    return { fiscal: { regime: ajustes?.tax_regime ?? null, segmento: ajustes?.calc_type ?? null }, cnpjDaEmpresa: digitos.length === 14 ? digitos : null }
}

// ── as ligações, as notas já lançadas, os itens ─────────────────────────────────────────────────────────────────────────────────────────────

export type ItemDoEstoque = { id: string; descricao: string; unidadeEstoque: string; codigoLigado: string | null; ncm: string | null; cest: string | null; ean: string | null }

export async function lerItensDoEstoque(tenantId: string): Promise<ItemDoEstoque[]> {
    const linhas = await lerTudo<Record<string, unknown>>('estoque_item', (de, ate) => db().from('estoque_item').select('id, descricao, unidade_estoque, codigo_ligado, ncm, cest, ean').eq('tenant_id', tenantId).order('descricao').range(de, ate))
    return linhas.map((l) => ({ id: String(l.id), descricao: String(l.descricao), unidadeEstoque: String(l.unidade_estoque), codigoLigado: (l.codigo_ligado as string | null) ?? null, ncm: (l.ncm as string | null) ?? null, cest: (l.cest as string | null) ?? null, ean: (l.ean as string | null) ?? null }))
}

async function lerLigacoes(tenantId: string, cnpjs: readonly string[]): Promise<Map<string, LigacaoGravada>> {
    if (!cnpjs.length) return new Map()
    const forn = conferir('estoque_fornecedor', await db().from('estoque_fornecedor').select('id, cnpj').eq('tenant_id', tenantId).in('cnpj', [...new Set(cnpjs)])) as Array<{ id: string; cnpj: string }>
    if (!forn.length) return new Map()
    const cnpjDe = new Map(forn.map((f) => [f.id, f.cnpj]))
    const l = conferir('estoque_item_fornecedor', await db().from('estoque_item_fornecedor').select('fornecedor_id, codigo_fornecedor, unidade_comercial, fator_conversao, item:estoque_item(id, descricao, unidade_estoque)')
        .eq('tenant_id', tenantId).in('fornecedor_id', forn.map((f) => f.id))) as Array<{ fornecedor_id: string; codigo_fornecedor: string; unidade_comercial: string; fator_conversao: unknown; item: { id: string; descricao: string; unidade_estoque: string } }>
    return new Map(l.map((x) => [chaveDaLigacao(cnpjDe.get(x.fornecedor_id) as string, x.codigo_fornecedor, x.unidade_comercial),
        { itemId: x.item.id, fator: num(x.fator_conversao), descricao: x.item.descricao, unidadeEstoque: x.item.unidade_estoque }]))
}

async function lerJaLancadas(tenantId: string, chaves: readonly string[], cnpjs: readonly string[]): Promise<{ chaves: Set<string>; numeros: Set<string> }> {
    const c = chaves.length ? conferir('estoque_nota', await db().from('estoque_nota').select('chave').eq('tenant_id', tenantId).in('chave', [...new Set(chaves)])) as Array<{ chave: string }> : []
    const numeros = new Set<string>()
    if (cnpjs.length) {
        const n = conferir('estoque_nota', await db().from('estoque_nota').select('numero, serie, fornecedor:estoque_fornecedor(cnpj)').eq('tenant_id', tenantId)) as Array<{ numero: string; serie: string; fornecedor: { cnpj: string } }>
        for (const x of n) numeros.add(`${x.fornecedor.cnpj}|${x.serie}|${x.numero}`)
    }
    return { chaves: new Set(c.map((x) => x.chave)), numeros }
}

// ── a pré-visualização e a confirmação ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const sha256 = (texto: string) => createHash('sha256').update(texto, 'utf8').digest('hex')

export async function previaDasNotas(tenantId: string, arquivos: readonly ArquivoEnviado[], ligacoesEnviadas: readonly LigacaoEnviada[] = []): Promise<{ previas: PreviaDaNota[]; fiscal: ContextoFiscal }> {
    const { fiscal, cnpjDaEmpresa } = await lerContextoFiscal(tenantId)
    const lidas = arquivos.map((a) => ({ a, lida: lerNfe(a.texto) }))
    const notas = lidas.flatMap((x) => (x.lida.ok ? [x.lida.nota] : []))
    const cnpjs = [...notas.map((n) => n.emitente.cnpj), ...ligacoesEnviadas.map((l) => l.cnpj)]
    const [ja, ligacoes, itens] = await Promise.all([lerJaLancadas(tenantId, notas.map((n) => n.chave), cnpjs), lerLigacoes(tenantId, cnpjs), lerItensDoEstoque(tenantId)])
    const descricaoDoItem = new Map(itens.map((i) => [i.id, { descricao: i.descricao, unidadeEstoque: i.unidadeEstoque }]))
    const chaves = new Set(ja.chaves)
    const previas: PreviaDaNota[] = []
    for (const { a, lida } of lidas) {
        // a mesma chave duas vezes no MESMO lote: a segunda é duplicada
        const p = montarPrevia(a.nome, sha256(a.texto), lida, { fiscal, cnpjDaEmpresa, chavesImportadas: chaves, numerosImportados: ja.numeros, ligacoes })
        if (lida.ok) chaves.add(lida.nota.chave)
        previas.push(aplicarLigacoes(p, ligacoesEnviadas, descricaoDoItem))
    }
    return { previas, fiscal }
}

/** O que o passo "Condição de pagamento" precisa para abrir: a sugestão de cada nota (pela chave), as categorias do regime e a padrão. */
export type PassoDaCondicao = { sugestoes: Record<string, CondicaoSugerida>; categorias: ReturnType<typeof categoriasDoRegime>; categoriaPadrao: string | null }
export function passoDaCondicao(previas: readonly PreviaDaNota[], fiscal: ContextoFiscal): PassoDaCondicao {
    const sugestoes: Record<string, CondicaoSugerida> = {}
    for (const p of previas) if (p.nota) sugestoes[p.nota.chave] = sugerirCondicao(p.nota)
    return { sugestoes, categorias: categoriasDoRegime(fiscal.regime), categoriaPadrao: categoriaPadrao(fiscal.regime) }
}

export type ResultadoDaConfirmacao = {
    gravadas: Array<{ arquivo: string; chave: string | null; notaId: string; lotes: number; financeiro: FinanceiroParaGravar['modo']; contas: number; vinculadas: number }>
    pendentes: Array<{ arquivo: string; status: string; motivo: string }>
}

export const SEM_CONDICAO = 'falta a condição de pagamento desta nota (as parcelas, ou "lançar sem financeiro" com o motivo): a nota não entra sem o aceite'

/** A condição enviada, conferida contra a nota relida (o total, as duplicatas, o fornecedor) e o regime da empresa. */
async function financeiroDaNota(tenantId: string, p: PreviaDaNota, c: CondicaoEnviada, regime: string | null, valorAPagar: number | null, duplicatas: readonly string[] | null) {
    const n = p.nota as NonNullable<PreviaDaNota['nota']>
    const ids = c.modo === 'CONTAS_A_PAGAR' ? c.parcelas.map((x) => x.lancamentoExistente).filter((x): x is string => !!x) : []
    const vinculaveis = await lerContasVinculaveis(tenantId, ids)
    return conferirCondicao(c, { numero: n.numero, serie: n.serie, fornecedor: n.emitente.nome, cnpj: n.emitente.cnpj, valorAPagar, duplicatas }, regime,
        new Map([...vinculaveis].map(([id, x]) => [id, { valor: x.valor }])))
}

// ── o passado: as contas que já existem no Fluxo de Caixa ──────────────────────────────────────────────────────────────────────────────────

const COLUNAS_DO_CANDIDATO = 'id, amount, due_date, paid_date, description, expense_category'
const candidato = (l: Record<string, unknown>): LancamentoCandidato => ({ id: String(l.id), valor: num(l.amount), vencimento: (l.due_date as string | null) ?? null,
    pagoEm: (l.paid_date as string | null) ?? null, descricao: (l.description as string | null) ?? null, categoria: (l.expense_category as string | null) ?? null })

/** Das contas pedidas, as que PODEM ser vinculadas: despesa ativa, sem estorno, desta empresa, e ainda sem nota. */
export async function lerContasVinculaveis(tenantId: string, ids: readonly string[]): Promise<Map<string, LancamentoCandidato>> {
    if (!ids.length) return new Map()
    const l = conferir('cash_entries', await db().from('cash_entries').select(COLUNAS_DO_CANDIDATO).eq('tenant_id', tenantId).eq('type', 'EXPENSE')
        .in('id', [...new Set(ids)]).is('reversed_at', null).not('is_active', 'is', false)) as Array<Record<string, unknown>>
    const ligadas = new Set((conferir('estoque_nota_parcela', await db().from('estoque_nota_parcela').select('cash_entry_id').eq('tenant_id', tenantId)
        .in('cash_entry_id', l.map((x) => String(x.id)))) as Array<{ cash_entry_id: string }>).map((x) => x.cash_entry_id))
    return new Map(l.filter((x) => !ligadas.has(String(x.id))).map((x) => [String(x.id), candidato(x)]))
}

const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/**
 * As SUGESTÕES de vínculo de cada parcela: as despesas da empresa com valor igual (± R$ 0,05) e vencimento ou pagamento a até 5 dias, ainda sem
 * nota e sem estorno (`sugerirVinculos` ordena e corta em 3). Uma consulta só, pela faixa de valor e de datas de todas as parcelas.
 */
export async function buscarVinculos(tenantId: string, parcelas: ReadonlyArray<{ vencimento: string; valor: number }>, nota: { numero: string; fornecedor: string }): Promise<SugestaoDeVinculo[][]> {
    if (!parcelas.length) return []
    const valores = parcelas.map((p) => p.valor); const datas = parcelas.map((p) => p.vencimento).sort()
    const de = somarDias(datas[0], -TOLERANCIA_EM_DIAS); const ate = somarDias(datas[datas.length - 1], TOLERANCIA_EM_DIAS)
    const l = await lerTudo<Record<string, unknown>>('cash_entries', (a, b) => db().from('cash_entries').select(COLUNAS_DO_CANDIDATO).eq('tenant_id', tenantId).eq('type', 'EXPENSE')
        .gte('amount', Math.min(...valores) - TOLERANCIA_DO_VALOR).lte('amount', Math.max(...valores) + TOLERANCIA_DO_VALOR)
        .is('reversed_at', null).not('is_active', 'is', false)
        .or(`and(due_date.gte.${de},due_date.lte.${ate}),and(paid_date.gte.${de},paid_date.lte.${ate})`).order('id').range(a, b))
    const livres = await lerContasVinculaveis(tenantId, l.map((x) => String(x.id)))
    return sugerirVinculos(parcelas, [...livres.values()], nota)
}

/**
 * Grava as notas PRONTAS, uma transação por nota (o estoque e as contas a pagar juntos); a nota sem condição de pagamento, ou cuja condição
 * não confere, ou que a função recusar (corrida, chave repetida), fica pendente com o motivo.
 */
export async function confirmarNotas(tenantId: string, userId: string, arquivos: readonly ArquivoEnviado[], ligacoes: readonly LigacaoEnviada[], condicoes: readonly CondicaoDaNota[] = []): Promise<ResultadoDaConfirmacao> {
    const resultado: ResultadoDaConfirmacao = { gravadas: [], pendentes: [] }
    const condicaoDa = new Map(condicoes.map((c) => [c.chave, c]))
    if (arquivos.length) await exigirGuardaDoXml(tenantId)
    // uma nota por vez, relendo as ligações: o item novo criado por uma nota já é a ligação gravada da seguinte
    for (const arquivo of arquivos) {
        const { previas, fiscal } = await previaDasNotas(tenantId, [arquivo], ligacoes)
        const p = previas[0]
        if (p.status !== 'PRONTA' || !p.nota) { resultado.pendentes.push({ arquivo: p.arquivo, status: p.status, motivo: p.motivo ?? '' }); continue }
        const c = condicaoDa.get(p.nota.chave)
        if (!c) { resultado.pendentes.push({ arquivo: p.arquivo, status: 'SEM_CONDICAO', motivo: SEM_CONDICAO }); continue }
        const condicao = Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'chave')) as CondicaoEnviada
        const duplicatas = (p.nota.pagamento?.duplicatas ?? []).map((d) => d.numero).filter((x): x is string => x !== null)
        const f = await financeiroDaNota(tenantId, p, condicao, fiscal.regime, p.nota.valorTotal, duplicatas)
        if ('erro' in f) { resultado.pendentes.push({ arquivo: p.arquivo, status: 'CONDICAO_RECUSADA', motivo: f.erro }); continue }
        const semGuarda = motivoDoArquivo(arquivo.texto)
        if (semGuarda) { resultado.pendentes.push({ arquivo: p.arquivo, status: 'RECUSADA', motivo: semGuarda }); continue }
        // o arquivo vai junto: a função guarda o texto na mesma transação e confere o sha256 contra o da nota (migração 20261229000002)
        const r = await gravarNota(tenantId, userId, { ...corpoDaNota(p, fiscal, 'XML', p.nota.emitidaEm), xml: arquivo.texto }, f.financeiro)
        if ('recusa' in r) resultado.pendentes.push({ arquivo: p.arquivo, status: 'RECUSADA', motivo: r.recusa })
        else resultado.gravadas.push({ arquivo: p.arquivo, chave: p.nota.chave, notaId: r.notaId, lotes: r.lotes, financeiro: f.financeiro.modo, contas: r.contas, vinculadas: r.vinculadas })
    }
    return resultado
}

/** A gravação do aceite: o estoque e o financeiro numa transação só (a função da 20261228000002, que chama `estoque_registrar_nota`). */
async function gravarNota(tenantId: string, userId: string, corpo: Record<string, unknown>, financeiro: FinanceiroParaGravar): Promise<{ notaId: string; lotes: number; contas: number; vinculadas: number } | { recusa: string }> {
    const r = await db().rpc('estoque_registrar_nota_com_financeiro', { p_tenant: tenantId, p_por: userId, p_nota: corpo, p_financeiro: financeiro })
    if (r.error) {
        if (ehEstruturaAusente(r.error) || r.error.code === 'PGRST202' || r.error.code === '42883') throw new SemEstrutura(AVISO_CONTAS_SEM_ESTRUTURA)
        if (['23505', '22023', '23514', '23503'].includes(r.error.code)) return { recusa: traduzir(r.error.message) }
        throw new FalhaNoEstoque('estoque_registrar_nota', r.error.message)
    }
    return { notaId: String(r.data.nota_id), lotes: Number(r.data.lotes), contas: Number(r.data.contas), vinculadas: Number(r.data.vinculadas ?? 0) }
}
const traduzir = (m: string) => traduzirMesFechado(m).replace(/ja importada/, 'já importada').replace(/ja lancada/, 'já lançada').replace(/ligacao/g, 'ligação').replace(/serie/g, 'série').replace(/numero/g, 'número')
    .replace(/lancamento/g, 'lançamento').replace(/ ja esta vinculado/, ' já está vinculado').replace(/ e uma despesa/, ' é uma despesa')
    .replace(/arquivo XML nao confere/, 'arquivo XML não confere').replace(/nao traz a chave/, 'não traz a chave').replace(/nao e o desta nota/, 'não é o desta nota')
    .replace(/ ja tem o arquivo XML/, ' já tem o arquivo XML').replace(/lancada a mao/, 'lançada à mão').replace(/nao ha arquivo/, 'não há arquivo').replace(/nao e desta empresa/, 'não é desta empresa')
    .replace(/condicao/g, 'condição').replace(/nao /g, 'não ').replace(/lancar/g, 'lançar').replace(/ e o total/, ' é o total').replace(/descricao/g, 'descrição')

/** A ENTRADA MANUAL: a nota vira a mesma pré-visualização (sem XML) e grava pelo mesmo caminho, com a origem MANUAL. */
export async function registrarNotaManual(tenantId: string, userId: string, m: NotaManual): Promise<{ notaId: string; lotes: number; contas: number; vinculadas: number; previa: PreviaDaNota } | { recusa: string; previa?: PreviaDaNota }> {
    const { fiscal } = await lerContextoFiscal(tenantId)
    const itens = await lerItensDoEstoque(tenantId)
    const descricaoDoItem = new Map(itens.map((i) => [i.id, { descricao: i.descricao, unidadeEstoque: i.unidadeEstoque }]))
    const nota: NotaFiscalLida = {
        chave: '', modelo: '55', numero: m.numero, serie: m.serie, emitidaEm: m.emitidaEm, emitente: { cnpj: m.cnpj, nome: m.razaoSocial, uf: m.uf },
        destinatario: { cnpj: null }, valorTotal: m.valorTotal, totais: null, assinada: false, autorizada: true, pagamento: { formas: null, fatura: null, duplicatas: null },
        itens: m.itens.map((it, i): ItemDaNfe => ({
            numero: i + 1, codigo: it.codigoFornecedor, ean: null, descricao: descricaoDoItem.get(it.itemId)?.descricao ?? it.codigoFornecedor, ncm: null, cest: null, cfop: null,
            unidade: it.unidadeComercial, quantidade: it.quantidade, valorUnitario: null, valorProduto: it.valorProduto, frete: it.frete, seguro: it.seguro,
            desconto: it.desconto, outras: it.outras,
            tributos: { icmsCst: it.icms.cst, icmsCsosn: null, icmsBase: null, icmsAliquota: null, icmsValor: it.icms.valor, icmsCreditoSimples: null, icmsStBase: null,
                icmsStValor: it.icmsSt, fcpStValor: null, ipiCst: it.ipi.cst, ipiValor: it.ipi.valor, pisCst: it.pis.cst, pisValor: it.pis.valor,
                cofinsCst: it.cofins.cst, cofinsValor: it.cofins.valor, ibsValor: null, cbsValor: null, isValor: null },
        })),
    }
    const [ja, ligacoes] = await Promise.all([lerJaLancadas(tenantId, [], [m.cnpj]), lerLigacoes(tenantId, [m.cnpj])])
    const base = montarPrevia('nota manual', '', { ok: true, nota }, { fiscal, cnpjDaEmpresa: null, chavesImportadas: new Set(), numerosImportados: ja.numeros, ligacoes })
    const enviadas: LigacaoEnviada[] = m.itens.map((it): LigacaoEnviada => ({ cnpj: m.cnpj, codigo: it.codigoFornecedor, unidadeComercial: it.unidadeComercial, fator: it.fator, itemId: it.itemId, novo: null }))
    const p = aplicarLigacoes(base, enviadas, descricaoDoItem)
    if (p.status !== 'PRONTA') return { recusa: p.motivo ?? 'a nota não está pronta', previa: p }
    // a ligação gravada que difere do item escolhido: recusa nomeada (a função também recusa)
    for (const [i, it] of m.itens.entries()) {
        const g = ligacoes.get(chaveDaLigacao(m.cnpj, it.codigoFornecedor, it.unidadeComercial))
        if (g && (g.itemId !== it.itemId || g.fator !== it.fator)) return { recusa: `item ${i + 1}: o código ${it.codigoFornecedor} (${it.unidadeComercial}) deste fornecedor já está ligado a "${g.descricao}" com o fator ${g.fator}` }
    }
    // a condição de pagamento da manual: as duplicatas são informadas (nulas = livres), o total é o informado
    const f = await financeiroDaNota(tenantId, p, m.condicao, fiscal.regime, m.valorTotal, null)
    if ('erro' in f) return { recusa: f.erro, previa: p }
    const r = await gravarNota(tenantId, userId, { ...corpoDaNota(p, fiscal, 'MANUAL', m.dataEntrada), assinatura: 'SEM_XML', xml_sha256: null, chave: null }, f.financeiro)
    return 'recusa' in r ? { recusa: r.recusa, previa: p } : { ...r, previa: p }
}

// ── as movimentações (o panorama e a ficha) ─────────────────────────────────────────────────────────────────────────────────────────────────

export type LinhaDaFichaExibida = Omit<LinhaDaFicha, 'movimento'> & {
    id: string; data: string; tipo: TipoDeMovimento; origem: string; motivo: string | null
    nota: { id: string; numero: string; serie: string; fornecedor: string; cnpj: string } | null
    venda: string | null
    /** A NF-e de saída (origem NFE_SAIDA: a saída da mercadoria e o estorno dela), com o item da nota. */
    saida?: { numero: string; serie: string; chave: string; item: number; codigo: string } | null
}
export type Movimentacoes = {
    de: string; ate: string
    itens: ItemDoEstoque[]
    panorama: Array<LinhaDoPanorama & { descricao: string; unidade: string; codigoLigado: string | null }>
    fichas: Record<string, { inicial: { quantidade: number; valor: number }; linhas: LinhaDaFichaExibida[] }>
    total: { inicial: number; entradas: number; saidas: number; final: number }
}

/**
 * AS SAÍDAS POR NF-e (migração 20261231000100): a saída da mercadoria classificada como do estoque (`estoque_saida`, classe ESTOQUE) e o estorno
 * dela (`estoque_saida_estorno`), até a data, como movimentos da leitura (origem NFE_SAIDA). Moram fora da `estoque_movimento` porque as CHECKs
 * de lá fixam os tipos e as origens; quem lê os movimentos lê também estas (aqui, o fechamento e a contagem do fechamento). Sem a migração, não
 * há saída nenhuma: a leitura do estoque continua como antes.
 */
export async function lerFatosDeSaida(tenantId: string, ate: string): Promise<{ estrutura: boolean; movimentos: Array<Record<string, unknown>> }> {
    const ler = async (tabela: string, consulta: (de: number, ate: number) => PromiseLike<{ data: Array<Record<string, unknown>> | null; error: Erro }>) => {
        const todas: Array<Record<string, unknown>> = []
        for (let de = 0; ; de += PAGINA) {
            const r = await consulta(de, de + PAGINA - 1)
            if (r.error) {
                if (estruturaAusente(r.error)) return null
                throw new FalhaNoEstoque(tabela, r.error.message ?? 'erro')
            }
            todas.push(...(r.data ?? []))
            if ((r.data ?? []).length < PAGINA) return todas
        }
    }
    const saidas = await ler('estoque_saida', (a, b) => db().from('estoque_saida').select('id, item_id, data, quantidade, created_at, nota_saida_id, n_item, codigo')
        .eq('tenant_id', tenantId).eq('classe', 'ESTOQUE').lte('data', ate).order('data').order('created_at').range(a, b))
    if (saidas === null) return { estrutura: false, movimentos: [] }
    const estornos = (await ler('estoque_saida_estorno', (a, b) => db().from('estoque_saida_estorno').select('id, saida_id, item_id, data, quantidade, motivo, created_at')
        .eq('tenant_id', tenantId).lte('data', ate).order('data').order('created_at').range(a, b))) ?? []
    // o estorno aponta uma saída: a nota vem dela (a saída é sempre anterior ou do mesmo dia, e já está na lista)
    const notaIds = [...new Set(saidas.map((x) => String(x.nota_saida_id)))]
    const notas = new Map<string, { numero: string; serie: string; chave: string }>()
    for (let i = 0; i < notaIds.length; i += 200) {
        const parte = conferir('sped_nota_saida', await db().from('sped_nota_saida').select('id, numero, serie, chave').eq('tenant_id', tenantId).in('id', notaIds.slice(i, i + 200))) as Array<{ id: string; numero: string; serie: string; chave: string }>
        for (const n of parte) notas.set(n.id, { numero: n.numero, serie: n.serie, chave: n.chave })
    }
    const saidaDe = new Map(saidas.map((x) => [String(x.id), x]))
    const doc = (x: Record<string, unknown>) => {
        const n = notas.get(String(x.nota_saida_id))
        return n ? { ...n, item: num(x.n_item), codigo: String(x.codigo) } : null
    }
    return {
        estrutura: true,
        movimentos: [
            ...saidas.map((x): Record<string, unknown> => ({ id: x.id, item_id: x.item_id, data: x.data, tipo: 'SAIDA_NFE', origem: 'NFE_SAIDA', quantidade: x.quantidade, lote_id: null, baixa_id: null, estorno_de: null, motivo: null, created_at: x.created_at, saida: doc(x) })),
            ...estornos.map((x): Record<string, unknown> => {
                const s = saidaDe.get(String(x.saida_id))
                return { id: x.id, item_id: x.item_id, data: x.data, tipo: 'ESTORNO', origem: 'NFE_SAIDA', quantidade: x.quantidade, lote_id: null, baixa_id: null, estorno_de: x.saida_id, motivo: x.motivo, created_at: x.created_at, saida: s ? doc(s) : null }
            }),
        ],
    }
}

/** A contagem dos fatos de saída por NF-e até a data (a que o fechamento confere, somada à da `estoque_movimento`); 0 sem a migração. */
export async function contarFatosDeSaida(tenantId: string, ate: string): Promise<number> {
    const s = await db().from('estoque_saida').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('classe', 'ESTOQUE').lte('data', ate)
    if (s.error) { if (estruturaAusente(s.error)) return 0; throw new FalhaNoEstoque('estoque_saida', s.error.message ?? 'erro') }
    const e = await db().from('estoque_saida_estorno').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).lte('data', ate)
    if (e.error) { if (estruturaAusente(e.error)) return 0; throw new FalhaNoEstoque('estoque_saida_estorno', e.error.message ?? 'erro') }
    return Number(s.count ?? 0) + Number(e.count ?? 0)
}

/** Os movimentos gravados de cada item até a data (os da `estoque_movimento` e as saídas por NF-e), como o PEPS os lê. */
export async function movimentosPorItem(tenantId: string, ate: string): Promise<Map<string, MovimentoGravado[]>> {
    return (await lerGravados(tenantId, ate)).porItem
}

async function lerGravados(tenantId: string, ate: string) {
    const movsDoEstoque = await lerTudo<Record<string, unknown>>('estoque_movimento', (a, b) => db().from('estoque_movimento')
        .select('id, item_id, data, tipo, origem, quantidade, lote_id, baixa_id, estorno_de, motivo, created_at').eq('tenant_id', tenantId).lte('data', ate).order('data').order('created_at').range(a, b))
    const movs = [...movsDoEstoque, ...(await lerFatosDeSaida(tenantId, ate)).movimentos]
    const loteIds = movs.map((m) => m.lote_id).filter((x): x is string => typeof x === 'string')
    const lotes = new Map<string, Record<string, unknown>>()
    for (let i = 0; i < loteIds.length; i += 200) {
        const parte = conferir('estoque_lote', await db().from('estoque_lote').select('id, custo_unitario, data, nota:estoque_nota(id, numero, serie, fornecedor:estoque_fornecedor(razao_social, cnpj))')
            .eq('tenant_id', tenantId).in('id', loteIds.slice(i, i + 200))) as Array<Record<string, unknown>>
        for (const l of parte) lotes.set(String(l.id), l)
    }
    const baixaIds = [...new Set(movs.map((m) => m.baixa_id).filter((x): x is string => typeof x === 'string'))]
    const vendaDaBaixa = new Map<string, string | null>()
    if (baixaIds.length) {
        const b = conferir('estoque_baixa', await db().from('estoque_baixa').select('id, geracao, sale:sales(sale_code)').eq('tenant_id', tenantId).in('id', baixaIds)) as Array<{ id: string; geracao: number; sale: { sale_code: string | null } | null }>
        for (const x of b) vendaDaBaixa.set(x.id, `${x.sale?.sale_code ?? 'venda apagada'}${x.geracao > 1 ? ` (geração ${x.geracao})` : ''}`)
    }
    const rotuloDoLote = (l: Record<string, unknown>) => {
        const nota = l.nota as { numero: string; serie: string } | null
        return nota ? `NF ${nota.numero}-${nota.serie} de ${String(l.data).split('-').reverse().join('/')}` : `ajuste de ${String(l.data).split('-').reverse().join('/')}`
    }
    const porItem = new Map<string, MovimentoGravado[]>()
    const extra = new Map<string, Record<string, unknown>>()
    for (const m of movs) {
        const lote = m.lote_id ? lotes.get(String(m.lote_id)) : undefined
        const g: MovimentoGravado = {
            id: String(m.id), itemId: String(m.item_id), data: String(m.data), tipo: m.tipo as TipoDeMovimento, quantidade: num(m.quantidade),
            lote: lote ? { id: String(lote.id), custoUnitario: num(lote.custo_unitario), rotulo: rotuloDoLote(lote) } : null,
            estornoDe: (m.estorno_de as string | null) ?? null, criadoEm: String(m.created_at),
        }
        porItem.set(g.itemId, [...(porItem.get(g.itemId) ?? []), g])
        extra.set(g.id, m)
    }
    return { porItem, extra, lotes, vendaDaBaixa }
}

export async function lerMovimentacoes(tenantId: string, de: string, ate: string): Promise<Movimentacoes> {
    const itens = await lerItensDoEstoque(tenantId)
    const { porItem, extra, lotes, vendaDaBaixa } = await lerGravados(tenantId, ate)
    const panorama: Movimentacoes['panorama'] = []
    const fichas: Movimentacoes['fichas'] = {}
    const total = { inicial: 0, entradas: 0, saidas: 0, final: 0 }
    for (const item of itens) {
        const lista = porItem.get(item.id) ?? []
        if (!lista.length) continue
        const p = panoramaDoItem(item.id, lista, de, ate)
        panorama.push({ ...p, descricao: item.descricao, unidade: item.unidadeEstoque, codigoLigado: item.codigoLigado })
        total.inicial += p.inicial.valor; total.entradas += p.entradas.valor; total.saidas += p.saidas.valor; total.final += p.final.valor
        fichas[item.id] = {
            inicial: p.inicial,
            linhas: fichaDoItem(lista, ate).filter((l) => l.movimento.data >= de).map(({ movimento, ...resto }) => {
                const m = extra.get(movimento.id) as Record<string, unknown>
                const lote = movimento.lote ? lotes.get(movimento.lote.id) : undefined
                const nota = lote?.nota as { id: string; numero: string; serie: string; fornecedor: { razao_social: string; cnpj: string } } | null | undefined
                return {
                    ...resto, id: movimento.id, data: movimento.data, tipo: movimento.tipo, origem: String(m.origem), motivo: (m.motivo as string | null) ?? null,
                    nota: nota ? { id: nota.id, numero: nota.numero, serie: nota.serie, fornecedor: nota.fornecedor.razao_social, cnpj: nota.fornecedor.cnpj } : null,
                    venda: m.baixa_id ? vendaDaBaixa.get(String(m.baixa_id)) ?? null : null,
                    saida: (m.saida as LinhaDaFichaExibida['saida']) ?? null,
                }
            }),
        }
    }
    const c2 = (v: number) => Math.round(v * 100) / 100
    return { de, ate, itens, panorama, fichas, total: { inicial: c2(total.inicial), entradas: c2(total.entradas), saidas: c2(total.saidas), final: c2(total.final) } }
}

/** O saldo de hoje de cada CÓDIGO ligado (a coluna Quantidade dos Componentes). */
export async function lerSaldosPorCodigo(tenantId: string): Promise<Record<string, { quantidade: number; unidade: string }>> {
    const hoje = hojeEmSaoPaulo()
    const m = await lerMovimentacoes(tenantId, hoje, hoje)
    const saida: Record<string, { quantidade: number; unidade: string }> = {}
    for (const item of m.itens) {
        if (!item.codigoLigado) continue
        const p = m.panorama.find((x) => x.itemId === item.id)
        saida[item.codigoLigado] = { quantidade: p?.final.quantidade ?? 0, unidade: item.unidadeEstoque }
    }
    return saida
}

// ── o ajuste e as pendências ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function ajustar(tenantId: string, userId: string, a: AjusteValidado): Promise<{ movimentoId: string } | { recusa: string }> {
    const r = await db().rpc('estoque_ajustar', { p_tenant: tenantId, p_por: userId, p_item: a.itemId, p_data: a.data, p_tipo: a.tipo, p_quantidade: a.quantidade, p_custo_unitario: a.custoUnitario, p_motivo: a.motivo })
    if (r.error) {
        if (ehEstruturaAusente(r.error) || r.error.code === 'PGRST202' || r.error.code === '42883') throw new SemEstrutura()
        if (r.error.code === '23503') return { recusa: 'O item não é desta empresa.' }
        if (['22023', '23514'].includes(r.error.code)) return { recusa: traduzirMesFechado(r.error.message) }
        throw new FalhaNoEstoque('estoque_ajustar', r.error.message)
    }
    return { movimentoId: String(r.data.movimento_id) }
}

export type PendenciaAberta = { id: string; codigo: string; descricao: string | null; unidade: string; quantidade: number; motivo: string; detalhe: string; data: string; venda: string | null }

export async function lerPendencias(tenantId: string): Promise<PendenciaAberta[]> {
    const l = conferir('estoque_pendencia', await db().from('estoque_pendencia').select('id, codigo, descricao, unidade, quantidade, motivo, detalhe, baixa:estoque_baixa(data, estornada_em, sale:sales(sale_code))')
        .eq('tenant_id', tenantId).is('resolvida_em', null).order('codigo')) as Array<Record<string, unknown> & { baixa: { data: string; estornada_em: string | null; sale: { sale_code: string | null } | null } }>
    return l.filter((p) => p.baixa && p.baixa.estornada_em === null).map((p) => ({
        id: String(p.id), codigo: String(p.codigo), descricao: (p.descricao as string | null) ?? null, unidade: String(p.unidade), quantidade: num(p.quantidade),
        motivo: String(p.motivo), detalhe: String(p.detalhe), data: p.baixa.data, venda: p.baixa.sale?.sale_code ?? null,
    }))
}

/** Liga a pendência a um item (e o código ao item) e baixa, convertida na unidade do item; a unidade que não converte é recusa nomeada. */
export async function resolverPendencia(tenantId: string, userId: string, pendenciaId: string, itemId: string): Promise<{ movimentoId: string } | { recusa: string }> {
    const p = conferir('estoque_pendencia', await db().from('estoque_pendencia').select('id, codigo, descricao, unidade, unidade_compra, quantidade, plano, resolvida_em').eq('tenant_id', tenantId).eq('id', pendenciaId).maybeSingle()) as Record<string, unknown> | null
    if (!p) return { recusa: 'A pendência não é desta empresa.' }
    const it = conferir('estoque_item', await db().from('estoque_item').select('id, unidade_estoque').eq('tenant_id', tenantId).eq('id', itemId).maybeSingle()) as { id: string; unidade_estoque: string } | null
    if (!it) return { recusa: 'O item não é desta empresa.' }
    const plano = Array.isArray(p.plano) && p.plano.length ? (p.plano as PlanoDoCodigo[]) : null
    const material: MaterialDaObra = { codigoTabela: String(p.codigo), codigoMotor: String(p.codigo), descricao: (p.descricao as string | null) ?? null, caminho: plano ? 'perfil' : 'insumo',
        unidade: p.unidade as MaterialDaObra['unidade'], unidadeCompra: (p.unidade_compra as string | null) ?? null, quantidade: num(p.quantidade) }
    const q = quantidadeNaUnidade(material, it.unidade_estoque, plano)
    if ('detalhe' in q) return { recusa: `O código ${String(p.codigo)} não baixa no item escolhido: ${q.detalhe}.` }
    const r = await db().rpc('estoque_resolver_pendencia', { p_tenant: tenantId, p_por: userId, p_pendencia: pendenciaId, p_item: itemId, p_quantidade: q.quantidade })
    if (r.error) {
        if (['23505', '22023', '42501'].includes(r.error.code)) return { recusa: traduzirMesFechado(r.error.message) }
        if (r.error.code === '23505') return { recusa: r.error.message }
        throw new FalhaNoEstoque('estoque_resolver_pendencia', r.error.message)
    }
    return { movimentoId: String(r.data.movimento_id) }
}

// ── a baixa da produção ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type PendenciaPreparada = BaixaCalculada['pendencias'][number] & { plano: PlanoDoCodigo[] | null; unidadeCompra: string | null }
export type BaixaPreparada = Omit<BaixaCalculada, 'pendencias'> & {
    pendencias: PendenciaPreparada[]
    /** O cálculo vigente de cada item de cada precificação, CONGELADO na baixa (fato). */
    calculos: Array<{ orcamentoId: string; numero: number; orcamentoItemId: string; calculoId: string | null }>
    itensSemCalculo: string[]
    itensDoEstoque: Map<string, ItemDoEstoque>
}

/** Os materiais da venda (todas as precificações I.A., o cálculo vigente) e o plano de barras, convertidos em baixa e pendências. */
export async function prepararBaixa(tenantId: string, vendaId: string): Promise<BaixaPreparada> {
    const v = await db().from('sale_items').select('description, products(code, name)').eq('sale_id', vendaId)
    if (v.error) throw new FalhaNoEstoque('sale_items', v.error.message)
    const linhas = (v.data ?? []) as Array<{ description: string | null; products: { code: string | null; name: string | null } | null }>
    const numeros = [...new Set(linhas.map((i) => (i.products?.code ? numeroDoCodigo(i.products.code) : null)).filter((n): n is number => n !== null))]
    const itensSemCalculo = linhas.filter((i) => !(i.products?.code && numeroDoCodigo(i.products.code) !== null)).map((i) => (i.products?.name ?? '').trim() || (i.description ?? '').trim() || 'item sem descrição')
    const materiais: MaterialDaObra[] = []
    const planos: PlanoDoCodigo[] = []
    const semPlano: Array<{ codigo: string; motivo: string }> = []
    const calculos: BaixaPreparada['calculos'] = []
    const pecas: Parameters<typeof montarBarrasDoPedido>[0][number][] = []
    if (numeros.length) {
        const o = await db().from('orcamentista_orcamento').select('id, numero').eq('tenant_id', tenantId).in('numero', numeros).is('deleted_at', null)
        if (o.error) throw new FalhaNoEstoque('orcamentista_orcamento', o.error.message)
        for (const orc of ((o.data ?? []) as Array<{ id: string; numero: number }>).sort((a, b) => a.numero - b.numero)) {
            const col = await coletarMateriais(tenantId, orc.id)
            for (const i of col.itens) calculos.push({ orcamentoId: orc.id, numero: orc.numero, orcamentoItemId: i.id, calculoId: i.calculo_id })
            for (const m of col.materiais) {
                materiais.push({ codigoTabela: m.codigo_na_tabela ?? null, codigoMotor: m.codigo, descricao: m.descricao, caminho: m.caminho, unidade: unidadeDoConsumo(m), unidadeCompra: m.unidade_compra, quantidade: m.consumo_item })
            }
            const b = await coletarBarras(tenantId, orc.id, `IA-${orc.numero}`)
            if ('semMigracao' in b) { for (const m of col.materiais.filter((x) => x.caminho === 'perfil')) semPlano.push({ codigo: m.codigo_na_tabela ?? m.codigo, motivo: b.semMigracao }); continue }
            pecas.push(...b.pecas)
        }
        // UM plano para a obra inteira (as peças de todas as precificações juntas, como no relatório agrupado): é o que sai da prateleira
        const plano = montarBarrasDoPedido(pecas, new Map())
        for (const p of plano.perfis) planos.push({ codigo: p.codigo, barras: p.n_barras, barraMm: p.barra_mm })
        for (const s of plano.semPlano) semPlano.push({ codigo: s.codigo, motivo: s.motivo })
    }
    const itens = await lerItensDoEstoque(tenantId)
    const ligados = new Map<string, ItemLigado>(itens.filter((i) => i.codigoLigado).map((i) => [i.codigoLigado as string, { itemId: i.id, unidadeEstoque: i.unidadeEstoque }]))
    const b = calcularBaixa(materiais, planos, semPlano, ligados)
    // a pendência leva o plano (para baixar em barras quando for ligada depois) e a unidade de compra
    const pendencias = b.pendencias.map((p) => ({ ...p, plano: materiais.some((m) => m.caminho === 'perfil' && m.codigoTabela === p.codigo) ? planos.filter((x) => x.codigo === p.codigo) : null, unidadeCompra: materiais.find((m) => (m.codigoTabela ?? m.codigoMotor) === p.codigo)?.unidadeCompra ?? null }))
    return { itens: b.itens, pendencias, calculos, itensSemCalculo, itensDoEstoque: new Map(itens.map((i) => [i.id, i])) }
}

/** Cria um item do estoque (o código ligado repetido é recusa nomeada: um código, um item). */
export async function criarItem(tenantId: string, userId: string, n: ItemNovo): Promise<{ item: ItemDoEstoque } | { recusa: string }> {
    const r = await db().from('estoque_item').insert({
        tenant_id: tenantId, descricao: n.descricao, ncm: n.ncm, cest: n.cest, ean: n.ean, unidade_estoque: n.unidadeEstoque, codigo_ligado: n.codigoLigado, criado_por: userId,
    }).select('id, descricao, unidade_estoque, codigo_ligado, ncm, cest, ean').single()
    if (r.error) {
        if (r.error.code === '23505') return { recusa: `O código ${n.codigoLigado} já está ligado a outro item do estoque.` }
        if (r.error.code === '23514') return { recusa: 'O item não passou na conferência do banco (descrição, NCM, CEST, EAN ou unidade).' }
        conferir('estoque_item', r)
    }
    const l = r.data as Record<string, unknown>
    return { item: { id: String(l.id), descricao: String(l.descricao), unidadeEstoque: String(l.unidade_estoque), codigoLigado: (l.codigo_ligado as string | null) ?? null, ncm: (l.ncm as string | null) ?? null, cest: (l.cest as string | null) ?? null, ean: (l.ean as string | null) ?? null } }
}

// ── as contas a pagar das notas (a lista de notas de Movimentações e a origem no Fluxo de Caixa) ─────────────────────────────────────────────

/** A identificação da nota e do fornecedor, LIDA pelo vínculo (estoque_nota + estoque_fornecedor), nunca de uma cópia no lançamento. */
export type IdentificacaoLida = {
    notaId: string; numero: string; serie: string; chave: string | null; emitidaEm: string; valorTotal: number | null; origem: string
    fornecedor: { id: string; cnpj: string; razaoSocial: string; uf: string | null }
}
export type ParcelaDaNota = {
    parcela: number; de: number; duplicata: string | null
    /** CRIADA: a conta nasceu da nota; VINCULADA: a conta já existia no Fluxo de Caixa (o passado) e foi só ligada. */
    origem: 'CRIADA' | 'VINCULADA'
    /** O lançamento do Fluxo de Caixa; nulo = excluído lá (a ligação fica). */
    lancamento: { id: string; vencimento: string | null; valor: number; pagoEm: string | null; forma: string | null; ativo: boolean } | null
}
export type NotaComFinanceiro = IdentificacaoLida & {
    dataEntrada: string
    /** Nulo = nota anterior ao aceite (antes da 20261228000002). */
    financeiro: { modo: 'CONTAS_A_PAGAR' | 'SEM_FINANCEIRO'; valorAPagar: number | null; forma: string | null; categoria: string | null; motivo: string | null } | null
    /** Nulo = o chamador não tem acesso ao Fluxo de Caixa (as parcelas não são mostradas). */
    parcelas: ParcelaDaNota[] | null
    /**
     * O arquivo XML guardado (`nota_fiscal_xml`, 20261229000002): true = guardado (o botão "Baixar XML"); false = a nota entrou pelo XML antes
     * da guarda, só com o hash (o "Anexar XML"); nulo = a nota é manual (não há arquivo), ou a guarda ainda não está no banco.
     */
    xmlGuardado: boolean | null
}

const SELECT_DA_NOTA = 'id, numero, serie, chave, emitida_em, data_entrada, valor_total, origem, fornecedor:estoque_fornecedor(id, cnpj, razao_social, uf)'
function identificacao(n: Record<string, unknown>): IdentificacaoLida {
    const f = n.fornecedor as { id: string; cnpj: string; razao_social: string; uf: string | null }
    return {
        notaId: String(n.id), numero: String(n.numero), serie: String(n.serie), chave: (n.chave as string | null) ?? null, emitidaEm: String(n.emitida_em),
        valorTotal: n.valor_total === null || n.valor_total === undefined ? null : num(n.valor_total), origem: String(n.origem),
        fornecedor: { id: f.id, cnpj: f.cnpj, razaoSocial: f.razao_social, uf: f.uf ?? null },
    }
}

async function lerParcelas(tenantId: string, notaIds: readonly string[]): Promise<Map<string, ParcelaDaNota[]>> {
    const porNota = new Map<string, ParcelaDaNota[]>()
    for (let i = 0; i < notaIds.length; i += 200) {
        const l = conferir('estoque_nota_parcela', await db().from('estoque_nota_parcela')
            .select('nota_id, parcela, de, duplicata, origem, lancamento:cash_entries(id, due_date, amount, paid_date, payment_method, is_active)')
            .eq('tenant_id', tenantId).in('nota_id', notaIds.slice(i, i + 200)).order('parcela')) as Array<Record<string, unknown>>
        for (const x of l) {
            const c = x.lancamento as { id: string; due_date: string | null; amount: unknown; paid_date: string | null; payment_method: string | null; is_active: boolean | null } | null
            const p: ParcelaDaNota = {
                parcela: Number(x.parcela), de: Number(x.de), duplicata: (x.duplicata as string | null) ?? null, origem: x.origem === 'VINCULADA' ? 'VINCULADA' : 'CRIADA',
                lancamento: c ? { id: c.id, vencimento: c.due_date, valor: num(c.amount), pagoEm: c.paid_date, forma: c.payment_method, ativo: c.is_active !== false } : null,
            }
            porNota.set(String(x.nota_id), [...(porNota.get(String(x.nota_id)) ?? []), p])
        }
    }
    return porNota
}

/** As notas que entraram no período (pela data de entrada), com o aceite e, para quem vê o Fluxo de Caixa, as parcelas e o status de cada uma. */
export async function lerNotasComFinanceiro(tenantId: string, de: string, ate: string, comParcelas: boolean): Promise<NotaComFinanceiro[]> {
    const notas = await lerTudo<Record<string, unknown>>('estoque_nota', (a, b) => db().from('estoque_nota').select(SELECT_DA_NOTA)
        .eq('tenant_id', tenantId).gte('data_entrada', de).lte('data_entrada', ate).order('data_entrada', { ascending: false }).range(a, b))
    const ids = notas.map((n) => String(n.id))
    const fin = new Map<string, Record<string, unknown>>()
    for (let i = 0; i < ids.length; i += 200) {
        const l = conferir('estoque_nota_financeiro', await db().from('estoque_nota_financeiro').select('nota_id, modo, valor_a_pagar, forma, categoria, motivo')
            .eq('tenant_id', tenantId).in('nota_id', ids.slice(i, i + 200))) as Array<Record<string, unknown>>
        for (const x of l) fin.set(String(x.nota_id), x)
    }
    const parcelas = comParcelas ? await lerParcelas(tenantId, ids) : null
    const comXml = await notasComXml(tenantId, ids)
    return notas.map((n) => {
        const f = fin.get(String(n.id))
        return {
            ...identificacao(n), dataEntrada: String(n.data_entrada),
            financeiro: f ? { modo: f.modo as 'CONTAS_A_PAGAR' | 'SEM_FINANCEIRO', valorAPagar: f.valor_a_pagar === null ? null : num(f.valor_a_pagar), forma: (f.forma as string | null) ?? null,
                categoria: (f.categoria as string | null) ?? null, motivo: (f.motivo as string | null) ?? null } : null,
            parcelas: parcelas ? parcelas.get(String(n.id)) ?? [] : null,
            xmlGuardado: n.origem !== 'XML' || comXml === null ? null : comXml.has(String(n.id)),
        }
    })
}

// ── o arquivo XML da nota (a guarda de 5 anos: dono do produto, 29/12/2026) ─────────────────────────────────────────────────────────────────

/** Das notas pedidas, as que têm o arquivo guardado; nulo = a guarda ainda não está no banco (a lista continua, sem o botão). */
export async function notasComXml(tenantId: string, notaIds: readonly string[]): Promise<Set<string> | null> {
    const saida = new Set<string>()
    for (let i = 0; i < notaIds.length; i += 200) {
        const r = await db().from('nota_fiscal_xml').select('estoque_nota_id').eq('tenant_id', tenantId).in('estoque_nota_id', notaIds.slice(i, i + 200))
        if (r.error) { if (estruturaAusente(r.error)) return null; throw new FalhaNoEstoque('nota_fiscal_xml', r.error.message ?? 'erro') }
        for (const x of (r.data ?? []) as Array<{ estoque_nota_id: string }>) saida.add(String(x.estoque_nota_id))
    }
    return saida
}

export type ArquivoXmlGuardado = { chave: string; sha256: string; conteudo: string }

/** O arquivo guardado de uma nota ou de um documento DESTA empresa; nulo = não há (ou não é desta empresa: a mesma resposta, sem dizer qual). */
export async function lerArquivoXml(tenantId: string, dono: { estoqueNotaId: string } | { documentoId: string }): Promise<ArquivoXmlGuardado | null> {
    const [coluna, id] = 'estoqueNotaId' in dono ? ['estoque_nota_id', dono.estoqueNotaId] : ['documento_id', dono.documentoId]
    const r = await db().from('nota_fiscal_xml').select('chave, sha256, conteudo').eq('tenant_id', tenantId).eq(coluna, id).maybeSingle()
    if (r.error) { if (estruturaAusente(r.error)) throw new SemEstrutura(AVISO_XML_SEM_ESTRUTURA); throw new FalhaNoEstoque('nota_fiscal_xml', r.error.message ?? 'erro') }
    const x = r.data as { chave: string; sha256: string; conteudo: string } | null
    return x ? { chave: String(x.chave), sha256: String(x.sha256), conteudo: String(x.conteudo) } : null
}

/**
 * O "ANEXAR XML" da nota importada antes da guarda (só com o hash): o arquivo só entra se o sha256 dele for o gravado no aceite e a chave for a
 * da nota. Guarda o arquivo e preenche, dos totais destacados (vProd, ICMS, PIS, COFINS, IPI), SÓ os nulos (o arquivo é o mesmo: fato histórico
 * do documento). Não toca lote, movimento, parcela, conta nem crédito (`estoque_anexar_xml`).
 */
export async function anexarXml(tenantId: string, userId: string, notaId: string, texto: string): Promise<{ ok: true; sha256: string; destacadosPreenchidos: boolean } | { recusa: string }> {
    const n = conferir('estoque_nota', await db().from('estoque_nota').select('id, numero, serie, chave, xml_sha256, origem').eq('tenant_id', tenantId).eq('id', notaId).maybeSingle()) as
        { id: string; numero: string; serie: string; chave: string | null; xml_sha256: string | null; origem: string } | null
    if (!n) return { recusa: 'A nota não é desta empresa.' }
    if (n.origem !== 'XML' || !n.xml_sha256 || !n.chave) return { recusa: `A NF ${n.numero}-${n.serie} foi lançada à mão, sem XML: não há arquivo a anexar.` }
    const semGuarda = motivoDoArquivo(texto)
    if (semGuarda) return { recusa: `O arquivo não pode ser guardado: ${semGuarda}.` }
    const sha = sha256(texto)
    if (sha !== n.xml_sha256) return { recusa: `O arquivo não é o desta nota: o sha256 do arquivo (${sha.slice(0, 12)}…) difere do gravado no aceite (${n.xml_sha256.slice(0, 12)}…). Nada foi alterado.` }
    const lida = lerNfe(texto)
    if ('motivo' in lida) return { recusa: `O arquivo não é uma NF-e legível: ${lida.motivo}.` }
    if (lida.nota.chave !== n.chave) return { recusa: `O arquivo é da chave ${lida.nota.chave}, e a nota é da chave ${n.chave}. Nada foi alterado.` }
    const t = lida.nota.totais
    const r = await db().rpc('estoque_anexar_xml', { p_tenant: tenantId, p_por: userId, p_nota: notaId, p_xml: texto,
        p_destacados: { produtos: t?.produtos ?? null, icms: t?.icms ?? null, pis: t?.pis ?? null, cofins: t?.cofins ?? null, ipi: t?.ipi ?? null } })
    if (r.error) {
        if (estruturaAusente(r.error)) throw new SemEstrutura(AVISO_XML_SEM_ESTRUTURA)
        if (['22023', '23505'].includes(r.error.code)) return { recusa: traduzir(String(r.error.message)) }
        throw new FalhaNoEstoque('estoque_anexar_xml', r.error.message)
    }
    return { ok: true, sha256: String(r.data.xml_sha256), destacadosPreenchidos: r.data.destacados_preenchidos === true }
}

export type OrigemDoLancamento = IdentificacaoLida & { parcela: number; de: number; duplicata: string | null }

/** A ORIGEM de cada lançamento do Fluxo de Caixa que veio de uma nota de compra: a nota e o fornecedor pelo vínculo, a parcela e a duplicata. */
export async function lerOrigemDosLancamentos(tenantId: string, lancamentos: readonly string[]): Promise<Record<string, OrigemDoLancamento>> {
    const saida: Record<string, OrigemDoLancamento> = {}
    for (let i = 0; i < lancamentos.length; i += 200) {
        const l = conferir('estoque_nota_parcela', await db().from('estoque_nota_parcela').select(`cash_entry_id, parcela, de, duplicata, nota:estoque_nota(${SELECT_DA_NOTA})`)
            .eq('tenant_id', tenantId).in('cash_entry_id', lancamentos.slice(i, i + 200))) as Array<Record<string, unknown>>
        for (const x of l) saida[String(x.cash_entry_id)] = { ...identificacao(x.nota as Record<string, unknown>), parcela: Number(x.parcela), de: Number(x.de), duplicata: (x.duplicata as string | null) ?? null }
    }
    return saida
}

// ── o livro de créditos (a leitura pronta para a tela "Créditos de impostos" do PR seguinte) ────────────────────────────────────────────────

/** As linhas do livro com competência no período, mais todas as "a apropriar" (sem competência até a baixa). */
export async function lerLivroDeCreditos(tenantId: string, de: string, ate: string): Promise<LinhaDoLivro[]> {
    const cols = 'tributo, valor, momento, status, competencia, ano_teste'
    const [noPeriodo, pendentes] = await Promise.all([
        lerTudo<Record<string, unknown>>('credito_lancamento', (a, b) => db().from('credito_lancamento').select(cols).eq('tenant_id', tenantId).gte('competencia', de).lte('competencia', ate).order('competencia').range(a, b)),
        lerTudo<Record<string, unknown>>('credito_lancamento', (a, b) => db().from('credito_lancamento').select(cols).eq('tenant_id', tenantId).eq('status', 'A_APROPRIAR').range(a, b)),
    ])
    return [...noPeriodo, ...pendentes].map((l) => ({ tributo: l.tributo as LinhaDoLivro['tributo'], valor: num(l.valor), momento: l.momento as LinhaDoLivro['momento'],
        status: l.status as LinhaDoLivro['status'], competencia: (l.competencia as string | null) ?? null, anoTeste: l.ano_teste === true }))
}
