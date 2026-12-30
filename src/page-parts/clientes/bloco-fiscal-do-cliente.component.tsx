/**
 * O BLOCO FISCAL DO CLIENTE — o mesmo na ficha do cliente e no cadastro rápido do orçamento (cadastro fiscal para emitir, 29/12/2026):
 * endereço com o IBGE pela busca do CEP, o indicador de IE (pergunta explícita, sem padrão), a IE conferida pela UF, e a busca pelo CNPJ que
 * preenche a razão social e o endereço (dado público). Os campos ficam dentro do `<Form>` de quem usa, sob `prefixo` (vazio na ficha). O
 * mapeamento para as colunas é `colunasFiscaisDoCliente` (uma função só).
 */
import React, { useState } from 'react'
import { Alert, Button, Col, Form, Input, Row, Select, Space } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { validarInscricaoEstadual } from '@/utils/fiscal/inscricao-estadual'
import { ibgeDaUf } from '@/utils/fiscal/emitente-e-destinatario'
import { errosDoClienteFiscal } from '@/utils/fiscal/cliente-para-gravar'
import { buscarEmpresaPeloCnpj, buscarEnderecoPeloCep } from '@/page-parts/fiscal/consulta-publica-na-tela'

export const OPCOES_DO_INDICADOR_DE_IE = [
    { value: 1, label: '1 – Contribuinte do ICMS (tem IE)' },
    { value: 2, label: '2 – Contribuinte isento de inscrição' },
    { value: 9, label: '9 – Não contribuinte (consumidor final)' },
]

export function BlocoFiscalDoCliente({ prefixo = [], campoDoNome = 'name', tipoDoCliente, comDocumento = false }: { prefixo?: string[]; campoDoNome?: string | string[]; tipoDoCliente?: 'PF' | 'PJ' | null; comDocumento?: boolean }) {
    const form = Form.useFormInstance()
    const n = (k: string) => [...prefixo, k]
    const tipoVisto = Form.useWatch(n('customer_type'), form) as string | undefined
    const [aviso, setAviso] = useState<string | null>(null)
    const [ocupado, setOcupado] = useState(false)
    const buscarCep = async () => {
        setOcupado(true); const r = await buscarEnderecoPeloCep(String(form.getFieldValue(n('cep')) ?? '')); setOcupado(false)
        if (!r.endereco) { setAviso(r.erro ?? 'CEP não encontrado: preencha à mão.'); return }
        setAviso(null)
        const e = r.endereco
        form.setFieldValue(n('cep'), e.cep)
        if (e.logradouro) form.setFieldValue(n('street'), e.logradouro)
        if (e.bairro) form.setFieldValue(n('neighborhood'), e.bairro)
        form.setFieldValue(n('city'), e.municipio)
        form.setFieldValue(n('state_code'), e.uf)
        form.setFieldValue(n('codigo_municipio_ibge'), e.codigoMunicipio)
    }
    const buscarCnpj = async () => {
        setOcupado(true); const r = await buscarEmpresaPeloCnpj(String(form.getFieldValue(n('document')) ?? '')); setOcupado(false)
        if (!r.empresa) { setAviso(r.erro ?? 'CNPJ não encontrado: preencha à mão.'); return }
        setAviso(r.aviso)
        const e = r.empresa
        if (e.razaoSocial) form.setFieldValue(Array.isArray(campoDoNome) ? campoDoNome : [campoDoNome], e.razaoSocial)
        form.setFieldValue(n('cep'), e.cep); form.setFieldValue(n('street'), e.logradouro); form.setFieldValue(n('number'), e.numero); form.setFieldValue(n('complement'), e.complemento)
        form.setFieldValue(n('neighborhood'), e.bairro); form.setFieldValue(n('city'), e.municipio); form.setFieldValue(n('state_code'), e.uf); form.setFieldValue(n('codigo_municipio_ibge'), e.codigoMunicipio)
    }
    return (
        <>
            {aviso && <Alert type="info" showIcon closable style={{ marginBottom: 8 }} message={aviso} onClose={() => setAviso(null)} />}
            {comDocumento && (
                <Row gutter={12}>
                    <Col xs={24} md={6}><Form.Item name={n('customer_type')} label="Tipo"><Select allowClear placeholder="PF ou PJ" options={[{ value: 'PF', label: 'Pessoa Física' }, { value: 'PJ', label: 'Pessoa Jurídica' }]} /></Form.Item></Col>
                    <Col xs={24} md={10}>
                        <Form.Item name={n('document')} label="CPF / CNPJ" dependencies={[n('customer_type')]} rules={[({ getFieldValue }) => ({
                            validator: (_r, v) => { const e = errosDoClienteFiscal({ customer_type: getFieldValue(n('customer_type')), document: v }); return e.length ? Promise.reject(e[0]) : Promise.resolve() },
                        })]}>
                            <Input maxLength={18} placeholder="conferido pelos dígitos" />
                        </Form.Item>
                    </Col>
                    <Col xs={24} md={8}><Form.Item name={n('email')} label="E-mail (para o XML e o DANFE)"><Input maxLength={60} /></Form.Item></Col>
                </Row>
            )}
            <Row gutter={12}>
                {(tipoDoCliente ?? tipoVisto) === 'PJ' && (
                    <Col xs={24} md={8}><Form.Item label="Buscar pelo CNPJ (dado público)"><Button icon={<SearchOutlined />} loading={ocupado} onClick={() => void buscarCnpj()}>Preencher razão social e endereço</Button></Form.Item></Col>
                )}
                <Col xs={24} md={8}>
                    <Form.Item name={n('ind_ie_dest')} label="Indicador de IE (para a nota)" tooltip="Pergunta para a NF-e: sem resposta, a nota fica com pendência (não há padrão).">
                        <Select allowClear placeholder="Responda: contribuinte, isento ou não contribuinte" options={OPCOES_DO_INDICADOR_DE_IE} />
                    </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                    <Form.Item name={n('ie')} label="Inscrição estadual" dependencies={[n('state_code'), n('ind_ie_dest')]} rules={[({ getFieldValue }) => ({
                        validator: (_r, v) => {
                            if (!v) return getFieldValue(n('ind_ie_dest')) === 1 ? Promise.reject('O contribuinte (indicador 1) precisa da IE') : Promise.resolve()
                            const x = validarInscricaoEstadual(v, getFieldValue(n('state_code')))
                            return 'motivo' in x ? Promise.reject(x.motivo) : Promise.resolve()
                        },
                    })]}>
                        <Input maxLength={20} placeholder="conferida pela UF" />
                    </Form.Item>
                </Col>
            </Row>
            <Row gutter={12}>
                <Col xs={24} md={6}>
                    <Form.Item label="CEP">
                        <Space.Compact style={{ width: '100%' }}>
                            <Form.Item name={n('cep')} noStyle><Input maxLength={9} placeholder="00000-000" /></Form.Item>
                            <Button icon={<SearchOutlined />} loading={ocupado} onClick={() => void buscarCep()} aria-label="Buscar o CEP">Buscar</Button>
                        </Space.Compact>
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}><Form.Item name={n('street')} label="Logradouro"><Input maxLength={60} /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item name={n('number')} label="Número"><Input maxLength={60} /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item name={n('complement')} label="Complemento"><Input maxLength={60} /></Form.Item></Col>
                <Col xs={24} md={6}><Form.Item name={n('neighborhood')} label="Bairro"><Input maxLength={60} /></Form.Item></Col>
                <Col xs={24} md={6}><Form.Item name={n('city')} label="Município"><Input maxLength={60} /></Form.Item></Col>
                <Col xs={8} md={2}><Form.Item name={n('state_code')} label="UF" normalize={(v: string) => (v ?? '').toUpperCase()}><Input maxLength={2} /></Form.Item></Col>
                <Col xs={16} md={4}>
                    <Form.Item name={n('codigo_municipio_ibge')} label="Código IBGE" dependencies={[n('state_code')]} rules={[({ getFieldValue }) => ({
                        validator: (_r, v) => { if (!v) return Promise.resolve(); const m = ibgeDaUf(String(v), getFieldValue(n('state_code')), 'do cliente'); return m ? Promise.reject(m) : Promise.resolve() },
                    })]}>
                        <Input maxLength={7} placeholder="pela busca do CEP" />
                    </Form.Item>
                </Col>
            </Row>
        </>
    )
}
