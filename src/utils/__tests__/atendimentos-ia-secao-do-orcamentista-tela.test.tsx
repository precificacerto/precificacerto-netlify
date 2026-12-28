/**
 * PORTÃO — a seção ATENDIMENTOS I.A. no MENU do tenant, a PÁGINA do Orçamentista e o módulo nas
 * PERMISSÕES DE ACESSO (dono do produto, 21/10/2026).
 *
 *   (1) a seção é a que JÁ EXISTE (chave `atendimentos-ia`), MOVIDA para logo abaixo de CLIENTES,
 *       no desktop e no drawer mobile;
 *   (2) o item "Orçamentista" só se desenha quando o SERVIDOR confirma a seção ligada
 *       (`/api/atendimentos-ia/orcamentista/secao` → 200). 404 → nada; sem permissão do módulo,
 *       nem se pergunta;
 *   (3) dentro da MESMA seção: o super admin não vê "Orçamentista", e o tenant não vê "Contas
 *       ligadas" nem "Fornecedores e tabelas";
 *   (4) a página: seção desligada não desenha o painel; ligada, mostra o estado da conexão (sem
 *       repetir a célula), as pessoas liberadas, e a lista — com o ESTADO VAZIO desenhado quando
 *       não há pré-definição. Nenhum botão, nenhuma escrita;
 *   (5) "Orçamentista" aparece em Permissões de Acesso, no grupo "Atendimentos I.A.", entre
 *       Clientes e Comercial — a mesma posição do menu.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { ROUTES } from '@/constants/routes'
import { SECOES_DA_PERMISSAO } from '@/constants/permissoes-do-menu'
import { PERMISSIONS } from '@/shared/enums/permissions'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({
        matches: false, media: q, onchange: null as ((e: unknown) => void) | null,
        addListener: () => {}, removeListener: () => {},
        addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

jest.mock('next/router', () => ({
    useRouter: () => ({ pathname: '/', asPath: '/', query: {}, replace: () => {}, push: () => {}, events: { on: () => {}, off: () => {} } }),
}))

const DONO = {
    uid: 'u-dono', id: 'u-dono', tenant_id: 't-a', email: 'd@x', name: 'Dono', role: 'admin', is_super_admin: false,
    permissions: [PERMISSIONS.ADMIN] as string[], modulePermissions: {} as Record<string, { can_view: boolean; can_edit: boolean }>,
    calcType: 'INDUSTRIALIZATION', onboardingCompleted: true, planStatus: 'ACTIVE', isActive: true,
}
const SUPER_ADMIN = { ...DONO, uid: 'u-super', id: 'u-super', tenant_id: undefined as unknown as string, role: 'super_admin', is_super_admin: true, permissions: [] as string[] }
const VENDEDOR_SEM_ORCAMENTISTA = {
    ...DONO, uid: 'u-vend', id: 'u-vend', role: 'seller', permissions: [] as string[],
    modulePermissions: { connectivity: { can_view: true, can_edit: false }, customers: { can_view: true, can_edit: false } },
}
let usuario: typeof DONO = DONO
jest.mock('@/hooks/use-auth.hook', () => ({
    useAuth: () => ({ currentUser: usuario, loading: false, logout: () => {}, hasPermission: () => true }),
}))
jest.mock('@/supabase/client', () => {
    const vazio: { data: unknown[]; error: unknown } = { data: [], error: null }
    const chain: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'in', 'is', 'order', 'limit', 'range', 'filter', 'gte', 'lte', 'ilike', 'or', 'not']) chain[m] = () => chain
    chain.single = () => Promise.resolve(vazio)
    chain.maybeSingle = () => Promise.resolve(vazio)
    chain.then = (fn: (v: unknown) => unknown) => Promise.resolve(vazio).then(fn)
    return { supabase: { from: () => chain, auth: { getUser: () => Promise.resolve(vazio) } } }
})
jest.mock('@/contexts/device.context', () => ({ useDevice: () => ({ isMobile: false }) }))
type HookVazio = { data: unknown[]; isLoading: boolean; mutate: () => void }
const hookVazio = (): HookVazio => ({ data: [], isLoading: false, mutate: jest.fn() })
jest.mock('@/hooks/use-data.hooks', () => ({
    useEmployees: () => hookVazio(),
    useItems: () => hookVazio(),
}))
jest.mock('@/components/layout/layout.component', () => ({
    Layout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

// ── O servidor falso ─────────────────────────────────────────────────────────────────────
const servidor = {
    secao: 200,
    painel: { status: 200, corpo: {} as Record<string, unknown> },
    chamadas: [] as { url: string; metodo: string }[],
}
beforeAll(() => {
    ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string, init?: { method?: string }) => {
        servidor.chamadas.push({ url, metodo: init?.method ?? 'GET' })
        const json = (status: number, corpo: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo })
        if (url.endsWith('/api/atendimentos-ia/orcamentista/secao')) return json(servidor.secao, servidor.secao === 200 ? { ativa: true } : { error: 'x' })
        if (url.endsWith('/api/atendimentos-ia/orcamentista/painel')) return json(servidor.painel.status, servidor.painel.corpo)
        return json(404, {})
    })
})

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Nav } = require('@/components/layout/nav.component') as { Nav: React.ComponentType }
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { MobileMoreDrawer } = require('@/components/layout/mobile-more-drawer.component') as {
    MobileMoreDrawer: React.ComponentType<{ open: boolean; onClose: () => void }>
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { esquecerSecaoDoOrcamentista } = require('@/hooks/use-secao-do-orcamentista.hook') as { esquecerSecaoDoOrcamentista: () => void }
// eslint-disable-next-line @typescript-eslint/no-require-imports
const paginaMod = require('@/pages/conectividade-ia') as {
    default: React.ComponentType
    TEXTO_SEM_CONEXAO: string
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Employees = require('@/pages/funcionarios/index').default as React.ComponentType

const montadas: { root: ReturnType<typeof createRoot>; host: HTMLElement }[] = []
afterEach(() => {
    while (montadas.length > 0) { const m = montadas.pop()!; act(() => { m.root.unmount() }); m.host.remove() }
    usuario = DONO
    servidor.secao = 200
    servidor.chamadas = []
    esquecerSecaoDoOrcamentista()
})
async function montar(no: React.ReactElement): Promise<HTMLElement> {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montadas.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library; fora do act o render não assenta
    await act(async () => { root.render(no) })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- deixa as respostas do fetch falso assentarem
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}

const SECAO = 'atendimentos-ia'
const destinos = (raiz: ParentNode) => Array.from(raiz.querySelectorAll(`[data-section-key="${SECAO}"] a[href]`)).map((a) => a.getAttribute('href'))
const perguntouASecao = () => servidor.chamadas.some((c) => c.url.endsWith('/orcamentista/secao'))
const drawer = () => document.querySelector('.pc-mobile-more-drawer-content') as ParentNode
// 03/12/2026 (dono do produto): os três itens I.A. da conta são os ÚLTIMOS de COMERCIAL; a seção Agentes I.A. fica para os setores dos agentes.
const deComercial = (raiz: ParentNode) => Array.from(raiz.querySelectorAll('[data-section-key="comercial"] a[href]')).map((a) => a.getAttribute('href'))
// 04/12/2026 (dono do produto): Comercial na ordem Levantamentos, Precificação, Orçamentos, Vendas, Relatório de Vendas, Relatório de Comissões —
// e Relatórios I.A. logo depois; Recorrência oculta. Até essa data os três itens I.A. eram os ÚLTIMOS (`decisao-sob-regra-da-epoca.md`).
// 06/12/2026 (dono do produto): sem "I.A." em Levantamentos e Precificação, "Comissões" no lugar de "Relatório de Comissões",
// e "Relatórios sai do comercial e vai para o menu estoque" (logo depois de Movimentações). Só a Conectividade I.A. leva I.A.
const COMISSOES = '/relatorio-vendas?tab=COMMISSIONS'
const deEstoque = (raiz: ParentNode) => Array.from(raiz.querySelectorAll('[data-section-key="estoque"] a[href]')).map((a) => a.getAttribute('href'))
const texto = (raiz: ParentNode, sel: string) => raiz.querySelector(sel)?.textContent?.trim()
const comIA = (raiz: ParentNode) => Array.from(raiz.querySelectorAll('a[href]')).map((a) => a.textContent?.trim() ?? '').filter((t) => t.includes('I.A.'))

describe('(1)(2)(3) o menu desktop', () => {
    // 09/11/2026 (dono do produto): o item "Orçamentista" passa a chamar-se "Conectividade I.A.", e "Orçamentos I.A." entra logo depois
    // 11/11/2026 (dono do produto): Agentes I.A. tem EXATAMENTE três seções da conta — Levantamentos, Orçamentos e Relatórios I.A., nesta ordem —
    // e a Conectividade I.A. foi para OPERACIONAL
    it('seção ligada: Comercial na ordem do dono do produto (04/12/2026), sem Recorrência; a Conectividade I.A. em OPERACIONAL', async () => {
        const host = await montar(<Nav />)
        expect(deComercial(host)).toEqual([ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS, ROUTES.ATENDIMENTOS_IA_ORCAMENTOS, ROUTES.BUDGETS, ROUTES.SALES, ROUTES.SALES_REPORT, COMISSOES])
        expect(host.querySelector(`a[href="${ROUTES.RECURRENCE}"]`)).toBeNull()
        const c = '[data-section-key="comercial"]'
        expect(texto(host, `${c} a[href="${ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS}"]`)).toBe('Levantamentos')
        expect(texto(host, `${c} a[href="${ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}"]`)).toBe('Precificação')
        expect(texto(host, `${c} a[href="${COMISSOES}"]`)).toBe('Comissões')
        const e = deEstoque(host)
        expect(texto(host, '[data-section-key="estoque"] .nav-section-label')).toBe('Produção')
        // 24/12/2026 (dono do produto): o PCP entra em Produção, depois de Relatórios
        // 24/12/2026 (dono do produto): os Pedidos de Compras para Produção, ao lado do PCP
        // 27/12/2026 (dono do produto): "Vamos ocultar o PCP do menu" — o item some; a rota continua
        expect(e).toEqual([ROUTES.STOCK, ROUTES.PRODUCTS, ROUTES.STOCK_MOVIMENTACOES, ROUTES.ATENDIMENTOS_IA_RELATORIOS, ROUTES.COMPRAS])
        expect(texto(host, `[data-section-key="estoque"] a[href="${ROUTES.ATENDIMENTOS_IA_RELATORIOS}"]`)).toBe('Relatórios')
        expect(host.querySelector(`a[href="${ROUTES.PCP}"]`)).toBeNull()
        // ... e a rota continua: o endereço é o mesmo e a página existe (só saiu do menu)
        expect(ROUTES.PCP).toBe('/producao/pcp')
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        expect(typeof require('@/pages/producao/pcp').default).toBe('function')
        expect(texto(host, `[data-section-key="estoque"] a[href="${ROUTES.COMPRAS}"]`)).toBe('Pedidos')
        expect(host.querySelector(`[data-section-key="compras"] a[href="${ROUTES.COMPRAS}"]`)).toBeNull()
        expect(ROUTES.COMPRAS).toBe('/producao/pedidos')
        expect(comIA(host)).toEqual(['Conectividade I.A.'])
        expect(host.querySelector(`[data-section-key="operacional"] a[href="${ROUTES.CONECTIVIDADE_IA}"]`)?.textContent).toContain('Conectividade I.A.')
        // 03/12/2026 (dono do produto): o Agentes I.A. da conta foi para dentro de Conectividade (Operacional), logo depois da
        // Conectividade I.A.; a seção Agentes I.A. fica vazia para a conta (só o super admin tem itens nela)
        expect(destinos(host)).toEqual([])
        // 03/12/2026, à tarde: os agentes viraram a aba "Agentes e setores" da Conectividade I.A.; o item do menu fica escondido
        expect(host.querySelector(`a[href="${ROUTES.AGENTES_IA_SETORES}"]`)).toBeNull()
        expect(host.querySelector(`a[href="${ROUTES.CONNECTIVITY}"]`)).toBeNull()
        expect(host.textContent).not.toContain('Orçamentista')
    })

    it('seção desligada (404): nem o item, nem a seção', async () => {
        servidor.secao = 404
        const host = await montar(<Nav />)
        expect(perguntouASecao()).toBe(true)
        expect(host.querySelector(`[data-section-key="${SECAO}"]`)).toBeNull()
        for (const r of [ROUTES.CONECTIVIDADE_IA, ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS, ROUTES.ATENDIMENTOS_IA_ORCAMENTOS, ROUTES.ATENDIMENTOS_IA_RELATORIOS]) expect(host.querySelector(`a[href="${r}"]`)).toBeNull()
        expect(host.querySelectorAll('a[href]').length).toBeGreaterThan(0)
    })

    it('sem permissão do módulo orcamentista: nem pergunta ao servidor, e não desenha', async () => {
        usuario = VENDEDOR_SEM_ORCAMENTISTA as typeof DONO
        const host = await montar(<Nav />)
        expect(perguntouASecao()).toBe(false)
        for (const r of [ROUTES.CONECTIVIDADE_IA, ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS, ROUTES.ATENDIMENTOS_IA_ORCAMENTOS, ROUTES.ATENDIMENTOS_IA_RELATORIOS]) expect(host.querySelector(`a[href="${r}"]`)).toBeNull()
        expect(host.querySelector('[data-section-key="clientes"]')).not.toBeNull()
    })

    it('super admin: a MESMA seção, só com os dois itens dele — e o Orçamentista não se desenha nem se pergunta', async () => {
        usuario = SUPER_ADMIN as typeof DONO
        const host = await montar(<Nav />)
        expect(destinos(host)).toEqual([ROUTES.SUPER_ADMIN_IA_CONTAS, ROUTES.SUPER_ADMIN_IA_FORNECEDORES, ROUTES.SUPER_ADMIN_IA_VALORES_APROXIMADOS])
        expect(perguntouASecao()).toBe(false)
    })
})

describe('(1)(2)(3) o drawer mobile', () => {
    it('seção ligada: Comercial na mesma ordem do desktop (Orçamentos e Vendas ficam na barra inferior), sem Recorrência', async () => {
        await montar(<MobileMoreDrawer open onClose={() => {}} />)
        expect(deComercial(drawer())).toEqual([ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS, ROUTES.ATENDIMENTOS_IA_ORCAMENTOS, ROUTES.SALES_REPORT, COMISSOES])
        expect(drawer().querySelector(`a[href="${ROUTES.RECURRENCE}"]`)).toBeNull()
        expect(destinos(drawer())).toEqual([])
        expect(texto(drawer(), `a[href="${ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS}"]`)).toBe('Levantamentos')
        expect(texto(drawer(), `a[href="${ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}"]`)).toBe('Precificação') // a rota não muda
        expect(texto(drawer(), `a[href="${COMISSOES}"]`)).toBe('Comissões')
        const e = deEstoque(drawer())
        // 07/12/2026 (dono do produto): a seção Estoque passa a chamar-se Produção; os quatro itens continuam nela
        expect(texto(drawer(), '[data-section-key="estoque"] .pc-mobile-more-section-title')).toBe('Produção')
        // 24/12/2026 (dono do produto): os Pedidos de Compras para Produção, ao lado do PCP
        // 27/12/2026 (dono do produto): "Vamos ocultar o PCP do menu" — o item some; a rota continua
        expect(e).toEqual([ROUTES.STOCK, ROUTES.PRODUCTS, ROUTES.STOCK_MOVIMENTACOES, ROUTES.ATENDIMENTOS_IA_RELATORIOS, ROUTES.COMPRAS])
        expect(texto(drawer(), `[data-section-key="estoque"] a[href="${ROUTES.ATENDIMENTOS_IA_RELATORIOS}"]`)).toBe('Relatórios')
        expect(drawer().querySelector(`a[href="${ROUTES.PCP}"]`)).toBeNull()
        expect(comIA(drawer())).toEqual(['Conectividade I.A.'])
        expect(drawer().querySelector(`[data-section-key="operacional"] a[href="${ROUTES.CONECTIVIDADE_IA}"]`)?.textContent).toContain('Conectividade I.A.')
    })

    it('seção desligada (404): nada', async () => {
        servidor.secao = 404
        await montar(<MobileMoreDrawer open onClose={() => {}} />)
        for (const r of [ROUTES.CONECTIVIDADE_IA, ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS, ROUTES.ATENDIMENTOS_IA_ORCAMENTOS, ROUTES.ATENDIMENTOS_IA_RELATORIOS]) expect(drawer().querySelector(`a[href="${r}"]`)).toBeNull()
        expect(drawer().querySelectorAll('a[href]').length).toBeGreaterThan(0)
    })

    it('super admin: só os dois itens dele', async () => {
        usuario = SUPER_ADMIN as typeof DONO
        await montar(<MobileMoreDrawer open onClose={() => {}} />)
        expect(destinos(drawer())).toEqual([ROUTES.SUPER_ADMIN_IA_CONTAS, ROUTES.SUPER_ADMIN_IA_FORNECEDORES, ROUTES.SUPER_ADMIN_IA_VALORES_APROXIMADOS])
    })
})

describe('(3b) a rota antiga da Conectividade I.A. redireciona (o link salvo não quebra)', () => {
    it('/atendimentos-ia/orcamentista -> /conectividade-ia, temporário', async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const config = require('../../../next.config.js') as { redirects: () => Promise<Array<{ source: string; destination: string; permanent: boolean }>> }
        expect(await config.redirects()).toContainEqual({ source: ROUTES.ATENDIMENTOS_IA_ORCAMENTISTA, destination: ROUTES.CONECTIVIDADE_IA, permanent: false })
    })
})

describe('(4) a página /conectividade-ia (antes /atendimentos-ia/orcamentista)', () => {
    const Pagina = () => React.createElement(paginaMod.default)
    const PAINEL_VAZIO = { conexao: { existe: false, conectado: false, conectadoEm: null as string | null }, liberadas: 0, levantamentos: [] as unknown[] }

    it('seção desligada (404): não desenha o painel, a conexão nem a lista', async () => {
        servidor.painel = { status: 404, corpo: { error: 'O Atendimentos I.A. não está ligado nesta conta.' } }
        const host = await montar(<Pagina />)
        expect(host.querySelector('[data-pagina-do-orcamentista]')?.getAttribute('data-estado')).toBe('desligada')
        expect(host.querySelector('[data-painel]')).toBeNull()
        expect(host.querySelector('[data-conexao]')).toBeNull()
        expect(host.querySelector('[data-lista-vazia]')).toBeNull()
    })

    it('as abas: Conexão do orquestrador, Agentes e setores e, depois delas, Atualizações (dono do produto, 22/12/2026)', async () => {
        servidor.painel = { status: 200, corpo: PAINEL_VAZIO }
        const host = await montar(<Pagina />)
        const abas = Array.from(host.querySelectorAll('.ant-tabs-tab')).map((t) => t.textContent?.trim())
        expect(abas).toEqual(['Conexão do orquestrador', 'Agentes e setores', 'Atualizações'])
    })

    // 03/12/2026 (dono do produto, à tarde): a célula do orçamentista SAIU de Conectividade e veio para esta página (uma seção só). Até então
    // este caso afirmava o link para Conectividade e a célula ausente daqui — a regra mudou (`decisao-sob-regra-da-epoca.md`).
    it('sem conexão: uma linha dizendo isso, apontando a célula que agora fica nesta página — e nenhum link para a Conectividade antiga', async () => {
        servidor.painel = { status: 200, corpo: PAINEL_VAZIO }
        const host = await montar(<Pagina />)
        const conexao = host.querySelector('[data-conexao]')!
        expect(conexao.getAttribute('data-conexao')).toBe('sem-conexao')
        expect(conexao.textContent).toContain(paginaMod.TEXTO_SEM_CONEXAO)
        expect(conexao.textContent).toContain('Conecte na célula acima')
        expect(host.querySelector(`a[href="${ROUTES.CONNECTIVITY}"]`)).toBeNull()
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fs = require('fs') as typeof import('fs')
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const path = require('path') as typeof import('path')
        expect(fs.readFileSync(path.join(process.cwd(), 'src/pages/conectividade-ia.tsx'), 'utf8')).toMatch(/<CelulaDoOrcamentista \/>/)
        expect(fs.readFileSync(path.join(process.cwd(), 'src/pages/conectividade/index.tsx'), 'utf8')).not.toMatch(/<CelulaDoOrcamentista \/>/)
    })

    it('com conexão: conectado, e quantas pessoas estão liberadas', async () => {
        servidor.painel = { status: 200, corpo: { ...PAINEL_VAZIO, conexao: { existe: true, conectado: true, conectadoEm: '2026-10-21T10:00:00Z' }, liberadas: 3 } }
        const host = await montar(<Pagina />)
        const conexao = host.querySelector('[data-conexao]')!
        expect(conexao.getAttribute('data-conexao')).toBe('conectado')
        expect(host.querySelector('[data-liberadas]')?.getAttribute('data-liberadas')).toBe('3')
        expect(host.querySelector('[data-liberadas]')?.textContent).toContain('3')
    })

    // 09/11/2026 (dono do produto): "Conectividade é a ligação; levantamentos é os arquivos gerados sobre a conversa" — a lista sai daqui
    it('é SÓ A LIGAÇÃO: com levantamentos na resposta do painel, nenhuma lista, nenhum vazio de lista e nenhum cartão "Levantamentos"', async () => {
        servidor.painel = {
            status: 200,
            corpo: {
                ...PAINEL_VAZIO,
                levantamentos: [{ id: 'p1', codigo: 'A1B2C3D4', quemPediu: 'Ana', quando: '2026-10-21T09:00:00Z', estado: 'EM_LEVANTAMENTO' }],
            },
        }
        const host = await montar(<Pagina />)
        expect(host.querySelector('[data-conexao]')).not.toBeNull()
        expect(host.querySelectorAll('[data-levantamento]')).toHaveLength(0)
        expect(host.querySelector('[data-lista-vazia]')).toBeNull()
        expect(host.textContent).not.toContain('A1B2C3D4')
        expect(host.textContent).not.toContain('Levantamentos')
    })

    it('O PAINEL é leitura apenas: nenhum botão nele, e só GET sai da página ao abrir', async () => {
        servidor.painel = { status: 200, corpo: { ...PAINEL_VAZIO, levantamentos: [{ id: 'p1', codigo: 'A1B2C3D4', quemPediu: 'Ana', quando: '2026-10-21T09:00:00Z', estado: 'X' }] } }
        const host = await montar(<Pagina />)
        expect(host.querySelector('[data-painel]')).not.toBeNull()
        // 03/12/2026: a página ganhou as abas e a célula (que conecta); o que é só leitura é o painel da conexão
        expect(host.querySelectorAll('[data-painel] button')).toHaveLength(0)
        expect(servidor.chamadas.filter((c) => c.metodo !== 'GET')).toEqual([])
    })
})

describe('a aba "Conexão do orquestrador" (dono do produto, 03/12/2026, noite)', () => {
    const Pagina = () => React.createElement(paginaMod.default)
    const PAINEL_VAZIO = { conexao: { existe: false, conectado: false, conectadoEm: null as string | null }, liberadas: 0, levantamentos: [] as unknown[] }
    it('a aba se chama "Conexão do orquestrador" (não mais "orçamentista") e tem as atribuições por setor abaixo da conexão', async () => {
        servidor.painel = { status: 200, corpo: PAINEL_VAZIO }
        const host = await montar(<Pagina />)
        const rotulos = Array.from(host.querySelectorAll('.ant-tabs-tab')).map((t) => t.textContent)
        // 22/12/2026 (dono do produto): a aba Atualizações depois de Agentes e setores
        expect(rotulos).toEqual(['Conexão do orquestrador', 'Agentes e setores', 'Atualizações'])
        const painel = host.querySelector('[data-painel]') as Element
        const atribuicoes = host.querySelector('[data-atribuicoes-por-setor]') as Element
        expect(atribuicoes).not.toBeNull()
        expect(painel.compareDocumentPosition(atribuicoes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
})

describe('(5) Permissões de Acesso', () => {
    // 09/11/2026: o rótulo da permissão é o mesmo do menu, "Conectividade I.A." — a tela de Funcionários não fica com dois nomes para o módulo
    // 03/12/2026: o módulo foi para o grupo COMERCIAL, com os itens I.A. da conta; o grupo "Atendimentos I.A." saiu
    // 07/12/2026 (dono do produto): a tela mostra o menu item a item — Levantamentos e Precificação em Comercial, a Conectividade I.A.
    // em Operacional, como no menu (`decisao-sob-regra-da-epoca.md`)
    it('Levantamentos e Precificação em "Comercial"; "Conectividade I.A." em "Operacional"', async () => {
        const host = await montar(<Employees />)
        const botao = Array.from(host.querySelectorAll('button')).find((b) => (b.textContent || '').includes('Novo Funcionário'))
        expect(botao).toBeTruthy()
        // eslint-disable-next-line testing-library/no-unnecessary-act -- abre o drawer, onde mora o painel de permissões
        await act(async () => { (botao as HTMLButtonElement).click() })
        const t = document.body.textContent || ''
        const painel = t.slice(t.indexOf('Permissões de Acesso'))
        const itensDe = (t: string) => Array.from(document.querySelector(`[data-secao-da-permissao="${t}"]`)!.parentElement!.children)
            .slice(1).map((l) => l.querySelector('span')?.textContent)
        expect(painel).not.toContain('Orçamentista')
        expect(painel).not.toContain('Atendimentos I.A.')
        expect(itensDe('Comercial')).toEqual(['Levantamentos', 'Precificação', 'Orçamentos', 'Vendas', 'Relatório de Vendas', 'Comissões'])
        expect(itensDe('Operacional')).toEqual(['Conectividade I.A.', 'Funcionários'])
    })
})

// 06/12/2026 (dono do produto): "cada item do menu tem que ter o seu [ícone]". O ícone é lido do DOM (o `aria-label` do antd),
// por href: todo item visível tem um, nenhum se repete, e o celular usa o mesmo do desktop.
describe('um ícone por item do menu (dono do produto, 06/12/2026)', () => {
    const icones = (raiz: ParentNode) => Array.from(raiz.querySelectorAll('[data-section-key] a[href]')).map((a) => [
        a.getAttribute('href') as string,
        a.querySelector('.anticon')?.getAttribute('aria-label') ?? null,
    ] as [string, string | null])
    const repetidos = (pares: [string, string | null][]) => {
        const por: Record<string, string[]> = {}
        for (const [h, i] of pares) if (i) (por[i] ??= []).push(h)
        return Object.entries(por).filter(([, hs]) => hs.length > 1)
    }

    for (const [quem, u] of [['a conta', () => DONO], ['o super admin', () => SUPER_ADMIN]] as const) {
        it(`${quem}: desktop e celular — todo item com ícone, nenhum repetido, o mesmo nos dois`, async () => {
            usuario = u() as typeof DONO
            const host = await montar(<Nav />)
            const doDesktop = icones(host)
            expect(doDesktop.length).toBeGreaterThan(5)
            expect(doDesktop.filter(([, i]) => !i)).toEqual([])
            expect(repetidos(doDesktop)).toEqual([])

            await montar(<MobileMoreDrawer open onClose={() => {}} />)
            const doCelular = icones(drawer())
            expect(doCelular.filter(([, i]) => !i)).toEqual([])
            expect(repetidos(doCelular)).toEqual([])
            const noDesktop = Object.fromEntries(doDesktop)
            expect(doCelular.filter(([h, i]) => h in noDesktop && noDesktop[h] !== i)).toEqual([])
        })
    }
})

// 07/12/2026 (dono do produto): "o usuário principal, que é o admin, e também planos, vamos colocá-los dentro de configurações".
describe('Minha conta e Planos dentro de Configurações (dono do produto, 07/12/2026)', () => {
    it('o dono: nem no menu desktop, nem no celular; Configurações continua', async () => {
        const host = await montar(<Nav />)
        expect(host.querySelector(`a[href="${ROUTES.MY_ACCOUNT}"]`)).toBeNull()
        expect(host.querySelector(`a[href="${ROUTES.PLANS}"]`)).toBeNull()
        expect(host.querySelector(`a[href="${ROUTES.SETTINGS}"]`)).not.toBeNull()
        await montar(<MobileMoreDrawer open onClose={() => {}} />)
        expect(drawer().querySelector(`a[href="${ROUTES.MY_ACCOUNT}"]`)).toBeNull()
        expect(drawer().querySelector(`a[href="${ROUTES.PLANS}"]`)).toBeNull()
        expect(drawer().querySelector(`a[href="${ROUTES.SETTINGS}"]`)).not.toBeNull()
    })

    it('o super admin, que não tem Configurações, mantém o seu perfil no menu', async () => {
        usuario = SUPER_ADMIN as typeof DONO
        const host = await montar(<Nav />)
        expect(host.querySelector(`a[href="${ROUTES.MY_ACCOUNT}"]`)).not.toBeNull()
    })

    it('Configurações tem as duas abas, com o conteúdo das telas, e aceita ?tab=conta e ?tab=planos', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fonte = require('fs').readFileSync(require('path').join(process.cwd(), 'src/pages/configuracoes/index.tsx'), 'utf8') as string
        expect(fonte).toMatch(/VALID_SETTINGS_TABS = \[[^\]]*'conta', 'planos'\]/)
        expect(fonte).toMatch(/key: 'conta',[\s\S]{0,200}children: <MyAccount emAba \/>/)
        expect(fonte).toMatch(/key: 'planos',[\s\S]{0,200}children: <Planos emAba \/>/)
    })
})

// 07/12/2026 (dono do produto): a tela de permissões mostra o menu "e as ramificações dele"; cada item com a sua escolha.
describe('Permissões de Acesso = o menu, item a item (dono do produto, 07/12/2026)', () => {
    it('o dono vê no menu exatamente as seções e os itens da tela de permissões, na mesma ordem (Custos Itens é aba de Produtos)', async () => {
        const host = await montar(<Nav />)
        const doMenu = Array.from(host.querySelectorAll('[data-section-key]'))
            .filter((s) => !['superadmin', 'atendimentos-ia'].includes(s.getAttribute('data-section-key') ?? ''))
            .map((s) => ({
                titulo: (s.querySelector('.nav-section-label')?.textContent ?? '').trim() || 'Geral',
                itens: Array.from(s.querySelectorAll('a[href]')).map((a) => (a.textContent ?? '').trim()),
            }))
            .filter((s) => s.itens.length > 0)
        // o DONO é de Industrialização: Serviços só existe em Prestação de Serviços, e não aparece nem no menu nem na tela
        // o PCP (oculto no menu desde 27/12/2026) fica na tela de permissões: a rota e o módulo continuam
        const daTela = SECOES_DA_PERMISSAO.map((s) => ({ titulo: s.titulo, itens: s.itens.filter((i) => i.item !== 'items' && i.item !== 'services' && i.item !== 'pcp').map((i) => i.rotulo) }))
        expect(doMenu).toEqual(daTela)
    })

    it('o funcionário: Precificação desligada some do menu; Levantamentos, do mesmo módulo, fica', async () => {
        usuario = {
            ...VENDEDOR_SEM_ORCAMENTISTA,
            modulePermissions: {
                orcamentista: { can_view: true, can_edit: false },
                'menu:levantamentos-ia': { can_view: true, can_edit: false },
                'menu:orcamentos-ia': { can_view: false, can_edit: false },
            },
        } as typeof DONO
        const host = await montar(<Nav />)
        expect(host.querySelector(`a[href="${ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS}"]`)).not.toBeNull()
        expect(host.querySelector(`a[href="${ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}"]`)).toBeNull()
        await montar(<MobileMoreDrawer open onClose={() => {}} />)
        expect(drawer().querySelector(`a[href="${ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS}"]`)).not.toBeNull()
        expect(drawer().querySelector(`a[href="${ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}"]`)).toBeNull()
    })
})
