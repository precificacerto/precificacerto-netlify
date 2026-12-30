/**
 * A VALIDAÇÃO DOS CORPOS das rotas de créditos (`seguranca-da-arquitetura.md`, A01 e A03): tipo, tamanho e forma de cada campo, e CAMPO A MAIS É
 * RECUSADO. O tenant nunca vem do corpo (é o do chamador). Os valores de crédito vêm do usuário (lançados à mão, ou conferidos depois de lidos do
 * XML), e a identificação do documento lido do XML é RELIDA no servidor: o corpo manda o texto do XML, nunca a chave ou o total que diz ter lido.
 * Pura.
 */
import { dataValidaIso } from '@/utils/estoque/validacao'
import type { DestinacaoItem } from '@/utils/custo-liquido-do-item'
import { CALCULADOS, DESTINACOES, RECUSA_DO_IS, RECUSA_PIS_COFINS_DIGITADO, ROTULO_DO_TIPO, TIPOS_DE_DOCUMENTO, TRIBUTOS_DA_SECAO, documentoDoEmitente, exigeNumeroECnpj, type CreditosInformados, type TipoDeDocumento } from './credito-da-despesa'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string }
const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
function campos(o: Record<string, unknown>, aceitos: readonly string[], onde: string): string | null {
    const fora = Object.keys(o).filter((k) => !aceitos.includes(k))
    return fora.length ? `${onde}: campo não aceito: ${fora.join(', ')}.` : null
}
const texto = (v: unknown, min: number, max: number): string | null => (typeof v === 'string' && v.trim().length >= min && v.trim().length <= max ? v.trim() : null)
const centavos = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 && Math.round(v * 100) === Math.round(v * 100 * 1e6) / 1e6 && v < 1e13 ? Math.round(v * 100) / 100 : null)

/** O XML do documento (o servidor o relê com o leitor seguro) — 1 MB, como o do estoque. */
export const LIMITE_DO_XML = 1_000_000
/** O anexo (PDF, JPG ou PNG): 2 MB, abaixo do corpo que a função da Vercel aceita (4,5 MB) mesmo em base64. */
export const LIMITE_DO_ANEXO_BYTES = 2 * 1024 * 1024

export function validarCreditos(v: unknown): Resultado<CreditosInformados> {
    if (v === undefined || v === null) return { ok: true, valor: {} }
    if (!objeto(v)) return { ok: false, erro: 'creditos: tem de ser um objeto com os valores por tributo.' }
    if ('IS' in v) return { ok: false, erro: RECUSA_DO_IS }
    const fora = campos(v, TRIBUTOS_DA_SECAO, 'creditos')
    if (fora) return { ok: false, erro: fora }
    // PIS e COFINS são calculados pela regra do comprador (30/12/2026): o valor digitado seria o destacado do fornecedor, que não é o crédito
    if (CALCULADOS.some((t) => v[t] !== undefined && v[t] !== null)) return { ok: false, erro: RECUSA_PIS_COFINS_DIGITADO }
    const saida: CreditosInformados = {}
    for (const t of TRIBUTOS_DA_SECAO) {
        if (v[t] === undefined || v[t] === null) continue
        const n = centavos(v[t])
        if (n === null) return { ok: false, erro: `creditos.${t}: tem de ser um valor positivo em centavos.` }
        saida[t] = n
    }
    return { ok: true, valor: saida }
}

export type DocumentoManual = {
    origem: 'MANUAL'; tipo: TipoDeDocumento; chave: string | null; numero: string | null; serie: string | null; emitenteCnpj: string | null; emitenteNome: string | null
    emitidaEm: string; dataEntrada: string; valorTotal: number | null; destinacao: DestinacaoItem; creditos: CreditosInformados
    /** O ICMS destacado no documento (zero afirmado = não destaca; nulo = não informado). Sai da base do crédito de PIS/COFINS. */
    icmsDestacado: number | null
}
export type DocumentoDoXml = { origem: 'XML'; xml: string; dataEntrada: string; destinacao: DestinacaoItem; creditos: CreditosInformados }
export type Anexo = { nome: string; extensao: 'pdf' | 'jpg' | 'png'; bytes: Uint8Array }
export type PedidoDeDocumento = {
    contaId: string
    documento: DocumentoManual | DocumentoDoXml | { origem: 'ESTOQUE'; estoqueNotaId: string }
    anexo: Anexo | null
}

/** O tipo real do anexo, pelos primeiros bytes (nunca pela extensão do nome nem pelo tipo que o navegador diz). */
export function extensaoDoAnexo(b: Uint8Array): 'pdf' | 'jpg' | 'png' | null {
    if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return 'pdf'
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
    if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png'
    return null
}

export function validarAnexo(v: unknown): Resultado<Anexo | null> {
    if (v === undefined || v === null) return { ok: true, valor: null }
    if (!objeto(v)) return { ok: false, erro: 'anexo: tem de ser um objeto { nome, base64 }.' }
    const fora = campos(v, ['nome', 'base64'], 'anexo')
    if (fora) return { ok: false, erro: fora }
    const nome = texto(v.nome, 1, 200)
    if (!nome || /[\\/]/.test(nome)) return { ok: false, erro: 'anexo.nome: de 1 a 200 caracteres, sem barras.' }
    if (typeof v.base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(v.base64)) return { ok: false, erro: 'anexo.base64: conteúdo inválido.' }
    if (Math.floor(v.base64.length * 3 / 4) > LIMITE_DO_ANEXO_BYTES + 3) return { ok: false, erro: `anexo: acima de ${LIMITE_DO_ANEXO_BYTES / 1024 / 1024} MB.` }
    const bytes = Uint8Array.from(Buffer.from(v.base64, 'base64'))
    if (bytes.length > LIMITE_DO_ANEXO_BYTES) return { ok: false, erro: `anexo: acima de ${LIMITE_DO_ANEXO_BYTES / 1024 / 1024} MB.` }
    const extensao = extensaoDoAnexo(bytes)
    if (!extensao) return { ok: false, erro: 'anexo: só PDF, JPG ou PNG (o conteúdo do arquivo não é nenhum dos três).' }
    return { ok: true, valor: { nome, extensao, bytes } }
}

function validarDataEDestinacao(d: Record<string, unknown>, hoje: string): Resultado<{ dataEntrada: string; destinacao: DestinacaoItem }> {
    const dataEntrada = dataValidaIso(d.dataEntrada)
    if (!dataEntrada) return { ok: false, erro: 'documento.dataEntrada: data AAAA-MM-DD.' }
    if (dataEntrada > hoje) return { ok: false, erro: `documento.dataEntrada: ${dataEntrada} está no futuro.` }
    if (!DESTINACOES.includes(d.destinacao as DestinacaoItem)) return { ok: false, erro: `documento.destinacao: uma de ${DESTINACOES.join(', ')}.` }
    return { ok: true, valor: { dataEntrada, destinacao: d.destinacao as DestinacaoItem } }
}

export function validarPedidoDeDocumento(corpo: unknown, hoje: string): Resultado<PedidoDeDocumento> {
    if (!objeto(corpo)) return { ok: false, erro: 'Corpo inválido.' }
    const fora = campos(corpo, ['contaId', 'documento', 'estoqueNotaId', 'anexo'], 'corpo')
    if (fora) return { ok: false, erro: fora }
    if (typeof corpo.contaId !== 'string' || !UUID.test(corpo.contaId)) return { ok: false, erro: 'contaId: o id do lançamento.' }
    const anexo = validarAnexo(corpo.anexo)
    if ('erro' in anexo) return { ok: false, erro: anexo.erro }
    if (corpo.estoqueNotaId !== undefined) {
        if (corpo.documento !== undefined || corpo.anexo !== undefined) return { ok: false, erro: 'A nota de material vinculada já é o documento: sem documento nem anexo junto.' }
        if (typeof corpo.estoqueNotaId !== 'string' || !UUID.test(corpo.estoqueNotaId)) return { ok: false, erro: 'estoqueNotaId: o id da nota.' }
        return { ok: true, valor: { contaId: corpo.contaId, documento: { origem: 'ESTOQUE', estoqueNotaId: corpo.estoqueNotaId }, anexo: null } }
    }
    const d = corpo.documento
    if (!objeto(d)) return { ok: false, erro: 'documento: informe o documento fiscal, ou a nota de material (estoqueNotaId).' }
    const creditos = validarCreditos(d.creditos)
    if ('erro' in creditos) return { ok: false, erro: creditos.erro }
    if (d.origem === 'XML') {
        const f = campos(d, ['origem', 'xml', 'dataEntrada', 'destinacao', 'creditos'], 'documento')
        if (f) return { ok: false, erro: f }
        if (typeof d.xml !== 'string' || !d.xml.trim() || d.xml.length > LIMITE_DO_XML) return { ok: false, erro: `documento.xml: o texto do XML, até ${LIMITE_DO_XML / 1_000_000} MB.` }
        const dd = validarDataEDestinacao(d, hoje)
        if ('erro' in dd) return { ok: false, erro: dd.erro }
        return { ok: true, valor: { contaId: corpo.contaId, documento: { origem: 'XML', xml: d.xml, ...dd.valor, creditos: creditos.valor }, anexo: anexo.valor } }
    }
    if (d.origem !== 'MANUAL') return { ok: false, erro: 'documento.origem: XML ou MANUAL.' }
    const f = campos(d, ['origem', 'tipo', 'chave', 'numero', 'serie', 'emitenteCnpj', 'emitenteNome', 'emitidaEm', 'dataEntrada', 'valorTotal', 'destinacao', 'creditos', 'icmsDestacado'], 'documento')
    if (f) return { ok: false, erro: f }
    if (!TIPOS_DE_DOCUMENTO.includes(d.tipo as TipoDeDocumento)) return { ok: false, erro: `documento.tipo: um de ${TIPOS_DE_DOCUMENTO.join(', ')}.` }
    let chave: string | null = null
    if (d.chave !== undefined && d.chave !== null && d.chave !== '') {
        chave = typeof d.chave === 'string' ? d.chave.replace(/\s/g, '') : ''
        if (!/^[0-9]{44}$/.test(chave)) return { ok: false, erro: 'documento.chave: os 44 dígitos da chave de acesso.' }
    }
    const tipo = d.tipo as TipoDeDocumento
    // a nota fiscal exige o número e o CNPJ; o comprovante que não é nota (fatura, boleto, cupom, recibo, outro) os aceita ausentes (nulos)
    const vazio = (v: unknown) => v === undefined || v === null || v === ''
    let numero: string | null = null
    if (!vazio(d.numero) || exigeNumeroECnpj(tipo)) {
        numero = texto(d.numero, 1, 60)
        if (!numero) return { ok: false, erro: `documento.numero: o número do documento (1 a 60 caracteres)${exigeNumeroECnpj(tipo) ? `: a ${ROTULO_DO_TIPO[tipo]} tem número` : ''}.` }
    }
    let serie: string | null = null
    if (d.serie !== undefined && d.serie !== null && d.serie !== '') { serie = texto(d.serie, 1, 10); if (!serie) return { ok: false, erro: 'documento.serie: de 1 a 10 caracteres.' } }
    let emitenteCnpj: string | null = null
    if (!vazio(d.emitenteCnpj) || exigeNumeroECnpj(tipo)) {
        emitenteCnpj = typeof d.emitenteCnpj === 'string' ? documentoDoEmitente(d.emitenteCnpj) : null
        if (!emitenteCnpj) return { ok: false, erro: 'documento.emitenteCnpj: o CNPJ (14 dígitos) ou o CPF (11) do emitente.' }
    }
    let emitenteNome: string | null = null
    if (d.emitenteNome !== undefined && d.emitenteNome !== null && d.emitenteNome !== '') { emitenteNome = texto(d.emitenteNome, 1, 200); if (!emitenteNome) return { ok: false, erro: 'documento.emitenteNome: até 200 caracteres.' } }
    const emitidaEm = dataValidaIso(d.emitidaEm)
    if (!emitidaEm) return { ok: false, erro: 'documento.emitidaEm: data AAAA-MM-DD.' }
    if (emitidaEm > hoje) return { ok: false, erro: `documento.emitidaEm: ${emitidaEm} está no futuro.` }
    const dd = validarDataEDestinacao(d, hoje)
    if ('erro' in dd) return { ok: false, erro: dd.erro }
    if (dd.valor.dataEntrada < emitidaEm) return { ok: false, erro: 'documento.dataEntrada: não pode ser antes da emissão.' }
    let valorTotal: number | null = null
    if (d.valorTotal !== undefined && d.valorTotal !== null) { valorTotal = centavos(d.valorTotal); if (valorTotal === null) return { ok: false, erro: 'documento.valorTotal: positivo, em centavos.' } }
    let icmsDestacado: number | null = null
    if (d.icmsDestacado !== undefined && d.icmsDestacado !== null) {
        // zero é afirmação ("o documento não destaca ICMS"), e por isso é aceito aqui, ao contrário dos créditos
        icmsDestacado = d.icmsDestacado === 0 ? 0 : centavos(d.icmsDestacado)
        if (icmsDestacado === null) return { ok: false, erro: 'documento.icmsDestacado: zero ou positivo, em centavos.' }
        if (valorTotal !== null && icmsDestacado > valorTotal) return { ok: false, erro: 'documento.icmsDestacado: não pode passar do total do documento.' }
    }
    return {
        ok: true,
        valor: { contaId: corpo.contaId, anexo: anexo.valor, documento: { origem: 'MANUAL', tipo, chave, numero, serie, emitenteCnpj, emitenteNome, emitidaEm, valorTotal, ...dd.valor, creditos: creditos.valor, icmsDestacado } },
    }
}

export type PedidoDeDuplicidade = { parcelas: Array<{ valor: number; data: string }>; fornecedor: string | null; numero: string | null; cnpj: string | null; ignorar: string[] }
export function validarPedidoDeDuplicidade(corpo: unknown): Resultado<PedidoDeDuplicidade> {
    if (!objeto(corpo)) return { ok: false, erro: 'Corpo inválido.' }
    const fora = campos(corpo, ['parcelas', 'fornecedor', 'numero', 'cnpj', 'ignorar'], 'corpo')
    if (fora) return { ok: false, erro: fora }
    if (!Array.isArray(corpo.parcelas) || corpo.parcelas.length < 1 || corpo.parcelas.length > 60) return { ok: false, erro: 'parcelas: de 1 a 60.' }
    const parcelas: PedidoDeDuplicidade['parcelas'] = []
    for (const [i, p] of corpo.parcelas.entries()) {
        if (!objeto(p)) return { ok: false, erro: `parcelas[${i}]: { valor, data }.` }
        const f = campos(p, ['valor', 'data'], `parcelas[${i}]`)
        if (f) return { ok: false, erro: f }
        const valor = centavos(p.valor); const data = dataValidaIso(p.data)
        if (valor === null || !data) return { ok: false, erro: `parcelas[${i}]: o valor positivo em centavos e a data AAAA-MM-DD.` }
        parcelas.push({ valor, data })
    }
    const opcional = (v: unknown, max: number, nome: string): Resultado<string | null> => {
        if (v === undefined || v === null || v === '') return { ok: true, valor: null }
        const t = texto(v, 1, max)
        return t ? { ok: true, valor: t } : { ok: false, erro: `${nome}: até ${max} caracteres.` }
    }
    const fornecedor = opcional(corpo.fornecedor, 200, 'fornecedor'); if ('erro' in fornecedor) return { ok: false, erro: fornecedor.erro }
    const numero = opcional(corpo.numero, 60, 'numero'); if ('erro' in numero) return { ok: false, erro: numero.erro }
    const cnpjTexto = opcional(corpo.cnpj, 20, 'cnpj'); if ('erro' in cnpjTexto) return { ok: false, erro: cnpjTexto.erro }
    const cnpj = cnpjTexto.valor ? documentoDoEmitente(cnpjTexto.valor) : null
    if (cnpjTexto.valor && !cnpj) return { ok: false, erro: 'cnpj: 14 dígitos (ou CPF, 11).' }
    let ignorar: string[] = []
    if (corpo.ignorar !== undefined) {
        if (!Array.isArray(corpo.ignorar) || corpo.ignorar.length > 60 || !corpo.ignorar.every((x) => typeof x === 'string' && UUID.test(x))) return { ok: false, erro: 'ignorar: até 60 ids de lançamento.' }
        ignorar = corpo.ignorar as string[]
    }
    return { ok: true, valor: { parcelas, fornecedor: fornecedor.valor, numero: numero.valor, cnpj, ignorar } }
}
