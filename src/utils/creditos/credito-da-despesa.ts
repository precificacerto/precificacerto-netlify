/**
 * A SEÇÃO "CRÉDITOS" DE QUALQUER CONTA A PAGAR (dono do produto, 28/12/2026). Puro.
 *
 *  - Com IBS/CBS o crédito é amplo: água, luz, telefone, internet, marketing e serviços também creditam.
 *  - ICMS, PIS e COFINS (enquanto existirem): crédito na ENTRADA do documento (a data de entrada).
 *  - PIS e COFINS NÃO são digitados (dono do produto, 30/12/2026): o crédito é do COMPRADOR, calculado sobre a base da aquisição (o total menos o
 *    ICMS destacado) pela alíquota do regime — `creditoPisCofinsDaDespesa`, sobre a mesma função da nota de material (`credito-pis-cofins.ts`).
 *    A energia elétrica (NF3e) credita no não cumulativo em qualquer destinação (Lei 10.637 e Lei 10.833, art. 3º III).
 *  - CBS e IBS: crédito na LIQUIDAÇÃO de cada parcela (a fatia da parcela, apropriada na baixa).
 *  - IS (Imposto Seletivo): NÃO credita; é custo.
 *  - CBS e IBS ficam em TESTE de 01/01/2026 a 28/02/2027 (dono do produto, 30/12/2026; Nota Conjunta RFB/CGIBS de 23/12/2026): aparecem,
 *    marcados "teste até 28/02/2027, sem efeito" (`teste-da-reforma.ts`). Até 30/12/2026 a marca era só do ano de 2026.
 *  - Sem documento fiscal, não há crédito: o lançamento continua permitido, com o aviso, e pode ser vinculado depois.
 *
 * QUEM PODE CREDITAR O QUÊ não é regra nova: é a matriz `resolverFlagsDoItem` (regime × destinação × segmento), a mesma do custo do item e do
 * estoque. Aqui só se traduz a bandeira de PIS_COFINS para as duas linhas do livro (PIS e COFINS).
 *
 * A gravação (o documento, a ligação da série e os créditos no livro) é da função `credito_registrar_documento` (migração 20261228000003); o
 * rateio por parcela que a tela mostra antes de salvar (`fatiasPorParcela`) é a PRÉVIA da mesma conta, e o harness da migração confere os
 * mesmos números (a luz de 300 em 2 parcelas: IBS 20,01 → 10,01 + 10,00).
 */
import { resolverFlagsDoItem, type DestinacaoItem, type TributoCreditavel } from '@/utils/custo-liquido-do-item'
import { basePisCofinsDaAquisicao, creditoPisCofinsDoComprador } from './credito-pis-cofins'
import { FIM_DO_TESTE_DA_REFORMA_NA_TELA, dentroDoTesteDaReforma } from './teste-da-reforma'

export const TRIBUTOS_DA_SECAO = ['ICMS', 'PIS', 'COFINS', 'CBS', 'IBS'] as const
export type TributoDaSecao = (typeof TRIBUTOS_DA_SECAO)[number]
export type MomentoDoCredito = 'ENTRADA' | 'LIQUIDACAO'

export const MOMENTO_DO_TRIBUTO: Readonly<Record<TributoDaSecao, MomentoDoCredito>> = {
    ICMS: 'ENTRADA', PIS: 'ENTRADA', COFINS: 'ENTRADA', CBS: 'LIQUIDACAO', IBS: 'LIQUIDACAO',
}

export const AVISO_SEM_DOCUMENTO = 'Sem documento fiscal: este lançamento não gera crédito de impostos.'
export const AVISO_DEVERIA_HAVER_NOTA = 'Toda despesa deveria ter um documento fiscal (nota, conta de consumo, NFS-e). Você pode lançar sem ele e vincular depois.'
export const ROTULO_ANO_DE_TESTE = `teste até ${FIM_DO_TESTE_DA_REFORMA_NA_TELA}, sem efeito`
export const RECUSA_DO_IS = 'O IS (Imposto Seletivo) não gera crédito: é custo da despesa.'

/**
 * CBS e IBS emitidos de 01/01/2026 a 28/02/2027 (pela emissão do documento) estão em teste (LC 214/2025; Nota Conjunta RFB/CGIBS de
 * 23/12/2026): gravados, sem efeito. A mesma regra das funções do banco (migração 20261231000600). O nome ficou o de antes, do "ano de teste".
 */
export function ehAnoDeTeste(tributo: TributoDaSecao, emitidaEm: string | null): boolean {
    return (tributo === 'CBS' || tributo === 'IBS') && dentroDoTesteDaReforma(emitidaEm)
}

/**
 * Os tipos de documento: as NOTAS FISCAIS (NF-e, NFS-e, NF3e, NFCom), que exigem o número e o CNPJ do emitente, e os COMPROVANTES QUE NÃO SÃO
 * NOTA (dono do produto, 28/12/2026: "não necessariamente precisa ser uma nota fiscal. Pode ser um valor que estabeleça um custo, tipo uma conta
 * de luz [...] é como um boleto, um cupom, que vai ser pago, mas dentro dele vai ter o benefício do crédito"): fatura de consumo, boleto, cupom,
 * recibo e outro, com o número e o CNPJ opcionais. O crédito digitado de qualquer um deles segue a mesma regra (matriz, momento, IS, 2026).
 */
export const TIPOS_DE_DOCUMENTO = ['NFE', 'NFSE', 'NF3E', 'NFCOM', 'FATURA', 'BOLETO', 'CUPOM', 'RECIBO', 'OUTRO'] as const
export type TipoDeDocumento = (typeof TIPOS_DE_DOCUMENTO)[number]
export const NOTAS_FISCAIS: readonly TipoDeDocumento[] = ['NFE', 'NFSE', 'NF3E', 'NFCOM']
/** A nota fiscal exige o número e o CNPJ do emitente; o comprovante que não é nota, não (a migração tem a mesma restrição). */
export const exigeNumeroECnpj = (tipo: TipoDeDocumento): boolean => NOTAS_FISCAIS.includes(tipo)
export const ROTULO_DO_TIPO: Readonly<Record<TipoDeDocumento, string>> = {
    NFE: 'NF-e', NFSE: 'NFS-e (serviço)', NF3E: 'NF3e (energia)', NFCOM: 'NFCom (telecom)',
    FATURA: 'Conta de consumo / fatura', BOLETO: 'Boleto', CUPOM: 'Cupom', RECIBO: 'Recibo', OUTRO: 'Outro comprovante',
}
export const DESTINACOES: readonly DestinacaoItem[] = ['USO_CONSUMO', 'INSUMO', 'REVENDA', 'ATIVO_IMOBILIZADO']
export const ROTULO_DA_DESTINACAO: Readonly<Record<DestinacaoItem, string>> = {
    USO_CONSUMO: 'Uso e consumo (água, luz, telefone, serviços, marketing)', INSUMO: 'Insumo', REVENDA: 'Revenda', ATIVO_IMOBILIZADO: 'Ativo imobilizado',
}

const NA_MATRIZ: Readonly<Record<TributoDaSecao, TributoCreditavel>> = { ICMS: 'ICMS', PIS: 'PIS_COFINS', COFINS: 'PIS_COFINS', CBS: 'CBS', IBS: 'IBS' }
const REGIMES = new Set(['SIMPLES_NACIONAL', 'MEI', 'SIMPLES_HIBRIDO', 'LUCRO_PRESUMIDO', 'LUCRO_REAL'])

/**
 * A linha de cada tributo na seção: `vedado` (a lei proíbe: a linha fica desabilitada, com o motivo) ou não; `padrao` diz se a matriz liga o
 * crédito por padrão naquela destinação (o desligado por padrão e não vedado pode ser informado: é a bandeira "gravada" da matriz).
 */
export type LinhaDaMatriz = {
    tributo: TributoDaSecao; momento: MomentoDoCredito; vedado: boolean; padrao: boolean; motivo: string | null
    /** PIS e COFINS: o valor é CALCULADO (a base × a alíquota do regime), nunca digitado. */
    calculado: boolean
}
export type MatrizDaDespesa = { ok: true; linhas: LinhaDaMatriz[] } | { ok: false; recusa: string }

export function matrizDaDespesa(regime: string | null | undefined, segmento: string | null | undefined, destinacao: DestinacaoItem): MatrizDaDespesa {
    const r = (regime ?? '').trim().toUpperCase()
    if (!r) return { ok: false, recusa: 'A empresa não tem o regime tributário configurado (Configurações › Fiscal): sem ele não se sabe quem credita o quê.' }
    if (!REGIMES.has(r)) return { ok: false, recusa: `O regime tributário "${r}" não está na matriz de crédito: o crédito não se registra.` }
    const b = resolverFlagsDoItem({ regime: r, segmento, destinacao }, {})
    return {
        ok: true,
        linhas: TRIBUTOS_DA_SECAO.map((t) => {
            const f = b[NA_MATRIZ[t]]
            return { tributo: t, momento: MOMENTO_DO_TRIBUTO[t], vedado: f.vedado, padrao: f.ativo, motivo: f.vedado ? f.motivo ?? 'vedado pela matriz' : null, calculado: CALCULADOS.includes(t) }
        }),
    }
}

export type CreditosInformados = Partial<Record<TributoDaSecao, number>>

/** Os tributos da seção cujo crédito é CALCULADO, e não digitado. */
export const CALCULADOS: readonly TributoDaSecao[] = ['PIS', 'COFINS']
export const RECUSA_PIS_COFINS_DIGITADO =
    'O crédito de PIS e de COFINS não é digitado: é calculado pelo sistema (a base da aquisição, o total menos o ICMS destacado, × a alíquota do regime).'

/** Uma aquisição do documento para o crédito de PIS/COFINS: a base do comprador e o CST de saída do fornecedor (nulo no comprovante digitado). */
export type AquisicaoDaDespesa = { base: number; cstPis: string | null; cstCofins: string | null }

/**
 * A aquisição do documento informado à mão: o total menos o ICMS destacado. Os dois são obrigatórios quando há crédito a calcular — sem eles a
 * base não existe, e zero não é a base de ninguém (`faltou-dado-recusa-nomeada.md`). O ICMS zero é afirmado (o documento não destaca).
 */
export function aquisicaoDoDocumentoManual(valorTotal: number | null, icmsDestacado: number | null): AquisicaoDaDespesa | { falta: string } {
    if (valorTotal === null) return { falta: 'Informe o total do documento: o crédito de PIS e de COFINS é calculado sobre ele.' }
    if (icmsDestacado === null) return { falta: 'Informe o ICMS destacado no documento (zero, se não houver): ele sai da base do crédito de PIS e de COFINS.' }
    return { base: Math.round(basePisCofinsDaAquisicao({ valorDaMercadoria: valorTotal, desconto: null, frete: null, seguro: null, outras: null, icmsDestacado }) * 100) / 100,
        cstPis: null, cstCofins: null }
}

/**
 * QUEM CREDITA PIS/COFINS NA DESPESA: a matriz da destinação (insumo e revenda no Lucro Real) — e a ENERGIA ELÉTRICA (NF3e), que dá crédito no
 * não cumulativo em qualquer destinação (Lei 10.637/2002 e Lei 10.833/2003, art. 3º III). A energia lê a matriz do insumo (o mesmo "credita no
 * não cumulativo"), sem nomear regime: no Presumido e no Simples ela continua sem crédito.
 */
export function pisCofinsCreditaNaDespesa(regime: string | null | undefined, segmento: string | null | undefined, destinacao: DestinacaoItem, tipo: TipoDeDocumento | 'NFE'):
    { credita: boolean; motivo: string | null } {
    const r = (regime ?? '').trim().toUpperCase()
    const daDestinacao = resolverFlagsDoItem({ regime: r, segmento, destinacao }, {}).PIS_COFINS
    if (daDestinacao.ativo) return { credita: true, motivo: null }
    if (tipo === 'NF3E' && !daDestinacao.vedado && resolverFlagsDoItem({ regime: r, segmento, destinacao: 'INSUMO' }, {}).PIS_COFINS.ativo) return { credita: true, motivo: null }
    return { credita: false, motivo: daDestinacao.motivo ?? 'nesta destinação a matriz não credita PIS/COFINS (só insumo, revenda e a energia elétrica, no não cumulativo)' }
}

export type CreditoPisCofinsDaDespesa = { ok: true; pis: number; cofins: number; base: number; motivo: string | null } | { ok: false; recusa: string }

/** O crédito de PIS e de COFINS do documento: a soma, aquisição a aquisição, da regra do comprador (`creditoPisCofinsDoComprador`). */
export function creditoPisCofinsDaDespesa(p: {
    regime: string | null | undefined; segmento: string | null | undefined; destinacao: DestinacaoItem; tipo: TipoDeDocumento | 'NFE'; aquisicoes: readonly AquisicaoDaDespesa[]
}): CreditoPisCofinsDaDespesa {
    const quem = pisCofinsCreditaNaDespesa(p.regime, p.segmento, p.destinacao, p.tipo)
    let pis = 0; let cofins = 0; let base = 0; let motivo: string | null = quem.motivo
    for (const [i, a] of p.aquisicoes.entries()) {
        const c = creditoPisCofinsDoComprador({ credita: quem.credita, motivoDaMatriz: quem.motivo, regime: (p.regime ?? '').trim().toUpperCase(), base: a.base,
            cstPis: a.cstPis, cstCofins: a.cstCofins, onde: p.aquisicoes.length > 1 ? `item ${i + 1} do documento` : 'o documento' })
        if ('recusa' in c) return { ok: false, recusa: c.recusa }
        pis += c.pis.valor; cofins += c.cofins.valor; base += a.base
        if (!motivo && (c.pis.motivo || c.cofins.motivo)) motivo = c.pis.motivo ?? c.cofins.motivo
    }
    const r2 = (v: number) => Math.round(v * 100) / 100
    return { ok: true, pis: r2(pis), cofins: r2(cofins), base: r2(base), motivo }
}

/** Os créditos informados conferidos pela matriz: o tributo vedado com valor é recusado com o nome e o motivo (nunca descartado em silêncio). */
export function conferirPelaMatriz(creditos: CreditosInformados, m: MatrizDaDespesa): { ok: true } | { ok: false; recusa: string } {
    const informados = TRIBUTOS_DA_SECAO.filter((t) => creditos[t] !== undefined)
    if (!informados.length) return { ok: true }
    if ('recusa' in m) return { ok: false, recusa: m.recusa }
    const vedados = m.linhas.filter((l) => l.vedado && informados.includes(l.tributo))
    if (vedados.length) return { ok: false, recusa: `${vedados.map((l) => l.tributo).join(', ')}: ${vedados[0].motivo}` }
    return { ok: true }
}

/**
 * A PRÉVIA do rateio do CBS/IBS pelas parcelas: a fatia de cada uma proporcional ao valor dela, arredondada ao centavo, e a última com a sobra
 * — a mesma conta de `credito_registrar_documento`.
 */
export function fatiasPorParcela(valor: number, parcelas: readonly number[]): number[] {
    const soma = parcelas.reduce((s, p) => s + p, 0)
    if (!parcelas.length || soma <= 0) return []
    let acum = 0
    return parcelas.map((p, i) => {
        const f = i === parcelas.length - 1 ? Math.round((valor - acum) * 100) / 100 : Math.round((valor * p / soma) * 100) / 100
        acum = Math.round((acum + f) * 100) / 100
        return f
    })
}

/** O CNPJ (ou CPF) só com os dígitos; nulo se não tiver 11 ou 14. */
export function documentoDoEmitente(v: string): string | null {
    const d = v.replace(/\D/g, '')
    return d.length === 14 || d.length === 11 ? d : null
}
