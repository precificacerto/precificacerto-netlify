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

/** Uma precificação como a rota a lista (`lerPrecificacoesDaConta`). */
export type PrecificacaoListada = { orcamentoId: string; codigo: string; numeroExibido: string; cliente: string; valorVenda: number }
/** Uma opção do seletor: a precificação, o produto que a leva ao orçamento, e — quando não pode entrar — o porquê. */
export type OpcaoDePrecificacao = PrecificacaoListada & { produtoId: string | null; tabelaId: string | null; rotulo: string; bloqueio: string | null }

const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/**
 * AS OPÇÕES DO SELETOR (dono do produto, 23/12/2026: "tem que aparecer tudo que foi precificado"): uma por precificação da conta, rotulada pelo
 * número exibido e o cliente, com o valor que a precificação gravou. O item do orçamento é o PRODUTO da precificação (`IA-<número>`) — é dele que
 * a decomposição lê custo e tributos —, então a opção só é escolhível quando o produto existe numa tabela do vendedor E vale o mesmo que a
 * precificação. Fora disso ela aparece BLOQUEADA, com o porquê; nunca entra um valor que a precificação não tem (`ausente-vs-falso.md`).
 */
export function opcoesDasPrecificacoes(
    precificacoes: readonly PrecificacaoListada[],
    produtos: readonly ProdutoParaOOrcamento[],
    tabelasVistas: readonly string[],
): OpcaoDePrecificacao[] {
    const tabelas = new Set(tabelasVistas)
    return precificacoes.map((p) => {
        const rotulo = `${p.numeroExibido} — ${p.cliente}`
        const produto = produtos.find((x) => String(x.code ?? '').trim() === p.codigo)
        const base = { ...p, rotulo, produtoId: produto?.id ?? null, tabelaId: produto?.commission_table_id ?? null }
        if (!produto) return { ...base, bloqueio: 'ainda não virou produto: abra a precificação e clique em Salvar' }
        if (!produto.commission_table_id || !tabelas.has(produto.commission_table_id)) return { ...base, bloqueio: 'o produto dela está em tabela de outro vendedor' }
        const preco = produto.sale_price === null || produto.sale_price === undefined || produto.sale_price === '' ? null : Number(produto.sale_price)
        if (preco === null || !Number.isFinite(preco)) return { ...base, bloqueio: 'o produto dela está sem preço: abra a precificação e clique em Salvar' }
        if (Math.abs(preco - p.valorVenda) > 0.01) return { ...base, bloqueio: `o produto dela está com ${brl(preco)}: abra a precificação e clique em Salvar para atualizar` }
        return { ...base, bloqueio: null }
    })
}
