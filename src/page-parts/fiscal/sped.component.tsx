/**
 * A TELA Fiscal › SPED (dono do produto, 29/12/2026: "a prioridade é o SPED e os blocos que a contabilidade costuma usar"). Só apresentação: o
 * estado vem de `/api/sped/estado` e cada ação chama a rota dela (a página `src/pages/fiscal/sped.tsx` faz as chamadas).
 *
 * AS ABAS (dono do produto, 31/12/2026: "dentro do menu fiscal nós vamos ter o SPED, e ele vai ter abas"):
 *  1. Resumo do mês — "Gerar arquivo" (com a finalidade), todas as pendências (o que falta, onde preencher e a aba), o fechamento do estoque
 *     (fechar; reabrir só o administrador, com o motivo) e os fechamentos, o que o arquivo do mês traz, e o histórico das gerações (quem,
 *     quando, sha256);
 *  2. Bloco 0 – Cadastros — 0000/0002/0005, 0100, 0150, 0190, 0200/0220, e os itens do estoque com o tipo e o NCM editáveis;
 *  3. Bloco C – Notas — C100 (filtro entrada/saída) com os C170 e C190 de cada nota, os totais por CST/CFOP/alíquota, e as SAÍDAS do mês
 *     ("Importar XML de saída" e "Não houve saídas neste mês"; as notas de saída NUNCA movem o estoque: `nota-de-saida-e-estoque.ts`);
 *  4. Bloco E – Apuração — E110 e E116 (ICMS), E520 e E510 (IPI); clicar nos débitos ou créditos mostra os registros que somam o número;
 *  5. Bloco H – Inventário — H005/H010 só no mês configurado; fora dele, a mensagem;
 *  6. Bloco K – Produção e estoque — K010/K100, K200, K230 e K235 (conforme o leiaute);
 *  7. Bloco 1 – Declarações — o 1010;
 *  8. Configuração — perfil, leiaute do Bloco K, atividade, município, contador, inventário, as declarações do 1010 (sem resposta padrão),
 *     o saldo credor inicial e o recolhimento do ICMS.
 * Os números das abas 2 a 7 são os campos do ARQUIVO que o gerador escreveu para o mês (uma fonte só, `leitura-do-arquivo.ts`). Cada aba tem
 * "Gerar PDF desta aba" (folha branca A4).
 */
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Col, Descriptions, Input, Modal, Radio, Row, Select, Space, Table, Tabs, Tag, Typography, Upload } from 'antd'
import { CLASSIFICACAO_DO_IPI, LEIAUTES_DO_BLOCO_K, MOTIVOS_DO_INVENTARIO, PERGUNTAS_DO_1010, TIPOS_DE_ITEM } from '@/utils/sped/leiaute'
import type { Falta } from '@/utils/sped/gerador'
import { AJUDA_DAS_SAIDAS_NO_ESTOQUE } from '@/utils/sped/nota-de-saida-e-estoque'
import { blocoDaFalta, lerArquivo, type ArquivoLido } from '@/utils/sped/leitura-do-arquivo'
import { AbaBloco0, AbaBloco1, AbaBlocoC, AbaBlocoE, AbaBlocoH, AbaBlocoK, TRACO, faltasDoBloco, reais, reaisDoCampo } from './sped-abas.component'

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
export type ErroDoValidadorNaTela = { linha: number; registro: string; mensagem: string }
export type ItemNaTela = { id: string; descricao: string; unidade: string; tipo: string | null; ncm: string | null }
export type EstadoDoSped = {
    competencia: string
    configuracao: ConfiguracaoNaTela
    fechamentos: FechamentoNaTela[]
    historico: GeracaoNaTela[]
    /** `arquivo`: as linhas que o gerador escreveu para o mês (nulo com pendência); as abas dos blocos leem só isto. */
    pendencias: { faltas: Falta[]; avisos: string[]; itens: ItemNaTela[]; arquivo?: string[] | null; errosDoValidador?: ErroDoValidadorNaTela[] }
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
    /** A aba aberta ao montar (padrão: Resumo do mês). */
    abaInicial?: AbaDoSped
}

const MESES = Array.from({ length: 12 }, (_, i) => i + 1)

/** As abas da tela (dono do produto, 31/12/2026), na ordem. */
export const ABAS_DO_SPED: ReadonlyArray<{ chave: AbaDoSped; rotulo: string; bloco: '0' | 'C' | 'E' | 'H' | 'K' | '1' | null }> = [
    { chave: 'resumo', rotulo: 'Resumo do mês', bloco: null },
    { chave: 'bloco0', rotulo: 'Bloco 0 – Cadastros', bloco: '0' },
    { chave: 'blocoC', rotulo: 'Bloco C – Notas', bloco: 'C' },
    { chave: 'blocoE', rotulo: 'Bloco E – Apuração', bloco: 'E' },
    { chave: 'blocoH', rotulo: 'Bloco H – Inventário', bloco: 'H' },
    { chave: 'blocoK', rotulo: 'Bloco K – Produção e estoque', bloco: 'K' },
    { chave: 'bloco1', rotulo: 'Bloco 1 – Declarações', bloco: '1' },
    { chave: 'config', rotulo: 'Configuração', bloco: null },
]
export type AbaDoSped = 'resumo' | 'bloco0' | 'blocoC' | 'blocoE' | 'blocoH' | 'blocoK' | 'bloco1' | 'config'

/** A folha do PDF de cada aba: fundo branco, A4 retrato, só a aba aberta (como os relatórios do estoque). */
export const REGRA_DE_IMPRESSAO_DO_SPED = `
@media print {
  @page { size: A4 portrait; margin: 10mm; }
  body * { visibility: hidden !important; }
  .ant-tabs-tabpane-active .sped-folha, .ant-tabs-tabpane-active .sped-folha * { visibility: visible !important; }
  body *:has(.sped-folha) { position: static !important; transform: none !important; overflow: visible !important; }
  html, body { background: #fff !important; }
  .ant-tabs-tabpane-active .sped-folha { position: absolute; left: 0; top: 0; width: 100%; }
  .sped-folha .sped-nao-imprime, .sped-folha .ant-table-row-expand-icon-cell, .sped-folha button.ant-btn-default { display: none !important; }
  .sped-folha .ant-table-content, .sped-folha .ant-table-body { overflow: visible !important; max-height: none !important; }
  .sped-folha table { width: 100% !important; font-size: 9px !important; }
  .sped-folha th, .sped-folha td { padding: 2px 3px !important; }
  .sped-folha .ant-btn-link { font-size: inherit !important; height: auto !important; padding: 0 !important; border: none !important; box-shadow: none !important; }
  .sped-folha, .sped-folha *, .sped-folha .ant-card, .sped-folha .ant-table, .sped-folha th, .sped-folha td, .sped-folha .ant-alert, .sped-folha .ant-descriptions-item-label,
  .sped-folha .ant-descriptions-item-content, .sped-folha .ant-btn-link { background: #fff !important; color: #111827 !important; border-color: #d1d5db !important; }
  .sped-folha .ant-table-thead > tr > th { background: #f3f4f6 !important; }
  .sped-folha thead { display: table-header-group !important; }
  .sped-folha tr, .sped-folha .ant-card { break-inside: avoid; }
}
.sped-folha .sped-so-papel { display: none; }
@media print { .sped-folha .sped-so-papel { display: block !important; margin-bottom: 8px; } }
`

export function TelaDoSped(p: Props) {
    const [finalidade, setFinalidade] = useState<'0' | '1'>('0')
    const [reabrindo, setReabrindo] = useState(false)
    const [motivo, setMotivo] = useState('')
    const [aba, setAba] = useState<AbaDoSped>(p.abaInicial ?? 'resumo')
    const e = p.estado
    const ativo = e?.fechamentos.find((f) => f.competencia === p.competencia && !f.reabertoEm) ?? null
    const faltas = e?.pendencias.faltas ?? []
    const errosDoValidador = e?.pendencias.errosDoValidador ?? []
    const avisos = e?.pendencias.avisos ?? []
    // UMA FONTE SÓ: o arquivo que o gerador escreveu para o mês (as linhas do "Gerar arquivo"); nulo quando há pendência
    const arquivo = useMemo(() => (e?.pendencias.arquivo ? lerArquivo(e.pendencias.arquivo) : null), [e?.pendencias.arquivo])
    const empresa = arquivo?.r0000?.campos.NOME ?? null
    const folha = (chave: AbaDoSped, conteudo: React.ReactNode) => (
        <div className="sped-folha" data-folha={chave}>
            <div className="sped-so-papel">
                <div style={{ fontSize: 16, fontWeight: 700, color: '#7c3aed' }}>Precifica Certo</div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>SPED · EFD ICMS/IPI · {ABAS_DO_SPED.find((x) => x.chave === chave)?.rotulo} · {rotuloDaCompetencia(p.competencia)}</div>
                {empresa && <div style={{ fontSize: 11 }}>{empresa} · CNPJ {arquivo?.r0000?.campos.CNPJ}</div>}
                <div style={{ fontSize: 10 }}>Os números são os do arquivo EFD que o sistema escreve para o mês.</div>
            </div>
            {conteudo}
        </div>
    )
    const rotuloDaAba = (x: (typeof ABAS_DO_SPED)[number]) => {
        const n = x.bloco ? faltasDoBloco(faltas, x.bloco).length : x.chave === 'resumo' ? faltas.length + errosDoValidador.length : 0
        return <span data-aba={x.chave}>{x.rotulo}{n > 0 && <Tag color="red" style={{ marginLeft: 6, marginRight: 0 }} data-contagem-de-pendencias="">{n}</Tag>}</span>
    }
    const conteudo: Record<AbaDoSped, React.ReactNode> = {
        resumo: (
            <Resumo {...p} estado={e} ativo={ativo} faltas={faltas} errosDoValidador={errosDoValidador} avisos={avisos} arquivo={arquivo}
                finalidade={finalidade} onFinalidade={setFinalidade} onReabrirClicado={() => setReabrindo(true)} />
        ),
        bloco0: <AbaBloco0 arquivo={arquivo} faltas={faltas} itensDoEstoque={<div className="sped-nao-imprime"><ItensDoEstoque itens={e?.pendencias.itens ?? []} podeEditar={p.podeEditar} onItem={p.onItem} /></div>} />,
        blocoC: <AbaBlocoC arquivo={arquivo} faltas={faltas} saidasDoMes={
            <SaidasDoMes competencia={p.competencia} saidas={e?.saidas ?? null} podeEditar={p.podeEditar} ocupado={p.ocupado} importacao={p.importacao ?? null}
                onImportar={p.onImportarSaidas} onDeclarar={p.onDeclararSemSaidas} />} />,
        blocoE: <AbaBlocoE arquivo={arquivo} faltas={faltas} />,
        blocoH: <AbaBlocoH arquivo={arquivo} faltas={faltas} competencia={p.competencia} inventarioMes={e?.configuracao.inventarioMes ?? null} />,
        blocoK: <AbaBlocoK arquivo={arquivo} faltas={faltas} avisos={avisos} />,
        bloco1: <AbaBloco1 arquivo={arquivo} faltas={faltas} />,
        config: e ? <Configuracao inicial={e.configuracao} podeEditar={p.podeEditar} ocupado={p.ocupado} onSalvar={p.onSalvarConfiguracao} /> : null,
    }
    return (
        <div>
            <style>{REGRA_DE_IMPRESSAO_DO_SPED}</style>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="O arquivo EFD ICMS/IPI do mês, com a apuração"
                description={<>O sistema <b>não emite NF-e</b>: as notas de saída que a empresa emite em outro emissor entram em <b>Bloco C – Notas</b>, em <b>Importar XML de saída</b>{' '}
                    (ou o mês é declarado <b>sem saídas</b>). Com elas e com as NF-e de entrada do estoque, o arquivo traz o Bloco C, a apuração do ICMS (E110) e do IPI
                    (E520), as declarações do Bloco 1 (1010), o estoque e a produção (Bloco K) e o inventário (Bloco H). Cada aba mostra o que o arquivo do mês traz naquele bloco.
                    Ajustes da apuração, ICMS-ST e DIFAL ficam com a contabilidade: a nota que os exige aparece nas pendências.</>} />
            <Card size="small" style={{ marginBottom: 12 }}>
                <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                    <Space wrap>
                        <span>Mês</span>
                        {p.seletorDeMes ?? <Input value={p.competencia} style={{ width: 110 }} onChange={(x) => p.onCompetencia(x.target.value)} />}
                        {faltas.length + errosDoValidador.length > 0
                            ? <Tag color="red">{faltas.length + errosDoValidador.length} pendência(s): o arquivo não sai até resolver</Tag>
                            : e ? <Tag color="green">Sem pendências</Tag> : null}
                    </Space>
                    {aba !== 'config' && <Button onClick={() => window.print()} data-gerar-pdf="">Gerar PDF desta aba</Button>}
                </Space>
            </Card>
            {p.erro && <Alert type="error" showIcon message={p.erro} style={{ marginBottom: 12 }} />}
            <Tabs activeKey={aba} onChange={(k) => setAba(k as AbaDoSped)} items={ABAS_DO_SPED.map((x) => ({ key: x.chave, label: rotuloDaAba(x), children: folha(x.chave, conteudo[x.chave]) }))} />
            <Modal open={reabrindo} title={`Reabrir ${rotuloDaCompetencia(p.competencia)}`} okText="Reabrir" okButtonProps={{ danger: true, disabled: motivo.trim().length < 5 }}
                onCancel={() => setReabrindo(false)} onOk={() => { p.onReabrir(motivo.trim()); setReabrindo(false); setMotivo('') }}>
                <p>Só o último mês fechado se reabre. O saldo congelado fica no histórico, e quem reabriu, quando e o motivo ficam registrados.</p>
                <Input.TextArea rows={3} value={motivo} onChange={(x) => setMotivo(x.target.value)} placeholder="Motivo (pelo menos 5 letras)" maxLength={500} />
            </Modal>
        </div>
    )
}

/** O resumo do mês: gerar, as pendências (todas), o fechamento do estoque, o que o arquivo traz e o histórico das gerações. */
function Resumo(p: Props & {
    estado: EstadoDoSped | null; ativo: FechamentoNaTela | null; faltas: Falta[]; errosDoValidador: ErroDoValidadorNaTela[]; avisos: string[]; arquivo: ArquivoLido | null
    finalidade: '0' | '1'; onFinalidade: (f: '0' | '1') => void; onReabrirClicado: () => void
}) {
    const { estado: e, ativo, faltas, errosDoValidador, avisos, arquivo: a } = p
    const e110 = a?.e110?.campos
    const e520 = a?.e520?.campos
    return (
        <Row gutter={12}>
            <Col xs={24} lg={15}>
                <Card size="small" title="Gerar o arquivo" style={{ marginBottom: 12 }}>
                    <Space wrap>
                        <span>Finalidade</span>
                        <Select value={p.finalidade} onChange={p.onFinalidade} style={{ width: 240 }} options={[{ value: '0', label: '0 – Remessa do arquivo original' }, { value: '1', label: '1 – Remessa do arquivo substituto' }]} />
                        <Button type="primary" disabled={!p.podeEditar || p.ocupado || faltas.length > 0 || errosDoValidador.length > 0} onClick={() => p.onGerar(p.finalidade)}>Gerar arquivo</Button>
                    </Space>
                    {a && (
                        <div style={{ marginTop: 12 }} data-resumo-do-arquivo="">
                            <Descriptions size="small" column={{ xs: 1, sm: 1, md: 2, xl: 2, xxl: 3 }} contentStyle={{ whiteSpace: 'nowrap' }} items={[
                                { key: 'l', label: 'Linhas do arquivo', children: a.totalDeLinhas },
                                { key: 'c', label: 'Notas (C100)', children: `${a.documentos.filter((d) => d.c100.campos.IND_OPER === '0').length} entrada(s) · ${a.documentos.filter((d) => d.c100.campos.IND_OPER === '1').length} saída(s)` },
                                { key: 'r', label: 'ICMS a recolher (E110)', children: <span data-campo="VL_ICMS_RECOLHER">{reaisDoCampo(e110?.VL_ICMS_RECOLHER)}</span> },
                                { key: 't', label: 'ICMS a transportar (E110)', children: <span data-campo="VL_SLD_CREDOR_TRANSPORTAR">{reaisDoCampo(e110?.VL_SLD_CREDOR_TRANSPORTAR)}</span> },
                                { key: 'i', label: 'IPI a recolher (E520)', children: e520 ? reaisDoCampo(e520.VL_SD_IPI) : TRACO },
                                { key: 'k', label: 'Itens no saldo do estoque (K200)', children: a.k001 === '0' ? a.k200.length : TRACO },
                            ]} />
                        </div>
                    )}
                </Card>
                <Card size="small" title={`Pendências de ${rotuloDaCompetencia(p.competencia)}`} style={{ marginBottom: 12 }} data-pendencias-do-mes="">
                    {faltas.length === 0 && errosDoValidador.length === 0 ? <Alert type="success" showIcon message="Nada falta: o arquivo pode ser gerado." /> : (
                        <>
                            {faltas.length > 0 && <Table size="small" rowKey={(f) => `${f.registro}.${f.campo}.${f.oQue}`} pagination={false} dataSource={faltas} scroll={{ x: 640 }} columns={[
                                { title: 'Aba', width: 110, render: (_: unknown, f: Falta) => ABAS_DO_SPED.find((x) => x.bloco === blocoDaFalta(f.registro))?.rotulo.split(' – ')[0] ?? TRACO },
                                { title: 'Registro', dataIndex: 'registro', width: 80 },
                                { title: 'Campo', dataIndex: 'campo', width: 130 },
                                { title: 'O que falta', dataIndex: 'oQue' },
                                { title: 'Onde preencher', dataIndex: 'onde', width: 220 },
                            ]} />}
                            {errosDoValidador.length > 0 && (
                                <Alert type="error" showIcon style={{ marginTop: 8 }} message="O validador estrutural recusou o arquivo do mês"
                                    description={<ul style={{ margin: 0, paddingLeft: 18 }}>{errosDoValidador.map((x) => <li key={`${x.linha}.${x.mensagem}`}>linha {x.linha} ({x.registro}): {x.mensagem}</li>)}</ul>} />
                            )}
                        </>
                    )}
                    {avisos.length > 0 && <ul style={{ marginTop: 10, color: '#94a3b8', paddingLeft: 18 }}>{avisos.map((x) => <li key={x}>{x}</li>)}</ul>}
                </Card>
                <Card size="small" title="Histórico das gerações" style={{ marginBottom: 12 }}>
                    <Table size="small" rowKey="id" dataSource={e?.historico ?? []} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 640 }} locale={{ emptyText: 'Nenhum arquivo gerado' }} columns={[
                        { title: 'Mês', dataIndex: 'competencia', render: rotuloDaCompetencia },
                        { title: 'Gerado em', dataIndex: 'geradoEm', render: quando },
                        { title: 'Por', dataIndex: 'geradoPor', render: (v: string | null) => v ?? '—' },
                        { title: 'Leiaute', dataIndex: 'codVer' },
                        { title: 'Linhas', dataIndex: 'linhas' },
                        { title: 'SHA-256', dataIndex: 'sha256', render: (v: string) => <Typography.Text code copyable={{ text: v }}>{v.slice(0, 16)}…</Typography.Text> },
                    ]} />
                </Card>
            </Col>
            <Col xs={24} lg={9}>
                <Card size="small" title="Fechamento do estoque" style={{ marginBottom: 12 }}>
                    {ativo ? (
                        <>
                            <Tag color="green">Fechado</Tag> em {quando(ativo.fechadoEm)}{ativo.fechadoPor ? ` por ${ativo.fechadoPor}` : ''} · {ativo.itens} item(ns) congelado(s)
                            <p style={{ marginTop: 8, color: '#94a3b8' }}>Nenhum lançamento com data neste mês, ou antes dele, entra no estoque.</p>
                            <Button danger disabled={!e?.podeReabrir || p.ocupado} onClick={p.onReabrirClicado}>Reabrir o mês</Button>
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
                <Card size="small" title="Fechamentos" style={{ marginBottom: 12 }}>
                    <Table size="small" rowKey="id" pagination={false} dataSource={e?.fechamentos ?? []} locale={{ emptyText: 'Nenhum mês fechado' }} columns={[
                        { title: 'Mês', dataIndex: 'competencia', render: rotuloDaCompetencia },
                        { title: 'Fechado', render: (_: unknown, f: FechamentoNaTela) => `${quando(f.fechadoEm)}${f.fechadoPor ? ` · ${f.fechadoPor}` : ''}` },
                        { title: 'Situação', render: (_: unknown, f: FechamentoNaTela) => f.reabertoEm ? <span><Tag>Reaberto</Tag>{quando(f.reabertoEm)}{f.reabertoPor ? ` · ${f.reabertoPor}` : ''}: {f.motivo}</span> : <Tag color="green">Fechado</Tag> },
                    ]} />
                </Card>
            </Col>
        </Row>
    )
}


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
