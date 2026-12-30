/**
 * A SEÇÃO "CRÉDITOS" DE UMA CONTA A PAGAR (dono do produto, 28/12/2026): o documento fiscal (opcional) e as linhas de crédito por tributo.
 *
 *  - `FormularioDoDocumento`: o editor controlado (no formulário da despesa nova e no modal de vincular depois). Sem documento, o aviso e as
 *    linhas desabilitadas; com documento, as linhas que a matriz (regime × destinação) não veda. CBS e IBS mostram a prévia da fatia de cada
 *    parcela e, até 28/02/2027, a marca "teste até 28/02/2027, sem efeito". O IS não tem linha: não credita.
 *  - `SecaoCreditosDaConta`: o resumo da conta já lançada (o documento, os créditos de cada parcela e o status), com o botão de vincular.
 *  - `VincularDocumentoModal`: o editor + a gravação (`POST /api/creditos/documento`).
 * A tela não calcula crédito de ICMS, CBS e IBS: o valor é o informado (ou o sugerido pelo XML lido no servidor), e quem grava e fatia é a função
 * do banco. PIS e COFINS (30/12/2026) não são digitados: a linha mostra a PRÉVIA da regra do comprador (`previaPisCofins`, a mesma função que o
 * servidor usa ao gravar), sobre o XML lido ou sobre o total e o ICMS destacado informados.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, DatePicker, Input, InputNumber, Modal, Radio, Select, Space, Table, Tag, Tooltip, Typography, Upload, message } from 'antd'
import { PaperClipOutlined, UploadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import {
    AVISO_DEVERIA_HAVER_NOTA, AVISO_SEM_DOCUMENTO, DESTINACOES, MOMENTO_DO_TRIBUTO, ROTULO_ANO_DE_TESTE, ROTULO_DA_DESTINACAO, ROTULO_DO_TIPO, TIPOS_DE_DOCUMENTO,
    CALCULADOS, TRIBUTOS_DA_SECAO, ehAnoDeTeste, exigeNumeroECnpj, fatiasPorParcela, type MatrizDaDespesa, type TributoDaSecao,
} from '@/utils/creditos/credito-da-despesa'
import { SEM_DOCUMENTO, corpoDoDocumento, documentoManualVazio, emissaoDe, linhasHabilitadas, previaPisCofins, type DocumentoDaSecao } from '@/utils/creditos/documento-da-secao'
import type { DocumentoLido } from '@/utils/creditos/documento-do-xml'
import { aliquotasDoCreditoPisCofins } from '@/utils/creditos/credito-pis-cofins'
import type { DestinacaoItem } from '@/utils/custo-liquido-do-item'

const brl = (v: number | null | undefined) => (v == null ? '—' : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const pctBr = (v: number | null) => (v == null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`)
const dataBr = (d: string | null | undefined) => (d ? d.split('-').reverse().join('/') : '—')
const hoje = () => dayjs().format('YYYY-MM-DD')
const LIMITE_DO_ANEXO = 2 * 1024 * 1024

export type MatrizPorDestinacao = { regime: string | null; segmento?: string | null; matriz: Partial<Record<DestinacaoItem, MatrizDaDespesa>> }

/** A matriz da empresa (regime × destinação), lida uma vez. Nula enquanto carrega ou se a rota recusar. */
export function useMatrizDeCreditos(): MatrizPorDestinacao | null {
    const [m, setM] = useState<MatrizPorDestinacao | null>(null)
    useEffect(() => {
        let vivo = true
        fetch('/api/creditos/matriz').then((r): Promise<MatrizPorDestinacao | null> => (r.ok ? r.json() : Promise.resolve(null))).then((j) => { if (vivo) setM(j) }).catch((): void => undefined)
        return () => { vivo = false }
    }, [])
    return m
}

type NotaVinculavel = { id: string; numero: string; serie: string; emitidaEm: string; valorTotal: number | null; fornecedor: string }

export function FormularioDoDocumento({ valor, onChange, parcelas, matriz, bloqueio }: {
    valor: DocumentoDaSecao; onChange: (d: DocumentoDaSecao) => void
    /** Os valores das parcelas da conta (para a prévia da fatia do CBS e do IBS). */
    parcelas: readonly number[]
    matriz: MatrizPorDestinacao | null
    /** Quando a conta já tem os créditos em outro lugar (a nota de compra do bloco fiscal): a seção inteira fica desabilitada com o motivo. */
    bloqueio?: string | null
}) {
    const [lendo, setLendo] = useState(false)
    const [erroDoXml, setErroDoXml] = useState<string | null>(null)
    const [notas, setNotas] = useState<NotaVinculavel[] | null>(null)
    const [querXml, setQuerXml] = useState(false)
    useEffect(() => {
        if (valor.modo !== 'ESTOQUE' || notas) return
        fetch('/api/creditos/notas-vinculaveis').then((r): Promise<{ notas?: NotaVinculavel[] }> => (r.ok ? r.json() : Promise.resolve({ notas: [] as NotaVinculavel[] }))).then((j) => setNotas(j.notas ?? [])).catch(() => setNotas([]))
    }, [valor.modo, notas])

    if (bloqueio) return <Alert type="info" showIcon message="Créditos" description={bloqueio} />
    const destinacao: DestinacaoItem = valor.modo === 'MANUAL' || valor.modo === 'XML' ? valor.destinacao : 'USO_CONSUMO'
    const m = matriz?.matriz[destinacao] ?? null
    const habilitadas = linhasHabilitadas(valor)
    const emissao = emissaoDe(valor)
    const creditos = valor.modo === 'MANUAL' || valor.modo === 'XML' ? valor.creditos : {}
    const previa = habilitadas && matriz ? previaPisCofins(valor, matriz.regime, matriz.segmento ?? null) : null

    const mudarModo = (modo: DocumentoDaSecao['modo']) => {
        setErroDoXml(null)
        setQuerXml(modo === 'XML')
        if (modo === 'SEM_DOCUMENTO') onChange(SEM_DOCUMENTO)
        else if (modo === 'MANUAL') onChange(documentoManualVazio(hoje()))
        else if (modo === 'ESTOQUE') onChange({ modo: 'ESTOQUE', estoqueNotaId: null })
        else onChange(SEM_DOCUMENTO)
    }
    const lerXml = async (arquivo: File) => {
        setLendo(true); setErroDoXml(null)
        try {
            if (arquivo.size > 1_000_000) throw new Error('O XML passa de 1 MB.')
            const xml = await arquivo.text()
            const r = await fetch('/api/creditos/xml', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ xml }) })
            const j = await r.json()
            if (!r.ok) throw new Error(j.error ?? 'O XML não foi lido.')
            const lido = j.documento as DocumentoLido
            setQuerXml(true)
            onChange({ modo: 'XML', xml, nomeDoArquivo: arquivo.name, lido, dataEntrada: hoje(), destinacao: 'USO_CONSUMO', creditos: { ...lido.sugestao } })
        } catch (e) { setErroDoXml(e instanceof Error ? e.message : 'O XML não foi lido.') } finally { setLendo(false) }
        return false
    }
    const anexar = async (arquivo: File) => {
        if (valor.modo !== 'MANUAL') return false
        if (arquivo.size > LIMITE_DO_ANEXO) { message.error('O anexo passa de 2 MB.'); return false }
        const bytes = new Uint8Array(await arquivo.arrayBuffer())
        let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
        onChange({ ...valor, anexo: { nome: arquivo.name.slice(0, 200), base64: btoa(bin) } })
        return false
    }
    const mudarCredito = (t: TributoDaSecao, v: number | null) => {
        if (valor.modo !== 'MANUAL' && valor.modo !== 'XML') return
        const c = { ...valor.creditos }
        if (v === null || v <= 0) delete c[t]; else c[t] = Math.round(v * 100) / 100
        onChange({ ...valor, creditos: c })
    }

    const linhas = TRIBUTOS_DA_SECAO.map((t) => {
        const l = m && 'linhas' in m ? m.linhas.find((x) => x.tributo === t) ?? null : null
        return { tributo: t, momento: MOMENTO_DO_TRIBUTO[t], vedado: l?.vedado ?? false, padrao: l?.padrao ?? null, motivo: l?.motivo ?? null, calculado: CALCULADOS.includes(t) }
    })

    return (
        <div data-testid="secao-creditos" style={{ border: '1px solid rgba(148,163,184,0.25)', borderRadius: 8, padding: 14, display: 'grid', gap: 12 }}>
            <Typography.Text strong>Créditos de impostos</Typography.Text>
            <div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>Documento fiscal (opcional)</div>
                <Radio.Group value={querXml ? 'XML' : valor.modo} onChange={(e) => mudarModo(e.target.value)} optionType="button" buttonStyle="solid" size="small">
                    <Radio.Button value="SEM_DOCUMENTO">Sem documento</Radio.Button>
                    <Radio.Button value="MANUAL">Informar documento</Radio.Button>
                    <Radio.Button value="XML">Enviar XML</Radio.Button>
                    <Radio.Button value="ESTOQUE">Nota de material já importada</Radio.Button>
                </Radio.Group>
            </div>

            {valor.modo === 'SEM_DOCUMENTO' && (
                <Alert data-testid="aviso-sem-documento" type="warning" showIcon message={AVISO_SEM_DOCUMENTO} description={AVISO_DEVERIA_HAVER_NOTA} />
            )}

            {querXml && valor.modo !== 'XML' && (
                <Upload accept=".xml,text/xml,application/xml" showUploadList={false} beforeUpload={lerXml} disabled={lendo}>
                    <Button size="small" icon={<UploadOutlined />} loading={lendo}>Escolher o XML da NF-e</Button>
                </Upload>
            )}
            {valor.modo === 'XML' && (
                <>
                    <Alert type="success" showIcon message={`NF-e ${valor.lido.numero}-${valor.lido.serie} · ${valor.lido.emitenteNome} · emitida em ${dataBr(valor.lido.emitidaEm)} · total ${brl(valor.lido.valorTotal)}`}
                        description={`Arquivo ${valor.nomeDoArquivo}. Os créditos abaixo são a sugestão lida do XML (o CST que não credita ficou de fora): confira antes de salvar.${valor.lido.isDestacado ? ` IS destacado ${brl(valor.lido.isDestacado)}: não gera crédito (é custo).` : ''}`} />
                    <Upload accept=".xml,text/xml,application/xml" showUploadList={false} beforeUpload={lerXml} disabled={lendo}>
                        <Button size="small" icon={<UploadOutlined />} loading={lendo}>Trocar o XML</Button>
                    </Upload>
                </>
            )}
            {querXml && <div style={{ fontSize: 12, color: '#94a3b8' }}>Só a NF-e (modelo 55) é lida do XML. NFS-e, NF3e (energia) e NFCom (telecom): use &quot;Informar documento&quot; com o PDF ou a imagem anexados.</div>}
            {erroDoXml && <Alert type="error" showIcon message={erroDoXml} />}

            {valor.modo === 'ESTOQUE' && (
                <Select style={{ width: '100%' }} placeholder={notas === null ? 'Carregando as notas…' : notas.length ? 'Escolha a nota' : 'Nenhuma nota aceita "sem financeiro" e ainda sem despesa'}
                    value={valor.estoqueNotaId ?? undefined} onChange={(id: string) => onChange({ modo: 'ESTOQUE', estoqueNotaId: id })}
                    options={(notas ?? []).map((n) => ({ value: n.id, label: `NF ${n.numero}-${n.serie} · ${n.fornecedor} · ${dataBr(n.emitidaEm)} · ${brl(n.valorTotal)}` }))} />
            )}
            {valor.modo === 'ESTOQUE' && <div style={{ fontSize: 12, color: '#94a3b8' }}>Só as notas aceitas &quot;sem financeiro&quot;: as que geraram contas a pagar já são as parcelas delas. Os créditos vêm da nota (o CBS e o IBS destacados, fatiados pelas parcelas).</div>}

            {valor.modo === 'MANUAL' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                    <Select aria-label="Tipo do documento" value={valor.tipo} onChange={(tipo) => onChange({ ...valor, tipo })} options={TIPOS_DE_DOCUMENTO.map((t) => ({ value: t, label: ROTULO_DO_TIPO[t] }))} />
                    <Input placeholder={exigeNumeroECnpj(valor.tipo) ? 'Número' : 'Número (opcional)'} value={valor.numero} onChange={(e) => onChange({ ...valor, numero: e.target.value })} maxLength={60} />
                    <Input placeholder="Série (opcional)" value={valor.serie} onChange={(e) => onChange({ ...valor, serie: e.target.value })} maxLength={10} />
                    <Input placeholder={exigeNumeroECnpj(valor.tipo) ? 'CNPJ do emitente' : 'CNPJ do emitente (opcional)'} value={valor.emitenteCnpj} onChange={(e) => onChange({ ...valor, emitenteCnpj: e.target.value })} maxLength={18} />
                    <Input placeholder="Emitente (opcional)" value={valor.emitenteNome} onChange={(e) => onChange({ ...valor, emitenteNome: e.target.value })} maxLength={200} />
                    <Input placeholder="Chave de acesso (opcional, 44 dígitos)" value={valor.chave} onChange={(e) => onChange({ ...valor, chave: e.target.value })} maxLength={60} />
                    <DatePicker placeholder="Emissão" format="DD/MM/YYYY" value={valor.emitidaEm ? dayjs(valor.emitidaEm) : null} onChange={(d) => onChange({ ...valor, emitidaEm: d ? d.format('YYYY-MM-DD') : null })} />
                    <InputNumber placeholder="Total do documento" style={{ width: '100%' }} min={0} precision={2} value={valor.valorTotal ?? undefined} onChange={(v) => onChange({ ...valor, valorTotal: typeof v === 'number' && v > 0 ? v : null })} />
                    <InputNumber aria-label="ICMS destacado no documento" placeholder="ICMS destacado (0 se não houver)" style={{ width: '100%' }} min={0} precision={2}
                        value={valor.icmsDestacado ?? undefined} onChange={(v) => onChange({ ...valor, icmsDestacado: typeof v === 'number' && v >= 0 ? v : null })} />
                </div>
            )}
            {valor.modo === 'MANUAL' && !exigeNumeroECnpj(valor.tipo) && (
                <div data-testid="comprovante-sem-nota" style={{ fontSize: 12, color: '#94a3b8' }}>
                    {ROTULO_DO_TIPO[valor.tipo]}: não precisa ser nota fiscal. O número e o CNPJ do emitente são opcionais; o crédito informado abaixo segue a mesma regra.
                    Sem CNPJ e número, a repetição não é bloqueada: ao salvar, aparece o aviso de possível duplicidade (mesmo valor, data e fornecedor).
                </div>
            )}
            {valor.modo === 'MANUAL' && (
                <Space wrap>
                    <Upload accept=".pdf,.jpg,.jpeg,.png" showUploadList={false} beforeUpload={anexar}>
                        <Button size="small" icon={<PaperClipOutlined />}>{valor.anexo ? 'Trocar o anexo' : 'Anexar PDF ou imagem (até 2 MB)'}</Button>
                    </Upload>
                    {valor.anexo && <Tag closable onClose={() => onChange({ ...valor, anexo: null })}>{valor.anexo.nome}</Tag>}
                </Space>
            )}
            {valor.modo === 'XML' || valor.modo === 'MANUAL' ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                    <div>
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>Data de entrada (ICMS, PIS e COFINS creditam nela)</div>
                        <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} value={valor.dataEntrada ? dayjs(valor.dataEntrada) : null}
                            onChange={(d) => onChange({ ...valor, dataEntrada: d ? d.format('YYYY-MM-DD') : null })} />
                    </div>
                    <div>
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>Destinação (decide quem credita, pela matriz)</div>
                        <Select style={{ width: '100%' }} value={valor.destinacao} onChange={(d: DestinacaoItem) => onChange({ ...valor, destinacao: d })}
                            options={DESTINACOES.map((d) => ({ value: d, label: ROTULO_DA_DESTINACAO[d] }))} />
                    </div>
                </div>
            ) : null}
            {m && 'recusa' in m && habilitadas && <Alert type="error" showIcon message={m.recusa} />}
            <Table size="small" pagination={false} rowKey="tributo" dataSource={linhas}
                columns={[
                    { title: 'Tributo', dataIndex: 'tributo', width: 90 },
                    { title: 'Quando credita', dataIndex: 'momento', render: (mo: string) => (mo === 'ENTRADA' ? 'Na entrada do documento' : 'Na liquidação de cada parcela') },
                    {
                        title: 'Crédito', key: 'valor', width: 170,
                        render: (_: unknown, l: (typeof linhas)[number]) => {
                            if (l.calculado) {
                                // PIS e COFINS: calculados (a regra do comprador), nunca digitados
                                const v = previa && 'pis' in previa ? (l.tributo === 'PIS' ? previa.pis : previa.cofins) : null
                                return <span data-testid={`credito-calculado-${l.tributo}`}>{habilitadas ? brl(v) : '—'}</span>
                            }
                            const desabilitada = !habilitadas || l.vedado
                            const campo = (
                                <InputNumber aria-label={`Crédito de ${l.tributo}`} disabled={desabilitada} min={0} precision={2} style={{ width: '100%' }} prefix="R$"
                                    value={creditos[l.tributo] ?? undefined} onChange={(v) => mudarCredito(l.tributo, typeof v === 'number' ? v : null)} />
                            )
                            return l.vedado ? <Tooltip title={l.motivo}>{campo}</Tooltip> : campo
                        },
                    },
                    {
                        title: '', key: 'nota',
                        render: (_: unknown, l: (typeof linhas)[number]) => {
                            const v = creditos[l.tributo]
                            const notas: React.ReactNode[] = []
                            if (l.vedado) notas.push(<span key="v" style={{ color: '#f87171', fontSize: 12 }}>{l.motivo}</span>)
                            else if (l.calculado && habilitadas && previa) {
                                notas.push('falta' in previa
                                    ? <span key="c" style={{ color: '#f59e0b', fontSize: 12 }}>{previa.falta}</span>
                                    : <span key="c" style={{ color: '#94a3b8', fontSize: 12 }}>{previa.motivo ?? `Calculado: base ${brl(previa.base)} (o total menos o ICMS destacado) × ${pctBr(aliquotasDoCreditoPisCofins(matriz?.regime)[l.tributo === 'PIS' ? 'pis' : 'cofins'])}.`}</span>)
                            } else if (l.padrao === false && habilitadas) notas.push(<span key="p" style={{ color: '#94a3b8', fontSize: 12 }}>Nesta destinação, a matriz não credita por padrão.</span>)
                            if (l.momento === 'LIQUIDACAO' && v && parcelas.length > 1) {
                                notas.push(<span key="f" style={{ fontSize: 12, color: '#94a3b8' }}>Por parcela: {fatiasPorParcela(v, parcelas).map((x) => brl(x)).join(' + ')}</span>)
                            }
                            if (habilitadas && ehAnoDeTeste(l.tributo, emissao)) notas.push(<Tag key="t" color="gold">{ROTULO_ANO_DE_TESTE}</Tag>)
                            return <Space direction="vertical" size={2}>{notas}</Space>
                        },
                    },
                ]} />
            <div style={{ fontSize: 12, color: '#94a3b8' }}>O IS (Imposto Seletivo) não gera crédito: é custo da despesa.</div>
        </div>
    )
}

// ── a conta já lançada ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SecaoDaContaLida = {
    situacao: 'SEM_DOCUMENTO' | 'DOCUMENTO' | 'NOTA_DE_MATERIAL' | 'PARCELA_DE_NOTA' | 'NOTA_DE_COMPRA_ANTIGA'
    parcelas: Array<{ id: string; numero: number | null; valor: number; vencimento: string | null; pagoEm: string | null }>
    documento: { tipo: string; numero: string | null; serie: string | null; emitenteCnpj: string | null; emitenteNome: string | null; emitidaEm: string | null; dataEntrada: string | null
        valorTotal: number | null; anexoNome: string | null; anexoUrl: string | null; xmlGuardado?: boolean | null } | null
    creditos: Array<{ id: string; tributo: string; valor: number; momento: string; status: string; competencia: string | null; anoTeste: boolean; lancamento: string | null }>
}
const ROTULO_DO_STATUS: Record<string, { texto: string; cor: string }> = {
    APROPRIADO: { texto: 'Apropriado', cor: 'green' }, A_APROPRIAR: { texto: 'A apropriar (na baixa)', cor: 'blue' }, ESTORNADO: { texto: 'Estornado', cor: 'default' },
}

export function VincularDocumentoModal({ contaId, aberto, parcelas, onFechar, onGravado }: {
    contaId: string | null; aberto: boolean; parcelas: readonly number[]; onFechar: () => void; onGravado: () => void
}) {
    const matriz = useMatrizDeCreditos()
    const [doc, setDoc] = useState<DocumentoDaSecao>(() => documentoManualVazio(hoje()))
    const [salvando, setSalvando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    useEffect(() => { if (aberto) { setDoc(documentoManualVazio(hoje())); setErro(null) } }, [aberto, contaId])
    const salvar = async () => {
        if (!contaId) return
        const c = corpoDoDocumento(contaId, doc)
        if ('falta' in c) { setErro(c.falta); return }
        if (!c.corpo) { setErro('Escolha o documento: "Sem documento" não vincula nada.'); return }
        setSalvando(true); setErro(null)
        try {
            const r = await fetch('/api/creditos/documento', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c.corpo) })
            const j = await r.json().catch(() => ({}))
            if (!r.ok) { setErro(j.error ?? 'O documento não foi gravado.'); return }
            message.success(`Documento vinculado: ${j.creditos} crédito(s) no livro, em ${j.lancamentos} parcela(s).`)
            onGravado()
        } finally { setSalvando(false) }
    }
    return (
        <Modal title="Vincular documento fiscal" open={aberto} onCancel={onFechar} width={820} destroyOnClose
            footer={[<Button key="c" onClick={onFechar}>Cancelar</Button>, <Button key="s" type="primary" loading={salvando} onClick={salvar}>Vincular e gravar os créditos</Button>]}>
            <div style={{ display: 'grid', gap: 10 }}>
                <FormularioDoDocumento valor={doc} onChange={setDoc} parcelas={parcelas} matriz={matriz} />
                {erro && <Alert type="error" showIcon message={erro} />}
            </div>
        </Modal>
    )
}

export function SecaoCreditosDaConta({ contaId, podeEditar }: { contaId: string; podeEditar: boolean }) {
    const [s, setS] = useState<SecaoDaContaLida | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [aberto, setAberto] = useState(false)
    const [versao, setVersao] = useState(0)
    useEffect(() => {
        let vivo = true
        setS(null); setErro(null)
        fetch(`/api/creditos/conta?id=${encodeURIComponent(contaId)}`).then(async (r) => {
            const j = await r.json().catch(() => ({}))
            if (!vivo) return
            if (!r.ok) setErro(j.error ?? 'Os créditos da conta não foram lidos.'); else setS(j)
        }).catch(() => { if (vivo) setErro('Os créditos da conta não foram lidos.') })
        return () => { vivo = false }
    }, [contaId, versao])
    const numeroDa = useMemo(() => new Map((s?.parcelas ?? []).map((p, i) => [p.id, p.numero ?? i + 1])), [s])
    if (erro) return <Alert type="info" showIcon message="Créditos" description={erro} />
    if (!s) return <div style={{ fontSize: 12, color: '#94a3b8' }}>Carregando os créditos…</div>
    return (
        <div data-testid="secao-creditos-da-conta" style={{ border: '1px solid rgba(148,163,184,0.25)', borderRadius: 8, padding: 12, display: 'grid', gap: 8 }}>
            <Typography.Text strong>Créditos de impostos</Typography.Text>
            {s.situacao === 'SEM_DOCUMENTO' && (
                <Alert type="warning" showIcon message={AVISO_SEM_DOCUMENTO}
                    action={podeEditar ? <Button size="small" onClick={() => setAberto(true)}>Vincular documento</Button> : undefined} />
            )}
            {s.situacao === 'NOTA_DE_COMPRA_ANTIGA' && <Alert type="info" showIcon message="Os créditos desta conta são de nota antiga (o bloco fiscal do Fluxo de Caixa, Fiscal › Créditos): ficam como estão e aparecem em Financeiro › Créditos de impostos." />}
            {s.documento && (
                <div style={{ fontSize: 13 }}>
                    {s.situacao === 'PARCELA_DE_NOTA' ? 'Parcela da ' : ''}{ROTULO_DO_TIPO[s.documento.tipo as keyof typeof ROTULO_DO_TIPO] ?? s.documento.tipo}{s.documento.numero ? ` ${s.documento.numero}` : ''}{s.documento.numero && s.documento.serie ? `-${s.documento.serie}` : ''}
                    {(s.documento.emitenteNome ?? s.documento.emitenteCnpj) ? ` · ${s.documento.emitenteNome ?? s.documento.emitenteCnpj}` : ''} · emissão {dataBr(s.documento.emitidaEm)} · entrada {dataBr(s.documento.dataEntrada)}
                    {s.documento.anexoUrl && <> · <a href={s.documento.anexoUrl} target="_blank" rel="noopener noreferrer">{s.documento.anexoNome}</a></>}
                    {s.documento.xmlGuardado && <> · <a href={`/api/creditos/xml-da-conta?id=${encodeURIComponent(contaId)}`} download data-baixar-xml-da-conta="">Baixar XML</a></>}
                </div>
            )}
            {s.creditos.length > 0 && (
                <Table size="small" pagination={false} rowKey="id" dataSource={s.creditos}
                    columns={[
                        { title: 'Tributo', dataIndex: 'tributo' },
                        { title: 'Valor', dataIndex: 'valor', render: (v: number) => brl(v) },
                        { title: 'Momento', dataIndex: 'momento', render: (m: string, c) => (m === 'ENTRADA' ? 'Entrada' : `Liquidação · parcela ${c.lancamento ? numeroDa.get(c.lancamento) ?? '—' : '—'}`) },
                        { title: 'Status', dataIndex: 'status', render: (st: string, c) => <Space size={4}><Tag color={ROTULO_DO_STATUS[st]?.cor}>{ROTULO_DO_STATUS[st]?.texto ?? st}</Tag>{c.anoTeste && <Tag color="gold">{ROTULO_ANO_DE_TESTE}</Tag>}</Space> },
                        { title: 'Competência', dataIndex: 'competencia', render: (d: string | null) => dataBr(d) },
                    ]} />
            )}
            {s.situacao !== 'SEM_DOCUMENTO' && s.creditos.length === 0 && <div style={{ fontSize: 12, color: '#94a3b8' }}>O documento não gerou crédito (nenhum valor informado ou a matriz não credita).</div>}
            <VincularDocumentoModal contaId={contaId} aberto={aberto} parcelas={s.parcelas.map((p) => p.valor)} onFechar={() => setAberto(false)}
                onGravado={() => { setAberto(false); setVersao((v) => v + 1) }} />
        </div>
    )
}
