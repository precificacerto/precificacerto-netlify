/**
 * A TELA DOS PEDIDOS (dono do produto, 25/12/2026): a AGENDA DO COMPRADOR — um dia por linha; DIA | SEM. | ENTREGA | INSTALAÇÃO | PRODUÇÃO |
 * ORÇAR | COMPRAR | RECEBER; o nome do cliente só nos marcos da obra (a entrega, cada dia da instalação, o fim da produção); os materiais no dia
 * de cada tarefa, nas cores do PCP, com o vencido em hoje; clicar no material abre as ações e os materiais; e a página que não abre sem `orders`.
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
const obra = (vendaId: string, cliente: string, entrega: string, diasInstalacao: number | null = null): ObraDoPcp => ({ vendaId, codigoDaVenda: `VD-${cliente}`, cliente, entrega, diasInstalacao, itens: [] })
// Ana (entrega 18/01): vidro em aberto — cotação 19/12 (atrasada), compra HOJE, recebimento 08/01; perfil comprado — recebimento 19/12 (atrasado)
// Bia (entrega 10/02): vidro recebido (todas as bandeiras efetivadas); perfil em aberto — compra 22/12 (atrasada), recebimento 11/01
const DADOS = {
    hoje: HOJE,
    estrutura: { previsao: true, prazos: true, cotacao: true, pedidos: true },
    podeEditar: true,
    categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1, usada: true }, { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true }],
    pedidos: montarPedidos([obra(V1, 'Ana', '2027-01-18', 3), obra(V2, 'Bia', '2027-02-10')], ['VIDRO', 'PERFIL'], [VIDRO, PERFIL], [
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
const linhaDoDia = (host: HTMLElement, dia: string) => host.querySelector(`[data-agenda] tbody tr[data-dia-da-agenda="${dia}"]`) as HTMLElement
const celulaDe = (host: HTMLElement, dia: string, coluna: string) => linhaDoDia(host, dia).querySelector(`[data-celula="${coluna}"]`) as HTMLElement
const chips = (host: HTMLElement, dia: string, coluna: string) => Array.from(celulaDe(host, dia, coluna).querySelectorAll('[data-tarefa]')) as HTMLElement[]
const textos = (host: HTMLElement, dia: string, coluna: string) => chips(host, dia, coluna).map((c) => [c.textContent, c.getAttribute('data-cor')])
async function abrirChip(host: HTMLElement, chave: string) {
    const c = host.querySelector(`[data-tarefa="${chave}"]`) as HTMLElement
    await act(async () => { c.click() })
    return document.querySelector(`[data-painel-da-categoria="${chave.split('/').slice(0, 2).join('/')}"]`) as HTMLElement
}

// 25/12/2026: "Todas as categorias do cliente na mesma linha não pode [...] o nome do Joãozinho só aparece em 15/04, que é a data da entrega"
describe('a agenda do comprador: um dia por linha; o cliente só na entrega, na instalação e na produção', () => {
    it('as colunas na ordem pedida, uma linha por dia de hoje a +120, sem rolar para o lado', async () => {
        const host = await montar()
        expect(chamadas[0].url).toBe('/api/compras/pedidos')
        expect(Array.from(host.querySelectorAll('[data-agenda] thead th')).map((th) => th.textContent)).toEqual(['Dia', 'Sem.', 'Entrega', 'Instalação', 'Produção', 'Orçar / negociar', 'Comprar', 'Receber'])
        const trs = Array.from(host.querySelectorAll('[data-agenda] tbody tr'))
        expect(trs).toHaveLength(121)
        expect(trs[0].getAttribute('data-dia-da-agenda')).toBe(HOJE)
        expect(trs[0].getAttribute('data-hoje')).toBe('sim')
        expect(trs[120].getAttribute('data-dia-da-agenda')).toBe('2027-04-23')
        const caixa = host.querySelector('[data-agenda]') as HTMLElement
        expect(caixa.style.overflowX).toBe('hidden')
        expect((caixa.querySelector('table') as HTMLElement).style.width).toBe('100%')
        expect(trs[0].children[0].textContent).toBe('Hoje24/12')
    })
    it('Ana (entrega 18/01, 3 dias de instalação): o nome na entrega, em cada dia da instalação (15 a 17/01) e no fim da produção (14/01)', async () => {
        const host = await montar()
        const entrega = celulaDe(host, '2027-01-18', 'entrega')
        expect(entrega.querySelector(`[data-entrega-da-venda="${V1}"] strong`)?.textContent).toBe('Ana')
        expect(entrega.querySelector('[data-instalacao-da-obra]')?.textContent).toBe('Instalação: 3 d')
        expect(['2027-01-15', '2027-01-16', '2027-01-17'].map((d) => celulaDe(host, d, 'instalacao').textContent)).toEqual(['Ana · 1/3', 'Ana · 2/3', 'Ana · 3/3'])
        expect(celulaDe(host, '2027-01-14', 'producao').textContent).toBe('Ana · fim da produção')
        expect(celulaDe(host, '2027-01-18', 'instalacao').textContent).toBe('')
        // Bia, sem dias de instalação: o aviso na entrega, nenhuma instalação, e a produção na véspera
        expect(celulaDe(host, '2027-02-10', 'entrega').querySelector('[data-sem-instalacao]')?.textContent).toBe('sem dias de instalação: a produção fecha na véspera da entrega')
        expect(host.querySelectorAll(`[data-marco="INSTALACAO"][data-venda="${V2}"]`)).toHaveLength(0)
        expect(celulaDe(host, '2027-02-09', 'producao').textContent).toBe('Bia · fim da produção')
    })
    it('as tarefas no seu dia, sem o nome do cliente: "Orçar Vidro · p/ 10/02 · até 15/01"; as vencidas em HOJE, vermelhas, com "venceu"', async () => {
        const host = await montar()
        expect(textos(host, HOJE, 'COMPRAR')).toEqual([['Comprar Vidro · p/ 18/01 · venceu 20/12', '#dc2626'], ['Comprar Perfil · p/ 10/02 · venceu 21/12', '#dc2626']])
        expect(textos(host, HOJE, 'RECEBER')).toEqual([['Receber Perfil · p/ 18/01 · venceu 15/12', '#dc2626']])
        // o vidro da Bia já recebido: verde em todos os dias que ainda vêm; o perfil dela a receber, cinza
        expect(textos(host, '2027-01-10', 'ORCAR')).toEqual([['Orçar Vidro · p/ 10/02 · até 15/01', '#16a34a']])
        expect(textos(host, '2027-01-10', 'RECEBER')).toEqual([['Receber Perfil · p/ 10/02', '#9ca3af']])
        expect(textos(host, '2027-01-04', 'RECEBER')).toEqual([['Receber Vidro · p/ 18/01', '#9ca3af']])
        // o nome do cliente não está em nenhum chip de tarefa (o literal vem dos dados, e a busca é no texto de cada chip)
        const nomes = DADOS.pedidos.map((p) => p.cliente as string)
        const todos = Array.from(host.querySelectorAll('[data-tarefa]')).map((c) => c.textContent ?? '')
        expect(todos.length).toBeGreaterThan(5)
        for (const t of todos) for (const n of nomes) expect(t.includes(n)).toBe(false)
    })
    it('os dias vazios são compactos; o fim de semana em tom mais claro; hoje destacado', async () => {
        const host = await montar()
        const sabado = linhaDoDia(host, '2026-12-26')
        expect(sabado.getAttribute('data-vazio')).toBe('sim')
        expect(Array.from(sabado.children).slice(0, 2).map((td) => td.textContent)).toEqual(['26/12', 'sáb'])
        expect((sabado.children[0] as HTMLElement).style.background).toBe('rgb(248, 250, 252)')
        expect((sabado.children[0] as HTMLElement).style.lineHeight).toBe('12px')
        expect((linhaDoDia(host, '2026-12-28').children[0] as HTMLElement).style.background).toBe('rgb(255, 255, 255)')
        expect((linhaDoDia(host, HOJE).children[0] as HTMLElement).style.background).toBe('rgb(255, 247, 237)')
        expect(linhaDoDia(host, '2027-01-18').getAttribute('data-vazio')).toBeNull()
    })
    it('passar o mouse num material destaca a entrega da obra dele', async () => {
        const host = await montar()
        const chip = host.querySelector(`[data-tarefa="${V1}/VIDRO/COMPRAR"]`) as HTMLElement
        const ana = () => host.querySelector(`[data-entrega-da-venda="${V1}"]`) as HTMLElement
        expect(ana().getAttribute('data-destacada')).toBeNull()
        await act(async () => { chip.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
        expect(ana().getAttribute('data-destacada')).toBe('sim')
        expect((host.querySelector(`[data-entrega-da-venda="${V2}"]`) as HTMLElement).getAttribute('data-destacada')).toBeNull()
        await act(async () => { chip.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })) })
        expect(ana().getAttribute('data-destacada')).toBeNull()
    })
    it('duas obras no mesmo dia de entrega: o material leva o código da obra', async () => {
        const mesmoDia = { ...DADOS, pedidos: montarPedidos([obra(V1, 'Ana', '2027-02-10', 3), obra(V2, 'Bia', '2027-02-10')], ['VIDRO'], [VIDRO], [], HOJE) }
        const host = await montar(mesmoDia)
        const t = Array.from(host.querySelectorAll('[data-tarefa$="/COMPRAR"]')).map((c) => c.textContent)
        expect(t).toEqual(expect.arrayContaining(['Comprar Vidro · p/ 10/02 · VD-Ana', 'Comprar Vidro · p/ 10/02 · VD-Bia']))
    })
    it('imprime em A4 com a regra do PCP: a folha inteira, sem a rolagem; o botão chama a impressão', async () => {
        const host = await montar()
        const folha = host.querySelector('.pcp-folha') as HTMLElement
        expect(folha.querySelector('[data-agenda]')?.classList.contains('pcp-rolagem')).toBe(true)
        expect(folha.querySelector('style')?.textContent).toContain('@page { size: A4 landscape; margin: 8mm; }')
        expect(folha.querySelector('style')?.textContent).toContain('.pcp-folha .pcp-rolagem { overflow: visible !important; max-height: none !important; }')
        const print = jest.fn()
        ;(window as unknown as { print: () => void }).print = print
        await act(async () => { (host.querySelector('[data-imprimir-pedidos]') as HTMLElement).click() })
        expect(print).toHaveBeenCalledTimes(1)
    })
})

describe('clicar no material abre a categoria: a obra, as datas e as ações', () => {
    it('não comprado → Comprado (com a data de hoje) grava e recarrega', async () => {
        const host = await montar()
        const painel = await abrirChip(host, `${V1}/VIDRO/COMPRAR`)
        expect(painel.textContent).toContain('Vidro · Ana')
        expect(painel.textContent).toContain('Cotação desde 15/12/2026 · Comprar até 20/12/2026 · Receber até 04/01/2027 · Fim da produção 14/01/2027 · Entrega 18/01/2027')
        expect(Array.from(painel.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['COMPRAR'])
        await act(async () => { (painel.querySelector('[data-acao="COMPRAR"]') as HTMLElement).click() })
        const corpo = JSON.parse(chamadas.find((c) => c.init?.method === 'PUT')!.init!.body!)
        expect(corpo).toMatchObject({ vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR' })
        expect(corpo.data).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(chamadas.filter((c) => c.url === '/api/compras/pedidos' && !c.init)).toHaveLength(2)
    })
    it('recebido → Reabrir (sem data); a recusa do servidor aparece no painel; o receber vencido abre o painel com Recebido e Reabrir', async () => {
        respostaDoPut = { status: 400, corpo: { error: 'O pedido já foi recebido: reabra para mudar a compra.' } }
        const host = await montar()
        const painel = await abrirChip(host, `${V2}/VIDRO/ORCAR`)
        expect(Array.from(painel.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['REABRIR'])
        await act(async () => { (painel.querySelector('[data-acao="REABRIR"]') as HTMLElement).click() })
        expect(JSON.parse(chamadas.find((c) => c.init?.method === 'PUT')!.init!.body!)).toEqual({ vendaId: V2, categoria: 'VIDRO', acao: 'REABRIR' })
        expect(painel.querySelector('[data-erro-da-acao]')?.textContent).toContain('O pedido já foi recebido')
        await act(async () => { (host.querySelector(`[data-tarefa="${V1}/PERFIL/RECEBER"]`) as HTMLElement).click() })
        const doPerfil = document.querySelector(`[data-painel-da-categoria="${V1}/PERFIL"]`) as HTMLElement
        expect(Array.from(doPerfil.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['RECEBER', 'REABRIR'])
    })
    it('sem editar, ou sem a estrutura, o painel não tem ações (mas tem "Materiais"); o aviso do servidor aparece', async () => {
        let host = await montar({ ...DADOS, podeEditar: false })
        let painel = await abrirChip(host, `${V1}/VIDRO/COMPRAR`)
        expect(painel.querySelector('[data-acao]')).toBeNull()
        expect(painel.querySelector('[data-abrir-materiais]')).not.toBeNull()
        host = await montar({ ...DADOS, estrutura: { ...DADOS.estrutura, pedidos: false }, avisos: ['A tabela dos pedidos de compra ainda não foi aplicada'] })
        painel = await abrirChip(host, `${V1}/VIDRO/COMPRAR`)
        expect(painel.querySelector('[data-acao]')).toBeNull()
        expect(host.querySelector('[data-aviso-dos-pedidos]')?.textContent).toContain('ainda não foi aplicada')
    })
    it('"Materiais" (do painel) abre a lista da categoria daquela obra', async () => {
        const host = await montar()
        const painel = await abrirChip(host, `${V1}/VIDRO/COMPRAR`)
        await act(async () => { (painel.querySelector('[data-abrir-materiais]') as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(chamadas.some((c) => c.url === `/api/compras/pedidos/materiais?venda=${V1}&categoria=VIDRO`)).toBe(true)
        expect(document.querySelector('.ant-modal [data-material="SF92/WOLFF"]')?.textContent).toContain('12,5 m')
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
