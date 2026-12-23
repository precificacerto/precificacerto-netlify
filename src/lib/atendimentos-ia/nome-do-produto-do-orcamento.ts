/**
 * O código e o nome do PRODUTO que o orçamento I.A. vira na tabela do vendedor (dono do produto, 16/11/2026). Puro e sem servidor: a tela de
 * precificação o importa. Um código por orçamento, para precificar de novo atualizar o mesmo produto (`gravarComoProduto`).
 */
export const codigoDoProdutoDoOrcamento = (numero: number) => `IA-${numero}`
/** O nome: o NÚMERO EXIBIDO (43-ALU; o número próprio quando o orçamento não tem família) e o cliente (dono do produto, 23/12/2026). */
export const nomeDoProdutoDoOrcamento = (numeroExibido: string, nome: string) => `${numeroExibido.trim()} — ${nome.trim()}`
