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
export type PrecificacaoListada = {
    orcamentoId: string; codigo: string; numeroExibido: string; cliente: string; valorVenda: number
    /** O nome que o gravador dá ao produto; ausente = não conferido (a rota de antes). */
    nomeDoProduto?: string
}
/**
 * Uma opção do seletor: a precificação, o produto que a leva ao orçamento, e — quando não pode entrar — o porquê. `gerar`: ainda sem produto (ou
 * com o produto desatualizado) e sem recusa — escolhê-la manda o servidor gravar o produto (`POST /api/orcamentos/precificacoes-ia/produto`).
 */
export type OpcaoDePrecificacao = PrecificacaoListada & { produtoId: string | null; tabelaId: string | null; rotulo: string; bloqueio: string | null; gerar: boolean }


/** A frase enquanto o lote grava os produtos: a opção não se escolhe no meio da gravação. */
export const FRASE_ATUALIZANDO = 'atualizando as precificações'
export const FRASE_TABELA_DE_OUTRO_VENDEDOR = 'o produto dela está em tabela de outro vendedor'

const precoDo = (produto: ProdutoParaOOrcamento): number | null => {
    const v = produto.sale_price
    if (v === null || v === undefined || v === '') return null
    const n = Number(v)
    return Number.isFinite(n) ? n : null
}
/**
 * O produto da precificação está pronto: existe, vale o que a precificação gravou (um centavo de tolerância) e tem o NOME que o gravador dá — o nome
 * antigo ("Orçamento I.A. Nº 24 — …", de antes do número exibido) também é desatualizado (dono do produto, 23/12/2026).
 */
const produtoEmDia = (p: PrecificacaoListada, produto: ProdutoParaOOrcamento | undefined): produto is ProdutoParaOOrcamento => {
    if (!produto) return false
    if (p.nomeDoProduto !== undefined && String(produto.name ?? '').trim() !== p.nomeDoProduto.trim()) return false
    const preco = precoDo(produto)
    // em CENTAVOS: `41102.05 − 41102.04` em ponto flutuante passa de 0,01 e acusaria um centavo como diferença
    return preco !== null && Math.abs(Math.round(preco * 100) - Math.round(p.valorVenda * 100)) <= 1
}
const produtoDa = (p: PrecificacaoListada, produtos: readonly ProdutoParaOOrcamento[]) => produtos.find((x) => String(x.code ?? '').trim() === p.codigo)

/**
 * AS PRECIFICAÇÕES QUE PRECISAM DE PRODUTO (dono do produto, 23/12/2026: "dentro dessa tabela deve estar todos os produtos precificados"): as sem
 * produto e as com o produto desatualizado (sem preço, ou com preço diferente do valor de venda em mais de um centavo). É o que o Novo Orçamento manda
 * ao lote do servidor ao abrir a lista.
 */
export function precificacoesSemProdutoEmDia(precificacoes: readonly PrecificacaoListada[], produtos: readonly ProdutoParaOOrcamento[]): string[] {
    return precificacoes.filter((p) => !produtoEmDia(p, produtoDa(p, produtos))).map((p) => p.orcamentoId)
}

/**
 * AS OPÇÕES DO SELETOR (dono do produto, 23/12/2026: "tem que aparecer tudo que foi precificado [...] Não precisa de nenhuma liberação"): uma por
 * precificação da conta, rotulada pelo número exibido e o cliente, com o valor que a precificação gravou. O item do orçamento é o PRODUTO da
 * precificação (`IA-<número>`) — é dele que a decomposição lê custo e tributos. Sem produto, ou com ele desatualizado, a opção NÃO é bloqueada: o
 * servidor o grava (o lote ao abrir; ou, escolhida, a rota de uma). Bloqueada só:
 *   - enquanto o lote roda (`atualizando`): a frase diz que está atualizando;
 *   - quando o gravador RECUSOU (`recusas`, por orçamento): a frase é a da recusa — o preço que não se forma, o vendedor sem tabela, o código
 *     repetido (`faltou-dado-recusa-nomeada.md`, não liberação);
 *   - quando o produto em dia está em tabela que este orçamento não mostra.
 * Nunca entra um valor que a precificação não tem (`ausente-vs-falso.md`).
 */
export function opcoesDasPrecificacoes(
    precificacoes: readonly PrecificacaoListada[],
    produtos: readonly ProdutoParaOOrcamento[],
    tabelasVistas: readonly string[],
    estado: { atualizando?: boolean; recusas?: ReadonlyMap<string, string> } = {},
): OpcaoDePrecificacao[] {
    const tabelas = new Set(tabelasVistas)
    return precificacoes.map((p) => {
        const rotulo = `${p.numeroExibido} — ${p.cliente}`
        const produto = produtoDa(p, produtos)
        const base = { ...p, rotulo, produtoId: produto?.id ?? null, tabelaId: produto?.commission_table_id ?? null, gerar: false }
        if (produtoEmDia(p, produto)) {
            if (!produto.commission_table_id || !tabelas.has(produto.commission_table_id)) return { ...base, bloqueio: FRASE_TABELA_DE_OUTRO_VENDEDOR }
            return { ...base, bloqueio: null }
        }
        const recusa = estado.recusas?.get(p.orcamentoId)
        if (recusa) return { ...base, bloqueio: recusa }
        if (estado.atualizando) return { ...base, bloqueio: FRASE_ATUALIZANDO }
        return { ...base, bloqueio: null, gerar: true }
    })
}

const reaisBR = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Um item da decupagem, para o aviso: o rótulo, se é o produto de uma precificação I.A. e o LUCRO que ela formou (nulo = não se sabe). */
export type ItemParaOAviso = { rotulo: string; ehPrecificacao: boolean; lucroPrecificado: number | null }

/**
 * O AVISO DA DECUPAGEM (dono do produto, 23/12/2026: "a decupagem serve para aferir, auditar exatamente os percentuais e os valores que foram
 * considerados [...] na precificação"). O produto da precificação leva o preço, o custo, os tributos e os percentuais que ela usou; as DESPESAS a
 * decupagem lê da configuração de HOJE, porque a precificação não guardou as suas (guardar é a migração proposta no PR #638, quinta rodada). Quando a
 * decupagem SEM desconto não devolve o lucro que a precificação formou (mais de um centavo), o aviso diz isso, com os dois números — nunca corrige
 * em silêncio, nunca deduz a despesa da época invertendo o preço (`regime-e-segmento-determinam-a-construcao.md`, aparição 1). `lucroDecupado` é a
 * linha do lucro por item da decupagem SEM desconto, paralela a `itens`.
 */
export function avisosDaDecupagem(itens: readonly ItemParaOAviso[], lucroDecupado: readonly number[]): string[] {
    return itens.flatMap((it, k) => {
        if (!it.ehPrecificacao || it.lucroPrecificado === null) return []
        const decupado = Math.abs(Number(lucroDecupado[k]) || 0)
        if (Math.abs(Math.round(decupado * 100) - Math.round(it.lucroPrecificado * 100)) <= 1) return []
        return [`A decupagem de "${it.rotulo}" usa as despesas da configuração de hoje — a precificação não guardou as dela: sem desconto, o lucro sai `
            + `${reaisBR(decupado)}, e a precificação formou ${reaisBR(it.lucroPrecificado)}.`]
    })
}

/**
 * O lucro que a precificação formou, do produto gravado: o % de lucro ORIGINAL sobre o TOTAL GERAL (`sale_price`, R17 — o % original incide sobre o
 * total geral, não sobre a operação interna), por unidade × quantidade.
 */
export function lucroPrecificadoDoProduto(produto: { profit_percent?: unknown; sale_price?: unknown } | null | undefined, quantidade: number): number | null {
    if (!produto) return null
    const pct = Number(produto.profit_percent)
    const base = produto.sale_price === null || produto.sale_price === undefined || produto.sale_price === '' ? NaN : Number(produto.sale_price)
    if (!Number.isFinite(pct) || !Number.isFinite(base)) return null
    return (pct / 100) * base * quantidade
}
