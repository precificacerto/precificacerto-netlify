/**
 * O campo "Juros por atraso" do "Registrar pagamento" do Fluxo de Caixa (dono do produto, 29/12/2026).
 *
 * Aparece em toda conta a pagar que aceita juros (`aceitaJuros`: despesa ativa, não estornada, que não seja ela mesma juros nem espelho de
 * estorno), inclusive a parcela de nota. Vazio é sem juros. O atraso em dias é só informação. Na conta que JÁ É de juros, o campo dá lugar ao
 * aviso de que juros não geram crédito; na conta que já tem juros lançados, mostra-os (valor e data) em vez do campo.
 */
import { Alert, InputNumber } from 'antd'
import { formatBRL } from '@/utils/formatters'
import {
    AJUDA_DO_CAMPO_DE_JUROS, AVISO_JUROS_NAO_GERAM_CREDITO, ROTULO_DO_CAMPO_DE_JUROS, aceitaJuros, diasDeAtraso, ehLancamentoDeJuros, textoDoAtraso,
} from '@/utils/juros-por-atraso'

export interface ContaDoCampo {
    type?: string | null
    origin_type?: string | null
    is_active?: boolean | null
    reversed_at?: string | null
    due_date?: string | null
}

export interface JurosLancados {
    amount: number
    paid_date: string | null
}

const diaBR = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : 'sem data')

export function CampoDosJuros(props: {
    conta: ContaDoCampo
    pagoEm: string | null
    valor: number | null
    onChange: (v: number | null) => void
    /** Os juros ativos já lançados para esta conta; `null` enquanto não foram lidos. */
    jaLancados: JurosLancados[] | null
}) {
    const { conta, pagoEm, valor, onChange, jaLancados } = props
    if (ehLancamentoDeJuros(conta)) {
        return <Alert data-testid="juros-sem-credito" type="info" showIcon message={AVISO_JUROS_NAO_GERAM_CREDITO} style={{ marginBottom: 16 }} />
    }
    if (!aceitaJuros(conta)) return null
    if (jaLancados && jaLancados.length > 0) {
        return (
            <div data-testid="juros-ja-lancados" style={{ marginBottom: 16, fontSize: 13, color: '#fbbf24' }}>
                {jaLancados.map((j, i) => (
                    <div key={i}>Juros por atraso lançados: {formatBRL(j.amount)} em {diaBR(j.paid_date)} (Despesa Financeira › Juros).</div>
                ))}
            </div>
        )
    }
    const atraso = textoDoAtraso(diasDeAtraso(conta.due_date, pagoEm))
    return (
        <div style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 500, marginBottom: 6 }}>{ROTULO_DO_CAMPO_DE_JUROS}</div>
            <InputNumber
                aria-label={ROTULO_DO_CAMPO_DE_JUROS}
                value={valor ?? undefined}
                onChange={(v) => onChange(v === null || v === undefined ? null : Number(v))}
                min={0}
                precision={2}
                decimalSeparator=","
                prefix="R$"
                placeholder="Sem juros"
                style={{ width: '100%' }}
            />
            {atraso && <div data-testid="juros-atraso" style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{atraso}</div>}
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{AJUDA_DO_CAMPO_DE_JUROS}</div>
        </div>
    )
}
