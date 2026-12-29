/**
 * PRODUÇÃO › MOVIMENTAÇÕES — a tela REAL do estoque por lotes (dono do produto, 28/12/2026; substitui a demonstração de 03/12/2026, cujo
 * desenho era o desejado):
 *  - o PERÍODO (o mês, ou datas livres) e o PANORAMA: uma linha por item — saldo inicial, entradas, saídas e saldo final, em quantidade e R$ —
 *    e o total do estoque; o saldo negativo aparece em vermelho, nunca cortado em zero;
 *  - a FICHA do item (o kardex): cada movimento com a data, o tipo, a nota e o fornecedor (ou a venda, a NF-e de saída, ou o motivo do ajuste), a quantidade, o
 *    custo unitário, o valor, os lotes consumidos (PEPS) e o saldo depois, em quantidade e R$;
 *  - os botões: Importar XML (vários arquivos ou um .ZIP; a prévia de cada nota; os itens novos a ligar; confirmar as prontas), Entrada manual,
 *    Ajuste de inventário (com motivo), Pendências (os materiais das baixas sem item ligado) e Gerar PDF (folha branca, A4 paisagem).
 * Tudo grava pelas rotas `/api/estoque/*` (o servidor relê o XML e recalcula: nenhum custo vem desta tela).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Alert, Badge, Button, Drawer, Empty, Form, Input, InputNumber, Modal, Radio, Space, Spin, Table, Tag, Tooltip, Typography, Upload } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { InboxOutlined } from '@ant-design/icons'
import { Select } from '@/components/ui/app-select.component'
import { formatBRL } from '@/utils/formatters'
import { larguraDoPainel } from '@/utils/largura-do-painel'
import { dividirEmEnvios, lerArquivosDoLote, type ArquivoRecusado, type XmlDoLote } from '@/utils/estoque/arquivos-do-lote'
import { CARACTERES_POR_REQUISICAO, UNIDADES_DE_ESTOQUE, type LigacaoEnviada } from '@/utils/estoque/validacao'
import { ROTULO_DO_STATUS, type PreviaDaNota } from '@/utils/estoque/previa-da-nota'
import type { Movimentacoes, LinhaDaFichaExibida, ItemDoEstoque, PendenciaAberta, PassoDaCondicao } from '@/lib/estoque/estoque-servidor'
import type { CondicaoEnviada, SugestaoDeVinculo } from '@/utils/estoque/condicao-de-pagamento'

/** As contas que já existem no Fluxo de Caixa e podem ser as parcelas da nota (o passado); a rota não grava nada. */
export const buscadorDeVinculos = (numero: string, fornecedor: string) => async (parcelas: Array<{ vencimento: string; valor: number }>): Promise<SugestaoDeVinculo[][]> => {
    const r = await fetch('/api/estoque/notas/vinculos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numero, fornecedor, parcelas }) })
    const j = await r.json()
    if (!r.ok) throw new Error(j.error ?? 'Falha ao procurar os lançamentos existentes')
    return j.sugestoes as SugestaoDeVinculo[][]
}
import { CondicaoDePagamento, resumoDaCondicao } from './condicao-de-pagamento.component'
import { NotasEContasAPagar } from './notas-e-contas-a-pagar.component'

const NADA = '—'
const brl = (v: number | null | undefined) => (v === null || v === undefined ? NADA : formatBRL(v))
const qtd = (v: number, casas = 3) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas })
const dataBR = (iso: string) => iso.split('-').reverse().join('/')
const VERMELHO = '#ff7875'
const VERDE = '#95de64'

export const ROTULO_DO_TIPO: Record<string, { rotulo: string; cor: string }> = {
    ENTRADA: { rotulo: 'Entrada por nota', cor: 'green' },
    BAIXA: { rotulo: 'Baixa da produção', cor: 'red' },
    ESTORNO: { rotulo: 'Estorno da baixa', cor: 'blue' },
    AJUSTE_ENTRADA: { rotulo: 'Ajuste (entrada)', cor: 'gold' },
    AJUSTE_SAIDA: { rotulo: 'Ajuste (saída)', cor: 'orange' },
    SAIDA_NFE: { rotulo: 'NF-e de saída', cor: 'volcano' },
}
/** O rótulo do tipo na ficha: o estorno da NF-e de saída (a nota cancelada) não é o estorno da baixa da obra. */
export const rotuloDoTipo = (l: { tipo: string; origem: string }) =>
    l.tipo === 'ESTORNO' && l.origem === 'NFE_SAIDA' ? { rotulo: 'Estorno da NF-e de saída', cor: 'blue' } : ROTULO_DO_TIPO[l.tipo] ?? { rotulo: l.tipo, cor: 'default' }

/** O primeiro e o último dia do mês (AAAA-MM). */
export function periodoDoMes(mes: string): { de: string; ate: string } {
    const [a, m] = mes.split('-').map(Number)
    const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate()
    return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, '0')}` }
}
const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

export const REGRA_DE_IMPRESSAO_DO_ESTOQUE = `
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  body * { visibility: hidden !important; }
  .estoque-folha, .estoque-folha * { visibility: visible !important; }
  body *:has(.estoque-folha) { position: static !important; transform: none !important; overflow: visible !important; }
  html, body { background: #fff !important; }
  .estoque-folha { position: absolute; left: 0; top: 0; width: 100%; }
  .estoque-folha .estoque-nao-imprime { display: none !important; }
  .estoque-folha .ant-table-content, .estoque-folha .ant-table-body { overflow: visible !important; max-height: none !important; }
  .estoque-folha table { width: 100% !important; table-layout: fixed !important; font-size: 9px !important; }
  .estoque-folha th, .estoque-folha td { padding: 2px 3px !important; }
  .estoque-folha, .estoque-folha table, .estoque-folha th, .estoque-folha td, .estoque-folha .ant-table,
  .estoque-folha .ant-table-thead > tr > th, .estoque-folha .ant-table-tbody > tr > td, .estoque-folha .ant-table-summary td { background: #fff !important; color: #111827 !important; border-color: #d1d5db !important; }
  .estoque-folha .ant-table-thead > tr > th { background: #f3f4f6 !important; }
  .estoque-folha [data-negativo] { color: #b91c1c !important; }
  .estoque-folha thead { display: table-header-group !important; }
  .estoque-folha tr { break-inside: avoid; }
}
.estoque-folha .estoque-so-papel { display: none; }
@media print { .estoque-folha .estoque-so-papel { display: block !important; color: #111827 !important; } }
`

function QuantidadeEValor({ q, v, unidade, sinal }: { q: number; v: number; unidade?: string; sinal?: boolean }) {
    const negativo = q < 0
    return (
        <span {...(negativo ? { 'data-negativo': '' } : {})} style={{ color: negativo ? VERMELHO : undefined, whiteSpace: 'nowrap' }}>
            <strong>{sinal && q > 0 ? '+' : ''}{qtd(q)}</strong>{unidade ? ` ${unidade}` : ''}<br />
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>{brl(v)}</Typography.Text>
        </span>
    )
}

type LinhaDoPanoramaExibida = Movimentacoes['panorama'][number]

export function MovimentacoesDoEstoque({ podeEditar }: { podeEditar: boolean }) {
    const [mes, setMes] = useState(hoje().slice(0, 7))
    const [livre, setLivre] = useState<{ de: string; ate: string } | null>(null)
    const periodo = livre ?? periodoDoMes(mes)
    const [dados, setDados] = useState<Movimentacoes | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [carregando, setCarregando] = useState(false)
    const [ficha, setFicha] = useState<LinhaDoPanoramaExibida | null>(null)
    const [modal, setModal] = useState<null | 'xml' | 'manual' | 'ajuste' | 'pendencias' | 'item'>(null)
    const [pendencias, setPendencias] = useState<PendenciaAberta[]>([])
    const [imprimindo, setImprimindo] = useState(false)
    /** O painel das notas do período: 'todas', ou o id de uma nota (aberto pela ficha do item). */
    const [notaAberta, setNotaAberta] = useState<string | null>(null)

    const carregar = useCallback(async () => {
        setCarregando(true); setErro(null)
        try {
            const r = await fetch(`/api/estoque/movimentacoes?de=${periodo.de}&ate=${periodo.ate}`)
            const j = await r.json()
            if (!r.ok) { setErro(j.error ?? 'Falha ao ler as movimentações'); setDados(null) } else setDados(j)
            const p = await fetch('/api/estoque/pendencias')
            if (p.ok) setPendencias((await p.json()).pendencias ?? [])
        } catch { setErro('Falha ao ler as movimentações') } finally { setCarregando(false) }
    }, [periodo.de, periodo.ate])
    useEffect(() => { void carregar() }, [carregar])

    const fechar = (mudou: boolean) => { setModal(null); if (mudou) void carregar() }
    const gerarPdf = () => { flushSync(() => setImprimindo(true)); try { window.print() } finally { setImprimindo(false) } }

    const colunas: ColumnsType<LinhaDoPanoramaExibida> = [
        { title: 'Item', key: 'item', render: (_, l) => <span><strong>{l.descricao}</strong>{l.codigoLigado ? <Typography.Text type="secondary"> · {l.codigoLigado}</Typography.Text> : null}</span> },
        { title: 'Un.', dataIndex: 'unidade', key: 'un', width: 55 },
        { title: 'Saldo inicial', key: 'si', width: 130, align: 'right', render: (_, l) => <QuantidadeEValor q={l.inicial.quantidade} v={l.inicial.valor} /> },
        { title: 'Entradas', key: 'en', width: 130, align: 'right', render: (_, l) => <QuantidadeEValor q={l.entradas.quantidade} v={l.entradas.valor} /> },
        { title: 'Saídas', key: 'sa', width: 130, align: 'right', render: (_, l) => <QuantidadeEValor q={l.saidas.quantidade} v={l.saidas.valor} /> },
        {
            title: 'Saldo final', key: 'sf', width: 150, align: 'right',
            render: (_, l) => (
                <span data-saldo-final={l.itemId}>
                    <QuantidadeEValor q={l.final.quantidade} v={l.final.valor} />
                    {l.semCusto > 0 ? <Tooltip title="Saída sem lote: o saldo ficou negativo; a próxima entrada paga essa parte."><Tag color="red" style={{ marginTop: 2 }}>{qtd(l.semCusto)} sem custo</Tag></Tooltip> : null}
                </span>
            ),
        },
    ]

    return (
        <div className="estoque-folha" data-movimentacoes="">
            <style>{REGRA_DE_IMPRESSAO_DO_ESTOQUE}</style>
            <div className="estoque-so-papel"><strong>Movimentações do estoque</strong> — {dataBR(periodo.de)} a {dataBR(periodo.ate)}</div>
            <Space wrap className="estoque-nao-imprime" style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }}>
                <Space wrap>
                    <Radio.Group value={livre ? 'livre' : 'mes'} onChange={(e) => setLivre(e.target.value === 'livre' ? periodoDoMes(mes) : null)} optionType="button"
                        options={[{ label: 'Mês', value: 'mes' }, { label: 'Datas livres', value: 'livre' }]} />
                    {livre ? (
                        <Space>
                            <Input type="date" value={livre.de} onChange={(e) => setLivre({ ...livre, de: e.target.value })} data-periodo-de="" style={{ width: 160 }} />
                            <span>a</span>
                            <Input type="date" value={livre.ate} onChange={(e) => setLivre({ ...livre, ate: e.target.value })} data-periodo-ate="" style={{ width: 160 }} />
                        </Space>
                    ) : <Input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} data-periodo-mes="" style={{ width: 170 }} />}
                </Space>
                <Space wrap>
                    {podeEditar ? <Button type="primary" onClick={() => setModal('xml')} data-importar-xml="">Importar XML</Button> : null}
                    {podeEditar ? <Button onClick={() => setModal('manual')} data-entrada-manual="">Entrada manual</Button> : null}
                    {podeEditar ? <Button onClick={() => setModal('ajuste')} data-ajuste="">Ajuste de inventário</Button> : null}
                    {podeEditar ? <Button onClick={() => setModal('item')} data-novo-item="">Novo item</Button> : null}
                    <Button onClick={() => setNotaAberta('todas')} data-notas-e-contas="">Notas e contas a pagar</Button>
                    <Badge count={pendencias.length} size="small"><Button onClick={() => setModal('pendencias')} data-pendencias="">Pendências</Button></Badge>
                    <Button onClick={gerarPdf} data-gerar-pdf="">Gerar PDF</Button>
                </Space>
            </Space>
            {erro ? <Alert type={/migração/.test(erro) ? 'warning' : 'error'} showIcon message={erro} style={{ marginBottom: 12 }} data-erro-das-movimentacoes="" /> : null}
            <Spin spinning={carregando}>
                <Table<LinhaDoPanoramaExibida> rowKey="itemId" size="small" dataSource={dados?.panorama ?? []} columns={colunas} tableLayout="fixed" pagination={imprimindo ? false : { pageSize: 50 }}
                    className="no-mobile-stack" data-panorama=""
                    onRow={(l) => ({ onClick: () => setFicha(l), style: { cursor: 'pointer' }, 'data-linha-do-panorama': l.itemId } as React.HTMLAttributes<HTMLElement>)}
                    locale={{ emptyText: <Empty description="Nenhum movimento até o fim do período: importe um XML ou lance uma entrada manual." /> }}
                    summary={() => dados && dados.panorama.length ? (
                        <Table.Summary.Row data-total-do-estoque="">
                            <Table.Summary.Cell index={0} colSpan={2}><strong>Total do estoque</strong></Table.Summary.Cell>
                            <Table.Summary.Cell index={2} align="right">{brl(dados.total.inicial)}</Table.Summary.Cell>
                            <Table.Summary.Cell index={3} align="right">{brl(dados.total.entradas)}</Table.Summary.Cell>
                            <Table.Summary.Cell index={4} align="right">{brl(dados.total.saidas)}</Table.Summary.Cell>
                            <Table.Summary.Cell index={5} align="right"><strong>{brl(dados.total.final)}</strong></Table.Summary.Cell>
                        </Table.Summary.Row>
                    ) : null} />
            </Spin>
            <Drawer open={ficha !== null} width={larguraDoPainel()} onClose={() => setFicha(null)} title={ficha ? `Ficha do item — ${ficha.descricao}` : ''} destroyOnClose>
                {ficha && dados ? <FichaDoItem linha={ficha} ficha={dados.fichas[ficha.itemId]} aoVerNota={(id) => setNotaAberta(id)} /> : null}
            </Drawer>
            <Drawer open={notaAberta !== null} width={larguraDoPainel()} onClose={() => setNotaAberta(null)} title="Notas e contas a pagar" destroyOnClose>
                {notaAberta !== null ? <NotasEContasAPagar de={periodo.de} ate={periodo.ate} destaque={notaAberta === 'todas' ? null : notaAberta} podeEditar={podeEditar} /> : null}
            </Drawer>
            {modal === 'xml' ? <ImportarXml aoFechar={fechar} /> : null}
            {modal === 'manual' ? <EntradaManual aoFechar={fechar} /> : null}
            {modal === 'ajuste' ? <AjusteDeInventario aoFechar={fechar} /> : null}
            {modal === 'item' ? <NovoItem aoFechar={fechar} /> : null}
            {modal === 'pendencias' ? <Pendencias pendencias={pendencias} podeEditar={podeEditar} aoFechar={fechar} /> : null}
        </div>
    )
}

function documento(l: LinhaDaFichaExibida, aoVerNota?: (id: string) => void): React.ReactNode {
    if (l.nota) {
        const texto = `NF ${l.nota.numero}-${l.nota.serie} · ${l.nota.fornecedor}${l.origem === 'MANUAL' ? ' (manual)' : ''}`
        return aoVerNota ? <Button type="link" size="small" style={{ padding: 0, height: 'auto', whiteSpace: 'normal', textAlign: 'left' }} onClick={() => aoVerNota(l.nota!.id)} data-ver-nota={l.nota.id}>{texto} · contas a pagar</Button> : texto
    }
    if (l.venda) return `Venda ${l.venda}`
    if (l.saida) {
        const texto = `NF-e de saída ${l.saida.numero}-${l.saida.serie}, item ${l.saida.item} (código ${l.saida.codigo})`
        return <Tooltip title={`Chave ${l.saida.chave}`}><span data-nfe-de-saida={l.saida.chave}>{texto}{l.tipo === 'ESTORNO' && l.motivo ? ` · ${l.motivo}` : ''}</span></Tooltip>
    }
    return l.motivo ?? NADA
}

export function FichaDoItem({ linha, ficha, aoVerNota }: { linha: LinhaDoPanoramaExibida; ficha: Movimentacoes['fichas'][string] | undefined; aoVerNota?: (notaId: string) => void }) {
    if (!ficha) return <Empty description="Sem movimentos no período." />
    return (
        <div data-ficha={linha.itemId}>
            <Typography.Paragraph type="secondary">Saldo no início do período: <strong>{qtd(ficha.inicial.quantidade)} {linha.unidade}</strong> · {brl(ficha.inicial.valor)}. O custo é por lotes (PEPS): cada saída consome os lotes mais antigos primeiro.</Typography.Paragraph>
            <Table<LinhaDaFichaExibida> rowKey="id" size="small" pagination={false} dataSource={ficha.linhas} tableLayout="fixed" className="no-mobile-stack"
                columns={[
                    { title: 'Data', key: 'd', width: 104, render: (_, l) => dataBR(l.data) },
                    { title: 'Tipo', key: 't', width: 130, render: (_, l) => <Tag color={rotuloDoTipo(l).cor}>{rotuloDoTipo(l).rotulo}</Tag> },
                    { title: 'Documento', key: 'doc', render: (_, l) => documento(l, aoVerNota) },
                    { title: 'Quantidade', key: 'q', width: 100, align: 'right', render: (_, l) => <span style={{ color: l.quantidade < 0 ? VERMELHO : VERDE }}>{l.quantidade > 0 ? '+' : ''}{qtd(l.quantidade)}</span> },
                    { title: 'Custo unit.', key: 'c', width: 100, align: 'right', render: (_, l) => brl(l.custoUnitario) },
                    { title: 'Valor', key: 'v', width: 110, align: 'right', render: (_, l) => brl(l.valor) },
                    {
                        title: 'Lotes', key: 'l', width: 210,
                        render: (_, l) => (
                            <span style={{ fontSize: 11 }}>
                                {l.consumos.map((c) => <div key={c.loteId + c.em}>{qtd(c.quantidade)} × {brl(c.custoUnitario)} · {c.rotulo}</div>)}
                                {l.cobriu.length ? <div>pagou {qtd(l.cobriu.reduce((s, c) => s + c.quantidade, 0))} sem custo de saída anterior</div> : null}
                                {l.semCusto > 0 ? <div style={{ color: VERMELHO }}>{qtd(l.semCusto)} sem lote (saldo negativo)</div> : null}
                            </span>
                        ),
                    },
                    { title: 'Saldo depois', key: 's', width: 120, align: 'right', render: (_, l) => <QuantidadeEValor q={l.saldoQuantidade} v={l.saldoValor} unidade={linha.unidade} /> },
                ]} />
        </div>
    )
}

// ── importar XML ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

type LigacaoNaTela = { modo: 'novo' | 'existente'; itemId?: string; fator: number; descricao: string; unidadeEstoque: string; ncm: string | null; codigoLigado: string }
const chaveDoNovo = (cnpj: string, codigo: string, unidade: string) => `${cnpj}|${codigo}|${unidade}`

export function ligacoesParaEnviar(tela: Record<string, LigacaoNaTela>, aLigar: PreviaDaNota['aLigar']): LigacaoEnviada[] {
    const saida: LigacaoEnviada[] = []
    for (const a of aLigar) {
        const l = tela[chaveDoNovo(a.cnpj, a.codigo, a.unidadeComercial)]
        if (!l) continue
        if (l.modo === 'existente') { if (l.itemId) saida.push({ cnpj: a.cnpj, codigo: a.codigo, unidadeComercial: a.unidadeComercial, fator: l.fator, itemId: l.itemId, novo: null }); continue }
        saida.push({ cnpj: a.cnpj, codigo: a.codigo, unidadeComercial: a.unidadeComercial, fator: l.fator, itemId: null,
            novo: { descricao: l.descricao, ncm: l.ncm, cest: a.cest, ean: a.ean, unidadeEstoque: l.unidadeEstoque as LigacaoEnviada['novo']['unidadeEstoque'], codigoLigado: l.codigoLigado.trim() || null } })
    }
    return saida
}

function ImportarXml({ aoFechar }: { aoFechar: (mudou: boolean) => void }) {
    const [arquivos, setArquivos] = useState<File[]>([])
    const [xmls, setXmls] = useState<XmlDoLote[]>([])
    const [recusados, setRecusados] = useState<ArquivoRecusado[]>([])
    const [previas, setPrevias] = useState<PreviaDaNota[]>([])
    const [itens, setItens] = useState<ItemDoEstoque[]>([])
    const [ligacoes, setLigacoes] = useState<Record<string, LigacaoNaTela>>({})
    const [erro, setErro] = useState<string | null>(null)
    const [ocupado, setOcupado] = useState(false)
    const [resultado, setResultado] = useState<{ gravadas: Array<{ arquivo: string; contas?: number; vinculadas?: number }>; pendentes: Array<{ arquivo: string; motivo: string }> } | null>(null)
    const [passo, setPasso] = useState<PassoDaCondicao | null>(null)
    const [condicoes, setCondicoes] = useState<Record<string, CondicaoEnviada>>({})
    const [editando, setEditando] = useState<string | null>(null)

    const aLigar = useMemo(() => {
        const vistos = new Map<string, PreviaDaNota['aLigar'][number]>()
        for (const p of previas) for (const a of p.aLigar) vistos.set(chaveDoNovo(a.cnpj, a.codigo, a.unidadeComercial), a)
        return [...vistos.values()]
    }, [previas])

    const enviar = async (url: string, lista: XmlDoLote[], extras: Record<string, unknown>) => {
        const respostas: Array<Record<string, unknown>> = []
        for (const envio of dividirEmEnvios(lista, CARACTERES_POR_REQUISICAO)) {
            const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ arquivos: envio, ...extras }) })
            const j = await r.json()
            if (!r.ok) throw new Error(j.error ?? 'Falha no envio')
            respostas.push(j)
        }
        return respostas
    }
    const lerEPrever = async (lista: XmlDoLote[], lig: LigacaoEnviada[]) => {
        const rs = await enviar('/api/estoque/notas/previa', lista, { ligacoes: lig })
        setPrevias(rs.flatMap((r) => r.previas as PreviaDaNota[]))
        setItens((rs[0]?.itens as ItemDoEstoque[]) ?? [])
        const passos = rs.map((r) => r.passo as PassoDaCondicao | undefined).filter((x): x is PassoDaCondicao => !!x)
        setPasso(passos.length ? { ...passos[0], sugestoes: Object.assign({}, ...passos.map((x) => x.sugestoes)) } : null)
    }
    const prever = async () => {
        setOcupado(true); setErro(null); setResultado(null)
        try {
            const lidos = await lerArquivosDoLote(await Promise.all(arquivos.map(async (f) => ({ nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))))
            setRecusados(lidos.recusados)
            if (lidos.recusaDoEnvio) { setErro(lidos.recusaDoEnvio); return }
            setXmls(lidos.xmls)
            if (lidos.xmls.length) await lerEPrever(lidos.xmls, [])
        } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
    }
    const aplicar = async () => {
        setOcupado(true); setErro(null)
        try { await lerEPrever(xmls, ligacoesParaEnviar(ligacoes, aLigar)) } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
    }
    const prontas = previas.filter((p) => p.status === 'PRONTA')
    const semCondicao = prontas.filter((p) => p.nota && !condicoes[p.nota.chave])
    const confirmar = async () => {
        setOcupado(true); setErro(null)
        try {
            const nomes = new Set(prontas.map((p) => p.arquivo))
            const lista = xmls.filter((x) => nomes.has(x.nome))
            const chaveDoArquivo = new Map(prontas.map((p) => [p.arquivo, p.nota?.chave ?? '']))
            const rs: Array<Record<string, unknown>> = []
            // cada envio leva as condições das SUAS notas (o servidor recusa a condição de nota que não veio)
            for (const envio of dividirEmEnvios(lista, CARACTERES_POR_REQUISICAO)) {
                const doEnvio = envio.map((x) => chaveDoArquivo.get(x.nome)).filter((c): c is string => !!c && !!condicoes[c])
                const r = await fetch('/api/estoque/notas/confirmar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ arquivos: envio, ligacoes: ligacoesParaEnviar(ligacoes, aLigar), condicoes: doEnvio.map((chave) => ({ chave, ...condicoes[chave] })) }) })
                const j = await r.json()
                if (!r.ok) throw new Error(j.error ?? 'Falha no envio')
                rs.push(j)
            }
            setResultado({ gravadas: rs.flatMap((r) => r.gravadas as Array<{ arquivo: string; contas?: number; vinculadas?: number }>), pendentes: rs.flatMap((r) => r.pendentes as Array<{ arquivo: string; motivo: string }>) })
        } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
    }
    const mudar = (k: string, l: Partial<LigacaoNaTela>, base: LigacaoNaTela) => setLigacoes((x) => ({ ...x, [k]: { ...base, ...x[k], ...l } }))
    const avisos = [...new Set(previas.flatMap((p) => p.avisos))]

    return (
        <Modal open title="Importar XML de NF-e" width={larguraDoPainel()} onCancel={() => aoFechar(!!resultado?.gravadas.length)} footer={null} destroyOnClose>
            <div data-importar-xml-modal="">
                <Upload.Dragger multiple accept=".xml,.zip" beforeUpload={(f) => { setArquivos((a) => [...a, f]); return false }} fileList={[]} data-arrastar-xml="">
                    <p className="ant-upload-drag-icon"><InboxOutlined /></p>
                    <p>Arraste os XMLs (ou um .ZIP com XMLs) ou clique para escolher.</p>
                    <Typography.Text type="secondary">Até 50 arquivos ou 20 MB por envio. Cada XML é uma nota (NF-e modelo 55).</Typography.Text>
                </Upload.Dragger>
                {arquivos.length ? (
                    <Space style={{ margin: '8px 0' }} wrap>
                        <Typography.Text>{arquivos.length} arquivo(s): {arquivos.map((f) => f.name).join(', ')}</Typography.Text>
                        <Button type="primary" onClick={prever} loading={ocupado} data-ler-xml="">Ler e conferir</Button>
                        <Button onClick={() => { setArquivos([]); setPrevias([]); setXmls([]); setRecusados([]) }}>Limpar</Button>
                    </Space>
                ) : null}
                {erro ? <Alert type="error" showIcon message={erro} style={{ margin: '8px 0' }} data-erro-do-xml="" /> : null}
                {recusados.length ? <Alert type="warning" showIcon style={{ margin: '8px 0' }} message="Arquivos recusados" description={<ul style={{ margin: 0 }}>{recusados.map((r) => <li key={r.nome}>{r.nome}: {r.motivo}</li>)}</ul>} /> : null}
                {avisos.length ? <Alert type="info" showIcon style={{ margin: '8px 0' }} message={<ul style={{ margin: 0, paddingLeft: 18 }}>{avisos.map((a) => <li key={a}>{a}</li>)}</ul>} data-avisos-do-xml="" /> : null}
                {previas.length ? (
                    <TabelaDasPrevias previas={previas} colunaDaCondicao={(p) => (p.status === 'PRONTA' && p.nota ? (
                        <Space size={4} data-condicao-da-nota={p.nota.chave}>
                            {resumoDaCondicao(condicoes[p.nota.chave])}
                            <Button size="small" onClick={() => setEditando(p.nota!.chave)} disabled={!!resultado} data-informar-condicao="">{condicoes[p.nota.chave] ? 'Editar' : 'Informar'}</Button>
                        </Space>
                    ) : null)} />
                ) : null}
                {editando && passo ? (() => {
                    const p = previas.find((x) => x.nota?.chave === editando)
                    if (!p?.nota) return null
                    return (
                        <CondicaoDePagamento aberto nota={{ numero: p.nota.numero, serie: p.nota.serie, fornecedor: p.nota.emitente.nome, cnpj: p.nota.emitente.cnpj, emitidaEm: p.nota.emitidaEm, chave: p.nota.chave }}
                            valorAPagar={p.nota.valorTotal} sugestao={passo.sugestoes[editando] ?? null} duplicataLivre={false} categorias={passo.categorias} categoriaPadrao={passo.categoriaPadrao}
                            inicial={condicoes[editando]} aoCancelar={() => setEditando(null)} buscarVinculos={buscadorDeVinculos(p.nota.numero, p.nota.emitente.nome)}
                            aoConfirmar={(c) => { setCondicoes((x) => ({ ...x, [editando]: c })); setEditando(null) }} />
                    )
                })() : null}
                {prontas.length && semCondicao.length && !resultado ? <Alert type="warning" showIcon style={{ marginTop: 8 }} data-falta-condicao=""
                    message={`Falta a condição de pagamento de ${semCondicao.length} nota(s) pronta(s): o aceite de cada nota leva as parcelas ao Fluxo de Caixa (ou "lançar sem financeiro", com o motivo).`} /> : null}
                {aLigar.length ? (
                    <div style={{ marginTop: 12 }} data-itens-a-ligar="">
                        <Typography.Title level={5}>Itens novos a ligar ({aLigar.length})</Typography.Title>
                        <Typography.Paragraph type="secondary">Na primeira vez, cada código do fornecedor é ligado a um item do estoque (criar um, ou ligar a um que já existe) com o fator para a unidade de estoque (1 barra de 6 m em metros = 6). Ligado uma vez, as notas seguintes desse fornecedor e código entram sozinhas. Ligar ao código da tabela de preço é opcional: é a ponte da baixa da produção.</Typography.Paragraph>
                        {aLigar.map((a) => {
                            const k = chaveDoNovo(a.cnpj, a.codigo, a.unidadeComercial)
                            const unidade = (UNIDADES_DE_ESTOQUE as readonly string[]).includes(a.unidadeComercial.toUpperCase()) ? a.unidadeComercial.toUpperCase() : 'UN'
                            const base: LigacaoNaTela = { modo: 'novo', fator: 1, descricao: a.descricao, unidadeEstoque: unidade, ncm: a.ncm, codigoLigado: '' }
                            const l = { ...base, ...ligacoes[k] }
                            return (
                                <div key={k} data-item-a-ligar={a.codigo} style={{ border: '1px solid var(--color-border, #303030)', borderRadius: 6, padding: 8, marginBottom: 8 }}>
                                    <div><strong>{a.codigo}</strong> · {a.descricao} · <Typography.Text type="secondary">{a.fornecedor} · {a.unidadeComercial}{a.ncm ? ` · NCM ${a.ncm}` : ''}</Typography.Text></div>
                                    <Space wrap style={{ marginTop: 6 }}>
                                        <Radio.Group value={l.modo} onChange={(e) => mudar(k, { modo: e.target.value }, base)} optionType="button" size="small"
                                            options={[{ label: 'Criar item', value: 'novo' }, { label: 'Ligar a existente', value: 'existente' }]} />
                                        {l.modo === 'existente' ? (
                                            <Select style={{ minWidth: 260 }} placeholder="Item do estoque" value={l.itemId} onChange={(v: string) => mudar(k, { itemId: v }, base)}
                                                options={itens.map((i) => ({ value: i.id, label: `${i.descricao} (${i.unidadeEstoque})` }))} showSearch optionFilterProp="label" />
                                        ) : (
                                            <>
                                                <Input style={{ width: 240 }} value={l.descricao} onChange={(e) => mudar(k, { descricao: e.target.value }, base)} placeholder="Descrição" />
                                                <Select style={{ width: 90 }} value={l.unidadeEstoque} onChange={(v: string) => mudar(k, { unidadeEstoque: v }, base)} options={UNIDADES_DE_ESTOQUE.map((u) => ({ value: u, label: u }))} />
                                                <Input style={{ width: 170 }} value={l.codigoLigado} onChange={(e) => mudar(k, { codigoLigado: e.target.value }, base)} placeholder="Cód. da tabela (opcional)" />
                                            </>
                                        )}
                                        <span>Fator <InputNumber min={0.000001} value={l.fator} onChange={(v) => mudar(k, { fator: Number(v) || 0 }, base)} decimalSeparator="," style={{ width: 90 }} data-fator="" /></span>
                                    </Space>
                                </div>
                            )
                        })}
                        <Button onClick={aplicar} loading={ocupado} data-aplicar-ligacoes="">Aplicar as ligações e conferir de novo</Button>
                    </div>
                ) : null}
                {resultado ? (
                    <Alert type={resultado.pendentes.length ? 'warning' : 'success'} showIcon style={{ marginTop: 12 }} data-resultado-da-importacao=""
                        message={`${resultado.gravadas.length} nota(s) gravada(s), ${resultado.gravadas.reduce((s, g) => s + (g.contas ?? 0), 0)} conta(s) a pagar lançada(s) no Fluxo de Caixa, ${resultado.gravadas.reduce((s, g) => s + (g.vinculadas ?? 0), 0)} vinculada(s) a lançamento(s) existente(s)${resultado.pendentes.length ? `; ${resultado.pendentes.length} pendente(s)` : ''}.`}
                        description={resultado.pendentes.length ? <ul style={{ margin: 0 }}>{resultado.pendentes.map((p) => <li key={p.arquivo}>{p.arquivo}: {p.motivo}</li>)}</ul> : null} />
                ) : null}
                <Space style={{ marginTop: 12, width: '100%', justifyContent: 'flex-end' }}>
                    <Button onClick={() => aoFechar(!!resultado?.gravadas.length)}>Fechar</Button>
                    <Button type="primary" disabled={!prontas.length || !!resultado || semCondicao.length > 0} loading={ocupado} onClick={confirmar} data-confirmar-prontas="">Aceitar {prontas.length} nota(s) pronta(s)</Button>
                </Space>
            </div>
        </Modal>
    )
}

const COR_DO_STATUS: Record<string, string> = { PRONTA: 'green', ITENS_A_LIGAR: 'gold', DUPLICADA: 'default', INVALIDA: 'red' }

/** A lista das notas do lote, com o status e o motivo de cada uma; a linha da nota abre os itens com o custo (bruto, crédito, não recuperável, líquido). */
export function TabelaDasPrevias({ previas, colunaDaCondicao }: { previas: PreviaDaNota[]; colunaDaCondicao?: (p: PreviaDaNota) => React.ReactNode }) {
    return (
        <Table<PreviaDaNota> rowKey="arquivo" size="small" pagination={false} dataSource={previas} style={{ marginTop: 8 }} data-previa-das-notas="" className="no-mobile-stack"
            expandable={{ rowExpandable: (p) => p.itens.length > 0, expandedRowRender: (p) => <ItensDaNota previa={p} /> }}
            columns={[
                { title: 'Arquivo', dataIndex: 'arquivo', key: 'a', ellipsis: true },
                { title: 'Nota', key: 'n', width: 120, render: (_, p) => (p.nota ? `${p.nota.numero}-${p.nota.serie}` : NADA) },
                { title: 'Emissão', key: 'e', width: 100, render: (_, p) => (p.nota ? dataBR(p.nota.emitidaEm) : NADA) },
                { title: 'Fornecedor', key: 'f', ellipsis: true, render: (_, p) => p.nota?.emitente.nome ?? NADA },
                { title: 'Líquido', key: 'l', width: 120, align: 'right', render: (_, p) => (p.itens.length ? brl(p.itens.reduce((s, i) => s + i.valorLiquido, 0)) : NADA) },
                { title: 'Total', key: 't', width: 110, align: 'right', render: (_, p) => brl(p.nota?.valorTotal) },
                { title: 'Status', key: 's', width: 260, render: (_, p) => <span data-status-da-nota={p.status}><Tag color={COR_DO_STATUS[p.status]}>{ROTULO_DO_STATUS[p.status]}</Tag>{p.motivo ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>{p.motivo}</Typography.Text> : null}</span> },
                ...(colunaDaCondicao ? [{ title: 'Condição de pagamento', key: 'cp', width: 200, render: (_: unknown, p: PreviaDaNota) => colunaDaCondicao(p) }] : []),
            ]} />
    )
}

export function ItensDaNota({ previa }: { previa: PreviaDaNota }) {
    return (
        <Table rowKey="numero" size="small" pagination={false} dataSource={previa.itens} className="no-mobile-stack" data-itens-da-nota={previa.arquivo}
            columns={[
                { title: '#', dataIndex: 'numero', key: 'n', width: 40 },
                { title: 'Código', dataIndex: 'codigo', key: 'c', width: 110 },
                { title: 'Descrição', dataIndex: 'descricao', key: 'd', ellipsis: true },
                { title: 'Qtd (nota)', key: 'q', width: 110, align: 'right', render: (_, i) => `${qtd(i.quantidadeComercial)} ${i.unidadeComercial}` },
                { title: 'Bruto', dataIndex: 'valorBruto', key: 'b', width: 110, align: 'right', render: brl },
                {
                    title: 'Crédito', key: 'cr', width: 120, align: 'right',
                    render: (_, i) => (
                        <Tooltip title={<div>ICMS {brl(i.creditos.icms)} · PIS {brl(i.creditos.pis)} · COFINS {brl(i.creditos.cofins)} · IPI {brl(i.creditos.ipi)}{Object.entries(i.semCredito).map(([t, m]) => <div key={t}>{t.toUpperCase()}: {m}</div>)}</div>}>
                            <span>− {brl(i.creditoTotal)}</span>
                        </Tooltip>
                    ),
                },
                { title: 'Não recuperável', dataIndex: 'naoRecuperavel', key: 'nr', width: 120, align: 'right', render: brl },
                { title: 'Líquido', dataIndex: 'valorLiquido', key: 'l', width: 110, align: 'right', render: brl },
                { title: 'No estoque', key: 'e', width: 170, align: 'right', render: (_, i) => (i.estoque && i.ligacao ? <span>{qtd(i.estoque.quantidade)} {i.ligacao.unidadeEstoque} × {brl(i.estoque.custoUnitario)}</span> : <Tag color="gold">a ligar</Tag>) },
            ]} />
    )
}

// ── entrada manual, ajuste, novo item, pendências ─────────────────────────────────────────────────────────────────────────────────────────────

function useItens() {
    const [itens, setItens] = useState<ItemDoEstoque[]>([])
    useEffect(() => { fetch('/api/estoque/itens').then((r) => (r.ok ? r.json() : { itens: [] as ItemDoEstoque[] })).then((j: { itens?: ItemDoEstoque[] }) => setItens(j.itens ?? [])).catch(() => setItens([])) }, [])
    return itens
}
async function postar(url: string, corpo: unknown): Promise<string | null> {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    if (r.ok) return null
    return (await r.json().catch(() => ({}))).error ?? 'Falha ao gravar'
}
const imp = (cst: unknown, valor: unknown) => (cst || (valor !== undefined && valor !== null) ? { cst: cst ? String(cst) : null, valor: valor === undefined || valor === null ? null : Number(valor) } : null)

/** As categorias de despesa do regime e a padrão (o passo da condição de pagamento da entrada manual). */
function useCategorias() {
    const [c, setC] = useState<Pick<PassoDaCondicao, 'categorias' | 'categoriaPadrao'>>({ categorias: [], categoriaPadrao: null })
    useEffect(() => {
        fetch(`/api/estoque/notas?de=${hoje()}&ate=${hoje()}`).then((r) => (r.ok ? r.json() : null))
            .then((j: { categorias?: PassoDaCondicao['categorias']; categoriaPadrao?: string | null } | null): void => { if (j) setC({ categorias: j.categorias ?? [], categoriaPadrao: j.categoriaPadrao ?? null }) })
            .catch((): void => undefined)
    }, [])
    return c
}

function EntradaManual({ aoFechar }: { aoFechar: (mudou: boolean) => void }) {
    const itens = useItens()
    const categorias = useCategorias()
    const [form] = Form.useForm()
    const [erro, setErro] = useState<string | null>(null)
    const [gravando, setGravando] = useState(false)
    const [condicao, setCondicao] = useState<CondicaoEnviada | undefined>(undefined)
    const [abrirCondicao, setAbrirCondicao] = useState(false)
    const valores = Form.useWatch([], form) as Record<string, unknown> | undefined
    const gravar = async () => {
        const v = await form.validateFields()
        if (!condicao) { setErro('Informe a condição de pagamento (as parcelas, ou "lançar sem financeiro" com o motivo): a nota não entra sem o aceite.'); return }
        setGravando(true)
        const corpo = {
            cnpj: String(v.cnpj).replace(/\D/g, ''), razaoSocial: v.razaoSocial, uf: v.uf || null, numero: String(v.numero), serie: String(v.serie ?? '1'), emitidaEm: v.emitidaEm, dataEntrada: v.dataEntrada,
            valorTotal: Number(v.valorTotal), condicao,
            itens: (v.itens ?? []).map((i: Record<string, unknown>) => ({
                itemId: i.itemId, codigoFornecedor: i.codigoFornecedor, unidadeComercial: i.unidadeComercial, fator: Number(i.fator), quantidade: Number(i.quantidade), valorProduto: Number(i.valorProduto),
                frete: i.frete ?? null, seguro: null as number | null, desconto: i.desconto ?? null, outras: i.outras ?? null, icmsSt: i.icmsSt ?? null,
                icms: imp(i.icmsCst, i.icmsValor), ipi: imp(i.ipiCst, i.ipiValor), pis: imp(i.pisCst, i.pisValor), cofins: imp(i.cofinsCst, i.cofinsValor),
            })),
        }
        const e = await postar('/api/estoque/notas/manual', corpo)
        setGravando(false)
        if (e) setErro(e); else aoFechar(true)
    }
    return (
        <Modal open title="Entrada manual (nota em papel ou acerto)" width={larguraDoPainel()} onCancel={() => aoFechar(false)} onOk={gravar} okText="Gravar a entrada" confirmLoading={gravando} destroyOnClose>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="O lote nasce igual ao da nota XML, com a origem MANUAL: o crédito sai da mesma matriz (regime × segmento) a partir dos impostos que você informar." />
            {erro ? <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} data-erro-da-manual="" /> : null}
            <Form form={form} layout="vertical" initialValues={{ serie: '1', emitidaEm: hoje(), dataEntrada: hoje(), itens: [{ fator: 1 }] }} data-form-manual="">
                <Space wrap>
                    <Form.Item name="cnpj" label="CNPJ do fornecedor" rules={[{ required: true }]}><Input style={{ width: 180 }} /></Form.Item>
                    <Form.Item name="razaoSocial" label="Razão social" rules={[{ required: true }]}><Input style={{ width: 260 }} /></Form.Item>
                    <Form.Item name="uf" label="UF"><Input style={{ width: 60 }} maxLength={2} /></Form.Item>
                    <Form.Item name="numero" label="Nº da nota" rules={[{ required: true }]}><Input style={{ width: 110 }} /></Form.Item>
                    <Form.Item name="serie" label="Série"><Input style={{ width: 60 }} /></Form.Item>
                    <Form.Item name="emitidaEm" label="Emissão" rules={[{ required: true }]}><Input type="date" /></Form.Item>
                    <Form.Item name="dataEntrada" label="Entrada" rules={[{ required: true }]}><Input type="date" /></Form.Item>
                    <Form.Item name="valorTotal" label="Total da nota (R$)" rules={[{ required: true }]} tooltip="O que o fornecedor cobra: é o valor que as parcelas fecham."><InputNumber min={0.01} decimalSeparator="," style={{ width: 140 }} data-total-da-manual="" /></Form.Item>
                    <Form.Item label="Condição de pagamento">
                        <Space>{resumoDaCondicao(condicao)}<Button onClick={() => setAbrirCondicao(true)} disabled={!valores?.valorTotal || !valores?.cnpj || !valores?.numero} data-condicao-da-manual="">{condicao ? 'Editar' : 'Informar'}</Button></Space>
                    </Form.Item>
                </Space>
                {abrirCondicao && valores ? (
                    <CondicaoDePagamento aberto duplicataLivre sugestao={null} categorias={categorias.categorias} categoriaPadrao={categorias.categoriaPadrao} inicial={condicao}
                        nota={{ numero: String(valores.numero ?? ''), serie: String(valores.serie ?? '1'), fornecedor: String(valores.razaoSocial ?? ''), cnpj: String(valores.cnpj ?? '').replace(/\D/g, ''), emitidaEm: String(valores.emitidaEm ?? hoje()), chave: null }}
                        valorAPagar={Number(valores.valorTotal) || null} aoCancelar={() => setAbrirCondicao(false)} buscarVinculos={buscadorDeVinculos(String(valores.numero ?? ''), String(valores.razaoSocial ?? ''))} aoConfirmar={(c) => { setCondicao(c); setAbrirCondicao(false) }} />
                ) : null}
                <Form.List name="itens">
                    {(campos, { add, remove }) => (
                        <>
                            {campos.map((c) => (
                                <div key={c.key} style={{ border: '1px solid var(--color-border, #303030)', borderRadius: 6, padding: 8, marginBottom: 8 }}>
                                    <Space wrap>
                                        <Form.Item name={[c.name, 'itemId']} label="Item do estoque" rules={[{ required: true }]}>
                                            <Select style={{ width: 240 }} options={itens.map((i) => ({ value: i.id, label: `${i.descricao} (${i.unidadeEstoque})` }))} showSearch optionFilterProp="label" />
                                        </Form.Item>
                                        <Form.Item name={[c.name, 'codigoFornecedor']} label="Código na nota" rules={[{ required: true }]}><Input style={{ width: 110 }} /></Form.Item>
                                        <Form.Item name={[c.name, 'unidadeComercial']} label="Un. da nota" rules={[{ required: true }]}><Input style={{ width: 70 }} /></Form.Item>
                                        <Form.Item name={[c.name, 'fator']} label="Fator" rules={[{ required: true }]}><InputNumber min={0.000001} decimalSeparator="," style={{ width: 80 }} /></Form.Item>
                                        <Form.Item name={[c.name, 'quantidade']} label="Quantidade" rules={[{ required: true }]}><InputNumber min={0} decimalSeparator="," /></Form.Item>
                                        <Form.Item name={[c.name, 'valorProduto']} label="Valor do produto (R$)" rules={[{ required: true }]}><InputNumber min={0} decimalSeparator="," /></Form.Item>
                                    </Space>
                                    <Space wrap>
                                        <Form.Item name={[c.name, 'frete']} label="Frete"><InputNumber min={0} decimalSeparator="," /></Form.Item>
                                        <Form.Item name={[c.name, 'desconto']} label="Desconto"><InputNumber min={0} decimalSeparator="," /></Form.Item>
                                        <Form.Item name={[c.name, 'outras']} label="Outras (DIFAL…)"><InputNumber min={0} decimalSeparator="," /></Form.Item>
                                        <Form.Item name={[c.name, 'icmsSt']} label="ICMS-ST"><InputNumber min={0} decimalSeparator="," /></Form.Item>
                                        {(['icms', 'ipi', 'pis', 'cofins'] as const).map((t) => (
                                            <Space key={t} size={2}>
                                                <Form.Item name={[c.name, `${t}Cst`]} label={`${t.toUpperCase()} CST`}><Input style={{ width: 60 }} /></Form.Item>
                                                <Form.Item name={[c.name, `${t}Valor`]} label="R$"><InputNumber min={0} decimalSeparator="," style={{ width: 90 }} /></Form.Item>
                                            </Space>
                                        ))}
                                        <Button danger size="small" onClick={() => remove(c.name)}>Remover item</Button>
                                    </Space>
                                </div>
                            ))}
                            <Button onClick={() => add({ fator: 1 })}>+ Item</Button>
                        </>
                    )}
                </Form.List>
            </Form>
        </Modal>
    )
}

function AjusteDeInventario({ aoFechar }: { aoFechar: (mudou: boolean) => void }) {
    const itens = useItens()
    const [form] = Form.useForm()
    const tipo = Form.useWatch('tipo', form)
    const [erro, setErro] = useState<string | null>(null)
    const gravar = async () => {
        const v = await form.validateFields()
        const e = await postar('/api/estoque/ajuste', { itemId: v.itemId, data: v.data, tipo: v.tipo, quantidade: Number(v.quantidade), custoUnitario: v.tipo === 'AJUSTE_ENTRADA' ? Number(v.custoUnitario) : null, motivo: v.motivo })
        if (e) setErro(e); else aoFechar(true)
    }
    return (
        <Modal open title="Ajuste de inventário" onCancel={() => aoFechar(false)} onOk={gravar} okText="Gravar o ajuste" destroyOnClose>
            {erro ? <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} /> : null}
            <Form form={form} layout="vertical" initialValues={{ tipo: 'AJUSTE_SAIDA', data: hoje() }} data-form-ajuste="">
                <Form.Item name="itemId" label="Item" rules={[{ required: true }]}><Select options={itens.map((i) => ({ value: i.id, label: `${i.descricao} (${i.unidadeEstoque})` }))} showSearch optionFilterProp="label" /></Form.Item>
                <Form.Item name="tipo" label="Tipo"><Radio.Group options={[{ label: 'Saída (perda, quebra, contagem a menos)', value: 'AJUSTE_SAIDA' }, { label: 'Entrada (sobra na contagem)', value: 'AJUSTE_ENTRADA' }]} /></Form.Item>
                <Space wrap>
                    <Form.Item name="data" label="Data" rules={[{ required: true }]}><Input type="date" /></Form.Item>
                    <Form.Item name="quantidade" label="Quantidade" rules={[{ required: true }]}><InputNumber min={0} decimalSeparator="," /></Form.Item>
                    {tipo === 'AJUSTE_ENTRADA' ? <Form.Item name="custoUnitario" label="Custo unitário (R$)" rules={[{ required: true }]}><InputNumber min={0} decimalSeparator="," /></Form.Item> : null}
                </Space>
                <Form.Item name="motivo" label="Motivo" rules={[{ required: true, min: 3 }]}><Input.TextArea rows={2} maxLength={500} /></Form.Item>
            </Form>
        </Modal>
    )
}

function NovoItem({ aoFechar }: { aoFechar: (mudou: boolean) => void }) {
    const [form] = Form.useForm()
    const [erro, setErro] = useState<string | null>(null)
    const gravar = async () => {
        const v = await form.validateFields()
        const e = await postar('/api/estoque/itens', { descricao: v.descricao, ncm: v.ncm || null, cest: v.cest || null, ean: v.ean || null, unidadeEstoque: v.unidadeEstoque, codigoLigado: v.codigoLigado?.trim() || null })
        if (e) setErro(e); else aoFechar(true)
    }
    return (
        <Modal open title="Novo item do estoque" onCancel={() => aoFechar(false)} onOk={gravar} okText="Criar" destroyOnClose>
            {erro ? <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} /> : null}
            <Form form={form} layout="vertical" initialValues={{ unidadeEstoque: 'UN' }}>
                <Form.Item name="descricao" label="Descrição" rules={[{ required: true }]}><Input maxLength={300} /></Form.Item>
                <Space wrap>
                    <Form.Item name="unidadeEstoque" label="Unidade de estoque"><Select style={{ width: 100 }} options={UNIDADES_DE_ESTOQUE.map((u) => ({ value: u, label: u }))} /></Form.Item>
                    <Form.Item name="ncm" label="NCM"><Input style={{ width: 110 }} maxLength={8} /></Form.Item>
                    <Form.Item name="cest" label="CEST"><Input style={{ width: 100 }} maxLength={7} /></Form.Item>
                    <Form.Item name="ean" label="EAN"><Input style={{ width: 150 }} maxLength={14} /></Form.Item>
                </Space>
                <Form.Item name="codigoLigado" label="Código da tabela de preço (opcional: liga a baixa da produção)"><Input maxLength={60} /></Form.Item>
            </Form>
        </Modal>
    )
}

function Pendencias({ pendencias, podeEditar, aoFechar }: { pendencias: PendenciaAberta[]; podeEditar: boolean; aoFechar: (mudou: boolean) => void }) {
    const itens = useItens()
    const [escolha, setEscolha] = useState<Record<string, string>>({})
    const [erro, setErro] = useState<string | null>(null)
    const [mudou, setMudou] = useState(false)
    const [resolvidas, setResolvidas] = useState<Set<string>>(new Set())
    const ligar = async (p: PendenciaAberta) => {
        setErro(null)
        const e = await postar('/api/estoque/pendencias/resolver', { pendenciaId: p.id, itemId: escolha[p.id] })
        if (e) setErro(`${p.codigo}: ${e}`); else { setMudou(true); setResolvidas((s) => new Set(s).add(p.id)) }
    }
    const motivo: Record<string, string> = { SEM_ITEM: 'sem item ligado', SEM_CODIGO: 'sem código na tabela', UNIDADE: 'unidade não converte', SEM_PLANO: 'sem plano de barras' }
    return (
        <Modal open title="Pendências da baixa da produção" width={larguraDoPainel()} footer={<Button onClick={() => aoFechar(mudou)}>Fechar</Button>} onCancel={() => aoFechar(mudou)} destroyOnClose>
            <Typography.Paragraph type="secondary">Materiais das obras finalizadas que não baixaram: ligue cada código a um item do estoque, e ele baixa na data da finalização (o código fica ligado ao item para as próximas baixas).</Typography.Paragraph>
            {erro ? <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} /> : null}
            <Table<PendenciaAberta> rowKey="id" size="small" pagination={false} dataSource={pendencias.filter((p) => !resolvidas.has(p.id))} data-lista-de-pendencias="" className="no-mobile-stack"
                locale={{ emptyText: 'Nenhuma pendência.' }}
                columns={[
                    { title: 'Código', dataIndex: 'codigo', key: 'c', width: 110, render: (v: string) => <strong>{v}</strong> },
                    { title: 'Descrição', dataIndex: 'descricao', key: 'd', ellipsis: true, render: (v) => v ?? NADA },
                    { title: 'Quantidade', key: 'q', width: 110, align: 'right', render: (_, p) => `${qtd(p.quantidade)} ${p.unidade}` },
                    { title: 'Obra', key: 'o', width: 150, render: (_, p) => `${p.venda ?? NADA} · ${dataBR(p.data)}` },
                    { title: 'Motivo', key: 'm', width: 220, render: (_, p) => <Tooltip title={p.detalhe}><Tag>{motivo[p.motivo] ?? p.motivo}</Tag></Tooltip> },
                    ...(podeEditar ? [{
                        title: 'Ligar a', key: 'l', width: 300,
                        render: (_: unknown, p: PendenciaAberta) => (
                            <Space>
                                <Select style={{ width: 200 }} size="small" placeholder="Item do estoque" value={escolha[p.id]} onChange={(v: string) => setEscolha((x) => ({ ...x, [p.id]: v }))}
                                    options={itens.map((i) => ({ value: i.id, label: `${i.descricao} (${i.unidadeEstoque})` }))} showSearch optionFilterProp="label" />
                                <Button size="small" type="primary" disabled={!escolha[p.id]} onClick={() => ligar(p)} data-ligar-pendencia={p.codigo}>Ligar e baixar</Button>
                            </Space>
                        ),
                    }] : []),
                ]} />
        </Modal>
    )
}

