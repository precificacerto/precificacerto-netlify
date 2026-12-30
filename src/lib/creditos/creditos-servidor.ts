/**
 * OS CRÉDITOS DAS DESPESAS NO SERVIDOR (dono do produto, 28/12/2026). A regra é pura e mora em `src/utils/creditos/`; aqui se lê e se grava,
 * sempre no tenant do chamador, pelo service_role (a migração 20261228000003 fecha as tabelas a anon/authenticated; a escrita é só pela função
 * `credito_registrar_documento`).
 *
 *  - REGISTRAR o documento de uma conta a pagar: o XML relido aqui (nunca a identificação que o cliente diz ter lido), a matriz (regime ×
 *    destinação × segmento) conferindo cada crédito, o anexo gravado no bucket privado `comprovantes` (diretório do tenant) e a função, numa
 *    transação, ligando a série inteira e gravando os créditos no livro;
 *  - LER a seção de uma conta (o documento, a situação e os créditos de cada parcela), a lista "sem documento" do mês, o aviso de duplicidade,
 *    as notas de material que podem ser vinculadas e o quadro da tela "Créditos de impostos" com a origem de cada valor.
 * Sem a migração, cada leitura diz o aviso nomeado (409), nunca 500.
 */
import { randomUUID } from 'crypto'
import { supabaseAdmin } from '@/supabase/admin'
import { ehEstruturaAusente } from '@/utils/pcp/datas-do-pcp'
import { AVISO_XML_SEM_ESTRUTURA, FalhaNoEstoque, SemEstrutura, lerArquivoXml, lerContextoFiscal, motivoDoArquivo, type ArquivoXmlGuardado } from '@/lib/estoque/estoque-servidor'
import { TOLERANCIA_DO_VALOR, TOLERANCIA_EM_DIAS } from '@/utils/estoque/condicao-de-pagamento'
import { aquisicaoDoDocumentoManual, conferirPelaMatriz, creditoPisCofinsDaDespesa, matrizDaDespesa, pisCofinsCreditaNaDespesa, type AquisicaoDaDespesa } from '@/utils/creditos/credito-da-despesa'
import { lerDocumentoDoXml } from '@/utils/creditos/documento-do-xml'
import { possiveisDuplicidades, type CandidatoDeDuplicidade, type PossivelDuplicidade, type ReferenciaDoCandidato } from '@/utils/creditos/duplicidade'
import type { LinhaComOrigem } from '@/utils/creditos/quadro-de-creditos'
import { linhasDasNotasAntigas, type ContaDaNotaAntiga } from '@/utils/creditos/creditos-das-notas-antigas'
import { creditosDeDespesaDoLivro, creditosDoLivroPorMes, type CreditoDoLivroNaDre } from '@/utils/creditos/creditos-do-livro-na-dre'
import type { LivroDoHub } from '@/utils/recalc-expense-config'
import { ROTULO_DO_TIPO, type TipoDeDocumento } from '@/utils/creditos/credito-da-despesa'
import type { PedidoDeDocumento, PedidoDeDuplicidade } from '@/utils/creditos/validacao-dos-creditos'
import { RECUSA_MULTA_NA_SECAO_CREDITOS, ehMultaPorAtraso } from '@/utils/multa-por-atraso'
import type { NotaDoResumo } from '@/utils/resumo-da-parcela'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as tabelas novas são posteriores a `database.types.ts`
const db = () => supabaseAdmin as any

export const AVISO_CREDITOS_SEM_ESTRUTURA =
    'Os créditos das despesas ainda não estão no banco (migração 20261228000003, aplicada pelo pipeline depois do merge): a seção Créditos não grava nem lê até lá.'
export const BUCKET_DOS_ANEXOS = 'comprovantes'

type Erro = { code?: string; message?: string } | null
function conferir<T>(onde: string, r: { data: T; error: Erro }): T {
    if (r.error) {
        if (ehEstruturaAusente(r.error) || r.error.code === 'PGRST202' || r.error.code === '42883') throw new SemEstrutura(AVISO_CREDITOS_SEM_ESTRUTURA)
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
async function emLotes<T>(ids: readonly string[], ler: (lote: string[]) => Promise<T[]>): Promise<T[]> {
    const saida: T[] = []
    const unicos = [...new Set(ids)]
    for (let i = 0; i < unicos.length; i += 200) saida.push(...await ler(unicos.slice(i, i + 200)))
    return saida
}
const num = (v: unknown): number => Number(v)
const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

// ── registrar ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ResultadoDoRegistro = { ok: true; lancamentos: number; creditos: number } | { ok: false; recusa: string }
const TIPO_DO_ANEXO = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' } as const

export async function registrarDocumento(tenantId: string, userId: string, p: PedidoDeDocumento): Promise<ResultadoDoRegistro> {
    // a multa por atraso não gera crédito (dono do produto, 29/12/2026): a conta dela não recebe documento
    const origem = conferir('cash_entries', await db().from('cash_entries').select('origin_type').eq('tenant_id', tenantId).eq('id', p.contaId).maybeSingle()) as
        { origin_type?: string | null } | null
    if (ehMultaPorAtraso(origem)) return { ok: false, recusa: RECUSA_MULTA_NA_SECAO_CREDITOS }
    let doc: Record<string, unknown>
    if (p.documento.origem === 'ESTOQUE') {
        doc = { estoque_nota_id: p.documento.estoqueNotaId }
    } else {
        const { fiscal, cnpjDaEmpresa } = await lerContextoFiscal(tenantId)
        let ident: Record<string, unknown>
        // as aquisições do crédito de PIS/COFINS (a regra do comprador, 30/12/2026): do XML relido aqui, ou do total e do ICMS digitados
        let aquisicoes: AquisicaoDaDespesa[] = []
        if (p.documento.origem === 'XML') {
            // o arquivo é guardado junto com o documento (a guarda de 5 anos, migração 20261229000002): o que não cabe na guarda não entra
            const semGuarda = motivoDoArquivo(p.documento.xml)
            if (semGuarda) return { ok: false, recusa: `O XML não pode ser guardado: ${semGuarda}.` }
            const l = lerDocumentoDoXml(p.documento.xml)
            if ('motivo' in l) return { ok: false, recusa: l.motivo }
            const d = l.documento
            if (d.destinatarioCnpj && cnpjDaEmpresa && d.destinatarioCnpj !== cnpjDaEmpresa) {
                return { ok: false, recusa: `O destinatário do documento (CNPJ ${d.destinatarioCnpj}) não é a empresa (CNPJ ${cnpjDaEmpresa}): o crédito não é dela.` }
            }
            if (p.documento.dataEntrada < d.emitidaEm) return { ok: false, recusa: `A data de entrada (${p.documento.dataEntrada}) é anterior à emissão do documento (${d.emitidaEm}).` }
            ident = { tipo: d.tipo, chave: d.chave, numero: d.numero, serie: d.serie, emitente_cnpj: d.emitenteCnpj, emitente_nome: d.emitenteNome, emitida_em: d.emitidaEm,
                valor_total: d.valorTotal, origem: 'XML' }
            aquisicoes = d.aquisicoesPisCofins
        } else {
            const d = p.documento
            ident = { tipo: d.tipo, chave: d.chave, numero: d.numero, serie: d.serie, emitente_cnpj: d.emitenteCnpj, emitente_nome: d.emitenteNome, emitida_em: d.emitidaEm,
                valor_total: d.valorTotal, origem: 'MANUAL' }
            // a base só é exigida quando a matriz credita: sem crédito a calcular, o total e o ICMS continuam opcionais
            if (pisCofinsCreditaNaDespesa(fiscal.regime, fiscal.segmento, d.destinacao, d.tipo).credita) {
                const a = aquisicaoDoDocumentoManual(d.valorTotal, d.icmsDestacado)
                if ('falta' in a) return { ok: false, recusa: a.falta }
                aquisicoes = [a]
            }
        }
        const conferido = conferirPelaMatriz(p.documento.creditos, matrizDaDespesa(fiscal.regime, fiscal.segmento, p.documento.destinacao))
        if ('recusa' in conferido) return { ok: false, recusa: conferido.recusa }
        const tipo = p.documento.origem === 'XML' ? 'NFE' : p.documento.tipo
        const pc = creditoPisCofinsDaDespesa({ regime: fiscal.regime, segmento: fiscal.segmento, destinacao: p.documento.destinacao, tipo, aquisicoes })
        if ('recusa' in pc) return { ok: false, recusa: pc.recusa }
        const creditos = { ...p.documento.creditos, ...(pc.pis > 0 ? { PIS: pc.pis } : {}), ...(pc.cofins > 0 ? { COFINS: pc.cofins } : {}) }
        doc = { ...ident, data_entrada: p.documento.dataEntrada, destinacao: p.documento.destinacao, creditos }
    }

    let anexo: string | null = null
    if (p.anexo) {
        anexo = `${tenantId}/documentos-fiscais/${randomUUID()}.${p.anexo.extensao}`
        const up = await supabaseAdmin.storage.from(BUCKET_DOS_ANEXOS).upload(anexo, Buffer.from(p.anexo.bytes), { contentType: TIPO_DO_ANEXO[p.anexo.extensao], upsert: false })
        if (up.error) throw new FalhaNoEstoque(`storage ${BUCKET_DOS_ANEXOS}`, up.error.message)
        doc = { ...doc, anexo_path: anexo, anexo_nome: p.anexo.nome }
    }
    // a NF-e lida do XML grava o documento E o arquivo numa transação (`credito_registrar_documento_com_xml`); as outras, como antes
    const comXml = p.documento.origem === 'XML'
    const r = comXml
        ? await db().rpc('credito_registrar_documento_com_xml', { p_tenant: tenantId, p_por: userId, p_conta: p.contaId, p_doc: doc, p_xml: (p.documento as { xml: string }).xml })
        : await db().rpc('credito_registrar_documento', { p_tenant: tenantId, p_por: userId, p_conta: p.contaId, p_doc: doc })
    if (r.error) {
        // o anexo gravado sem o documento não fica órfão no bucket
        if (anexo) await supabaseAdmin.storage.from(BUCKET_DOS_ANEXOS).remove([anexo])
        // sem a guarda do XML no banco, o documento do XML não é gravado (nada entra sem o arquivo)
        if (comXml && (r.error.code === 'PGRST202' || r.error.code === '42883')) throw new SemEstrutura(AVISO_XML_SEM_ESTRUTURA)
        if (r.error.code === '22023' || r.error.code === '23505') return { ok: false, recusa: String(r.error.message) }
        conferir('credito_registrar_documento', r)
    }
    const d = r.data as { lancamentos: number; creditos: number }
    return { ok: true, lancamentos: Number(d.lancamentos), creditos: Number(d.creditos) }
}

// ── a seção de uma conta ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SituacaoDoDocumento = 'SEM_DOCUMENTO' | 'DOCUMENTO' | 'NOTA_DE_MATERIAL' | 'PARCELA_DE_NOTA' | 'NOTA_DE_COMPRA_ANTIGA'
export type CreditoDaConta = { id: string; tributo: string; valor: number; momento: string; status: string; competencia: string | null; anoTeste: boolean; lancamento: string | null }
export type SecaoDaConta = {
    situacao: SituacaoDoDocumento
    parcelas: Array<{ id: string; numero: number | null; valor: number; vencimento: string | null; pagoEm: string | null }>
    documento: { tipo: string; numero: string | null; serie: string | null; chave: string | null; emitenteCnpj: string | null; emitenteNome: string | null; emitidaEm: string | null
        dataEntrada: string | null; valorTotal: number | null; destinacao: string | null; anexoNome: string | null; anexoUrl: string | null
        /** O arquivo XML guardado (o botão "Baixar XML"): true = guardado; false = a NF-e entrou pelo XML antes da guarda; nulo = não se aplica ou sem a guarda no banco. */
        xmlGuardado?: boolean | null } | null
    creditos: CreditoDaConta[]
    /**
     * O que o "Resumo da parcela" precisa além do que já está aqui (dono do produto, 29/12/2026): o regime (quem credita o quê) e os valores
     * da NOTA INTEIRA que a entrada gravou (`estoque_nota_financeiro`): o CBS e o IBS destacados e, desde a 20261229000002, o valor dos produtos
     * (vProd) e o ICMS, PIS, COFINS e IPI destacados (o `ICMSTot` da nota). Nas notas anteriores esses vão nulos: a linha some. O documento da
     * conta (documento_fiscal) não grava os totais: o resumo dele continua só com os créditos.
     */
    resumo?: { regime: string | null; nota: NotaDoResumo | null }
}

/** As colunas do crédito que o bloco fiscal antigo grava na própria conta (o que a DRE lê). */
const VALORES_DO_BLOCO_ANTIGO = ['valor_icms', 'valor_pis', 'valor_cofins', 'valor_ipi', 'valor_cbs', 'valor_ibs'] as const
const COLUNAS_DA_CONTA = `id, amount, due_date, paid_date, description, installment_group_id, installment_number, installment_total, purchase_invoice_id, is_active, reversed_at, expense_category, expense_group, ${VALORES_DO_BLOCO_ANTIGO.join(', ')}`
/** A conta tem crédito de NOTA ANTIGA: a nota de compra (`purchase_invoices`) ou algum `valor_*` diferente de zero (a mesma regra da função do banco). */
const temCreditoAntigo = (c: Record<string, unknown>) => !!c.purchase_invoice_id || VALORES_DO_BLOCO_ANTIGO.some((k) => { const v = Number(c[k] ?? 0); return Number.isFinite(v) && v !== 0 })
const COLUNAS_DO_LIVRO = 'id, tributo, valor, momento, status, competencia, ano_teste, cash_entry_id, documento_tipo, documento_id, estoque_nota_id'
const credito = (l: Record<string, unknown>): CreditoDaConta => ({ id: String(l.id), tributo: String(l.tributo), valor: num(l.valor), momento: String(l.momento), status: String(l.status),
    competencia: (l.competencia as string | null) ?? null, anoTeste: l.ano_teste === true, lancamento: (l.cash_entry_id as string | null) ?? null })

/** A série da conta (as parcelas ativas do mesmo grupo, ou só ela); nulo = não é despesa desta empresa. */
async function lerSerie(tenantId: string, contaId: string): Promise<Array<Record<string, unknown>> | null> {
    const conta = conferir('cash_entries', await db().from('cash_entries').select(COLUNAS_DA_CONTA).eq('tenant_id', tenantId).eq('id', contaId).eq('type', 'EXPENSE').maybeSingle()) as Record<string, unknown> | null
    if (!conta) return null
    if (!conta.installment_group_id) return [conta]
    const serie = conferir('cash_entries', await db().from('cash_entries').select(COLUNAS_DA_CONTA).eq('tenant_id', tenantId).eq('type', 'EXPENSE')
        .eq('installment_group_id', conta.installment_group_id).not('is_active', 'is', false).order('installment_number')) as Array<Record<string, unknown>>
    return serie.some((x) => x.id === contaId) ? serie : [conta, ...serie]
}

async function regimeDo(tenantId: string): Promise<string | null> {
    return (await lerContextoFiscal(tenantId)).fiscal.regime
}

export async function lerSecaoDaConta(tenantId: string, contaId: string): Promise<SecaoDaConta | null> {
    const serie = await lerSerie(tenantId, contaId)
    if (!serie) return null
    const ids = serie.map((x) => String(x.id))
    const parcelas = serie.map((x) => ({ id: String(x.id), numero: (x.installment_number as number | null) ?? null, valor: num(x.amount), vencimento: (x.due_date as string | null) ?? null,
        pagoEm: (x.paid_date as string | null) ?? null }))
    const [ligacoes, deNota, livro] = await Promise.all([
        db().from('despesa_documento').select('cash_entry_id, documento_id, estoque_nota_id').eq('tenant_id', tenantId).in('cash_entry_id', ids),
        db().from('estoque_nota_parcela').select('cash_entry_id, nota_id').eq('tenant_id', tenantId).in('cash_entry_id', ids),
        db().from('credito_lancamento').select(COLUNAS_DO_LIVRO).eq('tenant_id', tenantId).in('cash_entry_id', ids),
    ])
    const lig = (conferir('despesa_documento', ligacoes) as Array<Record<string, unknown>>)[0] ?? null
    const parc = (conferir('estoque_nota_parcela', deNota) as Array<Record<string, unknown>>)[0] ?? null
    const creditos = (conferir('credito_lancamento', livro) as Array<Record<string, unknown>>).map(credito)
    if (lig?.documento_id) {
        const d = conferir('documento_fiscal', await db().from('documento_fiscal').select('*').eq('tenant_id', tenantId).eq('id', lig.documento_id).maybeSingle()) as Record<string, unknown>
        // o crédito da entrada pode estar em outra parcela (ou estornado): é do documento, lido por ele
        const daEntrada = (conferir('credito_lancamento', await db().from('credito_lancamento').select(COLUNAS_DO_LIVRO).eq('tenant_id', tenantId).eq('documento_id', lig.documento_id)
            .eq('momento', 'ENTRADA')) as Array<Record<string, unknown>>).map(credito)
        let anexoUrl: string | null = null
        if (d.anexo_path) {
            const s = await supabaseAdmin.storage.from(BUCKET_DOS_ANEXOS).createSignedUrl(String(d.anexo_path), 300)
            anexoUrl = s.data?.signedUrl ?? null
        }
        return {
            situacao: 'DOCUMENTO', parcelas, resumo: { regime: await regimeDo(tenantId), nota: null },
            documento: { tipo: String(d.tipo), numero: (d.numero as string | null) ?? null, serie: (d.serie as string | null) ?? null, chave: (d.chave as string | null) ?? null, emitenteCnpj: (d.emitente_cnpj as string | null) ?? null,
                emitenteNome: (d.emitente_nome as string | null) ?? null, emitidaEm: String(d.emitida_em), dataEntrada: String(d.data_entrada),
                valorTotal: d.valor_total === null ? null : num(d.valor_total), destinacao: String(d.destinacao), anexoNome: (d.anexo_nome as string | null) ?? null, anexoUrl,
                xmlGuardado: d.origem === 'XML' ? await temArquivo(tenantId, { documentoId: String(d.id) }) : null },
            creditos: [...daEntrada, ...creditos.filter((c) => !daEntrada.some((e) => e.id === c.id))],
        }
    }
    const notaId = (lig?.estoque_nota_id ?? parc?.nota_id) as string | undefined
    if (notaId) {
        const n = conferir('estoque_nota', await db().from('estoque_nota').select('id, numero, serie, chave, emitida_em, data_entrada, valor_total, origem, fornecedor:estoque_fornecedor(cnpj, razao_social)')
            .eq('tenant_id', tenantId).eq('id', notaId).maybeSingle()) as Record<string, unknown>
        const f = n.fornecedor as { cnpj: string; razao_social: string }
        const daEntrada = (conferir('credito_lancamento', await db().from('credito_lancamento').select(COLUNAS_DO_LIVRO).eq('tenant_id', tenantId).eq('estoque_nota_id', notaId)
            .eq('momento', 'ENTRADA')) as Array<Record<string, unknown>>).map(credito)
        const fin = await destacadosDaNota(tenantId, notaId)
        const ouNulo = (v: unknown) => (v === null || v === undefined ? null : num(v))
        // os totais destacados da nota (20261229000002): nulos nas notas anteriores, e então a linha some (nada é recalculado por alíquota)
        const nota: NotaDoResumo = {
            valorDosProdutos: ouNulo(fin?.produtos_destacado),
            contidos: { icms: ouNulo(fin?.icms_destacado), pis: ouNulo(fin?.pis_destacado), cofins: ouNulo(fin?.cofins_destacado) },
            porFora: { ipi: ouNulo(fin?.ipi_destacado), cbs: ouNulo(fin?.cbs_destacado), ibs: ouNulo(fin?.ibs_destacado) },
        }
        return {
            situacao: lig ? 'NOTA_DE_MATERIAL' : 'PARCELA_DE_NOTA', parcelas, resumo: { regime: await regimeDo(tenantId), nota },
            documento: { tipo: 'NFE', numero: String(n.numero), serie: String(n.serie), chave: (n.chave as string | null) ?? null, emitenteCnpj: f.cnpj, emitenteNome: f.razao_social,
                emitidaEm: String(n.emitida_em), dataEntrada: String(n.data_entrada), valorTotal: n.valor_total === null ? null : num(n.valor_total), destinacao: null, anexoNome: null, anexoUrl: null,
                xmlGuardado: n.origem === 'XML' ? await temArquivo(tenantId, { estoqueNotaId: notaId }) : null },
            creditos: [...daEntrada, ...creditos],
        }
    }
    if (serie.some(temCreditoAntigo)) return { situacao: 'NOTA_DE_COMPRA_ANTIGA', parcelas, documento: null, creditos }
    return { situacao: 'SEM_DOCUMENTO', parcelas, documento: null, creditos }
}

type DestacadosGravados = Partial<Record<'cbs_destacado' | 'ibs_destacado' | 'produtos_destacado' | 'icms_destacado' | 'pis_destacado' | 'cofins_destacado' | 'ipi_destacado', unknown>>
/** Os destacados da nota; sem as colunas da 20261229000002 no banco, só o CBS e o IBS (como antes), e o resumo omite o resto. */
async function destacadosDaNota(tenantId: string, notaId: string): Promise<DestacadosGravados | null> {
    const ler = (cols: string) => db().from('estoque_nota_financeiro').select(cols).eq('tenant_id', tenantId).eq('nota_id', notaId).maybeSingle()
    const r = await ler('cbs_destacado, ibs_destacado, produtos_destacado, icms_destacado, pis_destacado, cofins_destacado, ipi_destacado')
    if (r.error && (r.error.code === '42703' || r.error.code === 'PGRST204')) return conferir('estoque_nota_financeiro', await ler('cbs_destacado, ibs_destacado')) as DestacadosGravados | null
    return conferir('estoque_nota_financeiro', r) as DestacadosGravados | null
}

/** Há arquivo guardado? Nulo = a guarda ainda não está no banco (a seção continua, sem o botão). */
async function temArquivo(tenantId: string, dono: { estoqueNotaId: string } | { documentoId: string }): Promise<boolean | null> {
    try { return (await lerArquivoXml(tenantId, dono)) !== null } catch (e) { if (e instanceof SemEstrutura) return null; throw e }
}

/**
 * O arquivo XML do documento de uma conta DESTA empresa (o "Baixar XML" da seção Créditos): o documento da conta (documento_fiscal) ou a nota de
 * material (estoque_nota) de que ela é parcela ou a que está ligada. Nulo = a conta não é desta empresa, não tem documento, ou não há arquivo.
 */
export async function lerXmlDaConta(tenantId: string, contaId: string): Promise<ArquivoXmlGuardado | null> {
    const serie = await lerSerie(tenantId, contaId)
    if (!serie) return null
    const ids = serie.map((x) => String(x.id))
    const [ligacoes, deNota] = await Promise.all([
        db().from('despesa_documento').select('cash_entry_id, documento_id, estoque_nota_id').eq('tenant_id', tenantId).in('cash_entry_id', ids),
        db().from('estoque_nota_parcela').select('cash_entry_id, nota_id').eq('tenant_id', tenantId).in('cash_entry_id', ids),
    ])
    const lig = (conferir('despesa_documento', ligacoes) as Array<Record<string, unknown>>)[0] ?? null
    const parc = (conferir('estoque_nota_parcela', deNota) as Array<Record<string, unknown>>)[0] ?? null
    if (lig?.documento_id) return lerArquivoXml(tenantId, { documentoId: String(lig.documento_id) })
    const notaId = (lig?.estoque_nota_id ?? parc?.nota_id) as string | undefined
    return notaId ? lerArquivoXml(tenantId, { estoqueNotaId: String(notaId) }) : null
}

// ── a lista "sem documento" ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type DespesaSemDocumento = { id: string; descricao: string | null; valor: number; vencimento: string | null; pagoEm: string | null; categoria: string | null; grupo: string | null
    parcela: number | null; de: number | null }

/** As despesas do período (pelo vencimento) sem documento fiscal: nem ligação, nem parcela de nota, nem nota de compra antiga (nem crédito no bloco antigo). */
export async function lerSemDocumento(tenantId: string, de: string, ate: string): Promise<DespesaSemDocumento[]> {
    const l = await lerTudo<Record<string, unknown>>('cash_entries', (a, b) => db().from('cash_entries').select(`${COLUNAS_DA_CONTA}, reversal_of_entry_id`).eq('tenant_id', tenantId).eq('type', 'EXPENSE')
        .gte('due_date', de).lte('due_date', ate).not('is_active', 'is', false).is('reversed_at', null).is('reversal_of_entry_id', null).is('purchase_invoice_id', null)
        .order('due_date').order('id').range(a, b))
    const ids = l.map((x) => String(x.id))
    const comDocumento = new Set<string>([
        ...(await emLotes(ids, async (lote) => conferir('despesa_documento', await db().from('despesa_documento').select('cash_entry_id').eq('tenant_id', tenantId).in('cash_entry_id', lote)) as Array<{ cash_entry_id: string }>)).map((x) => x.cash_entry_id),
        ...(await emLotes(ids, async (lote) => conferir('estoque_nota_parcela', await db().from('estoque_nota_parcela').select('cash_entry_id').eq('tenant_id', tenantId).in('cash_entry_id', lote)) as Array<{ cash_entry_id: string }>)).map((x) => x.cash_entry_id),
    ])
    return l.filter((x) => !comDocumento.has(String(x.id)) && !temCreditoAntigo(x)).map((x) => ({
        id: String(x.id), descricao: (x.description as string | null) ?? null, valor: num(x.amount), vencimento: (x.due_date as string | null) ?? null, pagoEm: (x.paid_date as string | null) ?? null,
        categoria: (x.expense_category as string | null) ?? null, grupo: (x.expense_group as string | null) ?? null,
        parcela: (x.installment_number as number | null) ?? null, de: (x.installment_total as number | null) ?? null,
    }))
}

// ── a referência (nota ou documento) de cada lançamento ───────────────────────────────────────────────────────────────────────────────────────

async function lerReferencias(tenantId: string, ids: readonly string[]): Promise<Map<string, ReferenciaDoCandidato>> {
    const saida = new Map<string, ReferenciaDoCandidato>()
    if (!ids.length) return saida
    const notaDe = (n: Record<string, unknown> | null): ReferenciaDoCandidato | null => {
        if (!n) return null
        const f = n.fornecedor as { cnpj: string; razao_social: string } | null
        return { tipo: 'NOTA_DE_MATERIAL', numero: String(n.numero), serie: String(n.serie), emitente: f?.razao_social ?? null, cnpj: f?.cnpj ?? null }
    }
    const parcelas = await emLotes(ids, async (lote) => conferir('estoque_nota_parcela', await db().from('estoque_nota_parcela')
        .select('cash_entry_id, nota:estoque_nota(numero, serie, fornecedor:estoque_fornecedor(cnpj, razao_social))').eq('tenant_id', tenantId).in('cash_entry_id', lote)) as Array<Record<string, unknown>>)
    for (const p of parcelas) { const r = notaDe(p.nota as Record<string, unknown> | null); if (r) saida.set(String(p.cash_entry_id), r) }
    const ligacoes = await emLotes(ids, async (lote) => conferir('despesa_documento', await db().from('despesa_documento')
        .select('cash_entry_id, documento:documento_fiscal(tipo, numero, serie, emitente_cnpj, emitente_nome), nota:estoque_nota(numero, serie, fornecedor:estoque_fornecedor(cnpj, razao_social))')
        .eq('tenant_id', tenantId).in('cash_entry_id', lote)) as Array<Record<string, unknown>>)
    for (const l of ligacoes) {
        const d = l.documento as Record<string, unknown> | null
        const r = d ? { tipo: 'DOCUMENTO' as const, rotulo: ROTULO_DO_TIPO[d.tipo as TipoDeDocumento] ?? String(d.tipo), numero: (d.numero as string | null) ?? null,
            serie: (d.serie as string | null) ?? null, emitente: (d.emitente_nome as string | null) ?? null, cnpj: (d.emitente_cnpj as string | null) ?? null }
            : notaDe(l.nota as Record<string, unknown> | null)
        if (r) saida.set(String(l.cash_entry_id), r)
    }
    return saida
}

// ── o aviso de duplicidade ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function buscarDuplicidades(tenantId: string, p: PedidoDeDuplicidade): Promise<PossivelDuplicidade[]> {
    const valores = p.parcelas.map((x) => x.valor); const datas = p.parcelas.map((x) => x.data).sort()
    const de = somarDias(datas[0], -TOLERANCIA_EM_DIAS); const ate = somarDias(datas[datas.length - 1], TOLERANCIA_EM_DIAS)
    const l = await lerTudo<Record<string, unknown>>('cash_entries', (a, b) => db().from('cash_entries').select('id, amount, due_date, paid_date, description, expense_category')
        .eq('tenant_id', tenantId).eq('type', 'EXPENSE').gte('amount', Math.min(...valores) - TOLERANCIA_DO_VALOR).lte('amount', Math.max(...valores) + TOLERANCIA_DO_VALOR)
        .not('is_active', 'is', false).is('reversed_at', null)
        .or(`and(due_date.gte.${de},due_date.lte.${ate}),and(paid_date.gte.${de},paid_date.lte.${ate})`).order('id').range(a, b))
    const fora = new Set(p.ignorar)
    const candidatos = l.filter((x) => !fora.has(String(x.id)))
    const refs = await lerReferencias(tenantId, candidatos.map((x) => String(x.id)))
    const lista: CandidatoDeDuplicidade[] = candidatos.map((x) => ({
        id: String(x.id), valor: num(x.amount), vencimento: (x.due_date as string | null) ?? null, pagoEm: (x.paid_date as string | null) ?? null,
        descricao: (x.description as string | null) ?? null, categoria: (x.expense_category as string | null) ?? null, referencia: refs.get(String(x.id)) ?? null,
    }))
    return possiveisDuplicidades(p.parcelas, lista, { fornecedor: p.fornecedor, numero: p.numero, cnpj: p.cnpj }).slice(0, 5)
}

// ── as notas de material que podem ser vinculadas a uma despesa ───────────────────────────────────────────────────────────────────────────────

export type NotaVinculavel = { id: string; numero: string; serie: string; emitidaEm: string; valorTotal: number | null; fornecedor: string; cnpj: string; destacados: { cbs: number | null; ibs: number | null } }

/** As notas aceitas "sem financeiro" (o pagamento já estava no caixa) e ainda não vinculadas: as com contas a pagar já têm as parcelas delas. */
export async function lerNotasVinculaveis(tenantId: string): Promise<NotaVinculavel[]> {
    const fin = await lerTudo<Record<string, unknown>>('estoque_nota_financeiro', (a, b) => db().from('estoque_nota_financeiro').select('nota_id, cbs_destacado, ibs_destacado')
        .eq('tenant_id', tenantId).eq('modo', 'SEM_FINANCEIRO').order('nota_id').range(a, b))
    const ids = fin.map((x) => String(x.nota_id))
    const ligadas = new Set((await emLotes(ids, async (lote) => conferir('despesa_documento', await db().from('despesa_documento').select('estoque_nota_id').eq('tenant_id', tenantId)
        .in('estoque_nota_id', lote)) as Array<{ estoque_nota_id: string }>)).map((x) => x.estoque_nota_id))
    const livres = ids.filter((x) => !ligadas.has(x))
    const notas = await emLotes(livres, async (lote) => conferir('estoque_nota', await db().from('estoque_nota')
        .select('id, numero, serie, emitida_em, valor_total, fornecedor:estoque_fornecedor(cnpj, razao_social)').eq('tenant_id', tenantId).in('id', lote)) as Array<Record<string, unknown>>)
    const destacados = new Map(fin.map((x) => [String(x.nota_id), { cbs: x.cbs_destacado === null ? null : num(x.cbs_destacado), ibs: x.ibs_destacado === null ? null : num(x.ibs_destacado) }]))
    return notas.map((n) => {
        const f = n.fornecedor as { cnpj: string; razao_social: string }
        return { id: String(n.id), numero: String(n.numero), serie: String(n.serie), emitidaEm: String(n.emitida_em), valorTotal: n.valor_total === null ? null : num(n.valor_total),
            fornecedor: f.razao_social, cnpj: f.cnpj, destacados: destacados.get(String(n.id)) ?? { cbs: null, ibs: null } }
    }).sort((a, b) => (a.emitidaEm < b.emitidaEm ? 1 : -1))
}

// ── o quadro da tela "Créditos de impostos" ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Todas as linhas do livro com competência até `ate` e as sem competência (a apropriar), com a origem de cada uma. */
export async function lerLinhasDoQuadro(tenantId: string, ate: string): Promise<LinhaComOrigem[]> {
    const l = await lerTudo<Record<string, unknown>>('credito_lancamento', (a, b) => db().from('credito_lancamento').select(COLUNAS_DO_LIVRO).eq('tenant_id', tenantId)
        .or(`competencia.lte.${ate},competencia.is.null`).order('id').range(a, b))
    const contas = new Map((await emLotes(l.map((x) => x.cash_entry_id).filter(Boolean) as string[], async (lote) => conferir('cash_entries', await db().from('cash_entries')
        .select('id, description, due_date, amount, paid_date, installment_number, installment_total').eq('tenant_id', tenantId).in('id', lote)) as Array<Record<string, unknown>>))
        .map((c) => [String(c.id), c]))
    const docs = new Map((await emLotes(l.map((x) => x.documento_id).filter(Boolean) as string[], async (lote) => conferir('documento_fiscal', await db().from('documento_fiscal')
        .select('id, tipo, numero, serie, chave, emitente_cnpj, emitente_nome').eq('tenant_id', tenantId).in('id', lote)) as Array<Record<string, unknown>>)).map((d) => [String(d.id), d]))
    const notas = new Map((await emLotes(l.map((x) => x.estoque_nota_id).filter(Boolean) as string[], async (lote) => conferir('estoque_nota', await db().from('estoque_nota')
        .select('id, numero, serie, chave, fornecedor:estoque_fornecedor(cnpj, razao_social)').eq('tenant_id', tenantId).in('id', lote)) as Array<Record<string, unknown>>)).map((n) => [String(n.id), n]))
    return l.map((x) => {
        const c = x.cash_entry_id ? contas.get(String(x.cash_entry_id)) : undefined
        const d = x.documento_id ? docs.get(String(x.documento_id)) : undefined
        const n = x.estoque_nota_id ? notas.get(String(x.estoque_nota_id)) : undefined
        const f = n?.fornecedor as { cnpj: string; razao_social: string } | undefined
        return {
            id: String(x.id), tributo: x.tributo as LinhaComOrigem['tributo'], valor: num(x.valor), momento: x.momento as LinhaComOrigem['momento'], status: x.status as LinhaComOrigem['status'],
            competencia: (x.competencia as string | null) ?? null, anoTeste: x.ano_teste === true,
            origem: {
                conta: c ? { id: String(c.id), descricao: (c.description as string | null) ?? null, vencimento: (c.due_date as string | null) ?? null, valor: num(c.amount), pagoEm: (c.paid_date as string | null) ?? null,
                    parcela: (c.installment_number as number | null) ?? null, de: (c.installment_total as number | null) ?? null } : null,
                documento: d ? { tipo: String(d.tipo), numero: (d.numero as string | null) ?? null, serie: (d.serie as string | null) ?? null, chave: (d.chave as string | null) ?? null,
                    emitenteCnpj: (d.emitente_cnpj as string | null) ?? null, emitenteNome: (d.emitente_nome as string | null) ?? null }
                    : n ? { tipo: 'NFE', numero: String(n.numero), serie: String(n.serie), chave: (n.chave as string | null) ?? null, emitenteCnpj: f?.cnpj ?? null, emitenteNome: f?.razao_social ?? null } : null,
                notaAntiga: null as LinhaComOrigem['origem']['notaAntiga'],
            },
        }
    })
}

/**
 * As linhas das NOTAS ANTIGAS (o crédito do bloco fiscal antigo, lido de onde a DRE lê: as colunas `valor_*` da conta) até `ate`, somente
 * leitura. O filtro e as funções são os da DRE (`creditos-das-notas-antigas.ts`); aqui só a leitura, no tenant do chamador, e o regime dele.
 */
export async function lerLinhasDasNotasAntigas(tenantId: string, ate: string): Promise<LinhaComOrigem[]> {
    const { fiscal } = await lerContextoFiscal(tenantId)
    const l = await lerTudo<Record<string, unknown>>('cash_entries', (a, b) => db().from('cash_entries')
        .select(`id, amount, due_date, paid_date, description, installment_number, installment_total, is_active, expense_group, purchase_invoice_id, ${VALORES_DO_BLOCO_ANTIGO.join(', ')}`)
        .eq('tenant_id', tenantId).eq('type', 'EXPENSE').eq('expense_group', 'CUSTO_PRODUTOS').eq('is_active', true).lte('due_date', ate)
        .or(VALORES_DO_BLOCO_ANTIGO.map((k) => `${k}.not.is.null`).join(',')).order('id').range(a, b))
    const notas = new Map((await emLotes(l.map((x) => x.purchase_invoice_id).filter(Boolean) as string[], async (lote) => conferir('purchase_invoices', await db().from('purchase_invoices')
        .select('id, invoice_number, supplier_name, supplier_document').eq('tenant_id', tenantId).in('id', lote)) as Array<Record<string, unknown>>)).map((n) => [String(n.id), n]))
    const contas: ContaDaNotaAntiga[] = l.map((x) => {
        const n = x.purchase_invoice_id ? notas.get(String(x.purchase_invoice_id)) : undefined
        return {
            id: String(x.id), descricao: (x.description as string | null) ?? null, valor: num(x.amount), vencimento: (x.due_date as string | null) ?? null, pagoEm: (x.paid_date as string | null) ?? null,
            parcela: (x.installment_number as number | null) ?? null, de: (x.installment_total as number | null) ?? null, ativa: (x.is_active as boolean | null) ?? null,
            grupo: (x.expense_group as string | null) ?? null,
            tributos: { icms: x.valor_icms as number | null, pis: x.valor_pis as number | null, cofins: x.valor_cofins as number | null, ipi: x.valor_ipi as number | null,
                cbs: x.valor_cbs as number | null, ibs: x.valor_ibs as number | null },
            nota: n ? { id: String(n.id), numero: (n.invoice_number as string | null) ?? null, fornecedor: (n.supplier_name as string | null) ?? null, cnpj: (n.supplier_document as string | null) ?? null } : null,
        }
    })
    return linhasDasNotasAntigas(contas, fiscal.regime)
}

/**
 * O crédito APROPRIADO do livro novo com competência no período, com a conta a pagar de origem (grupo, ativa e o bloco fiscal antigo), para a
 * DRE, o Hub e a Análise Financeira (`/api/creditos/dre`). O filtro do que entra no bloco do custo dos produtos é o de
 * `creditosDoLivroPorMes` (`creditos-do-livro-na-dre.ts`), puro; aqui só a leitura, no tenant do chamador. Usa só as colunas da 20261228000002
 * (com `ano_teste`, a marca do teste do CBS/IBS, que o leitor usa para não abater custo).
 */
export async function lerCreditosDoLivroParaDre(tenantId: string, de: string, ate: string): Promise<CreditoDoLivroNaDre[]> {
    const l = await lerTudo<Record<string, unknown>>('credito_lancamento', (a, b) => db().from('credito_lancamento').select('id, tributo, valor, status, competencia, cash_entry_id, ano_teste')
        .eq('tenant_id', tenantId).eq('status', 'APROPRIADO').gte('competencia', de).lte('competencia', ate).order('id').range(a, b))
    const contas = new Map((await emLotes(l.map((x) => x.cash_entry_id).filter(Boolean) as string[], async (lote) => conferir('cash_entries', await db().from('cash_entries')
        .select(`id, expense_group, expense_category, description, is_active, ${VALORES_DO_BLOCO_ANTIGO.join(', ')}`).eq('tenant_id', tenantId).in('id', lote)) as Array<Record<string, unknown>>))
        .map((c) => [String(c.id), c]))
    return l.map((x) => {
        const c = x.cash_entry_id ? contas.get(String(x.cash_entry_id)) : undefined
        return {
            tributo: String(x.tributo), valor: num(x.valor), status: String(x.status), competencia: (x.competencia as string | null) ?? null,
            // a marca do teste do CBS/IBS (NOT NULL desde a 20261228000002): o crédito marcado não abate custo (`creditos-do-livro-na-dre.ts`)
            anoTeste: x.ano_teste === true,
            conta: c ? {
                grupo: (c.expense_group as string | null) ?? null, ativa: (c.is_active as boolean | null) ?? null,
                tributosAntigos: { icms: c.valor_icms as number | null, pis: c.valor_pis as number | null, cofins: c.valor_cofins as number | null,
                    ipi: c.valor_ipi as number | null, cbs: c.valor_cbs as number | null, ibs: c.valor_ibs as number | null },
                categoria: (c.expense_category as string | null) ?? null, descricao: (c.description as string | null) ?? null,
            } : null,
        }
    })
}

/**
 * O livro para o Hub da precificação, no servidor (o recálculo das despesas do agente orçamentista). Sem a tabela, o livro está vazio e nada
 * muda; outra falha devolve a falta, e quem recalcula não grava (`recalc-expense-config.ts`).
 */
export async function lerLivroDoHubNoServidor(tenantId: string, ate: string): Promise<LivroDoHub | { falta: string }> {
    try {
        const linhas = await lerCreditosDoLivroParaDre(tenantId, '2000-01-01', ate)
        return { porMes: creditosDoLivroPorMes(linhas), despesas: creditosDeDespesaDoLivro(linhas) }
    } catch (e) {
        if (e instanceof SemEstrutura) return { porMes: {}, despesas: [] }
        return { falta: e instanceof Error ? e.message : String(e) }
    }
}
