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
            { vencimento: '2026-12-31', valor: 413.33, duplicata: '001' }, { vencimento: '2027-01-30', valor: 413.33, duplicata: '002' }, { vencimento: '2027-03-01', valor: 413.34, duplicata: '003' }] }])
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
