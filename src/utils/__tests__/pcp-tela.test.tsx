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

import { montarPedidos, type PedidoDeCompra } from '@/utils/pcp/pedidos-de-compra'

/* eslint-disable @typescript-eslint/no-require-imports */
const Pcp = require('@/pages/producao/pcp').default as React.ComponentType
/* eslint-enable @typescript-eslint/no-require-imports */

const DADOS = {
    hoje: '2026-12-24',
    estrutura: { previsao: true, prazos: true, cotacao: true, pedidos: true },
    podeEditar: true,
    categorias: [
        { chave: 'PERFIL', rotulo: 'Perfil', ordem: 1, usada: true },
        { chave: 'FERRAGENS', rotulo: 'Ferragens', ordem: 4, usada: false },
        { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true },
    ],
    colunas: ['PERFIL', 'VIDRO', 'FERRAGENS'],
    prazos: [{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }, { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null, diasCotacao: null }],
    obras: [
        { vendaId: 'v2', codigoDaVenda: 'VD-2', cliente: 'Zeca', entrega: '2027-02-10', itens: [] },
        { vendaId: 'v1', codigoDaVenda: 'VD-1', cliente: 'Ana', entrega: '2027-02-10', itens: [{ descricao: '43-ALU — Ana', quantidade: 1, familia: 'ALUMINIO' }] },
        { vendaId: 'v3', codigoDaVenda: 'VD-3', cliente: 'Bia', entrega: '2027-01-18', itens: [] },
    ],
    avisos: [] as string[],
    pedidos: [] as PedidoDeCompra[],
}
// as células (venda × categoria) pelo MESMO montador do servidor, com o estado que os Pedidos gravaram
DADOS.pedidos = montarPedidos(DADOS.obras, DADOS.colunas, DADOS.prazos, [
    { vendaId: 'v3', categoria: 'PERFIL', status: 'RECEBIDO', compradoEm: '2026-11-20', recebidoEm: '2026-12-01' },
    { vendaId: 'v3', categoria: 'VIDRO', status: 'RECEBIDO', compradoEm: '2026-12-10', recebidoEm: '2026-12-20' },
    { vendaId: 'v3', categoria: 'FERRAGENS', status: 'RECEBIDO', compradoEm: '2026-12-10', recebidoEm: '2026-12-21' },
    { vendaId: 'v1', categoria: 'PERFIL', status: 'COMPRADO', compradoEm: '2026-12-20', recebidoEm: null },
], '2026-12-24')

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
const linhas = (host: HTMLElement) => Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row'))
async function abrirAba(host: HTMLElement, rotulo: string) {
    const aba = Array.from(host.querySelectorAll('.ant-tabs-tab')).find((t) => t.textContent === rotulo) as HTMLElement
    await act(async () => { aba.querySelector('.ant-tabs-tab-btn')!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
}
/** O calendário dia × obra virou a aba secundária (24/12/2026); a principal é o PCP cliente × categoria. */
async function montarCalendario() { const host = await montar(); if (host.querySelector('.ant-tabs-tab')) await abrirAba(host, 'Calendário (dias)'); return host }
/** As linhas que têm obra (o calendário tem também as dos dias vazios). */
const comObra = (host: HTMLElement) => linhas(host).filter((l) => l.querySelector('[data-obra]'))
const diaDaLinha = (l: Element) => l.querySelector('[data-dia]')?.getAttribute('data-dia') ?? null

describe('o calendário (aba secundária)', () => {
    it('os dias em linha, do mais cedo ao mais tarde, e o cliente ao lado do dia (a célula do dia ocupa as obras dele)', async () => {
        const host = await montarCalendario()
        expect(chamadas[0].url).toBe('/api/producao/pcp')
        const ls = comObra(host)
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
        const titulos = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')).map((th) => th.textContent)
        expect(titulos).toEqual(['Entrega', 'Cliente / obra', 'Perfil', 'Vidro', 'Ferragens'])
    })
    it('cada categoria mostra a compra e o recebimento (entrega − dias) com a situação; sem prazo, "prazo não configurado"', async () => {
        const host = await montarCalendario()
        const bia = comObra(host)[0]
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
        const host = await montarCalendario()
        const bia = comObra(host)[0]
        expect(bia.querySelector('[data-sem-prazo="FERRAGENS"]')).toBeNull()
        expect(bia.querySelector('[data-categoria="FERRAGENS"] [data-marco="Compra"]')?.textContent).toBe('Compra: 29/12/2026')
        expect(bia.querySelector('[data-categoria="FERRAGENS"] [data-marco="Receb."]')).toBeNull()
    })
    it('na célula, a ordem é a da aba de prazos: Preparo → Recebimento → Compra (da entrega para trás)', async () => {
        const host = await montarCalendario()
        const vidro = comObra(host)[0].querySelector('[data-categoria="VIDRO"]')!
        expect(Array.from(vidro.querySelectorAll('[data-marco]')).map((m) => m.getAttribute('data-marco'))).toEqual(['Preparo', 'Receb.', 'Compra', 'Cotação'])
    })
    // 24/12/2026: "o calendário sempre tem que existir. É como se fosse o calendário que eu fosse inserir"
    it('O CALENDÁRIO SEMPRE EXISTE: uma linha por dia de 7 dias antes de hoje a 60 depois, os dias sem obra vazios', async () => {
        const host = await montarCalendario()
        const dias = linhas(host).map(diaDaLinha).filter((d): d is string => d !== null)
        expect(dias[0]).toBe('2026-12-17')
        expect(dias[dias.length - 1]).toBe('2027-02-22')
        expect(dias).toHaveLength(68)
        expect(new Set(dias).size).toBe(68)
        // 68 dias + a segunda obra de 10/02 (a célula do dia ocupa as duas)
        expect(linhas(host)).toHaveLength(69)
        expect(host.querySelector('[data-dia-vazio="2026-12-25"]')).not.toBeNull()
        const vazio = linhas(host).find((l) => diaDaLinha(l) === '2026-12-25')!
        expect(vazio.querySelector('[data-categoria]')).toBeNull()
        expect(vazio.querySelector('[data-sem-prazo]')).toBeNull()
        expect(vazio.querySelector('.ant-tag')).toBeNull()
        expect(host.querySelector('[data-periodo-do-calendario]')?.textContent).toBe('17/12/2026 a 22/02/2027')
    })
    it('a navegação anda 30 dias; a obra fora do período é contada, não some; "Hoje" volta', async () => {
        const host = await montarCalendario()
        await act(async () => { (host.querySelector('[data-periodo-seguinte]') as HTMLElement).click() })
        expect(host.querySelector('[data-periodo-do-calendario]')?.textContent).toBe('16/01/2027 a 24/03/2027')
        await act(async () => { (host.querySelector('[data-periodo-seguinte]') as HTMLElement).click() })
        expect(host.querySelector('[data-periodo-do-calendario]')?.textContent).toBe('15/02/2027 a 23/04/2027')
        expect(host.querySelector('[data-obras-antes]')?.textContent).toBe('3 obra(s) com entrega antes do período')
        expect(comObra(host)).toHaveLength(0)
        await act(async () => { (host.querySelector('[data-periodo-hoje]') as HTMLElement).click() })
        expect(host.querySelector('[data-periodo-do-calendario]')?.textContent).toBe('17/12/2026 a 22/02/2027')
        await act(async () => { (host.querySelector('[data-periodo-anterior]') as HTMLElement).click() })
        expect(host.querySelector('[data-obras-depois]')?.textContent).toBe('2 obra(s) com entrega depois do período')
        // o resumo não muda com o período: conta todas as obras
        expect(host.querySelector('[data-resumo-do-pcp]')!.textContent).toContain('Compras vencidas: 3')
    })
    it('sem obra (e sem a estrutura): o calendário existe mesmo assim, com os dias e o aviso do servidor', async () => {
        resposta = { status: 200, corpo: { ...DADOS, obras: [], estrutura: { previsao: false, prazos: false, cotacao: false, pedidos: true }, avisos: ['A estrutura do PCP ainda não foi aplicada no banco'] } }
        const host = await montarCalendario()
        expect(linhas(host)).toHaveLength(68)
        expect(host.querySelector('[data-calendario-sem-obra]')?.textContent).toContain('Nenhuma venda efetivada com previsão de entrega ainda')
        expect(host.querySelector('[data-aviso-do-pcp]')?.textContent).toContain('A estrutura do PCP ainda não foi aplicada no banco')
    })
    it('a falha da rota aparece com a frase dela, sem tela quebrada', async () => {
        resposta = { status: 403, corpo: { error: 'Sem permissão para ver o PCP.' } }
        const host = await montarCalendario()
        expect(host.textContent).toContain('Sem permissão para ver o PCP.')
    })
})

// 24/12/2026 (dono do produto): "Com a data na primeira coluna. Aí vem o cliente. E aí vem as sequências de categorias [...] Se elas já estão
// na empresa ou não" — e as cores: "verde recebido, azul comprado, cinza não comprado, vermelho prazo vencido".
describe('o PCP (aba principal): linha = venda, ENTREGA | CLIENTE | categorias', () => {
    const celula = (host: HTMLElement, chave: string) => host.querySelector(`.ant-tabs-tabpane-active [data-celula-do-pcp="${chave}"]`) as HTMLElement
    it('é a aba aberta; as colunas são a entrega, o cliente e as categorias; as linhas pela entrega', async () => {
        const host = await montar()
        expect(Array.from(host.querySelectorAll('.ant-tabs-tab')).map((t) => t.textContent)).toEqual(['PCP', 'Calendário (dias)', 'Prazos por categoria'])
        const titulos = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')).map((th) => th.textContent)
        expect(titulos).toEqual(['Entrega', 'Cliente', 'Perfil', 'Vidro', 'Ferragens'])
        expect(linhas(host).map((l) => l.querySelector('[data-venda-no-pcp]')?.getAttribute('data-venda-no-pcp'))).toEqual(['v3', 'v1', 'v2'])
        expect(linhas(host)[0].querySelector('[data-entrega-da-venda]')?.textContent).toBe('18/01/2027')
    })
    it('as cores definidas: verde recebido, azul comprado, cinza não comprado, vermelho prazo vencido', async () => {
        const host = await montar()
        expect(celula(host, 'v3/VIDRO').getAttribute('data-estado')).toBe('RECEBIDO')
        expect(celula(host, 'v3/VIDRO').getAttribute('data-cor')).toBe('#16a34a')
        expect(celula(host, 'v3/VIDRO').textContent).toBe('Na empresa 20/12/2026')
        expect(celula(host, 'v1/PERFIL').getAttribute('data-estado')).toBe('COMPRADO')
        expect(celula(host, 'v1/PERFIL').getAttribute('data-cor')).toBe('#2563eb')
        expect(celula(host, 'v1/VIDRO').getAttribute('data-estado')).toBe('NAO_COMPRADO')
        expect(celula(host, 'v1/VIDRO').getAttribute('data-cor')).toBe('#9ca3af')
        // Zeca: perfil com o limite de compra em 22/12 (vencido) e não comprado
        expect(celula(host, 'v2/PERFIL').getAttribute('data-estado')).toBe('VENCIDO')
        expect(celula(host, 'v2/PERFIL').getAttribute('data-cor')).toBe('#dc2626')
    })
    it('a linha fica toda verde quando todas as categorias estão na empresa; as outras dizem quantas estão', async () => {
        const host = await montar()
        const [bia, ana] = linhas(host)
        expect(bia.getAttribute('data-linha-completa')).toBe('sim')
        expect(bia.querySelector('[data-progresso]')?.textContent).toBe('Tudo na empresa')
        expect(ana.getAttribute('data-linha-completa')).toBe('nao')
        expect(ana.querySelector('[data-progresso]')?.textContent).toBe('0 de 3 na empresa')
    })
    it('o PCP não tem ação: o estado vem dos Pedidos', async () => {
        const host = await montar()
        expect(host.querySelector('.ant-tabs-tabpane-active [data-acao]')).toBeNull()
        expect(host.querySelector('.ant-tabs-tabpane-active button')).toBeNull()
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
    // 24/12/2026: "A primeira coluna deve ser preparo [...] Depois vai vir o recebimento. E por último, a compra"
    it('as colunas na linha construtiva: Preparo, Recebimento, Compra — e os campos de cada linha na mesma ordem', async () => {
        const host = await abrirPrazos()
        const titulos = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')).map((th) => th.textContent)
        expect(titulos).toEqual(['Categoria (coluna do calendário)', 'Preparo (dias antes da entrega, opcional)', 'Recebimento (dias antes da entrega)', 'Compra (dias antes da entrega)', 'Cotação (dias antes do limite de compra)'])
        const vidro = Array.from(host.querySelectorAll('[data-campo^="VIDRO."]')).map((e) => e.getAttribute('data-campo'))
        expect(vidro.filter((v, i, a) => a.indexOf(v) === i)).toEqual(['VIDRO.diasPreparo', 'VIDRO.diasRecebimento', 'VIDRO.diasCompra', 'VIDRO.diasCotacao'])
        expect(entrada(host, 'VIDRO.diasCotacao').value).toBe('5')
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
        expect(JSON.parse(put.init!.body!)).toEqual({ prazos: [{ categoria: 'FERRAGENS', diasCompra: 20, diasRecebimento: null, diasPreparo: null, diasCotacao: null }] })
        expect(host.querySelector('[data-erro-dos-prazos]')?.textContent).toContain('FERRAGENS: recusado pelo servidor')
    })
    it('sem a estrutura, ou sem editar, os campos e o salvar ficam travados', async () => {
        resposta = { status: 200, corpo: { ...DADOS, estrutura: { previsao: true, prazos: false, cotacao: false, pedidos: true } } }
        let host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').disabled).toBe(true)
        // sem só a coluna da cotação: os outros campos editam, a cotação não
        resposta = { status: 200, corpo: { ...DADOS, estrutura: { previsao: true, prazos: true, cotacao: false, pedidos: true } } }
        host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').disabled).toBe(false)
        expect(entrada(host, 'VIDRO.diasCotacao').disabled).toBe(true)
        resposta = { status: 200, corpo: { ...DADOS, podeEditar: false } }
        host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').disabled).toBe(true)
        expect(host.textContent).toContain('Você pode ver os prazos, mas não editá-los')
    })
})
