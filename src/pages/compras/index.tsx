import React from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { ComprasDemonstracao } from '@/page-parts/fluxo-da-venda/demonstracao.component'

/** Compras — DEMONSTRAÇÃO DE TELA (03/12/2026): o relatório de material das vendas efetivadas. Nada é gravado. */
export default function Compras() {
    const { canView } = usePermissions()
    if (!canView(MODULES.STOCK)) return <Layout title="Compras"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Pedidos" subtitle="Compras — cada venda efetivada vira pedido: alocar, o que falta e a lista de compra">
            <ComprasDemonstracao />
        </Layout>
    )
}
