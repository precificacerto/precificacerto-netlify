/**
 * A PÁGINA Fiscal › SPED pelo módulo `fiscal` (skill construcao-acesso-e-menu, camada 2): sem o módulo, a página mostra "Você não tem acesso"
 * e NÃO lê o estado do SPED (antes das abas, ela chamava `/api/sped/estado` mesmo sem o módulo, e só a rota recusava). Com o módulo, lê o mês.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import FiscalSped from '@/pages/fiscal/sped'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

const mockPermissoes = { fiscal: false }
jest.mock('@/components/layout/layout.component', () => ({ Layout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
jest.mock('@/hooks/use-permissions.hook', () => ({
    MODULES: { FISCAL: 'fiscal' },
    usePermissions: () => ({ canView: (m: string) => m === 'fiscal' && mockPermissoes.fiscal, canEdit: (m: string) => m === 'fiscal' && mockPermissoes.fiscal }),
}))


async function montar() {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(<FiscalSped />) })
    return host
}

describe('a página do SPED e o módulo fiscal', () => {
    const fetchFalso = jest.fn(async () => ({ ok: false, json: async () => ({ error: 'Sem permissão para ver o Fiscal.' }) }))
    beforeEach(() => { fetchFalso.mockClear(); (globalThis as { fetch: unknown }).fetch = fetchFalso })

    it('sem o módulo fiscal: "Você não tem acesso", nenhuma aba e nenhuma leitura do SPED', async () => {
        mockPermissoes.fiscal = false
        const host = await montar()
        expect(host.textContent).toContain('Você não tem acesso a este módulo.')
        expect(host.querySelector('[role="tab"]')).toBeNull()
        expect(fetchFalso).not.toHaveBeenCalled()
    })

    it('com o módulo fiscal: as abas aparecem e o estado do mês é lido', async () => {
        mockPermissoes.fiscal = true
        const host = await montar()
        expect(host.textContent).not.toContain('Você não tem acesso a este módulo.')
        expect([...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent?.replace(/\d+$/, ''))).toEqual([
            'Resumo do mês', 'Bloco 0 – Cadastros', 'Bloco C – Notas', 'Bloco E – Apuração', 'Bloco H – Inventário', 'Bloco K – Produção e estoque', 'Bloco 1 – Declarações', 'Configuração'])
        expect(fetchFalso).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/sped\/estado\?competencia=\d{4}-\d{2}$/))
    })
})
