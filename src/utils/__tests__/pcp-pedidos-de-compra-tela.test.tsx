/**
 * A TELA DOS PEDIDOS DE COMPRA (dono do produto, 24/12/2026): "a LINHA representa o CLIENTE e o MATERIAL, e a COLUNA representa o DIA, com 2
 * filtros: data limite de compra, e o outro é data limite de recebimento". A grade, os dois modos, o destaque, as ações e os materiais da obra;
 * e a página que não mostra nada sem o módulo `orders`.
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

/* eslint-disable @typescript-eslint/no-require-imports */
const Pedidos = require('@/pages/compras/pedidos').default as React.ComponentType
/* eslint-enable @typescript-eslint/no-require-imports */

const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'
const marco = (data: string | null, situacao = 'FUTURO') => (data ? { estado: 'DATA', data, situacao } : { estado: 'SEM_PRAZO' })
const pedido = (vendaId: string, cliente: string, categoria: string, compra: string | null, receb: string | null, status = 'ABERTO', compradoEm: string | null = null, recebidoEm: string | null = null) => ({
    chave: `${vendaId}/${categoria}`, vendaId, codigoDaVenda: `VD-${cliente}`, cliente, entrega: '2027-01-18', categoria,
    limiteCompra: marco(compra), limiteRecebimento: marco(receb), status, compradoEm, recebidoEm,
})
const DADOS = {
    hoje: '2026-12-24',
    estrutura: { pcp: true, pedidos: true },
    podeEditar: true,
    categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1, usada: true }, { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true }],
    pedidos: [
        pedido(V1, 'Ana', 'VIDRO', '2026-12-24', '2027-01-08'),
        pedido(V1, 'Ana', 'PERFIL', '2026-12-20', '2026-12-22', 'COMPRADO', '2026-12-19'),
        pedido(V2, 'Bia', 'VIDRO', '2026-12-28', '2027-01-10', 'RECEBIDO', '2026-12-21', '2026-12-23'),
        pedido(V2, 'Bia', 'PERFIL', null, null),
    ],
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
const chaves = (host: HTMLElement) => linhas(host).map((l) => l.querySelector('[data-pedido]')?.getAttribute('data-pedido'))

describe('a grade: linha = cliente + material, coluna = dia', () => {
    it('chama a rota; uma linha por pedido, do mais urgente ao efetivado; uma coluna por dia de 17/12 a 22/02', async () => {
        const host = await montar()
        expect(chamadas[0].url).toBe('/api/compras/pedidos')
        // modo compra: VENCIDO? não (Ana/PERFIL comprado = efetivado); HOJE Ana/VIDRO; PROXIMO Bia? (recebido = efetivado); SEM_PRAZO Bia/PERFIL
        expect(chaves(host)).toEqual([`${V1}/VIDRO`, `${V2}/PERFIL`, `${V1}/PERFIL`, `${V2}/VIDRO`])
        const titulos = Array.from(host.querySelectorAll('.ant-table-thead th')).map((th) => th.textContent)
        expect(titulos.slice(1, 6)).toEqual(['Cliente / obra', 'Material', 'Entrega', 'Limite de compra', 'Situação'])
        expect(titulos[6]).toBe('17/12')
        expect(titulos[titulos.length - 1]).toBe('22/02')
        expect(titulos).toHaveLength(6 + 68)
        expect(host.querySelector('[data-periodo]')?.textContent).toBe('17/12/2026 a 22/02/2027')
    })

    it('no modo COMPRA: a marca no dia limite com a cor do destaque; o efetivado marca o dia da compra em verde', async () => {
        const host = await montar()
        const ana = linhas(host)[0]
        expect(ana.querySelector('[data-destaque]')?.getAttribute('data-destaque')).toBe('HOJE')
        expect(ana.querySelector('[data-marca="2026-12-24"]')?.getAttribute('data-marca-destaque')).toBe('HOJE')
        expect(ana.querySelectorAll('[data-marca]')).toHaveLength(1)
        const anaPerfil = linhas(host)[2]
        expect(anaPerfil.querySelector('[data-marca="2026-12-19"]')?.getAttribute('data-marca-destaque')).toBe('EFETIVADO')
        expect(anaPerfil.querySelector('[data-marca="2026-12-20"]')?.getAttribute('data-marca-destaque')).toBe('EFETIVADO')
        expect(linhas(host)[1].querySelector('[data-marca]')).toBeNull()
        expect(linhas(host)[1].textContent).toContain('prazo não configurado')
    })

    it('no modo RECEBIMENTO: comprado e não recebido com o limite passado é VENCIDO — "não chegou: ir atrás do material"', async () => {
        const host = await montar()
        const radio = host.querySelector('[data-modo] input[value="RECEBIMENTO"]') as HTMLInputElement
        await act(async () => { radio.click() })
        expect(chaves(host)[0]).toBe(`${V1}/PERFIL`)
        const anaPerfil = linhas(host)[0]
        expect(anaPerfil.querySelector('[data-destaque]')?.textContent).toBe('não chegou: ir atrás do material')
        expect(anaPerfil.querySelector('[data-marca="2026-12-22"]')?.getAttribute('data-marca-destaque')).toBe('VENCIDO')
        expect(host.querySelector('.ant-table-thead')?.textContent).toContain('Limite de recebimento')
        // tirar os já recebidos
        await act(async () => { (host.querySelector('input[data-mostrar-efetivados], [data-mostrar-efetivados] input') as HTMLInputElement).click() })
        expect(chaves(host)).not.toContain(`${V2}/VIDRO`)
        expect(chaves(host)).toHaveLength(3)
    })

    it('a navegação anda 30 dias e volta para hoje', async () => {
        const host = await montar()
        await act(async () => { (host.querySelector('[data-periodo-seguinte]') as HTMLElement).click() })
        expect(host.querySelector('[data-periodo]')?.textContent).toBe('16/01/2027 a 24/03/2027')
        await act(async () => { (host.querySelector('[data-periodo-hoje]') as HTMLElement).click() })
        expect(host.querySelector('[data-periodo]')?.textContent).toBe('17/12/2026 a 22/02/2027')
    })
})

describe('as ações e os materiais', () => {
    it('aberto: "Comprado" manda COMPRAR com a data de hoje e recarrega; comprado tem Recebido e Reabrir; recebido só reabre/muda a data', async () => {
        const host = await montar()
        const ana = linhas(host)[0]
        expect(Array.from(ana.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['COMPRAR'])
        expect(Array.from(linhas(host)[2].querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['COMPRAR', 'RECEBER', 'REABRIR'])
        expect(Array.from(linhas(host)[3].querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['RECEBER', 'REABRIR'])
        await act(async () => { (ana.querySelector('[data-acao="COMPRAR"]') as HTMLElement).click() })
        await act(async () => { (document.querySelector('[data-confirmar-acao="COMPRAR"]') as HTMLElement).click() })
        const put = chamadas.find((c) => c.init?.method === 'PUT')!
        const corpo = JSON.parse(put.init!.body!)
        expect(corpo).toMatchObject({ vendaId: V1, categoria: 'VIDRO', acao: 'COMPRAR' })
        expect(corpo.data).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(chamadas.filter((c) => c.url === '/api/compras/pedidos' && !c.init)).toHaveLength(2)
    })

    it('a recusa do servidor aparece; Reabrir manda sem data', async () => {
        respostaDoPut = { status: 400, corpo: { error: 'O recebimento não pode ser antes da compra.' } }
        const host = await montar()
        await act(async () => { (linhas(host)[2].querySelector('[data-acao="REABRIR"]') as HTMLElement).click() })
        expect(JSON.parse(chamadas.find((c) => c.init?.method === 'PUT')!.init!.body!)).toEqual({ vendaId: V1, categoria: 'PERFIL', acao: 'REABRIR' })
        expect(host.querySelector('[data-erro-geral]')?.textContent).toContain('O recebimento não pode ser antes da compra.')
    })

    it('sem editar, ou sem a estrutura, não há ações; o aviso do servidor aparece', async () => {
        let host = await montar({ ...DADOS, podeEditar: false })
        expect(host.querySelector('[data-acao]')).toBeNull()
        host = await montar({ ...DADOS, estrutura: { pcp: true, pedidos: false }, avisos: ['A tabela dos pedidos de compra ainda não foi aplicada'] })
        expect(host.querySelector('[data-acao]')).toBeNull()
        expect(host.querySelector('[data-aviso-dos-pedidos]')?.textContent).toContain('ainda não foi aplicada')
    })

    it('abrir a linha lê os materiais da obra na categoria e mostra o código, a quantidade e o item sem cálculo', async () => {
        const host = await montar()
        await act(async () => { (linhas(host)[0].querySelector('.ant-table-row-expand-icon') as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(chamadas.some((c) => c.url === `/api/compras/pedidos/materiais?venda=${V1}&categoria=VIDRO`)).toBe(true)
        expect(host.querySelector('[data-material="SF92/WOLFF"]')?.textContent).toContain('12,5 m')
        expect(host.querySelector('[data-itens-sem-calculo]')?.textContent).toContain('Instalação')
    })

    it('sem o módulo orders, a página não chama a rota', async () => {
        PODE_VER = false
        const host = await montar()
        expect(chamadas).toHaveLength(0)
        expect(host.textContent).toContain('Você não tem acesso a este módulo.')
    })
})
