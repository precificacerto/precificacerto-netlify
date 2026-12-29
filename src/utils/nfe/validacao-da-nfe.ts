/**
 * A validação da entrada das rotas da NF-e (`seguranca-da-arquitetura.md`, A03): tipo, tamanho e lista fechada antes de usar. Puro; testado.
 * Campo fora da forma é recusado com o nome; o que não veio fica ausente (nunca um padrão).
 */
import type { EscolhasDoRascunho } from './rascunho-da-nfe'

export type MudancaDoRascunhoEntrada = { escolhas?: EscolhasDoRascunho; reler?: boolean; descartar?: boolean }

type Ok<T> = { valor: T } | { erro: string }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const ehUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

const textoCurto = (v: unknown, max: number, campo: string): Ok<string | null> => {
    if (v === undefined || v === null || v === '') return { valor: null }
    if (typeof v !== 'string' || v.length > max) return { erro: `${campo}: texto de até ${max} caracteres` }
    return { valor: v.trim() || null }
}
const daLista = <T extends number>(v: unknown, lista: readonly T[], campo: string): Ok<T | null> => {
    if (v === undefined || v === null || v === '') return { valor: null }
    return lista.includes(v as T) ? { valor: v as T } : { erro: `${campo}: valor fora da lista (${lista.join(', ')})` }
}
const numeroPositivo = (v: unknown, campo: string): Ok<number | null> => {
    if (v === undefined || v === null || v === '') return { valor: null }
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e9 ? { valor: v } : { erro: `${campo}: número não negativo` }
}

export function validarEscolhas(e: unknown): Ok<EscolhasDoRascunho> {
    if (e === undefined || e === null) return { valor: {} }
    if (typeof e !== 'object' || Array.isArray(e)) return { erro: 'escolhas: objeto' }
    const o = e as Record<string, unknown>
    const natOp = textoCurto(o.naturezaOperacao, 60, 'naturezaOperacao'); if ('erro' in natOp) return natOp
    const indPres = daLista(o.indPres, [0, 1, 2, 3, 4, 5, 9] as const, 'indPres'); if ('erro' in indPres) return indPres
    const modFrete = daLista(o.modFrete, [0, 1, 2, 3, 4, 9] as const, 'modFrete'); if ('erro' in modFrete) return modFrete
    const inf = textoCurto(o.informacoesComplementares, 5000, 'informacoesComplementares'); if ('erro' in inf) return inf
    const out: EscolhasDoRascunho = { naturezaOperacao: natOp.valor, indPres: indPres.valor, modFrete: modFrete.valor, informacoesComplementares: inf.valor }
    if (o.transportadora !== undefined && o.transportadora !== null) {
        if (typeof o.transportadora !== 'object') return { erro: 'transportadora: objeto' }
        const t = o.transportadora as Record<string, unknown>
        const campos = { nome: 60, documento: 18, ie: 14, endereco: 60, municipio: 60, uf: 2 } as const
        const tr: Record<string, string | null> = {}
        for (const [k, max] of Object.entries(campos)) { const r = textoCurto(t[k], max, `transportadora.${k}`); if ('erro' in r) return r; tr[k] = r.valor }
        out.transportadora = tr
    }
    if (o.volumes !== undefined && o.volumes !== null) {
        if (typeof o.volumes !== 'object') return { erro: 'volumes: objeto' }
        const v = o.volumes as Record<string, unknown>
        const q = numeroPositivo(v.quantidade, 'volumes.quantidade'); if ('erro' in q) return q
        const pl = numeroPositivo(v.pesoLiquido, 'volumes.pesoLiquido'); if ('erro' in pl) return pl
        const pb = numeroPositivo(v.pesoBruto, 'volumes.pesoBruto'); if ('erro' in pb) return pb
        out.volumes = { quantidade: q.valor, pesoLiquido: pl.valor, pesoBruto: pb.valor }
    }
    if (o.destinatario !== undefined && o.destinatario !== null) {
        if (typeof o.destinatario !== 'object') return { erro: 'destinatario: objeto' }
        const d = o.destinatario as Record<string, unknown>
        const cMun = textoCurto(d.codigoMunicipio, 7, 'destinatario.codigoMunicipio'); if ('erro' in cMun) return cMun
        if (cMun.valor && !/^\d{7}$/.test(cMun.valor)) return { erro: 'destinatario.codigoMunicipio: 7 dígitos (código IBGE)' }
        const ind = daLista(d.indIEDest, [1, 2, 9] as const, 'destinatario.indIEDest'); if ('erro' in ind) return ind
        const ie = textoCurto(d.ie, 14, 'destinatario.ie'); if ('erro' in ie) return ie
        const email = textoCurto(d.email, 60, 'destinatario.email'); if ('erro' in email) return email
        if (email.valor && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.valor)) return { erro: 'destinatario.email: e-mail inválido' }
        out.destinatario = { codigoMunicipio: cMun.valor, indIEDest: ind.valor, ie: ie.valor, email: email.valor }
    }
    return { valor: out }
}

export function validarMudanca(b: unknown): Ok<MudancaDoRascunhoEntrada> {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return { erro: 'corpo: objeto' }
    const o = b as Record<string, unknown>
    if (o.descartar === true) return { valor: { descartar: true } }
    if (o.reler === true) return { valor: { reler: true } }
    if (o.escolhas === undefined) return { erro: 'escolhas, reler ou descartar' }
    const e = validarEscolhas(o.escolhas)
    return 'erro' in e ? e : { valor: { escolhas: e.valor } }
}

export function validarNumeracao(b: unknown): Ok<{ serie: number | null; proximoNumero: number | null }> {
    if (!b || typeof b !== 'object') return { erro: 'corpo: objeto' }
    const o = b as Record<string, unknown>
    const serie = o.serie === null || o.serie === undefined || o.serie === '' ? null : o.serie
    const num = o.proximoNumero === null || o.proximoNumero === undefined || o.proximoNumero === '' ? null : o.proximoNumero
    if (serie !== null && !(Number.isInteger(serie) && (serie as number) >= 0 && (serie as number) <= 999)) return { erro: 'serie: inteiro de 0 a 999' }
    if (num !== null && !(Number.isInteger(num) && (num as number) >= 1 && (num as number) <= 999999999)) return { erro: 'proximoNumero: inteiro de 1 a 999.999.999' }
    return { valor: { serie: serie as number | null, proximoNumero: num as number | null } }
}
