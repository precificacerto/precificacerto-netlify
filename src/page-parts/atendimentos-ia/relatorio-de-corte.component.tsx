/**
 * A ABA "Relatório de corte" dos Relatórios I.A. (dono do produto, 16/11/2026): por categoria da base de conhecimento, cada código com as
 * peças a cortar — a medida, o corte, a posição e a quantidade — e o plano de barras que o cálculo gravou. Desde o pedido 0111 é SÓ A FOLHA (o PDF
 * no visor), de um orçamento ou AGRUPADO por família (a origem de cada linha somada vai na última coluna).
 */
import React from 'react'
import { RelatorioEmFolha, type AgrupadoNaTela } from './relatorio-em-folha.component'
import type { RelatorioDeCorteDoOrcamento } from '@/lib/atendimentos-ia/relatorio-de-corte-servidor'

export const TEXTO_SEM_PECA = 'Nenhuma peça de corte neste orçamento: calcule os itens para ver o relatório.'
const lista = (ordens: readonly number[]) => `${ordens.length === 1 ? 'O item' : 'Os itens'} ${ordens.join(', ')}`
export const fraseDosItensSemCalculoNoCorte = (ordens: readonly number[]) =>
    `${lista(ordens)} ${ordens.length === 1 ? 'não tem' : 'não têm'} cálculo: as peças ${ordens.length === 1 ? 'dele' : 'deles'} não estão neste relatório.`
export const fraseDosItensSemPecas = (ordens: readonly number[]) =>
    `${lista(ordens)} ${ordens.length === 1 ? 'foi calculado' : 'foram calculados'} antes do relatório de corte existir: recalcule o orçamento para ver as peças ${ordens.length === 1 ? 'dele' : 'deles'}.`
const MENSAGEM = 'Não foi possível ler o relatório de corte.'

export function RelatorioDeCorte({ orcamentoId, numero, cliente, agrupado }: { orcamentoId: string; numero: number | string; cliente: string; agrupado?: AgrupadoNaTela }) {
    return <RelatorioEmFolha<Exclude<RelatorioDeCorteDoOrcamento, { semMigracao: string }>> aba="corte" rotaDoOrcamento="relatorio-de-corte" mensagemDoErro={MENSAGEM} titulo="Relatório de corte" tipoDoArquivo="corte"
        pdf={(m, r, c) => m.pdfDoRelatorioDeCorte(r, c)} orcamentoId={orcamentoId} numero={numero} cliente={cliente} agrupado={agrupado} atributo="data-relatorio-de-corte" />
}
