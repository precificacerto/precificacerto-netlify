/**
 * A aba Atualizações (dono do produto, 22/12/2026): "uma caixinha onde todas as questões do agente deverão estar ali [...] todos os materiais que
 * não tiver preço". Uma linha por pendência: o orçamento, o cliente, o tipo, o código, os itens e a frase. O agente não as diz na conversa.
 */
import React, { useEffect, useState } from 'react'
import { Alert, Card, Spin, Tag, Typography } from 'antd'
import type { Atualizacao } from '@/lib/atendimentos-ia/atualizacoes'

type Estado = { tipo: 'carregando' } | { tipo: 'erro'; mensagem: string } | { tipo: 'pronto'; atualizacoes: Atualizacao[] }
const ROTULO: Record<Atualizacao['tipo'], { texto: string; cor: string }> = {
    falta: { texto: 'Sem preço', cor: 'red' },
    aproximado: { texto: 'Valor aproximado', cor: 'orange' },
}
const itens = (xs: number[]) => (xs.length === 1 ? `item ${xs[0]}` : `itens ${xs.join(', ')}`)
const quando = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')

export function AtualizacoesDoAgente() {
    const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })
    useEffect(() => {
        let vivo = true
        ;(async () => {
            try {
                const r = await fetch('/api/atendimentos-ia/orcamentista/atualizacoes')
                const corpo = (await r.json().catch(() => ({}))) as { atualizacoes?: Atualizacao[]; error?: string }
                if (!vivo) return
                if (!r.ok || !Array.isArray(corpo.atualizacoes)) return setEstado({ tipo: 'erro', mensagem: String(corpo.error ?? 'Não foi possível ler as atualizações.') })
                setEstado({ tipo: 'pronto', atualizacoes: corpo.atualizacoes })
            } catch {
                if (vivo) setEstado({ tipo: 'erro', mensagem: 'Não foi possível ler as atualizações.' })
            }
        })()
        return () => { vivo = false }
    }, [])

    if (estado.tipo === 'carregando') return <div style={{ padding: 32, textAlign: 'center' }}><Spin /></div>
    if (estado.tipo === 'erro') return <Alert type="error" showIcon message={estado.mensagem} />
    if (estado.atualizacoes.length === 0) return <Typography.Text type="secondary" data-atualizacoes-vazia="">Nenhuma atualização pendente.</Typography.Text>
    return (
        <div data-atualizacoes="" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {estado.atualizacoes.map((a) => (
                <Card size="small" key={`${a.orcamentoId}|${a.tipo}|${a.codigo}`} data-atualizacao={a.tipo}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                        <Tag color={ROTULO[a.tipo].cor}>{ROTULO[a.tipo].texto}</Tag>
                        <Typography.Text strong>{a.orcamento}</Typography.Text>
                        {a.cliente && a.cliente !== a.orcamento && <Typography.Text>{a.cliente}</Typography.Text>}
                        <Typography.Text type="secondary">{quando(a.quando)}</Typography.Text>
                    </div>
                    <div style={{ marginTop: 4, overflowWrap: 'anywhere' }}>
                        <Typography.Text code>{a.codigo}</Typography.Text> <Typography.Text type="secondary">({itens(a.itens)})</Typography.Text>
                    </div>
                    <div style={{ marginTop: 4, overflowWrap: 'anywhere' }}><Typography.Text>{a.frase}</Typography.Text></div>
                </Card>
            ))}
        </div>
    )
}
