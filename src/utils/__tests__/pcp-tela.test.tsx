/**
 * A TELA DO PCP (dono do produto, 24/12/2026): o CALENDÁRIO com os dias em linha e o cliente ao lado do dia, uma coluna por categoria com as
 * datas limite de compra e de recebimento e o destaque de vencido/hoje/próximo; a aba PRAZOS POR CATEGORIA, editável; "prazo não configurado"
 * no lugar do vazio (nunca 0); o aviso da estrutura ausente; e a página que não mostra nada sem o módulo `pcp`.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: /min-width/.test(query), media: query,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

let PODE_VER = true
jest.mock('next/router', () => ({ useRouter: () => ({ replace: () => Promise.resolve(true), push: () => Promise.resolve(true), query: {} }) }))
jest.mock('@/components/layout/layout.component', () => ({ Layout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
jest.mock('@/hooks/use-permissions.hook', () => ({
    ...jest.requireActual('@/hooks/use-permissions.hook'),
    usePermissions: () => ({ canView: (m: string) => m === 'pcp' && PODE_VER, canEdit: () => PODE_VER }),
}))

/* eslint-disable @typescript-eslint/no-require-imports */
const Pcp = require('@/pages/producao/pcp').default as React.ComponentType
/* eslint-enable @typescript-eslint/no-require-imports */

const DADOS = {
    hoje: '2026-12-24',
    estrutura: { previsao: true, prazos: true },
    podeEditar: true,
    categorias: [
        { chave: 'PERFIL', rotulo: 'Perfil', ordem: 1, usada: true },
        { chave: 'FERRAGENS', rotulo: 'Ferragens', ordem: 4, usada: false },
        { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true },
    ],
    colunas: ['PERFIL', 'VIDRO', 'FERRAGENS'],
    prazos: [{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5 }, { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null }],
    obras: [
        { vendaId: 'v2', codigoDaVenda: 'VD-2', cliente: 'Zeca', entrega: '2027-02-10', itens: [] },
        { vendaId: 'v1', codigoDaVenda: 'VD-1', cliente: 'Ana', entrega: '2027-02-10', itens: [{ descricao: '43-ALU — Ana', quantidade: 1, familia: 'ALUMINIO' }] },
        { vendaId: 'v3', codigoDaVenda: 'VD-3', cliente: 'Bia', entrega: '2027-01-18', itens: [] },
    ],
    avisos: [] as string[],
}

const chamadas: Array<{ url: string; init?: { method?: string; body?: string } }> = []
let resposta: { status: number; corpo: unknown } = { status: 200, corpo: DADOS }
let respostaDoPut: { status: number; corpo: unknown } = { status: 200, corpo: { prazos: [] } }
const montadas: Array<{ root: ReturnType<typeof createRoot>; host: HTMLElement }> = []
afterEach(() => { while (montadas.length) { const m = montadas.pop()!; act(() => m.root.unmount()); m.host.remove() } })
beforeEach(() => { PODE_VER = true; chamadas.length = 0; resposta = { status: 200, corpo: DADOS }; respostaDoPut = { status: 200, corpo: { prazos: [] } } })

async function montar() {
    ;(global as unknown as { fetch: unknown }).fetch = async (url: string, init?: { method?: string; body?: string }) => {
        chamadas.push({ url, init })
        const r = init?.method === 'PUT' ? respostaDoPut : resposta
        return { ok: r.status < 400, status: r.status, json: async () => r.corpo }
    }
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montadas.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(<Pcp />) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}
const linhas = (host: HTMLElement) => Array.from(host.querySelectorAll('.ant-table-tbody tr.ant-table-row'))

describe('o calendário', () => {
    it('os dias em linha, do mais cedo ao mais tarde, e o cliente ao lado do dia (a célula do dia ocupa as obras dele)', async () => {
        const host = await montar()
        expect(chamadas[0].url).toBe('/api/producao/pcp')
        const ls = linhas(host)
        expect(ls).toHaveLength(3)
        expect(ls[0].querySelector('[data-dia]')?.getAttribute('data-dia')).toBe('2027-01-18')
        expect(ls[0].querySelector('[data-obra]')?.textContent).toContain('Bia')
        expect(ls[1].querySelector('[data-dia]')?.getAttribute('data-dia')).toBe('2027-02-10')
        expect(ls[1].querySelector('[data-dia]')?.closest('td')?.getAttribute('rowspan')).toBe('2')
        expect(ls[2].querySelector('[data-dia]')).toBeNull()
        expect(ls[1].querySelector('[data-obra]')?.textContent).toContain('Ana')
        expect(ls[1].querySelector('[data-obra]')?.textContent).toContain('1 × 43-ALU — Ana (ALUMINIO)')
        expect(ls[2].querySelector('[data-obra]')?.textContent).toContain('Zeca')
        // as colunas: data, cliente e uma por categoria, com o rótulo do catálogo
        const titulos = Array.from(host.querySelectorAll('.ant-table-thead th')).map((th) => th.textContent)
        expect(titulos).toEqual(['Entrega', 'Cliente / obra', 'Perfil', 'Vidro', 'Ferragens'])
    })
    it('cada categoria mostra a compra e o recebimento (entrega − dias) com a situação; sem prazo, "prazo não configurado"', async () => {
        const host = await montar()
        const bia = linhas(host)[0]
        // Bia, 18/01/2027: perfil compra 50 antes = 29/11/2026 (vencido), recebimento 30 antes = 19/12/2026 (vencido); vidro compra 24/12 (hoje)
        const perfil = bia.querySelector('[data-categoria="PERFIL"]')!
        expect(perfil.querySelector('[data-marco="Compra"]')?.textContent).toBe('Compra: 29/11/2026')
        expect(perfil.querySelector('[data-marco="Compra"]')?.getAttribute('data-situacao')).toBe('VENCIDO')
        expect(perfil.querySelector('[data-marco="Receb."]')?.textContent).toBe('Receb.: 19/12/2026')
        expect(perfil.querySelector('[data-marco="Preparo"]')).toBeNull()
        const vidro = bia.querySelector('[data-categoria="VIDRO"]')!
        expect(vidro.querySelector('[data-marco="Compra"]')?.getAttribute('data-situacao')).toBe('HOJE')
        expect(vidro.querySelector('[data-marco="Preparo"]')?.textContent).toBe('Preparo: 13/01/2027')
        expect(bia.querySelector('[data-sem-prazo="FERRAGENS"]')?.textContent).toBe('prazo não configurado')
        expect(bia.textContent).not.toMatch(/\b0 dias\b/)
        // o resumo: compras vencidas 3 (perfil de Bia, de Ana e de Zeca: 22/12), hoje 1 (vidro de Bia)
        const resumo = host.querySelector('[data-resumo-do-pcp]')!.textContent
        expect(resumo).toContain('Compras vencidas: 3')
        expect(resumo).toContain('Compras para hoje: 1')
        expect(resumo).toContain('Recebimentos vencidos: 1')
    })
    it('a categoria com só a compra configurada mostra a compra — "prazo não configurado" só quando os três faltam', async () => {
        resposta = { status: 200, corpo: { ...DADOS, prazos: [...DADOS.prazos, { categoria: 'FERRAGENS', diasCompra: 20, diasRecebimento: null, diasPreparo: null }] } }
        const host = await montar()
        const bia = linhas(host)[0]
        expect(bia.querySelector('[data-sem-prazo="FERRAGENS"]')).toBeNull()
        expect(bia.querySelector('[data-categoria="FERRAGENS"] [data-marco="Compra"]')?.textContent).toBe('Compra: 29/12/2026')
        expect(bia.querySelector('[data-categoria="FERRAGENS"] [data-marco="Receb."]')).toBeNull()
    })
    it('sem obra: a frase do vazio; e os avisos do servidor aparecem (a estrutura ausente)', async () => {
        resposta = { status: 200, corpo: { ...DADOS, obras: [], estrutura: { previsao: false, prazos: false }, avisos: ['A estrutura do PCP ainda não foi aplicada no banco'] } }
        const host = await montar()
        expect(host.textContent).toContain('Nenhuma venda efetivada com previsão de entrega.')
        expect(host.querySelector('[data-aviso-do-pcp]')?.textContent).toContain('A estrutura do PCP ainda não foi aplicada no banco')
    })
    it('a falha da rota aparece com a frase dela, sem tela quebrada', async () => {
        resposta = { status: 403, corpo: { error: 'Sem permissão para ver o PCP.' } }
        const host = await montar()
        expect(host.textContent).toContain('Sem permissão para ver o PCP.')
    })
})

describe('a página sem o módulo', () => {
    it('sem ver o pcp, a página não chama a rota e diz que não há acesso', async () => {
        PODE_VER = false
        const host = await montar()
        expect(host.textContent).toContain('Você não tem acesso a este módulo.')
        expect(chamadas).toEqual([])
    })
})

describe('os prazos por categoria', () => {
    async function abrirPrazos() {
        const host = await montar()
        const aba = Array.from(host.querySelectorAll('.ant-tabs-tab')).find((t) => t.textContent === 'Prazos por categoria') as HTMLElement
        await act(async () => { aba.querySelector('.ant-tabs-tab-btn')!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
        return host
    }
    const entrada = (host: HTMLElement, campo: string) => host.querySelector(`[data-campo="${campo}"] input, input[data-campo="${campo}"]`) as HTMLInputElement
    it('as categorias do catálogo com os dias gravados; vazio é "prazo não configurado"', async () => {
        const host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').value).toBe('25')
        expect(entrada(host, 'VIDRO.diasPreparo').value).toBe('5')
        expect(entrada(host, 'PERFIL.diasPreparo').value).toBe('')
        expect(entrada(host, 'FERRAGENS.diasCompra').getAttribute('placeholder')).toBe('prazo não configurado')
        // sem mudança, o salvar fica desligado
        expect((host.querySelector('[data-gravar-prazos]') as HTMLButtonElement).disabled).toBe(true)
    })
    it('mudar um campo e salvar manda SÓ a categoria mudada, com os três campos; a recusa do servidor aparece', async () => {
        const host = await abrirPrazos()
        const inp = entrada(host, 'FERRAGENS.diasCompra')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        await act(async () => { setter.call(inp, '20'); inp.dispatchEvent(new Event('input', { bubbles: true })) })
        await act(async () => { inp.dispatchEvent(new Event('blur', { bubbles: true })) })
        respostaDoPut = { status: 400, corpo: { error: 'FERRAGENS: recusado pelo servidor' } }
        const botao = host.querySelector('[data-gravar-prazos]') as HTMLButtonElement
        expect(botao.disabled).toBe(false)
        await act(async () => { botao.click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        const put = chamadas.find((c) => c.init?.method === 'PUT')!
        expect(put.url).toBe('/api/producao/pcp/prazos')
        expect(JSON.parse(put.init!.body!)).toEqual({ prazos: [{ categoria: 'FERRAGENS', diasCompra: 20, diasRecebimento: null, diasPreparo: null }] })
        expect(host.querySelector('[data-erro-dos-prazos]')?.textContent).toContain('FERRAGENS: recusado pelo servidor')
    })
    it('sem a estrutura, ou sem editar, os campos e o salvar ficam travados', async () => {
        resposta = { status: 200, corpo: { ...DADOS, estrutura: { previsao: true, prazos: false } } }
        let host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').disabled).toBe(true)
        resposta = { status: 200, corpo: { ...DADOS, podeEditar: false } }
        host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').disabled).toBe(true)
        expect(host.textContent).toContain('Você pode ver os prazos, mas não editá-los')
    })
})
