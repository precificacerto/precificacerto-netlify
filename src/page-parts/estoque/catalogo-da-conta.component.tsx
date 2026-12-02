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
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Descriptions, Drawer, Empty, Input, Space, Spin, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { EditOutlined, SearchOutlined } from '@ant-design/icons'
import { Select } from '@/components/ui/app-select.component'
import { formatBRL, formatPercentWithDigits } from '@/utils/formatters'
import type { MaterialDaConta, MateriaisDaConta, ProdutoDaConta, ProdutosDaConta, ComposicaoDaTipologia } from '@/lib/atendimentos-ia/estoque-da-conta'

const NADA = '—'
const brl = (v: number | null) => (v === null ? NADA : formatBRL(v))
const pct = (v: number | null) => (v === null ? NADA : formatPercentWithDigits(v, 2))
const num = (v: number | null, casas = 3) => (v === null ? NADA : v.toLocaleString('pt-BR', { maximumFractionDigits: casas }))
const faixa = (min: number | null, max: number | null) =>
    min === null && max === null ? 'sem limite' : `${min === null ? '…' : num(min, 0)} a ${max === null ? '…' : num(max, 0)}`
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** A chave que liga o código do motor ao material: sem o sufixo "/FORNECEDOR", sem espaços, em caixa alta. */
export const chaveDaReferencia = (codigo: string) => codigo.replace(/\/[A-Z0-9 ]+$/i, '').replace(/\s+/g, '').toUpperCase()

const AVISO_SO_LEITURA = 'Pré-visualização: a edição (preço, créditos, código do fornecedor e tempo) entra na próxima etapa, com histórico de alteração.'

async function lerJson<T>(url: string): Promise<T> {
    const r = await fetch(url)
    const corpo = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error((corpo as { error?: string }).error ?? `Falha (${r.status})`)
    return corpo as T
}

// ── Materiais ─────────────────────────────────────────────────────────────────────────────

export function MateriaisDaContaTab({ dados, carregando, erro }: { dados: MateriaisDaConta | null; carregando: boolean; erro: string | null }) {
    const [fornecedor, setFornecedor] = useState<string | undefined>()
    const [categoria, setCategoria] = useState<string | undefined>()
    const [cor, setCor] = useState<string | undefined>()
    const [busca, setBusca] = useState('')
    const [detalhe, setDetalhe] = useState<MaterialDaConta | null>(null)

    const materiais = useMemo(() => dados?.materiais ?? [], [dados])
    // A cascata: o fornecedor escolhido restringe as categorias; a categoria, as cores.
    const doFornecedor = useMemo(() => (fornecedor ? materiais.filter((m) => m.fornecedorId === fornecedor) : materiais), [materiais, fornecedor])
    const opcoesDeCategoria = useMemo(() => {
        const c = new Map<string, { rotulo: string; itens: number }>()
        for (const m of doFornecedor) {
            const k = m.categoria ?? ''
            const o = c.get(k) ?? { rotulo: m.categoriaRotulo ?? 'Sem categoria', itens: 0 }
            o.itens += 1
            c.set(k, o)
        }
        const ordem = new Map((dados?.categorias ?? []).map((x, i) => [x.chave, i]))
        return [...c.entries()].sort((a, b) => (ordem.get(a[0]) ?? 99) - (ordem.get(b[0]) ?? 99))
            .map(([k, o]) => ({ value: k, label: `${o.rotulo} (${o.itens})` }))
    }, [doFornecedor, dados])
    const daCategoria = useMemo(() => (categoria !== undefined ? doFornecedor.filter((m) => (m.categoria ?? '') === categoria) : doFornecedor), [doFornecedor, categoria])
    const opcoesDeCor = useMemo(() => [...new Set(daCategoria.map((m) => m.cor ?? 'Sem cor'))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
        .map((c) => ({ value: c, label: c })), [daCategoria])

    useEffect(() => { setCategoria(undefined); setCor(undefined) }, [fornecedor])
    useEffect(() => { setCor(undefined) }, [categoria])

    const visiveis = useMemo(() => {
        const q = semAcento(busca.trim())
        return daCategoria.filter((m) => (cor === undefined || (m.cor ?? 'Sem cor') === cor)
            && (q === '' || [m.referencia, m.codigoFornecedor, m.descricao].some((v) => v !== null && semAcento(v).includes(q))))
    }, [daCategoria, cor, busca])

    const colunas: ColumnsType<MaterialDaConta> = [
        { title: 'Referência', dataIndex: 'referencia', key: 'referencia', fixed: 'left', width: 130, render: (v: string | null) => (v ? <strong>{v}</strong> : <Typography.Text type="secondary">{NADA}</Typography.Text>) },
        { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', width: 280, render: (v) => v ?? NADA },
        { title: 'Cód. fornecedor', dataIndex: 'codigoFornecedor', key: 'codigoFornecedor', width: 150 },
        { title: 'Cor', dataIndex: 'cor', key: 'cor', width: 150, render: (v) => v ?? NADA },
        { title: 'Fornecedor', dataIndex: 'fornecedor', key: 'fornecedor', width: 200 },
        { title: 'Categoria', dataIndex: 'categoriaRotulo', key: 'categoria', width: 150, render: (v) => (v ? <Tag>{v}</Tag> : NADA) },
        { title: 'Un.', key: 'un', width: 80, render: (_, m) => m.vendidoPor ?? m.unidade ?? NADA },
        { title: 'Preço bruto', dataIndex: 'custoBruto', key: 'custoBruto', width: 130, align: 'right', render: brl },
        { title: 'Crédito', dataIndex: 'creditoPct', key: 'creditoPct', width: 100, align: 'right', render: pct },
        { title: 'Custo líquido', dataIndex: 'custoLiquido', key: 'custoLiquido', width: 130, align: 'right', render: brl },
        {
            title: '', key: 'acoes', width: 56, fixed: 'right',
            render: () => <Tooltip title={AVISO_SO_LEITURA}><Button size="small" type="text" icon={<EditOutlined />} disabled aria-label="Editar (em breve)" /></Tooltip>,
        },
    ]

    if (erro) return <Alert type="error" showIcon message="Não foi possível ler os materiais" description={erro} />
    return (
        <div>
            <div className="filter-bar" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                <Select allowClear placeholder="Fornecedor" style={{ minWidth: 240, flex: '1 1 240px' }} value={fornecedor} onChange={setFornecedor}
                    options={(dados?.fornecedores ?? []).map((f) => ({ value: f.id, label: `${f.nome} (${f.itens})` }))} showSearch optionFilterProp="label" />
                <Select allowClear placeholder="Categoria" style={{ minWidth: 200, flex: '1 1 200px' }} value={categoria} onChange={setCategoria} options={opcoesDeCategoria} />
                <Select allowClear placeholder="Cor" style={{ minWidth: 180, flex: '1 1 180px' }} value={cor} onChange={setCor} options={opcoesDeCor} showSearch />
                <Input allowClear prefix={<SearchOutlined />} placeholder="Referência, código do fornecedor ou descrição" value={busca}
                    onChange={(e) => setBusca(e.target.value)} style={{ minWidth: 260, flex: '2 1 260px' }} />
            </div>
            <Space size={16} wrap style={{ marginBottom: 12 }}>
                <Typography.Text type="secondary">{visiveis.length.toLocaleString('pt-BR')} de {materiais.length.toLocaleString('pt-BR')} materiais</Typography.Text>
                {dados && dados.tabelasForaDeUso > 0 ? (
                    <Typography.Text type="secondary">{dados.tabelasForaDeUso} tabela(s) não vigente(s) fora da lista</Typography.Text>
                ) : null}
            </Space>
            <Table<MaterialDaConta>
                rowKey="id" size="small" loading={carregando} columns={colunas} dataSource={visiveis} scroll={{ x: 1600 }}
                pagination={{ pageSize: 50, showSizeChanger: true, pageSizeOptions: [25, 50, 100, 200] }}
                onRow={(m) => ({ onClick: () => setDetalhe(m), style: { cursor: 'pointer' } })}
                locale={{ emptyText: <Empty description="Nenhum material com esses filtros" /> }}
            />
            <Drawer open={detalhe !== null} onClose={() => setDetalhe(null)} width={560} title={detalhe ? `${detalhe.referencia ?? detalhe.codigoFornecedor} — ${detalhe.descricao ?? ''}` : ''}>
                {detalhe ? <FichaDoMaterial m={detalhe} /> : null}
            </Drawer>
        </div>
    )
}

function FichaDoMaterial({ m }: { m: MaterialDaConta }) {
    return (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Alert type="info" showIcon message={AVISO_SO_LEITURA} />
            <Descriptions size="small" column={1} bordered title="Identificação">
                <Descriptions.Item label="Referência (código da tipologia)">{m.referencia ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Descrição">{m.descricao ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Código do fornecedor">{m.codigoFornecedor}</Descriptions.Item>
                <Descriptions.Item label="Cor">{m.cor ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Fornecedor">{m.fornecedor}</Descriptions.Item>
                <Descriptions.Item label="Categoria">{m.categoriaRotulo ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Família">{m.familia ?? 'Qualquer linha'}</Descriptions.Item>
                <Descriptions.Item label="NCM">{m.ncm ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Tabela de origem">{m.tabelaArquivo}</Descriptions.Item>
            </Descriptions>
            <Descriptions size="small" column={1} bordered title="Unidade e medida">
                <Descriptions.Item label="Vendido por">{m.vendidoPor ?? m.unidade ?? NADA}</Descriptions.Item>
                <Descriptions.Item label="Barra (m)">{num(m.medidaBarraM)}</Descriptions.Item>
                <Descriptions.Item label="Peso (kg/m)">{num(m.pesoKgM)}</Descriptions.Item>
            </Descriptions>
            <Descriptions size="small" column={1} bordered title="Custo">
                <Descriptions.Item label="Preço bruto">{brl(m.custoBruto)}</Descriptions.Item>
                <Descriptions.Item label="Valor da barra">{brl(m.valorBarra)}</Descriptions.Item>
                <Descriptions.Item label="Valor do metro">{brl(m.valorMetro)}</Descriptions.Item>
                <Descriptions.Item label="Crédito de ICMS">{pct(m.credIcmsPct)}</Descriptions.Item>
                <Descriptions.Item label="Crédito de PIS/COFINS">{pct(m.credPisCofinsPct)}</Descriptions.Item>
                <Descriptions.Item label="Crédito de IPI">{pct(m.credIpiPct)}</Descriptions.Item>
                <Descriptions.Item label="Crédito de IBS / CBS">{pct(m.credIbsPct)} / {pct(m.credCbsPct)}</Descriptions.Item>
                <Descriptions.Item label="Não recuperável: IPI / ICMS-ST / DIFAL">{pct(m.ncIpiPct)} / {pct(m.ncIcmsStPct)} / {pct(m.ncDifalPct)}</Descriptions.Item>
                <Descriptions.Item label="Crédito efetivo">{pct(m.creditoPct)} ({brl(m.creditoValor)})</Descriptions.Item>
                <Descriptions.Item label="Custo líquido"><strong>{brl(m.custoLiquido)}</strong></Descriptions.Item>
            </Descriptions>
        </Space>
    )
}

// ── Produtos ──────────────────────────────────────────────────────────────────────────────

export function ProdutosDaContaTab({ dados, carregando, erro, materiais }: { dados: ProdutosDaConta | null; carregando: boolean; erro: string | null; materiais: MaterialDaConta[] }) {
    const [familia, setFamilia] = useState<string | undefined>()
    const [linha, setLinha] = useState<string | undefined>()
    const [busca, setBusca] = useState('')
    const [aberto, setAberto] = useState<ProdutoDaConta | null>(null)

    const produtos = useMemo(() => (dados && dados.ok ? dados.produtos : []), [dados])
    const daFamilia = useMemo(() => (familia ? produtos.filter((p) => p.familia === familia) : produtos), [produtos, familia])
    const opcoesDeLinha = useMemo(() => [...new Set(daFamilia.map((p) => p.linha ?? 'Sem linha'))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
        .map((l) => ({ value: l, label: l })), [daFamilia])
    useEffect(() => { setLinha(undefined) }, [familia])

    const visiveis = useMemo(() => {
        const q = semAcento(busca.trim())
        return daFamilia.filter((p) => (linha === undefined || (p.linha ?? 'Sem linha') === linha)
            && (q === '' || [p.tipologia, p.descricao].some((v) => v !== null && semAcento(v).includes(q))))
    }, [daFamilia, linha, busca])

    const colunas: ColumnsType<ProdutoDaConta> = [
        { title: 'Tipologia', dataIndex: 'tipologia', key: 'tipologia', fixed: 'left', width: 170, render: (v) => <strong>{v}</strong> },
        { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', width: 340, render: (v) => v ?? NADA },
        { title: 'Família', dataIndex: 'familiaRotulo', key: 'familia', width: 130, render: (v) => <Tag>{v}</Tag> },
        { title: 'Linha', dataIndex: 'linha', key: 'linha', width: 140, render: (v) => v ?? NADA },
        { title: 'Largura (mm)', key: 'larg', width: 130, render: (_, p) => faixa(p.largMinMm, p.largMaxMm) },
        { title: 'Altura (mm)', key: 'alt', width: 130, render: (_, p) => faixa(p.altMinMm, p.altMaxMm) },
        { title: 'Perfis / insumos / vidros', key: 'n', width: 170, render: (_, p) => `${num(p.nPerfis, 0)} / ${num(p.nInsumos, 0)} / ${num(p.nVidros, 0)}` },
        {
            title: 'Tempo (min)', key: 'tempo', width: 130, align: 'right',
            render: (_, p) => (p.tempoMin === null ? <Typography.Text type="warning">não informado</Typography.Text>
                : <span>{num(p.tempoMin, 0)}{p.tempoOrigem ? <Typography.Text type="secondary"> · {p.tempoOrigem.toLowerCase()}</Typography.Text> : null}</span>),
        },
    ]

    if (erro) return <Alert type="error" showIcon message="Não foi possível ler os produtos" description={erro} />
    if (dados && dados.ok === false) return <Alert type="warning" showIcon message="Configuração incompleta" description={dados.frase} />
    return (
        <div>
            <div className="filter-bar" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                <Select allowClear placeholder="Família" style={{ minWidth: 200, flex: '1 1 200px' }} value={familia} onChange={setFamilia}
                    options={(dados && dados.ok ? dados.familias : []).map((f) => ({ value: f.chave, label: `${f.rotulo} (${f.tipologias})` }))} />
                <Select allowClear placeholder="Linha" style={{ minWidth: 180, flex: '1 1 180px' }} value={linha} onChange={setLinha} options={opcoesDeLinha} />
                <Input allowClear prefix={<SearchOutlined />} placeholder="Código ou descrição da tipologia" value={busca}
                    onChange={(e) => setBusca(e.target.value)} style={{ minWidth: 260, flex: '2 1 260px' }} />
            </div>
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                {visiveis.length.toLocaleString('pt-BR')} de {produtos.length.toLocaleString('pt-BR')} tipologias · clique numa para ver o que ela carrega
            </Typography.Text>
            <Table<ProdutoDaConta>
                rowKey={(p) => `${p.motorId}|${p.tipologia}`} size="small" loading={carregando} columns={colunas} dataSource={visiveis} scroll={{ x: 1400 }}
                pagination={{ pageSize: 50, showSizeChanger: true, pageSizeOptions: [25, 50, 100, 200] }}
                onRow={(p) => ({ onClick: () => setAberto(p), style: { cursor: 'pointer' } })}
                locale={{ emptyText: <Empty description="Nenhuma tipologia com esses filtros" /> }}
            />
            <Drawer open={aberto !== null} onClose={() => setAberto(null)} width={980} destroyOnClose
                title={aberto ? `${aberto.tipologia} — ${aberto.descricao ?? ''}` : ''}>
                {aberto ? <ComposicaoDoProduto produto={aberto} materiais={materiais} /> : null}
            </Drawer>
        </div>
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
                <Descriptions.Item label="Tempo de fabricação">{produto.tempoMin === null ? 'não informado' : `${num(produto.tempoMin, 0)} min${produto.tempoOrigem ? ` (${produto.tempoOrigem.toLowerCase()})` : ''}`}</Descriptions.Item>
                <Descriptions.Item label="Motor">{produto.motorNome}</Descriptions.Item>
            </Descriptions>
            <Alert type="info" showIcon message="O tempo de fabricação e os materiais desta tipologia passam a ser editáveis na próxima etapa. A tipologia pede cada material pela referência; quem responde é a tabela do fornecedor." />
            {erro ? <Alert type="error" showIcon message="Não foi possível ler a composição" description={erro} /> : null}
            {!dados && !erro ? <Spin /> : null}
            {dados ? (
                <>
                    {contagem && contagem.sem.length > 0 ? (
                        <Alert type="warning" showIcon message={`${contagem.sem.length} de ${contagem.total} códigos sem material cadastrado na conta`} description={contagem.sem.join(', ')} />
                    ) : contagem ? <Alert type="success" showIcon message={`Todos os ${contagem.total} códigos têm material cadastrado`} /> : null}
                    <Typography.Title level={5} style={{ margin: 0 }}>Perfis ({dados.perfis.length} regras)</Typography.Title>
                    <Table size="small" rowKey={(_, i) => `p${i}`} pagination={false} scroll={{ x: 1100 }} dataSource={dados.perfis}
                        columns={[
                            { title: 'Código', dataIndex: 'codigo', key: 'codigo', width: 130, render: (v: string) => <strong>{v}</strong> },
                            { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', width: 220, render: (v) => v ?? NADA },
                            { title: 'Qtd', dataIndex: 'qtd', key: 'qtd', width: 70, render: (v) => v ?? NADA },
                            { title: 'Medida', dataIndex: 'medida', key: 'medida', width: 160, render: (v) => v ?? NADA },
                            { title: 'Corte', dataIndex: 'corte', key: 'corte', width: 80, render: (v) => v ?? NADA },
                            { title: 'Condição', dataIndex: 'condicao', key: 'condicao', width: 160, render: (v) => v ?? 'sempre' },
                            colunaDoMaterial,
                        ]} />
                    <Typography.Title level={5} style={{ margin: 0 }}>Insumos ({dados.insumos.length} regras)</Typography.Title>
                    <Table size="small" rowKey={(_, i) => `i${i}`} pagination={false} scroll={{ x: 900 }} dataSource={dados.insumos}
                        columns={[
                            { title: 'Código', dataIndex: 'codigo', key: 'codigo', width: 150, render: (v: string) => <strong>{v}</strong> },
                            { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', width: 260, render: (v) => v ?? NADA },
                            { title: 'Qtd', dataIndex: 'qtd', key: 'qtd', width: 120, render: (v) => v ?? NADA },
                            { title: 'Condição', dataIndex: 'condicao', key: 'condicao', width: 160, render: (v) => v ?? 'sempre' },
                            colunaDoMaterial,
                        ]} />
                    <Typography.Title level={5} style={{ margin: 0 }}>Vidros ({dados.vidros.length} regras)</Typography.Title>
                    <Table size="small" rowKey={(_, i) => `v${i}`} pagination={false} scroll={{ x: 800 }} dataSource={dados.vidros}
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
