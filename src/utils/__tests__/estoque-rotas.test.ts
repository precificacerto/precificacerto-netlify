/**
 * @jest-environment node
 *
 * AS ROTAS DO ESTOQUE (dono do produto, 28/12/2026): a importação EM LOTE (a prévia de cada nota com o status — pronta, itens a ligar,
 * duplicada, inválida — e a confirmação das prontas), a LIGAÇÃO na primeira vez (ligada uma vez, a nota seguinte entra sozinha), a ENTRADA
 * MANUAL (origem manual, o custo pela mesma matriz) e a BAIXA na finalização da obra (`estoque_finalizar_obra` com a data, os itens e as
 * pendências). O banco fingido guarda as linhas e simula as funções; os XMLs são fictícios.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chaveFicticia, nfeFicticia } from './fixtures/nfe-ficticia'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const OUTRO = '14363adf-0000-4000-8000-000000000002'
const VENDA = '11111111-1111-4111-8111-111111111111'
const CNPJ_EMPRESA = '99999999000191'
const estado = {
    db: {} as Record<string, Linha[]>,
    rpcs: [] as Array<{ nome: string; args: Linha }>,
    semFuncoes: false,
    chamador: { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false } as Linha | null,
}
let ids = 0
const novoId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`

function cliente() {
    return {
        rpc: (nome: string, args: Linha) => {
            estado.rpcs.push({ nome, args })
            if (estado.semFuncoes) return Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } })
            if (nome === 'estoque_registrar_nota') return Promise.resolve(registrarNota(args))
            if (nome === 'estoque_registrar_nota_com_financeiro') return Promise.resolve(registrarComFinanceiro(args))
            if (nome === 'estoque_finalizar_obra') return Promise.resolve({ data: { baixa_id: 'b', geracao: 1, ja_existia: false, movimentos: (args.p_itens as unknown[]).length, pendencias: (args.p_pendencias as unknown[]).length }, error: null })
            if (nome === 'estoque_reabrir_obra') return Promise.resolve({ data: { baixa_id: 'b', estornos: 1 }, error: null })
            return Promise.resolve({ data: null, error: { code: 'PGRST202', message: nome } })
        },
        from: (tabela: string) => {
            const filtros: Array<[string, string, unknown]> = []
            const q: Record<string, unknown> = {}
            const rodar = () => {
                const casa = (l: Linha) => filtros.every(([tipo, c, v]) => tipo === 'in' ? (v as unknown[]).includes(l[c]) : tipo === 'is' ? l[c] == v : tipo === 'lte' ? String(l[c]) <= String(v) : l[c] === v)
                return Promise.resolve({ data: (estado.db[tabela] ?? []).filter(casa), error: null })
            }
            for (const m of ['select', 'order', 'range', 'not']) q[m] = () => q
            q.eq = (c: string, v: unknown) => { filtros.push(['eq', c, v]); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push(['in', c, v]); return q }
            q.is = (c: string, v: unknown) => { filtros.push(['is', c, v]); return q }
            q.lte = (c: string, v: unknown) => { filtros.push(['lte', c, v]); return q }
            q.single = () => rodar().then((r) => ({ data: (r.data as Linha[])[0] ?? null, error: null as unknown }))
            q.maybeSingle = q.single
            q.upsert = () => Promise.resolve({ error: null })
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
            return q
        },
    }
}

/** A `estoque_registrar_nota` fingida: a idempotência pela chave, o fornecedor pelo CNPJ, o item novo, a ligação e o lote. */
function registrarNota(a: Linha) {
    const nota = a.p_nota as Linha & { fornecedor: Linha; itens: Array<Linha & { ligacao: Linha & { novo?: Linha } }> }
    const tenant = a.p_tenant
    const db = estado.db
    if (nota.chave && (db.estoque_nota ?? []).some((n) => n.tenant_id === tenant && n.chave === nota.chave)) return { data: null as unknown, error: { code: '23505', message: `nota ja importada: chave ${nota.chave}` } as unknown }
    let f = (db.estoque_fornecedor ??= []).find((x) => x.tenant_id === tenant && x.cnpj === nota.fornecedor.cnpj)
    if (!f) { f = { id: novoId(), tenant_id: tenant, cnpj: nota.fornecedor.cnpj }; db.estoque_fornecedor.push(f) }
    const notaId = novoId()
    ;(db.estoque_nota ??= []).push({ id: notaId, tenant_id: tenant, chave: nota.chave, numero: nota.numero, serie: nota.serie, origem: nota.origem, fornecedor: { cnpj: f.cnpj } })
    for (const it of nota.itens) {
        let item = (db.estoque_item ??= []).find((x) => x.id === it.ligacao.item_id)
        if (it.ligacao.novo) { item = { id: novoId(), tenant_id: tenant, descricao: it.ligacao.novo.descricao, unidade_estoque: it.ligacao.novo.unidade_estoque, codigo_ligado: it.ligacao.novo.codigo_ligado ?? null }; db.estoque_item.push(item) }
        if (!(db.estoque_item_fornecedor ??= []).some((l) => l.fornecedor_id === f!.id && l.codigo_fornecedor === it.codigo_fornecedor)) {
            db.estoque_item_fornecedor.push({ tenant_id: tenant, fornecedor_id: f.id, codigo_fornecedor: it.codigo_fornecedor, unidade_comercial: it.unidade_comercial, fator_conversao: it.fator_conversao,
                item: { id: item!.id, descricao: item!.descricao, unidade_estoque: item!.unidade_estoque } })
        }
    }
    return { data: { nota_id: notaId, lotes: nota.itens.length } as unknown, error: null as unknown }
}

/**
 * A `estoque_registrar_nota_com_financeiro` fingida: recusa sem o modo, chama a da nota e grava o aceite, os lançamentos e as ligações. A
 * atomicidade de verdade (a falha no meio desfaz tudo) é do banco e está provada no harness (scripts/harness/contas-a-pagar-da-nota, caso 5).
 */
function registrarComFinanceiro(a: Linha) {
    const f = a.p_financeiro as Linha & { parcelas?: Array<Linha> }
    if (!f || (f.modo !== 'CONTAS_A_PAGAR' && f.modo !== 'SEM_FINANCEIRO')) return { data: null as unknown, error: { code: '22023', message: 'a nota precisa da condicao de pagamento' } as unknown }
    const r = registrarNota(a)
    if (r.error) return r
    const notaId = (r.data as Linha).nota_id as string
    const db = estado.db
    ;(db.estoque_nota_financeiro ??= []).push({ nota_id: notaId, tenant_id: a.p_tenant, modo: f.modo, valor_a_pagar: f.valor_a_pagar ?? null, motivo: f.motivo ?? null })
    for (const [i, p] of (f.parcelas ?? []).entries()) {
        const id = novoId()
        ;(db.cash_entries ??= []).push({ id, tenant_id: a.p_tenant, type: 'EXPENSE', amount: p.valor, due_date: p.vencimento, description: p.descricao, origin_type: 'ESTOQUE_NOTA', origin_id: notaId, payment_method: f.forma })
        ;(db.estoque_nota_parcela ??= []).push({ tenant_id: a.p_tenant, nota_id: notaId, cash_entry_id: id, parcela: i + 1, de: f.parcelas!.length, duplicata: p.duplicata ?? null })
    }
    return { data: { ...(r.data as Linha), contas: (f.parcelas ?? []).length } as unknown, error: null as unknown }
}

jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async (_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) => {
        if (!estado.chamador) { res.status(401).json({ error: 'Unauthorized' }); return null }
        return estado.chamador
    },
}))
const materiais = jest.fn()
const barras = jest.fn()
jest.mock('@/lib/atendimentos-ia/relatorio-de-materiais-servidor', () => ({ coletarMateriais: (...a: unknown[]) => materiais(...a) }))
jest.mock('@/lib/atendimentos-ia/barras-do-pedido-servidor', () => ({ coletarBarras: (...a: unknown[]) => barras(...a) }))

/* eslint-disable @typescript-eslint/no-require-imports */
type Rota = (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const previa = require('@/pages/api/estoque/notas/previa').default as Rota
const confirmar = require('@/pages/api/estoque/notas/confirmar').default as Rota
const manual = require('@/pages/api/estoque/notas/manual').default as Rota
const finalizar = require('@/pages/api/producao/pcp/finalizar-producao').default as Rota
const baixaPrevia = require('@/pages/api/producao/pcp/baixa-previa').default as Rota
/* eslint-enable @typescript-eslint/no-require-imports */

async function chamar(r0: Rota, method: string, body?: unknown, query: Linha = {}) {
    const r = { status: 0, corpo: undefined as unknown as Linha }
    const res = { status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    await r0({ method, body, query, cookies: {} } as unknown as NextApiRequest, res)
    return r
}
type Previa = { arquivo: string; status: string; motivo: string | null; aLigar: Linha[]; itens: Array<Linha & { estoque: Linha | null; valorLiquido: number }> }

const ITEM_P10 = { codigo: 'P-10', quantidade: 10, valorProduto: 1000, icms: { cst: '00', valor: 120 }, pis: { cst: '01', valor: 16.5 }, cofins: { cst: '01', valor: 76 } }
const xml = (numero: number, cnpj = '11111111000191', destinatario = CNPJ_EMPRESA) => nfeFicticia({ numero, cnpj, destinatario, itens: [ITEM_P10] })
/** O aceite da nota fictícia (vNF R$ 1,00): uma parcela de boleto, na matéria-prima. */
const aceite = (numero: number, cnpj = '11111111000191') => ({ chave: chaveFicticia(cnpj, numero), modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: 'Matéria Prima - Base dos produtos', parcelas: [{ vencimento: '2026-12-31', valor: 1 }] })

beforeEach(() => {
    ids = 0
    estado.rpcs = []
    estado.semFuncoes = false
    estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
    estado.db = {
        tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO' }],
        tenants: [{ id: T, cnpj_cpf: '99.999.999/0001-91' }],
        user_module_permissions: [],
    }
})

describe('a importação EM LOTE', () => {
    it('3 XMLs — 1 pronto, 1 duplicado (a chave já importada), 1 inválido (não é NF-e) — cada um com o status e o motivo; nada é gravado', async () => {
        estado.db.estoque_fornecedor = [{ id: 'F', tenant_id: T, cnpj: '11111111000191' }]
        estado.db.estoque_item_fornecedor = [{ tenant_id: T, fornecedor_id: 'F', codigo_fornecedor: 'P-10', unidade_comercial: 'BR', fator_conversao: 6, item: { id: 'I1', descricao: 'PERFIL', unidade_estoque: 'M' } }]
        estado.db.estoque_nota = [{ tenant_id: T, chave: chaveFicticia('11111111000191', 2), numero: '2', serie: '1', fornecedor: { cnpj: '11111111000191' } }]
        const r = await chamar(previa, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1) }, { nome: 'b.xml', texto: xml(2) }, { nome: 'c.xml', texto: '<html><body>não é nota</body></html>' }] })
        expect(r.status).toBe(200)
        const p = r.corpo.previas as Previa[]
        expect(p.map((x) => [x.arquivo, x.status, x.motivo])).toEqual([
            ['a.xml', 'PRONTA', null],
            ['b.xml', 'DUPLICADA', `a chave ${chaveFicticia('11111111000191', 2)} já foi importada`],
            ['c.xml', 'INVALIDA', 'não é uma NF-e: o elemento raiz é <html> (esperado nfeProc ou NFe)'],
        ])
        // a pronta já sai na unidade de estoque: 10 barras × 6 = 60 m, R$ 798,60 ÷ 60 (o PIS/COFINS é o do comprador: (1000 − ICMS 120) × 9,25%)
        expect(p[0].itens[0].valorLiquido).toBe(798.6)
        expect(p[0].itens[0].estoque).toEqual({ quantidade: 60, custoUnitario: 13.31 })
        expect(estado.rpcs).toEqual([])
    })
    it('a mesma chave duas vezes no MESMO lote: a segunda é duplicada; a nota para outro CNPJ é inválida', async () => {
        const r = await chamar(previa, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1) }, { nome: 'a-copia.xml', texto: xml(1) }, { nome: 'outro.xml', texto: xml(3, '11111111000191', '88888888000191') }] })
        const p = r.corpo.previas as Previa[]
        expect(p.map((x) => x.status)).toEqual(['ITENS_A_LIGAR', 'DUPLICADA', 'INVALIDA'])
        expect(p[2].motivo).toBe('a nota é para outro destinatário (CNPJ 88888888000191), não para esta empresa')
    })
    it('ITEM NOVO: aparece a ligar; ligado uma vez (criar item, fator), a nota grava; a SEGUNDA nota do mesmo fornecedor e código entra sozinha', async () => {
        let r = await chamar(previa, 'POST', { arquivos: [{ nome: 'n1.xml', texto: xml(10) }] })
        const p1 = (r.corpo.previas as Previa[])[0]
        expect([p1.status, p1.motivo]).toEqual(['ITENS_A_LIGAR', '1 item(ns) novo(s) a ligar'])
        expect(p1.aLigar).toEqual([{ cnpj: '11111111000191', fornecedor: 'FORNECEDOR FICTICIO & FILHOS LTDA', codigo: 'P-10', unidadeComercial: 'BR', descricao: 'ITEM FICTICIO P-10', ncm: '76042990', cest: null, ean: null }])
        const ligacao = { cnpj: '11111111000191', codigo: 'P-10', unidadeComercial: 'BR', fator: 6, novo: { descricao: 'PERFIL FICTICIO', ncm: '76042990', unidadeEstoque: 'M', codigoLigado: '9641' } }
        r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'n1.xml', texto: xml(10) }], ligacoes: [ligacao], condicoes: [aceite(10)] })
        expect(r.status).toBe(200)
        expect(r.corpo.gravadas).toEqual([{ arquivo: 'n1.xml', chave: chaveFicticia('11111111000191', 10), notaId: expect.any(String), lotes: 1, financeiro: 'CONTAS_A_PAGAR', contas: 1, vinculadas: 0 }])
        const corpo = estado.rpcs[0].args.p_nota as Linha & { itens: Linha[] }
        expect(estado.rpcs[0].args.p_tenant).toBe(T)
        expect(corpo).toMatchObject({ origem: 'XML', assinatura: 'NAO_VERIFICADA', regime: 'LUCRO_REAL', segmento: 'INDUSTRIALIZACAO', data_entrada: '2026-12-01' })
        expect(corpo.itens[0]).toMatchObject({ quantidade: 60, custo_unitario: 13.31, valor_liquido: 798.6, credito_icms: 120, credito_pis: 14.52, credito_cofins: 66.88, credito_ipi: 0,
            ligacao: { novo: { descricao: 'PERFIL FICTICIO', unidade_estoque: 'M', codigo_ligado: '9641', ncm: '76042990', cest: null, ean: null } } })
        // a segunda nota: sem ligação nenhuma no corpo, ela já é PRONTA e grava apontando o item criado
        r = await chamar(previa, 'POST', { arquivos: [{ nome: 'n2.xml', texto: xml(11) }] })
        expect((r.corpo.previas as Previa[])[0].status).toBe('PRONTA')
        r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'n2.xml', texto: xml(11) }], condicoes: [aceite(11)] })
        expect((r.corpo.gravadas as unknown[]).length).toBe(1)
        expect((estado.rpcs[1].args.p_nota as { itens: Linha[] }).itens[0].ligacao).toEqual({ item_id: (estado.db.estoque_item[0] as Linha).id })
    })
    it('a confirmação grava SÓ as prontas; as outras ficam pendentes com o motivo; o cliente não manda custo (campo a mais é recusado)', async () => {
        estado.db.estoque_nota = [{ tenant_id: T, chave: chaveFicticia('11111111000191', 2), numero: '2', serie: '1', fornecedor: { cnpj: '11111111000191' } }]
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'dup.xml', texto: xml(2) }, { nome: 'nova.xml', texto: xml(3) }] })
        expect(r.corpo).toEqual({ gravadas: [], pendentes: [
            { arquivo: 'dup.xml', status: 'DUPLICADA', motivo: `a chave ${chaveFicticia('11111111000191', 2)} já foi importada` },
            { arquivo: 'nova.xml', status: 'ITENS_A_LIGAR', motivo: '1 item(ns) novo(s) a ligar' }] })
        expect(estado.rpcs).toEqual([])
        const fora = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1) }], ligacoes: [], custo: 1 })
        expect([fora.status, fora.corpo.error]).toEqual([400, 'corpo: campo não aceito: custo.'])
        const comCusto = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1) }], ligacoes: [{ cnpj: '11111111000191', codigo: 'P-10', unidadeComercial: 'BR', fator: 1, itemId: novoId(), custoUnitario: 1 }] })
        expect([comCusto.status, comCusto.corpo.error]).toEqual([400, 'ligação 1: campo não aceito: custoUnitario.'])
    })
    it('login e o módulo stock (editar) conferidos no servidor; mais de 50 arquivos e o que não é .xml são recusados', async () => {
        estado.chamador = null
        expect((await chamar(previa, 'POST', { arquivos: [] })).status).toBe(401)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'vendedor', is_super_admin: false }
        expect((await chamar(previa, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1) }] })).status).toBe(403)
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'stock', can_edit: true }]
        expect((await chamar(previa, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1) }] })).status).toBe(200)
        const muitos = Array.from({ length: 51 }, (_, i) => ({ nome: `${i}.xml`, texto: '<a/>' }))
        expect((await chamar(previa, 'POST', { arquivos: muitos })).corpo.error).toBe('No máximo 50 arquivos por envio (vieram 51).')
        expect((await chamar(previa, 'POST', { arquivos: [{ nome: 'nota.pdf', texto: 'x' }] })).corpo.error).toBe('arquivos[0]: só arquivo .xml, sem pasta no nome.')
        expect((await chamar(previa, 'GET')).status).toBe(405)
    })
    it('SEM A MIGRAÇÃO: a confirmação responde 409 com o aviso nomeado, nunca 500', async () => {
        estado.semFuncoes = true
        estado.db.estoque_fornecedor = [{ id: 'F', tenant_id: T, cnpj: '11111111000191' }]
        estado.db.estoque_item_fornecedor = [{ tenant_id: T, fornecedor_id: 'F', codigo_fornecedor: 'P-10', unidade_comercial: 'BR', fator_conversao: 1, item: { id: 'I1', descricao: 'P', unidade_estoque: 'BR' } }]
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1) }], condicoes: [aceite(1)] })
        expect([r.status, r.corpo.error]).toEqual([409, 'As contas a pagar da nota ainda não estão no banco (migração 20261228000002, aplicada depois do merge): a nota não é gravada sem elas.'])
    })
})

describe('a ENTRADA MANUAL (nota em papel ou acerto)', () => {
    const corpo = (i: Linha = {}) => ({ cnpj: '22222222000191', razaoSocial: 'Papel Ficticio Ltda', uf: 'RS', numero: '77', serie: '1', emitidaEm: '2026-12-02', dataEntrada: '2026-12-03',
        itens: [{ itemId: '00000000-0000-4000-8000-0000000000aa', codigoFornecedor: 'V-1', unidadeComercial: 'UN', fator: 1, quantidade: 4, valorProduto: 100,
            icms: { cst: '00', valor: 12 }, pis: { cst: '01', valor: 1.65 }, cofins: { cst: '01', valor: 7.6 }, ...i }],
        valorTotal: 100, condicao: { modo: 'SEM_FINANCEIRO', motivo: 'acerto de inventário' } })
    it('cria o lote igual ao da nota, com a origem MANUAL, sem chave e sem XML, e o custo pela mesma matriz (Lucro Real)', async () => {
        estado.db.estoque_item = [{ id: '00000000-0000-4000-8000-0000000000aa', tenant_id: T, descricao: 'VEDACAO', unidade_estoque: 'UN' }]
        const r = await chamar(manual, 'POST', corpo())
        expect(r.status).toBe(200)
        const n = estado.rpcs[0].args.p_nota as Linha & { itens: Linha[] }
        expect(n).toMatchObject({ origem: 'MANUAL', chave: null, xml_sha256: null, assinatura: 'SEM_XML', numero: '77', data_entrada: '2026-12-03', emitida_em: '2026-12-02' })
        expect(n.itens[0]).toMatchObject({ quantidade: 4, valor_bruto: 100, credito_icms: 12, credito_pis: 1.45, credito_cofins: 6.69, valor_liquido: 79.86, custo_unitario: 19.965, ligacao: { item_id: '00000000-0000-4000-8000-0000000000aa' } })
    })
    it('o item de outra empresa, a data no futuro e o campo a mais são recusados sem gravar', async () => {
        estado.db.estoque_item = [{ id: '00000000-0000-4000-8000-0000000000aa', tenant_id: OUTRO, descricao: 'DE OUTRA', unidade_estoque: 'UN' }]
        expect((await chamar(manual, 'POST', corpo())).corpo.error).toBe('item 1: o item de estoque escolhido não existe nesta empresa')
        expect((await chamar(manual, 'POST', { ...corpo(), dataEntrada: '2999-01-01' })).corpo.error).toBe('Entrada: a data 01/01/2999 está no futuro.')
        expect((await chamar(manual, 'POST', corpo({ custoUnitario: 1 }))).corpo.error).toBe('item 1: campo não aceito: custoUnitario.')
        expect(estado.rpcs).toEqual([])
    })
})

describe('a BAIXA na finalização da obra', () => {
    beforeEach(() => {
        estado.db.sales = [{ id: VENDA, tenant_id: T, status: 'COMPLETED', is_active: true, budget_id: 'b' }]
        estado.db.sale_items = [{ sale_id: VENDA, description: null, products: { code: 'IA-7', name: 'Janela' } }]
        estado.db.orcamentista_orcamento = [{ id: 'O7', tenant_id: T, numero: 7, deleted_at: null }]
        estado.db.estoque_item = [
            { id: 'IP', tenant_id: T, descricao: 'PERFIL 9641', unidade_estoque: 'BR', codigo_ligado: '9641' },
            { id: 'IV', tenant_id: T, descricao: 'VIDRO', unidade_estoque: 'M2', codigo_ligado: 'VIN04' },
        ]
        materiais.mockResolvedValue({ itens: [{ id: 'it1', ordem: 1, calculo_id: 'calc-1', familia: 'PVC' }], itensSemCalculo: [], linhas: [], materiais: [
            { codigo: '9641', codigo_na_tabela: '9641', descricao: 'MARCO', unidade_compra: 'MT', consumo_item: 7.2, caminho: 'perfil', custo_bruto_material: 1, custo_liquido_material: 1 },
            { codigo: 'VIN04', codigo_na_tabela: 'VIN04', descricao: 'VIDRO 4', unidade_compra: 'M2', consumo_item: 2.5, caminho: 'vidro', custo_bruto_material: 1, custo_liquido_material: 1 },
            { codigo: '8432/WOLFF', codigo_na_tabela: '8432', descricao: 'CALCO', unidade_compra: 'UN', consumo_item: 8, caminho: 'insumo', custo_bruto_material: 1, custo_liquido_material: 1 },
        ] })
        const peca = { codigo: '9641', perfil: 'HF88/WOLFF', descricao: 'MARCO', corte: '45/45', posicao: null as string | null, comprimento_barra_mm: 6000, serra_mm: 5, item: 1, tipologia: 'DP-02', cor: 'BRANCO' }
        barras.mockResolvedValue({ calculados: [], itensSemCalculo: [], itensSemPecas: [], pecas: [{ ...peca, comprimento_mm: 2400, quantidade: 2 }, { ...peca, comprimento_mm: 1200, quantidade: 2 }] })
    })
    it('finalizar chama a função da obra + baixa com a DATA escolhida, o perfil em BARRAS inteiras, o vidro em m², o cálculo congelado e a pendência', async () => {
        const r = await chamar(finalizar, 'PUT', { vendaId: VENDA, finalizada: true, data: '2026-12-20' })
        expect(r.status).toBe(200)
        const c = estado.rpcs.find((x) => x.nome === 'estoque_finalizar_obra')!.args
        expect(c).toMatchObject({ p_tenant: T, p_por: 'u', p_venda: VENDA, p_data: '2026-12-20' })
        // 2 × 2400 + 2 × 1200 + serra = 7,22 m: duas barras de 6 m (FFD), nunca 7,2 m de consumo
        expect(c.p_itens).toEqual([{ item_id: 'IP', codigo: '9641', quantidade: 2 }, { item_id: 'IV', codigo: 'VIN04', quantidade: 2.5 }])
        expect(c.p_calculos).toEqual([{ orcamento_id: 'O7', numero: 7, orcamento_item_id: 'it1', calculo_id: 'calc-1' }])
        expect(c.p_pendencias).toEqual([{ codigo: '8432', descricao: 'CALCO', unidade: 'un', unidade_compra: 'UN', quantidade: 8, motivo: 'SEM_ITEM', detalhe: 'sem item de estoque ligado', plano: null }])
        expect(r.corpo.baixa).toEqual({ movimentos: 2, pendencias: 1, jaExistia: false })
    })
    it('o plano de barras é UM para a obra inteira (as peças de todas as precificações juntas): duas peças de 2,9 m de duas precificações cabem numa barra', async () => {
        estado.db.sale_items = [{ sale_id: VENDA, description: null, products: { code: 'IA-7', name: 'Janela' } }, { sale_id: VENDA, description: null, products: { code: 'IA-8', name: 'Porta' } }]
        estado.db.orcamentista_orcamento = [{ id: 'O7', tenant_id: T, numero: 7, deleted_at: null }, { id: 'O8', tenant_id: T, numero: 8, deleted_at: null }]
        materiais.mockResolvedValue({ itens: [], itensSemCalculo: [], linhas: [], materiais: [
            { codigo: '9641', codigo_na_tabela: '9641', descricao: 'MARCO', unidade_compra: 'MT', consumo_item: 2.9, caminho: 'perfil', custo_bruto_material: 1, custo_liquido_material: 1 }] })
        const peca = { codigo: '9641', perfil: 'HF88/WOLFF', descricao: 'MARCO', corte: '90/90', posicao: null as string | null, comprimento_barra_mm: 6000, serra_mm: 5, item: 1, tipologia: 'DP-02', cor: 'BRANCO', comprimento_mm: 2900, quantidade: 1 }
        barras.mockResolvedValue({ calculados: [], itensSemCalculo: [], itensSemPecas: [], pecas: [peca] })
        await chamar(finalizar, 'PUT', { vendaId: VENDA, finalizada: true })
        expect(estado.rpcs.find((x) => x.nome === 'estoque_finalizar_obra')!.args.p_itens).toEqual([{ item_id: 'IP', codigo: '9641', quantidade: 1 }])
    })
    it('a prévia da confirmação lista "N materiais sem cadastro: códigos…"; a data no futuro é recusada; reabrir estorna pela função', async () => {
        const p = await chamar(baixaPrevia, 'GET', undefined, { vendaId: VENDA })
        expect(p.corpo.frase).toBe('1 material sem cadastro no estoque: 8432. A obra finaliza assim mesmo; ele vira pendência em Movimentações, para ligar depois.')
        const f = await chamar(finalizar, 'PUT', { vendaId: VENDA, finalizada: true, data: '2999-12-31' })
        expect([f.status, f.corpo.error]).toEqual([400, 'A data da finalização (31/12/2999) está no futuro.'])
        expect(estado.rpcs).toEqual([])
        await chamar(finalizar, 'PUT', { vendaId: VENDA, finalizada: false })
        expect(estado.rpcs.map((x) => x.nome)).toEqual(['estoque_reabrir_obra'])
    })
    it('sem a migração do estoque, a finalização segue (sem baixa) e diz o aviso', async () => {
        estado.semFuncoes = true
        const r = await chamar(finalizar, 'PUT', { vendaId: VENDA, finalizada: true })
        expect(r.status).toBe(200)
        expect(r.corpo.avisoDoEstoque).toMatch(/^O estoque por lotes ainda não está no banco/)
        expect(r.corpo.baixa).toBeNull()
    })
})
