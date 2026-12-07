/**
 * RECORRÊNCIA OCULTA NO MENU (decisão do dono do produto, 05/12/2026).
 *
 * O item sai do menu desktop E da gaveta mobile, que são duas listas à mão
 * (`.claude/skills/construcao-acesso-e-menu`). A busca é pelo `href` que a rota
 * declara (`ROUTES.RECURRENCE`), não por texto solto, e cada caso tem o par
 * positivo — um item vizinho da mesma seção (Orçamentos no desktop, Pedidos na gaveta) continua lá — para não
 * passar por menu vazio.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { PERMISSIONS } from '@/shared/enums/permissions'
import { ROUTES } from '@/constants/routes'
import { Nav } from '@/components/layout/nav.component'
import { MobileMoreDrawer } from '@/components/layout/mobile-more-drawer.component'

// ── os contextos, mockados ────────────────────────────────────────────────────────────────
//
// `AUTH` é MUTÁVEL de propósito. A primeira versão deste arquivo remockava `use-auth.hook`
// com `jest.resetModules()` + `jest.doMock()` dentro do `describe`, e a suíte nem CARREGOU:
// `TypeError: Cannot read properties of null (reading 'useState')` — o reset recarregava o
// React e passavam a existir duas instâncias dele. Uma variável trocada entre casos resolve
// sem tocar no grafo de módulos.

// `permissions: [ADMIN]` NÃO é decoração: o Nav deriva `isAdmin` de
// `currentUser?.permissions?.find(v => v === PERMISSIONS.ADMIN)` (`nav.component.tsx:100`), e
// com a lista vazia o item "Usuários" (`adminOnly`) desaparecia — a asserção de Operacional
// passava por AUSÊNCIA do item, não por ele estar no lugar certo.
const CURRENT_USER = {
  id: 'u1', tenant_id: 't1', role: 'OWNER',
  is_super_admin: false, calcType: 'INDUSTRIALIZATION',
  permissions: [PERMISSIONS.ADMIN],
}

const AUTH = {
  currentUser: CURRENT_USER as Record<string, unknown>,
  isAdmin: true,
  isSuperAdmin: false,
  isRepresentative: false,
}

jest.mock('next/router', () => ({
  useRouter: () => ({ pathname: '/', query: {}, push: jest.fn(), asPath: '/' }),
}))
jest.mock('@/hooks/use-auth.hook', () => ({
  useAuth: () => ({
    get currentUser() { return AUTH.currentUser },
    get isAdmin() { return AUTH.isAdmin },
    get isSuperAdmin() { return AUTH.isSuperAdmin },
    get isRepresentative() { return AUTH.isRepresentative },
    logout: jest.fn(),
    hasPermission: () => true,
  }),
}))
// `canView`/`canEdit` liberando tudo: o que este arquivo mede é o AGRUPAMENTO, e um módulo
// escondido por permissão apagaria a linha e faria o caso passar por AUSÊNCIA.
jest.mock('@/hooks/use-permissions.hook', () => {
  const real = jest.requireActual('@/hooks/use-permissions.hook')
  // `isSuperAdmin` sai DAQUI, não de `useAuth` — é `usePermissions()` que o Nav desestrutura
  // (`nav.component.tsx:92`). Omiti-lo deixava o caso do super admin verde por `undefined`.
  return {
    ...real,
    usePermissions: () => ({
      canView: () => true,
      canEdit: () => true,
      canViewMenuItem: () => true, // 07/12/2026: a permissão é por item do menu
      isAdmin: true,
      get isSuperAdmin() { return AUTH.isSuperAdmin },
    }),
  }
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
// O encadeamento do supabase-js aceita qualquer ordem de `.select().eq().order()...`, então o
// mock devolve SEMPRE o mesmo objeto, que é thenable e também encadeável.
jest.mock('@/supabase/client', () => {
  const vazio: { data: unknown[]; error: unknown } = { data: [], error: null }
  const chain: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'neq', 'in', 'is', 'order', 'limit', 'range', 'filter',
                   'gte', 'lte', 'ilike', 'or', 'not']) chain[m] = () => chain
  chain.single = () => Promise.resolve(vazio)
  chain.maybeSingle = () => Promise.resolve(vazio)
  chain.then = (fn: (v: unknown) => unknown) => Promise.resolve(vazio).then(fn)
  return { supabase: { from: () => chain, auth: { getUser: () => Promise.resolve(vazio) } } }
})

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (q: string) => ({
    matches: false, media: q, onchange: null as ((e: unknown) => void) | null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }),
})

function renderIn(node: React.ReactElement) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  // createRoot do React 18 exige act para o render terminar; não é util da Testing Library.
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => { root.render(node) })
  return { container, unmount: () => { act(() => root.unmount()); container.remove() } }
}

const hrefs = (c: HTMLElement): string[] =>
  Array.from(c.querySelectorAll('a')).map((a) => a.getAttribute('href') || '')

describe('Recorrência oculta', () => {
  // Um caso vermelho não chega ao unmount: sem isto o texto do Nav vaza para o caso da gaveta.
  afterEach(() => { document.body.innerHTML = '' })

  it('menu desktop: sem link para a Recorrência, com Orçamentos presente', () => {
    const view = renderIn(<Nav />)
    expect(hrefs(view.container)).toContain(ROUTES.BUDGETS)
    expect(hrefs(view.container)).not.toContain(ROUTES.RECURRENCE)
    view.unmount()
  })

  it('gaveta mobile: sem o item Recorrência, com Pedidos presente (Orçamentos mora na barra inferior)', () => {
    const view = renderIn(<MobileMoreDrawer open onClose={() => {}} />)
    // A gaveta abre num portal: o texto mora no body, não no container.
    const texto = document.body.textContent || ''
    expect(texto).toContain('Pedidos')
    expect(texto).not.toContain('Recorrência')
    view.unmount()
  })
})
