/**
 * A VALIDAÇÃO DOS CORPOS das rotas do estoque (`seguranca-da-arquitetura.md`, A01 e A03): tipo, tamanho e forma de cada campo, e CAMPO A MAIS É
 * RECUSADO. O tenant nunca vem do corpo (é o do chamador), e nenhum valor de custo ou crédito vem do cliente: o servidor relê o XML e recalcula.
 * Pura.
 */

export const ARQUIVOS_POR_ENVIO = 50
/** O limite do corpo de uma requisição (a Vercel recusa acima de 4,5 MB): a tela divide o lote em envios menores. */
export const CARACTERES_POR_REQUISICAO = 3_800_000
export const UNIDADES_DE_ESTOQUE = ['UN', 'PC', 'PAR', 'M', 'M2', 'BR', 'KG', 'CX', 'RL', 'L', 'JG'] as const
export type UnidadeDeEstoque = (typeof UNIDADES_DE_ESTOQUE)[number]

import { FORMAS_DO_CAIXA, PARCELAS_MAXIMAS, type CondicaoEnviada, type ParcelaEnviada as CondicaoEnviadaParcela } from './condicao-de-pagamento'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATA = /^\d{4}-\d{2}-\d{2}$/
type Ok<T> = { ok: true; valor: T }
type Erro = { ok: false; erro: string }
type Resultado<T> = Ok<T> | Erro

const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
function campos(o: Record<string, unknown>, aceitos: readonly string[], onde: string): string | null {
    const fora = Object.keys(o).filter((k) => !aceitos.includes(k))
    return fora.length ? `${onde}: campo não aceito: ${fora.join(', ')}.` : null
}
const texto = (v: unknown, min: number, max: number): string | null => (typeof v === 'string' && v.trim().length >= min && v.trim().length <= max ? v.trim() : null)
export const dataValidaIso = (v: unknown): string | null => {
    if (typeof v !== 'string' || !DATA.test(v)) return null
    const d = new Date(`${v}T00:00:00Z`)
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v
}
const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const numeroOuNulo = (v: unknown): number | null | undefined => (v === null || v === undefined ? null : numero(v) ?? undefined)

export type ArquivoEnviado = { nome: string; texto: string }
export function validarArquivos(v: unknown, onde = 'arquivos'): Resultado<ArquivoEnviado[]> {
    if (!Array.isArray(v) || v.length === 0) return { ok: false, erro: 'Envie ao menos um arquivo XML.' }
    if (v.length > ARQUIVOS_POR_ENVIO) return { ok: false, erro: `No máximo ${ARQUIVOS_POR_ENVIO} arquivos por envio (vieram ${v.length}).` }
    let total = 0
    const saida: ArquivoEnviado[] = []
    for (const [i, a] of v.entries()) {
        if (!objeto(a)) return { ok: false, erro: `${onde}[${i}] não é um arquivo.` }
        const e = campos(a, ['nome', 'texto'], `${onde}[${i}]`); if (e) return { ok: false, erro: e }
        const nome = texto(a.nome, 1, 200)
        if (!nome || !/\.xml$/i.test(nome) || /[\\/]/.test(nome)) return { ok: false, erro: `${onde}[${i}]: só arquivo .xml, sem pasta no nome.` }
        if (typeof a.texto !== 'string' || a.texto.length === 0) return { ok: false, erro: `${onde}[${i}] (${nome}) está vazio.` }
        total += a.texto.length
        saida.push({ nome, texto: a.texto })
    }
    if (total > CARACTERES_POR_REQUISICAO) return { ok: false, erro: `O envio passa de ${CARACTERES_POR_REQUISICAO} caracteres: divida o lote.` }
    return { ok: true, valor: saida }
}

export type ItemNovo = { descricao: string; ncm: string | null; cest: string | null; ean: string | null; unidadeEstoque: UnidadeDeEstoque; codigoLigado: string | null }
export type LigacaoEnviada = { cnpj: string; codigo: string; unidadeComercial: string; fator: number; itemId: string | null; novo: ItemNovo | null }

export function validarItemNovo(v: unknown, onde: string): Resultado<ItemNovo> {
    if (!objeto(v)) return { ok: false, erro: `${onde}: o item novo é inválido.` }
    const e = campos(v, ['descricao', 'ncm', 'cest', 'ean', 'unidadeEstoque', 'codigoLigado'], onde); if (e) return { ok: false, erro: e }
    const descricao = texto(v.descricao, 1, 300)
    if (!descricao) return { ok: false, erro: `${onde}: a descrição tem de ter de 1 a 300 caracteres.` }
    const opc = (x: unknown, re: RegExp, nome: string): string | null | { erro: string } => {
        if (x === null || x === undefined || x === '') return null
        return typeof x === 'string' && re.test(x) ? x : { erro: `${onde}: ${nome} inválido.` }
    }
    const ncm = opc(v.ncm, /^\d{8}$/, 'o NCM (8 dígitos)'); if (ncm && typeof ncm === 'object') return { ok: false, erro: ncm.erro }
    const cest = opc(v.cest, /^\d{7}$/, 'o CEST (7 dígitos)'); if (cest && typeof cest === 'object') return { ok: false, erro: cest.erro }
    const ean = opc(v.ean, /^\d{8,14}$/, 'o EAN'); if (ean && typeof ean === 'object') return { ok: false, erro: ean.erro }
    if (!UNIDADES_DE_ESTOQUE.includes(v.unidadeEstoque as UnidadeDeEstoque)) return { ok: false, erro: `${onde}: a unidade de estoque tem de ser uma de ${UNIDADES_DE_ESTOQUE.join(', ')}.` }
    let codigoLigado: string | null = null
    if (v.codigoLigado !== null && v.codigoLigado !== undefined && v.codigoLigado !== '') {
        if (typeof v.codigoLigado !== 'string' || v.codigoLigado !== v.codigoLigado.trim() || v.codigoLigado.length > 60) return { ok: false, erro: `${onde}: o código da tabela de preço é inválido (sem espaço nas pontas, até 60).` }
        codigoLigado = v.codigoLigado
    }
    return { ok: true, valor: { descricao, ncm: ncm as string | null, cest: cest as string | null, ean: ean as string | null, unidadeEstoque: v.unidadeEstoque as UnidadeDeEstoque, codigoLigado } }
}

export function validarLigacoes(v: unknown): Resultado<LigacaoEnviada[]> {
    if (v === undefined || v === null) return { ok: true, valor: [] }
    if (!Array.isArray(v) || v.length > 2000) return { ok: false, erro: 'As ligações têm de ser uma lista (até 2.000).' }
    const saida: LigacaoEnviada[] = []
    for (const [i, l] of v.entries()) {
        const onde = `ligação ${i + 1}`
        if (!objeto(l)) return { ok: false, erro: `${onde} é inválida.` }
        const e = campos(l, ['cnpj', 'codigo', 'unidadeComercial', 'fator', 'itemId', 'novo'], onde); if (e) return { ok: false, erro: e }
        if (typeof l.cnpj !== 'string' || !/^\d{14}$/.test(l.cnpj)) return { ok: false, erro: `${onde}: o CNPJ tem de ter 14 dígitos.` }
        const codigo = typeof l.codigo === 'string' && l.codigo.length >= 1 && l.codigo.length <= 60 ? l.codigo : null
        const unidade = typeof l.unidadeComercial === 'string' && l.unidadeComercial.length >= 1 && l.unidadeComercial.length <= 6 ? l.unidadeComercial : null
        if (!codigo || !unidade) return { ok: false, erro: `${onde}: o código e a unidade comercial do fornecedor são obrigatórios.` }
        const fator = numero(l.fator)
        if (fator === null || !(fator > 0)) return { ok: false, erro: `${onde} (${codigo}): o fator de conversão para a unidade de estoque tem de ser positivo.` }
        const temItem = l.itemId !== null && l.itemId !== undefined
        const temNovo = l.novo !== null && l.novo !== undefined
        if (temItem === temNovo) return { ok: false, erro: `${onde} (${codigo}): ligue a um item existente OU crie um novo (um dos dois).` }
        if (temItem && (typeof l.itemId !== 'string' || !UUID.test(l.itemId))) return { ok: false, erro: `${onde} (${codigo}): o item é inválido.` }
        let novo: ItemNovo | null = null
        if (temNovo) { const n = validarItemNovo(l.novo, `${onde} (${codigo})`); if ('erro' in n) return { ok: false, erro: n.erro }; novo = n.valor }
        saida.push({ cnpj: l.cnpj, codigo, unidadeComercial: unidade, fator, itemId: temItem ? (l.itemId as string) : null, novo })
    }
    return { ok: true, valor: saida }
}

/**
 * A CONDIÇÃO DE PAGAMENTO enviada no aceite (a forma; a conferência contra a nota e o regime é `conferirCondicao`, no servidor): o modo, e
 * nas contas a pagar a forma, a categoria e as parcelas (vencimento, valor e o número da duplicata, quando houver); em "sem financeiro", o
 * motivo. Campo a mais é recusado.
 */
export function validarCondicao(v: unknown, onde: string, hoje: string | null = null): Resultado<CondicaoEnviada> {
    if (!objeto(v)) return { ok: false, erro: `${onde}: informe a condição de pagamento.` }
    if (v.modo === 'SEM_FINANCEIRO') {
        const e = campos(v, ['modo', 'motivo'], onde); if (e) return { ok: false, erro: e }
        const motivo = texto(v.motivo, 3, 500)
        if (!motivo) return { ok: false, erro: `${onde}: lançar sem financeiro exige o motivo (3 a 500 caracteres).` }
        return { ok: true, valor: { modo: 'SEM_FINANCEIRO', motivo } }
    }
    if (v.modo !== 'CONTAS_A_PAGAR') return { ok: false, erro: `${onde}: o modo é CONTAS_A_PAGAR ou SEM_FINANCEIRO.` }
    const e = campos(v, ['modo', 'forma', 'categoria', 'parcelas'], onde); if (e) return { ok: false, erro: e }
    if (typeof v.forma !== 'string' || !(FORMAS_DO_CAIXA as readonly string[]).includes(v.forma)) return { ok: false, erro: `${onde}: escolha a forma de pagamento (${FORMAS_DO_CAIXA.join(', ')}).` }
    const categoria = texto(v.categoria, 1, 200); if (!categoria) return { ok: false, erro: `${onde}: escolha a categoria da despesa.` }
    if (!Array.isArray(v.parcelas) || v.parcelas.length === 0 || v.parcelas.length > PARCELAS_MAXIMAS) return { ok: false, erro: `${onde}: informe de 1 a ${PARCELAS_MAXIMAS} parcelas.` }
    const parcelas: CondicaoEnviadaParcela[] = []
    for (const [i, p] of v.parcelas.entries()) {
        const ondeP = `${onde}, parcela ${i + 1}`
        if (!objeto(p)) return { ok: false, erro: `${ondeP} é inválida.` }
        const e2 = campos(p, ['vencimento', 'valor', 'duplicata', 'pagaEm', 'lancamentoExistente'], ondeP); if (e2) return { ok: false, erro: e2 }
        const vencimento = dataValidaIso(p.vencimento); if (!vencimento) return { ok: false, erro: `${ondeP}: o vencimento é inválido (AAAA-MM-DD).` }
        const valor = numero(p.valor); if (valor === null || !(valor > 0)) return { ok: false, erro: `${ondeP}: o valor tem de ser maior que zero.` }
        let duplicata: string | null = null
        if (p.duplicata !== null && p.duplicata !== undefined && p.duplicata !== '') {
            if (typeof p.duplicata !== 'string' || p.duplicata !== p.duplicata.trim() || p.duplicata.length > 60) return { ok: false, erro: `${ondeP}: o número da duplicata é inválido (até 60, sem espaço nas pontas).` }
            duplicata = p.duplicata
        }
        let pagaEm: string | null = null
        if (p.pagaEm !== null && p.pagaEm !== undefined && p.pagaEm !== '') {
            pagaEm = dataValidaIso(p.pagaEm)
            if (!pagaEm) return { ok: false, erro: `${ondeP}: a data do pagamento é inválida (AAAA-MM-DD).` }
            if (hoje && pagaEm > hoje) return { ok: false, erro: `${ondeP}: a data do pagamento ${pagaEm.split('-').reverse().join('/')} está no futuro.` }
        }
        let lancamentoExistente: string | null = null
        if (p.lancamentoExistente !== null && p.lancamentoExistente !== undefined && p.lancamentoExistente !== '') {
            if (typeof p.lancamentoExistente !== 'string' || !UUID.test(p.lancamentoExistente)) return { ok: false, erro: `${ondeP}: o lançamento existente é inválido.` }
            lancamentoExistente = p.lancamentoExistente
        }
        if (pagaEm && lancamentoExistente) return { ok: false, erro: `${ondeP}: a parcela vinculada a um lançamento existente herda o pagamento de lá; não informe a data.` }
        parcelas.push({ vencimento, valor, duplicata, pagaEm, lancamentoExistente })
    }
    return { ok: true, valor: { modo: 'CONTAS_A_PAGAR', forma: v.forma, categoria, parcelas } }
}

export type CondicaoDaNota = CondicaoEnviada & { chave: string }
export function validarCondicoes(v: unknown, hoje: string | null = null): Resultado<CondicaoDaNota[]> {
    if (v === undefined || v === null) return { ok: true, valor: [] }
    if (!Array.isArray(v) || v.length > ARQUIVOS_POR_ENVIO) return { ok: false, erro: `As condições de pagamento têm de ser uma lista (até ${ARQUIVOS_POR_ENVIO}).` }
    const saida: CondicaoDaNota[] = []
    for (const [i, c] of v.entries()) {
        const onde = `condição ${i + 1}`
        if (!objeto(c)) return { ok: false, erro: `${onde} é inválida.` }
        if (typeof c.chave !== 'string' || !/^\d{44}$/.test(c.chave)) return { ok: false, erro: `${onde}: a chave da nota tem de ter 44 dígitos.` }
        if (saida.some((x) => x.chave === c.chave)) return { ok: false, erro: `${onde}: a nota ${c.chave} tem duas condições.` }
        const { chave, ...resto } = c
        const r = validarCondicao(resto, `${onde} (nota ${chave})`, hoje); if ('erro' in r) return { ok: false, erro: r.erro }
        saida.push({ ...r.valor, chave })
    }
    return { ok: true, valor: saida }
}

/** `comCondicoes`: a confirmação (o aceite) traz a condição de pagamento de cada nota; a pré-visualização, não. */
export function validarImportacao(corpo: unknown, comLigacoes: boolean, comCondicoes = false, hoje: string | null = null): Resultado<{ arquivos: ArquivoEnviado[]; ligacoes: LigacaoEnviada[]; condicoes: CondicaoDaNota[] }> {
    if (!objeto(corpo)) return { ok: false, erro: 'O corpo tem de ser { arquivos' + (comLigacoes ? ', ligacoes' : '') + (comCondicoes ? ', condicoes' : '') + ' }.' }
    const aceitos = ['arquivos', ...(comLigacoes ? ['ligacoes'] : []), ...(comCondicoes ? ['condicoes'] : [])]
    const e = campos(corpo, aceitos, 'corpo'); if (e) return { ok: false, erro: e }
    const a = validarArquivos(corpo.arquivos); if ('erro' in a) return { ok: false, erro: a.erro }
    const l = comLigacoes ? validarLigacoes(corpo.ligacoes) : { ok: true as const, valor: [] }
    if ('erro' in l) return { ok: false, erro: l.erro }
    const c = comCondicoes ? validarCondicoes(corpo.condicoes, hoje) : { ok: true as const, valor: [] }
    if ('erro' in c) return { ok: false, erro: c.erro }
    return { ok: true, valor: { arquivos: a.valor, ligacoes: l.valor, condicoes: c.valor } }
}

/** A data informada (finalização, ajuste, entrada manual): válida e não no futuro. `hoje` em AAAA-MM-DD. */
export function recusaDaData(data: string | null, hoje: string, rotulo: string): string | null {
    if (data === null) return `${rotulo}: a data é inválida (AAAA-MM-DD).`
    if (data > hoje) return `${rotulo}: a data ${data.split('-').reverse().join('/')} está no futuro.`
    return null
}

export type ImpostoManual = { cst: string | null; valor: number | null }
export type ItemManual = {
    itemId: string; codigoFornecedor: string; unidadeComercial: string; fator: number; quantidade: number
    valorProduto: number; frete: number | null; seguro: number | null; desconto: number | null; outras: number | null
    icms: ImpostoManual; ipi: ImpostoManual; pis: ImpostoManual; cofins: ImpostoManual; icmsSt: number | null
}
export type NotaManual = { cnpj: string; razaoSocial: string; uf: string | null; numero: string; serie: string; emitidaEm: string; dataEntrada: string; itens: ItemManual[]; valorTotal: number; condicao: CondicaoEnviada }

function imposto(v: unknown, onde: string): Resultado<ImpostoManual> {
    if (v === undefined || v === null) return { ok: true, valor: { cst: null, valor: null } }
    if (!objeto(v)) return { ok: false, erro: `${onde} é inválido.` }
    const e = campos(v, ['cst', 'valor'], onde); if (e) return { ok: false, erro: e }
    const cst = v.cst === null || v.cst === undefined || v.cst === '' ? null : typeof v.cst === 'string' && /^\d{2,3}$/.test(v.cst) ? v.cst : undefined
    if (cst === undefined) return { ok: false, erro: `${onde}: o CST tem de ter 2 ou 3 dígitos.` }
    const valor = numeroOuNulo(v.valor)
    if (valor === undefined || (valor !== null && valor < 0)) return { ok: false, erro: `${onde}: o valor tem de ser um número não negativo.` }
    return { ok: true, valor: { cst, valor } }
}

export function validarNotaManual(corpo: unknown, hoje: string): Resultado<NotaManual> {
    if (!objeto(corpo)) return { ok: false, erro: 'O corpo da nota manual é inválido.' }
    const e = campos(corpo, ['cnpj', 'razaoSocial', 'uf', 'numero', 'serie', 'emitidaEm', 'dataEntrada', 'itens', 'valorTotal', 'condicao'], 'nota'); if (e) return { ok: false, erro: e }
    if (typeof corpo.cnpj !== 'string' || !/^\d{14}$/.test(corpo.cnpj)) return { ok: false, erro: 'O CNPJ do fornecedor tem de ter 14 dígitos.' }
    const razaoSocial = texto(corpo.razaoSocial, 1, 200); if (!razaoSocial) return { ok: false, erro: 'A razão social do fornecedor é obrigatória (até 200).' }
    const uf = corpo.uf === null || corpo.uf === undefined || corpo.uf === '' ? null : typeof corpo.uf === 'string' && /^[A-Z]{2}$/.test(corpo.uf) ? corpo.uf : undefined
    if (uf === undefined) return { ok: false, erro: 'A UF tem de ter 2 letras maiúsculas.' }
    if (typeof corpo.numero !== 'string' || !/^\d{1,9}$/.test(corpo.numero)) return { ok: false, erro: 'O número da nota tem de ter de 1 a 9 dígitos.' }
    if (typeof corpo.serie !== 'string' || !/^\d{1,3}$/.test(corpo.serie)) return { ok: false, erro: 'A série tem de ter de 1 a 3 dígitos.' }
    const emitidaEm = dataValidaIso(corpo.emitidaEm); const dataEntrada = dataValidaIso(corpo.dataEntrada)
    const r1 = recusaDaData(emitidaEm, hoje, 'Emissão'); if (r1) return { ok: false, erro: r1 }
    const r2 = recusaDaData(dataEntrada, hoje, 'Entrada'); if (r2) return { ok: false, erro: r2 }
    if ((dataEntrada as string) < (emitidaEm as string)) return { ok: false, erro: 'A entrada não pode ser antes da emissão.' }
    if (!Array.isArray(corpo.itens) || corpo.itens.length === 0 || corpo.itens.length > 200) return { ok: false, erro: 'A nota tem de ter de 1 a 200 itens.' }
    const itens: ItemManual[] = []
    for (const [i, it] of corpo.itens.entries()) {
        const onde = `item ${i + 1}`
        if (!objeto(it)) return { ok: false, erro: `${onde} é inválido.` }
        const e2 = campos(it, ['itemId', 'codigoFornecedor', 'unidadeComercial', 'fator', 'quantidade', 'valorProduto', 'frete', 'seguro', 'desconto', 'outras', 'icms', 'ipi', 'pis', 'cofins', 'icmsSt'], onde)
        if (e2) return { ok: false, erro: e2 }
        if (typeof it.itemId !== 'string' || !UUID.test(it.itemId)) return { ok: false, erro: `${onde}: escolha o item do estoque.` }
        const codigoFornecedor = texto(it.codigoFornecedor, 1, 60); if (!codigoFornecedor) return { ok: false, erro: `${onde}: o código do produto na nota é obrigatório.` }
        const unidadeComercial = texto(it.unidadeComercial, 1, 6); if (!unidadeComercial) return { ok: false, erro: `${onde}: a unidade da nota é obrigatória.` }
        const fator = numero(it.fator); if (fator === null || !(fator > 0)) return { ok: false, erro: `${onde}: o fator de conversão tem de ser positivo.` }
        const quantidade = numero(it.quantidade); if (quantidade === null || !(quantidade > 0)) return { ok: false, erro: `${onde}: a quantidade tem de ser positiva.` }
        const valorProduto = numero(it.valorProduto); if (valorProduto === null || valorProduto < 0) return { ok: false, erro: `${onde}: o valor do produto é obrigatório.` }
        const acess: Record<string, number | null> = {}
        for (const k of ['frete', 'seguro', 'desconto', 'outras', 'icmsSt'] as const) {
            const x = numeroOuNulo(it[k]); if (x === undefined || (x !== null && x < 0)) return { ok: false, erro: `${onde}: ${k} tem de ser um número não negativo.` }
            acess[k] = x
        }
        const imps: Record<string, ImpostoManual> = {}
        for (const k of ['icms', 'ipi', 'pis', 'cofins'] as const) { const r = imposto(it[k], `${onde}, ${k.toUpperCase()}`); if ('erro' in r) return { ok: false, erro: r.erro }; imps[k] = r.valor }
        itens.push({ itemId: it.itemId, codigoFornecedor, unidadeComercial, fator, quantidade, valorProduto, frete: acess.frete, seguro: acess.seguro, desconto: acess.desconto,
            outras: acess.outras, icmsSt: acess.icmsSt, icms: imps.icms, ipi: imps.ipi, pis: imps.pis, cofins: imps.cofins })
    }
    // o TOTAL DA NOTA (o que o fornecedor cobra): é o valor que as parcelas fecham; informado, nunca somado dos itens
    const valorTotal = numero(corpo.valorTotal)
    if (valorTotal === null || !(valorTotal > 0)) return { ok: false, erro: 'Informe o valor total da nota (maior que zero): é o que as parcelas têm de fechar.' }
    const condicao = validarCondicao(corpo.condicao, 'Condição de pagamento', hoje); if ('erro' in condicao) return { ok: false, erro: condicao.erro }
    return { ok: true, valor: { cnpj: corpo.cnpj, razaoSocial, uf: uf as string | null, numero: corpo.numero, serie: corpo.serie, emitidaEm: emitidaEm as string, dataEntrada: dataEntrada as string, itens, valorTotal, condicao: condicao.valor } }
}

export type AjusteValidado = { itemId: string; data: string; tipo: 'AJUSTE_ENTRADA' | 'AJUSTE_SAIDA'; quantidade: number; custoUnitario: number | null; motivo: string }
export function validarAjuste(corpo: unknown, hoje: string): Resultado<AjusteValidado> {
    if (!objeto(corpo)) return { ok: false, erro: 'O corpo do ajuste é inválido.' }
    const e = campos(corpo, ['itemId', 'data', 'tipo', 'quantidade', 'custoUnitario', 'motivo'], 'ajuste'); if (e) return { ok: false, erro: e }
    if (typeof corpo.itemId !== 'string' || !UUID.test(corpo.itemId)) return { ok: false, erro: 'Escolha o item do ajuste.' }
    const data = dataValidaIso(corpo.data); const r = recusaDaData(data, hoje, 'Ajuste'); if (r) return { ok: false, erro: r }
    if (corpo.tipo !== 'AJUSTE_ENTRADA' && corpo.tipo !== 'AJUSTE_SAIDA') return { ok: false, erro: 'O tipo do ajuste é entrada ou saída.' }
    const quantidade = numero(corpo.quantidade); if (quantidade === null || !(quantidade > 0)) return { ok: false, erro: 'A quantidade do ajuste tem de ser positiva.' }
    const custo = numeroOuNulo(corpo.custoUnitario)
    if (custo === undefined || (custo !== null && custo < 0)) return { ok: false, erro: 'O custo unitário tem de ser um número não negativo.' }
    if (corpo.tipo === 'AJUSTE_ENTRADA' && custo === null) return { ok: false, erro: 'O ajuste de entrada exige o custo unitário (o lote nasce com ele).' }
    if (corpo.tipo === 'AJUSTE_SAIDA' && custo !== null) return { ok: false, erro: 'O ajuste de saída não recebe custo: ele sai dos lotes mais antigos (PEPS).' }
    const motivo = texto(corpo.motivo, 3, 500); if (!motivo) return { ok: false, erro: 'O motivo do ajuste é obrigatório (3 a 500 caracteres).' }
    return { ok: true, valor: { itemId: corpo.itemId, data: data as string, tipo: corpo.tipo, quantidade, custoUnitario: custo, motivo } }
}

export function validarPeriodo(de: unknown, ate: unknown): Resultado<{ de: string; ate: string }> {
    const d = dataValidaIso(de); const a = dataValidaIso(ate)
    if (!d || !a) return { ok: false, erro: 'O período tem de ter as duas datas (AAAA-MM-DD).' }
    if (d > a) return { ok: false, erro: 'O início do período é depois do fim.' }
    return { ok: true, valor: { de: d, ate: a } }
}

export function validarResolucao(corpo: unknown): Resultado<{ pendenciaId: string; itemId: string }> {
    if (!objeto(corpo)) return { ok: false, erro: 'O corpo é inválido.' }
    const e = campos(corpo, ['pendenciaId', 'itemId'], 'corpo'); if (e) return { ok: false, erro: e }
    if (typeof corpo.pendenciaId !== 'string' || !UUID.test(corpo.pendenciaId) || typeof corpo.itemId !== 'string' || !UUID.test(corpo.itemId)) {
        return { ok: false, erro: 'A pendência e o item são obrigatórios.' }
    }
    return { ok: true, valor: { pendenciaId: corpo.pendenciaId, itemId: corpo.itemId } }
}
