/**
 * @jest-environment node
 *
 * AS ROTAS DO SPED (dono do produto, 29/12/2026): o FECHAMENTO do mês (o saldo pelo PEPS, conferido pela função), a GERAÇÃO do arquivo de um mês
 * com uma baixa por obra (0200, K200, K230, K235 e o 9900 que bate), a recusa do mês não fechado, a recusa do mês com notas de entrada (o Bloco
 * C depende do XML guardado), a reabertura sem permissão, o lançamento retroativo num mês fechado (a tradução da recusa do gatilho) e o outro
 * tenant que não gera o arquivo alheio. O banco fingido guarda as linhas e simula as funções; os dados são fictícios.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { createHash } from 'crypto'
import { validarEfd } from '@/utils/sped/validador'
import { chaveDaNota, notaDeSaidaXml, notaParaSped } from './fixtures/nfe-para-sped'
import { PERGUNTAS_DO_1010 } from '@/utils/sped/leiaute'

const RESPOSTAS_N = Object.fromEntries(PERGUNTAS_DO_1010.map((p) => [p.coluna, 'N']))

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const OUTRO = '14363adf-0000-4000-8000-000000000002'
const PERFIL = '0b0b0b0b-0000-4000-8000-000000000001'
const VIDRO = '0b0b0b0b-0000-4000-8000-000000000002'
const PRODUTO = '0c0c0c0c-0000-4000-8000-000000000001'
const VENDA = '11111111-1111-4111-8111-111111111111'
const BAIXA = '22222222-2222-4222-8222-222222222222'

const estado = {
    db: {} as Record<string, Linha[]>,
    rpcs: [] as Array<{ nome: string; args: Linha }>,
    chamador: { user_id: 'u-admin', tenant_id: T, role: 'admin', is_super_admin: false } as Linha | null,
    erroDoAjuste: null as { code: string; message: string } | null,
    /** A recusa que a `estoque_registrar_saida` fingida devolve (o gatilho do mês fechado). */
    erroDaSaida: null as { code: string; message: string } | null,
}
let ids = 0
const novoId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`

function cliente() {
    return {
        rpc: (nome: string, args: Linha) => {
            estado.rpcs.push({ nome, args })
            if (nome === 'estoque_fechar_mes') return Promise.resolve(fecharMes(args))
            if (nome === 'estoque_reabrir_mes') return Promise.resolve({ data: { reaberto: true }, error: null })
            if (nome === 'estoque_reabrir_obra') return Promise.resolve(estado.erroDoAjuste ? { data: null, error: estado.erroDoAjuste } : { data: { baixa_id: 'b', estornos: 1 }, error: null })
            if (nome === 'estoque_ajustar') return Promise.resolve(estado.erroDoAjuste ? { data: null, error: estado.erroDoAjuste } : { data: { movimento_id: 'm' }, error: null })
            if (nome === 'estoque_classificar_saida') return Promise.resolve(classificarSaida(args))
            if (nome === 'estoque_registrar_saida') return Promise.resolve(registrarSaida(args))
            if (nome === 'estoque_estornar_saida') return Promise.resolve(estornarSaida(args))
            return Promise.resolve({ data: null, error: { code: 'PGRST202', message: nome } })
        },
        from: (tabela: string) => {
            const filtros: Array<(l: Linha) => boolean> = []
            let contar = false
            let soCabeca = false
            let limite = Infinity
            const q: Record<string, unknown> = {}
            const rodar = () => {
                const linhas = (estado.db[tabela] ?? []).filter((l) => filtros.every((f) => f(l)))
                return Promise.resolve({ data: soCabeca ? null : linhas.slice(0, limite), error: null, count: contar ? linhas.length : null })
            }
            q.select = (_c?: string, o?: { count?: string; head?: boolean }) => { contar = !!o?.count; soCabeca = !!o?.head; return q }
            for (const m of ['order', 'range', 'not']) q[m] = () => q
            q.limit = (n: number) => { limite = n; return q }
            q.eq = (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q }
            q.is = (c: string, v: unknown) => { filtros.push((l) => (l[c] ?? null) === v); return q }
            q.lte = (c: string, v: unknown) => { filtros.push((l) => String(l[c]) <= String(v)); return q }
            q.gte = (c: string, v: unknown) => { filtros.push((l) => String(l[c]) >= String(v)); return q }
            q.single = () => rodar().then((r) => ({ data: (r.data as Linha[])[0] ?? null, error: null as unknown }))
            q.maybeSingle = q.single
            q.insert = (linha: Linha) => { (estado.db[tabela] ??= []).push({ id: novoId(), ...linha }); return Promise.resolve({ error: null }) }
            q.upsert = (linha: Linha, o: { onConflict: string }) => {
                const t = (estado.db[tabela] ??= [])
                const chave = o.onConflict.split(',')
                const i = t.findIndex((l) => chave.every((k) => l[k] === linha[k]))
                if (i >= 0) t[i] = { ...t[i], ...linha }; else t.push(linha)
                return Promise.resolve({ error: null })
            }
            q.update = (mudanca: Linha) => {
                const u: Record<string, unknown> = {}
                const fu: Array<(l: Linha) => boolean> = []
                u.eq = (c: string, v: unknown) => { fu.push((l) => l[c] === v); return u }
                u.then = (ok: (v: unknown) => unknown) => { for (const l of estado.db[tabela] ?? []) if (fu.every((f) => f(l))) Object.assign(l, mudanca); return Promise.resolve({ error: null }).then(ok) }
                return u
            }
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
            return q
        },
    }
}

/** Os fatos do estoque como a função de verdade os soma: os movimentos, as saídas por NF-e baixadas (classe ESTOQUE) e os estornos delas. */
function fatos(tenant: unknown, ate: string): Array<{ item_id: string; data: string; q: number }> {
    return [
        ...(estado.db.estoque_movimento ?? []).filter((m) => m.tenant_id === tenant && String(m.data) <= ate)
            .map((m) => ({ item_id: String(m.item_id), data: String(m.data), q: (['ENTRADA', 'AJUSTE_ENTRADA', 'ESTORNO'].includes(String(m.tipo)) ? 1 : -1) * Number(m.quantidade) })),
        ...(estado.db.estoque_saida ?? []).filter((m) => m.tenant_id === tenant && m.classe === 'ESTOQUE' && String(m.data) <= ate).map((m) => ({ item_id: String(m.item_id), data: String(m.data), q: -Number(m.quantidade) })),
        ...(estado.db.estoque_saida_estorno ?? []).filter((m) => m.tenant_id === tenant && String(m.data) <= ate).map((m) => ({ item_id: String(m.item_id), data: String(m.data), q: Number(m.quantidade) })),
    ]
}
const erro = (code: string, message: string): { data: Linha | null; error: { code: string; message: string } } => ({ data: null, error: { code, message } })

/** A `estoque_classificar_saida` fingida: grava ou corrige o vínculo do código (como a função: ESTOQUE só com item). */
function classificarSaida(a: Linha) {
    if ((a.p_classe === 'ESTOQUE') !== (a.p_item !== null)) return erro('22023', 'a classe ESTOQUE exige o item do estoque, e as outras nao recebem item')
    if (a.p_item && !(estado.db.estoque_item ?? []).some((i) => i.id === a.p_item && i.tenant_id === a.p_tenant)) return erro('23503', 'estoque_saida_vinculo_item')
    const t = (estado.db.estoque_saida_vinculo ??= [])
    const v = t.find((x) => x.tenant_id === a.p_tenant && x.codigo === a.p_codigo)
    if (v) Object.assign(v, { classe: a.p_classe, item_id: a.p_item }); else t.push({ id: novoId(), tenant_id: a.p_tenant, codigo: a.p_codigo, classe: a.p_classe, item_id: a.p_item, descricao: a.p_descricao })
    return { data: { vinculo_id: 'v' }, error: null }
}

/** A `estoque_registrar_saida` fingida: a nota da empresa, o vínculo, o fator e o saldo do dia em diante (a conta da função), e grava. */
function registrarSaida(a: Linha) {
    if (!(estado.db.sped_nota_saida ?? []).some((n) => n.id === a.p_nota && n.tenant_id === a.p_tenant)) return erro('42501', 'nota de saida nao encontrada nesta empresa')
    const it = a.p_item as { n_item: number; codigo: string; data: string; quantidade_comercial: number; unidade_comercial: string; fator: number | null }
    const v = (estado.db.estoque_saida_vinculo ?? []).find((x) => x.tenant_id === a.p_tenant && x.codigo === it.codigo)
    if (!v) return erro('22023', `sem classificacao: o codigo ${it.codigo} da NF-e de saida nao esta classificado no estoque`)
    if (estado.erroDaSaida) return { data: null, error: estado.erroDaSaida }
    let q: number | null = null
    if (v.classe === 'ESTOQUE') {
        const item = (estado.db.estoque_item ?? []).find((i) => i.id === v.item_id) as Linha
        if (!it.fator) return erro('22023', `sem fator: a saida em ${it.unidade_comercial} do item ${item.descricao} (${it.codigo}) pede o fator de conversao para ${item.unidade_estoque}`)
        q = Math.round(it.quantidade_comercial * it.fator * 1e6) / 1e6
        const doItem = fatos(a.p_tenant, '9999-12-31').filter((f) => f.item_id === v.item_id).sort((x, y) => (x.data < y.data ? -1 : 1))
        let saldo = 0; let noDia = 0; let depois = Infinity
        for (const f of doItem) { saldo += f.q; if (f.data <= it.data) noDia = saldo; else depois = Math.min(depois, saldo) }
        const disp = Math.min(noDia, depois)
        if (disp < q) return erro('22023', `saldo insuficiente: o item ${item.descricao} tem ${Math.max(disp, 0)} ${item.unidade_estoque} disponivel(is) a partir de ${it.data.split('-').reverse().join('/')} e a NF-e de saida pede ${q}; faltam ${q - Math.max(disp, 0)} ${item.unidade_estoque}`)
    }
    const t = (estado.db.estoque_saida ??= [])
    if (t.some((x) => x.tenant_id === a.p_tenant && x.nota_saida_id === a.p_nota && x.n_item === it.n_item)) return erro('23505', 'estoque_saida_um_por_item')
    const id = novoId()
    t.push({ id, tenant_id: a.p_tenant, nota_saida_id: a.p_nota, n_item: it.n_item, codigo: it.codigo, classe: v.classe, item_id: v.classe === 'ESTOQUE' ? v.item_id : null, data: it.data,
        quantidade_comercial: it.quantidade_comercial, unidade_comercial: it.unidade_comercial, fator_conversao: v.classe === 'ESTOQUE' ? it.fator : null, quantidade: q, created_at: `${it.data}T12:00:00Z` })
    return { data: { saida_id: id, classe: v.classe, item_id: v.item_id, quantidade: q }, error: null }
}

function estornarSaida(a: Linha) {
    const s = (estado.db.estoque_saida ?? []).find((x) => x.id === a.p_saida && x.tenant_id === a.p_tenant)
    if (!s) return erro('42501', 'saida nao encontrada nesta empresa')
    const t = (estado.db.estoque_saida_estorno ??= [])
    const id = novoId()
    t.push({ id, tenant_id: a.p_tenant, saida_id: s.id, item_id: s.item_id, data: a.p_data, quantidade: s.quantidade, motivo: a.p_motivo, created_at: `${a.p_data}T12:00:00Z` })
    return { data: { estorno_id: id, quantidade: s.quantidade }, error: null }
}

/** A `estoque_fechar_mes` fingida: confere a contagem e a quantidade (como a função de verdade, com as saídas por NF-e) e grava. */
function fecharMes(a: Linha): { data: Linha | null; error: { code: string; message: string } | null } {
    const fim = '2026-11-30'
    const movs = fatos(a.p_tenant, fim)
    if (movs.length !== a.p_movimentos) return { data: null, error: { code: '40001', message: 'o estoque mudou' } }
    const q = new Map<string, number>()
    for (const m of movs) q.set(m.item_id, (q.get(m.item_id) ?? 0) + m.q)
    const saldos = a.p_saldos as Array<{ item_id: string; quantidade: number; valor: number }>
    for (const [item, v] of q) if (Math.abs((saldos.find((s) => s.item_id === item)?.quantidade ?? NaN) - v) > 1e-6) return { data: null, error: { code: '22023', message: 'o saldo enviado difere' } }
    const id = novoId()
    ;(estado.db.estoque_fechamento ??= []).push({ id, tenant_id: a.p_tenant, competencia: a.p_competencia, fechado_em: '2026-12-02T10:00:00Z', fechado_por: a.p_por, reaberto_em: null })
    for (const s of saldos) (estado.db.estoque_fechamento_saldo ??= []).push({ id: novoId(), tenant_id: a.p_tenant, fechamento_id: id, item_id: s.item_id, quantidade: s.quantidade, valor: s.valor })
    return { data: { fechamento_id: id, itens: saldos.length, movimentos: movs.length }, error: null }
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
const rotaEstado = require('@/pages/api/sped/estado').default as Rota
const rotaFechar = require('@/pages/api/sped/fechar').default as Rota
const rotaReabrir = require('@/pages/api/sped/reabrir').default as Rota
const rotaGerar = require('@/pages/api/sped/gerar').default as Rota
const rotaConfiguracao = require('@/pages/api/sped/configuracao').default as Rota
const rotaAjuste = require('@/pages/api/estoque/ajuste').default as Rota
const rotaFinalizar = require('@/pages/api/producao/pcp/finalizar-producao').default as Rota
/* eslint-enable @typescript-eslint/no-require-imports */

async function chamar(r0: Rota, method: string, body?: unknown, query: Linha = {}) {
    const r = { status: 0, corpo: undefined as unknown as Linha, enviado: undefined as unknown as Buffer, cabecalhos: {} as Record<string, string> }
    const res = {
        status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, send(b: Buffer) { r.enviado = b; return res },
        setHeader(k: string, v: string) { r.cabecalhos[k] = v; return res },
    } as unknown as NextApiResponse
    await r0({ method, body, query, cookies: {} } as unknown as NextApiRequest, res)
    return r
}

/** Novembro/2026 de uma indústria fictícia: perfil e vidro por ajuste de entrada, uma obra finalizada em 20/11 que baixou os dois. */
function popular() {
    ids = 0
    estado.rpcs = []
    estado.erroDoAjuste = null
    estado.erroDaSaida = null
    estado.chamador = { user_id: 'u-admin', tenant_id: T, role: 'admin', is_super_admin: false }
    estado.db = {
        tenants: [{ id: T, name: 'Esquadrias Ficticias Ltda', cnpj_cpf: '11.222.333/0001-81', cep: '01310-100', street: 'Avenida Exemplo', number: '1000', complement: null, neighborhood: 'Centro', phone: '1133334444', email: 'fiscal@exemplo.com.br', state_code: 'SP' },
            { id: OUTRO, name: 'Outra Ficticia Ltda', cnpj_cpf: '11.444.777/0001-61', cep: '20000-000', street: 'Rua Outra', number: '1', complement: null, neighborhood: 'Centro', phone: null, email: null, state_code: 'RJ' }],
        tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO', inscricao_estadual: '110.042.490.114', state_code: 'SP' }, { tenant_id: OUTRO, tax_regime: 'LUCRO_REAL', inscricao_estadual: '12345678', state_code: 'RJ' }],
        sped_configuracao: [
            { tenant_id: T, perfil: 'A', leiaute_bloco_k: '1', ind_ativ: '0', clas_estab_ind: '00', cod_mun: '3550308', fantasia: 'Esquadrias Ficticias', contador_nome: 'Contadora Ficticia', contador_cpf: '52998224725',
              contador_crc: 'SP123456O8', contador_email: 'contadora@exemplo.com.br', contador_cod_mun: '3550308', inventario_mes: 2, inventario_motivo: '01', conta_contabil_estoque: '1.1.3.01',
              ...RESPOSTAS_N, saldo_inicial_competencia: '2026-11-01', icms_saldo_credor_inicial: 0, ipi_saldo_credor_inicial: 0, icms_cod_receita: '046-2', icms_dia_vencimento: 20 },
            { tenant_id: OUTRO, perfil: 'A', leiaute_bloco_k: '1', ind_ativ: '0', clas_estab_ind: '00', cod_mun: '3304557', fantasia: 'Outra', contador_nome: 'Outro Contador', contador_cpf: '52998224725',
              contador_crc: 'RJ1', contador_email: 'c@exemplo.com.br', contador_cod_mun: '3304557', inventario_mes: 2, inventario_motivo: '01', conta_contabil_estoque: '1.1' },
        ],
        users: [{ id: 'u-admin', tenant_id: T, name: 'Admin Ficticio', role: 'admin' }, { id: 'u-comum', tenant_id: T, name: 'Usuario Comum', role: 'user' }],
        user_module_permissions: [{ user_id: 'u-comum', tenant_id: T, module: 'fiscal', can_view: true, can_edit: true }],
        estoque_item: [
            { id: PERFIL, tenant_id: T, descricao: 'PERFIL FICTICIO SUCUPIRA 6M', unidade_estoque: 'BR', codigo_ligado: 'P-1', ncm: '76042910', cest: null, ean: null },
            { id: VIDRO, tenant_id: T, descricao: 'VIDRO FICTICIO INCOLOR 6MM', unidade_estoque: 'M2', codigo_ligado: 'V-1', ncm: '70052900', cest: null, ean: null },
        ],
        estoque_item_fiscal: [{ item_id: PERFIL, tenant_id: T, tipo_item: '01' }, { item_id: VIDRO, tenant_id: T, tipo_item: '01' }],
        estoque_item_fornecedor: [{ tenant_id: T, item_id: PERFIL, unidade_comercial: 'PC', fator_conversao: 6 }],
        estoque_lote: [{ id: 'L1', tenant_id: T, custo_unitario: 110, data: '2026-11-02', nota: null }, { id: 'L2', tenant_id: T, custo_unitario: 125, data: '2026-11-02', nota: null }],
        estoque_movimento: [
            { id: 'm1', tenant_id: T, item_id: PERFIL, data: '2026-11-02', tipo: 'AJUSTE_ENTRADA', origem: 'INVENTARIO', quantidade: 20, lote_id: 'L1', baixa_id: null, estorno_de: null, motivo: 'inventario', created_at: '2026-11-02T10:00:00Z' },
            { id: 'm2', tenant_id: T, item_id: VIDRO, data: '2026-11-02', tipo: 'AJUSTE_ENTRADA', origem: 'INVENTARIO', quantidade: 10, lote_id: 'L2', baixa_id: null, estorno_de: null, motivo: 'inventario', created_at: '2026-11-02T10:01:00Z' },
            { id: 'm3', tenant_id: T, item_id: PERFIL, data: '2026-11-20', tipo: 'BAIXA', origem: 'PRODUCAO', quantidade: 6, lote_id: null, baixa_id: BAIXA, estorno_de: null, motivo: null, created_at: '2026-11-20T10:00:00Z' },
            { id: 'm4', tenant_id: T, item_id: VIDRO, data: '2026-11-20', tipo: 'BAIXA', origem: 'PRODUCAO', quantidade: 2.5, lote_id: null, baixa_id: BAIXA, estorno_de: null, motivo: null, created_at: '2026-11-20T10:00:01Z' },
        ],
        estoque_baixa: [{ id: BAIXA, tenant_id: T, sale_id: VENDA, data: '2026-11-20', geracao: 1, sale: { sale_code: 'VD-0001' } }],
        nota_fiscal_xml: [],
        sales: [{ id: VENDA, tenant_id: T, sale_code: 'VD-0001', status: 'COMPLETED', is_active: true, budget_id: 'orc' }],
        sale_items: [{ sale_id: VENDA, quantity: 2, products: { id: PRODUTO, code: 'IA-12', name: 'JANELA DE CORRER FICTICIA 1200x1000', unit: 'UN', ncm_code: '7610.10.00' } }],
        estoque_nota: [],
        // novembro declarado sem saídas (o caso das saídas tira a declaração e importa os XMLs)
        sped_declaracao_sem_saidas: [{ id: 'd1', tenant_id: T, competencia: '2026-11-01', declarado_por: 'u-admin', declarado_em: '2026-12-02T10:00:00Z', desfeito_em: null, desfeito_por: null }],
        sped_nota_saida: [],
    }
}
beforeEach(popular)

const CHAVE1 = chaveDaNota('22333444000181', 123)
const CHAVE2 = chaveDaNota('44455566600024', 77, 1, '41')
/** As duas notas de entrada de novembro, com o XML guardado, os lotes (e o crédito que cada um apropriou) e as entradas no estoque. */
function entradas() {
    const xml1 = notaParaSped({ cnpj: '22333444000181', nome: 'PERFIS FICTICIOS LTDA', ie: '123456785016', uf: 'SP', cMun: '3550308', numero: 123, data: '2026-11-05', modFrete: '0', aPrazo: true, vNF: 1550, itens: [
        { codigo: 'P-10', descricao: 'PERFIL FICTICIO 6M', unidade: 'BR', quantidade: 10, valorProduto: 1000, cfop: '5101', icms: { orig: '0', cst: '00', bc: 1000, aliq: 18, valor: 180 }, ipi: { cst: '50', valor: 50 } },
        { codigo: 'V-6', descricao: 'VIDRO FICTICIO 6MM', unidade: 'M2', quantidade: 4, valorProduto: 500, cfop: '5101', icms: { orig: '0', cst: '00', bc: 500, aliq: 18, valor: 90 } }] })
    const xml2 = notaParaSped({ cnpj: '44455566600024', nome: 'VIDROS FICTICIOS SA', ie: '9012345663', uf: 'PR', cMun: '4106902', numero: 77, data: '2026-11-12', modFrete: '1', aPrazo: false, vNF: 262, itens: [
        { codigo: 'X-1', descricao: 'PERFIL FICTICIO EM PECA', unidade: 'PC', quantidade: 2, valorProduto: 240, frete: 10, cfop: '6101', icms: { orig: '0', cst: '00', bc: 240, aliq: 12, valor: 28.8 }, ipi: { cst: '50', valor: 12 } }] })
    const nota = (id: string, chave: string, numero: string, data: string, total: number, cnpj: string, razao: string) =>
        ({ id, tenant_id: T, origem: 'XML', chave, numero, serie: '1', emitida_em: data, data_entrada: data, valor_total: total, fornecedor: { cnpj, razao_social: razao } })
    estado.db.estoque_nota = [nota('n1', CHAVE1, '123', '2026-11-05', 1550, '22333444000181', 'PERFIS FICTICIOS LTDA'), nota('n2', CHAVE2, '77', '2026-11-12', 262, '44455566600024', 'VIDROS FICTICIOS SA')]
    estado.db.nota_fiscal_xml = [{ tenant_id: T, estoque_nota_id: 'n1', conteudo: xml1 }, { tenant_id: T, estoque_nota_id: 'n2', conteudo: xml2 }]
    const lote = (id: string, nota_id: string, nota_item: number, item_id: string, custo: number, icms: number, ipi: number, data: string) =>
        ({ id, tenant_id: T, nota_id, nota_item, item_id, custo_unitario: custo, credito_icms: icms, credito_ipi: ipi, data, nota: null as unknown })
    estado.db.estoque_lote.push(lote('N1L1', 'n1', 1, PERFIL, 100, 180, 50, '2026-11-05'), lote('N1L2', 'n1', 2, VIDRO, 125, 90, 0, '2026-11-05'), lote('N2L1', 'n2', 1, PERFIL, 20, 28.8, 0, '2026-11-12'))
    const entrada = (id: string, item: string, data: string, q: number, loteId: string) =>
        ({ id, tenant_id: T, item_id: item, data, tipo: 'ENTRADA', origem: 'XML', quantidade: q, lote_id: loteId, baixa_id: null as unknown, estorno_de: null as unknown, motivo: null as unknown, created_at: `${data}T09:00:00Z` })
    estado.db.estoque_movimento.push(entrada('e1', PERFIL, '2026-11-05', 10, 'N1L1'), entrada('e2', VIDRO, '2026-11-05', 4, 'N1L2'), entrada('e3', PERFIL, '2026-11-12', 12, 'N2L1'))
}

const linhasDoArquivo = (b: Buffer) => b.toString('latin1').split('\r\n').filter(Boolean)

describe('o mês de novembro/2026 com uma baixa por obra', () => {
    it('antes do fechamento: a pendência nomeia o mês não fechado (K200) e o arquivo não sai', async () => {
        const e = await chamar(rotaEstado, 'GET', undefined, { competencia: '2026-11' })
        expect(e.status).toBe(200)
        expect((e.corpo.pendencias as { faltas: Linha[] }).faltas).toContainEqual({ registro: 'K200', campo: 'QTD', oQue: 'o mês 11/2026 não está fechado: o K200 é o saldo congelado no fechamento', onde: 'Fiscal › SPED › Fechar o mês' })
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(422)
        expect(estado.db.sped_geracao ?? []).toEqual([])
    })

    it('fechar manda o saldo do PEPS no último dia (14 BR e R$ 1.540; 7,5 m² e R$ 937,50) e a contagem dos movimentos', async () => {
        const f = await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        expect(f.status).toBe(200)
        const rpc = estado.rpcs.find((r) => r.nome === 'estoque_fechar_mes') as { args: Linha }
        expect(rpc.args).toMatchObject({ p_tenant: T, p_por: 'u-admin', p_competencia: '2026-11-01', p_movimentos: 4 })
        expect(rpc.args.p_saldos).toEqual(expect.arrayContaining([
            { item_id: PERFIL, quantidade: 14, valor: 1540, custo_unitario: 110 }, { item_id: VIDRO, quantidade: 7.5, valor: 937.5, custo_unitario: 125 }]))
    })

    it('depois de fechar, o arquivo sai: 0200 (materiais e o produto), K200, K230 da obra, K235 do consumo, e o 9900 bate', async () => {
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(200)
        expect(g.cabecalhos['Content-Type']).toBe('text/plain; charset=ISO-8859-1')
        expect(g.cabecalhos['Content-Disposition']).toBe('attachment; filename="EFD-ICMS-IPI_11222333000181_202611.txt"')
        const linhas = linhasDoArquivo(g.enviado)
        expect(linhas.filter((l) => l.startsWith('|0200|'))).toEqual([
            `|0200|${PERFIL}|PERFIL FICTICIO SUCUPIRA 6M|||BR|01|76042910||||||`,
            `|0200|${VIDRO}|VIDRO FICTICIO INCOLOR 6MM|||M2|01|70052900||||||`,
            `|0200|${PRODUTO}|JANELA DE CORRER FICTICIA 1200x1000|||UN|04|76101000||||||`,
        ])
        expect(linhas.filter((l) => l.startsWith('|K200|'))).toEqual([`|K200|30112026|${PERFIL}|14|0||`, `|K200|30112026|${VIDRO}|7,5|0||`])
        expect(linhas.filter((l) => /^\|K23[05]\|/.test(l))).toEqual([
            `|K230|20112026|20112026|VD-0001|${PRODUTO}|2|`, `|K235|20112026|${PERFIL}|6||`, `|K235|20112026|${VIDRO}|2,5||`])
        const v = validarEfd(g.enviado.toString('latin1'))
        expect(v.erros).toEqual([])
        for (const l of linhas.filter((x) => x.startsWith('|9900|'))) { const [, , reg, qtd] = l.split('|'); expect(v.contagem[reg]).toBe(Number(qtd)) }
        // o histórico: quem, a competência, o sha256 dos BYTES enviados
        expect(estado.db.sped_geracao).toEqual([expect.objectContaining({ tenant_id: T, competencia: '2026-11-01', cod_ver: '020', gerado_por: 'u-admin',
            sha256: createHash('sha256').update(g.enviado).digest('hex'), linhas: linhas.length, bytes: g.enviado.length })])
        expect(g.cabecalhos['X-Sped-Sha256']).toBe(createHash('sha256').update(g.enviado).digest('hex'))
    })

    it('com DUAS NOTAS DE ENTRADA (XML guardado) e a baixa: 0150, 0200, C100, C170, C190, K200, K230, K235 certos, e o 9900 bate', async () => {
        entradas()
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.corpo?.faltas).toBeUndefined()
        expect(g.status).toBe(200)
        const linhas = linhasDoArquivo(g.enviado)
        const de = (reg: string) => linhas.filter((l) => l.startsWith(`|${reg}|`))
        expect(de('0150')).toEqual([
            '|0150|F22333444000181|PERFIS FICTICIOS LTDA|1058|22333444000181||123456785016|3550308||Rua Ficticia|100||Distrito Industrial|',
            '|0150|F44455566600024|VIDROS FICTICIOS SA|1058|44455566600024||9012345663|4106902||Rua Ficticia|100||Distrito Industrial|',
        ])
        expect(de('0200').map((l) => l.split('|')[2])).toEqual([PERFIL, VIDRO, PRODUTO])
        expect(de('0001')).toEqual(['|0001|0|'])
        expect(de('C001')).toEqual(['|C001|0|'])
        const vazios = (n: number) => '|'.repeat(n)
        const c = linhas.filter((l) => /^\|C(100|170|190)\|/.test(l))
        expect(c).toEqual([
            `|C100|0|1|F22333444000181|55|00|001|123|${CHAVE1}|05112026|05112026|1550,00|1|0,00||1500,00|0|0,00|0,00|0,00|1500,00|270,00|0,00|0,00|50,00|||||`,
            `|C170|1|${PERFIL}|PERFIL FICTICIO 6M|10|BR|1000,00||0|000|1101||1000,00|18|180,00||||${vazios(0)}|00||||50,00${vazios(14)}|`,
            // o contribuinte do IPI informa o CST_IPI de toda entrada: sem o grupo do IPI no XML (o vidro) e sem o crédito (a peça do PR), 49
            `|C170|2|${VIDRO}|VIDRO FICTICIO 6MM|4|M2|500,00||0|000|1101||500,00|18|90,00|||||49||||${vazios(14)}|`,
            '|C190|000|1101|18|1550,00|1500,00|270,00|0,00|0,00|0,00|50,00||',
            `|C100|0|1|F44455566600024|55|00|001|77|${CHAVE2}|12112026|12112026|262,00|0|0,00||252,00|1|10,00|0,00|0,00|240,00|28,80|0,00|0,00|0,00|||||`,
            `|C170|1|${PERFIL}|PERFIL FICTICIO EM PECA|2|PC|252,00||0|000|2101||240,00|12|28,80|||||49||||${vazios(14)}|`,
            '|C190|000|2101|12|262,00|240,00|28,80|0,00|0,00|0,00|0,00||',
        ])
        expect(de('K200')).toEqual([`|K200|30112026|${PERFIL}|36|0||`, `|K200|30112026|${VIDRO}|11,5|0||`])
        expect(linhas.filter((l) => /^\|K23[05]\|/.test(l))).toEqual([`|K230|20112026|20112026|VD-0001|${PRODUTO}|2|`, `|K235|20112026|${PERFIL}|6||`, `|K235|20112026|${VIDRO}|2,5||`])
        const v = validarEfd(g.enviado.toString('latin1'))
        expect(v.erros).toEqual([])
        for (const l of de('9900')) { const [, , reg, qtd] = l.split('|'); expect(v.contagem[reg]).toBe(Number(qtd)) }
        expect(v.contagem.C100).toBe(2)
    })

    it('a nota lançada à mão (sem XML) no mês é recusada com o nome: o C170 pede o CST e o CFOP que só o XML traz', async () => {
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        estado.db.estoque_nota = [{ id: 'nm', tenant_id: T, origem: 'MANUAL', chave: null, numero: '9', serie: '1', emitida_em: '2026-11-03', data_entrada: '2026-11-03', valor_total: 100, fornecedor: { cnpj: '22333444000181', razao_social: 'PERFIS FICTICIOS LTDA' } }]
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(422)
        expect((g.corpo.faltas as Array<{ oQue: string }>).map((f) => f.oQue)).toContain('a NF 9-1 de PERFIS FICTICIOS LTDA foi lançada à mão, sem XML: o C170 pede o CST e o CFOP de cada item, que só o XML traz')
        expect(estado.db.sped_geracao ?? []).toEqual([])
    })

    it('a obra reaberta no próprio mês não entra no K230 (a baixa e o estorno se anulam)', async () => {
        estado.db.estoque_movimento.push({ id: 'm5', tenant_id: T, item_id: PERFIL, data: '2026-11-25', tipo: 'ESTORNO', origem: 'PRODUCAO', quantidade: 6, lote_id: null, baixa_id: BAIXA, estorno_de: 'm3', motivo: null, created_at: '2026-11-25T10:00:00Z' },
            { id: 'm6', tenant_id: T, item_id: VIDRO, data: '2026-11-25', tipo: 'ESTORNO', origem: 'PRODUCAO', quantidade: 2.5, lote_id: null, baixa_id: BAIXA, estorno_de: 'm4', motivo: null, created_at: '2026-11-25T10:00:01Z' })
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(200)
        const linhas = linhasDoArquivo(g.enviado)
        expect(linhas.filter((l) => l.startsWith('|K230|'))).toEqual([])
        expect(linhas.filter((l) => l.startsWith('|K200|'))).toEqual([`|K200|30112026|${PERFIL}|20|0||`, `|K200|30112026|${VIDRO}|10|0||`])
    })

    it('a obra de outubro reaberta em novembro pede o K270 e é recusada com o nome', async () => {
        estado.db.estoque_baixa[0].data = '2026-10-20'
        estado.db.estoque_movimento = estado.db.estoque_movimento.filter((m) => m.tipo !== 'BAIXA')
        estado.db.estoque_movimento.push({ id: 'm5', tenant_id: T, item_id: PERFIL, data: '2026-11-05', tipo: 'ESTORNO', origem: 'PRODUCAO', quantidade: 6, lote_id: null, baixa_id: BAIXA, estorno_de: 'x', motivo: null, created_at: '2026-11-05T10:00:00Z' })
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(422)
        expect((g.corpo.faltas as Array<{ registro: string }>).map((f) => f.registro)).toContain('K270')
    })
})

describe('fechar, reabrir e o lançamento retroativo', () => {
    it('o mês que ainda não terminou não fecha (e a função nem é chamada)', async () => {
        const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7)
        const f = await chamar(rotaFechar, 'POST', { competencia: hoje })
        expect(f.status).toBe(422)
        expect(String(f.corpo.error)).toMatch(/ainda não terminou/)
        expect(estado.rpcs.filter((r) => r.nome === 'estoque_fechar_mes')).toEqual([])
    })

    it('reabrir sem permissão (usuário comum, mesmo com o Fiscal editável) é recusado, e a função não é chamada', async () => {
        estado.chamador = { user_id: 'u-comum', tenant_id: T, role: 'user', is_super_admin: false }
        const r = await chamar(rotaReabrir, 'POST', { competencia: '2026-11', motivo: 'erro na contagem' })
        expect(r.status).toBe(403)
        expect(r.corpo.error).toBe('Sem permissão: só o administrador da empresa reabre um mês fechado.')
        expect(estado.rpcs).toEqual([])
    })

    it('o administrador reabre com o motivo, e a função recebe quem e por quê', async () => {
        const r = await chamar(rotaReabrir, 'POST', { competencia: '2026-11', motivo: 'erro na contagem' })
        expect(r.status).toBe(200)
        expect(estado.rpcs).toEqual([{ nome: 'estoque_reabrir_mes', args: { p_tenant: T, p_por: 'u-admin', p_competencia: '2026-11-01', p_motivo: 'erro na contagem' } }])
    })

    it('reabrir sem motivo é recusado antes do banco', async () => {
        const r = await chamar(rotaReabrir, 'POST', { competencia: '2026-11', motivo: ' ' })
        expect(r.status).toBe(400)
        expect(estado.rpcs).toEqual([])
    })

    it('o ajuste retroativo num mês fechado: a recusa do gatilho chega à tela com o nome do mês e a acentuação', async () => {
        estado.erroDoAjuste = { code: '22023', message: 'mes fechado: o movimento de 25/11/2026 cai no estoque fechado ate 30/11/2026; reabra o mes (administrador, com o motivo) antes de lancar' }
        const r = await chamar(rotaAjuste, 'POST', { itemId: PERFIL, data: '2026-11-25', tipo: 'AJUSTE_SAIDA', quantidade: 1, custoUnitario: null, motivo: 'perda conferida' })
        expect(r.status).toBe(422)
        expect(r.corpo.error).toBe('Mês fechado: o lançamento de 25/11/2026 cai no estoque fechado até 30/11/2026. Reabra o mês (administrador, com o motivo) antes de lançar.')
    })

    it('reabrir a obra com data num mês fechado: recusa nomeada (400), não falha de leitura (502)', async () => {
        estado.erroDoAjuste = { code: '22023', message: 'mes fechado: o movimento de 20/11/2026 cai no estoque fechado ate 30/11/2026; reabra o mes (administrador, com o motivo) antes de lancar' }
        const r = await chamar(rotaFinalizar, 'PUT', { vendaId: VENDA, finalizada: false, data: '2026-11-20' })
        expect(r.status).toBe(400)
        expect(r.corpo.error).toBe('Mês fechado: o lançamento de 20/11/2026 cai no estoque fechado até 30/11/2026. Reabra o mês (administrador, com o motivo) antes de lançar.')
    })
})

describe('o outro tenant e a configuração', () => {
    it('o chamador de outra empresa não gera o arquivo alheio: o fechamento e os itens de T não aparecem', async () => {
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        estado.chamador = { user_id: 'u-outro', tenant_id: OUTRO, role: 'admin', is_super_admin: false }
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(422)
        expect((g.corpo.faltas as Array<{ registro: string }>).map((f) => f.registro)).toContain('K200')
        expect(estado.db.sped_geracao ?? []).toEqual([])
        // e o estado de OUTRO não lista o fechamento nem os itens de T
        const e = await chamar(rotaEstado, 'GET', undefined, { competencia: '2026-11' })
        expect(e.corpo.fechamentos).toEqual([])
        expect((e.corpo.pendencias as { itens: unknown[] }).itens).toEqual([])
        // o mesmo estado, pedido por T, lista os dois (o contraste: a lista vazia acima é do tenant, não da leitura)
        estado.chamador = { user_id: 'u-admin', tenant_id: T, role: 'admin', is_super_admin: false }
        const deT = await chamar(rotaEstado, 'GET', undefined, { competencia: '2026-11' })
        expect((deT.corpo.fechamentos as unknown[]).length).toBe(1)
        expect((deT.corpo.pendencias as { itens: Array<{ id: string }> }).itens.map((i) => i.id)).toEqual([PERFIL, VIDRO])
    })

    it('sem o módulo Fiscal, nem ver: 403', async () => {
        estado.chamador = { user_id: 'u-sem', tenant_id: T, role: 'user', is_super_admin: false }
        const e = await chamar(rotaEstado, 'GET', undefined, { competencia: '2026-11' })
        expect(e.status).toBe(403)
    })

    it('a configuração recusa campo a mais e grava vazio como nulo; a IE vai para tenant_settings', async () => {
        expect((await chamar(rotaConfiguracao, 'POST', { perfil: 'A', tenant_id: OUTRO })).status).toBe(400)
        const r = await chamar(rotaConfiguracao, 'POST', { perfil: 'B', contadorCrc: '', inscricaoEstadual: '110.042.490.115' })
        expect(r.status).toBe(200)
        expect(estado.db.sped_configuracao.find((c) => c.tenant_id === T)).toMatchObject({ perfil: 'B', contador_crc: null, atualizado_por: 'u-admin' })
        expect(estado.db.tenant_settings.find((s) => s.tenant_id === T)?.inscricao_estadual).toBe('110.042.490.115')
        expect(estado.db.sped_configuracao.find((c) => c.tenant_id === OUTRO)?.perfil).toBe('A')
    })

    it('a configuração recusa CPF do contador com dígito errado', async () => {
        const r = await chamar(rotaConfiguracao, 'POST', { contadorCpf: '529.982.247-24' })
        expect(r.status).toBe(400)
        expect(String(r.corpo.error)).toMatch(/CPF do contador/)
    })
})

/* eslint-disable @typescript-eslint/no-require-imports */
const rotaSaidas = require('@/pages/api/sped/saidas').default as Rota
const rotaSemSaidas = require('@/pages/api/sped/sem-saidas').default as Rota
const rotaSaidasNoEstoque = require('@/pages/api/sped/saidas-no-estoque').default as Rota
const rotaMovimentacoes = require('@/pages/api/estoque/movimentacoes').default as Rota
const { estornarNotaDeSaida } = require('@/lib/estoque/saidas-no-estoque') as typeof import('@/lib/estoque/saidas-no-estoque')
const { movimentosPorItem } = require('@/lib/estoque/estoque-servidor') as typeof import('@/lib/estoque/estoque-servidor')
/* eslint-enable @typescript-eslint/no-require-imports */

describe('as saídas do mês (importar o XML, declarar sem saídas) e a apuração', () => {
    const venda = (o: Partial<Parameters<typeof notaDeSaidaXml>[0]> = {}) => notaDeSaidaXml({ numero: 501, data: '2026-11-21', saida: '2026-11-21', destCnpj: '11444777000161',
        destNome: 'CLIENTE FICTICIO LTDA', destIe: '222333440003', destUf: 'SP', destMun: '3550308', modFrete: '0', aPrazo: true, vNF: 3150,
        itens: [{ descricao: 'JANELA DE CORRER FICTICIA 1200x1000', cfop: '5101', quantidade: 2, valorProduto: 3000, cst: '00', bc: 3000, aliq: 18, icms: 540, ipi: { cst: '50', bc: 3000, valor: 150 } }], ...o })
    const resultado = (r: { corpo: Linha }) => (r.corpo.resultado as Array<{ nome: string; status: string; motivo: string | null }>)
    const semDeclaracao = () => { estado.db.sped_declaracao_sem_saidas = [] }

    it('importar: a NF-e da empresa entra (o sha256 do texto, a competência da emissão); a de OUTRO EMITENTE é recusada com o nome; a mesma chave não entra duas vezes', async () => {
        semDeclaracao()
        const r = await chamar(rotaSaidas, 'POST', { arquivos: [{ nome: 'venda-501.xml', texto: venda() }, { nome: 'compra.xml', texto: venda({ emitente: '22333444000181', numero: 9 }) }] })
        expect(r.status).toBe(200)
        expect(resultado(r).map((x) => x.status)).toEqual(['IMPORTADA', 'RECUSADA'])
        expect(resultado(r)[1].motivo).toMatch(/^a NF-e 9-1 é de outro emitente \(CNPJ 22333444000181/)
        expect(estado.db.sped_nota_saida).toEqual([expect.objectContaining({ tenant_id: T, numero: '501', competencia: '2026-11-01', emitida_em: '2026-11-21', criado_por: 'u-admin',
            sha256: createHash('sha256').update(Buffer.from(venda(), 'utf8')).digest('hex') })])
        const de2 = await chamar(rotaSaidas, 'POST', { arquivos: [{ nome: 'de-novo.xml', texto: venda() }] })
        expect(resultado(de2)).toEqual([expect.objectContaining({ status: 'DUPLICADA', motivo: expect.stringContaining('já foi importada') })])
        expect(estado.db.sped_nota_saida).toHaveLength(1)
    })

    it('o mês declarado sem saídas recusa a importação com a frase; e a rota lista as do mês para a tela', async () => {
        const r = await chamar(rotaSaidas, 'POST', { arquivos: [{ nome: 'venda-501.xml', texto: venda() }] })
        expect(resultado(r)[0]).toMatchObject({ status: 'RECUSADA', motivo: '11/2026 está declarado "Não houve saídas neste mês": desfaça a declaração antes de importar a NF-e 501-1' })
        expect(estado.db.sped_nota_saida).toEqual([])
        semDeclaracao()
        await chamar(rotaSaidas, 'POST', { arquivos: [{ nome: 'venda-501.xml', texto: venda() }] })
        const l = await chamar(rotaSaidas, 'GET', undefined, { competencia: '2026-11' })
        expect(l.corpo).toMatchObject({ saidas: [expect.objectContaining({ numero: '501', destinatario: 'CLIENTE FICTICIO LTDA', importadaPor: 'Admin Ficticio' })], semSaidas: null })
    })

    it('sem saídas importadas e sem a declaração, o arquivo não sai: "faltam as notas de saída de 11/2026"', async () => {
        semDeclaracao()
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(422)
        expect((g.corpo.faltas as Array<{ oQue: string }>).map((f) => f.oQue)).toContain('faltam as notas de saída de 11/2026: importe os XMLs das NF-e emitidas no mês, ou declare "Não houve saídas neste mês"')
        expect(estado.db.sped_geracao ?? []).toEqual([])
    })

    it('declarar e desfazer pela rota: grava quem; o mês com nota não se declara', async () => {
        semDeclaracao()
        expect((await chamar(rotaSemSaidas, 'POST', { competencia: '2026-11', declarar: true })).status).toBe(200)
        expect(estado.db.sped_declaracao_sem_saidas).toEqual([expect.objectContaining({ tenant_id: T, competencia: '2026-11-01', declarado_por: 'u-admin' })])
        expect((await chamar(rotaSemSaidas, 'POST', { competencia: '2026-11', declarar: false })).status).toBe(200)
        expect(estado.db.sped_declaracao_sem_saidas[0]).toMatchObject({ desfeito_por: 'u-admin', desfeito_em: expect.any(String) })
        await chamar(rotaSaidas, 'POST', { arquivos: [{ nome: 'venda-501.xml', texto: venda() }] })
        const r = await chamar(rotaSemSaidas, 'POST', { competencia: '2026-11', declarar: true })
        expect(r.status).toBe(422)
        expect(r.corpo.error).toBe('11/2026 tem 1 NF-e de saída importada(s): não se declara sem saídas.')
    })

    it('com as entradas e a venda importada: C100 de saída + C190, E110 (débito 540, créditos 298,80), E116, E520 = E510, o 1010, e o histórico guarda o saldo a transportar', async () => {
        entradas()
        semDeclaracao()
        await chamar(rotaSaidas, 'POST', { arquivos: [{ nome: 'venda-501.xml', texto: venda() }] })
        // a janela é o produto da obra (os componentes já baixaram na finalização): classificada, não baixa (31/12/2026)
        expect((await chamar(rotaSaidasNoEstoque, 'POST', { acao: 'classificar', codigo: 'J-1', classe: 'OBRA', itemId: null, descricao: 'JANELA' })).status).toBe(200)
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.corpo?.faltas).toBeUndefined()
        expect(g.status).toBe(200)
        const linhas = linhasDoArquivo(g.enviado)
        const de = (reg: string) => linhas.filter((l) => l.startsWith(`|${reg}|`))
        expect(de('C100').map((l) => l.split('|').slice(2, 5).join('|'))).toEqual(['0|1|F22333444000181', '0|1|F44455566600024', '1|0|C11444777000161'])
        expect(linhas[linhas.indexOf(de('C100')[2]) + 1]).toBe('|C190|000|5101|18|3150,00|3000,00|540,00|0,00|0,00|0,00|150,00||')
        expect(de('E110')).toEqual(['|E110|540,00|0,00|0,00|0,00|298,80|0,00|0,00|0,00|0,00|241,20|0,00|241,20|0,00|0,00|'])
        expect(de('E116')).toEqual(['|E116|000|241,20|20122026|046-2|||||112026|'])
        expect(de('E520')).toEqual(['|E520|0,00|150,00|50,00|0,00|0,00|0,00|100,00|'])
        expect(de('1010')).toEqual(['|1010|N|N|N|N|N|N|N|N|N|N|N|N|N|'])
        expect(validarEfd(g.enviado.toString('latin1')).erros).toEqual([])
        expect(estado.db.sped_geracao).toEqual([expect.objectContaining({ icms_saldo_credor_transportar: 0, ipi_saldo_credor_transportar: 0 })])
    })

    it('sem as respostas do 1010 na configuração, a pendência nomeia o 1010 e o arquivo não sai', async () => {
        for (const p of PERGUNTAS_DO_1010) delete estado.db.sped_configuracao[0][p.coluna]
        await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(422)
        expect((g.corpo.faltas as Array<{ registro: string }>).filter((f) => f.registro === '1010')).toHaveLength(13)
    })
})

/**
 * AS SAÍDAS NO ESTOQUE (dono do produto, 31/12/2026: "Saídas no estoque"). A empresa revende uma MERCADORIA (10 UN a R$ 100 em 03/11 e 10 a R$ 120
 * em 10/11) e fabrica a janela da obra VD-0001 (os componentes baixaram na finalização, em 20/11). A NF-e de saída 502 (21/11) traz a janela
 * (J-1), a mercadoria (MERC-9) e o frete (FRETE). Só a mercadoria baixa, e só depois de classificada.
 */
describe('as saídas no estoque: a NF-e de saída baixa só a mercadoria classificada', () => {
    const MERC = '0b0b0b0b-0000-4000-8000-000000000009'
    const nota502 = (o: { numero?: number; merc?: { quantidade: number; unidade?: string } } = {}) => notaDeSaidaXml({ numero: o.numero ?? 502, data: '2026-11-21', saida: '2026-11-21',
        destCnpj: '11444777000161', destNome: 'CLIENTE FICTICIO LTDA', destIe: '222333440003', destUf: 'SP', destMun: '3550308', modFrete: '0', aPrazo: true, vNF: 4473,
        itens: [
            { descricao: 'JANELA DE CORRER FICTICIA 1200x1000', cfop: '5101', quantidade: 2, valorProduto: 3000, cst: '00', bc: 3000, aliq: 18, icms: 540, ipi: { cst: '50', bc: 3000, valor: 150 } },
            { codigo: 'MERC-9', unidade: o.merc?.unidade ?? 'UN', descricao: 'MERCADORIA FICTICIA DE REVENDA', cfop: '5102', quantidade: o.merc?.quantidade ?? 12, valorProduto: 1200, cst: '00', bc: 1200, aliq: 18, icms: 216, ipi: { cst: '50', bc: 1200, valor: 60 } },
            { codigo: 'FRETE', unidade: 'SV', descricao: 'FRETE FICTICIO', cfop: '5102', quantidade: 1, valorProduto: 60, cst: '00', bc: 60, aliq: 18, icms: 10.8, ipi: { cst: '50', bc: 60, valor: 3 } },
        ] })
    const importar = (xml = nota502()) => chamar(rotaSaidas, 'POST', { arquivos: [{ nome: 'venda.xml', texto: xml }] })
    const classificar = (codigo: string, classe: string, itemId: string | null = null) => chamar(rotaSaidasNoEstoque, 'POST', { acao: 'classificar', codigo, classe, itemId, descricao: codigo })
    const situacao = async () => (await chamar(rotaSaidasNoEstoque, 'GET', undefined, { competencia: '2026-11' })).corpo.itens as Array<Linha & { codigo: string; situacao: string; motivo: string | null }>
    const registros = () => estado.rpcs.filter((r) => r.nome === 'estoque_registrar_saida')
    const fichaDaMercadoria = async () => {
        const m = await chamar(rotaMovimentacoes, 'GET', undefined, { de: '2026-11-01', ate: '2026-11-30' })
        return { panorama: (m.corpo.panorama as Array<Linha & { itemId: string }>).find((p) => p.itemId === MERC) as Linha, linhas: ((m.corpo.fichas as Record<string, { linhas: Linha[] }>)[MERC]).linhas }
    }

    beforeEach(() => {
        estado.db.sped_declaracao_sem_saidas = []
        estado.db.estoque_item.push({ id: MERC, tenant_id: T, descricao: 'MERCADORIA FICTICIA DE REVENDA', unidade_estoque: 'UN', codigo_ligado: null, ncm: '76169900', cest: null, ean: null })
        estado.db.estoque_item_fiscal.push({ item_id: MERC, tenant_id: T, tipo_item: '00' })
        estado.db.estoque_item_fornecedor.push({ tenant_id: T, item_id: MERC, unidade_comercial: 'CX', fator_conversao: 2 })
        estado.db.estoque_lote.push({ id: 'L3', tenant_id: T, custo_unitario: 100, data: '2026-11-03', nota: null }, { id: 'L4', tenant_id: T, custo_unitario: 120, data: '2026-11-10', nota: null })
        const ent = (id: string, data: string, lote: string) => ({ id, tenant_id: T, item_id: MERC, data, tipo: 'AJUSTE_ENTRADA', origem: 'INVENTARIO', quantidade: 10, lote_id: lote, baixa_id: null as unknown, estorno_de: null as unknown, motivo: 'compra', created_at: `${data}T09:00:00Z` })
        estado.db.estoque_movimento.push(ent('m5', '2026-11-03', 'L3'), ent('m6', '2026-11-10', 'L4'))
    })

    it('sem classificação, cada item fica PENDENTE com o nome; o SPED do mês e o fechamento recusam até resolver', async () => {
        const r = await importar()
        expect(r.corpo.estoque).toEqual({ resultado: [
            expect.objectContaining({ nota: '502-1', nItem: 1, codigo: 'J-1', status: 'PENDENTE', motivo: expect.stringContaining('o código J-1 ("JANELA DE CORRER FICTICIA 1200x1000") não está classificado') }),
            expect.objectContaining({ nItem: 2, codigo: 'MERC-9', status: 'PENDENTE' }), expect.objectContaining({ nItem: 3, codigo: 'FRETE', status: 'PENDENTE' })] })
        expect(registros()).toEqual([])
        expect((await situacao()).map((i) => i.situacao)).toEqual(['PENDENTE', 'PENDENTE', 'PENDENTE'])
        const f = await chamar(rotaFechar, 'POST', { competencia: '2026-11' })
        expect(f.status).toBe(422)
        expect(f.corpo.error).toBe('3 item(ns) de NF-e de saída até 30/11/2026 ainda não estão no estoque (NF-e 502-1 item 1 (código J-1); NF-e 502-1 item 2 (código MERC-9); NF-e 502-1 item 3 (código FRETE)): classifique-os em Fiscal › SPED › Saídas do mês antes de fechar, ou o saldo congelado ficaria maior que o real.')
        expect(estado.rpcs.filter((x) => x.nome === 'estoque_fechar_mes')).toEqual([])
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.status).toBe(422)
        expect(g.corpo.faltas).toContainEqual({ registro: 'K200', campo: 'QTD', oQue: 'a NF-e de saída 502-1 item 2 (código MERC-9, MERCADORIA FICTICIA DE REVENDA) ainda não está no estoque: não classificado ou não aplicado ao estoque', onde: 'Fiscal › SPED › Saídas do mês (os itens no estoque)' })
    })

    it('(A) a mercadoria classificada baixa PEPS na data de saída: 10 do lote de R$ 100 e 2 do de R$ 120 (R$ 1.240), e aparece na ficha como NF-e de saída', async () => {
        await importar()
        const c = await classificar('MERC-9', 'ESTOQUE', MERC)
        expect(c.status).toBe(200)
        expect(c.corpo.resultado).toEqual([{ nota: '502-1', nItem: 2, codigo: 'MERC-9', status: 'BAIXADO', motivo: null }])
        expect(registros().map((r) => r.args.p_item)).toEqual([{ n_item: 2, codigo: 'MERC-9', data: '2026-11-21', quantidade_comercial: 12, unidade_comercial: 'UN', fator: 1 }])
        const { panorama, linhas } = await fichaDaMercadoria()
        expect(panorama).toMatchObject({ saidas: { quantidade: 12, valor: 1240 }, final: { quantidade: 8, valor: 960 } })
        const saida = linhas.find((l) => l.tipo === 'SAIDA_NFE') as Linha
        expect(saida).toMatchObject({ origem: 'NFE_SAIDA', data: '2026-11-21', quantidade: -12, valor: -1240, custoUnitario: 103.333333,
            saida: { numero: '502', serie: '1', item: 2, codigo: 'MERC-9', chave: expect.stringMatching(/^\d{44}$/) } })
        expect((saida.consumos as Linha[]).map((x) => [x.loteId, x.quantidade, x.custoUnitario])).toEqual([['L3', 10, 100], ['L4', 2, 120]])
        expect((await situacao()).find((i) => i.codigo === 'MERC-9')).toMatchObject({ situacao: 'BAIXADO', classe: 'ESTOQUE', quantidadeNoEstoque: 12 })
    })

    it('(B) a janela da obra e (C) o frete não baixam; a baixa por obra continua única (K235 igual) e o K200 reflete só a mercadoria', async () => {
        await importar()
        await classificar('J-1', 'OBRA')
        await classificar('FRETE', 'SEM_ESTOQUE')
        await classificar('MERC-9', 'ESTOQUE', MERC)
        expect((estado.db.estoque_saida as Linha[]).map((x) => [x.codigo, x.classe, x.item_id, x.quantidade])).toEqual([['J-1', 'OBRA', null, null], ['FRETE', 'SEM_ESTOQUE', null, null], ['MERC-9', 'ESTOQUE', MERC, 12]])
        expect(estado.db.estoque_movimento.filter((m) => m.tipo === 'BAIXA').map((m) => m.id)).toEqual(['m3', 'm4'])
        // só a mercadoria vira movimento do estoque (a obra e o frete não são fatos de nenhum item)
        expect([...(await movimentosPorItem(T, '2026-11-30')).keys()].sort()).toEqual([MERC, PERFIL, VIDRO].sort())
        // "Aplicar de novo" não manda de novo ao banco o que já está aplicado
        const de = await chamar(rotaSaidasNoEstoque, 'POST', { acao: 'aplicar', competencia: '2026-11' })
        expect(de.corpo).toEqual({ resultado: [] })
        expect(registros()).toHaveLength(3)
        // o fechamento conta os fatos de saída (4 + 2 entradas da mercadoria + 1 saída) e o saldo congelado é o de depois da saída
        expect((await chamar(rotaFechar, 'POST', { competencia: '2026-11' })).status).toBe(200)
        const rpc = estado.rpcs.find((r) => r.nome === 'estoque_fechar_mes') as { args: Linha }
        expect(rpc.args.p_movimentos).toBe(7)
        expect(rpc.args.p_saldos).toEqual(expect.arrayContaining([{ item_id: MERC, quantidade: 8, valor: 960, custo_unitario: 120 }, { item_id: PERFIL, quantidade: 14, valor: 1540, custo_unitario: 110 }]))
        const g = await chamar(rotaGerar, 'POST', { competencia: '2026-11', finalidade: '0' })
        expect(g.corpo?.faltas).toBeUndefined()
        const linhas = linhasDoArquivo(g.enviado)
        expect(linhas.filter((l) => l.startsWith('|K200|'))).toEqual(expect.arrayContaining([`|K200|30112026|${MERC}|8|0||`, `|K200|30112026|${PERFIL}|14|0||`]))
        expect(linhas.filter((l) => /^\|K23[05]\|/.test(l))).toEqual([`|K230|20112026|20112026|VD-0001|${PRODUTO}|2|`, `|K235|20112026|${PERFIL}|6||`, `|K235|20112026|${VIDRO}|2,5||`])
        expect(validarEfd(g.enviado.toString('latin1')).erros).toEqual([])
    })

    it('a classificação é lembrada: a próxima nota com o código baixa na importação', async () => {
        await importar()
        await classificar('MERC-9', 'ESTOQUE', MERC)
        const r = await importar(nota502({ numero: 503, merc: { quantidade: 3 } }))
        expect((r.corpo.estoque as { resultado: Linha[] }).resultado).toContainEqual({ nota: '503-1', nItem: 2, codigo: 'MERC-9', status: 'BAIXADO', motivo: null })
        expect((estado.db.estoque_saida as Linha[]).filter((x) => x.classe === 'ESTOQUE').map((x) => x.quantidade)).toEqual([12, 3])
    })

    it('saldo insuficiente é recusa nomeada (o item e o que falta), sem saldo negativo; a tela mostra o motivo', async () => {
        await importar(nota502({ merc: { quantidade: 22 } }))
        const c = await classificar('MERC-9', 'ESTOQUE', MERC)
        expect(c.corpo.resultado).toEqual([{ nota: '502-1', nItem: 2, codigo: 'MERC-9', status: 'PENDENTE',
            motivo: 'Saldo insuficiente: o item "MERCADORIA FICTICIA DE REVENDA" tem 20 UN disponível(is) a partir de 21/11/2026 e a NF-e de saída pede 22; faltam 2 UN. Nenhum lote é inventado: lance a entrada que falta ou classifique o código de outro jeito.' }])
        expect((estado.db.estoque_saida ?? []).filter((x) => x.classe === 'ESTOQUE')).toEqual([])
        expect((await situacao()).find((i) => i.codigo === 'MERC-9')).toMatchObject({ situacao: 'PENDENTE', classe: 'ESTOQUE',
            motivo: 'Saldo insuficiente: o item "MERCADORIA FICTICIA DE REVENDA" tem 20 UN disponível(is) a partir de 21/11/2026 e a NF-e pede 22; faltam 2 UN.' })
    })

    it('o mês fechado recusa a baixa retroativa com a mensagem existente', async () => {
        await importar()
        estado.erroDaSaida = { code: '22023', message: 'mes fechado: o movimento de 21/11/2026 cai no estoque fechado ate 30/11/2026; reabra o mes (administrador, com o motivo) antes de lancar' }
        const c = await classificar('MERC-9', 'ESTOQUE', MERC)
        expect(c.corpo.resultado).toEqual([expect.objectContaining({ status: 'PENDENTE', motivo: 'Mês fechado: o lançamento de 21/11/2026 cai no estoque fechado até 30/11/2026. Reabra o mês (administrador, com o motivo) antes de lançar.' })])
        estado.db.estoque_fechamento = [{ id: 'f1', tenant_id: T, competencia: '2026-11-01', reaberto_em: null }]
        expect((await situacao()).find((i) => i.codigo === 'MERC-9')?.motivo).toBe('Mês fechado: a saída de 21/11/2026 cai no estoque fechado até 30/11/2026. Reabra o mês (administrador, com o motivo) para baixar.')
    })

    it('a unidade da nota sem fator é recusa nomeada (nada vai ao banco); com o fator do 0220 (CX = 2 UN), 3 CX baixam 6 UN', async () => {
        await importar(nota502({ merc: { quantidade: 3, unidade: 'KG' } }))
        const c = await classificar('MERC-9', 'ESTOQUE', MERC)
        expect(c.corpo.resultado).toEqual([expect.objectContaining({ status: 'PENDENTE',
            motivo: 'a NF-e de saída vende o código MERC-9 em KG e o item "MERCADORIA FICTICIA DE REVENDA" é controlado em UN: não há fator de KG para UN nas ligações do fornecedor desse item (0220). Ligue uma entrada nessa unidade, ou classifique o código de outro jeito' })])
        expect(registros()).toEqual([])
        await importar(nota502({ numero: 504, merc: { quantidade: 3, unidade: 'CX' } }))
        expect(registros().map((r) => r.args.p_item)).toEqual([expect.objectContaining({ unidade_comercial: 'CX', quantidade_comercial: 3, fator: 2 })])
        expect((estado.db.estoque_saida as Linha[]).find((x) => x.classe === 'ESTOQUE')?.quantidade).toBe(6)
    })

    it('outro tenant não vê nem baixa: a lista de B não traz as notas de A, e B não liga código ao item de A', async () => {
        await importar()
        estado.chamador = { user_id: 'u-b', tenant_id: OUTRO, role: 'admin', is_super_admin: false }
        expect(await situacao()).toEqual([])
        const c = await classificar('MERC-9', 'ESTOQUE', MERC)
        expect(c.status).toBe(422)
        expect(c.corpo.error).toBe('O item não é desta empresa.')
        expect(estado.db.estoque_saida_vinculo ?? []).toEqual([])
        expect(estado.rpcs.filter((r) => r.nome === 'estoque_classificar_saida')).toEqual([])
        expect(registros()).toEqual([])
    })

    it('o estorno (a nota cancelada) devolve aos MESMOS lotes: R$ 1.240 de volta, 10 ao de R$ 100 e 2 ao de R$ 120', async () => {
        await importar()
        await classificar('MERC-9', 'ESTOQUE', MERC)
        const notaId = String((estado.db.sped_nota_saida as Linha[])[0].id)
        expect(await estornarNotaDeSaida(T, 'u-admin', notaId, '2026-11-25', 'nota cancelada na SEFAZ')).toEqual({ estornados: 1 })
        expect(estado.rpcs.filter((r) => r.nome === 'estoque_estornar_saida').map((r) => r.args)).toEqual([expect.objectContaining({ p_tenant: T, p_data: '2026-11-25', p_motivo: 'nota cancelada na SEFAZ' })])
        const { panorama, linhas } = await fichaDaMercadoria()
        const estorno = linhas.find((l) => l.tipo === 'ESTORNO') as Linha
        expect(estorno).toMatchObject({ origem: 'NFE_SAIDA', quantidade: 12, valor: 1240, saida: expect.objectContaining({ numero: '502', item: 2 }), motivo: 'nota cancelada na SEFAZ' })
        expect((estorno.consumos as Linha[]).map((x) => [x.loteId, x.quantidade])).toEqual([['L3', 10], ['L4', 2]])
        expect(panorama).toMatchObject({ final: { quantidade: 20, valor: 2200 } })
        // o estorno feito não se repete
        expect(await estornarNotaDeSaida(T, 'u-admin', notaId, '2026-11-26', 'de novo')).toEqual({ estornados: 0 })
    })
})
