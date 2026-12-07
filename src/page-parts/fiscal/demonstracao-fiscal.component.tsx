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
import { Alert, Button, Card, Col, Descriptions, Drawer, Empty, Form, Input, InputNumber, Row, Select, Space, Steps, Switch, Table, Tabs, Tag, Tooltip, Typography, Upload } from 'antd'
import { ExperimentOutlined, InboxOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import type { EsquadriaOrcada, MaterialDaConta } from '@/lib/atendimentos-ia/estoque-da-conta'
import { pedidosDaProducao, type PedidoDaProducao } from '@/page-parts/estoque/catalogo-da-conta.component'
import {
    OPERACOES, FORMAS_DE_PAGAMENTO, REGISTROS_DO_SPED, calcularImpostos, cfopDaOperacao, gerarDuplicatas, lerXmlDoCte, montarNfe, pendenciasDaNota, regraDaLinha,
    type ChaveDaOperacao, type CteLido, type DestinatarioDaNota, type ItemDaNota, type RegraTributaria,
} from './regras-fiscais'
import { gravarFiscal, useEstadoFiscal, type ComplementoFiscal, type EmpresaEmitente, type Obra } from './estado-fiscal'
import { useCustomers } from '@/hooks/use-data.hooks'
import type { Customer } from '@/supabase/types'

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
    // porta de madeira: 4418.21.00, como na NF 116 (a porta em HDF saiu com 4411.14.90, o NCM da chapa — a confirmar com o contador)
    if (f.includes('PORTA')) return '44182100'
    return null
}

/** A descrição da linha da nota de saída: código da tipologia + L × A + cor + vidro (a tipologia é o produto fiscal). */
export function descricaoDaLinha(e: Pick<EsquadriaOrcada, 'tipologia' | 'larguraMm' | 'alturaMm' | 'cor' | 'vidro'>): string {
    const medida = e.larguraMm && e.alturaMm ? `${e.larguraMm} × ${e.alturaMm} mm` : null
    return [e.tipologia ?? 'TIPOLOGIA SEM CÓDIGO', medida, e.cor, e.vidro ? (/^vidro\b/i.test(e.vidro.trim()) ? e.vidro.trim() : `vidro ${e.vidro.trim()}`) : null].filter(Boolean).join(' · ')
}

// ── Cliente fiscal, empresas emitentes e impostos da linha (03/12/2026; gabarito: as notas da Kumer) ────────────────────

const so = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')
/** CPF válido pelos dígitos verificadores (pura; testada). */
export function cpfValido(v: string | null | undefined): boolean {
    const d = so(v)
    if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
    const dv = (n: number) => { let t = 0; for (let i = 0; i < n; i++) t += Number(d[i]) * (n + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r }
    return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}
/** CNPJ válido pelos dígitos verificadores (pura; testada). */
export function cnpjValido(v: string | null | undefined): boolean {
    const d = so(v)
    if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
    const dv = (n: number) => { const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const t = pesos.reduce((a, p, i) => a + Number(d[i]) * p, 0); const r = t % 11; return r < 2 ? 0 : 11 - r }
    return dv(12) === Number(d[12]) && dv(13) === Number(d[13])
}

export type ClienteFiscal = Pick<Customer, 'name' | 'document' | 'is_pj' | 'email' | 'street' | 'number' | 'neighborhood' | 'cep' | 'city' | 'state_code' | 'ie' | 'is_icms_contributor'>

/** O indicador de IE do destinatário: o do complemento fiscal; sem ele, o do cadastro (contribuinte sim → 1); sem nenhum → nulo (pendência). */
export function indicadorDeIe(c: ClienteFiscal, extra?: ComplementoFiscal): 1 | 2 | 9 | null {
    if (extra?.indIEDest) return extra.indIEDest
    if (c.is_icms_contributor === true) return 1
    return null
}

/**
 * O que falta para o cliente ser destinatário da NF-e (`REGRA_Cliente_Fiscal_e_Apelido_do_Pedido.md`). O indicador de IE com três opções e o código
 * IBGE vêm do complemento fiscal (campos novos; na demonstração, guardados só nesta aba). Pura; testada.
 */
export function pendenciasDoCliente(c: ClienteFiscal, extra?: ComplementoFiscal): string[] {
    const p: string[] = []
    const doc = so(c.document)
    if (!doc) p.push(c.is_pj ? 'CNPJ' : 'CPF')
    else if (c.is_pj ? !cnpjValido(doc) : !cpfValido(doc)) p.push(`${c.is_pj ? 'CNPJ' : 'CPF'} inválido`)
    if (!c.name?.trim()) p.push(c.is_pj ? 'razão social' : 'nome completo')
    const ind = indicadorDeIe(c, extra)
    if (!ind) p.push('indicador de IE (contribuinte, isento ou não contribuinte)')
    if (ind === 1 && !c.ie?.trim()) p.push('inscrição estadual (é contribuinte)')
    for (const [campo, rotulo] of [['street', 'logradouro'], ['number', 'número'], ['neighborhood', 'bairro'], ['cep', 'CEP'], ['city', 'município'], ['state_code', 'UF']] as const) {
        if (!String(c[campo] ?? '').trim()) p.push(rotulo)
    }
    if (!/^\d{7}$/.test(extra?.cMun ?? '')) p.push('código IBGE do município (7 dígitos)')
    if (!(extra?.emails ?? c.email ?? '').trim()) p.push('e-mail para o XML e o DANFE')
    return p
}

/** Qual empresa vende a esquadria, pela família (regra a confirmar pelo PO): porta é revenda da Comércio; o resto é produção da Esquadrias. */
export function empresaPadraoDaLinha(familia: string | null): EmpresaEmitente['chave'] {
    return /PORTA/i.test(familia ?? '') ? 'comercio' : 'esquadrias'
}

/** O texto legal que a nota leva, pelo regime do emitente; e o CNO da obra quando houver. Pura; testada. */
export function informacoesAdicionais(simples: boolean, cno: string | null): string[] {
    const t: string[] = []
    if (simples) t.push('Documento emitido por ME ou EPP optante pelo Simples Nacional. Não gera direito a crédito fiscal de IPI.')
    if (cno?.trim()) t.push(`CNO da obra: ${cno.trim()}`)
    return t
}

/** Monta o destinatário no leiaute a partir do cadastro + complemento fiscal; nulo sem cliente. */
function destinatarioDe(c: Customer | null, extra: ComplementoFiscal | undefined): DestinatarioDaNota | null {
    if (!c) return null
    return {
        cpfCnpj: c.document ?? '', nome: c.name, indIEDest: indicadorDeIe(c, extra) ?? 9, ie: c.ie ?? null, email: (extra?.emails ?? c.email) || null,
        xLgr: c.street ?? '', nro: c.number ?? '', xBairro: c.neighborhood ?? '', cMun: extra?.cMun || null, xMun: c.city ?? '', uf: (c.state_code ?? '').toUpperCase(), cep: c.cep ?? '',
    }
}

// ── Notas fiscais ─────────────────────────────────────────────────────────────────────────

const ETAPAS_DA_SAIDA = ['Rascunho', 'Validação interna', 'Resumo ao responsável', 'Confirmação manual', 'Enviada ao provedor', 'Autorizada pela SEFAZ']

function NotaDeSaida() {
    const fiscal = useEstadoFiscal()
    const [esquadrias, setEsquadrias] = useState<EsquadriaOrcada[] | null>(null)
    const [pedidoId, setPedidoId] = useState<string | null>(null)
    const [clienteId, setClienteId] = useState<string | null>(null)
    const [obraId, setObraId] = useState<string | null>(null)
    const [operacao, setOperacao] = useState<ChaveDaOperacao>('venda_producao')
    const [refNFe, setRefNFe] = useState('')
    const [empresaDa, setEmpresaDa] = useState<Record<string, EmpresaEmitente['chave']>>({})
    const [frete, setFrete] = useState<{ modFrete: 0 | 1 | 9; placa: string; uf: string; qVol: number; pesoB: number; pesoL: number }>({ modFrete: 0, placa: '', uf: 'RS', qVol: 1, pesoB: 0, pesoL: 0 })
    const [pagamento, setPagamento] = useState<{ tPag: string; parcelas: number; primeiro: string }>({ tPag: '15', parcelas: 1, primeiro: '' })
    const [indPres, setIndPres] = useState(9)
    const [verLeiaute, setVerLeiaute] = useState<string | null>(null)
    const { data: clientes } = useCustomers()
    useEffect(() => {
        fetch('/api/estoque/produtos/producao').then((r) => (r.ok ? r.json() : { esquadrias: [] as EsquadriaOrcada[] })).then((d: { esquadrias?: EsquadriaOrcada[] }) => setEsquadrias(d.esquadrias ?? [])).catch(() => setEsquadrias([]))
    }, [])
    const pedidos: PedidoDaProducao[] = useMemo(() => pedidosDaProducao(esquadrias ?? []), [esquadrias])
    const pedido = pedidos.find((p) => p.id === pedidoId) ?? null
    const lista = (clientes ?? []) as Customer[]
    const cliente = lista.find((c) => c.id === clienteId) ?? null
    const extra = cliente ? fiscal.clientes[cliente.id] : undefined
    const pendCliente = cliente ? pendenciasDoCliente(cliente, extra) : null
    const destinatario = destinatarioDe(cliente, extra)
    const obra = (extra?.obras ?? []).find((o) => o.id === obraId) ?? null
    const op = OPERACOES.find((o) => o.chave === operacao)!
    const tipoCliente = destinatario?.indIEDest === 1 ? 'contribuinte' : 'nao_contribuinte'
    const consumidorFinal = extra?.consumidorFinal ?? destinatario?.indIEDest !== 1

    const notas = fiscal.empresas.map((emp) => {
        const simples = emp.crt === 1
        const itens: Array<ItemDaNota & { key: string }> = (pedido?.itens ?? []).filter((e) => (empresaDa[e.id] ?? empresaPadraoDaLinha(e.familia)) === emp.chave).map((e) => {
            const ncm = ncmDaFamilia(e.familia)
            const regra = regraDaLinha(fiscal.regras, ncm, destinatario?.uf || null, tipoCliente, operacao)
            const valor = e.valorVenda ?? 0
            const qtd = e.quantidade ?? 1
            const cfop = cfopDaOperacao(emp.chave === 'comercio' && op.chave === 'venda_producao' ? OPERACOES[1] : op, emp.uf, destinatario?.uf) ?? '—'
            return {
                key: e.id, cProd: e.tipologia ?? 'SEM CODIGO', xProd: descricaoDaLinha(e), ncm, cest: null as string | null, cfop, qCom: qtd, vUnCom: r2(valor / qtd), vProd: valor, orig: 0, regra,
                impostos: calcularImpostos(valor, regra ?? fiscal.regras[0], { simples: simples || !regra, interestadualNaoContribuinte: !!destinatario && destinatario.uf !== emp.uf && tipoCliente === 'nao_contribuinte' }),
            }
        })
        const total = r2(itens.reduce((a, i) => a + i.vProd, 0))
        const nfe = montarNfe({
            emitente: { cnpj: emp.cnpj, nome: emp.nome, ie: emp.ie, crt: emp.crt, uf: emp.uf, serie: emp.serie }, destinatario: destinatario ?? destinatarioDe({ name: '', is_pj: false } as Customer, undefined)!,
            operacao: op, consumidorFinal, indPres, itens, entrega: obra ? { xLgr: obra.endereco, xMun: obra.xMun, uf: obra.uf } : null, modFrete: frete.modFrete,
            veiculo: frete.modFrete === 0 && frete.placa ? { placa: frete.placa, uf: frete.uf } : null, volumes: { qVol: frete.qVol, pesoB: frete.pesoB, pesoL: frete.pesoL },
            tPag: pagamento.tPag, duplicatas: pagamento.tPag === '15' ? gerarDuplicatas(total, pagamento.parcelas, pagamento.primeiro) : [],
            infCpl: informacoesAdicionais(simples, obra?.cno ?? null), refNFe: refNFe || null, autXML: fiscal.autXML, respTec: fiscal.respTec.cnpj ? fiscal.respTec : null, simples, csosn: emp.csosn,
        })
        const pend = [...(pendCliente ?? ['cliente fiscal']), ...pendenciasDaNota({ destinatario, itens, operacao: op, refNFe: refNFe || null, respTec: fiscal.respTec.cnpj ? fiscal.respTec : null, simples }), ...(emp.ie ? [] : [`IE da ${emp.nome}`])]
        return { emp, simples, itens, total, nfe, pendencias: [...new Set(pend)] }
    }).filter((n) => n.itens.length > 0)

    return (
        <>
            <Card size="small" title="Emitir nota de uma venda" style={{ marginBottom: 12 }}>
                <Space wrap>
                    <Select style={{ minWidth: 320 }} placeholder={esquadrias === null ? 'Carregando…' : 'Escolha o pedido (orçamento)'} value={pedidoId ?? undefined} onChange={setPedidoId}
                        options={pedidos.map((p) => ({ value: p.id, label: `${p.numero} · ${p.cliente ?? 'sem cliente'} · ${p.unidades} un.` }))} />
                    <Select style={{ minWidth: 300 }} value={operacao} onChange={setOperacao} options={OPERACOES.map((o) => ({ value: o.chave, label: `${o.rotulo} (${o.cfopInterno}/${o.cfopInterestadual})` }))} />
                    {op.exigeReferencia && <Input style={{ width: 380 }} placeholder="Chave da nota referenciada (44 dígitos)" value={refNFe} onChange={(e) => setRefNFe(e.target.value.replace(/\D/g, ''))} />}
                </Space>
                <Alert type="info" showIcon style={{ marginTop: 12 }} message="Pelo WhatsApp, o agente fiscal monta a nota e espera o &quot;confirmo&quot; de quem pode emitir"
                    description="Sem a confirmação manual a nota fica em rascunho; o agente não decide tributação, aplica as regras e os cadastros. Um pedido pode gerar uma nota por empresa emitente." />
                <Steps size="small" current={pedido ? 0 : -1} style={{ marginTop: 16 }} items={ETAPAS_DA_SAIDA.map((t) => ({ title: t }))} />
            </Card>
            {pedido && (
                <>
                    <Row gutter={12}>
                        <Col xs={24} md={12}>
                            <Card size="small" title="Destinatário — o cliente fiscal" style={{ marginBottom: 12 }}>
                                <div style={{ marginBottom: 8 }}><Text type="secondary">O nome do pedido é um apelido:</Text> <b>{pedido.cliente ?? 'sem nome'}</b>. <Text type="secondary">Ele aponta para um cliente fiscal (CPF/CNPJ). Complete o cadastro em Configuração fiscal › Clientes fiscais e obras.</Text></div>
                                <Select showSearch optionFilterProp="label" style={{ width: '100%' }} placeholder="Escolha o cliente fiscal" value={clienteId ?? undefined} onChange={(v) => { setClienteId(v); setObraId(null) }}
                                    options={lista.map((c) => ({ value: c.id, label: `${c.name}${c.document ? ` · ${c.document}` : ''}${(fiscal.clientes[c.id]?.apelidos ?? []).length ? ` · ${(fiscal.clientes[c.id]?.apelidos ?? []).join(', ')}` : ''}` }))} />
                                {pendCliente && (pendCliente.length === 0
                                    ? <Alert style={{ marginTop: 8 }} type="success" showIcon message={`Cliente fiscal completo · ${destinatario?.indIEDest === 1 ? 'contribuinte' : destinatario?.indIEDest === 2 ? 'contribuinte isento' : 'não contribuinte'}${consumidorFinal ? ' · consumidor final' : ''}`} />
                                    : <Alert style={{ marginTop: 8 }} type="warning" showIcon message={`Faltam ${pendCliente.length} dado(s) — o agente pergunta; nunca supõe`} description={<div>{pendCliente.map((x) => <Tag key={x} color="orange" style={{ marginBottom: 4 }}>{x}</Tag>)}</div>} />)}
                            </Card>
                        </Col>
                        <Col xs={24} md={12}>
                            <Card size="small" title="Obra — local de entrega e CNO" style={{ marginBottom: 12 }}>
                                <Select style={{ width: '100%' }} placeholder={cliente ? 'Escolha a obra do cliente (ou cadastre em Configuração fiscal)' : 'Escolha o cliente primeiro'} disabled={!cliente} allowClear value={obraId ?? undefined} onChange={(v) => setObraId(v ?? null)}
                                    options={(extra?.obras ?? []).map((o) => ({ value: o.id, label: `${o.nome} · ${o.xMun}/${o.uf}${o.cno ? ` · CNO ${o.cno}` : ''}` }))} />
                                <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>Quando o endereço da obra difere do fiscal, sai no grupo &quot;local de entrega&quot;; o CNO vai nas informações complementares.</Text>
                                <Space wrap style={{ marginTop: 8 }}>
                                    <Text>Presença do comprador:</Text>
                                    <Select style={{ width: 240 }} value={indPres} onChange={setIndPres} options={[{ value: 1, label: '1 — presencial' }, { value: 2, label: '2 — internet' }, { value: 9, label: '9 — outros (venda com obra)' }]} />
                                </Space>
                            </Card>
                        </Col>
                    </Row>
                    <Card size="small" title={`Itens do pedido ${pedido.numero} — cada um com a empresa que o vende`} style={{ marginBottom: 12 }}>
                        <Table size="small" tableLayout="fixed" pagination={false} dataSource={pedido.itens.map((e, n) => ({ key: e.id, n: n + 1, e }))} columns={[
                            { title: '#', dataIndex: 'n', width: 40 },
                            { title: 'Descrição', render: (_, l) => <>{descricaoDaLinha(l.e)}<div><Text type="secondary">origem 0 · SEM GTIN · CEST — · cClassTrib pela regra</Text></div></> },
                            { title: 'NCM', width: 100, render: (_, l) => ncmDaFamilia(l.e.familia) ?? <Tag color="red">a definir</Tag> },
                            { title: 'Empresa emitente', width: 210, render: (_, l) => <Select size="small" style={{ width: '100%' }} value={empresaDa[l.e.id] ?? empresaPadraoDaLinha(l.e.familia)} onChange={(v: EmpresaEmitente['chave']) => setEmpresaDa((m) => ({ ...m, [l.e.id]: v }))} options={fiscal.empresas.map((x) => ({ value: x.chave, label: x.nome }))} /> },
                            { title: 'Qtd.', width: 56, render: (_, l) => l.e.quantidade ?? '—' },
                            { title: 'Valor', width: 120, align: 'right', render: (_, l) => (l.e.valorVenda === null ? <Tag color="orange">não precificado</Tag> : brl(l.e.valorVenda)) },
                        ]} />
                    </Card>
                    <Card size="small" title="Transporte e pagamento" style={{ marginBottom: 12 }}>
                        <Space wrap>
                            <Select style={{ width: 300 }} value={frete.modFrete} onChange={(v: 0 | 1 | 9) => setFrete((f) => ({ ...f, modFrete: v }))}
                                options={[{ value: 0, label: '0 — por conta do emitente (veículo próprio)' }, { value: 1, label: '1 — por conta do destinatário' }, { value: 9, label: '9 — sem frete' }]} />
                            {frete.modFrete === 0 && <><Input style={{ width: 130 }} placeholder="Placa" value={frete.placa} onChange={(e) => setFrete((f) => ({ ...f, placa: e.target.value }))} /><Input style={{ width: 70 }} placeholder="UF" value={frete.uf} onChange={(e) => setFrete((f) => ({ ...f, uf: e.target.value.toUpperCase() }))} /></>}
                            <InputNumber addonBefore="Volumes" min={0} value={frete.qVol} onChange={(v) => setFrete((f) => ({ ...f, qVol: Number(v) || 0 }))} />
                            <InputNumber addonBefore="Peso bruto (kg)" min={0} value={frete.pesoB} onChange={(v) => setFrete((f) => ({ ...f, pesoB: Number(v) || 0 }))} />
                            <InputNumber addonBefore="Peso líquido (kg)" min={0} value={frete.pesoL} onChange={(v) => setFrete((f) => ({ ...f, pesoL: Number(v) || 0 }))} />
                        </Space>
                        <div style={{ marginTop: 4 }}><Text type="secondary">Na versão real o peso vem da ficha técnica (perfis em kg/m + vidro em kg/m²); no WVetro sai 0,000.</Text></div>
                        <Space wrap style={{ marginTop: 12 }}>
                            <Select style={{ width: 220 }} value={pagamento.tPag} onChange={(v) => setPagamento((p) => ({ ...p, tPag: v }))} options={FORMAS_DE_PAGAMENTO.map((f) => ({ value: f.tPag, label: `${f.tPag} — ${f.rotulo}` }))} />
                            {pagamento.tPag === '15' && <>
                                <InputNumber addonBefore="Parcelas" min={1} max={24} value={pagamento.parcelas} onChange={(v) => setPagamento((p) => ({ ...p, parcelas: Number(v) || 1 }))} />
                                <Input type="date" style={{ width: 170 }} value={pagamento.primeiro} onChange={(e) => setPagamento((p) => ({ ...p, primeiro: e.target.value }))} />
                            </>}
                            <Text type="secondary">Na versão real, as parcelas vêm das condições de pagamento do pedido.</Text>
                        </Space>
                    </Card>
                    {notas.map((n) => (
                        <Card key={n.emp.chave} size="small" style={{ marginBottom: 12 }} title={`Nota de ${n.emp.nome} — ${n.simples ? 'Simples Nacional' : 'Regime normal'} · série ${n.emp.serie}`}
                            extra={<Space>{n.pendencias.length ? <Tag color="orange">{n.pendencias.length} pendência(s)</Tag> : <Tag color="green">pronta para o resumo</Tag>}<Button size="small" onClick={() => setVerLeiaute(verLeiaute === n.emp.chave ? null : n.emp.chave)}>{verLeiaute === n.emp.chave ? 'Esconder' : 'Ver'} no leiaute para o provedor</Button></Space>}>
                            <Table size="small" tableLayout="fixed" pagination={false} dataSource={n.itens} columns={[
                                { title: 'Item', dataIndex: 'xProd' },
                                { title: 'NCM', dataIndex: 'ncm', width: 90 },
                                { title: 'CFOP', dataIndex: 'cfop', width: 60 },
                                { title: 'Valor', width: 110, align: 'right', render: (_, i) => brl(i.vProd) },
                                { title: n.simples ? 'Tributação' : 'ICMS · PIS · COFINS', width: 200, align: 'right', render: (_, i) => (n.simples ? <Text type="secondary">CSOSN {n.emp.csosn ?? '—'}</Text> : i.regra ? `${brl(i.impostos.vICMS)} · ${brl(i.impostos.vPIS)} · ${brl(i.impostos.vCOFINS)}` : <Tag color="red">sem regra</Tag>) },
                                // 04/12/2026 (dono do produto): IBS e CBS são impostos diferentes, cada um na sua coluna — como o ICMS e o PIS/COFINS
                                { title: 'CBS', width: 90, align: 'right', render: (_, i) => (n.simples || !i.regra ? '—' : brl(i.impostos.vCBS)) },
                                { title: 'IBS', width: 90, align: 'right', render: (_, i) => (n.simples || !i.regra ? '—' : brl(i.impostos.vIBSUF)) },
                                { title: 'DIFAL', width: 90, align: 'right', render: (_, i) => (i.impostos.vICMSUFDest ? brl(i.impostos.vICMSUFDest) : '—') },
                            ]} />
                            <Descriptions size="small" column={{ xs: 1, md: 3 }} style={{ marginTop: 8 }} items={[
                                { key: 't', label: 'Total da nota', children: brl((n.nfe.total.ICMSTot as { vNF: number }).vNF) },
                                { key: 'p', label: 'Pagamento', children: `${n.nfe.pag.detPag[0].tPag}${n.nfe.cobr ? ` · ${n.nfe.cobr.dup.length} parcela(s)` : ''}` },
                                { key: 'i', label: 'Informações adicionais', children: n.nfe.infAdic?.infCpl ?? '—' },
                            ]} />
                            {n.pendencias.length > 0 && <div style={{ marginTop: 8 }}>{n.pendencias.map((x) => <Tag key={x} color="orange" style={{ marginBottom: 4 }}>{x}</Tag>)}</div>}
                            {verLeiaute === n.emp.chave && <pre style={{ marginTop: 8, maxHeight: 420, overflow: 'auto', fontSize: 12, padding: 12, background: 'rgba(127,127,127,0.08)', borderRadius: 8 }}>{JSON.stringify(n.nfe, null, 2)}</pre>}
                            <Space wrap style={{ marginTop: 12 }}>
                                <Tooltip title="Demonstração: a transmissão real passa pelo provedor, com o certificado A1 desta empresa, depois do &quot;confirmo&quot;."><Button type="primary" disabled>Confirmar e transmitir</Button></Tooltip>
                                {['DANFE (PDF)', 'XML autorizado', 'Carta de correção', 'Cancelar', 'Inutilizar numeração'].map((a) => <Button key={a} disabled>{a}</Button>)}
                            </Space>
                        </Card>
                    ))}
                </>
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

type NotaRecebida = { chave: string | null; numero: string; emitente: string; data: string | null; credIcms: number; credPisCofins: number; credIpi: number; tipo: 'NF-e' | 'CT-e' }

function NotaDeEntrada({ aoReceber }: { aoReceber: (n: NotaRecebida) => void }) {
    const [nota, setNota] = useState<NfeLida | null>(null)
    const [cte, setCte] = useState<CteLido | null>(null)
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
                setTxt({ nome: arquivo.name, linhas: linhas.length, registros }); setNota(null); setCte(null); return
            }
            const c = lerXmlDoCte(texto)
            if (c) {
                setCte(c); setNota(null); setTxt(null)
                const credIcms = r2(c.vICMS)
                aoReceber({ chave: c.chave, numero: c.numero, emitente: c.emitente.nome, data: null, credIcms, credPisCofins: r2((c.valorPrestacao - c.vICMS) * 0.0925), credIpi: 0, tipo: 'CT-e' })
                return
            }
            const lida = lerXmlDaNfe(texto)
            if (!lida) { setErro(`${arquivo.name} não é um XML de NF-e nem de CT-e.`); setNota(null); return }
            setNota(lida); setTxt(null); setCte(null); setDestinos({})
            const creditos = lida.itens.map((it) => creditoDoItem(it, 'industrializacao'))
            aoReceber({ chave: lida.chave, numero: lida.numero, emitente: lida.emitente.nome, data: lida.emissao, tipo: 'NF-e',
                credIcms: r2(creditos.reduce((a, c) => a + c.credIcms, 0)), credPisCofins: r2(creditos.reduce((a, c) => a + c.credPisCofins, 0)), credIpi: r2(creditos.reduce((a, c) => a + c.credIpi, 0)) })
        }).catch(() => setErro(`Não consegui ler ${arquivo.name}.`))
        return false
    }

    const linhas = (nota?.itens ?? []).map((it) => {
        const destino = destinos[it.numero] ?? 'industrializacao'
        const componente = porCodigo.get(it.codigo.trim().toUpperCase()) ?? null
        const precoTabela = componente && (componente.vendidoPor ?? 'unidade') === 'unidade' ? componente.custoBruto : null
        const variacao = precoTabela ? r2((it.valorUnitario / precoTabela - 1) * 100) : null
        return { key: it.numero, it, destino, componente, cfopEntrada: cfopDeEntrada(it.cfop, destino), credito: creditoDoItem(it, destino), precoTabela, variacao }
    })
    const pendencias = linhas.filter((l) => !l.componente || !l.cfopEntrada).length

    return (
        <>
            <Card size="small" title="Receber nota (XML de NF-e ou CT-e, ou TXT)" style={{ marginBottom: 12 }}>
                <Upload.Dragger accept=".xml,.txt" multiple={false} showUploadList={false} beforeUpload={receber}>
                    <p className="ant-upload-drag-icon"><InboxOutlined /></p>
                    <p>Arraste o XML da NF-e do fornecedor, o CT-e do frete, ou um TXT — é lido só no seu navegador</p>
                    <p style={{ color: '#888' }}>Na versão real: download automático da SEFAZ pelo provedor (manifestação do destinatário), e-mail ou upload.</p>
                </Upload.Dragger>
                {erro && <Alert type="error" showIcon message={erro} style={{ marginTop: 12 }} />}
            </Card>
            {txt && (
                <Card size="small" title={`TXT recebido: ${txt.nome}`} style={{ marginBottom: 12 }}>
                    <Text>{txt.linhas} linhas. Registros (pelo campo entre os dois primeiros &quot;|&quot;):</Text>
                    <div style={{ marginTop: 8 }}>{Object.entries(txt.registros).slice(0, 60).map(([r, n]) => <Tag key={r}>{r}: {n}</Tag>)}</div>
                </Card>
            )}
            {cte && (
                <Card size="small" title={`CT-e ${cte.numero} — ${cte.emitente.nome}`} style={{ marginBottom: 12 }}>
                    <Descriptions size="small" column={{ xs: 1, md: 3 }} items={[
                        { key: 'v', label: 'Valor da prestação', children: brl(cte.valorPrestacao) },
                        { key: 'i', label: 'ICMS do frete', children: brl(cte.vICMS) },
                        { key: 'c', label: 'CFOP', children: cte.cfop || '—' },
                        { key: 'r', label: 'Remetente', children: cte.remetente || '—' },
                        { key: 'd', label: 'Destinatário', children: cte.destinatario || '—' },
                        { key: 'k', label: 'Chave', children: cte.chave ?? '—' },
                    ]} />
                    <Alert style={{ marginTop: 8 }} type="info" showIcon message="Frete na compra de insumo: credita ICMS e PIS/COFINS e soma ao custo dos itens da nota que ele transporta (rateio por valor)." description="Vínculo CT-e ↔ NF-e pelas chaves referenciadas; vai ao SPED em D100/D190." />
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
                        { title: 'Cód. fornecedor', width: 110, render: (_, l) => l.it.codigo },
                        { title: 'Descrição', render: (_, l) => <>{l.it.descricao}<div><Text type="secondary">NCM {l.it.ncm} · {l.it.quantidade} {l.it.unidade}</Text></div></> },
                        { title: 'Componente', width: 150, render: (_, l) => (l.componente ? <>{l.componente.referencia ?? l.componente.codigoFornecedor}<div><Text type="secondary">{l.componente.fornecedor}</Text></div></> : <Tag color="orange">vincular</Tag>) },
                        { title: 'Preço: nota × tabela', width: 160, render: (_, l) => (l.precoTabela ? <>{brl(l.it.valorUnitario)} × {brl(l.precoTabela)}<div>{l.variacao !== null && Math.abs(l.variacao) > 5 ? <Tag color="red">{pct(l.variacao)} — atualizar?</Tag> : <Text type="secondary">{pct(l.variacao)}</Text>}</div></> : <Text type="secondary">—</Text>) },
                        { title: 'Destino', width: 170, render: (_, l) => <Select size="small" style={{ width: '100%' }} value={l.destino} onChange={(v: DestinoDoItem) => setDestinos((d) => ({ ...d, [l.it.numero]: v }))} options={(Object.keys(ROTULO_DO_DESTINO) as DestinoDoItem[]).map((k) => ({ value: k, label: ROTULO_DO_DESTINO[k] }))} /> },
                        { title: 'CFOP', width: 100, render: (_, l) => <>{l.it.cfop} → {l.cfopEntrada ?? <Tag color="red">revisar</Tag>}</> },
                        { title: 'Créditos', width: 110, align: 'right', render: (_, l) => <Tooltip title={`ICMS ${brl(l.credito.credIcms)} · PIS/COFINS ${brl(l.credito.credPisCofins)} · IPI ${brl(l.credito.credIpi)}${l.it.vIcmsSt ? ` · ST ${brl(l.it.vIcmsSt)} sem crédito` : ''}`}>{brl(l.credito.creditoTotal)}</Tooltip> },
                        { title: 'Custo líquido', width: 110, align: 'right', render: (_, l) => <b>{brl(l.credito.custoLiquido)}</b> },
                    ]} />
                    <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>Preço diferente da tabela em mais de 5,00%: o sistema pergunta se atualiza o componente, e guarda o histórico (preço anterior, nota, data, quem aprovou).</Text>
                    <Row gutter={12} style={{ marginTop: 12 }}>
                        <Col xs={24} md={12}>
                            <Card size="small" title="Parcelas → contas a pagar e fluxo de caixa">
                                {nota.parcelas.length === 0 ? <Tag color="orange">nota sem parcelas: vai à revisão (condição do fornecedor ou pergunta)</Tag>
                                    : nota.parcelas.map((p) => <div key={p.numero}>{p.numero} · {p.vencimento.split('-').reverse().join('/')} · {brl(p.valor)}</div>)}
                            </Card>
                        </Col>
                        <Col xs={24} md={12}>
                            <Card size="small" title="Ao finalizar (versão real)">
                                Estoque (custo médio pelo custo líquido) · contas a pagar · fluxo de caixa · base do SPED (C100/C170) · créditos do período. Registra quem aprovou e guarda o XML original.
                                <div style={{ marginTop: 8 }}><Button type="primary" disabled>Finalizar a nota</Button></div>
                            </Card>
                        </Col>
                    </Row>
                </Card>
            )}
            <Card size="small" title="Notas emitidas contra o CNPJ (SEFAZ) — manifestação do destinatário">
                <Table size="small" tableLayout="fixed" pagination={false} dataSource={[]} locale={{ emptyText: 'Com o certificado A1 no provedor, as notas emitidas contra cada CNPJ aparecem aqui, sozinhas.' }} columns={[
                    { title: 'Emitente' }, { title: 'Nº', width: 90 }, { title: 'Emissão', width: 110 }, { title: 'Valor', width: 120 }, { title: 'Situação', width: 140 },
                    { title: 'Manifestar', width: 330, render: () => <Space>{['Ciência', 'Confirmar', 'Desconhecer', 'Não realizada'].map((m) => <Button key={m} size="small" disabled>{m}</Button>)}</Space> },
                ]} />
            </Card>
        </>
    )
}

function CreditosDoPeriodo({ notas }: { notas: NotaRecebida[] }) {
    const soma = (f: (n: NotaRecebida) => number) => r2(notas.reduce((a, n) => a + f(n), 0))
    return (
        <>
            <Row gutter={12} style={{ marginBottom: 12 }}>
                {[['ICMS', soma((n) => n.credIcms)], ['PIS/COFINS', soma((n) => n.credPisCofins)], ['IPI', soma((n) => n.credIpi)], ['Total', soma((n) => n.credIcms + n.credPisCofins + n.credIpi)]].map(([r, v]) => (
                    <Col key={String(r)} xs={12} md={6}><Card size="small"><Text type="secondary">Crédito de {r}</Text><div style={{ fontSize: 20, fontWeight: 600 }}>{brl(Number(v))}</div></Card></Col>
                ))}
            </Row>
            <Table size="small" tableLayout="fixed" pagination={false} rowKey={(n) => `${n.tipo}-${n.chave ?? n.numero}`} dataSource={notas} locale={{ emptyText: 'Receba XMLs na aba Entrada: os créditos de cada nota somam aqui (nesta demonstração, todos os itens como insumo).' }} columns={[
                { title: 'Tipo', dataIndex: 'tipo', width: 70 }, { title: 'Nº', dataIndex: 'numero', width: 90 }, { title: 'Emitente', dataIndex: 'emitente' },
                { title: 'ICMS', width: 110, align: 'right', render: (_, n) => brl(n.credIcms) }, { title: 'PIS/COFINS', width: 110, align: 'right', render: (_, n) => brl(n.credPisCofins) }, { title: 'IPI', width: 100, align: 'right', render: (_, n) => brl(n.credIpi) },
            ]} />
            <Alert style={{ marginTop: 12 }} type="info" showIcon message="Débitos das notas emitidas − créditos das recebidas = imposto do período (E110 do SPED; M200/M600 da EFD-Contribuições)."
                description="Esta aba soma só os XMLs lidos aqui (demonstração). Os créditos das notas de compra já lançadas no sistema, com a apuração, estão em Fiscal › Créditos." />
        </>
    )
}

export function NotasFiscaisDemonstracao() {
    const [recebidas, setRecebidas] = useState<NotaRecebida[]>([])
    const aoReceber = (n: NotaRecebida) => setRecebidas((l) => [...l.filter((x) => !(x.tipo === n.tipo && (x.chave ?? x.numero) === (n.chave ?? n.numero))), n])
    return (
        <>
            <FaixaDoFiscal />
            <Tabs tabBarStyle={{ paddingInline: 16 }} items={[
                { key: 'saida', label: 'Saída (emissão)', children: <NotaDeSaida /> },
                { key: 'entrada', label: 'Entrada (recebimento)', children: <NotaDeEntrada aoReceber={aoReceber} /> },
                { key: 'creditos', label: `Créditos destas notas${recebidas.length ? ` (${recebidas.length})` : ''}`, children: <CreditosDoPeriodo notas={recebidas} /> },
            ]} />
        </>
    )
}

// ── SPED e arquivos ───────────────────────────────────────────────────────────────────────

export const OBRIGACOES = [
    { chave: 'efd-icms-ipi', nome: 'EFD ICMS/IPI (SPED Fiscal)', formato: 'TXT', blocos: '0 (cadastros), C (notas: C100/C170), D (CT-e), H (inventário), K (produção e estoque), E (apuração — hoje com a contabilidade)', depende: 'notas de entrada curadas, notas de saída, estoque e a ficha técnica das tipologias (Bloco K: K230 produz a esquadria, K235 consome os insumos)' },
    { chave: 'efd-contribuicoes', nome: 'EFD-Contribuições (PIS/COFINS)', formato: 'TXT', blocos: '0, A, C, D, M (apuração), 1', depende: 'CST, base e crédito de PIS/COFINS por item (Lucro Real, não cumulativo)' },
    { chave: 'sintegra', nome: 'Sintegra', formato: 'TXT', blocos: '10, 11, 50, 54, 75, 90', depende: 'as mesmas notas, quando a UF ainda exigir' },
    { chave: 'xml-contador', nome: 'XMLs do período para o contador', formato: 'ZIP de XML', blocos: 'emitidas e recebidas, autorizadas e canceladas, das duas empresas', depende: 'as notas guardadas com o XML original' },
] as const

export function SpedDemonstracao() {
    const fiscal = useEstadoFiscal()
    const [periodo, setPeriodo] = useState<string>(() => { const d = new Date(); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7) })
    const [empresa, setEmpresa] = useState<EmpresaEmitente['chave']>('esquadrias')
    return (
        <>
            <FaixaDoFiscal />
            <Card size="small" style={{ marginBottom: 12 }}>
                <Space wrap>
                    <Text>Empresa:</Text>
                    <Select style={{ width: 260 }} value={empresa} onChange={setEmpresa} options={fiscal.empresas.map((e) => ({ value: e.chave, label: `${e.nome} (${e.crt === 1 ? 'Simples' : 'regime normal'})` }))} />
                    <Text>Período de apuração:</Text>
                    <Input type="month" value={periodo} onChange={(e) => setPeriodo(e.target.value)} style={{ width: 170 }} />
                </Space>
                <div style={{ marginTop: 8 }}><Text type="secondary">O sistema gera o TXT no leiaute oficial, por estabelecimento e por mês; o contador valida, assina e transmite no PVA da Receita, e o recibo volta para cá. {empresa === 'comercio' ? 'Optante pelo Simples: a EFD ICMS/IPI e a EFD-Contribuições não se aplicam (confirmar a exigência estadual).' : ''}</Text></div>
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
            <Card size="small" title="De onde sai cada registro da EFD ICMS/IPI" style={{ marginTop: 12 }}>
                <Table size="small" tableLayout="fixed" pagination={false} rowKey="registro" dataSource={REGISTROS_DO_SPED} columns={[
                    { title: 'Registro', dataIndex: 'registro', width: 170 }, { title: 'O que é', dataIndex: 'o_que' }, { title: 'De onde vem no sistema', dataIndex: 'origem' },
                ]} />
            </Card>
            <Card size="small" title="Histórico de arquivos e transmissões" style={{ marginTop: 12 }}>
                <Table size="small" tableLayout="fixed" pagination={false} dataSource={[]} locale={{ emptyText: 'Nenhum arquivo gerado ainda.' }} columns={[
                    { title: 'Período', width: 110 }, { title: 'Empresa' }, { title: 'Obrigação' }, { title: 'Gerado em', width: 150 }, { title: 'Recibo de transmissão', width: 200 }, { title: 'Arquivo', width: 110 },
                ]} />
            </Card>
            <Alert style={{ marginTop: 12 }} type="info" showIcon message="Estoque operacional × estoque fiscal" description="As movimentações do dia (Estoque › Movimentações) e os registros do SPED (H e K) são cruzados antes de gerar o arquivo; divergência vira pendência nomeada, nunca ajuste silencioso." />
        </>
    )
}

// ── Configuração fiscal ───────────────────────────────────────────────────────────────────

export const CFOPS_DO_WVETRO: Array<{ bloco: string; cfops: string }> = [
    { bloco: 'Compras', cfops: '1101, 1102, 1111, 1113, 1117, 1122, 1126, 1401, 1403, 1556, 2101, 2102, 2401, 2403' },
    { bloco: 'Devoluções', cfops: '1201, 1202, 1410, 1411, 2201, 2202, 2410, 2411, 5201, 5202, 5410, 5411, 5412, 6201, 6202, 6410, 6411' },
    { bloco: 'Vendas', cfops: '5101, 5102, 5103, 5104, 5116, 5117, 5401, 5403, 5405, 6101, 6108, 6118, 6401, 6403' },
    { bloco: 'Remessas e outras', cfops: '1125, 1915, 1923, 1925, 1949, 5910, 5915, 5916, 5922, 5923, 5949, 6901, 6903, 6910, 6915, 6949' },
]
export const PROVEDORES = ['Focus NFe', 'NFE.io', 'PlugNotas (TecnoSpeed)', 'Nuvem Fiscal']

const mudaEmpresa = (chave: EmpresaEmitente['chave'], campo: keyof EmpresaEmitente, valor: string | number) =>
    gravarFiscal((e) => ({ ...e, empresas: e.empresas.map((x) => (x.chave === chave ? { ...x, [campo]: valor } : x)) }))

function Empresas() {
    const { empresas } = useEstadoFiscal()
    return (
        <>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Várias empresas no mesmo grupo"
                description="Cada empresa emite com o próprio CNPJ, certificado, série e regime. Um pedido pode gerar uma nota por empresa: a regra de qual empresa vende cada produto fica aqui (família → empresa) e pode ser trocada item a item na nota. O regime é da empresa, não da tipologia." />
            <Row gutter={12}>
                {empresas.map((e) => (
                    <Col key={e.chave} xs={24} md={12}>
                        <Card size="small" title={e.nome} extra={<Tag>{e.crt === 1 ? 'Simples Nacional' : 'Regime normal'}</Tag>} style={{ marginBottom: 12 }}>
                            <Form layout="vertical">
                                <Row gutter={8}>
                                    <Col span={12}><Form.Item label="CNPJ"><Input value={e.cnpj} onChange={(v) => mudaEmpresa(e.chave, 'cnpj', v.target.value)} /></Form.Item></Col>
                                    <Col span={12}><Form.Item label="Inscrição estadual"><Input value={e.ie} onChange={(v) => mudaEmpresa(e.chave, 'ie', v.target.value)} placeholder="a preencher" /></Form.Item></Col>
                                    <Col span={6}><Form.Item label="UF"><Input value={e.uf} onChange={(v) => mudaEmpresa(e.chave, 'uf', v.target.value.toUpperCase())} /></Form.Item></Col>
                                    <Col span={6}><Form.Item label="Série"><InputNumber min={1} value={e.serie} onChange={(v) => mudaEmpresa(e.chave, 'serie', Number(v) || 1)} /></Form.Item></Col>
                                    <Col span={12}><Form.Item label="Próximo número"><InputNumber min={0} value={e.proximoNumero} onChange={(v) => mudaEmpresa(e.chave, 'proximoNumero', Number(v) || 0)} /></Form.Item></Col>
                                    {e.crt === 1 && <Col span={12}><Form.Item label="CSOSN padrão"><Input value={e.csosn ?? ''} onChange={(v) => mudaEmpresa(e.chave, 'csosn', v.target.value)} /></Form.Item></Col>}
                                    <Col span={24}><Form.Item label="O que esta empresa vende (família → empresa)" style={{ marginBottom: 0 }}><Input value={e.familiasQueVende} onChange={(v) => mudaEmpresa(e.chave, 'familiasQueVende', v.target.value)} /></Form.Item></Col>
                                </Row>
                            </Form>
                        </Card>
                    </Col>
                ))}
            </Row>
            <Alert type="warning" showIcon message="A confirmar com o contador" description="CSOSN 103 (isenção por faixa de receita) na De Paula Comércio — o comum seria 102. No WVetro a Esquadrias (Lucro Real) ainda tem CFOPs com CSOSN herdados do Simples." />
        </>
    )
}

function Certificado() {
    const { empresas } = useEstadoFiscal()
    const [arquivos, setArquivos] = useState<Record<string, string>>({})
    const hoje = new Date().toISOString().slice(0, 10)
    const dias = (d: string) => Math.round((new Date(`${d}T12:00:00Z`).getTime() - new Date(`${hoje}T12:00:00Z`).getTime()) / 86400000)
    return (
        <>
            <Alert type="info" showIcon icon={<SafetyCertificateOutlined />} style={{ marginBottom: 12 }} message="Certificado digital e-CNPJ tipo A1 (arquivo .pfx, validade de 1 ano) — um por empresa emitente"
                description="O A3 (token ou cartão) não funciona num sistema na nuvem. O arquivo e a senha vão para o provedor de emissão (cada empresa cadastrada como emitente na mesma conta da software house); a senha nunca fica em texto aberto, e o sistema avisa 30 dias antes do vencimento." />
            <Row gutter={12}>
                {empresas.map((e) => (
                    <Col key={e.chave} xs={24} md={12}>
                        <Card size="small" title={e.nome} style={{ marginBottom: 12 }} extra={e.certificadoValidade ? (dias(e.certificadoValidade) < 30 ? <Tag color="red">vence em {dias(e.certificadoValidade)} dias</Tag> : <Tag color="green">válido até {e.certificadoValidade.split('-').reverse().join('/')}</Tag>) : <Tag color="orange">sem certificado</Tag>}>
                            <Upload.Dragger accept=".pfx,.p12" multiple={false} showUploadList={false} beforeUpload={(f) => { setArquivos((a) => ({ ...a, [e.chave]: f.name })); return false }}>
                                <p className="ant-upload-drag-icon"><SafetyCertificateOutlined /></p>
                                <p>{arquivos[e.chave] ? `Selecionado: ${arquivos[e.chave]} (não foi enviado — demonstração)` : 'Arraste o certificado A1 (.pfx)'}</p>
                            </Upload.Dragger>
                            <Form layout="vertical" disabled style={{ marginTop: 8 }}><Form.Item label="Senha do certificado" style={{ marginBottom: 0 }}><Input.Password /></Form.Item></Form>
                        </Card>
                    </Col>
                ))}
            </Row>
            <Text type="secondary">Referência: no WVetro, o certificado da Esquadrias De Paula está válido até 22/07/2027 (lido em 02/12/2026).</Text>
        </>
    )
}

function Provedor() {
    return (
        <Form layout="vertical" disabled>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Sistema neutro, provedor plugável — um contrato só para todas as empresas"
                description="O Precifica Certo tem uma conta de software house no provedor e cadastra cada empresa cliente como emitente, com o próprio certificado. A nota sai daqui já no leiaute oficial da NF-e (veja &quot;Ver no leiaute para o provedor&quot; em Notas fiscais); o adaptador só traduz nomes de campo. O provedor assina, fala com a SEFAZ, cuida de contingência, DANFE, cancelamento, download das notas recebidas e consulta de cadastro." />
            <Row gutter={12}>
                <Col xs={24} md={8}><Form.Item label="Provedor"><Select options={PROVEDORES.map((p) => ({ value: p, label: p }))} /></Form.Item></Col>
                <Col xs={24} md={8}><Form.Item label="Token da API (da software house)"><Input.Password /></Form.Item></Col>
                <Col xs={24} md={8}><Form.Item label="Aviso automático (webhook)"><Input value="/api/fiscal/retorno-do-provedor" readOnly /></Form.Item></Col>
                <Col xs={24} md={8}><Form.Item label="Ambiente"><Select options={[{ value: 'h', label: 'Homologação (testes)' }, { value: 'p', label: 'Produção' }]} /></Form.Item></Col>
            </Row>
            <Text type="secondary">Cada nota leva um código único de envio, para que uma falha de rede não gere a mesma nota duas vezes. Toda empresa começa em homologação.</Text>
        </Form>
    )
}

function ResponsavelTecnico() {
    const { respTec, autXML } = useEstadoFiscal()
    const muda = (campo: keyof typeof respTec, v: string) => gravarFiscal((e) => ({ ...e, respTec: { ...e.respTec, [campo]: v } }))
    return (
        <>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Responsável técnico (infRespTec): o Precifica Certo, como software house que gera a nota" description="Exigido em várias UFs. Vai em toda nota de todas as empresas clientes. Na versão real fica no superadmin, não por empresa." />
            <Form layout="vertical">
                <Row gutter={12}>
                    <Col xs={24} md={6}><Form.Item label="CNPJ da software house"><Input value={respTec.cnpj} onChange={(e) => muda('cnpj', e.target.value)} /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item label="Contato"><Input value={respTec.xContato} onChange={(e) => muda('xContato', e.target.value)} /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item label="E-mail"><Input value={respTec.email} onChange={(e) => muda('email', e.target.value)} /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item label="Telefone"><Input value={respTec.fone} onChange={(e) => muda('fone', e.target.value)} /></Form.Item></Col>
                    <Col xs={24}><Form.Item label="Autorizados a baixar o XML (autXML) — CPF/CNPJ do contador, separados por vírgula"><Input value={autXML.join(', ')} onChange={(e) => gravarFiscal((x) => ({ ...x, autXML: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }))} /></Form.Item></Col>
                </Row>
            </Form>
        </>
    )
}

function SituacaoNaReceita() {
    const { empresas } = useEstadoFiscal()
    return (
        <>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Situação na Receita e na SEFAZ — consultada pelo provedor"
                description="Antes de emitir: o serviço da SEFAZ da UF está no ar (ou em contingência), o certificado está válido, o CNPJ do emitente está ativo e a IE habilitada; e o destinatário tem CNPJ ativo e IE coerente com o indicador. A consulta de cadastro também preenche os dados do cliente pelo CNPJ." />
            <Table size="small" tableLayout="fixed" pagination={false} rowKey="chave" dataSource={empresas} columns={[
                { title: 'Empresa', dataIndex: 'nome' },
                { title: 'CNPJ', dataIndex: 'cnpj', width: 170 },
                { title: 'Serviço SEFAZ', width: 140, render: (_, e) => <Tag>{e.uf}: a consultar</Tag> },
                { title: 'Situação do CNPJ', width: 150, render: () => <Tag>a consultar</Tag> },
                { title: 'IE', width: 150, render: (_, e) => (e.ie ? <Tag>a consultar</Tag> : <Tag color="orange">IE a preencher</Tag>) },
                { title: 'Certificado', width: 150, render: (_, e) => (e.certificadoValidade ? <Tag color="green">até {e.certificadoValidade.split('-').reverse().join('/')}</Tag> : <Tag color="orange">sem certificado</Tag>) },
            ]} />
            <Space style={{ marginTop: 12 }}><Button disabled>Consultar agora</Button><Button disabled>Consultar cadastro de um CNPJ</Button></Space>
        </>
    )
}

function RegrasEditaveis() {
    const { regras } = useEstadoFiscal()
    const muda = (id: string, campo: keyof RegraTributaria, v: string | number) => gravarFiscal((e) => ({ ...e, regras: e.regras.map((r) => (r.id === id ? { ...r, [campo]: v } : r)) }))
    const num = (r: RegraTributaria, campo: keyof RegraTributaria) => <InputNumber size="small" style={{ width: '100%' }} value={r[campo] as number} step={0.01} onChange={(v) => muda(r.id, campo, Number(v) || 0)} />
    const txt = (r: RegraTributaria, campo: keyof RegraTributaria) => <Input size="small" value={r[campo] as string} onChange={(e) => muda(r.id, campo, e.target.value)} />
    return (
        <>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Regras tributárias: NCM × UF de destino × tipo de cliente × operação — editáveis"
                description="A regra mais específica vence. Cada linha dá CST e alíquotas de ICMS (redução, MVA, FCP, alíquota interna do destino para o DIFAL), IPI, PIS/COFINS, IBS/CBS (CST, cClassTrib, CBS, IBS UF e município) e cBenef. Sem regra para o NCM e a UF, a nota não sai: vira pendência nomeada. Todo valor ainda pode ser editado na nota, e a alteração fica registrada." />
            <div style={{ overflowX: 'auto' }}>
                <Table size="small" pagination={false} rowKey="id" dataSource={regras} scroll={{ x: 1900 }} columns={[
                    { title: 'NCM', width: 110, render: (_, r) => txt(r, 'ncm') },
                    { title: 'UF dest.', width: 70, render: (_, r) => txt(r, 'ufDestino') },
                    { title: 'Cliente', width: 150, render: (_, r) => <Select size="small" style={{ width: '100%' }} value={r.tipoCliente} onChange={(v) => muda(r.id, 'tipoCliente', v)} options={[{ value: 'qualquer', label: 'qualquer' }, { value: 'contribuinte', label: 'contribuinte' }, { value: 'nao_contribuinte', label: 'não contribuinte' }]} /> },
                    { title: 'Operação', width: 180, render: (_, r) => <Select size="small" style={{ width: '100%' }} value={r.operacao} onChange={(v) => muda(r.id, 'operacao', v)} options={[{ value: 'qualquer', label: 'qualquer' }, ...OPERACOES.map((o) => ({ value: o.chave, label: o.rotulo }))]} /> },
                    { title: 'CST ICMS', width: 70, render: (_, r) => txt(r, 'cstIcms') },
                    { title: '% ICMS', width: 80, render: (_, r) => num(r, 'icmsPct') },
                    { title: '% red. BC', width: 80, render: (_, r) => num(r, 'reducaoBasePct') },
                    { title: '% MVA', width: 70, render: (_, r) => num(r, 'mvaPct') },
                    { title: '% FCP', width: 70, render: (_, r) => num(r, 'fcpPct') },
                    { title: '% interna dest.', width: 90, render: (_, r) => num(r, 'icmsInternoDestinoPct') },
                    { title: 'CST IPI', width: 70, render: (_, r) => txt(r, 'cstIpi') },
                    { title: '% IPI', width: 70, render: (_, r) => num(r, 'ipiPct') },
                    { title: 'CST PIS/COF', width: 80, render: (_, r) => txt(r, 'cstPisCofins') },
                    { title: '% PIS', width: 70, render: (_, r) => num(r, 'pisPct') },
                    { title: '% COFINS', width: 80, render: (_, r) => num(r, 'cofinsPct') },
                    { title: 'CST IBS/CBS', width: 80, render: (_, r) => txt(r, 'cstIbsCbs') },
                    { title: 'cClassTrib', width: 100, render: (_, r) => txt(r, 'cClassTrib') },
                    { title: '% CBS', width: 70, render: (_, r) => num(r, 'cbsPct') },
                    { title: '% IBS UF', width: 75, render: (_, r) => num(r, 'ibsUfPct') },
                    { title: '% IBS mun.', width: 80, render: (_, r) => num(r, 'ibsMunPct') },
                    { title: 'cBenef', width: 100, render: (_, r) => txt(r, 'cBenef') },
                ]} />
            </div>
            <Space style={{ marginTop: 8 }}>
                <Button onClick={() => gravarFiscal((e) => ({ ...e, regras: [...e.regras, { ...e.regras[0], id: `nova-${Date.now()}`, ncm: '', ufDestino: '' }] }))}>Nova regra</Button>
                <Text type="secondary">PIS 1,65% e COFINS 7,60% (Lucro Real) sobre o valor menos o ICMS — a exclusão do ICMS da base fica a confirmar com o contador. CBS 0,90% e IBS 0,10% (2026) sobre o valor menos o ICMS, como nas notas reais.</Text>
            </Space>
            <Table size="small" style={{ marginTop: 12 }} tableLayout="fixed" pagination={false} rowKey="bloco" dataSource={CFOPS_DO_WVETRO} title={() => 'Naturezas de operação (CFOP) cadastradas no WVetro'} columns={[
                { title: 'Bloco', dataIndex: 'bloco', width: 160 }, { title: 'CFOPs', dataIndex: 'cfops' },
            ]} />
            <Alert style={{ marginTop: 12 }} type="warning" showIcon message="A revisar com o contador" description="Instalação na mesma nota ou NFS-e separada; ICMS-ST (CEST) para esses NCMs; NCM da porta de HDF (saiu 4411.14.90, o da chapa); itens da linha Gold e 30-MAX/30-PG1 que saíram com o NCM do PVC; a tabela IBPT (valor aproximado dos tributos) vazia no WVetro." />
        </>
    )
}

function ClientesFiscais() {
    const fiscal = useEstadoFiscal()
    const { data } = useCustomers()
    const lista = (data ?? []) as Customer[]
    const [aberto, setAberto] = useState<Customer | null>(null)
    const extra = aberto ? fiscal.clientes[aberto.id] ?? {} : {}
    const muda = (campo: keyof ComplementoFiscal, v: ComplementoFiscal[keyof ComplementoFiscal]) => aberto && gravarFiscal((e) => ({ ...e, clientes: { ...e.clientes, [aberto.id]: { ...(e.clientes[aberto.id] ?? {}), [campo]: v } } }))
    const novaObra = (): Obra => ({ id: `obra-${Date.now()}`, nome: 'Obra', endereco: '', xMun: '', uf: 'RS', cMun: '', cno: '' })
    const mudaObra = (id: string, campo: keyof Obra, v: string) => muda('obras', (extra.obras ?? []).map((o) => (o.id === id ? { ...o, [campo]: v } : o)))
    const completos = lista.filter((c) => pendenciasDoCliente(c, fiscal.clientes[c.id]).length === 0).length
    return (
        <>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message={`${completos} de ${lista.length} clientes prontos para receber nota`}
                description="O nome do pedido é um apelido; o cliente fiscal é o CPF/CNPJ. Os campos novos (indicador de IE com três opções, código IBGE, consumidor final, construtora, e-mails, apelidos e obras com CNO) ficam aqui na demonstração; na versão real entram no cadastro de Clientes." />
            <Table size="small" tableLayout="fixed" rowKey="id" dataSource={lista} pagination={{ pageSize: 15 }} onRow={(c) => ({ onClick: () => setAberto(c), style: { cursor: 'pointer' } })} columns={[
                { title: 'Cliente', dataIndex: 'name' },
                { title: 'CPF/CNPJ', width: 170, render: (_, c) => c.document || <Text type="secondary">—</Text> },
                { title: 'Apelidos', width: 200, render: (_, c) => (fiscal.clientes[c.id]?.apelidos ?? []).join(', ') || <Text type="secondary">—</Text> },
                { title: 'Obras', width: 70, render: (_, c) => (fiscal.clientes[c.id]?.obras ?? []).length },
                { title: 'Para emitir', width: 150, render: (_, c) => { const p = pendenciasDoCliente(c, fiscal.clientes[c.id]).length; return p ? <Tag color="orange">faltam {p}</Tag> : <Tag color="green">completo</Tag> } },
            ]} />
            <Drawer open={!!aberto} onClose={() => setAberto(null)} width="min(720px, 100vw)" title={aberto ? `${aberto.name} — dados fiscais` : ''}>
                {aberto && (
                    <>
                        {(() => { const p = pendenciasDoCliente(aberto, extra); return p.length ? <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={`Faltam ${p.length}`} description={<div>{p.map((x) => <Tag key={x} color="orange" style={{ marginBottom: 4 }}>{x}</Tag>)}</div>} /> : <Alert type="success" showIcon style={{ marginBottom: 12 }} message="Pronto para receber nota" /> })()}
                        <Descriptions size="small" column={2} items={[
                            { key: 'd', label: aberto.is_pj ? 'CNPJ' : 'CPF', children: aberto.document || '—' },
                            { key: 'ie', label: 'IE', children: aberto.ie || '—' },
                            { key: 'e', label: 'Endereço fiscal', children: [aberto.street, aberto.number, aberto.neighborhood, aberto.city, aberto.state_code, aberto.cep].filter(Boolean).join(', ') || '—', span: 2 },
                        ]} />
                        <Text type="secondary">Os dados acima são os do cadastro de Clientes (editados lá). Abaixo, os campos novos.</Text>
                        <Form layout="vertical" style={{ marginTop: 12 }}>
                            <Row gutter={12}>
                                <Col span={12}><Form.Item label="Indicador de IE"><Select value={extra.indIEDest ?? indicadorDeIe(aberto, extra) ?? undefined} placeholder="escolha" onChange={(v) => muda('indIEDest', v)} options={[{ value: 1, label: '1 — Contribuinte (IE obrigatória)' }, { value: 2, label: '2 — Contribuinte isento' }, { value: 9, label: '9 — Não contribuinte' }]} /></Form.Item></Col>
                                <Col span={12}><Form.Item label="Código IBGE do município"><Input value={extra.cMun ?? ''} maxLength={7} onChange={(e) => muda('cMun', e.target.value.replace(/\D/g, ''))} placeholder="7 dígitos" /></Form.Item></Col>
                                <Col span={12}><Form.Item label="Consumidor final (DIFAL e alíquota interestadual)"><Switch checked={extra.consumidorFinal ?? (indicadorDeIe(aberto, extra) !== 1)} onChange={(v) => muda('consumidorFinal', v)} /></Form.Item></Col>
                                <Col span={12}><Form.Item label="Construtora / empreiteira"><Switch checked={!!extra.construtora} onChange={(v) => muda('construtora', v)} /></Form.Item></Col>
                                <Col span={24}><Form.Item label="E-mails para o XML e o DANFE (separados por vírgula)"><Input value={extra.emails ?? aberto.email ?? ''} onChange={(e) => muda('emails', e.target.value)} /></Form.Item></Col>
                                <Col span={24}><Form.Item label="Apelidos usados nos pedidos (ex.: Marcelo e Rita)"><Select mode="tags" value={extra.apelidos ?? []} onChange={(v) => muda('apelidos', v)} /></Form.Item></Col>
                            </Row>
                        </Form>
                        <Card size="small" title="Obras deste cliente" extra={<Button size="small" onClick={() => muda('obras', [...(extra.obras ?? []), novaObra()])}>Nova obra</Button>}>
                            {(extra.obras ?? []).length === 0 && <Text type="secondary">Nenhuma obra. A obra é o local de entrega e carrega o CNO.</Text>}
                            {(extra.obras ?? []).map((o) => (
                                <Row key={o.id} gutter={8} style={{ marginBottom: 8 }}>
                                    <Col span={8}><Input addonBefore="Nome" value={o.nome} onChange={(e) => mudaObra(o.id, 'nome', e.target.value)} /></Col>
                                    <Col span={16}><Input addonBefore="Endereço" value={o.endereco} onChange={(e) => mudaObra(o.id, 'endereco', e.target.value)} /></Col>
                                    <Col span={8} style={{ marginTop: 6 }}><Input addonBefore="Município" value={o.xMun} onChange={(e) => mudaObra(o.id, 'xMun', e.target.value)} /></Col>
                                    <Col span={4} style={{ marginTop: 6 }}><Input addonBefore="UF" value={o.uf} onChange={(e) => mudaObra(o.id, 'uf', e.target.value.toUpperCase())} /></Col>
                                    <Col span={6} style={{ marginTop: 6 }}><Input addonBefore="IBGE" value={o.cMun} onChange={(e) => mudaObra(o.id, 'cMun', e.target.value.replace(/\D/g, ''))} /></Col>
                                    <Col span={6} style={{ marginTop: 6 }}><Input addonBefore="CNO" value={o.cno} onChange={(e) => mudaObra(o.id, 'cno', e.target.value)} /></Col>
                                </Row>
                            ))}
                        </Card>
                    </>
                )}
            </Drawer>
        </>
    )
}

function Contador() {
    return (
        <Form layout="vertical" disabled>
            <Row gutter={12}>
                {['Nome', 'CRC', 'CPF/CNPJ', 'E-mail para envio dos XMLs', 'Telefone'].map((r) => <Col key={r} xs={24} md={8}><Form.Item label={r}><Input /></Form.Item></Col>)}
            </Row>
            <Text type="secondary">O contador recebe os XMLs do período e os TXT do SPED, e devolve o recibo de transmissão. O CPF/CNPJ dele entra nos autorizados a baixar o XML (aba Responsável técnico).</Text>
        </Form>
    )
}

export function ConfiguracaoFiscalDemonstracao() {
    return (
        <>
            <FaixaDoFiscal />
            <Tabs tabBarStyle={{ paddingInline: 16 }} items={[
                { key: 'empresas', label: 'Empresas emitentes', children: <Empresas /> },
                { key: 'certificado', label: 'Certificados digitais', children: <Certificado /> },
                { key: 'receita', label: 'Situação na Receita/SEFAZ', children: <SituacaoNaReceita /> },
                { key: 'clientes', label: 'Clientes fiscais e obras', children: <ClientesFiscais /> },
                { key: 'regras', label: 'Regras tributárias e CFOP', children: <RegrasEditaveis /> },
                { key: 'provedor', label: 'Provedor de emissão', children: <Provedor /> },
                { key: 'resptec', label: 'Responsável técnico', children: <ResponsavelTecnico /> },
                { key: 'contador', label: 'Contador', children: <Contador /> },
            ]} />
        </>
    )
}
