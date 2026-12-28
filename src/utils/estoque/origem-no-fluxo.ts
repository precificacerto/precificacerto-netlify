/**
 * A ORIGEM no Fluxo de Caixa da conta a pagar que veio de uma nota de compra (dono do produto, 28/12/2026: "as parcelas que vierem com a nota
 * carregam as credenciais de identificação da nota e do fornecedor, bem como o valor"). Puro: monta o texto a partir da origem LIDA do vínculo
 * (`/api/cash-entries/origem-das-notas`), nunca da descrição gravada no lançamento, que o Financeiro pode editar.
 */
import { cnpjFormatado, descricaoDaParcela } from './condicao-de-pagamento'

export type OrigemNaTela = {
    numero: string; serie: string; chave: string | null; emitidaEm: string; valorTotal: number | null
    fornecedor: { cnpj: string; razaoSocial: string; uf: string | null }
    parcela: number; de: number; duplicata: string | null
}

/** "NF 124-1 · Dup 001 (1/3) · Fornecedor X Ltda · CNPJ 12.345.678/0001-90" */
export const rotuloDaOrigem = (o: OrigemNaTela): string =>
    descricaoDaParcela({ numero: o.numero, serie: o.serie, fornecedor: o.fornecedor.razaoSocial, cnpj: o.fornecedor.cnpj }, o.duplicata, o.parcela, o.de)

/** As linhas do detalhe (o tooltip): a chave, a emissão, o total da nota e o fornecedor com a UF. */
export function detalheDaOrigem(o: OrigemNaTela, brl: (v: number) => string): string[] {
    return [
        `Nota ${o.numero}, série ${o.serie}, emitida em ${o.emitidaEm.split('-').reverse().join('/')}`,
        ...(o.chave ? [`Chave ${o.chave}`] : ['Entrada manual (sem chave de acesso)']),
        `${o.fornecedor.razaoSocial} · CNPJ ${cnpjFormatado(o.fornecedor.cnpj)}${o.fornecedor.uf ? ` · ${o.fornecedor.uf}` : ''}`,
        `Parcela ${o.parcela} de ${o.de}${o.duplicata ? ` · duplicata ${o.duplicata}` : ''} · total da nota ${o.valorTotal === null ? '—' : brl(o.valorTotal)}`,
    ]
}
