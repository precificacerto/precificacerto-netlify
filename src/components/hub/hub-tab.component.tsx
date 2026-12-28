import React, { useEffect, useState, useMemo } from 'react'
import { Table, Spin, Empty, message } from 'antd'
import { Select } from '@/components/ui/app-select.component'
import { calculateHubData, GRUPO_MO_PRODUTIVA } from '@/utils/hub-engine'
import { buscarCreditosDoLivroPorMes } from '@/utils/creditos/buscar-creditos-do-livro'
import type { HubData } from '@/utils/hub-engine'
import { getExpenseGroupColor } from '@/constants/cashier-category'
import { ehDetalheDeCreditoPorTributo, ehGrupoDoCredito } from '@/utils/custo-produtos-no-dre'
import { formatBRL } from '@/utils/formatters'
import { lerMaosDeObra } from '@/page-parts/configuracoes/maos-de-obra-produtivas.component'
import { vertentesNoHub, type MaoDeObraProdutiva } from '@/utils/maos-de-obra-produtivas'

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

function formatMonthKey(key: string): string {
    const [y, m] = key.split('-')
    return `${MONTH_LABELS[Number(m) - 1]}/${String(y).slice(2)}`
}

const formatCurrency = formatBRL

export interface HubTabProps {
    tenantId: string
    /** Incrementar este valor força um refetch (ex.: ao ativar a aba Hub novamente). */
    refreshToken?: number
}

/** `vertente`: a parte de uma mão de obra produtiva (Principal, Alumínio...) dentro do grupo dela. */
type RowKind = 'income' | 'group-header' | 'vertente' | 'category' | 'total'

type TableRow = {
    key: string
    label: string
    kind: RowKind
    group: string
    values: Record<string, number>
    averagePct?: number
    averageRS?: number
    /**
     * Profundidade da linha dentro do grupo — §4 do comando de 05/10/2026.
     *
     * A tabela tinha DOIS níveis e nenhum mecanismo de profundidade: `group-header` sem recuo
     * e `category` com `paddingLeft: 18` fixo. As cinco sub-linhas de crédito por tributo
     * DECOMPÕEM a linha de créditos, e no mesmo recuo dela o leitor não vê a filiação — lê
     * cinco irmãs em vez de cinco filhas, e pode somá-las com a mãe.
     *
     * É um nível de verdade, não espaço no rótulo: o rótulo continua sendo `'ICMS'`, e quem
     * recua é o `paddingLeft` do render. Rótulo com espaço quebraria qualquer busca e sumiria
     * no `trim()` de quem lê a tabela.
     *
     * Ausente = 1, que é o recuo que `category` sempre teve.
     */
    nivel?: number
}

type PeriodType = 'MONTHLY' | 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL'

function getClosedMonths(months: string[], periodType: PeriodType): string[] {
    const today = new Date()
    const curYear = today.getFullYear()
    const curMonth = today.getMonth() + 1
    const curQuarter = Math.ceil(curMonth / 3)
    const curSem = curMonth <= 6 ? 1 : 2

    return months.filter(key => {
        const [y, m] = key.split('-').map(Number)
        switch (periodType) {
            case 'MONTHLY':
                return y < curYear || (y === curYear && m < curMonth)
            case 'QUARTERLY': {
                const q = Math.ceil(m / 3)
                return y < curYear || (y === curYear && q < curQuarter)
            }
            case 'SEMI_ANNUAL': {
                const s = m <= 6 ? 1 : 2
                return y < curYear || (y === curYear && s < curSem)
            }
            case 'ANNUAL':
                return y < curYear
            default:
                return true
        }
    })
}

export function HubTab({ tenantId, refreshToken }: HubTabProps) {
    const [hubData, setHubData] = useState<HubData | null>(null)
    const [loadingData, setLoadingData] = useState(true)
    const [periodType, setPeriodType] = useState<PeriodType>('MONTHLY')
    const [messageApi, contextHolder] = message.useMessage()
    // As vertentes de mão de obra produtiva da empresa (o rótulo de cada linha). Falha na leitura = lista vazia: o Hub
    // continua, e o grupo aparece inteiro, como antes.
    const [maosDeObra, setMaosDeObra] = useState<MaoDeObraProdutiva[]>([])

    useEffect(() => {
        if (!tenantId) return
        let vivo = true
        ;(async () => {
            try {
                const linhas = await lerMaosDeObra(tenantId)
                if (vivo) setMaosDeObra(linhas)
            } catch {
                if (vivo) setMaosDeObra([])
            }
        })()
        return () => { vivo = false }
    }, [tenantId, refreshToken])

    useEffect(() => {
        if (!tenantId) return
        setLoadingData(true)
        // O crédito do LIVRO NOVO, apropriado, até o fim do mês anterior (o corte do Hub): a mesma soma da DRE do ano. O do custo dos produtos é
        // só apresentação; o das outras despesas sai do grupo (o percentual da precificação usa o líquido) e vai para "Créditos sobre despesas".
        const fimDoMesAnterior = new Date(new Date().getFullYear(), new Date().getMonth(), 0)
        const ate = `${fimDoMesAnterior.getFullYear()}-${String(fimDoMesAnterior.getMonth() + 1).padStart(2, '0')}-${String(fimDoMesAnterior.getDate()).padStart(2, '0')}`
        buscarCreditosDoLivroPorMes('2000-01-01', ate)
            .then((livro) => {
                if (livro.aviso) messageApi.warning(livro.aviso)
                return calculateHubData(tenantId, undefined, livro.porMes, livro.despesas)
            })
            .then((data) => setHubData(data))
            .catch(() => messageApi.error('Erro ao carregar dados do Hub'))
            .finally(() => setLoadingData(false))
    }, [tenantId, refreshToken])

    const filteredMonths = useMemo(
        () => hubData ? getClosedMonths(hubData.months, periodType) : [],
        [hubData, periodType],
    )

    if (loadingData) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 80 }}>
                <Spin size="large" />
            </div>
        )
    }

    if (!hubData || hubData.months.length === 0) {
        return (
            <div style={{ padding: '32px 0' }}>
                <Empty description="Nenhum lançamento confirmado encontrado. Os dados aparecerão aqui conforme você confirmar despesas no Fluxo de Caixa." />
            </div>
        )
    }

    // ── Lista flat: linha de faturamento → para cada grupo: header + categorias → total ──
    const rows: TableRow[] = []

    // Faturamento
    rows.push({
        key: '__income__',
        label: 'Faturamento',
        kind: 'income',
        group: 'INCOME',
        values: hubData.incomeByMonth,
        averageRS: hubData.totalIncomeMonthsCount > 0
            ? hubData.totalIncome / hubData.totalIncomeMonthsCount
            : 0,
    })

    for (const row of hubData.rows) {
        // Linha header do grupo (sem valores nas colunas de mês — só label e média total)
        rows.push({
            key: `__grp__${row.group}`,
            /*
              >>> O CABEÇALHO É O BRUTO, NOS MESES E NA MÉDIA — PO, 05/10/2026 <<<

              O DEFEITO QUE ISTO CORRIGE, medido em produção: esta linha misturava dois
              números de blocos diferentes. `values` vinha de `valuesExibidas` (o LÍQUIDO) e
              `averagePct` vinha de `row.averagePct` (o BRUTO). Em Custo dos Produtos os meses
              mostravam R$ 149.084,62 — o líquido de janeiro — ao lado de 58,63%, que é o
              bruto. O líquido é 49,25%. Uma linha, duas perguntas, e nenhuma pista de qual.

              A RAZÃO DE SER O BRUTO, e não o líquido: o grupo vem do FLUXO DE CAIXA e
              representa o que foi efetivamente comprado e pago. O crédito nasce dessa compra
              e é abatido do débito das VENDAS, não do boleto do fornecedor. Como CUSTO, o
              número é o bruto — e é ele que casa com o extrato.

              O líquido não desaparece: ele é a última linha do bloco (`= Custo dos produtos
              líquido`), onde a aritmética o põe. Ver a nota datada em
              `custo-produtos-no-dre.ts`, que registra por que isso inverte a decisão de
              21/09/2026 e o que mudou entre as duas.

              `averagePct` NÃO é tocado: ele já era o bruto, e é de `findPct` que sai o
              `product_cost_percent` que forma preço. Mexer nele estaria fora do escopo.
            */
            label: row.label,
            kind: 'group-header',
            group: row.group,
            values: row.values,
            averagePct: row.averagePct,
            averageRS: row.averageRS,
        })

        // As vertentes da MO produtiva, antes das categorias: cada uma é uma PARTE do grupo (somam o grupo), e as
        // categorias (salário, 13º, férias) são outra divisão do mesmo total. O travessão duplo as distingue.
        if (row.group === GRUPO_MO_PRODUTIVA) {
            for (const v of vertentesNoHub(row.porVertente, maosDeObra)) {
                rows.push({
                    key: `${row.group}__vertente__${v.id ?? 'principal'}`,
                    label: `Mão de obra: ${v.rotulo}`,
                    kind: 'vertente',
                    group: row.group,
                    values: v.values,
                    averageRS: v.mediaMensal,
                })
            }
        }

        // Linhas de cada categoria com valores lançados
        for (const sub of row.subRows) {
            rows.push({
                key: `${row.group}__${sub.categoryKey}`,
                // O SUBTOTAL do bloco Compromissos Financeiros se anuncia. Sem a marca ele
                // parece mais uma categoria, e o leitor soma o bloco com os membros.
                label: sub.apenasApresentacao ? `${sub.label} (subtotal)` : sub.label,
                kind: 'category',
                group: row.group,
                values: sub.values,
                averagePct: sub.averagePct,
                averageRS: sub.averageRS,
                // §4: os cinco detalhes por tributo são FILHOS da linha de créditos. A regra
                // de quem é detalhe vive em `custo-produtos-no-dre.ts`, não aqui — a chave
                // escrita duas vezes divergiria.
                // Os dois grupos do crédito (por dentro, por fora) são filhos da linha de créditos (2), e os tributos, filhos do grupo (3).
                nivel: ehGrupoDoCredito(sub.categoryKey) || ehGrupoDoCredito(sub.label)
                    ? 2
                    : ehDetalheDeCreditoPorTributo(sub.categoryKey) || ehDetalheDeCreditoPorTributo(sub.label)
                        ? 3
                        : 1,
            })
        }
    }

    // Total despesas
    const totalValues: Record<string, number> = {}
    for (const month of filteredMonths) {
        totalValues[month] = hubData.rows.reduce((s, r) => s + (r.values[month] || 0), 0)
    }
    rows.push({
        key: '__total__',
        label: 'Total Despesas',
        kind: 'total',
        group: '__total__',
        values: totalValues,
        averagePct: Math.round(hubData.rows.reduce((s, r) => s + r.averagePct, 0) * 100) / 100,
    })

    // ── Colunas ──
    const columns: any[] = [
        {
            title: 'Despesa / Tipo',
            dataIndex: 'label',
            key: 'label',
            fixed: 'left' as const,
            width: 280,
            render: (text: string, record: TableRow) => {
                switch (record.kind) {
                    case 'income':
                        return <span style={{ fontWeight: 700, color: '#12B76A' }}>{text}</span>

                    case 'total':
                        return <strong style={{ color: '#F04438' }}>{text}</strong>

                    case 'group-header': {
                        const color = getExpenseGroupColor(record.group)
                        const dot = (
                            <span style={{
                                display: 'inline-block',
                                width: 10, height: 10,
                                borderRadius: '50%',
                                background: color,
                                marginRight: 8,
                                flexShrink: 0,
                            }} />
                        )
                        return (
                            <span style={{ fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center' }}>
                                {dot}{text}
                            </span>
                        )
                    }

                    case 'vertente':
                        return (
                            <span style={{ fontSize: 12, color: '#c7d2fe', fontWeight: 600, paddingLeft: 18 }}>
                                {'» '}{text}
                            </span>
                        )

                    case 'category':
                        // `nivel` 1 = 18px, como sempre foi. `nivel` 2 recua mais e troca o
                        // travessão por um traço fino: o leitor vê que a linha pende da de
                        // cima sem que o RÓTULO mude (ver `TableRow.nivel`).
                        return (
                            <span style={{
                                fontSize: 12,
                                color: '#94a3b8',
                                // nível 3: o tributo dentro do grupo do crédito (por dentro, por fora)
                                paddingLeft: (record.nivel ?? 1) === 3 ? 62 : (record.nivel ?? 1) === 2 ? 40 : 18,
                            }}>
                                {(record.nivel ?? 1) >= 2 ? '· ' : '— '}{text}
                            </span>
                        )

                    default:
                        return text
                }
            },
        },

        // Uma coluna por período encerrado
        ...filteredMonths.map((monthKey) => ({
            title: formatMonthKey(monthKey),
            key: monthKey,
            align: 'right' as const,
            width: 110,
            render: (_: unknown, record: TableRow) => {
                const amount = record.values[monthKey] || 0

                if (record.kind === 'income') {
                    return (
                        <div style={{ textAlign: 'right', fontWeight: 600, color: '#12B76A', fontSize: 13 }}>
                            {formatCurrency(amount)}
                        </div>
                    )
                }

                if (record.kind === 'total') {
                    const income = hubData.incomeByMonth[monthKey] || 0
                    const pct = income > 0 ? (amount / income) * 100 : 0
                    return (
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#F04438' }}>{formatCurrency(amount)}</div>
                            <div style={{ fontSize: 11, color: '#94a3b8' }}>{pct.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</div>
                        </div>
                    )
                }

                if (record.kind === 'group-header') {
                    // Linha de grupo: mostra o total acumulado em cinza, sem destaque
                    const income = hubData.incomeByMonth[monthKey] || 0
                    const pct = income > 0 ? (amount / income) * 100 : 0
                    return amount > 0 ? (
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{formatCurrency(amount)}</div>
                            <div style={{ fontSize: 10, color: '#475569' }}>{pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</div>
                        </div>
                    ) : <span style={{ color: '#334155', fontSize: 11 }}>—</span>
                }

                // Categoria
                if (amount === 0) return <span style={{ color: '#334155', fontSize: 11 }}>—</span>
                const income = hubData.incomeByMonth[monthKey] || 0
                const pct = income > 0 ? (amount / income) * 100 : 0
                return (
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 12, color: '#e2e8f0' }}>{formatCurrency(amount)}</div>
                        <div style={{ fontSize: 10, color: '#64748b' }}>{pct.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</div>
                    </div>
                )
            },
        })),

        // Coluna Média Total %
        {
            title: <span style={{ color: '#a5b4fc', fontWeight: 700 }}>Média %</span>,
            key: '__avg__',
            fixed: 'right' as const,
            align: 'right' as const,
            width: 110,
            onHeaderCell: () => ({ style: { background: 'rgba(99,102,241,0.08)', fontWeight: 700 } }),
            onCell: () => ({ style: { background: 'rgba(99,102,241,0.06)' } }),
            render: (_: unknown, record: TableRow) => {
                switch (record.kind) {
                    case 'income':
                        return <div style={{ textAlign: 'right', fontWeight: 700, color: '#12B76A' }}>{formatCurrency(record.averageRS ?? 0)}</div>
                    case 'total':
                        return <div style={{ textAlign: 'right', fontWeight: 700, color: '#F04438' }}>{(record.averagePct ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</div>
                    case 'group-header':
                        return <div style={{ textAlign: 'right', fontWeight: 700, color: '#a5b4fc' }}>{(record.averagePct ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</div>
                    case 'vertente':
                        // Só o valor: a média mensal da vertente. O custo por minuto é da precificação da família.
                        return <div style={{ textAlign: 'right', fontSize: 12, color: '#c7d2fe' }}>{formatCurrency(record.averageRS ?? 0)}/mês</div>
                    case 'category':
                        return <div style={{ textAlign: 'right', color: '#64748b', fontSize: 12 }}>{(record.averagePct ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</div>
                    default:
                        return null
                }
            },
        },
    ]

    return (
        <div>
            {contextHolder}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
                <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#e2e8f0' }}>Hub de Despesas</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        {filteredMonths.length} {filteredMonths.length === 1 ? 'mês exibido' : 'meses exibidos'} ·
                        Faturamento total: {formatCurrency(hubData.totalIncome)}
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Select
                        value={periodType}
                        onChange={(v) => setPeriodType(v)}
                        style={{ width: 160 }}
                        options={[
                            { value: 'MONTHLY', label: 'Mensal' },
                            { value: 'QUARTERLY', label: 'Trimestral' },
                            { value: 'SEMI_ANNUAL', label: 'Semestral' },
                            { value: 'ANNUAL', label: 'Anual' },
                        ]}
                    />
                </div>
            </div>

            {filteredMonths.length === 0 && (
                <Empty
                    style={{ margin: '32px 0' }}
                    description="Nenhum período encerrado disponível para a visualização selecionada."
                />
            )}

            {filteredMonths.length > 0 && (
            <Table
                dataSource={rows}
                columns={columns}
                rowKey="key"
                pagination={false}
                scroll={{ x: 'max-content' }}
                size="small"
                /* Pivot (meses × categorias) NÃO deve virar card-view no mobile — isso
                   espremia as colunas e truncava "DESPESA / TIPO" letra-a-letra. Mantém
                   o scroll horizontal, como o pivot do Fluxo de Caixa. */
                className="no-mobile-stack"
                style={{ borderRadius: 8 }}
                rowClassName={(record: TableRow) => {
                    if (record.kind === 'income') return 'hub-row--income'
                    if (record.kind === 'total') return 'hub-row--total'
                    if (record.kind === 'group-header') return 'hub-row--group'
                    if (record.kind === 'vertente') return 'hub-row--vertente'
                    return 'hub-row--cat'
                }}
            />
            )}

            <style>{`
                .hub-row--income td { background: rgba(18,183,106,0.06) !important; border-bottom: 2px solid rgba(18,183,106,0.2) !important; }
                .hub-row--total td  { background: rgba(240,68,56,0.06) !important; border-top: 2px solid rgba(240,68,56,0.2) !important; font-weight:700 !important; }
                .hub-row--group td  { background: rgba(99,102,241,0.06) !important; border-top: 1px solid rgba(99,102,241,0.15) !important; }
                .hub-row--cat td    { background: transparent !important; }
                .hub-row--vertente td { background: rgba(99,102,241,0.03) !important; }
            `}</style>
        </div>
    )
}
