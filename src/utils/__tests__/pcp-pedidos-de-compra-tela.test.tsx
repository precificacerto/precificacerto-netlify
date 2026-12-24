/**
 * A TELA DOS PEDIDOS (dono do produto, 24/12/2026): a linha do tempo do comprador — o nome do cliente fixo, a coluna Atrasado, um dia por coluna
 * de HOJE a +90, uma sublinha por categoria com as bandeiras (cotação, compra, recebimento, entrega) no seu dia, as cores definidas ("verde
 * recebido, azul comprado, cinza não comprado, vermelho prazo vencido"), as ações e os materiais; e a página que não abre sem o módulo `orders`.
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
    usePermissions: () => ({ canView: (m: string) => m === 'orders' && PODE_VER, canEdit: () => PODE_VER }),
}))

import { montarPedidos } from '@/utils/pcp/pedidos-de-compra'
import type { ObraDoPcp, PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'

/* eslint-disable @typescript-eslint/no-require-imports */
const Pedidos = require('@/pages/producao/pedidos').default as React.ComponentType
/* eslint-enable @typescript-eslint/no-require-imports */

const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'
const HOJE = '2026-12-24'
const VIDRO: PrazoDaCategoria = { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }
const PERFIL: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null, diasCotacao: null }
const obra = (vendaId: string, cliente: string, entrega: string): ObraDoPcp => ({ vendaId, codigoDaVenda: `VD-${cliente}`, cliente, entrega, itens: [] })
// Ana (entrega 18/01): vidro em aberto — cotação 19/12 (atrasada), compra HOJE, recebimento 08/01; perfil comprado — recebimento 19/12 (atrasado)
// Bia (entrega 10/02): vidro recebido (todas as bandeiras efetivadas); perfil em aberto — compra 22/12 (atrasada), recebimento 11/01
const DADOS = {
    hoje: HOJE,
    estrutura: { previsao: true, prazos: true, cotacao: true, pedidos: true },
    podeEditar: true,
    categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1, usada: true }, { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true }],
    pedidos: montarPedidos([obra(V1, 'Ana', '2027-01-18'), obra(V2, 'Bia', '2027-02-10')], ['VIDRO', 'PERFIL'], [VIDRO, PERFIL], [
        { vendaId: V1, categoria: 'PERFIL', status: 'COMPRADO', compradoEm: '2026-11-25', recebidoEm: null },
        { vendaId: V2, categoria: 'VIDRO', status: 'RECEBIDO', compradoEm: '2026-12-21', recebidoEm: '2026-12-23' },
    ], HOJE),
    avisos: [] as string[],
}

const chamadas: Array<{ url: string; init?: { method?: string; body?: string } }> = []
let respostaDoPut: { status: number; corpo: unknown } = { status: 200, corpo: { estado: {} } }
const montadas: Array<{ root: ReturnType<typeof createRoot>; host: HTMLElement }> = []
afterEach(() => { while (montadas.length) { const m = montadas.pop()!; act(() => m.root.unmount()); m.host.remove() } document.body.innerHTML = '' })
beforeEach(() => { PODE_VER = true; chamadas.length = 0; respostaDoPut = { status: 200, corpo: { estado: {} } } })

async function montar(dados: unknown = DADOS) {
    ;(global as unknown as { fetch: unknown }).fetch = async (url: string, init?: { method?: string; body?: string }) => {
        chamadas.push({ url, init })
        if (init?.method === 'PUT') return { ok: respostaDoPut.status < 400, status: respostaDoPut.status, json: async () => respostaDoPut.corpo }
        if (url.startsWith('/api/compras/pedidos/materiais')) {
            return { ok: true, status: 200, json: async () => ({ materiais: [{ referencia: 'SF92', codigo: 'SF92/WOLFF', descricao: 'Marco', unidade: 'm', quantidade: 12.5, custo_bruto: 1, custo_liquido: 1, origem: 'IA-24' }], itensSemCalculo: ['Instalação'], semCategoria: [] as string[] }) }
        }
        return { ok: true, status: 200, json: async () => dados }
    }
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montadas.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(<Pedidos />) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}
const linhas = (host: HTMLElement) => Array.from(host.querySelectorAll('.ant-table-tbody tr.ant-table-row'))
const sub = (host: HTMLElement, chave: string) => linhas(host).find((l) => l.querySelector(`[data-pedido="${chave}"]`)) as HTMLElement
const bandeira = (l: Element, tipo: string) => l.querySelector(`[data-bandeira="${tipo}"]`) as HTMLElement | null

// 25/12/2026: o funil cronológico que termina na entrega — "Do lado esquerdo [...] o nome do cliente e o time, que é a data da entrega"
describe('o funil: CLIENTE e ENTREGA fixos, Atrasado, e um dia por coluna de HOJE até a entrega', () => {
    it('as colunas: o nome, a entrega, Atrasado, Hoje (em destaque) e os dias seguintes, com o dia da semana', async () => {
        const host = await montar()
        expect(chamadas[0].url).toBe('/api/compras/pedidos')
        const ths = Array.from(host.querySelectorAll('.ant-table-thead th'))
        // atrasadas: a cotação do vidro da Ana, o recebimento do perfil da Ana e a compra do perfil da Bia
        expect(ths.slice(0, 3).map((th) => th.textContent)).toEqual(['Cliente / material', 'Entrega', 'Atrasado3 ações'])
        expect(ths[3].querySelector('[data-cabecalho-do-dia]')?.getAttribute('data-cabecalho-do-dia')).toBe(HOJE)
        expect(ths[3].textContent).toBe('Hojequi1')
        expect(ths[3].getAttribute('style')).toContain('rgba(234, 88, 12, 0.25)')
        expect(ths[4].textContent).toBe('25/12sex')
        // as duas entregas estão a menos de 90 dias: o horizonte é +90
        expect(ths).toHaveLength(3 + 91)
        expect(ths[ths.length - 1].textContent).toContain('24/03')
        expect(host.querySelector(`[data-coluna-hoje="sim"]`)).not.toBeNull()
    })
    it('uma entrega além de 90 dias estica o horizonte até ela: a entrega cai na última coluna', async () => {
        const longe = { ...DADOS, pedidos: montarPedidos([obra(V1, 'Ana', '2027-04-30')], ['VIDRO'], [VIDRO], [], HOJE) }
        const host = await montar(longe)
        const ths = Array.from(host.querySelectorAll('.ant-table-thead th'))
        expect(ths[ths.length - 1].querySelector('[data-cabecalho-do-dia]')?.getAttribute('data-cabecalho-do-dia')).toBe('2027-04-30')
        expect(bandeira(sub(host, `${V1}/VIDRO`), 'ENTREGA')!.closest('[data-dia]')?.getAttribute('data-dia')).toBe('2027-04-30')
    })
    it('os blocos na ordem da ENTREGA, uma sublinha por categoria; a entrega e o dia da semana na coluna fixa', async () => {
        const host = await montar()
        const ordem = linhas(host).map((l) => l.querySelector('[data-pedido-da-venda]')?.getAttribute('data-pedido-da-venda') ?? l.querySelector('[data-pedido]')?.getAttribute('data-pedido'))
        expect(ordem).toEqual([V1, `${V1}/VIDRO`, `${V1}/PERFIL`, V2, `${V2}/VIDRO`, `${V2}/PERFIL`])
        const ana = linhas(host)[0]
        expect(ana.querySelector('[data-entrega-da-venda]')?.textContent).toBe('18/01/2027seg')
        expect(ana.querySelector('[data-progresso]')?.textContent).toBe('0 de 2 recebidas · 1 compradas')
        expect(ana.querySelector('[data-atrasadas-da-venda]')?.textContent).toBe('2')
    })
    it('as bandeiras no seu dia (a escada): Ana vidro — cotação atrasada junto ao nome, compra HOJE, recebimento 08/01, entrega 18/01', async () => {
        const host = await montar()
        const l = sub(host, `${V1}/VIDRO`)
        const cot = bandeira(l, 'COTACAO')!
        expect(cot.closest('[data-coluna-atrasado]')).not.toBeNull()
        expect(cot.getAttribute('data-dia-da-bandeira')).toBe('2026-12-19')
        expect(cot.getAttribute('data-cor')).toBe('#dc2626')
        expect(bandeira(l, 'COMPRA')!.closest('[data-dia]')?.getAttribute('data-dia')).toBe(HOJE)
        expect(bandeira(l, 'COMPRA')!.style.outline).toContain('2px solid')
        expect(bandeira(l, 'RECEBIMENTO')!.closest('[data-dia]')?.getAttribute('data-dia')).toBe('2027-01-08')
        expect(bandeira(l, 'ENTREGA')!.closest('[data-dia]')?.getAttribute('data-dia')).toBe('2027-01-18')
        // não comprado: cinza
        expect(bandeira(l, 'RECEBIMENTO')!.getAttribute('data-cor')).toBe('#9ca3af')
    })
    it('as cores definidas: comprado azul (e o recebimento vencido vermelho, "ir atrás"); recebido verde em todas', async () => {
        const host = await montar()
        const anaPerfil = sub(host, `${V1}/PERFIL`)
        expect(bandeira(anaPerfil, 'RECEBIMENTO')!.closest('[data-coluna-atrasado]')).not.toBeNull()
        expect(bandeira(anaPerfil, 'RECEBIMENTO')!.getAttribute('data-cor')).toBe('#dc2626')
        expect(bandeira(anaPerfil, 'RECEBIMENTO')!.getAttribute('data-atrasada')).toBe('sim')
        expect(bandeira(anaPerfil, 'ENTREGA')!.getAttribute('data-cor')).toBe('#2563eb')
        // a compra efetivada no passado não aparece (não é atrasada, e não há coluna antes de hoje)
        expect(bandeira(anaPerfil, 'COMPRA')).toBeNull()
        const biaVidro = sub(host, `${V2}/VIDRO`)
        expect(Array.from(biaVidro.querySelectorAll('[data-bandeira]')).map((b) => [b.getAttribute('data-bandeira'), b.getAttribute('data-cor')])).toEqual([
            ['COTACAO', '#16a34a'], ['COMPRA', '#16a34a'], ['RECEBIMENTO', '#16a34a'], ['ENTREGA', '#16a34a'],
        ])
    })
    it('o filtro das bandeiras: tirar a cotação some com ela (inclusive do Atrasado); as outras ficam', async () => {
        const host = await montar()
        const cot = host.querySelector('[data-filtro-das-bandeiras] input[value="COTACAO"]') as HTMLInputElement
        await act(async () => { cot.click() })
        const l = sub(host, `${V1}/VIDRO`)
        expect(bandeira(l, 'COTACAO')).toBeNull()
        expect(bandeira(l, 'COMPRA')).not.toBeNull()
    })
    it('o resumo de cada dia conta as ações do comprador (sem a entrega), e respeita o filtro das bandeiras', async () => {
        const host = await montar()
        const acoes = (dia: string) => host.querySelector(`[data-cabecalho-do-dia="${dia}"] [data-acoes-do-dia]`)?.textContent ?? null
        // Ana: compra do vidro hoje; recebimento do vidro 08/01. Bia: perfil recebimento 11/01
        expect(acoes(HOJE)).toBe('1')
        expect(acoes('2027-01-08')).toBe('1')
        expect(acoes('2027-01-11')).toBe('1')
        expect(acoes('2027-01-18')).toBeNull()
        await act(async () => { (host.querySelector('[data-filtro-das-bandeiras] input[value="COMPRA"]') as HTMLInputElement).click() })
        expect(acoes(HOJE)).toBeNull()
    })
})

describe('as ações e os materiais (na sublinha)', () => {
    it('aberto → Comprado; comprado → Recebido e Reabrir; recebido → Reabrir; "Comprado" manda a data e recarrega', async () => {
        const host = await montar()
        const acoes = (chave: string) => Array.from(sub(host, chave).querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))
        expect(acoes(`${V1}/VIDRO`)).toEqual(['COMPRAR'])
        expect(acoes(`${V1}/PERFIL`)).toEqual(['RECEBER', 'REABRIR'])
        expect(acoes(`${V2}/VIDRO`)).toEqual(['REABRIR'])
        await act(async () => { (sub(host, `${V1}/VIDRO`).querySelector('[data-acao="COMPRAR"]') as HTMLElement).click() })
        await act(async () => { (document.querySelector('[data-confirmar-acao="COMPRAR"]') as HTMLElement).click() })
        const corpo = JSON.parse(chamadas.find((c) => c.init?.method === 'PUT')!.init!.body!)
        expect(corpo).toMatchObject({ vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR' })
        expect(corpo.data).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(chamadas.filter((c) => c.url === '/api/compras/pedidos' && !c.init)).toHaveLength(2)
    })
    it('a recusa do servidor aparece; Reabrir manda sem data', async () => {
        respostaDoPut = { status: 400, corpo: { error: 'O pedido já foi recebido: reabra para mudar a compra.' } }
        const host = await montar()
        await act(async () => { (sub(host, `${V2}/VIDRO`).querySelector('[data-acao="REABRIR"]') as HTMLElement).click() })
        expect(JSON.parse(chamadas.find((c) => c.init?.method === 'PUT')!.init!.body!)).toEqual({ vendaId: V2, categoria: 'VIDRO', acao: 'REABRIR' })
        expect(host.querySelector('[data-erro-geral]')?.textContent).toContain('O pedido já foi recebido')
    })
    it('sem editar, ou sem a estrutura, não há ações (mas "Materiais" continua); o aviso do servidor aparece', async () => {
        let host = await montar({ ...DADOS, podeEditar: false })
        expect(host.querySelector('[data-acao]')).toBeNull()
        expect(host.querySelector('[data-abrir-materiais]')).not.toBeNull()
        host = await montar({ ...DADOS, estrutura: { ...DADOS.estrutura, pedidos: false }, avisos: ['A tabela dos pedidos de compra ainda não foi aplicada'] })
        expect(host.querySelector('[data-acao]')).toBeNull()
        expect(host.querySelector('[data-aviso-dos-pedidos]')?.textContent).toContain('ainda não foi aplicada')
    })
    it('"Materiais" abre a lista da categoria daquela obra', async () => {
        const host = await montar()
        await act(async () => { (sub(host, `${V1}/VIDRO`).querySelector('[data-abrir-materiais]') as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(chamadas.some((c) => c.url === `/api/compras/pedidos/materiais?venda=${V1}&categoria=VIDRO`)).toBe(true)
        expect(document.querySelector('.ant-modal [data-material="SF92/WOLFF"]')?.textContent).toContain('12,5 m')
        expect(document.querySelector('.ant-modal [data-itens-sem-calculo]')?.textContent).toContain('Instalação')
        expect(document.querySelector('.ant-modal-title')?.textContent).toBe('Materiais — Vidro')
    })
    it('sem o módulo orders, a página não chama a rota', async () => {
        PODE_VER = false
        const host = await montar()
        expect(chamadas).toHaveLength(0)
        expect(host.textContent).toContain('Você não tem acesso a este módulo.')
    })
    it('o endereço antigo /compras/pedidos redireciona para /producao/pedidos', async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const cfg = require('../../../next.config.js') as { redirects: () => Promise<Array<{ source: string; destination: string; permanent: boolean }>> }
        expect(await cfg.redirects()).toContainEqual({ source: '/compras/pedidos', destination: '/producao/pedidos', permanent: false })
    })
})
