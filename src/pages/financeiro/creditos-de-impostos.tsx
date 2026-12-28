/**
 * Financeiro › Créditos de impostos (dono do produto, 28/12/2026): o livro de créditos (`credito_lancamento`) por mês × tributo, com a origem de
 * cada valor, e a lista das despesas sem documento fiscal do mês, com "Vincular documento". O módulo é o do Fluxo de Caixa (`cash_flow`), o
 * mesmo que as rotas `/api/creditos/*` conferem no servidor. A tela "Fiscal › Créditos" (as notas de compra antigas) continua como está.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, DatePicker, Space } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { PainelDosCreditos, rotuloDoMes, type DespesaSemDocumento } from '@/page-parts/creditos/creditos-de-impostos.component'
import { VincularDocumentoModal } from '@/components/creditos/secao-creditos.component'
import type { LinhaComOrigem, Quadro } from '@/utils/creditos/quadro-de-creditos'

export default function CreditosDeImpostos() {
    const { canView, canEdit } = usePermissions()
    const [periodo, setPeriodo] = useState<[Dayjs, Dayjs]>([dayjs().startOf('year'), dayjs().endOf('month')])
    const [mes, setMes] = useState<Dayjs>(dayjs().startOf('month'))
    const [quadro, setQuadro] = useState<{ quadro: Quadro; linhas: LinhaComOrigem[] } | null>(null)
    const [semDocumento, setSemDocumento] = useState<DespesaSemDocumento[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [vincular, setVincular] = useState<DespesaSemDocumento | null>(null)

    const lerQuadro = useCallback(async () => {
        setQuadro(null)
        const r = await fetch(`/api/creditos/quadro?de=${periodo[0].startOf('month').format('YYYY-MM-DD')}&ate=${periodo[1].endOf('month').format('YYYY-MM-DD')}`)
        const j = await r.json().catch(() => ({}))
        if (!r.ok) { setErro(j.error ?? 'O livro de créditos não foi lido.'); return }
        setErro(null); setQuadro(j)
    }, [periodo])
    const lerSemDocumento = useCallback(async () => {
        setSemDocumento(null)
        const r = await fetch(`/api/creditos/sem-documento?de=${mes.startOf('month').format('YYYY-MM-DD')}&ate=${mes.endOf('month').format('YYYY-MM-DD')}`)
        const j = await r.json().catch(() => ({}))
        if (!r.ok) { setErro(j.error ?? 'As despesas sem documento não foram lidas.'); setSemDocumento([]); return }
        setSemDocumento(j.despesas ?? [])
    }, [mes])
    useEffect(() => { void lerQuadro() }, [lerQuadro])
    useEffect(() => { void lerSemDocumento() }, [lerSemDocumento])

    if (!canView(MODULES.CASH_FLOW)) return <Layout title="Créditos de impostos"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    const titulo = `Créditos de impostos · ${rotuloDoMes(periodo[0].format('YYYY-MM'))} a ${rotuloDoMes(periodo[1].format('YYYY-MM'))}`
    return (
        <Layout title="Créditos de impostos" subtitle="O livro de créditos por mês e tributo: entrada, liquidação, a apropriar e saldo">
            <Space wrap style={{ marginBottom: 12 }}>
                <span style={{ color: '#94a3b8' }}>Período do livro</span>
                <DatePicker.RangePicker picker="month" format="MM/YYYY" value={periodo} allowClear={false}
                    onChange={(v) => { if (v?.[0] && v[1]) setPeriodo([v[0], v[1]]) }} />
                <span style={{ color: '#94a3b8', marginLeft: 16 }}>Mês dos lançamentos sem documento</span>
                <DatePicker picker="month" format="MM/YYYY" value={mes} allowClear={false} onChange={(d) => { if (d) setMes(d) }} />
            </Space>
            {erro && <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} />}
            <PainelDosCreditos quadro={quadro?.quadro ?? null} linhas={quadro?.linhas ?? []} semDocumento={semDocumento} titulo={titulo}
                podeEditar={canEdit(MODULES.CASH_FLOW)} onVincular={setVincular} />
            <VincularDocumentoModal contaId={vincular?.id ?? null} aberto={!!vincular} parcelas={vincular ? [vincular.valor] : []}
                onFechar={() => setVincular(null)} onGravado={() => { setVincular(null); void lerSemDocumento(); void lerQuadro() }} />
        </Layout>
    )
}
