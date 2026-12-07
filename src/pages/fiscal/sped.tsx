import React from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { SpedDemonstracao } from '@/page-parts/fiscal/demonstracao-fiscal.component'

/** Fiscal › SPED e arquivos — DEMONSTRAÇÃO DE TELA (03/12/2026): nada é gravado, assinado nem transmitido. */
export default function FiscalSped() {
    const { canView } = usePermissions()
    if (!canView(MODULES.FISCAL)) return <Layout title="SPED e arquivos"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="SPED e arquivos" subtitle="Obrigações, TXT e XML do período">
            <SpedDemonstracao />
        </Layout>
    )
}
