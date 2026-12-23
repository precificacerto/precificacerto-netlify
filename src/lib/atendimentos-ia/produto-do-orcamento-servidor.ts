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
import { camposDoProdutoDoOrcamento, type ProdutoDoOrcamentoGravado, type ResultadoDoProdutoDoOrcamento } from './produto-do-orcamento'
import { codigoDoProdutoDoOrcamento, nomeDoProdutoDoOrcamento } from './nome-do-produto-do-orcamento'
import { numeroExibidoDoOrcamento } from './numero-do-orcamento-servidor'
import { tabelaDoVendedorDoOrcamento } from './tabela-do-vendedor'
import {
    FRASE_PRECIFICACAO_DE_OUTRO_VENDEDOR, FRASE_PRECIFICACAO_NAO_ENCONTRADA, filtrarPeloChamador, vendedoresDosOrcamentos, type ChamadorDasPrecificacoes,
} from './precificacoes-para-o-orcamento-servidor'
import type { OrcamentoNaPrecificacao } from './precificacao-do-orcamento'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o cliente do servidor não carrega o `Database` tipado do navegador
const db = () => supabaseAdmin as any

export type { ProdutoDoOrcamentoGravado, ResultadoDoProdutoDoOrcamento }

const centavos = (v: number) => Math.round(v * 100)
const reais = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const fraseDoPrecoQueNaoSeForma = (faltas: readonly string[]) => `o preço não se forma: falta ${faltas.join('; e ')}`
export const fraseDaPrecificacaoAusente = (numero: number) => `o orçamento ${numero} ainda não tem precificação gravada: abra a precificação e clique em Salvar`
export const fraseDoPrecoDivergente = (gravado: number, formado: number) =>
    `a precificação gravada (${reais(gravado)}) não é o preço que a conta forma hoje (${reais(formado)}): abra a precificação e clique em Salvar — `
    + 'o produto não é gravado com um valor que a precificação não tem'
export const fraseDoCodigoRepetido = (codigo: string) => `há mais de um produto com o código ${codigo} na empresa: nenhum foi alterado`

/**
 * Lê, forma e grava: o caminho da rota da tela e do Novo Orçamento. `empresa`: a empresa já lida (o lote do Novo Orçamento a lê UMA vez para todas
 * as precificações — `lerEmpresaDoPreco` refaz as despesas do mês, e fazê-lo por orçamento seria a mesma conta N vezes).
 */
export async function gravarProdutoDoOrcamento(
    tenantId: string, orcamentoId: string, agora: Date = new Date(), empresaLida?: Awaited<ReturnType<typeof lerEmpresaDoPreco>>,
): Promise<ResultadoDoProdutoDoOrcamento> {
    const [orcamento, empresa] = await Promise.all([lerOrcamentoParaPrecificar(tenantId, orcamentoId), empresaLida ?? lerEmpresaDoPreco(tenantId)])
    const vinculo = await lerCnpjDasFamilias(tenantId, orcamento.itens.map((i) => String((i as { familia?: unknown }).familia ?? '')))
    if ('recusa' in vinculo) return { recusa: vinculo.recusa, tipo: 'VINCULO' }
    const r = formarPrecoDoOrcamento(orcamento, { ...empresa, cnpjDaFamilia: vinculo.cnpj })
    if ('faltas' in r) return { recusa: fraseDoPrecoQueNaoSeForma(r.faltas), tipo: 'PRECO_NAO_SE_FORMA' }
    return gravarProdutoComOPreco(tenantId, orcamento, r, agora)
}

/**
 * Grava com o preço JÁ FORMADO: o caminho do agente, que acabou de formar e gravar a precificação (`orcamento` é o orçamento RELIDO depois da
 * gravação, com o valor de venda novo).
 */
export async function gravarProdutoComOPreco(
    tenantId: string, orcamento: OrcamentoNaPrecificacao, formado: { preco: PrecoDoOrcamento; conta: ContaDoPrecoDoOrcamento }, agora: Date = new Date(),
): Promise<ResultadoDoProdutoDoOrcamento> {
    if (orcamento.valor_venda === null || orcamento.valor_venda === undefined) return { recusa: fraseDaPrecificacaoAusente(orcamento.numero), tipo: 'SEM_PRECIFICACAO' }
    const gravado = Number(orcamento.valor_venda)
    if (centavos(gravado) !== centavos(formado.preco.valor_venda)) return { recusa: fraseDoPrecoDivergente(gravado, formado.preco.valor_venda), tipo: 'PRECO_DIVERGENTE' }
    const destino = await tabelaDoVendedorDoOrcamento(tenantId, orcamento.id)
    if ('motivo' in destino) return { recusa: destino.motivo, tipo: 'SEM_TABELA' }
    // o nome leva o NÚMERO EXIBIDO (43-ALU); a leitura que falha cai no número próprio, como a tela (a rota GET da precificação)
    const exibido = await numeroExibidoDoOrcamento(tenantId, orcamento.id).catch(() => String(orcamento.numero))
    const codigo = codigoDoProdutoDoOrcamento(orcamento.numero)
    const campos = camposDoProdutoDoOrcamento({
        tenantId, codigo, nome: nomeDoProdutoDoOrcamento(exibido, orcamento.nome), tabelaId: destino.tabela.id, itens: orcamento.itens, conta: formado.conta, agora,
    })
    const existente = await db().from('products').select('id').eq('tenant_id', tenantId).eq('code', codigo).limit(2)
    if (existente.error) throw new Error(`products: ${existente.error.message}`)
    const linhas = (existente.data ?? []) as Array<{ id: string }>
    if (linhas.length > 1) return { recusa: fraseDoCodigoRepetido(codigo), tipo: 'CODIGO_REPETIDO' }
    const colunas = 'id, code, sale_price, commission_table_id'
    const escrita = linhas.length === 1
        ? await db().from('products').update(campos).eq('tenant_id', tenantId).eq('id', linhas[0].id).select(colunas)
        : await db().from('products').insert(campos).select(colunas)
    if (escrita.error) throw new Error(`products: ${escrita.error.message}`)
    const atingidas = (escrita.data ?? []) as ProdutoDoOrcamentoGravado[]
    if (atingidas.length !== 1) throw new Error(`products: o produto ${codigo} não foi atingido ao gravar (${atingidas.length} linhas)`)
    const p = atingidas[0]
    return { produto: { id: p.id, code: p.code, sale_price: Number(p.sale_price), commission_table_id: p.commission_table_id }, tabela: destino.tabela }
}

export const LIMITE_DO_LOTE = 50
export type ResultadoDaPrecificacao = { orcamentoId: string } & ({ produto: ProdutoDoOrcamentoGravado } | { recusa: string })

/**
 * O LOTE DO NOVO ORÇAMENTO (dono do produto, 23/12/2026: "dentro dessa tabela deve estar todos os produtos precificados [...] A tabela é só uma"): as
 * precificações sem produto, ou com produto desatualizado, viram produto de uma vez, pelo MESMO gravador. Uma resposta por orçamento, na ordem pedida:
 * o produto gravado, ou a recusa nomeada. O vendedor que não é administrador só leva as DELE (o vendedor do levantamento de origem); a de outro, e a
 * que não existe nesta empresa, são recusas — nunca gravadas. A empresa é lida UMA vez. A falha de um orçamento não derruba os outros.
 */
export async function gravarProdutosDasPrecificacoes(
    tenantId: string, chamador: ChamadorDasPrecificacoes, orcamentoIds: readonly string[], agora: Date = new Date(),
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
            const r = await gravarProdutoDoOrcamento(tenantId, id, agora, empresa)
            resultados.push('recusa' in r ? { orcamentoId: id, recusa: r.recusa } : { orcamentoId: id, produto: r.produto })
        } catch (e) {
            resultados.push({ orcamentoId: id, recusa: `o produto não foi gravado: ${e instanceof Error ? e.message : String(e)}` })
        }
    }
    return resultados
}
