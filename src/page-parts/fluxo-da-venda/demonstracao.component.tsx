/**
 * DEMONSTRAÇÃO DE TELA — o fluxo da venda depois da Precificação I.A. (dono do produto, 03/12/2026).
 *
 * "É só para a gente ver questões das telas, para ver como que vai ficar e se o organograma tem ligação uma coisa com a outra."
 * NADA AQUI É GRAVADO NO BANCO: não há migração, nem rota que escreva. Os orçamentos de partida são os REAIS da Precificação I.A.
 * (lidos, só leitura); tudo o que se faz depois (efetivar, enviar para Vendas, acréscimo, medição final, baixa, entrada de nota)
 * vive só neste navegador, nesta aba (sessionStorage), e some ao fechá-la. O desenho que valer vira migração e PR depois.
 *
 * As regras que a demonstração já mostra (ESPEC_Estoque_de_Componentes_Movimentacoes.md, no Projeto):
 *  - a efetivação CONGELA o valor de venda, o desconto, a margem de lucro e a comissão (fato gerador da comissão);
 *  - o acréscimo nasce ligado ao pedido de origem e é precificado com o MESMO congelado (desconto incluído);
 *  - a medição final muda as MEDIDAS, nunca o valor de venda nem a comissão; o que muda no custo fica para a empresa (lucro real);
 *  - o estoque entra pelo código do fornecedor (nota) e sai pelo código do sistema + cor (baixa), a custo médio.
 */
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Alert, Button, Card, Checkbox, Descriptions, Drawer, Empty, Form, Input, InputNumber, Modal, Space, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { ExperimentOutlined } from '@ant-design/icons'
import Link from 'next/link'
import { formatBRL, formatPercentWithDigits } from '@/utils/formatters'
import { ROUTES } from '@/constants/routes'
import type { EsquadriaOrcada } from '@/lib/atendimentos-ia/estoque-da-conta'

const NADA = '—'
const brl = (v: number | null | undefined) => (v === null || v === undefined ? NADA : formatBRL(v))
const pct = (v: number | null | undefined) => (v === null || v === undefined ? NADA : formatPercentWithDigits(v, 2))
const dataBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const r2 = (v: number) => Math.round(v * 100) / 100

export const AVISO_DA_DEMONSTRACAO = 'Demonstração de tela: nada é gravado. Os orçamentos de partida são os reais da Precificação I.A.; o que você fizer aqui fica só nesta aba do navegador.'

export function FaixaDeDemonstracao() {
    return <Alert type="warning" showIcon icon={<ExperimentOutlined />} message={AVISO_DA_DEMONSTRACAO} style={{ marginBottom: 12 }} />
}

// ── O orçamento I.A. de partida (lido) ───────────────────────────────────────────────────

export type OrcamentoIA = {
    id: string
    numero: string
    cliente: string
    familia: string | null
    orcadoEm: string | null
    esquadrias: EsquadriaOrcada[]
    /** Soma das vendas das esquadrias; nula se alguma não foi precificada (ausente não é zero). */
    valorVenda: number | null
    lucroPct: number | null
    comissaoPct: number | null
}

/** Agrupa as esquadrias orçadas por orçamento (pura; testada). */
export function orcamentosDasEsquadrias(esquadrias: EsquadriaOrcada[]): OrcamentoIA[] {
    const por = new Map<string, EsquadriaOrcada[]>()
    for (const e of esquadrias) por.set(e.orcamentoId, [...(por.get(e.orcamentoId) ?? []), e])
    return [...por.entries()].map(([id, es]) => {
        const vendas = es.map((e) => e.valorVenda)
        const primeiro = es[0]
        return {
            id,
            numero: primeiro.orcamentoNumero,
            cliente: primeiro.orcamentoNome ?? primeiro.orcamentoNumero,
            familia: primeiro.familia,
            orcadoEm: primeiro.orcadoEm,
            esquadrias: es,
            valorVenda: vendas.some((v) => v === null) ? null : r2((vendas as number[]).reduce((a, b) => a + b, 0)),
            lucroPct: es.find((e) => e.lucroPct !== null)?.lucroPct ?? null,
            comissaoPct: es.find((e) => e.comissaoPct !== null)?.comissaoPct ?? null,
        }
    })
}

// ── O estado da demonstração (só nesta aba) ──────────────────────────────────────────────

export type Acrescimo = { id: string; descricao: string; valorCheio: number; valorComDesconto: number; em: string }
export type MedidaFinal = { esquadriaId: string; larguraMm: number | null; alturaMm: number | null }

export type PedidoEfetivado = {
    id: string
    orcamentoIds: string[]
    cliente: string
    rotulo: string
    familias: string[]
    efetivadoEm: string
    /** O CONGELADO da efetivação. */
    valorCheio: number
    descontoPct: number
    valorVenda: number
    lucroPct: number | null
    comissaoPct: number | null
    comissaoValor: number | null
    custoPrevisto: number | null
    enviadoParaVendasEm: string | null
    /** ALOCAR PEDIDO (provisão): reserva o que há em estoque para este pedido, depois dos alocados antes dele. Não tira do estoque. */
    alocadoEm: string | null
    baixadoEm: string | null
    acrescimos: Acrescimo[]
    medicaoFinal: { em: string; medidas: MedidaFinal[]; custoReal: number | null } | null
}

export type Movimento = { id: string; chave: string; codigoSistema: string; cor: string | null; descricao: string; codigoFornecedor: string; tipo: 'ENTRADA' | 'BAIXA'; documento: string; em: string; quantidade: number; custoUnitario: number | null }

/** Uma compra marcada (o material pedido ao fornecedor, ainda a chegar). */
export type Compra = { id: string; codigo: string; quantidade: number; em: string }
type Estado = { pedidos: PedidoEfetivado[]; movimentos: Movimento[]; compras: Compra[] }
const CHAVE = 'pc-demonstracao-fluxo-da-venda-v1'
let estado: Estado = { pedidos: [], movimentos: [], compras: [] }
let carregado = false
const ouvintes = new Set<() => void>()
function carregar() {
    if (carregado || typeof window === 'undefined') return
    carregado = true
    try {
        const s = window.sessionStorage.getItem(CHAVE)
        if (s) estado = { compras: [], ...(JSON.parse(s) as Partial<Estado>) } as Estado
    } catch { /* sem storage: a demonstração vive só na memória */ }
}
function gravar(novo: Estado) {
    estado = novo
    try { window.sessionStorage.setItem(CHAVE, JSON.stringify(novo)) } catch { /* idem */ }
    ouvintes.forEach((f) => f())
}
export function useDemonstracao(): Estado {
    carregar()
    return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => estado, () => estado)
}
const novoId = () => Math.random().toString(36).slice(2, 10)

/** A comissão congela na efetivação (fato gerador): sobre o valor de venda com desconto. */
export const comissaoDaEfetivacao = (valorVenda: number, comissaoPct: number | null) => (comissaoPct === null ? null : r2((valorVenda * comissaoPct) / 100))
/** O acréscimo segue o congelado da efetivação: o mesmo desconto. */
export const valorDoAcrescimo = (valorCheio: number, descontoPct: number) => r2(valorCheio * (1 - descontoPct / 100))
/** Lucro real = venda congelada (com acréscimos) − custo real − comissão congelada. Nulo sem custo. */
export function lucroReal(p: Pick<PedidoEfetivado, 'valorVenda' | 'acrescimos' | 'comissaoValor' | 'custoPrevisto' | 'medicaoFinal'>): number | null {
    const custo = p.medicaoFinal?.custoReal ?? p.custoPrevisto
    if (custo === null || custo === undefined) return null
    const venda = p.valorVenda + p.acrescimos.reduce((a, x) => a + x.valorComDesconto, 0)
    return r2(venda - custo - (p.comissaoValor ?? 0))
}
/** Custo depois da medição (DEMONSTRAÇÃO): o previsto escalado pela área medida ÷ área orçada. No real, é o cálculo de barras. */
export function custoPelaMedicao(custoPrevisto: number | null, orcadas: EsquadriaOrcada[], medidas: MedidaFinal[]): number | null {
    if (custoPrevisto === null) return null
    const area = (l: number | null, a: number | null, q: number | null) => (l ?? 0) * (a ?? 0) * (q ?? 1)
    const antes = orcadas.reduce((s, e) => s + area(e.larguraMm, e.alturaMm, e.quantidade), 0)
    const depois = orcadas.reduce((s, e) => {
        const m = medidas.find((x) => x.esquadriaId === e.id)
        return s + area(m?.larguraMm ?? e.larguraMm, m?.alturaMm ?? e.alturaMm, e.quantidade)
    }, 0)
    return antes === 0 ? custoPrevisto : r2((custoPrevisto * depois) / antes)
}

function useOrcamentosIA() {
    const [orcs, setOrcs] = useState<OrcamentoIA[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    useEffect(() => {
        let vivo = true
        fetch('/api/estoque/produtos/producao').then(async (r) => {
            const c = await r.json().catch(() => ({}))
            if (!r.ok) throw new Error((c as { error?: string }).error ?? `Falha (${r.status})`)
            if (vivo) setOrcs(orcamentosDasEsquadrias((c as { esquadrias: EsquadriaOrcada[] }).esquadrias))
        }).catch((e: Error) => { if (vivo) setErro(e.message) })
        return () => { vivo = false }
    }, [])
    return { orcs, erro }
}

// ── 1. Comercial › Orçamentos: os que chegaram da Precificação I.A. ─────────────────────

export function BlocoOrcamentosDaPrecificacao() {
    const { orcs, erro } = useOrcamentosIA()
    const { pedidos } = useDemonstracao()
    const [marcados, setMarcados] = useState<string[]>([])
    const [efetivando, setEfetivando] = useState(false)
    const [desconto, setDesconto] = useState<number>(0)
    const jaEfetivados = useMemo(() => new Set(pedidos.flatMap((p) => p.orcamentoIds)), [pedidos])
    const pendentes = useMemo(() => (orcs ?? []).filter((o) => !jaEfetivados.has(o.id)), [orcs, jaEfetivados])
    const escolhidos = pendentes.filter((o) => marcados.includes(o.id))
    const valorCheio = escolhidos.some((o) => o.valorVenda === null) ? null : r2(escolhidos.reduce((a, o) => a + (o.valorVenda ?? 0), 0))

    const efetivar = () => {
        if (valorCheio === null || escolhidos.length === 0) return
        const valorVenda = r2(valorCheio * (1 - desconto / 100))
        const comissaoPct = escolhidos[0].comissaoPct
        const lucroPct = escolhidos[0].lucroPct
        gravar({
            ...estado,
            pedidos: [...estado.pedidos, {
                id: novoId(),
                orcamentoIds: escolhidos.map((o) => o.id),
                cliente: escolhidos[0].cliente,
                rotulo: escolhidos.map((o) => o.numero).join(' + '),
                familias: [...new Set(escolhidos.map((o) => o.familia ?? '—'))],
                efetivadoEm: new Date().toISOString(),
                valorCheio, descontoPct: desconto, valorVenda, lucroPct, comissaoPct,
                comissaoValor: comissaoDaEfetivacao(valorVenda, comissaoPct),
                custoPrevisto: lucroPct === null ? null : r2(valorCheio * (1 - lucroPct / 100) * 0.8),
                enviadoParaVendasEm: null, alocadoEm: null, baixadoEm: null, acrescimos: [], medicaoFinal: null,
            }],
        })
        setMarcados([]); setEfetivando(false); setDesconto(0)
    }
    const enviarParaVendas = (id: string) => gravar({ ...estado, pedidos: estado.pedidos.map((p) => (p.id === id ? { ...p, enviadoParaVendasEm: new Date().toISOString() } : p)) })

    const colunas: ColumnsType<OrcamentoIA> = [
        { title: '', key: 'm', width: 44, render: (_, o) => <Checkbox disabled={o.valorVenda === null} checked={marcados.includes(o.id)} onChange={(e) => setMarcados(e.target.checked ? [...marcados, o.id] : marcados.filter((x) => x !== o.id))} /> },
        { title: 'Orçamento', key: 'n', render: (_, o) => <span><strong>{o.numero}</strong> <Typography.Text type="secondary">· {o.cliente}</Typography.Text></span> },
        { title: 'Família', dataIndex: 'familia', key: 'f', width: 120, render: (v) => v ?? NADA },
        { title: 'Esquadrias', key: 'q', width: 100, align: 'right', render: (_, o) => o.esquadrias.length },
        { title: 'Data', key: 'd', width: 100, render: (_, o) => (o.orcadoEm ? dataBR(o.orcadoEm) : NADA) },
        { title: 'Valor de venda', key: 'v', width: 140, align: 'right', render: (_, o) => (o.valorVenda === null ? <Tooltip title="Ainda não precificado: não pode ser efetivado">{NADA}</Tooltip> : <strong>{brl(o.valorVenda)}</strong>) },
    ]
    const efetivados = pedidos.filter((p) => p.enviadoParaVendasEm === null)
    return (
        <Card size="small" style={{ marginBottom: 16 }} title={<span><ExperimentOutlined /> Chegaram da Precificação I.A.</span>}
            extra={<Button type="primary" disabled={escolhidos.length === 0 || valorCheio === null} onClick={() => setEfetivando(true)}>{escolhidos.length > 1 ? `Agrupar e efetivar (${escolhidos.length})` : 'Efetivar'}</Button>}>
            <FaixaDeDemonstracao />
            {erro ? <Alert type="error" showIcon message={erro} /> : null}
            <Table<OrcamentoIA> rowKey="id" size="small" loading={orcs === null && !erro} columns={colunas} dataSource={pendentes} tableLayout="fixed" pagination={{ pageSize: 8 }} />
            {efetivados.length > 0 ? (
                <>
                    <Typography.Title level={5}>Efetivados (aguardando enviar para Vendas)</Typography.Title>
                    <Table<PedidoEfetivado> rowKey="id" size="small" pagination={false} dataSource={efetivados} tableLayout="fixed" columns={[
                        { title: 'Pedido', key: 'r', render: (_, p) => <span><strong>{p.rotulo}</strong> · {p.cliente}</span> },
                        { title: 'Valor de venda (congelado)', key: 'v', width: 190, align: 'right', render: (_, p) => brl(p.valorVenda) },
                        { title: 'Desconto', key: 'd', width: 100, align: 'right', render: (_, p) => pct(p.descontoPct) },
                        { title: 'Comissão (congelada)', key: 'c', width: 170, align: 'right', render: (_, p) => brl(p.comissaoValor) },
                        { title: '', key: 'a', width: 170, render: (_, p) => <Button size="small" onClick={() => enviarParaVendas(p.id)}>Enviar para Vendas</Button> },
                    ]} />
                </>
            ) : null}
            <Modal open={efetivando} title="Efetivar" okText="Efetivar (demonstração)" onOk={efetivar} onCancel={() => setEfetivando(false)}>
                <Space direction="vertical" style={{ width: '100%' }}>
                    <Typography.Text>{escolhidos.length > 1 ? `${escolhidos.length} orçamentos agrupados num pedido.` : 'Um orçamento, um pedido.'}</Typography.Text>
                    <Descriptions size="small" column={1} bordered>
                        <Descriptions.Item label="Valor cheio">{brl(valorCheio)}</Descriptions.Item>
                        <Descriptions.Item label="Desconto (%)"><InputNumber min={0} max={100} step={0.5} value={desconto} onChange={(v) => setDesconto(Number(v ?? 0))} decimalSeparator="," /></Descriptions.Item>
                        <Descriptions.Item label="Valor de venda">{valorCheio === null ? NADA : <strong>{brl(r2(valorCheio * (1 - desconto / 100)))}</strong>}</Descriptions.Item>
                        <Descriptions.Item label="Margem de lucro">{pct(escolhidos[0]?.lucroPct)}</Descriptions.Item>
                        <Descriptions.Item label="Comissão">{pct(escolhidos[0]?.comissaoPct)} · {valorCheio === null ? NADA : brl(comissaoDaEfetivacao(r2(valorCheio * (1 - desconto / 100)), escolhidos[0]?.comissaoPct ?? null))}</Descriptions.Item>
                    </Descriptions>
                    <Alert type="info" showIcon message="Na efetivação ficam CONGELADOS: o valor de venda, o desconto, a margem e a comissão (fato gerador). Acréscimo e medição final não mudam esses valores." />
                </Space>
            </Modal>
        </Card>
    )
}

// ── 2. Comercial › Vendas: as vendas efetivadas, acréscimo e medição final ─────────────

export function BlocoVendasDaPrecificacao() {
    const { orcs } = useOrcamentosIA()
    const { pedidos } = useDemonstracao()
    const [acrescimoDe, setAcrescimoDe] = useState<PedidoEfetivado | null>(null)
    const [medicaoDe, setMedicaoDe] = useState<PedidoEfetivado | null>(null)
    const vendas = pedidos.filter((p) => p.enviadoParaVendasEm !== null)
    const esquadriasDe = (p: PedidoEfetivado) => (orcs ?? []).filter((o) => p.orcamentoIds.includes(o.id)).flatMap((o) => o.esquadrias)

    const colunas: ColumnsType<PedidoEfetivado> = [
        { title: 'Pedido', key: 'r', render: (_, p) => <span><strong>{p.rotulo}</strong> · {p.cliente} <Typography.Text type="secondary">({p.familias.join(', ')})</Typography.Text></span> },
        { title: 'Venda (congelada)', key: 'v', width: 140, align: 'right', render: (_, p) => brl(p.valorVenda) },
        { title: 'Acréscimos', key: 'ac', width: 120, align: 'right', render: (_, p) => (p.acrescimos.length === 0 ? NADA : brl(p.acrescimos.reduce((a, x) => a + x.valorComDesconto, 0))) },
        { title: 'Comissão (congelada)', key: 'c', width: 150, align: 'right', render: (_, p) => brl(p.comissaoValor) },
        { title: 'Lucro previsto', key: 'lp', width: 125, align: 'right', render: (_, p) => brl(lucroReal({ ...p, medicaoFinal: null })) },
        { title: 'Lucro real', key: 'lr', width: 120, align: 'right', render: (_, p) => (p.medicaoFinal ? <strong>{brl(lucroReal(p))}</strong> : <Tooltip title="Sai depois da medição final">{NADA}</Tooltip>) },
        { title: 'Situação', key: 's', width: 150, render: (_, p) => <Space size={4} wrap>{p.medicaoFinal ? <Tag color="blue">medição final</Tag> : null}{p.baixadoEm ? <Tag color="green">estoque baixado</Tag> : <Tag color="gold">sem baixa</Tag>}</Space> },
        { title: '', key: 'a', width: 200, render: (_, p) => <Space size={4} wrap><Button size="small" onClick={() => setAcrescimoDe(p)}>Acréscimo</Button><Button size="small" onClick={() => setMedicaoDe(p)}>Medição final</Button></Space> },
    ]
    return (
        <Card size="small" style={{ marginBottom: 16 }} title={<span><ExperimentOutlined /> Vendas efetivadas da Precificação I.A.</span>}>
            <FaixaDeDemonstracao />
            {vendas.length === 0 ? <Empty description={<span>Nenhuma venda ainda: efetive um orçamento em <Link href={ROUTES.BUDGETS}>Orçamentos</Link> e envie para Vendas.</span>} />
                : <Table<PedidoEfetivado> rowKey="id" size="small" pagination={false} dataSource={vendas} columns={colunas} tableLayout="fixed" />}
            <ModalDoAcrescimo pedido={acrescimoDe} onClose={() => setAcrescimoDe(null)} />
            <DrawerDaMedicao pedido={medicaoDe} esquadrias={medicaoDe ? esquadriasDe(medicaoDe) : []} onClose={() => setMedicaoDe(null)} />
        </Card>
    )
}

function ModalDoAcrescimo({ pedido, onClose }: { pedido: PedidoEfetivado | null; onClose: () => void }) {
    const [descricao, setDescricao] = useState('')
    const [valor, setValor] = useState<number | null>(null)
    if (!pedido) return null
    const salvar = () => {
        if (!descricao.trim() || valor === null) return
        const a: Acrescimo = { id: novoId(), descricao: descricao.trim(), valorCheio: valor, valorComDesconto: valorDoAcrescimo(valor, pedido.descontoPct), em: new Date().toISOString() }
        gravar({ ...estado, pedidos: estado.pedidos.map((p) => (p.id === pedido.id ? { ...p, acrescimos: [...p.acrescimos, a] } : p)) })
        setDescricao(''); setValor(null); onClose()
    }
    return (
        <Modal open title={`Acréscimo — ${pedido.rotulo} · ${pedido.cliente}`} okText="Lançar acréscimo (demonstração)" onOk={salvar} onCancel={onClose}>
            <Space direction="vertical" style={{ width: '100%' }}>
                <Typography.Text>Ligado ao pedido <strong>{pedido.rotulo}</strong> ({pedido.familias.join(', ')}) · <Tag>ACRÉSCIMO</Tag></Typography.Text>
                <Alert type="info" showIcon message={`Precificado com o congelado da efetivação: desconto de ${pct(pedido.descontoPct)}, margem ${pct(pedido.lucroPct)}, comissão ${pct(pedido.comissaoPct)}. No real, o valor cheio vem da Precificação I.A. do item acrescentado.`} />
                <Input placeholder="O que foi acrescentado (ex.: 1 janela de correr 1.200 × 1.000)" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
                <InputNumber style={{ width: '100%' }} min={0} placeholder="Valor cheio precificado (R$)" value={valor} onChange={(v) => setValor(v === null ? null : Number(v))} decimalSeparator="," />
                {valor !== null ? <Typography.Text>Com o desconto congelado: <strong>{brl(valorDoAcrescimo(valor, pedido.descontoPct))}</strong></Typography.Text> : null}
                {pedido.acrescimos.length > 0 ? <Typography.Text type="secondary">Já lançados: {pedido.acrescimos.map((a) => `${a.descricao} (${brl(a.valorComDesconto)})`).join(' · ')}</Typography.Text> : null}
            </Space>
        </Modal>
    )
}

function DrawerDaMedicao({ pedido, esquadrias, onClose }: { pedido: PedidoEfetivado | null; esquadrias: EsquadriaOrcada[]; onClose: () => void }) {
    const [medidas, setMedidas] = useState<MedidaFinal[]>([])
    useEffect(() => { setMedidas(pedido?.medicaoFinal?.medidas ?? []) }, [pedido])
    if (!pedido) return null
    const custoReal = custoPelaMedicao(pedido.custoPrevisto, esquadrias, medidas)
    const valor = (id: string, campo: 'larguraMm' | 'alturaMm', v: number | null) => {
        const atual = medidas.find((m) => m.esquadriaId === id) ?? { esquadriaId: id, larguraMm: null, alturaMm: null }
        setMedidas([...medidas.filter((m) => m.esquadriaId !== id), { ...atual, [campo]: v }])
    }
    const salvar = () => {
        gravar({ ...estado, pedidos: estado.pedidos.map((p) => (p.id === pedido.id ? { ...p, medicaoFinal: { em: new Date().toISOString(), medidas, custoReal } } : p)) })
        onClose()
    }
    const simulado = { ...pedido, medicaoFinal: { em: '', medidas, custoReal } }
    return (
        <Drawer open width={900} title={`Medição final — ${pedido.rotulo} · ${pedido.cliente}`} onClose={onClose}
            extra={<Button type="primary" onClick={salvar}>Registrar medição (demonstração)</Button>}>
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
                <Alert type="info" showIcon message='Gatilho: "medição final", "medição de produção" ou "medição de fabricação". As medidas mudam (para mais ou para menos); o valor de venda e a comissão ficam congelados. Material fora da proposta: o agente pergunta se é acréscimo.' />
                <Table<EsquadriaOrcada> rowKey="id" size="small" pagination={false} dataSource={esquadrias} tableLayout="fixed" columns={[
                    { title: 'Tipologia', dataIndex: 'tipologia', key: 't', width: 130, render: (v) => <strong>{v ?? NADA}</strong> },
                    { title: 'Orçado (mm)', key: 'o', width: 130, render: (_, e) => `${e.larguraMm ?? NADA} × ${e.alturaMm ?? NADA}` },
                    { title: 'Largura medida', key: 'l', render: (_, e) => <InputNumber size="small" min={0} placeholder={String(e.larguraMm ?? '')} value={medidas.find((m) => m.esquadriaId === e.id)?.larguraMm ?? null} onChange={(v) => valor(e.id, 'larguraMm', v === null ? null : Number(v))} /> },
                    { title: 'Altura medida', key: 'a', render: (_, e) => <InputNumber size="small" min={0} placeholder={String(e.alturaMm ?? '')} value={medidas.find((m) => m.esquadriaId === e.id)?.alturaMm ?? null} onChange={(v) => valor(e.id, 'alturaMm', v === null ? null : Number(v))} /> },
                    { title: 'Qtd', dataIndex: 'quantidade', key: 'q', width: 60, align: 'right' },
                    { title: 'Venda (congelada)', dataIndex: 'valorVenda', key: 'v', width: 140, align: 'right', render: brl },
                ]} />
                <Descriptions size="small" column={2} bordered title="Resultado">
                    <Descriptions.Item label="Valor de venda (congelado)">{brl(pedido.valorVenda)}</Descriptions.Item>
                    <Descriptions.Item label="Comissão (congelada na efetivação)">{brl(pedido.comissaoValor)}</Descriptions.Item>
                    <Descriptions.Item label="Custo previsto">{brl(pedido.custoPrevisto)}</Descriptions.Item>
                    <Descriptions.Item label="Custo depois da medição">{brl(custoReal)}</Descriptions.Item>
                    <Descriptions.Item label="Lucro previsto">{brl(lucroReal({ ...pedido, medicaoFinal: null }))}</Descriptions.Item>
                    <Descriptions.Item label="Lucro real"><strong>{brl(lucroReal(simulado))}</strong></Descriptions.Item>
                </Descriptions>
                <Typography.Text type="secondary">Na demonstração, o custo depois da medição é o previsto escalado pela área medida. No real, é o cálculo de barras da tipologia com as medidas novas.</Typography.Text>
            </Space>
        </Drawer>
    )
}

// ── 3. Estoque › Componentes (no início): vendas efetivadas sem baixa ──────────────────

export function BlocoVendasSemBaixa() {
    const { pedidos } = useDemonstracao()
    const sem = pedidos.filter((p) => p.enviadoParaVendasEm !== null && p.baixadoEm === null)
    const necessidades = useNecessidades([...new Set(sem.flatMap((p) => p.orcamentoIds))])
    const [baixando, setBaixando] = useState<PedidoEfetivado | null>(null)
    const nec = baixando ? necessidadeDoPedido(baixando, necessidades) : null
    const baixar = () => {
        if (!baixando || nec === null) return
        const agora = new Date().toISOString()
        // A baixa TIRA de fato do estoque: um movimento por material da relação do pedido (código do sistema + cor no real).
        const movs: Movimento[] = nec.map((n) => ({
            id: novoId(), chave: `${n.referencia ?? n.codigo}|`, codigoSistema: n.referencia ?? n.codigo, cor: null as string | null, descricao: n.descricao ?? '',
            codigoFornecedor: n.codigo, tipo: 'BAIXA', documento: `Pedido ${baixando.rotulo}`, em: agora, quantidade: -n.quantidade, custoUnitario: null as number | null,
        }))
        gravar({ ...estado, pedidos: estado.pedidos.map((p) => (p.id === baixando.id ? { ...p, baixadoEm: agora } : p)), movimentos: [...estado.movimentos, ...movs] })
        setBaixando(null)
    }
    return (
        <Card size="small" style={{ margin: '0 16px 12px' }} title={<span><ExperimentOutlined /> Vendas efetivadas sem baixa no estoque</span>}>
            <FaixaDeDemonstracao />
            {sem.length === 0 ? <Typography.Text type="secondary">Nenhuma venda efetivada aguardando baixa.</Typography.Text> : (
                <Space wrap>
                    {sem.map((p) => <Button key={p.id} onClick={() => setBaixando(p)}>{p.cliente} · {p.rotulo} {p.alocadoEm ? <Tag color="purple" style={{ marginLeft: 6 }}>alocado</Tag> : <Tag style={{ marginLeft: 6 }}>não alocado</Tag>}</Button>)}
                </Space>
            )}
            <Modal open={baixando !== null} title={baixando ? `Baixar o estoque — ${baixando.cliente}` : ''} okText="Baixar (demonstração)"
                okButtonProps={{ disabled: baixando?.alocadoEm === null || nec === null }} onOk={baixar} onCancel={() => setBaixando(null)}>
                <Typography.Paragraph>Abate do estoque os materiais da relação do pedido <strong>{baixando?.rotulo}</strong> ({nec?.length ?? '…'} materiais), uma vez. É aqui que sai de fato; a alocação era só a reserva.</Typography.Paragraph>
                {baixando?.alocadoEm === null ? <Alert type="warning" showIcon message="Aloque o pedido em Compras antes de baixar: a alocação mostra o que falta e gera a lista de compra." /> : null}
                <Alert style={{ marginTop: 8 }} type="info" showIcon message="Só quem tem a permissão 'Baixar estoque' vê este botão." />
            </Modal>
        </Card>
    )
}

// ── 4. Estoque › Movimentações e a entrada de nota (manual) ────────────────────────────

/** Saldo e custo médio ponderado de uma chave, pelos movimentos em ordem (pura; testada). */
export function saldoECustoMedio(movs: Movimento[]): { saldo: number; custoMedio: number | null } {
    let saldo = 0
    let custo: number | null = null
    for (const m of [...movs].sort((a, b) => a.em.localeCompare(b.em))) {
        if (m.tipo === 'ENTRADA' && m.custoUnitario !== null) {
            custo = custo === null || saldo <= 0 ? m.custoUnitario : (saldo * custo + m.quantidade * m.custoUnitario) / (saldo + m.quantidade)
        }
        saldo += m.quantidade
    }
    return { saldo: r2(saldo), custoMedio: custo === null ? null : r2(custo) }
}

type LinhaDaMovimentacao = { chave: string; codigoSistema: string; cor: string | null; descricao: string; codigoFornecedor: string; saldo: number; custoMedio: number | null; ultimos: Movimento[]; todos: Movimento[] }

export function MovimentacoesDemonstracao({ materiais }: { materiais: Array<{ referencia: string | null; cor: string | null; descricao: string | null; codigoFornecedor: string; fornecedor: string }> }) {
    const { movimentos } = useDemonstracao()
    const [nota, setNota] = useState(false)
    const [ficha, setFicha] = useState<LinhaDaMovimentacao | null>(null)
    const linhas = useMemo(() => {
        const por = new Map<string, Movimento[]>()
        for (const m of movimentos) por.set(m.chave, [...(por.get(m.chave) ?? []), m])
        return [...por.entries()].map(([chave, ms]) => {
            const desc = [...ms].sort((a, b) => b.em.localeCompare(a.em))
            const { saldo, custoMedio } = saldoECustoMedio(ms)
            return { chave, codigoSistema: ms[0].codigoSistema, cor: ms[0].cor, descricao: ms[0].descricao, codigoFornecedor: ms[0].codigoFornecedor, saldo, custoMedio, ultimos: desc.slice(0, 5), todos: desc }
        })
    }, [movimentos])
    const colMov = (i: number) => ({
        title: i === 0 ? 'Última' : `${i + 1}ª`, key: `m${i}`, width: 120,
        render: (_: unknown, l: LinhaDaMovimentacao) => {
            const m = l.ultimos[i]
            if (!m) return NADA
            return <Tooltip title={`${m.documento} · ${dataBR(m.em)}`}><span style={{ color: m.quantidade < 0 ? '#ff7875' : '#95de64' }}>{m.quantidade > 0 ? '+' : ''}{m.quantidade.toLocaleString('pt-BR')}</span><br /><Typography.Text type="secondary" style={{ fontSize: 11 }}>{dataBR(m.em)}</Typography.Text></Tooltip>
        },
    })
    return (
        <div>
            <FaixaDeDemonstracao />
            <Space style={{ marginBottom: 12 }}><Button type="primary" onClick={() => setNota(true)}>Entrada de nota</Button><Typography.Text type="secondary">A entrada chega pelo código do fornecedor; a baixa sai pelo código do sistema + cor; o custo é o médio.</Typography.Text></Space>
            <Table<LinhaDaMovimentacao> rowKey="chave" size="small" dataSource={linhas} tableLayout="fixed" pagination={{ pageSize: 25 }}
                locale={{ emptyText: <Empty description="Nenhuma movimentação: lance uma entrada de nota ou baixe uma venda em Componentes." /> }}
                onRow={(l) => ({ onClick: () => setFicha(l), style: { cursor: 'pointer' } })}
                columns={[
                    { title: 'Cód. sistema', key: 'c', width: 110, render: (_, l) => <strong>{l.codigoSistema}</strong> },
                    { title: 'Descrição', dataIndex: 'descricao', key: 'd' },
                    { title: 'Cód. fornecedor', dataIndex: 'codigoFornecedor', key: 'f', width: 130 },
                    { title: 'Saldo', dataIndex: 'saldo', key: 's', width: 90, align: 'right', render: (v: number) => <strong>{v.toLocaleString('pt-BR')}</strong> },
                    { title: 'Custo médio', dataIndex: 'custoMedio', key: 'cm', width: 115, align: 'right', render: brl },
                    ...[0, 1, 2, 3, 4].map(colMov),
                ]} />
            <ModalDaEntradaDeNota open={nota} onClose={() => setNota(false)} materiais={materiais} />
            <Drawer open={ficha !== null} width={760} onClose={() => setFicha(null)} title={ficha ? `Ficha de estoque — ${ficha.codigoSistema}${ficha.cor ? ` · ${ficha.cor}` : ''}` : ''}>
                {ficha ? (
                    <Table<Movimento> rowKey="id" size="small" pagination={false} dataSource={ficha.todos} tableLayout="fixed" columns={[
                        { title: 'Data', key: 'd', width: 100, render: (_, m) => dataBR(m.em) },
                        { title: 'Tipo', dataIndex: 'tipo', key: 't', width: 90, render: (v: string) => <Tag color={v === 'ENTRADA' ? 'green' : 'red'}>{v === 'ENTRADA' ? 'entrada' : 'baixa'}</Tag> },
                        { title: 'Documento', dataIndex: 'documento', key: 'doc' },
                        { title: 'Quantidade', dataIndex: 'quantidade', key: 'q', width: 100, align: 'right', render: (v: number) => v.toLocaleString('pt-BR') },
                        { title: 'Custo unitário', dataIndex: 'custoUnitario', key: 'c', width: 120, align: 'right', render: brl },
                    ]} />
                ) : null}
            </Drawer>
        </div>
    )
}

function ModalDaEntradaDeNota({ open, onClose, materiais }: { open: boolean; onClose: () => void; materiais: Array<{ referencia: string | null; cor: string | null; descricao: string | null; codigoFornecedor: string; fornecedor: string }> }) {
    const [form] = Form.useForm()
    const [erro, setErro] = useState<string | null>(null)
    const porCodigo = useMemo(() => new Map(materiais.map((m) => [m.codigoFornecedor.trim().toUpperCase(), m])), [materiais])
    const lancar = async () => {
        const v = await form.validateFields()
        const m = porCodigo.get(String(v.codigo).trim().toUpperCase())
        if (!m) { setErro(`O código do fornecedor "${v.codigo}" não está em nenhuma tabela da conta: o componente não é reconhecido.`); return }
        const chave = `${m.referencia ?? m.codigoFornecedor}|${m.cor ?? ''}`
        gravar({
            ...estado,
            movimentos: [...estado.movimentos, {
                id: novoId(), chave, codigoSistema: m.referencia ?? m.codigoFornecedor, cor: m.cor, descricao: m.descricao ?? '', codigoFornecedor: m.codigoFornecedor,
                tipo: 'ENTRADA', documento: `NF ${v.nota} · ${m.fornecedor}`, em: new Date().toISOString(), quantidade: Number(v.quantidade), custoUnitario: Number(v.custo),
            }],
        })
        setErro(null); form.resetFields(['codigo', 'quantidade', 'custo'])
    }
    return (
        <Modal open={open} title="Entrada de nota (manual)" okText="Lançar item (demonstração)" onOk={lancar} onCancel={onClose}>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Lançamento à mão até o XML da nota existir. O código do fornecedor (o da nota) leva ao componente da empresa: código do sistema + cor." />
            {erro ? <Alert type="error" showIcon style={{ marginBottom: 12 }} message={erro} /> : null}
            <Form form={form} layout="vertical">
                <Form.Item name="nota" label="Nº da nota" rules={[{ required: true }]}><Input /></Form.Item>
                <Form.Item name="codigo" label="Código do fornecedor (como está na nota)" rules={[{ required: true }]}><Input placeholder="ex.: 25-001 BRANCO" /></Form.Item>
                <Space>
                    <Form.Item name="quantidade" label="Quantidade" rules={[{ required: true }]}><InputNumber min={0} decimalSeparator="," /></Form.Item>
                    <Form.Item name="custo" label="Custo unitário líquido (R$)" rules={[{ required: true }]}><InputNumber min={0} decimalSeparator="," /></Form.Item>
                </Space>
            </Form>
        </Modal>
    )
}

// ── Alocar pedido (provisão) e a lista de compra ───────────────────────────────────────

export type Necessidade = { codigo: string; referencia: string | null; descricao: string | null; unidade: string; quantidade: number }
export type LinhaDaAlocacao = Necessidade & { emEstoque: number; alocadoAntes: number; alocado: number; falta: number }

/**
 * ALOCAR PEDIDO (dono do produto, 03/12/2026) — pura; testada. A alocação é uma PROVISÃO: não tira do estoque, reserva.
 * Para cada pedido, na ordem em que foi alocado: disponível = saldo em estoque − o que os pedidos ALOCADOS ANTES dele reservaram (e ainda
 * não foram baixados — o baixado já saiu do saldo); alocado = mín(necessidade, disponível); falta = necessidade − alocado → lista de compra.
 * O pedido ainda não alocado vê a projeção depois de TODOS os alocados.
 */
export function alocarPedidos(
    pedidos: Array<{ id: string; alocadoEm: string | null; baixadoEm: string | null; necessidade: Necessidade[] }>,
    saldo: Map<string, number>,
): Map<string, LinhaDaAlocacao[]> {
    const fila = pedidos.filter((p) => p.baixadoEm === null)
        .sort((a, b) => (a.alocadoEm === null ? 1 : b.alocadoEm === null ? -1 : a.alocadoEm.localeCompare(b.alocadoEm)))
    const reservado = new Map<string, number>()
    const fora = new Map<string, LinhaDaAlocacao[]>()
    for (const p of fila) {
        const linhas = p.necessidade.map((n) => {
            const emEstoque = saldo.get(n.codigo) ?? 0
            const alocadoAntes = reservado.get(n.codigo) ?? 0
            const alocado = r2(Math.max(0, Math.min(n.quantidade, emEstoque - alocadoAntes)))
            return { ...n, emEstoque, alocadoAntes, alocado, falta: r2(n.quantidade - alocado) }
        })
        if (p.alocadoEm !== null) for (const l of linhas) reservado.set(l.codigo, (reservado.get(l.codigo) ?? 0) + l.alocado)
        fora.set(p.id, linhas)
    }
    return fora
}

type RelatorioLido = { categorias: Array<{ materiais: Array<{ referencia: string | null; codigo: string; descricao: string | null; unidade: string; quantidade: number }> }> }

/** A necessidade de material de cada orçamento: o relatório de materiais REAL do cálculo (só leitura), somado por código do fornecedor. */
function useNecessidades(orcamentoIds: string[]) {
    const [por, setPor] = useState<Record<string, Necessidade[] | 'erro'>>({})
    const chave = orcamentoIds.join(',')
    useEffect(() => {
        let vivo = true
        for (const id of orcamentoIds) {
            if (por[id] !== undefined) continue
            fetch(`/api/atendimentos-ia/orcamentos/${id}/relatorio-de-materiais`).then(async (r) => {
                if (!r.ok) throw new Error(String(r.status))
                const c = (await r.json()) as { relatorio: RelatorioLido }
                const soma = new Map<string, Necessidade>()
                for (const cat of c.relatorio.categorias) for (const m of cat.materiais) {
                    const x = soma.get(m.codigo) ?? { codigo: m.codigo, referencia: m.referencia, descricao: m.descricao, unidade: m.unidade, quantidade: 0 }
                    x.quantidade = r2(x.quantidade + m.quantidade)
                    soma.set(m.codigo, x)
                }
                if (vivo) setPor((a) => ({ ...a, [id]: [...soma.values()] }))
            }).catch(() => { if (vivo) setPor((a) => ({ ...a, [id]: 'erro' })) })
        }
        return () => { vivo = false }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- relê só quando a lista de orçamentos muda
    }, [chave])
    return por
}

/** Necessidade do pedido (todos os orçamentos dele), somada por código. */
function necessidadeDoPedido(p: PedidoEfetivado, por: Record<string, Necessidade[] | 'erro'>): Necessidade[] | null {
    const soma = new Map<string, Necessidade>()
    for (const id of p.orcamentoIds) {
        const n = por[id]
        if (n === undefined || n === 'erro') return null
        for (const m of n) {
            const x = soma.get(m.codigo) ?? { ...m, quantidade: 0 }
            x.quantidade = r2(x.quantidade + m.quantidade)
            soma.set(m.codigo, x)
        }
    }
    return [...soma.values()]
}

/** O saldo por código do fornecedor, pelos movimentos da demonstração. */
function saldoPorCodigo(movs: Movimento[]): Map<string, number> {
    const s = new Map<string, number>()
    for (const m of movs) s.set(m.codigoFornecedor, r2((s.get(m.codigoFornecedor) ?? 0) + m.quantidade))
    return s
}

/** A lista de compra (dono do produto, 03/12/2026) — pura; testada. */
export type LinhaDaCompra = { codigo: string; referencia: string | null; descricao: string | null; unidade: string; falta: number; emTransito: number; aComprar: number }

/**
 * O que comprar, por código: a FALTA dos pedidos alocados (o que o estoque não cobre, já contando os alocados antes) menos o que JÁ FOI
 * COMPRADO e ainda não chegou ("em trânsito" = comprado − o que entrou por nota desde então). Quando a nota chega, o saldo do estoque sobe,
 * a alocação (na ordem do pedido mais antigo) cobre a falta, e o em trânsito baixa junto — o "a comprar" nunca conta duas vezes.
 */
export function listaDeCompra(faltas: Array<Omit<LinhaDaCompra, 'emTransito' | 'aComprar'>>, compras: Compra[], movimentos: Movimento[]): LinhaDaCompra[] {
    const soma = new Map<string, Omit<LinhaDaCompra, 'emTransito' | 'aComprar'>>()
    for (const f of faltas) {
        const x = soma.get(f.codigo) ?? { ...f, falta: 0 }
        x.falta = r2(x.falta + f.falta)
        soma.set(f.codigo, x)
    }
    const codigos = new Set([...soma.keys(), ...compras.map((c) => c.codigo)])
    const fora: LinhaDaCompra[] = []
    for (const codigo of codigos) {
        const comprado = compras.filter((c) => c.codigo === codigo)
        const primeira = comprado.map((c) => c.em).sort()[0]
        const chegou = primeira === undefined ? 0 : movimentos.filter((m) => m.tipo === 'ENTRADA' && m.codigoFornecedor === codigo && m.em >= primeira).reduce((a, m) => a + m.quantidade, 0)
        const emTransito = r2(Math.max(0, comprado.reduce((a, c) => a + c.quantidade, 0) - chegou))
        const base = soma.get(codigo)
        const falta = base?.falta ?? 0
        if (falta <= 0 && emTransito <= 0) continue
        fora.push({ codigo, referencia: base?.referencia ?? null, descricao: base?.descricao ?? null, unidade: base?.unidade ?? '', falta, emTransito, aComprar: r2(Math.max(0, falta - emTransito)) })
    }
    return fora
}

// ── 5. Compras: o relatório de material das vendas efetivadas ──────────────────────────

export function ComprasDemonstracao() {
    const { orcs } = useOrcamentosIA()
    const { pedidos, movimentos, compras } = useDemonstracao()
    const vendas = pedidos.filter((p) => p.enviadoParaVendasEm !== null)
    const necessidades = useNecessidades([...new Set(vendas.flatMap((p) => p.orcamentoIds))])
    const alocacao = useMemo(() => alocarPedidos(
        vendas.map((p) => ({ id: p.id, alocadoEm: p.alocadoEm, baixadoEm: p.baixadoEm, necessidade: necessidadeDoPedido(p, necessidades) ?? [] })),
        saldoPorCodigo(movimentos),
    ), [vendas, necessidades, movimentos])
    const alocar = (id: string) => gravar({ ...estado, pedidos: estado.pedidos.map((p) => (p.id === id ? { ...p, alocadoEm: new Date().toISOString() } : p)) })
    const lista = useMemo(() => listaDeCompra(
        vendas.filter((p) => p.alocadoEm !== null && p.baixadoEm === null).flatMap((p) => (alocacao.get(p.id) ?? []).map((l) => ({ codigo: l.codigo, referencia: l.referencia, descricao: l.descricao, unidade: l.unidade, falta: l.falta }))),
        compras, movimentos,
    ), [vendas, alocacao, compras, movimentos])
    const marcarComprado = (linhas: LinhaDaCompra[]) => {
        const em = new Date().toISOString()
        gravar({ ...estado, compras: [...estado.compras, ...linhas.filter((l) => l.aComprar > 0).map((l) => ({ id: novoId(), codigo: l.codigo, quantidade: l.aComprar, em }))] })
    }
    // O estoque de ALOCADOS (estoque 2): o que está reservado para pedidos, por código; o livre é o saldo menos ele.
    const reservado = useMemo(() => {
        const s = new Map<string, number>()
        for (const p of vendas) if (p.alocadoEm !== null && p.baixadoEm === null) for (const l of alocacao.get(p.id) ?? []) s.set(l.codigo, r2((s.get(l.codigo) ?? 0) + l.alocado))
        return s
    }, [vendas, alocacao])
    const q = (v: number, u: string) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${u}`
    return (
        <div>
            <FaixaDeDemonstracao />
            <Typography.Paragraph type="secondary">A venda efetivada fica habilitada para a compra. <strong>Alocar pedido</strong> é uma provisão: reserva o que há em estoque para o pedido, depois dos alocados antes dele, e mostra o que falta. O que falta vira a lista de compra; o material chega pela entrada de nota; a baixa, depois, é que tira de fato do estoque.</Typography.Paragraph>
            {lista.length > 0 ? (
                <Card size="small" style={{ marginBottom: 12 }} title="Lista de compra (pedidos alocados)"
                    extra={<Button type="primary" disabled={!lista.some((l) => l.aComprar > 0)} onClick={() => marcarComprado(lista)}>Marcar tudo como comprado</Button>}>
                    <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>A comprar = o que falta nos pedidos alocados − o que já foi comprado e ainda não chegou. Quando a nota chega (Estoque › Movimentações), o material abastece primeiro o pedido alocado mais antigo.</Typography.Paragraph>
                    <Table<LinhaDaCompra> rowKey="codigo" size="small" pagination={false} tableLayout="fixed" dataSource={lista} columns={[
                        { title: 'Cód. sistema', dataIndex: 'referencia', key: 'r', width: 110, render: (v) => <strong>{v ?? NADA}</strong> },
                        { title: 'Descrição', dataIndex: 'descricao', key: 'd', render: (v) => v ?? NADA },
                        { title: 'Cód. fornecedor', dataIndex: 'codigo', key: 'c', width: 130 },
                        { title: 'Falta', key: 'f', width: 100, align: 'right', render: (_, l) => q(l.falta, l.unidade) },
                        { title: 'Comprado (a chegar)', key: 't', width: 140, align: 'right', render: (_, l) => (l.emTransito > 0 ? q(l.emTransito, l.unidade) : NADA) },
                        { title: 'A comprar', key: 'a', width: 110, align: 'right', render: (_, l) => (l.aComprar > 0 ? <Typography.Text type="danger" strong>{q(l.aComprar, l.unidade)}</Typography.Text> : NADA) },
                        { title: '', key: 'b', width: 140, render: (_, l) => (l.aComprar > 0 ? <Button size="small" onClick={() => marcarComprado([l])}>Marcar comprado</Button> : <Tag color="blue">comprado</Tag>) },
                    ]} />
                </Card>
            ) : null}
            {reservado.size > 0 ? (
                <Card size="small" style={{ marginBottom: 12 }} title="Estoque de alocados (reservado para pedidos)">
                    <Space wrap>{[...reservado.entries()].filter(([, v]) => v > 0).map(([c, v]) => <Tag key={c}>{c}: {v.toLocaleString('pt-BR')}</Tag>)}</Space>
                </Card>
            ) : null}
            {vendas.length === 0 ? <Empty description={<span>Nenhuma venda efetivada: efetive em <Link href={ROUTES.BUDGETS}>Orçamentos</Link> e envie para <Link href={ROUTES.SALES}>Vendas</Link>.</span>} /> : vendas.map((p) => {
                const deste = (orcs ?? []).filter((o) => p.orcamentoIds.includes(o.id))
                const linhas = alocacao.get(p.id)
                const nec = necessidadeDoPedido(p, necessidades)
                const falta = (linhas ?? []).filter((l) => l.falta > 0).length
                return (
                    <Card key={p.id} size="small" style={{ marginBottom: 12 }}
                        title={<span>{p.rotulo} · {p.cliente} {p.medicaoFinal ? <Tag color="blue">medidas de fabricação</Tag> : <Tag>medidas do orçamento</Tag>} {p.baixadoEm ? <Tag color="green">baixado</Tag> : p.alocadoEm ? <Tag color="purple">alocado</Tag> : <Tag color="gold">não alocado</Tag>}</span>}
                        extra={p.baixadoEm ? null : <Button type="primary" disabled={p.alocadoEm !== null || nec === null} onClick={() => alocar(p.id)}>{p.alocadoEm ? 'Alocado' : 'Alocar pedido'}</Button>}>
                        <Typography.Text type="secondary">Esquadrias: {deste.flatMap((o) => o.esquadrias).map((e) => { const m = p.medicaoFinal?.medidas.find((x) => x.esquadriaId === e.id); return `${e.tipologia ?? NADA} ${m?.larguraMm ?? e.larguraMm ?? NADA}×${m?.alturaMm ?? e.alturaMm ?? NADA}` }).join(' · ')}</Typography.Text>
                        {p.baixadoEm ? null : nec === null ? <Alert style={{ marginTop: 8 }} type="info" showIcon message="Lendo a relação de materiais do cálculo… (o orçamento sem cálculo não tem relação)" /> : (
                            <>
                                {p.alocadoEm === null ? <Alert style={{ marginTop: 8 }} type="info" showIcon message="Projeção: o que este pedido teria depois dos pedidos já alocados. Clique em Alocar pedido para reservar." /> : falta > 0 ? <Alert style={{ marginTop: 8 }} type="warning" showIcon message={`${falta} material(is) faltando: entram na lista de compra.`} /> : <Alert style={{ marginTop: 8 }} type="success" showIcon message="Tudo reservado: o pedido pode ser baixado em Componentes." />}
                                <Table<LinhaDaAlocacao> style={{ marginTop: 8 }} rowKey="codigo" size="small" tableLayout="fixed" pagination={{ pageSize: 10 }} dataSource={linhas ?? []} columns={[
                                    { title: 'Cód. sistema', dataIndex: 'referencia', key: 'r', width: 110, render: (v) => <strong>{v ?? NADA}</strong> },
                                    { title: 'Descrição', dataIndex: 'descricao', key: 'd', render: (v) => v ?? NADA },
                                    { title: 'Cód. fornecedor', dataIndex: 'codigo', key: 'c', width: 130 },
                                    { title: 'Necessidade', key: 'n', width: 110, align: 'right', render: (_, l) => q(l.quantidade, l.unidade) },
                                    { title: 'Em estoque', key: 'e', width: 100, align: 'right', render: (_, l) => q(l.emEstoque, l.unidade) },
                                    { title: 'Alocado antes', key: 'aa', width: 110, align: 'right', render: (_, l) => q(l.alocadoAntes, l.unidade) },
                                    { title: 'Alocado', key: 'a', width: 95, align: 'right', render: (_, l) => q(l.alocado, l.unidade) },
                                    { title: 'Falta', key: 'f', width: 95, align: 'right', render: (_, l) => (l.falta > 0 ? <Typography.Text type="danger" strong>{q(l.falta, l.unidade)}</Typography.Text> : NADA) },
                                ]} />
                            </>
                        )}
                        <Space style={{ marginTop: 8 }} wrap>
                            {deste.map((o) => <Link key={o.id} href={`${ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}/${o.id}`}><Button size="small">Abrir o {o.numero}</Button></Link>)}
                        </Space>
                    </Card>
                )
            })}
        </div>
    )
}

// ── 6. Agentes I.A. › Setores dos agentes ───────────────────────────────────────────────

export const SETORES_DOS_AGENTES = [
    {
        setor: 'Comercial — Levantamento e Precificação',
        faz: ['Recebe o pedido do vendedor e monta o levantamento', 'Precifica e envia o orçamento para Orçamentos', 'Acréscimo depois da venda efetivada: precifica com o congelado da efetivação'],
        gatilhos: ['levantamento', 'orçamento', 'acréscimo'],
        quem: 'Vendedores com permissão em Comercial',
    },
    {
        setor: 'Suprimentos e Produção',
        faz: ['Recebe a medição final e altera as medidas de fabricação (o valor de venda não muda)', 'Pergunta se o material fora da proposta é acréscimo', 'Diz o que precisa comprar e o que já tem em estoque'],
        gatilhos: ['medição final', 'medição de produção', 'medição de fabricação'],
        quem: 'Produção e compras com permissão em Estoque e Compras',
    },
    {
        setor: 'Financeiro (a desenhar)',
        faz: ['Consulta fluxo de caixa, impostos e comissões para quem tem permissão'],
        gatilhos: ['fluxo de caixa', 'impostos', 'comissão'],
        quem: 'Quem tiver permissão em Financeiro',
    },
] as const

export function SetoresDosAgentesDemonstracao() {
    return (
        <div>
            <FaixaDeDemonstracao />
            <Typography.Paragraph type="secondary">Cada agente comanda um setor: o que ele faz, as expressões que o acionam no WhatsApp e quem pode falar com ele. A base de conhecimento e as permissões de cada setor entram aqui.</Typography.Paragraph>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 22rem), 1fr))' }}>
                {SETORES_DOS_AGENTES.map((s) => (
                    <Card key={s.setor} size="small" title={s.setor}>
                        <Typography.Text strong>O que faz</Typography.Text>
                        <ul style={{ paddingLeft: 18, marginTop: 4 }}>{s.faz.map((f) => <li key={f}>{f}</li>)}</ul>
                        <Typography.Text strong>Aciona com</Typography.Text>
                        <div style={{ margin: '4px 0 8px' }}>{s.gatilhos.map((g) => <Tag key={g}>{g}</Tag>)}</div>
                        <Typography.Text strong>Quem fala com ele</Typography.Text>
                        <div><Typography.Text type="secondary">{s.quem}</Typography.Text></div>
                    </Card>
                ))}
            </div>
        </div>
    )
}
