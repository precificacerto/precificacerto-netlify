/**
 * A ABA "Orientativo de montagem" dos Relatórios I.A. (dono do produto, 22/11/2026): por esquadria, no molde que a fábrica conhece — o desenho,
 * a tipologia e a medida no cabeçalho; depois PERFIS, ACESSÓRIOS, VIDRO e SERVIÇOS, nesta ordem. Desde 26/12/2026 abre NA TELA, com "Gerar PDF" (`relatorio-na-tela.component.tsx`).
 * No AGRUPADO por família, as esquadrias de todos os orçamentos, cada uma com o orçamento de origem. Só leitura: não grava nada e não muda o preço.
 */
import React from 'react'
import { RelatorioEmFolha, type AgrupadoNaTela } from './relatorio-em-folha.component'
import type { OrientativoDoOrcamento } from '@/lib/atendimentos-ia/orientativo-de-montagem-servidor'

type Pronto = Exclude<OrientativoDoOrcamento, { semMigracao: string }>
export const TEXTO_SEM_ESQUADRIA = 'Nenhum item calculado neste orçamento: calcule os itens para ver o orientativo de montagem.'
const MENSAGEM = 'Não foi possível ler o orientativo de montagem.'

export function OrientativoDeMontagem({ orcamentoId, numero, cliente, agrupado }: { orcamentoId: string; numero: number | string; cliente: string; agrupado?: AgrupadoNaTela }) {
    return <RelatorioEmFolha<Pronto> aba="orientativo" rotaDoOrcamento="orientativo-de-montagem" mensagemDoErro={MENSAGEM} tipoDoArquivo="orientativo_de_montagem"
        documento={(m, r, ag) => m.documentoDoOrientativoDeMontagem(r, ag)} orcamentoId={orcamentoId} numero={numero} cliente={cliente} agrupado={agrupado} atributo="data-orientativo-de-montagem" />
}
