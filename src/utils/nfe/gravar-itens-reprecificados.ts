/**
 * O 2º DEGRAU DA CASCATA, GRAVADO NA EFETIVAÇÃO (dono do produto, 30/12/2026): depois que a venda grava os itens com o desconto repartido entre
 * as linhas (`distributeDiscountToItems`), a tela pede ao servidor que grave os ITENS REPRECIFICADOS (a família da Precificação repartida entre
 * os itens dela; fato histórico). A falha NÃO desfaz a venda: vira um aviso, e a emissão da NF-e calcula na hora (marcado "calculado agora").
 */
export const AVISO_SEM_ITENS_REPRECIFICADOS =
    'Os itens reprecificados da venda (o valor pós-desconto de cada item, para a NF-e) não foram gravados agora; a emissão da nota os calcula na hora.'

export async function gravarItensReprecificados(saleId: string, buscar: typeof fetch = fetch): Promise<string | null> {
    try {
        const r = await buscar('/api/fiscal/nfe/itens-reprecificados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ saleId }) })
        return r.ok ? null : AVISO_SEM_ITENS_REPRECIFICADOS
    } catch { return AVISO_SEM_ITENS_REPRECIFICADOS }
}
