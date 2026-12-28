/**
 * O PASSO "CONDIÇÃO DE PAGAMENTO" NA TELA (dono do produto, 28/12/2026): com duplicatas, a tabela vem preenchida e o aceite sai com elas; sem
 * duplicatas, a tabela começa vazia e o aceite fica travado até as parcelas fecharem o total (o atalho 30/60/90 as monta); a soma que não fecha
 * mostra os dois valores; "lançar sem financeiro" exige o motivo; e as notas do período mostram as parcelas com o status.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { CondicaoDePagamento } from '@/page-parts/estoque/condicao-de-pagamento.component'
import { NotasEContasAPagar } from '@/page-parts/estoque/notas-e-contas-a-pagar.component'
import type { CondicaoEnviada, CondicaoSugerida } from '@/utils/estoque/condicao-de-pagamento'
import { categoriasDoRegime } from '@/utils/estoque/condicao-de-pagamento'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

const NOTA = { numero: '123', serie: '1', fornecedor: 'Perfis Ficticios Ltda', cnpj: '11111111000191', emitidaEm: '2026-12-01', chave: '3'.repeat(44) }
const MP = 'Matéria Prima - Base dos produtos'
const COM_DUPLICATAS: CondicaoSugerida = {
    valorAPagar: 1240, origem: 'DUPLICATAS', forma: 'BOLETO', meios: [{ codigo: '15', nome: 'Boleto bancário', indicador: '1', valor: 1240 }], fatura: null, avisos: [],
    parcelas: [{ data: '2026-12-31', valor: 413.33, duplicata: '001' }, { data: '2027-01-30', valor: 413.33, duplicata: '002' }, { data: '2027-03-01', valor: 413.34, duplicata: '003' }],
}
const SEM_DUPLICATAS: CondicaoSugerida = { valorAPagar: 1000, origem: 'INFORMAR', forma: null, meios: [], fatura: null, avisos: [], parcelas: [] }

async function montar(el: React.ReactElement) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(el) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return root
}
const botaoDeAceite = () => document.querySelector('[data-confirmar-condicao]') as HTMLButtonElement
const texto = (sel: string) => (document.querySelector(sel)?.textContent ?? '').replace(/\u00a0/g, ' ')
beforeEach(() => { document.body.innerHTML = '' })

describe('o passo "Condição de pagamento"', () => {
    it('COM duplicatas: as 3 parcelas vêm preenchidas e o aceite envia a forma, a categoria padrão e as duplicatas', async () => {
        const aceitas: CondicaoEnviada[] = []
        await montar(<CondicaoDePagamento aberto nota={NOTA} valorAPagar={1240} sugestao={COM_DUPLICATAS} duplicataLivre={false} categorias={categoriasDoRegime('LUCRO_REAL')}
            categoriaPadrao={MP} aoConfirmar={(c) => aceitas.push(c)} aoCancelar={() => undefined} />)
        const vencimentos = [...document.querySelectorAll('[data-vencimento]')].map((i) => (i as HTMLInputElement).value)
        expect(vencimentos).toEqual(['2026-12-31', '2027-01-30', '2027-03-01'])
        expect(texto('[data-soma-das-parcelas]')).toContain('Soma: R$ 1.240,00 de R$ 1.240,00')
        expect(texto('[data-total-a-pagar]')).toBe('R$ 1.240,00')
        expect(botaoDeAceite().disabled).toBe(false)
        await act(async () => { botaoDeAceite().click() })
        expect(aceitas).toEqual([{ modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: MP, parcelas: [
            { vencimento: '2026-12-31', valor: 413.33, duplicata: '001', pagaEm: null, lancamentoExistente: null }, { vencimento: '2027-01-30', valor: 413.33, duplicata: '002', pagaEm: null, lancamentoExistente: null }, { vencimento: '2027-03-01', valor: 413.34, duplicata: '003', pagaEm: null, lancamentoExistente: null }] }])
    })
    it('SEM duplicatas: a tabela começa vazia e o aceite fica travado; o atalho 30/60/90 monta as parcelas a partir da emissão', async () => {
        await montar(<CondicaoDePagamento aberto nota={NOTA} valorAPagar={1000} sugestao={SEM_DUPLICATAS} duplicataLivre={false} categorias={categoriasDoRegime('LUCRO_REAL')}
            categoriaPadrao={MP} aoConfirmar={() => undefined} aoCancelar={() => undefined} />)
        expect(document.querySelectorAll('[data-vencimento]').length).toBe(0)
        expect(botaoDeAceite().disabled).toBe(true)
        expect(texto('[data-conferencia-da-condicao]')).toBe('Escolha a forma de pagamento.')
        await act(async () => { (document.querySelector('[data-prazo="30/60/90"]') as HTMLButtonElement).click() })
        expect([...document.querySelectorAll('[data-vencimento]')].map((i) => (i as HTMLInputElement).value)).toEqual(['2026-12-31', '2027-01-30', '2027-03-01'])
        expect(texto('[data-soma-das-parcelas]')).toContain('Soma: R$ 1.000,00 de R$ 1.000,00')
        // a forma ainda falta: travado
        expect(botaoDeAceite().disabled).toBe(true)
    })
    it('a soma que não fecha mostra os dois valores e trava o aceite', async () => {
        const torta = { ...COM_DUPLICATAS, parcelas: COM_DUPLICATAS.parcelas.slice(0, 2) }
        await montar(<CondicaoDePagamento aberto nota={NOTA} valorAPagar={1240} sugestao={torta} duplicataLivre={false} categorias={categoriasDoRegime('LUCRO_REAL')}
            categoriaPadrao={MP} aoConfirmar={() => undefined} aoCancelar={() => undefined} />)
        expect(texto('[data-conferencia-da-condicao]')).toBe('A soma das parcelas (R$ 826,66) não fecha o total da nota (R$ 1.240,00): diferença de R$ 413,34.')
        expect(botaoDeAceite().disabled).toBe(true)
    })
})

describe('as notas do período com as parcelas', () => {
    it('mostra a nota, o fornecedor, e cada parcela com a duplicata, o vencimento, o valor e o status lido do lançamento', async () => {
        ;(global as unknown as { fetch: unknown }).fetch = async () => ({ ok: true, json: async () => ({ podeVerFinanceiro: true, notas: [{
            notaId: 'N1', numero: '123', serie: '1', chave: '3'.repeat(44), emitidaEm: '2026-12-01', dataEntrada: '2026-12-01', valorTotal: 1240, origem: 'XML',
            fornecedor: { id: 'F', cnpj: '11111111000191', razaoSocial: 'Perfis Ficticios Ltda', uf: 'SP' },
            financeiro: { modo: 'CONTAS_A_PAGAR', valorAPagar: 1240, forma: 'BOLETO', categoria: MP, motivo: null as string | null },
            parcelas: [
                { parcela: 1, de: 3, duplicata: '001', lancamento: { id: 'L1', vencimento: '2026-12-31', valor: 413.33, pagoEm: '2026-12-30', forma: 'BOLETO', ativo: true } },
                { parcela: 2, de: 3, duplicata: '002', lancamento: { id: 'L2', vencimento: '2027-01-30', valor: 413.33, pagoEm: null, forma: 'BOLETO', ativo: true } },
                { parcela: 3, de: 3, duplicata: '003', lancamento: null },
            ] }] }) })
        await montar(<NotasEContasAPagar de="2026-12-01" ate="2026-12-31" destaque={null} />)
        const t = texto('[data-nota="N1"]')
        expect(t).toContain('NF 123-1 · Perfis Ficticios Ltda · CNPJ 11.111.111/0001-91 · SP')
        expect([...document.querySelectorAll('[data-status-da-parcela]')].map((x) => x.getAttribute('data-status-da-parcela'))).toEqual(['paga em 30/12/2026', 'em aberto', 'excluída no Financeiro'])
        expect(texto('[data-parcelas-da-nota="N1"]')).toMatch(/1\/3001.*31\/12\/2026.*R\$ 413,33.*Boleto/)
        expect(document.querySelector('a[href="/fluxo-de-caixa"]')).not.toBeNull()
    })
})

describe('o passado no passo: "já paga", "Todas pagas" e o vínculo a um lançamento que já existe', () => {
    const SUGESTAO = { id: '00000000-0000-4000-8000-0000000000e1', valor: 413.3, vencimento: '2026-12-30', pagoEm: '2026-12-29', descricao: 'Boleto Perfis Ficticios', categoria: null as string | null, pontos: 14, motivos: ['o fornecedor está na descrição'] }
    const montarComPassado = (aceitas: CondicaoEnviada[], buscas: unknown[] = []) => montar(<CondicaoDePagamento aberto nota={NOTA} valorAPagar={1240} sugestao={COM_DUPLICATAS} duplicataLivre={false}
        categorias={categoriasDoRegime('LUCRO_REAL')} categoriaPadrao={MP} hoje="2027-01-31" aoConfirmar={(c) => aceitas.push(c)} aoCancelar={() => undefined}
        buscarVinculos={async (p) => { buscas.push(p); return [[SUGESTAO], [], []] }} />)
    const parcelasAceitas = (c: CondicaoEnviada) => (c.modo === 'CONTAS_A_PAGAR' ? c.parcelas.map((p) => [p.valor, p.pagaEm, p.lancamentoExistente]) : [])
    it('"Todas pagas" marca cada parcela paga no vencimento, e o que já venceu depois de hoje fica com a data de hoje', async () => {
        const aceitas: CondicaoEnviada[] = []
        await montarComPassado(aceitas)
        await act(async () => { (document.querySelector('[data-todas-pagas]') as HTMLButtonElement).click() })
        expect([...document.querySelectorAll('[data-paga-em]')].map((i) => (i as HTMLInputElement).value)).toEqual(['2026-12-31', '2027-01-30', '2027-01-31'])
        await act(async () => { botaoDeAceite().click() })
        expect(parcelasAceitas(aceitas[0])).toEqual([[413.33, '2026-12-31', null], [413.33, '2027-01-30', null], [413.34, '2027-01-31', null]])
    })
    it('"Já paga" numa parcela só: as outras seguem em aberto', async () => {
        const aceitas: CondicaoEnviada[] = []
        await montarComPassado(aceitas)
        await act(async () => { (document.querySelectorAll('[data-pagamento-da-parcela] input[type=checkbox]')[1] as HTMLInputElement).click() })
        await act(async () => { botaoDeAceite().click() })
        expect(parcelasAceitas(aceitas[0])).toEqual([[413.33, null, null], [413.33, '2027-01-30', null], [413.34, null, null]])
    })
    it('procurar mostra "Possível lançamento existente" na parcela; escolher vincula, troca o valor pelo da conta, e a soma passa a não fechar', async () => {
        const aceitas: CondicaoEnviada[] = []
        const buscas: unknown[] = []
        await montarComPassado(aceitas, buscas)
        await act(async () => { (document.querySelector('[data-procurar-vinculos]') as HTMLButtonElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(buscas).toEqual([[{ vencimento: '2026-12-31', valor: 413.33 }, { vencimento: '2027-01-30', valor: 413.33 }, { vencimento: '2027-03-01', valor: 413.34 }]])
        const seletor = document.querySelector('[data-vinculo-da-parcela] .ant-select-selector') as HTMLElement
        await act(async () => { seletor.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
        const opcao = [...document.querySelectorAll('.ant-select-item-option')].find((o) => (o.textContent ?? '').startsWith('Possível lançamento existente')) as HTMLElement
        expect(opcao.textContent!.replace(/\u00a0/g, ' ')).toBe("Possível lançamento existente: 29/12/2026 · R$ 413,30 · 'Boleto Perfis Ficticios' (pago)")
        await act(async () => { opcao.click() })
        expect(texto('[data-herda]')).toBe('herda: pago em 29/12/2026')
        expect(texto('[data-conferencia-da-condicao]')).toBe('A soma das parcelas (R$ 1.239,97) não fecha o total da nota (R$ 1.240,00): diferença de R$ 0,03.')
        // ajustar a última parcela fecha a soma; o aceite leva o vínculo e o valor da conta
        const valores = [...document.querySelectorAll('[data-valor-da-parcela]')].map((e) => (e.tagName === 'INPUT' ? e : e.querySelector('input')))
        await act(async () => {
            const input = valores[2] as HTMLInputElement
            const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
            set.call(input, '413,37'); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('blur', { bubbles: true }))
        })
        await act(async () => { botaoDeAceite().click() })
        expect(parcelasAceitas(aceitas[0])).toEqual([[413.3, null, SUGESTAO.id], [413.33, null, null], [413.37, null, null]])
    })
})
