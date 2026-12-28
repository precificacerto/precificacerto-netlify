import { useMemo } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { Drawer } from 'antd'
import {
  SettingOutlined,
  CustomerServiceOutlined,
  LogoutOutlined,
} from '@ant-design/icons'
import { ROUTES } from '@/constants/routes'
import { monthObjects } from '@/constants/month'
import { useAuth } from '@/hooks/use-auth.hook'
import { usePermissions, MODULES, type ModuleKey } from '@/hooks/use-permissions.hook'
import { PERMISSIONS } from '@/shared/enums/permissions'
import { moduleVisibleForSegment } from '@/utils/segment-visibility'
import { SECOES_ESCONDIDAS_DO_SUPER_ADMIN } from '@/constants/secoes-escondidas-do-super-admin'
import { useSecaoDoOrcamentista } from '@/hooks/use-secao-do-orcamentista.hook'
import { iconeDoMenu, MESMO_ITEM_NO_CELULAR } from '@/constants/icones-do-menu'

type Props = {
  open: boolean
  onClose: () => void
}

type Item = {
  key: string
  label: string
  href?: string
  icon: React.ReactNode
  /** O RÓTULO do grupo, como aparece na tela. */
  section: string
  /**
   * A CHAVE da seção no menu desktop (`nav.component.tsx`) — obrigatória. É ela, e não o
   * rótulo, que se compara com `SECOES_ESCONDIDAS_DO_SUPER_ADMIN`. `'conta'` só existe aqui:
   * no desktop, esses itens moram no rodapé, não numa seção.
   */
  sectionKey: string
  adminOnly?: boolean
  /** Fora da lista, como no menu lateral: a rota existe e se abre por outro caminho. */
  hidden?: boolean
  superAdminOnly?: boolean
  hideForRepresentative?: boolean
  hideForSuperAdmin?: boolean
  module?: ModuleKey
  /** Só se desenha com a seção Atendimentos I.A. confirmada LIGADA pelo servidor. */
  exigeSecaoDoOrcamentista?: boolean
  onClick?: () => void
}

const MobileMoreDrawer = ({ open, onClose }: Props) => {
  const router = useRouter()
  const { logout, currentUser } = useAuth()
  const { isSuperAdmin, canView, canViewMenuItem } = usePermissions()

  const isAdmin = !!currentUser?.permissions?.find((p) => p === PERMISSIONS.ADMIN)
  const isRepresentative = !!currentUser?.permissions?.find((p) => p === PERMISSIONS.REPRESENTATIVE)
  // A MESMA pergunta do menu desktop, e a mesma resposta guardada (`use-secao-do-orcamentista.hook.ts`).
  const secaoDoOrcamentista = useSecaoDoOrcamentista(!isSuperAdmin && canView(MODULES.ORCAMENTISTA), currentUser?.uid)

  const handleSupport = () => {
    const url = `https://api.whatsapp.com/send?phone=555199114290&text=Ol%C3%A1%2C%20estou%20precisando%20de%20suporte%2C%20meu%20email%20%C3%A9%3A%20${currentUser?.email}`
    if (typeof window !== 'undefined') window.open(url, '_blank')
  }

  const items: Item[] = useMemo(() => {
    const now = new Date()
    const year = now.getFullYear()
    const monthShort = Object.values(monthObjects).find((m) => m.number === now.getMonth())?.short
    const cashierHref = `${ROUTES.CASHIER}/${year}/${monthShort}`

    return ([
    // Início
    { key: 'home', label: 'Home', href: ROUTES.DASHBOARD, icon: iconeDoMenu('home'), section: 'Início', sectionKey: 'geral' },
    { key: 'cashier', label: 'Caixa', href: cashierHref, icon: iconeDoMenu('cashier'), section: 'Início', sectionKey: 'geral', module: MODULES.CASH_FLOW },
    { key: 'cash-flow', label: 'Fluxo de Caixa', href: ROUTES.CASH_FLOW, icon: iconeDoMenu('cash-flow'), section: 'Início', sectionKey: 'geral', module: MODULES.CASH_FLOW },

    // ESTOQUE (02/12/2026): Componentes, Produtos e Custos Itens (este voltou à lista em 03/12/2026, quando o botão da tela saiu).
    { key: 'stock', label: 'Componentes', href: ROUTES.STOCK, icon: iconeDoMenu('stock'), section: 'Produção', sectionKey: 'estoque', module: MODULES.STOCK },
    { key: 'products', label: 'Produtos', href: ROUTES.PRODUCTS, icon: iconeDoMenu('products'), section: 'Produção', sectionKey: 'estoque', module: MODULES.PRODUCTS },
    // 07/12/2026 (dono do produto): a seção Cadastros sai do menu; Funcionários vai para Operacional e Serviços para Produção.
    { key: 'services', label: 'Serviços', href: ROUTES.SERVICES, icon: iconeDoMenu('services'), section: 'Produção', sectionKey: 'estoque', module: MODULES.SERVICES },
    { key: 'items', label: 'Custos Itens', href: ROUTES.ITEMS, icon: iconeDoMenu('items'), section: 'Produção', sectionKey: 'estoque', module: MODULES.ITEMS, hidden: true },
    // 03/12/2026 — DEMONSTRAÇÃO DE TELA, como no menu lateral.
    { key: 'movimentacoes', label: 'Movimentações', href: ROUTES.STOCK_MOVIMENTACOES, icon: iconeDoMenu('movimentacoes'), section: 'Produção', sectionKey: 'estoque', module: MODULES.STOCK },
    // 06/12/2026 (dono do produto): Relatórios em Estoque, como no menu lateral
    { key: 'relatorios-ia', label: 'Relatórios', href: ROUTES.ATENDIMENTOS_IA_RELATORIOS, icon: iconeDoMenu('relatorios-ia'), section: 'Produção', sectionKey: 'estoque', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true },
    // 24/12/2026 (dono do produto): o PCP no menu Produção, como no menu lateral
    // 26/12/2026: as telas trocaram de nome (o rótulo, o endereço e o módulo andam juntos), como no menu lateral
    // 27/12/2026 (dono do produto): o PCP sai do menu, como no menu lateral; a rota e o módulo continuam
    { key: 'pcp', label: 'PCP', href: ROUTES.PCP, icon: iconeDoMenu('pcp'), section: 'Produção', sectionKey: 'estoque', module: MODULES.PCP, hidden: true },
    // 24/12/2026 (dono do produto): os Pedidos de Compras para Produção, ao lado do PCP, como no menu lateral
    { key: 'orders', label: 'Pedidos', href: ROUTES.COMPRAS, icon: iconeDoMenu('orders'), section: 'Produção', sectionKey: 'estoque', module: MODULES.ORDERS },
    { key: 'clients', label: 'Clientes', href: ROUTES.CLIENTS, icon: iconeDoMenu('clients'), section: 'Clientes', sectionKey: 'clientes', module: MODULES.CUSTOMERS },

    // Comercial
    // Doc 29/07 (item 1.2.11): "Orçamentos" ocultado do menu Mais — já acessível na barra de navegação inferior (redundante).
    { key: 'compras-registro', label: 'Compras', href: ROUTES.COMPRAS_REGISTRO, icon: iconeDoMenu('compras-registro'), section: 'Compras', sectionKey: 'compras', module: MODULES.STOCK },
    // 04/12/2026 (dono do produto): Comercial na ordem Levantamentos, Precificação, Orçamentos, Vendas, Relatório de Vendas, Relatório de
    // Comissões (Relatórios foi para Estoque em 06/12/2026). Recorrência fica OCULTA (rota e permissão mantidas).
    { key: 'levantamentos-ia', label: 'Levantamentos', href: ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS, icon: iconeDoMenu('levantamentos-ia'), section: 'Comercial', sectionKey: 'comercial', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true },
    { key: 'orcamentos-ia', label: 'Precificação', href: ROUTES.ATENDIMENTOS_IA_ORCAMENTOS, icon: iconeDoMenu('orcamentos-ia'), section: 'Comercial', sectionKey: 'comercial', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true },
    { key: 'sales-report', label: 'Relatório de Vendas', href: ROUTES.SALES_REPORT, icon: iconeDoMenu('sales-report'), section: 'Comercial', sectionKey: 'comercial', module: MODULES.SALES_REPORT },
    // Correções de Menu V9 (item 2): "Relatório de Comissões" usa módulo próprio (restringível).
    { key: 'commissions-report', label: 'Comissões', href: '/relatorio-vendas?tab=COMMISSIONS', icon: iconeDoMenu('commissions-report'), section: 'Comercial', sectionKey: 'comercial', module: MODULES.COMMISSIONS_REPORT },
    { key: 'recurrence', label: 'Recorrência', href: ROUTES.RECURRENCE, icon: iconeDoMenu('recurrence'), section: 'Comercial', sectionKey: 'comercial', module: MODULES.RECURRENCE, hidden: true },

    // Financeiro
    { key: 'financial', label: 'Controle Financeiro', href: ROUTES.FINANCIAL_CONTROL, icon: iconeDoMenu('financial'), section: 'Financeiro', sectionKey: 'financeiro', module: MODULES.CASH_FLOW },
    { key: 'dfc', label: 'Análise Financeira', href: ROUTES.DFC, icon: iconeDoMenu('dfc'), section: 'Financeiro', sectionKey: 'financeiro', module: MODULES.DFC },
    { key: 'creditos-impostos', label: 'Créditos de impostos', href: ROUTES.CREDITOS_DE_IMPOSTOS, icon: iconeDoMenu('creditos-impostos'), section: 'Financeiro', sectionKey: 'financeiro', module: MODULES.CASH_FLOW },
    { key: 'commission', label: 'Comissão de Vendedor', href: ROUTES.COMMISSION, icon: iconeDoMenu('commission'), section: 'Financeiro', sectionKey: 'financeiro', module: MODULES.COMMISSION },
    // Correções de Menu V9 (item 6): "RT Comissões" pertence ao FINANCEIRO (alinhado ao desktop),
    // com módulo próprio (item 2).
    { key: 'rt-commission', label: 'RT Comissões', href: ROUTES.RT_COMMISSION, icon: iconeDoMenu('rt-commission'), section: 'Financeiro', sectionKey: 'financeiro', module: MODULES.RT_COMMISSION },

    // Fiscal (03/12/2026, demonstração de telas), como no desktop
    { key: 'fiscal-notas', label: 'Notas fiscais', href: ROUTES.FISCAL_NOTAS, icon: iconeDoMenu('fiscal-notas'), section: 'Fiscal', sectionKey: 'fiscal', module: MODULES.FISCAL },
    { key: 'fiscal-creditos', label: 'Créditos', href: ROUTES.FISCAL_CREDITOS, icon: iconeDoMenu('fiscal-creditos'), section: 'Fiscal', sectionKey: 'fiscal', module: MODULES.FISCAL },
    { key: 'fiscal-sped', label: 'SPED e arquivos', href: ROUTES.FISCAL_SPED, icon: iconeDoMenu('fiscal-sped'), section: 'Fiscal', sectionKey: 'fiscal', module: MODULES.FISCAL },
    { key: 'fiscal-configuracao', label: 'Configuração fiscal', href: ROUTES.FISCAL_CONFIGURACAO, icon: iconeDoMenu('fiscal-configuracao'), section: 'Fiscal', sectionKey: 'fiscal', module: MODULES.FISCAL },

    // Agendamentos — seção própria, PO 05/10/2026. Aqui o agrupamento é por RÓTULO, não por
    // chave como no desktop: são dois vocabulários para a mesma seção.
    // Correções de Menu V9 (item 7): "Agenda" removida daqui — já fica na barra inferior (sem
    // duplicar). Por isso Agendamentos nasce no mobile com UM item só, e isso é o esperado:
    // acrescentar "Agenda" aqui a duplicaria na tela.
    // 03/12/2026 (dono do produto): Agendamentos oculto do menu; o item fica, escondido.
    { key: 'reports', label: 'Relatório Agenda', href: ROUTES.REPORTS, icon: iconeDoMenu('reports'), section: 'Agendamentos', sectionKey: 'agendamentos', module: MODULES.REPORTS, hidden: true },

    // Operacional
    // 03/12/2026: a Conectividade antiga fica oculta, como no desktop
    { key: 'connectivity', label: 'Conectividade', href: ROUTES.CONNECTIVITY, icon: iconeDoMenu('connectivity'), section: 'Operacional', sectionKey: 'operacional', module: MODULES.CONNECTIVITY, hidden: true },
    // a Conectividade I.A. em OPERACIONAL desde 11/11/2026 (dono do produto), como no desktop
    { key: 'orcamentista', label: 'Conectividade I.A.', href: ROUTES.CONECTIVIDADE_IA, icon: iconeDoMenu('orcamentista'), section: 'Operacional', sectionKey: 'operacional', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true },
    { key: 'employees', label: 'Funcionários', href: ROUTES.EMPLOYEES, icon: iconeDoMenu('employees'), section: 'Operacional', sectionKey: 'operacional', adminOnly: true, module: MODULES.EMPLOYEES },
    // 03/12/2026 (dono do produto): o Agentes I.A. da conta fica dentro de Conectividade, como no desktop
    { key: 'setores-agentes', label: 'Agentes I.A.', href: ROUTES.AGENTES_IA_SETORES, icon: iconeDoMenu('setores-agentes'), section: 'Operacional', sectionKey: 'operacional', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true, hidden: true },
    // 03/12/2026, noite (dono do produto): Usuários sai do menu; rota mantida.
    { key: 'users', label: 'Usuários', href: ROUTES.USUARIOS, icon: iconeDoMenu('users'), section: 'Operacional', sectionKey: 'operacional', adminOnly: true, hideForSuperAdmin: true, hidden: true },

    // Super Admin
    // Atendimentos I.A. — a mesma seção do menu desktop (`nav.component.tsx`), com a mesma chave.
    // O Orçamentista é do TENANT e só com a seção ligada no servidor; os outros dois, do super admin.
    // as três seções da conta, nesta ordem (dono do produto, 11/11/2026)
    { key: 'super-ia-contas', label: 'Contas ligadas', href: ROUTES.SUPER_ADMIN_IA_CONTAS, icon: iconeDoMenu('super-ia-contas'), section: 'Agentes I.A.', sectionKey: 'atendimentos-ia', superAdminOnly: true },
    { key: 'super-ia-fornecedores', label: 'Catálogo', href: ROUTES.SUPER_ADMIN_IA_FORNECEDORES, icon: iconeDoMenu('super-ia-fornecedores'), section: 'Agentes I.A.', sectionKey: 'atendimentos-ia', superAdminOnly: true },
    { key: 'super-ia-valores-aproximados', label: 'Valores aproximados', href: ROUTES.SUPER_ADMIN_IA_VALORES_APROXIMADOS, icon: iconeDoMenu('super-ia-valores-aproximados'), section: 'Agentes I.A.', sectionKey: 'atendimentos-ia', superAdminOnly: true },
    { key: 'super-admin', label: 'Painel Super Admin', href: ROUTES.SUPER_ADMIN_PANEL, icon: iconeDoMenu('super-admin'), section: 'Super Admin', sectionKey: 'superadmin', superAdminOnly: true },
    { key: 'super-notifications', label: 'Notificações', href: ROUTES.SUPER_ADMIN_NOTIFICATIONS, icon: iconeDoMenu('super-notifications'), section: 'Super Admin', sectionKey: 'superadmin', superAdminOnly: true },
    { key: 'super-tenants', label: 'Tenants', href: ROUTES.SUPER_ADMIN_TENANTS, icon: iconeDoMenu('super-tenants'), section: 'Super Admin', sectionKey: 'superadmin', superAdminOnly: true },
    { key: 'super-users', label: 'Usuários', href: ROUTES.SUPER_ADMIN_USERS, icon: iconeDoMenu('super-users'), section: 'Super Admin', sectionKey: 'superadmin', superAdminOnly: true },
    { key: 'super-billing', label: 'Pagamentos', href: ROUTES.SUPER_ADMIN_BILLING, icon: iconeDoMenu('super-billing'), section: 'Super Admin', sectionKey: 'superadmin', superAdminOnly: true },
    { key: 'super-invites', label: 'Convites', href: ROUTES.SUPER_ADMIN_INVITES, icon: iconeDoMenu('super-invites'), section: 'Super Admin', sectionKey: 'superadmin', superAdminOnly: true },
    { key: 'super-cadastros', label: 'Cadastros', href: ROUTES.SUPER_ADMIN_CADASTROS, icon: iconeDoMenu('super-cadastros'), section: 'Super Admin', sectionKey: 'superadmin', superAdminOnly: true },
    { key: 'super-plans', label: 'Planos Expirando', href: ROUTES.SUPER_ADMIN_PLANS_EXPIRING, icon: iconeDoMenu('super-plans'), section: 'Super Admin', sectionKey: 'superadmin', superAdminOnly: true },

    // Conta
    // 07/12/2026 (dono do produto): Minha conta e Planos foram para dentro de Configurações (abas).
    { key: 'settings', label: 'Configurações', href: ROUTES.SETTINGS, icon: <SettingOutlined />, section: 'Conta', sectionKey: 'conta', adminOnly: true, hideForSuperAdmin: true },
    { key: 'support', label: 'Suporte', icon: <CustomerServiceOutlined />, section: 'Conta', sectionKey: 'conta', hideForSuperAdmin: true, onClick: handleSupport },
    { key: 'logout', label: 'Sair', icon: <LogoutOutlined />, section: 'Conta', sectionKey: 'conta', onClick: logout },
    ])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser])

  const visibleItems = items.filter((item) => {
    if (item.hidden) return false
    if (item.adminOnly && !isAdmin) return false
    if (item.superAdminOnly && !isSuperAdmin) return false
    if (item.hideForRepresentative && isRepresentative) return false
    if (item.hideForSuperAdmin && isSuperAdmin) return false
    if (item.exigeSecaoDoOrcamentista && !secaoDoOrcamentista) return false
    // POR SEÇÃO, com a MESMA lista do desktop (19/10/2026). Antes o drawer filtrava o super admin
    // só item a item, e `canView` devolve `true` para ele em todo módulo: os 18 itens de tenant
    // que ele via caíam todos no mesmo `router.replace` do `AuthGuard`. Não eram acesso, eram
    // porta que não abre. Fonte e história: `@/constants/secoes-escondidas-do-super-admin`.
    if (isSuperAdmin && SECOES_ESCONDIDAS_DO_SUPER_ADMIN.includes(item.sectionKey)) return false
    // Segmentação: Serviços só existe em Prestação de Serviços. Mesma função da tela de
    // Permissões de Acesso — paridade menu ↔ permissões por construção.
    if (!moduleVisibleForSegment(item.module, currentUser?.calcType)) return false
    // 07/12/2026 (dono do produto): a permissão é por ITEM do menu, a mesma chave do desktop.
    if (item.module && !canViewMenuItem(MESMO_ITEM_NO_CELULAR[item.key] ?? item.key, item.module)) return false
    return true
  })

  // 'Clientes' entra entre Cadastros e Comercial — a MESMA posição da seção no menu
  // desktop. A ordem é o que faz o usuário achar no celular o que ele vê no desktop.
  // 'Agentes I.A.' (antes 'Atendimentos I.A.', rótulo trocado em 26/10/2026) logo depois de 'Clientes' desde 21/10/2026, como no desktop.
  const sectionOrder = ['Início', 'Clientes', 'Comercial', 'Compras', 'Financeiro', 'Fiscal', 'Agendamentos', 'Operacional', 'Produção', 'Agentes I.A.', 'Super Admin', 'Conta']
  const grouped = sectionOrder
    .map((section) => ({ section, list: visibleItems.filter((i) => i.section === section) }))
    .filter((g) => g.list.length > 0)

  const handleItemClick = (item: Item) => {
    onClose()
    if (item.onClick) item.onClick()
    else if (item.href) router.push(item.href)
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      placement="bottom"
      height="85vh"
      title="Menu"
      className="pc-mobile-more-drawer"
      styles={{ body: { padding: 0 } }}
    >
      <div className="pc-mobile-more-drawer-content">
        {grouped.map((group) => (
          <div key={group.section} className="pc-mobile-more-section" data-section-key={group.list[0].sectionKey}>
            <h3 className="pc-mobile-more-section-title">{group.section}</h3>
            <div className="pc-mobile-more-grid">
              {group.list.map((item) => {
                const isLogout = item.key === 'logout'
                const className = `pc-mobile-more-item${isLogout ? ' danger' : ''}`
                if (item.href && !item.onClick) {
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className={className}
                      onClick={() => onClose()}
                    >
                      <span className="pc-mobile-more-item-icon">{item.icon}</span>
                      <span className="pc-mobile-more-item-label">{item.label}</span>
                    </Link>
                  )
                }
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={className}
                    onClick={() => handleItemClick(item)}
                  >
                    <span className="pc-mobile-more-item-icon">{item.icon}</span>
                    <span className="pc-mobile-more-item-label">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </Drawer>
  )
}

export { MobileMoreDrawer }
