/**
 * FISCAL › NOTAS FISCAIS › SAÍDA (dono do produto, 29/12/2026): a lista das NF-e de saída do sistema (rascunho, pronta para emitir e, quando
 * a API de emissão entrar, autorizada e cancelada), o "Nova NF-e" (escolhe a venda de onde a nota sai) e a TELA DE EMISSÃO por seções, com as
 * pendências nomeadas, a pré-visualização do DANFE com a tarja e o XML do rascunho. Os impostos são os que a venda gravou; nada é recalculado
 * na tela (a regra é `src/utils/nfe/rascunho-da-nfe.ts`, montada no servidor). A nota não move o estoque (#649).
 *
 * Emitir: o emissor da empresa é o "não configurado" até a API ser contratada; o botão chama a rota e mostra a recusa nomeada.
 *
 * O VISUAL (dono do produto, 29/12/2026): a CONFECÇÃO da nota é uma tela do sistema e usa o tema dele (o escuro/azul do `ConfigProvider`, as
 * variáveis `--color-*`); nenhuma cor clara fixa aqui. Só o DANFE (pré-visualização e impressão, `danfe-rascunho.component.tsx`) segue o leiaute
 * normativo do MOC, em fundo branco — é o documento, não a tela.
 *
 * A CONFECÇÃO DA NOTA E A EDIÇÃO MANUAL (dono do produto, 29/12/2026): a nota abre com todos os itens da venda e as quantidades cheias; na
 * seção Itens, por item: vendido / já em outras notas / nesta nota (editável, fração até 4 casas) / saldo (informativo: passar dele é aviso), e
 * excluir o item desta nota. Uma venda pode gerar mais de uma nota ("Nova NF-e desta venda"), sem ser o fluxo principal. Os
 * valores e impostos vêm da venda proporcionais à quantidade. O valor unitário e, por tributo, base, alíquota e valor podem ser trocados à mão
 * — cada troca pede o MOTIVO e entra no histórico da nota (quem, quando, de, para); ao lado fica o que veio da venda. A nota não altera a venda.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Col, Descriptions, Drawer, Empty, Form, Input, InputNumber, Modal, Row, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { FileAddOutlined, FilePdfOutlined, FileTextOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons'
import type { Aviso, EscolhasDoRascunho, ItemDoRascunho, Pendencia, RascunhoDaNfe, SecaoDaNota } from '@/utils/nfe/rascunho-da-nfe'
import { TRIBUTOS_EDITAVEIS, type AjusteDeTributo, type EntradaDoHistorico, type EscolhaDoItem, type TributoEditavel } from '@/utils/nfe/faturamento-da-nota'
import { DanfeDoRascunho } from './danfe-rascunho.component'
import { EmissaoPorCliente } from './emissao-por-cliente.component'

/** As formas de pagamento que a nota sabe levar ao detPag, com o rótulo da tela (a mesma lista de `T_PAG_DA_FORMA`). */
export const FORMAS_DA_NOTA: Array<{ value: string; label: string }> = [
    { value: 'PIX', label: 'Pix' }, { value: 'BOLETO', label: 'Boleto' }, { value: 'DINHEIRO', label: 'Dinheiro' }, { value: 'TRANSFERENCIA', label: 'Transferência' },
    { value: 'CARTAO_CREDITO', label: 'Cartão de crédito' }, { value: 'CARTAO_DEBITO', label: 'Cartão de débito' }, { value: 'CHEQUE', label: 'Cheque' },
    { value: 'CHEQUE_PRE_DATADO', label: 'Cheque pré-datado' }, { value: 'LANCAMENTOS_A_RECEBER', label: 'Lançamentos a receber' },
]
type ProdutoDoCadastro = { id: string; codigo: string | null; nome: string; unidade: string | null }

const { Text } = Typography

export type RascunhoListadoNaTela = {
    id: string; saleId: string | null; vendaCodigo: string | null; situacao: string; valorTotal: number | null; destinatario: string | null
    pendencias: number; atualizadoEm: string; notaSaidaId: string | null; notaSituacao: string | null
    /** VENDA (a venda inteira), SELECAO (por cliente e família) ou MANUAL; ausente nas respostas de antes = VENDA. */
    origem?: 'VENDA' | 'SELECAO' | 'MANUAL'; clienteId?: string | null; vendas?: string[]
}
export type RascunhoAbertoNaTela = RascunhoListadoNaTela & {
    rascunho: RascunhoDaNfe; lista: Pendencia[]; escolhas: EscolhasDoRascunho; xml: { ok: boolean; xml?: string; chave?: string; motivo?: string }
    avisos?: Aviso[]; historico?: EntradaDoHistorico[]
}
type VendaParaNota = { id: string; codigo: string | null; data: string | null; cliente: string | null; valor: number | null }

const brl = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`)
const dataBr = (v: string | null | undefined) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '—')
const qtd = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
const dataHora = (v: string) => `${dataBr(v)} ${v.slice(11, 16)}`

/** Os valores finais de um tributo no item (o que vai ao XML), lidos dos grupos montados. */
export function tributoDoItem(i: ItemDoRascunho, t: TributoEditavel): { base: number; p: number; v: number } | null {
    if (t === 'ICMS') return i.icms?.grupo === 'ICMS00' ? { base: i.icms.vBC, p: i.icms.pICMS, v: i.icms.vICMS } : null
    if (t === 'IPI') return i.ipi?.grupo === 'IPITrib' ? { base: i.ipi.vBC, p: i.ipi.pIPI, v: i.ipi.vIPI } : null
    if (t === 'PIS') return i.pis && i.pis.grupo !== 'NT' ? { base: i.pis.vBC, p: i.pis.p, v: i.pis.v } : null
    if (t === 'COFINS') return i.cofins && i.cofins.grupo !== 'NT' ? { base: i.cofins.vBC, p: i.cofins.p, v: i.cofins.v } : null
    if (t === 'IBS') return i.ibscbs ? { base: i.ibscbs.vBC, p: i.ibscbs.pIBSUF, v: i.ibscbs.vIBS } : null
    return i.ibscbs ? { base: i.ibscbs.vBC, p: i.ibscbs.pCBS, v: i.ibscbs.vCBS } : null
}

/** A edição manual aberta no modal: o valor unitário ou um tributo de um item, com o motivo obrigatório. */
type Edicao = { saleItemId: string; item: string; alvo: 'valorUnitario' | TributoEditavel; base: number | null; aliquota: number | null; valor: number | null; valorEscrito: boolean; motivo: string }

export const ROTULO_DA_SITUACAO: Record<string, { texto: string; cor: string }> = {
    RASCUNHO: { texto: 'Rascunho', cor: 'orange' }, PRONTA: { texto: 'Pronta para emitir', cor: 'green' }, EMITIDA: { texto: 'Emitida', cor: 'blue' },
    AUTORIZADA: { texto: 'Autorizada', cor: 'blue' }, CANCELADA: { texto: 'Cancelada', cor: 'default' }, DESCARTADA: { texto: 'Descartada', cor: 'default' },
}
const SECOES: SecaoDaNota[] = ['Identificação', 'Emitente', 'Destinatário', 'Itens', 'Impostos', 'Totais', 'Transporte', 'Pagamento']

/** Sem `strictNullChecks` o compilador não estreita a união por `ok`: o resultado tem os dois campos, e um deles é nulo. */
async function chamar<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; dado: T | null; erro: string | null }> {
    try {
        const r = await fetch(url, init)
        const j = await r.json().catch(() => ({}))
        return r.ok ? { ok: true, dado: j as T, erro: null } : { ok: false, dado: null, erro: (j as { error?: string }).error ?? `Falha (${r.status})` }
    } catch { return { ok: false, dado: null, erro: 'Sem conexão com o servidor.' } }
}
const json = (method: string, corpo: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })

/** As pendências de uma seção, com o campo, o que falta e onde preencher. */
export function PendenciasDaSecao({ lista, secao }: { lista: Pendencia[]; secao: SecaoDaNota }) {
    const daSecao = lista.filter((p) => p.secao === secao)
    if (!daSecao.length) return null
    return (
        <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={`${daSecao.length} pendência(s) em ${secao}`} description={
            <ul data-pendencias={secao} style={{ margin: 0, paddingLeft: 18 }}>
                {daSecao.map((p, i) => <li key={i}><b>{p.campo}</b>: {p.oQue}. <Text type="secondary">Onde: {p.onde}</Text></li>)}
            </ul>} />
    )
}

// ── a tela de emissão ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function TelaDeEmissao({ aberto, podeEditar, aoMudar, aoFechar, aoNovaDaVenda }: {
    aberto: RascunhoAbertoNaTela; podeEditar: boolean; aoMudar: (a: RascunhoAbertoNaTela) => void; aoFechar: () => void; aoNovaDaVenda?: (saleId: string) => void
}) {
    const [escolhas, setEscolhas] = useState<EscolhasDoRascunho>(aberto.escolhas ?? {})
    const [ocupado, setOcupado] = useState(false)
    const [aviso, setAviso] = useState<{ tipo: 'success' | 'error' | 'info'; texto: string } | null>(null)
    const [danfe, setDanfe] = useState(false)
    useEffect(() => { setEscolhas(aberto.escolhas ?? {}) }, [aberto.id, aberto.escolhas])
    const r = aberto.rascunho
    const fechado = aberto.situacao === 'DESCARTADA' || aberto.situacao === 'EMITIDA'
    const editavel = podeEditar && !fechado

    const mudar = async (corpo: unknown, ok: string) => {
        setOcupado(true)
        const x = await chamar<RascunhoAbertoNaTela>(`/api/fiscal/nfe/rascunhos/${aberto.id}`, json('PUT', corpo))
        setOcupado(false)
        if (!x.ok) { setAviso({ tipo: 'error', texto: x.erro }); return }
        setAviso({ tipo: 'success', texto: ok }); aoMudar(x.dado)
    }
    const emitir = async () => {
        setOcupado(true)
        const x = await chamar<unknown>(`/api/fiscal/nfe/rascunhos/${aberto.id}/emitir`, { method: 'POST' })
        setOcupado(false)
        setAviso(x.ok ? { tipo: 'success', texto: 'Enviada ao emissor.' } : { tipo: 'error', texto: x.erro })
    }
    const baixarXml = () => {
        if (!aberto.xml.ok) return
        const url = URL.createObjectURL(new Blob([aberto.xml.xml], { type: 'application/xml' }))
        const a = document.createElement('a'); a.href = url; a.download = `rascunho-nfe-${aberto.xml.chave}.xml`; a.click(); URL.revokeObjectURL(url)
    }
    const [edicao, setEdicao] = useState<Edicao | null>(null)
    const escolhaDe = (id: string): EscolhaDoItem => (escolhas.itens ?? {})[id] ?? {}
    const comItem = (e: EscolhasDoRascunho, id: string, m: (x: EscolhaDoItem) => EscolhaDoItem): EscolhasDoRascunho => ({ ...e, itens: { ...(e.itens ?? {}), [id]: m((e.itens ?? {})[id] ?? {}) } })
    const setItem = (id: string, m: (x: EscolhaDoItem) => EscolhaDoItem) => setEscolhas((e) => comItem(e, id, m))
    const porItem = useMemo(() => new Map(r.itens.map((i) => [i.saleItemId, i])), [r.itens])
    const semSaldo = (r.faturamento ?? []).length > 0 && (r.faturamento ?? []).every((l) => l.saldoDepois <= 0)
    /** Aplica a edição (com o motivo) e salva: o servidor grava quem, quando, de e para no histórico. */
    const aplicarEdicao = (desfazer: boolean) => {
        if (!edicao) return
        const novo = comItem(escolhas, edicao.saleItemId, (x) => {
            if (edicao.alvo === 'valorUnitario') return { ...x, valorUnitario: desfazer || edicao.valor === null ? null : { valor: edicao.valor, motivo: edicao.motivo.trim() } }
            const tributos = { ...(x.tributos ?? {}) }
            if (desfazer) delete tributos[edicao.alvo]
            else tributos[edicao.alvo] = { base: edicao.base, aliquota: edicao.aliquota, valor: edicao.valorEscrito ? edicao.valor : null, motivo: edicao.motivo.trim() } as AjusteDeTributo
            return { ...x, tributos }
        })
        setEscolhas(novo); setEdicao(null)
        void mudar({ escolhas: novo }, desfazer ? 'Ajuste desfeito: o valor volta a ser o da venda.' : 'Ajuste manual salvo, com o motivo no histórico.')
    }
    const editarTributo = (i: ItemDoRascunho, t: TributoEditavel) => {
        const atual = tributoDoItem(i, t) ?? i.daVenda?.tributos?.[t] ?? null
        const aj = escolhaDe(i.saleItemId).tributos?.[t]
        setEdicao({ saleItemId: i.saleItemId, item: i.xProd, alvo: t, base: aj?.base ?? atual?.base ?? null, aliquota: aj?.aliquota ?? atual?.p ?? null, valor: aj?.valor ?? atual?.v ?? null, valorEscrito: typeof aj?.valor === 'number', motivo: '' })
    }
    const d = escolhas.destinatario ?? {}
    const setDest = (m: Partial<NonNullable<EscolhasDoRascunho['destinatario']>>) => setEscolhas((e) => ({ ...e, destinatario: { ...(e.destinatario ?? {}), ...m } }))
    const setTransp = (m: Partial<NonNullable<EscolhasDoRascunho['transportadora']>>) => setEscolhas((e) => ({ ...e, transportadora: { ...(e.transportadora ?? {}), ...m } }))
    const setVol = (m: Partial<NonNullable<EscolhasDoRascunho['volumes']>>) => setEscolhas((e) => ({ ...e, volumes: { ...(e.volumes ?? {}), ...m } }))
    const situacao = ROTULO_DA_SITUACAO[aberto.situacao] ?? { texto: aberto.situacao, cor: 'default' }

    return (
        <div data-tela-de-emissao>
            <Card size="small" style={{ marginBottom: 12 }} title={<Space wrap><span data-titulo-da-nota>{aberto.origem === 'MANUAL' ? 'NF-e manual' : aberto.origem === 'SELECAO' ? `NF-e de saída · ${r.dest?.nome ?? 'cliente'} · pedidos ${r.venda.codigo ?? '—'}` : `NF-e de saída · venda ${r.venda.codigo ?? '—'}`}</span><Tag color={situacao.cor}>{situacao.texto}</Tag></Space>}
                extra={<Space wrap>
                    <Button onClick={aoFechar}>Voltar à lista</Button>
                    <Button icon={<FilePdfOutlined />} onClick={() => setDanfe(true)}>DANFE (rascunho)</Button>
                    <Tooltip title={aberto.xml.ok ? 'XML no leiaute 4.00, não assinado' : aberto.xml.motivo}><span><Button icon={<FileTextOutlined />} disabled={!aberto.xml.ok} onClick={baixarXml}>XML do rascunho</Button></span></Tooltip>
                    {editavel && <Button icon={<ReloadOutlined />} loading={ocupado} onClick={() => mudar({ reler: true }, 'Cadastros relidos: emitente, destinatário, produtos e venda.')}>Reler cadastros</Button>}
                    {editavel && <Button type="primary" loading={ocupado} onClick={() => mudar({ escolhas }, 'Rascunho salvo.')}>Salvar</Button>}
                    {editavel && <Tooltip title={aberto.situacao === 'PRONTA' ? 'Envia ao emissor da empresa (API de emissão)' : 'Só a nota sem pendência é enviada'}><span><Button icon={<SendOutlined />} disabled={aberto.situacao !== 'PRONTA'} loading={ocupado} onClick={emitir}>Emitir NF-e</Button></span></Tooltip>}
                    {podeEditar && aoNovaDaVenda && aberto.saleId && <Tooltip title={`Outra nota da mesma venda, com todos os itens e as quantidades cheias (a confecção ajusta)${semSaldo ? '. Atenção: todos os itens já estão em notas — a nova passa do saldo (aviso, não bloqueio)' : ''}`}><span><Button data-nova-da-venda icon={<FileAddOutlined />} onClick={() => aoNovaDaVenda(aberto.saleId as string)}>Nova NF-e desta venda</Button></span></Tooltip>}
                </Space>}>
                <Alert type="info" showIcon style={{ marginBottom: 8 }} message="Rascunho: nada é assinado nem enviado à SEFAZ nesta etapa"
                    description="O valor de cada item é o unitário efetivado na venda — na família da Precificação, o valor PÓS-DESCONTO de cada item (os itens reprecificados: operação por dentro; o IPI, o IBS e a CBS por fora vão aos grupos de imposto) — × a quantidade da nota, e os impostos vêm do que a venda gravou, proporcionais à quantidade; tudo pode ser alterado à mão, com motivo. A nota não altera a venda nem os boletos do caixa, e não move o estoque: a baixa é a finalização da produção em Pedidos. Quando a API de emissão for contratada, a nota autorizada alimenta o SPED." />
                {aviso && <Alert type={aviso.tipo} showIcon closable onClose={() => setAviso(null)} message={aviso.texto} style={{ marginBottom: 8 }} />}
                {(aberto.avisos ?? []).length > 0 && <Alert type="info" showIcon style={{ marginBottom: 8 }} message={`${aberto.avisos.length} aviso(s) — não impedem a emissão`} description={
                    <ul data-avisos style={{ margin: 0, paddingLeft: 18 }}>{aberto.avisos.map((a, i) => <li key={i}><b>{a.secao} · {a.campo}</b>: {a.oQue}</li>)}</ul>} />}
                {aberto.lista.length > 0
                    ? <Alert type="warning" showIcon message={`${aberto.lista.length} pendência(s) — a nota só fica pronta sem nenhuma`} description={<Space wrap>{SECOES.map((s) => { const n = aberto.lista.filter((p) => p.secao === s).length; return n ? <Tag key={s} color="orange">{s}: {n}</Tag> : null })}</Space>} />
                    : <Alert type="success" showIcon message="Sem pendência: pronta para emitir quando a API estiver configurada" />}
            </Card>

            <Card size="small" title="1. Natureza da operação e tipo" style={{ marginBottom: 12 }}>
                <PendenciasDaSecao lista={aberto.lista} secao="Identificação" />
                <Row gutter={12}>
                    <Col xs={24} md={10}><Form.Item label="Natureza da operação" style={{ marginBottom: 8 }}><Input disabled={!editavel} maxLength={60} placeholder={r.ide.natOp ?? 'Venda de produção do estabelecimento'} value={escolhas.naturezaOperacao ?? ''} onChange={(e) => setEscolhas((x) => ({ ...x, naturezaOperacao: e.target.value }))} /></Form.Item></Col>
                    <Col xs={24} md={8}><Form.Item label="Presença do comprador (indPres)" style={{ marginBottom: 8 }}><Select disabled={!editavel} allowClear placeholder="Escolha" value={escolhas.indPres ?? undefined} onChange={(v) => setEscolhas((x) => ({ ...x, indPres: v ?? null }))}
                        options={[{ value: 1, label: '1 — presencial' }, { value: 2, label: '2 — internet' }, { value: 3, label: '3 — teleatendimento' }, { value: 4, label: '4 — entrega em domicílio (NFC-e)' }, { value: 9, label: '9 — outros (obra, venda externa)' }, { value: 0, label: '0 — não se aplica' }]} /></Form.Item></Col>
                    <Col xs={24} md={6}><Descriptions size="small" column={1} items={[{ key: 't', label: 'Tipo', children: '1 — saída · finalidade 1 — normal' }, { key: 's', label: 'Série / número', children: `${r.ide.serie ?? '—'} / ${r.ide.nNF ?? '—'} (a API confirma)` }, { key: 'd', label: 'Destino', children: r.ide.idDest === 1 ? '1 — interna' : r.ide.idDest === 2 ? '2 — interestadual' : '—' }]} /></Col>
                </Row>
            </Card>

            <Row gutter={12}>
                <Col xs={24} lg={12}>
                    <Card size="small" title="2. Emitente" style={{ marginBottom: 12 }}>
                        <PendenciasDaSecao lista={aberto.lista} secao="Emitente" />
                        <Descriptions size="small" column={1} items={[
                            { key: 'n', label: 'Razão social', children: r.emit.razaoSocial ?? '—' }, { key: 'c', label: 'CNPJ', children: r.emit.cnpj ?? '—' },
                            { key: 'i', label: 'IE', children: r.emit.ie ?? '—' }, { key: 'r', label: 'Regime / CRT', children: `${r.emit.regime ?? '—'} / ${r.emit.crt ?? '—'}` },
                            { key: 'e', label: 'Endereço', children: [r.emit.logradouro, r.emit.numero, r.emit.bairro, r.emit.municipio, r.emit.uf, r.emit.cep].filter(Boolean).join(', ') || '—' },
                            { key: 'm', label: 'Código IBGE', children: r.emit.codigoMunicipio ?? '—' },
                        ]} />
                    </Card>
                </Col>
                <Col xs={24} lg={12}>
                    <Card size="small" title="3. Destinatário" style={{ marginBottom: 12 }}>
                        <PendenciasDaSecao lista={aberto.lista} secao="Destinatário" />
                        {r.dest ? <>
                            <Descriptions size="small" column={1} items={[
                                { key: 'n', label: 'Nome', children: r.dest.nome ?? '—' }, { key: 'd', label: 'CPF/CNPJ', children: r.dest.documento ?? '—' },
                                { key: 'e', label: 'Endereço', children: [r.dest.logradouro, r.dest.numero, r.dest.bairro, r.dest.municipio, r.dest.uf, r.dest.cep].filter(Boolean).join(', ') || '—' },
                            ]} />
                            <Row gutter={8} style={{ marginTop: 8 }}>
                                <Col span={12}><Form.Item label="Indicador de IE (indIEDest)" style={{ marginBottom: 8 }}><Select disabled={!editavel} allowClear placeholder={r.dest.indIEDestFinal ? String(r.dest.indIEDestFinal) : 'Escolha'} value={d.indIEDest ?? undefined} onChange={(v) => setDest({ indIEDest: v ?? null })}
                                    options={[{ value: 1, label: '1 — contribuinte' }, { value: 2, label: '2 — contribuinte isento' }, { value: 9, label: '9 — não contribuinte' }]} /></Form.Item></Col>
                                <Col span={12}><Form.Item label="IE" style={{ marginBottom: 8 }}><Input disabled={!editavel} maxLength={14} placeholder={r.dest.ie ?? ''} value={d.ie ?? ''} onChange={(e) => setDest({ ie: e.target.value })} /></Form.Item></Col>
                                <Col span={12}><Form.Item label="Código IBGE do município" style={{ marginBottom: 8 }}><Input disabled={!editavel} maxLength={7} placeholder={r.dest.codigoMunicipio ?? '7 dígitos'} value={d.codigoMunicipio ?? ''} onChange={(e) => setDest({ codigoMunicipio: e.target.value.replace(/\D/g, '') })} /></Form.Item></Col>
                                <Col span={12}><Form.Item label="E-mail (XML e DANFE)" style={{ marginBottom: 8 }}><Input disabled={!editavel} maxLength={60} placeholder={r.dest.email ?? ''} value={d.email ?? ''} onChange={(e) => setDest({ email: e.target.value })} /></Form.Item></Col>
                            </Row>
                        </> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="A venda não tem cliente." />}
                    </Card>
                </Col>
            </Row>

            <Card size="small" title="4. Itens (produto acabado da venda) — o que vai nesta nota" style={{ marginBottom: 12 }}>
                <PendenciasDaSecao lista={aberto.lista} secao="Itens" />
                <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>A nota leva o que for colocado aqui: todos os itens, ou só alguns (exclua os que não vão), com a quantidade de cada um (fração aceita, até 4 casas). O valor de cada item é o unitário efetivado na venda × a quantidade da nota; os impostos vêm da venda, proporcionais à quantidade. Tudo pode ser alterado à mão, com motivo; Salvar recalcula. O saldo é informativo.</Text>
                {editavel && aberto.origem === 'MANUAL' && <ItemDoCadastro aoAcrescentar={(item) => mudar({ adicionarItem: item }, 'Item acrescentado à nota.')} ocupado={ocupado} />}
                <Table size="small" rowKey="saleItemId" pagination={false} scroll={{ x: 1650 }} dataSource={r.faturamento ?? []} rowClassName={(l) => (l.excluido ? 'nfe-item-excluido' : '')} columns={[
                    { title: 'Item', width: 280, render: (_, l) => { const i = porItem.get(l.saleItemId); return <div>
                        <span data-item-excluido={l.excluido ? '' : undefined} style={l.excluido ? { textDecoration: 'line-through', color: 'var(--color-text-tertiary)' } : undefined}>{l.descricao}</span>
                        {i?.xPed && <div><Text type="secondary" style={{ fontSize: 11 }} data-pedido-do-item={i.xPed}>pedido {i.xPed}{i.nItemPed ? ` · item ${i.nItemPed}` : ''}</Text></div>}
                    </div> } },
                    { title: 'Un.', width: 50, render: (_, l) => l.unidade ?? '—' },
                    { title: 'NCM', width: 90, render: (_, l) => { const i = porItem.get(l.saleItemId); return !i ? '—' : i.ncm ?? <Tag color="red">falta</Tag> } },
                    { title: 'CFOP', width: 150, render: (_, l) => { const i = porItem.get(l.saleItemId); return !i ? '—' : (
                        <Space direction="vertical" size={2}>
                            <Input aria-label={`CFOP do item ${i.nItem}`} disabled={!editavel} size="small" maxLength={4} style={{ width: 70 }} placeholder={i.cfopOrigem?.tipo === 'ESCOLHA' ? (i.cfopOrigem.regra ?? '—') : (i.cfop ?? '—')}
                                value={escolhas.cfopPorItem?.[i.saleItemId] ?? ''} onChange={(e) => setEscolhas((x) => { const m = { ...(x.cfopPorItem ?? {}) }; const v = e.target.value.replace(/\D/g, ''); if (v) m[i.saleItemId] = v; else delete m[i.saleItemId]; return { ...x, cfopPorItem: m } })} />
                            {i.cfop ? <Text type="secondary" style={{ fontSize: 11 }}>{i.cfop} · {i.cfopOrigem?.tipo === 'ESCOLHA' ? `escolhido na nota${i.cfopOrigem.regra ? ` (a regra daria ${i.cfopOrigem.regra})` : ''}` : `pela regra: ${i.cfopOrigem?.tipo === 'REGRA' ? i.cfopOrigem.descricao : '—'}`}</Text> : <Tag color="red">falta</Tag>}
                        </Space>) } },
                    { title: 'Vendido', width: 80, align: 'right', render: (_, l) => qtd(l.vendido) },
                    { title: 'Já em outras notas', width: 100, align: 'right', render: (_, l) => qtd(l.jaEmOutras) },
                    { title: 'Nesta nota', width: 130, render: (_, l) => l.excluido ? <Tag>excluído desta nota</Tag>
                        : <InputNumber data-quantidade={l.saleItemId} size="small" disabled={!editavel} min={0} step={1} style={{ width: 110 }} value={escolhaDe(l.saleItemId).quantidade ?? l.nestaNota}
                            onChange={(v) => setItem(l.saleItemId, (x) => ({ ...x, quantidade: typeof v === 'number' ? Math.round(v * 10000) / 10000 : null }))} /> },
                    { title: 'Saldo depois', width: 100, align: 'right', render: (_, l) => <span data-saldo={l.saleItemId} style={{ color: l.saldoDepois < 0 ? 'var(--color-error)' : undefined, fontWeight: l.saldoDepois < 0 ? 600 : undefined }}>{qtd(l.saldoDepois)}</span> },
                    { title: 'V. unit.', width: 190, align: 'right', render: (_, l) => { const i = porItem.get(l.saleItemId); if (!i) return '—'; return <div>
                        <div>{brl(i.vUnCom)} {i.manual?.vUnCom && <Tooltip title={`Motivo: ${i.manual.vUnCom}`}><Tag color="purple" data-manual="valorUnitario">alterado manualmente</Tag></Tooltip>}</div>
                        {i.manual?.vUnCom && <Text type="secondary" style={{ fontSize: 12 }}>da venda: {brl(i.daVenda?.vUnCom)}</Text>}
                        {editavel && <div><Button size="small" type="link" style={{ padding: 0 }} onClick={() => setEdicao({ saleItemId: i.saleItemId, item: i.xProd, alvo: 'valorUnitario', base: null, aliquota: null, valor: i.vUnCom, valorEscrito: true, motivo: '' })}>Alterar</Button></div>}
                    </div> } },
                    { title: 'Desconto', width: 100, align: 'right', render: (_, l) => brl(porItem.get(l.saleItemId)?.vDesc) },
                    { title: 'Frete', width: 90, align: 'right', render: (_, l) => brl(porItem.get(l.saleItemId)?.vFrete) },
                    { title: 'V. total', width: 150, align: 'right', render: (_, l) => { const i = porItem.get(l.saleItemId); return i ? <div>{brl(i.vProd)}{i.daVenda && i.daVenda.vProd !== i.vProd && <div><Text type="secondary" style={{ fontSize: 12 }}>da venda: {brl(i.daVenda.vProd)}</Text></div>}</div> : '—' } },
                    ...(editavel ? [{ title: '', width: 110, render: (_: unknown, l: { saleItemId: string; excluido: boolean; saldoDepois: number; nestaNota: number }) => l.excluido
                        ? <Button size="small" onClick={() => setItem(l.saleItemId, (x) => ({ ...x, excluido: false, quantidade: x.quantidade && x.quantidade > 0 ? x.quantidade : null }))}>Incluir</Button>
                        : <Button size="small" danger data-excluir={l.saleItemId} onClick={() => setItem(l.saleItemId, (x) => ({ ...x, excluido: true }))}>Excluir desta nota</Button> }] : []),
                ]} />
            </Card>

            <Card size="small" title="5. Impostos por item (da venda, proporcionais; editáveis com motivo)" style={{ marginBottom: 12 }}>
                <PendenciasDaSecao lista={aberto.lista} secao="Impostos" />
                <Table size="small" rowKey="nItem" pagination={false} scroll={{ x: 1300 }} dataSource={r.itens} columns={[
                    { title: '#', dataIndex: 'nItem', width: 40 },
                    { title: 'CST', width: 110, render: (_, i) => <div style={{ fontSize: 12 }}>{!i.icms ? '—' : i.icms.grupo === 'ICMSSN102' ? `CSOSN ${i.icms.csosn}` : `ICMS ${i.icms.orig}${i.icms.cst}`}{i.pis ? ` · PIS/COF ${i.pis.cst}` : ''}{i.ipi ? ` · IPI ${i.ipi.cst}` : ''}</div> },
                    ...TRIBUTOS_EDITAVEIS.map((t) => ({
                        title: t, render: (_: unknown, i: ItemDoRascunho) => {
                            const f = tributoDoItem(i, t)
                            const manual = i.manual?.tributos?.includes(t)
                            const venda = i.daVenda?.tributos?.[t]
                            const motivo = escolhaDe(i.saleItemId).tributos?.[t]?.motivo
                            return <div data-tributo={`${i.saleItemId}:${t}`} style={{ fontSize: 12 }}>
                                {f ? <div>{brl(f.base)} · {pct(f.p)} · <b>{brl(f.v)}</b></div> : <div>{t === 'ICMS' && i.icms?.grupo === 'ICMS40' ? 'não tributado' : t === 'ICMS' && i.icms?.grupo === 'ICMSSN102' ? 'Simples' : '—'}</div>}
                                {manual && <Tooltip title={motivo ? `Motivo: ${motivo}` : ''}><Tag color="purple" data-manual={t}>alterado manualmente</Tag></Tooltip>}
                                {manual && <div><Text type="secondary">da venda: {venda ? `${brl(venda.base)} · ${pct(venda.p)} · ${brl(venda.v)}` : 'não gravado'}</Text></div>}
                                {editavel && <Button size="small" type="link" style={{ padding: 0 }} onClick={() => editarTributo(i, t)}>Alterar</Button>}
                            </div>
                        },
                    })),
                ]} />
            </Card>

            <Card size="small" title="6. Totais" style={{ marginBottom: 12 }}>
                <PendenciasDaSecao lista={aberto.lista} secao="Totais" />
                <Descriptions size="small" column={{ xs: 2, md: 4 }} items={[
                    { key: 'p', label: 'Produtos', children: brl(r.total.vProd) }, { key: 'd', label: 'Desconto', children: brl(r.total.vDesc) }, { key: 'f', label: 'Frete', children: brl(r.total.vFrete) },
                    { key: 'o', label: 'Outras despesas', children: brl(r.total.vOutro) }, { key: 'b', label: 'Base do ICMS', children: brl(r.total.vBC) }, { key: 'i', label: 'ICMS', children: brl(r.total.vICMS) },
                    { key: 'ip', label: 'IPI', children: brl(r.total.vIPI) }, { key: 'pi', label: 'PIS', children: brl(r.total.vPIS) }, { key: 'co', label: 'COFINS', children: brl(r.total.vCOFINS) },
                    { key: 'ib', label: 'IBS', children: brl(r.total.vIBS) }, { key: 'cb', label: 'CBS', children: brl(r.total.vCBS) },
                    { key: 'n', label: 'Total da nota', children: <b data-total-da-nota>{brl(r.total.vNF)}</b> },
                ]} />
            </Card>

            <Row gutter={12}>
                <Col xs={24} lg={12}>
                    <Card size="small" title="7. Transporte" style={{ marginBottom: 12 }}>
                        <PendenciasDaSecao lista={aberto.lista} secao="Transporte" />
                        <Form.Item label="Modalidade do frete (modFrete)" style={{ marginBottom: 8 }}><Select disabled={!editavel} allowClear placeholder={r.transp.modFrete === null ? 'Escolha' : `${r.transp.modFrete} (da venda)`} value={escolhas.modFrete ?? undefined} onChange={(v) => setEscolhas((x) => ({ ...x, modFrete: v ?? null }))}
                            options={[{ value: 0, label: '0 — por conta do remetente (CIF)' }, { value: 1, label: '1 — por conta do destinatário (FOB)' }, { value: 2, label: '2 — por conta de terceiros' }, { value: 3, label: '3 — próprio, do remetente' }, { value: 4, label: '4 — próprio, do destinatário' }, { value: 9, label: '9 — sem frete' }]} /></Form.Item>
                        <Row gutter={8}>
                            <Col span={14}><Input disabled={!editavel} placeholder="Transportadora (opcional)" maxLength={60} value={escolhas.transportadora?.nome ?? ''} onChange={(e) => setTransp({ nome: e.target.value })} /></Col>
                            <Col span={10}><Input disabled={!editavel} placeholder="CNPJ/CPF" maxLength={18} value={escolhas.transportadora?.documento ?? ''} onChange={(e) => setTransp({ documento: e.target.value })} /></Col>
                        </Row>
                        <Space wrap style={{ marginTop: 8 }}>
                            <InputNumber disabled={!editavel} addonBefore="Volumes" min={0} value={escolhas.volumes?.quantidade ?? null} onChange={(v) => setVol({ quantidade: v ?? null })} />
                            <InputNumber disabled={!editavel} addonBefore="Peso bruto (kg)" min={0} value={escolhas.volumes?.pesoBruto ?? null} onChange={(v) => setVol({ pesoBruto: v ?? null })} />
                            <InputNumber disabled={!editavel} addonBefore="Peso líquido (kg)" min={0} value={escolhas.volumes?.pesoLiquido ?? null} onChange={(v) => setVol({ pesoLiquido: v ?? null })} />
                        </Space>
                    </Card>
                </Col>
                <Col xs={24} lg={12}>
                    <Card size="small" title="8. Cobrança e pagamento (parcelas da venda)" style={{ marginBottom: 12 }}>
                        <PendenciasDaSecao lista={aberto.lista} secao="Pagamento" />
                        <Form.Item label="Forma de pagamento da nota (detPag)" style={{ marginBottom: 8 }}>
                            <Select data-forma-da-nota disabled={!editavel} allowClear style={{ width: 260 }} options={FORMAS_DA_NOTA} value={escolhas.formaPagamento ?? undefined}
                                placeholder={aberto.origem === 'VENDA' || !aberto.origem ? 'A da venda' : 'Escolha (os pedidos não definem uma só)'} onChange={(v) => setEscolhas((x) => ({ ...x, formaPagamento: v ?? null }))} />
                        </Form.Item>
                        <Table size="small" rowKey="nDup" pagination={false} dataSource={r.cobr?.dup ?? []} locale={{ emptyText: r.parcial ? 'Nota parcial: sem duplicatas (as parcelas são da venda inteira e não se repartem por nota)' : 'Sem parcelas lançadas na venda' }} columns={[
                            { title: 'Duplicata', dataIndex: 'nDup', width: 90 }, { title: 'Vencimento', render: (_, x) => dataBr(x.dVenc) }, { title: 'Valor', align: 'right', render: (_, x) => brl(x.vDup) },
                        ]} />
                        <div style={{ marginTop: 8 }}>{r.pag.detPag.map((p, i) => <Tag key={i}>detPag: {p.indPag === 1 ? 'a prazo' : 'à vista'} · tPag {p.tPag ?? '—'}{p.xPag ? ` (${p.xPag})` : ''} · {brl(p.vPag)}</Tag>)}</div>
                    </Card>
                </Col>
            </Row>

            <Card size="small" title="9. Informações complementares" style={{ marginBottom: 12 }}>
                <Input.TextArea disabled={!editavel} rows={3} maxLength={5000} placeholder={r.infCpl ?? 'Texto que vai ao DANFE e ao XML (infCpl)'} value={escolhas.informacoesComplementares ?? ''} onChange={(e) => setEscolhas((x) => ({ ...x, informacoesComplementares: e.target.value }))} />
            </Card>

            {editavel && <Space style={{ marginBottom: 24 }}>
                <Button type="primary" loading={ocupado} onClick={() => mudar({ escolhas }, 'Rascunho salvo.')}>Salvar</Button>
                <Button danger loading={ocupado} onClick={() => Modal.confirm({ title: 'Descartar este rascunho?', content: 'Descartar não apaga: a nota sai da lista e o saldo dos itens dela volta para a venda.', okText: 'Descartar', cancelText: 'Voltar', onOk: () => mudar({ descartar: true }, 'Rascunho descartado.') })}>Descartar rascunho</Button>
            </Space>}

            <Card size="small" title="10. Histórico da nota" style={{ marginBottom: 12 }}>
                {(aberto.historico ?? []).length === 0 ? <Text type="secondary">Sem registros.</Text> :
                    <ul data-historico style={{ margin: 0, paddingLeft: 18 }}>{(aberto.historico ?? []).map((h, k) => <li key={k}>
                        {dataHora(h.em)} · {h.porNome ?? h.por ?? '—'} · {h.tipo === 'CRIADA' ? 'criou a nota' : h.tipo === 'DESCARTADA' ? 'descartou a nota' : h.tipo === 'ITENS_ENVIADOS' ? `enviou itens dos pedidos para a nota: ${h.item ?? '—'}` : h.tipo === 'ITEM_ACRESCENTADO' ? `acrescentou do cadastro: ${h.item ?? '—'} × ${h.para ?? '—'}` : h.tipo === 'AJUSTE_DESFEITO'
                            ? `desfez o ajuste de ${h.campo} em ${h.item} (de ${h.de ?? '—'} para o valor da venda)`
                            : `alterou ${h.campo} em ${h.item}: de ${h.de ?? 'o valor da venda'} para ${h.para ?? '—'} — motivo: ${h.motivo ?? '—'}`}
                    </li>)}</ul>}
            </Card>

            <Modal open={!!edicao} title={edicao ? `Alterar ${edicao.alvo === 'valorUnitario' ? 'o valor unitário' : `o ${edicao.alvo}`} — ${edicao.item}` : ''} onCancel={() => setEdicao(null)}
                footer={[<Button key="d" onClick={() => aplicarEdicao(true)}>Voltar ao valor da venda</Button>, <Button key="c" onClick={() => setEdicao(null)}>Cancelar</Button>,
                    <Button key="o" type="primary" data-aplicar-edicao disabled={!edicao || edicao.motivo.trim().length < 3 || (edicao.alvo === 'valorUnitario' && edicao.valor === null)} loading={ocupado} onClick={() => aplicarEdicao(false)}>Aplicar e salvar</Button>]}>
                {edicao && <Space direction="vertical" style={{ width: '100%' }}>
                    {edicao.alvo === 'valorUnitario'
                        ? <InputNumber addonBefore="Valor unitário (R$)" min={0} style={{ width: '100%' }} value={edicao.valor} onChange={(v) => setEdicao({ ...edicao, valor: typeof v === 'number' ? v : null })} />
                        : <>
                            <InputNumber addonBefore="Base (R$)" min={0} precision={2} style={{ width: '100%' }} value={edicao.base}
                                onChange={(v) => { const base = typeof v === 'number' ? v : null; setEdicao({ ...edicao, base, valor: edicao.valorEscrito || base === null || edicao.aliquota === null ? edicao.valor : Math.round(base * edicao.aliquota) / 100 }) }} />
                            <InputNumber addonBefore="Alíquota (%)" min={0} max={100} precision={4} style={{ width: '100%' }} value={edicao.aliquota}
                                onChange={(v) => { const aliquota = typeof v === 'number' ? v : null; setEdicao({ ...edicao, aliquota, valor: edicao.valorEscrito || aliquota === null || edicao.base === null ? edicao.valor : Math.round(edicao.base * aliquota) / 100 }) }} />
                            <InputNumber addonBefore="Valor (R$)" min={0} precision={2} style={{ width: '100%' }} value={edicao.valor} onChange={(v) => setEdicao({ ...edicao, valor: typeof v === 'number' ? v : null, valorEscrito: true })} />
                            <Text type="secondary">Base ou alíquota recalculam o valor (base × alíquota); o valor também pode ser escrito. Divergência acima de 1 centavo vira aviso.</Text>
                        </>}
                    <Input.TextArea data-motivo rows={2} maxLength={200} placeholder="Motivo da alteração (obrigatório, vai ao histórico da nota)" value={edicao.motivo} onChange={(e) => setEdicao({ ...edicao, motivo: e.target.value })} />
                    <Text type="secondary">A venda, o Fluxo de Caixa e a DRE não mudam: a alteração vale só para esta nota.</Text>
                </Space>}
            </Modal>

            <Drawer open={danfe} onClose={() => setDanfe(false)} width={860} title="DANFE do rascunho" extra={<Button onClick={() => window.print()}>Imprimir / PDF</Button>} styles={{ body: { background: '#e5e7eb' } }}>
                <DanfeDoRascunho r={r} chave={aberto.xml.ok ? aberto.xml.chave : null} />
            </Drawer>
        </div>
    )
}

/** Na NF-e manual: escolher um produto do cadastro, a quantidade e o valor unitário, e acrescentar à nota (os tributos entram à mão). */
function ItemDoCadastro({ aoAcrescentar, ocupado }: { aoAcrescentar: (i: { productId: string; quantidade: number; valorUnitario: number }) => void; ocupado: boolean }) {
    const [produtos, setProdutos] = useState<ProdutoDoCadastro[] | null>(null)
    const [item, setItem] = useState<{ productId: string | null; quantidade: number | null; valorUnitario: number | null }>({ productId: null, quantidade: 1, valorUnitario: null })
    useEffect(() => { void chamar<{ produtos: ProdutoDoCadastro[] }>('/api/fiscal/nfe/manual').then((x) => setProdutos(x.ok ? x.dado.produtos : [])) }, [])
    const pronto = !!item.productId && (item.quantidade ?? 0) > 0 && item.valorUnitario !== null
    return (
        <Space wrap data-item-do-cadastro style={{ marginBottom: 12 }}>
            <Select showSearch optionFilterProp="label" style={{ width: 320 }} placeholder="Produto do cadastro" loading={produtos === null} value={item.productId ?? undefined}
                onChange={(v) => setItem((x) => ({ ...x, productId: v }))} options={(produtos ?? []).map((p) => ({ value: p.id, label: `${p.codigo ? `${p.codigo} · ` : ''}${p.nome}${p.unidade ? ` (${p.unidade})` : ''}` }))} />
            <InputNumber addonBefore="Qtd." min={0} precision={4} value={item.quantidade} onChange={(v) => setItem((x) => ({ ...x, quantidade: typeof v === 'number' ? v : null }))} />
            <InputNumber addonBefore="V. unit. (R$)" min={0} precision={2} value={item.valorUnitario} onChange={(v) => setItem((x) => ({ ...x, valorUnitario: typeof v === 'number' ? v : null }))} />
            <Button disabled={!pronto} loading={ocupado} icon={<FileAddOutlined />} onClick={() => { if (pronto) aoAcrescentar({ productId: item.productId as string, quantidade: item.quantidade as number, valorUnitario: item.valorUnitario as number }) }}>Acrescentar à nota</Button>
            <Text type="secondary">Os impostos do item entram à mão (base, alíquota e motivo), na coluna de cada tributo.</Text>
        </Space>
    )
}

// ── a lista ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function ListaDeNotasDeSaida({ rascunhos, podeEditar, aoAbrir, aoNova, aoNumeracao, carregando }: {
    rascunhos: RascunhoListadoNaTela[]; podeEditar: boolean; aoAbrir: (id: string) => void; aoNova: () => void; aoNumeracao: () => void; carregando: boolean
}) {
    const conta = (s: string) => rascunhos.filter((r) => r.situacao === s).length
    return (
        <Card size="small" title="NF-e de saída emitidas pelo sistema" extra={<Space>
            <Button onClick={aoNumeracao}>Numeração da NF-e</Button>
            <Tooltip title={podeEditar ? '' : 'Emitir NF-e exige permissão de edição no módulo Fiscal.'}><span><Button type="primary" icon={<FileAddOutlined />} disabled={!podeEditar} onClick={aoNova}>Nova NF-e</Button></span></Tooltip>
        </Space>}>
            <Row gutter={12} style={{ marginBottom: 12 }}>
                {[['RASCUNHO', 'Rascunhos'], ['PRONTA', 'Prontas para emitir'], ['EMITIDA', 'Emitidas (autorizadas ou canceladas)']].map(([s, t]) => (
                    <Col key={s} xs={24} md={8}><Card size="small"><Text type="secondary">{t}</Text><div style={{ fontSize: 20, fontWeight: 600 }}>{conta(s)}</div></Card></Col>
                ))}
            </Row>
            <Table size="small" rowKey="id" loading={carregando} dataSource={rascunhos} pagination={{ pageSize: 20 }} locale={{ emptyText: 'Nenhuma NF-e de saída ainda. Use "Nova NF-e" ou "Emitir NF-e" na venda.' }}
                onRow={(r) => ({ onClick: () => aoAbrir(r.id), style: { cursor: 'pointer' } })} columns={[
                    { title: 'Origem · pedidos', width: 220, render: (_, r) => <Space size={4} wrap><Tag color={r.origem === 'SELECAO' ? 'geekblue' : r.origem === 'MANUAL' ? 'purple' : 'default'}>{r.origem === 'SELECAO' ? 'por cliente' : r.origem === 'MANUAL' ? 'manual' : 'venda'}</Tag><span>{r.vendaCodigo ?? '—'}</span></Space> },
                    { title: 'Destinatário', render: (_, r) => r.destinatario ?? '—' },
                    { title: 'Total', align: 'right', width: 140, render: (_, r) => brl(r.valorTotal) },
                    { title: 'Situação', width: 200, render: (_, r) => { const s = ROTULO_DA_SITUACAO[r.notaSituacao ?? r.situacao] ?? { texto: r.situacao, cor: 'default' }; return <Space><Tag color={s.cor}>{s.texto}</Tag>{r.pendencias ? <Tag color="orange">{r.pendencias} pendência(s)</Tag> : null}</Space> } },
                    { title: 'Atualizado', width: 110, render: (_, r) => dataBr(r.atualizadoEm) },
                ]} />
        </Card>
    )
}

// ── o conjunto: lista, Nova NF-e, numeração e a tela ──────────────────────────────────────────────────────────────────────────────────────

export function NotasDeSaida({ podeEditar, vendaInicial, rascunhoInicial }: { podeEditar: boolean; vendaInicial?: string | null; rascunhoInicial?: string | null }) {
    const [rascunhos, setRascunhos] = useState<RascunhoListadoNaTela[]>([])
    const [carregando, setCarregando] = useState(true)
    const [erro, setErro] = useState<string | null>(null)
    const [aberto, setAberto] = useState<RascunhoAbertoNaTela | null>(null)
    const [nova, setNova] = useState<{ vendas: VendaParaNota[] | null; escolhida: string | null } | null>(null)
    const [numeracao, setNumeracao] = useState<{ serie: number | null; proximoNumero: number | null } | null>(null)

    const listar = useCallback(async () => {
        setCarregando(true)
        const x = await chamar<{ rascunhos: RascunhoListadoNaTela[] }>('/api/fiscal/nfe/rascunhos')
        setCarregando(false)
        if (!x.ok) { setErro(x.erro); return }
        setErro(null); setRascunhos(x.dado.rascunhos)
    }, [])
    const abrir = useCallback(async (id: string) => {
        const x = await chamar<RascunhoAbertoNaTela>(`/api/fiscal/nfe/rascunhos/${id}`)
        if (!x.ok) { setErro(x.erro); return }
        setAberto(x.dado)
    }, [])
    const criar = useCallback(async (saleId: string) => {
        const x = await chamar<RascunhoAbertoNaTela>('/api/fiscal/nfe/rascunhos', json('POST', { saleId }))
        if (!x.ok) { setErro(x.erro); return }
        setNova(null); setAberto(x.dado); void listar()
    }, [listar])

    useEffect(() => { void listar() }, [listar])
    // o "Emitir NF-e" da venda e do quadro de Pedidos abre a EMISSÃO POR CLIENTE já filtrada no cliente e no pedido (dono do produto, 30/12/2026)
    useEffect(() => { if (rascunhoInicial) void abrir(rascunhoInicial) }, [rascunhoInicial, abrir])

    const abrirNova = async () => {
        setNova({ vendas: null, escolhida: null })
        const x = await chamar<{ vendas: VendaParaNota[] }>('/api/fiscal/nfe/vendas')
        setNova({ vendas: x.ok ? x.dado.vendas : [], escolhida: null })
        if (!x.ok) setErro(x.erro)
    }
    const abrirNumeracao = async () => {
        const x = await chamar<{ serie: number | null; proximoNumero: number | null }>('/api/fiscal/nfe/numeracao')
        if (!x.ok) { setErro(x.erro); return }
        setNumeracao(x.dado)
    }
    const salvarNumeracao = async () => {
        if (!numeracao) return
        const x = await chamar<{ serie: number | null; proximoNumero: number | null }>('/api/fiscal/nfe/numeracao', json('PUT', numeracao))
        if (!x.ok) { setErro(x.erro); return }
        setNumeracao(null)
    }
    const opcoes = useMemo(() => (nova?.vendas ?? []).map((v) => ({ value: v.id, label: `${v.codigo ?? v.id.slice(0, 8)} · ${v.cliente ?? 'sem cliente'} · ${brl(v.valor)} · ${dataBr(v.data)}` })), [nova])

    return (
        <div style={{ padding: 12 }}>
            {erro && <Alert type="error" showIcon closable onClose={() => setErro(null)} message={erro} style={{ marginBottom: 12 }} />}
            {aberto
                ? <TelaDeEmissao aberto={aberto} podeEditar={podeEditar} aoMudar={(a) => { setAberto(a); void listar() }} aoFechar={() => { setAberto(null); void listar() }} aoNovaDaVenda={(id) => void criar(id)} />
                : <>
                    <EmissaoPorCliente podeEditar={podeEditar} vendaInicial={vendaInicial ?? null} aoAbrirNota={(a) => { setAberto(a as RascunhoAbertoNaTela); void listar() }} aoAbrirPorId={(id) => void abrir(id)} />
                    <ListaDeNotasDeSaida rascunhos={rascunhos} podeEditar={podeEditar} carregando={carregando} aoAbrir={(id) => void abrir(id)} aoNova={() => void abrirNova()} aoNumeracao={() => void abrirNumeracao()} />
                </>}
            <Modal open={!!nova} title="Nova NF-e — de qual venda?" okText="Montar o rascunho" cancelText="Cancelar" okButtonProps={{ disabled: !nova?.escolhida }} onCancel={() => setNova(null)} onOk={() => nova?.escolhida && void criar(nova.escolhida)}>
                <Text type="secondary">Os itens, os impostos e as parcelas vêm da venda efetivada (o que a formação de preço gravou).</Text>
                <Select showSearch optionFilterProp="label" style={{ width: '100%', marginTop: 12 }} loading={nova?.vendas === null} placeholder="Escolha a venda" value={nova?.escolhida ?? undefined} onChange={(v) => setNova((n) => (n ? { ...n, escolhida: v } : n))} options={opcoes} />
            </Modal>
            <Modal open={!!numeracao} title="Numeração da NF-e" okText="Salvar" cancelText="Cancelar" okButtonProps={{ disabled: !podeEditar }} onCancel={() => setNumeracao(null)} onOk={() => void salvarNumeracao()}>
                <Text type="secondary">Sem padrão: enquanto faltar, o rascunho mostra a pendência. O número definitivo é confirmado pela API de emissão.</Text>
                <Space style={{ marginTop: 12 }}>
                    <InputNumber disabled={!podeEditar} addonBefore="Série" min={0} max={999} precision={0} value={numeracao?.serie ?? null} onChange={(v) => setNumeracao((n) => (n ? { ...n, serie: v ?? null } : n))} />
                    <InputNumber disabled={!podeEditar} addonBefore="Próximo número" min={1} max={999999999} precision={0} value={numeracao?.proximoNumero ?? null} onChange={(v) => setNumeracao((n) => (n ? { ...n, proximoNumero: v ?? null } : n))} />
                </Space>
            </Modal>
        </div>
    )
}
