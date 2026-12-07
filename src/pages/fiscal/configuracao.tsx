import React from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { ConfiguracaoFiscalDemonstracao } from '@/page-parts/fiscal/demonstracao-fiscal.component'

/** Fiscal › Configuração fiscal — DEMONSTRAÇÃO DE TELA (03/12/2026): nada é gravado, assinado nem transmitido. */
export default function FiscalConfiguracao() {
    const { canView } = usePermissions()
    if (!canView(MODULES.FISCAL)) return <Layout title="Configuração fiscal"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Configuração fiscal" subtitle="Empresa, certificado digital, provedor e regras">
            <ConfiguracaoFiscalDemonstracao />
        </Layout>
    )
}
