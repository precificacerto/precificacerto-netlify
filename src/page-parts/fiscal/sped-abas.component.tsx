/**
 * AS ABAS DOS BLOCOS de Fiscal › SPED (dono do produto, 31/12/2026): "lá dentro do menu fiscal nós vamos ter o SPED, e ele vai ter abas que vão
 * apresentar" o resultado de cada bloco do mês, de forma legível para a contabilidade — Bloco 0 (cadastros), C (notas), E (apuração),
 * H (inventário), K (produção e estoque) e 1 (declarações).
 *
 * UMA FONTE SÓ: cada número daqui é um campo do ARQUIVO que o gerador escreveu para o mês (`/api/sped/estado` → `pendencias.arquivo`, as mesmas
 * linhas do "Gerar arquivo"), lido por `lerArquivo` (`src/utils/sped/leitura-do-arquivo.ts`). Nada é recalculado aqui. Sem arquivo (o mês tem
 * pendência), a aba mostra a pendência dela e "—", nunca um zero inventado (`docs/regras/ausente-vs-falso.md`).
 */
import React, { useState } from 'react'
import { Alert, Button, Card, Col, Descriptions, Radio, Row, Table, Tag, Typography } from 'antd'
import type { Falta } from '@/utils/sped/gerador'
import { dataDoInventario } from '@/utils/sped/gerador'
import { LEIAUTES_DO_BLOCO_K, MOTIVOS_DO_INVENTARIO, PERGUNTAS_DO_1010, TIPOS_DE_ITEM, CLASSIFICACAO_DO_IPI } from '@/utils/sped/leiaute'
import {
    blocoDaFalta, dataDoCampo, documentosDa, itemDe, origemDe, participanteDe, totaisDoC190, valorDoCampo,
    type ArquivoLido, type DocumentoDoC, type Operacao, type OrigemDoNumero, type Registro, type TotalDoC190,
} from '@/utils/sped/leitura-do-arquivo'

const CINZA = '#94a3b8'
export const TRACO = '—'

/** R$ do campo do arquivo; vazio é "—". */
export const reaisDoCampo = (v: string | undefined) => { const n = valorDoCampo(v); return n === null ? TRACO : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) }
export const reais = (n: number | null) => (n === null ? TRACO : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
/** Quantidade do campo do arquivo (até 6 casas, como no leiaute); vazio é "—". */
export const quantidadeDoCampo = (v: string | undefined) => { const n = valorDoCampo(v); return n === null ? TRACO : n.toLocaleString('pt-BR', { maximumFractionDigits: 6 }) }
const textoDoCampo = (v: string | undefined) => (v ? v : TRACO)
const mesExtenso = (c: string) => c.split('-').reverse().join('/')
const NOMES_DOS_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** As faltas que cabem a um bloco (pelo registro). */
export const faltasDoBloco = (faltas: Falta[], bloco: '0' | 'C' | 'E' | 'H' | 'K' | '1') => faltas.filter((f) => blocoDaFalta(f.registro) === bloco)

/** A pendência do bloco: o que falta e onde preencher. Sem falta no bloco mas sem arquivo: o aviso de que o mês tem pendência em outra aba. */
export function PendenciasDoBloco({ faltas, semArquivo }: { faltas: Falta[]; semArquivo: boolean }) {
    if (faltas.length) {
        return (
            <Alert type="warning" showIcon style={{ marginBottom: 12 }} data-pendencias-do-bloco=""
                message={`${faltas.length} pendência(s) neste bloco: o arquivo não sai até resolver`}
                description={
                    <Table size="small" rowKey={(f) => `${f.registro}.${f.campo}.${f.oQue}`} pagination={false} dataSource={faltas} scroll={{ x: 600 }} columns={[
                        { title: 'Registro', dataIndex: 'registro', width: 80 },
                        { title: 'Campo', dataIndex: 'campo', width: 130 },
                        { title: 'O que falta', dataIndex: 'oQue' },
                        { title: 'Onde preencher', dataIndex: 'onde', width: 220 },
                    ]} />
                } />
        )
    }
    if (semArquivo) return <Alert type="info" showIcon style={{ marginBottom: 12 }} data-sem-arquivo="" message="Os números deste bloco aparecem quando o arquivo do mês puder ser gerado: as pendências estão nas outras abas (veja o Resumo do mês)." />
    return null
}

const descricoes = (titulo: string, itens: Array<[string, React.ReactNode]>, extra?: React.ReactNode) => (
    <Card size="small" title={titulo} style={{ marginBottom: 12 }} extra={extra}>
        <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 3 }} items={itens.map(([label, children], i) => ({ key: String(i), label, children }))} />
    </Card>
)

// ── Bloco 0 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function AbaBloco0({ arquivo, faltas, itensDoEstoque }: { arquivo: ArquivoLido | null; faltas: Falta[]; itensDoEstoque: React.ReactNode }) {
    const a = arquivo
    const f0 = a?.r0000?.campos
    const f5 = a?.r0005?.campos
    const k = a?.r0100?.campos
    return (
        <div data-aba-bloco="0">
            <PendenciasDoBloco faltas={faltasDoBloco(faltas, '0')} semArquivo={!a} />
            {a && f0 && (
                <>
                    {descricoes('Empresa (0000, 0002 e 0005)', [
                        ['Razão social', textoDoCampo(f0.NOME)], ['CNPJ', textoDoCampo(f0.CNPJ)], ['UF', textoDoCampo(f0.UF)], ['Inscrição estadual', textoDoCampo(f0.IE)],
                        ['Município (IBGE)', textoDoCampo(f0.COD_MUN)], ['Inscrição municipal', textoDoCampo(f0.IM)], ['Perfil', textoDoCampo(f0.IND_PERFIL)],
                        ['Atividade (IND_ATIV)', f0.IND_ATIV === '0' ? '0 – Industrial ou equiparado' : f0.IND_ATIV === '1' ? '1 – Outros' : TRACO],
                        ['Classificação industrial (0002)', a.r0002 ? `${a.r0002.campos.CLAS_ESTAB_IND} – ${CLASSIFICACAO_DO_IPI[a.r0002.campos.CLAS_ESTAB_IND] ?? ''}` : TRACO],
                        ['Período', `${dataDoCampo(f0.DT_INI)} a ${dataDoCampo(f0.DT_FIN)}`], ['Leiaute', textoDoCampo(f0.COD_VER)],
                        ['Nome fantasia', textoDoCampo(f5?.FANTASIA)], ['Endereço', [f5?.END, f5?.NUM, f5?.COMPL].filter(Boolean).join(', ') || TRACO], ['Bairro', textoDoCampo(f5?.BAIRRO)],
                        ['CEP', textoDoCampo(f5?.CEP)], ['Telefone', textoDoCampo(f5?.FONE)], ['E-mail', textoDoCampo(f5?.EMAIL)],
                    ])}
                    {k ? descricoes('Contador (0100)', [
                        ['Nome', textoDoCampo(k.NOME)], ['CPF', textoDoCampo(k.CPF)], ['CRC', textoDoCampo(k.CRC)], ['CNPJ do escritório', textoDoCampo(k.CNPJ)],
                        ['E-mail', textoDoCampo(k.EMAIL)], ['Telefone', textoDoCampo(k.FONE)], ['Município (IBGE)', textoDoCampo(k.COD_MUN)],
                    ]) : <Alert type="info" showIcon style={{ marginBottom: 12 }} message="O 0100 não entra: no perfil C, o contador só vai ao arquivo quando informado." />}
                    <Card size="small" title={`Participantes (0150): ${a.participantes.length}`} style={{ marginBottom: 12 }}>
                        <Table size="small" rowKey={(r: Registro) => r.campos.COD_PART} pagination={false} dataSource={a.participantes} scroll={{ x: 640 }} locale={{ emptyText: 'Nenhum participante no mês' }} columns={[
                            { title: 'Código', render: (_: unknown, r: Registro) => r.campos.COD_PART, width: 170 },
                            { title: 'Nome', render: (_: unknown, r: Registro) => r.campos.NOME },
                            { title: 'CNPJ / CPF', render: (_: unknown, r: Registro) => r.campos.CNPJ || r.campos.CPF || TRACO, width: 150 },
                            { title: 'IE', render: (_: unknown, r: Registro) => textoDoCampo(r.campos.IE), width: 130 },
                            { title: 'Município', render: (_: unknown, r: Registro) => textoDoCampo(r.campos.COD_MUN), width: 100 },
                        ]} />
                    </Card>
                    <Row gutter={12}>
                        <Col xs={24} lg={6}>
                            <Card size="small" title="Unidades (0190)" style={{ marginBottom: 12 }}>
                                <Table size="small" rowKey={(r: Registro) => r.campos.UNID} pagination={false} dataSource={a.unidades} columns={[
                                    { title: 'Unid.', render: (_: unknown, r: Registro) => r.campos.UNID, width: 70 },
                                    { title: 'Descrição', render: (_: unknown, r: Registro) => r.campos.DESCR },
                                ]} />
                            </Card>
                        </Col>
                        <Col xs={24} lg={18}>
                            <Card size="small" title={`Itens (0200) e fatores de conversão (0220): ${a.itens.length}`} style={{ marginBottom: 12 }}>
                                <Table size="small" rowKey={(i) => i.r0200.campos.COD_ITEM} pagination={false} dataSource={a.itens} scroll={{ x: 720 }} columns={[
                                    { title: 'Item', render: (_: unknown, i) => <span><b>{i.r0200.campos.DESCR_ITEM}</b><br /><Typography.Text type="secondary" style={{ fontSize: 11 }}>{i.r0200.campos.COD_ITEM}</Typography.Text></span> },
                                    { title: 'Unid.', render: (_: unknown, i) => i.r0200.campos.UNID_INV, width: 60 },
                                    { title: 'Tipo', render: (_: unknown, i) => `${i.r0200.campos.TIPO_ITEM} – ${TIPOS_DE_ITEM[i.r0200.campos.TIPO_ITEM] ?? ''}`, width: 190 },
                                    { title: 'NCM', render: (_: unknown, i) => textoDoCampo(i.r0200.campos.COD_NCM), width: 100 },
                                    { title: 'Fatores (0220)', width: 150, render: (_: unknown, i) => i.r0220.length ? i.r0220.map((x) => `1 ${x.campos.UNID_CONV} = ${quantidadeDoCampo(x.campos.FAT_CONV)} ${i.r0200.campos.UNID_INV}`).join(' · ') : TRACO },
                                ]} />
                            </Card>
                        </Col>
                    </Row>
                </>
            )}
            {itensDoEstoque}
        </div>
    )
}

// ── Bloco C ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function AbaBlocoC({ arquivo, faltas, saidasDoMes }: { arquivo: ArquivoLido | null; faltas: Falta[]; saidasDoMes: React.ReactNode }) {
    const [op, setOp] = useState<Operacao>('todas')
    const a = arquivo
    const docs = a ? documentosDa(a, op) : []
    const totais = a ? totaisDoC190(a, op) : []
    const somaTotal = (campo: 'vlOpr' | 'vlBc' | 'vlIcms' | 'vlIpi') => {
        const vs = totais.map((t) => t[campo]).filter((x): x is number => x !== null)
        return vs.length ? vs.reduce((s, x) => s + Math.round(x * 100), 0) / 100 : null
    }
    return (
        <div data-aba-bloco="C">
            <PendenciasDoBloco faltas={faltasDoBloco(faltas, 'C')} semArquivo={!a} />
            {a && (
                <>
                    <Radio.Group value={op} onChange={(x) => setOp(x.target.value)} optionType="button" style={{ marginBottom: 12 }} className="sped-nao-imprime"
                        options={[{ value: 'todas', label: 'Entradas e saídas' }, { value: 'entradas', label: 'Entradas' }, { value: 'saidas', label: 'Saídas' }]} />
                    <Card size="small" title={`Notas do mês (C100): ${docs.length}`} style={{ marginBottom: 12 }} data-c100="">
                        {a.c001 === '1' ? <Alert type="info" showIcon message="Sem documentos no mês: o C001 vai sem dados." /> : (
                            <Table size="small" rowKey={(d: DocumentoDoC) => `${d.c100.campos.IND_OPER}.${d.c100.campos.CHV_NFE}`} pagination={false} dataSource={docs} scroll={{ x: 900 }}
                                expandable={{ expandedRowRender: (d: DocumentoDoC) => <ItensDoDocumento a={a} d={d} /> }} columns={[
                                    { title: 'Operação', width: 90, render: (_: unknown, d: DocumentoDoC) => d.c100.campos.IND_OPER === '1' ? <Tag color="blue">Saída</Tag> : <Tag color="green">Entrada</Tag> },
                                    { title: 'NF-e', width: 90, render: (_: unknown, d: DocumentoDoC) => `${d.c100.campos.NUM_DOC}-${d.c100.campos.SER}` },
                                    { title: 'Participante', render: (_: unknown, d: DocumentoDoC) => participanteDe(a, d.c100.campos.COD_PART)?.campos.NOME ?? d.c100.campos.COD_PART },
                                    { title: 'Emissão', width: 100, render: (_: unknown, d: DocumentoDoC) => dataDoCampo(d.c100.campos.DT_DOC) || TRACO },
                                    { title: 'Entrada/saída', width: 110, render: (_: unknown, d: DocumentoDoC) => dataDoCampo(d.c100.campos.DT_E_S) || TRACO },
                                    { title: 'Valor do documento', width: 140, align: 'right' as const, render: (_: unknown, d: DocumentoDoC) => reaisDoCampo(d.c100.campos.VL_DOC) },
                                    { title: 'Base ICMS', width: 120, align: 'right' as const, render: (_: unknown, d: DocumentoDoC) => reaisDoCampo(d.c100.campos.VL_BC_ICMS) },
                                    { title: 'ICMS', width: 110, align: 'right' as const, render: (_: unknown, d: DocumentoDoC) => reaisDoCampo(d.c100.campos.VL_ICMS) },
                                    { title: 'IPI', width: 100, align: 'right' as const, render: (_: unknown, d: DocumentoDoC) => reaisDoCampo(d.c100.campos.VL_IPI) },
                                ]} />
                        )}
                    </Card>
                    <Card size="small" title="Totais por operação, CST, CFOP e alíquota (C190)" style={{ marginBottom: 12 }} data-totais-c190="">
                        <Table size="small" rowKey={(t: TotalDoC190) => `${t.operacao}.${t.cst}.${t.cfop}.${t.aliquota}`} pagination={false} dataSource={totais} scroll={{ x: 760 }}
                            locale={{ emptyText: 'Nenhum C190 no mês' }}
                            summary={() => totais.length ? (
                                <Table.Summary.Row>
                                    <Table.Summary.Cell index={0} colSpan={4}><b>Total</b></Table.Summary.Cell>
                                    <Table.Summary.Cell index={4} align="right"><b data-total="VL_OPR">{reais(somaTotal('vlOpr'))}</b></Table.Summary.Cell>
                                    <Table.Summary.Cell index={5} align="right"><b data-total="VL_BC_ICMS">{reais(somaTotal('vlBc'))}</b></Table.Summary.Cell>
                                    <Table.Summary.Cell index={6} align="right"><b data-total="VL_ICMS">{reais(somaTotal('vlIcms'))}</b></Table.Summary.Cell>
                                    <Table.Summary.Cell index={7} align="right"><b data-total="VL_IPI">{reais(somaTotal('vlIpi'))}</b></Table.Summary.Cell>
                                </Table.Summary.Row>
                            ) : null}
                            columns={[
                                { title: 'Operação', dataIndex: 'operacao', width: 90 },
                                { title: 'CST', dataIndex: 'cst', width: 70 },
                                { title: 'CFOP', dataIndex: 'cfop', width: 70 },
                                { title: 'Alíq. ICMS', dataIndex: 'aliquota', width: 90, render: (v: string) => (v ? `${quantidadeDoCampo(v)}%` : TRACO) },
                                { title: 'Valor da operação', dataIndex: 'vlOpr', align: 'right' as const, render: reais },
                                { title: 'Base ICMS', dataIndex: 'vlBc', align: 'right' as const, render: reais },
                                { title: 'ICMS', dataIndex: 'vlIcms', align: 'right' as const, render: reais },
                                { title: 'IPI', dataIndex: 'vlIpi', align: 'right' as const, render: reais },
                            ]} />
                    </Card>
                </>
            )}
            <div className="sped-nao-imprime">{saidasDoMes}</div>
        </div>
    )
}

function ItensDoDocumento({ a, d }: { a: ArquivoLido; d: DocumentoDoC }) {
    return (
        <div>
            {d.c170.length > 0 && (
                <Table size="small" rowKey={(r: Registro) => r.campos.NUM_ITEM} pagination={false} dataSource={d.c170} scroll={{ x: 900 }} title={() => 'Itens da nota (C170)'} columns={[
                    { title: '#', width: 40, render: (_: unknown, r: Registro) => r.campos.NUM_ITEM },
                    { title: 'Item', render: (_: unknown, r: Registro) => itemDe(a, r.campos.COD_ITEM)?.campos.DESCR_ITEM ?? r.campos.DESCR_COMPL },
                    { title: 'Qtd.', width: 90, align: 'right' as const, render: (_: unknown, r: Registro) => `${quantidadeDoCampo(r.campos.QTD)} ${r.campos.UNID}` },
                    { title: 'Valor', width: 110, align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_ITEM) },
                    { title: 'CST', width: 60, render: (_: unknown, r: Registro) => r.campos.CST_ICMS },
                    { title: 'CFOP', width: 60, render: (_: unknown, r: Registro) => r.campos.CFOP },
                    { title: 'Base ICMS', width: 110, align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_BC_ICMS) },
                    { title: 'Alíq.', width: 60, render: (_: unknown, r: Registro) => (r.campos.ALIQ_ICMS ? `${quantidadeDoCampo(r.campos.ALIQ_ICMS)}%` : TRACO) },
                    { title: 'ICMS', width: 100, align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_ICMS) },
                    { title: 'CST IPI', width: 70, render: (_: unknown, r: Registro) => textoDoCampo(r.campos.CST_IPI) },
                    { title: 'IPI', width: 90, align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_IPI) },
                ]} />
            )}
            <Table size="small" rowKey={(r: Registro) => `${r.campos.CST_ICMS}.${r.campos.CFOP}.${r.campos.ALIQ_ICMS}`} pagination={false} dataSource={d.c190} title={() => 'Resumo da nota (C190)'} scroll={{ x: 700 }} columns={[
                { title: 'CST', width: 60, render: (_: unknown, r: Registro) => r.campos.CST_ICMS },
                { title: 'CFOP', width: 60, render: (_: unknown, r: Registro) => r.campos.CFOP },
                { title: 'Alíq.', width: 60, render: (_: unknown, r: Registro) => (r.campos.ALIQ_ICMS ? `${quantidadeDoCampo(r.campos.ALIQ_ICMS)}%` : TRACO) },
                { title: 'Valor da operação', align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_OPR) },
                { title: 'Base ICMS', align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_BC_ICMS) },
                { title: 'ICMS', align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_ICMS) },
                { title: 'IPI', align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_IPI) },
            ]} />
        </div>
    )
}

// ── Bloco E ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const CAMPOS_DO_E110: Array<[string, string]> = [
    ['VL_TOT_DEBITOS', 'Débitos por saídas (C190 das saídas)'], ['VL_AJ_DEBITOS', 'Ajustes a débito (documento)'], ['VL_TOT_AJ_DEBITOS', 'Ajustes a débito'],
    ['VL_ESTORNOS_CRED', 'Estornos de crédito'], ['VL_TOT_CREDITOS', 'Créditos por entradas (C190 das entradas)'], ['VL_AJ_CREDITOS', 'Ajustes a crédito (documento)'],
    ['VL_TOT_AJ_CREDITOS', 'Ajustes a crédito'], ['VL_ESTORNOS_DEB', 'Estornos de débito'], ['VL_SLD_CREDOR_ANT', 'Saldo credor do período anterior'],
    ['VL_SLD_APURADO', 'Saldo devedor apurado'], ['VL_TOT_DED', 'Deduções'], ['VL_ICMS_RECOLHER', 'ICMS a recolher'],
    ['VL_SLD_CREDOR_TRANSPORTAR', 'Saldo credor a transportar para o mês seguinte'], ['DEB_ESP', 'Débitos especiais'],
]
const CAMPOS_DO_E520: Array<[string, string]> = [
    ['VL_SD_ANT_IPI', 'Saldo credor do período anterior'], ['VL_DEB_IPI', 'Débitos (E510 das saídas)'], ['VL_CRED_IPI', 'Créditos (E510 das entradas)'],
    ['VL_OD_IPI', 'Outros débitos'], ['VL_OC_IPI', 'Outros créditos'], ['VL_SC_IPI', 'Saldo credor a transportar'], ['VL_SD_IPI', 'Saldo devedor a recolher'],
]
const DESTAQUES = ['VL_ICMS_RECOLHER', 'VL_SLD_CREDOR_TRANSPORTAR', 'VL_SC_IPI', 'VL_SD_IPI']

function TabelaDaApuracao({ a, r, campos, rotulo, onOrigem }: { a: ArquivoLido; r: Registro; campos: Array<[string, string]>; rotulo: string; onOrigem: (o: OrigemDoNumero) => void }) {
    return (
        <Table size="small" rowKey={(x) => x[0]} pagination={false} dataSource={campos} data-registro={r.reg} columns={[
            { title: rotulo, render: (_: unknown, [campo, texto]: [string, string]) => <span style={{ fontWeight: DESTAQUES.includes(campo) ? 600 : undefined }}>{texto} <Typography.Text type="secondary" style={{ fontSize: 11 }}>{campo}</Typography.Text></span> },
            { title: 'Valor', width: 170, align: 'right' as const, render: (_: unknown, [campo]: [string, string]) => {
                const o = origemDe(a, campo)
                const v = <span data-campo={campo} style={{ fontWeight: DESTAQUES.includes(campo) ? 600 : undefined }}>{reaisDoCampo(r.campos[campo])}</span>
                return o ? <Button type="link" size="small" style={{ padding: 0 }} onClick={() => onOrigem(o)} data-origem={campo}>{v}</Button> : v
            } },
        ]} />
    )
}

export function AbaBlocoE({ arquivo, faltas }: { arquivo: ArquivoLido | null; faltas: Falta[] }) {
    const [origem, setOrigem] = useState<OrigemDoNumero | null>(null)
    const a = arquivo
    return (
        <div data-aba-bloco="E">
            <PendenciasDoBloco faltas={faltasDoBloco(faltas, 'E')} semArquivo={!a} />
            {a && (
                <Row gutter={12}>
                    <Col xs={24} lg={12}>
                        <Card size="small" title={`ICMS (E100/E110): ${dataDoCampo(a.e100?.campos.DT_INI)} a ${dataDoCampo(a.e100?.campos.DT_FIN)}`} style={{ marginBottom: 12 }}>
                            {a.e110 ? <TabelaDaApuracao a={a} r={a.e110} campos={CAMPOS_DO_E110} rotulo="Campo do E110" onOrigem={setOrigem} /> : TRACO}
                            <p className="sped-nao-imprime" style={{ color: CINZA, fontSize: 12, marginTop: 8, marginBottom: 0 }}>Clique nos débitos ou nos créditos para ver os C190 que somam o número.</p>
                        </Card>
                        <Card size="small" title="Obrigações do ICMS a recolher (E116)" style={{ marginBottom: 12 }}>
                            <Table size="small" rowKey={(r: Registro) => String(r.numeroDaLinha)} pagination={false} dataSource={a.e116} locale={{ emptyText: 'Sem ICMS a recolher no mês: o E116 não entra' }} scroll={{ x: 480 }} columns={[
                                { title: 'Código da obrigação', render: (_: unknown, r: Registro) => r.campos.COD_OR, width: 140 },
                                { title: 'Valor', align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_OR) },
                                { title: 'Vencimento', render: (_: unknown, r: Registro) => dataDoCampo(r.campos.DT_VCTO) },
                                { title: 'Código de receita', render: (_: unknown, r: Registro) => r.campos.COD_REC },
                                { title: 'Mês de referência', render: (_: unknown, r: Registro) => r.campos.MES_REF ? `${r.campos.MES_REF.slice(0, 2)}/${r.campos.MES_REF.slice(2)}` : TRACO },
                            ]} />
                        </Card>
                    </Col>
                    <Col xs={24} lg={12}>
                        {a.e500 && a.e520 ? (
                            <>
                                <Card size="small" title={`IPI (E500/E520): apuração ${a.e500.campos.IND_APUR === '0' ? 'mensal' : 'decendial'}`} style={{ marginBottom: 12 }}>
                                    <TabelaDaApuracao a={a} r={a.e520} campos={CAMPOS_DO_E520} rotulo="Campo do E520" onOrigem={setOrigem} />
                                </Card>
                                <Card size="small" title="IPI por CFOP e CST (E510)" style={{ marginBottom: 12 }}>
                                    <Table size="small" rowKey={(r: Registro) => String(r.numeroDaLinha)} pagination={false} dataSource={a.e510} scroll={{ x: 480 }} columns={[
                                        { title: 'CFOP', render: (_: unknown, r: Registro) => r.campos.CFOP, width: 70 },
                                        { title: 'CST IPI', render: (_: unknown, r: Registro) => r.campos.CST_IPI, width: 80 },
                                        { title: 'Valor contábil', align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_CONT_IPI) },
                                        { title: 'Base IPI', align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_BC_IPI) },
                                        { title: 'IPI', align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_IPI) },
                                    ]} />
                                </Card>
                            </>
                        ) : <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Sem apuração do IPI: a empresa não é contribuinte do IPI (IND_ATIV 1), e o arquivo não traz o E500." />}
                        {origem && (
                            <Card size="small" title={origem.titulo} style={{ marginBottom: 12 }} data-origem-aberta="" extra={<Button size="small" onClick={() => setOrigem(null)}>Fechar</Button>}>
                                <Table size="small" rowKey={(x) => String(x.registro.numeroDaLinha)} pagination={false} dataSource={origem.registros} locale={{ emptyText: 'Nenhum registro soma este número' }}
                                    summary={() => (
                                        <Table.Summary.Row>
                                            <Table.Summary.Cell index={0} colSpan={3}><b>Soma</b></Table.Summary.Cell>
                                            <Table.Summary.Cell index={3} align="right"><b data-soma-da-origem="">{reais(origem.soma)}</b></Table.Summary.Cell>
                                        </Table.Summary.Row>
                                    )}
                                    columns={[
                                        { title: 'Documento', render: (_: unknown, x) => x.documento },
                                        { title: 'Registro', render: (_: unknown, x) => `${x.registro.reg} (linha ${x.registro.numeroDaLinha})`, width: 140 },
                                        { title: 'CFOP', render: (_: unknown, x) => x.registro.campos.CFOP, width: 70 },
                                        { title: origem.campo, align: 'right' as const, render: (_: unknown, x) => reaisDoCampo(x.registro.campos[origem.campo]) },
                                    ]} />
                            </Card>
                        )}
                    </Col>
                </Row>
            )}
        </div>
    )
}

// ── Bloco H ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function AbaBlocoH({ arquivo, faltas, competencia, inventarioMes }: { arquivo: ArquivoLido | null; faltas: Falta[]; competencia: string; inventarioMes: number | null }) {
    const dtInv = inventarioMes !== null && [12, 1, 2].includes(inventarioMes) ? dataDoInventario(competencia, inventarioMes) : null
    const a = arquivo
    const doBloco = faltasDoBloco(faltas, 'H')
    if (inventarioMes === null || ![12, 1, 2].includes(inventarioMes)) {
        return <div data-aba-bloco="H"><PendenciasDoBloco faltas={doBloco} semArquivo={false} />
            <Alert type="warning" showIcon data-inventario-fora-do-mes="" message="O mês de entrega do inventário de 31/12 não está configurado."
                description="Escolha em Configuração (dezembro, janeiro ou fevereiro). O inventário (Bloco H) só entra no arquivo desse mês." /></div>
    }
    if (!dtInv) {
        return <div data-aba-bloco="H"><PendenciasDoBloco faltas={doBloco} semArquivo={false} />
            <Alert type="info" showIcon data-inventario-fora-do-mes=""
                message={`O inventário (Bloco H) não entra em ${mesExtenso(competencia)}.`}
                description={`Ele entra só no arquivo de ${NOMES_DOS_MESES[inventarioMes - 1]} (o mês configurado), com o saldo de 31/12 do fechamento de dezembro. Em ${mesExtenso(competencia)} o H001 vai sem dados.`} /></div>
    }
    const h5 = a?.h005?.campos
    return (
        <div data-aba-bloco="H">
            <PendenciasDoBloco faltas={doBloco} semArquivo={!a} />
            {a && h5 && (
                <>
                    {descricoes('Inventário (H005)', [['Data do inventário', dataDoCampo(h5.DT_INV)], ['Valor total do inventário', <b key="v" data-campo="VL_INV">{reaisDoCampo(h5.VL_INV)}</b>], ['Motivo', `${h5.MOT_INV} – ${MOTIVOS_DO_INVENTARIO[h5.MOT_INV] ?? ''}`]])}
                    <Card size="small" title={`Itens do inventário (H010): ${a.h010.length}`} style={{ marginBottom: 12 }}>
                        <Table size="small" rowKey={(r: Registro) => r.campos.COD_ITEM} pagination={false} dataSource={a.h010} scroll={{ x: 720 }} locale={{ emptyText: 'Inventário com valor zero: o H010 não entra' }}
                            summary={() => a.h010.length ? (
                                <Table.Summary.Row>
                                    <Table.Summary.Cell index={0} colSpan={4}><b>Total (H005)</b></Table.Summary.Cell>
                                    <Table.Summary.Cell index={4} align="right"><b>{reaisDoCampo(h5.VL_INV)}</b></Table.Summary.Cell>
                                    <Table.Summary.Cell index={5} />
                                </Table.Summary.Row>
                            ) : null}
                            columns={[
                                { title: 'Item', render: (_: unknown, r: Registro) => itemDe(a, r.campos.COD_ITEM)?.campos.DESCR_ITEM ?? r.campos.COD_ITEM },
                                { title: 'Unid.', width: 60, render: (_: unknown, r: Registro) => r.campos.UNID },
                                { title: 'Quantidade', width: 110, align: 'right' as const, render: (_: unknown, r: Registro) => quantidadeDoCampo(r.campos.QTD) },
                                { title: 'Valor unitário', width: 130, align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_UNIT) },
                                { title: 'Valor', width: 130, align: 'right' as const, render: (_: unknown, r: Registro) => reaisDoCampo(r.campos.VL_ITEM) },
                                { title: 'Conta contábil', width: 130, render: (_: unknown, r: Registro) => textoDoCampo(r.campos.COD_CTA) },
                            ]} />
                    </Card>
                </>
            )}
        </div>
    )
}

// ── Bloco K ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function AbaBlocoK({ arquivo, faltas, avisos }: { arquivo: ArquivoLido | null; faltas: Falta[]; avisos: string[] }) {
    const a = arquivo
    const leiaute = a?.k010?.campos.IND_TP_LEIAUTE ?? null
    return (
        <div data-aba-bloco="K">
            <PendenciasDoBloco faltas={faltasDoBloco(faltas, 'K')} semArquivo={!a} />
            {a && a.k001 === '1' && (
                <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Bloco K sem dados (K001 = 1)." description={avisos.find((x) => x.startsWith('Bloco K sem dados')) ?? undefined} />
            )}
            {a && a.k001 === '0' && (
                <>
                    {descricoes('Leiaute e período (K010/K100)', [
                        ['Leiaute', leiaute ? `${leiaute} – ${LEIAUTES_DO_BLOCO_K[leiaute] ?? ''}` : TRACO],
                        ['Período', `${dataDoCampo(a.k100?.campos.DT_INI)} a ${dataDoCampo(a.k100?.campos.DT_FIN)}`],
                    ])}
                    <Card size="small" title={`Saldo do estoque no último dia, por item (K200): ${a.k200.length}`} style={{ marginBottom: 12 }}>
                        <Table size="small" rowKey={(r: Registro) => r.campos.COD_ITEM} pagination={false} dataSource={a.k200} scroll={{ x: 560 }} locale={{ emptyText: 'Nenhum saldo no fechamento do mês' }} columns={[
                            { title: 'Item', render: (_: unknown, r: Registro) => itemDe(a, r.campos.COD_ITEM)?.campos.DESCR_ITEM ?? r.campos.COD_ITEM },
                            { title: 'Data', width: 100, render: (_: unknown, r: Registro) => dataDoCampo(r.campos.DT_EST) },
                            { title: 'Quantidade', width: 120, align: 'right' as const, render: (_: unknown, r: Registro) => <span data-k200={r.campos.COD_ITEM}>{quantidadeDoCampo(r.campos.QTD)}</span> },
                            { title: 'Unid.', width: 60, render: (_: unknown, r: Registro) => itemDe(a, r.campos.COD_ITEM)?.campos.UNID_INV ?? TRACO },
                            { title: 'Posse', width: 140, render: (_: unknown, r: Registro) => (r.campos.IND_EST === '0' ? 'Próprio, em seu poder' : r.campos.IND_EST) },
                        ]} />
                    </Card>
                    {leiaute === '2' ? <Alert type="info" showIcon message="Leiaute restrito aos saldos: o arquivo traz só o K200." /> : (
                        <Card size="small" title={`Obras produzidas no mês (K230): ${a.producoes.length}${leiaute === '1' ? ', com o consumo por obra (K235)' : ''}`} style={{ marginBottom: 12 }}>
                            {leiaute === '0' && <p style={{ color: CINZA, marginTop: 0 }}>Leiaute simplificado: sem o consumo por obra (K235).</p>}
                            <Table size="small" rowKey={(p) => `${p.k230.campos.COD_DOC_OP}.${p.k230.campos.COD_ITEM}`} pagination={false} dataSource={a.producoes} scroll={{ x: 640 }}
                                locale={{ emptyText: 'Nenhuma obra finalizada no mês' }}
                                expandable={leiaute === '1' ? { defaultExpandAllRows: true, expandedRowRender: (p) => (
                                    <Table size="small" rowKey={(r: Registro) => `${r.campos.DT_SAIDA}.${r.campos.COD_ITEM}`} pagination={false} dataSource={p.k235} title={() => 'Consumo da obra (K235)'} columns={[
                                        { title: 'Insumo', render: (_: unknown, r: Registro) => itemDe(a, r.campos.COD_ITEM)?.campos.DESCR_ITEM ?? r.campos.COD_ITEM },
                                        { title: 'Data da saída', width: 110, render: (_: unknown, r: Registro) => dataDoCampo(r.campos.DT_SAIDA) },
                                        { title: 'Quantidade', width: 120, align: 'right' as const, render: (_: unknown, r: Registro) => <span data-k235={r.campos.COD_ITEM}>{quantidadeDoCampo(r.campos.QTD)}</span> },
                                        { title: 'Unid.', width: 60, render: (_: unknown, r: Registro) => itemDe(a, r.campos.COD_ITEM)?.campos.UNID_INV ?? TRACO },
                                    ]} />
                                ) } : undefined}
                                columns={[
                                    { title: 'Obra (OP)', width: 110, render: (_: unknown, p) => p.k230.campos.COD_DOC_OP },
                                    { title: 'Produto', render: (_: unknown, p) => itemDe(a, p.k230.campos.COD_ITEM)?.campos.DESCR_ITEM ?? p.k230.campos.COD_ITEM },
                                    { title: 'Início', width: 100, render: (_: unknown, p) => dataDoCampo(p.k230.campos.DT_INI_OP) },
                                    { title: 'Conclusão', width: 100, render: (_: unknown, p) => dataDoCampo(p.k230.campos.DT_FIN_OP) },
                                    { title: 'Quantidade', width: 110, align: 'right' as const, render: (_: unknown, p) => quantidadeDoCampo(p.k230.campos.QTD_ENC) },
                                ]} />
                        </Card>
                    )}
                </>
            )}
        </div>
    )
}

// ── Bloco 1 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function AbaBloco1({ arquivo, faltas }: { arquivo: ArquivoLido | null; faltas: Falta[] }) {
    const a = arquivo
    return (
        <div data-aba-bloco="1">
            <PendenciasDoBloco faltas={faltasDoBloco(faltas, '1')} semArquivo={!a} />
            {a?.r1010 && (
                <Card size="small" title="Declarações do mês (1010)" style={{ marginBottom: 12 }}>
                    <Table size="small" rowKey="campo" pagination={false} dataSource={[...PERGUNTAS_DO_1010]} scroll={{ x: 560 }} columns={[
                        { title: 'Pergunta', render: (_: unknown, q) => <span>{q.pergunta} <Typography.Text type="secondary" style={{ fontSize: 11 }}>{q.campo}</Typography.Text></span> },
                        { title: 'Resposta', width: 100, render: (_: unknown, q) => { const v = a.r1010?.campos[q.campo]; return <span data-1010={q.campo}>{v === 'S' ? 'Sim' : v === 'N' ? 'Não' : TRACO}</span> } },
                        { title: 'Registro que "Sim" obriga', width: 170, render: (_: unknown, q) => q.registro },
                    ]} />
                </Card>
            )}
        </div>
    )
}
