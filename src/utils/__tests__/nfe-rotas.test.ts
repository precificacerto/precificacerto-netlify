/**
 * @jest-environment node
 *
 * AS ROTAS DA NF-e DE SAÍDA (dono do produto, 29/12/2026): criar o rascunho a partir da venda grava SÓ a `fiscal_nfe_rascunho` (nenhuma
 * escrita no estoque, nenhuma função chamada) com os itens, os impostos e as parcelas iguais aos da venda; outro tenant não lê o rascunho nem
 * cria com a venda alheia; quem não edita o Fiscal recebe 403; emitir com o emissor não configurado é 409 com a frase; sem a migração, 409
 * com o aviso nomeado. O banco fingido guarda as linhas e registra toda escrita; os dados são fictícios.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { RECUSA_EMISSOR_NAO_CONFIGURADO } from '@/utils/nfe/emissor'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const OUTRO = '14363adf-0000-4000-8000-000000000002'
const VENDA = '11111111-1111-4111-8111-111111111111'
const CLIENTE = '33333333-3333-4333-8333-333333333333'

const estado = {
    db: {} as Record<string, Linha[]>,
    escritas: [] as string[],
    chamador: null as Linha | null,
    ausente: null as string | null,
}
let ids = 0
const novoId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`

function cliente() {
    return {
        rpc: (nome: string) => { estado.escritas.push(`rpc:${nome}`); return Promise.resolve({ data: null, error: { code: 'PGRST202', message: nome } }) },
        from: (tabela: string) => {
            const filtros: Array<(l: Linha) => boolean> = []
            let limite = Infinity
            let pos: Linha[] | null = null
            const q: Record<string, unknown> = {}
            const erroDe = () => (estado.ausente === tabela ? { code: '42P01', message: `relation "${tabela}" does not exist` } : null)
            const rodar = () => {
                if (erroDe()) return Promise.resolve({ data: null, error: erroDe() })
                const linhas = pos ?? (estado.db[tabela] ?? []).filter((l) => filtros.every((f) => f(l)))
                return Promise.resolve({ data: linhas.slice(0, limite).map((l) => ({ ...l })), error: null })
            }
            q.select = () => q
            for (const m of ['order', 'range']) q[m] = () => q
            q.limit = (n: number) => { limite = n; return q }
            q.eq = (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q }
            q.neq = (c: string, v: unknown) => { filtros.push((l) => l[c] !== v); return q }
            q.is = (c: string, v: unknown) => { filtros.push((l) => (l[c] ?? null) === v); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q }
            q.contains = (c: string, v: unknown[]) => { filtros.push((l) => Array.isArray(l[c]) && v.every((x) => (l[c] as unknown[]).includes(x))); return q }
            q.single = () => rodar().then((r) => ({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error }))
            q.maybeSingle = q.single
            q.insert = (linha: Linha) => {
                estado.escritas.push(`insert:${tabela}`)
                if (erroDe()) { pos = []; q.single = () => Promise.resolve({ data: null, error: erroDe() }); return q }
                const nova = { id: novoId(), atualizado_em: '2026-12-29T12:00:00Z', ...linha }
                ;(estado.db[tabela] ??= []).push(nova); pos = [nova]; return q
            }
            q.upsert = (linha: Linha) => {
                estado.escritas.push(`upsert:${tabela}`)
                const t = (estado.db[tabela] ??= []); const i = t.findIndex((l) => l.tenant_id === linha.tenant_id)
                if (i >= 0) t[i] = { ...t[i], ...linha }; else t.push(linha)
                return Promise.resolve({ data: null, error: null })
            }
            q.update = (mudanca: Linha) => {
                estado.escritas.push(`update:${tabela}`)
                const u: Record<string, unknown> = {}
                const fu: Array<(l: Linha) => boolean> = []
                u.eq = (c: string, v: unknown) => { fu.push((l) => l[c] === v); return u }
                u.select = () => u
                u.single = () => {
                    const alvo = (estado.db[tabela] ?? []).filter((l) => fu.every((f) => f(l)))
                    for (const l of alvo) Object.assign(l, mudanca)
                    return Promise.resolve({ data: alvo[0] ? { ...alvo[0] } : null, error: null })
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

/* eslint-disable @typescript-eslint/no-require-imports */
type Rota = (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const rotaRascunhos = require('@/pages/api/fiscal/nfe/rascunhos/index').default as Rota
const rotaRascunho = require('@/pages/api/fiscal/nfe/rascunhos/[id]/index').default as Rota
const rotaEmitir = require('@/pages/api/fiscal/nfe/rascunhos/[id]/emitir').default as Rota
const rotaNumeracao = require('@/pages/api/fiscal/nfe/numeracao').default as Rota
/* eslint-enable @typescript-eslint/no-require-imports */

async function chamar(r0: Rota, method: string, body?: unknown, query: Linha = {}) {
    const r = { status: 0, corpo: undefined as unknown as Linha }
    const res = { status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    await r0({ method, body, query, cookies: {} } as unknown as NextApiRequest, res)
    return r
}

const ADMIN_T = { user_id: 'u-admin', tenant_id: T, role: 'admin', is_super_admin: false }

function popular() {
    ids = 0
    estado.escritas = []
    estado.ausente = null
    estado.chamador = ADMIN_T
    estado.db = {
        tenants: [{ id: T, name: 'Esquadrias Ficticias Ltda', cnpj_cpf: '11.222.333/0001-81', cep: '90010-000', street: 'Rua das Esquadrias', number: '100', complement: null, neighborhood: 'Centro', city: 'Porto Alegre', state_code: 'RS', phone: null }],
        tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO', inscricao_estadual: '2243658792', state_code: 'RS' }],
        sped_configuracao: [{ tenant_id: T, cod_mun: '4314902' }],
        fiscal_nfe_configuracao: [{ tenant_id: T, serie: 1, proximo_numero: 501 }],
        users: [{ id: 'u-admin', tenant_id: T, name: 'Ana Ficticia' }],
        customers: [{ id: CLIENTE, tenant_id: T, name: 'Construtora Ficticia S.A.', document: '11.444.777/0001-61', is_pj: true, ie: '110042490114', ind_ie_dest: 1, is_icms_contributor: true,
            email: 'fiscal@construtora-ficticia.com.br', street: 'Avenida Paulista', number: '1000', complement: null, neighborhood: 'Bela Vista', city: 'São Paulo', codigo_municipio_ibge: '3550308', state_code: 'SP', cep: '01310-100' }],
        sales: [{ id: VENDA, tenant_id: T, sale_code: 'VEN-0042', sale_date: '2026-12-20', created_at: '2026-12-20T10:00:00Z', status: 'COMPLETED', final_value: 3150, payment_method: 'PIX', freight_mode: 'FOB', customer_id: CLIENTE }],
        sale_items: [{
            id: 'si-1', sale_id: VENDA, product_id: 'p-1', service_id: null, description: null, quantity: 2, unit_price: 1500, discount: 0, freight_allocated_value: 0, accessories_allocated_value: 0,
            tax_breakdown: { regime: 'LUCRO_REAL', taxes_inside: [{ type: 'ICMS', base: 3000, rate_pct: 0.17, amount: 510 }, { type: 'PIS', base: 3000, rate_pct: 0.0165, amount: 49.5000000001 }, { type: 'COFINS', base: 3000, rate_pct: 0.076, amount: 228 }],
                taxes_outside: [{ type: 'IPI', base: 3000, rate_pct: 0.05, amount: 150 }, { type: 'IBS', base: 2259.75, rate_pct: 0.001, amount: 2.26 }, { type: 'CBS', base: 2259.75, rate_pct: 0.009, amount: 20.34 }] },
            products: { code: 'JAN-120', name: 'Janela de correr PVC', ncm_code: '39252000', unit: 'UN', unidade_fiscal: null, product_type: 'PRODUZIDO', origem_mercadoria: 0, cst_icms: '00', cst_pis_cofins: '01', cst_ipi: '50',
                ipi_enquadramento: '999', cst_ibs_cbs_code: '000', cclass_trib: '000001', cest: null, gtin: null },
        }],
        cash_entries: [{ tenant_id: T, origin_type: 'SALE', origin_id: VENDA, type: 'INCOME', amount: 3150, due_date: '2026-12-20', is_active: true, reversal_of_entry_id: null },
            { tenant_id: T, origin_type: 'SALE', origin_id: VENDA, type: 'INCOME', amount: 999, due_date: '2026-12-21', is_active: false, reversal_of_entry_id: null }],
        pending_receivables: [],
        fiscal_nfe_rascunho: [],
        estoque_movimento: [], estoque_baixa: [],
    }
}

beforeEach(popular)

describe('criar o rascunho a partir da venda', () => {
    it('grava só a fiscal_nfe_rascunho, com os itens, os impostos e as parcelas da venda — nenhuma escrita no estoque, nenhuma função', async () => {
        const r = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        expect(r.status).toBe(200)
        expect(estado.escritas).toEqual(['insert:fiscal_nfe_rascunho'])
        expect(estado.db.estoque_movimento).toEqual([])
        const linha = estado.db.fiscal_nfe_rascunho[0]
        expect(linha.tenant_id).toBe(T)
        expect(linha.sale_id).toBe(VENDA)
        const item = (r.corpo.rascunho as { itens: Array<Linha> }).itens[0]
        expect([item.vProd, (item.icms as Linha).vICMS, (item.pis as Linha).v, (item.cofins as Linha).v, (item.ipi as Linha).vIPI, (item.ibscbs as Linha).vIBS, (item.ibscbs as Linha).vCBS])
            .toEqual([3000, 510, 49.5, 228, 150, 2.26, 20.34])
        // a parcela inativa (estornada) não entra; a ativa é a duplicata
        expect((r.corpo.rascunho as { cobr: { dup: unknown[] } }).cobr.dup).toEqual([{ nDup: '001', dVenc: '2026-12-20', vDup: 3150 }])
        // os dados ficam congelados no rascunho: o que a venda gravou, como estava
        expect(((linha.dados as Linha).venda as Linha).itens).toHaveLength(1)
        // falta só a presença do comprador; a nota fica RASCUNHO e o valor total é o da venda
        expect([linha.situacao, linha.valor_total, (linha.pendencias as Array<{ campo: string }>).map((p) => p.campo)]).toEqual(['RASCUNHO', 3150, ['indPres']])
    })

    it('com a escolha que falta, a nota fica PRONTA e o XML sai', async () => {
        const criado = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        const id = String(criado.corpo.id)
        const r = await chamar(rotaRascunho, 'PUT', { escolhas: { indPres: 9 } }, { id })
        expect([r.status, r.corpo.situacao, (r.corpo.xml as Linha).ok]).toEqual([200, 'PRONTA', true])
        expect(estado.db.fiscal_nfe_rascunho[0].situacao).toBe('PRONTA')
        expect(estado.escritas).toEqual(['insert:fiscal_nfe_rascunho', 'update:fiscal_nfe_rascunho'])
    })

    it('a nota nova leva TODOS os itens com a quantidade cheia e o histórico "criou"; a mesma venda pode gerar outra nota (não devolve a aberta)', async () => {
        const a = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        const b = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        expect([a.status, b.status]).toEqual([200, 200])
        expect(b.corpo.id).not.toBe(a.corpo.id)
        expect(estado.db.fiscal_nfe_rascunho).toHaveLength(2)
        expect(estado.db.fiscal_nfe_rascunho[0].escolhas).toEqual({ itens: { 'si-1': { quantidade: 2 } } })
        expect((estado.db.fiscal_nfe_rascunho[0].historico as Linha[]).map((h) => [h.tipo, h.por, h.porNome])).toEqual([['CRIADA', 'u-admin', 'Ana Ficticia']])
        // a segunda passa do saldo: AVISO (não pendência), com vendido / já em outras notas / saldo
        const avisos = (b.corpo.avisos as Array<{ campo: string; oQue: string }>).map((x) => x.oQue)
        expect(avisos).toContain('a nota leva 2 e o saldo a faturar é 0 (vendido 2, já em outras notas 2)')
        expect((b.corpo.lista as Array<{ campo: string }>).map((x) => x.campo)).toEqual(['indPres'])
        expect((b.corpo.rascunho as { faturamento: Linha[] }).faturamento.map((l) => [l.vendido, l.jaEmOutras, l.nestaNota, l.saldoDepois])).toEqual([[2, 2, 2, -2]])
        // GET ?venda= lista só as notas daquela venda
        const daVenda = await chamar(rotaRascunhos, 'GET', undefined, { venda: VENDA })
        expect((daVenda.corpo.rascunhos as unknown[]).length).toBe(2)
        expect((await chamar(rotaRascunhos, 'GET', undefined, { venda: 'x' })).status).toBe(400)
    })

    it('nota 1 com 1 de 2 e nota 2 com 1: valores proporcionais; descartar a nota 1 devolve o saldo (o aviso da nota 2 some)', async () => {
        const a = String((await chamar(rotaRascunhos, 'POST', { saleId: VENDA })).corpo.id)
        await chamar(rotaRascunho, 'PUT', { escolhas: { indPres: 9, itens: { 'si-1': { quantidade: 1 } } } }, { id: a })
        const b = String((await chamar(rotaRascunhos, 'POST', { saleId: VENDA })).corpo.id)
        const r = await chamar(rotaRascunho, 'PUT', { escolhas: { indPres: 9, itens: { 'si-1': { quantidade: 1 } } } }, { id: b })
        const item = (r.corpo.rascunho as { itens: Linha[] }).itens[0]
        expect([item.qCom, item.vProd, (item.icms as Linha).vICMS, (item.ibscbs as Linha).vIBS]).toEqual([1, 1500, 255, 1.13])
        expect([r.corpo.situacao, (r.corpo.avisos as Linha[]).map((x) => x.campo)]).toEqual(['PRONTA', ['dup']])
        // a nota 2 passa a levar 2: aviso do saldo; descartada a 1, o saldo volta e o aviso some
        const c = await chamar(rotaRascunho, 'PUT', { escolhas: { indPres: 9, itens: { 'si-1': { quantidade: 2 } } } }, { id: b })
        expect((c.corpo.avisos as Linha[]).map((x) => x.campo)).toContain('Item 1 · quantidade')
        await chamar(rotaRascunho, 'PUT', { descartar: true }, { id: a })
        const d = await chamar(rotaRascunho, 'GET', undefined, { id: b })
        expect([(d.corpo.avisos as Linha[]).map((x) => x.campo), (d.corpo.rascunho as { faturamento: Linha[] }).faturamento[0].jaEmOutras]).toEqual([[], 0])
        expect((estado.db.fiscal_nfe_rascunho.find((x) => x.id === a)?.historico as Linha[]).map((h) => h.tipo)).toEqual(['CRIADA', 'DESCARTADA'])
    })

    it('edição manual do valor unitário e do ICMS com motivo: totais e XML refletem, o histórico grava quem/quando/de/para/motivo, e a venda fica intacta', async () => {
        const id = String((await chamar(rotaRascunhos, 'POST', { saleId: VENDA })).corpo.id)
        const vendaAntes = JSON.stringify([estado.db.sales, estado.db.sale_items, estado.db.cash_entries, estado.db.pending_receivables])
        estado.escritas = []
        const r = await chamar(rotaRascunho, 'PUT', { escolhas: { indPres: 9, itens: { 'si-1': { quantidade: 2, valorUnitario: { valor: 1400, motivo: 'preço combinado na entrega' }, tributos: { ICMS: { aliquota: 12, motivo: 'convênio do cliente' } } } } } }, { id })
        expect(r.status).toBe(200)
        const item = (r.corpo.rascunho as { itens: Linha[] }).itens[0]
        expect([item.vProd, item.icms]).toEqual([2800, { grupo: 'ICMS00', orig: 0, cst: '00', vBC: 3000, pICMS: 12, vICMS: 360 }])
        expect((r.corpo.rascunho as { total: Linha }).total.vNF).toBe(2950)
        expect([r.corpo.situacao, (r.corpo.xml as { xml: string }).xml.includes('<vBC>3000.00</vBC><pICMS>12.0000</pICMS><vICMS>360.00</vICMS>')]).toEqual(['PRONTA', true])
        const h = (estado.db.fiscal_nfe_rascunho[0].historico as Linha[]).slice(1).map((x) => [x.tipo, x.por, x.porNome, x.campo, x.de, x.para, x.motivo, typeof x.em])
        expect(h).toEqual([
            ['AJUSTE', 'u-admin', 'Ana Ficticia', 'valor unitário', null, 1400, 'preço combinado na entrega', 'string'],
            ['AJUSTE', 'u-admin', 'Ana Ficticia', 'ICMS · alíquota (%)', null, 12, 'convênio do cliente', 'string'],
        ])
        // a nota não altera a venda, os boletos do caixa nem a DRE: só a fiscal_nfe_rascunho é escrita
        expect(estado.escritas.every((e) => e === 'update:fiscal_nfe_rascunho')).toBe(true)
        expect(JSON.stringify([estado.db.sales, estado.db.sale_items, estado.db.cash_entries, estado.db.pending_receivables])).toBe(vendaAntes)
    })

    it('a edição manual sem motivo é recusada (400) e nada é gravado', async () => {
        const id = String((await chamar(rotaRascunhos, 'POST', { saleId: VENDA })).corpo.id)
        estado.escritas = []
        const r = await chamar(rotaRascunho, 'PUT', { escolhas: { itens: { 'si-1': { valorUnitario: { valor: 1400 } } } } }, { id })
        expect([r.status, r.corpo.error]).toEqual([400, 'itens.si-1.valorUnitario.motivo: cada alteração manual de valor ou de imposto exige o motivo (de 3 a 200 caracteres)'])
        expect(estado.escritas).toEqual([])
    })
})

describe('a linha da precificação (IA-<n>) na nota: os itens gravados da Precificação', () => {
    const ORC = '77777777-7777-4777-8777-777777777777'
    function comPrecificacao(valor: number) {
        estado.db.sale_items[0] = { ...estado.db.sale_items[0], quantity: 1, unit_price: valor,
            tax_breakdown: { regime: 'LUCRO_REAL', taxes_inside: [{ type: 'ICMS', base: 1000, rate_pct: 0.17, amount: 170 }, { type: 'PIS', base: 1000, rate_pct: 0.0165, amount: 16.5 }, { type: 'COFINS', base: 1000, rate_pct: 0.076, amount: 76 }], taxes_outside: [{ type: 'IBS', base: 1000, rate_pct: 0.001, amount: 1 }, { type: 'CBS', base: 1000, rate_pct: 0.009, amount: 9 }] },
            products: { ...(estado.db.sale_items[0].products as Linha), code: 'IA-7', cst_ipi: '53' } }
        estado.db.sales[0].final_value = valor
        estado.db.cash_entries[0].amount = valor
        // a precificação de MESMO número de outra empresa vem antes: a leitura confere o tenant
        estado.db.orcamentista_orcamento = [{ id: 'outra', tenant_id: OUTRO, numero: 7, deleted_at: null }, { id: ORC, tenant_id: T, numero: 7, deleted_at: null }]
        estado.db.orcamentista_orcamento_item = [
            { orcamento_id: ORC, tenant_id: T, ordem: 1, quantidade: 2, tipologia: 'JANELA', largura_mm: 1200, altura_mm: 1000, valor_por_dentro: 600, valor_por_fora: 6, removido_em: null, componentes: { por_fora: { ibs: 0.6, cbs: 5.4, is: 0, ipi: 0 } } },
            { orcamento_id: ORC, tenant_id: T, ordem: 2, quantidade: 1, tipologia: 'PORTA', largura_mm: 800, altura_mm: 2100, valor_por_dentro: 400, valor_por_fora: 4, removido_em: null, componentes: { por_fora: { ibs: 0.4, cbs: 3.6, is: 0, ipi: 0 } } },
            { orcamento_id: ORC, tenant_id: T, ordem: 3, quantidade: 1, tipologia: 'REMOVIDO', largura_mm: 1, altura_mm: 1, valor_por_dentro: 99, valor_por_fora: 0, removido_em: '2026-12-01' },
        ]
    }

    it('a linha IA-7 vira os itens reprecificados (calculados agora: a venda não os gravou): o vProd é a operação por dentro, o IBS/CBS por fora vai ao grupo; a venda fecha com vNF + IBS + CBS', async () => {
        comPrecificacao(1010)
        const r = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        const itens = (r.corpo.rascunho as { itens: Linha[] }).itens
        // 30/12/2026: o vProd é o POR DENTRO (600 e 400), não o total com o por fora (606 e 404, a regra do #652)
        expect(itens.map((i) => [i.cProd, i.qCom, i.vUnCom, i.vProd])).toEqual([['IA-7-1', 2, 300, 600], ['IA-7-2', 1, 400, 400]])
        expect(itens.map((i) => [(i.ibscbs as Linha).vIBS, (i.ibscbs as Linha).vCBS, (i.icms as Linha).vICMS])).toEqual([[0.6, 5.4, 102], [0.4, 3.6, 68]])
        expect((r.corpo.rascunho as { total: Linha }).total.vNF).toBe(1000)
        expect((r.corpo.lista as Linha[]).filter((p) => p.campo === 'vNF')).toEqual([])
        expect((r.corpo.avisos as Linha[]).map((a) => a.oQue)).toEqual(expect.arrayContaining([expect.stringMatching(/^calculado agora, não gravado/), expect.stringMatching(/inclui R\$\u00a010,00 de IBS\/CBS por fora/)]))
        expect((((estado.db.fiscal_nfe_rascunho[0].dados as Linha).venda as Linha).itens as Linha[]).map((i) => i.saleItemId)).toEqual(['si-1-i1', 'si-1-i2'])
    })

    it('a venda com desconto na linha (909 de 1.010): o 2º degrau reparte a família pelos itens (fator 0,9), em vez de levar a linha inteira', async () => {
        comPrecificacao(909)
        const r = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        // antes (#652): [['IA-7', 909]] com o aviso "os itens não se desdobram"
        expect((r.corpo.rascunho as { itens: Linha[] }).itens.map((i) => [i.cProd, i.vProd])).toEqual([['IA-7-1', 540], ['IA-7-2', 360]])
        expect((r.corpo.avisos as Linha[]).map((a) => a.oQue).join(' | ')).not.toMatch(/não se desdobram/)
    })

    it('sem o valor por item gravado (precificação anterior a 30/11/2026): a família vai como linha inteira, com o aviso nomeado', async () => {
        comPrecificacao(909)
        ;(estado.db.orcamentista_orcamento_item[1] as Linha).valor_por_dentro = null
        const r = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        expect((r.corpo.rascunho as { itens: Linha[] }).itens.map((i) => [i.cProd, i.vProd])).toEqual([['IA-7', 909]])
        expect((r.corpo.avisos as Linha[]).map((a) => a.oQue)).toContain('a precificação IA-7 não tem o valor por item gravado (item 2; precificação anterior a 30/11/2026 — salve a precificação de novo): a família vai como linha inteira, editável na nota')
    })
})

describe('outro tenant e permissão', () => {
    it('outro tenant não lê o rascunho (404) nem cria com a venda alheia (404, nada gravado)', async () => {
        const criado = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        estado.chamador = { user_id: 'u-outro', tenant_id: OUTRO, role: 'admin', is_super_admin: false }
        estado.escritas = []
        const ler = await chamar(rotaRascunho, 'GET', undefined, { id: String(criado.corpo.id) })
        expect([ler.status, ler.corpo.error]).toEqual([404, 'Rascunho não encontrado nesta empresa.'])
        const criar = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        expect([criar.status, criar.corpo.error]).toEqual([404, 'Venda não encontrada nesta empresa.'])
        const lista = await chamar(rotaRascunhos, 'GET')
        expect(lista.corpo.rascunhos).toEqual([])
        expect(estado.escritas).toEqual([])
    })

    it('quem não edita o Fiscal recebe 403 ao criar, e nada é gravado', async () => {
        estado.chamador = { user_id: 'u-vendedor', tenant_id: T, role: 'user', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u-vendedor', tenant_id: T, module: 'sales', can_view: true, can_edit: true }]
        const r = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        expect([r.status, r.corpo.error]).toEqual([403, 'Emitir NF-e exige permissão de edição no módulo Fiscal.'])
        expect(estado.escritas).toEqual([])
    })

    it('sem sessão: 401', async () => {
        estado.chamador = null
        expect((await chamar(rotaRascunhos, 'GET')).status).toBe(401)
    })
})

describe('emitir, numeração e a estrutura ausente', () => {
    it('emitir o rascunho pronto: o emissor não configurado recusa (409) com a frase, e nada muda', async () => {
        const criado = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        const id = String(criado.corpo.id)
        await chamar(rotaRascunho, 'PUT', { escolhas: { indPres: 9 } }, { id })
        estado.escritas = []
        const r = await chamar(rotaEmitir, 'POST', undefined, { id })
        expect([r.status, r.corpo.error]).toEqual([409, RECUSA_EMISSOR_NAO_CONFIGURADO])
        expect(estado.escritas).toEqual([])
    })

    it('emitir com pendência: 422 com o motivo', async () => {
        const criado = await chamar(rotaRascunhos, 'POST', { saleId: VENDA })
        const r = await chamar(rotaEmitir, 'POST', undefined, { id: String(criado.corpo.id) })
        expect([r.status, r.corpo.error]).toEqual([422, 'O XML do rascunho só sai sem pendência: faltam 1 (Identificação › indPres).'])
    })

    it('a numeração: lê, grava e recusa a série fora da faixa', async () => {
        expect((await chamar(rotaNumeracao, 'GET')).corpo).toEqual({ serie: 1, proximoNumero: 501 })
        expect((await chamar(rotaNumeracao, 'PUT', { serie: 1000, proximoNumero: 1 })).status).toBe(400)
        expect((await chamar(rotaNumeracao, 'PUT', { serie: 2, proximoNumero: 10 })).corpo).toEqual({ serie: 2, proximoNumero: 10 })
    })

    it('sem a migração (a tabela não existe): 409 com o aviso nomeado, nunca 500', async () => {
        estado.ausente = 'fiscal_nfe_rascunho'
        const r = await chamar(rotaRascunhos, 'GET')
        expect([r.status, r.corpo.error]).toEqual([409, 'O rascunho da NF-e ainda não está no banco (migração 20261231000300, aplicada pelo pipeline depois do merge): nada é salvo.'])
    })
})
