/**
 * A NF-e LIDA DO XML (dono do produto, 28/12/2026: "Extrai emitente (CNPJ, nome, UF), número, série, chave de 44 dígitos, data e, por item: cProd,
 * xProd, NCM, CEST, CFOP, uCom, qCom, vUnCom, vProd, vFrete, vSeg, vDesc, vOutro e os tributos"). Puro.
 *
 * Só `nfeProc` (a nota autorizada, com o protocolo) ou `NFe`, e só o MODELO 55. Qualquer outra coisa é recusa com o motivo: NFC-e (65), CT-e,
 * evento de cancelamento, XML de outro assunto.
 *
 * Os valores são lidos como estão na nota (ponto decimal, até 10 casas). Campo ausente é NULO, não zero (`ausente-vs-falso.md`): o cálculo do
 * crédito decide o que a ausência significa, e recusa nomeando quando ela impede a conta (`faltou-dado-recusa-nomeada.md`).
 *
 * O PAGAMENTO (dono do produto, 28/12/2026: "as condições de pagamento estão atreladas a cada XML [...] os vencimentos são muito importantes para
 * nutrir o fluxo de caixa"): o grupo `pag/detPag` (indPag, tPag, vPag; no leiaute 3.10, `pag` repetido sem `detPag`) e o grupo `cobr` (a fatura
 * `fat` e cada duplicata `dup`, com o vencimento). Grupo AUSENTE é nulo, nunca lista vazia nem zero: "a nota não traz duplicatas" é diferente de
 * "a nota traz zero duplicatas", e a tela pede a condição ao usuário só no primeiro caso.
 *
 * A ASSINATURA (XML-DSig do emitente) NÃO é verificada: verificá-la exige a canonicalização C14N e a cadeia ICP-Brasil, e o sistema não tem uma
 * biblioteca confiável para isso hoje. A leitura diz se a nota TRAZ a assinatura e a pré-visualização avisa "assinatura não verificada". O
 * cancelamento posterior na SEFAZ também não é consultado (sem certificado).
 */
import { filho, filhos, lerXml, textoEm, XmlRecusado, type ElementoXml } from './xml-seguro'

export type TributosDoItem = {
    /** O CST do ICMS (regime normal) ou o CSOSN (emitente do Simples): só um dos dois. */
    icmsCst: string | null
    icmsCsosn: string | null
    icmsBase: number | null
    icmsAliquota: number | null
    icmsValor: number | null
    /** O crédito do ICMS do emitente do Simples (CSOSN 101, 201, 900: `vCredICMSSN`). */
    icmsCreditoSimples: number | null
    icmsStBase: number | null
    icmsStValor: number | null
    fcpStValor: number | null
    ipiCst: string | null
    ipiValor: number | null
    pisCst: string | null
    pisValor: number | null
    cofinsCst: string | null
    cofinsValor: number | null
    /** IBS e CBS destacados: o crédito se apropria na LIQUIDAÇÃO de cada parcela (o livro de créditos); não entram no custo do lote. */
    ibsValor: number | null
    cbsValor: number | null
    /** O Imposto Seletivo (`IS/vIS`): não gera crédito; é sempre custo do lote (dono do produto, 28/12/2026). */
    isValor: number | null
}

export type ItemDaNfe = {
    numero: number
    codigo: string
    ean: string | null
    descricao: string
    ncm: string | null
    cest: string | null
    cfop: string | null
    unidade: string
    quantidade: number
    valorUnitario: number | null
    valorProduto: number
    frete: number | null
    seguro: number | null
    desconto: number | null
    outras: number | null
    tributos: TributosDoItem
}

/** Uma forma de pagamento da nota (`detPag`). `indPag`: 0 à vista, 1 a prazo; nulo = não informado. */
export type FormaDePagamentoDaNota = { indicador: '0' | '1' | null; codigo: string; valor: number | null }
/** A fatura (`cobr/fat`): número, valor original, desconto e valor líquido. Cada campo é opcional no leiaute. */
export type FaturaDaNota = { numero: string | null; valorOriginal: number | null; desconto: number | null; valorLiquido: number | null }
/** Uma duplicata (`cobr/dup`): o vencimento e o valor são obrigatórios no leiaute; o número é opcional. */
export type DuplicataDaNota = { numero: string | null; vencimento: string; valor: number }
export type PagamentoDaNota = {
    /** Nulo = a nota não traz o grupo `pag`. */
    formas: FormaDePagamentoDaNota[] | null
    /** Nulo = a nota não traz `cobr/fat`. */
    fatura: FaturaDaNota | null
    /** Nulo = a nota não traz nenhuma `cobr/dup`. */
    duplicatas: DuplicataDaNota[] | null
}

/**
 * Os TOTAIS DESTACADOS da nota (`total/ICMSTot`, dono do produto, 29/12/2026): o valor dos produtos (vProd) e o ICMS, o PIS, a COFINS e o IPI
 * destacados, como a nota os traz. Gravados no aceite para o "Resumo da parcela" (os contidos e o IPI por fora, rateados à parcela). Campo
 * ausente é nulo, nunca zero (`ausente-vs-falso.md`); nada é recalculado a partir dos itens.
 */
export type TotaisDaNota = { produtos: number | null; icms: number | null; pis: number | null; cofins: number | null; ipi: number | null }

export type NotaFiscalLida = {
    chave: string
    modelo: '55'
    numero: string
    serie: string
    emitidaEm: string
    emitente: { cnpj: string; nome: string; uf: string | null }
    destinatario: { cnpj: string | null }
    valorTotal: number | null
    /** Nulo = a nota não veio de um XML (a entrada manual): não há totais destacados lidos. */
    totais: TotaisDaNota | null
    assinada: boolean
    autorizada: boolean
    itens: ItemDaNfe[]
    pagamento: PagamentoDaNota
}

export type LeituraDaNfe = { ok: true; nota: NotaFiscalLida } | { ok: false; motivo: string }

const NUMERO = /^-?\d{1,15}(\.\d{1,10})?$/

/** O dígito verificador da chave de acesso (módulo 11, pesos 2 a 9 da direita para a esquerda). */
export function digitoDaChave(chave43: string): number {
    let soma = 0
    let peso = 2
    for (let i = chave43.length - 1; i >= 0; i--) {
        soma += Number(chave43[i]) * peso
        peso = peso === 9 ? 2 : peso + 1
    }
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
}

class CampoInvalido extends Error {}

function numeroDe(el: ElementoXml | null, caminho: string, onde: string): number | null {
    const t = textoEm(el, caminho)
    if (t === null) return null
    if (!NUMERO.test(t)) throw new CampoInvalido(`${onde}: ${caminho} não é número ("${t.slice(0, 20)}")`)
    return Number(t)
}

/** O grupo do imposto que vem dentro de um envelope (`ICMS` → `ICMS00`, `ICMSSN102`…; `PIS` → `PISAliq`…): o único filho. */
const grupo = (imposto: ElementoXml | null, envelope: string): ElementoXml | null => filho(imposto, envelope)?.filhos[0] ?? null

function lerItem(det: ElementoXml): ItemDaNfe {
    const numero = Number(det.atributos.nItem)
    const onde = `item ${Number.isInteger(numero) ? numero : '?'}`
    if (!Number.isInteger(numero) || numero < 1) throw new CampoInvalido(`${onde}: sem o número do item (nItem)`)
    const prod = filho(det, 'prod')
    const imposto = filho(det, 'imposto')
    if (!prod) throw new CampoInvalido(`${onde}: sem o grupo prod`)
    const codigo = textoEm(prod, 'cProd')
    const descricao = textoEm(prod, 'xProd')
    const unidade = textoEm(prod, 'uCom')
    const quantidade = numeroDe(prod, 'qCom', onde)
    const valorProduto = numeroDe(prod, 'vProd', onde)
    const faltam = [!codigo && 'cProd', !descricao && 'xProd', !unidade && 'uCom', quantidade === null && 'qCom', valorProduto === null && 'vProd'].filter(Boolean)
    if (faltam.length) throw new CampoInvalido(`${onde}: falta ${faltam.join(', ')}`)
    if (!((quantidade as number) > 0)) throw new CampoInvalido(`${onde}: a quantidade (qCom) não é positiva`)
    const icms = grupo(imposto, 'ICMS')
    const ipi = filho(imposto, 'IPI')
    const ipiGrupo = filho(ipi, 'IPITrib') ?? filho(ipi, 'IPINT')
    const pis = grupo(imposto, 'PIS')
    const cofins = grupo(imposto, 'COFINS')
    const ibscbs = filho(filho(imposto, 'IBSCBS'), 'gIBSCBS')
    // o vCBS: no grupo gCBS (leiaute da NT 2025.002, como o assistente o conhece: conferir com a versão vigente) ou direto no gIBSCBS
    const vCbs = numeroDe(filho(ibscbs, 'gCBS'), 'vCBS', onde) ?? numeroDe(ibscbs, 'vCBS', onde)
    const ean = textoEm(prod, 'cEAN')
    return {
        numero,
        codigo: codigo as string,
        ean: ean && ean !== 'SEM GTIN' ? ean : null,
        descricao: descricao as string,
        ncm: textoEm(prod, 'NCM'),
        cest: textoEm(prod, 'CEST'),
        cfop: textoEm(prod, 'CFOP'),
        unidade: unidade as string,
        quantidade: quantidade as number,
        valorUnitario: numeroDe(prod, 'vUnCom', onde),
        valorProduto: valorProduto as number,
        frete: numeroDe(prod, 'vFrete', onde),
        seguro: numeroDe(prod, 'vSeg', onde),
        desconto: numeroDe(prod, 'vDesc', onde),
        outras: numeroDe(prod, 'vOutro', onde),
        tributos: {
            icmsCst: textoEm(icms, 'CST'),
            icmsCsosn: textoEm(icms, 'CSOSN'),
            icmsBase: numeroDe(icms, 'vBC', onde),
            icmsAliquota: numeroDe(icms, 'pICMS', onde),
            icmsValor: numeroDe(icms, 'vICMS', onde),
            icmsCreditoSimples: numeroDe(icms, 'vCredICMSSN', onde),
            icmsStBase: numeroDe(icms, 'vBCST', onde),
            icmsStValor: numeroDe(icms, 'vICMSST', onde),
            fcpStValor: numeroDe(icms, 'vFCPST', onde),
            ipiCst: textoEm(ipiGrupo, 'CST'),
            ipiValor: numeroDe(ipiGrupo, 'vIPI', onde),
            pisCst: textoEm(pis, 'CST'),
            pisValor: numeroDe(pis, 'vPIS', onde),
            cofinsCst: textoEm(cofins, 'CST'),
            cofinsValor: numeroDe(cofins, 'vCOFINS', onde),
            ibsValor: numeroDe(ibscbs, 'vIBS', onde),
            cbsValor: vCbs,
            isValor: numeroDe(filho(imposto, 'IS'), 'vIS', onde),
        },
    }
}

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/
const dataValida = (t: string) => DATA_ISO.test(t) && new Date(`${t}T00:00:00Z`).toISOString().slice(0, 10) === t

/** O pagamento da nota: `pag` e `cobr`. Valor que não é número, ou vencimento que não é data, recusa nomeando o campo. */
function lerPagamento(inf: ElementoXml): PagamentoDaNota {
    const pags = filhos(inf, 'pag')
    // leiaute 4.00: um `pag` com vários `detPag`; leiaute 3.10: `pag` repetido, cada um com tPag e vPag direto
    const grupos = pags.flatMap((p) => (filhos(p, 'detPag').length ? filhos(p, 'detPag') : filho(p, 'tPag') ? [p] : []))
    const formas = grupos.length
        ? grupos.map((g, i): FormaDePagamentoDaNota => {
            const onde = `pagamento ${i + 1}`
            const codigo = textoEm(g, 'tPag')
            if (!codigo || !/^\d{2}$/.test(codigo)) throw new CampoInvalido(`${onde}: o meio de pagamento (tPag) não tem 2 dígitos`)
            const ind = textoEm(g, 'indPag')
            if (ind !== null && ind !== '0' && ind !== '1') throw new CampoInvalido(`${onde}: indPag "${ind.slice(0, 5)}" não é 0 nem 1`)
            return { indicador: ind as '0' | '1' | null, codigo, valor: numeroDe(g, 'vPag', onde) }
        })
        : null
    const cobr = filho(inf, 'cobr')
    const fat = filho(cobr, 'fat')
    const fatura = fat
        ? { numero: textoEm(fat, 'nFat'), valorOriginal: numeroDe(fat, 'vOrig', 'fatura'), desconto: numeroDe(fat, 'vDesc', 'fatura'), valorLiquido: numeroDe(fat, 'vLiq', 'fatura') }
        : null
    const dups = filhos(cobr, 'dup')
    const duplicatas = dups.length
        ? dups.map((d, i): DuplicataDaNota => {
            const onde = `duplicata ${i + 1}`
            const vencimento = textoEm(d, 'dVenc')
            const valor = numeroDe(d, 'vDup', onde)
            if (!vencimento || !dataValida(vencimento)) throw new CampoInvalido(`${onde}: o vencimento (dVenc) não é uma data${vencimento ? ` ("${vencimento.slice(0, 12)}")` : ''}`)
            if (valor === null) throw new CampoInvalido(`${onde}: falta o valor (vDup)`)
            return { numero: textoEm(d, 'nDup'), vencimento, valor }
        })
        : null
    return { formas, fatura, duplicatas }
}

/** Lê uma NF-e modelo 55 de um texto XML. Nunca lança: o que não é nota vira `{ ok: false, motivo }`. */
export function lerNfe(xml: string): LeituraDaNfe {
    let raiz: ElementoXml
    try { raiz = lerXml(xml) } catch (e) {
        if (e instanceof XmlRecusado) return { ok: false, motivo: `XML recusado: ${e.message}` }
        return { ok: false, motivo: 'XML ilegível' }
    }
    const nfe = raiz.nome === 'nfeProc' ? filho(raiz, 'NFe') : raiz.nome === 'NFe' ? raiz : null
    if (!nfe) return { ok: false, motivo: `não é uma NF-e: o elemento raiz é <${raiz.nome}> (esperado nfeProc ou NFe)` }
    const inf = filho(nfe, 'infNFe')
    if (!inf) return { ok: false, motivo: 'não é uma NF-e: falta o grupo infNFe' }
    try {
        const modelo = textoEm(inf, 'ide/mod')
        if (modelo !== '55') return { ok: false, motivo: `modelo ${modelo ?? 'não informado'}: só a NF-e modelo 55 entra no estoque` }
        const id = inf.atributos.Id ?? ''
        const chave = id.replace(/^NFe/, '')
        if (!/^\d{44}$/.test(chave)) return { ok: false, motivo: `a chave de acesso não tem 44 dígitos (Id="${id.slice(0, 50)}")` }
        if (digitoDaChave(chave.slice(0, 43)) !== Number(chave[43])) return { ok: false, motivo: `a chave ${chave} tem o dígito verificador errado` }
        const protocolo = textoEm(filho(filho(raiz, 'protNFe'), 'infProt'), 'chNFe')
        if (protocolo !== null && protocolo !== chave) return { ok: false, motivo: `a chave do protocolo (${protocolo}) não é a da nota (${chave})` }
        const cStat = textoEm(filho(filho(raiz, 'protNFe'), 'infProt'), 'cStat')
        const emit = filho(inf, 'emit')
        const cnpj = textoEm(emit, 'CNPJ')
        if (!cnpj || !/^\d{14}$/.test(cnpj)) return { ok: false, motivo: 'o emitente não tem CNPJ de 14 dígitos (CPF ou ausente): o fornecedor do estoque é identificado pelo CNPJ' }
        const nome = textoEm(emit, 'xNome')
        if (!nome) return { ok: false, motivo: 'o emitente não tem a razão social (xNome)' }
        const numero = textoEm(inf, 'ide/nNF')
        const serie = textoEm(inf, 'ide/serie')
        const dh = textoEm(inf, 'ide/dhEmi') ?? textoEm(inf, 'ide/dEmi')
        if (!numero || !serie || !dh) return { ok: false, motivo: `falta ${[!numero && 'nNF', !serie && 'serie', !dh && 'dhEmi'].filter(Boolean).join(', ')} na identificação da nota` }
        const data = /^(\d{4}-\d{2}-\d{2})/.exec(dh)?.[1]
        if (!data || Number.isNaN(Date.parse(`${data}T00:00:00Z`))) return { ok: false, motivo: `a data de emissão "${dh}" não é uma data` }
        const dets = filhos(inf, 'det')
        if (!dets.length) return { ok: false, motivo: 'a nota não tem itens (det)' }
        const itens = dets.map(lerItem)
        if (new Set(itens.map((i) => i.numero)).size !== itens.length) return { ok: false, motivo: 'a nota repete o número de item (nItem)' }
        return {
            ok: true,
            nota: {
                chave, modelo: '55', numero, serie, emitidaEm: data,
                emitente: { cnpj, nome, uf: textoEm(emit, 'enderEmit/UF') },
                destinatario: { cnpj: textoEm(filho(inf, 'dest'), 'CNPJ') },
                valorTotal: numeroDe(inf, 'total/ICMSTot/vNF', 'total'),
                totais: {
                    produtos: numeroDe(inf, 'total/ICMSTot/vProd', 'total'), icms: numeroDe(inf, 'total/ICMSTot/vICMS', 'total'),
                    pis: numeroDe(inf, 'total/ICMSTot/vPIS', 'total'), cofins: numeroDe(inf, 'total/ICMSTot/vCOFINS', 'total'), ipi: numeroDe(inf, 'total/ICMSTot/vIPI', 'total'),
                },
                assinada: !!filho(nfe, 'Signature'),
                autorizada: cStat === '100' || cStat === '150',
                itens,
                pagamento: lerPagamento(inf),
            },
        }
    } catch (e) {
        if (e instanceof CampoInvalido) return { ok: false, motivo: e.message }
        throw e
    }
}
