/**
 * O ARQUIVO XML NA TELA (dono do produto, 29/12/2026): "Baixar XML" na nota com o arquivo guardado e no documento da conta; "Anexar XML" na nota
 * que entrou pelo XML antes da guarda, só para quem edita o estoque, mandando o texto do arquivo como a importação o lê; nada na nota manual.
 * Não há botão de excluir.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { ArquivoXmlDaNota } from '@/page-parts/estoque/notas-e-contas-a-pagar.component'
import { SecaoCreditosDaConta } from '@/components/creditos/secao-creditos.component'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

async function montar(el: React.ReactElement) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(el) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return root
}
const N = 'a1000000-0000-4000-8000-000000000001'
beforeEach(() => { document.body.innerHTML = '' })

describe('o arquivo XML da nota (Movimentações › Notas e contas a pagar)', () => {
    it('com o arquivo guardado: o link "Baixar XML" da rota da nota, em download, e nenhum "Anexar" nem "Excluir"', async () => {
        await montar(<ArquivoXmlDaNota nota={{ notaId: N, xmlGuardado: true }} podeEditar aoAnexar={() => undefined} />)
        const a = document.querySelector(`[data-baixar-xml="${N}"]`) as HTMLAnchorElement
        expect([a.getAttribute('href'), a.hasAttribute('download'), a.textContent]).toEqual([`/api/estoque/notas/xml?nota=${N}`, true, 'Baixar XML'])
        expect(document.querySelector('[data-anexar-xml]')).toBeNull()
        expect(document.body.textContent).not.toMatch(/Excluir/)
    })
    it('a nota XML de antes da guarda: o aviso e o "Anexar XML" para quem edita; quem só vê, só o aviso; a manual, nada', async () => {
        await montar(<ArquivoXmlDaNota nota={{ notaId: N, xmlGuardado: false }} podeEditar aoAnexar={() => undefined} />)
        expect(document.querySelector(`[data-sem-xml="${N}"]`)?.textContent).toContain('XML não guardado')
        expect(document.querySelector(`[data-anexar-xml="${N}"]`)?.textContent).toBe('Anexar XML')
        document.body.innerHTML = ''
        await montar(<ArquivoXmlDaNota nota={{ notaId: N, xmlGuardado: false }} podeEditar={false} aoAnexar={() => undefined} />)
        expect([!!document.querySelector(`[data-sem-xml="${N}"]`), document.querySelector('[data-anexar-xml]')]).toEqual([true, null])
        document.body.innerHTML = ''
        await montar(<ArquivoXmlDaNota nota={{ notaId: N, xmlGuardado: null }} podeEditar aoAnexar={() => undefined} />)
        expect(document.body.textContent).toBe('')
    })
})

describe('o "Baixar XML" no documento da conta (seção Créditos)', () => {
    const secao = (xmlGuardado: boolean | null) => ({ situacao: 'PARCELA_DE_NOTA', parcelas: [{ id: 'C1', numero: 1, valor: 100, vencimento: '2027-01-10', pagoEm: null as string | null }], creditos: [] as unknown[],
        documento: { tipo: 'NFE', numero: '50', serie: '1', chave: '3'.repeat(44), emitenteCnpj: '11111111000191', emitenteNome: 'Perfis Ficticios', emitidaEm: '2026-12-01',
            dataEntrada: '2026-12-01', valorTotal: 100, destinacao: null as string | null, anexoNome: null as string | null, anexoUrl: null as string | null, xmlGuardado } })
    const comFetch = (s: unknown) => { (globalThis as { fetch?: unknown }).fetch = jest.fn(async () => ({ ok: true, json: async () => s })) }
    it('com o arquivo guardado: o link da rota da conta, em download; sem ele, nenhum link', async () => {
        comFetch(secao(true))
        await montar(<SecaoCreditosDaConta contaId="C1" podeEditar={false} />)
        const a = document.querySelector('[data-baixar-xml-da-conta]') as HTMLAnchorElement
        expect([a.getAttribute('href'), a.hasAttribute('download')]).toEqual(['/api/creditos/xml-da-conta?id=C1', true])
        document.body.innerHTML = ''
        comFetch(secao(false))
        await montar(<SecaoCreditosDaConta contaId="C1" podeEditar={false} />)
        expect(document.querySelector('[data-testid="secao-creditos-da-conta"]')).not.toBeNull()
        expect(document.querySelector('[data-baixar-xml-da-conta]')).toBeNull()
    })
})
