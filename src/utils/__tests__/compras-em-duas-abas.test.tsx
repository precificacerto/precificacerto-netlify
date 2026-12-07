/**
 * Compras › Compras em duas abas (dono do produto, 04/12/2026): a primeira gera a compra a partir dos pedidos; a segunda, compra avulsa
 * para o estoque — com o formulário na própria aba, e a compra avulsa aparecendo só nela.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { ComprasDemonstracao } from '@/page-parts/fluxo-da-venda/demonstracao.component'
import { ROUTES } from '@/constants/routes'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement('a', { href }, children) }))
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})
;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }

const MATERIAIS = [{ referencia: '25-001', descricao: 'Perfil marco', codigoFornecedor: 'W123', unidade: 'BARRA', vendidoPor: 'BARRA' }]
const espera = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

it('a primeira aba gera a compra a partir dos pedidos; a segunda é a compra avulsa, que registra ali e só aparece ali', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
    await act(async () => { root.render(<ComprasDemonstracao materiais={MATERIAIS} />) })
    const abas = Array.from(host.querySelectorAll('.ant-tabs-tab')).map((t) => t.textContent)
    expect(abas).toEqual(['Gerar compra a partir dos pedidos', 'Compra avulsa para o estoque'])
    expect(host.querySelector('[data-aba="pedidos"] a')?.getAttribute('href')).toBe(ROUTES.COMPRAS)

    await act(async () => { (host.querySelectorAll('.ant-tabs-tab')[1] as HTMLElement).click() })
    const aba = host.querySelector('[data-aba="avulsa"]') as HTMLElement
    const campos = aba.querySelectorAll('input')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
        set.call(campos[0], 'w123'); campos[0].dispatchEvent(new Event('input', { bubbles: true }))
        set.call(campos[1], '4'); campos[1].dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { (Array.from(aba.querySelectorAll('button')).find((b) => b.textContent?.includes('Registrar')) as HTMLButtonElement).click() })
    await espera(); await espera()
    expect(aba.querySelectorAll('[data-compra]')).toHaveLength(1)
    expect(aba.querySelector('[data-compra]')?.textContent).toContain('25-001')
    expect(host.querySelector('[data-aba="pedidos"] [data-compra]')).toBeNull()
    act(() => { root.unmount() })
    host.remove()
})
