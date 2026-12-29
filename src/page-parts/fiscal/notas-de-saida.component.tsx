/**
 * FISCAL › NOTAS FISCAIS › SAÍDA (dono do produto, 29/12/2026): a lista das NF-e de saída do sistema (rascunho, pronta para emitir e, quando
 * a API de emissão entrar, autorizada e cancelada), o "Nova NF-e" (escolhe a venda de onde a nota sai) e a TELA DE EMISSÃO por seções, com as
 * pendências nomeadas, a pré-visualização do DANFE com a tarja e o XML do rascunho. Os impostos são os que a venda gravou; nada é recalculado
 * na tela (a regra é `src/utils/nfe/rascunho-da-nfe.ts`, montada no servidor). A nota não move o estoque (#649).
 *
 * Emitir: o emissor da empresa é o "não configurado" até a API ser contratada; o botão chama a rota e mostra a recusa nomeada.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Col, Descriptions, Drawer, Empty, Form, Input, InputNumber, Modal, Row, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { FileAddOutlined, FilePdfOutlined, FileTextOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons'
import type { EscolhasDoRascunho, Pendencia, RascunhoDaNfe, SecaoDaNota } from '@/utils/nfe/rascunho-da-nfe'
import { DanfeDoRascunho } from './danfe-rascunho.component'

const { Text } = Typography

export type RascunhoListadoNaTela = {
    id: string; saleId: string | null; vendaCodigo: string | null; situacao: string; valorTotal: number | null; destinatario: string | null
    pendencias: number; atualizadoEm: string; notaSaidaId: string | null; notaSituacao: string | null
}
export type RascunhoAbertoNaTela = RascunhoListadoNaTela & {
    rascunho: RascunhoDaNfe; lista: Pendencia[]; escolhas: EscolhasDoRascunho; xml: { ok: boolean; xml?: string; chave?: string; motivo?: string }
}
type VendaParaNota = { id: string; codigo: string | null; data: string | null; cliente: string | null; valor: number | null }

const brl = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`)
const dataBr = (v: string | null | undefined) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '—')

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

export function TelaDeEmissao({ aberto, podeEditar, aoMudar, aoFechar }: { aberto: RascunhoAbertoNaTela; podeEditar: boolean; aoMudar: (a: RascunhoAbertoNaTela) => void; aoFechar: () => void }) {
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
    const d = escolhas.destinatario ?? {}
    const setDest = (m: Partial<NonNullable<EscolhasDoRascunho['destinatario']>>) => setEscolhas((e) => ({ ...e, destinatario: { ...(e.destinatario ?? {}), ...m } }))
    const setTransp = (m: Partial<NonNullable<EscolhasDoRascunho['transportadora']>>) => setEscolhas((e) => ({ ...e, transportadora: { ...(e.transportadora ?? {}), ...m } }))
    const setVol = (m: Partial<NonNullable<EscolhasDoRascunho['volumes']>>) => setEscolhas((e) => ({ ...e, volumes: { ...(e.volumes ?? {}), ...m } }))
    const situacao = ROTULO_DA_SITUACAO[aberto.situacao] ?? { texto: aberto.situacao, cor: 'default' }

    return (
        <div data-tela-de-emissao>
            <Card size="small" style={{ marginBottom: 12 }} title={<Space wrap><span>NF-e de saída · venda {r.venda.codigo ?? '—'}</span><Tag color={situacao.cor}>{situacao.texto}</Tag></Space>}
                extra={<Space wrap>
                    <Button onClick={aoFechar}>Voltar à lista</Button>
                    <Button icon={<FilePdfOutlined />} onClick={() => setDanfe(true)}>DANFE (rascunho)</Button>
                    <Tooltip title={aberto.xml.ok ? 'XML no leiaute 4.00, não assinado' : aberto.xml.motivo}><span><Button icon={<FileTextOutlined />} disabled={!aberto.xml.ok} onClick={baixarXml}>XML do rascunho</Button></span></Tooltip>
                    {editavel && <Button icon={<ReloadOutlined />} loading={ocupado} onClick={() => mudar({ reler: true }, 'Cadastros relidos: emitente, destinatário, produtos e venda.')}>Reler cadastros</Button>}
                    {editavel && <Button type="primary" loading={ocupado} onClick={() => mudar({ escolhas }, 'Rascunho salvo.')}>Salvar</Button>}
                    {editavel && <Tooltip title={aberto.situacao === 'PRONTA' ? 'Envia ao emissor da empresa (API de emissão)' : 'Só a nota sem pendência é enviada'}><span><Button icon={<SendOutlined />} disabled={aberto.situacao !== 'PRONTA'} loading={ocupado} onClick={emitir}>Emitir NF-e</Button></span></Tooltip>}
                </Space>}>
                <Alert type="info" showIcon style={{ marginBottom: 8 }} message="Rascunho: nada é assinado nem enviado à SEFAZ nesta etapa"
                    description="Os impostos são os que a venda gravou na formação de preço (não são recalculados). A nota não move o estoque: a baixa é a finalização da produção em Pedidos. Quando a API de emissão for contratada, a nota autorizada alimenta o SPED." />
                {aviso && <Alert type={aviso.tipo} showIcon closable onClose={() => setAviso(null)} message={aviso.texto} style={{ marginBottom: 8 }} />}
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

            <Card size="small" title="4. Itens (produto acabado da venda)" style={{ marginBottom: 12 }}>
                <PendenciasDaSecao lista={aberto.lista} secao="Itens" />
                <Table size="small" rowKey="nItem" pagination={false} scroll={{ x: 900 }} dataSource={r.itens} columns={[
                    { title: '#', dataIndex: 'nItem', width: 40 }, { title: 'Código', dataIndex: 'cProd', width: 90 }, { title: 'Descrição', dataIndex: 'xProd' },
                    { title: 'NCM', width: 90, render: (_, i) => i.ncm ?? <Tag color="red">falta</Tag> }, { title: 'CFOP', width: 70, render: (_, i) => i.cfop ?? <Tag color="red">falta</Tag> },
                    { title: 'Un.', width: 50, render: (_, i) => i.uCom ?? '—' }, { title: 'Qtd.', width: 70, align: 'right', render: (_, i) => i.qCom.toLocaleString('pt-BR') },
                    { title: 'V. unit.', width: 110, align: 'right', render: (_, i) => brl(i.vUnCom) }, { title: 'Desconto', width: 100, align: 'right', render: (_, i) => brl(i.vDesc) },
                    { title: 'Frete', width: 100, align: 'right', render: (_, i) => brl(i.vFrete) }, { title: 'V. total', width: 120, align: 'right', render: (_, i) => brl(i.vProd) },
                ]} />
            </Card>

            <Card size="small" title="5. Impostos por item (lidos da venda)" style={{ marginBottom: 12 }}>
                <PendenciasDaSecao lista={aberto.lista} secao="Impostos" />
                <Table size="small" rowKey="nItem" pagination={false} scroll={{ x: 1100 }} dataSource={r.itens} columns={[
                    { title: '#', dataIndex: 'nItem', width: 40 },
                    { title: 'ICMS (CST · base · alíq. · valor)', render: (_, i) => !i.icms ? '—' : i.icms.grupo === 'ICMS00' ? `${i.icms.orig}${i.icms.cst} · ${brl(i.icms.vBC)} · ${pct(i.icms.pICMS)} · ${brl(i.icms.vICMS)}` : i.icms.grupo === 'ICMS40' ? `${i.icms.orig}${i.icms.cst} · não tributado` : `CSOSN ${i.icms.csosn}` },
                    { title: 'IPI', render: (_, i) => !i.ipi ? '—' : i.ipi.grupo === 'IPITrib' ? `${i.ipi.cst} · ${brl(i.ipi.vBC)} · ${pct(i.ipi.pIPI)} · ${brl(i.ipi.vIPI)}` : `${i.ipi.cst} · não tributado` },
                    { title: 'PIS', render: (_, i) => !i.pis ? '—' : i.pis.grupo === 'NT' ? `${i.pis.cst} · não tributado` : `${i.pis.cst} · ${brl(i.pis.vBC)} · ${pct(i.pis.p)} · ${brl(i.pis.v)}` },
                    { title: 'COFINS', render: (_, i) => !i.cofins ? '—' : i.cofins.grupo === 'NT' ? `${i.cofins.cst} · não tributado` : `${i.cofins.cst} · ${brl(i.cofins.vBC)} · ${pct(i.cofins.p)} · ${brl(i.cofins.v)}` },
                    { title: 'IBS', render: (_, i) => (i.ibscbs ? `${i.ibscbs.cst}/${i.ibscbs.cClassTrib} · ${brl(i.ibscbs.vBC)} · ${pct(i.ibscbs.pIBSUF)} · ${brl(i.ibscbs.vIBS)}` : '—') },
                    { title: 'CBS', render: (_, i) => (i.ibscbs ? `${pct(i.ibscbs.pCBS)} · ${brl(i.ibscbs.vCBS)}` : '—') },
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
                        <Table size="small" rowKey="nDup" pagination={false} dataSource={r.cobr?.dup ?? []} locale={{ emptyText: 'Sem parcelas lançadas na venda' }} columns={[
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
                <Button danger loading={ocupado} onClick={() => Modal.confirm({ title: 'Descartar este rascunho?', content: 'Descartar não apaga: o rascunho sai da lista e a venda pode gerar outro.', okText: 'Descartar', cancelText: 'Voltar', onOk: () => mudar({ descartar: true }, 'Rascunho descartado.') })}>Descartar rascunho</Button>
            </Space>}

            <Drawer open={danfe} onClose={() => setDanfe(false)} width={860} title="DANFE do rascunho" extra={<Button onClick={() => window.print()}>Imprimir / PDF</Button>} styles={{ body: { background: '#e5e7eb' } }}>
                <DanfeDoRascunho r={r} chave={aberto.xml.ok ? aberto.xml.chave : null} />
            </Drawer>
        </div>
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
                    { title: 'Venda', render: (_, r) => r.vendaCodigo ?? '—', width: 120 },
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
    useEffect(() => { if (vendaInicial && podeEditar) void criar(vendaInicial) }, [vendaInicial, podeEditar, criar])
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
                ? <TelaDeEmissao aberto={aberto} podeEditar={podeEditar} aoMudar={(a) => { setAberto(a); void listar() }} aoFechar={() => { setAberto(null); void listar() }} />
                : <ListaDeNotasDeSaida rascunhos={rascunhos} podeEditar={podeEditar} carregando={carregando} aoAbrir={(id) => void abrir(id)} aoNova={() => void abrirNova()} aoNumeracao={() => void abrirNumeracao()} />}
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
