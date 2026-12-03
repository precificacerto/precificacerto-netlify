/**
 * Estoque › Materiais e Produtos — a LEITURA do catálogo da conta. SÓ SERVIDOR (`service_role`), SÓ LEITURA.
 *
 * Pedido do dono do produto (02/12/2026): uma seção de estoque com os MATERIAIS (o que cada fornecedor vende, por
 * categoria, com referência, código do fornecedor, preço e créditos) e os PRODUTOS (as tipologias e o que cada uma
 * carrega). Filtro por fornecedor e por categoria; a tipologia pede o material pela referência + categoria.
 *
 * Esta primeira versão NÃO grava nada: nenhuma escrita, nenhuma migração. A edição é etapa seguinte, com histórico,
 * e passa pelo pipeline de migração. Os dados são os mesmos que a conversa já usa:
 *   - materiais: as tabelas de preço que a conta deriva (`derivarTabelasDaConta`), só as que VALEM no grupo
 *     (fornecedor, família, categoria) — a vigente, ou a única;
 *   - produtos: as tipologias do motor da etapa de levantamento de cada família da conta (`lerMotoresDaConta`), o
 *     tempo do motor do cálculo (`orcamentista_motor_tipologia_tempo`), e a composição pelas abas do motor.
 *
 * Valor ausente fica nulo, nunca zero (`ausente-vs-falso.md`). Nada aqui calcula preço: o custo líquido é o que a
 * tabela guarda.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { derivarTabelasDaConta } from '@/lib/atendimentos-ia/tabelas-da-conta'
import { lerMotoresDaConta } from '@/lib/atendimentos-ia/motor-da-familia'

// O cliente admin não tem os tipos destas tabelas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Linha = Record<string, any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabaseAdmin as any

export class FalhaNaLeitura extends Error {
    constructor(public onde: string, public codigo: string | null) { super(`leitura de ${onde}`) }
}

async function ler(onde: string, p: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<Linha[]> {
    const { data, error } = await p
    if (error) throw new FalhaNaLeitura(onde, error.code ?? null)
    return (data ?? []) as Linha[]
}

const PAGINA = 1000

/** Lê todas as linhas de uma consulta paginada (o PostgREST devolve no máximo 1.000 por vez). */
async function lerTudo(onde: string, consulta: (de: number, ate: number) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<Linha[]> {
    const todas: Linha[] = []
    for (let de = 0; ; de += PAGINA) {
        const pagina = await ler(onde, consulta(de, de + PAGINA - 1))
        todas.push(...pagina)
        if (pagina.length < PAGINA) return todas
    }
}

export const numeroOuNulo = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null
    const n = typeof v === 'number' ? v : Number(v)
    return Number.isFinite(n) ? n : null
}
const textoOuNulo = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

// ── Materiais ─────────────────────────────────────────────────────────────────────────────

export type MaterialDaConta = {
    id: string
    /** O código que a tipologia/motor pede (sem o sufixo do fornecedor). Nulo quando a tabela não o informa. */
    referencia: string | null
    /** O código como o fornecedor emite (a coluna `codigo` da tabela). */
    codigoFornecedor: string
    descricao: string | null
    cor: string | null
    fornecedorId: string
    fornecedor: string
    categoria: string | null
    categoriaRotulo: string | null
    familia: string | null
    tabelaId: string
    tabelaArquivo: string
    unidade: string | null
    vendidoPor: string | null
    medidaBarraM: number | null
    pesoKgM: number | null
    custoBruto: number | null
    valorBarra: number | null
    valorMetro: number | null
    credIcmsPct: number | null
    credPisCofinsPct: number | null
    credIpiPct: number | null
    credIbsPct: number | null
    credCbsPct: number | null
    ncIpiPct: number | null
    ncIcmsStPct: number | null
    ncDifalPct: number | null
    creditoPct: number | null
    creditoValor: number | null
    custoLiquido: number | null
    ncm: string | null
}

export type MateriaisDaConta = {
    materiais: MaterialDaConta[]
    fornecedores: Array<{ id: string; nome: string; itens: number }>
    /** TODAS as categorias do catálogo, na ordem dele, também as sem item (dono do produto, 03/12/2026); `''` é o item sem categoria. */
    categorias: Array<{ chave: string; rotulo: string; itens: number }>
    /** O rótulo de cada família do catálogo, na ordem dele (para as abas por família dentro da categoria). */
    familias: Array<{ chave: string; rotulo: string }>
    /** Tabelas da conta que não valem (outra vigente no mesmo grupo) — ficam fora da lista, só contadas. */
    tabelasForaDeUso: number
}

const COLUNAS_DO_ITEM = [
    'id', 'tabela_id', 'codigo', 'referencia_perfil', 'codigo_wvetro', 'descricao', 'cor', 'unidade', 'vendido_por',
    'medida_barra_m', 'peso', 'custo', 'valor_barra_interno', 'valor_metro_interno', 'ncm',
    'cred_icms_pct', 'cred_pis_cofins_pct', 'cred_ipi_pct', 'cred_ibs_pct', 'cred_cbs_pct',
    'nc_ipi_pct', 'nc_icms_st_pct', 'nc_difal_pct', 'credito_pct', 'credito_valor', 'custo_liquido',
].join(', ')

/** A referência que a tipologia pede: a do perfil, senão a do WVetro (vidro), sem o sufixo "/FORNECEDOR". */
export function referenciaDoItem(i: Linha): string | null {
    const r = textoOuNulo(i.referencia_perfil) ?? textoOuNulo(i.codigo_wvetro)
    return r === null ? null : r.replace(/\/[A-Z0-9 ]+$/i, '').trim() || null
}

export async function lerMateriaisDaConta(tenantId: string): Promise<MateriaisDaConta> {
    const derivacao = await derivarTabelasDaConta(tenantId)
    const valem = derivacao.tabelas.filter((t) => t.vale)
    const [catalogo, catalogoDeFamilias, itens] = await Promise.all([
        ler('orcamentista_categoria_catalogo', db().from('orcamentista_categoria_catalogo').select('chave, rotulo, ordem')),
        ler('orcamentista_familia_catalogo', db().from('orcamentista_familia_catalogo').select('chave, rotulo, ordem')),
        valem.length === 0
            ? Promise.resolve([] as Linha[])
            : lerTudo('orcamentista_tabela_item', (de, ate) => db().from('orcamentista_tabela_item').select(COLUNAS_DO_ITEM)
                .in('tabela_id', valem.map((t) => t.tabelaId)).order('id').range(de, ate)),
    ])
    const rotuloDa = new Map(catalogo.map((c) => [String(c.chave), String(c.rotulo)]))
    const ordemDa = new Map(catalogo.map((c) => [String(c.chave), Number(c.ordem ?? 999)]))
    const tabelaDe = new Map(valem.map((t) => [t.tabelaId, t]))

    const materiais: MaterialDaConta[] = []
    for (const i of itens) {
        const t = tabelaDe.get(String(i.tabela_id))
        if (!t) continue
        materiais.push({
            id: String(i.id),
            referencia: referenciaDoItem(i),
            codigoFornecedor: String(i.codigo ?? ''),
            descricao: textoOuNulo(i.descricao),
            cor: textoOuNulo(i.cor),
            fornecedorId: t.fornecedorId,
            fornecedor: t.fornecedor,
            categoria: t.categoria,
            categoriaRotulo: t.categoria === null ? null : rotuloDa.get(t.categoria) ?? t.categoria,
            familia: t.familia,
            tabelaId: t.tabelaId,
            tabelaArquivo: t.arquivo_nome,
            unidade: textoOuNulo(i.unidade),
            vendidoPor: textoOuNulo(i.vendido_por),
            medidaBarraM: numeroOuNulo(i.medida_barra_m),
            pesoKgM: numeroOuNulo(i.peso),
            custoBruto: numeroOuNulo(i.custo),
            valorBarra: numeroOuNulo(i.valor_barra_interno),
            valorMetro: numeroOuNulo(i.valor_metro_interno),
            credIcmsPct: numeroOuNulo(i.cred_icms_pct),
            credPisCofinsPct: numeroOuNulo(i.cred_pis_cofins_pct),
            credIpiPct: numeroOuNulo(i.cred_ipi_pct),
            credIbsPct: numeroOuNulo(i.cred_ibs_pct),
            credCbsPct: numeroOuNulo(i.cred_cbs_pct),
            ncIpiPct: numeroOuNulo(i.nc_ipi_pct),
            ncIcmsStPct: numeroOuNulo(i.nc_icms_st_pct),
            ncDifalPct: numeroOuNulo(i.nc_difal_pct),
            creditoPct: numeroOuNulo(i.credito_pct),
            creditoValor: numeroOuNulo(i.credito_valor),
            custoLiquido: numeroOuNulo(i.custo_liquido),
            ncm: textoOuNulo(i.ncm),
        })
    }
    const pt = (a: string, b: string) => a.localeCompare(b, 'pt-BR')
    materiais.sort((a, b) => pt(a.fornecedor, b.fornecedor)
        || (ordemDa.get(a.categoria ?? '') ?? 999) - (ordemDa.get(b.categoria ?? '') ?? 999)
        || pt(a.referencia ?? a.codigoFornecedor, b.referencia ?? b.codigoFornecedor)
        || pt(a.cor ?? '', b.cor ?? ''))

    const porFornecedor = new Map<string, { id: string; nome: string; itens: number }>()
    // Toda categoria do catálogo entra, com zero quando a conta não tem item dela.
    const porCategoria = new Map<string, { chave: string; rotulo: string; itens: number }>(
        catalogo.map((c) => [String(c.chave), { chave: String(c.chave), rotulo: String(c.rotulo), itens: 0 }]))
    for (const m of materiais) {
        const f = porFornecedor.get(m.fornecedorId) ?? { id: m.fornecedorId, nome: m.fornecedor, itens: 0 }
        f.itens += 1
        porFornecedor.set(m.fornecedorId, f)
        const chave = m.categoria ?? ''
        const c = porCategoria.get(chave) ?? { chave, rotulo: m.categoriaRotulo ?? 'Sem categoria', itens: 0 }
        c.itens += 1
        porCategoria.set(chave, c)
    }
    return {
        materiais,
        fornecedores: [...porFornecedor.values()].sort((a, b) => pt(a.nome, b.nome)),
        categorias: [...porCategoria.values()].sort((a, b) => (ordemDa.get(a.chave) ?? 999) - (ordemDa.get(b.chave) ?? 999)),
        familias: [...catalogoDeFamilias].sort((a, b) => Number(a.ordem ?? 999) - Number(b.ordem ?? 999))
            .map((f) => ({ chave: String(f.chave), rotulo: String(f.rotulo) })),
        tabelasForaDeUso: derivacao.tabelas.length - valem.length,
    }
}


// ── Produtos (tipologias) ─────────────────────────────────────────────────────────────────

export type ProdutoDaConta = {
    familia: string
    familiaRotulo: string
    /** O motor das tipologias (a etapa de levantamento). */
    motorId: string
    motorNome: string
    /** O motor do cálculo (barras, tempo); nulo quando a família só levanta. */
    motorCalculoId: string | null
    tipologia: string
    linha: string | null
    descricao: string | null
    tipo: string | null
    largMinMm: number | null
    largMaxMm: number | null
    altMinMm: number | null
    altMaxMm: number | null
    nPerfis: number | null
    nVidros: number | null
    nInsumos: number | null
    /** Minutos; nulo = não informado (nunca zero). */
    tempoMin: number | null
    tempoOrigem: string | null
}

export type ProdutosDaConta =
    | { ok: true; produtos: ProdutoDaConta[]; familias: Array<{ chave: string; rotulo: string; formato: string | null; tipologias: number }> }
    | { ok: false; frase: string }

export async function lerProdutosDaConta(tenantId: string): Promise<ProdutosDaConta> {
    const motores = await lerMotoresDaConta(tenantId)
    if (motores.ok === false) return { ok: false, frase: motores.frase }

    const produtos: ProdutoDaConta[] = []
    const familias: Array<{ chave: string; rotulo: string; formato: string | null; tipologias: number }> = []
    for (const f of motores.familias) {
        const calculoId = f.calculo?.id ?? null
        const [detalhe, tempos] = await Promise.all([
            lerTudo('orcamentista_motor_tipologia_detalhe', (de, ate) => db().from('orcamentista_motor_tipologia_detalhe')
                .select('tipologia, linha, descricao, tipo, larg_min_mm, larg_max_mm, alt_min_mm, alt_max_mm, n_perfis, n_vidros, n_insumos, ordem')
                .eq('motor_id', f.levantamento.id).order('ordem').order('tipologia').range(de, ate)),
            calculoId === null
                ? Promise.resolve([] as Linha[])
                : lerTudo('orcamentista_motor_tipologia_tempo', (de, ate) => db().from('orcamentista_motor_tipologia_tempo')
                    .select('tipologia, tempo_fabricacao_min, tempo_origem').eq('motor_id', calculoId).order('tipologia').range(de, ate)),
        ])
        const tempoDe = new Map(tempos.map((t) => [String(t.tipologia), t]))
        for (const d of detalhe) {
            const t = tempoDe.get(String(d.tipologia))
            produtos.push({
                familia: f.familia,
                familiaRotulo: f.rotulo,
                motorId: f.levantamento.id,
                motorNome: f.levantamento.nome,
                motorCalculoId: calculoId,
                tipologia: String(d.tipologia),
                linha: textoOuNulo(d.linha),
                descricao: textoOuNulo(d.descricao),
                tipo: textoOuNulo(d.tipo),
                largMinMm: numeroOuNulo(d.larg_min_mm),
                largMaxMm: numeroOuNulo(d.larg_max_mm),
                altMinMm: numeroOuNulo(d.alt_min_mm),
                altMaxMm: numeroOuNulo(d.alt_max_mm),
                nPerfis: numeroOuNulo(d.n_perfis),
                nVidros: numeroOuNulo(d.n_vidros),
                nInsumos: numeroOuNulo(d.n_insumos),
                tempoMin: t ? numeroOuNulo(t.tempo_fabricacao_min) : null,
                tempoOrigem: t ? textoOuNulo(t.tempo_origem) : null,
            })
        }
        familias.push({ chave: f.familia, rotulo: f.rotulo, formato: f.formato, tipologias: detalhe.length })
    }
    return { ok: true, produtos, familias }
}

// ── A composição de uma tipologia ─────────────────────────────────────────────────────────

export type PecaDaTipologia = { codigo: string; descricao: string | null; qtd: string | null; medida: string | null; corte: string | null; posicao: string | null; condicao: string | null }
export type InsumoDaTipologia = { codigo: string; descricao: string | null; qtd: string | null; condicao: string | null }
export type VidroDaTipologia = { vidro: string | null; largura: string | null; altura: string | null; qtd: string | null; condicao: string | null }
export type ComposicaoDaTipologia = { tipologia: string; motorId: string; perfis: PecaDaTipologia[]; insumos: InsumoDaTipologia[]; vidros: VidroDaTipologia[] }

/**
 * O que a tipologia carrega, lido do motor do CÁLCULO da família (onde estão as regras). O motor tem de ser de uma
 * família da conta: o motor é global, mas a conta só vê o que as etapas dela apontam.
 */
export async function lerComposicaoDaTipologia(tenantId: string, motorId: string, tipologia: string): Promise<ComposicaoDaTipologia | null> {
    const motores = await lerMotoresDaConta(tenantId)
    if (motores.ok === false) return null
    const daConta = new Set<string>()
    for (const f of motores.familias) {
        daConta.add(f.levantamento.id)
        if (f.calculo) daConta.add(f.calculo.id)
    }
    if (!daConta.has(motorId)) return null
    const [perfis, insumos, vidros] = await Promise.all([
        ler('orcamentista_motor_perfil', db().from('orcamentista_motor_perfil').select('perfil, descricao, qtd, medida, corte, posicao, condicao, ordem')
            .eq('motor_id', motorId).eq('tipologia', tipologia).order('ordem').limit(2000)),
        ler('orcamentista_motor_insumo', db().from('orcamentista_motor_insumo').select('insumo, descricao, qtd, condicao, ordem')
            .eq('motor_id', motorId).eq('tipologia', tipologia).order('ordem').limit(2000)),
        ler('orcamentista_motor_vidro', db().from('orcamentista_motor_vidro').select('vidro, largura, altura, qtd, condicao, ordem')
            .eq('motor_id', motorId).eq('tipologia', tipologia).order('ordem').limit(500)),
    ])
    return {
        tipologia,
        motorId,
        perfis: perfis.map((p) => ({ codigo: String(p.perfil ?? ''), descricao: textoOuNulo(p.descricao), qtd: textoOuNulo(p.qtd), medida: textoOuNulo(p.medida), corte: textoOuNulo(p.corte), posicao: textoOuNulo(p.posicao), condicao: textoOuNulo(p.condicao) })),
        insumos: insumos.map((i) => ({ codigo: String(i.insumo ?? ''), descricao: textoOuNulo(i.descricao), qtd: textoOuNulo(i.qtd), condicao: textoOuNulo(i.condicao) })),
        vidros: vidros.map((v) => ({ vidro: textoOuNulo(v.vidro), largura: textoOuNulo(v.largura), altura: textoOuNulo(v.altura), qtd: textoOuNulo(v.qtd), condicao: textoOuNulo(v.condicao) })),
    }
}

// ── Produção (a aba principal de Produtos) ────────────────────────────────────────────────

/**
 * A aba principal de Produtos é "o que está saindo da empresa": as esquadrias de venda confirmada, que viram relatório de produção
 * (dono do produto, 02/12/2026). MEDIDO em 02/12/2026: o orçamento do agente NÃO tem confirmação de venda (`orcamentista_orcamento`
 * não tem estado nem ligação com `sales`/`productions`). Por isso esta leitura devolve as esquadrias ORÇADAS, cada uma marcada
 * `confirmada: false` — nunca como produzida. Quando a confirmação existir, é ela que decide o que entra como produção.
 */
export type EsquadriaOrcada = {
    id: string
    orcamentoId: string
    orcamentoNumero: string
    orcamentoNome: string | null
    orcadoEm: string | null
    familia: string | null
    tipologia: string | null
    larguraMm: number | null
    alturaMm: number | null
    quantidade: number | null
    cor: string | null
    vidro: string | null
    /** Venda do item (total da linha) = por dentro + por fora; nula quando o orçamento ainda não foi precificado. */
    valorVenda: number | null
    /** Os percentuais com que o item foi precificado (lucro e comissão), lidos de `componentes.percentuais`; nulos quando ausentes. */
    lucroPct: number | null
    comissaoPct: number | null
    /** Sempre false hoje: a confirmação da venda ainda não existe no sistema. */
    confirmada: false
}

/** Soma por dentro + por fora só quando os dois existem (ausente não é zero). */
export const vendaDoItem = (porDentro: unknown, porFora: unknown): number | null => {
    const d = numeroOuNulo(porDentro)
    const f = numeroOuNulo(porFora)
    return d === null || f === null ? null : Math.round((d + f) * 100) / 100
}

export async function lerEsquadriasOrcadas(tenantId: string): Promise<EsquadriaOrcada[]> {
    const orcamentos = await lerTudo('orcamentista_orcamento', (de, ate) =>
        db().from('orcamentista_orcamento').select('id, numero, nome, levantamento_id, familia, criado_em')
            .eq('tenant_id', tenantId).is('deleted_at', null).order('criado_em', { ascending: false }).range(de, ate))
    if (orcamentos.length === 0) return []
    const porId = new Map(orcamentos.map((o) => [String(o.id), o]))
    const { numerosExibidos } = await import('@/lib/atendimentos-ia/numero-do-orcamento-servidor')
    const numeros = await numerosExibidos(tenantId, orcamentos.map((o) => ({ id: String(o.id), numero: Number(o.numero), levantamento_id: o.levantamento_id ?? null, familia: o.familia ?? null })))
    const ids = [...porId.keys()]
    const itens: Linha[] = []
    for (let i = 0; i < ids.length; i += 200) {
        const lote = ids.slice(i, i + 200)
        itens.push(...await lerTudo('orcamentista_orcamento_item', (de, ate) =>
            db().from('orcamentista_orcamento_item')
                .select('id, orcamento_id, ordem, familia, tipologia, largura_mm, altura_mm, quantidade, cor_perfil, vidro, valor_por_dentro, valor_por_fora, separado_para_orcamento_id, componentes')
                .eq('tenant_id', tenantId).in('orcamento_id', lote).is('removido_em', null).order('ordem').range(de, ate)))
    }
    return itens
        // o item separado para outro orçamento é contado lá, não aqui
        .filter((i) => i.separado_para_orcamento_id === null || i.separado_para_orcamento_id === undefined)
        .map((i) => {
            const o = porId.get(String(i.orcamento_id)) as Linha
            return {
                id: String(i.id),
                orcamentoId: String(i.orcamento_id),
                orcamentoNumero: numeros.get(String(i.orcamento_id)) ?? String(o.numero),
                orcamentoNome: textoOuNulo(o.nome),
                orcadoEm: textoOuNulo(o.criado_em),
                familia: textoOuNulo(i.familia) ?? textoOuNulo(o.familia),
                tipologia: textoOuNulo(i.tipologia),
                larguraMm: numeroOuNulo(i.largura_mm),
                alturaMm: numeroOuNulo(i.altura_mm),
                quantidade: numeroOuNulo(i.quantidade),
                cor: textoOuNulo(i.cor_perfil),
                vidro: textoOuNulo(i.vidro),
                valorVenda: vendaDoItem(i.valor_por_dentro, i.valor_por_fora),
                lucroPct: numeroOuNulo((i.componentes as { percentuais?: { lucro?: unknown } } | null)?.percentuais?.lucro),
                comissaoPct: numeroOuNulo((i.componentes as { percentuais?: { comissao?: unknown } } | null)?.percentuais?.comissao),
                confirmada: false as const,
            }
        })
        .sort((a, b) => (b.orcadoEm ?? '').localeCompare(a.orcadoEm ?? ''))
}
