/**
 * A TELA Fiscal › SPED (dono do produto, 29/12/2026: "a prioridade é o SPED e os blocos que a contabilidade costuma usar"). Só apresentação: o
 * estado vem de `/api/sped/estado` e cada ação chama a rota dela (a página `src/pages/fiscal/sped.tsx` faz as chamadas).
 *  - o mês, a finalidade e "Gerar arquivo" (o TXT da EFD ICMS/IPI, com a apuração do ICMS e do IPI);
 *  - as SAÍDAS do mês (dono do produto, 30/12/2026): "Importar XML de saída" (vários arquivos ou um .ZIP, como no estoque) e "Não houve saídas
 *    neste mês" (quem e quando). As notas de saída servem à apuração e NUNCA movem o estoque (dono do produto, 31/12/2026): o estoque só
 *    baixa na finalização da produção em Pedidos (`src/utils/sped/nota-de-saida-e-estoque.ts`);
 *  - o FECHAMENTO do mês (fechar; reabrir só o administrador, com o motivo) e o histórico dos fechamentos;
 *  - as PENDÊNCIAS do mês (o que falta e onde preencher), os avisos, e os itens do estoque com o tipo e o NCM editáveis;
 *  - a CONFIGURAÇÃO do arquivo (perfil, leiaute do Bloco K, atividade, município, contador, inventário, as declarações do 1010 — uma pergunta
 *    por campo, com a explicação, sem resposta padrão —, o saldo credor inicial e o recolhimento do ICMS);
 *  - o HISTÓRICO das gerações (quem, quando, sha256).
 */
import React, { useEffect, useState } from 'react'
import { Alert, Button, Card, Col, Input, Modal, Radio, Row, Select, Space, Table, Tabs, Tag, Typography, Upload } from 'antd'
import { CLASSIFICACAO_DO_IPI, LEIAUTES_DO_BLOCO_K, MOTIVOS_DO_INVENTARIO, PERGUNTAS_DO_1010, TIPOS_DE_ITEM } from '@/utils/sped/leiaute'
import type { Falta } from '@/utils/sped/gerador'
import { AJUDA_DAS_SAIDAS_NO_ESTOQUE } from '@/utils/sped/nota-de-saida-e-estoque'

export type ConfiguracaoNaTela = {
    perfil: string | null; leiauteBlocoK: string | null; indAtiv: string | null; clasEstabInd: string | null; codMun: string | null; fantasia: string | null
    inscricaoMunicipal: string | null; inscricaoEstadual: string | null; inventarioMes: number | null; inventarioMotivo: string | null; contaContabilEstoque: string | null
    contador: { nome: string | null; cpf: string | null; crc: string | null; cnpj: string | null; cep: string | null; endereco: string | null; numero: string | null
        complemento: string | null; bairro: string | null; fone: string | null; email: string | null; codMun: string | null }
    /** As respostas do 1010 pela chave (indExp…); ausente ou nula = sem resposta. */
    bloco1?: Record<string, 'S' | 'N' | null>
    saldoInicial?: { competencia: string | null; icms: number | null; ipi: number | null }
    obrigacaoIcms?: { codReceita: string | null; diaVencimento: number | null }
}
export type SaidaNaTela = { id: string; chave: string; numero: string; serie: string; emitidaEm: string; valorTotal: number | null; importadaEm: string; importadaPor: string | null; destinatario: string | null }
export type SaidasNaTela = { saidas: SaidaNaTela[]; semSaidas: { por: string | null; em: string } | null }
export type ImportacaoNaTela = Array<{ nome: string; status: 'IMPORTADA' | 'DUPLICADA' | 'RECUSADA'; motivo: string | null }>
export type FechamentoNaTela = { id: string; competencia: string; fechadoEm: string; fechadoPor: string | null; reabertoEm: string | null; reabertoPor: string | null; motivo: string | null; itens: number }
export type GeracaoNaTela = { id: string; competencia: string; geradoEm: string; geradoPor: string | null; sha256: string; linhas: number; codVer: string }
export type ItemNaTela = { id: string; descricao: string; unidade: string; tipo: string | null; ncm: string | null }
export type EstadoDoSped = {
    competencia: string
    configuracao: ConfiguracaoNaTela
    fechamentos: FechamentoNaTela[]
    historico: GeracaoNaTela[]
    pendencias: { faltas: Falta[]; avisos: string[]; itens: ItemNaTela[] }
    saidas?: SaidasNaTela
    podeReabrir: boolean
}

export const rotuloDaCompetencia = (c: string) => c.split('-').reverse().join('/')
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })

type Props = {
    estado: EstadoDoSped | null
    erro: string | null
    podeEditar: boolean
    ocupado: boolean
    competencia: string
    onCompetencia: (c: string) => void
    onGerar: (finalidade: '0' | '1') => void
    onFechar: () => void
    onReabrir: (motivo: string) => void
    onSalvarConfiguracao: (corpo: Record<string, string | number | null>) => void
    onItem: (itemId: string, mudanca: { tipo?: string; ncm?: string | null }) => void
    /** Os arquivos escolhidos em "Importar XML de saída" (.xml ou .zip); a página abre o ZIP e envia. */
    onImportarSaidas?: (arquivos: File[]) => void
    onDeclararSemSaidas?: (declarar: boolean) => void
    /** O resultado da última importação (cada arquivo: importada, duplicada ou recusada, com o motivo). */
    importacao?: ImportacaoNaTela | null
    seletorDeMes?: React.ReactNode
}

const MESES = Array.from({ length: 12 }, (_, i) => i + 1)

export function TelaDoSped(p: Props) {
    const [finalidade, setFinalidade] = useState<'0' | '1'>('0')
    const [reabrindo, setReabrindo] = useState(false)
    const [motivo, setMotivo] = useState('')
    const e = p.estado
    const ativo = e?.fechamentos.find((f) => f.competencia === p.competencia && !f.reabertoEm) ?? null
    const faltas = e?.pendencias.faltas ?? []
    return (
        <div>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="O arquivo EFD ICMS/IPI do mês, com a apuração"
                description={<>O sistema <b>não emite NF-e</b>: as notas de saída que a empresa emite em outro emissor entram aqui, em <b>Importar XML de saída</b>
                    (ou o mês é declarado <b>sem saídas</b>). Com elas e com as NF-e de entrada do estoque, o arquivo traz o Bloco C, a apuração do ICMS (E110) e do IPI
                    (E520), as declarações do Bloco 1 (1010), o estoque e a produção (Bloco K) e o inventário (Bloco H). Ajustes da apuração, ICMS-ST e DIFAL ficam com a
                    contabilidade: a nota que os exige aparece nas pendências.</>} />
            <Card size="small" style={{ marginBottom: 12 }}>
                <Space wrap>
                    <span>Mês</span>
                    {p.seletorDeMes ?? <Input value={p.competencia} style={{ width: 110 }} onChange={(x) => p.onCompetencia(x.target.value)} />}
                    <span style={{ marginLeft: 12 }}>Finalidade</span>
                    <Select value={finalidade} onChange={setFinalidade} style={{ width: 220 }} options={[{ value: '0', label: '0 – Remessa do arquivo original' }, { value: '1', label: '1 – Remessa do arquivo substituto' }]} />
                    <Button type="primary" disabled={!p.podeEditar || p.ocupado || faltas.length > 0} onClick={() => p.onGerar(finalidade)}>Gerar arquivo</Button>
                    {faltas.length > 0 && <Tag color="red">{faltas.length} pendência(s): o arquivo não sai até resolver</Tag>}
                </Space>
            </Card>
            {p.erro && <Alert type="error" showIcon message={p.erro} style={{ marginBottom: 12 }} />}
            <Tabs items={[
                { key: 'mes', label: `Mês ${rotuloDaCompetencia(p.competencia)}`, children: (
                    <Row gutter={12}>
                        <Col xs={24} lg={9}>
                            <Card size="small" title="Fechamento do mês" style={{ marginBottom: 12 }}>
                                {ativo ? (
                                    <>
                                        <Tag color="green">Fechado</Tag> em {quando(ativo.fechadoEm)}{ativo.fechadoPor ? ` por ${ativo.fechadoPor}` : ''} · {ativo.itens} item(ns) congelado(s)
                                        <p style={{ marginTop: 8, color: '#94a3b8' }}>Nenhum lançamento com data neste mês, ou antes dele, entra no estoque.</p>
                                        <Button danger disabled={!e?.podeReabrir || p.ocupado} onClick={() => setReabrindo(true)}>Reabrir o mês</Button>
                                        {!e?.podeReabrir && <div style={{ color: '#94a3b8', marginTop: 6 }}>Só o administrador da empresa reabre.</div>}
                                    </>
                                ) : (
                                    <>
                                        <Tag color="orange">Aberto</Tag> lançamentos retroativos ainda entram.
                                        <p style={{ marginTop: 8, color: '#94a3b8' }}>Fechar congela o saldo de cada item no último dia (a base do K200 e do inventário).</p>
                                        <Button type="primary" disabled={!p.podeEditar || p.ocupado} onClick={p.onFechar}>Fechar o mês</Button>
                                    </>
                                )}
                            </Card>
                            <Card size="small" title="Fechamentos">
                                <Table size="small" rowKey="id" pagination={false} dataSource={e?.fechamentos ?? []} locale={{ emptyText: 'Nenhum mês fechado' }} columns={[
                                    { title: 'Mês', dataIndex: 'competencia', render: rotuloDaCompetencia },
                                    { title: 'Fechado', render: (_: unknown, f: FechamentoNaTela) => `${quando(f.fechadoEm)}${f.fechadoPor ? ` · ${f.fechadoPor}` : ''}` },
                                    { title: 'Situação', render: (_: unknown, f: FechamentoNaTela) => f.reabertoEm ? <span><Tag>Reaberto</Tag>{quando(f.reabertoEm)}{f.reabertoPor ? ` · ${f.reabertoPor}` : ''}: {f.motivo}</span> : <Tag color="green">Fechado</Tag> },
                                ]} />
                            </Card>
                        </Col>
                        <Col xs={24} lg={15}>
                            <Card size="small" title={`Pendências de ${rotuloDaCompetencia(p.competencia)}`} style={{ marginBottom: 12 }}>
                                {faltas.length === 0 ? <Alert type="success" showIcon message="Nada falta: o arquivo pode ser gerado." /> : (
                                    <Table size="small" rowKey={(f) => `${f.registro}.${f.campo}.${f.oQue}`} pagination={false} dataSource={faltas} columns={[
                                        { title: 'Registro', dataIndex: 'registro', width: 80 },
                                        { title: 'Campo', dataIndex: 'campo', width: 130 },
                                        { title: 'O que falta', dataIndex: 'oQue' },
                                        { title: 'Onde preencher', dataIndex: 'onde', width: 220 },
                                    ]} />
                                )}
                                {(e?.pendencias.avisos ?? []).length > 0 && (
                                    <ul style={{ marginTop: 10, color: '#94a3b8', paddingLeft: 18 }}>{e?.pendencias.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
                                )}
                            </Card>
                            <SaidasDoMes competencia={p.competencia} saidas={e?.saidas ?? null} podeEditar={p.podeEditar} ocupado={p.ocupado} importacao={p.importacao ?? null}
                                onImportar={p.onImportarSaidas} onDeclarar={p.onDeclararSemSaidas} />
                            <ItensDoEstoque itens={e?.pendencias.itens ?? []} podeEditar={p.podeEditar} onItem={p.onItem} />
                        </Col>
                    </Row>
                ) },
                { key: 'config', label: 'Configuração do arquivo', children: e ? <Configuracao inicial={e.configuracao} podeEditar={p.podeEditar} ocupado={p.ocupado} onSalvar={p.onSalvarConfiguracao} /> : null },
                { key: 'historico', label: 'Histórico das gerações', children: (
                    <Table size="small" rowKey="id" dataSource={e?.historico ?? []} locale={{ emptyText: 'Nenhum arquivo gerado' }} columns={[
                        { title: 'Mês', dataIndex: 'competencia', render: rotuloDaCompetencia },
                        { title: 'Gerado em', dataIndex: 'geradoEm', render: quando },
                        { title: 'Por', dataIndex: 'geradoPor', render: (v: string | null) => v ?? '—' },
                        { title: 'Leiaute', dataIndex: 'codVer' },
                        { title: 'Linhas', dataIndex: 'linhas' },
                        { title: 'SHA-256', dataIndex: 'sha256', render: (v: string) => <Typography.Text code copyable={{ text: v }}>{v.slice(0, 16)}…</Typography.Text> },
                    ]} />
                ) },
            ]} />
            <Modal open={reabrindo} title={`Reabrir ${rotuloDaCompetencia(p.competencia)}`} okText="Reabrir" okButtonProps={{ danger: true, disabled: motivo.trim().length < 5 }}
                onCancel={() => setReabrindo(false)} onOk={() => { p.onReabrir(motivo.trim()); setReabrindo(false); setMotivo('') }}>
                <p>Só o último mês fechado se reabre. O saldo congelado fica no histórico, e quem reabriu, quando e o motivo ficam registrados.</p>
                <Input.TextArea rows={3} value={motivo} onChange={(x) => setMotivo(x.target.value)} placeholder="Motivo (pelo menos 5 letras)" maxLength={500} />
            </Modal>
        </div>
    )
}

const reais = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))

function SaidasDoMes({ competencia, saidas, podeEditar, ocupado, importacao, onImportar, onDeclarar }: {
    competencia: string; saidas: SaidasNaTela | null; podeEditar: boolean; ocupado: boolean; importacao: ImportacaoNaTela | null
    onImportar?: (arquivos: File[]) => void; onDeclarar?: (declarar: boolean) => void
}) {
    const [arquivos, setArquivos] = useState<File[]>([])
    const lista = saidas?.saidas ?? []
    const declarado = saidas?.semSaidas ?? null
    return (
        <Card size="small" title={`Saídas de ${rotuloDaCompetencia(competencia)} (NF-e emitidas pela empresa)`} style={{ marginBottom: 12 }} data-saidas-do-mes="">
            <p style={{ color: '#94a3b8', marginTop: 0 }}>A apuração do ICMS e do IPI só é verdadeira com as notas de saída. Importe o XML autorizado de cada NF-e que a empresa emitiu no mês
                (vários arquivos ou um .ZIP). Só entram notas em que a emitente é a própria empresa; a mesma chave não entra duas vezes.</p>
            <p style={{ color: '#94a3b8' }} data-saidas-e-estoque="">{AJUDA_DAS_SAIDAS_NO_ESTOQUE}</p>
            {declarado ? (
                <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={`Declarado: não houve saídas em ${rotuloDaCompetencia(competencia)}`}
                    description={`Por ${declarado.por ?? '—'} em ${quando(declarado.em)}.`}
                    action={<Button size="small" disabled={!podeEditar || ocupado || !onDeclarar} onClick={() => onDeclarar?.(false)}>Desfazer a declaração</Button>} />
            ) : (
                <>
                    <Upload.Dragger multiple accept=".xml,.zip" disabled={!podeEditar || ocupado} beforeUpload={(f) => { setArquivos((a) => [...a, f as unknown as File]); return false }} fileList={[]} data-arrastar-saidas="">
                        <p>Arraste os XMLs de saída (ou um .ZIP com XMLs) ou clique para escolher.</p>
                    </Upload.Dragger>
                    <Space style={{ marginTop: 8 }} wrap>
                        <Button type="primary" disabled={!podeEditar || ocupado || !arquivos.length || !onImportar} onClick={() => { onImportar?.(arquivos); setArquivos([]) }}>
                            Importar XML de saída{arquivos.length ? ` (${arquivos.length})` : ''}
                        </Button>
                        {!lista.length && <Button disabled={!podeEditar || ocupado || !onDeclarar} onClick={() => onDeclarar?.(true)}>Não houve saídas neste mês</Button>}
                    </Space>
                </>
            )}
            {importacao && importacao.length > 0 && (
                <ul style={{ marginTop: 8, paddingLeft: 18 }} data-resultado-da-importacao="">
                    {importacao.map((r) => <li key={r.nome}><Tag color={r.status === 'IMPORTADA' ? 'green' : r.status === 'DUPLICADA' ? 'gold' : 'red'}>{r.status === 'IMPORTADA' ? 'Importada' : r.status === 'DUPLICADA' ? 'Já importada' : 'Recusada'}</Tag>{r.nome}{r.motivo ? `: ${r.motivo}` : ''}</li>)}
                </ul>
            )}
            <Table size="small" rowKey="id" pagination={false} style={{ marginTop: 8 }} dataSource={lista} locale={{ emptyText: declarado ? 'Mês declarado sem saídas' : 'Nenhuma NF-e de saída importada neste mês' }} columns={[
                { title: 'NF-e', render: (_: unknown, x: SaidaNaTela) => `${x.numero}-${x.serie}` },
                { title: 'Emissão', dataIndex: 'emitidaEm', render: (v: string) => v.split('-').reverse().join('/') },
                { title: 'Destinatário', dataIndex: 'destinatario', render: (v: string | null) => v ?? '—' },
                { title: 'Total', dataIndex: 'valorTotal', render: reais },
                { title: 'Importada', render: (_: unknown, x: SaidaNaTela) => `${quando(x.importadaEm)}${x.importadaPor ? ` · ${x.importadaPor}` : ''}` },
            ]} />
        </Card>
    )
}

function ItensDoEstoque({ itens, podeEditar, onItem }: { itens: ItemNaTela[]; podeEditar: boolean; onItem: Props['onItem'] }) {
    const [ncms, setNcms] = useState<Record<string, string>>({})
    return (
        <Card size="small" title="Itens do estoque: tipo (0200) e NCM">
            <Table size="small" rowKey="id" pagination={{ pageSize: 15 }} dataSource={itens} locale={{ emptyText: 'Nenhum item no estoque' }} columns={[
                { title: 'Item', dataIndex: 'descricao' },
                { title: 'Unid.', dataIndex: 'unidade', width: 60 },
                { title: 'Tipo do item', width: 230, render: (_: unknown, i: ItemNaTela) => (
                    <Select size="small" style={{ width: 220 }} value={i.tipo ?? undefined} placeholder={<span style={{ color: '#f87171' }}>sem tipo</span>} disabled={!podeEditar}
                        options={Object.entries(TIPOS_DE_ITEM).map(([v, l]) => ({ value: v, label: `${v} – ${l}` }))} onChange={(v) => onItem(i.id, { tipo: v })} />
                ) },
                { title: 'NCM', width: 190, render: (_: unknown, i: ItemNaTela) => (
                    <Space.Compact size="small">
                        <Input size="small" style={{ width: 110 }} value={ncms[i.id] ?? i.ncm ?? ''} placeholder="sem NCM" disabled={!podeEditar} status={i.ncm ? undefined : 'warning'}
                            onChange={(x) => setNcms({ ...ncms, [i.id]: x.target.value })} />
                        <Button size="small" disabled={!podeEditar || ncms[i.id] === undefined} onClick={() => onItem(i.id, { ncm: (ncms[i.id] ?? '').trim() || null })}>Salvar</Button>
                    </Space.Compact>
                ) },
            ]} />
        </Card>
    )
}

const CAMPOS_DO_CONTADOR: Array<[string, string, keyof ConfiguracaoNaTela['contador']]> = [
    ['contadorNome', 'Nome', 'nome'], ['contadorCpf', 'CPF', 'cpf'], ['contadorCrc', 'CRC', 'crc'], ['contadorCnpj', 'CNPJ do escritório (se houver)', 'cnpj'],
    ['contadorEmail', 'E-mail', 'email'], ['contadorFone', 'Telefone (DDD + número)', 'fone'], ['contadorCodMun', 'Município (código IBGE, 7 dígitos)', 'codMun'],
    ['contadorCep', 'CEP', 'cep'], ['contadorEndereco', 'Endereço', 'endereco'], ['contadorNumero', 'Número', 'numero'], ['contadorComplemento', 'Complemento', 'complemento'], ['contadorBairro', 'Bairro', 'bairro'],
]

function Configuracao({ inicial, podeEditar, ocupado, onSalvar }: { inicial: ConfiguracaoNaTela; podeEditar: boolean; ocupado: boolean; onSalvar: Props['onSalvarConfiguracao'] }) {
    const paraForm = (c: ConfiguracaoNaTela): Record<string, string | number | null> => ({
        perfil: c.perfil, leiauteBlocoK: c.leiauteBlocoK, indAtiv: c.indAtiv, clasEstabInd: c.clasEstabInd, codMun: c.codMun, fantasia: c.fantasia, inscricaoMunicipal: c.inscricaoMunicipal,
        inscricaoEstadual: c.inscricaoEstadual, inventarioMes: c.inventarioMes, inventarioMotivo: c.inventarioMotivo, contaContabilEstoque: c.contaContabilEstoque,
        ...Object.fromEntries(CAMPOS_DO_CONTADOR.map(([k, , campo]) => [k, c.contador[campo]])),
        ...Object.fromEntries(PERGUNTAS_DO_1010.map((q) => [q.chave, c.bloco1?.[q.chave] ?? null])),
        saldoInicialCompetencia: c.saldoInicial?.competencia ?? null,
        icmsSaldoCredorInicial: c.saldoInicial?.icms === null || c.saldoInicial?.icms === undefined ? null : String(c.saldoInicial.icms).replace('.', ','),
        ipiSaldoCredorInicial: c.saldoInicial?.ipi === null || c.saldoInicial?.ipi === undefined ? null : String(c.saldoInicial.ipi).replace('.', ','),
        icmsCodReceita: c.obrigacaoIcms?.codReceita ?? null, icmsDiaVencimento: c.obrigacaoIcms?.diaVencimento ?? null,
    })
    const [f, setF] = useState(paraForm(inicial))
    useEffect(() => { setF(paraForm(inicial)) }, [inicial])
    const v = (k: string) => (f[k] === null || f[k] === undefined ? undefined : f[k])
    const texto = (k: string, rotulo: string, ajuda?: string) => (
        <Col xs={24} md={12} lg={8} key={k}>
            <div style={{ marginBottom: 4 }}>{rotulo}</div>
            <Input value={(v(k) as string | undefined) ?? ''} disabled={!podeEditar} onChange={(x) => setF({ ...f, [k]: x.target.value })} placeholder="não informado" />
            {ajuda && <div style={{ color: '#94a3b8', fontSize: 12 }}>{ajuda}</div>}
        </Col>
    )
    const escolha = (k: string, rotulo: string, opcoes: Array<{ value: string | number; label: string; disabled?: boolean }>, ajuda?: string) => (
        <Col xs={24} md={12} lg={8} key={k}>
            <div style={{ marginBottom: 4 }}>{rotulo}</div>
            <Select allowClear style={{ width: '100%' }} value={v(k)} disabled={!podeEditar} placeholder="não informado" options={opcoes} onChange={(x) => setF({ ...f, [k]: x ?? null })} />
            {ajuda && <div style={{ color: '#94a3b8', fontSize: 12 }}>{ajuda}</div>}
        </Col>
    )
    return (
        <div>
            <Card size="small" title="Empresa e perfil" style={{ marginBottom: 12 }}>
                <Row gutter={[12, 12]}>
                    {escolha('perfil', 'Perfil do arquivo', ['A', 'B', 'C'].map((x) => ({ value: x, label: `Perfil ${x}` })), 'O perfil é definido pela SEFAZ da UF.')}
                    {escolha('indAtiv', 'Indicador de atividade (0000)', [{ value: '0', label: '0 – Industrial ou equiparado a industrial' }, { value: '1', label: '1 – Outros' }], 'O optante pelo Simples informa 1.')}
                    {f.indAtiv === '0' && escolha('clasEstabInd', 'Classificação do estabelecimento industrial (0002)', Object.entries(CLASSIFICACAO_DO_IPI).map(([x, l]) => ({ value: x, label: `${x} – ${l}` })))}
                    {texto('fantasia', 'Nome fantasia (0005)')}
                    {texto('codMun', 'Município da empresa (código IBGE, 7 dígitos)')}
                    {texto('inscricaoEstadual', 'Inscrição estadual', 'A mesma da configuração fiscal da empresa.')}
                    {texto('inscricaoMunicipal', 'Inscrição municipal (se houver)')}
                </Row>
            </Card>
            <Card size="small" title="Bloco K e inventário" style={{ marginBottom: 12 }}>
                <Row gutter={[12, 12]}>
                    {escolha('leiauteBlocoK', 'Leiaute do Bloco K (K010)', Object.entries(LEIAUTES_DO_BLOCO_K).map(([x, l]) => ({ value: x, label: l })), 'O optante pelo Simples é dispensado do Bloco K.')}
                    {escolha('inventarioMes', 'Mês de entrega do inventário de 31/12', MESES.filter((m) => [12, 1, 2].includes(m)).map((m) => ({ value: m, label: m === 12 ? 'Dezembro (do mesmo ano)' : m === 1 ? 'Janeiro (do ano seguinte)' : 'Fevereiro (do ano seguinte)' })), 'O Guia: até o 2º mês seguinte; o PVA adverte em fevereiro sem o inventário.')}
                    {escolha('inventarioMotivo', 'Motivo do inventário (H005)', Object.entries(MOTIVOS_DO_INVENTARIO).map(([x, l]) => ({ value: x, label: `${x} – ${l}`, disabled: x !== '01' })), 'Só o 01 é gerado: 02 a 06 pedem o H020/H030.')}
                    {texto('contaContabilEstoque', 'Conta contábil do estoque (H010, COD_CTA)', 'Obrigatória nos perfis A e B.')}
                </Row>
            </Card>
            <Card size="small" title="Contador (0100)" style={{ marginBottom: 12 }}>
                <Row gutter={[12, 12]}>{CAMPOS_DO_CONTADOR.map(([k, rotulo]) => texto(k, rotulo))}</Row>
            </Card>
            <Card size="small" title="Declarações do Bloco 1 (registro 1010)" style={{ marginBottom: 12 }} data-perguntas-1010="">
                <p style={{ color: '#94a3b8', marginTop: 0 }}>Responda cada pergunta uma vez (vale para todos os meses; se mudar, altere antes de gerar). Sem resposta, o arquivo não sai.
                    &quot;Sim&quot; obriga um registro que o sistema não escreve: nesse caso o arquivo fica com a contabilidade.</p>
                {PERGUNTAS_DO_1010.map((q) => (
                    <div key={q.chave} style={{ padding: '6px 0', borderBottom: '1px solid rgba(148,163,184,0.15)' }}>
                        <Row gutter={12} align="middle">
                            <Col xs={24} md={16}>
                                <div><b>{q.pergunta}</b> <Tag>{q.campo} · registro {q.registro}</Tag></div>
                                <div style={{ color: '#94a3b8', fontSize: 12 }}>{q.explicacao}</div>
                            </Col>
                            <Col xs={24} md={8}>
                                <Radio.Group disabled={!podeEditar} value={v(q.chave) ?? null} onChange={(x) => setF({ ...f, [q.chave]: x.target.value })}
                                    options={[{ value: 'N', label: 'Não' }, { value: 'S', label: 'Sim' }]} optionType="button" />
                                {!v(q.chave) && <Tag color="red" style={{ marginLeft: 8 }}>sem resposta</Tag>}
                            </Col>
                        </Row>
                    </div>
                ))}
            </Card>
            <Card size="small" title="Apuração: saldo credor inicial e recolhimento do ICMS" style={{ marginBottom: 12 }} data-apuracao-config="">
                <p style={{ color: '#94a3b8', marginTop: 0 }}>O saldo credor do período anterior (E110 e E520) vem do arquivo gerado no mês anterior. No PRIMEIRO mês apurado pelo sistema,
                    informe o saldo credor transportado da apuração da contabilidade (zero só se for zero: digite 0).</p>
                <Row gutter={[12, 12]}>
                    {texto('saldoInicialCompetencia', 'Primeiro mês apurado pelo sistema (AAAA-MM)', 'Ex.: 2026-11.')}
                    {texto('icmsSaldoCredorInicial', 'Saldo credor de ICMS transportado para esse mês (R$)', 'O "saldo credor a transportar" do E110 do mês anterior.')}
                    {f.indAtiv === '0' && texto('ipiSaldoCredorInicial', 'Saldo credor de IPI transportado para esse mês (R$)', 'O VL_SC_IPI do E520 do mês anterior.')}
                    {texto('icmsCodReceita', 'Código de receita do ICMS (E116)', 'O código da guia na SEFAZ da UF. Só é pedido quando há ICMS a recolher.')}
                    {texto('icmsDiaVencimento', 'Dia do vencimento do ICMS, no mês seguinte (E116)', 'O dia que a UF fixa para o recolhimento.')}
                </Row>
            </Card>
            <Button type="primary" disabled={!podeEditar || ocupado} onClick={() => onSalvar(Object.fromEntries(Object.entries(f).map(([k, x]) => [k, typeof x === 'string' ? x.trim() || null : x ?? null])))}>Salvar a configuração</Button>
        </div>
    )
}
