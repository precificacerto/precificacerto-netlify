/**
 * @jest-environment jsdom
 *
 * PORTÃO — o menu da esquerda oculto no computador (dono do produto, 07/12/2026): "fique ativo quando passe o mouse ou quando a
 * pessoa seleciona o botão, mas do contrário ele fique oculto... a pessoa traz o mouse para a borda esquerda ali e aí ele apresenta".
 * Renderizado: a borda abre (depois do atraso), sair do menu fecha, o botão abre e segura até clicar fora, Esc ou o botão de novo.
 * O CSS (fora da tela, página com a largura inteira) é conferido na fonte: o jsdom não aplica folha de estilo.
 */
import React from 'react'
import fs from 'fs'
import path from 'path'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

jest.mock('@/components/layout/nav.component', () => ({ Nav: () => <nav data-testid="nav">menu</nav> }))
jest.mock('@/components/trial-banner.component', () => ({ TrialBanner: (): null => null }))
jest.mock('@/hooks/use-auth.hook', () => ({ useAuth: (): { currentUser: null } => ({ currentUser: null }) }))
jest.mock('@/contexts/device.context', () => ({ useDevice: () => ({ isMobile: false, isTablet: false }) }))
jest.mock('next/head', () => ({ __esModule: true, default: (): null => null }))

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Layout, ATRASO_DA_BORDA_MS, ATRASO_DE_FECHAR_MS } = require('@/components/layout/layout.component')

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLElement
let root: ReturnType<typeof createRoot>
beforeEach(() => {
    jest.useFakeTimers()
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act, testing-library/no-render-in-lifecycle -- é createRoot do React, não util da Testing Library
    act(() => { root.render(<Layout title="Tela">conteúdo</Layout>) })
})
afterEach(() => {
    act(() => { root.unmount() })
    host.remove()
    jest.useRealTimers()
})

const menu = () => host.querySelector('[data-testid="menu-lateral"]') as HTMLElement
const aberto = () => menu().classList.contains('open')
const borda = () => host.querySelector('[data-testid="menu-borda-esquerda"]') as HTMLElement | null
const botao = () => host.querySelector('.mobile-menu-btn') as HTMLButtonElement
const fundo = () => host.querySelector('.sidebar-overlay') as HTMLElement
// React escuta mouseenter/mouseleave pelo par mouseover/mouseout
const entrar = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body })) })
const sair = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })) })
const passar = (ms: number) => act(() => { jest.advanceTimersByTime(ms) })

describe('pela borda esquerda', () => {
    it('fechado ao abrir a tela; a borda existe', () => {
        expect(aberto()).toBe(false)
        expect(borda()).not.toBeNull()
    })

    it('encostar abre só depois do atraso; passar de raspão não abre', () => {
        entrar(borda()!)
        passar(ATRASO_DA_BORDA_MS - 10)
        expect(aberto()).toBe(false)
        sair(borda()!)
        passar(ATRASO_DA_BORDA_MS)
        expect(aberto()).toBe(false)

        entrar(borda()!)
        passar(ATRASO_DA_BORDA_MS)
        expect(aberto()).toBe(true)
        expect(fundo().classList.contains('active')).toBe(false)
    })

    it('sair do menu fecha depois do atraso; voltar a tempo mantém', () => {
        entrar(borda()!)
        passar(ATRASO_DA_BORDA_MS)
        sair(menu())
        passar(ATRASO_DE_FECHAR_MS - 10)
        entrar(menu())
        passar(ATRASO_DE_FECHAR_MS)
        expect(aberto()).toBe(true)
        sair(menu())
        passar(ATRASO_DE_FECHAR_MS)
        expect(aberto()).toBe(false)
    })
})

describe('pelo botão', () => {
    it('abre e segura com o mouse fora; fecha clicando fora', () => {
        expect(botao().getAttribute('aria-expanded')).toBe('false')
        act(() => { botao().click() })
        expect(aberto()).toBe(true)
        expect(botao().getAttribute('aria-label')).toBe('Fechar menu')
        sair(menu())
        passar(ATRASO_DE_FECHAR_MS * 4)
        expect(aberto()).toBe(true)
        expect(fundo().classList.contains('active')).toBe(true)
        act(() => { fundo().click() })
        expect(aberto()).toBe(false)
    })

    it('Esc fecha; o botão de novo fecha', () => {
        act(() => { botao().click() })
        act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
        expect(aberto()).toBe(false)
        act(() => { botao().click() })
        act(() => { botao().click() })
        expect(aberto()).toBe(false)
    })
})

describe('o CSS, na fonte', () => {
    const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/globals.scss'), 'utf8')
    const bloco = css.slice(css.indexOf('@media (min-width: 769px) {\n  .app-layout--menu-oculto'))
    it('no computador: página sem margem do menu, menu fora da tela, de volta quando aberto', () => {
        expect(bloco.length).toBeGreaterThan(0)
        expect(css.indexOf('@media (min-width: 769px) {\n  .app-layout--menu-oculto')).toBeGreaterThan(-1)
        expect(bloco).toMatch(/\.app-main \{\s*margin-left: 0;/)
        expect(bloco).toMatch(/\.app-sidebar \{\s*transform: translateX\(-100%\);/)
        expect(bloco).toMatch(/\.app-sidebar-wrapper\.open \.app-sidebar,\s*\.app-sidebar-wrapper:focus-within \.app-sidebar \{\s*transform: translateX\(0\);/)
    })
    it('o layout leva a classe', () => {
        expect(host.querySelector('.app-layout')?.classList.contains('app-layout--menu-oculto')).toBe(true)
    })
})
