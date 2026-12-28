/**
 * Estoque › Materiais e Produtos — as duas abas novas da tela de Estoque (dono do produto, 02/12/2026).
 *
 * MATERIAIS: tudo o que os fornecedores da conta vendem, filtrado em cascata — o fornecedor puxa os materiais dele, a
 * categoria divide o fornecedor; a referência (o código que a tipologia pede) é a primeira coluna.
 * PRODUTOS: as tipologias dos motores das famílias da conta, com limites, tempo de fabricação e, ao abrir uma, o que
 * ela carrega — cada código ligado ao material que a conta tem cadastrado.
 *
 * Esta versão é SÓ LEITURA: editar preço, crédito, código do fornecedor e tempo é a etapa seguinte (com histórico).
 */
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Alert, Button, Collapse, Descriptions, Drawer, Empty, Input, InputNumber, Radio, Space, Spin, Table, Tabs, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { EditOutlined, SearchOutlined } from '@ant-design/icons'
import { Select } from '@/components/ui/app-select.component'
import { larguraDoPainel } from '@/utils/largura-do-painel'
import { formatBRL, formatPercentWithDigits } from '@/utils/formatters'
import { creditoDoComponente, pesoDaBarra } from '@/utils/credito-do-componente'
import { NaturezaDaVariavel } from '@/page-parts/atendimentos-ia/natureza/natureza-da-variavel.component'
import { TextoDaProposta } from '@/page-parts/estoque/texto-da-proposta.component'
import type { MaterialDaConta, MateriaisDaConta, ProdutoDaConta, ProdutosDaConta, ComposicaoDaTipologia, EsquadriaOrcada } from '@/lib/atendimentos-ia/estoque-da-conta'

const NADA = '—'
const brl = (v: number | null) => (v === null ? NADA : formatBRL(v))
const pct = (v: number | null) => (v === null ? NADA : formatPercentWithDigits(v, 2))
const num = (v: number | null, casas = 3) => (v === null ? NADA : v.toLocaleString('pt-BR', { maximumFractionDigits: casas }))
const faixa = (min: number | null, max: number | null) =>
    min === null && max === null ? 'sem limite' : `${min === null ? '…' : num(min, 0)} a ${max === null ? '…' : num(max, 0)}`
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** A chave que liga o código do motor ao material: sem o sufixo "/FORNECEDOR", sem espaços, em caixa alta. */
export const chaveDaReferencia = (codigo: string) => codigo.replace(/\/[A-Z0-9 ]+$/i, '').replace(/\s+/g, '').toUpperCase()

const SALDO_NAO_LANCADO = 'Sem item do estoque ligado a este código (ligue em Movimentações).'
const HISTORICO_POR_VIR = 'Ainda não existe: entra com a entrada de nota (pelo código do fornecedor) e a baixa da produção (pela relação de materiais da tipologia).'
const AVISO_SO_LEITURA = 'Pré-visualização: a edição (preço, créditos, código do fornecedor e tempo) entra na próxima etapa, com histórico de alteração.'

async function lerJson<T>(url: string): Promise<T> {
    const r = await fetch(url)
    const corpo = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error((corpo as { error?: string }).error ?? `Falha (${r.status})`)
    return corpo as T
}

// ── Materiais ─────────────────────────────────────────────────────────────────────────────

const SEM_COR = 'Sem cor'

/** Soma dos impostos NÃO creditáveis (IPI, ICMS-ST, DIFAL) informados; nula quando nenhum foi informado (ausente não é zero). */
export function naoCreditaveisPct(m: Pick<MaterialDaConta, 'ncIpiPct' | 'ncIcmsStPct' | 'ncDifalPct'>): number | null {
    const v = [m.ncIpiPct, m.ncIcmsStPct, m.ncDifalPct].filter((x): x is number => x !== null)
    return v.length === 0 ? null : Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100
}

/**
 * As abas por FAMÍLIA dentro de uma categoria (dono do produto, 03/12/2026): só quando a categoria tem item de mais de uma família.
 * O item de tabela sem família ("qualquer linha") aparece em TODAS as abas — a mesma tabela, presente em cada família.
 * Devolve `null` quando não há divisão (uma família só, ou nenhuma).
 */
export function familiasDaCategoria<T extends { familia: string | null }>(itens: T[]): string[] | null {
    const fams = [...new Set(itens.map((i) => i.familia).filter((f): f is string => f !== null))]
    return fams.length > 1 ? fams : null
}
export const itensDaFamilia = <T extends { familia: string | null }>(itens: T[], familia: string): T[] =>
    itens.filter((i) => i.familia === familia || i.familia === null)

/**
 * A FAMÍLIA VEM ACIMA DAS CATEGORIAS (dono do produto, 04/12/2026: "a gente escolhe a família e define as categorias"): as famílias do catálogo
 * que têm item na conta, na ORDEM DO CATÁLOGO (a ordem em que foram criadas). O item "qualquer linha" (sem família) não cria aba: aparece em todas.
 * Devolve `null` quando nenhum item tem família (não há divisão).
 */
export function familiasDosComponentes<T extends { familia: string | null }>(itens: T[], catalogo: Array<{ chave: string; rotulo: string }>): Array<{ chave: string; rotulo: string }> | null {
    const com = new Set(itens.map((i) => i.familia).filter((f): f is string => f !== null))
    if (com.size === 0) return null
    const doCatalogo = catalogo.filter((f) => com.has(f.chave))
    const fora = [...com].filter((f) => !catalogo.some((c) => c.chave === f)).sort().map((f) => ({ chave: f, rotulo: f }))
    return [...doCatalogo, ...fora]
}

const CALCULADO = 'Calculado pela cascata (ICMS sobre o bruto, PIS/COFINS sobre o saldo, IPI creditável), como o orçamento calcula: a tabela não trouxe o resultado.'
function ValorDoCredito({ m, campo }: { m: MaterialDaConta; campo: 'pct' | 'liquido' }) {
    const c = creditoDoComponente(m)
    if (c.fonte === 'sem_dado') return <Tooltip title={c.motivo}><Typography.Text type="secondary">{NADA}</Typography.Text></Tooltip>
    const v = campo === 'pct' ? pct(c.creditoPct) : brl(c.custoLiquido)
    const texto = campo === 'liquido' ? <strong>{v}</strong> : <>{v}</>
    if (c.fonte === 'arquivo') return texto
    return (
        <Tooltip title={c.naoApurado ? `${CALCULADO} ${c.naoApurado}` : CALCULADO}>
            <span data-calculado="">{texto}<Typography.Text type="secondary" style={{ fontSize: 11 }}> calc.</Typography.Text></span>
        </Tooltip>
    )
}

/**
 * Componentes (dono do produto, 03/12/2026): TODAS as categorias do catálogo em abas; dentro de uma categoria com itens de mais de
 * uma família, uma aba por família (o item "qualquer linha" aparece em todas); dentro, blocos por COR. As colunas seguem o motor:
 * código do sistema, descrição, código do fornecedor, fornecedor; depois bruto, créditos, não creditáveis, custo líquido e, por
 * último, a quantidade em estoque. A tabela cabe na largura (sem rolagem horizontal); a linha, ou o botão no fim, abre o componente.
 */
/**
 * O SALDO DO ESTOQUE na coluna Quantidade (dono do produto, 28/12/2026: "a coluna Quantidade passa a ler o saldo do item ligado ao código. Sem
 * ligação, continua '—'"). A ligação é o código da tabela de preço gravado no item do estoque (`codigo_ligado`), comparado CRU com o código do
 * fornecedor da linha. O saldo negativo aparece em vermelho.
 */
export type SaldoDoCodigo = { quantidade: number; unidade: string }
export function useSaldosDoEstoque(): Record<string, SaldoDoCodigo> {
    const [saldos, setSaldos] = useState<Record<string, SaldoDoCodigo>>({})
    useEffect(() => {
        if (typeof fetch !== 'function') return
        fetch('/api/estoque/saldos').then((r) => (r.ok ? r.json() : { saldos: {} })).then((j: { saldos?: Record<string, SaldoDoCodigo> }) => setSaldos(j.saldos ?? {})).catch(() => setSaldos({}))
    }, [])
    return saldos
}
export function SaldoDoComponente({ saldo }: { saldo: SaldoDoCodigo | undefined }) {
    if (!saldo) return <Tooltip title={SALDO_NAO_LANCADO}><Typography.Text type="secondary">{NADA}</Typography.Text></Tooltip>
    return <span data-saldo-do-componente="" style={{ color: saldo.quantidade < 0 ? '#ff7875' : undefined }}>{saldo.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {saldo.unidade}</span>
}

export function MateriaisDaContaTab({ dados, carregando, erro }: { dados: MateriaisDaConta | null; carregando: boolean; erro: string | null }) {
    const [fornecedor, setFornecedor] = useState<string | undefined>()
    const [categoria, setCategoria] = useState<string | undefined>()
    const [familia, setFamilia] = useState<string | undefined>()
    const [busca, setBusca] = useState('')
    const [detalhe, setDetalhe] = useState<MaterialDaConta | null>(null)
    const saldos = useSaldosDoEstoque()

    const materiais = useMemo(() => dados?.materiais ?? [], [dados])
    const filtrados = useMemo(() => {
        const q = semAcento(busca.trim())
        const doFornecedor = fornecedor ? materiais.filter((m) => m.fornecedorId === fornecedor) : materiais
        return q === '' ? doFornecedor : doFornecedor.filter((m) => [m.referencia, m.codigoFornecedor, m.descricao].some((v) => v !== null && semAcento(v).includes(q)))
    }, [materiais, fornecedor, busca])
    // A família primeiro (04/12/2026): as abas de família ficam ACIMA das categorias, e as categorias contam só o que é da família escolhida.
    const familias = useMemo(() => familiasDosComponentes(materiais, dados?.familias ?? []), [materiais, dados])
    const familiaAtiva = familias === null ? null : familia !== undefined && familias.some((f) => f.chave === familia) ? familia : familias[0].chave
    const daFamilia = useMemo(() => (familiaAtiva === null ? filtrados : itensDaFamilia(filtrados, familiaAtiva)), [filtrados, familiaAtiva])
    // Todas as categorias do catálogo (também as vazias); a contagem é a dos filtros de cima, dentro da família.
    const categorias = useMemo(() => {
        const conta = new Map<string, number>()
        for (const m of daFamilia) conta.set(m.categoria ?? '', (conta.get(m.categoria ?? '') ?? 0) + 1)
        return (dados?.categorias ?? [])
            .filter((c) => c.chave !== '' || (conta.get('') ?? 0) > 0)
            .map((c) => ({ chave: c.chave, rotulo: c.chave === '' ? 'Sem categoria' : c.rotulo, itens: conta.get(c.chave) ?? 0 }))
    }, [daFamilia, dados])
    const ativa = categoria !== undefined && categorias.some((c) => c.chave === categoria) ? categoria : categorias[0]?.chave
    const visiveis = useMemo(() => daFamilia.filter((m) => (m.categoria ?? '') === ativa), [daFamilia, ativa])
    const porCor = useMemo(() => {
        const g = new Map<string, MaterialDaConta[]>()
        for (const m of visiveis) {
            const k = m.cor ?? SEM_COR
            g.set(k, [...(g.get(k) ?? []), m])
        }
        return [...g.entries()].sort((a, b) => (a[0] === SEM_COR ? 1 : b[0] === SEM_COR ? -1 : a[0].localeCompare(b[0], 'pt-BR')))
    }, [visiveis])

    const colunas: ColumnsType<MaterialDaConta> = [
        { title: 'Cód. sistema', dataIndex: 'referencia', key: 'referencia', width: 100, render: (v: string | null) => (v ? <strong>{v}</strong> : <Typography.Text type="secondary">{NADA}</Typography.Text>) },
        { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', render: (v) => v ?? NADA },
        { title: 'Cód. fornecedor', dataIndex: 'codigoFornecedor', key: 'codigoFornecedor', width: 120 },
        { title: 'Fornecedor', dataIndex: 'fornecedor', key: 'fornecedor', width: 120 },
        { title: 'Un.', key: 'un', width: 55, render: (_, m) => m.vendidoPor ?? m.unidade ?? NADA },
        { title: 'Valor bruto', dataIndex: 'custoBruto', key: 'custoBruto', width: 100, align: 'right', render: brl },
        { title: 'Créditos', key: 'creditoPct', width: 95, align: 'right', render: (_, m) => <ValorDoCredito m={m} campo="pct" /> },
        { title: 'Não creditáveis', key: 'nc', width: 95, align: 'right', render: (_, m) => pct(naoCreditaveisPct(m)) },
        { title: 'Custo líquido', key: 'custoLiquido', width: 125, align: 'right', render: (_, m) => <ValorDoCredito m={m} campo="liquido" /> },
        { title: 'Quantidade', key: 'estoque', width: 90, align: 'right', render: (_, m) => <SaldoDoComponente saldo={saldos[m.codigoFornecedor]} /> },
        {
            title: '', key: 'acoes', width: 48,
            render: (_, m) => (
                <Tooltip title="Abrir o componente">
                    <Button size="small" type="text" icon={<EditOutlined />} aria-label="Abrir o componente" onClick={(e) => { e.stopPropagation(); setDetalhe(m) }} />
                </Tooltip>
            ),
        },
    ]

    if (erro) return <Alert type="error" showIcon message="Não foi possível ler os componentes" description={erro} />
    return (
        <div>
            <div className="filter-bar" style={{ marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                <Select allowClear placeholder="Fornecedor" style={{ minWidth: 240, flex: '1 1 240px' }} value={fornecedor} onChange={setFornecedor}
                    options={(dados?.fornecedores ?? []).map((f) => ({ value: f.id, label: `${f.nome} (${f.itens})` }))} showSearch optionFilterProp="label" />
                <Input allowClear prefix={<SearchOutlined />} placeholder="Código do sistema, código do fornecedor ou descrição" value={busca}
                    onChange={(e) => setBusca(e.target.value)} style={{ minWidth: 260, flex: '2 1 260px' }} />
            </div>
            {/* o corpo da aba tem respiro nas duas bordas, como a barra de filtros */}
            <div style={{ paddingInline: 16, paddingBottom: 16 }}>
            <Space size={16} wrap style={{ marginBottom: 8 }}>
                <Typography.Text type="secondary">{filtrados.length.toLocaleString('pt-BR')} de {materiais.length.toLocaleString('pt-BR')} componentes</Typography.Text>
                {dados && dados.tabelasForaDeUso > 0 ? <Typography.Text type="secondary">{dados.tabelasForaDeUso} tabela(s) não vigente(s) fora da lista</Typography.Text> : null}
            </Space>
            {carregando && !dados ? <Spin /> : null}
            {familias !== null && familiaAtiva !== null ? (
                <Tabs data-familias-dos-componentes="" type="card" activeKey={familiaAtiva} onChange={(f) => { setFamilia(f); setCategoria(undefined) }}
                    items={familias.map((f) => ({ key: f.chave, label: `${f.rotulo} (${itensDaFamilia(filtrados, f.chave).length.toLocaleString('pt-BR')})` }))} />
            ) : null}
            {categorias.length > 0 ? (
                // botões que QUEBRAM a linha: toda categoria fica à vista, sem o menu "…" das abas
                <Radio.Group optionType="button" buttonStyle="solid" value={ativa} onChange={(e) => setCategoria(e.target.value)}
                    style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}
                    options={categorias.map((c) => ({ value: c.chave, label: `${c.rotulo} (${c.itens.toLocaleString('pt-BR')})` }))} />
            ) : null}
            {dados && porCor.length === 0 ? <Empty description="Nenhum componente nesta categoria" /> : null}
            {porCor.length > 0 ? (
                <Collapse destroyInactivePanel defaultActiveKey={porCor.length === 1 ? [porCor[0][0]] : []}
                    items={porCor.map(([cor, itens]) => ({
                        key: cor,
                        label: <span><strong>{cor}</strong> <Typography.Text type="secondary">· {itens.length.toLocaleString('pt-BR')} componente(s)</Typography.Text></span>,
                        children: (
                            <Table<MaterialDaConta>
                                rowKey="id" size="small" columns={colunas} dataSource={itens} tableLayout="fixed"
                                pagination={itens.length > 50 ? { pageSize: 50, showSizeChanger: true, pageSizeOptions: [25, 50, 100, 200] } : false}
                                onRow={(m) => ({ onClick: () => setDetalhe(m), style: { cursor: 'pointer' } })}
                            />
                        ),
                    }))}
                />
            ) : null}
            </div>
            <Drawer open={detalhe !== null} onClose={() => setDetalhe(null)} width={larguraDoPainel()} title={detalhe ? `${detalhe.referencia ?? detalhe.codigoFornecedor} — ${detalhe.descricao ?? ''}` : ''}>
                {detalhe ? <FichaDoMaterial m={detalhe} saldo={saldos[detalhe.codigoFornecedor]} /> : null}
            </Drawer>
        </div>
    )
}

function FichaDoMaterial({ m, saldo }: { m: MaterialDaConta; saldo?: SaldoDoCodigo }) {
    return (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Alert type="info" showIcon message={AVISO_SO_LEITURA} />
            <Descriptions size="small" column={1} bordered title="Identificação">
                <Descriptions.Item label="Código do sistema (o da tipologia)">{m.referencia ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Descrição">{m.descricao ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Código do fornecedor">{m.codigoFornecedor}</Descriptions.Item>
                <Descriptions.Item label="Cor">{m.cor ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Fornecedor">{m.fornecedor}</Descriptions.Item>
                <Descriptions.Item label="Categoria">{m.categoriaRotulo ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Família">{m.familia ?? 'Todas (qualquer linha)'}</Descriptions.Item>
                <Descriptions.Item label="NCM">{m.ncm ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Tabela de origem">{m.tabelaArquivo}</Descriptions.Item>
            </Descriptions>
            <Descriptions size="small" column={1} bordered title="Unidade e medida">
                <Descriptions.Item label="Vendido por">{m.vendidoPor ?? m.unidade ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Barra (m)">{num(m.medidaBarraM)}</Descriptions.Item>
                {/* 04/12/2026 (dono do produto): o que se informa é o peso da BARRA — o kg/m da tabela × a medida da barra */}
                <Descriptions.Item label="Peso da barra (kg)">{num(pesoDaBarra(m.pesoKgM, m.medidaBarraM))}</Descriptions.Item>
            </Descriptions>
            <Descriptions size="small" column={1} bordered title="Custo">
                <Descriptions.Item label="Preço bruto">{brl(m.custoBruto)}</Descriptions.Item>
                <Descriptions.Item label="Valor da barra">{brl(m.valorBarra)}</Descriptions.Item>
                <Descriptions.Item label="Valor do metro">{brl(m.valorMetro)}</Descriptions.Item>
                <Descriptions.Item label="Crédito de ICMS">{pct(m.credIcmsPct)}</Descriptions.Item>
                <Descriptions.Item label="Crédito de PIS/COFINS">{pct(m.credPisCofinsPct)}</Descriptions.Item>
                <Descriptions.Item label="Crédito de IPI">{pct(m.credIpiPct)}</Descriptions.Item>
                {/* 04/12/2026 (dono do produto): IBS e CBS são impostos diferentes, cada um na sua linha — como o ICMS e o PIS/COFINS */}
                <Descriptions.Item label="Crédito de IBS">{pct(m.credIbsPct)}</Descriptions.Item>
                <Descriptions.Item label="Crédito de CBS">{pct(m.credCbsPct)}</Descriptions.Item>
                <Descriptions.Item label="Não recuperável: IPI / ICMS-ST / DIFAL">{pct(m.ncIpiPct)} / {pct(m.ncIcmsStPct)} / {pct(m.ncDifalPct)}</Descriptions.Item>
                <Descriptions.Item label="Crédito efetivo"><ValorDoCredito m={m} campo="pct" /></Descriptions.Item>
                <Descriptions.Item label="Custo líquido"><ValorDoCredito m={m} campo="liquido" /></Descriptions.Item>
            </Descriptions>
            <Descriptions size="small" column={1} bordered title="Estoque">
                <Descriptions.Item label="Quantidade atual"><SaldoDoComponente saldo={saldo} /></Descriptions.Item>
                <Descriptions.Item label="Histórico (entradas e saídas)">{HISTORICO_POR_VIR}</Descriptions.Item>
            </Descriptions>
        </Space>
    )
}

// ── Produtos ──────────────────────────────────────────────────────────────────────────────

/** Os blocos da aba Tipologias, pela palavra da DESCRIÇÃO (o motor não tem coluna de tipo de abertura). */
export const BLOCOS_DA_TIPOLOGIA = ['Correr', 'Girar', 'Abrir', 'Fixo', 'Outros'] as const
export type BlocoDaTipologia = typeof BLOCOS_DA_TIPOLOGIA[number]
export function blocoDaTipologia(descricao: string | null): BlocoDaTipologia {
    const d = semAcento(descricao ?? '').toUpperCase()
    if (/\bCORRER\b|\bDESLIZ/.test(d)) return 'Correr'
    if (/\bGIR(O|AR|ATORIA)\b|\bPIVOT/.test(d)) return 'Girar'
    if (/\bABRIR\b|\bABRE\b|\bOSCILO|\bBATENTE\b|\bMAXIM|\bBASCULANTE\b|\bCAMARAO\b|\bSANFON/.test(d)) return 'Abrir'
    if (/\bFIXO\b|\bFIXA\b/.test(d)) return 'Fixo'
    return 'Outros'
}

/** Tipologias: por FAMÍLIA (abas) e, dentro dela, por BLOCO de abertura; a composição e o tempo abrem ao clicar. */
export function ProdutosDaContaTab({ dados, carregando, erro, materiais }: { dados: ProdutosDaConta | null; carregando: boolean; erro: string | null; materiais: MaterialDaConta[] }) {
    const [familia, setFamilia] = useState<string | undefined>()
    const [busca, setBusca] = useState('')
    const [aberto, setAberto] = useState<ProdutoDaConta | null>(null)
    const editados = useTemposEditados()

    const produtos = useMemo(() => (dados && dados.ok ? dados.produtos : []), [dados])
    const familias = useMemo(() => (dados && dados.ok ? dados.familias : []), [dados])
    const ativa = familia !== undefined && familias.some((f) => f.chave === familia) ? familia : familias[0]?.chave
    const blocos = useMemo(() => {
        const q = semAcento(busca.trim())
        const g = new Map<BlocoDaTipologia, ProdutoDaConta[]>()
        for (const p of produtos) {
            if (p.familia !== ativa) continue
            if (q !== '' && ![p.tipologia, p.descricao].some((v) => v !== null && semAcento(v).includes(q))) continue
            const b = blocoDaTipologia(p.descricao)
            g.set(b, [...(g.get(b) ?? []), p])
        }
        return BLOCOS_DA_TIPOLOGIA.filter((b) => g.has(b)).map((b) => [b, g.get(b) as ProdutoDaConta[]] as const)
    }, [produtos, ativa, busca])

    const colunas: ColumnsType<ProdutoDaConta> = [
        { title: 'Código', dataIndex: 'tipologia', key: 'tipologia', width: 140, render: (v) => <strong>{v}</strong> },
        { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', render: (v) => v ?? NADA },
        { title: 'Linha', dataIndex: 'linha', key: 'linha', width: 110, render: (v) => v ?? NADA },
        { title: 'Largura (mm)', key: 'larg', width: 115, render: (_, p) => faixa(p.largMinMm, p.largMaxMm) },
        { title: 'Altura (mm)', key: 'alt', width: 115, render: (_, p) => faixa(p.altMinMm, p.altMaxMm) },
        { title: 'Perfis / insumos / vidros', key: 'n', width: 120, render: (_, p) => `${num(p.nPerfis, 0)} / ${num(p.nInsumos, 0)} / ${num(p.nVidros, 0)}` },
        {
            title: 'Tempo de fabricação', key: 'tempo', width: 140, align: 'right',
            render: (_, p) => {
                const editado = editados[chaveDoTempo(p)]
                if (editado !== undefined) return <span><strong>{num(editado, 0)} min</strong> <Tag color="orange" style={{ marginInlineEnd: 0 }}>editado</Tag></span>
                return p.tempoMin === null ? <Typography.Text type="warning">não informado</Typography.Text>
                    : <span>{num(p.tempoMin, 0)} min{p.tempoOrigem ? <Typography.Text type="secondary"> · {p.tempoOrigem.toLowerCase()}</Typography.Text> : null}</span>
            },
        },
        {
            title: '', key: 'acoes', width: 48,
            render: (_, p) => (
                <Tooltip title="Abrir a tipologia">
                    <Button size="small" type="text" icon={<EditOutlined />} aria-label="Abrir a tipologia" onClick={(e) => { e.stopPropagation(); setAberto(p) }} />
                </Tooltip>
            ),
        },
    ]

    if (erro) return <Alert type="error" showIcon message="Não foi possível ler as tipologias" description={erro} />
    if (dados && dados.ok === false) return <Alert type="warning" showIcon message="Configuração incompleta" description={dados.frase} />
    return (
        <div>
            <div className="filter-bar" style={{ marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                <Input allowClear prefix={<SearchOutlined />} placeholder="Código ou descrição da tipologia" value={busca}
                    onChange={(e) => setBusca(e.target.value)} style={{ minWidth: 260, flex: '2 1 260px' }} />
            </div>
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                Blocos pela palavra da descrição (correr, girar, abrir, fixo). Clique numa tipologia para ver os componentes, com os códigos, e o tempo de fabricação.
            </Typography.Text>
            {carregando && !dados ? <Spin /> : null}
            {familias.length > 0 ? (
                <Tabs size="small" activeKey={ativa} onChange={setFamilia}
                    items={familias.map((f) => ({ key: f.chave, label: `${f.rotulo} (${f.tipologias})` }))} />
            ) : dados ? <Empty description="A conta não tem família com tipologias" /> : null}
            {/* 04/12/2026 (dono do produto): a política da família (arremate, guarnição, instalação) e as instruções vêm copiadas do super admin e
                a EMPRESA as altera aqui, dentro da família — a mesma tela e a mesma função do super admin, no tenant de quem está logado */}
            {ativa ? (
                <Collapse style={{ marginBottom: 12 }} data-politica-da-familia={ativa} destroyInactivePanel
                    items={[
                        { key: 't', label: <strong>Observações da proposta (padrão da família)</strong>, children: <TextoDaProposta familia={ativa} /> },
                        { key: 'p', label: <strong>Política e instruções da família (arremates, guarnição, instalação)</strong>, children: <NaturezaDaVariavel tenantId={null} familia={ativa} /> },
                    ]} />
            ) : null}
            {blocos.length === 0 && dados ? <Empty description="Nenhuma tipologia com esse filtro" /> : null}
            <Collapse destroyInactivePanel
                items={blocos.map(([bloco, itens]) => ({
                    key: bloco,
                    label: <span><strong>{bloco}</strong> <Typography.Text type="secondary">· {itens.length} tipologia(s)</Typography.Text></span>,
                    children: (
                        <Table<ProdutoDaConta>
                            rowKey={(p) => `${p.motorId}|${p.tipologia}`} size="small" columns={colunas} dataSource={itens} tableLayout="fixed"
                            pagination={itens.length > 50 ? { pageSize: 50 } : false}
                            onRow={(p) => ({ onClick: () => setAberto(p), style: { cursor: 'pointer' } })}
                        />
                    ),
                }))}
            />
            <Drawer open={aberto !== null} onClose={() => setAberto(null)} width={larguraDoPainel()} destroyOnClose
                title={aberto ? `${aberto.tipologia} — ${aberto.descricao ?? ''}` : ''}>
                {aberto ? (
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                        {/* 04/12/2026 (dono do produto): por último, as observações da proposta desta tipologia */}
                        {aberto.familia ? <TextoDaProposta familia={aberto.familia} tipologia={aberto.tipologia} /> : null}
                        <ComposicaoDoProduto produto={aberto} materiais={materiais} />
                    </Space>
                ) : null}
            </Drawer>
        </div>
    )
}

// ── Tempo de fabricação editado pela empresa (DEMONSTRAÇÃO: nada é gravado) ─────────────

/**
 * Dono do produto, 03/12/2026: "eu preciso poder alterar manualmente, via o código, [...] o tempo de fabricação de todas as tipologias".
 * O motor é GLOBAL (o mesmo para todas as contas da família) e cada empresa tem o seu tempo: gravar exige uma tabela da conta
 * (migração). Até lá, a edição vale só nesta aba do navegador, com o aviso na tela.
 */
const CHAVE_DOS_TEMPOS = 'pc-demonstracao-tempos-v1'
let tempos: Record<string, number> = {}
let temposCarregados = false
const ouvintesDosTempos = new Set<() => void>()
export const chaveDoTempo = (p: Pick<ProdutoDaConta, 'motorId' | 'tipologia'>) => `${p.motorId}|${p.tipologia}`
function useTemposEditados(): Record<string, number> {
    if (!temposCarregados && typeof window !== 'undefined') {
        temposCarregados = true
        try { tempos = JSON.parse(window.sessionStorage.getItem(CHAVE_DOS_TEMPOS) ?? '{}') as Record<string, number> } catch { tempos = {} }
    }
    return useSyncExternalStore((f) => { ouvintesDosTempos.add(f); return () => { ouvintesDosTempos.delete(f) } }, () => tempos, () => tempos)
}
function gravarTempo(chave: string, minutos: number | null) {
    const novo = { ...tempos }
    if (minutos === null) delete novo[chave]
    else novo[chave] = minutos
    tempos = novo
    try { window.sessionStorage.setItem(CHAVE_DOS_TEMPOS, JSON.stringify(novo)) } catch { /* só na memória */ }
    ouvintesDosTempos.forEach((f) => f())
}

function EditorDoTempo({ produto }: { produto: ProdutoDaConta }) {
    const editados = useTemposEditados()
    const atual = editados[chaveDoTempo(produto)]
    const [valor, setValor] = useState<number | null>(atual ?? produto.tempoMin)
    return (
        <Space wrap align="center">
            <InputNumber min={1} step={1} value={valor} onChange={(v) => setValor(v === null ? null : Number(v))} addonAfter="min" style={{ width: 160 }} />
            <Button type="primary" disabled={valor === null || valor === (atual ?? produto.tempoMin)} onClick={() => gravarTempo(chaveDoTempo(produto), valor)}>Salvar tempo</Button>
            {atual !== undefined ? <Button onClick={() => { gravarTempo(chaveDoTempo(produto), null); setValor(produto.tempoMin) }}>Voltar ao do motor ({produto.tempoMin === null ? 'não informado' : `${num(produto.tempoMin, 0)} min`})</Button> : null}
            <Tag color="orange">demonstração: não grava</Tag>
        </Space>
    )
}

// ── Produção (a aba principal de Produtos) ────────────────────────────────────────────────

export const AVISO_DA_PRODUCAO = 'A confirmação da venda ainda não existe no sistema: nenhuma esquadria aparece como produzida. Abaixo, as esquadrias dos orçamentos do agente — entram como produção quando a venda for confirmada.'

/** Uma linha por pedido/orçamento (37-PVC, 37-ALU…): ao abrir, todos os itens e todas as medidas (dono do produto, 03/12/2026). */
export type PedidoDaProducao = { id: string; numero: string; cliente: string | null; familia: string | null; data: string | null; itens: EsquadriaOrcada[]; unidades: number; valorVenda: number | null }

/** Agrupa as esquadrias por orçamento, do mais recente; a venda do pedido é nula se algum item não foi precificado (pura; testada). */
export function pedidosDaProducao(esquadrias: EsquadriaOrcada[]): PedidoDaProducao[] {
    const por = new Map<string, EsquadriaOrcada[]>()
    for (const e of esquadrias) por.set(e.orcamentoId, [...(por.get(e.orcamentoId) ?? []), e])
    return [...por.entries()].map(([id, itens]) => ({
        id,
        numero: itens[0].orcamentoNumero,
        cliente: itens[0].orcamentoNome,
        familia: itens[0].familia,
        data: itens[0].orcadoEm,
        itens,
        unidades: itens.reduce((a, e) => a + (e.quantidade ?? 0), 0),
        valorVenda: itens.some((e) => e.valorVenda === null) ? null : Math.round(itens.reduce((a, e) => a + (e.valorVenda ?? 0), 0) * 100) / 100,
    })).sort((a, b) => (b.data ?? '').localeCompare(a.data ?? ''))
}

/** O que está saindo da empresa: uma linha por pedido; abrir mostra os itens com as medidas. Hoje, só o orçado (sem confirmação). */
export function ProducaoDaContaTab() {
    const [dados, setDados] = useState<EsquadriaOrcada[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [busca, setBusca] = useState('')
    const [aberto, setAberto] = useState<PedidoDaProducao | null>(null)

    useEffect(() => {
        let vivo = true
        lerJson<{ esquadrias: EsquadriaOrcada[] }>('/api/estoque/produtos/producao')
            .then((d) => { if (vivo) setDados(d.esquadrias) })
            .catch((e: Error) => { if (vivo) setErro(e.message) })
        return () => { vivo = false }
    }, [])

    const pedidos = useMemo(() => {
        const q = semAcento(busca.trim())
        const todos = pedidosDaProducao(dados ?? [])
        return q === '' ? todos : todos.filter((p) => [p.numero, p.cliente, p.familia, ...p.itens.map((e) => e.tipologia)].some((v) => v !== null && semAcento(v).includes(q)))
    }, [dados, busca])

    const dataBR = (v: string | null) => (v ? new Date(v).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : NADA)
    const colunas: ColumnsType<PedidoDaProducao> = [
        { title: 'Pedido', key: 'n', render: (_, p) => <span><strong>{p.numero}</strong>{p.cliente ? <Typography.Text type="secondary"> · {p.cliente}</Typography.Text> : null}</span> },
        { title: 'Família', dataIndex: 'familia', key: 'f', width: 120, render: (v) => v ?? NADA },
        { title: 'Data', dataIndex: 'data', key: 'd', width: 100, render: dataBR },
        { title: 'Itens', key: 'i', width: 80, align: 'right', render: (_, p) => p.itens.length },
        { title: 'Unidades', dataIndex: 'unidades', key: 'u', width: 90, align: 'right' },
        { title: 'Valor de venda', dataIndex: 'valorVenda', key: 'v', width: 140, align: 'right', render: (v: number | null) => (v === null ? <Tooltip title="Algum item ainda não foi precificado"><Typography.Text type="secondary">{NADA}</Typography.Text></Tooltip> : <strong>{brl(v)}</strong>) },
        { title: 'Situação', key: 's', width: 120, render: () => <Tag color="gold" style={{ whiteSpace: 'normal' }}>aguardando confirmação</Tag> },
        { title: '', key: 'a', width: 48, render: (_, p) => <Tooltip title="Abrir o pedido"><Button size="small" type="text" icon={<EditOutlined />} aria-label="Abrir o pedido" onClick={(e) => { e.stopPropagation(); setAberto(p) }} /></Tooltip> },
    ]

    if (erro) return <Alert type="error" showIcon message="Não foi possível ler a produção" description={erro} />
    return (
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Alert type="info" showIcon message={AVISO_DA_PRODUCAO} />
            <Input allowClear prefix={<SearchOutlined />} placeholder="Pedido, cliente, família ou tipologia" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ maxWidth: 420 }} />
            <Typography.Text type="secondary">{pedidos.length.toLocaleString('pt-BR')} pedido(s) · {pedidos.reduce((a, p) => a + p.itens.length, 0).toLocaleString('pt-BR')} item(ns)</Typography.Text>
            <Table<PedidoDaProducao> rowKey="id" size="small" loading={dados === null} columns={colunas} dataSource={pedidos} tableLayout="fixed"
                pagination={{ pageSize: 25, showSizeChanger: true, pageSizeOptions: [25, 50, 100] }}
                onRow={(p) => ({ onClick: () => setAberto(p), style: { cursor: 'pointer' } })}
                locale={{ emptyText: <Empty description="Nenhum pedido orçado pelo agente" /> }} />
            <Drawer open={aberto !== null} width={larguraDoPainel()} onClose={() => setAberto(null)} title={aberto ? `Pedido ${aberto.numero}${aberto.cliente ? ` · ${aberto.cliente}` : ''}` : ''}>
                {aberto ? (
                    <Space direction="vertical" size={12} style={{ width: '100%' }}>
                        <Descriptions size="small" column={3} bordered>
                            <Descriptions.Item label="Família">{aberto.familia ?? NADA}</Descriptions.Item>
                            <Descriptions.Item label="Data">{dataBR(aberto.data)}</Descriptions.Item>
                            <Descriptions.Item label="Valor de venda">{brl(aberto.valorVenda)}</Descriptions.Item>
                        </Descriptions>
                        <Table<EsquadriaOrcada> rowKey="id" size="small" pagination={false} tableLayout="fixed" dataSource={aberto.itens} columns={[
                            { title: 'Tipologia', dataIndex: 'tipologia', key: 't', width: 140, render: (v) => (v ? <strong>{v}</strong> : NADA) },
                            { title: 'Largura (mm)', dataIndex: 'larguraMm', key: 'l', width: 110, align: 'right', render: (v: number | null) => num(v, 0) },
                            { title: 'Altura (mm)', dataIndex: 'alturaMm', key: 'h', width: 110, align: 'right', render: (v: number | null) => num(v, 0) },
                            { title: 'Qtd', dataIndex: 'quantidade', key: 'q', width: 60, align: 'right', render: (v: number | null) => num(v, 0) },
                            { title: 'Cor', dataIndex: 'cor', key: 'c', render: (v) => v ?? NADA },
                            { title: 'Vidro', dataIndex: 'vidro', key: 'v', render: (v) => v ?? NADA },
                            { title: 'Valor de venda', dataIndex: 'valorVenda', key: 'vv', width: 130, align: 'right', render: (v: number | null) => brl(v) },
                        ]} />
                    </Space>
                ) : null}
            </Drawer>
        </Space>
    )
}

type MaterialAchado = { fornecedores: string[]; cores: number; menor: number | null; maior: number | null }

function ComposicaoDoProduto({ produto, materiais }: { produto: ProdutoDaConta; materiais: MaterialDaConta[] }) {
    const [dados, setDados] = useState<ComposicaoDaTipologia | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const motor = produto.motorCalculoId ?? produto.motorId

    useEffect(() => {
        let vivo = true
        setDados(null); setErro(null)
        lerJson<ComposicaoDaTipologia>(`/api/estoque/produtos/composicao?motor=${encodeURIComponent(motor)}&tipologia=${encodeURIComponent(produto.tipologia)}`)
            .then((d) => { if (vivo) setDados(d) })
            .catch((e: Error) => { if (vivo) setErro(e.message) })
        return () => { vivo = false }
    }, [motor, produto.tipologia])

    // A ligação: o código que a tipologia pede → o material da conta com a mesma referência.
    const porReferencia = useMemo(() => {
        const mapa = new Map<string, MaterialAchado>()
        for (const m of materiais) {
            if (!m.referencia) continue
            const k = chaveDaReferencia(m.referencia)
            const a = mapa.get(k) ?? { fornecedores: [], cores: 0, menor: null, maior: null }
            if (!a.fornecedores.includes(m.fornecedor)) a.fornecedores.push(m.fornecedor)
            a.cores += 1
            if (m.custoBruto !== null) {
                a.menor = a.menor === null ? m.custoBruto : Math.min(a.menor, m.custoBruto)
                a.maior = a.maior === null ? m.custoBruto : Math.max(a.maior, m.custoBruto)
            }
            mapa.set(k, a)
        }
        return mapa
    }, [materiais])

    const colunaDoMaterial = {
        title: 'Material na conta', key: 'material', width: 260,
        render: (_: unknown, r: { codigo: string }) => {
            const a = porReferencia.get(chaveDaReferencia(r.codigo))
            if (!a) return <Tag color="red">sem material cadastrado</Tag>
            const preco = a.menor === null ? 'sem preço' : a.menor === a.maior ? brl(a.menor) : `${brl(a.menor)} a ${brl(a.maior)}`
            return <span><Tag color="green">{a.fornecedores.join(', ')}</Tag><Typography.Text type="secondary">{a.cores} cor(es) · {preco}</Typography.Text></span>
        },
    }

    const contagem = useMemo(() => {
        if (!dados) return null
        const codigos = [...new Set([...dados.perfis, ...dados.insumos].map((x) => chaveDaReferencia(x.codigo)))]
        const sem = codigos.filter((c) => !porReferencia.has(c))
        return { total: codigos.length, sem }
    }, [dados, porReferencia])

    return (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions size="small" column={2} bordered>
                <Descriptions.Item label="Família">{produto.familiaRotulo}</Descriptions.Item>
                <Descriptions.Item label="Linha">{produto.linha ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Largura (mm)">{faixa(produto.largMinMm, produto.largMaxMm)}</Descriptions.Item>
                <Descriptions.Item label="Altura (mm)">{faixa(produto.altMinMm, produto.altMaxMm)}</Descriptions.Item>
                <Descriptions.Item label="Tempo de fabricação (motor)">{produto.tempoMin === null ? 'não informado' : `${num(produto.tempoMin, 0)} min${produto.tempoOrigem ? ` (${produto.tempoOrigem.toLowerCase()})` : ''}`}</Descriptions.Item>
                <Descriptions.Item label="Tempo da empresa"><EditorDoTempo produto={produto} /></Descriptions.Item>
                <Descriptions.Item label="Motor">{produto.motorNome}</Descriptions.Item>
            </Descriptions>
            <Alert type="info" showIcon message="O tempo da empresa vale sobre o do motor (o motor é o mesmo para todas as contas da família; cada empresa tem o seu tempo). Nesta demonstração a edição fica só nesta aba; gravar de verdade é a próxima entrega, com histórico. Os materiais da tipologia também passam a ser editáveis lá." />
            {erro ? <Alert type="error" showIcon message="Não foi possível ler a composição" description={erro} /> : null}
            {!dados && !erro ? <Spin /> : null}
            {dados ? (
                <>
                    {contagem && contagem.sem.length > 0 ? (
                        <Alert type="warning" showIcon message={`${contagem.sem.length} de ${contagem.total} códigos sem material cadastrado na conta`} description={contagem.sem.join(', ')} />
                    ) : contagem ? <Alert type="success" showIcon message={`Todos os ${contagem.total} códigos têm material cadastrado`} /> : null}
                    <Typography.Title level={5} style={{ margin: 0 }}>Perfis ({dados.perfis.length} regras)</Typography.Title>
                    <Table size="small" rowKey={(_, i) => `p${i}`} pagination={false} tableLayout="fixed" dataSource={dados.perfis}
                        columns={[
                            { title: 'Código', dataIndex: 'codigo', key: 'codigo', width: 130, render: (v: string) => <strong>{v}</strong> },
                            { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', render: (v) => v ?? NADA },
                            { title: 'Qtd', dataIndex: 'qtd', key: 'qtd', width: 70, render: (v) => v ?? NADA },
                            { title: 'Medida', dataIndex: 'medida', key: 'medida', width: 160, render: (v) => v ?? NADA },
                            { title: 'Corte', dataIndex: 'corte', key: 'corte', width: 80, render: (v) => v ?? NADA },
                            { title: 'Condição', dataIndex: 'condicao', key: 'condicao', width: 160, render: (v) => v ?? 'sempre' },
                            colunaDoMaterial,
                        ]} />
                    <Typography.Title level={5} style={{ margin: 0 }}>Insumos ({dados.insumos.length} regras)</Typography.Title>
                    <Table size="small" rowKey={(_, i) => `i${i}`} pagination={false} tableLayout="fixed" dataSource={dados.insumos}
                        columns={[
                            { title: 'Código', dataIndex: 'codigo', key: 'codigo', width: 150, render: (v: string) => <strong>{v}</strong> },
                            { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', render: (v) => v ?? NADA },
                            { title: 'Qtd', dataIndex: 'qtd', key: 'qtd', width: 120, render: (v) => v ?? NADA },
                            { title: 'Condição', dataIndex: 'condicao', key: 'condicao', width: 160, render: (v) => v ?? 'sempre' },
                            colunaDoMaterial,
                        ]} />
                    <Typography.Title level={5} style={{ margin: 0 }}>Vidros ({dados.vidros.length} regras)</Typography.Title>
                    <Table size="small" rowKey={(_, i) => `v${i}`} pagination={false} tableLayout="fixed" dataSource={dados.vidros}
                        columns={[
                            { title: 'Vidro', dataIndex: 'vidro', key: 'vidro', width: 160, render: (v) => v ?? NADA },
                            { title: 'Largura', dataIndex: 'largura', key: 'largura', width: 180, render: (v) => v ?? NADA },
                            { title: 'Altura', dataIndex: 'altura', key: 'altura', width: 180, render: (v) => v ?? NADA },
                            { title: 'Qtd', dataIndex: 'qtd', key: 'qtd', width: 80, render: (v) => v ?? NADA },
                            { title: 'Condição', dataIndex: 'condicao', key: 'condicao', width: 160, render: (v) => v ?? 'sempre' },
                        ]} />
                </>
            ) : null}
        </Space>
    )
}

// ── O carregamento das duas abas ──────────────────────────────────────────────────────────

/** Lê materiais e produtos uma vez, quando a primeira das duas abas abre; as duas compartilham os materiais. */
export function useCatalogoDaConta(ativo: boolean) {
    const [materiais, setMateriais] = useState<MateriaisDaConta | null>(null)
    const [produtos, setProdutos] = useState<ProdutosDaConta | null>(null)
    const [carregando, setCarregando] = useState(false)
    const [erroMateriais, setErroMateriais] = useState<string | null>(null)
    const [erroProdutos, setErroProdutos] = useState<string | null>(null)
    const [pedido, setPedido] = useState(false)

    useEffect(() => {
        if (!ativo || pedido) return
        setPedido(true)
        setCarregando(true)
        Promise.allSettled([lerJson<MateriaisDaConta>('/api/estoque/materiais'), lerJson<ProdutosDaConta>('/api/estoque/produtos')])
            .then(([m, p]) => {
                if (m.status === 'fulfilled') setMateriais(m.value); else setErroMateriais((m.reason as Error).message)
                if (p.status === 'fulfilled') setProdutos(p.value); else setErroProdutos((p.reason as Error).message)
            })
            .finally(() => setCarregando(false))
    }, [ativo, pedido])

    return { materiais, produtos, carregando, erroMateriais, erroProdutos }
}
