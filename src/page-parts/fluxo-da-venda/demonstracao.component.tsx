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
import { Alert, Button, Card, Checkbox, DatePicker, Descriptions, Drawer, Empty, Form, Input, InputNumber, Modal, Space, Steps, Table, Tabs, Tag, Tooltip, Typography } from 'antd'
import { Select } from '@/components/ui/app-select.component'
import type { ColumnsType } from 'antd/es/table'
import { ExperimentOutlined } from '@ant-design/icons'
import Link from 'next/link'
import { larguraDoPainel } from '@/utils/largura-do-painel'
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

/** Uma COMPRA (dono do produto, 03/12/2026): pode juntar vários pedidos numa compra maior, ou ser avulsa (sem pedido nenhum: vai para o estoque). */
export type ItemDaCompra = { codigo: string; referencia: string | null; descricao: string | null; unidade: string; quantidade: number }
export type Compra = { id: string; em: string; itens: ItemDaCompra[]; pedidoIds: string[] }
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
        if (s) {
            const lido = JSON.parse(s) as Partial<Estado>
            // compras de uma versão anterior da demonstração (sem itens) ficam de fora
            estado = { pedidos: lido.pedidos ?? [], movimentos: lido.movimentos ?? [], compras: (lido.compras ?? []).filter((c) => Array.isArray((c as Compra).itens)) }
        }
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
        <Drawer open width={larguraDoPainel()} title={`Medição final — ${pedido.rotulo} · ${pedido.cliente}`} onClose={onClose}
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

// ── 3. Estoque › Componentes (no início): pedidos prontos para concluir a produção ─────

export function BlocoVendasSemBaixa() {
    const fluxo = useFluxoDosPedidos()
    const [concluindo, setConcluindo] = useState<PedidoEfetivado | null>(null)
    const abertos = fluxo.pedidos.filter((p) => p.baixadoEm === null)
    return (
        <Card size="small" style={{ margin: '0 16px 12px' }} title={<span><ExperimentOutlined /> Pedidos aguardando a conclusão da produção</span>}
            extra={<Link href={ROUTES.COMPRAS}><Button size="small">Abrir Pedidos</Button></Link>}>
            <FaixaDeDemonstracao />
            {abertos.length === 0 ? <Typography.Text type="secondary">Nenhum pedido em aberto.</Typography.Text> : (
                <Space wrap>
                    {abertos.map((p) => {
                        const etapa = fluxo.etapa(p)
                        return <Button key={p.id} disabled={etapa !== 'RECEBIDO'} onClick={() => setConcluindo(p)}>{p.cliente} · {p.rotulo} <Tag color={COR_DA_ETAPA[etapa]} style={{ marginLeft: 6 }}>{ROTULO_DA_ETAPA[etapa]}</Tag></Button>
                    })}
                </Space>
            )}
            <ModalDeConclusao pedido={concluindo} necessidade={concluindo ? fluxo.necessidade(concluindo) : null} onClose={() => setConcluindo(null)} />
        </Card>
    )
}

function ModalDeConclusao({ pedido, necessidade, onClose }: { pedido: PedidoEfetivado | null; necessidade: Necessidade[] | null; onClose: () => void }) {
    const concluir = () => {
        if (!pedido || necessidade === null) return
        const agora = new Date().toISOString()
        // A CONCLUSÃO DA PRODUÇÃO tira de fato do estoque: um movimento por componente da relação do pedido.
        const movs: Movimento[] = necessidade.map((n) => ({
            id: novoId(), chave: `${n.referencia ?? n.codigo}|`, codigoSistema: n.referencia ?? n.codigo, cor: null as string | null, descricao: n.descricao ?? '',
            codigoFornecedor: n.codigo, tipo: 'BAIXA' as const, documento: `Produção do pedido ${pedido.rotulo}`, em: agora, quantidade: -n.quantidade, custoUnitario: null as number | null,
        }))
        gravar({ ...estado, pedidos: estado.pedidos.map((p) => (p.id === pedido.id ? { ...p, baixadoEm: agora } : p)), movimentos: [...estado.movimentos, ...movs] })
        onClose()
    }
    return (
        <Modal open={pedido !== null} title={pedido ? `Concluir a produção — ${pedido.rotulo} · ${pedido.cliente}` : ''} okText="Concluir e baixar (demonstração)"
            okButtonProps={{ disabled: necessidade === null }} onOk={concluir} onCancel={onClose}>
            <Typography.Paragraph>Abate do estoque a relação de componentes do pedido ({necessidade?.length ?? '…'} componentes), uma vez. É aqui que sai de fato: capturar era só a reserva.</Typography.Paragraph>
            <Alert type="info" showIcon message="Só quem tem a permissão 'Concluir produção' vê este botão." />
        </Modal>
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
            <Drawer open={ficha !== null} width={larguraDoPainel()} onClose={() => setFicha(null)} title={ficha ? `Ficha de estoque — ${ficha.codigoSistema}${ficha.cor ? ` · ${ficha.cor}` : ''}` : ''}>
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

export type Necessidade = { codigo: string; referencia: string | null; descricao: string | null; unidade: string; quantidade: number; categoria?: string | null }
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

type RelatorioLido = { categorias: Array<{ rotulo?: string; materiais: Array<{ referencia: string | null; codigo: string; descricao: string | null; unidade: string; quantidade: number }> }> }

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
                    const x = soma.get(m.codigo) ?? { codigo: m.codigo, referencia: m.referencia, descricao: m.descricao, unidade: m.unidade, quantidade: 0, categoria: cat.rotulo ?? null }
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

/**
 * O RECEBIMENTO das compras (dono do produto, 03/12/2026) — pura; testada. A nota que entra abate as compras em aberto do mesmo código,
 * da MAIS ANTIGA para a mais recente, e só as compras feitas até a data da nota. Devolve, por compra e por código, quanto já chegou.
 */
export function recebimentoDasCompras(compras: Compra[], movimentos: Movimento[]): Map<string, Map<string, number>> {
    const fora = new Map<string, Map<string, number>>(compras.map((c) => [c.id, new Map<string, number>()]))
    const ordem = [...compras].sort((a, b) => a.em.localeCompare(b.em))
    const entradas = movimentos.filter((m) => m.tipo === 'ENTRADA').sort((a, b) => a.em.localeCompare(b.em))
    for (const e of entradas) {
        let resta = e.quantidade
        for (const c of ordem) {
            if (resta <= 0) break
            if (c.em > e.em) continue
            const item = c.itens.find((i) => i.codigo === e.codigoFornecedor)
            if (!item) continue
            const ja = fora.get(c.id)?.get(item.codigo) ?? 0
            const leva = Math.min(resta, item.quantidade - ja)
            if (leva <= 0) continue
            fora.get(c.id)?.set(item.codigo, r2(ja + leva))
            resta = r2(resta - leva)
        }
    }
    return fora
}

/** A lista de compra (dono do produto, 03/12/2026) — pura; testada. */
export type LinhaDaCompra = { codigo: string; referencia: string | null; descricao: string | null; unidade: string; falta: number; emTransito: number; aComprar: number }

/**
 * O que comprar, por código: a FALTA dos pedidos capturados (o que o estoque não cobre, já contando os capturados antes) menos o que está
 * COMPRADO E EM ABERTO (comprado − recebido, pelas compras). Quando a nota chega, o saldo do estoque sobe, a captura (na ordem do pedido mais
 * antigo) cobre a falta, e o em aberto da compra baixa junto — o "a comprar" nunca conta duas vezes.
 */
export function listaDeCompra(faltas: Array<Omit<LinhaDaCompra, 'emTransito' | 'aComprar'>>, compras: Compra[], movimentos: Movimento[]): LinhaDaCompra[] {
    const soma = new Map<string, Omit<LinhaDaCompra, 'emTransito' | 'aComprar'>>()
    for (const f of faltas) {
        const x = soma.get(f.codigo) ?? { ...f, falta: 0 }
        x.falta = r2(x.falta + f.falta)
        soma.set(f.codigo, x)
    }
    const recebido = recebimentoDasCompras(compras, movimentos)
    const emAberto = new Map<string, number>()
    for (const c of compras) for (const i of c.itens) emAberto.set(i.codigo, r2((emAberto.get(i.codigo) ?? 0) + Math.max(0, i.quantidade - (recebido.get(c.id)?.get(i.codigo) ?? 0))))
    const fora: LinhaDaCompra[] = []
    for (const [codigo, base] of soma) {
        if (base.falta <= 0) continue
        const emTransito = emAberto.get(codigo) ?? 0
        fora.push({ ...base, emTransito, aComprar: r2(Math.max(0, base.falta - emTransito)) })
    }
    return fora
}

/** As etapas do pedido (dono do produto, 03/12/2026). */
export type EtapaDoPedido = 'A_CAPTURAR' | 'CAPTURADO' | 'COMPRADO' | 'RECEBIDO' | 'CONCLUIDO'
export const ROTULO_DA_ETAPA: Record<EtapaDoPedido, string> = {
    A_CAPTURAR: 'a capturar', CAPTURADO: 'capturado · saldo a comprar', COMPRADO: 'comprado · aguardando', RECEBIDO: 'recebido · pronto para produzir', CONCLUIDO: 'produção concluída',
}
const COR_DA_ETAPA: Record<EtapaDoPedido, string> = { A_CAPTURAR: 'gold', CAPTURADO: 'orange', COMPRADO: 'blue', RECEBIDO: 'green', CONCLUIDO: 'default' }

/** A etapa do pedido — pura; testada. */
export function etapaDoPedido(p: Pick<PedidoEfetivado, 'alocadoEm' | 'baixadoEm'>, linhas: LinhaDaAlocacao[], aComprar: number): EtapaDoPedido {
    if (p.baixadoEm !== null) return 'CONCLUIDO'
    if (p.alocadoEm === null) return 'A_CAPTURAR'
    if (linhas.every((l) => l.falta <= 0)) return 'RECEBIDO'
    return aComprar > 0 ? 'CAPTURADO' : 'COMPRADO'
}

/** O estado derivado dos pedidos, usado em Pedidos, Compras e Componentes. */
function useFluxoDosPedidos() {
    const { pedidos: todos, movimentos, compras } = useDemonstracao()
    const pedidos = todos.filter((p) => p.enviadoParaVendasEm !== null)
    const necessidades = useNecessidades([...new Set(pedidos.flatMap((p) => p.orcamentoIds))])
    const necessidade = (p: PedidoEfetivado) => necessidadeDoPedido(p, necessidades)
    const alocacao = useMemo(() => alocarPedidos(
        pedidos.map((p) => ({ id: p.id, alocadoEm: p.alocadoEm, baixadoEm: p.baixadoEm, necessidade: necessidadeDoPedido(p, necessidades) ?? [] })),
        saldoPorCodigo(movimentos),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `pedidos` deriva de `todos`
    ), [todos, necessidades, movimentos])
    const lista = useMemo(() => listaDeCompra(
        pedidos.filter((p) => p.alocadoEm !== null && p.baixadoEm === null).flatMap((p) => (alocacao.get(p.id) ?? []).map((l) => ({ codigo: l.codigo, referencia: l.referencia, descricao: l.descricao, unidade: l.unidade, falta: l.falta }))),
        compras, movimentos,
        // eslint-disable-next-line react-hooks/exhaustive-deps -- idem
    ), [todos, alocacao, compras, movimentos])
    const aComprarPorCodigo = new Map(lista.map((l) => [l.codigo, l.aComprar]))
    const etapa = (p: PedidoEfetivado) => {
        const linhas = alocacao.get(p.id) ?? []
        const aComprar = linhas.filter((l) => l.falta > 0).reduce((a, l) => a + (aComprarPorCodigo.get(l.codigo) ?? 0), 0)
        return etapaDoPedido(p, linhas, aComprar)
    }
    return { pedidos, movimentos, compras, necessidade, alocacao, lista, etapa }
}

/** O saldo a comprar com filtros (dono do produto, 03/12/2026): categoria, fornecedor e período da captura. Pura; testada. */
export type LinhaDoSaldo = LinhaDaCompra & { categoria: string | null; fornecedor: string | null; desde: string | null; pedidos: string[] }
export type FiltroDoSaldo = { categoria?: string; fornecedor?: string; de?: string; ate?: string }

export function saldoAComprar(
    pedidos: Array<Pick<PedidoEfetivado, 'id' | 'alocadoEm' | 'baixadoEm'>>,
    alocacao: Map<string, LinhaDaAlocacao[]>,
    compras: Compra[],
    movimentos: Movimento[],
    fornecedorDe: (codigo: string) => string | null,
    filtro: FiltroDoSaldo,
): LinhaDoSaldo[] {
    const dia = (iso: string) => iso.slice(0, 10)
    const noPeriodo = (p: Pick<PedidoEfetivado, 'alocadoEm'>) => p.alocadoEm !== null
        && (filtro.de === undefined || dia(p.alocadoEm) >= filtro.de) && (filtro.ate === undefined || dia(p.alocadoEm) <= filtro.ate)
    const capturados = pedidos.filter((p) => p.alocadoEm !== null && p.baixadoEm === null && noPeriodo(p))
    const info = new Map<string, { categoria: string | null; desde: string | null; pedidos: string[] }>()
    const faltas: Array<Omit<LinhaDaCompra, 'emTransito' | 'aComprar'>> = []
    for (const p of capturados) for (const l of alocacao.get(p.id) ?? []) {
        if (l.falta <= 0) continue
        faltas.push({ codigo: l.codigo, referencia: l.referencia, descricao: l.descricao, unidade: l.unidade, falta: l.falta })
        const x = info.get(l.codigo) ?? { categoria: l.categoria ?? null, desde: null, pedidos: [] }
        if (x.desde === null || (p.alocadoEm as string) < x.desde) x.desde = p.alocadoEm
        if (!x.pedidos.includes(p.id)) x.pedidos.push(p.id)
        info.set(l.codigo, x)
    }
    return listaDeCompra(faltas, compras, movimentos)
        .map((l) => ({ ...l, categoria: info.get(l.codigo)?.categoria ?? null, fornecedor: fornecedorDe(l.codigo), desde: info.get(l.codigo)?.desde ?? null, pedidos: info.get(l.codigo)?.pedidos ?? [] }))
        .filter((l) => (filtro.categoria === undefined || l.categoria === filtro.categoria) && (filtro.fornecedor === undefined || l.fornecedor === filtro.fornecedor))
        .sort((a, b) => (a.desde ?? '').localeCompare(b.desde ?? ''))
}

function useFornecedorPorCodigo() {
    const [mapa, setMapa] = useState<Map<string, string>>(new Map())
    useEffect(() => {
        let vivo = true
        fetch('/api/estoque/materiais').then((r) => (r.ok ? r.json() : { materiais: [] as Array<{ codigoFornecedor: string; fornecedor: string }> })).then((d: { materiais?: Array<{ codigoFornecedor: string; fornecedor: string }> }) => {
            const m = new Map<string, string>()
            for (const x of d.materiais ?? []) if (!m.has(x.codigoFornecedor)) m.set(x.codigoFornecedor, x.fornecedor)
            if (vivo) setMapa(m)
        }).catch((): void => undefined)
        return () => { vivo = false }
    }, [])
    return mapa
}

// ── 5. Compras › Pedidos: capturado → comprado → recebido → concluído ──────────────────

const qtd = (v: number, u: string) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${u}`.trim()

export function PedidosDemonstracao() {
    const { orcs } = useOrcamentosIA()
    const fluxo = useFluxoDosPedidos()
    const [concluindo, setConcluindo] = useState<PedidoEfetivado | null>(null)
    const [filtro, setFiltro] = useState<FiltroDoSaldo>({})
    const fornecedorPorCodigo = useFornecedorPorCodigo()
    const capturar = (id: string) => gravar({ ...estado, pedidos: estado.pedidos.map((p) => (p.id === id ? { ...p, alocadoEm: new Date().toISOString() } : p)) })
    const todasAsLinhas = useMemo(() => saldoAComprar(fluxo.pedidos, fluxo.alocacao, fluxo.compras, fluxo.movimentos, (c) => fornecedorPorCodigo.get(c) ?? null, {}),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcula quando o estado da demonstração muda
        [fluxo.alocacao, fluxo.compras, fluxo.movimentos, fornecedorPorCodigo])
    const saldo = useMemo(() => saldoAComprar(fluxo.pedidos, fluxo.alocacao, fluxo.compras, fluxo.movimentos, (c) => fornecedorPorCodigo.get(c) ?? null, filtro),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- idem
        [fluxo.alocacao, fluxo.compras, fluxo.movimentos, fornecedorPorCodigo, filtro])
    const opcoes = (k: 'categoria' | 'fornecedor') => [...new Set(todasAsLinhas.map((l) => l[k]).filter((v): v is string => v !== null))].sort().map((v) => ({ value: v, label: v }))
    const rotuloDoPedido = (id: string) => { const p = fluxo.pedidos.find((x) => x.id === id); return p ? `${p.rotulo} · ${p.cliente}` : id }
    // Gera a compra do que está FILTRADO: comprar por fornecedor, por categoria ou por período.
    const gerarCompra = () => {
        const linhas = saldo.filter((l) => l.aComprar > 0)
        if (linhas.length === 0) return
        const itens = linhas.map((l) => ({ codigo: l.codigo, referencia: l.referencia, descricao: l.descricao, unidade: l.unidade, quantidade: l.aComprar }))
        const pedidoIds = [...new Set(linhas.flatMap((l) => l.pedidos))]
        gravar({ ...estado, compras: [...estado.compras, { id: novoId(), em: new Date().toISOString(), itens, pedidoIds }] })
    }
    return (
        <div>
            <FaixaDeDemonstracao />
            <Typography.Paragraph type="secondary">A venda efetivada vira pedido. <strong>1. Capturar do estoque</strong>: reserva o que há (depois dos pedidos capturados antes) e gera o saldo a comprar. <strong>2. Comprado</strong>: a compra pode juntar vários pedidos (em Compras). <strong>3. Recebido</strong>: a nota que chega entra no estoque e é capturada automaticamente pelo pedido mais antigo. <strong>4. Conclusão da produção</strong>: abate a relação de componentes do estoque.</Typography.Paragraph>
            {todasAsLinhas.length > 0 ? (
                <Card size="small" style={{ marginBottom: 12 }} title="Saldo a comprar (pedidos capturados)"
                    extra={<Space><Link href={ROUTES.COMPRAS_REGISTRO}><Button>Ver compras</Button></Link><Button type="primary" disabled={!saldo.some((l) => l.aComprar > 0)} onClick={gerarCompra}>Gerar compra do que está filtrado</Button></Space>}>
                    <Space wrap style={{ marginBottom: 12 }}>
                        <Select allowClear placeholder="Categoria" style={{ minWidth: 180 }} value={filtro.categoria} options={opcoes('categoria')} onChange={(v: string | undefined) => setFiltro({ ...filtro, categoria: v })} />
                        <Select allowClear showSearch placeholder="Fornecedor" style={{ minWidth: 240 }} value={filtro.fornecedor} options={opcoes('fornecedor')} onChange={(v: string | undefined) => setFiltro({ ...filtro, fornecedor: v })} />
                        <DatePicker.RangePicker format="DD/MM/YYYY" placeholder={['Capturado de', 'até']}
                            onChange={(d) => setFiltro({ ...filtro, de: d?.[0]?.format('YYYY-MM-DD') ?? undefined, ate: d?.[1]?.format('YYYY-MM-DD') ?? undefined })} />
                        <Typography.Text type="secondary">{saldo.length} de {todasAsLinhas.length} componentes</Typography.Text>
                    </Space>
                    <Table<LinhaDoSaldo> rowKey="codigo" size="small" pagination={{ pageSize: 25 }} tableLayout="fixed" dataSource={saldo} columns={[
                        { title: 'Cód. sistema', dataIndex: 'referencia', key: 'r', width: 110, render: (v) => <strong>{v ?? NADA}</strong> },
                        { title: 'Descrição', dataIndex: 'descricao', key: 'd', render: (v) => v ?? NADA },
                        { title: 'Cód. fornecedor', dataIndex: 'codigo', key: 'c', width: 120 },
                        { title: 'Fornecedor', dataIndex: 'fornecedor', key: 'fo', width: 140, render: (v) => v ?? NADA },
                        { title: 'Categoria', dataIndex: 'categoria', key: 'ca', width: 110, render: (v) => v ?? NADA },
                        { title: 'Desde', dataIndex: 'desde', key: 'de', width: 95, render: (v: string | null, l) => (v ? <Tooltip title={l.pedidos.map(rotuloDoPedido).join(' · ')}>{dataBR(v)}</Tooltip> : NADA) },
                        { title: 'Falta', key: 'f', width: 100, align: 'right', render: (_, l) => qtd(l.falta, l.unidade) },
                        { title: 'Comprado em aberto', key: 't', width: 140, align: 'right', render: (_, l) => (l.emTransito > 0 ? qtd(l.emTransito, l.unidade) : NADA) },
                        { title: 'A comprar', key: 'a', width: 110, align: 'right', render: (_, l) => (l.aComprar > 0 ? <Typography.Text type="danger" strong>{qtd(l.aComprar, l.unidade)}</Typography.Text> : NADA) },
                    ]} />
                </Card>
            ) : null}
            {fluxo.pedidos.length === 0 ? <Empty description={<span>Nenhum pedido: efetive em <Link href={ROUTES.BUDGETS}>Orçamentos</Link> e envie para <Link href={ROUTES.SALES}>Vendas</Link>.</span>} /> : fluxo.pedidos.map((p) => {
                const deste = (orcs ?? []).filter((o) => p.orcamentoIds.includes(o.id))
                const linhas = fluxo.alocacao.get(p.id)
                const nec = fluxo.necessidade(p)
                const etapa = fluxo.etapa(p)
                const passo = { A_CAPTURAR: 0, CAPTURADO: 1, COMPRADO: 2, RECEBIDO: 3, CONCLUIDO: 4 }[etapa]
                return (
                    <Card key={p.id} size="small" style={{ marginBottom: 12 }}
                        title={<span>Pedido {p.rotulo} · {p.cliente} <Tag color={COR_DA_ETAPA[etapa]}>{ROTULO_DA_ETAPA[etapa]}</Tag> {p.medicaoFinal ? <Tag color="blue">medidas de fabricação</Tag> : null}</span>}
                        extra={etapa === 'A_CAPTURAR' ? <Button type="primary" disabled={nec === null} onClick={() => capturar(p.id)}>Capturar do estoque</Button>
                            : etapa === 'RECEBIDO' ? <Button type="primary" onClick={() => setConcluindo(p)}>Concluir produção</Button> : null}>
                        <Steps size="small" current={passo} style={{ marginBottom: 8 }} items={[{ title: 'Efetivado' }, { title: 'Capturado' }, { title: 'Comprado' }, { title: 'Recebido' }, { title: 'Concluído' }]} />
                        <Typography.Text type="secondary">Esquadrias: {deste.flatMap((o) => o.esquadrias).map((e) => { const m = p.medicaoFinal?.medidas.find((x) => x.esquadriaId === e.id); return `${e.tipologia ?? NADA} ${m?.larguraMm ?? e.larguraMm ?? NADA}×${m?.alturaMm ?? e.alturaMm ?? NADA}` }).join(' · ')}</Typography.Text>
                        {etapa === 'CONCLUIDO' ? null : nec === null ? <Alert style={{ marginTop: 8 }} type="info" showIcon message="Lendo a relação de componentes do cálculo… (o orçamento sem cálculo não tem relação)" /> : (
                            <Table<LinhaDaAlocacao> style={{ marginTop: 8 }} rowKey="codigo" size="small" tableLayout="fixed" pagination={{ pageSize: 10 }} dataSource={linhas ?? []} columns={[
                                { title: 'Cód. sistema', dataIndex: 'referencia', key: 'r', width: 110, render: (v) => <strong>{v ?? NADA}</strong> },
                                { title: 'Descrição', dataIndex: 'descricao', key: 'd', render: (v) => v ?? NADA },
                                { title: 'Cód. fornecedor', dataIndex: 'codigo', key: 'c', width: 130 },
                                { title: 'Necessidade', key: 'n', width: 110, align: 'right', render: (_, l) => qtd(l.quantidade, l.unidade) },
                                { title: 'Em estoque', key: 'e', width: 100, align: 'right', render: (_, l) => qtd(l.emEstoque, l.unidade) },
                                { title: 'Capturado antes', key: 'aa', width: 120, align: 'right', render: (_, l) => qtd(l.alocadoAntes, l.unidade) },
                                { title: etapa === 'A_CAPTURAR' ? 'Capturaria' : 'Capturado', key: 'a', width: 100, align: 'right', render: (_, l) => qtd(l.alocado, l.unidade) },
                                { title: 'Falta', key: 'f', width: 95, align: 'right', render: (_, l) => (l.falta > 0 ? <Typography.Text type="danger" strong>{qtd(l.falta, l.unidade)}</Typography.Text> : NADA) },
                            ]} />
                        )}
                        <Space style={{ marginTop: 8 }} wrap>
                            {deste.map((o) => <Link key={o.id} href={`${ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}/${o.id}`}><Button size="small">Abrir o orçamento {o.numero}</Button></Link>)}
                        </Space>
                    </Card>
                )
            })}
            <ModalDeConclusao pedido={concluindo} necessidade={concluindo ? fluxo.necessidade(concluindo) : null} onClose={() => setConcluindo(null)} />
        </div>
    )
}

// ── Compras › Compras: o que foi comprado e o que está em aberto ──────────────────────

export function ComprasDemonstracao({ materiais }: { materiais: Array<{ referencia: string | null; descricao: string | null; codigoFornecedor: string; unidade: string | null; vendidoPor: string | null }> }) {
    const fluxo = useFluxoDosPedidos()
    const recebido = useMemo(() => recebimentoDasCompras(fluxo.compras, fluxo.movimentos), [fluxo.compras, fluxo.movimentos])
    const [form] = Form.useForm()
    const [erro, setErro] = useState<string | null>(null)
    const porCodigo = useMemo(() => new Map(materiais.map((m) => [m.codigoFornecedor.trim().toUpperCase(), m])), [materiais])
    const rotuloDosPedidos = (ids: string[]) => (ids.length === 0 ? <Tag>avulsa (estoque)</Tag> : ids.map((id) => { const p = fluxo.pedidos.find((x) => x.id === id); return <Tag key={id}>{p ? `${p.rotulo} · ${p.cliente}` : id}</Tag> }))
    const lancarAvulsa = async () => {
        const v = await form.validateFields()
        const m = porCodigo.get(String(v.codigo).trim().toUpperCase())
        if (!m) { setErro(`O código do fornecedor "${v.codigo}" não está em nenhuma tabela da conta.`); return }
        gravar({ ...estado, compras: [...estado.compras, { id: novoId(), em: new Date().toISOString(), pedidoIds: [], itens: [{ codigo: m.codigoFornecedor, referencia: m.referencia, descricao: m.descricao, unidade: m.vendidoPor ?? m.unidade ?? '', quantidade: Number(v.quantidade) }] }] })
        setErro(null); form.resetFields()
    }
    const linhas = [...fluxo.compras].sort((a, b) => b.em.localeCompare(a.em))
    const dosPedidos = linhas.filter((c) => c.pedidoIds.length > 0)
    const avulsas = linhas.filter((c) => c.pedidoIds.length === 0)
    const cartao = (c: (typeof linhas)[number]) => {
        const rec = recebido.get(c.id) ?? new Map<string, number>()
        const aberto = c.itens.reduce((a, i) => a + Math.max(0, i.quantidade - (rec.get(i.codigo) ?? 0)), 0)
        return (
            <Card key={c.id} size="small" style={{ marginBottom: 12 }} data-compra={c.id}
                title={<span>Compra de {dataBR(c.em)} {aberto > 0 ? <Tag color="orange">em aberto</Tag> : <Tag color="green">recebida</Tag>}</span>}
                extra={<Space wrap size={4}>{rotuloDosPedidos(c.pedidoIds)}</Space>}>
                <Table<ItemDaCompra> rowKey="codigo" size="small" pagination={false} tableLayout="fixed" dataSource={c.itens} columns={[
                    { title: 'Cód. sistema', dataIndex: 'referencia', key: 'r', width: 110, render: (v) => <strong>{v ?? NADA}</strong> },
                    { title: 'Descrição', dataIndex: 'descricao', key: 'd', render: (v) => v ?? NADA },
                    { title: 'Cód. fornecedor', dataIndex: 'codigo', key: 'c', width: 130 },
                    { title: 'Comprado', key: 'q', width: 110, align: 'right', render: (_, i) => qtd(i.quantidade, i.unidade) },
                    { title: 'Recebido', key: 'rc', width: 110, align: 'right', render: (_, i) => qtd(rec.get(i.codigo) ?? 0, i.unidade) },
                    { title: 'Em aberto', key: 'a', width: 110, align: 'right', render: (_, i) => { const v = r2(i.quantidade - (rec.get(i.codigo) ?? 0)); return v > 0 ? <Typography.Text type="warning" strong>{qtd(v, i.unidade)}</Typography.Text> : NADA } },
                ]} />
            </Card>
        )
    }
    // 04/12/2026 (dono do produto): duas abas — a primeira gera a compra a partir dos pedidos, a segunda é a compra avulsa para o estoque.
    return (
        <div>
            <FaixaDeDemonstracao />
            <Tabs data-abas-de-compras="" items={[
                {
                    key: 'pedidos', label: 'Gerar compra a partir dos pedidos',
                    children: (
                        <div data-aba="pedidos">
                            <Space style={{ marginBottom: 12 }} wrap>
                                <Link href={ROUTES.COMPRAS}><Button type="primary">Gerar compra a partir dos pedidos</Button></Link>
                                <Typography.Text type="secondary">A compra pode juntar vários pedidos. A nota que chega abate a compra em aberto mais antiga do mesmo código.</Typography.Text>
                            </Space>
                            {dosPedidos.length === 0 ? <Empty description="Nenhuma compra de pedido ainda." /> : dosPedidos.map(cartao)}
                        </div>
                    ),
                },
                {
                    key: 'avulsa', label: 'Compra avulsa para o estoque',
                    children: (
                        <div data-aba="avulsa">
                            <Card size="small" title="Nova compra avulsa (sem pedido: vai para o estoque)" style={{ marginBottom: 12 }}>
                                <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Quando um pedido chegar, ele é capturado deste estoque: algumas coisas terá, outras não." />
                                {erro ? <Alert type="error" showIcon style={{ marginBottom: 12 }} message={erro} /> : null}
                                <Form form={form} layout="inline" style={{ rowGap: 8 }}>
                                    <Form.Item name="codigo" label="Código do fornecedor" rules={[{ required: true }]}><Input placeholder="ex.: 25-001 BRANCO" /></Form.Item>
                                    <Form.Item name="quantidade" label="Quantidade" rules={[{ required: true }]}><InputNumber min={0} decimalSeparator="," /></Form.Item>
                                    <Form.Item><Button type="primary" onClick={() => { void lancarAvulsa() }}>Registrar compra (demonstração)</Button></Form.Item>
                                </Form>
                            </Card>
                            {avulsas.length === 0 ? <Empty description="Nenhuma compra avulsa ainda." /> : avulsas.map(cartao)}
                        </div>
                    ),
                },
            ]} />
        </div>
    )
}

// ── 6. Agentes I.A. › Setores dos agentes ───────────────────────────────────────────────

// 07/12/2026 (dono do produto): os setores do orquestrador têm o nome da seção do menu — Comercial, Compras, Financeiro, Fiscal e
// Produção —, em ordem alfabética, e todos habilitados: os agentes de cada um vão ser construídos agora. "Suprimentos e Produção" virou
// dois: Compras (o que comprar, notas de compra) e Produção (medição final e medidas de fabricação).
export const SETORES_DOS_AGENTES = [
    {
        setor: 'Comercial',
        faz: ['Recebe o pedido do vendedor e monta o levantamento', 'Precifica e envia o orçamento para Orçamentos', 'Acréscimo depois da venda efetivada: precifica com o congelado da efetivação'],
        gatilhos: ['levantamento', 'orçamento', 'acréscimo'],
        quem: 'Vendedores com permissão em Comercial',
    },
    {
        setor: 'Compras',
        faz: ['Diz o que precisa comprar e o que já tem em estoque', 'Pergunta se o material fora da proposta é acréscimo'],
        gatilhos: ['comprar', 'pedido de compra', 'estoque'],
        quem: 'Quem tiver permissão em Compras',
    },
    {
        setor: 'Financeiro',
        faz: ['Consulta fluxo de caixa, impostos e comissões para quem tem permissão'],
        gatilhos: ['fluxo de caixa', 'impostos', 'comissão'],
        quem: 'Quem tiver permissão em Financeiro',
    },
    {
        // 03/12/2026 (dono do produto): o agente fiscal leva a nota até o fim; a efetivação é SEMPRE manual
        // (`REGRA_Emissao_NF_pelo_Agente_Efetivacao_Manual.md`).
        setor: 'Fiscal',
        faz: [
            'Monta a NF-e completa a partir do pedido: empresa, certificado, cliente, tipologias com NCM, regras tributárias, transporte e pagamento',
            'Falta dado: pergunta — nunca inventa nem supõe',
            'Mostra o resumo final (cliente, itens, CFOP, CST, bases, impostos, total) com as alterações manuais em destaque',
            'Só transmite depois do "confirmo" de quem pode emitir; devolve chave, DANFE e XML no chat e envia ao cliente',
            'Recebe as notas de compra (XML) e prepara a curadoria: fornecedor, de-para, CFOP de entrada, crédito; e lembra o SPED do mês',
        ],
        gatilhos: ['emitir nota', 'nota do pedido', 'carta de correção', 'cancelar nota', 'nota de compra', 'SPED'],
        quem: 'Quem tiver permissão em Fiscal: consultar, preparar rascunho, ou emitir e cancelar',
        travas: [
            'Sem a confirmação manual, a nota fica em rascunho: nunca há emissão automática',
            'O agente aplica as regras e os cadastros; não decide tributação',
            'Um pedido não gera duas notas',
            'Trilha: quem pediu, o que foi montado, quem confirmou e o retorno da SEFAZ',
            'Cada empresa usa só o próprio certificado e os próprios dados',
        ],
    },
    {
        setor: 'Produção',
        faz: ['Recebe a medição final e altera as medidas de fabricação (o valor de venda não muda)', 'Acompanha a produção dos itens do pedido'],
        gatilhos: ['medição final', 'medição de produção', 'medição de fabricação'],
        quem: 'Quem tiver permissão em Produção',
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
                        {'travas' in s && (
                            <>
                                <div style={{ marginTop: 8 }}><Typography.Text strong>Travas</Typography.Text></div>
                                <ul style={{ paddingLeft: 18, marginTop: 4 }}>{s.travas.map((t) => <li key={t}>{t}</li>)}</ul>
                            </>
                        )}
                    </Card>
                ))}
            </div>
        </div>
    )
}
