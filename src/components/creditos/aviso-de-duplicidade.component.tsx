/**
 * O AVISO DE POSSÍVEL DUPLICIDADE ao salvar uma despesa manual (dono do produto, 28/12/2026): "Possível duplicidade com …", e três saídas —
 * "Vincular a este" (nada é lançado de novo; o documento informado, se houver, vai para o lançamento que já existe), "Lançar mesmo assim" e
 * "Cancelar" (volta ao formulário). Não bloqueia.
 */
import React from 'react'
import { Alert, Button, Modal, Radio, Space } from 'antd'
import { fraseDaDuplicidade, type PossivelDuplicidade } from '@/utils/creditos/duplicidade'

export type EscolhaDaDuplicidade = { tipo: 'LANCAR' } | { tipo: 'CANCELAR' } | { tipo: 'VINCULAR'; id: string; jaTemDocumento: boolean }

export function AvisoDeDuplicidade({ possiveis, temDocumento, onEscolher }: {
    possiveis: PossivelDuplicidade[] | null; temDocumento: boolean; onEscolher: (e: EscolhaDaDuplicidade) => void
}) {
    const [escolhido, setEscolhido] = React.useState<string | null>(null)
    React.useEffect(() => { setEscolhido(possiveis?.[0]?.id ?? null) }, [possiveis])
    const alvo = possiveis?.find((p) => p.id === escolhido) ?? null
    return (
        <Modal title="Possível duplicidade" open={!!possiveis?.length} onCancel={() => onEscolher({ tipo: 'CANCELAR' })} width={720}
            footer={[
                <Button key="c" onClick={() => onEscolher({ tipo: 'CANCELAR' })}>Cancelar</Button>,
                <Button key="l" onClick={() => onEscolher({ tipo: 'LANCAR' })}>Lançar mesmo assim</Button>,
                <Button key="v" type="primary" disabled={!alvo} onClick={() => alvo && onEscolher({ tipo: 'VINCULAR', id: alvo.id, jaTemDocumento: !!alvo.referencia })}>Vincular a este</Button>,
            ]}>
            <Space direction="vertical" style={{ width: '100%' }}>
                <Alert type="warning" showIcon message="Já existe despesa parecida no Fluxo de Caixa (mesmo valor, data próxima). Confira antes de lançar de novo." />
                <Radio.Group value={escolhido} onChange={(e) => setEscolhido(e.target.value)} style={{ display: 'grid', gap: 8 }}>
                    {(possiveis ?? []).map((p) => <Radio key={p.id} value={p.id}><span data-testid="duplicidade">{fraseDaDuplicidade(p)}</span></Radio>)}
                </Radio.Group>
                {alvo && (
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>
                        &quot;Vincular a este&quot; não lança nada de novo{temDocumento && !alvo.referencia ? ': o documento informado vai para o lançamento escolhido.' : alvo.referencia ? ': o lançamento escolhido já tem documento.' : '.'}
                    </div>
                )}
            </Space>
        </Modal>
    )
}
