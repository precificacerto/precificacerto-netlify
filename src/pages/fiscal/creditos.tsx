import React, { useEffect, useState } from 'react'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { getTenantId } from '@/utils/get-tenant-id'
import { CreditosTab } from '@/components/creditos/creditos-tab.component'

/**
 * Fiscal › Créditos (03/12/2026, dono do produto): a aba Créditos que ficava no fim do Controle Financeiro, com o MESMO componente e os mesmos
 * dados (as notas de compra lançadas, o crédito de cada tributo e o quadro de apuração). Não é demonstração: lê o que já existe.
 */
export default function FiscalCreditos() {
    const { canView } = usePermissions()
    const [tenantId, setTenantId] = useState<string | null>(null)
    useEffect(() => { getTenantId().then((id) => { if (id) setTenantId(id) }).catch((): void => undefined) }, [])
    if (!canView(MODULES.FISCAL)) return <Layout title="Créditos"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Créditos" subtitle="De onde saiu cada crédito das notas de compra, e a apuração do período">
            {tenantId ? <CreditosTab tenantId={tenantId} /> : <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>Carregando...</div>}
        </Layout>
    )
}
