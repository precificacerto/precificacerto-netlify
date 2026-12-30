/**
 * O CFOP DA VENDA POR REGRA (dono do produto, 29/12/2026: "a partir do NCM dos produtos, o CFOP, enfim, tudo pronto"). Uma tabela só:
 * natureza da operação × destino (mesma UF ou outra) × tipo do produto × destinatário. O CFOP sai daqui, é exibido na nota com a regra que o
 * deu, e pode ser sobrescrito na nota (a escolha fica no rascunho, com o motivo à vista).
 *
 * Os códigos e os textos, conferidos na Tabela de CFOP (Convênio s/nº de 15/12/1970, Anexo — Código Fiscal de Operações e Prestações, com a
 * redação dos Ajustes SINIEF; grupos 5.100 e 6.100, "Vendas de produção própria ou de terceiros"):
 *  - 5.101 / 6.101 — Venda de produção do estabelecimento;
 *  - 5.102 / 6.102 — Venda de mercadoria adquirida ou recebida de terceiros;
 *  - 6.107 — Venda de produção do estabelecimento, destinada a não contribuinte (operação interestadual);
 *  - 6.108 — Venda de mercadoria adquirida ou recebida de terceiros, destinada a não contribuinte (operação interestadual).
 * Não existe 5.107/5.108: na operação interna o não contribuinte recebe 5.101/5.102.
 *
 * O destinatário ISENTO de inscrição (indIEDest 2) na operação interestadual NÃO tem regra: ser isento de inscrição não diz se a pessoa é
 * contribuinte do ICMS (o 6.101 e o 6.107 dependem disso), e escolher o mais provável seria decidir por quem não tem o dado
 * (`faltou-dado-recusa-nomeada.md`). A nota pede a escolha explícita.
 *
 * Pura.
 */

export type NaturezaDaVenda = 'VENDA'
export type TipoDoProduto = 'PRODUZIDO' | 'REVENDA'
export type Destino = 'INTERNA' | 'INTERESTADUAL'
export type Destinatario = 'CONTRIBUINTE' | 'NAO_CONTRIBUINTE' | 'QUALQUER'

export type RegraDeCfop = { natureza: NaturezaDaVenda; destino: Destino; tipo: TipoDoProduto; destinatario: Destinatario; cfop: string; descricao: string }

export const REGRAS_DE_CFOP: readonly RegraDeCfop[] = [
    { natureza: 'VENDA', destino: 'INTERNA', tipo: 'PRODUZIDO', destinatario: 'QUALQUER', cfop: '5101', descricao: 'Venda de produção do estabelecimento' },
    { natureza: 'VENDA', destino: 'INTERNA', tipo: 'REVENDA', destinatario: 'QUALQUER', cfop: '5102', descricao: 'Venda de mercadoria adquirida ou recebida de terceiros' },
    { natureza: 'VENDA', destino: 'INTERESTADUAL', tipo: 'PRODUZIDO', destinatario: 'CONTRIBUINTE', cfop: '6101', descricao: 'Venda de produção do estabelecimento' },
    { natureza: 'VENDA', destino: 'INTERESTADUAL', tipo: 'REVENDA', destinatario: 'CONTRIBUINTE', cfop: '6102', descricao: 'Venda de mercadoria adquirida ou recebida de terceiros' },
    { natureza: 'VENDA', destino: 'INTERESTADUAL', tipo: 'PRODUZIDO', destinatario: 'NAO_CONTRIBUINTE', cfop: '6107', descricao: 'Venda de produção do estabelecimento, destinada a não contribuinte' },
    { natureza: 'VENDA', destino: 'INTERESTADUAL', tipo: 'REVENDA', destinatario: 'NAO_CONTRIBUINTE', cfop: '6108', descricao: 'Venda de mercadoria adquirida ou recebida de terceiros, destinada a não contribuinte' },
]

export type CfopDaRegra = { cfop: string; regra: RegraDeCfop } | { cfop: null; motivo: string }

const uf = (v: string | null | undefined) => (v ?? '').trim().toUpperCase()

/** O CFOP pela tabela. `indIEDest`: 1 contribuinte, 2 isento, 9 não contribuinte; nulo = não respondido. */
export function cfopPorRegra(a: { tipoProduto: string | null; ufEmitente: string | null; ufDestino: string | null; indIEDest: 1 | 2 | 9 | null }): CfopDaRegra {
    const ue = uf(a.ufEmitente)
    const ud = uf(a.ufDestino)
    if (!ue || !ud) return { cfop: null, motivo: 'falta a UF do emitente ou do destinatário' }
    const tipo = (a.tipoProduto ?? '').trim().toUpperCase()
    if (tipo !== 'PRODUZIDO' && tipo !== 'REVENDA') return { cfop: null, motivo: 'falta o tipo do produto (produção própria ou revenda)' }
    const destino: Destino = ue === ud ? 'INTERNA' : 'INTERESTADUAL'
    let quem: Destinatario = 'QUALQUER'
    if (destino === 'INTERESTADUAL') {
        if (a.indIEDest === 1) quem = 'CONTRIBUINTE'
        else if (a.indIEDest === 9) quem = 'NAO_CONTRIBUINTE'
        else if (a.indIEDest === 2) return { cfop: null, motivo: 'destinatário isento de inscrição em outra UF: a tabela não decide entre 6101/6102 (contribuinte) e 6107/6108 (não contribuinte) — escolha o CFOP na nota' }
        else return { cfop: null, motivo: 'falta o indicador de IE do destinatário (contribuinte, isento ou não contribuinte): o CFOP interestadual depende dele' }
    }
    const regra = REGRAS_DE_CFOP.find((r) => r.destino === destino && r.tipo === tipo && (r.destinatario === quem || r.destinatario === 'QUALQUER'))
    return regra ? { cfop: regra.cfop, regra } : { cfop: null, motivo: 'nenhuma regra de CFOP para a operação' }
}

/** O CFOP escolhido na nota: 4 dígitos de saída (5 interna, 6 interestadual). A coerência com o destino é conferida pelo rascunho. */
export function validarCfopEscolhido(v: unknown): { cfop: string } | { erro: string } {
    const t = typeof v === 'string' ? v.replace(/\D/g, '') : ''
    return /^[56]\d{3}$/.test(t) ? { cfop: t } : { erro: `CFOP de saída tem 4 dígitos e começa por 5 (interna) ou 6 (interestadual): "${String(v)}"` }
}
