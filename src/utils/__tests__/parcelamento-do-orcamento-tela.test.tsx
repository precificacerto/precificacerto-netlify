/**
 * A SEÇÃO "PARCELAMENTO" do orçamento (dono do produto, 24/12/2026): o formato decide o que aparece; com/sem entrada e a quantidade geram a
 * tabela; a conferência da soma aparece na tela. Montada com um pai que guarda o estado, como a página guarda.
 */
import React, { useState } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import dayjs from 'dayjs'
import { ParcelamentoDoOrcamento, linhasGeradas, linhasParaParcelas } from '@/components/parcelamento-do-orcamento.component'
import type { InstallmentRow } from '@/components/payment-with-installments.component'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: /min-width/.test(query), media: query,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

let ultimo: { comEntrada: boolean; quantidade: number; rows: InstallmentRow[] } | null = null
function Pai({ formato, total, inicial }: { formato: string | undefined; total: number; inicial?: InstallmentRow[] }) {
    const [comEntrada, setComEntrada] = useState(false)
    const [quantidade, setQuantidade] = useState(1)
    const [rows, setRows] = useState<InstallmentRow[]>(inicial ?? linhasGeradas(total, 1, false))
    ultimo = { comEntrada, quantidade, rows }
    return (
        <ParcelamentoDoOrcamento formato={formato} comEntrada={comEntrada} onComEntradaChange={setComEntrada} quantidade={quantidade}
            onQuantidadeChange={setQuantidade} rows={rows} onRowsChange={setRows} total={total} />
    )
}

const montadas: Array<{ root: ReturnType<typeof createRoot>; host: HTMLElement }> = []
afterEach(() => { while (montadas.length) { const m = montadas.pop()!; act(() => m.root.unmount()); m.host.remove() } ultimo = null })
function montar(el: React.ReactElement) {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montadas.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    act(() => { root.render(el) })
    return host
}
async function escolherQuantidade(host: HTMLElement, q: number) {
    const seletor = host.querySelector('[data-quantidade] .ant-select-selector') as HTMLElement
    await act(async () => { seletor.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
    const opcao = Array.from(document.querySelectorAll('.ant-select-item-option')).find((o) => o.textContent === `${q}x`) as HTMLElement
    await act(async () => { opcao.click() })
}
const hoje = dayjs().format('YYYY-MM-DD')
const emDias = (d: number) => dayjs(hoje).add(d, 'day').format('YYYY-MM-DD')

describe('o formato decide', () => {
    it('sem formato, nada; débito à vista; a receber sem parcelas; cartão de crédito só a quantidade', () => {
        expect(montar(<Pai formato={undefined} total={100} />).innerHTML).toBe('')
        expect(montar(<Pai formato="CARTAO_DEBITO" total={100} />).querySelector('[data-parcelamento="a-vista"]')).not.toBeNull()
        expect(montar(<Pai formato="LANCAMENTOS_A_RECEBER" total={100} />).querySelector('[data-parcelamento="a-receber"]')).not.toBeNull()
        const cartao = montar(<Pai formato="CARTAO_CREDITO" total={100} />)
        expect(cartao.querySelector('[data-parcelamento="cartao"] [data-quantidade]')).not.toBeNull()
        expect(cartao.querySelector('[data-entrada]')).toBeNull()
        expect(cartao.querySelector('[data-parcela]')).toBeNull()
    })

    it('Pix uma vez é à vista (sem tabela); o boleto uma vez já mostra a linha e a conferência', () => {
        const pix = montar(<Pai formato="PIX" total={300} />)
        expect(pix.querySelector('[data-entrada]')).not.toBeNull()
        expect(pix.querySelectorAll('[data-parcela]')).toHaveLength(0)
        const boleto = montar(<Pai formato="BOLETO" total={300} />)
        expect(boleto.querySelectorAll('[data-parcela]')).toHaveLength(1)
        expect(boleto.querySelector('[data-conferencia-das-parcelas]')?.getAttribute('data-conferencia-das-parcelas')).toBe('ok')
    })
})

describe('com entrada e quantidade', () => {
    it('Pix com entrada em 3 de R$ 3.000: Entrada hoje + 2 a cada 30 dias, e a leitura "entrada + 2"', async () => {
        const host = montar(<Pai formato="PIX" total={3000} />)
        await act(async () => { (host.querySelector('[data-entrada] input[value="com"]') as HTMLInputElement).click() })
        await escolherQuantidade(host, 3)
        expect(ultimo?.comEntrada).toBe(true)
        expect(ultimo?.quantidade).toBe(3)
        expect(linhasParaParcelas(ultimo!.rows)).toEqual([{ data: hoje, valor: 1000 }, { data: emDias(30), valor: 1000 }, { data: emDias(60), valor: 1000 }])
        const rotulos = Array.from(host.querySelectorAll('[data-parcela] > span:first-child')).map((s) => s.textContent)
        expect(rotulos).toEqual(['Entrada', 'Parcela 1', 'Parcela 2'])
        expect(host.querySelector('[data-leitura-do-parcelamento]')?.textContent).toBe('entrada + 2 (a cada 30 dias)')
    })

    it('sem entrada em 3: 30/60/90 e "3 corridas"; a tabela que não fecha mostra a recusa, e "Recalcular pelo total" a refaz', async () => {
        const host = montar(<Pai formato="BOLETO" total={3000} inicial={[{ date: dayjs(hoje), amount: 1 }]} />)
        expect(host.querySelector('[data-conferencia-das-parcelas]')?.getAttribute('data-conferencia-das-parcelas')).toBe('recusa')
        expect(host.querySelector('[data-conferencia-das-parcelas]')?.textContent).toContain('não fecha o total do orçamento')
        await escolherQuantidade(host, 3)
        expect(linhasParaParcelas(ultimo!.rows)).toEqual([{ data: emDias(30), valor: 1000 }, { data: emDias(60), valor: 1000 }, { data: emDias(90), valor: 1000 }])
        expect(host.querySelector('[data-leitura-do-parcelamento]')?.textContent).toBe('3 corridas (30, 60, 90... dias)')
        expect(host.querySelector('[data-conferencia-das-parcelas]')?.getAttribute('data-conferencia-das-parcelas')).toBe('ok')
    })

    it('a quantidade primeiro e a entrada depois: trocar a entrada regera a tabela (entrada no ato)', async () => {
        const host = montar(<Pai formato="DINHEIRO" total={900} />)
        await escolherQuantidade(host, 3)
        expect(linhasParaParcelas(ultimo!.rows)[0]).toEqual({ data: emDias(30), valor: 300 })
        await act(async () => { (host.querySelector('[data-entrada] input[value="com"]') as HTMLInputElement).click() })
        expect(linhasParaParcelas(ultimo!.rows)).toEqual([{ data: hoje, valor: 300 }, { data: emDias(30), valor: 300 }, { data: emDias(60), valor: 300 }])
        // editar à mão e "Recalcular pelo total" refaz COM a entrada escolhida
        await act(async () => { (host.querySelector('[data-recalcular-parcelas]') as HTMLElement).click() })
        expect(linhasParaParcelas(ultimo!.rows)[0]).toEqual({ data: hoje, valor: 300 })
    })
    it('"Recalcular pelo total" gera de novo com a entrada e a quantidade escolhidas', async () => {
        const host = montar(<Pai formato="BOLETO" total={100} inicial={[{ date: null, amount: 5 }]} />)
        await act(async () => { (host.querySelector('[data-recalcular-parcelas]') as HTMLElement).click() })
        expect(linhasParaParcelas(ultimo!.rows)).toEqual([{ data: emDias(30), valor: 100 }])
    })
})
