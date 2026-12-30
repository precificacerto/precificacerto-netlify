/**
 * A validação da entrada das rotas do cadastro fiscal (`seguranca-da-arquitetura.md`, A03): campo desconhecido é recusa (inclusive
 * `tenant_id`), cada campo na forma do leiaute, e o que vem vazio grava NULO (nunca um padrão). Puro; testado.
 */
import { cnpjValido } from '@/utils/sped/documentos'
import { validarInscricaoEstadual } from './inscricao-estadual'
import { ibgeDaUf, CODIGO_DA_UF } from './emitente-e-destinatario'
import type { MudancaDoEmitente } from '@/lib/fiscal/cadastro-fiscal-servidor'

const LIMITES = {
    razaoSocial: 100, logradouro: 60, numero: 60, complemento: 60, bairro: 60, municipio: 60, fone: 20, email: 60, inscricaoMunicipal: 15, fantasia: 60,
} as const
const CAMPOS = [...Object.keys(LIMITES), 'cnpj', 'uf', 'cep', 'codigoMunicipio', 'ie', 'cnae', 'crtDoSimplesHibrido'] as const

const vazio = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const so = (v: string) => v.replace(/\D/g, '')

/** O corpo do PUT /api/fiscal/cadastro/empresa. A IE é conferida pela UF (a enviada, ou a gravada, que o chamador passa). */
export function validarEmpresaEmitente(corpo: unknown, ufGravada: string | null): { mudanca: MudancaDoEmitente } | { erros: string[] } {
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { erros: ['o corpo é { campo: valor }'] }
    const b = corpo as Record<string, unknown>
    const erros: string[] = Object.keys(b).filter((k) => !(CAMPOS as readonly string[]).includes(k)).map((k) => `campo desconhecido: ${k}`)
    const m: Record<string, unknown> = {}
    for (const [k, max] of Object.entries(LIMITES)) {
        if (!(k in b)) continue
        if (vazio(b[k])) { m[k] = null; continue }
        if (typeof b[k] !== 'string' || (b[k] as string).trim().length > max) { erros.push(`${k}: texto de até ${max} caracteres`); continue }
        m[k] = (b[k] as string).trim()
    }
    if (typeof m.email === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) erros.push(`email: "${m.email}" não tem a forma nome@dominio`)
    if ('cnpj' in b) {
        // o CNPJ não fica vazio: sem ele a conta volta ao onboarding (`onboardingCompleted` = CNPJ e segmento)
        if (vazio(b.cnpj) || typeof b.cnpj !== 'string') erros.push('cnpj: o CNPJ da empresa não pode ficar vazio')
        else if (!cnpjValido(b.cnpj)) erros.push(`cnpj: ${b.cnpj} não confere pelos dígitos verificadores`)
        else m.cnpj = so(b.cnpj).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
    }
    if ('uf' in b) {
        if (vazio(b.uf)) m.uf = null
        else if (typeof b.uf !== 'string' || !CODIGO_DA_UF[b.uf.trim().toUpperCase()]) erros.push(`uf: "${String(b.uf)}" não é UF`)
        else m.uf = b.uf.trim().toUpperCase()
    }
    if ('cep' in b) {
        if (vazio(b.cep)) m.cep = null
        else if (typeof b.cep !== 'string' || so(b.cep).length !== 8) erros.push(`cep: o CEP tem 8 dígitos ("${String(b.cep)}")`)
        else m.cep = so(b.cep).replace(/^(\d{5})(\d{3})$/, '$1-$2')
    }
    const uf = (typeof m.uf === 'string' ? m.uf : 'uf' in b ? null : ufGravada) ?? null
    if ('codigoMunicipio' in b) {
        if (vazio(b.codigoMunicipio)) m.codigoMunicipio = null
        else if (typeof b.codigoMunicipio !== 'string' && typeof b.codigoMunicipio !== 'number') erros.push('codigoMunicipio: 7 dígitos (código IBGE)')
        else {
            const c = String(b.codigoMunicipio).trim()
            const motivo = ibgeDaUf(c, uf, 'da empresa')
            if (motivo) erros.push(`codigoMunicipio: ${motivo}`)
            else m.codigoMunicipio = c
        }
    }
    if ('ie' in b) {
        if (vazio(b.ie)) m.ie = null
        else if (typeof b.ie !== 'string') erros.push('ie: texto')
        else { const v = validarInscricaoEstadual(b.ie, uf); if ('motivo' in v) erros.push(`ie: ${v.motivo}`); else m.ie = b.ie.trim() }
    }
    if ('cnae' in b) {
        if (vazio(b.cnae)) m.cnae = null
        else if (typeof b.cnae !== 'string' || so(b.cnae).length !== 7) erros.push(`cnae: o CNAE tem 7 dígitos ("${String(b.cnae)}")`)
        else m.cnae = so(b.cnae)
    }
    if ('crtDoSimplesHibrido' in b) {
        if (b.crtDoSimplesHibrido === null || b.crtDoSimplesHibrido === '') m.crtDoSimplesHibrido = null
        else if (b.crtDoSimplesHibrido === 1 || b.crtDoSimplesHibrido === 2) m.crtDoSimplesHibrido = b.crtDoSimplesHibrido
        else erros.push('crtDoSimplesHibrido: 1 (Simples Nacional) ou 2 (Simples com excesso de sublimite)')
    }
    return erros.length ? { erros } : { mudanca: m as MudancaDoEmitente }
}
