/**
 * A TELA DA EMISSÃO POR CLIENTE E FAMÍLIA (dono do produto, 30/12/2026): a lista de clientes com busca, o painel do cliente com os pedidos e as
 * famílias, a seleção (a família inteira ou item a item, com a quantidade padrão = o saldo), o "Enviar para a nota" (o POST leva os itens
 * escolhidos), o "Abrir nota", o "calculado agora, não gravado", a "Nova NF-e manual" e o tema do sistema (nenhuma cor fixa). Dados fictícios.
 */
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { EmissaoPorCliente, ListaDeClientes, PainelDoClienteNaTela } from '@/page-parts/fiscal/emissao-por-cliente.component'
import type { ClienteAFaturar, ItemNoPainel, PainelDoCliente } from '@/lib/nfe/nfe-servidor'
import { TelaDeEmissao, type RascunhoAbertoNaTela } from '@/page-parts/fiscal/notas-de-saida.component'
import { montarRascunho } from '@/utils/nfe/rascunho-da-nfe'
import { dados, ESCOLHAS_COMPLETAS } from './fixtures/nfe-rascunho-ficticio'

Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: /min-width/.test(query), media: query, onchange: null as ((e: unknown) => void) | null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})

async function montar(no: React.ReactElement) {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot puro (sem Testing Library): o act é o que aplica a renderização
    await act(async () => { root.render(no) })
    return { host, texto: () => (host.textContent || '').replace(/\u00a0/g, ' '), desmontar: () => { act(() => { root.unmount() }); host.remove() } }
}
/** A caixa da família (o antd põe o data-* no input do Checkbox). */
const caixaDa = (h: HTMLElement, f: string) => (h.querySelector(`input[data-marcar-familia="${f}"]`) ?? h.querySelector(`[data-marcar-familia="${f}"] input`)) as HTMLInputElement
const esperar = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

const CLIENTES: ClienteAFaturar[] = [
    { clienteId: 'c-sergio', nome: 'Sérgio Ficticio', pedidos: 2, vendido: 16500, emNotas: 0, aFaturar: 16500 },
    { clienteId: 'c-marta', nome: 'Marta Ficticia', pedidos: 1, vendido: 500, emNotas: 500, aFaturar: 0 },
]
const item = (chave: string, descricao: string, quantidade: number, unit: number, emNotas = 0, origem: ItemNoPainel['origem'] = 'PRECIFICACAO'): ItemNoPainel => ({
    chave, saleItemId: chave.split('-i')[0], familia: { codigo: 'IA-7', descricao: 'Esquadrias de alumínio', ordem: 1 }, itemOrdem: 1, codigo: chave.toUpperCase(), descricao, quantidade, unidade: 'UN',
    valorUnitarioAntes: unit * 1.06, fator: 0.94, valorUnitario: unit, valorTotal: unit * quantidade, desconto: null, frete: null, outras: null,
    tributosPorDentro: [{ type: 'ICMS', base: unit * quantidade, rate_pct: 0.17, amount: Math.round(unit * quantidade * 17) / 100 }], tributosPorFora: [{ type: 'IBS', base: unit * quantidade, rate_pct: 0.001, amount: 1 }],
    valorPorFora: 1, valorTotalComPorFora: unit * quantidade + 1, origem, servico: false, nItemPed: 1, avisos: [], emNotas, saldo: quantidade - emNotas, naNotaAberta: 0,
})
const PAINEL: PainelDoCliente = {
    cliente: { id: 'c-sergio', nome: 'Sérgio Ficticio', documento: null },
    notaAberta: { id: 'n1', itens: 2, valorTotal: 1234.56, pendencias: 1 },
    pedidos: [
        { saleId: 'v1', codigo: 'VD-SERG01', data: '2026-12-28', valor: 13500, gravado: true, avisos: [], familias: [
            { ordem: 1, codigo: 'IA-7', descricao: 'Esquadrias de alumínio', valor: 9391.24, itens: [item('si-a7-i1', 'Item 1 — JANELA DE CORRER', 2, 1500), item('si-a7-i2', 'Item 2 — PORTA DE GIRO', 1, 3000, 1)] },
            { ordem: 2, codigo: 'IA-8', descricao: 'Esquadrias de PVC', valor: 4108.76, itens: [item('si-p8-i1', 'Item 1 — JANELA PVC', 4, 700)] },
        ] },
        { saleId: 'v2', codigo: 'VD-SERG02', data: '2026-12-29', valor: 3000, gravado: false, avisos: ['calculado agora, não gravado: …'], familias: [
            { ordem: 1, codigo: 'IA-9', descricao: 'Portas internas', valor: 3000, itens: [item('si-p9-i1', 'Item 1 — PORTA INTERNA', 2, 1500)] },
        ] },
    ],
}

describe('a lista de clientes', () => {
    it('mostra os clientes, o vendido, o que falta faturar e a busca filtra pelo nome; o clique abre o cliente', async () => {
        const abertos: string[] = []
        const t = await montar(<ListaDeClientes clientes={CLIENTES} vendasSemCliente={3} carregando={false} aoAbrir={(id) => abertos.push(id)} />)
        expect(t.texto()).toContain('Sérgio Ficticio')
        expect(t.texto()).toContain('R$ 16.500,00')
        expect(t.texto()).toContain('faturado')
        expect(t.texto()).toContain('3 venda(s) efetivada(s) sem cliente')
        const busca = t.host.querySelector('[data-busca-cliente] input, input[data-busca-cliente]') as HTMLInputElement
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        await act(async () => { setter.call(busca, 'marta'); busca.dispatchEvent(new Event('input', { bubbles: true })) })
        expect(t.texto()).not.toContain('Sérgio Ficticio')
        await act(async () => { (t.host.querySelector('[data-cliente="c-marta"]') as HTMLElement).click() })
        expect(abertos).toEqual(['c-marta'])
        t.desmontar()
    })
})

describe('o painel do cliente', () => {
    it('os pedidos com as famílias; a caixa da família seleciona os itens dela com saldo, com a quantidade = o saldo', async () => {
        let sel: Record<string, { saleId: string; chave: string; quantidade: number | null }> = {}
        const Casca = () => {
            const [s, setS] = React.useState(sel)
            sel = s
            return <PainelDoClienteNaTela painel={PAINEL} podeEditar foco={null} selecionados={s} aoMudar={setS} aoTirarFoco={() => {}} />
        }
        const t = await montar(<Casca />)
        expect(t.texto()).toContain('Pedido VD-SERG01')
        expect(t.texto()).toContain('Esquadrias de alumínio')
        expect(t.texto()).toContain('Esquadrias de PVC')
        expect(t.host.querySelector('[data-calculado-agora]')?.textContent).toBe('calculado agora, não gravado')
        const caixa = caixaDa(t.host, 'IA-7') as HTMLInputElement
        await act(async () => { caixa.click() })
        // a porta já tinha 1 em nota (saldo 0): a caixa da família não a marca; a janela vai com o saldo (2)
        expect(Object.values(sel)).toEqual([{ saleId: 'v1', chave: 'si-a7-i1', quantidade: 2 }])
        t.desmontar()
    })

    it('filtrado no pedido (o "Emitir NF-e" da venda): só aquele pedido, com o botão para mostrar todos', async () => {
        const t = await montar(<PainelDoClienteNaTela painel={PAINEL} podeEditar foco="v2" selecionados={{}} aoMudar={() => {}} aoTirarFoco={() => {}} />)
        expect(t.texto()).toContain('Pedido VD-SERG02')
        expect(t.texto()).not.toContain('Pedido VD-SERG01')
        expect(t.texto()).toContain('Mostrar todos os pedidos do cliente')
        t.desmontar()
    })
})

describe('a emissão inteira: lista → cliente → família → enviar → abrir nota; e a nota manual', () => {
    const chamadas: Array<{ url: string; corpo: unknown }> = []
    beforeEach(() => {
        chamadas.length = 0
        global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
            chamadas.push({ url, corpo: init?.body ? JSON.parse(String(init.body)) : null })
            const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j })
            if (url === '/api/fiscal/nfe/clientes') return ok({ clientes: CLIENTES, vendasSemCliente: 0 })
            if (url === '/api/fiscal/nfe/clientes?cadastro=1') return ok({ clientes: [{ id: 'c-marta', nome: 'Marta Ficticia', documento: null }] })
            if (url.startsWith('/api/fiscal/nfe/clientes?venda=')) return ok({ clienteId: 'c-sergio', codigo: 'VD-SERG02' })
            if (url === '/api/fiscal/nfe/clientes/c-sergio') return ok(PAINEL)
            if (url === '/api/fiscal/nfe/clientes/c-sergio/enviar') return ok({ id: 'n1', rascunho: { itens: [1, 2, 3] } })
            if (url === '/api/fiscal/nfe/manual') return ok({ id: 'm1', origem: 'MANUAL' })
            return { ok: false, status: 404, json: async () => ({ error: 'x' }) }
        }) as unknown as typeof fetch
    })

    it('seleciona a família do alumínio e envia: o POST leva os itens escolhidos; o "Abrir nota" abre a nota em construção', async () => {
        const abertasPorId: string[] = []
        const t = await montar(<EmissaoPorCliente podeEditar vendaInicial={null} aoAbrirNota={() => {}} aoAbrirPorId={(id) => abertasPorId.push(id)} />)
        await esperar()
        await act(async () => { (t.host.querySelector('[data-cliente="c-sergio"]') as HTMLElement).click() })
        await esperar()
        expect(t.host.querySelector('[data-painel-do-cliente="c-sergio"]')).not.toBeNull()
        await act(async () => { (caixaDa(t.host, 'IA-8') as HTMLInputElement).click() })
        await act(async () => { (t.host.querySelector('[data-enviar-para-nota]') as HTMLButtonElement).click() })
        await esperar()
        expect(chamadas.find((c) => c.url.endsWith('/enviar'))?.corpo).toEqual({ itens: [{ saleId: 'v1', chave: 'si-p8-i1', quantidade: 4 }] })
        expect(t.texto()).toContain('1 item(ns) enviado(s) para a nota em construção do cliente (agora com 3 item(ns))')
        await act(async () => { (t.host.querySelector('[data-abrir-nota]') as HTMLButtonElement).click() })
        expect(abertasPorId).toEqual(['n1'])
        // o tema do sistema: nenhuma cor ou fundo fixo (só variáveis)
        const fixas = [...t.host.querySelectorAll<HTMLElement>('[style]')].filter((el) => /(color|background)[^;]*(rgb|#[0-9a-f]{3}|white)/i.test(el.getAttribute('style') ?? ''))
        expect(fixas.map((el) => el.getAttribute('style'))).toEqual([])
        t.desmontar()
    })

    it('o "Emitir NF-e" da venda abre o cliente da venda, filtrado no pedido', async () => {
        const t = await montar(<EmissaoPorCliente podeEditar vendaInicial="v2" aoAbrirNota={() => {}} aoAbrirPorId={() => {}} />)
        await esperar(); await esperar()
        expect(chamadas.map((c) => c.url)).toContain('/api/fiscal/nfe/clientes?venda=v2')
        expect(t.texto()).toContain('Filtrado no pedido VD-SERG02')
        t.desmontar()
    })

    it('"Nova NF-e manual": abre a escolha do cliente do cadastro (a criação, com o POST, está em nfe-emissao-por-cliente.test.ts)', async () => {
        const abertas: unknown[] = []
        const t = await montar(<EmissaoPorCliente podeEditar vendaInicial={null} aoAbrirNota={(a) => abertas.push(a)} aoAbrirPorId={() => {}} />)
        await esperar()
        await act(async () => { (t.host.querySelector('[data-nova-manual]') as HTMLButtonElement).click() })
        await esperar()
        expect(chamadas.map((c) => c.url)).toContain('/api/fiscal/nfe/clientes?cadastro=1')
        expect(document.body.textContent).toContain('Nova NF-e manual — para qual cliente?')
        expect(abertas).toEqual([])
        t.desmontar()
    })

    it('sem o Fiscal para editar: "Enviar para a nota" e "Nova NF-e manual" desabilitados', async () => {
        const t = await montar(<EmissaoPorCliente podeEditar={false} vendaInicial={null} aoAbrirNota={() => {}} aoAbrirPorId={() => {}} />)
        await esperar()
        expect((t.host.querySelector('[data-nova-manual]') as HTMLButtonElement).disabled).toBe(true)
        await act(async () => { (t.host.querySelector('[data-cliente="c-sergio"]') as HTMLElement).click() })
        await esperar()
        expect((t.host.querySelector('[data-enviar-para-nota]') as HTMLButtonElement).disabled).toBe(true)
        expect((caixaDa(t.host, 'IA-7') as HTMLInputElement).disabled).toBe(true)
        t.desmontar()
    })
})

describe('a confecção da nota por cliente', () => {
    it('o título diz o cliente e os pedidos; o histórico nomeia o envio de itens e o item acrescentado (não "alterou undefined")', async () => {
        const r = montarRascunho({ ...dados(), origem: 'SELECAO' }, ESCOLHAS_COMPLETAS, '2026-12-30')
        const aberto: RascunhoAbertoNaTela = {
            id: 'n1', saleId: null, vendaCodigo: 'VD-SERG01', situacao: 'RASCUNHO', valorTotal: r.rascunho.total.vNF, destinatario: 'x', pendencias: r.pendencias.length, atualizadoEm: '2026-12-30',
            notaSaidaId: null, notaSituacao: null, origem: 'SELECAO', clienteId: 'c', vendas: ['v1'], rascunho: r.rascunho, lista: r.pendencias, avisos: r.avisos, escolhas: {}, xml: { ok: false, motivo: 'p' },
            historico: [{ em: '2026-12-30T12:00:00Z', por: 'u', porNome: 'Ana', tipo: 'ITENS_ENVIADOS', item: 'Item 1 — JANELA (VD-SERG01) × 2', motivo: null },
                { em: '2026-12-30T12:01:00Z', por: 'u', porNome: 'Ana', tipo: 'ITEM_ACRESCENTADO', item: 'Porta interna', para: 3, motivo: null }],
        }
        const t = await montar(<TelaDeEmissao aberto={aberto} podeEditar aoMudar={() => {}} aoFechar={() => {}} />)
        expect(t.host.querySelector('[data-titulo-da-nota]')?.textContent).toBe('NF-e de saída · Construtora Ficticia S.A. · pedidos VEN-0042')
        expect(t.texto()).toContain('enviou itens dos pedidos para a nota: Item 1 — JANELA (VD-SERG01) × 2')
        expect(t.texto()).toContain('acrescentou do cadastro: Porta interna × 3')
        expect(t.texto()).not.toContain('undefined')
        t.desmontar()
    })
})
