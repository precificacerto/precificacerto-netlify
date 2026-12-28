/**
 * O PASSO "CONDIÇÃO DE PAGAMENTO" do aceite da nota de compra (dono do produto, 28/12/2026: "o arquivo precisa de uma confirmação, um ACEITE
 * de entrada, e pode gerar um pop-up para inserir a condição de pagamento acordada, com os vencimentos").
 *  - COM duplicatas no XML: a tabela já vem preenchida (duplicata, vencimento, valor) e é editável;
 *  - SEM duplicatas: o usuário informa a forma, as parcelas e os vencimentos, com os atalhos (à vista, 28, 30, 30/60, 30/60/90 dias);
 *  - a soma tem de fechar o total da nota ao centavo (a mesma conferência do parcelamento do orçamento); sem fechar, o botão não confirma;
 *  - "Lançar sem financeiro" é a escolha explícita, com o motivo;
 *  - O PASSADO (28/12/2026): cada parcela pode estar "já paga em dd/mm/aaaa" (a conta nasce com a baixa) ou ser VINCULADA a um lançamento que
 *    já existe no Fluxo de Caixa (sugerido pelo valor e pela data; nenhuma conta nova; ela herda o status de lá). "Todas pagas" é o atalho da
 *    nota antiga quitada.
 * A regra mora em `src/utils/estoque/condicao-de-pagamento.ts` (pura e testada) e em `parcelamento-do-orcamento.ts`; aqui só se mostra e edita.
 * O servidor confere tudo de novo contra a nota relida.
 */
import React, { useMemo, useState } from 'react'
import { Alert, Button, Checkbox, Input, InputNumber, Modal, Radio, Space, Table, Tag, Typography } from 'antd'
import { Select } from '@/components/ui/app-select.component'
import { formatBRL } from '@/utils/formatters'
import { conferirParcelas } from '@/utils/parcelamento-do-orcamento'
import {
    FORMAS_DO_CAIXA, PRAZOS_COMUNS, ROTULO_DA_FORMA, cnpjFormatado, parcelasPorPrazos, type CondicaoEnviada, type CondicaoSugerida, type SugestaoDeVinculo,
} from '@/utils/estoque/condicao-de-pagamento'
import type { CategoryOptionGroup } from '@/constants/expense-categories-by-regime'

export type IdentificacaoNaTela = { numero: string; serie: string; fornecedor: string; cnpj: string; emitidaEm: string; chave: string | null }
type Vinculo = { id: string; valor: number; vencimento: string | null; pagoEm: string | null; descricao: string | null }
type LinhaDaTabela = { chave: number; vencimento: string; valor: number | null; duplicata: string | null; pagaEm: string | null; vinculo: Vinculo | null }
const hojeLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

/** O rótulo de uma sugestão: "10/11/2026 · R$ 1.500,00 · 'Boleto Fornecedor X' (pago)". */
export const rotuloDoVinculo = (v: Vinculo): string =>
    `${dataBR(v.pagoEm ?? v.vencimento ?? '')} · ${formatBRL(v.valor)} · '${(v.descricao ?? 'sem descrição').slice(0, 60)}' (${v.pagoEm ? 'pago' : 'em aberto'})`

const dataBR = (iso: string) => iso.split('-').reverse().join('/')

/** O resumo de uma condição já informada, para a lista das notas. */
export function resumoDaCondicao(c: CondicaoEnviada | undefined): React.ReactNode {
    if (!c) return <Tag color="gold">a informar</Tag>
    if (c.modo === 'SEM_FINANCEIRO') return <Tag color="default">sem financeiro</Tag>
    return <Tag color="green">{c.parcelas.length}x · {ROTULO_DA_FORMA[c.forma as keyof typeof ROTULO_DA_FORMA] ?? c.forma}</Tag>
}

type Props = {
    aberto: boolean
    nota: IdentificacaoNaTela
    /** O total da nota (vNF ou o informado na manual); nulo = a nota não o traz. */
    valorAPagar: number | null
    sugestao: CondicaoSugerida | null
    /** A duplicata é escolhida entre as da nota (XML) ou digitada (manual). */
    duplicataLivre: boolean
    categorias: CategoryOptionGroup[]
    categoriaPadrao: string | null
    inicial?: CondicaoEnviada
    aoConfirmar: (c: CondicaoEnviada) => void
    aoCancelar: () => void
    /** Procura as contas que já existem no Fluxo de Caixa e podem ser as parcelas (sem ela, o botão não aparece). */
    buscarVinculos?: (parcelas: Array<{ vencimento: string; valor: number }>) => Promise<SugestaoDeVinculo[][]>
    /** Hoje (AAAA-MM-DD), para recusar o pagamento no futuro; o padrão é o dia em São Paulo. */
    hoje?: string
}

export function CondicaoDePagamento({ aberto, nota, valorAPagar, sugestao, duplicataLivre, categorias, categoriaPadrao, inicial, aoConfirmar, aoCancelar, buscarVinculos, hoje = hojeLocal() }: Props) {
    const comecoDasLinhas = (): LinhaDaTabela[] => {
        if (inicial?.modo === 'CONTAS_A_PAGAR') return inicial.parcelas.map((p, i): LinhaDaTabela => ({ chave: i, vencimento: p.vencimento, valor: p.valor, duplicata: p.duplicata, pagaEm: p.pagaEm,
            vinculo: p.lancamentoExistente ? { id: p.lancamentoExistente, valor: p.valor, vencimento: null, pagoEm: null, descricao: null } as Vinculo : null }))
        return (sugestao?.parcelas ?? []).map((p, i): LinhaDaTabela => ({ chave: i, vencimento: p.data ?? '', valor: p.valor, duplicata: p.duplicata, pagaEm: null, vinculo: null }))
    }
    const [sugestoes, setSugestoes] = useState<Record<number, SugestaoDeVinculo[]>>({})
    const [procurando, setProcurando] = useState(false)
    const [erroDaBusca, setErroDaBusca] = useState<string | null>(null)
    const [modo, setModo] = useState<'CONTAS_A_PAGAR' | 'SEM_FINANCEIRO'>(inicial?.modo ?? 'CONTAS_A_PAGAR')
    const [forma, setForma] = useState<string | undefined>(inicial?.modo === 'CONTAS_A_PAGAR' ? inicial.forma : sugestao?.forma ?? undefined)
    const [categoria, setCategoria] = useState<string | undefined>(inicial?.modo === 'CONTAS_A_PAGAR' ? inicial.categoria : categoriaPadrao ?? undefined)
    const [linhas, setLinhas] = useState<LinhaDaTabela[]>(comecoDasLinhas)
    const [motivo, setMotivo] = useState(inicial?.modo === 'SEM_FINANCEIRO' ? inicial.motivo : '')
    const [seq, setSeq] = useState(100)

    const conferencia = useMemo(() => {
        if (modo === 'SEM_FINANCEIRO') return motivo.trim().length >= 3 ? null : 'Escreva o motivo (3 a 500 caracteres).'
        if (valorAPagar === null) return 'A nota não traz o valor total (vNF): as contas a pagar não podem ser lançadas.'
        if (!forma) return 'Escolha a forma de pagamento.'
        if (!categoria) return 'Escolha a categoria da despesa.'
        const futura = linhas.findIndex((l) => l.pagaEm && (l.pagaEm > hoje || !/^\d{4}-\d{2}-\d{2}$/.test(l.pagaEm)))
        if (futura >= 0) return `A parcela ${futura + 1}: a data do pagamento falta ou está no futuro.`
        const c = conferirParcelas(linhas.map((l) => ({ data: l.vencimento || null, valor: l.valor ?? 0 })), valorAPagar, 'da nota')
        return c.ok ? null : c.erro
    }, [modo, motivo, valorAPagar, forma, categoria, linhas, hoje])

    const aplicarPrazo = (dias: readonly number[]) => {
        if (valorAPagar === null) return
        const novas = parcelasPorPrazos(valorAPagar, dias, nota.emitidaEm)
        setLinhas(novas.map((p, i) => ({ chave: seq + i, vencimento: p.data as string, valor: p.valor, duplicata: null as string | null, pagaEm: null as string | null, vinculo: null as Vinculo | null })))
        setSugestoes({})
        setSeq((s) => s + novas.length)
    }
    const mudar = (chave: number, l: Partial<LinhaDaTabela>) => setLinhas((x) => x.map((y) => (y.chave === chave ? { ...y, ...l } : y)))
    const soma = linhas.reduce((s, l) => s + Math.round((l.valor ?? 0) * 100), 0) / 100
    const duplicatasDaNota = (sugestao?.parcelas ?? []).map((p) => p.duplicata).filter((d): d is string => !!d)

    const confirmar = () => {
        if (conferencia) return
        if (modo === 'SEM_FINANCEIRO') return aoConfirmar({ modo, motivo: motivo.trim() })
        aoConfirmar({ modo, forma: forma as string, categoria: categoria as string, parcelas: linhas.map((l) => ({ vencimento: l.vencimento, valor: l.valor as number, duplicata: l.duplicata || null,
            pagaEm: l.vinculo ? null : l.pagaEm, lancamentoExistente: l.vinculo?.id ?? null })) })
    }
    /** "Todas pagas": cada parcela nova fica paga no vencimento (ou hoje, se o vencimento ainda não chegou); a data é editável. */
    const todasPagas = () => setLinhas((x) => x.map((l) => (l.vinculo ? l : { ...l, pagaEm: l.vencimento && l.vencimento <= hoje ? l.vencimento : hoje })))
    const procurar = async () => {
        if (!buscarVinculos) return
        setProcurando(true); setErroDaBusca(null)
        try {
            const r = await buscarVinculos(linhas.map((l) => ({ vencimento: l.vencimento, valor: l.valor ?? 0 })))
            setSugestoes(Object.fromEntries(linhas.map((l, i) => [l.chave, r[i] ?? []])))
        } catch (e) { setErroDaBusca((e as Error).message) } finally { setProcurando(false) }
    }
    const escolhidos = new Set(linhas.map((l) => l.vinculo?.id).filter(Boolean))
    const vincular = (l: LinhaDaTabela, id: string | null) => {
        const s0 = (sugestoes[l.chave] ?? []).find((x) => x.id === id)
        mudar(l.chave, s0 ? { vinculo: { id: s0.id, valor: s0.valor, vencimento: s0.vencimento, pagoEm: s0.pagoEm, descricao: s0.descricao }, valor: s0.valor, pagaEm: null } : { vinculo: null })
    }

    return (
        <Modal open={aberto} title={`Condição de pagamento — NF ${nota.numero}-${nota.serie}`} width={1180} onCancel={aoCancelar} destroyOnHidden
            footer={[<Button key="c" onClick={aoCancelar}>Cancelar</Button>,
                <Button key="ok" type="primary" disabled={!!conferencia} onClick={confirmar} data-confirmar-condicao="">Aceitar a nota com esta condição</Button>]}>
            <div data-condicao-de-pagamento={nota.chave ?? nota.numero}>
                <Typography.Paragraph style={{ marginBottom: 8 }}>
                    <strong>{nota.fornecedor}</strong> · CNPJ {cnpjFormatado(nota.cnpj)} · emissão {dataBR(nota.emitidaEm)}
                    {nota.chave ? <><br /><Typography.Text type="secondary" style={{ fontSize: 11 }}>Chave {nota.chave}</Typography.Text></> : null}
                    <br />Total a pagar: <strong data-total-a-pagar="">{valorAPagar === null ? '—' : formatBRL(valorAPagar)}</strong>
                </Typography.Paragraph>
                {sugestao?.meios.length ? (
                    <Typography.Paragraph type="secondary" style={{ fontSize: 12 }} data-meios-da-nota="">
                        A nota declara: {sugestao.meios.map((m) => `${m.nome}${m.indicador === '1' ? ' (a prazo)' : m.indicador === '0' ? ' (à vista)' : ''}${m.valor !== null ? ` ${formatBRL(m.valor)}` : ''}`).join('; ')}
                        {sugestao.fatura ? ` · fatura ${sugestao.fatura.numero ?? 's/ nº'}${sugestao.fatura.valorLiquido !== null ? `, líquido ${formatBRL(sugestao.fatura.valorLiquido)}` : ''}` : ''}
                    </Typography.Paragraph>
                ) : null}
                {sugestao?.avisos.length ? <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={<ul style={{ margin: 0, paddingLeft: 18 }}>{sugestao.avisos.map((a) => <li key={a}>{a}</li>)}</ul>} /> : null}
                <Radio.Group value={modo} onChange={(e) => setModo(e.target.value)} optionType="button" style={{ marginBottom: 12 }}
                    options={[{ label: 'Lançar contas a pagar', value: 'CONTAS_A_PAGAR' }, { label: 'Lançar sem financeiro', value: 'SEM_FINANCEIRO' }]} />
                {modo === 'SEM_FINANCEIRO' ? (
                    <div>
                        <Typography.Paragraph type="secondary">A nota entra no estoque sem conta a pagar no Fluxo de Caixa, e fica marcada assim. Diga por quê.</Typography.Paragraph>
                        <Input.TextArea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} rows={2} placeholder="Ex.: pago pelo sócio; acerto no mês seguinte" data-motivo-sem-financeiro="" />
                    </div>
                ) : (
                    <>
                        {sugestao?.origem === 'DUPLICATAS'
                            ? <Alert type="info" showIcon style={{ marginBottom: 8 }} message={`As ${linhas.length} parcela(s) vieram das duplicatas da nota. Confira e ajuste, se preciso.`} />
                            : <Alert type="info" showIcon style={{ marginBottom: 8 }} message="A nota não traz duplicatas: informe a forma, as parcelas e os vencimentos (os atalhos contam a partir da emissão)." />}
                        <Space wrap style={{ marginBottom: 8 }}>
                            <Select style={{ width: 200 }} placeholder="Forma de pagamento" value={forma} onChange={(v: string) => setForma(v)} data-forma=""
                                options={FORMAS_DO_CAIXA.map((f) => ({ value: f, label: ROTULO_DA_FORMA[f] }))} />
                            <Select style={{ width: 340 }} placeholder="Categoria da despesa" value={categoria} onChange={(v: string) => setCategoria(v)} options={categorias} showSearch data-categoria="" />
                        </Space>
                        <Space wrap style={{ marginBottom: 8 }}>
                            <Typography.Text type="secondary">Prazos:</Typography.Text>
                            {PRAZOS_COMUNS.map((p) => <Button key={p.rotulo} size="small" onClick={() => aplicarPrazo(p.dias)} disabled={valorAPagar === null} data-prazo={p.rotulo}>{p.rotulo}</Button>)}
                            <Button size="small" onClick={todasPagas} disabled={!linhas.length} data-todas-pagas="">Todas pagas</Button>
                            {buscarVinculos ? <Button size="small" onClick={procurar} loading={procurando} disabled={!linhas.length} data-procurar-vinculos="">Procurar lançamentos existentes</Button> : null}
                        </Space>
                        {erroDaBusca ? <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={erroDaBusca} /> : null}
                        <Table<LinhaDaTabela> rowKey="chave" size="small" pagination={false} dataSource={linhas} className="no-mobile-stack" data-parcelas-da-condicao=""
                            columns={[
                                { title: '#', key: 'n', width: 50, render: (_, __, i) => `${i + 1}/${linhas.length}` },
                                {
                                    title: 'Duplicata', key: 'd', width: 150,
                                    render: (_, l) => duplicataLivre
                                        ? <Input size="small" value={l.duplicata ?? ''} maxLength={60} onChange={(e) => mudar(l.chave, { duplicata: e.target.value.trim() || null })} placeholder="opcional" />
                                        : <Select size="small" style={{ width: 130 }} allowClear value={l.duplicata ?? undefined} onChange={(v?: string) => mudar(l.chave, { duplicata: v ?? null })}
                                            options={duplicatasDaNota.map((d) => ({ value: d, label: d }))} placeholder="—" />,
                                },
                                { title: 'Vencimento', key: 'v', width: 150, render: (_, l) => <Input size="small" type="date" value={l.vencimento} onChange={(e) => mudar(l.chave, { vencimento: e.target.value })} data-vencimento="" /> },
                                { title: 'Valor (R$)', key: 'r', width: 120, render: (_, l) => <InputNumber size="small" min={0} step={0.01} decimalSeparator="," value={l.valor ?? undefined} disabled={!!l.vinculo} onChange={(v) => mudar(l.chave, { valor: v === null ? null : Number(v) })} data-valor-da-parcela="" /> },
                                {
                                    title: 'Pagamento', key: 'pg', width: 190,
                                    render: (_, l) => l.vinculo
                                        ? <Typography.Text type="secondary" style={{ fontSize: 12 }} data-herda="">herda: {l.vinculo.pagoEm ? `pago em ${dataBR(l.vinculo.pagoEm)}` : 'como está no Fluxo'}</Typography.Text>
                                        : (
                                            <Space size={4} data-pagamento-da-parcela="">
                                                <Checkbox checked={!!l.pagaEm} onChange={(e) => mudar(l.chave, { pagaEm: e.target.checked ? (l.vencimento && l.vencimento <= hoje ? l.vencimento : hoje) : null })} data-ja-paga="">Já paga</Checkbox>
                                                {l.pagaEm ? <Input size="small" type="date" style={{ width: 130 }} value={l.pagaEm} max={hoje} onChange={(e) => mudar(l.chave, { pagaEm: e.target.value || null })} data-paga-em="" /> : null}
                                            </Space>
                                        ),
                                },
                                {
                                    title: 'Lançamento existente', key: 'vl', width: 260,
                                    render: (_, l) => {
                                        const ops = (sugestoes[l.chave] ?? []).filter((x) => x.id === l.vinculo?.id || !escolhidos.has(x.id))
                                        if (!ops.length && !l.vinculo) return <Typography.Text type="secondary" style={{ fontSize: 12 }}>{sugestoes[l.chave] ? 'nenhum parecido: criar novo' : 'criar novo'}</Typography.Text>
                                        return (
                                            <Select size="small" style={{ width: 250 }} value={l.vinculo?.id ?? ''} onChange={(v: string) => vincular(l, v || null)} data-vinculo-da-parcela=""
                                                popupMatchSelectWidth={false} optionLabelProp="title"
                                                options={[{ value: '', label: 'Criar novo', title: 'Criar novo' },
                                                    ...ops.map((x) => ({ value: x.id, label: `Possível lançamento existente: ${rotuloDoVinculo(x)}`, title: `Vinculado: ${rotuloDoVinculo(x)}` })),
                                                    ...(l.vinculo && !ops.some((x) => x.id === l.vinculo!.id) ? [{ value: l.vinculo.id, label: 'Lançamento escolhido antes', title: 'Lançamento escolhido antes' }] : [])]} />
                                        )
                                    },
                                },
                                { title: '', key: 'x', width: 60, render: (_, l) => <Button size="small" danger onClick={() => setLinhas((x) => x.filter((y) => y.chave !== l.chave))}>×</Button> },
                            ]} />
                        <Space style={{ marginTop: 8, width: '100%', justifyContent: 'space-between' }}>
                            <Button size="small" onClick={() => { setLinhas((x) => [...x, { chave: seq, vencimento: '', valor: null, duplicata: null, pagaEm: null, vinculo: null }]); setSeq((s) => s + 1) }}>+ Parcela</Button>
                            <Typography.Text data-soma-das-parcelas="">Soma: <strong>{formatBRL(soma)}</strong> de {valorAPagar === null ? '—' : formatBRL(valorAPagar)}</Typography.Text>
                        </Space>
                    </>
                )}
                {conferencia ? <Alert type="error" showIcon style={{ marginTop: 8 }} message={conferencia} data-conferencia-da-condicao="" /> : <Alert type="success" showIcon style={{ marginTop: 8 }} message={modo === 'SEM_FINANCEIRO' ? 'A nota entra sem financeiro, com o motivo.' : 'A soma fecha o total da nota.'} />}
            </div>
        </Modal>
    )
}
