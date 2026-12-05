/**
 * RECORRÊNCIA OCULTA NOS CADASTROS (decisão do dono do produto, 05/12/2026).
 *
 * Com a Recorrência fora do menu, o bloco que a configura some do cadastro de produto, do de serviço e da
 * ficha do cliente. O dado gravado NÃO é apagado nem alterado: as vendas e a agenda continuam gravando a
 * fila (decisão do mesmo dia). O interruptor é `recorrencia.visivel`, em `src/config/feature-flags.ts`.
 *
 * Cada caso tem o par positivo — um rótulo vizinho que continua na tela —, para não passar por tela vazia.
 * O cliente renderizado está em EDIÇÃO (tem `id`), porque é só nela que o bloco aparecia.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: false, media: query, onchange: null as unknown,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

function consulta() {
    const resposta = () => Promise.resolve({ data: null, error: null })
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'or', 'in', 'limit', 'not', 'neq', 'ilike', 'is', 'gte', 'lte', 'update', 'insert', 'upsert', 'delete']) q[m] = () => q
    q.single = resposta
    q.maybeSingle = resposta
    q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => resposta().then(ok, erro)
    return q
}
jest.mock('@/supabase/client', () => ({
    supabase: {
        from: () => consulta(),
        functions: { invoke: async (): Promise<unknown> => ({ data: null, error: null }) },
        auth: { getUser: async (): Promise<unknown> => ({ data: { user: null }, error: null }) },
    },
}))
jest.mock('next/router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), query: {} }) }))
jest.mock('@/utils/get-tenant-id', () => ({ getTenantId: async () => 'tenant-1', getCurrentUserId: async () => 'usuario-1' }))
jest.mock('@/contexts/device.context', () => ({ useDevice: () => ({ isMobile: false }) }))
jest.mock('@/page-parts/shared/classificacao-fiscal-block.component', () => ({ __esModule: true, default: (): null => null }))
jest.mock('@/hooks/use-auth.hook', () => ({
    useAuth: () => ({
        currentUser: { tenant_id: 'tenant-1', taxableRegime: 'LUCRO_REAL', calcType: 'SERVICE', permissions: ['ADMIN'] },
        isAdmin: true,
    }),
}))

/* eslint-disable @typescript-eslint/no-require-imports */
const { Content } = require('@/page-parts/products/content.component') as typeof import('@/page-parts/products/content.component')
const { ServiceContent } = require('@/page-parts/services/content.component') as typeof import('@/page-parts/services/content.component')
const { FormularioDoCliente } = require('@/page-parts/clientes/formulario-do-cliente.component') as typeof import('@/page-parts/clientes/formulario-do-cliente.component')
/* eslint-enable @typescript-eslint/no-require-imports */

const USUARIO = {
    tenant_id: 'tenant-1', taxableRegime: 'LUCRO_REAL', calcType: 'INDUSTRIALIZATION',
    monthlyWorkloadInMinutes: 220, unitMeasure: 'HOURS', numProductiveSectorEmployee: 4, taxableRegimeValue: 0,
} as unknown as import('@/types/logged-user.type').LoggedUser
const CALC_BASE = {
    laborCostMonthly: 0, adminLaborCostMonthly: 0, fixedExpenseMonthly: 0, laborPercent: 0, indirectLaborPct: 0, fixedExpensePct: 0,
    financialCommitmentsPct: 0, variableExpensePct: 0, financialExpensePct: 0, structurePct: 0, taxPct: 0, taxLabel: '', isMei: false,
    productiveValuePerMinute: 0, monthlyWorkloadMinutes: 0,
} as unknown as import('@/types/calc-base.type').CalcBaseType

const montados: Array<() => void> = []
afterEach(() => { while (montados.length) montados.pop()!() })
const esperar = async () => { for (let k = 0; k < 6; k++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
const mensagens = () => ({ success: jest.fn(), error: jest.fn(), open: jest.fn(), warning: jest.fn() }) as unknown as import('antd/es/message/interface').MessageInstance

async function montar(no: React.ReactElement): Promise<string> {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    const erro = jest.spyOn(console, 'error').mockImplementation(() => {})
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => {})
    // eslint-disable-next-line testing-library/no-unnecessary-act -- a raiz do React monta aqui, sem a testing-library (como os outros testes de tela)
    await act(async () => { root.render(no) })
    await esperar()
    montados.push(() => { act(() => root.unmount()); host.remove(); erro.mockRestore(); aviso.mockRestore() })
    return document.body.textContent ?? ''
}

describe('Recorrência oculta nos cadastros', () => {
    it('produto: sem "Ativar Recorrência de vendas", com "Tabela de Comissão"', async () => {
        const texto = await montar(<Content messageApi={mensagens()} isEditingMode={false} itemsFromApi={[]} calcBase={CALC_BASE} currentUser={USUARIO} />)
        expect(texto).toContain('Tabela de Comissão')
        expect(texto).not.toContain('Ativar Recorrência de vendas')
    })

    it('serviço: sem "Ativar Recorrência de vendas", com "Tabela de Comissão"', async () => {
        const texto = await montar(<ServiceContent isEditing={false} serviceData={null} items={[]} expenseConfig={null} taxPreview={null} />)
        expect(texto).toContain('Tabela de Comissão')
        expect(texto).not.toContain('Ativar Recorrência de vendas')
    })

    it('cliente em edição: sem "Recorrência de Contato", com "Observações"', async () => {
        const cliente = { id: 'cliente-1', name: 'Cliente', tenant_id: 'tenant-1' } as unknown as import('@/supabase/types').Customer
        const texto = await montar(<FormularioDoCliente cliente={cliente} employees={[]} aoSalvar={jest.fn()} aoCancelar={jest.fn()} />)
        expect(texto).toContain('Observações')
        expect(texto).not.toContain('Recorrência de Contato')
    })
})
