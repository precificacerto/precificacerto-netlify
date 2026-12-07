/**
 * Agentes e setores DA EMPRESA (dono do produto, 03/12/2026, noite): cada setor na largura toda, um embaixo do outro, com atribuições,
 * gatilhos, pode, não pode e o prompt — editáveis; "Copiar do super admin" traz o padrão de volta. E a célula passa a se chamar "Orquestrador".
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import {
    PADRAO_DO_SUPER_ADMIN, SetoresDosAgentesDaEmpresa, alterarCampo, camposAlterados, copiarDoSuperAdmin, linhas, setorDaEmpresa, type CopiaDaEmpresa,
} from '@/page-parts/conectividade/setores-dos-agentes-da-empresa.component'
import { SETORES_DOS_AGENTES } from '@/page-parts/fluxo-da-venda/demonstracao.component'
import { TITULO_DA_CELULA } from '@/page-parts/conectividade/celula-do-orcamentista.component'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})
;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }

const COMERCIAL = SETORES_DOS_AGENTES[0].setor
// 07/12/2026 (dono do produto): setores com o nome da seção do menu, em ordem alfabética, todos habilitados (`decisao-sob-regra-da-epoca.md`)
const FISCAL = 'Fiscal'

it('a célula da conexão se chama "Orquestrador"', () => {
    expect(TITULO_DA_CELULA).toBe('Orquestrador')
})

describe('o padrão do super admin e a cópia da empresa', () => {
    it('um padrão por setor, com atribuições, gatilhos, pode, não pode e prompt preenchidos', () => {
        expect(PADRAO_DO_SUPER_ADMIN.map((p) => p.setor)).toEqual(SETORES_DOS_AGENTES.map((s) => s.setor))
        for (const p of PADRAO_DO_SUPER_ADMIN) {
            expect(p.atribuicoes.length).toBeGreaterThan(0)
            expect(p.gatilhos.length).toBeGreaterThan(0)
            expect(p.pode.length).toBeGreaterThan(0)
            expect(p.naoPode.length).toBeGreaterThan(0)
            expect(p.prompt.trim()).not.toBe('')
        }
    })
    it('sem mexer, a empresa vê o padrão e nada aparece alterado', () => {
        expect(setorDaEmpresa({}, FISCAL)).toEqual(PADRAO_DO_SUPER_ADMIN[3])
        expect(camposAlterados({}, FISCAL)).toEqual([])
    })
    it('alterar marca só o campo e só o setor mexido', () => {
        const c = alterarCampo({}, FISCAL, 'prompt', 'Outro prompt')
        expect(camposAlterados(c, FISCAL)).toEqual(['prompt'])
        expect(camposAlterados(c, COMERCIAL)).toEqual([])
        expect(setorDaEmpresa(c, FISCAL).gatilhos).toEqual(PADRAO_DO_SUPER_ADMIN[3].gatilhos)
    })
    it('duas edições no mesmo setor se somam: a segunda não desfaz a primeira', () => {
        const c = alterarCampo(alterarCampo({}, FISCAL, 'prompt', 'P'), FISCAL, 'pode', ['a'])
        expect(camposAlterados(c, FISCAL)).toEqual(['pode', 'prompt'])
    })
    it('"Copiar do super admin" devolve o padrão daquele setor e não toca nos outros', () => {
        let c: CopiaDaEmpresa = alterarCampo(alterarCampo({}, FISCAL, 'naoPode', ['x']), COMERCIAL, 'gatilhos', ['y'])
        c = copiarDoSuperAdmin(c, FISCAL)
        expect(camposAlterados(c, FISCAL)).toEqual([])
        expect(camposAlterados(c, COMERCIAL)).toEqual(['gatilhos'])
    })
    it('a cópia não compartilha lista com o padrão: mexer nela não muda o super admin', () => {
        const c = copiarDoSuperAdmin({}, FISCAL)
        c[FISCAL].pode.push('mudou')
        expect(PADRAO_DO_SUPER_ADMIN[3].pode).not.toContain('mudou')
    })
    it('linhas: texto de várias linhas vira lista, sem linhas vazias', () => {
        expect(linhas(' a \n\n b\n')).toEqual(['a', 'b'])
    })
})

describe('a tela', () => {
    it('um cartão por setor, um embaixo do outro, com o prompt; editar marca "Alterado" e "Copiar do super admin" volta', async () => {
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
        await act(async () => { root.render(<SetoresDosAgentesDaEmpresa />) })
        const cartoes = Array.from(host.querySelectorAll('[data-setor-da-empresa]'))
        expect(cartoes.map((c) => c.getAttribute('data-setor-da-empresa'))).toEqual(SETORES_DOS_AGENTES.map((s) => s.setor))
        const fiscal = host.querySelector(`[data-setor-da-empresa="${FISCAL}"]`) as HTMLElement
        // 03/12/2026, noite: um assunto embaixo do outro, cada um com área de escrita — em TODOS os setores, sem grade de colunas
        for (const c of cartoes) {
            expect(Array.from(c.querySelectorAll('[data-assunto]')).map((a) => a.getAttribute('data-assunto')))
                .toEqual(['Prompt de atendimento', 'Atribuições', 'Gatilhos', 'Quem fala com ele', 'Pode', 'Não pode'])
            expect(Array.from(c.querySelectorAll('[data-assunto]')).every((a) => a.querySelector('textarea') !== null)).toBe(true)
            expect(c.querySelector('[style*="grid-template-columns"]')).toBeNull()
        }
        const prompt = fiscal.querySelector('textarea[data-campo="prompt"]') as HTMLTextAreaElement
        expect(prompt.value).toBe(PADRAO_DO_SUPER_ADMIN[3].prompt)
        expect(fiscal.querySelector('[data-situacao]')?.getAttribute('data-situacao')).toBe('igual')
        const copiar = fiscal.querySelector(`[data-copiar="${FISCAL}"]`) as HTMLButtonElement
        expect(copiar.disabled).toBe(true)
        await act(async () => {
            const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
            set.call(prompt, 'Prompt da empresa')
            prompt.dispatchEvent(new Event('input', { bubbles: true }))
        })
        expect(fiscal.querySelector('[data-situacao]')?.textContent).toContain('Prompt de atendimento')
        expect(copiar.disabled).toBe(false)
        await act(async () => { copiar.click() })
        expect((fiscal.querySelector('textarea[data-campo="prompt"]') as HTMLTextAreaElement).value).toBe(PADRAO_DO_SUPER_ADMIN[3].prompt)
        expect(fiscal.querySelector('[data-situacao]')?.getAttribute('data-situacao')).toBe('igual')
        act(() => { root.unmount() })
        host.remove()
    })
})
