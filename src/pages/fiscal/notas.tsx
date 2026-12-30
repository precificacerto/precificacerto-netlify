import React from 'react'
import { useRouter } from 'next/router'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { NotasFiscaisDemonstracao } from '@/page-parts/fiscal/demonstracao-fiscal.component'
import { NotasDeSaida } from '@/page-parts/fiscal/notas-de-saida.component'

/**
 * Fiscal › Notas fiscais. A SAÍDA é a tela de emissão (dono do produto, 29/12/2026): a lista das NF-e de saída, o "Nova NF-e" e o rascunho a
 * partir da venda (`?venda=<id>` vem do "Emitir NF-e" de Comercial › Vendas; `?rascunho=<id>` abre um rascunho). Ver o módulo `fiscal` para
 * ler; editar para criar e emitir (conferido também nas rotas). A entrada e os créditos continuam demonstração de tela.
 */
export default function FiscalNotas() {
    const { canView, canEdit } = usePermissions()
    const { query } = useRouter()
    if (!canView(MODULES.FISCAL)) return <Layout title="Notas fiscais"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    const venda = typeof query.venda === 'string' ? query.venda : null
    const rascunho = typeof query.rascunho === 'string' ? query.rascunho : null
    return (
        <Layout title="Notas fiscais" subtitle="Emissão e recebimento de NF-e">
            <NotasFiscaisDemonstracao saida={<NotasDeSaida podeEditar={canEdit(MODULES.FISCAL)} vendaInicial={venda} rascunhoInicial={rascunho} />} />
        </Layout>
    )
}
