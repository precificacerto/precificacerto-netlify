/**
 * A PRÉ-VISUALIZAÇÃO de cada nota do lote (dono do produto, 28/12/2026: "A pré-visualização mostra a lista de notas, com o status de cada uma:
 * pronta, com itens a ligar, duplicada ou inválida, com o motivo. O usuário confirma todas as prontas de uma vez"). Pura: a leitura do banco (as
 * chaves já importadas, as ligações gravadas, o regime e o segmento) chega pronta.
 *
 * E o CORPO da função `estoque_registrar_nota` (a gravação numa transação), montado do que a pré-visualização calculou — nunca do que o cliente
 * mandou: a rota relê o XML e recalcula antes de gravar.
 */
import { custoDaEntrada, naUnidadeDeEstoque, type ContextoFiscal, type Creditos } from './custo-da-entrada'
import type { LeituraDaNfe, NotaFiscalLida } from './nfe'
import type { ItemNovo, LigacaoEnviada } from './validacao'
import { FIM_DO_TESTE_DA_REFORMA_NA_TELA } from '@/utils/creditos/teste-da-reforma'

export type StatusDaNota = 'PRONTA' | 'ITENS_A_LIGAR' | 'DUPLICADA' | 'INVALIDA'
export const ROTULO_DO_STATUS: Record<StatusDaNota, string> = { PRONTA: 'Pronta', ITENS_A_LIGAR: 'Itens a ligar', DUPLICADA: 'Duplicada', INVALIDA: 'Inválida' }

export type LigacaoGravada = { itemId: string; fator: number; descricao: string; unidadeEstoque: string }
export const chaveDaLigacao = (cnpj: string, codigo: string, unidade: string) => `${cnpj}\u0000${codigo}\u0000${unidade}`

export type ItemDaPrevia = {
    numero: number
    codigo: string
    descricao: string
    ncm: string | null
    cest: string | null
    ean: string | null
    unidadeComercial: string
    quantidadeComercial: number
    valorBruto: number
    creditos: Creditos
    creditoTotal: number
    naoRecuperavel: number
    valorLiquido: number
    semCredito: Partial<Record<keyof Creditos, string>>
    informativo: { ibs: number | null; cbs: number | null; is: number | null }
    /** A ligação gravada (CNPJ + cProd + uCom) ou a enviada na confirmação; nula = item novo a ligar. */
    ligacao: (LigacaoGravada & { nova?: ItemNovo | null }) | null
    /** Na unidade de estoque, quando ligado. */
    estoque: { quantidade: number; custoUnitario: number } | null
}

export type ItemALigar = { cnpj: string; fornecedor: string; codigo: string; unidadeComercial: string; descricao: string; ncm: string | null; cest: string | null; ean: string | null }

export type PreviaDaNota = {
    arquivo: string
    status: StatusDaNota
    motivo: string | null
    sha256: string
    nota: Pick<NotaFiscalLida, 'chave' | 'numero' | 'serie' | 'emitidaEm' | 'emitente' | 'valorTotal' | 'totais' | 'assinada' | 'autorizada' | 'pagamento'> | null
    itens: ItemDaPrevia[]
    aLigar: ItemALigar[]
    avisos: string[]
}

export const AVISO_IBS_CBS = `IBS e CBS destacados: não entram no custo; o crédito se apropria parcela a parcela, na baixa de cada conta a pagar (até ${FIM_DO_TESTE_DA_REFORMA_NA_TELA}, em teste, sem efeito).`
export const AVISO_IS = 'IS (Imposto Seletivo) destacado: entra no custo do lote e não gera crédito.'
export const AVISO_DA_ASSINATURA = 'Assinatura digital não verificada: o sistema lê a nota, mas não confere a assinatura do emitente.'
export const AVISO_DO_CANCELAMENTO = 'O cancelamento posterior na SEFAZ não é consultado (sem certificado digital): confira a nota no portal se houver dúvida.'
export const AVISO_SEM_PROTOCOLO = 'O arquivo não traz o protocolo de autorização (é a NF-e sem o nfeProc): confira se a nota foi autorizada.'
export const AVISO_SEM_ASSINATURA = 'O arquivo não traz a assinatura digital do emitente.'

export type ContextoDaPrevia = {
    fiscal: ContextoFiscal
    /** O CNPJ da empresa (14 dígitos), para conferir o destinatário; nulo = não conferido (a tela avisa). */
    cnpjDaEmpresa: string | null
    chavesImportadas: ReadonlySet<string>
    /** `cnpj|serie|numero` das notas já lançadas (XML e manual). */
    numerosImportados: ReadonlySet<string>
    ligacoes: ReadonlyMap<string, LigacaoGravada>
}

const vazia = (arquivo: string, sha: string, status: StatusDaNota, motivo: string): PreviaDaNota =>
    ({ arquivo, status, motivo, sha256: sha, nota: null, itens: [], aLigar: [], avisos: [] })

/** `sha`: o SHA-256 do texto do arquivo (calculado no servidor). */
export function montarPrevia(arquivo: string, sha: string, lida: LeituraDaNfe, ctx: ContextoDaPrevia): PreviaDaNota {
    if ('motivo' in lida) return vazia(arquivo, sha, 'INVALIDA', lida.motivo)
    const n = (lida as { nota: NotaFiscalLida }).nota
    const cabecalho = { chave: n.chave, numero: n.numero, serie: n.serie, emitidaEm: n.emitidaEm, emitente: n.emitente, valorTotal: n.valorTotal, totais: n.totais, assinada: n.assinada, autorizada: n.autorizada, pagamento: n.pagamento }
    const base: PreviaDaNota = { ...vazia(arquivo, sha, 'PRONTA', ''), motivo: null, nota: cabecalho }
    if (ctx.chavesImportadas.has(n.chave)) return { ...base, status: 'DUPLICADA', motivo: `a chave ${n.chave} já foi importada` }
    if (ctx.numerosImportados.has(`${n.emitente.cnpj}|${n.serie}|${n.numero}`)) return { ...base, status: 'DUPLICADA', motivo: `a nota ${n.numero}, série ${n.serie}, deste fornecedor já foi lançada` }
    if (ctx.cnpjDaEmpresa && n.destinatario.cnpj !== ctx.cnpjDaEmpresa) {
        return { ...base, status: 'INVALIDA', motivo: `a nota é para outro destinatário (CNPJ ${n.destinatario.cnpj ?? 'não informado'}), não para esta empresa` }
    }
    const avisos = [n.assinada ? AVISO_DA_ASSINATURA : AVISO_SEM_ASSINATURA, AVISO_DO_CANCELAMENTO]
    if (!n.autorizada) avisos.push(AVISO_SEM_PROTOCOLO)
    if (!ctx.cnpjDaEmpresa) avisos.push('O CNPJ da empresa não está no cadastro: o destinatário da nota não foi conferido.')
    const itens: ItemDaPrevia[] = []
    const aLigar: ItemALigar[] = []
    for (const it of n.itens) {
        const c = custoDaEntrada(it, ctx.fiscal)
        if ('recusa' in c) return { ...base, avisos, status: 'INVALIDA', motivo: c.recusa }
        const lig = ctx.ligacoes.get(chaveDaLigacao(n.emitente.cnpj, it.codigo, it.unidade)) ?? null
        let estoque: ItemDaPrevia['estoque'] = null
        if (lig) {
            const u = naUnidadeDeEstoque(it.quantidade, c.valorLiquido, lig.fator)
            if ('recusa' in u) return { ...base, avisos, status: 'INVALIDA', motivo: `item ${it.numero}: ${u.recusa}` }
            estoque = { quantidade: u.quantidade, custoUnitario: u.custoUnitario }
        } else if (!aLigar.some((a) => a.codigo === it.codigo && a.unidadeComercial === it.unidade)) {
            aLigar.push({ cnpj: n.emitente.cnpj, fornecedor: n.emitente.nome, codigo: it.codigo, unidadeComercial: it.unidade, descricao: it.descricao, ncm: it.ncm, cest: it.cest, ean: it.ean })
        }
        itens.push({
            numero: it.numero, codigo: it.codigo, descricao: it.descricao, ncm: it.ncm, cest: it.cest, ean: it.ean, unidadeComercial: it.unidade,
            quantidadeComercial: it.quantidade, valorBruto: c.valorBruto, creditos: c.creditos, creditoTotal: c.creditoTotal, naoRecuperavel: c.naoRecuperavel,
            valorLiquido: c.valorLiquido, semCredito: c.semCredito, informativo: c.informativo, ligacao: lig, estoque,
        })
        if (c.informativo.ibs || c.informativo.cbs) {
            const msg = AVISO_IBS_CBS
            if (!avisos.includes(msg)) avisos.push(msg)
        }
        if (c.informativo.is) {
            if (!avisos.includes(AVISO_IS)) avisos.push(AVISO_IS)
        }
    }
    return { ...base, avisos, itens, aLigar, status: aLigar.length ? 'ITENS_A_LIGAR' : 'PRONTA', motivo: aLigar.length ? `${aLigar.length} item(ns) novo(s) a ligar` : null }
}

/**
 * Aplica à prévia as ligações enviadas na confirmação (só para os itens SEM ligação gravada: a gravada vence). Devolve a prévia PRONTA, ou com
 * o que ainda falta ligar.
 */
export function aplicarLigacoes(p: PreviaDaNota, enviadas: readonly LigacaoEnviada[], descricaoDoItem: ReadonlyMap<string, { descricao: string; unidadeEstoque: string }>): PreviaDaNota {
    if (p.status !== 'ITENS_A_LIGAR' || !p.nota) return p
    const cnpj = p.nota.emitente.cnpj
    const itens: ItemDaPrevia[] = []
    for (const it of p.itens) {
        if (it.ligacao) { itens.push(it); continue }
        const e = enviadas.find((l) => l.cnpj === cnpj && l.codigo === it.codigo && l.unidadeComercial === it.unidadeComercial)
        if (!e) { itens.push(it); continue }
        const existente = e.itemId ? descricaoDoItem.get(e.itemId) : null
        if (e.itemId && !existente) return { ...p, status: 'INVALIDA', motivo: `item ${it.numero}: o item de estoque escolhido não existe nesta empresa` }
        const u = naUnidadeDeEstoque(it.quantidadeComercial, it.valorLiquido, e.fator)
        if ('recusa' in u) return { ...p, status: 'INVALIDA', motivo: `item ${it.numero}: ${u.recusa}` }
        itens.push({
            ...it,
            ligacao: { itemId: e.itemId ?? '', fator: e.fator, descricao: existente?.descricao ?? e.novo?.descricao ?? it.descricao, unidadeEstoque: existente?.unidadeEstoque ?? e.novo?.unidadeEstoque ?? '', nova: e.novo },
            estoque: { quantidade: u.quantidade, custoUnitario: u.custoUnitario },
        })
    }
    const aLigar = p.aLigar.filter((a) => itens.some((i) => !i.ligacao && i.codigo === a.codigo && i.unidadeComercial === a.unidadeComercial))
    return { ...p, itens, aLigar, status: aLigar.length ? 'ITENS_A_LIGAR' : 'PRONTA', motivo: aLigar.length ? `${aLigar.length} item(ns) novo(s) a ligar` : null }
}

/** O corpo de `estoque_registrar_nota` de uma nota PRONTA. */
/**
 * O CBS, o IBS e o IS DESTACADOS na nota: a soma dos itens, em centavos; nulo quando nenhum item destaca (`ausente-vs-falso.md`). É o número
 * que a função do banco divide pelas parcelas (CBS e IBS, crédito na liquidação) e guarda como informação (IS, que já está no custo do lote).
 */
export function tributosDestacados(itens: readonly Pick<ItemDaPrevia, 'informativo'>[]): { cbs: number | null; ibs: number | null; is: number | null } {
    const soma = (k: 'cbs' | 'ibs' | 'is') => {
        const v = itens.map((i) => i.informativo[k]).filter((x): x is number => x !== null)
        return v.length ? Math.round(v.reduce((a, b) => a + b * 100, 0)) / 100 : null
    }
    return { cbs: soma('cbs'), ibs: soma('ibs'), is: soma('is') }
}

/**
 * Os destacados que o aceite grava na nota (`estoque_nota_financeiro`, migração 20261229000002): o CBS, o IBS e o IS (a soma dos itens, como
 * antes) e os TOTAIS da nota (vProd, vICMS, vPIS, vCOFINS, vIPI do `ICMSTot`), nulos quando a nota não os traz ou não veio de XML.
 */
export function destacadosDaNota(nota: Pick<NotaFiscalLida, 'totais'>, itens: readonly Pick<ItemDaPrevia, 'informativo'>[]) {
    const t = nota.totais
    return { ...tributosDestacados(itens), produtos: t?.produtos ?? null, icms: t?.icms ?? null, pis: t?.pis ?? null, cofins: t?.cofins ?? null, ipi: t?.ipi ?? null }
}

export function corpoDaNota(p: PreviaDaNota, fiscal: ContextoFiscal, origem: 'XML' | 'MANUAL', dataEntrada: string): Record<string, unknown> {
    if (p.status !== 'PRONTA' || !p.nota) throw new Error(`a nota ${p.arquivo} não está pronta`)
    // o mesmo item novo em duas linhas da nota: a primeira cria, as outras apontam o item criado (a função resolve pela ligação gravada)
    const criados = new Set<string>()
    return {
        origem,
        chave: origem === 'XML' ? p.nota.chave : null,
        numero: p.nota.numero, serie: p.nota.serie, emitida_em: p.nota.emitidaEm, data_entrada: dataEntrada,
        assinatura: origem === 'MANUAL' ? 'SEM_XML' : p.nota.assinada ? 'NAO_VERIFICADA' : 'AUSENTE',
        xml_sha256: origem === 'XML' ? p.sha256 : null,
        regime: (fiscal.regime ?? '').toUpperCase(), segmento: (fiscal.segmento ?? '').toUpperCase(), valor_total: p.nota.valorTotal,
        destacados: destacadosDaNota(p.nota, p.itens),
        fornecedor: { cnpj: p.nota.emitente.cnpj, razao_social: p.nota.emitente.nome, uf: p.nota.emitente.uf },
        itens: p.itens.map((it) => {
            const l = it.ligacao as NonNullable<ItemDaPrevia['ligacao']>
            const chave = `${it.codigo}\u0000${it.unidadeComercial}`
            const novo = l.nova && !criados.has(chave) ? l.nova : null
            if (l.nova) criados.add(chave)
            return {
                nota_item: it.numero, codigo_fornecedor: it.codigo, unidade_comercial: it.unidadeComercial, fator_conversao: l.fator,
                quantidade_comercial: it.quantidadeComercial, quantidade: it.estoque?.quantidade, custo_unitario: it.estoque?.custoUnitario,
                valor_bruto: it.valorBruto, credito_icms: it.creditos.icms, credito_pis: it.creditos.pis, credito_cofins: it.creditos.cofins,
                credito_ipi: it.creditos.ipi, nao_recuperavel: it.naoRecuperavel, valor_liquido: it.valorLiquido,
                ligacao: novo
                    ? { novo: { descricao: novo.descricao, ncm: novo.ncm, cest: novo.cest, ean: novo.ean, unidade_estoque: novo.unidadeEstoque, codigo_ligado: novo.codigoLigado } }
                    : { item_id: l.itemId || null },
            }
        }),
    }
}
