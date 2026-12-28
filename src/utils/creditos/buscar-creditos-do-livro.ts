/**
 * A LEITURA, no navegador, do crédito do livro novo que a DRE, o Hub e a Análise Financeira somam (`/api/creditos/dre`). O livro é fechado a
 * anon e authenticated (migração 20261228000002); a rota lê no servidor, no tenant do chamador.
 *
 * Quando a leitura falha, o bloco mostra só o crédito das notas antigas, e a tela diz isso (`ausente-vs-falso.md`: um crédito menor sem aviso
 * afirmaria que o livro está vazio). Sem a tabela no banco (409), o livro não existe e não há o que avisar.
 */
import { creditosDoLivroPorMes, type CreditoDoLivroNaDre } from './creditos-do-livro-na-dre'
import type { TributosDaCompra } from '@/utils/custo-produtos-no-dre'

export const AVISO_DO_LIVRO_NAO_LIDO =
    'Os créditos de impostos lançados nas despesas (livro de créditos) não puderam ser lidos: o bloco do custo dos produtos mostra só o crédito das notas antigas.'

export type CreditosDoLivroLidos = { porMes: Record<string, TributosDaCompra>; aviso: string | null }

export async function buscarCreditosDoLivroPorMes(de: string, ate: string): Promise<CreditosDoLivroLidos> {
    try {
        const r = await fetch(`/api/creditos/dre?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`)
        if (r.status === 409) return { porMes: {}, aviso: null }
        if (!r.ok) return { porMes: {}, aviso: AVISO_DO_LIVRO_NAO_LIDO }
        const j = await r.json() as { linhas?: CreditoDoLivroNaDre[] }
        return { porMes: creditosDoLivroPorMes(j.linhas ?? []), aviso: null }
    } catch {
        return { porMes: {}, aviso: AVISO_DO_LIVRO_NAO_LIDO }
    }
}
