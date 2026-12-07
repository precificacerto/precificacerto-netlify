/**
 * O DICIONARIO DO AGENTE (pedido 0060), uma tela so para os dois escopos: o GERAL (Super Admin > Catalogo > aba Dicionario) e o da EMPRESA (Conectividade I.A. >
 * aba Dicionario, desde 07/12/2026; antes em Configuracoes). Lista, busca, inclui, edita e DESATIVA (nunca apaga). A referencia vem sempre de uma lista do catalogo — nunca digitada. O escopo e das rotas.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Input, Modal, Select, Space, Switch, Table, Tag, Typography, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { chamarRota } from '@/page-parts/atendimentos-ia/api'
import { TIPOS_DO_DICIONARIO, ROTULO_DO_TIPO, LIMITE_DA_EXPRESSAO, type LinhaDoDicionario, type TipoDoDicionario } from '@/utils/atendimentos-ia-dicionario'

export const ROTAS_DO_DICIONARIO = {
    geral: '/api/super-admin/atendimentos-ia/dicionario',
    empresa: '/api/atendimentos-ia/dicionario',
} as const
export const SEM_LINHA_NO_DICIONARIO = 'Nenhuma expressão neste dicionário.'
export const AVISO_DO_DICIONARIO = {
    geral: 'O dicionário geral vale para todas as empresas: a palavra do vendedor e a referência única do catálogo. A da empresa vence a geral.',
    empresa: 'O dicionário da sua empresa: a palavra que o seu vendedor usa e a referência do catálogo. Vence o dicionário geral.',
} as const

type Opcao = { referencia: string; descricao: string | null }
type Edicao = { id: string | null; tipo: TipoDoDicionario; expressao: string; referencia: string }

export function DicionarioDoAgente({ escopo }: { escopo: 'geral' | 'empresa' }) {
    const base = ROTAS_DO_DICIONARIO[escopo]
    const [linhas, setLinhas] = useState<LinhaDoDicionario[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [tipo, setTipo] = useState<TipoDoDicionario | null>(null)
    const [busca, setBusca] = useState('')
    const [edicao, setEdicao] = useState<Edicao | null>(null)
    const [opcoes, setOpcoes] = useState<Opcao[]>([])
    const [erroDoModal, setErroDoModal] = useState<string | null>(null)
    const [salvando, setSalvando] = useState(false)

    const carregar = useCallback(async () => {
        const p = new URLSearchParams()
        if (tipo) p.set('tipo', tipo)
        if (busca.trim()) p.set('q', busca.trim())
        try { setLinhas(await chamarRota<LinhaDoDicionario[]>(`${base}?${p.toString()}`)); setErro(null) }
        catch (e) { setErro(e instanceof Error ? e.message : 'Erro'); setLinhas(null) }
    }, [base, tipo, busca])
    useEffect(() => { void carregar() }, [carregar])

    const tipoEmEdicao = edicao?.tipo ?? null
    useEffect(() => {
        if (tipoEmEdicao === null) return
        let vivo = true
        chamarRota<Opcao[]>(`${base}/referencias?tipo=${tipoEmEdicao}`).then((r) => { if (vivo) setOpcoes(r) }).catch(() => { if (vivo) setOpcoes([]) })
        return () => { vivo = false }
    }, [base, tipoEmEdicao])

    const salvar = async () => {
        if (!edicao) return
        setSalvando(true); setErroDoModal(null)
        try {
            if (edicao.id === null) await chamarRota(base, 'POST', { tipo: edicao.tipo, expressao: edicao.expressao, referencia: edicao.referencia })
            else await chamarRota(`${base}/${edicao.id}`, 'PATCH', { expressao: edicao.expressao, referencia: edicao.referencia })
        } catch (e) { setSalvando(false); setErroDoModal(e instanceof Error ? e.message : 'Erro'); return }
        setSalvando(false); setEdicao(null); void carregar()
    }
    const alternar = async (l: LinhaDoDicionario, ativo: boolean) => {
        try { await chamarRota(`${base}/${l.id}`, 'PATCH', { ativo }) } catch (e) { void message.error(e instanceof Error ? e.message : 'Erro'); return }
        void carregar()
    }

    return (
        <div data-dicionario={escopo}>
            <Typography.Paragraph type="secondary">{AVISO_DO_DICIONARIO[escopo]}</Typography.Paragraph>
            <Space wrap style={{ marginBottom: 12 }}>
                <Select allowClear placeholder="Todos os tipos" style={{ width: 170 }} value={tipo ?? undefined} onChange={(v) => setTipo(v ?? null)}
                    options={TIPOS_DO_DICIONARIO.map((t) => ({ value: t, label: ROTULO_DO_TIPO[t] }))} />
                <Input.Search allowClear placeholder="Buscar palavra ou referência" style={{ width: 260 }} onSearch={setBusca} />
                <Button type="primary" icon={<PlusOutlined />} onClick={() => { setErroDoModal(null); setEdicao({ id: null, tipo: tipo ?? 'VIDRO', expressao: '', referencia: '' }) }}>Incluir</Button>
            </Space>
            {erro && <Alert type="error" showIcon message="Não foi possível ler o dicionário." description={erro} style={{ marginBottom: 12 }} />}
            <Table<LinhaDoDicionario> rowKey="id" size="small" loading={linhas === null && !erro} dataSource={linhas ?? []} pagination={{ pageSize: 25, hideOnSinglePage: true }}
                locale={{ emptyText: SEM_LINHA_NO_DICIONARIO }}
                columns={[
                    { title: 'Tipo', dataIndex: 'tipo', render: (t: TipoDoDicionario) => ROTULO_DO_TIPO[t] },
                    { title: 'O vendedor diz', dataIndex: 'expressao', render: (e: string, l: LinhaDoDicionario) => <>{e}{l.tenant_id !== null && l.criado_por === null && <Tag color="gold" style={{ marginLeft: 8 }} data-aprendida="">aprendida</Tag>}</> },
                    { title: 'Referência', dataIndex: 'referencia' },
                    { title: 'Ativa', render: (_, l) => <Switch checked={l.ativo} onChange={(v) => void alternar(l, v)} aria-label="Ativa" /> },
                    { title: '', align: 'right', render: (_, l) => <Button size="small" onClick={() => { setErroDoModal(null); setEdicao({ id: l.id, tipo: l.tipo, expressao: l.expressao, referencia: l.referencia }) }}>Editar</Button> },
                ]} />
            <Modal open={edicao !== null} title={edicao?.id ? 'Editar expressão' : 'Incluir expressão'} okText="Salvar" cancelText="Cancelar" confirmLoading={salvando}
                onOk={() => void salvar()} onCancel={() => setEdicao(null)} destroyOnClose>
                {edicao && (
                    <Space direction="vertical" style={{ width: '100%' }}>
                        <Select style={{ width: '100%' }} value={edicao.tipo} disabled={edicao.id !== null} onChange={(v) => setEdicao({ ...edicao, tipo: v, referencia: '' })}
                            options={TIPOS_DO_DICIONARIO.map((t) => ({ value: t, label: ROTULO_DO_TIPO[t] }))} />
                        <Input placeholder="O que o vendedor diz (ex.: incolor 6 mm)" maxLength={LIMITE_DA_EXPRESSAO} value={edicao.expressao} onChange={(e) => setEdicao({ ...edicao, expressao: e.target.value })} />
                        <Select showSearch style={{ width: '100%' }} placeholder="Referência do catálogo" value={edicao.referencia || undefined} optionFilterProp="label"
                            onChange={(v) => setEdicao({ ...edicao, referencia: v })}
                            options={opcoes.map((o) => ({ value: o.referencia, label: o.descricao ? `${o.referencia} — ${o.descricao}` : o.referencia }))} />
                        {erroDoModal && <Alert type="error" showIcon message={erroDoModal} />}
                    </Space>
                )}
            </Modal>
        </div>
    )
}
