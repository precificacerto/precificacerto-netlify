/**
 * Configurações › Notas fiscais (dono do produto, 04/12/2026 — ESPEC_Onboarding_Fiscal_em_Configuracoes e REGRA_Ativacao_Fiscal_Simples_pelo_Cliente).
 *
 * O onboarding fiscal da empresa, num lugar só: o cliente arrasta o certificado A1 e digita a senha, confere os dados que vieram
 * do certificado e das consultas públicas (CNPJ e CEP), informa regime, série e último número, e vê o painel do que falta.
 * O provedor de emissão, o token, o webhook e o responsável técnico são do Precifica Certo — só o super admin vê.
 *
 * O que já é real: a leitura do certificado (no servidor, /api/fiscal/certificado-ler) e as consultas de CNPJ e CEP.
 * O que ainda não é: a gravação no banco (o estado fica neste navegador, como o resto da demonstração do Fiscal) e tudo que
 * depende do provedor (nota de teste, produção, recebimento).
 */
import React, { useMemo, useState } from 'react'
import { Alert, Button, Card, Checkbox, Col, Descriptions, Drawer, Form, Input, InputNumber, List, Row, Select, Space, Steps, Switch, Tabs, Tag, Tooltip, Typography, Upload, message } from 'antd'
import { CheckCircleFilled, ClockCircleOutlined, ExclamationCircleFilled, PlusOutlined, SafetyCertificateOutlined, SearchOutlined } from '@ant-design/icons'
import { gravarFiscal, useEstadoFiscal, type Crt, type EmpresaEmitente } from './estado-fiscal'
import { apenasDigitos, crtDoRegime, diasAteVencer, dadosDaConsultaDeCep, dadosDaConsultaDeCnpj, mascaraCnpj, preencherVazios, ROTULO_DO_CRT, situacaoDaEmpresa, type RespostaCep, type RespostaCnpj } from './onboarding-fiscal'
import { ProvedorDeAssinaturaConfig } from '@/page-parts/contratos/contratos-dos-clientes.component'
import { ClientesFiscais, Contador, Provedor, RegrasEditaveis, ResponsavelTecnico } from './demonstracao-fiscal.component'

const { Text } = Typography

type Props = {
    /** tenant_settings.tax_regime: vira o CRT sugerido da empresa principal. */
    regimeDaConta?: string | null
    /** tenants.cnpj_cpf: a empresa principal da conta. */
    cnpjDaConta?: string | null
    nomeDaConta?: string | null
    superAdmin?: boolean
}

const hoje = () => new Date().toISOString().slice(0, 10)
const dataBr = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '—')

function TagDaEtapa({ pronta, aguardaProvedor }: { pronta: boolean; aguardaProvedor?: boolean }) {
    if (pronta) return <Tag icon={<CheckCircleFilled />} color="green">pronto</Tag>
    if (aguardaProvedor) return <Tag icon={<ClockCircleOutlined />}>aguardando provedor</Tag>
    return <Tag icon={<ExclamationCircleFilled />} color="orange">pendente</Tag>
}

function novaEmpresa(cnpj: string, nome: string, crt: Crt | null): EmpresaEmitente {
    return {
        chave: `emp-${Date.now()}`, nome: nome || 'Nova empresa', razaoSocial: nome || undefined, cnpj, ie: '', uf: '', crt: crt ?? 3,
        serie: 1, proximoNumero: 0, certificadoValidade: '', familiasQueVende: '', ambiente: 'homologacao', recebimentoAtivo: false,
    }
}

// ── Assistente de ativação de uma empresa ───────────────────────────────────────────────────

function Assistente({ inicial, crtDaConta, aoFechar }: { inicial: EmpresaEmitente; crtDaConta: Crt | null; aoFechar: () => void }) {
    const [msg, ctx] = message.useMessage()
    const [passo, setPasso] = useState(0)
    const [e, setE] = useState<EmpresaEmitente>(inicial)
    const muda = <K extends keyof EmpresaEmitente>(campo: K, v: EmpresaEmitente[K]) => setE((x) => ({ ...x, [campo]: v }))

    // passo 1 — certificado
    const [arquivo, setArquivo] = useState<{ nome: string; base64: string } | null>(null)
    const [senha, setSenha] = useState('')
    const [lendo, setLendo] = useState(false)
    const [erroCert, setErroCert] = useState<string | null>(null)
    const [aceitaOutroCnpj, setAceitaOutroCnpj] = useState(false)

    const lerArquivo = (f: File) => {
        const r = new FileReader()
        r.onload = () => {
            const s = String(r.result ?? '')
            setArquivo({ nome: f.name, base64: s.slice(s.indexOf(',') + 1) })
            setErroCert(null)
        }
        r.readAsDataURL(f)
        return false
    }

    const lerCertificado = async () => {
        if (!arquivo || !senha) return
        setLendo(true); setErroCert(null)
        try {
            const resp = await fetch('/api/fiscal/certificado-ler', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ arquivoBase64: arquivo.base64, senha }) })
            const corpo = await resp.json().catch(() => ({}))
            if (!resp.ok) { setErroCert(corpo?.error ?? 'Falha ao ler o certificado.'); return }
            setE((x) => {
                const semCnpj = apenasDigitos(x.cnpj).length !== 14
                return {
                    ...x,
                    cnpj: semCnpj ? mascaraCnpj(corpo.cnpj) : x.cnpj,
                    razaoSocial: x.razaoSocial || corpo.razaoSocial,
                    nome: x.razaoSocial ? x.nome : corpo.razaoSocial,
                    certificadoValidade: corpo.validoAte,
                    certificado: { ...corpo, arquivo: arquivo.nome, lidoEm: hoje() },
                }
            })
            setSenha('') // a senha não fica na tela depois de usada
            setAceitaOutroCnpj(false)
        } catch {
            setErroCert('Não foi possível falar com o servidor. Tente de novo.')
        } finally {
            setLendo(false)
        }
    }

    const cnpjDiverge = !!e.certificado && apenasDigitos(e.certificado.cnpj) !== apenasDigitos(e.cnpj)

    // passo 2 — consultas
    const [consultando, setConsultando] = useState(false)
    const [situacaoNaReceita, setSituacaoNaReceita] = useState<string | null>(null)
    const [crtSugerido, setCrtSugerido] = useState<Crt | null>(null)

    const consultarCep = async (cep: string, base: EmpresaEmitente): Promise<EmpresaEmitente> => {
        if (apenasDigitos(cep).length !== 8) return base
        try {
            const r = await fetch(`https://viacep.com.br/ws/${apenasDigitos(cep)}/json/`)
            if (!r.ok) return base
            const d = dadosDaConsultaDeCep((await r.json()) as RespostaCep)
            return d ? preencherVazios(base, d) : base
        } catch { return base }
    }

    const consultarCnpj = async () => {
        const cnpj = apenasDigitos(e.cnpj)
        if (cnpj.length !== 14) { msg.warning('Informe os 14 dígitos do CNPJ.'); return }
        setConsultando(true)
        try {
            const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`)
            if (!r.ok) { msg.error(r.status === 404 ? 'CNPJ não encontrado na Receita.' : 'A consulta de CNPJ não respondeu. Preencha à mão ou tente depois.'); return }
            const d = dadosDaConsultaDeCnpj((await r.json()) as RespostaCnpj)
            const { situacao, crtSugerido: sug, ...campos } = d
            let nova = preencherVazios(e, campos)
            if (apenasDigitos(nova.cMun).length !== 7) nova = await consultarCep(nova.cep ?? '', nova)
            setE(nova)
            setSituacaoNaReceita(situacao ?? null)
            setCrtSugerido(sug ?? null)
            msg.success('Dados preenchidos pela Receita. Confira antes de seguir.')
        } catch {
            msg.error('A consulta de CNPJ não respondeu. Preencha à mão ou tente depois.')
        } finally {
            setConsultando(false)
        }
    }

    const salvar = (fechar: boolean) => {
        gravarFiscal((x) => {
            const existe = x.empresas.some((y) => y.chave === e.chave)
            const comProximo = { ...e, proximoNumero: e.ultimoNumero !== undefined ? e.ultimoNumero + 1 : e.proximoNumero }
            return { ...x, empresas: existe ? x.empresas.map((y) => (y.chave === e.chave ? comProximo : y)) : [...x.empresas, comProximo] }
        })
        msg.success('Salvo neste navegador.')
        if (fechar) aoFechar()
    }

    const situacao = situacaoDaEmpresa(e, hoje())

    const passos = [
        {
            title: 'Certificado',
            conteudo: (
                <>
                    <Alert type="info" showIcon icon={<SafetyCertificateOutlined />} style={{ marginBottom: 12 }} message="Certificado digital e-CNPJ A1 (arquivo .pfx ou .p12)"
                        description="O sistema lê do próprio certificado o CNPJ, a razão social e a validade. O A3 (token ou cartão) não funciona num sistema na nuvem. A senha é usada só para abrir o arquivo e não fica guardada." />
                    <Upload.Dragger accept=".pfx,.p12" multiple={false} showUploadList={false} beforeUpload={lerArquivo}>
                        <p className="ant-upload-drag-icon"><SafetyCertificateOutlined /></p>
                        <p>{arquivo ? `Arquivo: ${arquivo.nome}` : 'Arraste o certificado aqui ou clique para escolher'}</p>
                    </Upload.Dragger>
                    <Space.Compact style={{ width: '100%', marginTop: 12 }}>
                        <Input.Password placeholder="Senha do certificado" value={senha} onChange={(v) => setSenha(v.target.value)} onPressEnter={lerCertificado} autoComplete="new-password" />
                        <Button type="primary" loading={lendo} disabled={!arquivo || !senha} onClick={lerCertificado}>Ler certificado</Button>
                    </Space.Compact>
                    {erroCert && <Alert type="error" showIcon style={{ marginTop: 12 }} message={erroCert} />}
                    {e.certificado && (
                        <Card size="small" style={{ marginTop: 12 }} title="Lido do certificado">
                            <Descriptions size="small" column={2} items={[
                                { key: 'c', label: 'CNPJ', children: mascaraCnpj(e.certificado.cnpj) },
                                { key: 'v', label: 'Validade', children: <>{dataBr(e.certificado.validoAte)} {diasAteVencer(e.certificado.validoAte, hoje()) < 30 ? <Tag color="red">vence em {diasAteVencer(e.certificado.validoAte, hoje())} dias</Tag> : <Tag color="green">válido</Tag>}</> },
                                { key: 'r', label: 'Razão social', children: e.certificado.razaoSocial, span: 2 },
                                { key: 'e', label: 'Emitido por', children: e.certificado.emissor || '—', span: 2 },
                            ]} />
                            {cnpjDiverge && (
                                <Alert type="warning" showIcon style={{ marginTop: 8 }} message={`Este certificado é do CNPJ ${mascaraCnpj(e.certificado.cnpj)}, e a empresa está como ${e.cnpj}.`}
                                    description={<Checkbox checked={aceitaOutroCnpj} onChange={(v) => setAceitaOutroCnpj(v.target.checked)}>Usar mesmo assim (a nota sai com o CNPJ do certificado)</Checkbox>} />
                            )}
                        </Card>
                    )}
                </>
            ),
        },
        {
            title: 'Dados da empresa',
            conteudo: (
                <Form layout="vertical">
                    <Row gutter={12}>
                        <Col xs={24} md={12}>
                            <Form.Item label="CNPJ" required>
                                <Space.Compact style={{ width: '100%' }}>
                                    <Input value={e.cnpj} onChange={(v) => muda('cnpj', v.target.value)} onBlur={() => muda('cnpj', mascaraCnpj(e.cnpj))} />
                                    <Button icon={<SearchOutlined />} loading={consultando} onClick={consultarCnpj}>Buscar na Receita</Button>
                                </Space.Compact>
                            </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                            <Form.Item label="Regime tributário (CRT da nota)" required extra={crtSugerido && crtSugerido !== e.crt ? `A Receita indica ${ROTULO_DO_CRT[crtSugerido]}.` : crtDaConta && crtDaConta === e.crt ? 'Vem do regime em Fiscal / Tributário.' : undefined}>
                                <Select value={e.crt} onChange={(v: Crt) => muda('crt', v)} options={([1, 2, 3, 4] as Crt[]).map((c) => ({ value: c, label: ROTULO_DO_CRT[c] }))} />
                            </Form.Item>
                        </Col>
                        {situacaoNaReceita && <Col span={24}><Alert type={situacaoNaReceita === 'ATIVA' ? 'success' : 'warning'} showIcon style={{ marginBottom: 12 }} message={`Situação na Receita: ${situacaoNaReceita}`} /></Col>}
                        <Col xs={24} md={12}><Form.Item label="Razão social" required><Input value={e.razaoSocial ?? e.nome} onChange={(v) => setE((x) => ({ ...x, razaoSocial: v.target.value, nome: v.target.value }))} /></Form.Item></Col>
                        <Col xs={24} md={12}><Form.Item label="Nome fantasia"><Input value={e.nomeFantasia} onChange={(v) => muda('nomeFantasia', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={8}><Form.Item label="Inscrição estadual" required extra="Obrigatória para emitir NF-e. A consulta na SEFAZ entra com o provedor."><Input value={e.ie} onChange={(v) => muda('ie', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={8}><Form.Item label="Inscrição municipal"><Input value={e.im} onChange={(v) => muda('im', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={8}><Form.Item label="CNAE principal"><Input value={e.cnae} onChange={(v) => muda('cnae', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={6}>
                            <Form.Item label="CEP" required>
                                <Input value={e.cep} onChange={(v) => muda('cep', v.target.value)} onBlur={async () => setE(await consultarCep(e.cep ?? '', e))} />
                            </Form.Item>
                        </Col>
                        <Col xs={24} md={12}><Form.Item label="Logradouro" required><Input value={e.logradouro} onChange={(v) => muda('logradouro', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={6}><Form.Item label="Número" required><Input value={e.numero} onChange={(v) => muda('numero', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={8}><Form.Item label="Complemento"><Input value={e.complemento} onChange={(v) => muda('complemento', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={8}><Form.Item label="Bairro" required><Input value={e.bairro} onChange={(v) => muda('bairro', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={8}><Form.Item label="Município" required><Input value={e.xMun} onChange={(v) => muda('xMun', v.target.value)} /></Form.Item></Col>
                        <Col xs={12} md={4}><Form.Item label="UF" required><Input maxLength={2} value={e.uf} onChange={(v) => muda('uf', v.target.value.toUpperCase())} /></Form.Item></Col>
                        <Col xs={12} md={6}><Form.Item label="Código IBGE" required extra="Preenchido pelo CEP."><Input maxLength={7} value={e.cMun} onChange={(v) => muda('cMun', apenasDigitos(v.target.value))} /></Form.Item></Col>
                        <Col xs={24} md={7}><Form.Item label="Telefone"><Input value={e.telefone} onChange={(v) => muda('telefone', v.target.value)} /></Form.Item></Col>
                        <Col xs={24} md={7}><Form.Item label="E-mail fiscal"><Input value={e.email} onChange={(v) => muda('email', v.target.value)} /></Form.Item></Col>
                    </Row>
                </Form>
            ),
        },
        {
            title: 'Numeração',
            conteudo: (
                <Form layout="vertical">
                    <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Continue a numeração de onde o sistema anterior parou"
                        description="Informe a série e o número da última NF-e emitida no sistema anterior. A primeira nota daqui sai com o número seguinte. Pare de emitir no sistema anterior na mesma data, para não repetir número na mesma série." />
                    <Row gutter={12}>
                        <Col xs={12} md={6}><Form.Item label="Série" required><InputNumber min={1} max={999} style={{ width: '100%' }} value={e.serie} onChange={(v) => muda('serie', Number(v) || 1)} /></Form.Item></Col>
                        <Col xs={12} md={6}><Form.Item label="Último número emitido" required><InputNumber min={0} style={{ width: '100%' }} value={e.ultimoNumero} onChange={(v) => muda('ultimoNumero', v === null ? undefined : Number(v))} /></Form.Item></Col>
                        <Col xs={24} md={12}><Form.Item label="Próxima nota"><Input readOnly value={e.ultimoNumero !== undefined ? `Série ${e.serie}, nº ${e.ultimoNumero + 1}` : '—'} /></Form.Item></Col>
                        <Col xs={24} md={12}><Form.Item label="Ambiente"><Select value={e.ambiente ?? 'homologacao'} disabled options={[{ value: 'homologacao', label: 'Homologação (testes)' }, { value: 'producao', label: 'Produção' }]} /></Form.Item></Col>
                        <Col xs={24} md={12}><Form.Item label="O que esta empresa vende (famílias)" extra="Um pedido pode gerar uma nota por empresa emitente."><Input value={e.familiasQueVende} onChange={(v) => muda('familiasQueVende', v.target.value)} placeholder="Ex.: PVC, ALUMÍNIO" /></Form.Item></Col>
                    </Row>
                </Form>
            ),
        },
        {
            title: 'Conferir e ativar',
            conteudo: (
                <>
                    <List size="small" bordered dataSource={situacao} renderItem={(s) => (
                        <List.Item extra={<TagDaEtapa pronta={s.pronta} aguardaProvedor={s.aguardaProvedor} />}>
                            <List.Item.Meta title={s.rotulo} description={s.falta.length ? `Falta: ${s.falta.join(', ')}` : s.aguardaProvedor && !s.pronta ? 'Liberado quando o provedor de emissão estiver contratado.' : undefined} />
                        </List.Item>
                    )} />
                    <Space style={{ marginTop: 12 }} wrap>
                        <Tooltip title="Aguardando o provedor de emissão."><Button disabled>Emitir nota de teste</Button></Tooltip>
                        <Tooltip title="Depois da nota de teste autorizada."><Button disabled>Passar para produção</Button></Tooltip>
                        <Tooltip title="Aguardando o provedor de emissão."><Space><Switch disabled checked={!!e.recebimentoAtivo} /><Text type="secondary">Receber notas de compra automaticamente</Text></Space></Tooltip>
                    </Space>
                </>
            ),
        },
    ]

    return (
        <>
            {ctx}
            <Steps size="small" current={passo} onChange={setPasso} items={passos.map((p) => ({ title: p.title }))} style={{ marginBottom: 16 }} />
            {passos[passo].conteudo}
            <Space style={{ marginTop: 16, width: '100%', justifyContent: 'space-between' }}>
                <Button disabled={passo === 0} onClick={() => setPasso((p) => p - 1)}>Voltar</Button>
                <Space>
                    <Button onClick={() => salvar(false)}>Salvar</Button>
                    {passo < passos.length - 1
                        ? <Button type="primary" disabled={passo === 0 && cnpjDiverge && !aceitaOutroCnpj} onClick={() => { salvar(false); setPasso((p) => p + 1) }}>Continuar</Button>
                        : <Button type="primary" onClick={() => salvar(true)}>Concluir</Button>}
                </Space>
            </Space>
        </>
    )
}

// ── Painel das empresas emitentes ─────────────────────────────────────────────────────────────

function EmpresasEmitentes({ regimeDaConta, cnpjDaConta, nomeDaConta }: Props) {
    const { empresas } = useEstadoFiscal()
    const [aberta, setAberta] = useState<EmpresaEmitente | null>(null)
    const crtDaConta = crtDoRegime(regimeDaConta)
    const dia = hoje()

    const adicionar = () => {
        const ehPrimeira = empresas.length === 0
        setAberta(novaEmpresa(ehPrimeira ? mascaraCnpj(cnpjDaConta ?? '') : '', ehPrimeira ? nomeDaConta ?? '' : '', ehPrimeira ? crtDaConta : null))
    }

    return (
        <>
            <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Ative a emissão em quatro passos: certificado, dados, numeração e teste"
                description="A leitura do certificado e as consultas de CNPJ e CEP já são reais. Os dados ficam salvos neste navegador até a gravação no banco entrar; a nota de teste e o recebimento automático entram com o provedor de emissão." />
            <Row gutter={[12, 12]}>
                {empresas.map((e) => {
                    const s = situacaoDaEmpresa(e, dia)
                    const prontas = s.filter((x) => x.pronta).length
                    const validade = e.certificado?.validoAte || e.certificadoValidade
                    return (
                        <Col key={e.chave} xs={24} lg={12}>
                            <Card size="small" title={<Space direction="vertical" size={0}><span>{e.razaoSocial || e.nome}</span><Text type="secondary" style={{ fontSize: 12 }}>{e.cnpj || 'sem CNPJ'} · {ROTULO_DO_CRT[e.crt]}</Text></Space>}
                                extra={<Button type="primary" size="small" onClick={() => setAberta(e)}>{prontas >= 3 ? 'Editar' : 'Continuar ativação'}</Button>}>
                                <List size="small" dataSource={s} renderItem={(x) => (
                                    <List.Item style={{ paddingInline: 0 }} extra={<TagDaEtapa pronta={x.pronta} aguardaProvedor={x.aguardaProvedor} />}>
                                        <Space direction="vertical" size={0}>
                                            <span>{x.rotulo}{x.etapa === 'certificado' && validade ? <Text type="secondary"> · válido até {dataBr(validade)}{diasAteVencer(validade, dia) < 30 ? <Tag color="red" style={{ marginLeft: 6 }}>vence em {diasAteVencer(validade, dia)} dias</Tag> : null}</Text> : null}</span>
                                            {x.falta.length > 0 && <Text type="secondary" style={{ fontSize: 12 }}>Falta: {x.falta.join(', ')}</Text>}
                                        </Space>
                                    </List.Item>
                                )} />
                            </Card>
                        </Col>
                    )
                })}
            </Row>
            <Button icon={<PlusOutlined />} style={{ marginTop: 12 }} onClick={adicionar}>Adicionar empresa emitente</Button>
            <Drawer open={!!aberta} onClose={() => setAberta(null)} width="min(860px, 100vw)" destroyOnClose title={aberta ? `Ativar emissão — ${aberta.razaoSocial || aberta.nome}` : ''}>
                {aberta && <Assistente inicial={aberta} crtDaConta={crtDaConta} aoFechar={() => setAberta(null)} />}
            </Drawer>
        </>
    )
}

// ── A aba ─────────────────────────────────────────────────────────────────────────────────────

export function NotasFiscaisNasConfiguracoes(props: Props) {
    const itens = useMemo(() => {
        const base = [
            { key: 'emitentes', label: 'Empresas emitentes', children: <EmpresasEmitentes {...props} /> },
            { key: 'regras', label: 'Regras tributárias', children: <RegrasEditaveis /> },
            { key: 'clientes', label: 'Clientes e obras', children: <ClientesFiscais /> },
            { key: 'contador', label: 'Contador', children: <Contador /> },
        ]
        if (props.superAdmin) {
            base.push(
                { key: 'provedor', label: 'Provedor (super admin)', children: <Provedor /> },
                { key: 'resptec', label: 'Responsável técnico (super admin)', children: <ResponsavelTecnico /> },
                { key: 'assinatura', label: 'Assinatura eletrônica (super admin)', children: <ProvedorDeAssinaturaConfig /> },
            )
        }
        return base
    }, [props])
    return (
        <div style={{ maxWidth: 1100 }}>
            <p style={{ color: 'var(--color-neutral-500)', fontSize: 13, marginBottom: 12 }}>
                Tudo o que a sua empresa precisa para emitir e receber NF-e: certificado digital, dados fiscais, numeração e regras. A emissão em si fica no menu Fiscal.
            </p>
            <Tabs items={itens} />
        </div>
    )
}
