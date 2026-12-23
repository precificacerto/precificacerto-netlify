/**
 * O SELETOR DAS PRECIFICAÇÕES I.A. do Novo Orçamento (dono do produto, 23/12/2026): a escolha é manual, uma a uma; cada escolhida vira linha
 * (quem chama recebe a seleção inteira e acrescenta ou tira). Sem "selecionar todas", de propósito.
 */
import React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { SeletorDePrecificacoes, TEXTO_DO_SELETOR } from '@/page-parts/orcamentos/seletor-de-precificacoes.component'

beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })
})
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const OPCOES = [
    { id: 'p43a', rotulo: '43-ALU — Anderson Mateus Fuhr', valor: 41102.04, tabelaId: 'T1' },
    { id: 'p43p', rotulo: '43-PVC — Anderson Mateus Fuhr', valor: null, tabelaId: 'T1' },
    { id: 'p39', rotulo: '39-ALU — Maria Souza', valor: 1000, tabelaId: 'T1' },
]

let host: HTMLDivElement; let root: Root
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = '' })

const montar = (props: Partial<React.ComponentProps<typeof SeletorDePrecificacoes>> = {}) =>
    act(() => root.render(<SeletorDePrecificacoes opcoes={OPCOES} selecionadas={[]} onTrocar={jest.fn()} {...props} />))

describe('o seletor das precificações I.A.', () => {
    it('sem precificação na tabela, não aparece', () => {
        montar({ opcoes: [] })
        expect(host.querySelector('[data-precificacoes-ia]')).toBeNull()
    })

    it('mostra o texto do campo e, aberto, todas as precificações com o rótulo e o valor (sem valor dito como tal)', () => {
        montar({ open: true })
        expect(host.textContent).toContain(TEXTO_DO_SELETOR)
        const opcoes = [...document.querySelectorAll('.ant-select-item-option')].map((o) => o.textContent)
        expect(opcoes).toHaveLength(3)
        expect(opcoes[0]).toContain('43-ALU — Anderson Mateus Fuhr')
        expect(opcoes[0]).toContain('41.102,04')
        expect(opcoes[1]).toContain('sem valor de venda')
    })

    it('escolher uma, manualmente, devolve a seleção com ela (as já escolhidas continuam)', () => {
        const onTrocar = jest.fn()
        montar({ open: true, selecionadas: ['p39'], onTrocar })
        const alvo = [...document.querySelectorAll('.ant-select-item-option')].find((o) => o.textContent?.includes('43-ALU')) as HTMLElement
        act(() => { alvo.click() })
        expect(onTrocar).toHaveBeenCalledWith(['p39', 'p43a'])
    })

    it('a lista aberta não tem botão nenhum ("selecionar todas" não existe)', () => {
        montar({ open: true })
        expect(document.querySelectorAll('.ant-select-dropdown button')).toHaveLength(0)
    })

    it('as escolhidas aparecem marcadas no campo', () => {
        montar({ selecionadas: ['p43a', 'p39'] })
        const marcadas = [...host.querySelectorAll('.ant-select-selection-item')].map((t) => t.textContent)
        expect(marcadas.join(' | ')).toContain('43-ALU — Anderson Mateus Fuhr')
        expect(marcadas.join(' | ')).toContain('39-ALU — Maria Souza')
        expect(marcadas).toHaveLength(2)
    })
})
