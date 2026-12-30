/**
 * O ESTADO da seção "Créditos" de uma conta a pagar na tela, e o corpo que ela manda a `POST /api/creditos/documento`. Puro.
 *
 * Quatro modos: SEM_DOCUMENTO (o padrão: a despesa é lançada assim mesmo, com o aviso, e as linhas de crédito ficam desabilitadas); MANUAL
 * (número, emitente, datas, total e as linhas por tributo à mão, com o anexo opcional); XML (a NF-e lida no servidor; os créditos sugeridos são
 * conferidos pela pessoa); ESTOQUE (a nota de material já importada e aceita sem financeiro: os créditos vêm dela).
 */
import type { DestinacaoItem } from '@/utils/custo-liquido-do-item'
import { CALCULADOS, TRIBUTOS_DA_SECAO, aquisicaoDoDocumentoManual, creditoPisCofinsDaDespesa, exigeNumeroECnpj, pisCofinsCreditaNaDespesa, type AquisicaoDaDespesa, type CreditosInformados, type TipoDeDocumento } from './credito-da-despesa'
import type { DocumentoLido } from './documento-do-xml'

export type AnexoNaTela = { nome: string; base64: string }
export type DocumentoDaSecao =
    | { modo: 'SEM_DOCUMENTO' }
    | { modo: 'MANUAL'; tipo: TipoDeDocumento; chave: string; numero: string; serie: string; emitenteCnpj: string; emitenteNome: string; emitidaEm: string | null
        dataEntrada: string | null; valorTotal: number | null; destinacao: DestinacaoItem; creditos: CreditosInformados; anexo: AnexoNaTela | null
        /** O ICMS destacado no documento: sai da base do crédito de PIS/COFINS (zero afirmado; nulo = não informado). */
        icmsDestacado: number | null }
    | { modo: 'XML'; xml: string; nomeDoArquivo: string; lido: DocumentoLido; dataEntrada: string | null; destinacao: DestinacaoItem; creditos: CreditosInformados }
    | { modo: 'ESTOQUE'; estoqueNotaId: string | null }

export const SEM_DOCUMENTO: DocumentoDaSecao = { modo: 'SEM_DOCUMENTO' }

export function documentoManualVazio(hoje: string): DocumentoDaSecao {
    return { modo: 'MANUAL', tipo: 'NF3E', chave: '', numero: '', serie: '', emitenteCnpj: '', emitenteNome: '', emitidaEm: hoje, dataEntrada: hoje, valorTotal: null,
        destinacao: 'USO_CONSUMO', creditos: {}, anexo: null, icmsDestacado: null }
}

/** Sem documento, nenhum crédito pode ser informado (as linhas ficam desabilitadas); a nota de material traz os créditos dela. */
export const linhasHabilitadas = (d: DocumentoDaSecao) => d.modo === 'MANUAL' || d.modo === 'XML'

/** A emissão do documento (decide o ano de teste do CBS e do IBS). */
export const emissaoDe = (d: DocumentoDaSecao): string | null => (d.modo === 'MANUAL' ? d.emitidaEm : d.modo === 'XML' ? d.lido.emitidaEm : null)

const soCreditos = (c: CreditosInformados): CreditosInformados => {
    const saida: CreditosInformados = {}
    // PIS e COFINS não vão: são calculados no servidor (`creditoPisCofinsDaDespesa`), e o corpo que os trouxesse seria recusado
    for (const t of TRIBUTOS_DA_SECAO) if (!CALCULADOS.includes(t) && typeof c[t] === 'number' && (c[t] as number) > 0) saida[t] = c[t]
    return saida
}

/**
 * O corpo da rota, ou a recusa nomeada do que falta preencher. SEM_DOCUMENTO não manda nada (nulo, sem recusa): o lançamento fica sem documento.
 */
export function corpoDoDocumento(contaId: string, d: DocumentoDaSecao): { corpo: Record<string, unknown> | null } | { falta: string } {
    if (d.modo === 'SEM_DOCUMENTO') return { corpo: null }
    if (d.modo === 'ESTOQUE') return d.estoqueNotaId ? { corpo: { contaId, estoqueNotaId: d.estoqueNotaId } } : { falta: 'Escolha a nota de material.' }
    if (!d.dataEntrada) return { falta: 'Informe a data de entrada do documento.' }
    if (d.modo === 'XML') return { corpo: { contaId, documento: { origem: 'XML', xml: d.xml, dataEntrada: d.dataEntrada, destinacao: d.destinacao, creditos: soCreditos(d.creditos) } } }
    // a nota fiscal exige o número e o CNPJ; o comprovante que não é nota (fatura, boleto, cupom, recibo, outro) vai sem eles, se não os tiver
    const nota = exigeNumeroECnpj(d.tipo)
    const digitos = d.emitenteCnpj.replace(/\D/g, '')
    const cnpjIncompleto = digitos.length !== 11 && digitos.length !== 14
    const falta = [nota && !d.numero.trim() && 'o número', (nota || digitos.length > 0) && cnpjIncompleto && (nota ? 'o CNPJ do emitente' : 'o CNPJ do emitente completo (ou deixe-o em branco)'),
        !d.emitidaEm && 'a data de emissão'].filter(Boolean)
    if (falta.length) return { falta: `Informe ${falta.join(', ')} do documento.` }
    const documento: Record<string, unknown> = {
        origem: 'MANUAL', tipo: d.tipo, emitidaEm: d.emitidaEm, dataEntrada: d.dataEntrada, destinacao: d.destinacao, creditos: soCreditos(d.creditos),
    }
    if (d.numero.trim()) documento.numero = d.numero.trim()
    if (digitos) documento.emitenteCnpj = d.emitenteCnpj
    if (d.chave.replace(/\s/g, '')) documento.chave = d.chave.replace(/\s/g, '')
    if (d.serie.trim()) documento.serie = d.serie.trim()
    if (d.emitenteNome.trim()) documento.emitenteNome = d.emitenteNome.trim()
    if (d.valorTotal !== null) documento.valorTotal = d.valorTotal
    if (d.icmsDestacado !== null) documento.icmsDestacado = d.icmsDestacado
    return { corpo: { contaId, documento, ...(d.anexo ? { anexo: d.anexo } : {}) } }
}

/** O fornecedor, o número e o CNPJ que o aviso de duplicidade usa para ordenar (do documento, quando há). */
export function identificacaoParaDuplicidade(d: DocumentoDaSecao): { fornecedor?: string; numero?: string; cnpj?: string } {
    if (d.modo === 'MANUAL') return { ...(d.emitenteNome.trim() ? { fornecedor: d.emitenteNome.trim() } : {}), ...(d.numero.trim() ? { numero: d.numero.trim() } : {}),
        ...(d.emitenteCnpj.replace(/\D/g, '').length >= 11 ? { cnpj: d.emitenteCnpj } : {}) }
    if (d.modo === 'XML') return { fornecedor: d.lido.emitenteNome, numero: d.lido.numero, cnpj: d.lido.emitenteCnpj }
    return {}
}

/**
 * A PRÉVIA do crédito de PIS e de COFINS na tela — a MESMA função que o servidor usa ao gravar (`creditoPisCofinsDaDespesa`), sobre as aquisições
 * do XML lido ou sobre o total e o ICMS digitados. `falta` diz o que precisa ser informado para a conta existir.
 */
export function previaPisCofins(d: DocumentoDaSecao, regime: string | null, segmento: string | null):
    { pis: number; cofins: number; base: number; motivo: string | null } | { falta: string } | null {
    if (d.modo !== 'MANUAL' && d.modo !== 'XML') return null
    const tipo = d.modo === 'MANUAL' ? d.tipo : 'NFE'
    const quem = pisCofinsCreditaNaDespesa(regime, segmento, d.destinacao, tipo)
    if (!quem.credita) return { pis: 0, cofins: 0, base: 0, motivo: quem.motivo }
    let aquisicoes: AquisicaoDaDespesa[]
    if (d.modo === 'XML') aquisicoes = d.lido.aquisicoesPisCofins ?? []
    else {
        const a = aquisicaoDoDocumentoManual(d.valorTotal, d.icmsDestacado)
        if ('falta' in a) return a
        aquisicoes = [a]
    }
    const c = creditoPisCofinsDaDespesa({ regime, segmento, destinacao: d.destinacao, tipo, aquisicoes })
    return 'recusa' in c ? { falta: c.recusa } : { pis: c.pis, cofins: c.cofins, base: c.base, motivo: c.motivo }
}
