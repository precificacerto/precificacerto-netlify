import React, { useEffect, useState } from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { MovimentacoesDemonstracao } from '@/page-parts/fluxo-da-venda/demonstracao.component'
import type { MaterialDaConta } from '@/lib/atendimentos-ia/estoque-da-conta'

/** Estoque › Movimentações — DEMONSTRAÇÃO DE TELA (03/12/2026): nada é gravado. */
export default function Movimentacoes() {
    const { canView } = usePermissions()
    const [materiais, setMateriais] = useState<MaterialDaConta[]>([])
    useEffect(() => {
        fetch('/api/estoque/materiais').then((r) => (r.ok ? r.json() : { materiais: [] as MaterialDaConta[] })).then((d: { materiais?: MaterialDaConta[] }) => setMateriais(d.materiais ?? [])).catch(() => setMateriais([]))
    }, [])
    if (!canView(MODULES.STOCK)) return <Layout title="Movimentações"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Movimentações" subtitle="Histórico de componentes — a base do SPED (Bloco K): entradas por nota e baixas da produção">
            <MovimentacoesDemonstracao materiais={materiais} />
        </Layout>
    )
}
