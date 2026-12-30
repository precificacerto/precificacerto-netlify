/**
 * A validação da entrada das rotas da NF-e (`seguranca-da-arquitetura.md`, A03): tipo, tamanho e lista fechada antes de usar. Puro; testado.
 * Campo fora da forma é recusado com o nome; o que não veio fica ausente (nunca um padrão).
 */
import type { EscolhasDoRascunho } from './rascunho-da-nfe'
import { TRIBUTOS_EDITAVEIS, type AjusteDeTributo, type EscolhaDoItem } from './faturamento-da-nota'
import { validarCfopEscolhido } from '@/utils/fiscal/cfop'
import { T_PAG_DA_FORMA } from './rascunho-da-nfe'

/** As formas de pagamento que a nota sabe levar ao detPag (a tabela do rascunho). */
const FORMAS_DE_PAGAMENTO = Object.keys(T_PAG_DA_FORMA)

export type MudancaDoRascunhoEntrada = { escolhas?: EscolhasDoRascunho; reler?: boolean; descartar?: boolean; adicionarItem?: { productId: string; quantidade: number; valorUnitario: number } }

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

export const RECUSA_AJUSTE_SEM_MOTIVO = 'cada alteração manual de valor ou de imposto exige o motivo (de 3 a 200 caracteres)'
const ID_DO_ITEM = /^[A-Za-z0-9_-]{1,64}$/
const casas = (v: number, n: number) => Math.abs(v * 10 ** n - Math.round(v * 10 ** n)) < 1e-6
const valorEm = (v: unknown, campo: string, max: number, n: number): Ok<number | null> => {
    if (v === undefined || v === null || v === '') return { valor: null }
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max && casas(v, n) ? { valor: v } : { erro: `${campo}: número de 0 a ${max}, até ${n} casas` }
}
const motivoDe = (v: unknown, campo: string): Ok<string> =>
    typeof v === 'string' && v.trim().length >= 3 && v.length <= 200 ? { valor: v.trim() } : { erro: `${campo}: ${RECUSA_AJUSTE_SEM_MOTIVO}` }

/** O faturamento parcial e a edição manual por item: quantidade (> 0, até 4 casas), exclusão e os ajustes, cada um COM motivo. */
export function validarItens(e: unknown): Ok<Record<string, EscolhaDoItem> | null> {
    if (e === undefined || e === null) return { valor: null }
    if (typeof e !== 'object' || Array.isArray(e)) return { erro: 'itens: objeto (id do item da venda → escolha)' }
    const ent = Object.entries(e as Record<string, unknown>)
    if (ent.length > 500) return { erro: 'itens: até 500 itens' }
    const out: Record<string, EscolhaDoItem> = {}
    for (const [id, bruto] of ent) {
        if (!ID_DO_ITEM.test(id)) return { erro: `itens: id do item inválido (${id.slice(0, 20)})` }
        if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return { erro: `itens.${id}: objeto` }
        const o = bruto as Record<string, unknown>
        const x: EscolhaDoItem = {}
        if (o.excluido !== undefined && o.excluido !== null && typeof o.excluido !== 'boolean') return { erro: `itens.${id}.excluido: verdadeiro ou falso` }
        if (o.excluido === true) x.excluido = true
        const q = valorEm(o.quantidade, `itens.${id}.quantidade`, 1e9, 4); if ('erro' in q) return q
        if (q.valor !== null) {
            if (q.valor <= 0 && !x.excluido) return { erro: `itens.${id}.quantidade: maior que zero (para não levar o item, exclua-o)` }
            x.quantidade = q.valor
        }
        if (o.valorUnitario !== undefined && o.valorUnitario !== null) {
            if (typeof o.valorUnitario !== 'object') return { erro: `itens.${id}.valorUnitario: objeto { valor, motivo }` }
            const v = o.valorUnitario as Record<string, unknown>
            const val = valorEm(v.valor, `itens.${id}.valorUnitario.valor`, 1e9, 10); if ('erro' in val) return val
            if (val.valor === null) return { erro: `itens.${id}.valorUnitario.valor: o valor unitário` }
            const m = motivoDe(v.motivo, `itens.${id}.valorUnitario.motivo`); if ('erro' in m) return m
            x.valorUnitario = { valor: val.valor, motivo: m.valor }
        }
        if (o.tributos !== undefined && o.tributos !== null) {
            if (typeof o.tributos !== 'object' || Array.isArray(o.tributos)) return { erro: `itens.${id}.tributos: objeto` }
            const tr: Partial<Record<(typeof TRIBUTOS_EDITAVEIS)[number], AjusteDeTributo>> = {}
            for (const [tipo, aj] of Object.entries(o.tributos as Record<string, unknown>)) {
                if (!(TRIBUTOS_EDITAVEIS as readonly string[]).includes(tipo)) return { erro: `itens.${id}.tributos: ${tipo.slice(0, 10)} fora da lista (${TRIBUTOS_EDITAVEIS.join(', ')})` }
                if (aj === null || aj === undefined) continue
                if (typeof aj !== 'object' || Array.isArray(aj)) return { erro: `itens.${id}.tributos.${tipo}: objeto` }
                const a = aj as Record<string, unknown>
                const base = valorEm(a.base, `itens.${id}.tributos.${tipo}.base`, 1e9, 2); if ('erro' in base) return base
                const aliq = valorEm(a.aliquota, `itens.${id}.tributos.${tipo}.aliquota`, 100, 4); if ('erro' in aliq) return aliq
                const val = valorEm(a.valor, `itens.${id}.tributos.${tipo}.valor`, 1e9, 2); if ('erro' in val) return val
                if (base.valor === null && aliq.valor === null && val.valor === null) return { erro: `itens.${id}.tributos.${tipo}: a base, a alíquota ou o valor` }
                const m = motivoDe(a.motivo, `itens.${id}.tributos.${tipo}.motivo`); if ('erro' in m) return m
                tr[tipo as (typeof TRIBUTOS_EDITAVEIS)[number]] = { base: base.valor, aliquota: aliq.valor, valor: val.valor, motivo: m.valor }
            }
            if (Object.keys(tr).length) x.tributos = tr
        }
        out[id] = x
    }
    return { valor: out }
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
    if (o.formaPagamento !== undefined && o.formaPagamento !== null && o.formaPagamento !== '') {
        if (typeof o.formaPagamento !== 'string' || !FORMAS_DE_PAGAMENTO.includes(o.formaPagamento)) return { erro: `formaPagamento: valor fora da lista (${FORMAS_DE_PAGAMENTO.join(', ')})` }
        out.formaPagamento = o.formaPagamento
    }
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
    const itens = validarItens(o.itens); if ('erro' in itens) return itens
    if (itens.valor) out.itens = itens.valor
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
    if (o.cfopPorItem !== undefined && o.cfopPorItem !== null) {
        if (typeof o.cfopPorItem !== 'object' || Array.isArray(o.cfopPorItem)) return { erro: 'cfopPorItem: objeto { item: CFOP }' }
        const m: Record<string, string> = {}
        const pares = Object.entries(o.cfopPorItem as Record<string, unknown>)
        if (pares.length > 990) return { erro: 'cfopPorItem: no máximo 990 itens' }
        for (const [item, v] of pares) {
            if (item.length > 64) return { erro: 'cfopPorItem: o item tem até 64 caracteres' }
            if (v === null || v === '') continue
            const c = validarCfopEscolhido(v)
            if ('erro' in c) return { erro: `cfopPorItem.${item}: ${c.erro}` }
            m[item] = c.cfop
        }
        out.cfopPorItem = m
    }
    return { valor: out }
}

export function validarMudanca(b: unknown): Ok<MudancaDoRascunhoEntrada> {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return { erro: 'corpo: objeto' }
    const o = b as Record<string, unknown>
    if (o.descartar === true) return { valor: { descartar: true } }
    if (o.reler === true) return { valor: { reler: true } }
    if (o.adicionarItem !== undefined) {
        const a = o.adicionarItem as Record<string, unknown> | null
        if (!a || typeof a !== 'object' || Array.isArray(a)) return { erro: 'adicionarItem: objeto { productId, quantidade, valorUnitario }' }
        if (!ehUuid(a.productId)) return { erro: 'adicionarItem.productId: o id do produto (uuid)' }
        const q = valorEm(a.quantidade, 'adicionarItem.quantidade', 1e9, 4); if ('erro' in q) return q
        if (q.valor === null || q.valor <= 0) return { erro: 'adicionarItem.quantidade: maior que zero' }
        const v = valorEm(a.valorUnitario, 'adicionarItem.valorUnitario', 1e9, 10); if ('erro' in v) return v
        if (v.valor === null) return { erro: 'adicionarItem.valorUnitario: o valor unitário' }
        return { valor: { adicionarItem: { productId: a.productId, quantidade: q.valor, valorUnitario: v.valor } } }
    }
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

/** "Enviar para a nota": os itens escolhidos (pedido, chave do item e a quantidade; ausente = o saldo). */
export function validarEnvio(b: unknown): Ok<Array<{ saleId: string; chave: string; quantidade: number | null }>> {
    const itens = (b as { itens?: unknown } | null)?.itens
    if (!Array.isArray(itens) || itens.length === 0) return { erro: 'itens: lista de { saleId, chave, quantidade }' }
    if (itens.length > 500) return { erro: 'itens: até 500 itens por envio' }
    const out: Array<{ saleId: string; chave: string; quantidade: number | null }> = []
    for (const [k, x] of itens.entries()) {
        const o = x as Record<string, unknown> | null
        if (!o || typeof o !== 'object') return { erro: `itens[${k}]: objeto` }
        if (!ehUuid(o.saleId)) return { erro: `itens[${k}].saleId: o id do pedido (uuid)` }
        if (typeof o.chave !== 'string' || !ID_DO_ITEM.test(o.chave)) return { erro: `itens[${k}].chave: a chave do item` }
        const q = valorEm(o.quantidade, `itens[${k}].quantidade`, 1e9, 4); if ('erro' in q) return q
        if (q.valor !== null && q.valor <= 0) return { erro: `itens[${k}].quantidade: maior que zero` }
        out.push({ saleId: o.saleId, chave: o.chave, quantidade: q.valor })
    }
    return { valor: out }
}
