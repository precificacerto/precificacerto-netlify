import { useState, useCallback, useMemo } from 'react'
import { useRouter } from 'next/router'
import Image from 'next/image'
import Link from 'next/link'
import { Tooltip } from 'antd'
import {
  HomeOutlined,
  BarChartOutlined,
  WalletOutlined,
  UnorderedListOutlined,
  AppstoreOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  FundOutlined,
  CalendarOutlined,
  PieChartOutlined,
  CustomerServiceOutlined,
  SettingOutlined,
  TeamOutlined,
  LogoutOutlined,
  UserOutlined,
  ShoppingOutlined,
  IdcardOutlined,
  DownOutlined,
  RightOutlined,
  ToolOutlined,
  SafetyCertificateOutlined,
  BankOutlined,
  MailOutlined,
  ClockCircleOutlined,
  BellOutlined,
  RobotOutlined,
} from '@ant-design/icons'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/use-auth.hook'
import { usePermissions, MODULES, type ModuleKey } from '@/hooks/use-permissions.hook'
import { PERMISSIONS } from '@/shared/enums/permissions'
import { monthObjects } from '@/constants/month'
import { moduleVisibleForSegment } from '@/utils/segment-visibility'
import { SECOES_ESCONDIDAS_DO_SUPER_ADMIN } from '@/constants/secoes-escondidas-do-super-admin'
import { useSecaoDoOrcamentista } from '@/hooks/use-secao-do-orcamentista.hook'
import { iconeDoMenu } from '@/constants/icones-do-menu'

const iconMap: Record<string, React.ReactNode> = {
  home: <HomeOutlined />,
  dashboard: <BarChartOutlined />,
  wallet: <WalletOutlined />,
  'unordered-list': <UnorderedListOutlined />,
  appstore: <AppstoreOutlined />,
  database: <DatabaseOutlined />,
  'file-text': <FileTextOutlined />,
  fund: <FundOutlined />,
  calendar: <CalendarOutlined />,
  'bar-chart': <PieChartOutlined />,
  'customer-service': <CustomerServiceOutlined />,
  setting: <SettingOutlined />,
  team: <TeamOutlined />,
  shopping: <ShoppingOutlined />,
  idcard: <IdcardOutlined />,
  tool: <ToolOutlined />,
  'super-admin': <SafetyCertificateOutlined />,
  'super-tenants': <TeamOutlined />,
  'super-users': <UserOutlined />,
  'super-billing': <BankOutlined />,
  'super-invites': <MailOutlined />,
  'super-cadastros': <ClockCircleOutlined />,
  'super-plans': <ClockCircleOutlined />,
  'super-notifications': <BellOutlined />,
  robot: <RobotOutlined />,
}

interface NavItemConfig {
  key: string
  label: string
  icon: string
  href: string
  section?: string
  adminOnly?: boolean
  superAdminOnly?: boolean
  hideForRepresentative?: boolean
  hideForSuperAdmin?: boolean
  hidden?: boolean
  external?: boolean
  module?: ModuleKey
  /** Só se desenha com a seção Atendimentos I.A. confirmada LIGADA pelo servidor. */
  exigeSecaoDoOrcamentista?: boolean
}

interface SectionConfig {
  key: string
  label: string
  collapsible: boolean
}

const Nav = () => {
  const router = useRouter()
  const { logout, currentUser } = useAuth()
  const { isSuperAdmin, canView, canViewMenuItem } = usePermissions()

  const currentDate = new Date()
  const currentYear = currentDate.getFullYear()
  const currentMonth = Object.values(monthObjects).find(
    (month) => month.number === currentDate.getMonth()
  )?.short

  const isAdmin = currentUser?.permissions?.find((value) => value === PERMISSIONS.ADMIN)
  const isRepresentative = currentUser?.permissions?.find(
    (value) => value === PERMISSIONS.REPRESENTATIVE
  )
  // O SERVIDOR decide se a seção Atendimentos I.A. está ligada para a conta; o menu só pergunta
  // quando o item poderia aparecer (não é super admin, e tem a permissão do módulo).
  const secaoDoOrcamentista = useSecaoDoOrcamentista(!isSuperAdmin && canView(MODULES.ORCAMENTISTA), currentUser?.uid)

  const navigationItems: NavItemConfig[] = [
    { key: 'home', label: 'Home', icon: 'dashboard', href: ROUTES.DASHBOARD, section: 'geral', module: MODULES.HOME },
    // ESTOQUE é seção desde 02/12/2026 (dono do produto): Componentes (a tela de Estoque, com os componentes dos fornecedores por
    // categoria e cor) e Produtos (Produção, Tipologias e os produtos cadastrados); Custos Itens volta à lista (03/12/2026: o botão da
    // tela saiu, e o item não pode ficar sem caminho). Os módulos não mudam; a seção 'Estoque' de Permissões de Acesso tem os mesmos três.
    { key: 'stock', label: 'Componentes', icon: 'database', href: ROUTES.STOCK, section: 'estoque', module: MODULES.STOCK },
    { key: 'products', label: 'Produtos', icon: 'appstore', href: ROUTES.PRODUCTS, section: 'estoque', module: MODULES.PRODUCTS },
    // 07/12/2026 (dono do produto): a seção Cadastros sai do menu; Funcionários vai para Operacional e Serviços para Produção.
    { key: 'services', label: 'Serviços', icon: 'tool', href: ROUTES.SERVICES, section: 'estoque', module: MODULES.SERVICES },
    // 03/12/2026: Custos Itens virou aba de Estoque › Produtos (antes de Produtos cadastrados); o item fica fora da lista, a rota continua.
    { key: 'items', label: 'Custos Itens', icon: 'unordered-list', href: ROUTES.ITEMS, section: 'estoque', module: MODULES.ITEMS, hidden: true },
    // 03/12/2026 — DEMONSTRAÇÃO DE TELA (nada é gravado): Movimentações, Compras e Setores dos agentes, para ver o organograma.
    { key: 'movimentacoes', label: 'Movimentações', icon: 'fund', href: ROUTES.STOCK_MOVIMENTACOES, section: 'estoque', module: MODULES.STOCK },
    // 06/12/2026 (dono do produto): "Relatórios sai do comercial e vai para o menu estoque"; e só a Conectividade I.A. leva "I.A." no menu
    { key: 'relatorios-ia', label: 'Relatórios', icon: 'bar-chart', href: ROUTES.ATENDIMENTOS_IA_RELATORIOS, section: 'estoque', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true },
    // 24/12/2026 (dono do produto): "uma seção chamada PCP, Programa de Controle de Produção. Que vai ficar dentro da seção Menu Produção, PCP."
    // 26/12/2026 (dono do produto): as duas telas trocaram de nome; o rótulo, o endereço e o módulo andam juntos — PCP é a agenda do dia
    // (/producao/pcp, módulo `pcp`) e Pedidos é o quadro do material por obra (/producao/pedidos, módulo `orders`).
    // 27/12/2026 (dono do produto): "Vamos ocultar o PCP do menu." O item fica (escondido); a rota /producao/pcp e o módulo `pcp` continuam.
    { key: 'pcp', label: 'PCP', icon: 'project', href: ROUTES.PCP, section: 'estoque', module: MODULES.PCP, hidden: true },
    // 03/12/2026: PEDIDOS saiu de Comercial e foi para COMPRAS. 24/12/2026 (dono do produto): a demonstração virou os PEDIDOS DE COMPRA reais
    // (um por venda efetivada, as categorias em colunas) e "vamos jogar as seções do menu compras (pedidos) dentro do menu produção" — ao lado
    // do PCP. A chave e o módulo (`orders`) continuam os de antes. A página antiga (/pedidos, o pedido de VENDA da tabela `orders`) fica, fora do menu.
    { key: 'orders', label: 'Pedidos', icon: 'shopping', href: ROUTES.COMPRAS, section: 'estoque', module: MODULES.ORDERS },
    { key: 'production', label: 'Produção', icon: 'tool', href: ROUTES.PRODUCTION, section: 'estoque', module: MODULES.STOCK, hidden: true },
    { key: 'clients', label: 'Clientes', icon: 'team', href: ROUTES.CLIENTS, section: 'clientes', module: MODULES.CUSTOMERS },

    // 04/12/2026 (dono do produto): Comercial na ordem Levantamentos, Precificação, Orçamentos, Vendas, Relatório de Vendas, Relatório de
    // Comissões (e Relatórios I.A. logo depois). Recorrência fica OCULTA (rota e permissão mantidas).
    { key: 'levantamentos-ia', label: 'Levantamentos', icon: 'file-text', href: ROUTES.ATENDIMENTOS_IA_LEVANTAMENTOS, section: 'comercial', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true },
    { key: 'orcamentos-ia', label: 'Precificação', icon: 'file-text', href: ROUTES.ATENDIMENTOS_IA_ORCAMENTOS, section: 'comercial', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true },
    { key: 'budgets', label: 'Orçamentos', icon: 'file-text', href: ROUTES.BUDGETS, section: 'comercial', module: MODULES.BUDGETS },
    { key: 'compras-registro', label: 'Compras', icon: 'shopping', href: ROUTES.COMPRAS_REGISTRO, section: 'compras', module: MODULES.STOCK },
    { key: 'sales', label: 'Vendas', icon: 'shopping', href: ROUTES.SALES, section: 'comercial', module: MODULES.SALES },
    { key: 'sales-report', label: 'Relatório de Vendas', icon: 'bar-chart', href: ROUTES.SALES_REPORT, section: 'comercial', module: MODULES.SALES_REPORT },
    // Doc 29/07 (item 3.3): "Relatório de Comissões" vira sessão própria no menu COMERCIAL.
    // Correções de Menu V9 (item 2): usa módulo próprio para ser restringível por funcionário.
    { key: 'commissions-report', label: 'Comissões', icon: 'idcard', href: '/relatorio-vendas?tab=COMMISSIONS', section: 'comercial', module: MODULES.COMMISSIONS_REPORT },
    { key: 'recurrence', label: 'Recorrência', icon: 'calendar', href: ROUTES.RECURRENCE, section: 'comercial', module: MODULES.RECURRENCE, hidden: true },

    { key: 'cashflow-overview', label: 'Fluxo de Caixa', icon: 'fund', href: ROUTES.CASH_FLOW, section: 'financeiro', hideForRepresentative: true, module: MODULES.CASH_FLOW },
    {
      key: 'cashier',
      label: 'Caixa',
      icon: 'wallet',
      href: `${ROUTES.CASHIER}/${currentYear}/${currentMonth}`,
      section: 'financeiro',
      hideForRepresentative: true,
      module: MODULES.CASHIER,
    },
    { key: 'cashflow', label: 'Controle Financeiro', icon: 'shopping', href: ROUTES.FINANCIAL_CONTROL, section: 'financeiro', module: MODULES.CASH_FLOW },
    { key: 'dfc', label: 'Análise Financeira', icon: 'fund', href: ROUTES.DFC, section: 'financeiro', module: MODULES.DFC },
    // 28/12/2026 (dono do produto): a tela "Créditos de impostos" (o livro de créditos por mês × tributo), no Financeiro, com o módulo do Fluxo de Caixa
    { key: 'creditos-impostos', label: 'Créditos de impostos', icon: 'bar-chart', href: ROUTES.CREDITOS_DE_IMPOSTOS, section: 'financeiro', module: MODULES.CASH_FLOW },
    { key: 'commission', label: 'Comissão de Vendedor', icon: 'idcard', href: ROUTES.COMMISSION, section: 'financeiro', module: MODULES.COMMISSION },
    // Doc PO 31/07 (item 12): "RT Comissões" pertence à seção FINANCEIRO (movido do COMERCIAL).
    // Correções de Menu V9 (item 2): usa módulo próprio para ser restringível por funcionário.
    { key: 'rt-commission', label: 'RT Comissões', icon: 'idcard', href: ROUTES.RT_COMMISSION, section: 'financeiro', module: MODULES.RT_COMMISSION },

    // AGENDAMENTOS — seção própria, decisão do PO de 05/10/2026. Agenda e Relatório Agenda
    // saem de OPERACIONAL, que fica só com Conectividade e Usuários. É REALOCAÇÃO VISUAL:
    // nenhuma rota muda e nenhuma chave de permissão é criada ou removida — `MODULES.AGENDA`
    // e `MODULES.REPORTS` são os mesmos de antes.
    // 03/12/2026 (dono do produto): "Agendamentos a gente vai ocultar do menu". Os itens ficam (escondidos), com as rotas e as permissões.
    { key: 'calendar', label: 'Agenda', icon: 'calendar', href: ROUTES.SCHEDULE, section: 'agendamentos', module: MODULES.AGENDA, hidden: true },
    { key: 'reports', label: 'Relatório Agenda', icon: 'bar-chart', href: ROUTES.REPORTS, section: 'agendamentos', module: MODULES.REPORTS, hidden: true },
    // FISCAL (03/12/2026, demonstração de telas): notas de saída e de entrada, configuração fiscal com o certificado digital, e o SPED e os
    // arquivos (XML e TXT). Nada é gravado nem transmitido.
    { key: 'fiscal-notas', label: 'Notas fiscais', icon: 'file-text', href: ROUTES.FISCAL_NOTAS, section: 'fiscal', module: MODULES.FISCAL },
    // 03/12/2026 (dono do produto): a aba Créditos do Controle Financeiro vem para cá — o mesmo componente, agora no Fiscal.
    { key: 'fiscal-creditos', label: 'Créditos', icon: 'bar-chart', href: ROUTES.FISCAL_CREDITOS, section: 'fiscal', module: MODULES.FISCAL },
    { key: 'fiscal-sped', label: 'SPED e arquivos', icon: 'database', href: ROUTES.FISCAL_SPED, section: 'fiscal', module: MODULES.FISCAL },
    { key: 'fiscal-configuracao', label: 'Configuração fiscal', icon: 'setting', href: ROUTES.FISCAL_CONFIGURACAO, section: 'fiscal', module: MODULES.FISCAL },
    // 03/12/2026 (dono do produto): a Conectividade antiga (WhatsApp da agenda e templates) fica OCULTA; rota e permissão mantidas.
    { key: 'connectivity', label: 'Conectividade', icon: 'setting', href: ROUTES.CONNECTIVITY, section: 'operacional', module: MODULES.CONNECTIVITY, hidden: true },
    // 11/11/2026 (dono do produto): a "Conectividade I.A." SAI de Agentes I.A. e vem para OPERACIONAL, com a rota nova (`/conectividade-ia`); a
    // antiga redireciona (`next.config.js`). A chave `orcamentista`, o módulo e a exigência da seção ligada ficam os mesmos.
    { key: 'orcamentista', label: 'Conectividade I.A.', icon: 'robot', href: ROUTES.CONECTIVIDADE_IA, section: 'operacional', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true },
    { key: 'employees', label: 'Funcionários', icon: 'idcard', href: ROUTES.EMPLOYEES, section: 'operacional', adminOnly: true, module: MODULES.EMPLOYEES },
    // 03/12/2026 (dono do produto, à tarde): os Agentes I.A. viraram a aba "Agentes e setores" DENTRO da Conectividade I.A. — uma seção só. O
    // item fica escondido (a rota antiga continua abrindo a mesma tela de demonstração).
    { key: 'setores-agentes', label: 'Agentes I.A.', icon: 'robot', href: ROUTES.AGENTES_IA_SETORES, section: 'operacional', module: MODULES.ORCAMENTISTA, hideForSuperAdmin: true, exigeSecaoDoOrcamentista: true, hidden: true },
    // 03/12/2026, noite (dono do produto): Usuários sai do menu — a Conectividade usa como referência de permissões os funcionários do Cadastro. Rota mantida.
    { key: 'users', label: 'Usuários', icon: 'team', href: ROUTES.USUARIOS, adminOnly: true, section: 'operacional', hideForSuperAdmin: true, hidden: true },

    // ATENDIMENTOS I.A. — seção do super admin (bloco 2B.2, 19/10/2026). Fica FORA de `MODULES` e
    // da tela de Permissões: o módulo do Atendimentos I.A. segue em `MODULOS_NAO_CONCEDIVEIS`, e o item não tem
    // `module` — a paridade menu ↔ permissões continua por construção. A rota é sob
    // `/super-admin/`, que o `AuthGuard` já deixa o super admin abrir (`atendimentos-ia-no-menu.test.tsx`).
    // "Contas ligadas" (EPIC §5.3) ficou de fora no 2B.2 porque a tela era de outro bloco, e uma
    // entrada que leva a um "em construção" é o menu oferecendo o que não existe. ENTROU em
    // 19/10/2026, no bloco 2C.1, junto com a tela — antes de "Fornecedores e tabelas", a ordem do
    // mockup. A tela mostra só o nome da conta e a configuração do Atendimentos I.A.
    // O ORÇAMENTISTA — o item do TENANT na mesma seção (21/10/2026, dono do produto: "uma seção
    // só"). Só se desenha com a seção ligada no servidor (`exigeSecaoDoOrcamentista`), e nunca para
    // o super admin, que não tem conta: o `AuthGuard` o devolveria ao painel. Os dois itens abaixo
    // são o contrário — só do super admin.
    // 09/11/2026 (dono do produto): o item passa a chamar-se "Conectividade I.A.", e ganha ao lado os "Orçamentos I.A." — o mesmo módulo e a
    // mesma seção ligada no servidor. A chave `orcamentista` e a rota ficam.
    // 11/11/2026 (dono do produto): Agentes I.A. tem EXATAMENTE três seções da conta, nesta ordem — Levantamentos I.A., Orçamentos I.A. e
    // Relatórios I.A. —, o mesmo módulo e a mesma seção ligada no servidor.
    { key: 'super-ia-contas', label: 'Contas ligadas', icon: 'team', href: ROUTES.SUPER_ADMIN_IA_CONTAS, section: 'atendimentos-ia', superAdminOnly: true },
    { key: 'super-ia-fornecedores', label: 'Catálogo', icon: 'database', href: ROUTES.SUPER_ADMIN_IA_FORNECEDORES, section: 'atendimentos-ia', superAdminOnly: true },
    { key: 'super-ia-valores-aproximados', label: 'Valores aproximados', icon: 'database', href: ROUTES.SUPER_ADMIN_IA_VALORES_APROXIMADOS, section: 'atendimentos-ia', superAdminOnly: true },

    { key: 'super-admin', label: 'Painel Super Admin', icon: 'super-admin', href: ROUTES.SUPER_ADMIN_PANEL, section: 'superadmin', superAdminOnly: true },
    { key: 'super-notifications', label: 'Notificações', icon: 'super-notifications', href: ROUTES.SUPER_ADMIN_NOTIFICATIONS, section: 'superadmin', superAdminOnly: true },
    { key: 'super-tenants', label: 'Tenants', icon: 'super-tenants', href: ROUTES.SUPER_ADMIN_TENANTS, section: 'superadmin', superAdminOnly: true },
    { key: 'super-users', label: 'Usuários', icon: 'super-users', href: ROUTES.SUPER_ADMIN_USERS, section: 'superadmin', superAdminOnly: true },
    { key: 'super-billing', label: 'Pagamentos', icon: 'super-billing', href: ROUTES.SUPER_ADMIN_BILLING, section: 'superadmin', superAdminOnly: true },
    { key: 'super-invites', label: 'Convites', icon: 'super-invites', href: ROUTES.SUPER_ADMIN_INVITES, section: 'superadmin', superAdminOnly: true },
    { key: 'super-cadastros', label: 'Cadastros', icon: 'super-cadastros', href: ROUTES.SUPER_ADMIN_CADASTROS, section: 'superadmin', superAdminOnly: true },
    { key: 'super-plans', label: 'Planos Expirando', icon: 'super-plans', href: ROUTES.SUPER_ADMIN_PLANS_EXPIRING, section: 'superadmin', superAdminOnly: true },
  ]

  // `agendamentos` entra aqui JUNTO com a criação da seção: esta lista é por SEÇÃO, não por
  // item, e sem ela o super admin passaria a ver Agendamentos — uma aba de usuário que ele
  // nunca viu, porque os dois itens dela estavam em `operacional`, que já está na lista.
  //
  // >>> `clientes` ENTRA — revertido em 19/10/2026, por decisão do dono do produto <<<
  //
  // Em 15/10/2026 decidiu-se o CONTRÁRIO: Clientes, ao virar seção própria, ficava fora desta
  // lista. Medido em 19/10: o `AuthGuard` (`_app.tsx`) devolve o super admin ao painel em toda
  // rota fora de `/super-admin/*` e `/minha-conta`, e o menu oferecia `/clientes` — o clique ia
  // e voltava. O super admin não tem tenant; cliente pertence a uma conta.
  //
  // A LISTA MORA EM `@/constants/secoes-escondidas-do-super-admin` desde 19/10/2026, com a
  // história inteira no cabeçalho dela: o drawer mobile lê a MESMA constante, para que desktop e
  // mobile respondam "quem vê o quê" pela mesma fonte. O nome local fica: é ele que a linha do
  // filtro abaixo usa.
  const sectionsToHideForSuperAdmin = SECOES_ESCONDIDAS_DO_SUPER_ADMIN

  const visibleItems = navigationItems.filter((item) => {
    if (item.hidden) return false
    if (item.adminOnly && !isAdmin) return false
    if (item.superAdminOnly && !isSuperAdmin) return false
    if (item.hideForRepresentative && isRepresentative) return false
    if (item.hideForSuperAdmin && isSuperAdmin) return false
    if (item.exigeSecaoDoOrcamentista && !secaoDoOrcamentista) return false
    // Segmentação: Serviços só existe em Prestação de Serviços. Mesma função da tela de
    // Permissões de Acesso — paridade menu ↔ permissões por construção.
    if (!moduleVisibleForSegment(item.module, currentUser?.calcType)) return false
    // 07/12/2026 (dono do produto): a permissão é por ITEM do menu (`permissoes-do-menu.ts`); sem linha própria, vale o módulo.
    if (item.module && !canViewMenuItem(item.key, item.module)) return false
    // Super_admin: ocultar abas de usuário (home, caixa, hub, cadastro, comercial, financeiro, operacional)
    if (isSuperAdmin && item.section && sectionsToHideForSuperAdmin.includes(item.section)) return false
    return true
  })

  const sections: SectionConfig[] = [
    { key: 'geral', label: '', collapsible: false },
    // CLIENTES é seção, não item de Cadastros: a ficha do cliente tem cabeçalho de
    // indicadores e abas próprias, e um cadastro ao lado de Produtos e Estoque não
    // comporta isso. A paridade com o grupo 'Clientes' de `funcionarios/index.tsx` é
    // afirmada por `clientes-vira-secao-propria.test.ts`.
    //
    // RECOLHE, COMO TODAS. A história, porque a decisão já mudou uma vez:
    //   - 18/10/2026 (bloco 2A): a seção deixou de recolher. Com um item só, ela nascia fechada
    //     (`initialExpanded` = `sectionHasActiveItem`) e, fora da própria rota, parecia um
    //     título vazio.
    //   - 20/10/2026: o dono do produto DERRUBOU essa decisão — "ele é um menu igual aos outros,
    //     então deve manter o mesmo padrão, ter a setinha, e apertando a setinha abre as
    //     opções". Padrão do menu acima do caso particular. Ele sabia do efeito: fora da rota
    //     de Clientes, a seção aparece fechada, com um item só embaixo.
    // Nenhuma seção com título é exceção. Portão, por propriedade: `menu-toda-secao-recolhe.test.ts`.
    { key: 'clientes', label: 'Clientes', collapsible: true },
    // ATENDIMENTOS I.A. logo abaixo de CLIENTES desde 21/10/2026 — era a seção só do super admin,
    // depois de Operacional, e passou a ter também o item do tenant, "Orçamentista". UMA seção,
    // não duas com o mesmo título (dono do produto). Cada perfil vê os itens dele; o super admin
    // não vê as seções de tenant, então para ele a ordem entre as suas não muda.
    // RECOLHE, COMO TODAS (decisão de 20/10/2026, `menu-toda-secao-recolhe.test.ts`).
    //
    // 03/12/2026 (dono do produto): "a ordem do menu vai ser cadastros, clientes, comercial, estoque, financeiro". Compras fica entre
    // Estoque e Financeiro (o pedido nasce da venda e abastece o estoque). AGENTES I.A. saiu de baixo de Clientes: para a conta, hoje,
    // só tem os Setores dos agentes; fica depois de Operacional, antes do Super Admin (que tem os itens dele nesta mesma seção).
    { key: 'comercial', label: 'Comercial', collapsible: true },
    // 04/12/2026 (dono do produto): seções em ordem alfabética — Cadastros, Clientes, Comercial, Compras, Estoque, Financeiro, Fiscal, Operacional.
    { key: 'compras', label: 'Compras', collapsible: true },
    { key: 'financeiro', label: 'Financeiro', collapsible: true },
    { key: 'fiscal', label: 'Fiscal', collapsible: true },
    { key: 'agendamentos', label: 'Agendamentos', collapsible: true },
    { key: 'operacional', label: 'Operacional', collapsible: true },
    // 07/12/2026 (dono do produto): "estoque do menu. Vamos trocar o rótulo para produção". A chave 'estoque' não muda; o rótulo
    // Produção vai para o lugar alfabético, depois de Operacional (regra de 04/12/2026).
    { key: 'estoque', label: 'Produção', collapsible: true },
    { key: 'atendimentos-ia', label: 'Agentes I.A.', collapsible: true },
    { key: 'superadmin', label: 'Super Admin', collapsible: true },
  ]

  // Todos os endereços do menu (itens + rodapé). Usado para saber quais
  // parâmetros os "irmãos" de um mesmo caminho declaram.
  const allHrefs = useMemo(
    () => [
      ...visibleItems.map((item) => item.href),
      ROUTES.SETTINGS,
      ROUTES.PLANS,
      ROUTES.MY_ACCOUNT,
    ],
    [visibleItems]
  )

  /**
   * Decide qual item do menu fica ativo.
   *
   * O casamento do CAMINHO permanece como sempre foi (prefixo do primeiro
   * segmento) — não mexemos nisso de propósito.
   *
   * A diferenciação por PARÂMETRO é que foi generalizada, para telas
   * compartilhadas como '/relatorio-vendas' e '/relatorio-vendas?tab=COMMISSIONS':
   *
   * 1. Todo parâmetro declarado no href precisa bater com a URL. Vale para
   *    qualquer nome de parâmetro, não apenas 'tab' — uma tela futura que use
   *    '?visao=', '?filtro=' ou outro nome já funciona sem tocar neste arquivo.
   *
   * 2. Um item sem parâmetro não fica ativo quando a URL traz um parâmetro que
   *    um item irmão (mesmo caminho) declara. Sem isso, 'Relatório de Vendas'
   *    acenderia em '?tab=RT_COMMISSIONS', que não pertence a ele.
   */
  const isRouteActive = useCallback(
    (href: string): boolean => {
      if (href === '/') return router.pathname === '/'
      const [path, query = ''] = href.split('?')
      const basePath = path.split('/')[1]
      if (!basePath) return false
      if (!router.pathname.startsWith(`/${basePath}`)) return false
      // 03/12/2026: com vários itens no MESMO primeiro segmento (/fiscal/notas, /fiscal/sped, /fiscal/configuracao; /estoque e
      // /estoque/movimentacoes), acende só o de caminho mais específico que casa com a rota. Sem nenhum que case, vale o prefixo.
      const casa = (p: string) => router.pathname === p || router.pathname.startsWith(`${p}/`)
      const maisEspecifico = allHrefs.map((h) => h.split('?')[0]).filter(casa).sort((a, b) => b.length - a.length)[0]
      if (maisEspecifico && maisEspecifico !== path) return false

      const declaredParams = new URLSearchParams(query)

      for (const [key, value] of declaredParams) {
        const raw = router.query[key]
        const current = Array.isArray(raw) ? raw[0] : raw
        if (value !== (current ?? null)) return false
      }

      if ([...declaredParams].length === 0) {
        const siblings = allHrefs.filter(
          (other) => other !== href && other.split('?')[0] === path && other.includes('?')
        )
        for (const sibling of siblings) {
          for (const [key] of new URLSearchParams(sibling.split('?')[1])) {
            if (router.query[key] != null) return false
          }
        }
      }

      return true
    },
    [router.pathname, router.query, allHrefs]
  )

  const sectionHasActiveItem = useCallback((sectionKey: string): boolean => {
    return visibleItems
      .filter((item) => item.section === sectionKey)
      .some((item) => isRouteActive(item.href))
  }, [visibleItems, isRouteActive])

  const initialExpanded = useMemo(() => {
    const expanded: Record<string, boolean> = {}
    sections.forEach((s) => {
      if (s.collapsible) {
        expanded[s.key] = sectionHasActiveItem(s.key)
      }
    })
    return expanded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(initialExpanded)

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  async function handleClickLogout(): Promise<void> {
    await logout()
  }

  function handleSupportClick() {
    const whatsappUrl = `https://api.whatsapp.com/send?phone=555199114290&text=Ol%C3%A1%2C%20estou%20precisando%20de%20suporte%2C%20meu%20email%20%C3%A9%3A%20${currentUser?.email}`
    window.open(whatsappUrl, '_blank')
  }

  function renderNavItem(item: NavItemConfig) {
    const isActive = isRouteActive(item.href)

    return (
      <Link
        key={item.key}
        href={item.href}
        className={`app-nav-item ${isActive ? 'active' : ''}`}
        id={`nav-${item.key}`}
      >
        <span className="nav-icon">{iconeDoMenu(item.key) ?? iconMap[item.icon]}</span>
        <span>{item.label}</span>
      </Link>
    )
  }

  return (
    <nav className="app-sidebar" id="main-sidebar">
      <div className="app-sidebar-logo">
        <Link href={ROUTES.DASHBOARD}>
          <Image src="/logo-dark.svg" alt="Precifica Certo" width={160} height={100} priority />
        </Link>
      </div>

      <div className="app-sidebar-nav">
        {sections.map((section) => {
          const sectionItems = visibleItems.filter((item) => item.section === section.key)
          if (sectionItems.length === 0) return null

          const isCollapsible = section.collapsible
          const isExpanded = !isCollapsible || expandedSections[section.key]

          return (
            <div key={section.key} className="nav-section" data-section-key={section.key}>
              {section.label && (
                <button
                  className="nav-section-header"
                  onClick={() => isCollapsible && toggleSection(section.key)}
                  type="button"
                >
                  <span className="nav-section-label">{section.label}</span>
                  {isCollapsible && (
                    <span className="nav-section-arrow">
                      {isExpanded ? <DownOutlined /> : <RightOutlined />}
                    </span>
                  )}
                </button>
              )}
              <div className={`nav-section-items ${isExpanded ? 'expanded' : 'collapsed'}`}>
                {sectionItems.map(renderNavItem)}
              </div>
            </div>
          )
        })}
      </div>

      <div className="app-sidebar-footer">
        {/*
          Correções de Menu V9 (item 3): "Minha Conta" (definições da conta) é acesso de
          admin/dono. Para funcionário comum, mantemos o nome/e-mail visível como rótulo,
          mas SEM link para /minha-conta (a rota também recusa acesso no back-end).
        */}
        {/* 07/12/2026 (dono do produto): o usuário principal (Minha conta) e os Planos foram para dentro de Configurações.
            Fica aqui só o do super admin, que não tem Configurações. */}
        {currentUser && isSuperAdmin && (
          <Link
            href={ROUTES.MY_ACCOUNT}
            className={`app-nav-item ${router.pathname === '/minha-conta' ? 'active' : ''}`}
            id="nav-my-account"
            style={{ marginBottom: '4px' }}
          >
            <span className="nav-icon"><UserOutlined /></span>
            <Tooltip title={currentUser.email}>
              <span style={{
                fontSize: '13px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: '140px',
              }}>
                {currentUser.name?.trim() || currentUser.email}
              </span>
            </Tooltip>
          </Link>
        )}
        {currentUser && !isAdmin && !isSuperAdmin && (
          <div
            className="app-nav-item"
            id="nav-my-account-label"
            style={{ marginBottom: '4px', cursor: 'default' }}
          >
            <span className="nav-icon"><UserOutlined /></span>
            <Tooltip title={currentUser.email}>
              <span style={{
                fontSize: '13px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: '140px',
              }}>
                {currentUser.name?.trim() || currentUser.email}
              </span>
            </Tooltip>
          </div>
        )}

        {isAdmin && !isSuperAdmin && (
          <Link
            href={ROUTES.SETTINGS}
            className={`app-nav-item ${isRouteActive(ROUTES.SETTINGS) ? 'active' : ''}`}
            id="nav-settings"
          >
            <span className="nav-icon"><SettingOutlined /></span>
            <span>Configurações</span>
          </Link>
        )}

        {!isSuperAdmin && (
          <button
            className="app-nav-item"
            onClick={handleSupportClick}
            id="nav-support"
          >
            <span className="nav-icon"><CustomerServiceOutlined /></span>
            <span>Suporte</span>
          </button>
        )}

        <button
          className="app-nav-item"
          onClick={handleClickLogout}
          id="nav-logout"
          style={{ color: 'var(--color-error, #F04438)' }}
        >
          <span className="nav-icon"><LogoutOutlined /></span>
          <span>Sair</span>
        </button>
      </div>
    </nav>
  )
}

export { Nav }
