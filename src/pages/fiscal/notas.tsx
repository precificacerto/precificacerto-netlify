import React from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { NotasFiscaisDemonstracao } from '@/page-parts/fiscal/demonstracao-fiscal.component'

/** Fiscal › Notas fiscais — DEMONSTRAÇÃO DE TELA (03/12/2026): nada é gravado, assinado nem transmitido. */
export default function FiscalNotas() {
    const { canView } = usePermissions()
    if (!canView(MODULES.FISCAL)) return <Layout title="Notas fiscais"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Notas fiscais" subtitle="Emissão e recebimento de NF-e">
            <NotasFiscaisDemonstracao />
        </Layout>
    )
}
