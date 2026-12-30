/**
 * FISCAL › NOTAS FISCAIS › SAÍDA › EMISSÃO DE NF-e POR CLIENTE E FAMÍLIA (dono do produto, 30/12/2026):
 *
 *   "Ao entrar em Emissão de NF-e aparecem todos os clientes/pedidos. Clico no Sérgio: abrem todos os pedidos precificados dele, por família —
 *   alumínio, PVC, ACM, porta interna. Seleciono um ou vários. Clico no agrupamento: abrem os itens daquela família; seleciono todos ou um a
 *   um e envio para a nota fiscal. Vou na outra família, seleciono, envio. Abro a nota: está tudo lá dentro, posso corrigir e efetivar. E um
 *   botão para construir a nota manualmente."
 *
 * O valor de cada item é o PÓS-DESCONTO (os itens reprecificados: o 2º degrau da cascata, gravado na efetivação da venda; na venda anterior,
 * calculado agora, com o aviso). O saldo por item (vendido / em notas / restante) é informativo: passar dele é aviso na nota. Nada aqui grava a
 * venda, o caixa ou o estoque. O visual é o tema do sistema (os componentes do antd e as variáveis `--color-*`; nenhuma cor fixa).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Checkbox, Collapse, Empty, Input, InputNumber, Modal, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { ArrowLeftOutlined, FileAddOutlined, FileTextOutlined, SendOutlined } from '@ant-design/icons'
import type { ClienteAFaturar, ItemNoPainel, PainelDoCliente, PedidoNoPainel } from '@/lib/nfe/nfe-servidor'

const { Text } = Typography
const brl = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const qtd = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
const dataBr = (v: string | null | undefined) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '—')

async function chamar<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; dado: T | null; erro: string | null }> {
    try {
        const r = await fetch(url, init)
        const j = await r.json().catch(() => ({}))
        return r.ok ? { ok: true, dado: j as T, erro: null } : { ok: false, dado: null, erro: (j as { error?: string }).error ?? `Falha (${r.status})` }
    } catch { return { ok: false, dado: null, erro: 'Sem conexão com o servidor.' } }
}
const json = (method: string, corpo: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })

/** A chave da seleção: o pedido e o item (a mesma chave pode existir só uma vez por pedido). */
const chaveDe = (saleId: string, chave: string) => `${saleId}|${chave}`
type Selecionado = { saleId: string; chave: string; quantidade: number | null }

/** Os tributos de um item em uma linha curta: os por dentro (contidos) e os por fora. */
function tributosEmTexto(i: ItemNoPainel): { dentro: string; fora: string } {
    const dentro = (i.tributosPorDentro ?? []).filter((t) => t.amount).map((t) => `${t.type} ${brl(t.amount)}`).join(' · ')
    const fora = i.tributosPorFora === null ? 'sem o detalhe (informe na nota)' : i.tributosPorFora.map((t) => `${t.type} ${brl(t.amount)}`).join(' · ')
    return { dentro: dentro || '—', fora: fora || '—' }
}

export function ListaDeClientes({ clientes, vendasSemCliente, carregando, aoAbrir }: { clientes: ClienteAFaturar[]; vendasSemCliente: number; carregando: boolean; aoAbrir: (id: string) => void }) {
    const [busca, setBusca] = useState('')
    const filtrados = useMemo(() => {
        const b = busca.trim().toLowerCase()
        return b ? clientes.filter((c) => c.nome.toLowerCase().includes(b)) : clientes
    }, [clientes, busca])
    return (
        <div data-lista-de-clientes>
            <Space wrap style={{ marginBottom: 8 }}>
                <Input.Search allowClear data-busca-cliente placeholder="Buscar cliente" style={{ width: 280 }} value={busca} onChange={(e) => setBusca(e.target.value)} />
                <Text type="secondary">{filtrados.length} cliente(s) · {filtrados.reduce((s, c) => s + c.pedidos, 0)} pedido(s) · a faturar {brl(Math.round(filtrados.reduce((s, c) => s + c.aFaturar, 0) * 100) / 100)}</Text>
            </Space>
            {vendasSemCliente > 0 && <Alert type="info" showIcon style={{ marginBottom: 8 }} message={`${vendasSemCliente} venda(s) efetivada(s) sem cliente: a NF-e de venda exige o destinatário — vincule o cliente na venda, ou use a "Nova NF-e manual".`} />}
            <Table size="small" rowKey="clienteId" loading={carregando} dataSource={filtrados} pagination={{ pageSize: 15 }}
                locale={{ emptyText: 'Nenhum cliente com pedido efetivado.' }} onRow={(c) => ({ onClick: () => aoAbrir(c.clienteId), style: { cursor: 'pointer' } })} columns={[
                    { title: 'Cliente', render: (_, c) => <Text strong data-cliente={c.clienteId}>{c.nome}</Text> },
                    { title: 'Pedidos', width: 90, align: 'right', dataIndex: 'pedidos' },
                    { title: 'Vendido', width: 140, align: 'right', render: (_, c) => brl(c.vendido) },
                    { title: 'Em notas', width: 140, align: 'right', render: (_, c) => brl(c.emNotas) },
                    { title: 'A faturar', width: 150, align: 'right', render: (_, c) => (c.aFaturar > 0 ? <Tag color="orange">{brl(c.aFaturar)}</Tag> : <Tag color="green">faturado</Tag>) },
                ]} />
            <Text type="secondary" style={{ fontSize: 12 }}>O “a faturar” é informativo: o vendido menos o total das notas não descartadas do cliente. A nota é a última instância.</Text>
        </div>
    )
}

/** Uma família (agrupamento) de um pedido: a caixa da família seleciona os itens dela com saldo; cada item tem a sua caixa e a quantidade. */
function FamiliaDoPedido({ pedido, familia, selecionados, podeEditar, aoMudar }: {
    pedido: PedidoNoPainel; familia: PedidoNoPainel['familias'][number]; selecionados: Record<string, Selecionado>; podeEditar: boolean
    aoMudar: (m: (s: Record<string, Selecionado>) => Record<string, Selecionado>) => void
}) {
    const itens = familia.itens.filter((i) => !i.servico)
    const marcados = itens.filter((i) => selecionados[chaveDe(pedido.saleId, i.chave)])
    const todos = itens.length > 0 && marcados.length === itens.length
    const marcar = (i: ItemNoPainel, sim: boolean) => aoMudar((s) => {
        const k = chaveDe(pedido.saleId, i.chave)
        const n = { ...s }
        if (sim) n[k] = { saleId: pedido.saleId, chave: i.chave, quantidade: i.saldo > 0 ? i.saldo : i.quantidade }
        else delete n[k]
        return n
    })
    const marcarTodos = (sim: boolean) => aoMudar((s) => {
        const n = { ...s }
        for (const i of itens) {
            const k = chaveDe(pedido.saleId, i.chave)
            if (sim) { if (!n[k] && i.saldo > 0) n[k] = { saleId: pedido.saleId, chave: i.chave, quantidade: i.saldo } } else delete n[k]
        }
        return n
    })
    return (
        <Collapse size="small" style={{ marginBottom: 8 }} items={[{
            key: String(familia.ordem),
            label: <Space wrap data-familia={familia.codigo ?? familia.ordem}>
                <span onClick={(e) => e.stopPropagation()}><Checkbox data-marcar-familia={familia.codigo ?? familia.ordem} disabled={!podeEditar || !itens.length} checked={todos} indeterminate={marcados.length > 0 && !todos} onChange={(e) => marcarTodos(e.target.checked)} /></span>
                <Text strong>{familia.descricao}</Text>
                {familia.codigo && <Tag>{familia.codigo}</Tag>}
                <Text type="secondary">{itens.length} item(ns) · {brl(familia.valor)}</Text>
                {marcados.length > 0 && <Tag color="blue">{marcados.length} selecionado(s)</Tag>}
            </Space>,
            children: (
                <Table size="small" rowKey="chave" pagination={false} scroll={{ x: 1100 }} dataSource={itens} columns={[
                    { title: '', width: 40, render: (_, i) => <Checkbox data-marcar-item={i.chave} disabled={!podeEditar} checked={!!selecionados[chaveDe(pedido.saleId, i.chave)]} onChange={(e) => marcar(i, e.target.checked)} /> },
                    { title: 'Item', render: (_, i) => <div><div>{i.descricao}</div><Text type="secondary" style={{ fontSize: 11 }}>{i.codigo ?? '—'}{i.origem === 'LINHA_INTEIRA' ? ' · linha inteira (editável na nota)' : ''}</Text>
                        {i.avisos.length > 0 && <Tooltip title={i.avisos.join(' · ')}><Tag color="orange" style={{ marginLeft: 4 }}>aviso</Tag></Tooltip>}</div> },
                    { title: 'Vendido / em notas / saldo', width: 170, align: 'right', render: (_, i) => <span data-saldo-do-item={i.chave}>{qtd(i.quantidade)} / {qtd(i.emNotas)} / <Text strong style={{ color: i.saldo < 0 ? 'var(--color-error)' : undefined }}>{qtd(i.saldo)}</Text></span> },
                    { title: 'Qtd. para a nota', width: 130, render: (_, i) => { const s = selecionados[chaveDe(pedido.saleId, i.chave)]; return s
                        ? <InputNumber data-quantidade-para-nota={i.chave} size="small" min={0} precision={4} style={{ width: 110 }} value={s.quantidade}
                            onChange={(v) => aoMudar((x) => ({ ...x, [chaveDe(pedido.saleId, i.chave)]: { ...s, quantidade: typeof v === 'number' && v > 0 ? v : null } }))} />
                        : <Text type="secondary">—</Text> } },
                    { title: 'V. unit. antes', width: 120, align: 'right', render: (_, i) => brl(i.valorUnitarioAntes) },
                    { title: 'V. unit. pós-desconto (por dentro)', width: 160, align: 'right', render: (_, i) => <Text strong data-unitario-pos-desconto={i.chave}>{brl(i.valorUnitario)}</Text> },
                    { title: 'Por dentro (contidos)', width: 200, render: (_, i) => <Text type="secondary" style={{ fontSize: 12 }}>{tributosEmTexto(i).dentro}</Text> },
                    { title: 'Por fora', width: 200, render: (_, i) => <Text type="secondary" style={{ fontSize: 12 }}>{tributosEmTexto(i).fora}</Text> },
                    { title: 'Total do item', width: 130, align: 'right', render: (_, i) => brl(i.valorTotalComPorFora) },
                ]} />
            ),
        }]} />
    )
}

export function PainelDoClienteNaTela({ painel, podeEditar, foco, selecionados, aoMudar, aoTirarFoco }: {
    painel: PainelDoCliente; podeEditar: boolean; foco: string | null; selecionados: Record<string, Selecionado>
    aoMudar: (m: (s: Record<string, Selecionado>) => Record<string, Selecionado>) => void; aoTirarFoco: () => void
}) {
    const pedidos = foco ? painel.pedidos.filter((p) => p.saleId === foco) : painel.pedidos
    return (
        <div data-painel-do-cliente={painel.cliente.id}>
            {foco && <Alert type="info" showIcon style={{ marginBottom: 8 }} message={`Filtrado no pedido ${pedidos[0]?.codigo ?? ''}`} action={<Button size="small" onClick={aoTirarFoco}>Mostrar todos os pedidos do cliente</Button>} />}
            {pedidos.length === 0 && <Empty description="Este cliente não tem pedido efetivado." />}
            {pedidos.map((p) => (
                <Card key={p.saleId} size="small" style={{ marginBottom: 12 }} data-pedido={p.codigo ?? p.saleId}
                    title={<Space wrap><span>Pedido {p.codigo ?? p.saleId.slice(0, 8)}</span><Text type="secondary">{dataBr(p.data)} · {brl(p.valor)}</Text>
                        {p.gravado ? <Tooltip title="Os itens reprecificados foram gravados na efetivação da venda (fato histórico)."><Tag color="green">reprecificado na venda</Tag></Tooltip>
                            : p.familias.some((f) => f.itens.some((i) => i.origem !== 'LINHA')) ? <Tag color="gold" data-calculado-agora>calculado agora, não gravado</Tag> : null}</Space>}>
                    {p.avisos.length > 0 && <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={`${p.avisos.length} aviso(s) da reprecificação`} description={<ul style={{ margin: 0, paddingLeft: 18 }}>{p.avisos.map((a, k) => <li key={k}>{a}</li>)}</ul>} />}
                    {p.familias.map((f) => <FamiliaDoPedido key={f.ordem} pedido={p} familia={f} selecionados={selecionados} podeEditar={podeEditar} aoMudar={aoMudar} />)}
                </Card>
            ))}
        </div>
    )
}

export type NotaMontada = { id: string } & Record<string, unknown>

export function EmissaoPorCliente({ podeEditar, vendaInicial, aoAbrirNota, aoAbrirPorId }: {
    podeEditar: boolean; vendaInicial: string | null; aoAbrirNota: (a: NotaMontada) => void; aoAbrirPorId: (id: string) => void
}) {
    const [lista, setLista] = useState<{ clientes: ClienteAFaturar[]; vendasSemCliente: number } | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [clienteId, setClienteId] = useState<string | null>(null)
    const [foco, setFoco] = useState<string | null>(null)
    const [painel, setPainel] = useState<PainelDoCliente | null>(null)
    const [selecionados, setSelecionados] = useState<Record<string, Selecionado>>({})
    const [ocupado, setOcupado] = useState(false)
    const [enviado, setEnviado] = useState<string | null>(null)
    const [manual, setManual] = useState<{ clientes: Array<{ id: string; nome: string | null; documento: string | null }> | null; escolhido: string | null } | null>(null)

    const carregarLista = useCallback(async () => {
        const x = await chamar<{ clientes: ClienteAFaturar[]; vendasSemCliente: number }>('/api/fiscal/nfe/clientes')
        if (!x.ok) { setErro(x.erro); setLista({ clientes: [], vendasSemCliente: 0 }); return }
        setLista(x.dado)
    }, [])
    const abrirCliente = useCallback(async (id: string, saleId: string | null = null) => {
        setClienteId(id); setFoco(saleId); setPainel(null); setSelecionados({}); setEnviado(null)
        const x = await chamar<PainelDoCliente>(`/api/fiscal/nfe/clientes/${id}`)
        if (!x.ok) { setErro(x.erro); return }
        setPainel(x.dado)
    }, [])
    useEffect(() => { void carregarLista() }, [carregarLista])
    useEffect(() => {
        if (!vendaInicial) return
        void chamar<{ clienteId: string | null; codigo: string | null }>(`/api/fiscal/nfe/clientes?venda=${encodeURIComponent(vendaInicial)}`).then((x) => {
            if (!x.ok) { setErro(x.erro); return }
            if (!x.dado.clienteId) { setErro(`A venda ${x.dado.codigo ?? ''} não tem cliente: a NF-e de venda exige o destinatário. Vincule o cliente na venda, ou use a "Nova NF-e manual".`); return }
            void abrirCliente(x.dado.clienteId, vendaInicial)
        })
    }, [vendaInicial, abrirCliente])

    const lista_ = Object.values(selecionados)
    const enviar = async () => {
        if (!clienteId || !lista_.length) return
        setOcupado(true)
        const x = await chamar<NotaMontada & { rascunho?: { itens?: unknown[] } }>(`/api/fiscal/nfe/clientes/${clienteId}/enviar`, json('POST', { itens: lista_ }))
        setOcupado(false)
        if (!x.ok) { setErro(x.erro); return }
        setEnviado(`${lista_.length} item(ns) enviado(s) para a nota em construção do cliente (agora com ${x.dado.rascunho?.itens?.length ?? 0} item(ns)).`)
        setSelecionados({})
        const p = await chamar<PainelDoCliente>(`/api/fiscal/nfe/clientes/${clienteId}`)
        if (p.ok) setPainel(p.dado)
        void carregarLista()
    }
    const abrirManual = async () => {
        setManual({ clientes: null, escolhido: clienteId })
        const x = await chamar<{ clientes: Array<{ id: string; nome: string | null; documento: string | null }> }>('/api/fiscal/nfe/clientes?cadastro=1')
        setManual((m) => (m ? { ...m, clientes: x.ok ? x.dado.clientes : [] } : m))
        if (!x.ok) setErro(x.erro)
    }
    const criarManual = async () => {
        if (!manual?.escolhido) return
        setOcupado(true)
        const x = await chamar<NotaMontada>('/api/fiscal/nfe/manual', json('POST', { clienteId: manual.escolhido }))
        setOcupado(false)
        if (!x.ok) { setErro(x.erro); return }
        setManual(null); aoAbrirNota(x.dado)
    }

    const nomeDoCliente = painel?.cliente.nome ?? lista?.clientes.find((c) => c.clienteId === clienteId)?.nome ?? ''
    return (
        <Card size="small" style={{ marginBottom: 12 }} data-emissao-por-cliente
            title={clienteId ? <Space wrap><Button size="small" icon={<ArrowLeftOutlined />} onClick={() => { setClienteId(null); setPainel(null); setFoco(null); setSelecionados({}) }}>Todos os clientes</Button><span>Emissão de NF-e · {nomeDoCliente}</span></Space> : 'Emissão de NF-e · clientes com pedidos a faturar'}
            extra={<Tooltip title={podeEditar ? 'A nota construída do zero: o destinatário e os itens escolhidos do cadastro' : 'Emitir NF-e exige permissão de edição no módulo Fiscal.'}><span><Button data-nova-manual icon={<FileAddOutlined />} disabled={!podeEditar} onClick={() => void abrirManual()}>Nova NF-e manual</Button></span></Tooltip>}>
            {erro && <Alert type="error" showIcon closable onClose={() => setErro(null)} message={erro} style={{ marginBottom: 8 }} />}
            {!clienteId && <ListaDeClientes clientes={lista?.clientes ?? []} vendasSemCliente={lista?.vendasSemCliente ?? 0} carregando={lista === null} aoAbrir={(id) => void abrirCliente(id)} />}
            {clienteId && !painel && <Text type="secondary">Abrindo os pedidos do cliente…</Text>}
            {clienteId && painel && <>
                <Alert type="info" showIcon style={{ marginBottom: 8 }} message="Selecione as famílias e os itens, e envie para a nota: os itens se acumulam na nota em construção deste cliente (de um ou mais pedidos). O valor é o pós-desconto de cada item; a nota permite corrigir tudo à mão, com motivo, e não altera a venda nem o caixa." />
                {enviado && <Alert type="success" showIcon closable onClose={() => setEnviado(null)} style={{ marginBottom: 8 }} message={enviado} />}
                <PainelDoClienteNaTela painel={painel} podeEditar={podeEditar} foco={foco} selecionados={selecionados} aoMudar={setSelecionados} aoTirarFoco={() => setFoco(null)} />
                <div style={{ position: 'sticky', bottom: 0, zIndex: 2, padding: '8px 0', background: 'var(--bg-card)', borderTop: '1px solid var(--color-neutral-200)' }}>
                    <Space wrap>
                        <Text>{lista_.length} item(ns) selecionado(s)</Text>
                        <Tooltip title={podeEditar ? '' : 'Emitir NF-e exige permissão de edição no módulo Fiscal.'}><span><Button data-enviar-para-nota type="primary" icon={<SendOutlined />} disabled={!podeEditar || !lista_.length} loading={ocupado} onClick={() => void enviar()}>Enviar para a nota</Button></span></Tooltip>
                        {painel.notaAberta && <Button data-abrir-nota icon={<FileTextOutlined />} onClick={() => aoAbrirPorId(String(painel.notaAberta?.id))}>Abrir nota ({painel.notaAberta.itens} item(ns) · {brl(painel.notaAberta.valorTotal)}{painel.notaAberta.pendencias ? ` · ${painel.notaAberta.pendencias} pendência(s)` : ''})</Button>}
                    </Space>
                </div>
            </>}
            <Modal open={!!manual} title="Nova NF-e manual — para qual cliente?" okText="Criar a nota" cancelText="Cancelar" okButtonProps={{ disabled: !manual?.escolhido, loading: ocupado }} onCancel={() => setManual(null)} onOk={() => void criarManual()}>
                <Text type="secondary">A nota começa vazia: os itens entram do cadastro de produtos, com a quantidade e o valor; os impostos, à mão, com motivo.</Text>
                <Select data-cliente-da-manual showSearch optionFilterProp="label" style={{ width: '100%', marginTop: 12 }} loading={manual?.clientes === null} placeholder="Escolha o cliente"
                    value={manual?.escolhido ?? undefined} onChange={(v) => setManual((m) => (m ? { ...m, escolhido: v } : m))}
                    options={(manual?.clientes ?? []).map((c) => ({ value: c.id, label: `${c.nome ?? '—'}${c.documento ? ` · ${c.documento}` : ''}` }))} />
            </Modal>
        </Card>
    )
}
