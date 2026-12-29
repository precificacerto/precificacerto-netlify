/**
 * A LEITURA, no navegador, do crédito do livro novo que a DRE, o Hub e a Análise Financeira somam (`/api/creditos/dre`). O livro é fechado a
 * anon e authenticated (migração 20261228000002); a rota lê no servidor, no tenant do chamador.
 *
 * Quando a leitura falha, o bloco mostra só o crédito das notas antigas, e a tela diz isso (`ausente-vs-falso.md`: um crédito menor sem aviso
 * afirmaria que o livro está vazio). Sem a tabela no banco (409), o livro não existe e não há o que avisar.
 */
import { creditosDoLivroPorMes, creditosDeDespesaDoLivro, type CreditoDeDespesaDoLivro, type CreditoDoLivroNaDre } from './creditos-do-livro-na-dre'
import type { TributosDaCompra } from '@/utils/custo-produtos-no-dre'

export const AVISO_DO_LIVRO_NAO_LIDO =
    'Os créditos de impostos lançados nas despesas (livro de créditos) não puderam ser lidos: o bloco do custo dos produtos mostra só o crédito das notas antigas, e as despesas aparecem pelo valor pago, sem a seção "Créditos sobre despesas".'

/**
 * `porMes`: o crédito do custo dos produtos (o bloco próprio). `despesas`: o crédito das outras despesas (a seção "Créditos sobre despesas").
 * `lido`: a rota respondeu (com ou sem a tabela). Falso = não se sabe o crédito; quem grava a partir dele (a precificação) não grava.
 */
export type CreditosDoLivroLidos = { porMes: Record<string, TributosDaCompra>; despesas: CreditoDeDespesaDoLivro[]; aviso: string | null; lido: boolean }

export async function buscarCreditosDoLivroPorMes(de: string, ate: string): Promise<CreditosDoLivroLidos> {
    try {
        const r = await fetch(`/api/creditos/dre?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`)
        if (r.status === 409) return { porMes: {}, despesas: [], aviso: null, lido: true }
        if (!r.ok) return { porMes: {}, despesas: [], aviso: AVISO_DO_LIVRO_NAO_LIDO, lido: false }
        const j = await r.json() as { linhas?: CreditoDoLivroNaDre[] }
        return { porMes: creditosDoLivroPorMes(j.linhas ?? []), despesas: creditosDeDespesaDoLivro(j.linhas ?? []), aviso: null, lido: true }
    } catch {
        return { porMes: {}, despesas: [], aviso: AVISO_DO_LIVRO_NAO_LIDO, lido: false }
    }
}
