/**
 * A MÃO DE OBRA PRODUTIVA DA FAMÍLIA (dono do produto, 08/12/2026): "na hora de criar a família, vai ter que escolher qual é a mão de obra produtiva
 * que está vinculada àquele produto". Sem escolha = a principal (gravada como nulo). As opções são as vertentes ativas da empresa (Configurações →
 * Equipe); a arquivada que ainda está vinculada aparece marcada, para a tela não mentir sobre o que está gravado.
 * Só aparece com a migração aplicada (`maos_de_obra` presente na leitura).
 */
import React from 'react'
import { Alert, Select, Space, Typography } from 'antd'
import type { MaoDeObraDaEmpresa } from './arvore'

export const VALOR_DA_PRINCIPAL = '__principal__'
export const ROTULO_PADRAO_DA_PRINCIPAL_NA_FAMILIA = 'Principal'

/** As opções do seletor: a principal primeiro (valor próprio, grava nulo), depois as ativas por ordem; a arquivada só se for a vinculada. Pura. */
export function opcoesDaMaoDeObra(maos: MaoDeObraDaEmpresa[], vinculada: string | null): Array<{ value: string; label: string }> {
    const principal = maos.find((m) => m.principal)
    const outras = maos
        .filter((m) => !m.principal && (!m.arquivada_em || m.id === vinculada))
        .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'))
    return [
        { value: VALOR_DA_PRINCIPAL, label: `${principal?.nome ?? ROTULO_PADRAO_DA_PRINCIPAL_NA_FAMILIA} (principal)` },
        ...outras.map((m) => ({ value: m.id, label: m.arquivada_em ? `${m.nome} (arquivada)` : m.nome })),
    ]
}

/** O valor escolhido na tela vira o que se grava: a principal é nulo. Pura. */
export const maoDeObraParaGravar = (valor: string): string | null => (valor === VALOR_DA_PRINCIPAL ? null : valor)

export function MaoDeObraDaFamilia({ maos, maoDeObraId, travado, aoVincular }: {
    maos: MaoDeObraDaEmpresa[]; maoDeObraId: string | null; travado: boolean; aoVincular: (maoDeObraId: string | null) => Promise<void>
}) {
    const [gravando, setGravando] = React.useState(false)
    const [erro, setErro] = React.useState<string | null>(null)
    async function vincular(valor: string) {
        setGravando(true); setErro(null)
        try { await aoVincular(maoDeObraParaGravar(valor)) } catch (e) { setErro((e as Error).message) } finally { setGravando(false) }
    }
    return (
        <div data-mao-de-obra-da-familia style={{ marginBottom: 12 }}>
            <Space wrap align="center">
                <Typography.Text strong>Mão de obra produtiva:</Typography.Text>
                <Select aria-label="Mão de obra produtiva da família" style={{ minWidth: 260 }} loading={gravando} disabled={travado || gravando}
                    value={maoDeObraId ?? VALOR_DA_PRINCIPAL} onChange={(v) => { void vincular(v) }} options={opcoesDaMaoDeObra(maos, maoDeObraId)} />
            </Space>
            {erro && <div style={{ marginTop: 6 }} data-erro-da-mao-de-obra><Alert type="error" showIcon message="A mão de obra da família não foi salva." description={erro} /></div>}
        </div>
    )
}
