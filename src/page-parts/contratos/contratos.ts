/**
 * Contrato de venda gerado a partir do modelo de referência da empresa (decisão do PO, 04/12/2026).
 *
 * O modelo é texto com variáveis `{{NOME}}` e blocos condicionais `{{#COND}}…{{/COND}}`. Só três coisas variam de um
 * contrato para outro: as credenciais do comprador, os produtos do pedido e as condições de pagamento da negociação. As
 * cláusulas ficam no modelo e só a empresa as muda (nova versão). Faltou dado → recusa nomeada, nunca um default
 * (`faltou-dado-recusa-nomeada`, `ausente-vs-falso`).
 */

// ── Números e datas por extenso ─────────────────────────────────────────────────────────────

const UNIDADES = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze',
    'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

function ate999(n: number): string {
    if (n === 100) return 'cem'
    const partes: string[] = []
    const c = Math.floor(n / 100)
    const r = n % 100
    if (c) partes.push(CENTENAS[c])
    if (r) partes.push(r < 20 ? UNIDADES[r] : DEZENAS[Math.floor(r / 10)] + (r % 10 ? ' e ' + UNIDADES[r % 10] : ''))
    return partes.join(' e ')
}

/** Inteiro não negativo por extenso ("mil duzentos e trinta e quatro"). */
export function inteiroPorExtenso(n: number): string {
    if (!Number.isInteger(n) || n < 0) throw new Error(`inteiroPorExtenso: ${n} não é inteiro não negativo`)
    if (n === 0) return 'zero'
    const escalas: Array<[string, string]> = [['', ''], ['mil', 'mil'], ['milhão', 'milhões'], ['bilhão', 'bilhões']]
    const grupos: Array<{ v: number; texto: string }> = []
    let resto = n
    for (let i = 0; resto > 0; i++) {
        const v = resto % 1000
        resto = Math.floor(resto / 1000)
        if (!v) continue
        const [sing, plur] = escalas[i]
        let texto: string
        if (i === 0) texto = ate999(v)
        else if (i === 1) texto = v === 1 ? 'mil' : `${ate999(v)} mil`
        else texto = `${ate999(v)} ${v === 1 ? sing : plur}`
        grupos.unshift({ v, texto })
    }
    // "mil e quinhentos", "um milhão e duzentos mil", mas "mil duzentos e trinta": o "e" só antes do último grupo, quando ele é < 100 ou centena redonda.
    return grupos.map((g, i) => {
        if (i === 0) return g.texto
        const ultimo = i === grupos.length - 1
        return (ultimo &&(g.v < 100 || g.v % 100 === 0) ? ' e ' : ' ') + g.texto
    }).join('')
}

/** Valor em reais por extenso ("sessenta mil reais", "um milhão de reais", "mil reais e cinquenta centavos"). */
export function reaisPorExtenso(valor: number): string {
    const centavosTotais = Math.round(valor * 100)
    if (centavosTotais < 0) throw new Error('reaisPorExtenso: valor negativo')
    const reais = Math.floor(centavosTotais / 100)
    const centavos = centavosTotais % 100
    const partes: string[] = []
    if (reais) {
        const ext = inteiroPorExtenso(reais)
        const redondoEmMilhao = reais % 1_000_000 === 0
        partes.push(`${ext}${redondoEmMilhao ? ' de' : ''} ${reais === 1 ? 'real' : 'reais'}`)
    }
    if (centavos) partes.push(`${inteiroPorExtenso(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`)
    return partes.length ? partes.join(' e ') : 'zero real'
}

/** 1.234,56 — formato brasileiro, duas casas. */
export function moedaBr(valor: number): string {
    return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "2026-12-01" → "01/12/2026". */
export function dataBr(iso: string): string {
    const [a, m, d] = iso.slice(0, 10).split('-')
    return `${d}/${m}/${a}`
}

/** "2026-12-01" → "01 de dezembro de 2026". */
export function dataPorExtenso(iso: string): string {
    const [a, m, d] = iso.slice(0, 10).split('-')
    return `${d} de ${MESES[Number(m) - 1]} de ${a}`
}

// ── Modelo: variáveis e preenchimento ───────────────────────────────────────────────────────

const RE_VARIAVEL = /\{\{\s*([A-Z0-9_]+)\s*\}\}/g
const RE_BLOCO = /\{\{#([A-Z0-9_]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g

/** Variáveis que o sistema sabe preencher, com o nome que vai na recusa. */
export const VARIAVEIS_CONHECIDAS: Record<string, string> = {
    EMPRESA_RAZAO_SOCIAL: 'razão social da empresa',
    EMPRESA_CNPJ: 'CNPJ da empresa',
    EMPRESA_ENDERECO: 'endereço da empresa',
    EMPRESA_EMAIL: 'e-mail da empresa',
    COMPRADORES: 'qualificação do(s) comprador(es)',
    TITULAR_NOME: 'nome do(s) titular(es)',
    OBRA_ENDERECO: 'endereço da obra',
    PROPOSTA_NUMERO: 'número da proposta/pedido',
    PROPOSTA_DATA_ENVIO: 'data de envio da proposta',
    RESPONSAVEL_COMERCIAL: 'vendedor responsável',
    LISTA_DE_PRODUTOS: 'produtos do pedido',
    VALOR_TOTAL: 'valor total',
    VALOR_TOTAL_EXTENSO: 'valor total por extenso',
    CLAUSULA_PAGAMENTO: 'condições de pagamento',
    CIDADE: 'cidade da empresa',
    DATA_EXTENSO: 'data do contrato',
}

/** Condições que o sistema decide sozinho a partir do pagamento e da configuração. */
export const CONDICOES_CONHECIDAS: Record<string, string> = {
    SINAL: 'há sinal',
    PAGAMENTO_NA_ENTREGA: 'pagamento atrelado à entrega ou à instalação',
    TESTEMUNHAS: 'contrato com testemunhas',
}

/** As variáveis sem as quais o modelo não serve: sem elas o contrato não diz quem compra, o quê e como paga. */
export const VARIAVEIS_OBRIGATORIAS_NO_MODELO = ['COMPRADORES', 'LISTA_DE_PRODUTOS', 'VALOR_TOTAL', 'CLAUSULA_PAGAMENTO'] as const

export type LeituraDoModelo = { variaveis: string[]; desconhecidas: string[]; condicoes: string[]; faltamNoModelo: string[] }

export function lerModelo(texto: string): LeituraDoModelo {
    const variaveis = [...new Set([...texto.matchAll(RE_VARIAVEL)].map((m) => m[1]))]
    const condicoes = [...new Set([...texto.matchAll(/\{\{#([A-Z0-9_]+)\}\}/g)].map((m) => m[1]))]
    return {
        variaveis,
        desconhecidas: variaveis.filter((v) => !(v in VARIAVEIS_CONHECIDAS)),
        condicoes,
        faltamNoModelo: VARIAVEIS_OBRIGATORIAS_NO_MODELO.filter((v) => !variaveis.includes(v)),
    }
}

export type ResultadoDoPreenchimento = { texto: string; faltando: string[] }

/** Preenche o modelo. Campo vazio não vira texto: fica o marcador e entra em `faltando`, com o nome legível. */
export function preencherModelo(modelo: string, valores: Record<string, string | undefined>, condicoes: Record<string, boolean>): ResultadoDoPreenchimento {
    let texto = modelo
    // Blocos aninhados se resolvem de dentro para fora; o laço tem teto para nunca girar à toa.
    for (let i = 0; i < 10 && RE_BLOCO.test(texto); i++) {
        RE_BLOCO.lastIndex = 0
        texto = texto.replace(RE_BLOCO, (_, nome: string, dentro: string) => (condicoes[nome] ? dentro : ''))
    }
    RE_BLOCO.lastIndex = 0
    const faltando: string[] = []
    texto = texto.replace(RE_VARIAVEL, (marcador, nome: string) => {
        const v = valores[nome]
        if (v !== undefined && v.trim() !== '') return v
        const rotulo = VARIAVEIS_CONHECIDAS[nome] ?? nome
        if (!faltando.includes(rotulo)) faltando.push(rotulo)
        return marcador
    })
    // Linhas que ficaram vazias depois de um bloco condicional fora não deixam buraco duplo.
    texto = texto.replace(/\n{3,}/g, '\n\n')
    return { texto, faltando }
}

// ── Comprador, produtos e pagamento ─────────────────────────────────────────────────────────

export type Titular = { nome: string; documento: string; email?: string; whatsapp?: string }

/** "CPF" para 11 dígitos, "CNPJ" para 14; outro tamanho é documento inválido. */
export function tipoDoDocumento(documento: string): 'CPF' | 'CNPJ' | null {
    const d = documento.replace(/\D/g, '')
    return d.length === 11 ? 'CPF' : d.length === 14 ? 'CNPJ' : null
}

export function faltasDoTitular(t: Titular, i: number, total: number): string[] {
    const quem = total > 1 ? `do titular ${i + 1}${t.nome ? ` (${t.nome})` : ''}` : `do titular${t.nome ? ` ${t.nome}` : ''}`
    const f: string[] = []
    if (!t.nome.trim()) f.push(`nome ${quem}`)
    if (!t.documento.trim()) f.push(`CPF/CNPJ ${quem}`)
    else if (!tipoDoDocumento(t.documento)) f.push(`CPF/CNPJ ${quem} com número de dígitos errado`)
    if (!t.email?.trim()) f.push(`e-mail ${quem}`)
    return f
}

/** "FULANO, inscrito no CPF sob nº …, e-mail …; e BELTRANA, inscrita…". Só monta com todos completos. */
export function qualificacaoDosCompradores(titulares: Titular[]): string {
    return titulares.map((t) => `${t.nome.trim().toUpperCase()}, inscrito(a) no ${tipoDoDocumento(t.documento)} sob nº ${t.documento.trim()}, e-mail ${t.email?.trim()}`).join('; e ')
}

export type ItemDoContrato = { quantidade: number; descricao: string }

/** "17 (dezessete) esquadrias em PVC Branco, conforme proposta nº 39-PVC" — uma linha por grupo. */
export function listaDeProdutos(itens: ItemDoContrato[], proposta: string): string {
    return itens.map((it) => `${it.quantidade} (${inteiroPorExtenso(it.quantidade)}) ${it.descricao.trim()}, conforme proposta nº ${proposta}.`).join('\n')
}

export type Parcela = {
    valor: number
    /** Data ISO do vencimento; ou um evento ("na data da instalação dos produtos"). Um dos dois é obrigatório. */
    vencimento?: string
    evento?: string
    forma?: string
    sinal?: boolean
}

const RE_EVENTO_DE_ENTREGA = /entrega|instala/i

export type ClausulaDePagamento = { texto: string; faltando: string[]; temSinal: boolean; pagamentoNaEntrega: boolean }

function quando(p: Parcela): string {
    return p.vencimento ? `em ${dataBr(p.vencimento)}` : (p.evento ?? '').trim()
}
function mediante(p: Parcela): string {
    return p.forma?.trim() ? `, mediante ${p.forma.trim()}` : ''
}
function valorComExtenso(v: number): string {
    return `R$ ${moedaBr(v)} (${reaisPorExtenso(v)})`
}

/**
 * Monta o trecho de 2.1 a partir das parcelas da negociação — as mesmas que vão para o fluxo de caixa e para a nota.
 * A soma tem de fechar com o total no centavo; parcela sem data e sem evento é recusa.
 */
export function clausulaDePagamento(parcelas: Parcela[], valorTotal: number): ClausulaDePagamento {
    const faltando: string[] = []
    if (!parcelas.length) faltando.push('ao menos uma parcela de pagamento')
    const soma = parcelas.reduce((s, p) => s + Math.round(p.valor * 100), 0)
    if (parcelas.length && soma !== Math.round(valorTotal * 100)) {
        faltando.push(`soma das parcelas (R$ ${moedaBr(soma / 100)}) igual ao valor total (R$ ${moedaBr(valorTotal)})`)
    }
    parcelas.forEach((p, i) => {
        if (!(p.valor > 0)) faltando.push(`valor da parcela ${i + 1}`)
        if (!p.vencimento && !p.evento?.trim()) faltando.push(`data ou evento da parcela ${i + 1}`)
    })
    const sinais = parcelas.filter((p) => p.sinal)
    if (sinais.length > 1) faltando.push('um único sinal (há mais de uma parcela marcada como sinal)')
    const temSinal = sinais.length === 1
    const pagamentoNaEntrega = parcelas.some((p) => !p.vencimento && RE_EVENTO_DE_ENTREGA.test(p.evento ?? ''))
    if (faltando.length) return { texto: '', faltando, temSinal, pagamentoNaEntrega }

    if (parcelas.length === 1) {
        const p = parcelas[0]
        return { texto: `que será pago ${quando(p)}${mediante(p)}.`, faltando, temSinal, pagamentoNaEntrega }
    }
    const ordenadas = [...sinais, ...parcelas.filter((p) => !p.sinal)]
    const demais = ordenadas.filter((p) => !p.sinal)
    const linhas = ordenadas.map((p, i) => {
        const n = `2.1.${i + 1}.`
        if (p.sinal) return `${n} O valor de ${valorComExtenso(p.valor)}, a título de sinal e princípio de pagamento, será pago ${quando(p)}, em moeda corrente nacional${mediante(p)}.`
        if (temSinal && demais.length === 1) return `${n} O saldo restante no valor de ${valorComExtenso(p.valor)} será pago ${quando(p)}${mediante(p)}.`
        const k = demais.indexOf(p) + 1
        return `${n} A ${k}ª parcela, no valor de ${valorComExtenso(p.valor)}, será paga ${quando(p)}${mediante(p)}.`
    })
    return { texto: `que será pago pelo Comprador ao Vendedor da seguinte forma:\n${linhas.join('\n')}`, faltando, temSinal, pagamentoNaEntrega }
}

// ── O contrato inteiro ──────────────────────────────────────────────────────────────────────

export type EmpresaDoContrato = { razaoSocial: string; cnpj: string; endereco: string; email?: string; cidade: string }

export type DadosDoContrato = {
    empresa: EmpresaDoContrato
    titulares: Titular[]
    obraEndereco: string
    proposta: string
    propostaDataEnvio?: string
    vendedor: string
    itens: ItemDoContrato[]
    valorTotal: number
    parcelas: Parcela[]
    data: string
    testemunhas?: boolean
}

export type ContratoGerado = { texto: string; faltando: string[] }

/** Junta tudo: recusas do titular, dos itens e do pagamento primeiro, depois as do modelo. */
export function gerarContrato(modelo: string, d: DadosDoContrato): ContratoGerado {
    const faltando: string[] = []
    if (!d.titulares.length) faltando.push('ao menos um titular')
    d.titulares.forEach((t, i) => faltando.push(...faltasDoTitular(t, i, d.titulares.length)))
    const itensValidos = d.itens.filter((it) => it.quantidade > 0 && it.descricao.trim())
    if (!itensValidos.length) faltando.push('produtos do pedido')
    if (!(d.valorTotal > 0)) faltando.push('valor total')
    const pg = clausulaDePagamento(d.parcelas, d.valorTotal)
    faltando.push(...pg.faltando)

    const titularesOk = d.titulares.length > 0 && d.titulares.every((t, i) => !faltasDoTitular(t, i, d.titulares.length).length)
    const valores: Record<string, string | undefined> = {
        EMPRESA_RAZAO_SOCIAL: d.empresa.razaoSocial,
        EMPRESA_CNPJ: d.empresa.cnpj,
        EMPRESA_ENDERECO: d.empresa.endereco,
        EMPRESA_EMAIL: d.empresa.email,
        COMPRADORES: titularesOk ? qualificacaoDosCompradores(d.titulares) : undefined,
        TITULAR_NOME: titularesOk ? d.titulares.map((t) => t.nome.trim().toUpperCase()).join(' e ') : undefined,
        OBRA_ENDERECO: d.obraEndereco,
        PROPOSTA_NUMERO: d.proposta,
        PROPOSTA_DATA_ENVIO: d.propostaDataEnvio ? dataBr(d.propostaDataEnvio) : undefined,
        RESPONSAVEL_COMERCIAL: d.vendedor,
        LISTA_DE_PRODUTOS: itensValidos.length && d.proposta.trim() ? listaDeProdutos(itensValidos, d.proposta.trim()) : undefined,
        VALOR_TOTAL: d.valorTotal > 0 ? moedaBr(d.valorTotal) : undefined,
        VALOR_TOTAL_EXTENSO: d.valorTotal > 0 ? reaisPorExtenso(d.valorTotal) : undefined,
        CLAUSULA_PAGAMENTO: pg.texto || undefined,
        CIDADE: d.empresa.cidade,
        DATA_EXTENSO: d.data ? dataPorExtenso(d.data) : undefined,
    }
    const r = preencherModelo(modelo, valores, { SINAL: pg.temSinal, PAGAMENTO_NA_ENTREGA: pg.pagamentoNaEntrega, TESTEMUNHAS: !!d.testemunhas })
    // A recusa do titular/pagamento já nomeia a causa; não repete o rótulo genérico da variável que ficou vazia por ela.
    const genericos = new Set([VARIAVEIS_CONHECIDAS.COMPRADORES, VARIAVEIS_CONHECIDAS.TITULAR_NOME, VARIAVEIS_CONHECIDAS.CLAUSULA_PAGAMENTO,
        VARIAVEIS_CONHECIDAS.LISTA_DE_PRODUTOS, VARIAVEIS_CONHECIDAS.VALOR_TOTAL, VARIAVEIS_CONHECIDAS.VALOR_TOTAL_EXTENSO])
    for (const f of r.faltando) if (!(genericos.has(f) && faltando.length) && !faltando.includes(f)) faltando.push(f)
    return { texto: r.texto, faltando }
}
