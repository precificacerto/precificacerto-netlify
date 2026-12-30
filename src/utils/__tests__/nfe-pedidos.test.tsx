/**
 * "EMITIR NF-e" NO PEDIDO (dono do produto, 29/12/2026): "Para agilizar, a gente vai no pedido e clica em emitir nota fiscal; ele leva tudo para o
 * display da nota, onde é verificado, alterado, corrigido e efetivado." O quadro de Pedidos (`/producao/pedidos`) tem o botão na linha do pedido
 * (a célula do cliente), no pop-up da célula e na aba Finalizados; o clique abre a confecção da nota daquela venda (`/fiscal/notas?venda=`), a
 * mesma do botão de Vendas. Quem não edita o Fiscal vê o botão desabilitado, com a explicação. E A TELA DA CONFECÇÃO usa o visual do sistema
 * (o tema escuro): nenhuma cor clara fixa nela — só o DANFE é branco, pelo leiaute do MOC. Dados fictícios.
 */
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: /min-width/.test(query), media: query, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})

let PODE_FISCAL = true
const rotas: string[] = []
jest.mock('next/router', () => ({ useRouter: () => ({ replace: () => Promise.resolve(true), push: (u: string) => { rotas.push(u); return Promise.resolve(true) }, query: {} }) }))
jest.mock('@/components/layout/layout.component', () => ({ Layout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
jest.mock('@/contexts/device.context', () => ({ useDevice: () => ({ isMobile: false, isTablet: false, isDesktop: true }) }))
jest.mock('@/hooks/use-permissions.hook', () => ({
    ...jest.requireActual('@/hooks/use-permissions.hook'),
    usePermissions: () => ({ canView: (m: string) => m === 'orders' || m === 'fiscal', canEdit: (m: string) => (m === 'fiscal' ? PODE_FISCAL : true) }),
}))

import { montarPedidos } from '@/utils/pcp/pedidos-de-compra'
import type { ItemAdicional } from '@/utils/pcp/datas-do-pcp'
import { EXPLICACAO_SEM_FISCAL } from '@/page-parts/shared/lista-de-vendas.component'
import { TelaDeEmissao, type RascunhoAbertoNaTela } from '@/page-parts/fiscal/notas-de-saida.component'
import { montarRascunho } from '@/utils/nfe/rascunho-da-nfe'
import { dadosDoPvc, ESCOLHAS_COMPLETAS, ITEM_PORTA, ITEM_PVC } from './fixtures/nfe-rascunho-ficticio'

/* eslint-disable @typescript-eslint/no-require-imports */
const Pedidos = require('@/pages/producao/pedidos').default as React.ComponentType
/* eslint-enable @typescript-eslint/no-require-imports */

const OBRA = { vendaId: 'v1', codigoDaVenda: 'VD-1', cliente: 'Ana Ficticia', entrega: '2027-02-10', diasInstalacao: null as number | null, categoriasComMaterial: null as string[] | null, portasSemTipo: [] as string[], fimProducaoManual: null as string | null, adicional: null as ItemAdicional | null, itens: [] as Array<{ descricao: string; quantidade: number; familia: string | null }> }
const PRAZOS = [{ categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null as number | null, diasCotacao: null as number | null }]
const DADOS = {
    hoje: '2026-12-24', estrutura: { previsao: true, prazos: true, cotacao: true, pedidos: true, fimManual: true, finalizacao: true }, podeEditar: true,
    categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', ordem: 1, usada: true }], colunas: ['PERFIL'], prazos: PRAZOS,
    obras: [OBRA], avisos: [] as string[],
    pedidos: montarPedidos([OBRA], ['PERFIL'], PRAZOS, [], '2026-12-24'),
    finalizadas: [{ vendaId: 'v9', codigoDaVenda: 'VD-9', cliente: 'Bia Ficticia', fimProducao: '2026-12-20', fimProducaoManual: null as string | null, finalizada: { em: '2026-12-21T12:00:00Z', por: 'Ana', data: '2026-12-21' } }],
}

const montadas: Array<{ root: ReturnType<typeof createRoot>; host: HTMLElement }> = []
afterEach(() => { while (montadas.length) { const m = montadas.pop()!; act(() => m.root.unmount()); m.host.remove() } })
beforeEach(() => { PODE_FISCAL = true; rotas.length = 0 })
async function montar(no: React.ReactElement) {
    ;(global as unknown as { fetch: unknown }).fetch = async (url: string) => ({ ok: true, status: 200, json: async () => (url.startsWith('/api/producao/pcp') && !url.includes('baixa') ? DADOS : { materiais: [] as unknown[], itensSemCalculo: [] as unknown[], semCategoria: [] as unknown[], familias: [] as unknown[] }) })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montadas.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot puro (sem Testing Library)
    await act(async () => { root.render(no) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}

describe('"Emitir NF-e" no quadro de Pedidos', () => {
    it('na linha do pedido: o clique abre a confecção da nota daquela venda', async () => {
        const host = await montar(<Pedidos />)
        const b = host.querySelector('[data-emitir-nfe-pedido="v1"]') as HTMLButtonElement
        expect(b?.disabled).toBe(false)
        await act(async () => { b.click() })
        expect(rotas).toEqual(['/fiscal/notas?venda=v1'])
    })

    it('no pop-up da célula do pedido, e na aba Finalizados', async () => {
        const host = await montar(<Pedidos />)
        await act(async () => { (host.querySelector('[data-celula-do-pcp]') as HTMLElement).click() })
        const noPopup = document.querySelector('[data-emitir-nfe-popup="v1"]') as HTMLButtonElement
        await act(async () => { noPopup.click() })
        const aba = [...host.querySelectorAll<HTMLElement>('.ant-tabs-tab')].find((t) => (t.textContent ?? '').startsWith('Finalizados')) as HTMLElement
        await act(async () => { (aba.querySelector('[role="tab"]') as HTMLElement ?? aba).click() })
        const finalizado = document.querySelector('[data-emitir-nfe-pedido="v9"]') as HTMLButtonElement
        await act(async () => { finalizado.click() })
        expect(rotas).toEqual(['/fiscal/notas?venda=v1', '/fiscal/notas?venda=v9'])
    })

    it('quem não edita o Fiscal vê o botão desabilitado, com a explicação, e o clique não navega', async () => {
        PODE_FISCAL = false
        const host = await montar(<Pedidos />)
        const b = host.querySelector('[data-emitir-nfe-pedido="v1"]') as HTMLButtonElement
        expect([b?.disabled, b?.closest('[data-explicacao]')?.getAttribute('data-explicacao')]).toEqual([true, EXPLICACAO_SEM_FISCAL])
        await act(async () => { b.click() })
        expect(rotas).toEqual([])
    })
})

describe('a confecção da nota no visual do sistema', () => {
    it('nenhuma cor clara fixa na tela (o tema escuro vem do ConfigProvider); só o DANFE, fora dela, é branco', async () => {
        const r = montarRascunho(dadosDoPvc([ITEM_PVC, ITEM_PORTA], 2674.84), { ...ESCOLHAS_COMPLETAS, itens: { [ITEM_PORTA.saleItemId]: { excluido: true } } }, '2026-12-29')
        const aberto: RascunhoAbertoNaTela = {
            id: 'r1', saleId: 's1', vendaCodigo: 'VEN-0042', situacao: 'PRONTA', valorTotal: r.rascunho.total.vNF, destinatario: 'x', pendencias: 0, atualizadoEm: '2026-12-29', notaSaidaId: null, notaSituacao: null,
            rascunho: r.rascunho, lista: r.pendencias, avisos: r.avisos, escolhas: {}, xml: { ok: true, xml: '<NFe/>', chave: '1' }, historico: [],
        }
        const host = await montar(<TelaDeEmissao aberto={aberto} podeEditar aoMudar={() => {}} aoFechar={() => {}} />)
        // o jsdom troca a cor fixa por rgb(...) e descarta a variável do tema: toda cor ou fundo fixo na tela aparece como rgb
        const fixas = [...host.querySelectorAll<HTMLElement>('[style]')].filter((el) => /(color|background)[^;]*(rgb|#[0-9a-f]{3}|white)/i.test(el.getAttribute('style') ?? ''))
        expect(fixas.map((el) => el.getAttribute('style'))).toEqual([])
        expect(host.querySelector('[data-item-excluido]')?.getAttribute('style')).toBe('text-decoration: line-through;')
    })
})
