/**
 * A TELA Fiscal › SPED (dono do produto, 29/12/2026: "a prioridade é o SPED e os blocos que a contabilidade costuma usar"). Só apresentação: o
 * estado vem de `/api/sped/estado` e cada ação chama a rota dela (a página `src/pages/fiscal/sped.tsx` faz as chamadas).
 *  - o mês, a finalidade e "Gerar arquivo" (o TXT da EFD ICMS/IPI, para a contabilidade importar e mesclar);
 *  - o FECHAMENTO do mês (fechar; reabrir só o administrador, com o motivo) e o histórico dos fechamentos;
 *  - as PENDÊNCIAS do mês (o que falta e onde preencher), os avisos, e os itens do estoque com o tipo e o NCM editáveis;
 *  - a CONFIGURAÇÃO do arquivo (perfil, leiaute do Bloco K, atividade, município, contador, inventário);
 *  - o HISTÓRICO das gerações (quem, quando, sha256).
 */
import React, { useEffect, useState } from 'react'
import { Alert, Button, Card, Col, Input, Modal, Row, Select, Space, Table, Tabs, Tag, Typography } from 'antd'
import { CLASSIFICACAO_DO_IPI, LEIAUTES_DO_BLOCO_K, MOTIVOS_DO_INVENTARIO, TIPOS_DE_ITEM } from '@/utils/sped/leiaute'
import type { Falta } from '@/utils/sped/gerador'

export type ConfiguracaoNaTela = {
    perfil: string | null; leiauteBlocoK: string | null; indAtiv: string | null; clasEstabInd: string | null; codMun: string | null; fantasia: string | null
    inscricaoMunicipal: string | null; inscricaoEstadual: string | null; inventarioMes: number | null; inventarioMotivo: string | null; contaContabilEstoque: string | null
    contador: { nome: string | null; cpf: string | null; crc: string | null; cnpj: string | null; cep: string | null; endereco: string | null; numero: string | null
        complemento: string | null; bairro: string | null; fone: string | null; email: string | null; codMun: string | null }
}
export type FechamentoNaTela = { id: string; competencia: string; fechadoEm: string; fechadoPor: string | null; reabertoEm: string | null; reabertoPor: string | null; motivo: string | null; itens: number }
export type GeracaoNaTela = { id: string; competencia: string; geradoEm: string; geradoPor: string | null; sha256: string; linhas: number; codVer: string }
export type ItemNaTela = { id: string; descricao: string; unidade: string; tipo: string | null; ncm: string | null }
export type EstadoDoSped = {
    competencia: string
    configuracao: ConfiguracaoNaTela
    fechamentos: FechamentoNaTela[]
    historico: GeracaoNaTela[]
    pendencias: { faltas: Falta[]; avisos: string[]; itens: ItemNaTela[] }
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
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Arquivo para a contabilidade importar e mesclar"
                description={<>O sistema <b>não emite NF-e de saída</b>: as saídas, a apuração do ICMS e do IPI (Bloco E) e o Bloco 1 ficam com a contabilidade,
                    e o arquivo não é para transmitir sozinho (o PVA exige o E100/E110). Este arquivo traz a identificação da empresa (Bloco 0), o estoque e a
                    produção (Bloco K), o inventário (Bloco H) e as NF-e de entrada importadas com o XML guardado (Bloco C, com os fornecedores no 0150).</>} />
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
            <Button type="primary" disabled={!podeEditar || ocupado} onClick={() => onSalvar(Object.fromEntries(Object.entries(f).map(([k, x]) => [k, typeof x === 'string' ? x.trim() || null : x ?? null])))}>Salvar a configuração</Button>
        </div>
    )
}
