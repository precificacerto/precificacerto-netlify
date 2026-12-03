import React from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { PedidosDemonstracao } from '@/page-parts/fluxo-da-venda/demonstracao.component'

/** Compras › Pedidos — DEMONSTRAÇÃO DE TELA (03/12/2026): capturado → comprado → recebido → concluído. Nada é gravado. */
export default function Pedidos() {
    const { canView } = usePermissions()
    if (!canView(MODULES.ORDERS)) return <Layout title="Pedidos"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Pedidos" subtitle="A venda efetivada vira pedido: capturar do estoque, comprar, receber e concluir a produção">
            <PedidosDemonstracao />
        </Layout>
    )
}
