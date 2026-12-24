/**
 * O GRAVADOR DO PRODUTO DO ORÇAMENTO I.A. — no SERVIDOR, e um só (dono do produto, 23/12/2026: "fez um levantamento, precificou, e já tem que estar
 * disponível lá dentro dos orçamentos [...] Não precisa de nenhuma liberação").
 *
 * O defeito que o originou, medido em produção em 23/12/2026: 24 precificações e só 4 produtos (24, 22, 19, 14) — exatamente as que alguém abriu e
 * salvou na tela, porque o produto só nascia no salvar dela (`gravarComoProduto(alvo)`), e o agente precificava pelo servidor sem gravar produto.
 * Agora os três caminhos chamam ESTE gravador:
 *   - o agente, logo depois de gravar a precificação (`precificarComoAgente`);
 *   - o "Salvar" da tela da precificação (a rota PATCH da precificação);
 *   - o Novo Orçamento, ao escolher uma precificação que ainda não tem produto, ou que tem produto desatualizado (`POST /api/orcamentos/precificacoes-ia/produto`).
 *
 * O que ele faz, tudo no tenant dado (supabaseAdmin, `tenant_id` em toda leitura e escrita):
 *   1. lê o orçamento e a empresa como o agente os lê, e FORMA o preço pela mesma conta (`formarPrecoDoOrcamento`);
 *   2. confere que o preço formado é o VALOR DE VENDA GRAVADO na precificação, ao centavo — o produto é a precificação, e um número que ela não tem
 *      não vira produto (`faltou-dado-recusa-nomeada.md`: nunca aproxima). Difere quando a tela trocou à mão o que o orçamento não guarda (o DAS), ou
 *      quando a configuração da empresa mudou depois do salvar: a recusa diz os dois números e manda salvar a precificação de novo;
 *   3. decide a tabela do vendedor (`tabelaDoVendedorDoOrcamento`): nenhuma ou mais de uma é recusa nomeada;
 *   4. grava a linha (`camposDoProdutoDoOrcamento`) pelo código `IA-<número>` na empresa: existe, atualiza; não existe, cria; mais de um com o código
 *      é recusa e nada é alterado (como a tela).
 */
import { supabaseAdmin } from '@/supabase/admin'
import { lerOrcamentoParaPrecificar } from './orcamento-precificado'
import { formarPrecoDoOrcamento, type ContaDoPrecoDoOrcamento, type PrecoDoOrcamento } from './preco-do-orcamento'
import { lerCnpjDasFamilias, lerEmpresaDoPreco } from './preco-do-orcamento-servidor'
import { camposDoProdutoDoOrcamento, type PrecificacaoGravada, type ProdutoDoOrcamentoGravado, type ResultadoDoProdutoDoOrcamento } from './produto-do-orcamento'
import { codigoDoProdutoDoOrcamento, nomeDoProdutoDoOrcamento } from './nome-do-produto-do-orcamento'
import { numeroExibidoDoOrcamento } from './numero-do-orcamento-servidor'
import { tabelaDoVendedorDoOrcamento, type TabelaDoVendedor } from './tabela-do-vendedor'
import {
    FRASE_PRECIFICACAO_DE_OUTRO_VENDEDOR, FRASE_PRECIFICACAO_NAO_ENCONTRADA, filtrarPeloChamador, vendedoresDosOrcamentos, type ChamadorDasPrecificacoes,
} from './precificacoes-para-o-orcamento-servidor'
import { somaDasLinhas, type OrcamentoNaPrecificacao } from './precificacao-do-orcamento'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o cliente do servidor não carrega o `Database` tipado do navegador
const db = () => supabaseAdmin as any

export type { ProdutoDoOrcamentoGravado, ResultadoDoProdutoDoOrcamento }

const centavos = (v: number) => Math.round(v * 100)
const reais = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const fraseDaPrecificacaoAusente = (numero: number) => `o orçamento ${numero} ainda não tem precificação gravada: abra a precificação e clique em Salvar`
/** O AVISO (não recusa) de quando o produto leva a precificação gravada: os dois números, ou o que falta para a conta de hoje formar o preço. */
export const fraseDoPrecoDeHojeDiferente = (gravado: number, hoje: number) =>
    `o produto leva a precificação gravada (${reais(gravado)}); a conta de hoje daria ${reais(hoje)} — para atualizar, abra a precificação e clique em Salvar`
export const fraseDoPrecoQueNaoSeFormaHoje = (gravado: number, faltas: readonly string[]) =>
    `o produto leva a precificação gravada (${reais(gravado)}); a conta de hoje não forma o preço (falta ${faltas.join('; e ')})`
export const fraseDaContaQueNaoRoda = (faltas: readonly string[]) =>
    `os tributos do produto vêm da conta da empresa, e ela não roda: falta ${faltas.join('; e ')}`
export const fraseDaInternaAusente = (numero: number) => `o orçamento ${numero} não tem a operação interna gravada: abra a precificação e clique em Salvar`
export const fraseDoCodigoRepetido = (codigo: string) => `há mais de um produto com o código ${codigo} na empresa: nenhum foi alterado`

/** Opções do Novo Orçamento: `tabelaReserva` é a tabela de produtos do vendedor escolhido lá — usada só quando o orçamento I.A. não tem a sua. */
export type OpcoesDoGravador = { tabelaReserva?: string | null }

/**
 * Lê, forma e grava: o caminho da rota da tela e do Novo Orçamento. `empresa`: a empresa já lida (o lote do Novo Orçamento a lê UMA vez para todas
 * as precificações — `lerEmpresaDoPreco` refaz as despesas do mês, e fazê-lo por orçamento seria a mesma conta N vezes).
 */
export async function gravarProdutoDoOrcamento(
    tenantId: string, orcamentoId: string, agora: Date = new Date(), empresaLida?: Awaited<ReturnType<typeof lerEmpresaDoPreco>>, opcoes: OpcoesDoGravador = {},
): Promise<ResultadoDoProdutoDoOrcamento> {
    const [orcamento, empresa] = await Promise.all([lerOrcamentoParaPrecificar(tenantId, orcamentoId), empresaLida ?? lerEmpresaDoPreco(tenantId)])
    const vinculo = await lerCnpjDasFamilias(tenantId, orcamento.itens.map((i) => String((i as { familia?: unknown }).familia ?? '')))
    if ('recusa' in vinculo) return { recusa: vinculo.recusa, tipo: 'VINCULO' }
    return gravarProdutoComOPreco(tenantId, orcamento, formarPrecoDoOrcamento(orcamento, { ...empresa, cnpjDaFamilia: vinculo.cnpj }), agora, opcoes)
}

const ate2 = (v: number) => Math.round(v * 100) / 100

/**
 * Grava com a conta JÁ FEITA: o caminho do agente, que acabou de formar e gravar a precificação (`orcamento` é o orçamento RELIDO depois da
 * gravação), e o fim do caminho das rotas.
 *
 * A PRECIFICAÇÃO GRAVADA É O FATO (dono do produto, 23/12/2026: "todos os clientes que estiverem na precificação [...] devem estar dentro da tabela
 * para ser selecionado SEM NENHUM BLOQUEIO [...] O que tiver lá tem que estar disponível para selecionar"). Medido em produção no mesmo dia: das 24
 * precificações, 22 não formam mais o preço hoje (a mão de obra mudou depois do cálculo: a reconciliação não fecha) e 1 forma outro número. Por
 * isso o preço formado hoje NÃO decide se o produto existe: quando ele não é o gravado (ou não se forma), o produto leva a precificação gravada
 * (`PrecificacaoGravada`) e a resposta traz o `aviso` com os dois números ou as faltas — aviso, nunca recusa. Recusa só o que não tem de onde vir:
 * a conta que nem roda (os tributos do produto vêm dela), a interna não gravada, a tabela, o código repetido.
 */
export async function gravarProdutoComOPreco(
    tenantId: string, orcamento: OrcamentoNaPrecificacao,
    formado: { preco: PrecoDoOrcamento; conta: ContaDoPrecoDoOrcamento } | { faltas: string[]; conta?: ContaDoPrecoDoOrcamento },
    agora: Date = new Date(), opcoes: OpcoesDoGravador = {},
): Promise<ResultadoDoProdutoDoOrcamento> {
    if (orcamento.valor_venda === null || orcamento.valor_venda === undefined) return { recusa: fraseDaPrecificacaoAusente(orcamento.numero), tipo: 'SEM_PRECIFICACAO' }
    if (!formado.conta) return { recusa: fraseDaContaQueNaoRoda('faltas' in formado ? formado.faltas : []), tipo: 'PRECO_NAO_SE_FORMA' }
    const venda = Number(orcamento.valor_venda)
    const emDia = 'preco' in formado && centavos(venda) === centavos(formado.preco.valor_venda)
    let gravado: PrecificacaoGravada | undefined
    let aviso: string | undefined
    if (!emDia) {
        if (orcamento.valor_operacao_interna === null || orcamento.valor_operacao_interna === undefined) {
            return { recusa: fraseDaInternaAusente(orcamento.numero), tipo: 'SEM_INTERNA' }
        }
        gravado = {
            valorVenda: venda,
            interna: Number(orcamento.valor_operacao_interna),
            // o custo das LINHAS gravadas do orçamento (material líquido + fabricação): é o que a conta reconcilia quando o preço se forma
            custo: ate2(somaDasLinhas(orcamento.itens)),
            comissao: Number(orcamento.comissao_percentual) || 0,
            rt: Number(orcamento.reserva_tecnica_percentual) || 0,
            lucro: Number(orcamento.lucro_projetado_percentual) || 0,
        }
        aviso = 'preco' in formado ? fraseDoPrecoDeHojeDiferente(venda, formado.preco.valor_venda) : fraseDoPrecoQueNaoSeFormaHoje(venda, formado.faltas)
    }
    const destino = await tabelaDoVendedorDoOrcamento(tenantId, orcamento.id)
    let tabela: TabelaDoVendedor
    if ('motivo' in destino) {
        // sem a tabela do vendedor da conversa (sem levantamento, sem vendedor, nenhuma ou várias): a do vendedor escolhido no Novo Orçamento
        const reserva = opcoes.tabelaReserva ? await tabelaDeProdutosDaEmpresa(tenantId, opcoes.tabelaReserva) : null
        if (!reserva) return { recusa: destino.motivo, tipo: 'SEM_TABELA' }
        tabela = reserva
    } else {
        tabela = destino.tabela
    }
    // o nome leva o NÚMERO EXIBIDO (43-ALU); a leitura que falha cai no número próprio, como a tela (a rota GET da precificação)
    const exibido = await numeroExibidoDoOrcamento(tenantId, orcamento.id).catch(() => String(orcamento.numero))
    const codigo = codigoDoProdutoDoOrcamento(orcamento.numero)
    const campos = camposDoProdutoDoOrcamento({
        tenantId, codigo, nome: nomeDoProdutoDoOrcamento(exibido, orcamento.nome), tabelaId: tabela.id, itens: orcamento.itens, conta: formado.conta, agora, gravado,
    })
    const existente = await db().from('products').select('*').eq('tenant_id', tenantId).eq('code', codigo).limit(2)
    if (existente.error) throw new Error(`products: ${existente.error.message}`)
    const linhas = (existente.data ?? []) as Array<Record<string, unknown> & { id: string }>
    if (linhas.length > 1) return { recusa: fraseDoCodigoRepetido(codigo), tipo: 'CODIGO_REPETIDO' }
    // O PRODUTO JÁ É ESTE (23/12/2026): todo campo que o gravador grava já está gravado — nada é escrito (o lote do Novo Orçamento passa por todas
    // as precificações, e "em dia" é qualquer campo, não só o preço e o nome)
    if (linhas.length === 1 && camposIguais(linhas[0], campos)) {
        const x = linhas[0]
        const produto = { id: x.id, code: String(x.code), sale_price: Number(x.sale_price), commission_table_id: String(x.commission_table_id) }
        return aviso ? { produto, tabela, aviso, inalterado: true } : { produto, tabela, inalterado: true }
    }
    const colunas = 'id, code, sale_price, commission_table_id'
    const escrita = linhas.length === 1
        ? await db().from('products').update(campos).eq('tenant_id', tenantId).eq('id', linhas[0].id).select(colunas)
        : await db().from('products').insert(campos).select(colunas)
    if (escrita.error) throw new Error(`products: ${escrita.error.message}`)
    const atingidas = (escrita.data ?? []) as ProdutoDoOrcamentoGravado[]
    if (atingidas.length !== 1) throw new Error(`products: o produto ${codigo} não foi atingido ao gravar (${atingidas.length} linhas)`)
    const p = atingidas[0]
    const produto = { id: p.id, code: p.code, sale_price: Number(p.sale_price), commission_table_id: p.commission_table_id }
    return aviso ? { produto, tabela, aviso } : { produto, tabela }
}

/**
 * O produto gravado tem TODOS os campos que o gravador grava, com o mesmo valor? `updated_at` e o `gravado_em` do destino (o relógio) não contam; número
 * compara a menos de meio centésimo (o banco guarda `numeric`); nulo só é igual a nulo (`ausente-vs-falso.md`: zero não é ausente).
 */
export function camposIguais(gravado: Record<string, unknown>, campos: Record<string, unknown>): boolean {
    const igual = (a: unknown, b: unknown): boolean => {
        if (a === null || a === undefined || b === null || b === undefined) return (a ?? null) === (b ?? null)
        if (typeof b === 'number' || typeof a === 'number') return Number.isFinite(Number(a)) && Math.abs(Number(a) - Number(b)) < 0.005
        if (typeof b === 'object') {
            const estavel = (o: unknown): unknown => (o && typeof o === 'object' && !Array.isArray(o)
                ? Object.fromEntries(Object.keys(o as object).filter((k) => k !== 'gravado_em').sort().map((k) => [k, estavel((o as Record<string, unknown>)[k])]))
                : o)
            return JSON.stringify(estavel(a)) === JSON.stringify(estavel(b))
        }
        return a === b
    }
    return Object.entries(campos).every(([k, v]) => k === 'updated_at' || igual(gravado[k], v))
}

/** A tabela de PRODUTOS da empresa com o id dado (a reserva do Novo Orçamento); outra empresa, outro tipo ou inexistente: nula. */
async function tabelaDeProdutosDaEmpresa(tenantId: string, id: string): Promise<TabelaDoVendedor | null> {
    const { data, error } = await db().from('commission_tables').select('id, name').eq('tenant_id', tenantId).eq('type', 'PRODUCT').eq('id', id).maybeSingle()
    if (error) throw new Error(`commission_tables: ${error.message}`)
    const t = data as { id: string; name: string } | null
    return t ? { id: t.id, nome: t.name } : null
}

export const LIMITE_DO_LOTE = 50
export type ResultadoDaPrecificacao = { orcamentoId: string } & ({ produto: ProdutoDoOrcamentoGravado; aviso?: string } | { recusa: string })

/**
 * O LOTE DO NOVO ORÇAMENTO (dono do produto, 23/12/2026: "dentro dessa tabela deve estar todos os produtos precificados [...] A tabela é só uma"): as
 * precificações sem produto, ou com produto desatualizado, viram produto de uma vez, pelo MESMO gravador. Uma resposta por orçamento, na ordem pedida:
 * o produto gravado, ou a recusa nomeada. O vendedor que não é administrador só leva as DELE (o vendedor do levantamento de origem); a de outro, e a
 * que não existe nesta empresa, são recusas — nunca gravadas. A empresa é lida UMA vez. A falha de um orçamento não derruba os outros.
 */
export async function gravarProdutosDasPrecificacoes(
    tenantId: string, chamador: ChamadorDasPrecificacoes, orcamentoIds: readonly string[], agora: Date = new Date(), opcoes: OpcoesDoGravador = {},
): Promise<ResultadoDaPrecificacao[]> {
    const ids = [...new Set(orcamentoIds)]
    const vendedores = await vendedoresDosOrcamentos(tenantId, ids)
    const permitidos = ids.filter((id) => {
        const v = vendedores.get(id)
        return v !== undefined && filtrarPeloChamador([{ vendedorEmployeeId: v.vendedorEmployeeId }], chamador).length === 1
    })
    const empresa = permitidos.length ? await lerEmpresaDoPreco(tenantId) : undefined
    const resultados: ResultadoDaPrecificacao[] = []
    for (const id of ids) {
        if (!vendedores.has(id)) { resultados.push({ orcamentoId: id, recusa: FRASE_PRECIFICACAO_NAO_ENCONTRADA }); continue }
        if (!permitidos.includes(id)) { resultados.push({ orcamentoId: id, recusa: FRASE_PRECIFICACAO_DE_OUTRO_VENDEDOR }); continue }
        try {
            const r = await gravarProdutoDoOrcamento(tenantId, id, agora, empresa, opcoes)
            resultados.push('recusa' in r ? { orcamentoId: id, recusa: r.recusa } : { orcamentoId: id, produto: r.produto, ...(r.aviso ? { aviso: r.aviso } : {}) })
        } catch (e) {
            resultados.push({ orcamentoId: id, recusa: `o produto não foi gravado: ${e instanceof Error ? e.message : String(e)}` })
        }
    }
    return resultados
}
