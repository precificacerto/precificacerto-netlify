/**
 * O POP-UP "ADICIONAR ITEM" do orçamento I.A. (dono do produto, 07/12/2026): tipologia, largura, altura, quantidade e as variáveis que compõem a
 * esquadria, de qualquer família (PVC, alumínio, portas internas). O item entra na lista da página e é gravado pelo Salvar, como os demais.
 * As tipologias e as variáveis vêm do motor da família (`/api/atendimentos-ia/orcamentos/[id]/tipologias`); variável em branco não se grava.
 */
import { useEffect, useMemo, useState } from 'react'
import { Alert, Form, Input, InputNumber, Modal, Select, Spin, Typography } from 'antd'
import type { TipologiaDoPopup, VariavelDoPopup } from '@/lib/atendimentos-ia/item-manual-do-orcamento'

export type ItemManual = {
    tipologia: string; familia: string; largura_mm: number; altura_mm: number; quantidade: number
    cor_perfil: string | null; vidro: string | null; obs: string | null; escolhas: Record<string, number>
}

/** Monta o item do pop-up, ou as recusas que impedem. Pura: o teste a exercita sem a tela. */
export function itemDoPopup(v: {
    tipologia?: string; familia?: string; largura?: number | null; altura?: number | null; quantidade?: number | null
    cor?: string; vidro?: string; obs?: string; variaveis?: Record<string, number | null | undefined>
}): ItemManual | { recusas: string[] } {
    const recusas: string[] = []
    if (!v.tipologia || !v.familia) recusas.push('Escolha a tipologia.')
    const inteiro = (n: number | null | undefined) => typeof n === 'number' && Number.isInteger(n) && n >= 1
    if (!inteiro(v.largura)) recusas.push('Largura (mm): informe um número inteiro maior que zero.')
    if (!inteiro(v.altura)) recusas.push('Altura (mm): informe um número inteiro maior que zero.')
    if (!inteiro(v.quantidade)) recusas.push('Quantidade: informe um número inteiro maior que zero.')
    if (recusas.length) return { recusas }
    const escolhas: Record<string, number> = {}
    for (const [k, n] of Object.entries(v.variaveis ?? {})) if (typeof n === 'number' && Number.isInteger(n) && n >= 1) escolhas[k] = n
    const t = (s?: string) => (s && s.trim() !== '' ? s.trim() : null)
    return {
        tipologia: v.tipologia as string, familia: v.familia as string, largura_mm: v.largura as number, altura_mm: v.altura as number,
        quantidade: v.quantidade as number, cor_perfil: t(v.cor), vidro: t(v.vidro), obs: t(v.obs), escolhas,
    }
}

export function ItemManualDoOrcamento({ orcamentoId, aberto, aoCancelar, aoAdicionar }: {
    orcamentoId: string; aberto: boolean; aoCancelar: () => void; aoAdicionar: (item: ItemManual) => void
}) {
    const [tipologias, setTipologias] = useState<TipologiaDoPopup[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [codigo, setCodigo] = useState<string | undefined>()
    const [familia, setFamilia] = useState<string | undefined>()
    const [variaveis, setVariaveis] = useState<VariavelDoPopup[] | null>(null)
    const [valores, setValores] = useState<Record<string, number | null | undefined>>({})
    const [largura, setLargura] = useState<number | null>(null)
    const [altura, setAltura] = useState<number | null>(null)
    const [quantidade, setQuantidade] = useState<number | null>(1)
    const [cor, setCor] = useState('')
    const [vidro, setVidro] = useState('')
    const [obs, setObs] = useState('')
    const [recusas, setRecusas] = useState<string[]>([])

    useEffect(() => {
        if (!aberto) return
        setCodigo(undefined); setFamilia(undefined); setVariaveis(null); setValores({}); setLargura(null); setAltura(null); setQuantidade(1)
        setCor(''); setVidro(''); setObs(''); setRecusas([]); setErro(null); setTipologias(null)
        void (async () => {
            const r = await fetch(`/api/atendimentos-ia/orcamentos/${orcamentoId}/tipologias`)
            const corpo = (await r.json().catch(() => ({}))) as { tipologias?: TipologiaDoPopup[]; error?: string }
            if (!r.ok || !corpo.tipologias) return setErro(corpo.error ?? 'Não foi possível ler as tipologias do motor.')
            setTipologias(corpo.tipologias)
        })()
    }, [aberto, orcamentoId])

    useEffect(() => {
        if (!codigo || !familia) return
        setVariaveis(null); setValores({})
        void (async () => {
            const r = await fetch(`/api/atendimentos-ia/orcamentos/${orcamentoId}/tipologias?familia=${encodeURIComponent(familia)}&tipologia=${encodeURIComponent(codigo)}`)
            const corpo = (await r.json().catch(() => ({}))) as { variaveis?: VariavelDoPopup[]; error?: string }
            if (!r.ok || !corpo.variaveis) { setVariaveis([]); return setErro(corpo.error ?? 'Não foi possível ler as variáveis da tipologia.') }
            setErro(null)
            setVariaveis(corpo.variaveis)
        })()
    }, [codigo, familia, orcamentoId])

    const opcoesDaTipologia = useMemo(() => (tipologias ?? []).map((t) => ({
        value: `${t.familia}|${t.tipologia}`, label: `${t.tipologia}${t.descricao ? ` — ${t.descricao}` : ''}${(tipologias ?? []).some((o) => o.tipologia === t.tipologia && o.familia !== t.familia) ? ` (${t.rotulo})` : ''}`,
    })), [tipologias])

    function confirmar() {
        const r = itemDoPopup({ tipologia: codigo, familia, largura, altura, quantidade, cor, vidro, obs, variaveis: valores })
        if ('recusas' in r) return setRecusas(r.recusas)
        setRecusas([])
        aoAdicionar(r)
    }

    return (
        <Modal open={aberto} title="Adicionar item" okText="Adicionar" cancelText="Cancelar" onOk={confirmar} onCancel={aoCancelar} destroyOnHidden data-popup-item-manual="" width={640}>
            {erro && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={erro} />}
            {tipologias === null && !erro ? <Spin /> : (
                <Form layout="vertical">
                    <Form.Item label="Tipologia" required>
                        <Select showSearch placeholder="Escolha a tipologia" options={opcoesDaTipologia} value={familia && codigo ? `${familia}|${codigo}` : undefined}
                            optionFilterProp="label" onChange={(v: string) => { const [f, ...t] = v.split('|'); setFamilia(f); setCodigo(t.join('|')) }} />
                    </Form.Item>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        <Form.Item label="Largura (mm)" required><InputNumber min={1} precision={0} value={largura} onChange={(n) => setLargura(typeof n === 'number' ? n : null)} style={{ width: 150 }} /></Form.Item>
                        <Form.Item label="Altura (mm)" required><InputNumber min={1} precision={0} value={altura} onChange={(n) => setAltura(typeof n === 'number' ? n : null)} style={{ width: 150 }} /></Form.Item>
                        <Form.Item label="Quantidade" required><InputNumber min={1} precision={0} value={quantidade} onChange={(n) => setQuantidade(typeof n === 'number' ? n : null)} style={{ width: 120 }} /></Form.Item>
                    </div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        <Form.Item label="Cor do perfil"><Input value={cor} onChange={(e) => setCor(e.target.value)} style={{ width: 200 }} /></Form.Item>
                        <Form.Item label="Vidro"><Input value={vidro} onChange={(e) => setVidro(e.target.value)} style={{ width: 200 }} /></Form.Item>
                    </div>
                    {codigo && variaveis === null && <Spin size="small" />}
                    {variaveis && variaveis.length > 0 && (
                        <div data-variaveis-do-item="">
                            <Typography.Text strong>Variáveis da tipologia</Typography.Text>
                            <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>Em branco, vale o padrão do motor; sem padrão, o cálculo avisa o que falta.</Typography.Paragraph>
                            {variaveis.map((v) => (
                                <Form.Item key={v.variavel} label={v.descricao} data-variavel={v.variavel}>
                                    {v.opcoes
                                        ? <Select allowClear placeholder={v.tem_padrao ? 'Padrão do motor' : 'Escolha'} value={valores[v.variavel] ?? undefined}
                                            options={v.opcoes.map((o) => ({ value: o.valor, label: o.rotulo }))} onChange={(n: number | undefined) => setValores((x) => ({ ...x, [v.variavel]: n ?? null }))} />
                                        : <InputNumber min={1} precision={0} value={valores[v.variavel] ?? null} onChange={(n) => setValores((x) => ({ ...x, [v.variavel]: n }))} style={{ width: 160 }} />}
                                </Form.Item>
                            ))}
                        </div>
                    )}
                    <Form.Item label="Observação"><Input.TextArea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></Form.Item>
                    {recusas.length > 0 && <Alert type="warning" showIcon data-recusas-do-popup="" message={recusas.join(' ')} />}
                </Form>
            )}
        </Modal>
    )
}
