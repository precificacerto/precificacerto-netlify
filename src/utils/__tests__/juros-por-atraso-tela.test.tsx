/**
 * O CAMPO "JUROS POR ATRASO" NO "REGISTRAR PAGAMENTO" (dono do produto, 29/12/2026): aparece na conta a pagar (inclusive a parcela de nota),
 * vazio por padrão, com o atraso em dias só como informação; na conta que já é de juros, dá lugar ao aviso de que juros não geram crédito; na
 * conta que já tem juros lançados, mostra-os em vez do campo; na receita, não aparece. Dados fictícios.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { CampoDosJuros, type ContaDoCampo, type JurosLancados } from '@/components/cashflow/campo-dos-juros.component'
import { AVISO_JUROS_NAO_GERAM_CREDITO, ORIGEM_DOS_JUROS, ROTULO_DO_CAMPO_DE_JUROS, textoDoAtraso } from '@/utils/juros-por-atraso'
import { formatBRL } from '@/utils/formatters'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

async function montar(conta: ContaDoCampo, jaLancados: JurosLancados[] | null = [], onChange: (v: number | null) => void = () => {}) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(<CampoDosJuros conta={conta} pagoEm="2026-03-20" valor={null} onChange={onChange} jaLancados={jaLancados} />) })
    return { host, root }
}

const PARCELA: ContaDoCampo = { type: 'EXPENSE', origin_type: 'ESTOQUE_NOTA', is_active: true, reversed_at: null, due_date: '2026-03-10' }

afterEach(() => { document.body.innerHTML = '' })

describe('o campo de juros', () => {
    it('na parcela de nota vencida: o campo vazio, o rótulo e o atraso de 10 dias', async () => {
        const { host } = await montar(PARCELA)
        const campo = host.querySelector(`input[aria-label="${ROTULO_DO_CAMPO_DE_JUROS}"]`) as HTMLInputElement | null
        expect(campo).not.toBeNull()
        expect(campo?.value).toBe('')
        expect(host.querySelector('[data-testid="juros-atraso"]')?.textContent).toBe(textoDoAtraso(10))
    })

    it('digitar 25 entrega 25; apagar entrega nulo (vazio é sem juros, nunca zero)', async () => {
        const visto: Array<number | null> = []
        const { host } = await montar(PARCELA, [], (v) => visto.push(v))
        const campo = host.querySelector(`input[aria-label="${ROTULO_DO_CAMPO_DE_JUROS}"]`) as HTMLInputElement
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        await act(async () => { setter?.call(campo, '25'); campo.dispatchEvent(new Event('input', { bubbles: true })) })
        await act(async () => { setter?.call(campo, ''); campo.dispatchEvent(new Event('input', { bubbles: true })) })
        expect(visto).toEqual([25, null])
    })

    it('na conta de juros: o aviso de que juros não geram crédito, e nenhum campo', async () => {
        const { host } = await montar({ ...PARCELA, origin_type: ORIGEM_DOS_JUROS })
        expect(host.querySelector('[data-testid="juros-sem-credito"]')?.textContent).toContain(AVISO_JUROS_NAO_GERAM_CREDITO)
        expect(host.querySelector('input')).toBeNull()
    })

    it('com juros já lançados: mostra o valor e a data, sem o campo', async () => {
        const { host } = await montar(PARCELA, [{ amount: 25, paid_date: '2026-03-20' }])
        expect(host.querySelector('[data-testid="juros-ja-lancados"]')?.textContent).toBe(`Juros por atraso lançados: ${formatBRL(25)} em 20/03/2026 (Despesa Financeira › Juros).`)
        expect(host.querySelector('input')).toBeNull()
    })

    it('na receita e na conta estornada: nada', async () => {
        expect((await montar({ ...PARCELA, type: 'INCOME' })).host.innerHTML).toBe('')
        expect((await montar({ ...PARCELA, reversed_at: '2026-03-25' })).host.innerHTML).toBe('')
    })
})
