export enum ROUTES {
  LOGIN = '/login',
  DASHBOARD = '/',
  CASHIER = '/caixa',
  DRE = '/dre',
  CASHIER_SUMMARY = '/dre?tab=resumo-caixa',
  PRODUCTS = '/produtos',
  NEW_PRODUCT = '/produtos/criar',
  ITEMS = '/itens',
  CATEGORIES = '/categorias',
  USUARIOS = '/admin/usuarios',
  RESET_PASSWORD = '/reset-password',
  SET_PASSWORD = '/criar-senha',
  ONBOARDING = '/onboarding',
  ONBOARDING_EXPENSES = '/onboarding-expenses',
  BILLING = '/assinar',
  ACCEPT_INVITE = '/aceitar-convite',
  INTRODUCTION = '/introducao',
  SMART_PRICE = '/smart-price',

  // ── Phase 1: Dados Core ──
  CLIENTS = '/clientes',
  EMPLOYEES = '/funcionarios',
  EMPLOYEE_PERMISSIONS = '/funcionarios/{id}/permissoes',
  SETTINGS = '/configuracoes',
  CONNECTIVITY = '/conectividade',

  // ── Phase 2: Produtos + Estoque ──
  SERVICES = '/servicos',
  NEW_SERVICE = '/servicos/criar',
  STOCK = '/estoque',
  /** Estoque › Movimentações (03/12/2026, DEMONSTRAÇÃO de tela: nada é gravado). */
  STOCK_MOVIMENTACOES = '/estoque/movimentacoes',
  /**
   * Os PEDIDOS DE COMPRA (24/12/2026): um por venda efetivada, as categorias em colunas. O nome da chave ficou (os links da demonstração de
   * Compras apontam para ela); a rota foi para Produção, ao lado do PCP (dono do produto, 24/12/2026: "vamos jogar as seções do menu compras
   * (pedidos) dentro do menu produção"). O endereço antigo, /compras/pedidos, redireciona (next.config.js).
   */
  COMPRAS = '/producao/pedidos',
  /** Compras › Compras (03/12/2026, DEMONSTRAÇÃO de tela): o que foi comprado e o que está em aberto; compra avulsa. */
  COMPRAS_REGISTRO = '/compras/registro',
  /** Agentes I.A. › Setores dos agentes (03/12/2026, DEMONSTRAÇÃO de tela). */
  AGENTES_IA_SETORES = '/agentes-ia/setores',
  FISCAL_NOTAS = '/fiscal/notas',
  FISCAL_SPED = '/fiscal/sped',
  FISCAL_CONFIGURACAO = '/fiscal/configuracao',
  FISCAL_CREDITOS = '/fiscal/creditos',
  CREDITOS_DE_IMPOSTOS = '/financeiro/creditos-de-impostos',
  PRODUCTION = '/producao',
  PCP = '/producao/pcp',

  // ── Phase 3: Pipeline Comercial ──
  BUDGETS = '/orcamentos',
  ORDERS = '/pedidos',
  SALES = '/vendas',
  SALES_REPORT = '/relatorio-vendas',
  RECURRENCE = '/recorrencia',

  // ── Phase 4: Financeiro ──
  CASH_FLOW = '/fluxo-de-caixa',
  FINANCIAL_CONTROL = '/controle-financeiro',
  DFC = '/dfc',
  COMMISSION = '/comissao-vendedor',
  RT_COMMISSION = '/rt-comissoes',

  // ── Phase 5: Operacional ──
  SCHEDULE = '/agenda',
  REPORTS = '/relatorios',

  // ── Conta ──
  MY_ACCOUNT = '/minha-conta',
  PLANS = '/planos',

  // ── Super Admin ──
  SUPER_ADMIN_LOGIN = '/super-admin/login',
  SUPER_ADMIN_PANEL = '/super-admin',
  SUPER_ADMIN_TENANTS = '/super-admin/tenants',
  SUPER_ADMIN_USERS = '/super-admin/usuarios',
  SUPER_ADMIN_BILLING = '/super-admin/pagamentos',
  SUPER_ADMIN_INVITES = '/super-admin/convites',
  SUPER_ADMIN_CADASTROS = '/super-admin/cadastros',
  SUPER_ADMIN_PLANS_EXPIRING = '/super-admin/planos-expirando',
  SUPER_ADMIN_NOTIFICATIONS = '/super-admin/notificacoes',
  // Atendimentos I.A. — sob /super-admin/, que o AuthGuard já permite ao super admin.
  SUPER_ADMIN_IA_FORNECEDORES = '/super-admin/atendimentos-ia/fornecedores',
  /** A página de UM nicho do Catálogo: `${SUPER_ADMIN_IA_CATALOGO}/[nichoId]?aba=…` (dono do produto, 29/10/2026: o nicho é o container). */
  SUPER_ADMIN_IA_CATALOGO = '/super-admin/atendimentos-ia/catalogo',
  SUPER_ADMIN_IA_CONTAS = '/super-admin/atendimentos-ia/contas',
  SUPER_ADMIN_IA_VALORES_APROXIMADOS = '/super-admin/atendimentos-ia/valores-aproximados',
  /** A ROTA ANTIGA da Conectividade I.A. (até 11/11/2026, em Agentes I.A.): só existe para redirecionar o link salvo (`next.config.js`). */
  ATENDIMENTOS_IA_ORCAMENTISTA = '/atendimentos-ia/orcamentista',
  /** A Conectividade I.A., em OPERACIONAL desde 11/11/2026 (dono do produto). */
  CONECTIVIDADE_IA = '/conectividade-ia',
  /** Os Levantamentos I.A. e os Relatórios I.A. (dono do produto, 11/11/2026): a primeira e a terceira seção de Agentes I.A. */
  ATENDIMENTOS_IA_LEVANTAMENTOS = '/atendimentos-ia/levantamentos-ia',
  ATENDIMENTOS_IA_RELATORIOS = '/atendimentos-ia/relatorios-ia',
  /** Os Orçamentos I.A. (dono do produto, 09/11/2026); um orçamento é `${ATENDIMENTOS_IA_ORCAMENTOS}/[id]`. */
  ATENDIMENTOS_IA_ORCAMENTOS = '/atendimentos-ia/orcamentos-ia',
  /** Base das telas de UMA tabela: `${SUPER_ADMIN_IA_TABELAS}/[id]/importacao`. */
  SUPER_ADMIN_IA_TABELAS = '/super-admin/atendimentos-ia/tabelas',

  // Cadastro pago (Stripe) — sucesso após pagamento
  CADASTRO_SUCESSO = '/cadastro/sucesso',
}
