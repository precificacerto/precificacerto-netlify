/**
 * A ABA "Relatório de materiais" dos Relatórios I.A. (dono do produto, 16/11/2026): o que o pedido inteiro precisa, por categoria, na ordem
 * da base de conhecimento (Perfil, Persianas, Reforço…), com os totais — a categoria é a da TABELA DE ONDE O PREÇO SAIU (22/11/2026). Desde o
 * pedido 0111 é SÓ A FOLHA (o PDF no visor), de um orçamento ou AGRUPADO por família. A leitura é `relatorio-de-materiais-servidor.ts`; o que o
 * relatório diz de cada código sem categoria, sem custo ou sem cálculo está no PDF (`relatorios-em-pdf.ts`).
 */
import React from 'react'
import { RelatorioEmFolha, type AgrupadoNaTela } from './relatorio-em-folha.component'
import type { RelatorioDeMateriaisDoOrcamento } from '@/lib/atendimentos-ia/relatorio-de-materiais-servidor'

export const TEXTO_SEM_MATERIAL = 'Nenhum material calculado neste orçamento: calcule os itens para ver o relatório.'
const MENSAGEM = 'Não foi possível ler o relatório de materiais.'

export function RelatorioDeMateriais({ orcamentoId, numero, cliente, agrupado }: { orcamentoId: string; numero: number | string; cliente: string; agrupado?: AgrupadoNaTela }) {
    return <RelatorioEmFolha<RelatorioDeMateriaisDoOrcamento> aba="materiais" rotaDoOrcamento="relatorio-de-materiais" mensagemDoErro={MENSAGEM} titulo="Relatório de materiais" tipoDoArquivo="materiais"
        pdf={(m, r, c) => m.pdfDoRelatorioDeMateriais(r, c)} orcamentoId={orcamentoId} numero={numero} cliente={cliente} agrupado={agrupado} atributo="data-relatorio-de-materiais" />
}
