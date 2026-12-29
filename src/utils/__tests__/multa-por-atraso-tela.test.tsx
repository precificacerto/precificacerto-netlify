/**
 * O CAMPO "MULTA POR ATRASO" E O "RESUMO DA PARCELA" NO "REGISTRAR PAGAMENTO" (dono do produto, 29/12/2026): um campo só (a multa), vazio por
 * padrão, com o atraso em dias só como informação; na conta que já é multa, o aviso de que ela não gera crédito; na conta que já tem multa
 * lançada, a multa em vez do campo; na receita, nada. O resumo, só leitura, lido da seção da conta e refeito a cada multa digitada; sem
 * documento, só parcela, multa e total, com o aviso. Dados fictícios.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { CampoDaMulta, ResumoDaParcelaDoModal, type ContaDoCampo, type MultaLancada } from '@/components/cashflow/campo-da-multa.component'
import { AVISO_MULTA_NAO_GERA_CREDITO, ORIGEM_DA_MULTA, ROTULO_DO_CAMPO_DE_MULTA, textoDoAtraso } from '@/utils/multa-por-atraso'
import { AVISO_RESUMO_SEM_DOCUMENTO } from '@/utils/resumo-da-parcela'
import { formatBRL } from '@/utils/formatters'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

async function montar(el: React.ReactElement) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(el) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return { host, root }
}
const campo = (conta: ContaDoCampo, jaLancadas: MultaLancada[] | null = [], onMulta: (v: number | null) => void = () => {}) =>
    montar(<CampoDaMulta conta={conta} pagoEm="2026-03-20" multa={null} onMulta={onMulta} jaLancadas={jaLancadas} />)
const input = (host: HTMLElement) => host.querySelector(`input[aria-label="${ROTULO_DO_CAMPO_DE_MULTA}"]`) as HTMLInputElement | null

const PARCELA: ContaDoCampo = { type: 'EXPENSE', origin_type: 'ESTOQUE_NOTA', is_active: true, reversed_at: null, due_date: '2026-03-10' }

afterEach(() => { document.body.innerHTML = '' })

describe('o campo da multa', () => {
    it('na parcela de nota vencida: um campo só (a multa), vazio, e o atraso de 10 dias; nenhum campo de juros', async () => {
        const { host } = await campo(PARCELA)
        expect(input(host)?.value).toBe('')
        expect(host.querySelectorAll('input').length).toBe(1)
        expect(host.textContent).not.toContain('Juros por atraso')
        expect(host.querySelector('[data-testid="multa-atraso"]')?.textContent).toBe(textoDoAtraso(10))
    })

    it('digitar 10 entrega 10; apagar entrega nulo (vazio é sem multa, nunca zero)', async () => {
        const visto: Array<number | null> = []
        const { host } = await campo(PARCELA, [], (v) => visto.push(v))
        const el = input(host)!
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        await act(async () => { setter?.call(el, '10'); el.dispatchEvent(new Event('input', { bubbles: true })) })
        await act(async () => { setter?.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })) })
        expect(visto).toEqual([10, null])
    })

    it('na conta de multa: o aviso de que não gera crédito, e nenhum campo', async () => {
        const { host } = await campo({ ...PARCELA, origin_type: ORIGEM_DA_MULTA })
        expect(host.querySelector('[data-testid="multa-sem-credito"]')?.textContent).toContain(AVISO_MULTA_NAO_GERA_CREDITO)
        expect(host.querySelector('input')).toBeNull()
    })

    it('com multa já lançada: mostra o valor e a data, sem o campo', async () => {
        const { host } = await campo(PARCELA, [{ amount: 10, paid_date: '2026-03-20' }])
        expect(host.querySelector('[data-testid="multa-ja-lancada"]')?.textContent).toBe(`Multa por atraso lançada: ${formatBRL(10)} em 20/03/2026 (Despesa Financeira).`)
        expect(host.querySelector('input')).toBeNull()
    })

    it('na receita e na conta estornada: nada', async () => {
        expect((await campo({ ...PARCELA, type: 'INCOME' })).host.innerHTML).toBe('')
        expect((await campo({ ...PARCELA, reversed_at: '2026-03-25' })).host.innerHTML).toBe('')
    })
})

describe('o resumo da parcela no modal', () => {
    const P1 = 'p0000001-0000-4000-8000-000000000000'
    const secaoDaNota = {
        situacao: 'PARCELA_DE_NOTA',
        parcelas: [{ id: P1, numero: 1, valor: 500, vencimento: '2027-01-10' }, { id: 'p0000002-0000-4000-8000-000000000000', numero: 2, valor: 500, vencimento: '2027-02-10' }],
        creditos: [
            { tributo: 'ICMS', valor: 120, momento: 'ENTRADA', status: 'APROPRIADO', anoTeste: false, lancamento: null as string | null, competencia: '2027-01-02' as string | null },
            { tributo: 'CBS', valor: 9, momento: 'LIQUIDACAO', status: 'A_APROPRIAR', anoTeste: false, lancamento: P1, competencia: null },
        ],
        resumo: { regime: 'LUCRO_REAL', nota: { valorDosProdutos: null as number | null, contidos: {}, porFora: { ipi: null as number | null, cbs: 18, ibs: null as number | null } } },
    }
    const linhas = (host: HTMLElement) => [...host.querySelectorAll('[data-testid="resumo-da-parcela"] tr')].map((tr) => `${tr.getAttribute('data-chave')}=${tr.children[1].textContent}`)
    const responder = (corpo: unknown) => {
        ;(globalThis as { fetch?: unknown }).fetch = jest.fn(async () => ({ ok: true, json: async () => corpo }))
    }

    it('a parcela de nota: por dentro, por fora (CBS), parcela, créditos (ICMS 60 da entrada, CBS 9 da liquidação), custo líquido, multa e total', async () => {
        responder(secaoDaNota)
        const { host } = await montar(<ResumoDaParcelaDoModal contaId={P1} multa={10} />)
        expect((globalThis as unknown as { fetch: jest.Mock }).fetch.mock.calls[0][0]).toBe(`/api/creditos/conta?id=${P1}`)
        expect(linhas(host)).toEqual([
            `por_dentro=${formatBRL(491)}`, `fora_cbs=${formatBRL(9)}`, `parcela=${formatBRL(500)}`,
            `creditos_dentro=${formatBRL(60)}`, `credito_icms=${formatBRL(60)}`, `creditos_fora=${formatBRL(9)}`, `credito_cbs=${formatBRL(9)}`,
            `custo_liquido=${formatBRL(431)}`, `multa=${formatBRL(10)}`, `total_pago=${formatBRL(510)}`,
        ])
        expect(host.textContent).toContain('CBS: vira crédito ao registrar o pagamento')
        expect(host.querySelector('input')).toBeNull()
    })

    it('o valor digitado difere da parcela da nota: o aviso não bloqueante, e o resumo com a parcela original; igual, sem aviso', async () => {
        responder(secaoDaNota)
        const { host } = await montar(<ResumoDaParcelaDoModal contaId={P1} multa={null} valorDigitado={520} />)
        expect(host.querySelector('[data-testid="aviso-valor-alterado"]')?.textContent).toBe(
            `O valor difere da parcela da nota (${formatBRL(500)}). Os créditos continuam os da nota. Se pagou a mais por atraso, use o campo Multa por atraso.`)
        expect(linhas(host)).toContain(`parcela=${formatBRL(500)}`)
        expect(linhas(host)).toContain(`total_pago=${formatBRL(520)}`)
        responder(secaoDaNota)
        const igual = await montar(<ResumoDaParcelaDoModal contaId={P1} multa={null} valorDigitado={500} />)
        expect(igual.host.querySelector('[data-testid="aviso-valor-alterado"]')).toBeNull()
        expect(igual.host.querySelector('[data-testid="resumo-da-parcela"]')).not.toBeNull()
    })

    it('sem documento: só parcela, multa e total pago, com o aviso de sem crédito', async () => {
        responder({ situacao: 'SEM_DOCUMENTO', parcelas: [{ id: P1, numero: null, valor: 200, vencimento: '2027-01-10' }], creditos: [] })
        const { host } = await montar(<ResumoDaParcelaDoModal contaId={P1} multa={10} />)
        expect(linhas(host)).toEqual([`parcela=${formatBRL(200)}`, `multa=${formatBRL(10)}`, `total_pago=${formatBRL(210)}`])
        expect(host.textContent).toContain(AVISO_RESUMO_SEM_DOCUMENTO)
    })
})
