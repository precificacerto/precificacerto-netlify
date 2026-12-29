/**
 * FISCAL › CONFIGURAÇÃO FISCAL (dono do produto, 29/12/2026: "se está faltando alguma coisa, faça e deixe pronto, para depois só integrar a
 * API do emissor e fazer tudo certo — a partir do NCM dos produtos, o CFOP, enfim, tudo pronto"). Substitui a demonstração nas abas que agora
 * gravam de verdade:
 *  - PRONTO PARA EMITIR: a empresa, % de clientes e de produtos completos, e o que falta com o link para corrigir (as regras são as do
 *    rascunho da NF-e: `montarPainel`);
 *  - EMPRESA EMITENTE: CNPJ, IE (conferida pela UF), IM, CNAE, o CRT (do regime; no Simples híbrido, a pergunta explícita) e o endereço com o
 *    IBGE pela busca do CEP. As colunas são as de sempre (as de Configurações › Empresa e do SPED): uma fonte só;
 *  - CATEGORIAS DE PRODUTO: a classificação fiscal da categoria (a Seção do produto), que o produto herda. Começam vazias; a sugestão do NCM
 *    pelo nome é rotulada e nunca aplicada sozinha;
 *  - PRODUTOS: a classificação efetiva de cada produto, com a origem de cada campo (do produto ou da categoria), e o que ele sobrescreve;
 *  - REGRAS DE CFOP: a tabela que dá o CFOP da nota (sobrescrevível na própria nota).
 * Certificado, provedor, responsável técnico, situação na Receita e contador continuam demonstração (com a faixa): dependem da API.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Alert, Button, Card, Col, Descriptions, Drawer, Empty, Form, Input, List, Progress, Radio, Row, Select, Space, Table, Tabs, Tag, Typography, message } from 'antd'
import { CheckCircleOutlined, ExclamationCircleOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Certificado, Contador, FaixaDoFiscal, Provedor, ResponsavelTecnico, SituacaoNaReceita, ncmDaFamilia } from './demonstracao-fiscal.component'
import {
    CAMPOS_FISCAIS, CAMPOS_FISCAIS_DO_PRODUTO_NA_TELA_FISCAL, CSOSN, CST_ICMS, CST_IPI_SAIDA, CST_PIS_COFINS_SAIDA, ORIGENS, ROTULO_DO_CAMPO,
    normalizarCampoFiscal, type CampoFiscal, type ClassificacaoEfetiva, type ValoresFiscais,
} from '@/utils/fiscal/classificacao-do-produto'
import { REGRAS_DE_CFOP } from '@/utils/fiscal/cfop'
import { validarInscricaoEstadual } from '@/utils/fiscal/inscricao-estadual'
import type { FaltaFiscal } from '@/utils/fiscal/emitente-e-destinatario'
import type { PainelProntoParaEmitir } from '@/utils/fiscal/pronto-para-emitir'

const { Text, Paragraph } = Typography

import { chamarApi, json, buscarEmpresaPeloCnpj, buscarEnderecoPeloCep } from './consulta-publica-na-tela'
const porcento = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`)
const ncmFormatado = (v: unknown) => { const d = String(v ?? '').replace(/\D/g, ''); return d.length === 8 ? `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}` : String(v ?? '') }

// ── Pronto para emitir ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

type Painel = PainelProntoParaEmitir & { categoriaAusente: boolean }

export function ProntoParaEmitir({ irPara }: { irPara: (aba: string) => void }) {
    const [painel, setPainel] = useState<Painel | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const carregar = useCallback(async () => {
        const r = await chamarApi<Painel>('/api/fiscal/cadastro/painel')
        setPainel(r.dado); setErro(r.erro)
    }, [])
    useEffect(() => { void carregar() }, [carregar])
    if (erro) return <Alert type="error" showIcon message={erro} />
    if (!painel) return <Text type="secondary">Carregando…</Text>
    const quadro = (titulo: string, q: Painel['clientes'] | Painel['produtos']) => (
        <Space direction="vertical" size={2}>
            <Text strong>{titulo}</Text>
            <Progress type="circle" size={88} percent={q.percentual ?? 0} format={() => porcento(q.percentual)} status={q.percentual === 100 ? 'success' : 'normal'} />
            <Text type="secondary">{q.completos} de {q.total} completos</Text>
        </Space>
    )
    return (
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <Alert type={painel.pronto ? 'success' : 'warning'} showIcon icon={painel.pronto ? <CheckCircleOutlined /> : <ExclamationCircleOutlined />}
                message={painel.pronto ? 'Pronto para emitir: a empresa está completa e há cliente e produto completos.' : 'Ainda falta cadastro para emitir a primeira nota.'}
                description="A conta é a mesma do rascunho da NF-e: o que está pendente aqui vira pendência na nota. A emissão de verdade espera a API do emissor."
                action={<Button icon={<ReloadOutlined />} onClick={() => void carregar()}>Atualizar</Button>} />
            {painel.categoriaAusente && <Alert type="info" showIcon message="A herança da categoria entra quando a migração 20261231000400 for aplicada (pelo pipeline, depois do merge)." />}
            <Row gutter={[12, 12]}>
                <Col xs={24} md={8}>
                    <Card size="small" title="Empresa emitente" extra={<Button size="small" type="link" onClick={() => irPara('empresa')}>Corrigir</Button>}>
                        {painel.empresa.completa ? <Tag color="green">completa</Tag> : (
                            <List size="small" dataSource={painel.empresa.faltas} renderItem={(f: FaltaFiscal) => <List.Item style={{ padding: '2px 0' }}><Text><b>{f.campo}</b>: {f.oQue}</Text></List.Item>} />
                        )}
                    </Card>
                </Col>
                <Col xs={24} md={8}><Card size="small" title="Clientes">{quadro('Com dados fiscais completos', painel.clientes)}</Card></Col>
                <Col xs={24} md={8}><Card size="small" title="Produtos" extra={<Button size="small" type="link" onClick={() => irPara('produtos')}>Corrigir</Button>}>{quadro('Com classificação completa', painel.produtos)}</Card></Col>
            </Row>
            <Row gutter={[12, 12]}>
                <Col xs={24} lg={12}>
                    <Card size="small" title={`Clientes com falta (${painel.clientes.total - painel.clientes.completos})`}>
                        {painel.clientes.pendentes.length === 0 ? <Empty description="Nenhum" image={Empty.PRESENTED_IMAGE_SIMPLE} /> : (
                            <List size="small" dataSource={painel.clientes.pendentes} renderItem={(c) => (
                                <List.Item extra={<Link href={`/clientes/${c.id}?aba=dados&editar=1`}>corrigir</Link>}>
                                    <List.Item.Meta title={c.nome ?? '(sem nome)'} description={c.faltas.join(' · ')} />
                                </List.Item>)} />
                        )}
                    </Card>
                </Col>
                <Col xs={24} lg={12}>
                    <Card size="small" title={`Produtos com falta (${painel.produtos.total - painel.produtos.completos})`}>
                        {painel.produtos.pendentes.length === 0 ? <Empty description="Nenhum" image={Empty.PRESENTED_IMAGE_SIMPLE} /> : (
                            <List size="small" dataSource={painel.produtos.pendentes} renderItem={(p) => (
                                <List.Item extra={<Space><Button size="small" type="link" onClick={() => irPara('produtos')}>classificar</Button><Link href={`/produtos/${p.id}`}>ficha</Link></Space>}>
                                    <List.Item.Meta title={`${p.codigo ? `${p.codigo} · ` : ''}${p.nome}`} description={<>{p.categoria ? <Tag>{p.categoria}</Tag> : <Tag color="default">sem categoria</Tag>}{p.faltas.join(' · ')}</>} />
                                </List.Item>)} />
                        )}
                    </Card>
                </Col>
            </Row>
        </Space>
    )
}

// ── Empresa emitente ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

type Emitente = {
    razaoSocial: string | null; cnpj: string | null; ie: string | null; regime: string | null; logradouro: string | null; numero: string | null; complemento: string | null
    bairro: string | null; municipio: string | null; codigoMunicipio: string | null; uf: string | null; cep: string | null; fone: string | null; email: string | null
    fantasia: string | null; inscricaoMunicipal: string | null; cnae: string | null; crtDoSimplesHibrido: number | null
}
type RespostaDaEmpresa = { emitente: Emitente; crt: number | null; faltas: FaltaFiscal[] }
const ROTULO_DO_CRT: Record<number, string> = { 1: '1 – Simples Nacional', 2: '2 – Simples Nacional, excesso de sublimite', 3: '3 – Regime Normal', 4: '4 – MEI' }
const CAMPOS_DA_EMPRESA = ['razaoSocial', 'fantasia', 'cnpj', 'ie', 'inscricaoMunicipal', 'cnae', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'municipio', 'uf', 'codigoMunicipio', 'fone', 'email'] as const

export function EmpresaEmitente({ podeGravar }: { podeGravar: boolean }) {
    const [form] = Form.useForm()
    const [dados, setDados] = useState<RespostaDaEmpresa | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [ocupado, setOcupado] = useState(false)
    const [aviso, setAviso] = useState<string | null>(null)
    const [msg, ctx] = message.useMessage()
    const aplicar = useCallback((d: RespostaDaEmpresa) => { setDados(d); form.setFieldsValue({ ...d.emitente }) }, [form])
    useEffect(() => { void chamarApi<RespostaDaEmpresa>('/api/fiscal/cadastro/empresa').then((r) => { if (r.dado) aplicar(r.dado); setErro(r.erro) }) }, [aplicar])

    const buscarCep = async () => {
        const cep = String(form.getFieldValue('cep') ?? '')
        setOcupado(true); const r = await buscarEnderecoPeloCep(cep); setOcupado(false)
        if (!r.endereco) { setAviso(r.erro); return }
        setAviso(null)
        const e = r.endereco
        form.setFieldsValue({ cep: e.cep, logradouro: e.logradouro ?? form.getFieldValue('logradouro'), bairro: e.bairro ?? form.getFieldValue('bairro'), municipio: e.municipio, uf: e.uf, codigoMunicipio: e.codigoMunicipio })
    }
    const buscarCnpj = async () => {
        setOcupado(true); const r = await buscarEmpresaPeloCnpj(String(form.getFieldValue('cnpj') ?? '')); setOcupado(false)
        if (!r.empresa) { setAviso(r.erro); return }
        setAviso(r.aviso)
        const e = r.empresa
        form.setFieldsValue({ razaoSocial: e.razaoSocial, fantasia: e.fantasia, cep: e.cep, logradouro: e.logradouro, numero: e.numero, complemento: e.complemento, bairro: e.bairro, municipio: e.municipio, uf: e.uf, codigoMunicipio: e.codigoMunicipio, cnae: e.cnae })
    }
    const salvar = async () => {
        const v = form.getFieldsValue()
        const corpo: Record<string, unknown> = {}
        for (const k of CAMPOS_DA_EMPRESA) corpo[k] = v[k] ?? null
        if (dados?.emitente.regime === 'SIMPLES_HIBRIDO') corpo.crtDoSimplesHibrido = v.crtDoSimplesHibrido ?? null
        setOcupado(true); const r = await chamarApi<RespostaDaEmpresa>('/api/fiscal/cadastro/empresa', json('PUT', corpo)); setOcupado(false)
        if (r.dado) { aplicar(r.dado); void msg.success('Empresa emitente salva.') } else void msg.error(r.erro ?? 'Falha ao salvar')
    }
    if (erro && !dados) return <Alert type="error" showIcon message={erro} />
    if (!dados) return <Text type="secondary">Carregando…</Text>
    return (
        <>
            {ctx}
            {dados.faltas.length ? <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={`Faltam ${dados.faltas.length} para emitir`} description={<ul style={{ margin: 0, paddingLeft: 18 }}>{dados.faltas.map((f, i) => <li key={i}><b>{f.campo}</b>: {f.oQue}</li>)}</ul>} />
                : <Alert type="success" showIcon style={{ marginBottom: 12 }} message="Empresa emitente completa para a NF-e e para o SPED (0000/0005)." />}
            {aviso && <Alert type="info" showIcon closable style={{ marginBottom: 12 }} message={aviso} onClose={() => setAviso(null)} />}
            <Form form={form} layout="vertical" disabled={!podeGravar}>
                <Row gutter={12}>
                    <Col xs={24} md={10}><Form.Item name="razaoSocial" label="Razão social"><Input maxLength={100} /></Form.Item></Col>
                    <Col xs={24} md={7}><Form.Item name="fantasia" label="Nome fantasia"><Input maxLength={60} /></Form.Item></Col>
                    <Col xs={24} md={7}><Form.Item label="CNPJ"><Space.Compact style={{ width: '100%' }}><Form.Item name="cnpj" noStyle><Input maxLength={18} /></Form.Item><Button icon={<SearchOutlined />} loading={ocupado} onClick={() => void buscarCnpj()}>Buscar</Button></Space.Compact></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item name="ie" label="Inscrição estadual" dependencies={['uf']} rules={[({ getFieldValue }) => ({ validator: (_r, v) => { if (!v) return Promise.resolve(); const x = validarInscricaoEstadual(v, getFieldValue('uf')); return 'motivo' in x ? Promise.reject(x.motivo) : Promise.resolve() } })]}><Input maxLength={20} /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item name="inscricaoMunicipal" label="Inscrição municipal (opcional)"><Input maxLength={15} /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item name="cnae" label="CNAE principal"><Input maxLength={10} placeholder="0000-0/00" /></Form.Item></Col>
                    <Col xs={24} md={6}>
                        <Form.Item label="CRT (código de regime tributário)">
                            {dados.emitente.regime === 'SIMPLES_HIBRIDO' ? (
                                <Form.Item name="crtDoSimplesHibrido" noStyle>
                                    <Radio.Group options={[{ value: 1, label: ROTULO_DO_CRT[1] }, { value: 2, label: ROTULO_DO_CRT[2] }]} />
                                </Form.Item>
                            ) : <Text>{dados.crt ? ROTULO_DO_CRT[dados.crt] : '—'} <Text type="secondary">(do regime {dados.emitente.regime ?? 'não informado'}, em Configurações › Fiscal / Tributário)</Text></Text>}
                        </Form.Item>
                    </Col>
                    <Col xs={24} md={6}><Form.Item label="CEP"><Space.Compact style={{ width: '100%' }}><Form.Item name="cep" noStyle><Input maxLength={9} /></Form.Item><Button icon={<SearchOutlined />} loading={ocupado} onClick={() => void buscarCep()}>Buscar</Button></Space.Compact></Form.Item></Col>
                    <Col xs={24} md={10}><Form.Item name="logradouro" label="Logradouro"><Input maxLength={60} /></Form.Item></Col>
                    <Col xs={12} md={4}><Form.Item name="numero" label="Número"><Input maxLength={60} /></Form.Item></Col>
                    <Col xs={12} md={4}><Form.Item name="complemento" label="Complemento"><Input maxLength={60} /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item name="bairro" label="Bairro"><Input maxLength={60} /></Form.Item></Col>
                    <Col xs={24} md={8}><Form.Item name="municipio" label="Município"><Input maxLength={60} /></Form.Item></Col>
                    <Col xs={8} md={3}><Form.Item name="uf" label="UF"><Input maxLength={2} /></Form.Item></Col>
                    <Col xs={16} md={7}><Form.Item name="codigoMunicipio" label="Código IBGE do município"><Input maxLength={7} placeholder="preenchido pela busca do CEP" /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item name="fone" label="Telefone"><Input maxLength={20} /></Form.Item></Col>
                    <Col xs={24} md={8}><Form.Item name="email" label="E-mail"><Input maxLength={60} /></Form.Item></Col>
                </Row>
            </Form>
            <Space>
                {podeGravar ? <Button type="primary" loading={ocupado} onClick={() => void salvar()}>Salvar</Button> : <Text type="secondary">Só o administrador da conta grava a empresa emitente.</Text>}
                <Text type="secondary">As mesmas colunas de Configurações › Empresa e da configuração do SPED: a nota e o SPED leem daqui.</Text>
            </Space>
        </>
    )
}

// ── Categorias e produtos ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const OPCOES_ICMS = [
    { label: 'CST (regime normal)', options: CST_ICMS.map((c) => ({ value: c, label: c })) },
    { label: 'CSOSN (Simples Nacional)', options: CSOSN.map((c) => ({ value: c, label: c })) },
]

/** Os campos da classificação, editáveis; `herdado` mostra o que vale se o campo ficar vazio (o da categoria). */
export function CamposFiscais({ valores, aoMudar, campos, herdado, desabilitado }: { valores: ValoresFiscais; aoMudar: (v: ValoresFiscais) => void; campos: readonly CampoFiscal[]; herdado?: ValoresFiscais | null; desabilitado?: boolean }) {
    const muda = (c: CampoFiscal, v: unknown) => aoMudar({ ...valores, [c]: v === undefined || v === '' ? null : (v as string | number) })
    const dica = (c: CampoFiscal) => (herdado && herdado[c] != null && herdado[c] !== '' ? `herdado da categoria: ${c === 'ncm_code' ? ncmFormatado(herdado[c]) : String(herdado[c])}` : 'vazio')
    const erroDe = (c: CampoFiscal) => { const n = normalizarCampoFiscal(c, valores[c]); return 'erro' in n ? n.erro : null }
    const item = (c: CampoFiscal, el: React.ReactNode) => campos.includes(c) ? (
        <Col xs={24} md={12} key={c}><Form.Item label={ROTULO_DO_CAMPO[c]} validateStatus={erroDe(c) ? 'error' : undefined} help={erroDe(c) ?? undefined} style={{ marginBottom: 8 }}>{el}</Form.Item></Col>
    ) : null
    const valor = (c: CampoFiscal) => (valores[c] === null || valores[c] === undefined ? undefined : String(valores[c]))
    return (
        <Row gutter={12}>
            {item('ncm_code', <Input disabled={desabilitado} maxLength={10} placeholder={dica('ncm_code')} value={valor('ncm_code') ?? ''} onChange={(e) => muda('ncm_code', e.target.value)} />)}
            {item('cest', <Input disabled={desabilitado} maxLength={9} placeholder={dica('cest')} value={valor('cest') ?? ''} onChange={(e) => muda('cest', e.target.value)} />)}
            {item('origem_mercadoria', <Select disabled={desabilitado} allowClear placeholder={dica('origem_mercadoria')} value={valores.origem_mercadoria ?? undefined} onChange={(v) => muda('origem_mercadoria', v)} options={ORIGENS.map((o) => ({ value: o.valor, label: o.rotulo }))} />)}
            {item('unidade_fiscal', <Input disabled={desabilitado} maxLength={6} placeholder={dica('unidade_fiscal')} value={valor('unidade_fiscal') ?? ''} onChange={(e) => muda('unidade_fiscal', e.target.value.toUpperCase())} />)}
            {item('cst_icms', <Select disabled={desabilitado} allowClear placeholder={dica('cst_icms')} value={valor('cst_icms')} onChange={(v) => muda('cst_icms', v)} options={OPCOES_ICMS} />)}
            {item('cst_pis_cofins', <Select disabled={desabilitado} allowClear placeholder={dica('cst_pis_cofins')} value={valor('cst_pis_cofins')} onChange={(v) => muda('cst_pis_cofins', v)} options={CST_PIS_COFINS_SAIDA.map((c) => ({ value: c, label: c }))} />)}
            {item('cst_ipi', <Select disabled={desabilitado} allowClear placeholder={dica('cst_ipi')} value={valor('cst_ipi')} onChange={(v) => muda('cst_ipi', v)} options={CST_IPI_SAIDA.map((c) => ({ value: c, label: c }))} />)}
            {item('ipi_enquadramento', <Input disabled={desabilitado} maxLength={3} placeholder={dica('ipi_enquadramento')} value={valor('ipi_enquadramento') ?? ''} onChange={(e) => muda('ipi_enquadramento', e.target.value)} />)}
            {item('cst_ibs_cbs_code', <Input disabled={desabilitado} maxLength={3} placeholder={dica('cst_ibs_cbs_code')} value={valor('cst_ibs_cbs_code') ?? ''} onChange={(e) => muda('cst_ibs_cbs_code', e.target.value)} />)}
            {item('cclass_trib', <Input disabled={desabilitado} maxLength={6} placeholder={dica('cclass_trib')} value={valor('cclass_trib') ?? ''} onChange={(e) => muda('cclass_trib', e.target.value)} />)}
        </Row>
    )
}

type Categoria = { id: string; nome: string; valores: ValoresFiscais; produtos: number }

export function CategoriasFiscais({ podeEditar }: { podeEditar: boolean }) {
    const [lista, setLista] = useState<Categoria[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [aberta, setAberta] = useState<Categoria | null>(null)
    const [valores, setValores] = useState<ValoresFiscais>({})
    const [ocupado, setOcupado] = useState(false)
    const [msg, ctx] = message.useMessage()
    const carregar = useCallback(async () => { const r = await chamarApi<{ categorias: Categoria[] }>('/api/fiscal/cadastro/categorias'); setLista(r.dado?.categorias ?? null); setErro(r.erro) }, [])
    useEffect(() => { void carregar() }, [carregar])
    const salvar = async () => {
        if (!aberta) return
        setOcupado(true)
        const r = await chamarApi<{ categoria: Categoria }>('/api/fiscal/cadastro/categorias', json('PUT', { id: aberta.id, valores }))
        setOcupado(false)
        if (r.dado) { void msg.success('Categoria salva: os produtos dela herdam o que não sobrescrevem.'); setAberta(null); void carregar() } else void msg.error(r.erro ?? 'Falha ao salvar')
    }
    const sugestao = aberta ? ncmDaFamilia(aberta.nome) : null
    if (erro) return <Alert type="error" showIcon message={erro} />
    if (!lista) return <Text type="secondary">Carregando…</Text>
    return (
        <>
            {ctx}
            <Paragraph type="secondary">A categoria é a <b>Seção</b> do produto (janela, porta, portão…). Ela guarda a classificação comum; o produto herda o que não tem e sobrescreve o que tem. As categorias começam vazias: preencha com o contador. Categoria nova se cria na ficha do produto (campo Seção).</Paragraph>
            {lista.length === 0 ? <Empty description="Nenhuma categoria ainda. Crie pela ficha do produto (Seção)." /> : (
                <Table size="small" rowKey="id" pagination={false} dataSource={lista} scroll={{ x: 900 }} columns={[
                    { title: 'Categoria', dataIndex: 'nome' }, { title: 'Produtos', dataIndex: 'produtos', width: 90 },
                    { title: 'NCM', render: (_, c) => c.valores.ncm_code ? ncmFormatado(c.valores.ncm_code) : <Tag>vazio</Tag> },
                    { title: 'ICMS', render: (_, c) => c.valores.cst_icms ?? '—' }, { title: 'PIS/COFINS', render: (_, c) => c.valores.cst_pis_cofins ?? '—' },
                    { title: 'IPI', render: (_, c) => c.valores.cst_ipi ? `${c.valores.cst_ipi} · ${c.valores.ipi_enquadramento ?? '—'}` : '—' },
                    { title: 'IBS/CBS', render: (_, c) => c.valores.cst_ibs_cbs_code ? `${c.valores.cst_ibs_cbs_code} · ${c.valores.cclass_trib}` : '—' },
                    { title: '', width: 100, render: (_, c) => <Button size="small" onClick={() => { setAberta(c); setValores({ ...c.valores }) }}>{podeEditar ? 'Classificar' : 'Ver'}</Button> },
                ]} />
            )}
            <Drawer open={!!aberta} onClose={() => setAberta(null)} width="min(720px, 100vw)" title={aberta ? `Categoria ${aberta.nome} — classificação fiscal` : ''}
                extra={podeEditar ? <Button type="primary" loading={ocupado} onClick={() => void salvar()}>Salvar</Button> : null}>
                {sugestao && !valores.ncm_code && (
                    <Alert type="info" showIcon style={{ marginBottom: 12 }} message={`Sugestão (não aplicada): NCM ${ncmFormatado(sugestao)}`}
                        description="Pelo nome da categoria, a partir das notas reais lidas na demonstração fiscal (02/12/2026). Confira com o contador antes de usar."
                        action={podeEditar ? <Button size="small" onClick={() => setValores((v) => ({ ...v, ncm_code: sugestao }))}>Usar a sugestão</Button> : null} />
                )}
                <Form layout="vertical"><CamposFiscais valores={valores} aoMudar={setValores} campos={CAMPOS_FISCAIS} desabilitado={!podeEditar} /></Form>
                <Text type="secondary">O CST do IBS/CBS e o cClassTrib andam juntos (os dois, ou nenhum).</Text>
            </Drawer>
        </>
    )
}

type ProdutoFiscalNaTela = { id: string; nome: string; codigo: string | null; tipo: string | null; categoria: { id: string; nome: string } | null; proprio: ValoresFiscais; daCategoria: ValoresFiscais | null; efetiva: ClassificacaoEfetiva }

const origemTag = (o: 'PRODUTO' | 'CATEGORIA' | null) => (o === 'PRODUTO' ? <Tag color="blue">do produto</Tag> : o === 'CATEGORIA' ? <Tag color="purple">da categoria</Tag> : <Tag color="red">falta</Tag>)

export function ProdutosFiscais({ podeEditar }: { podeEditar: boolean }) {
    const [lista, setLista] = useState<ProdutoFiscalNaTela[] | null>(null)
    const [ausente, setAusente] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const [aberto, setAberto] = useState<ProdutoFiscalNaTela | null>(null)
    const [valores, setValores] = useState<ValoresFiscais>({})
    const [filtro, setFiltro] = useState('')
    const [ocupado, setOcupado] = useState(false)
    const [msg, ctx] = message.useMessage()
    const carregar = useCallback(async () => {
        const r = await chamarApi<{ produtos: ProdutoFiscalNaTela[]; categoriaAusente: boolean }>('/api/fiscal/cadastro/produtos')
        setLista(r.dado?.produtos ?? null); setAusente(!!r.dado?.categoriaAusente); setErro(r.erro)
    }, [])
    useEffect(() => { void carregar() }, [carregar])
    const visiveis = useMemo(() => (lista ?? []).filter((p) => !filtro || `${p.codigo ?? ''} ${p.nome} ${p.categoria?.nome ?? ''}`.toLowerCase().includes(filtro.toLowerCase())), [lista, filtro])
    const salvar = async () => {
        if (!aberto) return
        const corpo: ValoresFiscais = {}
        for (const c of CAMPOS_FISCAIS_DO_PRODUTO_NA_TELA_FISCAL) corpo[c] = valores[c] ?? null
        setOcupado(true)
        const r = await chamarApi<{ produtos: ProdutoFiscalNaTela[] }>('/api/fiscal/cadastro/produtos', json('PUT', { id: aberto.id, valores: corpo }))
        setOcupado(false)
        if (r.dado) { setLista(r.dado.produtos); setAberto(null); void msg.success('Produto salvo.') } else void msg.error(r.erro ?? 'Falha ao salvar')
    }
    if (erro) return <Alert type="error" showIcon message={erro} />
    if (!lista) return <Text type="secondary">Carregando…</Text>
    const ef = (p: ProdutoFiscalNaTela, c: CampoFiscal) => (
        <Space size={4} wrap>{p.efetiva[c].valor !== null ? <Text>{c === 'ncm_code' ? ncmFormatado(p.efetiva[c].valor) : String(p.efetiva[c].valor)}</Text> : null}{origemTag(p.efetiva[c].origem)}</Space>
    )
    return (
        <>
            {ctx}
            {ausente && <Alert type="info" showIcon style={{ marginBottom: 8 }} message="A herança da categoria entra quando a migração 20261231000400 for aplicada (pelo pipeline, depois do merge)." />}
            <Space style={{ marginBottom: 8 }}><Input.Search allowClear placeholder="Filtrar por código, nome ou categoria" onChange={(e) => setFiltro(e.target.value)} style={{ width: 320 }} /><Text type="secondary">{visiveis.length} produto(s)</Text></Space>
            <Table size="small" rowKey="id" dataSource={visiveis} pagination={{ pageSize: 20 }} scroll={{ x: 1000 }} columns={[
                { title: 'Produto', render: (_, p) => <><Text strong>{p.codigo ? `${p.codigo} · ` : ''}</Text>{p.nome}</> },
                { title: 'Categoria', render: (_, p) => p.categoria?.nome ?? <Tag>sem categoria</Tag> },
                { title: 'Tipo', render: (_, p) => (p.tipo === 'PRODUZIDO' ? 'produção própria' : p.tipo === 'REVENDA' ? 'revenda' : <Tag color="red">falta</Tag>) },
                { title: 'NCM', render: (_, p) => ef(p, 'ncm_code') }, { title: 'Origem', render: (_, p) => ef(p, 'origem_mercadoria') },
                { title: 'ICMS', render: (_, p) => ef(p, 'cst_icms') }, { title: 'PIS/COFINS', render: (_, p) => ef(p, 'cst_pis_cofins') },
                { title: '', width: 100, render: (_, p) => <Button size="small" onClick={() => { setAberto(p); setValores({ ...p.proprio }) }}>{podeEditar ? 'Classificar' : 'Ver'}</Button> },
            ]} />
            <Drawer open={!!aberto} onClose={() => setAberto(null)} width="min(720px, 100vw)" title={aberto ? `${aberto.nome} — classificação fiscal` : ''}
                extra={podeEditar ? <Button type="primary" loading={ocupado} onClick={() => void salvar()}>Salvar</Button> : null}>
                {aberto && (
                    <>
                        <Descriptions size="small" column={1} style={{ marginBottom: 12 }} items={[
                            { key: 'c', label: 'Categoria', children: aberto.categoria?.nome ?? 'sem categoria (escolha a Seção na ficha do produto)' },
                            { key: 'i', label: 'IBS/CBS (da ficha do produto)', children: <>{ef(aberto, 'cst_ibs_cbs_code')} {ef(aberto, 'cclass_trib')} <Text type="secondary">— o par do produto se edita na ficha (bloco Classificação fiscal), que deriva dele a redução do preço.</Text></> },
                        ]} />
                        <Text type="secondary">Campo vazio = herda da categoria (o valor herdado aparece no campo, em cinza).</Text>
                        <Form layout="vertical" style={{ marginTop: 8 }}><CamposFiscais valores={valores} aoMudar={setValores} campos={CAMPOS_FISCAIS_DO_PRODUTO_NA_TELA_FISCAL} herdado={aberto.daCategoria} desabilitado={!podeEditar} /></Form>
                    </>
                )}
            </Drawer>
        </>
    )
}

export function RegrasDeCfop() {
    return (
        <>
            <Paragraph type="secondary">O CFOP de cada item da nota sai desta tabela: natureza × destino (mesma UF ou outra) × tipo do produto × destinatário. Na tela da nota, o CFOP pode ser escolhido item a item, e a nota mostra qual regra o daria. O destinatário isento de inscrição em outra UF não tem regra: a nota pede a escolha.</Paragraph>
            <Table size="small" rowKey="cfop" pagination={false} dataSource={[...REGRAS_DE_CFOP]} columns={[
                { title: 'Destino', render: (_, r) => (r.destino === 'INTERNA' ? 'mesma UF' : 'outra UF') },
                { title: 'Produto', render: (_, r) => (r.tipo === 'PRODUZIDO' ? 'produção própria' : 'revenda') },
                { title: 'Destinatário', render: (_, r) => (r.destinatario === 'QUALQUER' ? 'qualquer' : r.destinatario === 'CONTRIBUINTE' ? 'contribuinte (1)' : 'não contribuinte (9)') },
                { title: 'CFOP', dataIndex: 'cfop', render: (c: string) => <Tag color="blue">{c}</Tag> }, { title: 'Descrição', dataIndex: 'descricao' },
            ]} />
        </>
    )
}

const comFaixa = (n: React.ReactNode) => <><FaixaDoFiscal />{n}</>

export function ConfiguracaoFiscal({ podeEditar, ehAdmin, abaInicial }: { podeEditar: boolean; ehAdmin: boolean; abaInicial?: string }) {
    const [aba, setAba] = useState(abaInicial ?? 'pronto')
    return (
        <Tabs activeKey={aba} onChange={setAba} tabBarStyle={{ paddingInline: 16 }} destroyInactiveTabPane items={[
            { key: 'pronto', label: 'Pronto para emitir', children: <ProntoParaEmitir irPara={setAba} /> },
            { key: 'empresa', label: 'Empresa emitente', children: <EmpresaEmitente podeGravar={podeEditar && ehAdmin} /> },
            { key: 'categorias', label: 'Categorias de produto', children: <CategoriasFiscais podeEditar={podeEditar} /> },
            { key: 'produtos', label: 'Produtos', children: <ProdutosFiscais podeEditar={podeEditar} /> },
            { key: 'cfop', label: 'Regras de CFOP', children: <RegrasDeCfop /> },
            { key: 'certificado', label: 'Certificado digital', children: comFaixa(<Certificado />) },
            { key: 'provedor', label: 'Provedor de emissão', children: comFaixa(<Provedor />) },
            { key: 'receita', label: 'Situação na Receita/SEFAZ', children: comFaixa(<SituacaoNaReceita />) },
            { key: 'resptec', label: 'Responsável técnico', children: comFaixa(<ResponsavelTecnico />) },
            { key: 'contador', label: 'Contador', children: comFaixa(<Contador />) },
        ]} />
    )
}
