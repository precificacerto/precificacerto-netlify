/**
 * @jest-environment node
 *
 * A GUARDA DO XML E OS TOTAIS DESTACADOS (dono do produto, 29/12/2026; migração 20261229000002): o aceite manda o arquivo e os totais do
 * ICMSTot à função (que guarda na mesma transação e confere o hash — provado no harness `scripts/harness/guarda-do-xml/`); o "Baixar XML" só do
 * próprio tenant e com o módulo; o "Anexar XML" só com o mesmo arquivo (sha256 e chave) e sem tocar em mais nada; o "Enviar XML" da seção
 * Créditos pela função que guarda o arquivo; e o "Resumo da parcela" com o ICMS, o PIS e a COFINS contidos e o IPI por fora, fechando ao
 * centavo em 5 parcelas desiguais (a nota antiga, sem os destacados, omite as linhas). O banco fingido PROJETA o select (a coluna que o código
 * não pede não chega), guarda as linhas e simula as funções; os XMLs, CNPJs e valores são fictícios.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { createHash } from 'crypto'
import { chaveFicticia, nfeFicticia } from './fixtures/nfe-ficticia'
import { lerNfe } from '@/utils/estoque/nfe'
import { textoDoXml } from '@/utils/estoque/arquivos-do-lote'
import { resumoDaParcela, type LinhaDoResumo } from '@/utils/resumo-da-parcela'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const OUTRO = '14363adf-0000-4000-8000-000000000002'
const CNPJ_EMPRESA = '99999999000191'
const CNPJ = '11111111000191'
const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex')
const estado = {
    db: {} as Record<string, Linha[]>,
    rpcs: [] as Array<{ nome: string; args: Linha }>,
    semGuarda: false,
    chamador: null as Linha | null,
}
let ids = 0
const novoId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`

/** As colunas do select, no nível de cima: `a, b, rel:tabela(x, y)` → a, b, rel. `*` = a linha inteira. */
function colunas(sel: string): string[] | null {
    if (sel.trim() === '*') return null
    const saida: string[] = []; let fundo = 0; let atual = ''
    for (const ch of sel + ',') {
        if (ch === '(') fundo++
        if (ch === ')') fundo--
        if (ch === ',' && fundo === 0) { const c = atual.trim(); saida.push(c.includes(':') ? c.split(':')[0] : c.replace(/\(.*$/, '')); atual = ''; continue }
        atual += ch
    }
    return saida
}
const AUSENTE = { code: 'PGRST205', message: "Could not find the table 'public.nota_fiscal_xml' in the schema cache" }

function cliente() {
    return {
        rpc: (nome: string, args: Linha) => {
            estado.rpcs.push({ nome, args })
            if (estado.semGuarda && ['credito_registrar_documento_com_xml', 'estoque_anexar_xml'].includes(nome)) return Promise.resolve({ data: null, error: { code: 'PGRST202', message: nome } })
            if (nome === 'estoque_registrar_nota_com_financeiro') {
                const n = args.p_nota as Linha
                const notaId = novoId()
                ;(estado.db.estoque_nota ??= []).push({ id: notaId, tenant_id: args.p_tenant, chave: n.chave, numero: n.numero, serie: n.serie, origem: n.origem, xml_sha256: n.xml_sha256 })
                return Promise.resolve({ data: { nota_id: notaId, lotes: 1, contas: 1, vinculadas: 0, xml_guardado: typeof n.xml === 'string' }, error: null })
            }
            if (nome === 'estoque_anexar_xml') return Promise.resolve({ data: { nota_id: args.p_nota, xml_sha256: sha(String(args.p_xml)), destacados_preenchidos: true }, error: null })
            if (nome === 'credito_registrar_documento_com_xml' || nome === 'credito_registrar_documento') return Promise.resolve({ data: { lancamentos: 1, creditos: 0, documento_id: novoId() }, error: null })
            return Promise.resolve({ data: null, error: { code: 'PGRST202', message: nome } })
        },
        from: (tabela: string) => {
            const filtros: Array<(l: Linha) => boolean> = []
            let proj: string[] | null = null
            const q: Record<string, unknown> = {}
            const rodar = () => {
                if (estado.semGuarda && tabela === 'nota_fiscal_xml') return Promise.resolve({ data: null, error: AUSENTE })
                const linhas = (estado.db[tabela] ?? []).filter((l) => filtros.every((f) => f(l)))
                return Promise.resolve({ data: linhas.map((l) => (proj ? Object.fromEntries(proj.filter((c) => c in l).map((c) => [c, l[c]])) : { ...l })), error: null })
            }
            q.select = (s: string) => { proj = colunas(s); return q }
            for (const m of ['order', 'range', 'not', 'gte', 'lte']) q[m] = () => q
            q.eq = (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q }
            q.is = (c: string, v: unknown) => { filtros.push((l) => (l[c] ?? null) === v); return q }
            q.single = () => rodar().then((r) => ({ data: r.data ? (r.data as Linha[])[0] ?? null : null, error: r.error }))
            q.maybeSingle = q.single
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
            return q
        },
        storage: { from: () => ({ upload: async () => ({ error: null as unknown }), remove: async () => ({ error: null as unknown }), createSignedUrl: async () => ({ data: null as unknown }) }) },
    }
}

jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async (_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) => {
        if (!estado.chamador) { res.status(401).json({ error: 'Unauthorized' }); return null }
        return estado.chamador
    },
}))

/* eslint-disable @typescript-eslint/no-require-imports */
type Rota = (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const confirmar = require('@/pages/api/estoque/notas/confirmar').default as Rota
const notas = require('@/pages/api/estoque/notas/index').default as Rota
const xmlDaNota = require('@/pages/api/estoque/notas/xml').default as Rota
const xmlDaConta = require('@/pages/api/creditos/xml-da-conta').default as Rota
const documento = require('@/pages/api/creditos/documento').default as Rota
const { lerSecaoDaConta } = require('@/lib/creditos/creditos-servidor') as typeof import('@/lib/creditos/creditos-servidor')
const { AVISO_XML_SEM_ESTRUTURA } = require('@/lib/estoque/estoque-servidor') as typeof import('@/lib/estoque/estoque-servidor')
/* eslint-enable @typescript-eslint/no-require-imports */

async function chamar(r0: Rota, method: string, body?: unknown, query: Linha = {}) {
    const r = { status: 0, corpo: undefined as unknown as Linha, bytes: null as Buffer | null, headers: {} as Record<string, string> }
    const res = {
        status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res },
        send(b: Buffer) { r.bytes = b; return res }, setHeader(k: string, v: string) { r.headers[k.toLowerCase()] = v; return res },
    } as unknown as NextApiResponse
    await r0({ method, body, query, cookies: {} } as unknown as NextApiRequest, res)
    return r
}

const ITEM = { codigo: 'P-10', quantidade: 10, valorProduto: 1000, icms: { cst: '00', valor: 120 }, ipi: { cst: '50', valor: 50 }, pis: { cst: '01', valor: 16.5 }, cofins: { cst: '01', valor: 76 } }
const TOTAIS = { vProd: 1000, vICMS: 120, vPIS: 16.5, vCOFINS: 76, vIPI: 50 }
const xml = (numero: number, comTotais = true) => nfeFicticia({ numero, cnpj: CNPJ, destinatario: CNPJ_EMPRESA, itens: [ITEM], valorTotal: 1050, totais: comTotais ? TOTAIS : undefined })
const aceite = (numero: number) => ({ chave: chaveFicticia(CNPJ, numero), modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: 'Matéria Prima - Base dos produtos', parcelas: [{ vencimento: '2026-12-31', valor: 1050 }] })

beforeEach(() => {
    ids = 0
    estado.rpcs = []
    estado.semGuarda = false
    estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
    estado.db = {
        tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO' }],
        tenants: [{ id: T, cnpj_cpf: '99.999.999/0001-91' }],
        user_module_permissions: [],
        estoque_fornecedor: [{ id: 'F', tenant_id: T, cnpj: CNPJ }],
        estoque_item_fornecedor: [{ tenant_id: T, fornecedor_id: 'F', codigo_fornecedor: 'P-10', unidade_comercial: 'BR', fator_conversao: 1, item: { id: 'I1', descricao: 'PERFIL', unidade_estoque: 'BR' } }],
        estoque_item: [{ id: 'I1', tenant_id: T, descricao: 'PERFIL', unidade_estoque: 'BR', codigo_ligado: null }],
        cash_entries: [], estoque_nota_parcela: [], estoque_nota: [], nota_fiscal_xml: [],
    }
})

describe('os totais destacados lidos do XML (ICMSTot)', () => {
    it('vProd, vICMS, vPIS, vCOFINS e vIPI como a nota os traz; ausentes são nulos, nunca zero', () => {
        const l = lerNfe(xml(1))
        expect(l.ok && l.nota.totais).toEqual({ produtos: 1000, icms: 120, pis: 16.5, cofins: 76, ipi: 50 })
        const sem = lerNfe(xml(2, false))
        expect(sem.ok && sem.nota.totais).toEqual({ produtos: null, icms: null, pis: null, cofins: null, ipi: null })
    })
})

describe('o texto do arquivo do "Anexar XML"', () => {
    it('é o da importação: UTF-8, sem a marca de ordem — o mesmo texto cujo sha256 o aceite gravou', () => {
        const texto = xml(3)
        const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...Buffer.from(texto, 'utf8')])
        expect(sha(textoDoXml(bytes))).toBe(sha(texto))
    })
})

describe('o aceite manda o arquivo e os destacados à função', () => {
    it('o p_nota leva o TEXTO do arquivo, cujo sha256 é o xml_sha256 da nota, e os cinco totais ao lado do CBS, IBS e IS', async () => {
        const texto = xml(10)
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'n.xml', texto }], condicoes: [aceite(10)] })
        expect(r.status).toBe(200)
        expect((r.corpo.gravadas as unknown[]).length).toBe(1)
        const p = estado.rpcs.find((x) => x.nome === 'estoque_registrar_nota_com_financeiro')?.args.p_nota as Linha
        expect(p.xml).toBe(texto)
        expect(p.xml_sha256).toBe(sha(texto))
        expect(p.destacados).toEqual({ cbs: null, ibs: null, is: null, produtos: 1000, icms: 120, pis: 16.5, cofins: 76, ipi: 50 })
    })
    it('sem a guarda no banco (a migração ainda não aplicada), a nota XML NÃO é gravada: 409 com o aviso nomeado, e a função não é chamada', async () => {
        estado.semGuarda = true
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'n.xml', texto: xml(11) }], condicoes: [aceite(11)] })
        expect([r.status, r.corpo.error]).toEqual([409, AVISO_XML_SEM_ESTRUTURA])
        expect(estado.rpcs).toEqual([])
    })
    it('o arquivo acima de 1 MB (em bytes UTF-8) fica pendente com o motivo, e nada é gravado', async () => {
        const grande = xml(12).replace('</infNFe>', `<infAdic><infCpl>${'Ç'.repeat(530_000)}</infCpl></infAdic></infNFe>`)
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'g.xml', texto: grande }], condicoes: [aceite(12)] })
        expect(r.corpo.pendentes).toEqual([{ arquivo: 'g.xml', status: 'RECUSADA', motivo: `o arquivo tem ${Buffer.byteLength(grande, 'utf8')} bytes: o limite da guarda do XML é 1048576 (1 MB)` }])
        expect(estado.rpcs.filter((x) => x.nome === 'estoque_registrar_nota_com_financeiro')).toEqual([])
    })
})

describe('o "Baixar XML" da nota', () => {
    const guardar = (tenant: string, notaId: string, texto: string, chave: string) => {
        estado.db.estoque_nota.push({ id: notaId, tenant_id: tenant, chave, numero: '1', serie: '1', origem: 'XML', xml_sha256: sha(texto), data_entrada: '2026-12-01', emitida_em: '2026-12-01', valor_total: 1050, fornecedor: { id: 'F', cnpj: CNPJ, razao_social: 'F', uf: 'SP' } })
        estado.db.nota_fiscal_xml.push({ id: novoId(), tenant_id: tenant, estoque_nota_id: notaId, chave, sha256: sha(texto), conteudo: texto, bytes: Buffer.byteLength(texto) })
    }
    const N1 = 'a1000000-0000-4000-8000-000000000001'; const N2 = 'a1000000-0000-4000-8000-000000000002'
    it('o próprio tenant baixa o arquivo como foi recebido: os bytes têm o sha256 gravado, em anexo, sem cache e sem farejar o tipo', async () => {
        const texto = xml(20); guardar(T, N1, texto, chaveFicticia(CNPJ, 20))
        const r = await chamar(xmlDaNota, 'GET', undefined, { nota: N1 })
        expect(r.status).toBe(200)
        expect(createHash('sha256').update(r.bytes as Buffer).digest('hex')).toBe(sha(texto))
        expect(r.headers).toMatchObject({ 'content-disposition': `attachment; filename="NFe${chaveFicticia(CNPJ, 20)}.xml"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-xml-sha256': sha(texto) })
    })
    it('o arquivo de OUTRA empresa não é lido: 404, como o que não existe, e nenhum byte sai', async () => {
        guardar(OUTRO, N2, xml(21), chaveFicticia(CNPJ, 21))
        const r = await chamar(xmlDaNota, 'GET', undefined, { nota: N2 })
        expect([r.status, r.bytes]).toEqual([404, null])
    })
    it('quem não vê o estoque não lê (403); sem sessão, 401; o id que não é uuid, 400', async () => {
        guardar(T, N1, xml(22), chaveFicticia(CNPJ, 22))
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'cash_flow', can_view: true, can_edit: true }]
        const sem = await chamar(xmlDaNota, 'GET', undefined, { nota: N1 })
        expect([sem.status, sem.bytes]).toEqual([403, null])
        estado.db.user_module_permissions.push({ user_id: 'u', tenant_id: T, module: 'stock', can_view: true, can_edit: false })
        expect((await chamar(xmlDaNota, 'GET', undefined, { nota: N1 })).status).toBe(200)
        expect((await chamar(xmlDaNota, 'GET', undefined, { nota: '1 or 1=1' })).status).toBe(400)
        estado.chamador = null
        expect((await chamar(xmlDaNota, 'GET', undefined, { nota: N1 })).status).toBe(401)
    })
    it('a lista das notas diz qual tem o arquivo (Baixar), qual entrou antes da guarda (Anexar) e a manual (nada); sem a guarda no banco, nada', async () => {
        guardar(T, N1, xml(23), chaveFicticia(CNPJ, 23))
        estado.db.estoque_nota.push({ id: N2, tenant_id: T, chave: chaveFicticia(CNPJ, 24), numero: '24', serie: '1', origem: 'XML', xml_sha256: 'a'.repeat(64), data_entrada: '2026-12-02', emitida_em: '2026-12-01', valor_total: 1, fornecedor: { id: 'F', cnpj: CNPJ, razao_social: 'F', uf: 'SP' } })
        estado.db.estoque_nota.push({ id: 'M', tenant_id: T, chave: null, numero: '25', serie: '1', origem: 'MANUAL', xml_sha256: null, data_entrada: '2026-12-03', emitida_em: '2026-12-01', valor_total: 1, fornecedor: { id: 'F', cnpj: CNPJ, razao_social: 'F', uf: 'SP' } })
        const r = await chamar(notas, 'GET', undefined, { de: '2026-12-01', ate: '2026-12-31' })
        expect((r.corpo.notas as Linha[]).map((n) => [n.numero, n.xmlGuardado])).toEqual([['1', true], ['24', false], ['25', null]])
        estado.semGuarda = true
        const s = await chamar(notas, 'GET', undefined, { de: '2026-12-01', ate: '2026-12-31' })
        expect([s.status, (s.corpo.notas as Linha[]).map((n) => n.xmlGuardado)]).toEqual([200, [null, null, null]])
    })
})

describe('o "Anexar XML" da nota importada antes da guarda (só o hash)', () => {
    const N = 'b1000000-0000-4000-8000-000000000001'
    const antiga = (texto: string, numero: number) => estado.db.estoque_nota.push({ id: N, tenant_id: T, chave: chaveFicticia(CNPJ, numero), numero: String(numero), serie: '1', origem: 'XML', xml_sha256: sha(texto) })
    it('o arquivo com OUTRO sha256 é recusado nomeando os dois hashes, e a função não é chamada (nada muda)', async () => {
        const original = xml(30); antiga(original, 30)
        const outro = original.replace('ITEM FICTICIO P-10', 'ITEM FICTICIO P-11')
        const r = await chamar(xmlDaNota, 'POST', { notaId: N, xml: outro })
        expect([r.status, r.corpo.error]).toEqual([409, `O arquivo não é o desta nota: o sha256 do arquivo (${sha(outro).slice(0, 12)}…) difere do gravado no aceite (${sha(original).slice(0, 12)}…). Nada foi alterado.`])
        expect(estado.rpcs).toEqual([])
    })
    it('o arquivo de OUTRA chave com o mesmo hash gravado não existe; a chave diferente da nota é recusada mesmo quando o hash bate', async () => {
        const texto = xml(31); estado.db.estoque_nota.push({ id: N, tenant_id: T, chave: chaveFicticia(CNPJ, 99), numero: '31', serie: '1', origem: 'XML', xml_sha256: sha(texto) })
        const r = await chamar(xmlDaNota, 'POST', { notaId: N, xml: texto })
        expect([r.status, r.corpo.error]).toEqual([409, `O arquivo é da chave ${chaveFicticia(CNPJ, 31)}, e a nota é da chave ${chaveFicticia(CNPJ, 99)}. Nada foi alterado.`])
        expect(estado.rpcs).toEqual([])
    })
    it('o MESMO arquivo vai à função, com os totais lidos dele, e nada mais é chamado ou gravado pela rota (lote, parcela, conta, crédito)', async () => {
        const texto = xml(32); antiga(texto, 32)
        const antes = JSON.stringify(estado.db)
        const r = await chamar(xmlDaNota, 'POST', { notaId: N, xml: texto })
        expect([r.status, r.corpo]).toEqual([200, { ok: true, sha256: sha(texto), destacadosPreenchidos: true }])
        expect(estado.rpcs).toEqual([{ nome: 'estoque_anexar_xml', args: { p_tenant: T, p_por: 'u', p_nota: N, p_xml: texto, p_destacados: { produtos: 1000, icms: 120, pis: 16.5, cofins: 76, ipi: 50 } } }])
        expect(JSON.stringify(estado.db)).toBe(antes)
    })
    it('a nota de OUTRA empresa e a manual são recusadas; quem não edita o estoque não anexa (403); campo a mais é recusado', async () => {
        const texto = xml(33)
        estado.db.estoque_nota.push({ id: N, tenant_id: OUTRO, chave: chaveFicticia(CNPJ, 33), numero: '33', serie: '1', origem: 'XML', xml_sha256: sha(texto) })
        expect((await chamar(xmlDaNota, 'POST', { notaId: N, xml: texto })).corpo.error).toBe('A nota não é desta empresa.')
        estado.db.estoque_nota.push({ id: 'c1000000-0000-4000-8000-000000000001', tenant_id: T, chave: null, numero: '34', serie: '1', origem: 'MANUAL', xml_sha256: null })
        expect((await chamar(xmlDaNota, 'POST', { notaId: 'c1000000-0000-4000-8000-000000000001', xml: texto })).corpo.error).toBe('A NF 34-1 foi lançada à mão, sem XML: não há arquivo a anexar.')
        expect((await chamar(xmlDaNota, 'POST', { notaId: N, xml: texto, tenant_id: T })).status).toBe(400)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'stock', can_view: true, can_edit: false }]
        expect((await chamar(xmlDaNota, 'POST', { notaId: N, xml: texto })).status).toBe(403)
        expect(estado.rpcs).toEqual([])
    })
})

describe('o "Enviar XML" da seção Créditos guarda o arquivo pela função', () => {
    const CONTA = 'd1000000-0000-4000-8000-000000000001'
    beforeEach(() => { estado.db.cash_entries.push({ id: CONTA, tenant_id: T, type: 'EXPENSE', amount: 1050, origin_type: 'MANUAL' }) })
    const corpo = (texto: string) => ({ contaId: CONTA, documento: { origem: 'XML', xml: texto, dataEntrada: '2026-12-02', destinacao: 'INSUMO', creditos: {} } })
    it('o documento lido do XML vai a credito_registrar_documento_com_xml, com o texto do arquivo', async () => {
        const texto = xml(40)
        const r = await chamar(documento, 'POST', corpo(texto))
        expect(r.status).toBe(200)
        expect(estado.rpcs.map((x) => x.nome)).toEqual(['credito_registrar_documento_com_xml'])
        expect(estado.rpcs[0].args.p_xml).toBe(texto)
        expect((estado.rpcs[0].args.p_doc as Linha).chave).toBe(chaveFicticia(CNPJ, 40))
    })
    it('sem a guarda no banco, o documento do XML não é gravado: 409 com o aviso nomeado', async () => {
        estado.semGuarda = true
        const r = await chamar(documento, 'POST', corpo(xml(41)))
        expect([r.status, r.corpo.error]).toEqual([409, AVISO_XML_SEM_ESTRUTURA])
        expect(estado.rpcs.map((x) => x.nome)).toEqual(['credito_registrar_documento_com_xml'])
    })
})

describe('o "Baixar XML" da conta e o Resumo da parcela com os destacados da nota', () => {
    const NOTA = 'e1000000-0000-4000-8000-000000000001'
    const P = ['e2000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000003', 'e2000000-0000-4000-8000-000000000004', 'e2000000-0000-4000-8000-000000000005']
    const VALORES = [100, 333.33, 216.67, 250, 150]
    const montar = (destacados: Linha) => {
        const texto = xml(50)
        P.forEach((id, i) => {
            estado.db.cash_entries.push({ id, tenant_id: T, type: 'EXPENSE', amount: VALORES[i], due_date: `2027-0${i + 1}-10`, paid_date: null, installment_group_id: 'G', installment_number: i + 1, installment_total: 5, is_active: true })
            estado.db.estoque_nota_parcela.push({ tenant_id: T, nota_id: NOTA, cash_entry_id: id, parcela: i + 1, de: 5 })
        })
        estado.db.estoque_nota.push({ id: NOTA, tenant_id: T, chave: chaveFicticia(CNPJ, 50), numero: '50', serie: '1', origem: 'XML', xml_sha256: sha(texto), emitida_em: '2026-12-01', data_entrada: '2026-12-01', valor_total: 1050, fornecedor: { cnpj: CNPJ, razao_social: 'F' } })
        estado.db.estoque_nota_financeiro = [{ tenant_id: T, nota_id: NOTA, cbs_destacado: null, ibs_destacado: null, ...destacados }]
        estado.db.credito_lancamento = [['ICMS', 120], ['PIS', 16.5], ['COFINS', 76], ['IPI', 50]].map(([t, v], i) => ({ id: `L${i}`, tenant_id: T, tributo: t, valor: v, momento: 'ENTRADA', status: 'APROPRIADO', competencia: '2026-12-01', ano_teste: false, cash_entry_id: null as string | null, estoque_nota_id: NOTA }))
        estado.db.despesa_documento = []
        estado.db.nota_fiscal_xml.push({ id: 'X', tenant_id: T, estoque_nota_id: NOTA, chave: chaveFicticia(CNPJ, 50), sha256: sha(texto), conteudo: texto })
        return texto
    }
    const resumos = async () => {
        const out: LinhaDoResumo[][] = []
        for (const id of P) {
            const s = await lerSecaoDaConta(T, id)
            const r = resumoDaParcela({ parcelaId: id, parcelas: s!.parcelas, regime: s!.resumo!.regime, comDocumento: true, nota: s!.resumo!.nota, creditos: s!.creditos, multa: null })
            out.push(r!.linhas)
        }
        return out
    }
    const soma = (rs: LinhaDoResumo[][], chave: string) => Math.round(rs.reduce((a, l) => a + (l.find((x) => x.chave === chave)?.valor ?? 0), 0) * 100) / 100
    it('5 parcelas desiguais: ICMS, PIS e COFINS contidos e o IPI por fora em cada uma, e a soma de cada linha fecha a nota ao centavo', async () => {
        montar({ produtos_destacado: 1000, icms_destacado: 120, pis_destacado: 16.5, cofins_destacado: 76, ipi_destacado: 50 })
        const rs = await resumos()
        for (const [i, l] of rs.entries()) {
            expect(l.map((x) => x.chave).slice(0, 6)).toEqual(['por_dentro', 'contido_icms', 'contido_pis', 'contido_cofins', 'fora_ipi', 'parcela'])
            // o valor dos produtos é o vProd gravado, não "a parcela menos os impostos por fora" (o rótulo diz de onde vem)
            expect(l[0].rotulo).toBe('Valor dos produtos (operação por dentro)')
            const v = (c: string) => l.find((x) => x.chave === c)!.valor
            expect(Math.round((v('por_dentro') + v('fora_ipi')) * 100) / 100).toBe(VALORES[i])
        }
        // a 2ª parcela (R$ 333,33 de R$ 1.050): ICMS 120 × 333,33 ÷ 1.050 = 38,09
        expect(rs[1].find((x) => x.chave === 'contido_icms')!.valor).toBe(38.09)
        expect([soma(rs, 'por_dentro'), soma(rs, 'contido_icms'), soma(rs, 'contido_pis'), soma(rs, 'contido_cofins'), soma(rs, 'fora_ipi'), soma(rs, 'parcela')]).toEqual([1000, 120, 16.5, 76, 50, 1050])
    })
    it('a nota ANTIGA (sem os destacados gravados) omite o valor dos produtos, os contidos e o IPI por fora: nada é inventado', async () => {
        montar({})
        const rs = await resumos()
        for (const l of rs) expect(l.filter((x) => /^(por_dentro|contido_|fora_|outros)/.test(x.chave))).toEqual([])
    })
    it('a seção da conta diz que o XML está guardado, e o "Baixar XML" da conta entrega o arquivo da nota; outra empresa, 404; sem o Fluxo de Caixa, 403', async () => {
        const texto = montar({})
        expect((await lerSecaoDaConta(T, P[0]))!.documento!.xmlGuardado).toBe(true)
        const r = await chamar(xmlDaConta, 'GET', undefined, { id: P[2] })
        expect(r.status).toBe(200)
        expect(createHash('sha256').update(r.bytes as Buffer).digest('hex')).toBe(sha(texto))
        estado.chamador = { user_id: 'u2', tenant_id: OUTRO, role: 'admin', is_super_admin: false }
        expect([(await chamar(xmlDaConta, 'GET', undefined, { id: P[2] })).status]).toEqual([404])
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'stock', can_view: true, can_edit: true }]
        const sem = await chamar(xmlDaConta, 'GET', undefined, { id: P[2] })
        expect([sem.status, sem.bytes]).toEqual([403, null])
    })
})
