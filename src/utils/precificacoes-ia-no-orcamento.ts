/**
 * AS PRECIFICAÇÕES I.A. NO NOVO ORÇAMENTO (dono do produto, 23/12/2026): "eu selecionei todos que eu quero avaliar [...] e apertaria em criar
 * orçamento [...] e automaticamente o valor total seria apresentado como item com o seu número, e aí eu conseguiria aplicar o desconto, e
 * encontrando o valor na decomposição". Cada precificação I.A. salva já é um PRODUTO na tabela do vendedor (`IA-<número>`, 16/11/2026); aqui só se
 * escolhem várias de uma vez, e cada uma entra como item pelo MESMO caminho do produto comum (a decomposição lê o que já lê). Puro.
 */

export type ProdutoParaOOrcamento = { id: string; code?: string | null; name?: string | null; sale_price?: number | string | null; commission_table_id?: string | null }
export type PrecificacaoDisponivel = { id: string; rotulo: string; valor: number | null; tabelaId: string }

/** O produto que uma precificação I.A. virou: o código `IA-<número>` de `codigoDoProdutoDoOrcamento`. */
export const ehPrecificacaoIA = (p: Pick<ProdutoParaOOrcamento, 'code'>) => /^IA-\d+$/.test(String(p.code ?? '').trim())

const numeroDoCodigo = (code: string | null | undefined) => Number(String(code ?? '').trim().slice(3))

/**
 * As precificações I.A. que o vendedor pode pôr no orçamento: as das tabelas DELE (o item do orçamento responde por uma tabela do vendedor),
 * menos as que já estão nos itens. Da mais nova à mais antiga (pelo número). `foraDasTabelas` conta as que existem em tabela de outro vendedor —
 * a tela diz quantas, em vez de escondê-las em silêncio.
 */
export function precificacoesDisponiveis(
    produtos: readonly ProdutoParaOOrcamento[],
    tabelasDoVendedor: readonly string[],
    idsNosItens: readonly (string | null | undefined)[],
): { disponiveis: PrecificacaoDisponivel[]; foraDasTabelas: number } {
    const tabelas = new Set(tabelasDoVendedor)
    const jaNosItens = new Set(idsNosItens.filter(Boolean) as string[])
    const doIA = produtos.filter(ehPrecificacaoIA)
    const disponiveis = doIA
        .filter((p) => p.commission_table_id && tabelas.has(p.commission_table_id) && !jaNosItens.has(p.id))
        .sort((a, b) => numeroDoCodigo(b.code) - numeroDoCodigo(a.code))
        .map((p) => {
            const valor = p.sale_price === null || p.sale_price === undefined || p.sale_price === '' ? null : Number(p.sale_price)
            return { id: p.id, rotulo: String(p.name ?? p.code ?? '').trim(), valor: valor !== null && Number.isFinite(valor) ? valor : null, tabelaId: p.commission_table_id as string }
        })
    const foraDasTabelas = doIA.filter((p) => !p.commission_table_id || !tabelas.has(p.commission_table_id)).length
    return { disponiveis, foraDasTabelas }
}

export type SecaoDeTabela = { key: string; tableId: string | null }

/**
 * As seções de tabela do orçamento depois de acrescentar itens das tabelas `tabelas`: a tabela que já tem seção fica; a que não tem ocupa a
 * primeira seção vazia, e depois ganha seção nova no fim. Nenhuma seção é removida nem trocada (trocar a tabela de uma seção apaga os itens dela).
 */
export function secoesComAsTabelas(secoes: readonly SecaoDeTabela[], tabelas: readonly string[], novaChave: (i: number) => string): SecaoDeTabela[] {
    const resultado = secoes.map((s) => ({ ...s }))
    let n = 0
    for (const t of tabelas) {
        if (resultado.some((s) => s.tableId === t)) continue
        const vazia = resultado.find((s) => s.tableId === null)
        if (vazia) vazia.tableId = t
        else resultado.push({ key: novaChave(n++), tableId: t })
    }
    return resultado
}

/**
 * DE QUEM SÃO AS PRECIFICAÇÕES QUE APARECEM (dono do produto, 23/12/2026): "o vendedor vai ter acesso somente aos levantamentos, orçamentos que
 * ele mesmo pediu para criar [...] diferente do superadmin, que pode acessar todas". A precificação I.A. entra na tabela do vendedor que a pediu
 * na conversa; então o vendedor vê as das tabelas DELE, e só quando o orçamento é dele. O administrador (e o super admin) vê as do vendedor
 * escolhido no orçamento. Filtro de TELA: os produtos continuam visíveis pela RLS do tenant.
 */
export function tabelasQueOUsuarioVe(
    tabelasDoVendedorDoOrcamento: readonly string[],
    vendedorDoOrcamento: string | null | undefined,
    usuario: { administrador: boolean; vendedorId: string | null | undefined },
): string[] {
    if (usuario.administrador) return [...tabelasDoVendedorDoOrcamento]
    if (!usuario.vendedorId || vendedorDoOrcamento !== usuario.vendedorId) return []
    return [...tabelasDoVendedorDoOrcamento]
}

const normalizado = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

export type ClienteDaPrecificacao = { nome: string; telefone: string | null }
export type DecisaoDoCliente =
    | { tipo: 'cadastrado'; customerId: string }
    | { tipo: 'novo'; nome: string; telefone: string | null }
    | { tipo: 'nada'; aviso: string | null }

/**
 * O CLIENTE que o orçamento carrega das precificações (dono do produto, 23/12/2026: "carrega automaticamente ali o nome do cliente"). Só quando o
 * orçamento ainda não tem cliente, e todas as precificações são do MESMO cliente (pelo nome, sem caixa nem acento):
 * - um cadastro de Clientes com esse nome → ele;
 * - nenhum → cliente novo com o nome (e o telefone, quando o levantamento tem), pelo caminho manual que já existe;
 * - mais de um cadastro com o nome → nada, e o aviso diz quantos (escolher um seria adivinhar).
 * Clientes diferentes entre as precificações também não preenchem nada: o aviso nomeia os dois primeiros.
 */
export function clienteDasPrecificacoes(
    clientes: readonly ClienteDaPrecificacao[],
    cadastrados: readonly { id: string; name?: string | null }[],
    jaTemCliente: boolean,
): DecisaoDoCliente {
    if (jaTemCliente || clientes.length === 0) return { tipo: 'nada', aviso: null }
    const nomes = [...new Set(clientes.map((c) => normalizado(c.nome)).filter(Boolean))]
    if (nomes.length === 0) return { tipo: 'nada', aviso: null }
    if (nomes.length > 1) {
        const exibidos = [...new Set(clientes.map((c) => c.nome.trim()))]
        return { tipo: 'nada', aviso: `As precificações são de clientes diferentes (${exibidos.slice(0, 2).join(' e ')}${exibidos.length > 2 ? ' e outros' : ''}): escolha o cliente do orçamento.` }
    }
    const iguais = cadastrados.filter((c) => normalizado(String(c.name ?? '')) === nomes[0])
    if (iguais.length === 1) return { tipo: 'cadastrado', customerId: iguais[0].id }
    const nome = clientes[0].nome.trim()
    if (iguais.length > 1) return { tipo: 'nada', aviso: `Há ${iguais.length} clientes cadastrados com o nome "${nome}": escolha o do orçamento.` }
    return { tipo: 'novo', nome, telefone: clientes.find((c) => c.telefone)?.telefone ?? null }
}
