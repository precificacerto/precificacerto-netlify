/**
 * PORTÃO — A PRECIFICAÇÃO FINAL DO ORÇAMENTO NA TELA DE PRODUTOS (o 1b, decisão 2 do dono do produto, 09/11/2026): "um modo 'orçamento' no
 * componente, sem segunda cópia da precificação", com as TRÊS travas que ele exigiu no PR da tela.
 *
 * Todo caso aqui RENDERIZA o `Content` de Produtos inteiro (com o `ProductPrice` de verdade) e lê o DOM: o que se afirma é o número que o
 * usuário vê, não a prop que chega.
 *
 *  (A) NÃO-REGRESSÃO DE DINHEIRO no caminho "produto": um produto com a forma do 1008 (dois itens com bruto e líquido, mão de obra em
 *      minutos, RT, comissão e lucro, ICMS 17%), com os TRÊS números de saída CONGELADOS — custo do produto, margem de contribuição aplicada e
 *      valor do produto precificado. Os números foram medidos com o `content.component.tsx` da `origin/main` de 09/11/2026 (antes do modo),
 *      e o modo novo não pode mudar nenhum deles.
 *  (B) A RECONCILIAÇÃO DA D2 SOBRE A TELA: o custo do produto que a TELA formou é a soma das linhas do orçamento (líquido + fabricação), ao
 *      centavo; e o contraste — a fabricação gravada com outro valor do minuto — não fecha, vira falta nomeada, e nada é gravado.
 *  (C) OS DOIS MODOS SÃO O MESMO CÁLCULO: o orçamento com o mesmo líquido, os mesmos minutos e os mesmos percentuais do produto mostra os
 *      mesmos três números. E cada modo fica no seu ramo: o produto não mostra nada do orçamento, o orçamento não toca em `products`.
 *  (D) "cálculo incompleto — recalcule"; a recusa nomeada sem NCM (nunca o PIS/COFINS zerado); a UF da venda interestadual.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import {
    FALTA_DA_REFERENCIA_DO_TENANT, FRASE_CALCULO_INCOMPLETO, faltaDaInternaDivergente,
    type GravacaoDaPrecificacao, type ItemNaPrecificacao, type OrcamentoNaPrecificacao,
} from '@/lib/atendimentos-ia/precificacao-do-orcamento'
import { FALTA_DO_ICMS, FALTA_DO_PIS_COFINS } from '@/utils/tributo-por-dentro-informado'
import { computeIvaDualOutside } from '@/utils/iva-dual-outside'
import { resolveProductCostAndLabor } from '@/utils/item-tax-rates'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: false, media: query, onchange: null as unknown,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

// ── O banco falso do navegador: responde por tabela e anota toda escrita ─────────────────────────────────────────────────────────
const banco = {
    respostas: {} as Record<string, unknown>,
    escritas: [] as Array<{ tabela: string; op: string; carga?: unknown }>,
    lidas: [] as string[],
}
function consulta(tabela: string) {
    banco.lidas.push(tabela)
    const resposta = () => Promise.resolve({ data: banco.respostas[tabela] ?? null, error: null })
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'or', 'in', 'limit', 'not', 'neq', 'ilike']) q[m] = () => q
    for (const op of ['update', 'insert', 'upsert', 'delete']) q[op] = (carga: unknown) => { banco.escritas.push({ tabela, op, carga }); return q }
    q.single = resposta
    q.maybeSingle = resposta
    q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => resposta().then(ok, erro)
    return q
}
const mockInvocacoes: string[] = []
jest.mock('@/supabase/client', () => ({
    supabase: {
        from: (t: string) => consulta(t),
        functions: { invoke: async (nome: string): Promise<unknown> => { mockInvocacoes.push(nome); return { data: null, error: null } } },
    },
}))
jest.mock('next/router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), query: {} }) }))
jest.mock('@/utils/get-tenant-id', () => ({ getTenantId: async () => 'tenant-1', getCurrentUserId: async () => 'usuario-1' }))
let mockCelular = false
jest.mock('@/contexts/device.context', () => ({ useDevice: () => ({ isMobile: mockCelular }) }))
jest.mock('@/page-parts/shared/classificacao-fiscal-block.component', () => ({ __esModule: true, default: (): null => null }))
// O `ProductPrice` é o de verdade em todo caso, MENOS quando `mockPrecoEmitido` está preenchido: aí ele emite esse preço e nada mais. É o único
// jeito de exercitar a recusa da interna DIVERGENTE do precificado — com a matriz governando (todos os regimes medidos), os dois coincidem.
let mockPrecoEmitido: import('@/page-parts/products/product-price.component').PrecoEmitido | null = null
jest.mock('@/page-parts/products/product-price.component', () => {
    const real = jest.requireActual('@/page-parts/products/product-price.component')
    const R = jest.requireActual('react')
    return {
        ...real,
        ProductPrice: (props: { onFinalPriceWithTaxesChange?: (d: unknown) => void }) => {
            R.useEffect(() => { if (mockPrecoEmitido) props.onFinalPriceWithTaxesChange?.(mockPrecoEmitido) })
            return mockPrecoEmitido ? null : R.createElement(real.ProductPrice, props)
        },
    }
})

/* eslint-disable @typescript-eslint/no-require-imports */
const { Content } = require('@/page-parts/products/content.component') as typeof import('@/page-parts/products/content.component')
const { FRASE_SEM_PRECO } = require('@/page-parts/atendimentos-ia/itens-precificados.component') as typeof import('@/page-parts/atendimentos-ia/itens-precificados.component')
const { TopoDoOrcamento, AvisoDoFiscalDivergente } = require('@/page-parts/atendimentos-ia/topo-do-orcamento.component') as typeof import('@/page-parts/atendimentos-ia/topo-do-orcamento.component')
const { fiscalDivergente, fraseDoFiscalDivergente } = require('@/lib/atendimentos-ia/precificacao-do-orcamento') as typeof import('@/lib/atendimentos-ia/precificacao-do-orcamento')
const { CAMPOS_DO_CLIENTE } = require('@/lib/atendimentos-ia/arquivo-do-orcamento') as typeof import('@/lib/atendimentos-ia/arquivo-do-orcamento')
/* eslint-enable @typescript-eslint/no-require-imports */

// ── O cenário: a De Paula medida (Lucro Real, industrialização, 40.813,03 ÷ 52.800 min) ─────────────────────────────────────────
const CUSTO_MENSAL = 40813.03
const USUARIO = {
    tenant_id: 'tenant-1', taxableRegime: 'LUCRO_REAL', calcType: 'INDUSTRIALIZATION',
    monthlyWorkloadInMinutes: 220, unitMeasure: 'HOURS', numProductiveSectorEmployee: 4, // 4 × 220 h × 60 = 52.800 min
    taxableRegimeValue: 0,
} as unknown as import('@/types/logged-user.type').LoggedUser
const CALC_BASE = {
    laborCostMonthly: CUSTO_MENSAL, adminLaborCostMonthly: 9000, fixedExpenseMonthly: 15000, laborPercent: 0,
    indirectLaborPct: 4, fixedExpensePct: 10.39, financialCommitmentsPct: 0, variableExpensePct: 6.41, financialExpensePct: 0.42,
    structurePct: 17.22, taxPct: 0, taxLabel: '', isMei: false, productiveValuePerMinute: 0, monthlyWorkloadMinutes: 0,
} as unknown as import('@/types/calc-base.type').CalcBaseType
const MINUTOS_DA_EMPRESA = 52800
const VALOR_DO_MINUTO = CUSTO_MENSAL / MINUTOS_DA_EMPRESA

// ── (A) O produto com a forma do 1008: dois itens (bruto e líquido), 150 min de MO, RT 3, comissão 5, lucro 10, ICMS 17 ─────────────
const PRODUTO_1008 = {
    id: 'p-1008', code: '1008', name: 'Esquadria de referência', description: '', unitType: 'UN', quantity: 1, salePrice: 0,
    productType: 'PRODUZIDO', baseItemId: null, status: 'ACTIVE', ncm_code: '', section_id: null, commission_table_id: 'tabela-1',
    items: [
        { id: 'i-perfil', name: 'Perfil', quantity: 9, referenceQuantity: 1, unitType: 'UN', price: 9 * 79.6, referencePrice: 79.6 },
        { id: 'i-vidro', name: 'Vidro', quantity: 3.5, referenceQuantity: 1, unitType: 'UN', price: 3.5 * 61.25, referencePrice: 61.25 },
    ],
    productPriceInfo: { productProfitPercent: 10, salesCommissionPercent: 5, rtReservePercent: 3, productWorkloadInMinutes: 150 },
    profit_percent: 10, commission_percent: 5, rt_reserve_percent: 3, icms_pct: 17, pis_cofins_pct: 7.6775, additional_irpj_percent: 0,
    ibs_pct: 0, cbs_pct: 0, is_pct: 0, ipi_pct: 0,
} as unknown as import('@/server/model/product').IProductModel
const ITENS_DA_API = [
    { id: 'i-perfil', name: 'Perfil', quantity: 1, unitType: 'UN', price: 79.6, cost_gross: 96.8, cost_net: 79.6, measure_quantity: 1 },
    { id: 'i-vidro', name: 'Vidro', quantity: 1, unitType: 'UN', price: 61.25, cost_gross: 70, cost_net: 61.25, measure_quantity: 1 },
] as unknown as import('@/server/model/item').IItemModel[]

/**
 * OS NÚMEROS CONGELADOS — medidos com o `content.component.tsx` da `origin/main` (09/11/2026), antes do modo "orçamento". Mudar qualquer
 * um é mudar o preço de 170 produtos vivos: quem precisar mudar traz a decisão do dono do produto, não ajusta o número.
 */
const CONGELADO = { custo: 'R$ 1.046,73', mc: '33,702%', precificado: 'R$ 3.105,80' }

// ── O orçamento: as esquadrias calculadas, com o mesmo líquido e os mesmos minutos do produto acima ──────────────────────────────
const LIQUIDO_TOTAL = 9 * 79.6 + 3.5 * 61.25 // 930,775 — o mesmo do produto
const item = (k: number, liquido: number, minutos: number, extra: Partial<ItemNaPrecificacao> = {}): ItemNaPrecificacao => ({
    id: `00000000-0000-4000-8000-00000000000${k}`, ordem: k, tipologia: 'DP-02', largura_mm: 1500, altura_mm: 1200, quantidade: 1,
    calculo_id: 'c-1', calculado_em: '2026-11-09T12:00:00.000Z', atualizado_em: '2026-11-09T12:00:00.000Z',
    custo_bruto_materiais: liquido * 1.2, custo_liquido_materiais: liquido, tempo_fabricacao_min: minutos, valor_minuto: VALOR_DO_MINUTO,
    custo_fabricacao: minutos * VALOR_DO_MINUTO, custo_liquido_total: liquido + minutos * VALOR_DO_MINUTO,
    ...extra,
})
const orcamento = (extra: Partial<OrcamentoNaPrecificacao> = {}): OrcamentoNaPrecificacao => {
    const itens = extra.itens ?? [item(1, 700, 90), item(2, LIQUIDO_TOTAL - 700, 60)]
    return {
        id: 'o-1', numero: 42, nome: 'Geronimo Silva', comissao_percentual: 5, reserva_tecnica_percentual: 3, lucro_projetado_percentual: 10,
        valor_total_bruto: itens.reduce((t, i) => t + (i.custo_bruto_materiais ?? 0) + (i.custo_fabricacao ?? 0), 0),
        valor_total_liquido: itens.reduce((t, i) => t + (i.custo_liquido_total ?? 0), 0),
        valor_venda: null, valor_operacao_interna: null, ncm_code: '7610.10.00', sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null, formato: { formato: 'FABRICACAO' },
        ...extra, itens,
    }
}

// ── Montar e ler ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const montados: Array<() => void> = []
afterEach(() => { while (montados.length) montados.pop()!() })
beforeEach(() => {
    mockCelular = false
    mockPrecoEmitido = null
    banco.escritas = []
    banco.lidas = []
    mockInvocacoes.length = 0
    banco.respostas = {
        tenant_settings: { ibs_reference_pct: 0, cbs_reference_pct: 0, state_code: 'RS' },
        brazilian_states: { icms_internal_rate: 0.17 },
        // o NCM do orçamento na tabela: PIS 1,65% + COFINS 7,60% (não cumulativo)
        ncm_codes: { pis_rate_nao_cumulativo: 0.0165, cofins_rate_nao_cumulativo: 0.076 },
    }
})
const esperar = async () => { for (let k = 0; k < 6; k++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
const mensagens = () => ({ success: jest.fn(), error: jest.fn(), open: jest.fn(), warning: jest.fn() }) as unknown as import('antd/es/message/interface').MessageInstance

async function montar(props: Partial<React.ComponentProps<typeof Content>>, usuario = USUARIO) {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    const erro = jest.spyOn(console, 'error').mockImplementation(() => {})
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => {})
    // eslint-disable-next-line testing-library/no-unnecessary-act -- a raiz do React 19 monta aqui, sem a testing-library (como os outros testes de tela)
    await act(async () => {
        root.render(<Content messageApi={mensagens()} isEditingMode={false} itemsFromApi={[]} calcBase={CALC_BASE} currentUser={usuario} {...props} />)
    })
    await esperar()
    montados.push(() => { act(() => root.unmount()); host.remove(); erro.mockRestore(); aviso.mockRestore() })
    return host
}
/** O valor ao lado de um rótulo do `ProductPrice` (a última célula da linha do rótulo). */
function valorDe(host: HTMLElement, rotulo: string): string {
    const el = Array.from(host.querySelectorAll('span, div')).find((e) => e.children.length === 0 && (e.textContent ?? '').trim() === rotulo)
    if (!el) throw new Error(`rótulo ausente: ${rotulo}`)
    let linha = el.parentElement as HTMLElement
    while (linha && linha.children.length < 2) linha = linha.parentElement as HTMLElement
    return (linha.lastElementChild?.textContent ?? '').replace(/\u00a0/g, ' ').trim()
}
const tresNumeros = (host: HTMLElement) => ({
    custo: valorDe(host, 'Custo produto'),
    mc: valorDe(host, 'Margem de contribuição aplicada'),
    precificado: valorDe(host, 'Valor do produto precificado'),
})
const reais = (s: string) => Number(s.replace('R$', '').trim().replace(/\./g, '').replace(',', '.'))
const botao = (host: HTMLElement, texto: string) =>
    Array.from(host.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === texto) as HTMLButtonElement | undefined
async function clicar(b: HTMLButtonElement | undefined) {
    if (!b) throw new Error('botão ausente')
    await act(async () => { b.click() })
    await esperar()
}

// ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('(A) NÃO-REGRESSÃO DE DINHEIRO — o caminho "produto", com a forma do 1008, sai com os números de antes do modo', () => {
    it('custo do produto, margem de contribuição aplicada e valor do produto precificado: os CONGELADOS', async () => {
        const host = await montar({ isEditingMode: true, product: PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(tresNumeros(host)).toEqual(CONGELADO)
    })
    it('o produto não mostra nada do orçamento: título, itens editáveis, o "Incluir", e nenhum aviso de orçamento', async () => {
        const host = await montar({ isEditingMode: true, product: PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(host.textContent).toContain('Itens do produto')
        expect(botao(host, 'Incluir')).toBeDefined()
        expect(host.querySelector('[data-avisos-do-orcamento]')).toBeNull()
        expect(host.querySelector('[data-cabecalho-do-orcamento]')).toBeNull()
        expect(host.textContent).not.toContain('Salvar precificação do orçamento')
        const minutos = host.querySelector('input[name="productWorkloadInMinutes"]') as HTMLInputElement
        expect(minutos.readOnly).toBe(false)
    })
    it('com a margem acabando, o produto grava o preço que EXIBE — como na main (a correção de Produtos é PR próprio)', async () => {
        // O caso discrimina o aviso de "preço não formado" passado ao produto: com IBS/CBS por fora, o preço exibido (e emitido) não é o
        // do motor; se o produto zerasse o emitido, gravaria o do motor. NÃO afirma que o número está certo: é o comportamento medido na
        // main em 09/11/2026 (o defeito de produção registrado pelo dono do produto), e este PR não o muda.
        const p = { ...PRODUTO_1008, profit_percent: 50, ibs_pct: 1, cbs_pct: 9,
            productPriceInfo: { ...(PRODUTO_1008 as unknown as { productPriceInfo: object }).productPriceInfo, productProfitPercent: 50 } } as unknown as typeof PRODUTO_1008
        const host = await montar({ isEditingMode: true, product: p, itemsFromApi: ITENS_DA_API })
        const exibido = Array.from(host.querySelectorAll('div')).find((d) => d.children.length === 0 && (d.textContent ?? '').trim() === 'Preço de Venda por Unidade')
        const preco = reais((exibido?.parentElement?.parentElement?.querySelector('div[style*="font-size: 28px"]')?.textContent ?? '').replace(/\/.*$/, ''))
        await clicar(botao(host, 'Salvar alterações'))
        const gravados = banco.escritas.filter((e) => e.tabela === 'products').map((e) => (e.carga as { sale_price?: number })?.sale_price).filter((v) => v !== undefined)
        expect(preco).toBeGreaterThan(0)
        expect(gravados.length).toBeGreaterThan(0)
        for (const v of gravados) expect(v).toBeCloseTo(preco, 2)
    })
    it('o salvar do produto continua indo a products — e não ao caminho do orçamento', async () => {
        const host = await montar({ isEditingMode: true, product: PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        await clicar(botao(host, 'Salvar alterações'))
        expect(banco.escritas.some((e) => e.tabela === 'products' && e.op === 'update')).toBe(true)
    })
})

describe('(B) A RECONCILIAÇÃO DA D2 SOBRE A TELA — o custo que a tela formou é a soma das linhas do orçamento', () => {
    it('fecha ao centavo: custo do produto na tela == Σ (líquido + fabricação) dos itens', async () => {
        const o = orcamento()
        const host = await montar({ orcamento: o, onSalvarOrcamento: jest.fn() })
        const soma = o.itens.reduce((t, i) => t + (i.custo_liquido_materiais as number) + (i.custo_fabricacao as number), 0)
        expect(Math.abs(reais(valorDe(host, 'Custo produto')) - soma)).toBeLessThanOrEqual(0.01)
        expect(host.querySelector('[data-reconciliacao]')?.getAttribute('data-reconciliacao')).toBe('fecha')
        expect(host.querySelector('[data-faltas-do-orcamento]')).toBeNull()
    })
    it('CONTRASTE: a fabricação gravada com outro valor do minuto NÃO fecha, vira falta, e nada é gravado', async () => {
        const outroMinuto = VALOR_DO_MINUTO * 1.1
        const o = orcamento({ itens: [item(1, 700, 90, { custo_fabricacao: 90 * outroMinuto, custo_liquido_total: 700 + 90 * outroMinuto })] })
        const salvar = jest.fn()
        const host = await montar({ orcamento: o, onSalvarOrcamento: salvar })
        expect(host.querySelector('[data-reconciliacao]')?.getAttribute('data-reconciliacao')).toBe('nao-fecha')
        expect(host.querySelector('[data-faltas-do-orcamento]')?.textContent).toContain('a mão de obra ou o material mudou depois do cálculo')
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).not.toHaveBeenCalled()
    })
})

describe('(C) OS DOIS MODOS SÃO O MESMO CÁLCULO, e cada um fica no seu ramo', () => {
    it('o orçamento com o mesmo líquido, os mesmos minutos, os mesmos percentuais e o mesmo PIS/COFINS do produto mostra os MESMOS três números', async () => {
        // o PIS/COFINS do orçamento é o da EMPRESA (11/11/2026): 9,25% × (1 − ICMS 17% do RS) = 7,6775%, o mesmo do produto de referência
        const produto = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, pis_cofins_pct: 7.6775 } as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        const doOrcamento = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        expect(tresNumeros(doOrcamento)).toEqual(tresNumeros(produto))
        expect(tresNumeros(doOrcamento).custo).toBe(CONGELADO.custo)
    })
    it('0053 — TODAS as linhas da precificação do orçamento são as do produto, com os mesmos valores (mesmo componente, mesmo custo, mesmos percentuais)', async () => {
        const produto = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, pis_cofins_pct: 7.6775 } as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        const doOrcamento = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        const LINHAS = ['Mão de obra administrativa', 'Despesas fixas', 'Despesas variáveis', 'Despesas financeiras', 'Compromissos Financeiros', 'RT — Comissão Reserva Técnica',
            'Comissão total do vendedor', 'Lucro', 'IRPJ (15% sobre lucro)', 'CSLL (9% sobre lucro)', 'Alíq. adicional IRPJ', 'ICMS (%)']
        const BLOCOS = ['Margem de contribuição aplicada', 'Coeficiente da operação por fora (c)', 'Valor do produto precificado']
        // cada linha existe no orçamento (valorDe lança se faltar) e vale o mesmo que no produto, ao centavo
        // a linha da tabela de precificação: o rótulo na segunda célula e a linha INTEIRA (% original, % efetivo, valor) como texto
        const linha = (h: HTMLElement, rotulo: string) => {
            // 0068: no orçamento a linha do PIS/Cofins é UMA só e se chama "PIS/Cofins" (sem "(%)"); no produto continua "PIS/Cofins (%)"
            if (rotulo === 'PIS/Cofins (%)' && h === doOrcamento) rotulo = 'PIS/Cofins'
            const tr = Array.from(h.querySelectorAll('tr')).find((r) => Array.from(r.children).some((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim().startsWith(rotulo)))
            if (!tr) throw new Error(`linha ausente: ${rotulo}`)
            return Array.from(tr.querySelectorAll('td')).map((c) => (c.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()).slice(-2)
        }
        for (const l of LINHAS) expect([l, linha(doOrcamento, l)]).toEqual([l, linha(produto, l)])
        for (const b of BLOCOS) expect([b, valorDe(doOrcamento, b)]).toEqual([b, valorDe(produto, b)])
        // o PIS/Cofins tem o mesmo valor; só o rótulo difere (o do orçamento é o da empresa, o do produto é o da NCM)
        expect(linha(doOrcamento, 'PIS/Cofins (%)')).toEqual(linha(produto, 'PIS/Cofins (% NCM)'))
    })
    it('0053 — comissão, lucro e RT são editáveis à mão no orçamento, e qualquer mudança recalcula na hora (e vai ao salvar)', async () => {
        const salvar = jest.fn<Promise<string[] | null>, [GravacaoDaPrecificacao]>(async () => null)
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar })
        const antes = valorDe(host, 'Valor do produto precificado')
        const tr = Array.from(host.querySelectorAll('tr')).find((r) => Array.from(r.children).some((c) => (c.textContent ?? '').trim().startsWith('Lucro')))!
        const campo = tr.querySelector('input') as HTMLInputElement
        expect(campo).not.toBeNull()
        expect(campo.readOnly || campo.disabled).toBe(false)
        const poe = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { poe.call(campo, '20'); campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })) })
        expect(valorDe(host, 'Valor do produto precificado')).not.toBe(antes)
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar.mock.calls[0][0].lucro_projetado_percentual).toBe(20)
    })
    it('a entrada do orçamento é o LÍQUIDO e os MINUTOS: com outro líquido o custo muda, e pelo líquido', async () => {
        const host = await montar({ orcamento: orcamento({ itens: [item(1, 1000, 150)] }), onSalvarOrcamento: jest.fn() })
        expect(reais(valorDe(host, 'Custo produto'))).toBeCloseTo(1000 + Math.round(150 * VALOR_DO_MINUTO * 100) / 100, 2)
    })
    it('o cabeçalho é o do orçamento, fixo e só leitura: código = o número, o cliente, Produzido, UN, Orçamentos I.A.', async () => {
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        expect(host.textContent).toContain('Precificação do orçamento 42')
        // o NÚMERO EXIBIDO (23/11/2026) no título, quando o servidor o manda
        const comExibido = await montar({ orcamento: { ...orcamento(), numero_exibido: '27-PVC' }, onSalvarOrcamento: jest.fn() })
        expect(comExibido.textContent).toContain('Precificação do orçamento 27-PVC')
        expect(host.querySelector('[data-tipo-do-orcamento]')?.textContent).toContain('Produzido')
        const campo = (rotulo: string) => host.querySelector(`input[aria-label="${rotulo}"]`) as HTMLInputElement
        expect(campo('Código').value).toBe('42')
        expect(campo('Cliente').value).toBe('Geronimo Silva')
        expect(campo('Seção').value).toBe('Precificação')
        expect(campo('Unidade de Medida').value).toBe('UN')
        for (const r of ['Código', 'Cliente', 'Seção', 'Unidade de Medida']) expect(campo(r).disabled).toBe(true)
    })
    it('os itens são as esquadrias, só leitura: sem o "Incluir", e os minutos da fabricação travados', async () => {
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        expect(host.textContent).toContain('Itens do orçamento')
        expect(host.textContent).toContain('Item 1 — DP-02 1500 x 1200 mm')
        expect(botao(host, 'Incluir')).toBeUndefined()
        const minutos = host.querySelector('input[name="productWorkloadInMinutes"]') as HTMLInputElement
        expect(minutos.readOnly).toBe(true)
        expect(minutos.value).toBe('150')
        // as colunas são as do orçamento (bruto, líquido, fabricação, total), sem editar quantidade nem excluir item
        const cabecalhos = Array.from(host.querySelectorAll('thead th')).map((t) => (t.textContent ?? '').trim())
        expect(cabecalhos).toEqual(expect.arrayContaining(['Item', 'Quantidade', 'Bruto', 'Líquido', 'Fabricação', 'Total']))
        expect(host.querySelector('button[aria-label="Excluir"]')).toBeNull()
    })
    it('no celular os minutos do orçamento também ficam travados', async () => {
        mockCelular = true
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        const minutos = host.querySelector('input[name="productWorkloadInMinutes"]') as HTMLInputElement
        expect(minutos.readOnly).toBe(true)
    })
    it('num tenant de REVENDA o orçamento continua PRODUZIDO (os itens do orçamento, não a revenda)', async () => {
        // O CUSTO, ali, fica sem a mão de obra: o motor lê o calcType do tenant ("item produzido em tenant de revenda é combinação ainda
        // não definida pela regra", content.component). A reconciliação então NÃO fecha, e o preço não se grava — recusa, não número errado.
        const revenda = { ...USUARIO, calcType: 'RESALE' } as typeof USUARIO
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() }, revenda)
        expect(host.textContent).toContain('Itens do orçamento')
        expect(host.querySelector('[data-reconciliacao]')?.getAttribute('data-reconciliacao')).toBe('nao-fecha')
    })
    it('salvar grava NO ORÇAMENTO o preço que a tela formou, com o fiscal e os percentuais — e nada em products', async () => {
        const salvar = jest.fn<Promise<string[] | null>, [GravacaoDaPrecificacao]>(async () => null)
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar })
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).toHaveBeenCalledTimes(1)
        const g = salvar.mock.calls[0][0]
        expect(g).toMatchObject({
            ncm_code: null, sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null,
            comissao_percentual: 5, reserva_tecnica_percentual: 3, lucro_projetado_percentual: 10,
        })
        // o valor gravado é o "Preço de Venda por Unidade" que a tela exibe — o mesmo número que Produtos grava em sale_price
        const exibido = Array.from(host.querySelectorAll('div')).find((d) => d.children.length === 0 && (d.textContent ?? '').trim() === 'Preço de Venda por Unidade')
        const preco = reais((exibido?.parentElement?.parentElement?.querySelector('div[style*="font-size: 28px"]')?.textContent ?? '').replace(/\/.*$/, ''))
        expect(preco).toBeGreaterThan(0)
        expect(g.valor_venda).toBeCloseTo(preco, 2)
        expect(banco.escritas.filter((e) => e.tabela === 'products' || e.tabela === 'product_items' || e.tabela === 'stock')).toEqual([])
    })
})

describe('(H) O ORÇAMENTO VIRA PRODUTO NA TABELA DO VENDEDOR, pelo salvar do produto comum (dono do produto, 16/11/2026)', () => {
    const TABELA = { id: 'tabela-cristiano', nome: 'Orçamentos Cristiano' }
    const escritasDe = (tabela: string) => banco.escritas.filter((e) => e.tabela === tabela)
    it('com a tabela do vendedor: grava o produto IA-<número>, com o nome, a tabela, 1 unidade e o preço que o orçamento gravou — sem insumos nem estoque', async () => {
        banco.respostas.products = []
        let gravado = 0
        const salvar = jest.fn(async (g: GravacaoDaPrecificacao) => { gravado = g.valor_venda; return { tabela: TABELA, aviso: null as string | null } })
        const depois = jest.fn()
        const msg = mensagens()
        // o nome leva o NÚMERO EXIBIDO (23/12/2026); o código continua o número próprio
        const host = await montar({ orcamento: { ...orcamento(), numero_exibido: '27-PVC' }, onSalvarOrcamento: salvar, onOrcamentoSalvo: depois, messageApi: msg })
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        const inseridos = escritasDe('products').filter((e) => e.op === 'insert')
        expect(inseridos).toHaveLength(1)
        expect(inseridos[0].carga).toMatchObject({
            tenant_id: 'tenant-1', code: 'IA-42', name: '27-PVC — Geronimo Silva', commission_table_id: 'tabela-cristiano',
            yield_quantity: 1, unit: 'UN', product_type: 'PRODUZIDO', profit_percent: 10, commission_percent: 5, rt_reserve_percent: 3,
        })
        const carga = inseridos[0].carga as { sale_price: number; cost_total: number }
        expect(gravado).toBeGreaterThan(0)
        expect(carga.sale_price).toBeCloseTo(gravado, 2)
        expect(carga.cost_total).toBeGreaterThan(0)
        // os tributos e o destino das categorias vão como no produto comum (é o que a decomposição lê)
        const extras = escritasDe('products').filter((e) => e.op === 'update').map((e) => e.carga as Record<string, unknown>)
        expect(extras.some((x) => 'icms_pct' in x && 'pis_cofins_pct' in x && 'sale_price_after_taxes' in x)).toBe(true)
        expect(extras.some((x) => 'destination_snapshot' in x)).toBe(true)
        expect(escritasDe('product_items')).toEqual([])
        expect(escritasDe('stock')).toEqual([])
        expect(depois).toHaveBeenCalledTimes(1)
        // o motor fiscal NÃO roda: ele formaria o custo só pelos insumos, que o orçamento não tem
        expect(mockInvocacoes).toEqual([])
        // A DECOMPOSIÇÃO DO ORÇAMENTO COMERCIAL lê este produto e separa materiais e mão de obra AO CENTAVO, pela mesma função que ela usa
        const o = orcamento()
        const materiais = o.itens.reduce((t, i) => t + (i.custo_liquido_materiais ?? 0), 0)
        const fabricacao = o.itens.reduce((t, i) => t + (i.custo_fabricacao ?? 0), 0)
        expect((inseridos[0].carga as { productive_labor_total: number }).productive_labor_total).toBeCloseTo(fabricacao, 2)
        const comoOComercialLe = { ...(inseridos[0].carga as object), product_items: [] as unknown[], pricing_calculations: [] as unknown[], labor_costs: [] as unknown[] }
        const { costTotal, productiveLaborUnit } = resolveProductCostAndLabor(comoOComercialLe)
        expect(productiveLaborUnit).toBeCloseTo(fabricacao, 2)
        expect(costTotal).toBeCloseTo(materiais, 1)
    })
    it('precificado de novo: ATUALIZA o produto IA-<número> que já está na empresa, e não cria outro', async () => {
        banco.respostas.products = [{ id: 'p-ia-42' }]
        const salvar = jest.fn(async () => ({ tabela: TABELA, aviso: null as string | null }))
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar })
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(escritasDe('products').filter((e) => e.op === 'insert')).toEqual([])
        expect(escritasDe('products').some((e) => e.op === 'update' && (e.carga as { code?: string }).code === 'IA-42')).toBe(true)
    })
    it('sem tabela (o aviso nomeado): nada em products, o aviso aparece, e a página relê', async () => {
        const salvar = jest.fn(async () => ({ tabela: null as { id: string; nome: string } | null, aviso: 'A precificação foi salva, mas o orçamento não entrou em tabela de produtos: o vendedor X não tem tabela de produtos.' }))
        const depois = jest.fn()
        const msg = mensagens()
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar, onOrcamentoSalvo: depois, messageApi: msg })
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(escritasDe('products')).toEqual([])
        expect(msg.warning).toHaveBeenCalledWith(expect.stringContaining('não tem tabela de produtos'), 10)
        expect(depois).toHaveBeenCalledTimes(1)
    })
})

describe('(D) AS FALTAS NOMEADAS — nada se grava com falta', () => {
    it('"cálculo incompleto — recalcule": item com cálculo e o orçamento sem os totais; o botão recalcula', async () => {
        const recalcular = jest.fn(async () => {})
        const salvar = jest.fn()
        const host = await montar({ orcamento: orcamento({ valor_total_bruto: null, valor_total_liquido: null }), onSalvarOrcamento: salvar, onRecalcularOrcamento: recalcular })
        const aviso = host.querySelector('[data-estado-do-calculo]')
        expect(aviso?.getAttribute('data-estado-do-calculo')).toBe('incompleto')
        expect(aviso?.textContent).toContain(FRASE_CALCULO_INCOMPLETO)
        await clicar(botao(host, 'Recalcular'))
        expect(recalcular).toHaveBeenCalledTimes(1)
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).not.toHaveBeenCalled()
    })
    it('SEM NCM (11/11/2026) a precificação SALVA: o NCM não bloqueia nada, e vai NULO', async () => {
        const salvar = jest.fn(async (): Promise<string[] | null> => null)
        const host = await montar({ orcamento: orcamento({ ncm_code: null }), onSalvarOrcamento: salvar })
        expect(host.querySelector('[data-faltas-do-orcamento]')).toBeNull()
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).toHaveBeenCalledTimes(1)
        expect((salvar.mock.calls[0] as unknown[])[0]).toMatchObject({ ncm_code: null })
    })
    it('sem NCM o PIS/COFINS é o da REFERÊNCIA DO TENANT (Lucro Real, ICMS do RS 17%): 9,25% × (1 − 17%), a mesma margem do produto com 7,6775%', async () => {
        const comReferencia = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, pis_cofins_pct: 7.6775 } as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        const semPis = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, pis_cofins_pct: 0 } as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        const doOrcamento = await montar({ orcamento: orcamento({ ncm_code: null }), onSalvarOrcamento: jest.fn() })
        expect(valorDe(doOrcamento, 'Margem de contribuição aplicada')).toBe(valorDe(comReferencia, 'Margem de contribuição aplicada'))
        expect(valorDe(doOrcamento, 'Margem de contribuição aplicada')).not.toBe(valorDe(semPis, 'Margem de contribuição aplicada'))
    })
    it('sem NCM e SEM a referência do tenant (a UF não cadastrada): a falta nomeada, e nada se grava — nunca um zero inventado', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0, cbs_reference_pct: 0, state_code: null }
        const salvar = jest.fn()
        const host = await montar({ orcamento: orcamento({ ncm_code: null }), onSalvarOrcamento: salvar })
        expect(host.querySelector('[data-faltas-do-orcamento]')?.textContent).toContain(FALTA_DA_REFERENCIA_DO_TENANT)
        // e o NULO não vira zero (10/11/2026): sem a referência, o PIS/COFINS fica NÃO INFORMADO — a margem não sai e a falta é nomeada
        expect(valorDe(host, 'Margem de contribuição aplicada')).toBe('—')
        expect(host.querySelector('[data-preco-nao-formado]')?.textContent).toContain(FALTA_DO_PIS_COFINS)
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).not.toHaveBeenCalled()
    })
    it('o PIS/COFINS ZERO INFORMADO é zero (10/11/2026): o produto com 0 gravado forma margem, sem a faixa do preço não formado', async () => {
        const zeroInformado = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, pis_cofins_pct: 0 } as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(valorDe(zeroInformado, 'Margem de contribuição aplicada')).toMatch(/^\d+,\d{3}%$/)
        expect(zeroInformado.querySelector('[data-preco-nao-formado]')).toBeNull()
    })
    it('a UF cadastrada mas sem ICMS interno também é falta da referência', async () => {
        banco.respostas.brazilian_states = { icms_internal_rate: null }
        const host = await montar({ orcamento: orcamento({ ncm_code: null }), onSalvarOrcamento: jest.fn() })
        expect(host.querySelector('[data-faltas-do-orcamento]')?.textContent).toContain(FALTA_DA_REFERENCIA_DO_TENANT)
    })
    it('o orçamento SEM preço e sem fiscal (o orçamento 1) abre no PRESET e grava INTRAESTADUAL e CONSUMIDOR_FINAL', async () => {
        const salvar = jest.fn(async (): Promise<string[] | null> => null)
        const host = await montar({ orcamento: orcamento({ ncm_code: null, sale_scope: null, buyer_type: null }), onSalvarOrcamento: salvar })
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).toHaveBeenCalledTimes(1)
        expect((salvar.mock.calls[0] as unknown[])[0]).toMatchObject({ sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null, ncm_code: null })
    })
    it.each([
        ['o motor recusa (lucro 95%)', 95],
        ['o motor forma e a margem com ICMS e PIS/COFINS acaba (lucro 50%)', 50],
    ])('o preço que não se forma não se grava, nem o de antes: %s', async (_, lucro) => {
        const salvar = jest.fn()
        const host = await montar({ orcamento: orcamento({ lucro_projetado_percentual: lucro }), onSalvarOrcamento: salvar })
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).not.toHaveBeenCalled()
        expect(host.querySelector('[data-recusas-do-orcamento]')?.textContent).toContain('o preço formado')
    })
    it('o PIS/COFINS do orçamento é SEMPRE o da empresa (7,6775%), mesmo com um NCM gravado nele: a tabela de NCM não é lida (11/11/2026)', async () => {
        const com925 = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, pis_cofins_pct: 9.25 } as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        banco.lidas = []
        const doOrcamento = await montar({ orcamento: orcamento({ ncm_code: '7610.10.00' }), onSalvarOrcamento: jest.fn() })
        expect(valorDe(doOrcamento, 'Margem de contribuição aplicada')).toBe(CONGELADO.mc)
        expect(valorDe(doOrcamento, 'Margem de contribuição aplicada')).not.toBe(valorDe(com925, 'Margem de contribuição aplicada'))
        expect(banco.lidas).not.toContain('ncm_codes')
    })
})

describe('(F) A EMPRESA É A FONTE ÚNICA DOS IMPOSTOS, e o fiscal é invisível (dono do produto, 11/11/2026)', () => {
    it('o bloco Fiscal SAI do orçamento — NCM, "Onde vende?", tipo de comprador e UF não são montados; no produto continuam', async () => {
        const doOrcamento = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        for (const t of ['Contexto da Venda', 'Onde vende?', 'Tipo de comprador', 'Estado de destino']) expect(doOrcamento.textContent).not.toContain(t)
        expect(doOrcamento.querySelector('input[id$="ncm_code"]')).toBeNull()
        const doProduto = await montar({ product: PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(doProduto.textContent).toContain('Onde vende?')
        expect(doProduto.querySelector('input[id$="ncm_code"]')).not.toBeNull()
    })
    const linha = (host: HTMLElement, rotulo: string) =>
        Array.from(host.querySelectorAll('tr')).find((tr) => Array.from(tr.querySelectorAll('td')).some((td) => (td.textContent ?? '').trim() === rotulo)) as HTMLElement | undefined
    it('ICMS e PIS/COFINS vêm da empresa como SUGERIDO e são editáveis à mão (0044, 27/11/2026): o ICMS e o PIS/Cofins NOMINAL têm campo; o efetivo é só leitura; no produto continuam editáveis', async () => {
        const doOrcamento = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        expect(linha(doOrcamento, 'ICMS (%)')).toBeDefined()
        expect(linha(doOrcamento, 'ICMS (%)')!.querySelector('input')).not.toBeNull()
        // o PIS/Cofins EFETIVO (nominal × (1 − ICMS)) é calculado: sem campo; o editável é o NOMINAL
        // 0066: UMA linha de PIS/Cofins, com o texto de onde vem o %; o campo do NOMINAL (a edição manual) fica nela
        const pis = Array.from(doOrcamento.querySelectorAll('tr')).filter((tr) => (tr.querySelector('td:nth-child(2)')?.textContent ?? '').startsWith('PIS/Cofins'))
        expect(pis).toHaveLength(1)
        expect(doOrcamento.textContent).not.toContain('PIS/Cofins nominal (%)')
        const explicacao = pis[0].querySelector('[data-pis-cofins-explicacao]')!.textContent!
        expect(explicacao).toMatch(/^= nominal 9,25% × \(1 − ICMS \d+,\d+%\); o ICMS fica fora da base$/)
        // 0068: a alíquota cheia (9,25%) é só leitura; o campo editável é o % usado no cálculo (7,6775), e cabe tudo numa linha só
        expect(pis[0].querySelector('[data-pis-cofins-aliquota-cheia]')!.textContent).toBe('9,25%')
        expect((pis[0].querySelector('input') as HTMLInputElement).value).toMatch(/^7,67/)
        expect(explicacao).not.toMatch(/efetivo/i)
        expect(pis[0].querySelectorAll('input')).toHaveLength(1)
        // sem edição nenhuma, nada está marcado como manual
        expect(doOrcamento.textContent).not.toContain('manual')
        const doProduto = await montar({ isEditingMode: true, product: PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(linha(doProduto, 'ICMS (%)')?.querySelector('input')).not.toBeNull()
    })
    it('IBS ZERO aparece e entra como zero; CBS NULO aparece com o campo VAZIO (nunca zero) — e nenhum dos dois impede o preço (0067)', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0, cbs_reference_pct: null, state_code: 'RS' }
        const salvar = jest.fn(async (): Promise<string[] | null> => null)
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar })
        expect(host.textContent).toContain('IBS — Imposto sobre Bens e Serviços (%)')
        // 0067: o título e os dois tributos SEMPRE visíveis; a CBS sem alíquota tem o campo vazio, não zero
        expect(host.textContent).toContain('IVA DUAL (IBS + CBS)')
        expect(host.textContent).toContain('CBS — Contribuição sobre Bens e Serviços (%)')
        const cbs = Array.from(host.querySelectorAll('div')).find((d) => d.children.length === 0 && (d.textContent ?? '').trim() === 'CBS — Contribuição sobre Bens e Serviços (%)')
        expect((cbs?.parentElement?.querySelector('input') as HTMLInputElement).value).toBe('')
        // o campo do IBS existe, com o valor da empresa como sugerido, e se edita à mão (0044)
        const ibs = Array.from(host.querySelectorAll('div')).find((d) => d.children.length === 0 && (d.textContent ?? '').trim() === 'IBS — Imposto sobre Bens e Serviços (%)')
        const campo = ibs?.parentElement?.querySelector('input') as HTMLInputElement
        expect(campo.disabled).toBe(false)
        // UM fator de redução da alíquota, logo abaixo do título, e a alíquota com a redução ao lado
        expect(host.querySelectorAll('[data-fator-do-iva-dual]')).toHaveLength(1)
        expect(host.textContent).toContain('Fator de redução da alíquota (%)')
        expect(host.querySelector('[data-iva-dual-formula]')?.textContent).toBe('% efetivo 0,00% = 0,00% × (1 − 0,00%)')
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).toHaveBeenCalledTimes(1)
    })
    it('0044: editar o IBS à mão marca "manual", recalcula, o botão volta ao valor das credenciais, e o salvar leva SÓ o editado', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0.1, cbs_reference_pct: 0.9, state_code: 'RS' }
        const salvar = jest.fn(async (_c: Record<string, unknown>): Promise<string[] | null> => null)
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar })
        const campoDoIbs = () => {
            const rot = Array.from(host.querySelectorAll('div')).find((d) => d.children.length === 0 && (d.textContent ?? '').trim() === 'IBS — Imposto sobre Bens e Serviços (%)')
            return rot?.parentElement?.querySelector('input') as HTMLInputElement
        }
        expect(host.textContent).not.toContain('manual')
        await act(async () => {
            const c = campoDoIbs()
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
            c.focus(); set.call(c, '1,5'); c.dispatchEvent(new Event('input', { bubbles: true })); c.blur()
        })
        await esperar()
        expect(host.textContent).toContain('manual')
        const voltar = Array.from(host.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') ?? '').includes('Voltar IBS')) as HTMLButtonElement
        expect(voltar).toBeDefined()
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).toHaveBeenCalledTimes(1)
        expect((salvar.mock.calls[0][0] as Record<string, unknown>).tributos_manuais).toEqual({ ibs: { pct: 1.5 } })
        await clicar(voltar)
        expect(host.textContent).not.toContain('manual')
    })
    it('0068: IBS e CBS do orçamento têm a MESMA base e os MESMOS R$ do produto com o mesmo custo e os mesmos percentuais (centavo a centavo)', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0.1, cbs_reference_pct: 0.9, state_code: 'RS' }
        const produto = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, pis_cofins_pct: 7.6775, ibs_pct: 0.1, cbs_pct: 0.9 } as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        const doOrcamento = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        const rs = (h: HTMLElement, rotulo: string) => {
            const rot = Array.from(h.querySelectorAll('div')).find((d) => d.children.length === 0 && (d.textContent ?? '').trim() === rotulo)
            return (rot?.parentElement?.textContent ?? '').match(/R\$\s*[\d.]+,\d{2}/g)?.slice(-1)[0]
        }
        for (const r of ['IBS — Imposto sobre Bens e Serviços (%)', 'CBS — Contribuição sobre Bens e Serviços (%)']) {
            expect(rs(doOrcamento, r)).toBeDefined()
            expect(rs(doOrcamento, r)).not.toBe('R$ 0,00')
            expect(rs(doOrcamento, r)).toBe(rs(produto, r))
        }
    })
    it('0069: sem os dois textos do IVA dual; a proposta (PDF) leva carimbo na URL e, com edição não salva, o clique avisa em vez de abrir o arquivo velho', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0.1, cbs_reference_pct: 0.9, state_code: 'RS' }
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn(), rodapeDoOrcamento: <a href="/api/x/arquivo?v=1" data-abrir-arquivo="">Abrir proposta (PDF)</a> } as never)
        expect(host.textContent).not.toContain('Zero é diferente de vazio')
        expect(host.textContent).not.toContain('As reduções não se acumulam')
        const link = host.querySelector('[data-abrir-arquivo]') as HTMLAnchorElement
        expect(link).not.toBeNull()
        // edição não salva: muda o IBS e clica no link
        await act(async () => {
            const rot = Array.from(host.querySelectorAll('div')).find((d) => d.children.length === 0 && (d.textContent ?? '').trim() === 'IBS — Imposto sobre Bens e Serviços (%)')
            const c = rot?.parentElement?.querySelector('input') as HTMLInputElement
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
            c.focus(); set.call(c, '1,5'); c.dispatchEvent(new Event('input', { bubbles: true })); c.blur()
        })
        await esperar()
        const ev = new MouseEvent('click', { bubbles: true, cancelable: true })
        link.dispatchEvent(ev)
        expect(ev.defaultPrevented).toBe(true)
        // sem edição (montagem nova), o link abre normalmente
        const limpo = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn(), rodapeDoOrcamento: <a href="/api/x/arquivo?v=1" data-abrir-arquivo="">Abrir proposta (PDF)</a> } as never)
        const ev2 = new MouseEvent('click', { bubbles: true, cancelable: true })
        ;(limpo.querySelector('[data-abrir-arquivo]') as HTMLElement).dispatchEvent(ev2)
        expect(ev2.defaultPrevented).toBe(false)
    })
    it('0067: o fator de redução único grava o MESMO valor em reducao_ibs e reducao_cbs, com a marca "manual"', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0.1, cbs_reference_pct: 0.9, state_code: 'RS' }
        const salvar = jest.fn(async (_c: Record<string, unknown>): Promise<string[] | null> => null)
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar })
        await act(async () => {
            // 0068: DROP-DOWN com as faixas do produto
            const sel = host.querySelector('[data-fator-do-iva-dual] .ant-select-selector') as HTMLElement
            sel.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
        })
        await esperar()
        await act(async () => {
            const op = Array.from(document.querySelectorAll('.ant-select-item-option')).find((o) => (o.textContent ?? '').startsWith('30%')) as HTMLElement
            op.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        })
        await esperar()
        expect(Array.from(host.querySelectorAll('[data-iva-dual-formula]')).map((e) => e.textContent)).toEqual(['% efetivo 0,07% = 0,10% × (1 − 30,00%)', '% efetivo 0,63% = 0,90% × (1 − 30,00%)'])
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect((salvar.mock.calls[0][0] as Record<string, unknown>).tributos_manuais).toEqual({ reducao_ibs: { pct: 30 }, reducao_cbs: { pct: 30 } })
    })
    it('com a referência da empresa preenchida, a CBS também aparece', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0, cbs_reference_pct: 0, state_code: 'RS' }
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        expect(host.textContent).toContain('CBS — Contribuição sobre Bens e Serviços (%)')
    })
    it('o TOPO do orçamento: os nove campos do cliente com os rótulos do PDF, e o campo sem dado EM BRANCO (nunca zero, nunca escondido)', () => {
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- a raiz do React 19 monta aqui, sem a testing-library (como em `montar`)
        act(() => {
            root.render(<TopoDoOrcamento cliente={{ nome: 'Geraldo Huck', telFixo: null, celular: '(51) 99999-0000', email: null, tel2: null, endereco: 'Porto Alegre', ieRg: null, cep: null, cnpjCpf: null }} />)
        })
        montados.push(() => { act(() => root.unmount()); host.remove() })
        const campos = Array.from(host.querySelectorAll('[data-campo-do-cliente]'))
        expect(campos.map((c) => c.getAttribute('data-campo-do-cliente'))).toEqual(CAMPOS_DO_CLIENTE.map(([, k]) => k))
        expect(campos.map((c) => c.firstElementChild?.textContent)).toEqual(CAMPOS_DO_CLIENTE.map(([r]) => r))
        const valor = (k: string) => host.querySelector(`[data-campo-do-cliente="${k}"] [data-valor-do-cliente]`)?.textContent
        expect(valor('nome')).toBe('Geraldo Huck')
        expect(valor('celular')).toBe('(51) 99999-0000')
        for (const k of ['telFixo', 'email', 'tel2', 'ieRg', 'cep', 'cnpjCpf']) expect(valor(k)).toBe('')
    })
})

describe('(G) A CHAVE É O MODELO: só o orçamento DE INDUSTRIALIZAÇÃO leva os tributos da empresa (dono do produto, 11/11/2026)', () => {
    it('um orçamento de REVENDA NÃO herda "imposto da empresa": o bloco Fiscal fica, o ICMS se edita, e a referência da empresa não é cobrada', async () => {
        // sem a UF da empresa: no orçamento de industrialização isto seria falta nomeada (seção F); na revenda, não é cobrado
        banco.respostas.tenant_settings = { ibs_reference_pct: 0, cbs_reference_pct: null, state_code: null }
        const host = await montar({ orcamento: orcamento(), prefill: { productType: 'REVENDA' }, onSalvarOrcamento: jest.fn() })
        expect(host.textContent).toContain('Onde vende?')
        expect(host.querySelector('[data-faltas-do-orcamento]')?.textContent ?? '').not.toContain(FALTA_DA_REFERENCIA_DO_TENANT)
        const icms = Array.from(host.querySelectorAll('tr')).find((tr) => Array.from(tr.querySelectorAll('td')).some((td) => (td.textContent ?? '').trim() === 'ICMS (%)'))
        expect(icms?.querySelector('input')).not.toBeNull()
    })
    it('PRODUTOS, sem orçamento nenhum: um produto de REVENDA e um PRODUZIDO continuam com o ICMS editável — o comportamento do orçamento não vaza', async () => {
        const linhaDoIcms = (host: HTMLElement) => Array.from(host.querySelectorAll('tr'))
            .find((tr) => Array.from(tr.querySelectorAll('td')).some((td) => (td.textContent ?? '').trim() === 'ICMS (%)'))
        const revenda = await montar({ prefill: { productType: 'REVENDA' } })
        expect(revenda.textContent).toContain('Onde vende?')
        expect(linhaDoIcms(revenda)?.querySelector('input')).not.toBeNull()
        const produzido = await montar({ prefill: { productType: 'PRODUZIDO' } })
        expect(linhaDoIcms(produzido)?.querySelector('input')).not.toBeNull()
    })
    it('e o de INDUSTRIALIZAÇÃO, com a mesma empresa sem UF: a falta da referência aparece e o bloco Fiscal não', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0, cbs_reference_pct: null, state_code: null }
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        expect(host.textContent).not.toContain('Onde vende?')
        expect(host.querySelector('[data-faltas-do-orcamento]')?.textContent).toContain(FALTA_DA_REFERENCIA_DO_TENANT)
    })
    it('o AVISO do fiscal divergente diz o que está gravado e que o salvar volta ao preset; sem divergência, não aparece', () => {
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        const d = fiscalDivergente({ sale_scope: 'INTERESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: 'SP', ncm_code: null })
        // eslint-disable-next-line testing-library/no-unnecessary-act -- a raiz do React 19 monta aqui, sem a testing-library (como em `montar`)
        act(() => { root.render(<><AvisoDoFiscalDivergente divergencia={d} /><div data-vazio=""><AvisoDoFiscalDivergente divergencia={[]} /></div></>) })
        montados.push(() => { act(() => root.unmount()); host.remove() })
        const aviso = host.querySelector('[data-fiscal-divergente]')?.textContent ?? ''
        expect(aviso).toBe(fraseDoFiscalDivergente(d))
        expect(aviso).toContain('o escopo da venda INTERESTADUAL')
        expect(aviso).toContain('a UF de destino SP')
        expect(aviso).toContain('volta ao padrão')
        expect(host.querySelector('[data-vazio]')?.innerHTML).toBe('')
    })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('(E) AS DECISÕES DE 11/11/2026 — a interna gravada, a faixa dos itens precificados e a mão de obra sem valor', () => {
    const ITENS_DO_ARQUIVO: import('@/lib/atendimentos-ia/arquivo-do-orcamento').ItemDoArquivo[] = [
        { ordem: 1, quantidade: 1, largura_mm: 1500, altura_mm: 1200, tipologia: 'DP-02', descricao: 'JANELA DE CORRER', tipo: 'Janela', fornecedor: 'Wolf', linha: 'EUROPA 42',
          ambientes: 'Sala (1)', corPerfil: 'Branco', corAcessorio: 'Branco', vidro: 'incolor 4 mm comum', variaveis: ['ARREMATE INTERNO: 65 mm'], definicoes: [], obs: null, desenho: null, figura: null, semFigura: null },
        { ordem: 2, quantidade: 1, largura_mm: 600, altura_mm: 600, tipologia: 'DP-01', descricao: 'MAXIM-AR', tipo: 'Janela', fornecedor: 'Wolf', linha: 'DESIGN',
          ambientes: null, corPerfil: 'Branco', corAcessorio: null, vidro: 'mini boreal', variaveis: [], definicoes: [], obs: null, desenho: null, figura: null, semFigura: null },
    ]
    it('o salvar leva a OPERAÇÃO INTERNA que a tela mostrou, ao centavo — e, com a matriz governando, ela é o valor do produto precificado', async () => {
        const salvar = jest.fn<Promise<string[] | null>, [GravacaoDaPrecificacao]>(async () => null)
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar })
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).toHaveBeenCalledTimes(1)
        const g = salvar.mock.calls[0][0]
        expect(g.valor_operacao_interna).toBe(reais(valorDe(host, 'Valor do produto precificado')))
        expect(g.valor_operacao_interna).toBeGreaterThan(0)
        expect(Math.round(g.valor_operacao_interna * 100)).toBeLessThanOrEqual(Math.round(g.valor_venda * 100))
    })
    it('0052 — na página do orçamento a tabela dos itens NÃO se repete dentro da precificação (os itens com custo são a seção de cima); a margem, os itens precificados e o link ficam', async () => {
        const link = <a href="/api/atendimentos-ia/orcamentos/o-1/arquivo" data-abrir-arquivo="">Abrir proposta (PDF)</a>
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn(), itensDoArquivo: ITENS_DO_ARQUIVO, rodapeDoOrcamento: link, semTabelaDeItens: true })
        const cabecalhos = Array.from(host.querySelectorAll('thead th')).map((t) => (t.textContent ?? '').trim())
        expect(cabecalhos).not.toContain('Bruto')
        expect(cabecalhos).not.toContain('Líquido')
        expect(botao(host, 'Salvar precificação do orçamento')).toBeDefined()
        expect(host.querySelector('[data-itens-precificados]')).not.toBeNull()
        expect(host.querySelector('[data-abrir-arquivo]')?.textContent).toBe('Abrir proposta (PDF)')
        // 0066: o link vai para a borda DIREITA, abaixo do total dos itens
        expect((host.querySelector("[data-rodape-do-orcamento]") as HTMLElement).style.textAlign).toBe("right")
        // o contraste: sem a prop (a página /precificacao), a tabela dos itens continua
        const atalho = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn(), itensDoArquivo: ITENS_DO_ARQUIVO })
        expect(Array.from(atalho.querySelectorAll('thead th')).map((t) => (t.textContent ?? '').trim())).toEqual(expect.arrayContaining(['Bruto', 'Líquido']))
    })
    it('0072: cada item mostra UM valor (sem por dentro/por fora) e a soma dos itens é o Preço Final com Impostos da tela', async () => {
        banco.respostas.tenant_settings = { ibs_reference_pct: 0.1, cbs_reference_pct: 0.9, state_code: 'RS' }
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn(), itensDoArquivo: ITENS_DO_ARQUIVO })
        const faixa = host.querySelector('[data-itens-precificados]') as HTMLElement
        expect(faixa.querySelectorAll('[data-por-dentro-e-por-fora]').length).toBe(0)
        expect(faixa.textContent).not.toMatch(/por dentro|por fora/i)
        const dinheiro = (t: string) => Number(t.replace(/[^\d,]/g, '').replace(',', '.'))
        const totais = Array.from(faixa.querySelectorAll('[data-valor-do-item] strong')).map((e) => dinheiro(e.textContent ?? ''))
        const totalDaFaixa = dinheiro((faixa.querySelector('[data-total-dos-itens] span:last-child') as HTMLElement).textContent ?? '')
        expect(Math.round(totais.reduce((a, b) => a + b, 0) * 100)).toBe(Math.round(totalDaFaixa * 100))
        const resumo = Array.from(host.querySelectorAll('div')).find((d) => (d.textContent ?? '').trim().startsWith('Preço Final com Impostos') && d.children.length === 2)
        if (resumo) expect(dinheiro((resumo.children[1] as HTMLElement).textContent ?? '')).toBe(totalDaFaixa)
    })
    it('0053 — a seção TOTAL: o preço final do orçamento com cada item precificado (rateado pelo custo do item), e o link da proposta logo abaixo', async () => {
        const link = <a href="/api/atendimentos-ia/orcamentos/o-1/arquivo" data-abrir-arquivo="">Abrir proposta (PDF)</a>
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn(), itensDoArquivo: ITENS_DO_ARQUIVO, rodapeDoOrcamento: link })
        const faixa = host.querySelector('[data-itens-precificados]') as HTMLElement
        expect(faixa.textContent).toContain('Total do orçamento')
        expect(faixa.querySelectorAll('[data-item-precificado]').length).toBe(ITENS_DO_ARQUIVO.length)
        expect(faixa.querySelector('[data-total-dos-itens]')?.firstElementChild?.textContent).toBe('Total')
        const total = reais((faixa.querySelector('[data-total-dos-itens]')?.lastElementChild?.textContent ?? '').trim())
        const somaDasLinhas = Array.from(faixa.querySelectorAll('[data-valor-do-item] strong')).reduce((t, e) => t + reais((e.textContent ?? '').trim()), 0)
        expect(Math.round(total * 100)).toBe(Math.round(somaDasLinhas * 100))
        expect(host.querySelector('[data-abrir-arquivo]')?.textContent).toBe('Abrir proposta (PDF)')
    })
    it('A ORDEM DO FIM DA TELA (dono do produto, 11/11/2026, revisada depois de ver a tela): o botão, ABAIXO dele os itens precificados, ABAIXO deles o link do PDF', async () => {
        const link = <a href="/api/atendimentos-ia/orcamentos/o-1/arquivo" data-abrir-arquivo="">Abrir o último arquivo do orçamento (PDF)</a>
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn(), itensDoArquivo: ITENS_DO_ARQUIVO, rodapeDoOrcamento: link })
        const botaoSalvar = botao(host, 'Salvar precificação do orçamento') as HTMLButtonElement
        const faixa = host.querySelector('[data-itens-precificados]') as HTMLElement
        const abrir = host.querySelector('[data-abrir-arquivo]') as HTMLElement
        expect(faixa).not.toBeNull()
        expect(abrir).not.toBeNull()
        const segue = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
        expect(segue(botaoSalvar, faixa)).toBe(true)
        expect(segue(faixa, abrir)).toBe(true)
        // e o link é o ÚLTIMO elemento da tela do orçamento
        expect(host.querySelectorAll('[data-abrir-arquivo]')).toHaveLength(1)
    })
    it('o Produto não ganha rodapé: a prop é só do modo orçamento', async () => {
        const host = await montar({ isEditingMode: true, product: PRODUTO_1008, itemsFromApi: ITENS_DA_API, rodapeDoOrcamento: <a data-abrir-arquivo="">x</a> })
        expect(host.querySelector('[data-abrir-arquivo]')).toBeNull()
    })
    it('os itens precificados: as variáveis, precificados um a um pelo rateio exato, e o total = a interna', async () => {
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn(), itensDoArquivo: ITENS_DO_ARQUIVO })
        const faixa = host.querySelector('[data-itens-precificados]') as HTMLElement
        expect(faixa).not.toBeNull()
        expect(faixa.querySelector('[data-item-precificado="1"] [data-variaveis-do-item]')?.textContent).toBe('ARREMATE INTERNO: 65 mm')
        const valores = Array.from(faixa.querySelectorAll('[data-valor-do-item] strong')).map((e) => reais(e.textContent ?? ''))
        expect(valores).toHaveLength(2)
        const total = reais(faixa.querySelector('[data-total-dos-itens]')?.lastElementChild?.textContent ?? '')
        expect(Math.round(valores.reduce((a, b) => a + b, 0) * 100)).toBe(Math.round(total * 100))
        expect(total).toBe(reais(valorDe(host, 'Valor do produto precificado')))
    })
    it('no ORÇAMENTO a linha da mão de obra é só o tempo total, em minutos, sem valor; no PRODUTO o valor continua', async () => {
        const doOrcamento = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        expect(doOrcamento.textContent).toContain('Tempo total de produção da obra')
        expect(doOrcamento.querySelector('[data-valor-da-mao-de-obra]')?.textContent).toBe('')
        const doProduto = await montar({ product: PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(doProduto.querySelector('[data-valor-da-mao-de-obra]')?.textContent).toMatch(/^R\$ [\d.]+,\d{2}$/)
    })
    it('o orçamento da família de REVENDA (23/11/2026): o tipo diz Revenda, e a linha da mão de obra SOME — no computador e no celular', async () => {
        const rev = () => orcamento({ formato: { formato: 'REVENDA' }, itens: [{ ...item(1, 1000, 0), valor_minuto: null, custo_fabricacao: 0, custo_liquido_total: 1000 }] })
        const host = await montar({ orcamento: rev(), onSalvarOrcamento: jest.fn() })
        expect(host.querySelector('[data-tipo-do-orcamento]')?.textContent).toContain('Revenda')
        expect(host.querySelector('[data-tipo-do-orcamento]')?.textContent).not.toContain('Produzido')
        expect(host.textContent).not.toContain('Tempo total de produção da obra')
        expect(host.querySelector('[data-valor-da-mao-de-obra]')).toBeNull()
        // a tabela dos itens NÃO tem a coluna do tempo (a Fabricação): "revenda não terá tempo de fabricação" — nunca "0 min"
        const cabecalhos = Array.from(host.querySelectorAll('thead th')).map((t) => (t.textContent ?? '').trim())
        expect(cabecalhos).toEqual(expect.arrayContaining(['Item', 'Quantidade', 'Bruto', 'Líquido', 'Total']))
        expect(cabecalhos.filter((c) => c === 'Fabricação')).toEqual([])
        expect(host.textContent).not.toContain(`${(0).toLocaleString('pt-BR')} min`)
        mockCelular = true
        const celular = await montar({ orcamento: rev(), onSalvarOrcamento: jest.fn() })
        expect(celular.textContent).not.toContain('Tempo total de produção da obra')
    })
    it('NO CELULAR também: o orçamento não mostra o valor da mão de obra; o produto mostra', async () => {
        mockCelular = true
        const doOrcamento = await montar({ orcamento: orcamento(), onSalvarOrcamento: jest.fn() })
        expect(doOrcamento.textContent).toContain('Tempo total de produção da obra')
        expect(doOrcamento.querySelector('[data-valor-da-mao-de-obra]')?.textContent ?? '').not.toMatch(/R\$/)
        const doProduto = await montar({ product: PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(doProduto.querySelector('[data-valor-da-mao-de-obra]')?.textContent).toMatch(/R\$ [\d.]+,\d{2}/)
    })
    it('SEM preço formado a faixa diz isso, e não mostra valor nem total — nunca zero', async () => {
        const host = await montar({ orcamento: orcamento({ lucro_projetado_percentual: 95 }), onSalvarOrcamento: jest.fn(), itensDoArquivo: ITENS_DO_ARQUIVO })
        const faixa = host.querySelector('[data-itens-precificados]') as HTMLElement
        expect(faixa.querySelector('[data-sem-preco]')?.textContent).toBe(FRASE_SEM_PRECO)
        expect(faixa.querySelector('[data-total-dos-itens]')).toBeNull()
        expect(faixa.textContent).not.toMatch(/R\$/)
    })
    it('a interna DIVERGENTE do valor precificado em mais de um centavo: o salvar recusa nomeando, e nada vai à rota', async () => {
        mockPrecoEmitido = { finalPrice: 3000, basePrice: 3000, externalOpsCoefficient: null, operacaoInterna: 2900, valorPrecificado: 2950 }
        const salvar = jest.fn()
        const host = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar })
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).not.toHaveBeenCalled()
        expect(host.querySelector('[data-recusas-do-orcamento]')?.textContent).toContain(faltaDaInternaDivergente(2900, 2950))
        mockPrecoEmitido = { finalPrice: 3000, basePrice: 3000, externalOpsCoefficient: null, operacaoInterna: 2900, valorPrecificado: 2900.01 }
        const salvar2 = jest.fn(async (): Promise<string[] | null> => null)
        const host2 = await montar({ orcamento: orcamento(), onSalvarOrcamento: salvar2 })
        await clicar(botao(host2, 'Salvar precificação do orçamento'))
        expect(salvar2).toHaveBeenCalledTimes(1)
        expect((salvar2.mock.calls[0] as unknown[])[0]).toMatchObject({ valor_venda: 3000, valor_operacao_interna: 2900 })
    })
})

// ── NULO NÃO É ZERO (dono do produto, 10/11/2026): o ICMS e o PIS/COFINS não informados de Produtos ────────────────────────────────
describe('Produtos: o tributo por dentro não informado não vira zero', () => {
    const gravadosEmProducts = () => banco.escritas.filter((e) => e.tabela === 'products' && (e.op === 'update' || e.op === 'insert'))
    it('Lucro Real, ICMS NULO: a tela não forma preço, nomeia a falta, e o salvar não grava nada em products', async () => {
        const host = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, icms_pct: null } as unknown as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(host.querySelector('[data-preco-nao-formado]')?.textContent).toContain(FALTA_DO_ICMS)
        expect(valorDe(host, 'Margem de contribuição aplicada')).toBe('—')
        expect(host.textContent).not.toContain('Preço de Venda por Unidade')
        await clicar(botao(host, 'Salvar alterações'))
        expect(gravadosEmProducts()).toEqual([])
    })
    it('Lucro Real, ICMS ZERO INFORMADO: zero é zero — a tela forma o preço e o salvar grava icms_pct 0', async () => {
        const host = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, icms_pct: 0 } as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        expect(host.querySelector('[data-preco-nao-formado]')).toBeNull()
        expect(valorDe(host, 'Margem de contribuição aplicada')).toMatch(/^\d+,\d{3}%$/)
        await clicar(botao(host, 'Salvar alterações'))
        const cargas = gravadosEmProducts().map((e) => e.carga as { icms_pct?: unknown }).filter((c) => c && 'icms_pct' in c)
        expect(cargas.length).toBeGreaterThan(0)
        for (const c of cargas) expect(c.icms_pct).toBe(0)
    })
    it('Lucro Real, PIS/COFINS NULO: a falta é a do PIS/COFINS, e nada é gravado', async () => {
        const host = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, pis_cofins_pct: null } as unknown as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API })
        const faixa = host.querySelector('[data-preco-nao-formado]')?.textContent ?? ''
        expect(faixa).toContain(FALTA_DO_PIS_COFINS)
        expect(faixa).not.toContain(FALTA_DO_ICMS)
        await clicar(botao(host, 'Salvar alterações'))
        expect(gravadosEmProducts()).toEqual([])
    })
    it('Simples Híbrido (não exige os dois campos): o ICMS nulo é GRAVADO NULO, não 0, ao abrir e salvar', async () => {
        const host = await montar({ isEditingMode: true, product: { ...PRODUTO_1008, icms_pct: null, pis_cofins_pct: null } as unknown as typeof PRODUTO_1008, itemsFromApi: ITENS_DA_API },
            { ...USUARIO, taxableRegime: 'SIMPLES_HIBRIDO' } as typeof USUARIO)
        expect(host.querySelector('[data-preco-nao-formado]')).toBeNull()
        await clicar(botao(host, 'Salvar alterações'))
        const cargas = gravadosEmProducts().map((e) => e.carga as { icms_pct?: unknown; pis_cofins_pct?: unknown }).filter((c) => c && 'icms_pct' in c)
        expect(cargas.length).toBeGreaterThan(0)
        for (const c of cargas) { expect(c.icms_pct).toBeNull(); expect(c.pis_cofins_pct).toBeNull() }
    })
    // O IVA GRAVADO SEGUE A REGRA DA TELA (decisão (a) do dono do produto, 13/11/2026): no Lucro Real o ICMS INFORMADO entra no IVA, e o nulo não
    // grava nada; no Simples Híbrido nenhum dos dois entra, informado ou não. Com IBS 1% e CBS 9%, o ICMS muda a base do IBS/CBS (o código 4).
    const ibsGravado = () => gravadosEmProducts().map((e) => e.carga as { ibs_value?: unknown }).filter((c) => c && 'ibs_value' in c).map((c) => Number(c.ibs_value))
    const comIva = (icms: number | null, pis: number | null) => ({ ...PRODUTO_1008, icms_pct: icms, pis_cofins_pct: pis, ibs_pct: 1, cbs_pct: 9 }) as unknown as typeof PRODUTO_1008
    it('Lucro Real: no salvar, nulo e zero informado dão resultados DIFERENTES — o nulo não grava; o zero e o 17 gravam IBS diferentes', async () => {
        await clicar(botao(await montar({ isEditingMode: true, product: comIva(null, 7.6775), itemsFromApi: ITENS_DA_API }), 'Salvar alterações'))
        expect(gravadosEmProducts()).toEqual([])
        await clicar(botao(await montar({ isEditingMode: true, product: comIva(0, 7.6775), itemsFromApi: ITENS_DA_API }), 'Salvar alterações'))
        const comZero = ibsGravado()
        banco.escritas.length = 0
        await clicar(botao(await montar({ isEditingMode: true, product: comIva(17, 7.6775), itemsFromApi: ITENS_DA_API }), 'Salvar alterações'))
        const comDezessete = ibsGravado()
        expect(comZero.length).toBeGreaterThan(0)
        expect(comDezessete.length).toBeGreaterThan(0)
        expect(comZero[0]).toBeGreaterThan(0)
        expect(comDezessete[0]).not.toBe(comZero[0])
        // e o IBS gravado é o da conta COM o ICMS informado sobre a base gravada — não o da mesma base com o ICMS em zero (o preço mudar sozinho
        // não prova que o ICMS entrou no IVA)
        const carga = gravadosEmProducts().map((e) => e.carga as { sale_price_base?: number }).find((c) => c && typeof c.sale_price_base === 'number')!
        const conta = (icms: number) => computeIvaDualOutside({ opInterna: Number(carga.sale_price_base), despAcessorias: 0, icmsPct: icms, pisCofinsPct: 7.6775, issPct: 0, isPct: 0, ibsPct: 1, cbsPct: 9, ipiPct: 0 }).ibsValue
        expect(comDezessete[0]).toBeCloseTo(conta(17), 6)
        expect(comDezessete[0]).not.toBeCloseTo(conta(0), 2)
    })
    it('Simples Híbrido: o ICMS e o PIS/COFINS NÃO entram no IVA gravado — 17 informado e nulo gravam o MESMO IBS (a regra da tela)', async () => {
        const hibrido = { ...USUARIO, taxableRegime: 'SIMPLES_HIBRIDO' } as typeof USUARIO
        await clicar(botao(await montar({ isEditingMode: true, product: comIva(null, null), itemsFromApi: ITENS_DA_API }, hibrido), 'Salvar alterações'))
        const comNulo = ibsGravado()
        banco.escritas.length = 0
        await clicar(botao(await montar({ isEditingMode: true, product: comIva(17, 7.6775), itemsFromApi: ITENS_DA_API }, hibrido), 'Salvar alterações'))
        const comValor = ibsGravado()
        expect(comNulo.length).toBeGreaterThan(0)
        expect(comNulo[0]).toBeGreaterThan(0)
        expect(comValor[0]).toBe(comNulo[0])
    })
})
