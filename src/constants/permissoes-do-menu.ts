/**
 * Permissões de Acesso espelhando o MENU, seção por seção e item por item (dono do produto, 07/12/2026):
 * "tem que estar apresentando ali o seu menu principal, comercial, e as ramificações dele... levantamento, precificação,
 * orçamento, vendas e assim por diante, para que seja acionado o botão de permissão ou visualização ou ocultar ele".
 *
 * CHAVE de cada item:
 * - o item que é o ÚNICO do seu módulo usa a chave do módulo (`budgets`, `sales`…) — a mesma de sempre;
 * - o item que DIVIDE o módulo com outros (Fiscal, Fluxo de Caixa/Controle Financeiro, Componentes/Movimentações/Compras,
 *   Levantamentos/Precificação/Relatórios/Conectividade I.A.) ganha chave própria `menu:<chave do item>`.
 * `user_module_permissions.module` é text sem CHECK (consulta de 07/12/2026): a chave nova grava sem migração.
 *
 * O MÓDULO continua sendo o que as telas e as rotas conferem. Ao gravar, a linha do módulo é DERIVADA dos itens dele: vê se
 * algum item vê, edita se algum item edita (`comModulosDerivados`). Ao ler, o item sem linha própria herda a do módulo — quem
 * já tinha permissão não perde nada (`comItensHerdados`).
 *
 * A ordem das seções e dos itens é a do menu desktop; `permissoes-do-menu.test.ts` confere a paridade com `nav.component.tsx`.
 */
import type { ModuleKey } from '@/hooks/use-permissions.hook'

export type ItemDaPermissao = { item: string; rotulo: string; modulo: ModuleKey; chave: string }
export type SecaoDaPermissao = { titulo: string; itens: ItemDaPermissao[] }
export type Permissao = { can_view: boolean; can_edit: boolean }
export type Permissoes = Record<string, Permissao>

export const PREFIXO_DO_ITEM = 'menu:'

type Declarado = { item: string; rotulo: string; modulo: ModuleKey }
const DECLARADAS: { titulo: string; itens: Declarado[] }[] = [
    { titulo: 'Geral', itens: [{ item: 'home', rotulo: 'Home', modulo: 'home' }] },
    { titulo: 'Clientes', itens: [{ item: 'clients', rotulo: 'Clientes', modulo: 'customers' }] },
    {
        titulo: 'Comercial',
        itens: [
            { item: 'levantamentos-ia', rotulo: 'Levantamentos', modulo: 'orcamentista' },
            { item: 'orcamentos-ia', rotulo: 'Precificação', modulo: 'orcamentista' },
            { item: 'budgets', rotulo: 'Orçamentos', modulo: 'budgets' },
            { item: 'sales', rotulo: 'Vendas', modulo: 'sales' },
            { item: 'sales-report', rotulo: 'Relatório de Vendas', modulo: 'sales_report' },
            { item: 'commissions-report', rotulo: 'Comissões', modulo: 'commissions_report' },
        ],
    },
    {
        titulo: 'Compras',
        itens: [
            // 24/12/2026: Pedidos foi para Produção, ao lado do PCP; Compras (demonstração) fica aqui.
            { item: 'compras-registro', rotulo: 'Compras', modulo: 'stock' },
        ],
    },
    {
        titulo: 'Financeiro',
        itens: [
            { item: 'cashflow-overview', rotulo: 'Fluxo de Caixa', modulo: 'cash_flow' },
            { item: 'cashier', rotulo: 'Caixa', modulo: 'cashier' },
            { item: 'cashflow', rotulo: 'Controle Financeiro', modulo: 'cash_flow' },
            { item: 'dfc', rotulo: 'Análise Financeira', modulo: 'dfc' },
            { item: 'creditos-impostos', rotulo: 'Créditos de impostos', modulo: 'cash_flow' },
            { item: 'commission', rotulo: 'Comissão de Vendedor', modulo: 'commission' },
            { item: 'rt-commission', rotulo: 'RT Comissões', modulo: 'rt_commission' },
        ],
    },
    {
        titulo: 'Fiscal',
        itens: [
            { item: 'fiscal-notas', rotulo: 'Notas fiscais', modulo: 'fiscal' },
            { item: 'fiscal-creditos', rotulo: 'Créditos', modulo: 'fiscal' },
            { item: 'fiscal-sped', rotulo: 'SPED e arquivos', modulo: 'fiscal' },
            { item: 'fiscal-configuracao', rotulo: 'Configuração fiscal', modulo: 'fiscal' },
        ],
    },
    {
        titulo: 'Operacional',
        itens: [
            { item: 'orcamentista', rotulo: 'Conectividade I.A.', modulo: 'orcamentista' },
            { item: 'employees', rotulo: 'Funcionários', modulo: 'employees' },
        ],
    },
    {
        titulo: 'Produção',
        itens: [
            { item: 'stock', rotulo: 'Componentes', modulo: 'stock' },
            { item: 'products', rotulo: 'Produtos', modulo: 'products' },
            // Custos Itens não está no menu: é a aba de Produtos (03/12/2026) e tem módulo próprio.
            { item: 'items', rotulo: 'Custos Itens (aba de Produtos)', modulo: 'items' },
            { item: 'services', rotulo: 'Serviços', modulo: 'services' },
            { item: 'movimentacoes', rotulo: 'Movimentações', modulo: 'stock' },
            { item: 'relatorios-ia', rotulo: 'Relatórios', modulo: 'orcamentista' },
            // 24/12/2026 (dono do produto): "dentro da seção Menu Produção, PCP" — módulo próprio. 27/12/2026: o PCP saiu do MENU, mas a
            // permissão fica: a rota /producao/pcp continua acessível pelo endereço, e o módulo `pcp` ainda abre os relatórios e os materiais.
            { item: 'pcp', rotulo: 'PCP', modulo: 'pcp' },
            // 24/12/2026 (dono do produto): "vamos jogar as seções do menu compras (pedidos) dentro do menu produção".
            { item: 'orders', rotulo: 'Pedidos', modulo: 'orders' },
        ],
    },
]

const usosDoModulo = new Map<string, number>()
for (const s of DECLARADAS) for (const i of s.itens) usosDoModulo.set(i.modulo, (usosDoModulo.get(i.modulo) ?? 0) + 1)

export const SECOES_DA_PERMISSAO: SecaoDaPermissao[] = DECLARADAS.map((s) => ({
    titulo: s.titulo,
    itens: s.itens.map((i) => ({ ...i, chave: (usosDoModulo.get(i.modulo) ?? 0) > 1 ? `${PREFIXO_DO_ITEM}${i.item}` : i.modulo })),
}))

export const ITENS_DA_PERMISSAO: ItemDaPermissao[] = SECOES_DA_PERMISSAO.flatMap((s) => s.itens)

/** As chaves próprias de item (`menu:…`), aceitas por quem grava permissão. */
export const CHAVES_DE_ITEM: string[] = ITENS_DA_PERMISSAO.filter((i) => i.chave !== i.modulo).map((i) => i.chave)

/** A chave de permissão de um item do menu, ou `undefined` se o item não está na tela de permissões. */
export function chaveDoItem(item: string): string | undefined {
    return ITENS_DA_PERMISSAO.find((i) => i.item === item)?.chave
}

const NADA: Permissao = { can_view: false, can_edit: false }

/** Ao ler: o item com chave própria e sem linha herda a linha do módulo. Nada é inventado: sem módulo, fica sem permissão. */
export function comItensHerdados(perms: Permissoes): Permissoes {
    const fora = { ...perms }
    for (const i of ITENS_DA_PERMISSAO) {
        if (i.chave !== i.modulo && !fora[i.chave]) fora[i.chave] = { ...(perms[i.modulo] ?? NADA) }
    }
    return fora
}

/** Ao gravar: a linha de cada módulo dividido vem dos itens dele — vê se algum vê, edita se algum edita. */
export function comModulosDerivados(perms: Permissoes): Permissoes {
    const fora = { ...perms }
    const porModulo = new Map<string, Permissao[]>()
    for (const i of ITENS_DA_PERMISSAO) {
        if (i.chave === i.modulo) continue
        const lista = porModulo.get(i.modulo) ?? []
        lista.push(perms[i.chave] ?? NADA)
        porModulo.set(i.modulo, lista)
    }
    for (const [modulo, lista] of porModulo) {
        fora[modulo] = { can_view: lista.some((p) => p.can_view || p.can_edit), can_edit: lista.some((p) => p.can_edit) }
    }
    return fora
}

/**
 * O item do menu está à vista? O MÓDULO manda primeiro: sem ele, nenhum item dele aparece (é o que a tela e a rota conferem, e um
 * item à vista que a tela recusa seria porta que não abre). Com o módulo, o item de chave própria vale pela linha dele; sem linha
 * (permissão gravada antes de 07/12/2026, ou por uma tela que só conhece módulos), vale o módulo.
 */
export function podeVerOItem(perms: Permissoes | undefined, item: string, modulo: string): boolean {
    if (!(perms?.[modulo]?.can_view ?? false)) return false
    const chave = chaveDoItem(item)
    if (chave && chave !== modulo && perms?.[chave]) return perms[chave].can_view
    return true
}
