/**
 * Os CNPJs da empresa, cadastrados PELA PRÓPRIA CONTA (Configurações), não pelo super admin (dono do produto, 06/12/2026). Cada CNPJ tem o regime
 * (Lucro Real ou Simples Nacional) e, no Simples, o Anexo e o faturamento dos últimos 12 meses: o DAS é CALCULADO desses dois (`aliquotaEfetivaDoSimples`),
 * nunca digitado. Vazio = não informado (nunca zero): sem um dos dois, o preço da família do CNPJ não se forma, e a tela diz isso.
 */
import { anexoDasFaixas } from '@/lib/simples-das'

export const REGIMES_DO_CNPJ_DA_CONTA = ['LUCRO_REAL', 'SIMPLES_NACIONAL'] as const
export type RegimeDoCnpjDaConta = (typeof REGIMES_DO_CNPJ_DA_CONTA)[number]
export type ErroDoCorpo = { campo: string; mensagem: string }

export type CorpoDoCnpjDaConta = { cnpj: string; nome: string | null; regime: RegimeDoCnpjDaConta | null; anexo: string | null; receita12m: number | null; erros: ErroDoCorpo[] }

const CAMPOS = ['cnpj', 'nome', 'regime', 'anexo', 'receita_12m']

/** O corpo do PUT /api/configuracoes/cnpjs-da-empresa: `{ cnpj, nome?, regime, anexo?, receita_12m? }`. Campo desconhecido (inclusive `tenant_id` e `por`) é recusa. */
export function lerCorpoDoCnpjDaConta(corpo: unknown): CorpoDoCnpjDaConta {
    const vazio = { cnpj: '', nome: null as string | null, regime: null as RegimeDoCnpjDaConta | null, anexo: null as string | null, receita12m: null as number | null }
    const b = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null
    if (!b) return { ...vazio, erros: [{ campo: 'corpo', mensagem: 'o corpo é { cnpj, nome, regime, anexo, receita_12m }' }] }
    const erros: ErroDoCorpo[] = Object.keys(b).filter((k) => !CAMPOS.includes(k)).map((k) => ({ campo: k, mensagem: 'campo desconhecido (só cnpj, nome, regime, anexo e receita_12m)' }))
    const cnpj = typeof b.cnpj === 'string' ? b.cnpj.replace(/\D/g, '') : ''
    if (!/^[0-9]{14}$/.test(cnpj)) erros.push({ campo: 'cnpj', mensagem: 'obrigatório: o CNPJ, com 14 dígitos' })
    const r = typeof b.regime === 'string' ? b.regime.trim().toUpperCase() : ''
    const regime = (REGIMES_DO_CNPJ_DA_CONTA as readonly string[]).includes(r) ? (r as RegimeDoCnpjDaConta) : null
    if (!regime) erros.push({ campo: 'regime', mensagem: 'obrigatório: LUCRO_REAL ou SIMPLES_NACIONAL' })
    let nome: string | null = null
    if (b.nome !== undefined && b.nome !== null && b.nome !== '') {
        if (typeof b.nome !== 'string') erros.push({ campo: 'nome', mensagem: 'tem de ser texto' })
        else if (b.nome.trim().length > 120) erros.push({ campo: 'nome', mensagem: 'no máximo 120 caracteres' })
        else nome = b.nome.trim() === '' ? null : b.nome.trim()
    }
    let anexo: string | null = null
    if (b.anexo !== undefined && b.anexo !== null && !(typeof b.anexo === 'string' && b.anexo.trim() === '')) {
        const a = anexoDasFaixas(b.anexo)
        if (!a) erros.push({ campo: 'anexo', mensagem: 'o Anexo do Simples Nacional é de I a V' })
        else if (regime !== 'SIMPLES_NACIONAL') erros.push({ campo: 'anexo', mensagem: 'o Anexo é só do Simples Nacional' })
        else anexo = a
    }
    let receita12m: number | null = null
    const bruto = b.receita_12m
    if (bruto !== undefined && bruto !== null && !(typeof bruto === 'string' && bruto.trim() === '')) {
        const n = typeof bruto === 'number' ? bruto : typeof bruto === 'string' && /^[0-9]+([.,][0-9]+)?$/.test(bruto.trim()) ? Number(bruto.trim().replace(',', '.')) : NaN
        if (!Number.isFinite(n) || n <= 0) erros.push({ campo: 'receita_12m', mensagem: 'o faturamento dos últimos 12 meses é um número maior que zero (em R$); vazio = não informado' })
        else if (regime !== 'SIMPLES_NACIONAL') erros.push({ campo: 'receita_12m', mensagem: 'o faturamento de 12 meses é só do Simples Nacional' })
        else receita12m = n
    }
    return { cnpj, nome, regime, anexo, receita12m, erros }
}
