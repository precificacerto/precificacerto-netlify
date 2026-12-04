/**
 * Clientes › Contratos (demonstração, 04/12/2026). Uma aba por empresa emitente (Configurações › Notas fiscais). Em cada
 * uma: o MODELO de contrato da empresa (o de referência ou o arquivo dela), como o link é ENVIADO, e os contratos gerados
 * na efetivação da venda, com enviar, copiar e reenviar o link.
 *
 * O provedor de assinatura (Autentique ou ZapSign) é do Precifica Certo e fica no super admin: as empresas clientes não
 * contratam nada, só sobem o próprio modelo. Nada aqui vai ao banco nem ao provedor — o envio é simulado.
 */
import React, { useMemo, useState } from 'react'
import {
    Alert, Button, Card, Checkbox, Col, DatePicker, Descriptions, Drawer, Empty, Input, InputNumber, List, Modal, Radio,
    Row, Select, Space, Table, Tabs, Tag, Tooltip, Typography, Upload, message,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs from 'dayjs'
import {
    CheckCircleOutlined, CopyOutlined, DeleteOutlined, DownloadOutlined, EyeOutlined, FileTextOutlined, PlusOutlined,
    ReloadOutlined, SendOutlined, UploadOutlined, WhatsAppOutlined,
} from '@ant-design/icons'
import { useCustomers } from '@/hooks/use-data.hooks'
import type { Customer } from '@/supabase/types'
import { useEstadoFiscal, type EmpresaEmitente } from '@/page-parts/fiscal/estado-fiscal'
import {
    CONDICOES_CONHECIDAS, VARIAVEIS_CONHECIDAS, dataBr, gerarContrato, lerModelo, moedaBr,
    type EmpresaDoContrato, type ItemDoContrato, type Parcela, type Titular,
} from './contratos'
import { modeloDeReferencia, type NaturezaDoContrato } from './modelos-de-referencia'
import {
    ENVIO_PADRAO, ROTULO_DO_STATUS, gravarContratos, naturezaPadrao, statusAoGerar, statusAposAssinatura, useEstadoContratos,
    type Contrato, type EnvioDaEmpresa, type ModeloDaEmpresa, type Signatario,
} from './estado-contratos'

const agora = () => new Date().toISOString()
const novoId = () => Math.random().toString(36).slice(2, 10)

function empresaDoContrato(e: EmpresaEmitente): EmpresaDoContrato {
    const endereco = [e.logradouro && `${e.logradouro}${e.numero ? `, ${e.numero}` : ''}`, e.complemento, e.bairro, e.xMun && `${e.xMun}/${e.uf}`, e.cep && `CEP ${e.cep}`]
        .filter(Boolean).join(', ')
    return { razaoSocial: e.razaoSocial || e.nome, cnpj: e.cnpj, endereco, email: e.email, cidade: e.xMun ? `${e.xMun}/${e.uf}` : '' }
}

function modeloDaEmpresa(e: EmpresaEmitente, guardado?: ModeloDaEmpresa): ModeloDaEmpresa {
    if (guardado) return guardado
    const natureza = naturezaPadrao(e.familiasQueVende)
    return { natureza, origem: 'referencia', nomeArquivo: `Modelo de referência (${natureza === 'revenda' ? 'revenda' : 'indústria'})`, texto: modeloDeReferencia(natureza), versao: 1, atualizadoEm: '' }
}

function linkDeDemonstracao(contratoId: string, n: number) {
    const origem = typeof window !== 'undefined' ? window.location.origin : ''
    return `${origem}/clientes?secao=contratos&assinar=${contratoId}-${n}`
}

function baixarPdf(titulo: string, texto: string) {
    void import('jspdf').then(({ jsPDF }) => {
        const doc = new jsPDF({ unit: 'mm', format: 'a4' })
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(10.5)
        const linhas = doc.splitTextToSize(texto, 180) as string[]
        let y = 18
        for (const l of linhas) {
            if (y > 282) { doc.addPage(); y = 18 }
            doc.text(l, 15, y)
            y += 5
        }
        doc.save(`${titulo}.pdf`)
    })
}

// ── Super admin: o provedor de assinatura ──────────────────────────────────────────────────

export function ProvedorDeAssinaturaConfig() {
    const { provedor } = useEstadoContratos()
    const muda = (p: Partial<typeof provedor>) => gravarContratos((e) => ({ ...e, provedor: { ...e.provedor, ...p } }))
    return (
        <Card size="small" title="Assinatura eletrônica — provedor do Precifica Certo" style={{ maxWidth: 760 }}>
            <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
                Uma conta do Precifica Certo serve a todas as empresas clientes: elas não contratam nada, só sobem o próprio modelo de contrato em
                Clientes › Contratos. Cada empresa tem a sua pasta no provedor e só enxerga os próprios contratos.
            </Typography.Paragraph>
            <Space direction="vertical" style={{ width: '100%' }}>
                <Space wrap>
                    <span>Provedor</span>
                    <Select style={{ width: 260 }} value={provedor.provedor} onChange={(v) => muda({ provedor: v })}
                        options={[{ value: 'autentique', label: 'Autentique (recomendado: por uso, em reais)' }, { value: 'zapsign', label: 'ZapSign' }]} />
                    <span>Ambiente</span>
                    <Select style={{ width: 160 }} value={provedor.ambiente} onChange={(v) => muda({ ambiente: v })}
                        options={[{ value: 'sandbox', label: 'Sandbox (teste)' }, { value: 'producao', label: 'Produção', disabled: true }]} />
                </Space>
                <Alert type="info" showIcon message="O token da API não é digitado aqui"
                    description={`Ele fica só no servidor, como variável de ambiente (${provedor.provedor === 'autentique' ? 'AUTENTIQUE_API_TOKEN' : 'ZAPSIGN_API_TOKEN'}), e nunca chega ao navegador. O webhook de retorno é /api/contratos/assinatura-webhook, com segredo no cabeçalho.`} />
                <Checkbox checked={provedor.ativo} onChange={(ev) => muda({ ativo: ev.target.checked })}>
                    Ativar o envio (na demonstração, o envio é simulado e o link é de teste)
                </Checkbox>
            </Space>
        </Card>
    )
}

// ── A área de Contratos ────────────────────────────────────────────────────────────────────

export function ContratosDosClientes() {
    const { empresas } = useEstadoFiscal()
    const { provedor } = useEstadoContratos()
    if (!empresas.length) {
        return <Empty description="Nenhuma empresa emitente. Cadastre em Configurações › Notas fiscais › Empresas emitentes." />
    }
    return (
        <div>
            <Alert
                style={{ marginBottom: 12 }}
                type={provedor.ativo ? 'info' : 'warning'}
                showIcon
                message={provedor.ativo ? `Demonstração — envio simulado pelo ${provedor.provedor === 'autentique' ? 'Autentique' : 'ZapSign'} (sandbox)` : 'Provedor de assinatura ainda não ativado (super admin)'}
                description="Nada aqui vai ao banco nem ao provedor. Os contratos ficam só nesta aba do navegador; os links são de teste."
            />
            <Tabs
                items={empresas.map((e) => ({
                    key: e.chave,
                    label: <span>{e.nome} <Typography.Text type="secondary" style={{ fontSize: 12 }}>{e.cnpj}</Typography.Text></span>,
                    children: <ContratosDaEmpresa empresa={e} />,
                }))}
            />
        </div>
    )
}

function ContratosDaEmpresa({ empresa }: { empresa: EmpresaEmitente }) {
    const estado = useEstadoContratos()
    const modelo = modeloDaEmpresa(empresa, estado.modelos[empresa.chave])
    const envio = estado.envio[empresa.chave] ?? ENVIO_PADRAO
    const contratos = estado.contratos.filter((c) => c.empresaChave === empresa.chave)
    const [gerando, setGerando] = useState(false)
    const [vendo, setVendo] = useState<Contrato | null>(null)
    const [msg, ctx] = message.useMessage()

    const mudaContrato = (id: string, muda: (c: Contrato) => Contrato) =>
        gravarContratos((e) => ({ ...e, contratos: e.contratos.map((c) => (c.id === id ? muda(c) : c)) }))

    function enviar(c: Contrato, reenvio = false) {
        const quem = envio.destino === 'vendedor' ? 'ao vendedor' : envio.destino === 'os_dois' ? 'ao cliente e ao vendedor' : 'ao cliente'
        mudaContrato(c.id, (x) => ({
            ...x,
            status: x.status === 'pronto' ? 'enviado' : x.status,
            enviadoEm: x.enviadoEm ?? agora(),
            eventos: [...x.eventos, { quando: agora(), oque: `${reenvio ? 'Link reenviado' : 'Link enviado'} pelo agente no WhatsApp ${quem} (simulado)` }],
        }))
        void msg.success(`${reenvio ? 'Link reenviado' : 'Link enviado'} ${quem} (simulado).`)
    }

    function copiar(s: Signatario) {
        void navigator.clipboard?.writeText(s.link).then(() => msg.success(`Link de ${s.nome} copiado.`), () => msg.error('Não foi possível copiar.'))
    }

    function simularAssinatura(c: Contrato) {
        const pendente = c.signatarios.findIndex((s) => !s.assinadoEm)
        if (pendente < 0) return
        const signatarios = c.signatarios.map((s, i) => (i === pendente ? { ...s, assinadoEm: agora() } : s))
        const status = statusAposAssinatura(signatarios)
        mudaContrato(c.id, (x) => ({
            ...x, signatarios, status,
            assinadoEm: status === 'assinado' ? agora() : x.assinadoEm,
            eventos: [...x.eventos, { quando: agora(), oque: `${c.signatarios[pendente].nome} assinou (webhook simulado)` },
                ...(status === 'assinado' ? [{ quando: agora(), oque: 'Contrato assinado: PDF guardado; parcelas confirmadas no fluxo de caixa; ordem de compra liberada' }] : [])],
        }))
    }

    const colunas: ColumnsType<Contrato> = [
        { title: 'Cliente', dataIndex: 'clienteNome', key: 'cliente', render: (v: string, c) => <div><div>{v}</div><Typography.Text type="secondary" style={{ fontSize: 12 }}>{c.titulares.map((t) => t.nome).filter(Boolean).join(' e ')}</Typography.Text></div> },
        { title: 'Pedido', dataIndex: 'proposta', key: 'pedido' },
        { title: 'Valor (R$)', dataIndex: 'valorTotal', key: 'valor', align: 'right', render: (v: number) => moedaBr(v) },
        {
            title: 'Situação', key: 'status',
            render: (_, c) => (
                <Tooltip title={c.status === 'falta_dado' ? `Falta: ${c.faltando.join('; ')}` : undefined}>
                    <Tag color={ROTULO_DO_STATUS[c.status].cor}>{ROTULO_DO_STATUS[c.status].texto}</Tag>
                </Tooltip>
            ),
        },
        { title: 'Enviado', key: 'enviado', render: (_, c) => (c.enviadoEm ? dataBr(c.enviadoEm) : '—') },
        { title: 'Assinado', key: 'assinado', render: (_, c) => (c.assinadoEm ? dataBr(c.assinadoEm) : '—') },
        {
            title: 'Ações', key: 'acoes',
            render: (_, c) => (
                <Space size={0} wrap>
                    <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => setVendo(c)}>Ver</Button>
                    {c.status === 'pronto' && <Button type="link" size="small" icon={<SendOutlined />} onClick={() => enviar(c)}>Enviar</Button>}
                    {(c.status === 'enviado' || c.status === 'assinado_parcial') && (
                        <>
                            <Button type="link" size="small" icon={<ReloadOutlined />} onClick={() => enviar(c, true)}>Reenviar</Button>
                            <Button type="link" size="small" icon={<CheckCircleOutlined />} onClick={() => simularAssinatura(c)}>Simular assinatura</Button>
                        </>
                    )}
                    {c.status !== 'assinado' && c.status !== 'cancelado' && (
                        <Button type="link" size="small" danger icon={<DeleteOutlined />}
                            onClick={() => Modal.confirm({
                                title: 'Cancelar este contrato?', content: 'Os links deixam de valer. Para corrigir, gere um novo a partir da venda.',
                                okText: 'Cancelar contrato', okButtonProps: { danger: true }, cancelText: 'Voltar',
                                onOk: () => mudaContrato(c.id, (x) => ({ ...x, status: 'cancelado', eventos: [...x.eventos, { quando: agora(), oque: 'Contrato cancelado' }] })),
                            })}>Cancelar</Button>
                    )}
                </Space>
            ),
        },
    ]

    return (
        <div>
            {ctx}
            <Row gutter={[12, 12]}>
                <Col xs={24} lg={14}><ModeloCard empresa={empresa} modelo={modelo} /></Col>
                <Col xs={24} lg={10}><EnvioCard empresa={empresa} envio={envio} /></Col>
            </Row>
            <Card
                size="small" style={{ marginTop: 12 }}
                title={`Contratos — ${empresa.nome}`}
                extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setGerando(true)}>Simular efetivação de venda</Button>}
            >
                <Table rowKey="id" size="middle" columns={colunas} dataSource={contratos} pagination={false}
                    locale={{ emptyText: 'Nenhum contrato ainda. Na efetivação da venda, o contrato desta empresa nasce aqui.' }} />
            </Card>
            {gerando && <GerarContrato empresa={empresa} modelo={modelo} envio={envio} onFechar={() => setGerando(false)} />}
            <VerContrato contrato={vendo} onFechar={() => setVendo(null)} onCopiar={copiar} />
        </div>
    )
}

// ── O modelo da empresa ────────────────────────────────────────────────────────────────────

function ModeloCard({ empresa, modelo }: { empresa: EmpresaEmitente; modelo: ModeloDaEmpresa }) {
    const leitura = useMemo(() => lerModelo(modelo.texto), [modelo.texto])
    const [colando, setColando] = useState(false)
    const [texto, setTexto] = useState('')
    const [vendo, setVendo] = useState(false)
    const [msg, ctx] = message.useMessage()

    function guardar(novo: Omit<ModeloDaEmpresa, 'versao' | 'atualizadoEm'>) {
        gravarContratos((e) => ({ ...e, modelos: { ...e.modelos, [empresa.chave]: { ...novo, versao: modelo.versao + 1, atualizadoEm: agora() } } }))
        void msg.success(`Modelo guardado como versão ${modelo.versao + 1}. Contratos já gerados continuam na versão deles.`)
    }

    async function lerArquivo(arquivo: File) {
        try {
            let conteudo: string
            if (/\.docx$/i.test(arquivo.name)) {
                const mammoth = await import('mammoth')
                conteudo = (await mammoth.extractRawText({ arrayBuffer: await arquivo.arrayBuffer() })).value
            } else if (/\.(txt|md)$/i.test(arquivo.name)) {
                conteudo = await arquivo.text()
            } else {
                void msg.error('Envie o contrato em .docx ou .txt. PDF não serve como modelo: não dá para marcar as variáveis nele.')
                return false
            }
            if (!conteudo.trim()) { void msg.error('O arquivo está vazio.'); return false }
            guardar({ natureza: modelo.natureza, origem: 'arquivo', nomeArquivo: arquivo.name, texto: conteudo })
        } catch {
            void msg.error('Não foi possível ler o arquivo.')
        }
        return false
    }

    return (
        <Card size="small" title={<span><FileTextOutlined /> Modelo de contrato</span>}>
            {ctx}
            <Descriptions size="small" column={1} items={[
                { key: 'a', label: 'Modelo', children: <>{modelo.nomeArquivo} <Tag>{modelo.origem === 'referencia' ? 'referência' : modelo.origem === 'arquivo' ? 'arquivo da empresa' : 'texto colado'}</Tag></> },
                { key: 'v', label: 'Versão', children: `${modelo.versao}${modelo.atualizadoEm ? ` · ${dataBr(modelo.atualizadoEm)}` : ''}` },
                ...(modelo.origem === 'referencia' ? [{
                    key: 'n', label: 'Natureza',
                    children: <Select size="small" style={{ width: 220 }} value={modelo.natureza}
                        onChange={(n: NaturezaDoContrato) => guardar({ natureza: n, origem: 'referencia', nomeArquivo: `Modelo de referência (${n === 'revenda' ? 'revenda' : 'indústria'})`, texto: modeloDeReferencia(n) })}
                        options={[{ value: 'industria', label: 'Indústria (fabrica)' }, { value: 'revenda', label: 'Revenda (compra e instala)' }]} />,
                }] : []),
            ]} />
            <div style={{ margin: '8px 0' }}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>O sistema preenche: </Typography.Text>
                {leitura.variaveis.filter((v) => !leitura.desconhecidas.includes(v)).map((v) => <Tag key={v} color="green" style={{ marginBottom: 4 }}>{VARIAVEIS_CONHECIDAS[v]}</Tag>)}
                {leitura.condicoes.map((c) => <Tag key={c} color="geekblue" style={{ marginBottom: 4 }}>se {CONDICOES_CONHECIDAS[c] ?? c}</Tag>)}
            </div>
            {leitura.desconhecidas.length > 0 && (
                <Alert type="warning" showIcon style={{ marginBottom: 8 }} message="Campos que o sistema não sabe preencher"
                    description={`${leitura.desconhecidas.map((v) => `{{${v}}}`).join(', ')}. Troque pelo nome de uma variável da lista ou tire do modelo; senão o contrato fica com falta de dado.`} />
            )}
            {leitura.faltamNoModelo.length > 0 && (
                <Alert type="error" showIcon style={{ marginBottom: 8 }} message="O modelo não tem campos obrigatórios"
                    description={`Falta: ${leitura.faltamNoModelo.map((v) => `{{${v}}} (${VARIAVEIS_CONHECIDAS[v]})`).join(', ')}. Sem eles o contrato não diz quem compra, o quê e como paga.`} />
            )}
            <Space wrap>
                <Upload accept=".docx,.txt,.md" showUploadList={false} beforeUpload={(f) => lerArquivo(f)}>
                    <Button icon={<UploadOutlined />}>Enviar o meu modelo (.docx)</Button>
                </Upload>
                <Button onClick={() => { setTexto(modelo.texto); setColando(true) }}>Editar / colar texto</Button>
                <Button icon={<EyeOutlined />} onClick={() => setVendo(true)}>Ver modelo</Button>
                {modelo.origem !== 'referencia' && (
                    <Button onClick={() => guardar({ natureza: naturezaPadrao(empresa.familiasQueVende), origem: 'referencia', nomeArquivo: `Modelo de referência (${naturezaPadrao(empresa.familiasQueVende) === 'revenda' ? 'revenda' : 'indústria'})`, texto: modeloDeReferencia(naturezaPadrao(empresa.familiasQueVende)) })}>
                        Voltar ao modelo de referência
                    </Button>
                )}
            </Space>
            <Modal open={colando} title="Texto do modelo" width={860} okText="Guardar como nova versão" cancelText="Cancelar" onCancel={() => setColando(false)}
                onOk={() => { if (texto.trim()) { guardar({ natureza: modelo.natureza, origem: 'colado', nomeArquivo: 'Texto colado', texto }); setColando(false) } }}>
                <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
                    Marque com {'{{NOME}}'} o que muda em cada contrato. Disponíveis: {Object.keys(VARIAVEIS_CONHECIDAS).map((v) => `{{${v}}}`).join(' ')}.
                    Trechos que só entram em certos casos: {'{{#SINAL}}…{{/SINAL}}'}, {'{{#PAGAMENTO_NA_ENTREGA}}…{{/PAGAMENTO_NA_ENTREGA}}'}, {'{{#TESTEMUNHAS}}…{{/TESTEMUNHAS}}'}.
                </Typography.Paragraph>
                <Input.TextArea value={texto} onChange={(e) => setTexto(e.target.value)} autoSize={{ minRows: 16, maxRows: 28 }} style={{ fontFamily: 'monospace', fontSize: 12 }} />
            </Modal>
            <Modal open={vendo} title={modelo.nomeArquivo} width={860} footer={null} onCancel={() => setVendo(false)}>
                <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, maxHeight: '70vh', overflow: 'auto' }}>{modelo.texto}</pre>
            </Modal>
        </Card>
    )
}

// ── Como o link sai ────────────────────────────────────────────────────────────────────────

function EnvioCard({ empresa, envio }: { empresa: EmpresaEmitente; envio: EnvioDaEmpresa }) {
    const muda = (p: Partial<EnvioDaEmpresa>) => gravarContratos((e) => ({ ...e, envio: { ...e.envio, [empresa.chave]: { ...envio, ...p } } }))
    return (
        <Card size="small" title={<span><WhatsAppOutlined /> Envio para assinatura</span>}>
            <Space direction="vertical" style={{ width: '100%' }}>
                <div>
                    <Typography.Text strong>Quando enviar</Typography.Text>
                    <Radio.Group style={{ display: 'block', marginTop: 4 }} value={envio.disparo} onChange={(e) => muda({ disparo: e.target.value })}>
                        <Space direction="vertical">
                            <Radio value="automatico">Automático, na efetivação da venda</Radio>
                            <Radio value="manual">Manual, pelo botão Enviar</Radio>
                        </Space>
                    </Radio.Group>
                </div>
                <div>
                    <Typography.Text strong>Para quem o agente manda o link (WhatsApp)</Typography.Text>
                    <Radio.Group style={{ display: 'block', marginTop: 4 }} value={envio.destino} onChange={(e) => muda({ destino: e.target.value })}>
                        <Space direction="vertical">
                            <Radio value="cliente">Direto ao cliente</Radio>
                            <Radio value="vendedor">Ao vendedor, que repassa</Radio>
                            <Radio value="os_dois">Aos dois</Radio>
                        </Space>
                    </Radio.Group>
                </div>
                <Checkbox checked={envio.testemunhas} onChange={(e) => muda({ testemunhas: e.target.checked })}>Contrato com duas testemunhas</Checkbox>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Se o cliente não receber, use Reenviar ou copie o link de cada signatário em Ver. Sem assinatura, o agente lembra o cliente.
                </Typography.Text>
            </Space>
        </Card>
    )
}

// ── Gerar o contrato (simula a efetivação da venda) ────────────────────────────────────────

function titularDoCliente(c?: Customer): Titular {
    return { nome: c?.name ?? '', documento: c?.document ?? '', email: c?.email ?? '', whatsapp: c?.whatsapp_phone ?? c?.phone ?? '' }
}
function obraDoCliente(c?: Customer): string {
    if (!c) return ''
    return [c.street && `${c.street}${c.number ? `, ${c.number}` : ''}`, c.complement, c.neighborhood, c.city && `${c.city}${c.state_code ? `/${c.state_code}` : ''}`, c.cep && `CEP ${c.cep}`]
        .filter(Boolean).join(', ') || c.address || ''
}

function GerarContrato({ empresa, modelo, envio, onFechar }: { empresa: EmpresaEmitente; modelo: ModeloDaEmpresa; envio: EnvioDaEmpresa; onFechar: () => void }) {
    const { data: clientes } = useCustomers()
    const lista = (clientes ?? []) as Customer[]
    const [clienteId, setClienteId] = useState<string>()
    const [titulares, setTitulares] = useState<Titular[]>([titularDoCliente()])
    const [obra, setObra] = useState('')
    const [proposta, setProposta] = useState('')
    const [propostaData, setPropostaData] = useState<string>()
    const [vendedor, setVendedor] = useState('')
    const [itens, setItens] = useState<ItemDoContrato[]>([{ quantidade: 1, descricao: '' }])
    const [valorTotal, setValorTotal] = useState(0)
    const [parcelas, setParcelas] = useState<Parcela[]>([{ valor: 0, evento: 'na data da instalação dos produtos', forma: '' }])
    const [msg, ctx] = message.useMessage()

    const cliente = lista.find((c) => c.id === clienteId)
    const dados = { empresa: empresaDoContrato(empresa), titulares, obraEndereco: obra, proposta, propostaDataEnvio: propostaData, vendedor, itens, valorTotal, parcelas, data: agora().slice(0, 10), testemunhas: envio.testemunhas }
    const gerado = useMemo(() => gerarContrato(modelo.texto, dados), [modelo.texto, JSON.stringify(dados)]) // eslint-disable-line react-hooks/exhaustive-deps

    function escolherCliente(id: string) {
        const c = lista.find((x) => x.id === id)
        setClienteId(id)
        setTitulares([titularDoCliente(c)])
        setObra(obraDoCliente(c))
    }
    const mudaTitular = (i: number, p: Partial<Titular>) => setTitulares((ts) => ts.map((t, k) => (k === i ? { ...t, ...p } : t)))
    const mudaItem = (i: number, p: Partial<ItemDoContrato>) => setItens((xs) => xs.map((t, k) => (k === i ? { ...t, ...p } : t)))
    const mudaParcela = (i: number, p: Partial<Parcela>) => setParcelas((xs) => xs.map((t, k) => (k === i ? { ...t, ...p } : t)))

    function gerar() {
        const id = novoId()
        const status = statusAoGerar(gerado.faltando, envio.disparo)
        const signatarios: Signatario[] = [
            { nome: empresaDoContrato(empresa).razaoSocial, papel: 'empresa', email: empresa.email, link: linkDeDemonstracao(id, 1) },
            ...titulares.map((t, i) => ({ nome: t.nome, papel: 'titular' as const, email: t.email, whatsapp: t.whatsapp, link: linkDeDemonstracao(id, i + 2) })),
        ]
        const c: Contrato = {
            id, empresaChave: empresa.chave, clienteId, clienteNome: cliente?.name ?? titulares[0]?.nome ?? '—', proposta, vendedor, obraEndereco: obra,
            titulares, itens, valorTotal, parcelas, versaoModelo: modelo.versao, texto: gerado.texto, faltando: gerado.faltando, status, signatarios,
            criadoEm: agora(), enviadoEm: status === 'enviado' ? agora() : undefined,
            eventos: [
                { quando: agora(), oque: `Contrato gerado na efetivação da venda (modelo versão ${modelo.versao})` },
                ...(status === 'falta_dado' ? [{ quando: agora(), oque: `Parado por falta de dado: ${gerado.faltando.join('; ')}. O agente pede ao vendedor.` }] : []),
                ...(status === 'enviado' ? [{ quando: agora(), oque: 'Enviado ao provedor; link enviado pelo agente no WhatsApp (simulado)' }] : []),
            ],
        }
        gravarContratos((e) => ({ ...e, contratos: [c, ...e.contratos] }))
        void msg.success(status === 'falta_dado' ? 'Contrato guardado com falta de dado: nada foi enviado.' : status === 'enviado' ? 'Contrato gerado e enviado (simulado).' : 'Contrato pronto: envie pelo botão Enviar.')
        onFechar()
    }

    return (
        <Drawer open width={1100} title={`Efetivação de venda — contrato de ${empresa.nome}`} onClose={onFechar}
            extra={<Button type="primary" onClick={gerar}>{gerado.faltando.length ? 'Guardar (com falta de dado)' : envio.disparo === 'automatico' ? 'Gerar e enviar' : 'Gerar contrato'}</Button>}>
            {ctx}
            <Row gutter={16}>
                <Col xs={24} lg={11}>
                    <Space direction="vertical" style={{ width: '100%' }}>
                        <Select showSearch optionFilterProp="label" placeholder="Cliente (rótulo)" style={{ width: '100%' }} value={clienteId} onChange={escolherCliente}
                            options={lista.map((c) => ({ value: c.id, label: c.name }))} />
                        <Typography.Text strong>Titulares</Typography.Text>
                        {titulares.map((t, i) => (
                            <Card key={i} size="small" extra={titulares.length > 1 && <Button size="small" type="link" danger onClick={() => setTitulares((ts) => ts.filter((_, k) => k !== i))}>Tirar</Button>}>
                                <Space direction="vertical" style={{ width: '100%' }}>
                                    <Input placeholder="Nome completo" value={t.nome} onChange={(e) => mudaTitular(i, { nome: e.target.value })} />
                                    <Space.Compact style={{ width: '100%' }}>
                                        <Input placeholder="CPF ou CNPJ" value={t.documento} onChange={(e) => mudaTitular(i, { documento: e.target.value })} />
                                        <Input placeholder="E-mail" value={t.email} onChange={(e) => mudaTitular(i, { email: e.target.value })} />
                                        <Input placeholder="WhatsApp" value={t.whatsapp} onChange={(e) => mudaTitular(i, { whatsapp: e.target.value })} />
                                    </Space.Compact>
                                </Space>
                            </Card>
                        ))}
                        <Button size="small" icon={<PlusOutlined />} onClick={() => setTitulares((ts) => [...ts, titularDoCliente()])}>Outro titular</Button>
                        <Input placeholder="Endereço da obra" value={obra} onChange={(e) => setObra(e.target.value)} />
                        <Space.Compact style={{ width: '100%' }}>
                            <Input placeholder="Pedido (ex.: 39-PVC)" value={proposta} onChange={(e) => setProposta(e.target.value)} />
                            <DatePicker placeholder="Envio da proposta" format="DD/MM/YYYY" value={propostaData ? dayjs(propostaData) : null} onChange={(d) => setPropostaData(d ? d.format('YYYY-MM-DD') : undefined)} />
                            <Input placeholder="Vendedor" value={vendedor} onChange={(e) => setVendedor(e.target.value)} />
                        </Space.Compact>
                        <Typography.Text strong>Produtos (agrupados)</Typography.Text>
                        {itens.map((it, i) => (
                            <Space.Compact key={i} style={{ width: '100%' }}>
                                <InputNumber min={1} value={it.quantidade} onChange={(v) => mudaItem(i, { quantidade: Number(v) || 0 })} style={{ width: 80 }} />
                                <Input placeholder="esquadrias em PVC Branco" value={it.descricao} onChange={(e) => mudaItem(i, { descricao: e.target.value })} />
                                <Button onClick={() => setItens((xs) => xs.filter((_, k) => k !== i))} disabled={itens.length === 1}>×</Button>
                            </Space.Compact>
                        ))}
                        <Button size="small" icon={<PlusOutlined />} onClick={() => setItens((xs) => [...xs, { quantidade: 1, descricao: '' }])}>Outro grupo</Button>
                        <Space>
                            <Typography.Text strong>Valor do pedido (R$)</Typography.Text>
                            <InputNumber min={0} step={0.01} decimalSeparator="," style={{ width: 160 }} value={valorTotal} onChange={(v) => setValorTotal(Number(v) || 0)} />
                        </Space>
                        <Space wrap>
                            <Typography.Text strong>Pagamento</Typography.Text>
                            <Button size="small" onClick={() => setParcelas([{ valor: valorTotal, evento: 'na data da instalação dos produtos', forma: '' }])}>Único na instalação</Button>
                            <Button size="small" onClick={() => {
                                const sinal = Math.round(valorTotal * 100 * 2 / 3) / 100
                                setParcelas([{ valor: sinal, vencimento: agora().slice(0, 10), forma: 'PIX', sinal: true }, { valor: Math.round((valorTotal - sinal) * 100) / 100, evento: 'na data da medição final', forma: '' }])
                            }}>Sinal + saldo</Button>
                            <Button size="small" icon={<PlusOutlined />} onClick={() => setParcelas((xs) => [...xs, { valor: 0, forma: '' }])}>Parcela</Button>
                        </Space>
                        {parcelas.map((p, i) => (
                            <Space.Compact key={i} style={{ width: '100%' }}>
                                <InputNumber min={0} step={0.01} decimalSeparator="," style={{ width: 120 }} value={p.valor} onChange={(v) => mudaParcela(i, { valor: Number(v) || 0 })} />
                                <DatePicker format="DD/MM/YYYY" placeholder="Vencimento" value={p.vencimento ? dayjs(p.vencimento) : null} onChange={(d) => mudaParcela(i, { vencimento: d ? d.format('YYYY-MM-DD') : undefined })} />
                                <Input placeholder="ou evento" value={p.evento} onChange={(e) => mudaParcela(i, { evento: e.target.value })} />
                                <Input placeholder="forma" style={{ width: 110 }} value={p.forma} onChange={(e) => mudaParcela(i, { forma: e.target.value })} />
                                <Tooltip title="Sinal"><Checkbox style={{ padding: '4px 8px' }} checked={!!p.sinal} onChange={(e) => mudaParcela(i, { sinal: e.target.checked })}>sinal</Checkbox></Tooltip>
                                <Button onClick={() => setParcelas((xs) => xs.filter((_, k) => k !== i))} disabled={parcelas.length === 1}>×</Button>
                            </Space.Compact>
                        ))}
                    </Space>
                </Col>
                <Col xs={24} lg={13}>
                    {gerado.faltando.length > 0
                        ? <Alert type="error" showIcon message="Falta dado — o contrato não sai assim" description={<ul style={{ margin: 0, paddingLeft: 18 }}>{gerado.faltando.map((f) => <li key={f}>{f}</li>)}</ul>} />
                        : <Alert type="success" showIcon message={envio.disparo === 'automatico' ? 'Completo: sai para assinatura ao gerar' : 'Completo: fica pronto para o botão Enviar'} />}
                    <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11.5, marginTop: 8, maxHeight: '72vh', overflow: 'auto', background: 'var(--color-neutral-50, #fafafa)', padding: 12, border: '1px solid #eee' }}>{gerado.texto}</pre>
                </Col>
            </Row>
        </Drawer>
    )
}

// ── Ver um contrato ────────────────────────────────────────────────────────────────────────

function VerContrato({ contrato, onFechar, onCopiar }: { contrato: Contrato | null; onFechar: () => void; onCopiar: (s: Signatario) => void }) {
    if (!contrato) return null
    const enviado = contrato.status !== 'falta_dado' && contrato.status !== 'pronto' && contrato.status !== 'cancelado'
    return (
        <Modal open width={900} title={`Contrato ${contrato.proposta || ''} — ${contrato.clienteNome}`} onCancel={onFechar}
            footer={<Button icon={<DownloadOutlined />} onClick={() => baixarPdf(`Contrato ${contrato.proposta || contrato.id}`, contrato.texto)}>Baixar PDF</Button>}>
            {contrato.status === 'falta_dado' && <Alert type="error" showIcon style={{ marginBottom: 8 }} message="Falta dado" description={contrato.faltando.join('; ')} />}
            <Typography.Text strong>Signatários</Typography.Text>
            <List size="small" dataSource={contrato.signatarios} renderItem={(s) => (
                <List.Item extra={enviado && !s.assinadoEm ? <Button size="small" icon={<CopyOutlined />} onClick={() => onCopiar(s)}>Copiar link</Button> : null}>
                    <List.Item.Meta title={<>{s.nome || '—'} <Tag>{s.papel}</Tag></>} description={s.assinadoEm ? `Assinou em ${dataBr(s.assinadoEm)}` : enviado ? 'Aguardando assinatura' : 'Ainda não enviado'} />
                </List.Item>
            )} />
            <Typography.Text strong>Histórico</Typography.Text>
            <List size="small" dataSource={contrato.eventos} renderItem={(ev) => <List.Item>{dayjs(ev.quando).format('DD/MM/YYYY HH:mm')} — {ev.oque}</List.Item>} />
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11.5, maxHeight: '45vh', overflow: 'auto', marginTop: 8 }}>{contrato.texto}</pre>
        </Modal>
    )
}
