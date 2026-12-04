/**
 * /atendimentos-ia/levantamentos-ia — os LEVANTAMENTOS I.A. (dono do produto, 11/11/2026), a primeira das três seções de Agentes I.A.: a lista
 * dos levantamentos que a conversa gerou na empresa, do mais novo ao mais antigo, com o ARQUIVO de cada um (a mesma folha que a conversa envia,
 * aberta numa aba nova).
 *
 * 04/12/2026 (dono do produto): o botão "Novo levantamento manual" abre a janela que GRAVA um levantamento escolhendo tipologia, medidas e
 * variáveis (`LevantamentoManual`); e o levantamento COMPLETO ganha "Calcular e precificar" — a mesma travessia manual da Precificação I.A.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, Spin, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { CalculatorOutlined, FilePdfOutlined } from '@ant-design/icons'
import Link from 'next/link'

import { Layout } from '@/components/layout/layout.component'
import { PAGE_TITLES } from '@/constants/page-titles'
import { ROTULO_DO_ESTADO, type LinhaDoLevantamento } from '@/lib/atendimentos-ia/levantamentos-ia-tela'
import { ROUTES } from '@/constants/routes'
import { LevantamentoManual, type GravadoManual } from '@/page-parts/levantamentos/levantamento-manual.component'

type Estado =
    | { tipo: 'carregando' }
    | { tipo: 'desligada' }
    | { tipo: 'sem-permissao' }
    | { tipo: 'erro'; mensagem: string }
    | { tipo: 'pronto'; levantamentos: LinhaDoLevantamento[] }

export const TEXTO_DA_LISTA_VAZIA = 'Nenhum levantamento ainda. Os levantamentos que o agente gera na conversa aparecem nesta lista.'
export const urlDoArquivo = (id: string) => `/api/atendimentos-ia/levantamentos/${id}/arquivo`
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const LevantamentosIA: React.FC = () => {
    const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })
    const carregar = useCallback(async () => {
        try {
            const r = await fetch('/api/atendimentos-ia/levantamentos')
            const corpo = (await r.json().catch(() => ({}))) as Record<string, unknown>
            if (r.status === 404) return setEstado({ tipo: 'desligada' })
            if (r.status === 403) return setEstado({ tipo: 'sem-permissao' })
            if (!r.ok) return setEstado({ tipo: 'erro', mensagem: String(corpo.error ?? 'Não foi possível ler os levantamentos.') })
            setEstado({ tipo: 'pronto', levantamentos: (corpo.levantamentos ?? []) as LinhaDoLevantamento[] })
        } catch {
            setEstado({ tipo: 'erro', mensagem: 'Não foi possível ler os levantamentos.' })
        }
    }, [])
    useEffect(() => { void carregar() }, [carregar])
    const [aviso, setAviso] = useState<{ tipo: 'success' | 'error' | 'info'; linhas: string[] } | null>(null)
    const [precificando, setPrecificando] = useState<string | null>(null)
    const gravado = (g: GravadoManual) => {
        setAviso(g.estado === 'COMPLETO'
            ? { tipo: 'success', linhas: [`Levantamento ${g.numero} gravado e completo. Use "Calcular e precificar" para gerar a precificação.`] }
            : { tipo: 'info', linhas: [`Levantamento ${g.numero} gravado em montagem: falta definir o que segue antes de calcular.`, ...(g.pendencias ? g.pendencias.split('\n') : [])] })
        void carregar()
    }
    // "Calcular e precificar" (04/12/2026): a travessia manual que já existe, do levantamento escolhido — como o "sim" do WhatsApp
    const precificar = async (l: LinhaDoLevantamento) => {
        setPrecificando(l.id); setAviso(null)
        try {
            const r = await fetch('/api/atendimentos-ia/orcamentos/atravessar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ levantamento_id: l.id }) })
            const corpo = (await r.json().catch(() => ({}))) as { error?: string; recusas?: string[]; orcamentos?: Array<{ orcamento: { numero_exibido: string } }>; orcamento?: { numero_exibido: string } }
            if (r.ok) setAviso({ tipo: 'success', linhas: [`Levantamento ${l.numero}: precificação gerada — ${(corpo.orcamentos ?? []).map((o) => o.orcamento.numero_exibido).join(', ')}. Veja em Precificação.`] })
            else if (r.status === 409) setAviso({ tipo: 'info', linhas: [corpo.error ?? `O levantamento ${l.numero} já foi precificado${corpo.orcamento ? ` (${corpo.orcamento.numero_exibido})` : ''}.`] })
            else setAviso({ tipo: 'error', linhas: [corpo.error ?? `O levantamento ${l.numero} não foi precificado.`, ...(corpo.recusas ?? [])] })
        } catch {
            setAviso({ tipo: 'error', linhas: [`O levantamento ${l.numero} não foi precificado.`] })
        } finally {
            setPrecificando(null)
        }
    }

    const colunas: ColumnsType<LinhaDoLevantamento> = [
        { title: 'Nº', dataIndex: 'numero', key: 'numero', width: 80 },
        { title: 'Cliente', dataIndex: 'nome', key: 'nome' },
        { title: 'Estado', dataIndex: 'estado', key: 'estado', width: 140, render: (e: string) => <Tag color={e === 'COMPLETO' ? 'green' : 'default'} data-estado-do-levantamento={e}>{ROTULO_DO_ESTADO[e] ?? e}</Tag> },
        { title: 'Vendedor', dataIndex: 'vendedor_nome', key: 'vendedor', width: 200, render: (v: string | null) => v ?? '—' },
        { title: 'Criado em', dataIndex: 'criado_em', key: 'criado_em', width: 160, render: (v: string) => quando(v) },
        {
            title: 'Arquivo', key: 'arquivo', width: 120, align: 'center',
            render: (_: unknown, l: LinhaDoLevantamento) => (
                <Button type="link" size="small" icon={<FilePdfOutlined />} href={urlDoArquivo(l.id)} target="_blank" rel="noopener noreferrer" aria-label={`Abrir o arquivo do levantamento ${l.numero}`}>Abrir</Button>
            ),
        },
        {
            title: 'Precificação', key: 'precificar', width: 170, align: 'center',
            render: (_: unknown, l: LinhaDoLevantamento) => (l.estado === 'COMPLETO'
                ? <Button size="small" icon={<CalculatorOutlined />} loading={precificando === l.id} onClick={() => { void precificar(l) }} data-precificar={l.id}>Calcular e precificar</Button>
                : <Typography.Text type="secondary" style={{ fontSize: 12 }}>completar antes</Typography.Text>),
        },
    ]

    return (
        <Layout title={PAGE_TITLES.LEVANTAMENTOS_IA} subtitle="Agentes I.A.">
            <div data-pagina-dos-levantamentos-ia="" data-estado={estado.tipo}>
                {estado.tipo === 'carregando' && <div style={{ padding: 32, textAlign: 'center' }}><Spin /></div>}
                {estado.tipo === 'desligada' && <Alert type="info" showIcon message="O Atendimentos I.A. não está ligado nesta conta." />}
                {estado.tipo === 'sem-permissao' && <Alert type="warning" showIcon message="Você não tem permissão para ver os Levantamentos I.A." />}
                {estado.tipo === 'erro' && <Alert type="error" showIcon message={estado.mensagem} />}
                {estado.tipo === 'pronto' && (
                    <div style={{ marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                        <LevantamentoManual onGravado={gravado} />
                        <Link href={ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}>Ir para a Precificação</Link>
                    </div>
                )}
                {aviso && <Alert style={{ marginBottom: 12 }} type={aviso.tipo} showIcon closable onClose={() => setAviso(null)} data-aviso-dos-levantamentos=""
                    message={aviso.linhas[0]} description={aviso.linhas.length > 1 ? <ul style={{ margin: 0, paddingLeft: 18 }}>{aviso.linhas.slice(1).map((x) => <li key={x}>{x}</li>)}</ul> : undefined} />}
                {estado.tipo === 'pronto' && (
                    <Card size="small">
                        <Table rowKey="id" columns={colunas} dataSource={estado.levantamentos} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 930 }}
                            locale={{ emptyText: <Typography.Text type="secondary">{TEXTO_DA_LISTA_VAZIA}</Typography.Text> }} />
                    </Card>
                )}
            </div>
        </Layout>
    )
}

export default LevantamentosIA
