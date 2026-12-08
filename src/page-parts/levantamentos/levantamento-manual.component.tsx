/**
 * A JANELA DO LEVANTAMENTO MANUAL (dono do produto, 04/12/2026): o botão "Novo levantamento manual" nos Levantamentos abre a janela; nela, o cliente,
 * o vendedor (escolhido entre os liberados no orquestrador) e as esquadrias — a tipologia (do motor das famílias da empresa, com a família e os
 * limites), a largura, a altura, a quantidade, a cor, o vidro e as variáveis da tipologia. Salvar grava o levantamento; o cálculo é no botão
 * "Calcular e precificar" da lista (a travessia manual). Quem confere tudo é o servidor: a tela só mostra o que ele recusa, nomeado.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Input, InputNumber, Modal, Select, Space, Typography } from 'antd'
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'

import { faixaDaMedida, type ContextoDoLevantamentoManual, type TipologiaManual } from '@/lib/atendimentos-ia/levantamento-manual'

export const URL_DO_MANUAL = '/api/atendimentos-ia/levantamentos/manual'
type Esquadria = {
    chave: string; tipologia: string | null; familia: string | null; largura_mm: number | null; altura_mm: number | null; quantidade: number | null
    cor_perfil: string; vidro: string; escolhas: Record<string, number | null>
}
const nova = (cor: string | null): Esquadria => ({ chave: Math.random().toString(36).slice(2), tipologia: null, familia: null, largura_mm: null, altura_mm: null, quantidade: 1, cor_perfil: cor ?? '', vidro: '', escolhas: {} })
const chaveDaTipologia = (t: Pick<TipologiaManual, 'tipologia' | 'familia'>) => `${t.familia}|${t.tipologia}`

export type GravadoManual = { id: string; numero: number; estado: string; pendencias: string | null }

export function LevantamentoManual({ onGravado }: { onGravado: (g: GravadoManual) => void }) {
    const [aberto, setAberto] = useState(false)
    const [ctx, setCtx] = useState<ContextoDoLevantamentoManual | null>(null)
    const [erroDoContexto, setErroDoContexto] = useState<string | null>(null)
    const [nome, setNome] = useState('')
    const [remetente, setRemetente] = useState<string | undefined>()
    const [esquadrias, setEsquadrias] = useState<Esquadria[]>([])
    const [erros, setErros] = useState<string[]>([])
    const [gravando, setGravando] = useState(false)

    useEffect(() => {
        if (!aberto || ctx) return
        fetch(URL_DO_MANUAL).then(async (r) => {
            const corpo = (await r.json().catch(() => ({}))) as ContextoDoLevantamentoManual & { error?: string }
            if (!r.ok) { setErroDoContexto(corpo.error ?? 'Não foi possível ler as tipologias da empresa.'); return }
            setCtx(corpo); setEsquadrias([nova(corpo.corPadrao)])
        }).catch(() => setErroDoContexto('Não foi possível ler as tipologias da empresa.'))
    }, [aberto, ctx])

    const porChave = useMemo(() => new Map((ctx?.tipologias ?? []).map((t) => [chaveDaTipologia(t), t])), [ctx])
    const variasFamilias = useMemo(() => new Set((ctx?.tipologias ?? []).map((t) => t.familia)).size > 1, [ctx])
    const opcoesDeTipologia = useMemo(() => (ctx?.tipologias ?? []).map((t) => ({
        value: chaveDaTipologia(t),
        label: `${t.tipologia} — ${t.descricao ?? 'sem descrição'}${variasFamilias ? ` (${t.rotulo})` : ''}`,
    })), [ctx, variasFamilias])
    const mudar = (chave: string, m: Partial<Esquadria>) => setEsquadrias((l) => l.map((e) => (e.chave === chave ? { ...e, ...m } : e)))

    const fechar = () => { setAberto(false); setErros([]); setNome(''); setRemetente(undefined); setEsquadrias(ctx ? [nova(ctx.corPadrao)] : []) }
    const salvar = async () => {
        setErros([]); setGravando(true)
        try {
            const r = await fetch(URL_DO_MANUAL, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nome, remetente_id: remetente ?? null,
                    itens: esquadrias.map((e) => ({
                        tipologia: e.tipologia, familia: e.familia, largura_mm: e.largura_mm, altura_mm: e.altura_mm, quantidade: e.quantidade,
                        cor_perfil: e.cor_perfil, vidro: e.vidro,
                        escolhas: Object.fromEntries(Object.entries(e.escolhas).filter(([, v]) => v !== null)),
                    })),
                }),
            })
            const corpo = (await r.json().catch(() => ({}))) as GravadoManual & { error?: string; erros?: string[] }
            if (!r.ok) { setErros(corpo.erros?.length ? corpo.erros : [corpo.error ?? 'O levantamento não foi gravado.']); return }
            onGravado(corpo); fechar()
        } catch {
            setErros(['O levantamento não foi gravado.'])
        } finally {
            setGravando(false)
        }
    }

    return (
        <>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setAberto(true)} data-novo-levantamento-manual="">Novo levantamento manual</Button>
            <Modal open={aberto} title="Novo levantamento manual" width={900} onCancel={fechar} destroyOnClose
                footer={[<Button key="c" onClick={fechar}>Cancelar</Button>, <Button key="s" type="primary" loading={gravando} disabled={!ctx} onClick={() => { void salvar() }} data-salvar-manual="">Salvar levantamento</Button>]}>
                {erroDoContexto && <Alert type="error" showIcon message={erroDoContexto} />}
                {!ctx && !erroDoContexto && <Typography.Text type="secondary">Carregando as tipologias…</Typography.Text>}
                {ctx && (
                    <Space direction="vertical" size={12} style={{ width: '100%' }} data-janela-manual="">
                        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))' }}>
                            <div><Typography.Text strong>Cliente</Typography.Text><Input aria-label="Cliente" data-campo-manual="nome" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} placeholder="Nome do cliente" /></div>
                            <div>
                                <Typography.Text strong>Vendedor</Typography.Text>
                                <Select aria-label="Vendedor" data-campo-manual="vendedor" style={{ width: '100%' }} value={remetente} onChange={setRemetente} placeholder="Escolha o vendedor"
                                    options={ctx.vendedores.map((v) => ({ value: v.remetente_id, label: v.nome }))}
                                    notFoundContent="Ninguém liberado no orquestrador (Conectividade I.A.)" />
                            </div>
                        </div>
                        {esquadrias.map((e, i) => {
                            const t = e.tipologia && e.familia ? porChave.get(`${e.familia}|${e.tipologia}`) ?? null : null
                            return (
                                <Card key={e.chave} size="small" data-esquadria-manual={i + 1} title={`Item ${i + 1}`}
                                    extra={esquadrias.length > 1 ? <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label={`Tirar o item ${i + 1}`} onClick={() => setEsquadrias((l) => l.filter((x) => x.chave !== e.chave))} /> : null}>
                                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                                        <Select showSearch optionFilterProp="label" aria-label={`Tipologia do item ${i + 1}`} style={{ width: '100%' }} placeholder="Tipologia"
                                            value={t ? chaveDaTipologia(t) : undefined} options={opcoesDeTipologia}
                                            onChange={(v: string) => { const x = porChave.get(v); if (x) mudar(e.chave, { tipologia: x.tipologia, familia: x.familia, escolhas: {} }) }} />
                                        <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))' }}>
                                            <div><Typography.Text type="secondary">Largura (mm)</Typography.Text>
                                                <InputNumber aria-label={`Largura do item ${i + 1}`} style={{ width: '100%' }} min={1} precision={0} value={e.largura_mm} onChange={(v) => mudar(e.chave, { largura_mm: v ?? null })} />
                                                {t && faixaDaMedida(t.larg_min_mm, t.larg_max_mm) && <Typography.Text type="secondary" style={{ fontSize: 11 }}>{faixaDaMedida(t.larg_min_mm, t.larg_max_mm)}</Typography.Text>}</div>
                                            <div><Typography.Text type="secondary">Altura (mm)</Typography.Text>
                                                <InputNumber aria-label={`Altura do item ${i + 1}`} style={{ width: '100%' }} min={1} precision={0} value={e.altura_mm} onChange={(v) => mudar(e.chave, { altura_mm: v ?? null })} />
                                                {t && faixaDaMedida(t.alt_min_mm, t.alt_max_mm) && <Typography.Text type="secondary" style={{ fontSize: 11 }}>{faixaDaMedida(t.alt_min_mm, t.alt_max_mm)}</Typography.Text>}</div>
                                            <div><Typography.Text type="secondary">Quantidade</Typography.Text>
                                                <InputNumber aria-label={`Quantidade do item ${i + 1}`} style={{ width: '100%' }} min={1} precision={0} value={e.quantidade} onChange={(v) => mudar(e.chave, { quantidade: v ?? null })} /></div>
                                            <div><Typography.Text type="secondary">Cor do perfil</Typography.Text>
                                                {ctx.cores.length > 0
                                                    ? <Select aria-label={`Cor do item ${i + 1}`} style={{ width: '100%' }} value={e.cor_perfil || undefined} onChange={(v: string) => mudar(e.chave, { cor_perfil: v })} options={ctx.cores.map((c) => ({ value: c, label: c }))} />
                                                    : <Input aria-label={`Cor do item ${i + 1}`} value={e.cor_perfil} onChange={(ev) => mudar(e.chave, { cor_perfil: ev.target.value })} />}</div>
                                            <div><Typography.Text type="secondary">Vidro</Typography.Text>
                                                <Input aria-label={`Vidro do item ${i + 1}`} value={e.vidro} placeholder="vazio: o padrão da empresa" onChange={(ev) => mudar(e.chave, { vidro: ev.target.value })} /></div>
                                        </div>
                                        {t && t.variaveis.length > 0 && (
                                            <div data-variaveis-manual="">
                                                <Typography.Text strong>Variáveis</Typography.Text>
                                                <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 14rem), 1fr))', marginTop: 4 }}>
                                                    {t.variaveis.map((v) => (
                                                        <div key={v.variavel}>
                                                            <Typography.Text type="secondary">{v.descricao ?? v.variavel} ({v.variavel})</Typography.Text>
                                                            {v.opcoes
                                                                ? <Select allowClear aria-label={`${v.variavel} do item ${i + 1}`} style={{ width: '100%' }} value={e.escolhas[v.variavel] ?? undefined} placeholder="não definido"
                                                                    options={v.opcoes.map((o) => ({ value: o.valor, label: `${o.valor} = ${o.rotulo}` }))}
                                                                    onChange={(x: number | undefined) => mudar(e.chave, { escolhas: { ...e.escolhas, [v.variavel]: x ?? null } })} />
                                                                : <InputNumber aria-label={`${v.variavel} do item ${i + 1}`} style={{ width: '100%' }} value={e.escolhas[v.variavel] ?? null} placeholder="não definido"
                                                                    onChange={(x) => mudar(e.chave, { escolhas: { ...e.escolhas, [v.variavel]: x ?? null } })} />}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </Space>
                                </Card>
                            )
                        })}
                        <Button icon={<PlusOutlined />} onClick={() => setEsquadrias((l) => [...l, nova(ctx.corPadrao)])} data-acrescentar-esquadria="">Acrescentar item</Button>
                        {erros.length > 0 && <Alert type="error" showIcon data-erros-manual="" message="O levantamento não foi gravado" description={<ul style={{ margin: 0, paddingLeft: 18 }}>{erros.map((x) => <li key={x}>{x}</li>)}</ul>} />}
                    </Space>
                )}
            </Modal>
        </>
    )
}
