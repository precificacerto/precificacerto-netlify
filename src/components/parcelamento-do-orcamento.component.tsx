/**
 * A SEÇÃO "PARCELAMENTO" do método de pagamento do orçamento (dono do produto, 24/12/2026): "fazer a definição primeiro do formato de
 * pagamento, se é dinheiro, se é cartão, se é boleto, e depois a gente tem uma seção dentro do método de pagamento que é parcelamento. Vai ser
 * com entrada ou sem entrada, e depois em quantidade de vezes [...] e aí ele já considera ali os dias, né? Que podem ser alterados também
 * manualmente."
 *
 * A regra (quantidade = total de parcelas, entrada no ato, 30 dias entre parcelas, centavo da sobra na última, conferência da soma) mora em
 * `src/utils/parcelamento-do-orcamento.ts`, pura e testada; aqui só se mostra e se edita. As linhas são as `InstallmentRow` que o orçamento já
 * usava (e grava em `budget_installment_rows`): não há segundo estado de parcelas.
 */
import React from 'react'
import { Button, DatePicker, Radio, Select } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { CurrencyInput } from './currency-input.component'
import type { InstallmentRow } from './payment-with-installments.component'
import { formatBRL } from '@/utils/formatters'
import { QUANTIDADES, conferirParcelas, gerarParcelas, gravaAsParcelas, modoDoFormato, type Parcela } from '@/utils/parcelamento-do-orcamento'

export const linhasParaParcelas = (rows: readonly InstallmentRow[]): Parcela[] =>
    rows.map((r) => ({ data: r.date ? dayjs(r.date).format('YYYY-MM-DD') : null, valor: Number(r.amount) || 0 }))
export const parcelasParaLinhas = (p: readonly Parcela[]): InstallmentRow[] => p.map((x) => ({ date: x.data ? dayjs(x.data) : null, amount: x.valor }))

/** Gera as linhas da tabela (hoje é a data base: o momento em que o parcelamento é definido). */
export function linhasGeradas(total: number, quantidade: number, comEntrada: boolean, hoje: Dayjs = dayjs()): InstallmentRow[] {
    return parcelasParaLinhas(gerarParcelas({ total: Math.max(0, total), quantidade, comEntrada, dataBase: hoje.format('YYYY-MM-DD') }))
}

type Props = {
    formato: string | null | undefined
    comEntrada: boolean
    onComEntradaChange: (v: boolean) => void
    quantidade: number
    onQuantidadeChange: (q: number) => void
    rows: InstallmentRow[]
    onRowsChange: (rows: InstallmentRow[]) => void
    total: number
}

export function ParcelamentoDoOrcamento({ formato, comEntrada, onComEntradaChange, quantidade, onQuantidadeChange, rows, onRowsChange, total }: Props) {
    const modo = modoDoFormato(formato)
    if (!formato) return null
    if (modo === 'A_VISTA') return <div data-parcelamento="a-vista" style={{ marginBottom: 16, fontSize: 12, color: 'var(--color-neutral-500)' }}>À vista: sem parcelamento neste formato.</div>
    if (modo === 'A_RECEBER') return <div data-parcelamento="a-receber" style={{ marginBottom: 16, fontSize: 12, color: 'var(--color-neutral-500)' }}>Vai para Lançamentos a Receber na efetivação da venda, sem parcelas.</div>

    const mudarQuantidade = (q: number) => {
        onQuantidadeChange(q)
        if (modo === 'PARCELAS') onRowsChange(linhasGeradas(total, q, comEntrada))
    }
    const mudarEntrada = (v: boolean) => {
        onComEntradaChange(v)
        onRowsChange(linhasGeradas(total, quantidade, v))
    }
    const comTabela = modo === 'PARCELAS' && gravaAsParcelas(formato, quantidade)
    const conferencia = comTabela ? conferirParcelas(linhasParaParcelas(rows), total) : null

    return (
        <div
            data-parcelamento={modo === 'SO_QUANTIDADE' ? 'cartao' : 'parcelas'}
            style={{ marginBottom: 16, padding: 12, background: 'rgba(96, 165, 250, 0.08)', border: '1px solid rgba(96,165,250,0.25)', borderRadius: 8 }}
        >
            <div style={{ fontSize: 13, fontWeight: 600, color: '#93c5fd', marginBottom: 8 }}>Parcelamento</div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
                {modo === 'PARCELAS' && (
                    <Radio.Group value={comEntrada ? 'com' : 'sem'} onChange={(e) => mudarEntrada(e.target.value === 'com')} size="small" data-entrada="">
                        <Radio.Button value="com">Com entrada</Radio.Button>
                        <Radio.Button value="sem">Sem entrada</Radio.Button>
                    </Radio.Group>
                )}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12 }}>Quantidade de vezes</span>
                    <Select
                        data-quantidade=""
                        size="small"
                        style={{ width: 90 }}
                        value={quantidade}
                        onChange={(q) => mudarQuantidade(Number(q))}
                        options={QUANTIDADES.map((q) => ({ value: q, label: `${q}x` }))}
                    />
                </span>
                {modo === 'PARCELAS' && quantidade > 1 && (
                    <span style={{ fontSize: 12, color: 'var(--color-neutral-500)' }} data-leitura-do-parcelamento="">
                        {comEntrada ? `entrada + ${quantidade - 1} (a cada 30 dias)` : `${quantidade} corridas (30, 60, 90... dias)`}
                    </span>
                )}
            </div>
            {modo === 'SO_QUANTIDADE' && (
                <div style={{ fontSize: 12, color: 'var(--color-neutral-500)' }}>No cartão de crédito, a venda lança uma parcela por mês a partir do mês seguinte.</div>
            )}
            {modo === 'PARCELAS' && !comTabela && (
                <div style={{ fontSize: 12, color: 'var(--color-neutral-500)' }}>Uma vez: à vista, lançado no dia da efetivação da venda.</div>
            )}
            {comTabela && (
                <>
                    {rows.map((r, idx) => (
                        <div key={idx} data-parcela={idx} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 1fr', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                            <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', color: comEntrada && idx === 0 ? '#34d399' : '#93c5fd' }}>
                                {comEntrada ? (idx === 0 ? 'Entrada' : `Parcela ${idx}`) : `Parcela ${idx + 1}`}
                            </span>
                            <DatePicker
                                format="DD/MM/YYYY"
                                placeholder="Data"
                                value={r.date}
                                onChange={(d) => onRowsChange(rows.map((x, i) => (i === idx ? { ...x, date: d } : x)))}
                                style={{ width: '100%' }}
                            />
                            <CurrencyInput
                                min={0}
                                style={{ width: '100%' }}
                                value={r.amount || 0}
                                onChange={(v) => onRowsChange(rows.map((x, i) => (i === idx ? { ...x, amount: Number(v) || 0 } : x)))}
                            />
                        </div>
                    ))}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span data-conferencia-das-parcelas={conferencia?.ok ? 'ok' : 'recusa'} style={{ fontSize: 12, color: conferencia?.ok ? '#34d399' : '#f87171' }}>
                            {conferencia?.ok ? `Soma ${formatBRL(total)}: fecha o total.` : conferencia?.erro}
                        </span>
                        <Button size="small" onClick={() => onRowsChange(linhasGeradas(total, quantidade, comEntrada))} data-recalcular-parcelas="">
                            Recalcular pelo total
                        </Button>
                    </div>
                </>
            )}
        </div>
    )
}
