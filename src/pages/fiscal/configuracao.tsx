import React from 'react'
import { useRouter } from 'next/router'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { ConfiguracaoFiscal } from '@/page-parts/fiscal/configuracao-fiscal.component'

/**
 * Fiscal › Configuração fiscal (cadastro fiscal para emitir, 29/12/2026): o painel "Pronto para emitir", a empresa emitente, as categorias e
 * os produtos com a classificação fiscal, e as regras de CFOP — gravando de verdade. Certificado, provedor, responsável técnico, situação na
 * Receita e contador continuam demonstração (dependem da API do emissor).
 */
export default function FiscalConfiguracao() {
    const { canView, canEdit, isAdmin, isSuperAdmin } = usePermissions()
    const router = useRouter()
    if (!canView(MODULES.FISCAL)) return <Layout title="Configuração fiscal"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    const aba = typeof router.query.aba === 'string' ? router.query.aba : undefined
    return (
        <Layout title="Configuração fiscal" subtitle="Pronto para emitir, empresa, classificação dos produtos e CFOP">
            <ConfiguracaoFiscal podeEditar={canEdit(MODULES.FISCAL)} ehAdmin={!!(isAdmin || isSuperAdmin)} abaInicial={aba} />
        </Layout>
    )
}
