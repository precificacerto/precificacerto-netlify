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
jest.mock('@/components/layout/layout.component', () => ({ Layout: ({ children, title }: { children: React.ReactNode; title?: string }) => <div data-titulo-da-pagina={title}>{children}</div> }))
jest.mock('@/hooks/use-permissions.hook', () => ({
    ...jest.requireActual('@/hooks/use-permissions.hook'),
    usePermissions: () => ({ canView: (m: string) => m === 'pcp' && PODE_VER, canEdit: () => PODE_VER }),
}))

import { montarPedidos } from '@/utils/pcp/pedidos-de-compra'
import { ALTURA_DA_LINHA, ALTURA_DO_DOMINGO, TEMA, linhasQueCabem } from '@/page-parts/compras/pedidos-de-compra.component'
import type { ObraDoPcp, PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'

/* eslint-disable @typescript-eslint/no-require-imports */
// 26/12/2026: a agenda se chama PCP e mora em /producao/pcp
const Pedidos = require('@/pages/producao/pcp').default as React.ComponentType
/* eslint-enable @typescript-eslint/no-require-imports */

const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'
const HOJE = '2026-12-24'
const VIDRO: PrazoDaCategoria = { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }
const PERFIL: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null, diasCotacao: null }
const obra = (vendaId: string, cliente: string, entrega: string, diasInstalacao: number | null = null): ObraDoPcp => ({ vendaId, codigoDaVenda: `VD-${cliente}`, cliente, entrega, diasInstalacao, itens: [], categoriasComMaterial: null, portasSemTipo: [], fimProducaoManual: null, adicional: null })
// Ana (obra seg 18/01, 3 dias úteis de instalação — 14, 15 e 18/01 —, produção qua 13/01): vidro em aberto — cotação 14/12, compra 19/12 (atrasada),
// recebimento 03/01; perfil comprado — recebimento 14/12 (atrasado)
// Bia (obra qua 10/02, sem dias de instalação: o padrão de 5 úteis, produção qua 03/02): vidro recebido; perfil em aberto — compra 15/12 (atrasada),
// recebimento 04/01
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
        expect(Array.from(host.querySelectorAll('[data-agenda] thead th')).map((th) => th.textContent)).toEqual(['Dia', 'Sem.', 'Finalização da obra', 'Instalação', 'Produção', 'Orçar / negociar', 'Comprar', 'Receber'])
        const trs = Array.from(host.querySelectorAll('[data-agenda] tbody tr'))
        expect(trs).toHaveLength(121)
        expect(trs[0].getAttribute('data-dia-da-agenda')).toBe(HOJE)
        expect(trs[0].getAttribute('data-hoje')).toBe('sim')
        expect(trs[120].getAttribute('data-dia-da-agenda')).toBe('2027-04-23')
        const caixa = host.querySelector('[data-agenda]') as HTMLElement
        expect(caixa.style.overflowX).toBe('hidden')
        expect((caixa.querySelector('table') as HTMLElement).style.width).toBe('100%')
        expect(trs[0].children[0].textContent).toBe('Hoje 24/12')
    })
    it('Ana (obra seg 18/01, 3 dias úteis): o nome na finalização da obra, em cada dia útil da instalação (14, 15 e 18/01; o fim de semana vazio) e na produção (13/01)', async () => {
        const host = await montar()
        const entrega = celulaDe(host, '2027-01-18', 'entrega')
        expect(entrega.querySelector(`[data-entrega-da-venda="${V1}"] strong`)?.textContent).toBe('Ana')
        expect(entrega.querySelector('[data-instalacao-da-obra]')?.textContent).toBe('Instalação: 3 d')
        expect(['2027-01-14', '2027-01-15', '2027-01-16', '2027-01-17', '2027-01-18'].map((d) => celulaDe(host, d, 'instalacao').textContent)).toEqual(['Ana · 1/3', 'Ana · 2/3', '', '', 'Ana · 3/3'])
        expect(celulaDe(host, '2027-01-13', 'producao').textContent).toBe('Ana · fim')
        // Bia, sem dias de instalação: o PADRÃO de 5 dias úteis, dito como padrão na finalização da obra; a instalação de 04 a 10/02; a produção em 03/02
        expect(celulaDe(host, '2027-02-10', 'entrega').querySelector('[data-sem-instalacao]')?.textContent).toBe('padrão 5 d')
        expect(celulaDe(host, '2027-02-10', 'entrega').querySelector(`[data-entrega-da-venda="${V2}"]`)?.getAttribute('title')).toContain('sem dias de instalação no orçamento: vale o padrão de 5 dias úteis')
        expect(Array.from(host.querySelectorAll(`[data-marco="INSTALACAO"][data-venda="${V2}"]`)).map((m) => m.closest('tr')?.getAttribute('data-dia-da-agenda'))).toEqual(['2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-10'])
        expect(celulaDe(host, '2027-02-03', 'producao').textContent).toBe('Bia · fim')
    })
    it('as tarefas no seu dia, sem o nome do cliente: "Orçar Vidro · p/ 10/02 · até 15/01"; as vencidas em HOJE, vermelhas, com "venceu"', async () => {
        const host = await montar()
        expect(textos(host, HOJE, 'COMPRAR')).toEqual([['Comprar Perfil · p/ 10/02 · venceu 15/12', '#dc2626'], ['Comprar Vidro · p/ 18/01 · venceu 19/12', '#dc2626']])
        expect(textos(host, HOJE, 'RECEBER')).toEqual([['Receber Perfil · p/ 18/01 · venceu 14/12', '#dc2626']])
        // o vidro da Bia já recebido: verde em todos os dias que ainda vêm; o perfil dela a receber, cinza
        expect(textos(host, '2027-01-04', 'ORCAR')).toEqual([['Orçar Vidro · p/ 10/02 · até 09/01', '#16a34a']])
        // não comprados com a compra já na época (ou vencida): o receber fica amarelo
        expect(textos(host, '2027-01-04', 'RECEBER')).toEqual([['Receber Perfil · p/ 10/02', '#eab308']])
        expect(textos(host, '2027-01-03', 'RECEBER')).toEqual([['Receber Vidro · p/ 18/01', '#eab308']])
        // o estilo inteiro do material vem da função única: no amarelo, o texto escuro; nos cheios, a borda transparente
        const amarelo = chips(host, '2027-01-03', 'RECEBER')[0]
        expect([amarelo.style.background, amarelo.style.color, amarelo.style.border]).toEqual(['rgb(234, 179, 8)', 'rgb(17, 24, 39)', '1px solid transparent'])
        expect(amarelo.getAttribute('data-estado')).toBe('EPOCA_DE_COMPRAR')
        // o nome do cliente não está em nenhum chip de tarefa (o literal vem dos dados, e a busca é no texto de cada chip)
        const nomes = DADOS.pedidos.map((p) => p.cliente as string)
        const todos = Array.from(host.querySelectorAll('[data-tarefa]')).map((c) => c.textContent ?? '')
        expect(todos.length).toBeGreaterThan(5)
        for (const t of todos) for (const n of nomes) expect(t.includes(n)).toBe(false)
    })
    // 25/12/2026: "as linhas têm que ter tudo a mesma altura, padrão; no máximo o domingo com uma dimensão menor [...] uma linha um pouco mais
    // escura, que faz a divisão de 7 dias"
    it('a ALTURA PADRÃO: toda linha de dia igual, vazia ou não, o sábado inclusive; o domingo menor, com a borda que divide as semanas', async () => {
        const host = await montar()
        const trs = Array.from(host.querySelectorAll('[data-agenda] tbody tr')) as HTMLElement[]
        const domingos = trs.filter((tr) => tr.getAttribute('data-domingo') === 'sim')
        expect(domingos.map((tr) => tr.getAttribute('data-dia-da-agenda')).slice(0, 2)).toEqual(['2026-12-27', '2027-01-03'])
        expect(new Set(trs.filter((tr) => !domingos.includes(tr)).map((tr) => tr.style.height))).toEqual(new Set([`${ALTURA_DA_LINHA}px`]))
        expect(new Set(domingos.map((tr) => tr.style.height))).toEqual(new Set([`${ALTURA_DO_DOMINGO}px`]))
        expect(ALTURA_DO_DOMINGO).toBeLessThan(ALTURA_DA_LINHA)
        // a célula não cresce: a caixa interna tem a altura da linha (menos o respiro) e corta o que passar
        for (const tr of [linhaDoDia(host, HOJE), linhaDoDia(host, '2026-12-26'), linhaDoDia(host, '2027-01-18')]) {
            for (const caixa of Array.from(tr.querySelectorAll('[data-celula-fixa]')) as HTMLElement[]) {
                expect(caixa.style.height).toBe(`${ALTURA_DA_LINHA - 4}px`)
                expect(caixa.style.overflow).toBe('hidden')
            }
        }
        const sabado = (linhaDoDia(host, '2026-12-26').children[2] as HTMLElement).style
        const domingo = (linhaDoDia(host, '2026-12-27').children[2] as HTMLElement).style
        expect([sabado.borderBottomWidth, sabado.borderBottomStyle]).toEqual(['1px', 'solid'])
        expect([domingo.borderBottomWidth, domingo.borderBottomStyle]).toEqual(['2px', 'solid'])
        expect([TEMA.borda, TEMA.divisaoDaSemana]).toEqual(['var(--color-neutral-100)', 'var(--color-neutral-400)'])
        expect(Array.from(linhaDoDia(host, '2026-12-26').children).slice(0, 2).map((td) => td.textContent)).toEqual(['26/12', 'sáb'])
    })
    it('o TEMA do sistema: nenhum fundo claro fixo — o fundo, a borda e o cabeçalho vêm das variáveis do tema; hoje é um realce translúcido', async () => {
        const host = await montar()
        // as cores do tema são variáveis do sistema (o jsdom não guarda var() no estilo; a régua é a constante que o componente usa)
        for (const chave of ['fundo', 'cabecalho', 'borda', 'divisaoDaSemana', 'texto', 'textoFraco'] as const) expect(TEMA[chave]).toMatch(/^var\(--[a-z0-9-]+\)$/)
        for (const chave of ['hoje', 'destaque'] as const) expect(TEMA[chave]).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/)
        // e nenhum fundo opaco no contêiner, no cabeçalho ou nas células: o que o jsdom guardou é só o realce translúcido de hoje
        const fundos = Array.from(host.querySelectorAll('[data-agenda], [data-agenda] th, [data-agenda] td')).map((e) => (e as HTMLElement).style.background).filter(Boolean)
        expect(fundos.length).toBeGreaterThan(0)
        for (const f of fundos) expect(f).toMatch(/^(var\(--(bg-card|bg-elevated)\)|rgba\(\d+, \d+, \d+, 0\.\d+\))$/)
        expect((linhaDoDia(host, HOJE).children[2] as HTMLElement).style.background).toBe('rgba(234, 88, 12, 0.16)')
        const th = host.querySelector('[data-agenda] th') as HTMLElement
        expect([th.style.position, th.style.top]).toEqual(['sticky', '0px'])
    })
    it('nomes numa linha só, com reticências e o texto inteiro no título; a obra completa tem o selo verde', async () => {
        const host = await montar()
        for (const e of Array.from(host.querySelectorAll('[data-tarefa], [data-marco], [data-entrega-da-venda]')) as HTMLElement[]) {
            expect([e.style.whiteSpace, e.style.textOverflow, e.style.overflow]).toEqual(['nowrap', 'ellipsis', 'hidden'])
            expect(e.getAttribute('title')).toBeTruthy()
        }
        const completo = { ...DADOS, pedidos: montarPedidos([obra(V1, 'Ana', '2027-01-18', 3)], ['VIDRO'], [VIDRO], [
            { vendaId: V1, categoria: 'VIDRO', status: 'RECEBIDO', compradoEm: '2026-12-01', recebidoEm: '2026-12-10' },
        ], HOJE) }
        const h2 = await montar(completo)
        const selo = h2.querySelector(`[data-entrega-da-venda="${V1}"] [data-situacao-do-pedido]`) as HTMLElement
        expect(selo.textContent).toBe('Completo')
        expect(selo.style.background).toBe('rgb(22, 163, 74)')
        // não apagada: sem opacidade e sem a cor fraca no nome
        const entrega = h2.querySelector(`[data-entrega-da-venda="${V1}"]`) as HTMLElement
        expect(entrega.style.opacity).toBe('')
        expect(entrega.querySelector('strong')?.textContent).toBe('Ana')
        expect((entrega.querySelector('strong') as HTMLElement).style.color).toBe('')
    })
    it('mais materiais do que cabem no dia: os que cabem e o "+N", que abre a lista inteira; a altura não cresce', async () => {
        const cats = ['PERFIL', 'VIDRO', 'FERRAGENS', 'VEDACAO', 'ACESSORIOS_VEDACAO']
        const prazos = cats.map((categoria): PrazoDaCategoria => ({ categoria, diasCompra: 25, diasRecebimento: null, diasPreparo: null, diasCotacao: null }))
        const muitos = { ...DADOS, pedidos: montarPedidos([obra(V1, 'Ana', '2027-02-10')], cats, prazos, [], HOJE) }
        const host = await montar(muitos)
        // a compra das cinco no mesmo dia (09/01: a obra de qua 10/02 finaliza a produção em 03/02): numa linha de altura normal cabem 2 — a 2ª leva o "+3"
        const caixa = celulaDe(host, '2027-01-09', 'COMPRAR')
        expect(chips(host, '2027-01-09', 'COMPRAR')).toHaveLength(2)
        const mais = caixa.querySelector('[data-mais]') as HTMLElement
        expect(mais.textContent).toBe('+3')
        expect(linhasQueCabem(ALTURA_DA_LINHA)).toBe(2)
        expect(linhasQueCabem(ALTURA_DO_DOMINGO)).toBe(1)
        expect((caixa.querySelector('[data-celula-fixa]') as HTMLElement).style.height).toBe(`${ALTURA_DA_LINHA - 4}px`)
        await act(async () => { mais.click() })
        const lista = document.querySelector('[data-lista-da-celula="2027-01-09/COMPRAR"]') as HTMLElement
        expect(Array.from(lista.querySelectorAll('[data-tarefa]')).map((c) => c.getAttribute('data-tarefa'))).toEqual(cats.map((c) => `${V1}/${c}/COMPRAR`))
        // na lista, o material também abre o painel
        await act(async () => { (lista.querySelector(`[data-tarefa="${V1}/VEDACAO/COMPRAR"]`) as HTMLElement).click() })
        expect(document.querySelector(`[data-painel-da-categoria="${V1}/VEDACAO"]`)).not.toBeNull()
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
        expect(folha.querySelector('style')?.textContent).toContain('@page { size: A4 landscape; margin: 8mm; background: #0a1628; }')
        expect(folha.querySelector('style')?.textContent).toContain('.pcp-folha .pcp-rolagem { overflow: visible !important; max-height: none !important; }')
        // no papel, o fundo claro e o texto escuro (a tela é escura) — a AGENDA continua clara (o PDF igual à tela, de 26/12/2026, é do quadro dos Pedidos)
        expect(folha.querySelector('style')?.textContent).toContain('@page { background: #fff; }')
        expect(folha.querySelector('style')?.textContent).toContain('.pcp-folha .ant-table-tbody > tr > td { background: #fff !important; color: #111827 !important; }')
        expect(folha.querySelector('style')?.textContent).toContain('.pcp-folha [data-entrega-da-venda] strong')
        // o "aguardando prazo" (transparente) mantém a borda visível na folha clara
        expect(folha.querySelector('style')?.textContent).toContain('.pcp-folha [data-estado="AGUARDANDO"] { color: #374151 !important; border-color: #374151 !important; }')
        // a legenda dos CINCO estados, na mesma ordem e com a mesma função de estilo do PCP
        const legenda = Array.from(host.querySelectorAll('[data-legenda] [data-legenda-do-estado]')) as HTMLElement[]
        expect(legenda.map((e) => [e.getAttribute('data-estado'), e.textContent, e.style.background])).toEqual([
            ['AGUARDANDO', 'aguardando prazo', 'transparent'], ['EPOCA_DE_COMPRAR', 'época de comprar', 'rgb(234, 179, 8)'], ['COMPRADO', 'comprado', 'rgb(37, 99, 235)'],
            ['RECEBIDO', 'na empresa', 'rgb(22, 163, 74)'], ['VENCIDO', 'prazo vencido', 'rgb(220, 38, 38)'],
        ])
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
        expect(painel.textContent).toContain('Cotação desde 14/12/2026 · Comprar até 19/12/2026 · Receber até 03/01/2027 · Fim da produção 13/01/2027 · Finalização da obra 18/01/2027')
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
    // 26/12/2026 (dono do produto): "aonde está pedidos, nós vamos trocar para pcp" — a agenda se chama PCP, e quem a abre é o módulo pcp
    it('a agenda se chama PCP; a legenda diz PCP', async () => {
        const host = await montar()
        expect(host.querySelector('[data-titulo-da-pagina]')?.getAttribute('data-titulo-da-pagina')).toBe('PCP')
        expect(host.querySelector('[data-legenda] strong')?.textContent).toBe('PCP — 24/12/2026')
    })
    it('sem o módulo pcp, a página não chama a rota', async () => {
        PODE_VER = false
        const host = await montar()
        expect(chamadas).toHaveLength(0)
        expect(host.textContent).toContain('Você não tem acesso a este módulo.')
    })
    it('o endereço antigo /compras/pedidos (a agenda de compras) redireciona para /producao/pcp, onde a agenda mora desde 26/12/2026', async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const cfg = require('../../../next.config.js') as { redirects: () => Promise<Array<{ source: string; destination: string; permanent: boolean }>> }
        expect(await cfg.redirects()).toContainEqual({ source: '/compras/pedidos', destination: '/producao/pcp', permanent: false })
    })
})
