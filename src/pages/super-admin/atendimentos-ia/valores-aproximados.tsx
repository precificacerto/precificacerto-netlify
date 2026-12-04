/**
 * Atendimentos I.A. → Valores aproximados (pedido 0116). Só o super admin.
 *
 * A lista geral, de todos os orçamentos, dos componentes que não tinham preço em nenhuma tabela vigente e entraram no cálculo com o preço do mais
 * próximo — o apanhado para pedir os preços reais. Por COMPONENTE, com a contagem de orçamentos e o nome das empresas: nada do conteúdo da conta
 * (REGRA INVIOLÁVEL do super admin). O valor aproximado não é gravado na tabela do fornecedor e some sozinho quando o preço real entra.
 * TUDO PELA ROTA, nada pelo cliente do Supabase; falha de leitura aparece como ERRO, nunca como "nenhum valor aproximado".
 */
import React, { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Alert, Button, Empty, Table, Tag } from 'antd'
import { Layout } from '@/components/layout/layout.component'
import { PAGE_TITLES } from '@/constants/page-titles'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/use-auth.hook'
import { ROTAS_DO_CATALOGO } from '@/utils/atendimentos-ia-catalogo'
import { chamarRota } from '@/page-parts/atendimentos-ia/api'
import type { ValorAproximadoDaLista } from '@/lib/atendimentos-ia/valores-aproximados-servidor'

const brl = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`
type Resposta = { valores: ValorAproximadoDaLista[]; semMigracao: boolean }

export default function ValoresAproximados() {
    const router = useRouter()
    const { currentUser } = useAuth()
    const ehSuperAdmin = !!currentUser?.is_super_admin
    const [resposta, setResposta] = useState<Resposta | null>(null)
    const [erro, setErro] = useState<string | null>(null)

    const carregar = useCallback(async () => {
        try { setResposta(await chamarRota<Resposta>(ROTAS_DO_CATALOGO.valoresAproximados)); setErro(null) } catch (e) { setErro((e as Error).message) }
    }, [])
    useEffect(() => { if (ehSuperAdmin) carregar() }, [ehSuperAdmin, carregar])

    if (currentUser && !ehSuperAdmin) { router.replace(ROUTES.DASHBOARD); return null }
    if (!ehSuperAdmin) return null

    return (
        <Layout title={PAGE_TITLES.SUPER_ADMIN_IA_VALORES_APROXIMADOS} subtitle="Componentes sem preço em nenhuma tabela vigente que entraram nos orçamentos com o valor do mais próximo. É a lista para pedir os preços reais.">
            {erro ? (
                <Alert type="error" showIcon message="Não foi possível ler os valores aproximados." description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} />
            ) : resposta?.semMigracao ? (
                <Alert type="warning" showIcon message="A estrutura do banco dos valores aproximados ainda não foi aplicada (migração 20261203000500)." />
            ) : (
                <div className="pc-card--table">
                    <Table<ValorAproximadoDaLista>
                        rowKey={(v) => `${v.caminho}|${v.codigo_do_motor}|${v.codigo_usado}`}
                        loading={resposta === null}
                        dataSource={resposta?.valores ?? []}
                        pagination={false}
                        locale={{ emptyText: <Empty description="Nenhum orçamento com valor aproximado." /> }}
                        columns={[
                            { title: 'Componente sem preço', render: (_, v) => <><strong>{v.codigo_do_motor}</strong>{v.descricao_do_motor ? <div>{v.descricao_do_motor}</div> : null}</> },
                            { title: 'Valor usado', render: (_, v) => <><strong>{v.codigo_usado}</strong> {brl(v.valor_usado)}{v.descricao_usada ? <div>{v.descricao_usada}</div> : null}</> },
                            { title: 'Regra', render: (_, v) => <Tag>{v.regra === 'mesmo_codigo' ? 'mesmo código base' : 'mesmo tipo de peça'}</Tag> },
                            { title: 'Orçamentos', dataIndex: 'orcamentos', align: 'right' },
                            { title: 'Empresas', render: (_, v) => v.empresas.join(', ') },
                        ]}
                    />
                </div>
            )}
        </Layout>
    )
}
