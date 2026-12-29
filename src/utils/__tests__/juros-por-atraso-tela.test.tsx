/**
 * OS CAMPOS "JUROS POR ATRASO" E "MULTA POR ATRASO" NO "REGISTRAR PAGAMENTO" (dono do produto, 29/12/2026): aparecem na conta a pagar (inclusive
 * a parcela de nota), vazios por padrão, com o atraso em dias só como informação; na conta que já é juros ou multa, dão lugar ao aviso de que
 * eles não geram crédito; na conta que já tem acréscimos lançados, mostram-nos em vez dos campos; na receita, não aparecem. Dados fictícios.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { CamposDosAcrescimos, type ContaDoCampo, type AcrescimoLancado } from '@/components/cashflow/campos-dos-acrescimos.component'
import {
    AVISO_ACRESCIMO_NAO_GERA_CREDITO, ORIGEM_DA_MULTA, ORIGEM_DOS_JUROS, ROTULO_DO_CAMPO_DE_JUROS, ROTULO_DO_CAMPO_DE_MULTA, textoDoAtraso,
} from '@/utils/juros-por-atraso'
import { formatBRL } from '@/utils/formatters'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

async function montar(conta: ContaDoCampo, jaLancados: AcrescimoLancado[] | null = [], onJuros: (v: number | null) => void = () => {}, onMulta: (v: number | null) => void = () => {}) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => {
        root.render(<CamposDosAcrescimos conta={conta} pagoEm="2026-03-20" juros={null} multa={null} onJuros={onJuros} onMulta={onMulta} jaLancados={jaLancados} />)
    })
    return { host, root }
}
const campo = (host: HTMLElement, rotulo: string) => host.querySelector(`input[aria-label="${rotulo}"]`) as HTMLInputElement | null
async function digitar(el: HTMLInputElement, v: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    await act(async () => { setter?.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) })
}

const PARCELA: ContaDoCampo = { type: 'EXPENSE', origin_type: 'ESTOQUE_NOTA', is_active: true, reversed_at: null, due_date: '2026-03-10' }

afterEach(() => { document.body.innerHTML = '' })

describe('os campos de juros e multa', () => {
    it('na parcela de nota vencida: os dois campos vazios, os rótulos e o atraso de 10 dias', async () => {
        const { host } = await montar(PARCELA)
        expect(campo(host, ROTULO_DO_CAMPO_DE_JUROS)?.value).toBe('')
        expect(campo(host, ROTULO_DO_CAMPO_DE_MULTA)?.value).toBe('')
        expect(host.querySelector('[data-testid="acrescimos-atraso"]')?.textContent).toBe(textoDoAtraso(10))
    })

    it('digitar 25 nos juros e 10 na multa entrega cada valor ao seu campo; apagar entrega nulo (vazio é sem acréscimo, nunca zero)', async () => {
        const juros: Array<number | null> = []; const multa: Array<number | null> = []
        const { host } = await montar(PARCELA, [], (v) => juros.push(v), (v) => multa.push(v))
        await digitar(campo(host, ROTULO_DO_CAMPO_DE_JUROS)!, '25')
        await digitar(campo(host, ROTULO_DO_CAMPO_DE_MULTA)!, '10')
        await digitar(campo(host, ROTULO_DO_CAMPO_DE_MULTA)!, '')
        expect(juros).toEqual([25])
        expect(multa).toEqual([10, null])
    })

    it.each([ORIGEM_DOS_JUROS, ORIGEM_DA_MULTA])('na conta de %s: o aviso de que não gera crédito, e nenhum campo', async (origem) => {
        const { host } = await montar({ ...PARCELA, origin_type: origem })
        expect(host.querySelector('[data-testid="acrescimo-sem-credito"]')?.textContent).toContain(AVISO_ACRESCIMO_NAO_GERA_CREDITO)
        expect(host.querySelector('input')).toBeNull()
    })

    it('com juros e multa já lançados: mostra cada um com o valor e a data, sem os campos', async () => {
        const { host } = await montar(PARCELA, [{ origin_type: ORIGEM_DOS_JUROS, amount: 25, paid_date: '2026-03-20' }, { origin_type: ORIGEM_DA_MULTA, amount: 10, paid_date: '2026-03-20' }])
        const linhas = [...host.querySelectorAll('[data-testid="acrescimos-ja-lancados"] > div')].map((d) => d.textContent)
        expect(linhas).toEqual([
            `Juros por atraso lançados: ${formatBRL(25)} em 20/03/2026 (Despesa Financeira).`,
            `Multa por atraso lançada: ${formatBRL(10)} em 20/03/2026 (Despesa Financeira).`,
        ])
        expect(host.querySelector('input')).toBeNull()
    })

    it('na receita e na conta estornada: nada', async () => {
        expect((await montar({ ...PARCELA, type: 'INCOME' })).host.innerHTML).toBe('')
        expect((await montar({ ...PARCELA, reversed_at: '2026-03-25' })).host.innerHTML).toBe('')
    })
})
