/**
 * O ÍCONE DE CADA ITEM DO MENU (dono do produto, 06/12/2026): "os ícones estão tudo igual, cada um tem que ter o seu ícone, cada item do menu tem
 * que ter o seu". Um registro só, pela CHAVE do item, para o menu lateral (`nav.component.tsx`) e o menu do celular
 * (`mobile-more-drawer.component.tsx`): o mesmo item tem o mesmo ícone nos dois, e dois itens visíveis nunca repetem ícone (o teste
 * `menu-icone-proprio` confere). O celular usa duas chaves próprias para os mesmos itens: `cash-flow` (= `cashflow-overview`) e `financial`
 * (= `cashflow`). Os itens ocultos também têm o seu, para quando voltarem.
 */
import React from 'react'
import {
  AccountBookOutlined, ApartmentOutlined, AppstoreOutlined, AreaChartOutlined, AuditOutlined, BankOutlined, BellOutlined, BookOutlined,
  CalculatorOutlined, CalendarOutlined, ClockCircleOutlined, ContainerOutlined, ControlOutlined, DatabaseOutlined, DollarOutlined,
  ExperimentOutlined, FileTextOutlined, FileZipOutlined, FormOutlined, FundOutlined, HomeOutlined, IdcardOutlined, LineChartOutlined, LinkOutlined,
  MailOutlined, PercentageOutlined, ProfileOutlined, ProjectOutlined, QuestionCircleOutlined, ReconciliationOutlined, RobotOutlined, SafetyCertificateOutlined,
  ScheduleOutlined, SettingOutlined, SafetyOutlined, ShoppingCartOutlined, ShoppingOutlined, SolutionOutlined, StockOutlined, SwapOutlined,
  SyncOutlined, TeamOutlined, ToolOutlined, UnorderedListOutlined, UserOutlined, UserSwitchOutlined, UsergroupAddOutlined, WalletOutlined,
} from '@ant-design/icons'

export const ICONE_DO_MENU: Record<string, React.ComponentType> = {
  // Início
  home: HomeOutlined,
  // Cadastros
  services: ToolOutlined,
  employees: IdcardOutlined,
  // Clientes
  clients: TeamOutlined,
  // Comercial
  'levantamentos-ia': ProfileOutlined,
  'orcamentos-ia': CalculatorOutlined,
  budgets: FileTextOutlined,
  sales: DollarOutlined,
  'sales-report': LineChartOutlined,
  'commissions-report': PercentageOutlined,
  recurrence: SyncOutlined,
  // Compras
  orders: ShoppingCartOutlined,
  'compras-registro': ShoppingOutlined,
  // Estoque
  stock: DatabaseOutlined,
  products: AppstoreOutlined,
  movimentacoes: SwapOutlined,
  'relatorios-ia': AreaChartOutlined,
  pcp: ProjectOutlined,
  items: UnorderedListOutlined,
  production: ExperimentOutlined,
  // Financeiro
  'cashflow-overview': FundOutlined,
  'cash-flow': FundOutlined,
  cashier: WalletOutlined,
  cashflow: AccountBookOutlined,
  financial: AccountBookOutlined,
  dfc: StockOutlined,
  'creditos-impostos': SafetyOutlined,
  commission: SolutionOutlined,
  'rt-commission': AuditOutlined,
  // Fiscal
  'fiscal-notas': ContainerOutlined,
  'fiscal-creditos': ReconciliationOutlined,
  'fiscal-sped': FileZipOutlined,
  'fiscal-configuracao': ControlOutlined,
  // Agendamentos (ocultos)
  calendar: CalendarOutlined,
  reports: ScheduleOutlined,
  // Operacional
  orcamentista: RobotOutlined,
  connectivity: SettingOutlined,
  'setores-agentes': UsergroupAddOutlined,
  users: UserSwitchOutlined,
  // Super admin
  'super-ia-contas': LinkOutlined,
  'super-ia-fornecedores': BookOutlined,
  'super-ia-valores-aproximados': QuestionCircleOutlined,
  'super-admin': SafetyCertificateOutlined,
  'super-notifications': BellOutlined,
  'super-tenants': ApartmentOutlined,
  'super-users': UserOutlined,
  'super-billing': BankOutlined,
  'super-invites': MailOutlined,
  'super-cadastros': FormOutlined,
  'super-plans': ClockCircleOutlined,
}

/** As chaves que o celular usa para o mesmo item do menu lateral. */
export const MESMO_ITEM_NO_CELULAR: Record<string, string> = { 'cash-flow': 'cashflow-overview', financial: 'cashflow' }

/** O ícone do item, pela chave; sem registro, nada (o teste impede que um item visível fique sem). */
export function iconeDoMenu(chave: string): React.ReactNode {
  const Icone = ICONE_DO_MENU[chave]
  return Icone ? <Icone /> : null
}
