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
jest.mock('@/components/layout/layout.component', () => ({ Layout: ({ children, title }: { children: React.ReactNode; title?: string }) => <div data-titulo-da-pagina={title}>{children}</div> }))
jest.mock('@/hooks/use-permissions.hook', () => ({
    ...jest.requireActual('@/hooks/use-permissions.hook'),
    usePermissions: () => ({ canView: (m: string) => m === 'orders' && PODE_VER, canEdit: () => PODE_VER }),
}))

import { montarPedidos, type PedidoDeCompra } from '@/utils/pcp/pedidos-de-compra'

/* eslint-disable @typescript-eslint/no-require-imports */
// 26/12/2026: o quadro se chama Pedidos e mora em /producao/pedidos
const Pcp = require('@/pages/producao/pedidos').default as React.ComponentType
const { abreviarCategoria } = require('@/page-parts/pcp/pcp.component') as { abreviarCategoria: (r: string) => string }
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
        { vendaId: 'v2', codigoDaVenda: 'VD-2', cliente: 'Zeca', entrega: '2027-02-10', diasInstalacao: null as number | null, itens: [] },
        { vendaId: 'v1', codigoDaVenda: 'VD-1', cliente: 'Ana', entrega: '2027-02-10', diasInstalacao: null as number | null, itens: [{ descricao: '43-ALU — Ana', quantidade: 1, familia: 'ALUMINIO' }] },
        { vendaId: 'v3', codigoDaVenda: 'VD-3', cliente: 'Bia', entrega: '2027-01-18', diasInstalacao: null as number | null, itens: [] },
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

// 25/12/2026 (dono do produto): "Dentro do PCP, nós temos a seção aba, PCP e calendário. As duas têm que se unificar e elas têm que caber numa
// folha A4 em paisagem [...] a data, o dia da semana, o cliente e as colunas" — e as cores: "verde recebido, azul comprado, cinza não comprado,
// vermelho prazo vencido".
describe('o quadro dos Pedidos: categorias … | DATA | CLIENTE (na borda direita), que cabe na folha A4', () => {
    const celula = (host: HTMLElement, chave: string) => host.querySelector(`.ant-tabs-tabpane-active [data-celula-do-pcp="${chave}"]`) as HTMLElement
    it('chama a rota; o calendário não é mais aba (PCP e Prazos); as colunas na ordem pedida; as linhas pela entrega', async () => {
        const host = await montar()
        expect(chamadas[0].url).toBe('/api/producao/pcp')
        expect(Array.from(host.querySelectorAll('.ant-tabs-tab')).map((t) => t.textContent)).toEqual(['Quadro', 'Prazos por categoria'])
        const titulos = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')).map((th) => th.querySelector('.pcp-rotulo-cheio')?.textContent ?? th.textContent)
        // 26/12/2026 (dono do produto): "As colunas de data e cliente passarão para o final, a borda direita. O dia, coluna dia, pode ser removida."
        expect(titulos).toEqual(['Perfil', 'Vidro', 'Ferragens', 'Data', 'Cliente'])
        expect(host.querySelector('[data-dia-da-semana]')).toBeNull()
        // a Data e o Cliente ficam fixos à direita (a rolagem passa por baixo deles)
        const ths = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')) as HTMLElement[]
        expect(ths.slice(-2).map((th) => th.classList.contains('ant-table-cell-fix-right'))).toEqual([true, true])
        expect(ths.slice(0, 3).some((th) => th.classList.contains('ant-table-cell-fix-right'))).toBe(false)
        // as linhas continuam pela entrega; a data e o cliente são as duas últimas células da linha
        expect(linhas(host).map((l) => l.querySelector('[data-venda-no-pcp]')?.getAttribute('data-venda-no-pcp'))).toEqual(['v3', 'v1', 'v2'])
        const ultimas = Array.from(linhas(host)[0].children).slice(-2)
        expect(ultimas[0].querySelector('[data-entrega-da-venda]')?.textContent).toBe('18/01/2027')
        expect(ultimas[1].querySelector('[data-venda-no-pcp]')?.getAttribute('data-venda-no-pcp')).toBe('v3')
    })
    it('as cores definidas e o texto compacto da célula', async () => {
        const host = await montar()
        expect(celula(host, 'v3/VIDRO').getAttribute('data-estado')).toBe('RECEBIDO')
        expect(celula(host, 'v3/VIDRO').getAttribute('data-cor')).toBe('#16a34a')
        expect(celula(host, 'v3/VIDRO').textContent).toBe('✓ 20/12')
        expect(celula(host, 'v1/PERFIL').getAttribute('data-estado')).toBe('COMPRADO')
        expect(celula(host, 'v1/PERFIL').getAttribute('data-cor')).toBe('#2563eb')
        expect(celula(host, 'v1/PERFIL').textContent).toBe('comprado · rec. 10/01')
        expect(celula(host, 'v1/VIDRO').getAttribute('data-estado')).toBe('AGUARDANDO')
        expect(celula(host, 'v1/VIDRO').getAttribute('data-cor')).toBe('transparent')
        expect(celula(host, 'v1/VIDRO').style.background).toBe('transparent')
        // o estilo inteiro vem da função única: o texto e a borda (transparente nos cheios, para o tamanho não mudar)
        expect([celula(host, 'v3/VIDRO').style.color, celula(host, 'v3/VIDRO').style.border]).toEqual(['rgb(255, 255, 255)', '1px solid transparent'])
        // 26/12/2026: a legenda com os CINCO estados, cada um com o estilo da mesma função dos Pedidos
        const legenda = Array.from(host.querySelectorAll('[data-legenda-do-pcp] [data-legenda-do-estado]')) as HTMLElement[]
        expect(legenda.map((e) => [e.getAttribute('data-estado'), e.textContent])).toEqual([
            ['RECEBIDO', 'Na empresa'], ['COMPRADO', 'Comprado'], ['EPOCA_DE_COMPRAR', 'Época de comprar'], ['VENCIDO', 'Prazo vencido'], ['AGUARDANDO', 'Aguardando prazo'],
        ])
        expect(legenda.map((e) => e.style.background)).toEqual(['rgb(22, 163, 74)', 'rgb(37, 99, 235)', 'rgb(234, 179, 8)', 'rgb(220, 38, 38)', 'transparent'])
        expect(celula(host, 'v1/VIDRO').textContent).toBe('comprar até 15/01')
        expect(celula(host, 'v1/FERRAGENS').textContent).toBe('sem prazo')
        // Zeca: perfil com o limite de compra em 22/12 (vencido) e não comprado
        expect(celula(host, 'v2/PERFIL').getAttribute('data-estado')).toBe('VENCIDO')
        expect(celula(host, 'v2/PERFIL').getAttribute('data-cor')).toBe('#dc2626')
        expect(celula(host, 'v2/PERFIL').textContent).toBe('comprar até 21/12')
    })
    it('a linha fica toda verde quando todas as categorias estão na empresa; as outras dizem quantas estão', async () => {
        const host = await montar()
        const [bia, ana] = linhas(host)
        expect(bia.getAttribute('data-linha-completa')).toBe('sim')
        expect(bia.querySelector('[data-progresso]')?.textContent).toBe('Tudo na empresa')
        expect(ana.getAttribute('data-linha-completa')).toBe('nao')
        expect(ana.querySelector('[data-progresso]')?.textContent).toBe('0 de 3 na empresa')
    })
    it('a IMPRESSÃO: A4 paisagem, só a folha, sem scroll, fonte compacta, categoria abreviada; o botão Imprimir chama a impressão', async () => {
        const host = await montar()
        const regra = host.querySelector('.pcp-folha style')?.textContent ?? ''
        expect(regra).toContain('@media print')
        expect(regra).toContain('@page { size: A4 landscape; margin: 8mm; }')
        expect(regra).toContain('body * { visibility: hidden !important; }')
        expect(regra).toContain('.pcp-folha .ant-table-content, .pcp-folha .ant-table-body, .pcp-folha .pcp-rolagem { overflow: visible !important; max-height: none !important; }')
        expect(regra).toContain('font-size: 8px !important')
        expect(regra).toContain('.pcp-folha .pcp-rotulo-curto { display: inline !important; }')
        // a linha de medida do antd (a rolagem com colunas fixas) repete os títulos, oculta; na impressão ela sai
        expect(regra).toContain('.pcp-folha .ant-table-measure-row { display: none !important; }')
        const curtos = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead .pcp-rotulo-curto')).map((e) => e.textContent)
        expect(curtos).toEqual(['Perfil', 'Vidro', 'Ferr.'])
        const imprimir = jest.fn()
        ;(window as unknown as { print: () => void }).print = imprimir
        await act(async () => { (host.querySelector('[data-imprimir-pcp]') as HTMLElement).click() })
        expect(imprimir).toHaveBeenCalledTimes(1)
        expect(host.querySelector('[data-imprimir-pcp]')?.classList.contains('pcp-nao-imprime')).toBe(true)
    })
    it('o PCP não tem ação de pedido: o estado vem dos Pedidos', async () => {
        const host = await montar()
        expect(host.querySelector('.ant-tabs-tabpane-active [data-acao]')).toBeNull()
        expect(Array.from(host.querySelectorAll('.ant-tabs-tabpane-active button')).map((b) => b.textContent)).toEqual(['Imprimir'])
    })
    it('sem obra e sem a estrutura: a folha existe, vazia, com o aviso do servidor; a falha da rota aparece com a frase dela', async () => {
        resposta = { status: 200, corpo: { ...DADOS, obras: [], pedidos: [], estrutura: { previsao: false, prazos: false, cotacao: false, pedidos: true }, avisos: ['A estrutura do PCP ainda não foi aplicada no banco'] } }
        let host = await montar()
        expect(host.querySelector('[data-folha-do-pcp]')).not.toBeNull()
        expect(host.textContent).toContain('Nenhuma venda efetivada com previsão de entrega ainda.')
        expect(host.querySelector('[data-aviso-do-pcp]')?.textContent).toContain('A estrutura do PCP ainda não foi aplicada no banco')
        resposta = { status: 403, corpo: { error: 'Sem permissão para ver o PCP.' } }
        host = await montar()
        expect(host.textContent).toContain('Sem permissão para ver o PCP.')
    })
    it('abreviarCategoria: até 6 letras fica; senão as 4 primeiras da primeira palavra', () => {
        expect(['Perfil', 'Vidro', 'Persianas', 'Reforço metálico', 'Acessórios', 'Acabamentos', 'Vedação', 'Porta', 'Marco', 'Adicional', 'Ferragens'].map(abreviarCategoria))
            .toEqual(['Perfil', 'Vidro', 'Pers.', 'Refo.', 'Aces.', 'Acab.', 'Veda.', 'Porta', 'Marco', 'Adic.', 'Ferr.'])
    })
})

describe('a página sem o módulo', () => {
    // 26/12/2026 (dono do produto): "aonde está hoje PCP, nós vamos trocar para pedidos" — o quadro se chama Pedidos, com o módulo orders
    it('o quadro se chama Pedidos; a primeira aba é o Quadro, e a legenda diz Pedidos', async () => {
        const host = await montar()
        expect(host.querySelector('[data-titulo-da-pagina]')?.getAttribute('data-titulo-da-pagina')).toBe('Pedidos')
        expect(host.querySelector('[data-legenda-do-pcp] strong')?.textContent).toMatch(/^Pedidos — /)
    })
    it('sem ver os pedidos (módulo orders), a página não chama a rota e diz que não há acesso', async () => {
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
        expect(titulos).toEqual(['Categoria (coluna do calendário)', 'Preparo (dias antes do fim da produção, opcional)', 'Recebimento (dias antes do fim da produção)', 'Compra (dias antes do fim da produção)', 'Cotação (dias antes do limite de compra)'])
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
