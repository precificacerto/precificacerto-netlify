import React, { useEffect, useState } from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { ComprasDemonstracao } from '@/page-parts/fluxo-da-venda/demonstracao.component'
import type { MaterialDaConta } from '@/lib/atendimentos-ia/estoque-da-conta'

/** Compras › Compras — DEMONSTRAÇÃO DE TELA (03/12/2026): o que foi comprado e o que está em aberto; compra agrupada ou avulsa. */
export default function Compras() {
    const { canView } = usePermissions()
    const [materiais, setMateriais] = useState<MaterialDaConta[]>([])
    useEffect(() => {
        fetch('/api/estoque/materiais').then((r) => (r.ok ? r.json() : { materiais: [] as MaterialDaConta[] })).then((d: { materiais?: MaterialDaConta[] }) => setMateriais(d.materiais ?? [])).catch(() => setMateriais([]))
    }, [])
    if (!canView(MODULES.STOCK)) return <Layout title="Compras"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Compras" subtitle="O que foi comprado e o que está em aberto">
            <ComprasDemonstracao materiais={materiais} />
        </Layout>
    )
}
