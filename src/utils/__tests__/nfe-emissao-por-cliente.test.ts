/**
 * @jest-environment node
 *
 * A EMISSÃO POR CLIENTE E FAMÍLIA (dono do produto, 30/12/2026): "clico no Sérgio, abrem todos os pedidos precificados dele por família;
 * seleciono os itens do alumínio e envio para a nota; vou no PVC, seleciono, envio; abro a nota e está tudo lá". E a "Nova NF-e manual".
 *
 * O que estes casos provam, pelas rotas (o banco fingido guarda as linhas e registra toda escrita; dados fictícios):
 *  - a efetivação grava os itens reprecificados da venda (Σ itens = família, Σ famílias = venda, ao centavo) — uma vez: a segunda chamada não
 *    regrava (fato histórico);
 *  - a lista de clientes e o painel do Sérgio, com as duas famílias e o valor pós-desconto de cada item;
 *  - só o alumínio → a nota com os itens do alumínio; depois o PVC → a MESMA nota acumula; a quantidade parcial; o saldo informativo;
 *  - a venda sem os itens gravados → "calculado agora, não gravado"; a precificação sem o valor por item → a família como linha inteira;
 *  - a nota manual: o cliente do cadastro e o item do cadastro;
 *  - a venda, os itens da venda e o caixa ficam iguais; outro tenant não vê; quem não tem o Fiscal recebe 403.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { distributeDiscountToItems } from '@/utils/distribute-discount'
import { ALUMINIO, PVC, linhaIa, precificar } from './fixtures/nfe-familias-ficticias'
import { AVISO_SEM_DECUPAGEM } from '@/utils/nfe/itens-reprecificados'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const OUTRO = '14363adf-0000-4000-8000-000000000002'
const V1 = '11111111-1111-4111-8111-111111111111' // Sérgio: alumínio (IA-7) e PVC (IA-8), com desconto global
const V2 = '22222222-2222-4222-8222-222222222222' // Sérgio: uma janela comum
const V3 = '33333333-3333-4333-8333-333333333333' // Marta
const SERGIO = 'c1111111-1111-4111-8111-111111111111'
const MARTA = 'c2222222-2222-4222-8222-222222222222'
const PROD_JANELA = 'a1111111-1111-4111-8111-111111111111'

const estado = { db: {} as Record<string, Linha[]>, escritas: [] as string[], chamador: null as Linha | null, ausente: null as string | null, permissoes: [] as Linha[] }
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
                const fonte = tabela === 'user_module_permissions' ? estado.permissoes : (estado.db[tabela] ?? [])
                const linhas = pos ?? fonte.filter((l) => filtros.every((f) => f(l)))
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
            q.insert = (linha: Linha | Linha[]) => {
                estado.escritas.push(`insert:${tabela}`)
                if (erroDe()) { pos = []; q.single = () => Promise.resolve({ data: null, error: erroDe() }); q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: erroDe() }).then(ok); return q }
                const novas = (Array.isArray(linha) ? linha : [linha]).map((x) => ({ id: novoId(), atualizado_em: '2026-12-30T12:00:00Z', criado_em: '2026-12-30T12:00:00Z', ...x }))
                ;(estado.db[tabela] ??= []).push(...novas); pos = novas; return q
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
const rotaGravar = require('@/pages/api/fiscal/nfe/itens-reprecificados').default as Rota
const rotaClientes = require('@/pages/api/fiscal/nfe/clientes/index').default as Rota
const rotaPainel = require('@/pages/api/fiscal/nfe/clientes/[id]/index').default as Rota
const rotaEnviar = require('@/pages/api/fiscal/nfe/clientes/[id]/enviar').default as Rota
const rotaManual = require('@/pages/api/fiscal/nfe/manual').default as Rota
const rotaRascunho = require('@/pages/api/fiscal/nfe/rascunhos/[id]/index').default as Rota
const rotaRascunhos = require('@/pages/api/fiscal/nfe/rascunhos/index').default as Rota
/* eslint-enable @typescript-eslint/no-require-imports */

async function chamar(r0: Rota, method: string, body?: unknown, query: Linha = {}) {
    const r = { status: 0, corpo: undefined as unknown as Linha }
    const res = { status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    await r0({ method, body, query, cookies: {} } as unknown as NextApiRequest, res)
    return r
}

const ADMIN_T = { user_id: 'u-admin', tenant_id: T, role: 'admin', is_super_admin: false }
const INTERNA7 = 9876.54, VENDA7 = 9975.31 // a interna + IBS 0,1% (9,88) + CBS 0,9% (88,89)
const INTERNA8 = 4321.09, VENDA8 = 4364.30 // + IBS 4,32 + CBS 38,89
const P7 = precificar(ALUMINIO, INTERNA7, VENDA7, { ibs: 9.88, cbs: 88.89 })
const P8 = precificar(PVC, INTERNA8, VENDA8, { ibs: 4.32, cbs: 38.89 })
// o orçamento comercial com as duas famílias e o desconto global (14.339,61 → 13.500,00): o 1º degrau, como a venda o grava
const DESCONTO = distributeDiscountToItems([{ quantity: 1, unit_price: VENDA7 }, { quantity: 1, unit_price: VENDA8 }], 13500)
const NULO = null as unknown as string
const PRODUTO_IA = (n: number, nome: string): Linha => ({
    id: `p-ia-${n}`, code: `IA-${n}`, name: nome, ncm_code: '76101000', unit: 'UN', unidade_fiscal: NULO, product_type: 'PRODUZIDO', origem_mercadoria: 0, cst_icms: '00',
    cst_pis_cofins: '01', cst_ipi: '53', ipi_enquadramento: '999', cst_ibs_cbs_code: '000', cclass_trib: '000001', cest: NULO, gtin: NULO,
})
const breakdownDe = (n: number, interna: number) => {
    const t = linhaIa(n, 'x', 0, interna).tributos!
    return { regime: 'LUCRO_REAL', taxes_inside: t.filter((x) => ['ICMS', 'PIS', 'COFINS'].includes(x.type)), taxes_outside: t.filter((x) => ['IBS', 'CBS'].includes(x.type)) }
}
const gravadoDa = (orcamento: string, g: (typeof P7)[number]) => ({ orcamento_id: orcamento, tenant_id: T, ordem: g.ordem, quantidade: g.quantidade, tipologia: g.tipologia, largura_mm: g.largura_mm, altura_mm: g.altura_mm,
    valor_por_dentro: g.valor_por_dentro, valor_por_fora: g.valor_por_fora, componentes: g.porFora ? { por_fora: g.porFora } : NULO, removido_em: NULO })
const CLIENTE_COMPLETO: Linha = { tenant_id: T, document: '11.444.777/0001-61', is_pj: true, ie: '110042490114', ind_ie_dest: 1, is_icms_contributor: true, email: 'fiscal@ficticio.com.br',
    street: 'Avenida Paulista', number: '1000', complement: null, neighborhood: 'Bela Vista', city: 'São Paulo', codigo_municipio_ibge: '3550308', state_code: 'SP', cep: '01310-100' }

function popular() {
    ids = 0
    estado.escritas = []
    estado.ausente = null
    estado.chamador = ADMIN_T
    estado.permissoes = []
    estado.db = {
        tenants: [{ id: T, name: 'Esquadrias Ficticias Ltda', cnpj_cpf: '11.222.333/0001-81', cep: '90010-000', street: 'Rua das Esquadrias', number: '100', complement: null, neighborhood: 'Centro', city: 'Porto Alegre', state_code: 'RS', phone: null }],
        tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO', inscricao_estadual: '2243658792', state_code: 'RS' }],
        sped_configuracao: [{ tenant_id: T, cod_mun: '4314902' }],
        fiscal_nfe_configuracao: [{ tenant_id: T, serie: 1, proximo_numero: 501 }],
        users: [{ id: 'u-admin', tenant_id: T, name: 'Ana Ficticia' }],
        customers: [{ id: SERGIO, name: 'Sérgio Ficticio', ...CLIENTE_COMPLETO }, { id: MARTA, name: 'Marta Ficticia', ...CLIENTE_COMPLETO },
            { id: 'c-outro', tenant_id: OUTRO, name: 'Cliente de outra empresa', document: null }],
        sales: [
            { id: V1, tenant_id: T, sale_code: 'VD-SERG01', sale_date: '2026-12-28', created_at: '2026-12-28T10:00:00Z', status: 'COMPLETED', final_value: 13500, payment_method: 'PIX', freight_mode: 'CIF', customer_id: SERGIO, customers: { name: 'Sérgio Ficticio' } },
            { id: V2, tenant_id: T, sale_code: 'VD-SERG02', sale_date: '2026-12-29', created_at: '2026-12-29T10:00:00Z', status: 'COMPLETED', final_value: 3000, payment_method: 'BOLETO', freight_mode: 'CIF', customer_id: SERGIO, customers: { name: 'Sérgio Ficticio' } },
            { id: V3, tenant_id: T, sale_code: 'VD-MART01', sale_date: '2026-12-29', created_at: '2026-12-29T11:00:00Z', status: 'COMPLETED', final_value: 500, payment_method: 'PIX', freight_mode: 'CIF', customer_id: MARTA, customers: { name: 'Marta Ficticia' } },
        ],
        sale_items: [
            { id: 'si-a7', sale_id: V1, product_id: 'p-ia-7', service_id: null, description: null, quantity: 1, unit_price: DESCONTO[0].unit_price, discount: 0, freight_allocated_value: 0, accessories_allocated_value: 0, tax_breakdown: breakdownDe(7, INTERNA7), products: PRODUTO_IA(7, 'Esquadrias de alumínio') },
            { id: 'si-p8', sale_id: V1, product_id: 'p-ia-8', service_id: null, description: null, quantity: 1, unit_price: DESCONTO[1].unit_price, discount: 0, freight_allocated_value: 0, accessories_allocated_value: 0, tax_breakdown: breakdownDe(8, INTERNA8), products: PRODUTO_IA(8, 'Esquadrias de PVC') },
            { id: 'si-jan', sale_id: V2, product_id: PROD_JANELA, service_id: null, description: null, quantity: 2, unit_price: 1500, discount: 0, freight_allocated_value: 0, accessories_allocated_value: 0,
                tax_breakdown: { regime: 'LUCRO_REAL', taxes_inside: [{ type: 'ICMS', base: 3000, rate_pct: 0.17, amount: 510 }], taxes_outside: [] }, products: { ...PRODUTO_IA(0, 'Janela comum'), id: PROD_JANELA, code: 'JAN-1' } },
            { id: 'si-mar', sale_id: V3, product_id: PROD_JANELA, service_id: null, description: null, quantity: 1, unit_price: 500, discount: 0, freight_allocated_value: 0, accessories_allocated_value: 0, tax_breakdown: null, products: { ...PRODUTO_IA(0, 'Janela comum'), id: PROD_JANELA, code: 'JAN-1' } },
        ],
        products: [{ ...PRODUTO_IA(0, 'Janela comum'), id: PROD_JANELA, code: 'JAN-1', tenant_id: T, deleted_at: null }],
        orcamentista_orcamento: [{ id: 'o7', tenant_id: T, numero: 7, deleted_at: null }, { id: 'o8', tenant_id: T, numero: 8, deleted_at: null }],
        orcamentista_orcamento_item: [...P7.map((g) => gravadoDa('o7', g)), ...P8.map((g) => gravadoDa('o8', g))],
        cash_entries: [{ tenant_id: T, origin_type: 'SALE', origin_id: V1, type: 'INCOME', amount: 13500, due_date: '2026-12-28', is_active: true, reversal_of_entry_id: null }],
        pending_receivables: [],
        fiscal_nfe_rascunho: [],
        sale_item_reprecificado: [],
    }
}
beforeEach(popular)

const cent = (v: number) => Math.round(v * 100)
/** O 1º degrau gravado na venda, ao centavo: 9.391,24 + 4.108,76 = 13.500,00. */
const FAMILIAS = [9391.24, 4108.76]
const fotoDaVenda = () => JSON.stringify([estado.db.sales, estado.db.sale_items, estado.db.cash_entries, estado.db.pending_receivables])
type Painel = { pedidos: Array<{ saleId: string; gravado: boolean; avisos: string[]; familias: Array<{ codigo: string; valor: number; itens: Array<Linha> }> }>; notaAberta: Linha | null }

describe('a efetivação grava os itens reprecificados (fato histórico)', () => {
    it('Σ itens = família e Σ famílias = venda ao centavo; a segunda chamada não regrava; só a tabela nova é escrita', async () => {
        const antes = fotoDaVenda()
        const r = await chamar(rotaGravar, 'POST', { saleId: V1 })
        expect([r.status, r.corpo.jaGravado, r.corpo.itens]).toEqual([200, false, 5])
        expect(estado.escritas).toEqual(['insert:sale_item_reprecificado'])
        const linhas = estado.db.sale_item_reprecificado
        expect(linhas.every((l) => l.tenant_id === T && l.sale_id === V1)).toBe(true)
        const porFamilia = (cod: string) => linhas.filter((l) => l.familia_codigo === cod).reduce((s, l) => s + cent(Number(l.valor_total_com_por_fora)), 0)
        expect([porFamilia('IA-7'), porFamilia('IA-8')]).toEqual([cent(Number(DESCONTO[0].unit_price)), cent(Number(DESCONTO[1].unit_price))])
        expect(FAMILIAS.map(cent)).toEqual([porFamilia('IA-7'), porFamilia('IA-8')])
        expect(porFamilia('IA-7') + porFamilia('IA-8')).toBe(1350000)
        const de = await chamar(rotaGravar, 'POST', { saleId: V1 })
        expect([de.status, de.corpo.jaGravado]).toEqual([200, true])
        expect(estado.db.sale_item_reprecificado).toHaveLength(5)
        expect(fotoDaVenda()).toBe(antes)
    })

    it('quem não edita Vendas, Orçamentos nem o Fiscal recebe 403 e nada é gravado; a venda de outra empresa é 404', async () => {
        estado.chamador = { user_id: 'u-v', tenant_id: T, role: 'user', is_super_admin: false }
        expect((await chamar(rotaGravar, 'POST', { saleId: V1 })).status).toBe(403)
        estado.permissoes = [{ user_id: 'u-v', tenant_id: T, module: 'sales', can_edit: true }]
        expect((await chamar(rotaGravar, 'POST', { saleId: V1 })).status).toBe(200)
        estado.db.sale_item_reprecificado = []
        estado.chamador = { user_id: 'u-o', tenant_id: OUTRO, role: 'admin', is_super_admin: false }
        estado.escritas = []
        expect((await chamar(rotaGravar, 'POST', { saleId: V1 })).status).toBe(404)
        expect(estado.escritas).toEqual([])
    })
})

describe('rodada 2: os tributos dos itens pela decupagem congelada na venda (o recálculo pós-desconto)', () => {
    const RATES = { icms_pct: 17, pis_pct: 1.65, cofins_pct: 7.6, ipi_pct: 0, ibs_pct: 0.1, cbs_pct: 0.9, is_pct: 0 }
    const congelar = () => {
        for (const [id, custo] of [['si-a7', 4000], ['si-p8', 2000]] as const) {
            const l = estado.db.sale_items.find((x) => x.id === id)!
            l.tax_breakdown = { ...(l.tax_breakdown as Linha), decomposition_input: { isManual: false, isService: false, despesasOperacionaisPct: 0.2, costUnit: custo, productiveLaborUnit: 0, commissionPct: 5, profitPct: 10, rtPct: 0, rates: RATES } }
        }
    }

    it('com a decupagem congelada, a gravação leva o ICMS sobre a receita PÓS-DESCONTO de cada família (Σ base = a linha da venda), sem o aviso de "sem decupagem"', async () => {
        congelar()
        const r = await chamar(rotaGravar, 'POST', { saleId: V1 })
        expect(r.corpo.avisos as string[]).not.toContain(AVISO_SEM_DECUPAGEM)
        const icms = (fam: string) => estado.db.sale_item_reprecificado.filter((l) => l.familia_codigo === fam)
            .reduce((s, l) => s + cent(Number((l.tributos_por_dentro as Linha[]).find((t) => t.type === 'ICMS')!.base)), 0)
        expect([icms('IA-7'), icms('IA-8')]).toEqual(FAMILIAS.map(cent))
        // sem o congelado, a base era a da linha gravada, de antes do desconto (a interna de 9.876,54)
        expect(icms('IA-7')).not.toBe(cent(INTERNA7))
    })

    it('sem a decupagem congelada (venda anterior), o aviso nomeado; no Simples híbrido, o aviso dele (sem recalcular)', async () => {
        const a = await chamar(rotaGravar, 'POST', { saleId: V1 })
        expect(a.corpo.avisos as string[]).toContain(AVISO_SEM_DECUPAGEM)
        estado.db.sale_item_reprecificado = []
        congelar()
        estado.db.tenant_settings[0].tax_regime = 'SIMPLES_HIBRIDO'
        const b = await chamar(rotaGravar, 'POST', { saleId: V1 })
        expect((b.corpo.avisos as string[])[0]).toMatch(/^Simples híbrido: a dedução da base do IBS\/CBS/)
    })
})

describe('Fiscal › Emissão de NF-e: a lista de clientes e o painel do cliente', () => {
    it('a lista traz os clientes com pedidos, o vendido e o que falta faturar; o painel do Sérgio abre os dois pedidos com as famílias e os itens pós-desconto', async () => {
        await chamar(rotaGravar, 'POST', { saleId: V1 })
        const lista = await chamar(rotaClientes, 'GET')
        expect((lista.corpo.clientes as Linha[]).map((c) => [c.nome, c.pedidos, c.vendido, c.aFaturar])).toEqual([['Sérgio Ficticio', 2, 16500, 16500], ['Marta Ficticia', 1, 500, 500]])
        const p = (await chamar(rotaPainel, 'GET', undefined, { id: SERGIO })).corpo as unknown as Painel
        const v1 = p.pedidos.find((x) => x.saleId === V1)!
        expect([v1.gravado, v1.familias.map((f) => [f.codigo, f.valor, f.itens.length])]).toEqual([true, [['IA-7', FAMILIAS[0], 3], ['IA-8', FAMILIAS[1], 2]]])
        // o valor pós-desconto de cada item: abaixo do de antes, na proporção da família
        for (const i of v1.familias.flatMap((f) => f.itens)) expect(Number(i.valorTotalComPorFora) / Number(i.quantidade)).toBeLessThan(Number(i.valorUnitarioAntes))
        expect(v1.familias[0].itens.map((i) => [i.quantidade, i.emNotas, i.saldo])).toEqual([[2, 0, 2], [1, 0, 1], [3, 0, 3]])
    })

    it('a venda sem os itens gravados: o painel calcula na hora e diz "calculado agora, não gravado"; nada é gravado', async () => {
        estado.escritas = []
        const p = (await chamar(rotaPainel, 'GET', undefined, { id: SERGIO })).corpo as unknown as Painel
        const v1 = p.pedidos.find((x) => x.saleId === V1)!
        expect(v1.gravado).toBe(false)
        expect(v1.avisos[0]).toMatch(/^calculado agora, não gravado/)
        expect(v1.familias.map((f) => f.valor)).toEqual(FAMILIAS)
        expect(estado.escritas).toEqual([])
        // a venda comum (sem família da Precificação) não leva o aviso: nada muda nela
        expect(p.pedidos.find((x) => x.saleId === V2)!.avisos).toEqual([])
    })

    it('a precificação sem o valor por item (anterior a 30/11/2026): a família vai como linha inteira, com o aviso nomeado', async () => {
        estado.db.orcamentista_orcamento_item[3].valor_por_dentro = null
        const p = (await chamar(rotaPainel, 'GET', undefined, { id: SERGIO })).corpo as unknown as Painel
        const v1 = p.pedidos.find((x) => x.saleId === V1)!
        expect(v1.familias.map((f) => [f.codigo, f.itens.map((i) => i.origem)])).toEqual([['IA-7', ['PRECIFICACAO', 'PRECIFICACAO', 'PRECIFICACAO']], ['IA-8', ['LINHA_INTEIRA']]])
        expect(v1.avisos).toContain('a precificação IA-8 não tem o valor por item gravado (item 1; precificação anterior a 30/11/2026 — salve a precificação de novo): a família vai como linha inteira, editável na nota')
    })
})

describe('Enviar para a nota: as famílias se acumulam na nota em construção do cliente', () => {
    const itensDa = async (familia: string) => {
        const p = (await chamar(rotaPainel, 'GET', undefined, { id: SERGIO })).corpo as unknown as Painel
        return p.pedidos.find((x) => x.saleId === V1)!.familias.find((f) => f.codigo === familia)!.itens
    }

    it('só o alumínio → a nota leva os 3 itens do alumínio com o valor pós-desconto (o vProd é o por dentro); depois o PVC → a MESMA nota acumula os 5', async () => {
        await chamar(rotaGravar, 'POST', { saleId: V1 })
        const antes = fotoDaVenda()
        const alu = await itensDa('IA-7')
        estado.escritas = []
        const a = await chamar(rotaEnviar, 'POST', { itens: alu.map((i) => ({ saleId: V1, chave: i.chave })) }, { id: SERGIO })
        expect(a.status).toBe(200)
        expect(estado.escritas.filter((e) => !e.endsWith('fiscal_nfe_rascunho'))).toEqual([])
        const nota1 = (a.corpo.rascunho as { itens: Linha[] }).itens
        expect(nota1.map((i) => i.cProd)).toEqual(['IA-7-1', 'IA-7-2', 'IA-7-3'])
        expect(nota1.map((i) => i.vProd)).toEqual(alu.map((i) => i.valorTotal))
        expect(nota1.map((i) => [i.xPed, i.nItemPed])).toEqual([['VD-SERG01', '1'], ['VD-SERG01', '2'], ['VD-SERG01', '3']])
        expect([a.corpo.origem, a.corpo.clienteId, a.corpo.vendas]).toEqual(['SELECAO', SERGIO, [V1]])
        const pvc = await itensDa('IA-8')
        const b = await chamar(rotaEnviar, 'POST', { itens: pvc.map((i) => ({ saleId: V1, chave: i.chave })) }, { id: SERGIO })
        expect(b.corpo.id).toBe(a.corpo.id)
        expect(estado.db.fiscal_nfe_rascunho).toHaveLength(1)
        const nota2 = (b.corpo.rascunho as { itens: Linha[]; total: Linha }).itens
        expect(nota2.map((i) => i.cProd)).toEqual(['IA-7-1', 'IA-7-2', 'IA-7-3', 'IA-8-1', 'IA-8-2'])
        // a nota com as duas famílias inteiras: Σ vProd + Σ IBS/CBS por fora = a venda (13.500,00), ao centavo
        const t = (b.corpo.rascunho as { total: Linha }).total
        expect(cent(Number(t.vProd)) + cent(Number(t.vIBS)) + cent(Number(t.vCBS))).toBe(1350000)
        // o histórico: criou e os dois envios
        expect((b.corpo.historico as Linha[]).map((h) => h.tipo)).toEqual(['CRIADA', 'ITENS_ENVIADOS', 'ITENS_ENVIADOS'])
        // a venda e o caixa intactos
        expect(fotoDaVenda()).toBe(antes)
    })

    it('a quantidade parcial (2 das 4 janelas de PVC) e o saldo informativo: o painel mostra vendido / em notas / restante; passar do saldo é aviso', async () => {
        await chamar(rotaGravar, 'POST', { saleId: V1 })
        const pvc = await itensDa('IA-8')
        const r = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V1, chave: pvc[0].chave, quantidade: 2 }] }, { id: SERGIO })
        const it = (r.corpo.rascunho as { itens: Linha[] }).itens[0]
        expect([it.cProd, it.qCom, it.vProd]).toEqual(['IA-8-1', 2, Math.round(Number(pvc[0].valorUnitario) * 2 * 100) / 100])
        const depois = await itensDa('IA-8')
        expect([depois[0].quantidade, depois[0].emNotas, depois[0].saldo, depois[0].naNotaAberta]).toEqual([4, 2, 2, 2])
        // mais que o saldo: aviso (não pendência)
        const id = String(r.corpo.id)
        const x = await chamar(rotaRascunho, 'PUT', { escolhas: { ...(r.corpo.escolhas as Linha), itens: { [String(pvc[0].chave)]: { quantidade: 5 } } } }, { id })
        expect((x.corpo.avisos as Linha[]).map((a) => a.campo)).toContain('Item 1 · quantidade')
        expect((x.corpo.lista as Linha[]).map((p) => p.campo)).not.toContain('Item 1 · quantidade')
    })

    it('a lista de clientes desconta o que já está em notas: depois de enviar o alumínio, o Sérgio tem menos a faturar', async () => {
        const alu = await itensDa('IA-7')
        const n = await chamar(rotaEnviar, 'POST', { itens: alu.map((i) => ({ saleId: V1, chave: i.chave })) }, { id: SERGIO })
        const sergio = ((await chamar(rotaClientes, 'GET')).corpo.clientes as Linha[]).find((c) => c.clienteId === SERGIO)!
        expect([sergio.emNotas, sergio.aFaturar]).toEqual([n.corpo.valorTotal, Math.round((16500 - Number(n.corpo.valorTotal)) * 100) / 100])
        expect(Number(sergio.emNotas)).toBeGreaterThan(0)
    })

    it('a quantidade padrão é o saldo: com 1 das 4 janelas de PVC na nota da venda inteira, o envio sem quantidade leva 3', async () => {
        const pvc = await itensDa('IA-8')
        const venda = await chamar(rotaRascunhos, 'POST', { saleId: V1 })
        const chaves = ((venda.corpo.rascunho as { faturamento: Linha[] }).faturamento).map((l) => String(l.saleItemId))
        const itens = Object.fromEntries(chaves.map((k) => [k, k === pvc[0].chave ? { quantidade: 1 } : { excluido: true }]))
        await chamar(rotaRascunho, 'PUT', { escolhas: { itens } }, { id: String(venda.corpo.id) })
        const r = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V1, chave: pvc[0].chave }] }, { id: SERGIO })
        expect((r.corpo.rascunho as { itens: Linha[] }).itens.map((i) => [i.cProd, i.qCom])).toEqual([['IA-8-1', 3]])
    })

    it('o serviço não vai à NF-e (vai à NFS-e): 422 nomeando o item, e nada é gravado', async () => {
        estado.db.sale_items.push({ id: 'si-srv', sale_id: V2, product_id: null, service_id: 'srv-1', description: 'Instalação', quantity: 1, unit_price: 300, discount: 0, freight_allocated_value: 0, accessories_allocated_value: 0, tax_breakdown: null, products: null })
        estado.escritas = []
        const r = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V2, chave: 'si-srv' }] }, { id: SERGIO })
        expect([r.status, r.corpo.error]).toEqual([422, '"Instalação" é serviço: não vai à NF-e (vai à NFS-e).'])
        expect(estado.escritas).toEqual([])
    })

    it('a entrada é validada: o pedido sem uuid é 400, e a forma de pagamento fora da lista também', async () => {
        const a = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: 'VD-SERG01', chave: 'si-jan' }] }, { id: SERGIO })
        expect([a.status, a.corpo.error]).toEqual([400, 'itens[0].saleId: o id do pedido (uuid)'])
        const n = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V2, chave: 'si-jan' }] }, { id: SERGIO })
        const b = await chamar(rotaRascunho, 'PUT', { escolhas: { formaPagamento: 'OURO' } }, { id: String(n.corpo.id) })
        expect(b.status).toBe(400)
        expect(String(b.corpo.error)).toMatch(/^formaPagamento: valor fora da lista/)
    })

    it('um pedido de outro cliente não entra na nota do Sérgio (422), e nada é gravado', async () => {
        estado.escritas = []
        const r = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V3, chave: 'si-mar' }] }, { id: SERGIO })
        expect([r.status, r.corpo.error]).toEqual([422, 'O pedido VD-MART01 não é deste cliente: a nota por cliente junta só pedidos do mesmo cliente.'])
        expect(estado.escritas).toEqual([])
    })

    it('dois pedidos do mesmo cliente na mesma nota: cada item leva o seu pedido (xPed)', async () => {
        const alu = await itensDa('IA-7')
        const r = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V1, chave: alu[0].chave }, { saleId: V2, chave: 'si-jan' }] }, { id: SERGIO })
        expect((r.corpo.rascunho as { itens: Linha[] }).itens.map((i) => [i.cProd, i.xPed])).toEqual([['IA-7-1', 'VD-SERG01'], ['JAN-1', 'VD-SERG02']])
        expect(r.corpo.vendas).toEqual([V1, V2])
        // as formas de pagamento dos pedidos diferem (PIX e boleto): a forma da nota é escolhida na tela (pendência até lá)
        expect((r.corpo.lista as Linha[]).find((p) => p.campo === 'tPag')).toEqual({ secao: 'Pagamento', campo: 'tPag', oQue: 'falta a forma de pagamento da nota', onde: 'esta tela' })
    })
})

describe('Nova NF-e manual', () => {
    it('cria a nota do zero para um cliente do cadastro; o item do cadastro entra com os tributos vazios (pendências), e o ICMS entra à mão com motivo', async () => {
        const r = await chamar(rotaManual, 'POST', { clienteId: MARTA })
        expect([r.status, r.corpo.origem, r.corpo.clienteId, (r.corpo.rascunho as { dest: Linha }).dest.nome]).toEqual([200, 'MANUAL', MARTA, 'Marta Ficticia'])
        const id = String(r.corpo.id)
        const a = await chamar(rotaRascunho, 'PUT', { adicionarItem: { productId: PROD_JANELA, quantidade: 3, valorUnitario: 250 } }, { id })
        const it = (a.corpo.rascunho as { itens: Linha[] }).itens[0]
        expect([it.cProd, it.qCom, it.vProd]).toEqual(['JAN-1', 3, 750])
        expect((a.corpo.lista as Linha[]).map((p) => p.campo)).toEqual(expect.arrayContaining(['Item 1 · ICMS', 'tPag']))
        // na manual, o imposto que falta se informa na nota (não há venda onde corrigir)
        expect((a.corpo.lista as Linha[]).find((p) => p.campo === 'Item 1 · ICMS')).toEqual({ secao: 'Impostos', campo: 'Item 1 · ICMS', oQue: 'o CST 00 tributa o ICMS e a nota manual não tem o ICMS deste item', onde: 'esta tela (informe à mão, com motivo)' })
        const chave = String((a.corpo.rascunho as { faturamento: Linha[] }).faturamento[0].saleItemId)
        const b = await chamar(rotaRascunho, 'PUT', { escolhas: { ...(a.corpo.escolhas as Linha), formaPagamento: 'PIX', itens: { ...((a.corpo.escolhas as Linha).itens as Linha), [chave]: { quantidade: 3, tributos: { ICMS: { base: 750, aliquota: 17, motivo: 'venda balcão sem orçamento' } } } } } }, { id })
        expect(((b.corpo.rascunho as { itens: Linha[] }).itens[0].icms as Linha).vICMS).toBe(127.5)
        expect((b.corpo.lista as Linha[]).map((p) => p.campo)).not.toContain('tPag')
        expect((b.corpo.historico as Linha[]).map((h) => h.tipo)).toEqual(expect.arrayContaining(['CRIADA', 'ITEM_ACRESCENTADO', 'AJUSTE']))
    })

    it('acrescentar item do cadastro só vale na manual (a nota por cliente recebe itens dos pedidos): 409', async () => {
        const n = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V2, chave: 'si-jan' }] }, { id: SERGIO })
        const r = await chamar(rotaRascunho, 'PUT', { adicionarItem: { productId: PROD_JANELA, quantidade: 1, valorUnitario: 1 } }, { id: String(n.corpo.id) })
        expect(r.status).toBe(409)
    })
})

describe('outro tenant, permissão e a estrutura ausente', () => {
    it('outro tenant não vê o cliente (404), não envia (404) e a lista dele é vazia; nada é gravado', async () => {
        estado.chamador = { user_id: 'u-o', tenant_id: OUTRO, role: 'admin', is_super_admin: false }
        estado.escritas = []
        expect((await chamar(rotaPainel, 'GET', undefined, { id: SERGIO })).status).toBe(404)
        expect((await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V1, chave: 'si-a7-i1' }] }, { id: SERGIO })).status).toBe(404)
        expect((await chamar(rotaManual, 'POST', { clienteId: SERGIO })).status).toBe(404)
        expect((await chamar(rotaClientes, 'GET')).corpo.clientes).toEqual([])
        expect(estado.escritas).toEqual([])
    })

    it('só com Vendas (sem o Fiscal): ver e enviar são 403', async () => {
        estado.chamador = { user_id: 'u-v', tenant_id: T, role: 'user', is_super_admin: false }
        estado.permissoes = [{ user_id: 'u-v', tenant_id: T, module: 'sales', can_edit: true, can_view: true }]
        expect((await chamar(rotaClientes, 'GET')).status).toBe(403)
        expect((await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V1, chave: 'si-a7-i1' }] }, { id: SERGIO })).status).toBe(403)
    })

    it('sem a migração 20261231000500: enviar responde 409 com o aviso nomeado (nunca 500)', async () => {
        estado.ausente = 'fiscal_nfe_rascunho'
        const r = await chamar(rotaEnviar, 'POST', { itens: [{ saleId: V2, chave: 'si-jan' }] }, { id: SERGIO })
        expect(r.status).toBe(409)
    })
})
