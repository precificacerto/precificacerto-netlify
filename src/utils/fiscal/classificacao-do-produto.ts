/**
 * A CLASSIFICAÇÃO FISCAL DO PRODUTO PARA A NOTA, COM HERANÇA DA CATEGORIA (dono do produto, 29/12/2026: "a partir do NCM dos produtos, o CFOP,
 * enfim, tudo pronto"). A categoria é a SEÇÃO do produto (`product_sections`, o "Seção" da ficha do produto: janela, porta, portão…, nomes que a
 * própria empresa cria). Ela guarda a classificação comum; o produto herda o que não tem e sobrescreve o que tem.
 *
 * As regras:
 *  - AS COLUNAS SÃO AS MESMAS nas duas tabelas (`CAMPOS_FISCAIS`): um nome por campo, para que acrescentar um campo valha para a categoria e
 *    para o produto no mesmo lugar (`copia-divergente.md`).
 *  - HERANÇA EM TEMPO DE LEITURA (referência viva, `fato-vs-referencia.md`): o produto não ganha cópia do valor da categoria. Mudar a categoria
 *    muda os produtos que herdam; o produto com valor próprio não muda. O FATO é a nota: o rascunho congela a classificação efetiva quando é
 *    criado (e só relê por ação explícita).
 *  - DE ONDE VEIO: cada campo efetivo diz se é do produto, da categoria, ou se falta. Falta é falta: nada é preenchido por padrão
 *    (`ausente-vs-falso.md`). As categorias começam vazias; a empresa (ou o contador) preenche.
 *  - O CST e o cClassTrib do IBS/CBS do PRODUTO são os do bloco "Classificação fiscal" da ficha do produto, que deriva deles a redução do preço
 *    (`classificacao-fiscal.ts`). Por isso a tela fiscal não os grava no produto (só na categoria): gravá-los aqui mudaria a classificação sem
 *    a redução que o preço usou.
 *
 * Pura. A validação de forma é a mesma para a categoria e para o produto.
 */

/** As colunas da classificação fiscal, com o MESMO nome em `products` e em `product_sections`. */
export const CAMPOS_FISCAIS = [
    'ncm_code', 'cest', 'origem_mercadoria', 'unidade_fiscal', 'cst_icms', 'cst_ipi', 'ipi_enquadramento', 'cst_pis_cofins', 'cst_ibs_cbs_code', 'cclass_trib',
] as const
export type CampoFiscal = (typeof CAMPOS_FISCAIS)[number]
export type ValoresFiscais = Partial<Record<CampoFiscal, string | number | null>>

/** Os campos que a tela fiscal grava no PRODUTO (o par do IBS/CBS fica com a ficha do produto, que deriva dele a redução do preço). */
export const CAMPOS_FISCAIS_DO_PRODUTO_NA_TELA_FISCAL: readonly CampoFiscal[] = CAMPOS_FISCAIS.filter((c) => c !== 'cst_ibs_cbs_code' && c !== 'cclass_trib')

export const ROTULO_DO_CAMPO: Readonly<Record<CampoFiscal, string>> = {
    ncm_code: 'NCM', cest: 'CEST', origem_mercadoria: 'Origem da mercadoria', unidade_fiscal: 'Unidade tributável', cst_icms: 'CST / CSOSN do ICMS',
    cst_ipi: 'CST do IPI', ipi_enquadramento: 'Enquadramento do IPI (cEnq)', cst_pis_cofins: 'CST do PIS/COFINS', cst_ibs_cbs_code: 'CST do IBS/CBS', cclass_trib: 'cClassTrib',
}

/** Origem da mercadoria (MOC, tabela de origem, N11): 0 a 8. */
export const ORIGENS: ReadonlyArray<{ valor: number; rotulo: string }> = [
    { valor: 0, rotulo: '0 – Nacional, exceto as indicadas nos códigos 3, 4, 5 e 8' },
    { valor: 1, rotulo: '1 – Estrangeira, importação direta, exceto a indicada no código 6' },
    { valor: 2, rotulo: '2 – Estrangeira, adquirida no mercado interno, exceto a indicada no código 7' },
    { valor: 3, rotulo: '3 – Nacional, com conteúdo de importação superior a 40% e inferior ou igual a 70%' },
    { valor: 4, rotulo: '4 – Nacional, produzida conforme os processos produtivos básicos' },
    { valor: 5, rotulo: '5 – Nacional, com conteúdo de importação inferior ou igual a 40%' },
    { valor: 6, rotulo: '6 – Estrangeira, importação direta, sem similar nacional (lista CAMEX)' },
    { valor: 7, rotulo: '7 – Estrangeira, adquirida no mercado interno, sem similar nacional (lista CAMEX)' },
    { valor: 8, rotulo: '8 – Nacional, com conteúdo de importação superior a 70%' },
]

/** CST do ICMS (regime normal, CRT 2 e 3) e CSOSN (Simples, CRT 1 e 4): as listas do leiaute. */
export const CST_ICMS = ['00', '02', '10', '15', '20', '30', '40', '41', '50', '51', '53', '60', '61', '70', '90'] as const
export const CSOSN = ['101', '102', '103', '201', '202', '203', '300', '400', '500', '900'] as const
/** CST do IPI de SAÍDA (50 a 55 e 99). */
export const CST_IPI_SAIDA = ['50', '51', '52', '53', '54', '55', '99'] as const
/** CST do PIS/COFINS de saída (01 a 09, 49 e 99). */
export const CST_PIS_COFINS_SAIDA = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '49', '99'] as const

const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())
const digitos = (v: unknown) => texto(v).replace(/\D/g, '')

/** O valor normalizado de um campo, ou a recusa nomeada. Vazio é `null` (não informado), nunca zero. */
export function normalizarCampoFiscal(campo: CampoFiscal, bruto: unknown): { valor: string | number | null } | { erro: string } {
    const t = texto(bruto)
    if (!t) return { valor: null }
    const rot = ROTULO_DO_CAMPO[campo]
    switch (campo) {
        case 'ncm_code': {
            if (/[^0-9.\s]/.test(t)) return { erro: `${rot}: só números (e pontos), recebido "${t}"` }
            const d = digitos(t)
            return d.length === 8 ? { valor: d } : { erro: `${rot}: o NCM da nota tem 8 dígitos (recebido ${d.length}: "${t}")` }
        }
        case 'cest': { const d = digitos(t); return /^\d{7}$/.test(d) && !/[^0-9.\s]/.test(t) ? { valor: d } : { erro: `${rot}: o CEST tem 7 dígitos (recebido "${t}")` } }
        case 'origem_mercadoria': return /^[0-8]$/.test(t) ? { valor: Number(t) } : { erro: `${rot}: de 0 a 8 (recebido "${t}")` }
        case 'unidade_fiscal': return /^\S{1,6}$/.test(t) ? { valor: t.toUpperCase() } : { erro: `${rot}: de 1 a 6 caracteres, sem espaço (recebido "${t}")` }
        case 'cst_icms': return (CST_ICMS as readonly string[]).includes(t) || (CSOSN as readonly string[]).includes(t) ? { valor: t } : { erro: `${rot}: "${t}" não é CST (${CST_ICMS.join(', ')}) nem CSOSN (${CSOSN.join(', ')})` }
        case 'cst_ipi': return (CST_IPI_SAIDA as readonly string[]).includes(t) ? { valor: t } : { erro: `${rot}: "${t}" não é CST de saída do IPI (${CST_IPI_SAIDA.join(', ')})` }
        case 'ipi_enquadramento': return /^\d{3}$/.test(t) ? { valor: t } : { erro: `${rot}: o código de enquadramento tem 3 dígitos (recebido "${t}")` }
        case 'cst_pis_cofins': return (CST_PIS_COFINS_SAIDA as readonly string[]).includes(t) ? { valor: t } : { erro: `${rot}: "${t}" não é CST de saída do PIS/COFINS (${CST_PIS_COFINS_SAIDA.join(', ')})` }
        case 'cst_ibs_cbs_code': return /^\d{3}$/.test(t) ? { valor: t } : { erro: `${rot}: o CST do IBS/CBS tem 3 dígitos (recebido "${t}")` }
        case 'cclass_trib': return /^\d{6}$/.test(t) ? { valor: t } : { erro: `${rot}: o cClassTrib tem 6 dígitos (recebido "${t}")` }
    }
}

/**
 * Valida o corpo `{ campo: valor }` de uma gravação: só campos da lista permitida, cada um na forma do leiaute. O par do IBS/CBS vai junto
 * (os dois ou nenhum, como a CHECK de `products`).
 */
export function validarValoresFiscais(corpo: unknown, permitidos: readonly CampoFiscal[] = CAMPOS_FISCAIS): { valores: ValoresFiscais } | { erros: string[] } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { erros: ['o corpo é { campo: valor }'] }
    const erros: string[] = []
    const valores: ValoresFiscais = {}
    for (const [k, v] of Object.entries(corpo as Record<string, unknown>)) {
        if (!(permitidos as readonly string[]).includes(k)) { erros.push(`campo desconhecido ou não editável aqui: ${k}`); continue }
        const n = normalizarCampoFiscal(k as CampoFiscal, v)
        if ('erro' in n) erros.push(n.erro)
        else valores[k as CampoFiscal] = n.valor
    }
    if (('cst_ibs_cbs_code' in valores || 'cclass_trib' in valores) && (valores.cst_ibs_cbs_code == null) !== (valores.cclass_trib == null)) {
        erros.push('o CST do IBS/CBS e o cClassTrib andam juntos: informe os dois, ou nenhum')
    }
    return erros.length ? { erros } : { valores }
}

export type OrigemDoValor = 'PRODUTO' | 'CATEGORIA' | null
export type CampoEfetivo = { valor: string | number | null; origem: OrigemDoValor }
export type ClassificacaoEfetiva = Record<CampoFiscal, CampoEfetivo>

const presente = (v: unknown) => v !== null && v !== undefined && texto(v) !== ''

/** O valor do produto vence; sem ele, o da categoria; sem os dois, falta (origem nula). */
export function classificacaoEfetiva(produto: ValoresFiscais | null, categoria: ValoresFiscais | null): ClassificacaoEfetiva {
    const r = {} as ClassificacaoEfetiva
    for (const c of CAMPOS_FISCAIS) {
        const p = produto?.[c]
        const k = categoria?.[c]
        r[c] = presente(p) ? { valor: p as string | number, origem: 'PRODUTO' } : presente(k) ? { valor: k as string | number, origem: 'CATEGORIA' } : { valor: null, origem: null }
    }
    return r
}

/** O valor efetivo como texto (ou nulo), para a nota e para o SPED. */
export const valorEfetivo = (e: ClassificacaoEfetiva, c: CampoFiscal): string | null => (e[c].valor === null ? null : String(e[c].valor))

/**
 * O que falta no produto para a nota, pelo CRT do emitente e pela matriz já resolvida pelo chamador (`existeIpi`: a matriz regime × segmento
 * diz que o IPI existe para o produto). Os nomes são os mesmos das pendências do rascunho. O NCM mal formado é falta com o motivo.
 */
export function faltasFiscaisDoProduto(e: ClassificacaoEfetiva, opts: { crt: 1 | 2 | 3 | 4 | null; existeIpi: boolean; existeIbsCbsPorFora: boolean }): string[] {
    const f: string[] = []
    const ncm = valorEfetivo(e, 'ncm_code')
    if (!ncm) f.push('NCM')
    else if (!/^\d{8}$/.test(ncm.replace(/\D/g, '')) || ncm.replace(/\D/g, '').length !== 8) f.push(`NCM (${ncm} não tem 8 dígitos)`)
    if (e.origem_mercadoria.valor === null) f.push('origem da mercadoria')
    if (!valorEfetivo(e, 'unidade_fiscal')) f.push('unidade tributável')
    const icms = valorEfetivo(e, 'cst_icms')
    const simples = opts.crt === 1 || opts.crt === 4
    if (!icms) f.push(simples ? 'CSOSN do ICMS' : 'CST do ICMS')
    else if (simples && !(CSOSN as readonly string[]).includes(icms)) f.push(`CSOSN do ICMS (${icms} é CST do regime normal; o emitente é do Simples)`)
    else if (!simples && opts.crt !== null && !(CST_ICMS as readonly string[]).includes(icms)) f.push(`CST do ICMS (${icms} é CSOSN do Simples; o emitente é do regime normal)`)
    if (!valorEfetivo(e, 'cst_pis_cofins')) f.push('CST do PIS/COFINS')
    if (opts.existeIpi) {
        if (!valorEfetivo(e, 'cst_ipi')) f.push('CST do IPI')
        if (!valorEfetivo(e, 'ipi_enquadramento')) f.push('enquadramento do IPI')
    }
    if (opts.existeIbsCbsPorFora) {
        if (!valorEfetivo(e, 'cst_ibs_cbs_code')) f.push('CST do IBS/CBS')
        if (!valorEfetivo(e, 'cclass_trib')) f.push('cClassTrib')
    }
    return f
}
