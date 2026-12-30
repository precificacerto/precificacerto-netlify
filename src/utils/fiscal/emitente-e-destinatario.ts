/**
 * O QUE FALTA NO EMITENTE E NO DESTINATÁRIO PARA A NOTA — UMA REGRA SÓ, lida pelo rascunho da NF-e, pelo painel "Pronto para emitir" e pela
 * ficha do cliente (dono do produto, 29/12/2026: "se está faltando alguma coisa, faça e deixe pronto"). Antes, o rascunho escrevia estas
 * conferências por conta própria; o painel que contasse "empresas completas" por outra lista divergiria dele (`copia-divergente.md`).
 *
 * O emitente vem das mesmas colunas que o SPED lê no 0000/0005 (`lerEmitenteFiscal`, `src/lib/fiscal/cadastro-fiscal-servidor.ts`).
 *
 * O CRT (leiaute, C21): 1 Simples, 2 Simples com excesso de sublimite, 3 Regime Normal, 4 MEI. SIMPLES_NACIONAL → 1, MEI → 4, Lucro Real,
 * Presumido e RET → 3. O SIMPLES_HIBRIDO não determina (1 ou 2): é PERGUNTA EXPLÍCITA na Configuração fiscal (`crt_do_simples_hibrido`), sem
 * padrão — sem a resposta, é pendência.
 *
 * Pura.
 */
import { cnpjValido, cpfValido } from '@/utils/sped/documentos'
import { validarInscricaoEstadual } from '@/utils/fiscal/inscricao-estadual'

/** O código IBGE da UF (os dois primeiros dígitos do código do município). */
export const CODIGO_DA_UF: Readonly<Record<string, string>> = {
    RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17', MA: '21', PI: '22', CE: '23', RN: '24', PB: '25', PE: '26', AL: '27',
    SE: '28', BA: '29', MG: '31', ES: '32', RJ: '33', SP: '35', PR: '41', SC: '42', RS: '43', MS: '50', MT: '51', GO: '52', DF: '53',
}

export type Crt = 1 | 2 | 3 | 4

export type FaltaFiscal = { campo: string; oQue: string }

const so = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')
const tem = (v: string | null | undefined) => !!(v ?? '').trim()

/** CRT pelo regime gravado; o SIMPLES_HIBRIDO pela resposta explícita (1 ou 2). Nulo = não determinável → pendência. */
export function crtDoEmitente(regime: string | null, crtDoSimplesHibrido: number | null = null): Crt | null {
    if (regime === 'SIMPLES_NACIONAL') return 1
    if (regime === 'MEI') return 4
    if (regime === 'LUCRO_REAL' || regime === 'LUCRO_PRESUMIDO' || regime === 'LUCRO_PRESUMIDO_RET') return 3
    if (regime === 'SIMPLES_HIBRIDO') return crtDoSimplesHibrido === 1 || crtDoSimplesHibrido === 2 ? crtDoSimplesHibrido : null
    return null
}

/** O código IBGE confere com a UF? Nulo = confere; senão o motivo. */
export function ibgeDaUf(codigo: string | null | undefined, uf: string | null | undefined, de: string): string | null {
    const c = (codigo ?? '').trim()
    const u = (uf ?? '').trim().toUpperCase()
    if (!/^\d{7}$/.test(c)) return `falta o código IBGE do município ${de} (7 dígitos)`
    if (u && CODIGO_DA_UF[u] && !c.startsWith(CODIGO_DA_UF[u])) return `o código IBGE ${c} não é de município de ${u} (começaria por ${CODIGO_DA_UF[u]})`
    return null
}

export type EmitenteParaConferir = {
    razaoSocial: string | null; cnpj: string | null; ie: string | null; regime: string | null; crtDoSimplesHibrido?: number | null
    logradouro: string | null; numero: string | null; bairro: string | null; municipio: string | null; codigoMunicipio: string | null; uf: string | null; cep: string | null
}

/** As faltas do emitente, na ordem dos campos da nota. Os nomes (`campo`) são as tags do leiaute. */
export function faltasDoEmitente(e: EmitenteParaConferir): FaltaFiscal[] {
    const f: FaltaFiscal[] = []
    const add = (campo: string, oQue: string) => f.push({ campo, oQue })
    if (!tem(e.razaoSocial)) add('xNome', 'falta a razão social da empresa')
    if (!so(e.cnpj)) add('CNPJ', 'falta o CNPJ da empresa')
    else if (!cnpjValido(e.cnpj)) add('CNPJ', `o CNPJ ${e.cnpj} não confere pelos dígitos verificadores`)
    if (!tem(e.ie)) add('IE', 'falta a inscrição estadual da empresa')
    else if (tem(e.uf)) { const v = validarInscricaoEstadual(e.ie, e.uf); if ('motivo' in v) add('IE', `a inscrição estadual ${e.ie} não confere: ${v.motivo}`) }
    const crt = crtDoEmitente(e.regime, e.crtDoSimplesHibrido ?? null)
    if (!e.regime) add('CRT', 'falta o regime tributário da empresa (o CRT vem dele)')
    else if (crt === null) add('CRT', e.regime === 'SIMPLES_HIBRIDO'
        ? 'o Simples híbrido não determina o CRT: responda se é 1 (Simples Nacional) ou 2 (Simples com excesso de sublimite)'
        : `o regime ${e.regime} não determina o CRT`)
    for (const [campo, rotulo, valor] of [['xLgr', 'logradouro', e.logradouro], ['nro', 'número', e.numero], ['xBairro', 'bairro', e.bairro], ['xMun', 'município', e.municipio], ['UF', 'UF', e.uf], ['CEP', 'CEP', e.cep]] as const) {
        if (!tem(valor)) add(campo, `falta o ${rotulo} do endereço da empresa`)
    }
    if (tem(e.cep) && so(e.cep).length !== 8) add('CEP', `o CEP ${e.cep} não tem 8 dígitos`)
    const ibge = ibgeDaUf(e.codigoMunicipio, e.uf, 'da empresa')
    if (ibge) add('cMun', ibge)
    return f
}

export type ClienteParaConferir = {
    nome: string | null; documento: string | null; ehPj: boolean | null; ie: string | null; indIEDest: number | null; email: string | null
    logradouro: string | null; numero: string | null; bairro: string | null; municipio: string | null; codigoMunicipio: string | null; uf: string | null; cep: string | null
}

/** O tipo pelo documento (14 dígitos PJ, 11 PF); sem documento, o que o cadastro diz. */
export const clienteEhPj = (c: Pick<ClienteParaConferir, 'documento' | 'ehPj'>) => { const d = so(c.documento); return d.length === 14 ? true : d.length === 11 ? false : c.ehPj }

/**
 * As faltas do cliente para ser destinatário da nota. O indIEDest é PERGUNTA EXPLÍCITA: sem resposta é falta (não vira 9 por padrão). A IE
 * é conferida pela UF; o contribuinte (1) sem IE é falta; o não contribuinte (9) PJ com IE é conferência pedida.
 */
export function faltasDoCliente(c: ClienteParaConferir): FaltaFiscal[] {
    const f: FaltaFiscal[] = []
    const add = (campo: string, oQue: string) => f.push({ campo, oQue })
    const doc = so(c.documento)
    const pj = clienteEhPj(c)
    if (!doc) add(pj ? 'CNPJ' : 'CPF', `falta o ${pj ? 'CNPJ' : 'CPF'} do cliente`)
    else if (pj ? !cnpjValido(doc) : !cpfValido(doc)) add(pj ? 'CNPJ' : 'CPF', `o ${pj ? 'CNPJ' : 'CPF'} ${c.documento} não confere pelos dígitos verificadores`)
    if (!tem(c.nome)) add('xNome', 'falta o nome do cliente')
    const ind = c.indIEDest
    if (ind !== 1 && ind !== 2 && ind !== 9) add('indIEDest', 'falta o indicador de IE do cliente: contribuinte (1), isento (2) ou não contribuinte (9)')
    const ie = (c.ie ?? '').trim()
    if (ind === 1 && !ie) add('IE', 'o cliente é contribuinte (indIEDest 1) e falta a inscrição estadual')
    if (ie && tem(c.uf)) { const v = validarInscricaoEstadual(ie, c.uf); if ('motivo' in v) add('IE', `a inscrição estadual ${ie} não confere: ${v.motivo}`) }
    if (ind === 9 && pj === true && ie) add('IE', 'o cliente está como não contribuinte (9) e tem inscrição estadual: confira o indicador')
    for (const [campo, rotulo, valor] of [['xLgr', 'logradouro', c.logradouro], ['nro', 'número', c.numero], ['xBairro', 'bairro', c.bairro], ['xMun', 'município', c.municipio], ['UF', 'UF', c.uf], ['CEP', 'CEP', c.cep]] as const) {
        if (!tem(valor)) add(campo, `falta o ${rotulo} do endereço do cliente`)
    }
    const ibge = ibgeDaUf(c.codigoMunicipio, c.uf, 'do cliente')
    if (ibge) add('cMun', ibge)
    const email = (c.email ?? '').trim()
    if (!email) add('email', 'falta o e-mail do cliente (para o XML e o DANFE)')
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) add('email', `o e-mail ${email} não tem a forma nome@dominio`)
    return f
}
