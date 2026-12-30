/**
 * A TELA "CRÉDITOS DE IMPOSTOS" (dono do produto, 28/12/2026), no Financeiro. Duas abas:
 *
 *  - LIVRO POR MÊS: mês × tributo — saldo inicial, créditos na entrada, créditos liquidados (apropriados na baixa), estornados e saldo
 *    disponível; abaixo, o que está a apropriar (CBS e IBS esperando a baixa de cada parcela) e o ANO DE TESTE (CBS e IBS de 2026, sem efeito).
 *    Clicar num valor mostra a origem: a conta a pagar, a parcela, o documento e o fornecedor. O botão "Gerar PDF" imprime a tela numa folha
 *    BRANCA A4 paisagem (a mesma regra do PCP); a tela continua no tema escuro.
 *    Entram também as NOTAS ANTIGAS (o crédito que o bloco fiscal antigo gravou, o mesmo que a DRE considera), marcadas "Nota antiga" e somente
 *    leitura (dono do produto, 28/12/2026: "permanece o que foi identificado já como crédito das notas antigas").
 *  - LANÇAMENTOS SEM DOCUMENTO: as despesas do mês sem documento fiscal, com "Vincular documento".
 * A tela não calcula: o quadro vem pronto da rota (`montarQuadro`, sobre `resumirLivro`).
 */
import React, { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Alert, Button, Empty, Modal, Table, Tabs, Tag } from 'antd'
import type { LinhaComOrigem, LinhaDoQuadro, Quadro } from '@/utils/creditos/quadro-de-creditos'
import { AVISO_SEM_DOCUMENTO, ROTULO_ANO_DE_TESTE, ROTULO_DO_TIPO, type TipoDeDocumento } from '@/utils/creditos/credito-da-despesa'
import { FIM_DO_TESTE_DA_REFORMA_NA_TELA, dentroDoTesteDaReforma } from '@/utils/creditos/teste-da-reforma'
import { EXPLICACAO_DA_NOTA_ANTIGA, ROTULO_DA_NOTA_ANTIGA } from '@/utils/creditos/creditos-das-notas-antigas'
import { rotuloDoGrupoDoTributo } from '@/utils/custo-produtos-no-dre'

export type DespesaSemDocumento = { id: string; descricao: string | null; valor: number; vencimento: string | null; pagoEm: string | null; categoria: string | null; parcela: number | null; de: number | null }

const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dataBr = (d: string | null | undefined) => (d ? d.split('-').reverse().join('/') : '—')
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const rotuloDoMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`
export const ROTULO_GERAR_PDF = 'Gerar PDF'

export const REGRA_DE_IMPRESSAO_DOS_CREDITOS = `
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  body * { visibility: hidden !important; }
  .creditos-folha, .creditos-folha * { visibility: visible !important; }
  body *:has(.creditos-folha) { position: static !important; transform: none !important; overflow: visible !important; }
  html, body { background: #fff !important; }
  .creditos-folha { position: absolute; left: 0; top: 0; width: 100%; }
  .ant-tabs-nav, .creditos-folha .creditos-nao-imprime { display: none !important; }
  .creditos-folha .ant-table-content, .creditos-folha .ant-table-body { overflow: visible !important; max-height: none !important; }
  .creditos-folha table { width: 100% !important; font-size: 9px !important; }
  .creditos-folha th, .creditos-folha td { padding: 2px 4px !important; }
  .creditos-folha, .creditos-folha table, .creditos-folha th, .creditos-folha td, .creditos-folha .ant-table,
  .creditos-folha .ant-table-thead > tr > th, .creditos-folha .ant-table-tbody > tr > td, .creditos-folha * { background: #fff !important; color: #111827 !important; border-color: #d1d5db !important; }
  .creditos-folha .ant-table-thead > tr > th { background: #f3f4f6 !important; }
  .creditos-folha thead { display: table-header-group !important; }
  .creditos-folha tr { break-inside: avoid; }
}
`

function Valor({ valor, ids, abrir }: { valor: number; ids: string[] | undefined; abrir: (ids: string[]) => void }) {
    if (!valor) return <span style={{ color: '#64748b' }}>—</span>
    if (!ids?.length) return <span>{brl(valor)}</span>
    return <Button type="link" size="small" style={{ padding: 0, height: 'auto' }} data-valor-do-quadro="" onClick={() => abrir(ids)}>{brl(valor)}</Button>
}

/** O documento de uma linha, por extenso: o tipo, o número e o emitente que existirem (o que falta é omitido, nunca um default). */
export function documentoPorExtenso(l: LinhaComOrigem): string {
    if (l.origem.notaAntiga) {
        const n = l.origem.notaAntiga
        return [ROTULO_DA_NOTA_ANTIGA, n.numero && `nº ${n.numero}`].filter(Boolean).join(' ') + ((n.fornecedor ?? n.cnpj) ? ` · ${n.fornecedor ?? n.cnpj}` : '')
    }
    const d = l.origem.documento
    if (!d) return '—'
    const tipo = ROTULO_DO_TIPO[d.tipo as TipoDeDocumento] ?? d.tipo
    const quem = d.emitenteNome ?? d.emitenteCnpj
    return `${[tipo, d.numero && `${d.numero}${d.serie ? `-${d.serie}` : ''}`].filter(Boolean).join(' ')}${quem ? ` · ${quem}` : ''}`
}

export function OrigemDosCreditos({ linhas }: { linhas: LinhaComOrigem[] }) {
    return (
        <Table size="small" pagination={false} rowKey="id" dataSource={linhas}
            columns={[
                { title: 'Tributo', dataIndex: 'tributo' },
                { title: 'Valor', dataIndex: 'valor', render: (v: number) => brl(v) },
                { title: 'Momento', dataIndex: 'momento', render: (m: string) => (m === 'ENTRADA' ? 'Entrada' : 'Liquidação') },
                { title: 'Competência', dataIndex: 'competencia', render: (d: string | null) => dataBr(d) },
                { title: 'Conta a pagar', key: 'conta', render: (_: unknown, l: LinhaComOrigem) => (l.origem.conta
                    ? `${l.origem.conta.descricao ?? 'sem descrição'}${l.origem.conta.parcela && l.origem.conta.de ? ` (parcela ${l.origem.conta.parcela}/${l.origem.conta.de})` : ''} · ${brl(l.origem.conta.valor)} · vence ${dataBr(l.origem.conta.vencimento)}${l.origem.conta.pagoEm ? ` · paga ${dataBr(l.origem.conta.pagoEm)}` : ''}`
                    : 'a conta foi excluída') },
                { title: 'Documento e fornecedor', key: 'doc', render: (_: unknown, l: LinhaComOrigem) => documentoPorExtenso(l) },
                { title: '', key: 'teste', render: (_: unknown, l: LinhaComOrigem) => (
                    <>
                        {l.origem.notaAntiga && <Tag color="purple" data-nota-antiga="" title={EXPLICACAO_DA_NOTA_ANTIGA}>{ROTULO_DA_NOTA_ANTIGA}</Tag>}
                        {l.anoTeste && <Tag color="gold">{ROTULO_ANO_DE_TESTE}</Tag>}
                    </>
                ) },
            ]} />
    )
}

export function QuadroDosCreditos({ quadro, linhas, titulo }: { quadro: Quadro; linhas: LinhaComOrigem[]; titulo: string }) {
    const [aberto, setAberto] = useState<string[] | null>(null)
    const porId = useMemo(() => new Map(linhas.map((l) => [l.id, l])), [linhas])
    const [imprimindo, setImprimindo] = useState(false)
    const gerarPdf = () => { flushSync(() => setImprimindo(true)); try { window.print() } finally { setImprimindo(false) } }
    const antigas = linhas.filter((l) => l.origem.notaAntiga)
    // o aviso do teste (CBS e IBS de 01/01/2026 a 28/02/2027): há crédito marcado, ou o período passa por um mês do teste
    const temTeste = quadro.anoTesteNoPeriodo.length > 0 || quadro.pendentes.some((p) => p.anoTeste > 0) || quadro.linhas.some((l) => dentroDoTesteDaReforma(`${l.mes}-01`))
    const col = (titulo: string, chave: 'saldoInicial' | 'entrada' | 'liquidado' | 'estornado' | 'saldoDisponivel') => ({
        title: titulo, key: chave, align: 'right' as const,
        render: (_: unknown, l: LinhaDoQuadro) => <Valor valor={l[chave]} ids={l.ids[chave]} abrir={setAberto} />,
    })
    return (
        <div className="creditos-folha" data-imprimindo={imprimindo ? '' : undefined}>
            <style>{REGRA_DE_IMPRESSAO_DOS_CREDITOS}</style>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <strong>{titulo}</strong>
                <Button className="creditos-nao-imprime" size="small" style={{ marginLeft: 'auto' }} onClick={gerarPdf}>{ROTULO_GERAR_PDF}</Button>
            </div>
            {temTeste && (
                <Alert type="warning" showIcon style={{ marginBottom: 8 }} data-ano-de-teste=""
                    message={`O CBS e o IBS estão em teste até ${FIM_DO_TESTE_DA_REFORMA_NA_TELA} (LC 214/2025; Nota Conjunta RFB/CGIBS de 23/12/2026): os créditos aparecem marcados "${ROTULO_ANO_DE_TESTE}" e não entram no saldo.`} />
            )}
            {antigas.length > 0 && (
                <Alert type="info" showIcon style={{ marginBottom: 8 }} data-aviso-nota-antiga=""
                    message={`Inclui os créditos das notas antigas (${antigas.length} lançamento(s) de crédito, marcados "${ROTULO_DA_NOTA_ANTIGA}" ao clicar num valor).`}
                    description={EXPLICACAO_DA_NOTA_ANTIGA} />
            )}
            {quadro.linhas.length === 0 ? <Empty description="Nenhum crédito no livro até o fim do período." /> : (
                <Table size="small" pagination={false} rowKey={(l) => `${l.mes}|${l.tributo}`} dataSource={quadro.linhas}
                    columns={[
                        { title: 'Mês', dataIndex: 'mes', render: (m: string) => rotuloDoMes(m) },
                        // os dois grupos do crédito (dono do produto, 28/12/2026): por dentro (ICMS, PIS, COFINS) e por fora (IPI, CBS, IBS)
                        { title: 'Operação', key: 'grupo', render: (_: unknown, l: LinhaDoQuadro) => <span data-grupo-do-credito={l.tributo}>{rotuloDoGrupoDoTributo(l.tributo)}</span> },
                        { title: 'Tributo', dataIndex: 'tributo' },
                        col('Saldo inicial', 'saldoInicial'),
                        col('Créditos na entrada', 'entrada'),
                        col('Créditos liquidados', 'liquidado'),
                        col('Estornados', 'estornado'),
                        col('Saldo disponível', 'saldoDisponivel'),
                    ]} />
            )}
            {quadro.pendentes.length > 0 && (
                <>
                    <div style={{ marginTop: 12, fontWeight: 600 }}>A apropriar (esperando a baixa de cada parcela)</div>
                    <Table size="small" pagination={false} rowKey="tributo" dataSource={quadro.pendentes}
                        columns={[
                            { title: 'Tributo', dataIndex: 'tributo' },
                            { title: 'A apropriar', key: 'a', align: 'right' as const, render: (_: unknown, p: Quadro['pendentes'][number]) => <Valor valor={p.aApropriar} ids={p.idsAApropriar} abrir={setAberto} /> },
                            { title: `Em teste (${ROTULO_ANO_DE_TESTE})`, key: 't', align: 'right' as const, render: (_: unknown, p: Quadro['pendentes'][number]) => <Valor valor={p.anoTeste} ids={p.idsAnoTeste} abrir={setAberto} /> },
                        ]} />
                </>
            )}
            {quadro.anoTesteNoPeriodo.length > 0 && (
                <>
                    <div style={{ marginTop: 12, fontWeight: 600 }}>Apropriados em teste ({ROTULO_ANO_DE_TESTE})</div>
                    <Table size="small" pagination={false} rowKey={(x) => `${x.mes}|${x.tributo}`} dataSource={quadro.anoTesteNoPeriodo}
                        columns={[
                            { title: 'Mês', dataIndex: 'mes', render: (m: string) => rotuloDoMes(m) },
                            { title: 'Tributo', dataIndex: 'tributo' },
                            { title: 'Valor', key: 'v', align: 'right' as const, render: (_: unknown, x: Quadro['anoTesteNoPeriodo'][number]) => <Valor valor={x.valor} ids={x.ids} abrir={setAberto} /> },
                        ]} />
                </>
            )}
            <Modal title="De onde vem este valor" open={!!aberto} onCancel={() => setAberto(null)} footer={null} width={1000}>
                {aberto && <OrigemDosCreditos linhas={aberto.map((id) => porId.get(id)).filter((l): l is LinhaComOrigem => !!l)} />}
            </Modal>
        </div>
    )
}

export function ListaSemDocumento({ despesas, onVincular, podeEditar }: { despesas: DespesaSemDocumento[]; onVincular: (d: DespesaSemDocumento) => void; podeEditar: boolean }) {
    const total = despesas.reduce((s, d) => s + d.valor, 0)
    return (
        <div>
            <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={AVISO_SEM_DOCUMENTO}
                description={`${despesas.length} despesa(s) no mês sem documento fiscal, somando ${brl(total)}. Vincular o documento passa a gerar o crédito.`} />
            <Table size="small" rowKey="id" dataSource={despesas} pagination={{ pageSize: 50 }}
                columns={[
                    { title: 'Vencimento', dataIndex: 'vencimento', render: (d: string | null) => dataBr(d) },
                    { title: 'Descrição (fornecedor)', dataIndex: 'descricao', render: (d: string | null, x: DespesaSemDocumento) => `${d ?? '—'}${x.parcela && x.de ? ` (${x.parcela}/${x.de})` : ''}` },
                    { title: 'Categoria', dataIndex: 'categoria', render: (c: string | null) => c ?? '—' },
                    { title: 'Valor', dataIndex: 'valor', align: 'right' as const, render: (v: number) => brl(v) },
                    { title: 'Paga em', dataIndex: 'pagoEm', render: (d: string | null) => dataBr(d) },
                    { title: '', key: 'acao', render: (_: unknown, d: DespesaSemDocumento) => (podeEditar ? <Button size="small" onClick={() => onVincular(d)}>Vincular documento</Button> : null) },
                ]} />
        </div>
    )
}

export function PainelDosCreditos({ quadro, linhas, semDocumento, titulo, onVincular, podeEditar }: {
    quadro: Quadro | null; linhas: LinhaComOrigem[]; semDocumento: DespesaSemDocumento[] | null; titulo: string; onVincular: (d: DespesaSemDocumento) => void; podeEditar: boolean
}) {
    return (
        <Tabs items={[
            { key: 'livro', label: 'Livro por mês', children: quadro ? <QuadroDosCreditos quadro={quadro} linhas={linhas} titulo={titulo} /> : <div style={{ padding: 24, color: '#94a3b8' }}>Carregando…</div> },
            { key: 'sem-documento', label: `Lançamentos sem documento${semDocumento ? ` (${semDocumento.length})` : ''}`,
                children: semDocumento ? <ListaSemDocumento despesas={semDocumento} onVincular={onVincular} podeEditar={podeEditar} /> : <div style={{ padding: 24, color: '#94a3b8' }}>Carregando…</div> },
        ]} />
    )
}
