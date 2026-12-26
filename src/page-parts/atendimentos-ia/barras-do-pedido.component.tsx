/**
 * A ABA "Barras do pedido" dos Relatórios I.A. (dono do produto, 22/11/2026): "a relação das barras e como elas devem ser cortadas para que a
 * gente consiga identificar um aproveitamento do pedido." Por perfil + cor, uma barra por linha, com as frações (medida, corte e origem) e a
 * sobra, e o resumo por perfil. Desde 26/12/2026 abre NA TELA, com "Gerar PDF" (`relatorio-na-tela.component.tsx`). No AGRUPADO por família, o plano é o do CONJUNTO: os cortes de
 * todos os orçamentos no mesmo plano, por perfil + cor — o ganho do pedido grande. Não muda o preço do orçamento.
 */
import React from 'react'
import { RelatorioEmFolha, type AgrupadoNaTela } from './relatorio-em-folha.component'
import type { BarrasDoPedidoDoOrcamento } from '@/lib/atendimentos-ia/barras-do-pedido-servidor'
import { AVISO_DAS_BARRAS_DO_PEDIDO } from '@/lib/atendimentos-ia/relatorios-em-pdf'

type Pronto = Exclude<BarrasDoPedidoDoOrcamento, { semMigracao: string }>
export const TEXTO_SEM_BARRA = 'Nenhuma peça de corte neste orçamento: calcule os itens para ver as barras do pedido.'
export const AVISO_DO_PRECO = AVISO_DAS_BARRAS_DO_PEDIDO
const MENSAGEM = 'Não foi possível ler as barras do pedido.'

export function BarrasDoPedidoDoOrcamento({ orcamentoId, numero, cliente, agrupado }: { orcamentoId: string; numero: number | string; cliente: string; agrupado?: AgrupadoNaTela }) {
    return <RelatorioEmFolha<Pronto> aba="barras" rotaDoOrcamento="barras-do-pedido" mensagemDoErro={MENSAGEM} tipoDoArquivo="barras_do_pedido"
        documento={(m, r, ag) => m.documentoDasBarrasDoPedido(r, ag)} orcamentoId={orcamentoId} numero={numero} cliente={cliente} agrupado={agrupado} atributo="data-barras-do-pedido" />
}
