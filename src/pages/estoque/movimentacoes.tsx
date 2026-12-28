import React from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { MovimentacoesDoEstoque } from '@/page-parts/estoque/movimentacoes.component'

/**
 * Produção › Movimentações — o ESTOQUE POR LOTES (dono do produto, 28/12/2026): o panorama do período, a ficha de cada item (PEPS), a entrada
 * pelo XML da NF-e (ou manual), o ajuste de inventário e as pendências da baixa da produção. Substitui a demonstração de 03/12/2026.
 */
export default function Movimentacoes() {
    const { canView, canEdit } = usePermissions()
    if (!canView(MODULES.STOCK)) return <Layout title="Movimentações"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Movimentações" subtitle="Estoque por lotes (PEPS): entradas pela nota fiscal, baixas da produção e ajustes — a base do SPED (Bloco K)">
            <MovimentacoesDoEstoque podeEditar={canEdit(MODULES.STOCK)} />
        </Layout>
    )
}
