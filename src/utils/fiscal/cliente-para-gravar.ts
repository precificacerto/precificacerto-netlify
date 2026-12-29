/**
 * Os DADOS FISCAIS DO CLIENTE como a ficha e o cadastro rápido do orçamento os gravam — UM mapeamento só (`copia-divergente.md`): a ficha
 * (`formulario-do-cliente.component.tsx`) e o "cliente manual" do orçamento (`orcamentos/index.tsx`) chamam esta função, e a NF-e lê as
 * mesmas colunas (`lerDestinatario`).
 *
 * As regras: o documento confere pelo dígito do tipo (PF → CPF, PJ → CNPJ); a IE confere pela UF; o contribuinte (indIEDest 1) tem IE; o
 * indIEDest é PERGUNTA EXPLÍCITA — o que não foi respondido grava NULO (a nota cobra a pendência), nunca 9 por padrão; o IBGE é da UF; o
 * vazio grava nulo. O texto livre `address` (o campo antigo, que o PDF e as listas leem) é composto do endereço estruturado quando há
 * logradouro — a fonte é o estruturado.
 *
 * Pura.
 */
import { cnpjValido, cpfValido } from '@/utils/sped/documentos'
import { validarInscricaoEstadual } from './inscricao-estadual'
import { ibgeDaUf, CODIGO_DA_UF } from './emitente-e-destinatario'

export type ClienteFiscalNaTela = Partial<{
    customer_type: 'PF' | 'PJ' | string | null; document: string | null; ie: string | null; ind_ie_dest: number | null; email: string | null
    cep: string | null; street: string | null; number: string | null; complement: string | null; neighborhood: string | null; city: string | null
    state_code: string | null; codigo_municipio_ibge: string | null
}>

export type ColunasFiscaisDoCliente = {
    customer_type?: 'PF' | 'PJ'; is_pj?: boolean; document?: string | null; ie?: string | null; ind_ie_dest?: 1 | 2 | 9 | null; email?: string | null
    cep?: string | null; street?: string | null; number?: string | null; complement?: string | null; neighborhood?: string | null; city?: string | null
    state_code?: string | null; codigo_municipio_ibge?: string | null; address?: string | null
}

const t = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null)
const so = (v: string | null) => (v ?? '').replace(/\D/g, '')

/** As recusas (nomeadas) do que foi preenchido. O que não foi preenchido não é recusa aqui: é pendência na nota e no painel. */
export function errosDoClienteFiscal(v: ClienteFiscalNaTela): string[] {
    const e: string[] = []
    const tipo = v.customer_type === 'PJ' ? 'PJ' : v.customer_type === 'PF' ? 'PF' : null
    const doc = so(t(v.document))
    if (doc) {
        if (tipo === 'PJ' && !cnpjValido(doc)) e.push('CNPJ inválido (os dígitos verificadores não conferem)')
        else if (tipo === 'PF' && !cpfValido(doc)) e.push('CPF inválido (os dígitos verificadores não conferem)')
        else if (!tipo && !cnpjValido(doc) && !cpfValido(doc)) e.push('CPF/CNPJ inválido')
    }
    const uf = (t(v.state_code) ?? '').toUpperCase()
    if (uf && !CODIGO_DA_UF[uf]) e.push(`UF desconhecida (${uf})`)
    const ind = v.ind_ie_dest
    if (ind !== null && ind !== undefined && ind !== 1 && ind !== 2 && ind !== 9) e.push('indicador de IE: 1 contribuinte, 2 isento ou 9 não contribuinte')
    const ie = t(v.ie)
    if (ie) { const r = validarInscricaoEstadual(ie, uf || null); if ('motivo' in r) e.push(`inscrição estadual: ${r.motivo}`) }
    else if (ind === 1) e.push('o contribuinte (indicador 1) precisa da inscrição estadual')
    const ibge = t(v.codigo_municipio_ibge)
    if (ibge) { const m = ibgeDaUf(ibge, uf || null, 'do cliente'); if (m) e.push(m) }
    const cep = t(v.cep)
    if (cep && so(cep).length !== 8) e.push(`o CEP tem 8 dígitos ("${cep}")`)
    const email = t(v.email)
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.push(`e-mail sem a forma nome@dominio ("${email}")`)
    return e
}

/** As colunas de `customers` que os valores da tela preenchem. Só as chaves presentes entram (a ficha manda todas; o rápido, as que tem). */
export function colunasFiscaisDoCliente(v: ClienteFiscalNaTela): ColunasFiscaisDoCliente {
    const c: ColunasFiscaisDoCliente = {}
    if ('customer_type' in v && (v.customer_type === 'PF' || v.customer_type === 'PJ')) { c.customer_type = v.customer_type; c.is_pj = v.customer_type === 'PJ' }
    if ('document' in v) c.document = t(v.document)
    if ('ie' in v) c.ie = t(v.ie)
    if ('ind_ie_dest' in v) c.ind_ie_dest = v.ind_ie_dest === 1 || v.ind_ie_dest === 2 || v.ind_ie_dest === 9 ? v.ind_ie_dest : null
    if ('email' in v) c.email = t(v.email)
    if ('cep' in v) { const d = so(t(v.cep)); c.cep = d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : t(v.cep) }
    for (const k of ['street', 'number', 'complement', 'neighborhood', 'city'] as const) if (k in v) c[k] = t(v[k])
    if ('state_code' in v) c.state_code = t(v.state_code)?.toUpperCase() ?? null
    if ('codigo_municipio_ibge' in v) c.codigo_municipio_ibge = so(t(v.codigo_municipio_ibge)) || null
    if (c.street) c.address = [c.street, c.number].filter(Boolean).join(', ') + (c.complement ? ` - ${c.complement}` : '') + (c.neighborhood ? ` - ${c.neighborhood}` : '')
    return c
}
