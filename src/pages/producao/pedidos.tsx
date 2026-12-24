/**
 * Produção › Pedidos (era Compras › Pedidos até 24/12/2026) — os PEDIDOS DE COMPRA (dono do produto, 24/12/2026: "Esses pedidos, eles vão existir a partir do PCP"). Substitui a
 * demonstração de tela de 03/12/2026: agora cada obra efetivada (venda com previsão de entrega) × cada categoria do PCP é um pedido, com a data
 * limite de compra e de recebimento e o que já foi comprado e recebido. A tela confere o módulo `orders` (ver); a rota confere de novo no
 * servidor, e as ações conferem o editar.
 */
import React, { useEffect } from 'react'
import { Alert, Spin } from 'antd'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { PainelDosPedidos, usePedidosDeCompra } from '@/page-parts/compras/pedidos-de-compra.component'
import { ControleDoExemplo, useModoExemplo } from '@/page-parts/pcp/modo-exemplo.component'

export default function Pedidos() {
    const { canView } = usePermissions()
    const podeVer = canView(MODULES.ORDERS)
    const { dados, erro, carregar, aoAgir, lerMateriais } = usePedidosDeCompra()
    useEffect(() => { if (podeVer) void carregar() }, [podeVer, carregar])
    // o MODO EXEMPLO (25/12/2026): só fora da produção; as ações mudam só o estado local (e o PCP desta aba)
    const exemplo = useModoExemplo()
    if (!podeVer) return <Layout title="Pedidos"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Pedidos" subtitle="O que precisa ser comprado para cada obra: a data limite de compra e de recebimento, do PCP">
            <ControleDoExemplo disponivel={exemplo.disponivel} ativo={exemplo.ativo} alternar={exemplo.alternar} />
            {exemplo.quadro ? (
                <PainelDosPedidos dados={exemplo.quadro} aoAgir={exemplo.agir}
                    lerMateriais={async () => ({ materiais: [], itensSemCalculo: ['as vendas de exemplo não têm precificação I.A.: sem lista de materiais'], semCategoria: [] })} />
            ) : (
                <>
                    {erro && <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} />}
                    {!dados && !erro && <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>}
                    {dados && <PainelDosPedidos dados={dados} aoAgir={aoAgir} lerMateriais={lerMateriais} />}
                </>
            )}
        </Layout>
    )
}
