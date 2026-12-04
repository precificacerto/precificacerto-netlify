/**
 * O TEXTO DO FIM DA PROPOSTA na família e na tipologia (dono do produto, 04/12/2026). Sem `tipologia`: o texto da família — começa com o padrão do
 * super admin, copiado, e a empresa altera ("Voltar ao padrão" copia de novo). Com `tipologia`: o texto só daquela tipologia, que sai depois do da
 * família quando ela está no orçamento. Grava pela rota da empresa (`/api/atendimentos-ia/familia/proposta`).
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Input, Space, Tag, Typography } from 'antd'

export const ROTA_DO_TEXTO_DA_PROPOSTA = '/api/atendimentos-ia/familia/proposta'
export const LIMITE_DO_TEXTO_DA_PROPOSTA = 3000
type Lido = { pendente: boolean; padrao: string | null; linhas: Array<{ familia: string; tipologia: string | null; texto: string | null }> }

export function TextoDaProposta({ familia, tipologia = null }: { familia: string; tipologia?: string | null }) {
    const [lido, setLido] = useState<Lido | null>(null)
    const [texto, setTexto] = useState('')
    const [erro, setErro] = useState<string | null>(null)
    const [salvando, setSalvando] = useState(false)
    const linha = lido?.linhas.find((l) => l.familia === familia && l.tipologia === tipologia) ?? null
    // o que vale hoje: a linha; sem linha, na família, o padrão do super admin; na tipologia, nada
    const vigente = linha ? linha.texto ?? '' : tipologia === null ? lido?.padrao ?? '' : ''
    const carregar = useCallback(async () => {
        try {
            const r = await fetch(ROTA_DO_TEXTO_DA_PROPOSTA)
            const c = (await r.json().catch(() => ({}))) as Lido & { error?: string }
            if (!r.ok) { setErro(c.error ?? 'Não foi possível ler o texto da proposta.'); return }
            setLido(c); setErro(null)
        } catch { setErro('Não foi possível ler o texto da proposta.') }
    }, [])
    useEffect(() => { void carregar() }, [carregar])
    useEffect(() => { setTexto(vigente) }, [vigente])

    const gravar = async (valor: string) => {
        setSalvando(true); setErro(null)
        try {
            const r = await fetch(ROTA_DO_TEXTO_DA_PROPOSTA, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ familia, tipologia, texto: valor.trim() === '' ? null : valor }) })
            const c = (await r.json().catch(() => ({}))) as { error?: string }
            if (!r.ok) { setErro(c.error ?? 'O texto não foi gravado.'); return }
            await carregar()
        } catch { setErro('O texto não foi gravado.') } finally { setSalvando(false) }
    }

    if (lido?.pendente) return <Alert type="info" showIcon message="O texto da proposta por família entra quando a migração 20261204000500 for aplicada. Até lá, vale o texto do super admin." />
    const tamanho = texto.trim().length
    return (
        <Space direction="vertical" size={6} style={{ width: '100%' }} data-texto-da-proposta={tipologia ?? familia}>
            <Space wrap size={6}>
                <Typography.Text strong>{tipologia ? `Observações desta tipologia na proposta (${tipologia})` : 'Observações da proposta (padrão da família)'}</Typography.Text>
                {tipologia === null && lido && (linha ? <Tag color="orange">alterado pela empresa</Tag> : <Tag>padrão do super admin</Tag>)}
            </Space>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {tipologia ? 'Sai no fim da proposta, depois do texto da família, quando a tipologia estiver no orçamento.' : 'Sai no fim de toda proposta desta família. Diga com clareza o arremate: guarnição é o arremate interno; arremate chato, o externo.'}
            </Typography.Text>
            <Input.TextArea aria-label={tipologia ? `Observações da tipologia ${tipologia}` : `Observações da família ${familia}`} autoSize={{ minRows: tipologia ? 3 : 6, maxRows: 24 }}
                value={texto} onChange={(e) => setTexto(e.target.value)} status={tamanho > LIMITE_DO_TEXTO_DA_PROPOSTA ? 'error' : undefined} />
            <Space wrap>
                <Button type="primary" loading={salvando} disabled={texto === vigente || tamanho > LIMITE_DO_TEXTO_DA_PROPOSTA} onClick={() => { void gravar(texto) }} data-gravar-texto-da-proposta="">Salvar</Button>
                {tipologia === null && lido?.padrao && <Button disabled={salvando || vigente === lido.padrao} onClick={() => { void gravar(lido.padrao ?? '') }}>Voltar ao padrão do super admin</Button>}
                <Typography.Text type={tamanho > LIMITE_DO_TEXTO_DA_PROPOSTA ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>{tamanho.toLocaleString('pt-BR')} / {LIMITE_DO_TEXTO_DA_PROPOSTA.toLocaleString('pt-BR')}</Typography.Text>
            </Space>
            {erro && <Alert type="error" showIcon message={erro} />}
        </Space>
    )
}
