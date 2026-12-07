import React from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { SetoresDosAgentesDemonstracao } from '@/page-parts/fluxo-da-venda/demonstracao.component'

/** Agentes I.A. › Setores dos agentes — DEMONSTRAÇÃO DE TELA (03/12/2026). Nada é gravado. */
export default function SetoresDosAgentes() {
    const { canView } = usePermissions()
    if (!canView(MODULES.ORCAMENTISTA)) return <Layout title="Setores dos agentes"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Setores dos agentes" subtitle="Qual agente comanda qual setor, como é acionado e quem fala com ele">
            <SetoresDosAgentesDemonstracao />
        </Layout>
    )
}
