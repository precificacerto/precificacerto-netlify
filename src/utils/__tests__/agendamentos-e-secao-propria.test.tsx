/**
 * AGENDAMENTOS — SEÇÃO PRÓPRIA, entre Financeiro e Operacional.
 *
 * Decisão do PO, 05/10/2026: OPERACIONAL fica só com Conectividade e Usuários. Agenda e
 * Relatório Agenda saem para uma seção nova, "Agendamentos", LOGO ABAIXO de Financeiro.
 *
 * É REALOCAÇÃO VISUAL: nenhuma rota muda, nenhuma chave de permissão é criada ou removida.
 *
 * >>> POR QUE ESTE ARQUIVO RENDERIZA, e não lê as constantes <<<
 *
 * A seção é declarada em TRÊS lugares, cada um num vocabulário próprio:
 *
 *   `nav.component.tsx` ................ por CHAVE   — `section: 'agendamentos'`
 *   `mobile-more-drawer.component.tsx` . por RÓTULO  — `section: 'Agendamentos'`
 *   `funcionarios/index.tsx` ........... por TÍTULO  — `title: 'Agendamentos'`
 *
 * Um caso que afirmasse a constante de um deles ficaria verde com os outros dois intactos —
 * e com a lista `sections` tendo a seção sem item nenhum dentro, porque a constante não diz
 * para onde os itens apontam. Daí a asserção ser sobre o DOM: os rótulos que o usuário lê,
 * na ordem em que ele os lê, e o item debaixo do cabeçalho certo.
 * (`teste-que-nao-exercita.md`, variante 3: afirmar passagem não é afirmar efeito.)
 *
 * >>> O QUE O PAR DISTINGUE <<<
 *
 * Afirmar só "Agendamentos existe" não distinguiria a seção nova POVOADA da seção nova VAZIA,
 * nem distinguiria "os dois itens saíram de Operacional" de "os dois itens foram DUPLICADOS".
 * Por isso cada caso afirma as DUAS seções ao mesmo tempo: o que entrou em uma saiu da outra.
 */

import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MODULES } from '@/hooks/use-permissions.hook'
import { PERMISSIONS } from '@/shared/enums/permissions'
import { ROUTES } from '@/constants/routes'
import { Nav } from '@/components/layout/nav.component'
import { MobileMoreDrawer } from '@/components/layout/mobile-more-drawer.component'
import Employees from '@/pages/funcionarios/index'
import { MODULOS_CONCEDIVEIS } from '@/hooks/use-permissions.hook'
import { CHAVES_DE_ITEM } from '@/constants/permissoes-do-menu'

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
      canViewMenuItem: () => true,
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

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (q: string) => ({
    matches: false, media: q, onchange: null as any,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }),
})

function renderIn(node: React.ReactElement) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => { root.render(node) })
  return { container, unmount: () => { act(() => root.unmount()); container.remove() } }
}

// ═════════════════════════════════════════════════════════════════════════════════════════
// O MENU DESKTOP
// ═════════════════════════════════════════════════════════════════════════════════════════

// `Nav` não recebe prop nenhuma (`nav.component.tsx:89`). A primeira versão passava
// `collapsed`/`onToggle`, e só o `tsc` apontou — o jest aceita prop a mais em silêncio.
function renderNav() {
  return renderIn(<Nav />)
}

/** Os cabeçalhos de seção, NA ORDEM do DOM. */
const cabecalhos = (c: HTMLElement): string[] =>
  Array.from(c.querySelectorAll('.nav-section-label')).map((e) => (e.textContent || '').trim())

/**
 * Os itens de cada seção, pelo DOM: dentro de `.nav-section`, o rótulo da seção e os links
 * que vêm depois dele. É o que o usuário vê — não a constante que o produz.
 */
function porSecao(c: HTMLElement): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const sec of Array.from(c.querySelectorAll('.nav-section'))) {
    const titulo = (sec.querySelector('.nav-section-label')?.textContent || '').trim()
    if (!titulo) continue
    out[titulo] = Array.from(sec.querySelectorAll('a'))
      .map((a) => (a.textContent || '').trim())
      .filter((t) => t.length > 0)
  }
  return out
}

describe('1. MENU DESKTOP — a seção existe, POVOADA, e no lugar certo', () => {
  const r = renderNav()
  const secoes = porSecao(r.container)
  const ordem = cabecalhos(r.container)
  afterAll(() => r.unmount())

  it('>>> 03/12/2026: "Agendamentos" está OCULTO do menu, e o Fiscal entrou com os três itens <<<', () => {
    // Decisão do dono do produto de 03/12/2026 ("Agendamentos a gente vai ocultar do menu"). Até essa data este caso afirmava
    // Agenda e Relatório Agenda sob "Agendamentos" (05/10/2026): não era defeito, a regra mudou (`decisao-sob-regra-da-epoca.md`).
    expect(secoes['Agendamentos']).toBeUndefined()
    expect(secoes['Fiscal']).toEqual(['Notas fiscais', 'Créditos', 'SPED e arquivos', 'Configuração fiscal'])
  })

  it('>>> e SAÍRAM de "Operacional", que fica com Conectividade e Usuários <<<', () => {
    // O PAR. Sem ele, duplicar os dois itens nas duas seções passaria verde.
    // 03/12/2026, à tarde: a Conectividade antiga (agenda) também ficou oculta; sem a seção I.A. ligada, Operacional ficava só com Usuários.
    // 03/12/2026, noite (dono do produto): Usuários também saiu do menu — sem a seção I.A., Operacional fica VAZIA e não aparece.
    // 07/12/2026 (dono do produto): Cadastros saiu do menu e Funcionários foi para Operacional, que volta a aparecer com ele (`decisao-sob-regra-da-epoca.md`)
    expect(secoes['Operacional']).toEqual(['Funcionários'])
    expect(Object.values(secoes).flat()).not.toContain('Usuários')
    expect(Object.values(secoes).flat()).not.toContain('Agenda')
    expect(Object.values(secoes).flat()).not.toContain('Relatório Agenda')
  })

  it('>>> "Fiscal" vem DEPOIS de "Financeiro" e ANTES de "Operacional" (03/12/2026; era "Agendamentos") <<<', () => {
    const iFin = ordem.indexOf('Financeiro')
    const iAge = ordem.indexOf('Fiscal')
    const iOpe = ordem.indexOf('Operacional')
    expect(iFin).toBeGreaterThanOrEqual(0)
    // `+ 1` e não `>`: "logo abaixo de Financeiro" é a redação do comando, e um `>` ficaria
    // verde com a seção no fim da lista.
    expect(iAge).toBe(iFin + 1)
    // 03/12/2026, noite: sem a seção I.A., Operacional não aparece (Usuários saiu do menu) — Fiscal é o último
    // 07/12/2026 (dono do produto): a seção Estoque passa a chamar-se Produção, depois de Operacional; e 07/12/2026 (dono do produto): Cadastros saiu do menu e Funcionários foi para Operacional, que volta a aparecer com ele (`decisao-sob-regra-da-epoca.md`)
    expect(iOpe).toBe(iAge + 1)
    expect(ordem.slice(-3)).toEqual(['Fiscal', 'Operacional', 'Produção'])
  })

  it('a ordem completa dos cabeçalhos é a do comando', () => {
    /*
      "CLIENTES" ENTROU EM 15/10/2026, entre Cadastros e Comercial.

      Esta asserção NÃO cegou como as duas de extração da etapa anterior: ela afirmava a
      ordem correta sob a regra da época, e a regra mudou — Clientes deixou de ser item de
      Cadastros e virou seção própria, porque a ficha do cliente tem cabeçalho de indicadores
      e abas. `decisao-sob-regra-da-epoca.md`: datar antes de nomear, e o valor antigo não
      era defeito.

      A ordem segue afirmada por extenso de propósito. Afirmar só a presença deixaria a seção
      nova entrar no fim da lista sem vermelho, e a posição é o que faz o usuário achar
      Clientes onde ele espera — a mesma razão de `>>> "Agendamentos" vem DEPOIS de
      "Financeiro" <<<` acima.
    */
    expect(ordem).toEqual([
      // 03/12/2026 (dono do produto): Cadastros, Clientes, Comercial, Estoque, Compras, Financeiro…
      // …e 03/12/2026 de novo: Fiscal depois de Financeiro; Agendamentos oculto.
      // …e 03/12/2026, noite: Usuários saiu do menu; sem a seção I.A. ligada, Operacional fica vazia e não aparece.
      // 04/12/2026: ordem alfabética (Compras antes de Estoque)
      // 07/12/2026 (dono do produto): a seção Estoque passa a chamar-se Produção e vai para o lugar alfabético, depois de Operacional (`decisao-sob-regra-da-epoca.md`)
      // 07/12/2026 (dono do produto): Cadastros saiu do menu e Funcionários foi para Operacional, que volta a aparecer com ele (`decisao-sob-regra-da-epoca.md`)
      'Clientes', 'Comercial', 'Compras', 'Financeiro', 'Fiscal', 'Operacional', 'Produção',
    ])
  })

  it('NENHUMA rota mudou — os dois itens continuam declarados, ESCONDIDOS, apontando para onde apontavam', () => {
    // Ocultar é visual (03/12/2026): o item fica no menu com `hidden: true`, a mesma rota e o mesmo módulo de permissão.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lê a fonte do menu, como o caso do fim desta suíte
    const src = require('fs').readFileSync(require('path').join(process.cwd(), 'src/components/layout/nav.component.tsx'), 'utf8')
    expect(src).toMatch(/key: 'calendar', label: 'Agenda', icon: 'calendar', href: ROUTES\.SCHEDULE, section: 'agendamentos', module: MODULES\.AGENDA, hidden: true/)
    expect(src).toMatch(/key: 'reports', label: 'Relatório Agenda', icon: 'bar-chart', href: ROUTES\.REPORTS, section: 'agendamentos', module: MODULES\.REPORTS, hidden: true/)
    expect(ROUTES.SCHEDULE).toBe('/agenda')
  })
})

describe('2. SUPER ADMIN — a seção nova é escondida dele, como as outras de usuário', () => {
  it('>>> Agendamentos NÃO aparece para super admin <<<', () => {
    /*
      `sectionsToHideForSuperAdmin` é por SEÇÃO. Antes de 05/10/2026 os dois itens viviam em
      `operacional`, que já estava na lista — criar a seção sem acrescentá-la ali daria ao
      super admin uma aba de usuário que ele nunca viu. É o furo que este caso fecha.
    */
    AUTH.currentUser = { ...CURRENT_USER, is_super_admin: true }
    AUTH.isSuperAdmin = true
    const r = renderNav()
    try {
      const ordem = cabecalhos(r.container)
      expect(ordem).not.toContain('Agendamentos')
      // O PAR: Operacional também não aparece, e é por isso que a nova tinha de entrar junto.
      expect(ordem).not.toContain('Operacional')
      // E o que ele VÊ continua lá — senão este caso passaria por tela vazia.
      expect(ordem).toContain('Super Admin')
    } finally {
      r.unmount()
      AUTH.currentUser = CURRENT_USER
      AUTH.isSuperAdmin = false
    }
  })
})

// ═════════════════════════════════════════════════════════════════════════════════════════
// O MENU MOBILE — vocabulário de RÓTULO, e UM item só, de propósito
// ═════════════════════════════════════════════════════════════════════════════════════════

describe('3. MENU MOBILE — a seção existe com Relatório Agenda, e Agenda NÃO é duplicada', () => {
  const r = renderIn(<MobileMoreDrawer open onClose={() => {}} />)
  afterAll(() => r.unmount())

  /** Os blocos do drawer: cabeçalho de seção → rótulos abaixo dele, pela ordem do DOM. */
  function blocos(c: HTMLElement): { titulos: string[]; porTitulo: Record<string, string[]> } {
    // 03/12/2026: só o texto DO DRAWER (até "Sair", o último item). O corpo inteiro traz também a tela de Permissões montada pelo bloco 4,
    // com "Agendamentos" lá — e a seção oculta do drawer apareceria como se estivesse nele (`instrumento-que-nao-enxerga.md`).
    const corpo = (c.ownerDocument?.body.textContent || '')
    const texto = corpo.slice(0, corpo.indexOf('Sair') + 'Sair'.length)
    const ORDEM = ['Início', 'Cadastros', 'Comercial', 'Financeiro', 'Fiscal', 'Agendamentos', 'Operacional', 'Produção', 'Super Admin', 'Conta']
    const titulos = ORDEM.filter((t) => texto.includes(t))
    // Os rótulos vivem em elementos de item; o recorte por posição do cabeçalho no texto é o
    // que permite dizer QUAL seção contém QUAL item sem depender da estrutura de classes.
    const porTitulo: Record<string, string[]> = {}
    for (let i = 0; i < titulos.length; i++) {
      const ini = texto.indexOf(titulos[i])
      const fim = i + 1 < titulos.length ? texto.indexOf(titulos[i + 1], ini + 1) : texto.length
      porTitulo[titulos[i]] = [texto.slice(ini + titulos[i].length, fim)]
    }
    return { titulos, porTitulo }
  }

  it('>>> 03/12/2026: "Agendamentos" sumiu do drawer, e "Fiscal" aparece entre Financeiro e Operacional <<<', () => {
    const { titulos } = blocos(r.container)
    expect(titulos).not.toContain('Agendamentos')
    const iFin = titulos.indexOf('Financeiro')
    const iAge = titulos.indexOf('Fiscal')
    const iOpe = titulos.indexOf('Operacional')
    expect(iAge).toBeGreaterThanOrEqual(0)
    expect(iAge).toBe(iFin + 1)
    // 03/12/2026, noite: Usuários saiu do menu; 07/12/2026 (dono do produto): Cadastros saiu do menu e Funcionários foi para Operacional, que volta a aparecer com ele (`decisao-sob-regra-da-epoca.md`)
    expect(iOpe).toBe(iAge + 1)
  })

  it('>>> com as três telas do Fiscal dentro, e Relatório Agenda em lugar nenhum <<<', () => {
    const { porTitulo } = blocos(r.container)
    expect(porTitulo['Fiscal'].join()).toContain('Notas fiscais')
    expect(porTitulo['Fiscal'].join()).toContain('Configuração fiscal')
    expect(Object.values(porTitulo).join()).not.toContain('Relatório Agenda')
    // 07/12/2026 (dono do produto): Cadastros saiu do menu e Funcionários foi para Operacional, que volta a aparecer com ele (`decisao-sob-regra-da-epoca.md`)
    expect(porTitulo['Operacional']).toEqual(['Funcionários'])
    expect(Object.values(porTitulo).join()).not.toContain('Usuários')
    expect(Object.values(porTitulo).join()).not.toContain('Conectividade')
  })

  it('e "Agenda" NÃO entrou no drawer — ela segue só na barra inferior', () => {
    // Decisão de 05/10/2026, herdada do item 7 das Correções de Menu V9.
    const { porTitulo } = blocos(r.container)
    expect(Object.values(porTitulo).join().replace(/Relatório Agenda/g, '')).not.toContain('Agenda')
  })
})

// ═════════════════════════════════════════════════════════════════════════════════════════
// PERMISSÕES DE ACESSO — a MESMA ordem do menu
// ═════════════════════════════════════════════════════════════════════════════════════════

describe('4. PERMISSÕES — Agenda e Relatório Agenda sob "Agendamentos", antes de Operacional', () => {
  function renderPermissoes() {
    const r = renderIn(<Employees />)
    // O bloco de Permissões vive no Drawer de "Novo Funcionário" — sem abrir, não há DOM.
    const botao = Array.from(r.container.querySelectorAll('button'))
      .find((b) => (b.textContent || '').includes('Novo Funcionário'))
    expect(botao).toBeTruthy()
    act(() => { (botao as HTMLButtonElement).click() })
    return r
  }

  const r = renderPermissoes()
  afterAll(() => r.unmount())

  /** O texto do painel de permissões, do cabeçalho em diante. */
  const painel = (): string => {
    const t = document.body.textContent || ''
    const i = t.indexOf('Permissões de Acesso')
    expect(i).toBeGreaterThanOrEqual(0)
    return t.slice(i)
  }

  // 07/12/2026 (dono do produto): Permissões de Acesso mostram o MENU à vista, item a item; Agenda e Relatório Agenda estão ocultos no menu desde 03/12/2026 e saíram da tela (a linha gravada deles é preservada) — `decisao-sob-regra-da-epoca.md`
  it('>>> "Agendamentos", Agenda e Relatório Agenda não aparecem: estão ocultos no menu <<<', () => {
    const t = painel()
    expect(t).not.toContain('Agendamentos')
    expect(t).not.toContain('Relatório Agenda')
    expect(document.querySelector('[data-secao-da-permissao="Agendamentos"]')).toBeNull()
    expect(document.querySelector('[data-secao-da-permissao="Operacional"]')).not.toBeNull()
  })

  it('>>> e "Operacional" fica só com Conectividade <<<', () => {
    const t = painel()
    const bloco = t.slice(t.indexOf('Operacional'))
    expect(bloco).toContain('Conectividade')
    expect(bloco).not.toContain('Relatório Agenda')
  })

  // 07/12/2026 (dono do produto): "a premissa da permissão é por seção do menu... tudo que contém dentro dele fica pré-acionado".
  it('>>> escolher no rótulo da seção pré-aciona todos os itens dela, e só os dela <<<', () => {
    const cab = (t: string) => document.querySelector(`[data-secao-da-permissao="${t}"]`) as HTMLElement
    const marcados = (t: string) => Array.from(cab(t).parentElement!.querySelectorAll('.ant-radio-button-wrapper-checked'))
      .filter((w) => !cab(t).contains(w)).map((w) => (w.textContent || '').trim())
    const escolher = (t: string, rotulo: string) => {
      const w = Array.from(cab(t).querySelectorAll('.ant-radio-button-wrapper')).find((x) => (x.textContent || '').trim() === rotulo)!
      act(() => { (w.querySelector('input') as HTMLInputElement).click() })
    }
    expect(cab('Financeiro')).toBeTruthy()
    const antesComercial = marcados('Comercial')
    escolher('Financeiro', 'Editar')
    const fin = marcados('Financeiro')
    expect(fin.length).toBeGreaterThan(1)
    expect(new Set(fin)).toEqual(new Set(['Editar']))
    expect(cab('Financeiro').querySelector('.ant-radio-button-wrapper-checked')?.textContent?.trim()).toBe('Editar')
    expect(marcados('Comercial')).toEqual(antesComercial)
    escolher('Financeiro', 'Visualizar')
    expect(new Set(marcados('Financeiro'))).toEqual(new Set(['Visualizar']))
  })

  // 07/12/2026 (dono do produto): cada item do menu tem a sua escolha; ao salvar, o módulo dividido vem dos itens dele.
  it('>>> salvar manda o item e o módulo derivado: só Levantamentos visível => orcamentista só visualizar <<<', async () => {
    const linha = (rotulo: string) => Array.from(document.querySelectorAll('[data-secao-da-permissao="Comercial"] ~ div'))
      .find((l) => (l.querySelector('span')?.textContent || '').trim() === rotulo) as HTMLElement
    const clicar = (el: Element, rotulo: string) => {
      const w = Array.from(el.querySelectorAll('.ant-radio-button-wrapper')).find((x) => (x.textContent || '').trim() === rotulo)!
      act(() => { (w.querySelector('input') as HTMLInputElement).click() })
    }
    clicar(document.querySelector('[data-secao-da-permissao="Comercial"]')!, 'Não ver')
    clicar(linha('Levantamentos'), 'Visualizar')
    for (const [id, v] of [['name', 'Ana Teste'], ['email', 'ana@x.com']] as const) {
      const input = document.querySelector(`input#${id}`) as HTMLInputElement
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      act(() => { set.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })) })
    }
    const corpos: Record<string, unknown>[] = []
    const antes = globalThis.fetch
    ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string, init?: { body?: string }) => {
      if (String(url).includes('/api/employees/save')) corpos.push(JSON.parse(init?.body ?? '{}'))
      return { ok: true, status: 200, json: async () => ({ success: true, employee: { id: 'e1' } }) }
    })
    try {
      const salvar = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === 'Salvar') as HTMLButtonElement
      // eslint-disable-next-line testing-library/no-unnecessary-act -- deixa a validação do formulário assentar
      await act(async () => { salvar.click(); await new Promise((r) => setTimeout(r, 50)) })
    } finally {
      ;(globalThis as { fetch: unknown }).fetch = antes
    }
    expect(corpos).toHaveLength(1)
    const mp = corpos[0].modulePermissions as Record<string, { can_view: boolean; can_edit: boolean }>
    expect(mp['menu:levantamentos-ia']).toEqual({ can_view: true, can_edit: false })
    expect(mp['menu:orcamentos-ia']).toEqual({ can_view: false, can_edit: false })
    expect(mp.orcamentista).toEqual({ can_view: true, can_edit: false })
    expect(mp.budgets).toEqual({ can_view: false, can_edit: false })
  })

  it('>>> o CONJUNTO de chaves de permissão é IDÊNTICO ao de antes <<<', () => {
    /*
      As 21 chaves de `use-permissions.hook.ts`, escritas por extenso. O comando é explícito:
      "Se o conjunto mudar, você quebrou permissão". Afirmar a CONTAGEM não bastaria — trocar
      uma chave por outra manteria 21.
    */
    // 07/12/2026: a tela passou a guardar `ALL_PERM_KEYS = MODULOS_CONCEDIVEIS` (a lista vem do hook, não mais de
    // `PERMISSION_SECTIONS`, que saiu). A ASSERÇÃO do conjunto de módulos não muda; as chaves NOVAS são só as de item (`menu:…`).
    const src = require('fs').readFileSync(
      require('path').join(process.cwd(), 'src/pages/funcionarios/index.tsx'), 'utf8')
    expect(src).toContain('const ALL_PERM_KEYS: string[] = MODULOS_CONCEDIVEIS')
    const chaves = [...MODULOS_CONCEDIVEIS]
    expect([...chaves].sort()).toEqual([
      // 03/12/2026: entrou `fiscal`, no mesmo commit em que a seção Fiscal entrou no menu. 24/12/2026: entrou `pcp`, idem (menu Produção).
      'agenda', 'budgets', 'cash_flow', 'cashier', 'commission', 'commissions_report',
      'connectivity', 'customers', 'dfc', 'employees', 'fiscal', 'home', 'items', 'orcamentista', 'orders', 'pcp', 'products',
      'recurrence', 'reports', 'rt_commission', 'sales', 'sales_report', 'services', 'stock',
    ])
    // E todas elas são módulos declarados no hook — nenhuma inventada por esta rodada.
    const modulos = Object.values(MODULES as Record<string, string>)
    for (const k of chaves) expect(modulos).toContain(k)
    // As chaves de item, por extenso: só os itens que DIVIDEM o módulo com outro item do menu.
    expect([...CHAVES_DE_ITEM].sort()).toEqual([
      // 28/12/2026: entrou `menu:creditos-impostos` (Financeiro › Créditos de impostos, o terceiro item do módulo `cash_flow`).
      'menu:cashflow', 'menu:cashflow-overview', 'menu:compras-registro', 'menu:creditos-impostos', 'menu:fiscal-configuracao', 'menu:fiscal-creditos',
      'menu:fiscal-notas', 'menu:fiscal-sped', 'menu:levantamentos-ia', 'menu:movimentacoes', 'menu:orcamentista',
      'menu:orcamentos-ia', 'menu:relatorios-ia', 'menu:stock',
    ])
  })
})
