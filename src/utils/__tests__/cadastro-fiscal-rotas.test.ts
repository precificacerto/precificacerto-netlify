/**
 * @jest-environment node
 *
 * O CADASTRO FISCAL PARA EMITIR NAS ROTAS (dono do produto, 29/12/2026). O banco fingido PROJETA o select (a coluna que a migração ainda
 * não criou devolve 42703, como o PostgREST) e registra toda escrita; a rede é fingida (o `fetch` global), e os testes não saem do container.
 *  - a busca do CEP preenche o código IBGE; só o CEP vai ao provedor; cache, falha do provedor e limite por usuário;
 *  - a busca do CNPJ recusa o CNPJ inválido antes de sair, e completa o IBGE pelo CEP;
 *  - a empresa emitente: o CNPJ e a IE inválidos são recusados sem gravar; o válido grava nas tabelas de sempre; só o admin grava;
 *  - a categoria e o produto: a categoria de outra empresa é 404; o produto herda da categoria e sobrescreve;
 *  - a NF-e do #652 lê a classificação herdada (a pendência do NCM some quando a categoria o tem) e não quebra sem a migração;
 *  - o SPED lê o MESMO emitente da NF-e no 0000/0005 e o NCM herdado no 0200; o 0150 do destinatário sai do XML que a nota monta com o cliente.
 * Dados fictícios.
 */
import type { NextApiRequest, NextApiResponse } from 'next'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const OUTRO = '14363adf-0000-4000-8000-000000000002'
const VENDA = '11111111-1111-4111-8111-111111111111'
const CLIENTE = '33333333-3333-4333-8333-333333333333'
const CAT = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const CAT_OUTRO = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const PROD = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

const estado = {
    db: {} as Record<string, Linha[]>,
    escritas: [] as string[],
    chamador: null as Linha | null,
    /** colunas que a migração ainda não criou, por tabela */
    ausentes: {} as Record<string, string[]>,
}

function colunasPedidas(sel: string): string[] {
    // só o nível de cima (o que está fora de parênteses)
    let nivel = 0; let atual = ''; const out: string[] = []
    for (const ch of sel) {
        if (ch === '(') nivel++
        if (ch === ')') nivel--
        if (ch === ',' && nivel === 0) { out.push(atual.trim()); atual = ''; continue }
        atual += ch
    }
    if (atual.trim()) out.push(atual.trim())
    return out.filter((c) => !c.includes('('))
}

function cliente() {
    return {
        from: (tabela: string) => {
            const filtros: Array<(l: Linha) => boolean> = []
            let sel = '*'
            let pos: Linha[] | null = null
            const q: Record<string, unknown> = {}
            const erroDoSelect = () => {
                for (const [t, cols] of Object.entries(estado.ausentes)) {
                    if (t === tabela) { const c = colunasPedidas(sel).find((x) => cols.includes(x)); if (c) return { code: '42703', message: `column ${tabela}.${c} does not exist` } }
                    else if (new RegExp(`${t}\\(([^)]*)\\)`).test(sel)) { const dentro = new RegExp(`${t}\\(([^)]*)\\)`).exec(sel)![1].split(',').map((x) => x.trim()); const c = dentro.find((x) => cols.includes(x)); if (c) return { code: '42703', message: `column ${t}_1.${c} does not exist` } }
                }
                return null
            }
            const projeta = (l: Linha) => {
                if (sel.trim() === '*') return { ...l }
                const o: Linha = {}
                for (const c of colunasPedidas(sel)) if (c in l) o[c] = l[c]
                for (const m of sel.matchAll(/(\w+)\(/g)) if (m[1] in l) o[m[1]] = l[m[1]]
                return o
            }
            const rodar = () => {
                const e = erroDoSelect(); if (e) return Promise.resolve({ data: null, error: e })
                const linhas = pos ?? (estado.db[tabela] ?? []).filter((l) => filtros.every((f) => f(l)))
                return Promise.resolve({ data: linhas.map(projeta), error: null })
            }
            q.select = (s?: string) => { sel = s ?? '*'; return q }
            for (const m of ['order', 'range', 'limit']) q[m] = () => q
            q.eq = (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q }
            q.is = (c: string, v: unknown) => { filtros.push((l) => (l[c] ?? null) === v); return q }
            q.gte = (c: string, v: string) => { filtros.push((l) => String(l[c]) >= v); return q }
            q.lte = (c: string, v: string) => { filtros.push((l) => String(l[c]) <= v); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q }
            q.contains = (c: string, v: unknown[]) => { filtros.push((l) => Array.isArray(l[c]) && v.every((x) => (l[c] as unknown[]).includes(x))); return q }
            q.neq = (c: string, v: unknown) => { filtros.push((l) => l[c] !== v); return q }
            q.insert = (linha: Linha) => {
                estado.escritas.push(`insert:${tabela}`)
                const nova = { id: `00000000-0000-4000-8000-${String((estado.db[tabela] ?? []).length + 1).padStart(12, '0')}`, atualizado_em: '2026-12-29T12:00:00Z', ...linha }
                ;(estado.db[tabela] ??= []).push(nova); pos = [nova]; return q
            }
            q.single = () => rodar().then((r) => ({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error }))
            q.maybeSingle = q.single
            q.upsert = (linha: Linha) => {
                estado.escritas.push(`upsert:${tabela}`)
                const t = (estado.db[tabela] ??= []); const i = t.findIndex((l) => l.tenant_id === linha.tenant_id)
                if (i >= 0) t[i] = { ...t[i], ...linha }; else t.push(linha)
                return Promise.resolve({ data: null, error: null })
            }
            q.update = (mudanca: Linha) => {
                const fu: Array<(l: Linha) => boolean> = []
                const u: Record<string, unknown> = {}
                u.eq = (c: string, v: unknown) => { fu.push((l) => l[c] === v); return u }
                u.then = (ok: (v: unknown) => unknown) => {
                    const cols = estado.ausentes[tabela] ?? []
                    const c = Object.keys(mudanca).find((k) => cols.includes(k))
                    if (c) return Promise.resolve({ data: null, error: { code: '42703', message: `column "${c}" does not exist` } }).then(ok)
                    estado.escritas.push(`update:${tabela}:${Object.keys(mudanca).filter((k) => k !== 'updated_at').sort().join(',')}`)
                    for (const l of (estado.db[tabela] ?? []).filter((x) => fu.every((f) => f(x)))) Object.assign(l, mudanca)
                    return Promise.resolve({ data: null, error: null }).then(ok)
                }
                return u
            }
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
            return q
        },
    }
}

jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async (_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) => {
        if (!estado.chamador) { res.status(401).json({ error: 'Unauthorized' }); return null }
        return estado.chamador
    },
}))
jest.mock('@/lib/permissao-do-modulo', () => ({
    podeVerModulo: async (c: Linha) => c.role === 'admin' || c.ve === true,
    podeEditarModulo: async (c: Linha) => c.role === 'admin' || c.edita === true,
}))

/* eslint-disable @typescript-eslint/no-require-imports */
type Rota = (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rota = (p: string) => require(p).default as Rota
const rotaCep = rota('@/pages/api/fiscal/consulta/cep')
const rotaCnpj = rota('@/pages/api/fiscal/consulta/cnpj')
const rotaEmpresa = rota('@/pages/api/fiscal/cadastro/empresa')
const rotaCategorias = rota('@/pages/api/fiscal/cadastro/categorias')
const rotaProdutos = rota('@/pages/api/fiscal/cadastro/produtos')
const rotaPainel = rota('@/pages/api/fiscal/cadastro/painel')
const rotaRascunhos = rota('@/pages/api/fiscal/nfe/rascunhos/index')
const { limparConsultaPublica, BUSCAS_POR_MINUTO } = require('@/lib/fiscal/consulta-publica-servidor')
const { coletarDados } = require('@/lib/sped/sped-servidor')
const { lerEmitente } = require('@/lib/nfe/nfe-servidor')
/* eslint-enable @typescript-eslint/no-require-imports */
import { montarRascunho } from '@/utils/nfe/rascunho-da-nfe'
import { gerarXmlDoRascunho } from '@/utils/nfe/xml-da-nfe'
import { lerNotaDeSaida } from '@/utils/sped/nfe-de-saida'
import { dados, CLIENTE_SP } from './fixtures/nfe-rascunho-ficticio'

async function chamar(r0: Rota, method: string, body?: unknown, query: Linha = {}) {
    const r = { status: 0, corpo: undefined as unknown as Linha }
    const res = { status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    await r0({ method, body, query, cookies: {} } as unknown as NextApiRequest, res)
    return r
}

const ADMIN = { user_id: 'u-admin', tenant_id: T, role: 'admin', is_super_admin: false }
const FISCAL_EDITA = { user_id: 'u-fiscal', tenant_id: T, role: 'seller', is_super_admin: false, ve: true, edita: true }
const fetchFingido = jest.fn()

const PRODUTO_SEM_NCM: Linha = { id: PROD, tenant_id: T, code: 'IA-7', name: 'Janela de correr PVC', unit: 'UN', product_type: 'PRODUZIDO', gtin: null, section_id: CAT, deleted_at: null,
    ncm_code: null, cest: null, origem_mercadoria: null, unidade_fiscal: null, cst_icms: null, cst_ipi: null, ipi_enquadramento: null, cst_pis_cofins: null, cst_ibs_cbs_code: '000', cclass_trib: '000001' }
const CATEGORIA_VAZIA: Linha = { id: CAT, tenant_id: T, name: 'Janelas', ncm_code: null, cest: null, origem_mercadoria: null, unidade_fiscal: null, cst_icms: null, cst_ipi: null, ipi_enquadramento: null, cst_pis_cofins: null, cst_ibs_cbs_code: null, cclass_trib: null }
const CLASSIFICACAO = { ncm_code: '39252000', origem_mercadoria: 0, unidade_fiscal: 'UN', cst_icms: '00', cst_ipi: '50', ipi_enquadramento: '999', cst_pis_cofins: '01' }

function popular() {
    estado.escritas = []
    estado.ausentes = {}
    estado.chamador = ADMIN
    limparConsultaPublica()
    fetchFingido.mockReset()
    global.fetch = fetchFingido as unknown as typeof fetch
    estado.db = {
        tenants: [{ id: T, name: 'Esquadrias Ficticias Ltda', cnpj_cpf: '11.222.333/0001-81', cep: '90010-000', street: 'Rua das Esquadrias', number: '100', complement: null, neighborhood: 'Centro', city: 'Porto Alegre', state_code: 'RS', phone: '5133330000', email: 'fiscal@ficticia.com.br' }],
        tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO', inscricao_estadual: '2243658792', state_code: 'RS', cnae_code: '2512800', crt_do_simples_hibrido: null }],
        sped_configuracao: [{ tenant_id: T, cod_mun: '4314902', inscricao_municipal: '12345', fantasia: 'Ficticia' }],
        product_sections: [{ ...CATEGORIA_VAZIA }, { ...CATEGORIA_VAZIA, id: CAT_OUTRO, tenant_id: OUTRO, name: 'Portas de outra empresa' }],
        products: [{ ...PRODUTO_SEM_NCM }],
        customers: [{ id: CLIENTE, tenant_id: T, name: 'Construtora Ficticia S.A.', document: '11.444.777/0001-61', is_pj: true, customer_type: 'PJ', ie: '110042490114', ind_ie_dest: 1, is_icms_contributor: true,
            email: 'fiscal@construtora-ficticia.com.br', street: 'Avenida Paulista', number: '1000', complement: null, neighborhood: 'Bela Vista', city: 'São Paulo', codigo_municipio_ibge: '3550308', state_code: 'SP', cep: '01310-100', is_active: true, status: 'ACTIVE' }],
        sales: [{ id: VENDA, tenant_id: T, sale_code: 'VEN-0042', sale_date: '2026-12-20', created_at: '2026-12-20T10:00:00Z', status: 'COMPLETED', final_value: 3000, payment_method: 'PIX', freight_mode: 'FOB', customer_id: CLIENTE }],
        sale_items: [{ id: 'si-1', sale_id: VENDA, product_id: PROD, service_id: null, description: null, quantity: 2, unit_price: 1500, discount: 0, freight_allocated_value: 0, accessories_allocated_value: 0, tax_breakdown: null, created_at: '2026-12-20T10:00:00Z' }],
        cash_entries: [], pending_receivables: [], fiscal_nfe_configuracao: [{ tenant_id: T, serie: 1, proximo_numero: 501 }], fiscal_nfe_rascunho: [],
    }
}
/** O embed do produto com a categoria, como o PostgREST devolve (a linha da categoria dentro do produto, o produto dentro do item). */
function embutir() {
    const cat = (id: unknown) => estado.db.product_sections.find((c) => c.id === id) ?? null
    for (const p of estado.db.products) p.product_sections = cat(p.section_id)
    for (const i of estado.db.sale_items) i.products = estado.db.products.find((p) => p.id === i.product_id) ?? null
}
beforeEach(popular)

const resposta = (status: number, corpo: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo })
const VIACEP_PAULISTA = { cep: '01310-100', logradouro: 'Avenida Paulista', complemento: 'de 612 a 1510 - lado par', bairro: 'Bela Vista', localidade: 'São Paulo', uf: 'SP', ibge: '3550308', gia: '1004', ddd: '11', siafi: '7107' }

describe('a busca do CEP', () => {
    it('preenche o código IBGE; só o CEP vai ao provedor; a segunda busca vem do cache', async () => {
        fetchFingido.mockResolvedValue(resposta(200, VIACEP_PAULISTA))
        const r = await chamar(rotaCep, 'GET', undefined, { cep: '01310-100' })
        expect(r.status).toBe(200)
        expect(r.corpo.endereco).toEqual({ cep: '01310-100', logradouro: 'Avenida Paulista', complemento: 'de 612 a 1510 - lado par', bairro: 'Bela Vista', municipio: 'São Paulo', uf: 'SP', codigoMunicipio: '3550308' })
        expect(fetchFingido.mock.calls[0][0]).toBe('https://viacep.com.br/ws/01310100/json/')
        expect(fetchFingido.mock.calls[0][1]).not.toHaveProperty('body')
        await chamar(rotaCep, 'GET', undefined, { cep: '01310100' })
        expect(fetchFingido).toHaveBeenCalledTimes(1)
    })
    it('o IBGE de outra UF na resposta não é aceito (fica ausente para a pessoa preencher)', async () => {
        fetchFingido.mockResolvedValue(resposta(200, { ...VIACEP_PAULISTA, ibge: '4314902' }))
        expect((await chamar(rotaCep, 'GET', undefined, { cep: '01310100' })).corpo.endereco).toMatchObject({ uf: 'SP', codigoMunicipio: null })
    })
    it('CEP inexistente é 404; provedor fora do ar é 502 com a frase, e a falha não fica no cache', async () => {
        fetchFingido.mockResolvedValueOnce(resposta(200, { erro: 'true' }))
        expect(await chamar(rotaCep, 'GET', undefined, { cep: '99999999' })).toMatchObject({ status: 404, corpo: { error: expect.stringMatching(/não foi encontrado/) } })
        fetchFingido.mockRejectedValueOnce(new TypeError('fetch failed'))
        expect(await chamar(rotaCep, 'GET', undefined, { cep: '01310100' })).toEqual({ status: 502, corpo: { error: 'O serviço de CEP (ViaCEP) fora do ar: preencha à mão' } })
        fetchFingido.mockResolvedValueOnce(resposta(200, VIACEP_PAULISTA))
        expect((await chamar(rotaCep, 'GET', undefined, { cep: '01310100' })).status).toBe(200)
    })
    it('o provedor que não responde a tempo é abortado (timeout)', async () => {
        fetchFingido.mockImplementation((_u: string, o: { signal: AbortSignal }) => new Promise((_ok, falha) => o.signal.addEventListener('abort', () => falha(Object.assign(new Error('abortado'), { name: 'AbortError' })))))
        jest.useFakeTimers()
        const p = chamar(rotaCep, 'GET', undefined, { cep: '01310100' })
        await jest.advanceTimersByTimeAsync(5001)
        jest.useRealTimers()
        expect(await p).toEqual({ status: 502, corpo: { error: 'O serviço de CEP (ViaCEP) não respondeu em 5 s: preencha à mão' } })
    })
    it('sem sessão é 401; CEP torto é 400 sem sair; o excesso por minuto é 429', async () => {
        estado.chamador = null
        expect((await chamar(rotaCep, 'GET', undefined, { cep: '01310100' })).status).toBe(401)
        estado.chamador = ADMIN
        expect((await chamar(rotaCep, 'GET', undefined, { cep: '0131' })).status).toBe(400)
        expect(fetchFingido).not.toHaveBeenCalled()
        fetchFingido.mockResolvedValue(resposta(200, VIACEP_PAULISTA))
        for (let i = 0; i < BUSCAS_POR_MINUTO; i++) expect((await chamar(rotaCep, 'GET', undefined, { cep: '01310100' })).status).toBe(200)
        expect((await chamar(rotaCep, 'GET', undefined, { cep: '01310100' })).status).toBe(429)
    })
})

describe('a busca do CNPJ', () => {
    it('o CNPJ inválido é recusado antes de sair para o provedor', async () => {
        expect(await chamar(rotaCnpj, 'GET', undefined, { cnpj: '11.444.777/0001-62' })).toMatchObject({ status: 400 })
        expect(fetchFingido).not.toHaveBeenCalled()
    })
    it('a razão social e o endereço vêm da base pública; sem o IBGE na resposta, completa pelo CEP', async () => {
        fetchFingido.mockImplementation(async (u: string) => u.includes('brasilapi')
            ? resposta(200, { razao_social: 'CONSTRUTORA FICTICIA S.A.', nome_fantasia: 'FICTICIA', cep: '01310100', descricao_tipo_de_logradouro: 'AVENIDA', logradouro: 'PAULISTA', numero: '1000', complemento: 'SALA 1', bairro: 'BELA VISTA', municipio: 'SAO PAULO', uf: 'SP', cnae_fiscal: 4120400, codigo_municipio: 7107 })
            : resposta(200, VIACEP_PAULISTA))
        const r = await chamar(rotaCnpj, 'GET', undefined, { cnpj: '11444777000161' })
        expect(r.status).toBe(200)
        expect(r.corpo.empresa).toEqual({ razaoSocial: 'CONSTRUTORA FICTICIA S.A.', fantasia: 'FICTICIA', cep: '01310-100', logradouro: 'AVENIDA PAULISTA', numero: '1000', complemento: 'SALA 1', bairro: 'BELA VISTA', municipio: 'SAO PAULO', uf: 'SP', codigoMunicipio: '3550308', cnae: '4120400' })
        expect(fetchFingido.mock.calls.map((c) => c[0])).toEqual(['https://brasilapi.com.br/api/cnpj/v1/11444777000161', 'https://viacep.com.br/ws/01310100/json/'])
    })
})

describe('a empresa emitente', () => {
    it('lê as colunas de sempre, com o que falta (nada, aqui)', async () => {
        const r = await chamar(rotaEmpresa, 'GET')
        expect(r.status).toBe(200)
        expect(r.corpo).toMatchObject({ crt: 3, faltas: [], emitente: { cnpj: '11.222.333/0001-81', ie: '2243658792', codigoMunicipio: '4314902', inscricaoMunicipal: '12345', cnae: '2512800' } })
    })
    it('CNPJ inválido e IE inválida para a UF são recusados, e nada é gravado', async () => {
        const r = await chamar(rotaEmpresa, 'PUT', { cnpj: '11.222.333/0001-82', ie: '110042490114' })
        expect(r.status).toBe(400)
        expect(r.corpo.erros).toEqual(['cnpj: 11.222.333/0001-82 não confere pelos dígitos verificadores', 'ie: IE de RS: tem 12 dígitos, e a IE da UF tem 10'])
        expect(estado.escritas).toEqual([])
    })
    it('o válido grava cada campo na sua tabela de sempre; o tenant do corpo é recusado', async () => {
        expect((await chamar(rotaEmpresa, 'PUT', { tenant_id: OUTRO })).corpo).toMatchObject({ erros: ['campo desconhecido: tenant_id'] })
        const r = await chamar(rotaEmpresa, 'PUT', { uf: 'SP', ie: '110.042.490.114', codigoMunicipio: '3550308', cep: '01310100', inscricaoMunicipal: '' })
        expect(r.status).toBe(200)
        expect(estado.escritas).toEqual(['update:tenants:cep,state_code', 'update:tenant_settings:inscricao_estadual', 'upsert:sped_configuracao'])
        expect(estado.db.sped_configuracao[0]).toMatchObject({ cod_mun: '3550308', inscricao_municipal: null })
        expect(r.corpo).toMatchObject({ faltas: [], emitente: { uf: 'SP', cep: '01310-100' } })
    })
    it('o IBGE de outra UF é recusado; o CRT do híbrido é 1 ou 2', async () => {
        expect((await chamar(rotaEmpresa, 'PUT', { codigoMunicipio: '3550308' })).corpo.erros).toEqual(['codigoMunicipio: o código IBGE 3550308 não é de município de RS (começaria por 43)'])
        expect((await chamar(rotaEmpresa, 'PUT', { crtDoSimplesHibrido: 3 })).status).toBe(400)
        estado.db.tenant_settings[0].tax_regime = 'SIMPLES_HIBRIDO'
        expect((await chamar(rotaEmpresa, 'GET')).corpo).toMatchObject({ crt: null, faltas: [{ campo: 'CRT' }] })
        expect((await chamar(rotaEmpresa, 'PUT', { crtDoSimplesHibrido: 2 })).corpo).toMatchObject({ crt: 2, faltas: [] })
    })
    it('só o administrador da conta grava a empresa; quem edita o Fiscal lê', async () => {
        estado.chamador = FISCAL_EDITA
        expect((await chamar(rotaEmpresa, 'GET')).status).toBe(200)
        expect(await chamar(rotaEmpresa, 'PUT', { fone: '5133330001' })).toMatchObject({ status: 403 })
        expect(estado.escritas).toEqual([])
    })
    it('sem a migração (a coluna do CRT ainda não existe), a leitura não quebra: o híbrido fica sem resposta', async () => {
        estado.ausentes = { tenant_settings: ['crt_do_simples_hibrido'] }
        estado.db.tenant_settings[0].tax_regime = 'SIMPLES_HIBRIDO'
        expect(await chamar(rotaEmpresa, 'GET')).toMatchObject({ status: 200, corpo: { crt: null } })
    })
})

describe('a categoria e o produto', () => {
    it('a categoria de outra empresa é 404 e nada é gravado; o NCM torto é 400', async () => {
        expect(await chamar(rotaCategorias, 'PUT', { id: CAT_OUTRO, valores: { ncm_code: '39252000' } })).toMatchObject({ status: 404 })
        expect((await chamar(rotaCategorias, 'PUT', { id: CAT, valores: { ncm_code: '3925200' } })).status).toBe(400)
        expect(estado.escritas).toEqual([])
    })
    it('o produto novo herda da categoria, sobrescreve, e volta a herdar com o vazio', async () => {
        expect((await chamar(rotaCategorias, 'PUT', { id: CAT, valores: CLASSIFICACAO })).status).toBe(200)
        embutir()
        let p = (await chamar(rotaProdutos, 'GET')).corpo.produtos as Array<{ efetiva: Record<string, { valor: unknown; origem: unknown }> }>
        expect([p[0].efetiva.ncm_code, p[0].efetiva.cst_icms]).toEqual([{ valor: '39252000', origem: 'CATEGORIA' }, { valor: '00', origem: 'CATEGORIA' }])
        expect((await chamar(rotaProdutos, 'PUT', { id: PROD, valores: { ncm_code: '7610.10.00' } })).status).toBe(200)
        embutir()
        p = (await chamar(rotaProdutos, 'GET')).corpo.produtos as typeof p
        expect(p[0].efetiva.ncm_code).toEqual({ valor: '76101000', origem: 'PRODUTO' })
        await chamar(rotaProdutos, 'PUT', { id: PROD, valores: { ncm_code: '' } })
        embutir()
        expect(((await chamar(rotaProdutos, 'GET')).corpo.produtos as typeof p)[0].efetiva.ncm_code).toEqual({ valor: '39252000', origem: 'CATEGORIA' })
    })
    it('o par do IBS/CBS do produto não é gravado pela tela fiscal (é o da ficha, que deriva a redução do preço)', async () => {
        expect((await chamar(rotaProdutos, 'PUT', { id: PROD, valores: { cst_ibs_cbs_code: '000', cclass_trib: '000001' } })).status).toBe(400)
        expect(estado.escritas).toEqual([])
    })
    it('sem a migração, gravar na categoria é 409 com o aviso; a lista dos produtos cai para o produto sozinho', async () => {
        estado.ausentes = { product_sections: ['ncm_code', 'cest', 'origem_mercadoria', 'unidade_fiscal', 'cst_icms', 'cst_ipi', 'ipi_enquadramento', 'cst_pis_cofins', 'cst_ibs_cbs_code', 'cclass_trib'] }
        expect(await chamar(rotaCategorias, 'PUT', { id: CAT, valores: CLASSIFICACAO })).toMatchObject({ status: 409, corpo: { error: expect.stringMatching(/20261231000400/) } })
        embutir()
        expect(await chamar(rotaProdutos, 'GET')).toMatchObject({ status: 200, corpo: { categoriaAusente: true } })
    })
})

describe('a NF-e do #652 lê o cadastro novo', () => {
    const pendenciasDoItem = async () => {
        embutir()
        const r = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        expect(r.status).toBe(200)
        return ((r.corpo.lista as Array<{ campo: string }>).map((x) => x.campo)).filter((c) => c.startsWith('Item 1'))
    }
    it('o NCM, a origem e os CSTs da categoria entram no item: as pendências deles somem quando a categoria é preenchida', async () => {
        const antes = await pendenciasDoItem()
        expect(antes).toEqual(expect.arrayContaining(['Item 1 · NCM', 'Item 1 · orig', 'Item 1 · CST ICMS', 'Item 1 · CST PIS/COFINS']))
        estado.db.fiscal_nfe_rascunho = []
        await chamar(rotaCategorias, 'PUT', { id: CAT, valores: CLASSIFICACAO })
        const depois = await pendenciasDoItem()
        expect(depois.filter((c) => /NCM|orig|CST ICMS|CST PIS|CST IPI|cEnq/.test(c))).toEqual([])
    })
    it('o rascunho guarda de onde veio cada campo e o CFOP da regra (6101: produção própria a contribuinte de outra UF)', async () => {
        await chamar(rotaCategorias, 'PUT', { id: CAT, valores: CLASSIFICACAO })
        embutir()
        const r = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        const it0 = (r.corpo.rascunho as { itens: Array<Linha> }).itens[0]
        expect([it0.ncm, it0.cfop, it0.cfopOrigem]).toEqual(['39252000', '6101', { tipo: 'REGRA', descricao: 'Venda de produção do estabelecimento' }])
        const dadosGravados = estado.db.fiscal_nfe_rascunho[0].dados as { venda: { itens: Array<{ produto: { origemDosCampos: Linha; categoria: string } }> } }
        expect(dadosGravados.venda.itens[0].produto).toMatchObject({ categoria: 'Janelas', origemDosCampos: { ncm_code: 'CATEGORIA', cclass_trib: 'PRODUTO' } })
    })
    it('sem a migração da categoria, o rascunho continua sendo montado (nada herdado, a pendência fica): não é 409', async () => {
        estado.ausentes = { product_sections: ['ncm_code', 'cest', 'origem_mercadoria', 'unidade_fiscal', 'cst_icms', 'cst_ipi', 'ipi_enquadramento', 'cst_pis_cofins', 'cst_ibs_cbs_code', 'cclass_trib'] }
        expect(await pendenciasDoItem()).toContain('Item 1 · NCM')
    })
})

describe('o SPED lê os mesmos campos', () => {
    it('0000/0005: a empresa do SPED é o emitente da NF-e, campo a campo; 0200: o NCM herdado da categoria', async () => {
        await chamar(rotaCategorias, 'PUT', { id: CAT, valores: { ...CLASSIFICACAO, cest: '1001700' } })
        embutir()
        Object.assign(estado.db, {
            estoque_item: [], estoque_item_fiscal: [], estoque_item_fornecedor: [], estoque_fechamento: [], estoque_nota: [], sped_nota_saida: [], sped_geracao: [], sped_declaracao_sem_saidas: [],
            estoque_baixa: [{ id: 'b-1', tenant_id: T, sale_id: VENDA, data: '2026-12-10', geracao: 1 }],
            estoque_movimento: [],
        })
        const d = await coletarDados(T, '2026-12', '0')
        const e = await lerEmitente(T)
        expect(d.empresa).toEqual({ nome: e.razaoSocial, cnpj: e.cnpj, uf: e.uf, ie: e.ie, cep: e.cep, logradouro: e.logradouro, numero: e.numero, complemento: e.complemento, bairro: e.bairro, fone: e.fone, email: 'fiscal@ficticia.com.br' })
        expect(d.config.codMun).toBe(e.codigoMunicipio)
        expect(d.config.inscricaoMunicipal).toBe(e.inscricaoMunicipal)
        expect(d.itens.find((i: { codigo: string }) => i.codigo === PROD)).toMatchObject({ ncm: '39252000', cest: '1001700' })
    })
    it('0150: o destinatário que o SPED lê do XML da nota é o cadastro do cliente (CNPJ, IE, município e UF)', () => {
        const r = montarRascunho(dados(), { indPres: 9 }, '2026-12-29')
        expect(r.pendencias).toEqual([])
        const x = gerarXmlDoRascunho(r.rascunho, r.pendencias, '22222222-2222-4222-8222-222222222222', '2026-12-29T10:00:00-03:00')
        if (!('xml' in x)) throw new Error('sem XML')
        const chave = /Id="NFe(\d{44})"/.exec(x.xml)![1]
        const autorizada = `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">${x.xml.replace(/^<\?xml[^>]*>/, '')}<protNFe versao="4.00"><infProt><tpAmb>2</tpAmb><chNFe>${chave}</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>`
        const lida = lerNotaDeSaida(autorizada, '11222333000181')
        if (!('nota' in lida)) throw new Error('motivo' in lida ? String(lida.motivo) : 'nao lida')
        expect(lida.nota.destinatario).toMatchObject({ cnpj: '11444777000161', ie: CLIENTE_SP.ie, codMun: CLIENTE_SP.codigoMunicipio, uf: CLIENTE_SP.uf, indIEDest: '1' })
    })
})

describe('o painel "Pronto para emitir"', () => {
    it('a empresa completa, o cliente completo e o produto que falta, com o motivo', async () => {
        embutir()
        const r = await chamar(rotaPainel, 'GET')
        expect(r.status).toBe(200)
        expect(r.corpo).toMatchObject({ empresa: { completa: true }, clientes: { total: 1, completos: 1, percentual: 100 }, produtos: { total: 1, completos: 0, percentual: 0 }, pronto: false })
        expect((r.corpo.produtos as { pendentes: Array<{ faltas: string[] }> }).pendentes[0].faltas).toEqual(['NCM', 'origem da mercadoria', 'unidade tributável', 'CST do ICMS', 'CST do PIS/COFINS', 'CST do IPI', 'enquadramento do IPI'])
        await chamar(rotaCategorias, 'PUT', { id: CAT, valores: CLASSIFICACAO })
        embutir()
        expect((await chamar(rotaPainel, 'GET')).corpo).toMatchObject({ produtos: { completos: 1, percentual: 100 }, pronto: true })
    })
    it('o cliente sem o indIEDest é pendente (sem padrão)', async () => {
        estado.db.customers[0].ind_ie_dest = null
        embutir()
        expect((await chamar(rotaPainel, 'GET')).corpo).toMatchObject({ clientes: { completos: 0, pendentes: [{ faltas: ['falta o indicador de IE do cliente: contribuinte (1), isento (2) ou não contribuinte (9)'] }] } })
    })
})
