/**
 * A SEÇÃO "CRÉDITOS" DE QUALQUER CONTA A PAGAR (dono do produto, 28/12/2026). Puro.
 *
 *  - Com IBS/CBS o crédito é amplo: água, luz, telefone, internet, marketing e serviços também creditam.
 *  - ICMS, PIS e COFINS (enquanto existirem): crédito na ENTRADA do documento (a data de entrada).
 *  - CBS e IBS: crédito na LIQUIDAÇÃO de cada parcela (a fatia da parcela, apropriada na baixa).
 *  - IS (Imposto Seletivo): NÃO credita; é custo.
 *  - 2026 é o ano de teste: CBS e IBS aparecem, marcados "ano de teste, sem efeito".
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

export const TRIBUTOS_DA_SECAO = ['ICMS', 'PIS', 'COFINS', 'CBS', 'IBS'] as const
export type TributoDaSecao = (typeof TRIBUTOS_DA_SECAO)[number]
export type MomentoDoCredito = 'ENTRADA' | 'LIQUIDACAO'

export const MOMENTO_DO_TRIBUTO: Readonly<Record<TributoDaSecao, MomentoDoCredito>> = {
    ICMS: 'ENTRADA', PIS: 'ENTRADA', COFINS: 'ENTRADA', CBS: 'LIQUIDACAO', IBS: 'LIQUIDACAO',
}

export const AVISO_SEM_DOCUMENTO = 'Sem documento fiscal: este lançamento não gera crédito de impostos.'
export const AVISO_DEVERIA_HAVER_NOTA = 'Toda despesa deveria ter um documento fiscal (nota, conta de consumo, NFS-e). Você pode lançar sem ele e vincular depois.'
export const ROTULO_ANO_DE_TESTE = 'ano de teste, sem efeito'
export const RECUSA_DO_IS = 'O IS (Imposto Seletivo) não gera crédito: é custo da despesa.'

/** CBS e IBS de 2026 (pela emissão do documento) são do ano de teste (LC 214/2025): gravados, sem efeito. */
export function ehAnoDeTeste(tributo: TributoDaSecao, emitidaEm: string | null): boolean {
    return (tributo === 'CBS' || tributo === 'IBS') && !!emitidaEm && emitidaEm.slice(0, 4) === '2026'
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
export type LinhaDaMatriz = { tributo: TributoDaSecao; momento: MomentoDoCredito; vedado: boolean; padrao: boolean; motivo: string | null }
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
            return { tributo: t, momento: MOMENTO_DO_TRIBUTO[t], vedado: f.vedado, padrao: f.ativo, motivo: f.vedado ? f.motivo ?? 'vedado pela matriz' : null }
        }),
    }
}

export type CreditosInformados = Partial<Record<TributoDaSecao, number>>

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
