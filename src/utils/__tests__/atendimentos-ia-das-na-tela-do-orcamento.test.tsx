/**
 * PORTÃO — O DAS ÚNICO NA TELA DO ORÇAMENTO (dono do produto, 07/12/2026): família do CNPJ Simples mostra UMA linha, o DAS (editável), no lugar das cinco do Lucro Real.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { FALTA_DA_ALIQUOTA_DO_DAS, type ItemNaPrecificacao, type OrcamentoNaPrecificacao } from '@/lib/atendimentos-ia/precificacao-do-orcamento'
import { aplicarCnpjDaFamilia, ROTULO_DO_DAS } from '@/lib/atendimentos-ia/cnpj-da-familia-na-tela'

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
const botao = (host: HTMLElement, texto: string) =>
    Array.from(host.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === texto) as HTMLButtonElement | undefined
async function clicar(b: HTMLButtonElement | undefined) {
    if (!b) throw new Error('botão ausente')
    await act(async () => { b.click() })
    await esperar()
}


const FAM = { regime: 'SIMPLES_NACIONAL' as const, das_pct: 6.728 }
const rotulos = (h: HTMLElement) => Array.from(h.querySelectorAll('span, div')).filter((e) => e.children.length === 0).map((e) => (e.textContent ?? '').trim())
/** O campo editável na linha do DAS (a linha do rótulo "Impostos (DAS …)"). */
function campoDoDas(h: HTMLElement): HTMLInputElement | null {
    const el = Array.from(h.querySelectorAll('span, div')).find((e) => e.children.length === 0 && (e.textContent ?? '').includes(ROTULO_DO_DAS))
    let linha = el?.parentElement ?? null
    while (linha && !linha.querySelector('input')) linha = linha.parentElement
    return (linha?.querySelector('input') as HTMLInputElement | null) ?? null
}
const LR = ['IRPJ (15% sobre lucro)', 'CSLL (9% sobre lucro)', 'Alíq. adicional IRPJ', 'ICMS (%)']

async function tela(cnpj: { regime: 'LUCRO_REAL' | 'SIMPLES_NACIONAL'; das_pct: number | null } | null, extra: Partial<OrcamentoNaPrecificacao> = {}) {
    const o = orcamento({ cnpj_da_familia: cnpj, ...extra })
    const b = aplicarCnpjDaFamilia(USUARIO, CALC_BASE, cnpj)
    const salvar = jest.fn()
    const host = await montar({ orcamento: o, calcBase: b.calcBase, onSalvarOrcamento: salvar }, b.usuario)
    return { host, salvar }
}

describe('O DAS ÚNICO na precificação do orçamento (dono do produto, 07/12/2026)', () => {
    it('família do Simples: UMA linha DAS com a alíquota calculada, no lugar de IRPJ, CSLL, adicional, ICMS e PIS/Cofins', async () => {
        const { host } = await tela(FAM)
        const r = rotulos(host)
        expect(r.filter((x) => x.includes(ROTULO_DO_DAS))).toHaveLength(1)
        for (const l of LR) expect(r).not.toContain(l)
        expect(r.some((x) => x.startsWith('PIS/Cofins'))).toBe(false)
        const campo = campoDoDas(host)
        expect(campo).not.toBeNull()
        expect(Number(String(campo?.value).replace(',', '.'))).toBeCloseTo(6.728, 3)
        expect(host.querySelector('[data-faltas-do-orcamento]')).toBeNull()
    })
    it('o DAS é a ÚLTIMA linha da margem de contribuição: abaixo do Lucro (dono do produto, 07/12/2026)', async () => {
        const { host } = await tela(FAM)
        const r = rotulos(host)
        const iDas = r.findIndex((x) => x.includes(ROTULO_DO_DAS))
        // a linha do Lucro (o campo de 10% do orçamento) vem depois da comissão e ANTES do DAS
        const iLucro = r.indexOf('10,000%')
        expect(iLucro).toBeGreaterThan(r.indexOf('Comissão total do vendedor'))
        expect(iDas).toBeGreaterThan(iLucro)
        expect(iDas).toBeLessThan(r.indexOf('Margem de contribuição aplicada'))
    })
    it('CONTRASTE: sem vínculo (ou Lucro Real) a tela segue com as linhas do Lucro Real e sem a linha DAS', async () => {
        for (const c of [null, { regime: 'LUCRO_REAL' as const, das_pct: null as number | null }]) {
            const { host } = await tela(c)
            const r = rotulos(host)
            expect(r.some((x) => x.includes(ROTULO_DO_DAS))).toBe(false)
            expect(r).toContain('ICMS (%)')
        }
    })
    it('DAS sem Anexo/faturamento (nulo): falta nomeada, e o salvar não grava', async () => {
        const { host, salvar } = await tela({ regime: 'SIMPLES_NACIONAL' as const, das_pct: null as number | null })
        expect(host.querySelector('[data-faltas-do-orcamento]')?.textContent).toContain(FALTA_DA_ALIQUOTA_DO_DAS)
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).not.toHaveBeenCalled()
    })
    it('famílias em CNPJs diferentes: a recusa do servidor aparece e nada é gravado', async () => {
        const { host, salvar } = await tela(null, { cnpj_da_familia_recusa: 'as famílias deste orçamento pertencem a CNPJs diferentes' })
        expect(host.querySelector('[data-faltas-do-orcamento]')?.textContent).toContain('CNPJs diferentes')
        await clicar(botao(host, 'Salvar precificação do orçamento'))
        expect(salvar).not.toHaveBeenCalled()
    })
    it('o DAS é editável à mão: trocar o valor muda o preço formado', async () => {
        const { host } = await tela(FAM)
        const antes = valorDe(host, 'Preço de Venda por Unidade')
        const campo = campoDoDas(host) as HTMLInputElement
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        await act(async () => { setter.call(campo, '12'); campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })); campo.dispatchEvent(new Event('blur', { bubbles: true })) })
        await esperar()
        expect(valorDe(host, 'Preço de Venda por Unidade')).not.toBe(antes)
    })
})
