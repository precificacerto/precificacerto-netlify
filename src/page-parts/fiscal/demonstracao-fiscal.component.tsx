/**
 * FISCAL — DEMONSTRAÇÃO DE TELAS (03/12/2026, dono do produto). Nada é gravado, assinado nem transmitido.
 *
 * O desenho vem da base de conhecimento do projeto: `REGRA_Tipologia_Produto_Fiscal_e_Entrada_por_XML.md` (a tipologia é o produto fiscal; a
 * entrada por XML), `REGRA_Creditos_em_Cascata_ICMS_depois_PIS_COFINS.md`, `REGRA_ICMS_ST_Sem_Credito.md`, a varredura fiscal do WVetro
 * (02/12/2026) e a conversa "WVetro - Fiscal" (provedor de emissão plugável, certificado A1, ciclo da nota, curadoria, SPED nativo).
 *
 * O que funciona de verdade, sem gravar: ler um XML de NF-e no navegador (emitente, itens, impostos, parcelas), converter o CFOP do
 * fornecedor para o de entrada pelo destino do item, calcular o crédito em cascata e o custo líquido, e casar o código do fornecedor com o
 * componente da tabela. A nota de saída é montada a partir das esquadrias orçadas, uma linha por tipologia.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Col, Descriptions, Empty, Form, Input, Row, Select, Space, Steps, Table, Tabs, Tag, Tooltip, Typography, Upload } from 'antd'
import { ExperimentOutlined, InboxOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import type { EsquadriaOrcada, MaterialDaConta } from '@/lib/atendimentos-ia/estoque-da-conta'
import { pedidosDaProducao, type PedidoDaProducao } from '@/page-parts/estoque/catalogo-da-conta.component'

const { Text } = Typography

export const AVISO_DO_FISCAL = 'Demonstração de tela: nada é gravado, assinado nem enviado à SEFAZ. Serve para desenharmos o fluxo fiscal antes de construir.'
export function FaixaDoFiscal() {
    return <Alert type="warning" showIcon icon={<ExperimentOutlined />} message={AVISO_DO_FISCAL} style={{ marginBottom: 12 }} />
}

const brl = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`)
const r2 = (v: number) => Math.round(v * 100) / 100

// ── Regras puras (testadas) ───────────────────────────────────────────────────────────────

/** Para onde vai o item comprado: decide o CFOP de entrada e o crédito. */
export type DestinoDoItem = 'industrializacao' | 'revenda' | 'uso_consumo'
export const ROTULO_DO_DESTINO: Record<DestinoDoItem, string> = { industrializacao: 'Insumo (industrialização)', revenda: 'Revenda', uso_consumo: 'Uso e consumo' }

/**
 * O CFOP de entrada a partir do CFOP de saída do fornecedor e do destino do item. 5xxx → 1xxx (dentro do estado), 6xxx → 2xxx (fora);
 * saída com ST (54xx) → 1401/1403 (2401/2403). Uso e consumo: 1556/2556 (com ST: 1407/2407). CFOP que não é de saída → nulo (vai à revisão).
 */
export function cfopDeEntrada(cfopFornecedor: string, destino: DestinoDoItem): string | null {
    const c = (cfopFornecedor ?? '').replace(/\D/g, '')
    if (c.length !== 4 || (c[0] !== '5' && c[0] !== '6')) return null
    const dentro = c[0] === '5' ? '1' : '2'
    const comSt = c.slice(1, 3) === '40'
    if (destino === 'uso_consumo') return `${dentro}${comSt ? '407' : '556'}`
    if (destino === 'industrializacao') return `${dentro}${comSt ? '401' : '101'}`
    return `${dentro}${comSt ? '403' : '102'}`
}

export type ValoresDoItem = { valorProdutos: number; desconto: number; frete: number; vIcms: number; vIcmsSt: number; vIpi: number }
export type CreditoDoItem = { valorPago: number; credIcms: number; credPisCofins: number; credIpi: number; creditoTotal: number; custoLiquido: number }

/**
 * O crédito do item comprado, na ordem da regra: 1º o ICMS próprio (o da nota); 2º PIS/COFINS sobre (mercadoria − desconto + frete − ICMS);
 * IPI fora da cascata. ICMS-ST nunca credita: fica no custo. Revenda não credita IPI; uso e consumo não credita nada (a confirmar com o
 * contador para PIS/COFINS). Custo líquido = valor pago − créditos.
 */
export function creditoDoItem(v: ValoresDoItem, destino: DestinoDoItem, pisCofinsPct = 9.25): CreditoDoItem {
    const mercadoria = v.valorProdutos - v.desconto + v.frete
    const valorPago = r2(mercadoria + v.vIpi + v.vIcmsSt)
    if (destino === 'uso_consumo') return { valorPago, credIcms: 0, credPisCofins: 0, credIpi: 0, creditoTotal: 0, custoLiquido: valorPago }
    const credIcms = r2(v.vIcms)
    const credPisCofins = r2((mercadoria - v.vIcms) * pisCofinsPct / 100)
    const credIpi = destino === 'industrializacao' ? r2(v.vIpi) : 0
    const creditoTotal = r2(credIcms + credPisCofins + credIpi)
    return { valorPago, credIcms, credPisCofins, credIpi, creditoTotal, custoLiquido: r2(valorPago - creditoTotal) }
}

export type ItemDaNfe = { numero: number; codigo: string; descricao: string; ncm: string; cfop: string; unidade: string; quantidade: number; valorUnitario: number } & ValoresDoItem & { pIcms: number | null }
export type ParcelaDaNfe = { numero: string; vencimento: string; valor: number }
export type NfeLida = {
    chave: string | null; numero: string; serie: string; emissao: string | null; naturezaOperacao: string
    emitente: { cnpj: string; nome: string; uf: string }; destinatario: { cnpj: string; nome: string }
    valorProdutos: number; valorNota: number; valorIcmsSt: number; itens: ItemDaNfe[]; parcelas: ParcelaDaNfe[]
}

const num = (s: string | null | undefined) => { const n = Number((s ?? '').trim()); return Number.isFinite(n) ? n : 0 }

/** Lê o XML de uma NF-e (nfeProc ou NFe) no navegador. Nulo quando o texto não é uma NF-e. Pura (DOMParser); testada. */
export function lerXmlDaNfe(texto: string): NfeLida | null {
    let doc: Document
    try { doc = new DOMParser().parseFromString(texto, 'application/xml') } catch { return null }
    if (doc.getElementsByTagName('parsererror').length > 0) return null
    const inf = doc.getElementsByTagName('infNFe')[0]
    if (!inf) return null
    const t = (pai: Element | Document | undefined, tag: string) => (pai ? pai.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '' : '')
    const ide = inf.getElementsByTagName('ide')[0]
    const emit = inf.getElementsByTagName('emit')[0]
    const dest = inf.getElementsByTagName('dest')[0]
    const tot = inf.getElementsByTagName('ICMSTot')[0]
    const itens: ItemDaNfe[] = Array.from(inf.getElementsByTagName('det')).map((det, i) => {
        const prod = det.getElementsByTagName('prod')[0]
        const imp = det.getElementsByTagName('imposto')[0]
        const icms = imp?.getElementsByTagName('ICMS')[0]
        const ipi = imp?.getElementsByTagName('IPI')[0]
        const pIcms = t(icms, 'pICMS')
        return {
            numero: Number(det.getAttribute('nItem') ?? i + 1),
            codigo: t(prod, 'cProd'), descricao: t(prod, 'xProd'), ncm: t(prod, 'NCM'), cfop: t(prod, 'CFOP'), unidade: t(prod, 'uCom'),
            quantidade: num(t(prod, 'qCom')), valorUnitario: num(t(prod, 'vUnCom')), valorProdutos: num(t(prod, 'vProd')),
            desconto: num(t(prod, 'vDesc')), frete: num(t(prod, 'vFrete')),
            vIcms: num(t(icms, 'vICMS')), vIcmsSt: num(t(icms, 'vICMSST')), vIpi: num(t(ipi, 'vIPI')), pIcms: pIcms === '' ? null : num(pIcms),
        }
    })
    const parcelas: ParcelaDaNfe[] = Array.from(inf.getElementsByTagName('dup')).map((d) => ({ numero: t(d, 'nDup'), vencimento: t(d, 'dVenc'), valor: num(t(d, 'vDup')) }))
    const id = inf.getAttribute('Id') ?? ''
    return {
        chave: /^NFe\d{44}$/.test(id) ? id.slice(3) : null,
        numero: t(ide, 'nNF'), serie: t(ide, 'serie'), emissao: t(ide, 'dhEmi') || t(ide, 'dEmi') || null, naturezaOperacao: t(ide, 'natOp'),
        emitente: { cnpj: t(emit, 'CNPJ') || t(emit, 'CPF'), nome: t(emit, 'xNome'), uf: t(emit?.getElementsByTagName('enderEmit')[0], 'UF') },
        destinatario: { cnpj: t(dest, 'CNPJ') || t(dest, 'CPF'), nome: t(dest, 'xNome') },
        valorProdutos: num(t(tot, 'vProd')), valorNota: num(t(tot, 'vNF')), valorIcmsSt: num(t(tot, 'vST')), itens, parcelas,
    }
}

/** NCM da esquadria pela família (o material); nulo quando a família não tem um NCM único (madeira: 4418.10 janela, 4418.20 porta). */
export function ncmDaFamilia(familia: string | null): string | null {
    const f = (familia ?? '').toUpperCase()
    if (f.includes('PVC')) return '39252000'
    if (f.includes('ALUM')) return '76101000'
    return null
}

/** A descrição da linha da nota de saída: código da tipologia + L × A + cor + vidro (a tipologia é o produto fiscal). */
export function descricaoDaLinha(e: Pick<EsquadriaOrcada, 'tipologia' | 'larguraMm' | 'alturaMm' | 'cor' | 'vidro'>): string {
    const medida = e.larguraMm && e.alturaMm ? `${e.larguraMm} × ${e.alturaMm} mm` : null
    return [e.tipologia ?? 'TIPOLOGIA SEM CÓDIGO', medida, e.cor, e.vidro ? (/^vidro\b/i.test(e.vidro.trim()) ? e.vidro.trim() : `vidro ${e.vidro.trim()}`) : null].filter(Boolean).join(' · ')
}

// ── Notas fiscais ─────────────────────────────────────────────────────────────────────────

const ETAPAS_DA_SAIDA = ['Rascunho', 'Validação interna', 'Enviada ao provedor', 'Autorizada pela SEFAZ']

function NotaDeSaida() {
    const [esquadrias, setEsquadrias] = useState<EsquadriaOrcada[] | null>(null)
    const [pedidoId, setPedidoId] = useState<string | null>(null)
    useEffect(() => {
        fetch('/api/estoque/produtos/producao').then((r) => (r.ok ? r.json() : { esquadrias: [] as EsquadriaOrcada[] })).then((d: { esquadrias?: EsquadriaOrcada[] }) => setEsquadrias(d.esquadrias ?? [])).catch(() => setEsquadrias([]))
    }, [])
    const pedidos: PedidoDaProducao[] = useMemo(() => pedidosDaProducao(esquadrias ?? []), [esquadrias])
    const pedido = pedidos.find((p) => p.id === pedidoId) ?? null
    const linhas = (pedido?.itens ?? []).map((e, i) => ({
        key: e.id, n: i + 1, descricao: descricaoDaLinha(e), ncm: ncmDaFamilia(e.familia), cfop: '5101', unidade: 'UN', quantidade: e.quantidade,
        valor: e.valorVenda,
    }))
    return (
        <>
            <Card size="small" title="Emitir nota de uma venda" style={{ marginBottom: 12 }}>
                <Space wrap>
                    <Select style={{ minWidth: 340 }} placeholder={esquadrias === null ? 'Carregando…' : 'Escolha o pedido (orçamento)'} value={pedidoId ?? undefined} onChange={setPedidoId}
                        options={pedidos.map((p) => ({ value: p.id, label: `${p.numero} · ${p.cliente ?? 'sem cliente'} · ${p.unidades} un.` }))} />
                    <Tooltip title="Demonstração: a emissão real passa pelo provedor (Focus NFe, NFE.io, PlugNotas…) com o certificado A1 da empresa.">
                        <Button type="primary" disabled>Validar e enviar</Button>
                    </Tooltip>
                </Space>
                <Alert type="info" showIcon style={{ marginTop: 12 }} message="Pelo WhatsApp, o agente fiscal monta a nota e espera o &quot;confirmo&quot; de quem pode emitir"
                    description="Sem a confirmação manual a nota fica em rascunho; o agente não decide tributação, aplica as regras e os cadastros. Veja Conectividade I.A. › Agentes e setores." />
                <Steps size="small" current={pedido ? 0 : -1} style={{ marginTop: 16 }} items={ETAPAS_DA_SAIDA.map((t) => ({ title: t }))} />
            </Card>
            {pedido && (
                <Card size="small" title={`Rascunho da nota — pedido ${pedido.numero}`} extra={<Tag>Modelo 55 · Série 1</Tag>} style={{ marginBottom: 12 }}>
                    <Text type="secondary">Cada esquadria sai como produto acabado, por unidade, com o NCM da família. A metragem pode ir nas informações complementares. CST/CSOSN e alíquotas vêm das regras tributárias (NCM × regime da empresa × UF de destino × tipo de cliente).</Text>
                    <Table size="small" style={{ marginTop: 8 }} tableLayout="fixed" pagination={false} dataSource={linhas} columns={[
                        { title: '#', dataIndex: 'n', width: 48 },
                        { title: 'Descrição', dataIndex: 'descricao' },
                        { title: 'NCM', dataIndex: 'ncm', width: 110, render: (v: string | null) => v ?? <Tag color="red">a definir</Tag> },
                        { title: 'CFOP', dataIndex: 'cfop', width: 80 },
                        { title: 'Un.', dataIndex: 'unidade', width: 60 },
                        { title: 'Qtd.', dataIndex: 'quantidade', width: 70, render: (v: number | null) => v ?? '—' },
                        { title: 'Valor', dataIndex: 'valor', width: 140, align: 'right', render: (v: number | null) => (v === null ? <Tag color="orange">não precificado</Tag> : brl(v)) },
                    ]} />
                    <Space wrap style={{ marginTop: 12 }}>
                        {['DANFE (PDF)', 'XML autorizado', 'Carta de correção', 'Cancelar', 'Inutilizar numeração'].map((a) => <Button key={a} disabled>{a}</Button>)}
                    </Space>
                </Card>
            )}
            <Card size="small" title="Notas emitidas">
                <Row gutter={12} style={{ marginBottom: 12 }}>
                    {['Rascunho', 'Pendentes', 'Autorizadas', 'Rejeitadas', 'Canceladas', 'Inutilizadas'].map((s) => (
                        <Col key={s} xs={12} md={4}><Card size="small"><Text type="secondary">{s}</Text><div style={{ fontSize: 20, fontWeight: 600 }}>0</div></Card></Col>
                    ))}
                </Row>
                <Empty description="Nenhuma nota emitida pelo sistema ainda. Depois de autorizada, a nota trava para edição, como no fluxo Orçamento → Pedido → Venda." />
            </Card>
        </>
    )
}

function NotaDeEntrada() {
    const [nota, setNota] = useState<NfeLida | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [txt, setTxt] = useState<{ nome: string; linhas: number; registros: Record<string, number> } | null>(null)
    const [destinos, setDestinos] = useState<Record<number, DestinoDoItem>>({})
    const [materiais, setMateriais] = useState<MaterialDaConta[]>([])
    useEffect(() => {
        fetch('/api/estoque/materiais').then((r) => (r.ok ? r.json() : { materiais: [] as MaterialDaConta[] })).then((d: { materiais?: MaterialDaConta[] }) => setMateriais(d.materiais ?? [])).catch(() => setMateriais([]))
    }, [])
    const porCodigo = useMemo(() => new Map(materiais.map((m) => [m.codigoFornecedor.trim().toUpperCase(), m])), [materiais])

    const receber = (arquivo: File) => {
        setErro(null)
        arquivo.text().then((texto) => {
            if (/\.txt$/i.test(arquivo.name)) {
                const linhas = texto.split(/\r?\n/).filter((l) => l.trim() !== '')
                const registros: Record<string, number> = {}
                for (const l of linhas) { const r = l.split('|')[1]; if (r) registros[r] = (registros[r] ?? 0) + 1 }
                setTxt({ nome: arquivo.name, linhas: linhas.length, registros }); setNota(null); return
            }
            const lida = lerXmlDaNfe(texto)
            if (!lida) { setErro(`${arquivo.name} não é um XML de NF-e (não achei o infNFe).`); setNota(null); return }
            setNota(lida); setTxt(null); setDestinos({})
        }).catch(() => setErro(`Não consegui ler ${arquivo.name}.`))
        return false
    }

    const linhas = (nota?.itens ?? []).map((it) => {
        const destino = destinos[it.numero] ?? 'industrializacao'
        const componente = porCodigo.get(it.codigo.trim().toUpperCase()) ?? null
        return { key: it.numero, it, destino, componente, cfopEntrada: cfopDeEntrada(it.cfop, destino), credito: creditoDoItem(it, destino) }
    })
    const pendencias = linhas.filter((l) => !l.componente || !l.cfopEntrada).length

    return (
        <>
            <Card size="small" title="Receber nota (XML ou TXT)" style={{ marginBottom: 12 }}>
                <Upload.Dragger accept=".xml,.txt" multiple={false} showUploadList={false} beforeUpload={receber}>
                    <p className="ant-upload-drag-icon"><InboxOutlined /></p>
                    <p>Arraste o XML da NF-e do fornecedor (ou um TXT) — é lido só no seu navegador</p>
                    <p style={{ color: '#888' }}>Na versão real: download automático da SEFAZ pelo certificado (manifestação do destinatário), e-mail ou upload.</p>
                </Upload.Dragger>
                {erro && <Alert type="error" showIcon message={erro} style={{ marginTop: 12 }} />}
            </Card>
            {txt && (
                <Card size="small" title={`TXT recebido: ${txt.nome}`} style={{ marginBottom: 12 }}>
                    <Text>{txt.linhas} linhas. Registros (pelo campo entre os dois primeiros &quot;|&quot;):</Text>
                    <div style={{ marginTop: 8 }}>{Object.entries(txt.registros).slice(0, 60).map(([r, n]) => <Tag key={r}>{r}: {n}</Tag>)}</div>
                </Card>
            )}
            {nota && (
                <Card size="small" title={`NF-e ${nota.numero}/${nota.serie} — ${nota.emitente.nome}`} extra={pendencias > 0 ? <Tag color="orange">{pendencias} item(ns) na fila de revisão</Tag> : <Tag color="green">pronta para finalizar</Tag>} style={{ marginBottom: 12 }}>
                    <Descriptions size="small" column={{ xs: 1, md: 3 }} items={[
                        { key: 'e', label: 'Emitente', children: `${nota.emitente.nome} · ${nota.emitente.cnpj} · ${nota.emitente.uf}` },
                        { key: 'd', label: 'Emissão', children: nota.emissao?.slice(0, 10) ?? '—' },
                        { key: 'n', label: 'Natureza', children: nota.naturezaOperacao || '—' },
                        { key: 'p', label: 'Produtos', children: brl(nota.valorProdutos) },
                        { key: 's', label: 'ICMS-ST', children: brl(nota.valorIcmsSt) },
                        { key: 'v', label: 'Total da nota', children: brl(nota.valorNota) },
                        { key: 'c', label: 'Chave', children: nota.chave ?? '—', span: 3 },
                    ]} />
                    <Table size="small" style={{ marginTop: 12 }} tableLayout="fixed" pagination={false} dataSource={linhas} columns={[
                        { title: 'Cód. fornecedor', width: 120, render: (_, l) => l.it.codigo },
                        { title: 'Descrição', render: (_, l) => <>{l.it.descricao}<div><Text type="secondary">NCM {l.it.ncm} · {l.it.quantidade} {l.it.unidade}</Text></div></> },
                        { title: 'Componente', width: 170, render: (_, l) => (l.componente ? <>{l.componente.referencia ?? l.componente.codigoFornecedor}<div><Text type="secondary">{l.componente.fornecedor}</Text></div></> : <Tag color="orange">vincular</Tag>) },
                        { title: 'Destino', width: 190, render: (_, l) => <Select size="small" style={{ width: '100%' }} value={l.destino} onChange={(v: DestinoDoItem) => setDestinos((d) => ({ ...d, [l.it.numero]: v }))} options={(Object.keys(ROTULO_DO_DESTINO) as DestinoDoItem[]).map((k) => ({ value: k, label: ROTULO_DO_DESTINO[k] }))} /> },
                        { title: 'CFOP', width: 110, render: (_, l) => <>{l.it.cfop} → {l.cfopEntrada ?? <Tag color="red">revisar</Tag>}</> },
                        { title: 'Valor pago', width: 110, align: 'right', render: (_, l) => brl(l.credito.valorPago) },
                        { title: 'Créditos', width: 150, align: 'right', render: (_, l) => <Tooltip title={`ICMS ${brl(l.credito.credIcms)} · PIS/COFINS ${brl(l.credito.credPisCofins)} · IPI ${brl(l.credito.credIpi)}${l.it.vIcmsSt ? ` · ST ${brl(l.it.vIcmsSt)} sem crédito` : ''}`}>{brl(l.credito.creditoTotal)}</Tooltip> },
                        { title: 'Custo líquido', width: 120, align: 'right', render: (_, l) => <b>{brl(l.credito.custoLiquido)}</b> },
                    ]} />
                    <Row gutter={12} style={{ marginTop: 12 }}>
                        <Col xs={24} md={12}>
                            <Card size="small" title="Parcelas → contas a pagar e fluxo de caixa">
                                {nota.parcelas.length === 0 ? <Tag color="orange">nota sem parcelas: vai à revisão (condição do fornecedor ou pergunta)</Tag>
                                    : nota.parcelas.map((p) => <div key={p.numero}>{p.numero} · {p.vencimento.split('-').reverse().join('/')} · {brl(p.valor)}</div>)}
                            </Card>
                        </Col>
                        <Col xs={24} md={12}>
                            <Card size="small" title="Ao finalizar (versão real)">
                                Estoque (custo médio pelo custo líquido) · contas a pagar · fluxo de caixa · base do SPED (C100/C170). Registra quem aprovou e guarda o XML original.
                                <div style={{ marginTop: 8 }}><Button type="primary" disabled>Finalizar a nota</Button></div>
                            </Card>
                        </Col>
                    </Row>
                </Card>
            )}
            <Card size="small" title="Notas emitidas contra o CNPJ (SEFAZ)">
                <Empty description="Com o certificado A1 configurado, o provedor baixa as notas emitidas contra a empresa. Cada uma pede a manifestação: ciência, confirmação, desconhecimento ou operação não realizada." />
            </Card>
        </>
    )
}

export function NotasFiscaisDemonstracao() {
    return (
        <>
            <FaixaDoFiscal />
            <Tabs tabBarStyle={{ paddingInline: 16 }} items={[
                { key: 'saida', label: 'Saída (emissão)', children: <NotaDeSaida /> },
                { key: 'entrada', label: 'Entrada (recebimento)', children: <NotaDeEntrada /> },
            ]} />
        </>
    )
}

// ── SPED e arquivos ───────────────────────────────────────────────────────────────────────

export const OBRIGACOES = [
    { chave: 'efd-icms-ipi', nome: 'EFD ICMS/IPI (SPED Fiscal)', formato: 'TXT', blocos: '0 (cadastros), C (notas: C100/C170), H (inventário), K (produção e estoque), E (apuração — hoje com a contabilidade)', depende: 'notas de entrada curadas, notas de saída, estoque e a ficha técnica das tipologias (Bloco K: K230 produz a esquadria, K235 consome os insumos)' },
    { chave: 'efd-contribuicoes', nome: 'EFD-Contribuições (PIS/COFINS)', formato: 'TXT', blocos: '0, A, C, M (apuração), 1', depende: 'CST, base e crédito de PIS/COFINS por item (Lucro Real, não cumulativo)' },
    { chave: 'sintegra', nome: 'Sintegra', formato: 'TXT', blocos: '10, 11, 50, 54, 75, 90', depende: 'as mesmas notas, quando a UF ainda exigir' },
    { chave: 'xml-contador', nome: 'XMLs do período para o contador', formato: 'ZIP de XML', blocos: 'emitidas e recebidas, autorizadas e canceladas', depende: 'as notas guardadas com o XML original' },
] as const

export function SpedDemonstracao() {
    const [periodo, setPeriodo] = useState<string>(() => { const d = new Date(); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7) })
    return (
        <>
            <FaixaDoFiscal />
            <Card size="small" style={{ marginBottom: 12 }}>
                <Space wrap>
                    <Text>Período de apuração:</Text>
                    <Input type="month" value={periodo} onChange={(e) => setPeriodo(e.target.value)} style={{ width: 170 }} />
                    <Text type="secondary">O sistema gera o TXT no leiaute oficial; o contador valida, assina e transmite no PVA da Receita. O recibo volta para cá.</Text>
                </Space>
            </Card>
            <Row gutter={[12, 12]}>
                {OBRIGACOES.map((o) => (
                    <Col key={o.chave} xs={24} md={12}>
                        <Card size="small" title={o.nome} extra={<Tag>{o.formato}</Tag>}>
                            <div><Text type="secondary">Registros:</Text> {o.blocos}</div>
                            <div style={{ marginTop: 6 }}><Text type="secondary">Depende de:</Text> {o.depende}</div>
                            <Space style={{ marginTop: 12 }}><Button disabled>Gerar {o.formato}</Button><Button disabled>Validar antes de enviar</Button></Space>
                        </Card>
                    </Col>
                ))}
            </Row>
            <Card size="small" title="Histórico de arquivos e transmissões" style={{ marginTop: 12 }}>
                <Table size="small" tableLayout="fixed" pagination={false} dataSource={[]} locale={{ emptyText: 'Nenhum arquivo gerado ainda.' }} columns={[
                    { title: 'Período', width: 110 }, { title: 'Obrigação' }, { title: 'Gerado em', width: 150 }, { title: 'Por', width: 150 }, { title: 'Recibo de transmissão', width: 200 }, { title: 'Arquivo', width: 110 },
                ]} />
            </Card>
            <Alert style={{ marginTop: 12 }} type="info" showIcon message="Estoque operacional × estoque fiscal" description="As movimentações do dia (Estoque › Movimentações) e os registros do SPED (H e K) são cruzados antes de gerar o arquivo; divergência vira pendência nomeada, nunca ajuste silencioso." />
        </>
    )
}

// ── Configuração fiscal ───────────────────────────────────────────────────────────────────

/** Tributação por NCM lida do WVetro (02/12/2026, só leitura): ICMS de saída por UF. Referência para montar as regras, não regra aplicada. */
export const ICMS_POR_UF_DO_WVETRO = [
    { uf: 'RS', cst: '00', icms: 17 }, { uf: 'SC', cst: '00', icms: 12 }, { uf: 'SP', cst: '00', icms: 12 },
    { uf: 'RJ', cst: '00', icms: 12 }, { uf: 'MG', cst: '00', icms: 12 }, { uf: 'MS', cst: '00', icms: 12 },
]
export const CFOPS_DO_WVETRO: Array<{ bloco: string; cfops: string }> = [
    { bloco: 'Compras', cfops: '1101, 1102, 1111, 1113, 1117, 1122, 1126, 1401, 1403, 1556, 2101, 2102, 2401, 2403' },
    { bloco: 'Devoluções', cfops: '1201, 1202, 1410, 1411, 2201, 2202, 2410, 2411, 5201, 5202, 5410, 5411, 5412, 6201, 6202, 6410, 6411' },
    { bloco: 'Vendas', cfops: '5101, 5102, 5103, 5104, 5116, 5117, 5401, 5403, 5405, 6101, 6108, 6118, 6401, 6403' },
    { bloco: 'Remessas e outras', cfops: '1125, 1915, 1923, 1925, 1949, 5910, 5915, 5916, 5922, 5923, 5949, 6901, 6903, 6910, 6915, 6949' },
]
export const PROVEDORES = ['Focus NFe', 'NFE.io', 'PlugNotas (TecnoSpeed)', 'Nuvem Fiscal']

function Empresa() {
    return (
        <Form layout="vertical" disabled>
            <Row gutter={12}>
                {[['Razão social', 24, 12], ['CNPJ', 12, 6], ['Inscrição estadual', 12, 6], ['Inscrição municipal', 12, 6], ['CNAE', 12, 6], ['Endereço (com código IBGE do município)', 24, 12], ['Série da NF-e', 12, 4], ['Próximo número', 12, 4]].map(([r, xs, md]) => (
                    <Col key={String(r)} xs={Number(xs)} md={Number(md)}><Form.Item label={r}><Input /></Form.Item></Col>
                ))}
                <Col xs={12} md={6}><Form.Item label="Regime (CRT)"><Select options={['Simples Nacional', 'Simples — excesso de sublimite', 'Regime normal (Lucro Presumido)', 'Regime normal (Lucro Real)'].map((v) => ({ value: v, label: v }))} /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item label="Ambiente"><Select options={[{ value: 'h', label: 'Homologação (testes)' }, { value: 'p', label: 'Produção' }]} /></Form.Item></Col>
            </Row>
            <Alert type="info" showIcon message="O regime é da empresa, não da tipologia" description="A tipologia guarda o que é do produto (NCM, CEST, origem, tipo de item do SPED, unidade, classificação IBS/CBS); CST, alíquotas e crédito saem das regras pelo regime daqui. Toda empresa começa em homologação." />
        </Form>
    )
}

function Certificado() {
    const [arquivo, setArquivo] = useState<string | null>(null)
    return (
        <>
            <Alert type="info" showIcon icon={<SafetyCertificateOutlined />} style={{ marginBottom: 12 }} message="Certificado digital e-CNPJ tipo A1 (arquivo .pfx, validade de 1 ano)"
                description="O A3 (token ou cartão) não funciona num sistema na nuvem. Na versão real, o arquivo e a senha vão para o provedor de emissão, a senha nunca fica em texto aberto, e o sistema avisa 30 dias antes do vencimento." />
            <Upload.Dragger accept=".pfx,.p12" multiple={false} showUploadList={false} beforeUpload={(f) => { setArquivo(f.name); return false }}>
                <p className="ant-upload-drag-icon"><SafetyCertificateOutlined /></p>
                <p>{arquivo ? `Selecionado: ${arquivo} (não foi enviado — demonstração)` : 'Arraste o certificado A1 (.pfx)'}</p>
            </Upload.Dragger>
            <Form layout="vertical" disabled style={{ marginTop: 12 }}>
                <Row gutter={12}>
                    <Col xs={24} md={8}><Form.Item label="Senha do certificado"><Input.Password /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item label="Titular (CNPJ)"><Input placeholder="lido do certificado" /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item label="Válido até"><Input placeholder="lido do certificado" /></Form.Item></Col>
                </Row>
            </Form>
            <Text type="secondary">Referência: no WVetro, o certificado da Esquadrias De Paula está válido até 22/07/2027 (lido em 02/12/2026).</Text>
        </>
    )
}

function Provedor() {
    return (
        <Form layout="vertical" disabled>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Sistema neutro, provedor plugável" description="O Precifica Certo monta a nota no formato próprio; um adaptador traduz para o provedor escolhido. O provedor assina, fala com a SEFAZ, cuida de contingência, leiaute, DANFE e cancelamento. O conteúdo fiscal (CFOP, CST, alíquotas, crédito) continua sendo do sistema." />
            <Row gutter={12}>
                <Col xs={24} md={8}><Form.Item label="Provedor"><Select options={PROVEDORES.map((p) => ({ value: p, label: p }))} /></Form.Item></Col>
                <Col xs={24} md={8}><Form.Item label="Token da API"><Input.Password /></Form.Item></Col>
                <Col xs={24} md={8}><Form.Item label="Aviso automático (webhook)"><Input value="/api/fiscal/retorno-do-provedor" readOnly /></Form.Item></Col>
            </Row>
            <Text type="secondary">Cada nota leva um código único de envio, para que uma falha de rede não gere a mesma nota duas vezes.</Text>
        </Form>
    )
}

function Regras() {
    return (
        <>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Regras tributárias: NCM × UF de destino × tipo de cliente × operação"
                description="Cada combinação devolve CFOP, CST/CSOSN, ICMS (alíquota, redução, ST/MVA, FCP, DIFAL), IPI, PIS/COFINS, IBS/CBS (CST e classificação) e cBenef. Todo valor é editável na nota, e a alteração fica registrada." />
            <Table size="small" tableLayout="fixed" pagination={false} rowKey="uf" dataSource={ICMS_POR_UF_DO_WVETRO} title={() => 'Referência lida do WVetro (02/12/2026): NCM 3925.20.00, saída, CST 00'} columns={[
                { title: 'UF de destino', dataIndex: 'uf', width: 120 }, { title: 'CST', dataIndex: 'cst', width: 80 }, { title: '% ICMS', dataIndex: 'icms', render: (v: number) => pct(v) },
                { title: 'IPI / PIS / COFINS / IBS / CBS', render: () => <Tag>a configurar</Tag> },
            ]} />
            <Table size="small" style={{ marginTop: 12 }} tableLayout="fixed" pagination={false} rowKey="bloco" dataSource={CFOPS_DO_WVETRO} title={() => 'Naturezas de operação (CFOP) cadastradas no WVetro'} columns={[
                { title: 'Bloco', dataIndex: 'bloco', width: 160 }, { title: 'CFOPs', dataIndex: 'cfops' },
            ]} />
            <Alert style={{ marginTop: 12 }} type="warning" showIcon message="A revisar com o contador" description="No WVetro a empresa é Lucro Real, mas a maior parte dos CFOPs está com CSOSN (101/900) e PIS/COFINS em CST 49 — herança do Simples. Também a definir: instalação na mesma nota ou NFS-e separada, e ICMS-ST (CEST) para esses NCMs. IBS/CBS ainda não configurado." />
        </>
    )
}

function Contador() {
    return (
        <Form layout="vertical" disabled>
            <Row gutter={12}>
                {['Nome', 'CRC', 'CPF/CNPJ', 'E-mail para envio dos XMLs', 'Telefone'].map((r) => <Col key={r} xs={24} md={8}><Form.Item label={r}><Input /></Form.Item></Col>)}
            </Row>
            <Text type="secondary">O contador recebe os XMLs do período e os TXT do SPED, e devolve o recibo de transmissão.</Text>
        </Form>
    )
}

export function ConfiguracaoFiscalDemonstracao() {
    return (
        <>
            <FaixaDoFiscal />
            <Tabs tabBarStyle={{ paddingInline: 16 }} items={[
                { key: 'empresa', label: 'Empresa', children: <Empresa /> },
                { key: 'certificado', label: 'Certificado digital', children: <Certificado /> },
                { key: 'provedor', label: 'Provedor de emissão', children: <Provedor /> },
                { key: 'regras', label: 'Regras tributárias e CFOP', children: <Regras /> },
                { key: 'contador', label: 'Contador', children: <Contador /> },
            ]} />
        </>
    )
}
