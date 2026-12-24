/**
 * A TELA DOS PEDIDOS (dono do produto, 25/12/2026): a tabela dos dias — os dias de ENTREGA na vertical (um por linha, de hoje a no mínimo +120,
 * os vazios inclusive; uma linha por obra no dia dela) e os dias de AÇÃO na horizontal; as colunas fixas Dia, Dia da semana, Cliente/obra,
 * Instalação e Atrasado; as barras de cada categoria dentro da linha da obra, com as cores do PCP; a entrega na diagonal e a instalação depois
 * dela; clicar na barra abre as ações e os materiais; e a página que não abre sem o módulo `orders`.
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
const linhas = (host: HTMLElement) => Array.from(host.querySelectorAll('[data-tabela-dos-dias] tbody tr[data-linha-da-obra]'))
const todasAsLinhas = (host: HTMLElement) => Array.from(host.querySelectorAll('[data-tabela-dos-dias] tbody tr')) as HTMLElement[]
const cabecalhos = (host: HTMLElement) => Array.from(host.querySelectorAll('[data-tabela-dos-dias] thead th'))
const linhaDa = (host: HTMLElement, venda: string) => linhas(host).find((l) => l.querySelector(`[data-pedido-da-venda="${venda}"]`)) as HTMLElement
const barras = (l: Element, dia: string) => Array.from(l.querySelectorAll(`[data-dia="${dia}"] [data-barra]`)) as HTMLElement[]
async function abrirBarra(host: HTMLElement, venda: string, dia: string, chave: string) {
    const b = barras(linhaDa(host, venda), dia).find((x) => x.getAttribute('data-barra') === chave)!
    await act(async () => { b.click() })
    return document.querySelector(`[data-painel-da-categoria="${chave}"]`) as HTMLElement
}

// 25/12/2026: "o perfil, o componente, a ferragem não têm uma única linha. Isso não existe. Existe a tabela que funciona todos os dias"
describe('a tabela dos dias: uma linha por obra, as barras das categorias dentro dela', () => {
    it('as colunas fixas na ordem pedida (Dia, Sem., Cliente / obra, Instalação, Atrasado), depois Hoje (em destaque) e os dias seguintes', async () => {
        const host = await montar()
        expect(chamadas[0].url).toBe('/api/compras/pedidos')
        const ths = cabecalhos(host)
        // atrasadas: a compra do perfil da Bia (22/12) e o recebimento do perfil da Ana (19/12)
        expect(ths.slice(0, 5).map((th) => th.textContent)).toEqual(['Dia', 'Sem.', 'Cliente / obra', 'Instalação', 'Atrasado2'])
        expect(ths[5].querySelector('[data-cabecalho-do-dia]')?.getAttribute('data-cabecalho-do-dia')).toBe(HOJE)
        expect(ths[5].textContent).toBe('Hojequi1')
        expect(ths[5].getAttribute('style')).toContain('rgba(234, 88, 12, 0.25)')
        expect(ths[6].textContent).toBe('25/12sex')
        expect(ths).toHaveLength(5 + 91)
    })
    it('o EIXO VERTICAL: um dia por linha de hoje a +120, os dias sem entrega em linhas vazias; a obra na linha do dia da entrega, na ordem', async () => {
        const host = await montar()
        const todas = todasAsLinhas(host)
        // 121 dias (hoje a +120); as duas obras caem em dias diferentes, cada uma no lugar do seu dia
        expect(todas).toHaveLength(121)
        const dias = todas.map((tr) => tr.getAttribute('data-dia-vazio') ?? tr.getAttribute('data-linha-do-dia'))
        expect(dias[0]).toBe(HOJE)
        expect(dias[120]).toBe('2027-04-23')
        expect(dias.indexOf('2027-01-18')).toBe(25)
        expect(todas[25].getAttribute('data-linha-da-obra')).toBe(V1)
        expect(todas[48].getAttribute('data-linha-da-obra')).toBe(V2)
        expect(linhas(host).map((l) => l.querySelector('[data-pedido-da-venda]')?.getAttribute('data-pedido-da-venda'))).toEqual([V1, V2])
        expect(host.querySelector('[data-pedido]')).toBeNull()
        // a linha da obra: o dia e o dia da semana da entrega nas duas primeiras colunas
        const ana = linhaDa(host, V1)
        expect(Array.from(ana.children).slice(0, 2).map((td) => td.textContent)).toEqual(['18/01', 'seg'])
        expect(ana.querySelector('[data-progresso]')?.textContent).toBe('0 de 2 recebidas')
        // a linha vazia: o dia, o dia da semana e nada mais; o fim de semana em tom mais claro
        const sabado = host.querySelector('[data-dia-vazio="2026-12-26"]') as HTMLElement
        expect(Array.from(sabado.children).slice(0, 2).map((td) => td.textContent)).toEqual(['26/12', 'sáb'])
        expect(sabado.querySelector('[data-barra], [data-pedido-da-venda]')).toBeNull()
        expect((sabado.children[0] as HTMLElement).style.background).toBe('rgb(248, 250, 252)')
        expect((host.querySelector('[data-dia-vazio="2026-12-28"]')!.children[0] as HTMLElement).style.background).toBe('rgb(255, 255, 255)')
    })
    it('a DIAGONAL: a entrega cai na coluna do mesmo dia da linha (a obra e a linha vazia); a coluna de hoje desce a tabela inteira', async () => {
        const host = await montar()
        const ana = linhaDa(host, V1)
        expect(Array.from(ana.querySelectorAll('[data-marco-da-entrega]')).map((m) => m.closest('[data-dia]')?.getAttribute('data-dia'))).toEqual(['2027-01-18'])
        expect(host.querySelector('[data-dia-vazio="2026-12-30"] [data-diagonal]')?.getAttribute('data-diagonal')).toBe('2026-12-30')
        // na linha vazia, a célula da diagonal é a (k+1)ª célula de dia: 5 fixas + hoje + o trecho de 25/12 a 29/12 (colSpan 5) + a diagonal + o resto (84 = 91 dias − 7)
        const vazia = host.querySelector('[data-dia-vazio="2026-12-30"]') as HTMLElement
        const tds = Array.from(vazia.children) as HTMLTableCellElement[]
        expect(tds.slice(5).map((td) => td.colSpan)).toEqual([1, 5, 1, 84])
        expect(tds[7].querySelector('[data-diagonal]')).not.toBeNull()
        expect(todasAsLinhas(host).every((tr) => tr.querySelector('[data-coluna-hoje="sim"]'))).toBe(true)
    })
    it('a INSTALAÇÃO: os dias do orçamento na coluna (vazia sem o dado) e a barra roxa nos dias seguintes à entrega, na faixa dela; o filtro a tira', async () => {
        const host = await montar()
        const ana = linhaDa(host, V1)
        expect(ana.querySelector('[data-instalacao]')?.textContent).toBe('3 d')
        expect(linhaDa(host, V2).querySelector('[data-instalacao]')?.textContent).toBe('')
        const diasDaInstalacao = Array.from(ana.querySelectorAll(`[data-barra-da-instalacao="${V1}"]`)).map((b) => b.closest('[data-dia]')?.getAttribute('data-dia'))
        expect(diasDaInstalacao).toEqual(['2027-01-19', '2027-01-20', '2027-01-21'])
        // a entrega e a instalação na MESMA faixa (a primeira), em todos os dias: as barras das categorias não pulam de faixa no dia da entrega
        const faixa = (dia: string, i: number) => ana.querySelector(`[data-dia="${dia}"]`)!.children[i] as HTMLElement
        expect(faixa('2027-01-18', 0).hasAttribute('data-marco-da-entrega')).toBe(true)
        expect(faixa('2027-01-19', 0).hasAttribute('data-barra-da-instalacao')).toBe(true)
        expect(faixa(HOJE, 0).children).toHaveLength(0)
        expect(faixa(HOJE, 1).querySelector('[data-barra]')?.getAttribute('data-barra')).toBe(`${V1}/VIDRO`)
        expect(faixa('2027-01-08', 1).querySelector('[data-barra]')?.getAttribute('data-barra')).toBe(`${V1}/VIDRO`)
        expect(ana.querySelector('[data-barra-da-instalacao]')?.getAttribute('data-cor')).toBe('#ddd6fe')
        expect(linhaDa(host, V2).querySelector('[data-barra-da-instalacao]')).toBeNull()
        expect(host.querySelector('[data-legenda-da-instalacao]')).not.toBeNull()
        await act(async () => { (host.querySelector('[data-filtro-das-fases] input[value="INSTALACAO"]') as HTMLInputElement).click() })
        expect(linhaDa(host, V1).querySelector('[data-barra-da-instalacao]')).toBeNull()
        expect(linhaDa(host, V1).querySelector('[data-marco-da-entrega]')).not.toBeNull()
    })
    it('Ana: o vidro em negociação desde 19/12 até hoje (cinza), depois o recebimento previsto tracejado; o perfil vencido no Atrasado', async () => {
        const host = await montar()
        const ana = linhaDa(host, V1)
        const [hoje] = barras(ana, HOJE)
        expect(hoje.getAttribute('data-barra')).toBe(`${V1}/VIDRO`)
        expect(hoje.getAttribute('data-fase')).toBe('COMPRA')
        expect(hoje.getAttribute('data-cor')).toBe('#9ca3af')
        expect(hoje.querySelector('[data-rotulo-da-barra]')?.textContent).toBe('Vidro · desde 19/12')
        const [amanha] = barras(ana, '2026-12-25')
        expect(amanha.getAttribute('data-fase')).toBe('RECEBIMENTO_PREVISTO')
        expect(amanha.getAttribute('data-previsto')).toBe('sim')
        expect(barras(ana, '2027-01-08')).toHaveLength(1)
        expect(barras(ana, '2027-01-09')).toHaveLength(0)
        expect(ana.querySelector('[data-dia="2027-01-18"] [data-marco-da-entrega]')).not.toBeNull()
        const atrasada = ana.querySelector('[data-coluna-atrasado] [data-barra-atrasada]') as HTMLElement
        expect(atrasada.textContent).toBe('Perfil · receber até 19/12')
        expect(atrasada.getAttribute('style')).toContain('rgb(220, 38, 38)')
    })
    it('Bia: o vidro na empresa (verde) e o perfil previsto EMPILHADOS no mesmo dia, dentro da mesma linha; a entrega na sua coluna', async () => {
        const host = await montar()
        const bia = linhaDa(host, V2)
        const doDia = barras(bia, HOJE)
        expect(doDia.map((b) => [b.getAttribute('data-barra'), b.getAttribute('data-fase'), b.getAttribute('data-cor')])).toEqual([
            [`${V2}/VIDRO`, 'RECEBIDO', '#16a34a'],
            [`${V2}/PERFIL`, 'RECEBIMENTO_PREVISTO', '#9ca3af'],
        ])
        expect(doDia[0].querySelector('[data-rotulo-da-barra]')?.textContent).toBe('Vidro · desde 23/12')
        expect(barras(bia, '2027-01-12').map((b) => b.getAttribute('data-barra'))).toEqual([`${V2}/VIDRO`])
        expect(bia.querySelector('[data-dia="2027-02-10"] [data-marco-da-entrega]')).not.toBeNull()
    })
    it('uma entrega além de 90 dias estica o horizonte até ela: a entrega cai na última coluna', async () => {
        const longe = { ...DADOS, pedidos: montarPedidos([obra(V1, 'Ana', '2027-04-30')], ['VIDRO'], [VIDRO], [], HOJE) }
        const host = await montar(longe)
        const ths = cabecalhos(host)
        expect(ths[ths.length - 1].querySelector('[data-cabecalho-do-dia]')?.getAttribute('data-cabecalho-do-dia')).toBe('2027-04-30')
        expect(linhaDa(host, V1).querySelector('[data-dia="2027-04-30"] [data-marco-da-entrega]')).not.toBeNull()
    })
    it('o resumo de cada dia conta as ações do comprador, e o filtro tira as barras e as contagens da fase', async () => {
        const host = await montar()
        const acoes = (dia: string) => host.querySelector(`[data-cabecalho-do-dia="${dia}"] [data-acoes-do-dia]`)?.textContent ?? null
        expect(acoes(HOJE)).toBe('1')
        expect(acoes('2027-01-08')).toBe('1')
        expect(acoes('2027-01-11')).toBe('1')
        await act(async () => { (host.querySelector('[data-filtro-das-fases] input[value="COMPRA"]') as HTMLInputElement).click() })
        expect(acoes(HOJE)).toBeNull()
        expect(barras(linhaDa(host, V1), HOJE)).toHaveLength(0)
        expect(barras(linhaDa(host, V1), '2026-12-25')).toHaveLength(1)
    })
})

describe('clicar na barra abre a categoria: as datas e as ações', () => {
    it('não comprado → Comprado (com a data de hoje) grava e recarrega', async () => {
        const host = await montar()
        const painel = await abrirBarra(host, V1, HOJE, `${V1}/VIDRO`)
        expect(painel.textContent).toContain('Vidro · Ana')
        expect(painel.textContent).toContain('Cotação desde 19/12/2026 · Comprar até 24/12/2026 · Receber até 08/01/2027 · Entrega 18/01/2027')
        expect(Array.from(painel.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['COMPRAR'])
        await act(async () => { (painel.querySelector('[data-acao="COMPRAR"]') as HTMLElement).click() })
        const corpo = JSON.parse(chamadas.find((c) => c.init?.method === 'PUT')!.init!.body!)
        expect(corpo).toMatchObject({ vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR' })
        expect(corpo.data).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(chamadas.filter((c) => c.url === '/api/compras/pedidos' && !c.init)).toHaveLength(2)
    })
    it('recebido → Reabrir (sem data); a recusa do servidor aparece no painel; a barra atrasada também abre o painel', async () => {
        respostaDoPut = { status: 400, corpo: { error: 'O pedido já foi recebido: reabra para mudar a compra.' } }
        const host = await montar()
        const painel = await abrirBarra(host, V2, HOJE, `${V2}/VIDRO`)
        expect(Array.from(painel.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['REABRIR'])
        await act(async () => { (painel.querySelector('[data-acao="REABRIR"]') as HTMLElement).click() })
        expect(JSON.parse(chamadas.find((c) => c.init?.method === 'PUT')!.init!.body!)).toEqual({ vendaId: V2, categoria: 'VIDRO', acao: 'REABRIR' })
        expect(painel.querySelector('[data-erro-da-acao]')?.textContent).toContain('O pedido já foi recebido')
        await act(async () => { (linhaDa(host, V1).querySelector('[data-barra-atrasada]') as HTMLElement).click() })
        const doPerfil = document.querySelector(`[data-painel-da-categoria="${V1}/PERFIL"]`) as HTMLElement
        expect(Array.from(doPerfil.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['RECEBER', 'REABRIR'])
    })
    it('sem editar, ou sem a estrutura, o painel não tem ações (mas tem "Materiais"); o aviso do servidor aparece', async () => {
        let host = await montar({ ...DADOS, podeEditar: false })
        let painel = await abrirBarra(host, V1, HOJE, `${V1}/VIDRO`)
        expect(painel.querySelector('[data-acao]')).toBeNull()
        expect(painel.querySelector('[data-abrir-materiais]')).not.toBeNull()
        host = await montar({ ...DADOS, estrutura: { ...DADOS.estrutura, pedidos: false }, avisos: ['A tabela dos pedidos de compra ainda não foi aplicada'] })
        painel = await abrirBarra(host, V1, HOJE, `${V1}/VIDRO`)
        expect(painel.querySelector('[data-acao]')).toBeNull()
        expect(host.querySelector('[data-aviso-dos-pedidos]')?.textContent).toContain('ainda não foi aplicada')
    })
    it('"Materiais" (do painel) abre a lista da categoria daquela obra', async () => {
        const host = await montar()
        const painel = await abrirBarra(host, V1, HOJE, `${V1}/VIDRO`)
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
