/**
 * Os campos "Juros por atraso" e "Multa por atraso" do "Registrar pagamento" do Fluxo de Caixa (dono do produto, 29/12/2026).
 *
 * Aparecem em toda conta a pagar que aceita acréscimos (`aceitaAcrescimos`: despesa ativa, não estornada, que não seja ela mesma juros, multa
 * nem espelho de estorno), inclusive a parcela de nota. Vazio é sem aquele acréscimo. O atraso em dias é só informação. Na conta que JÁ É juros
 * ou multa, os campos dão lugar ao aviso de que eles não geram crédito; na conta que já tem acréscimos lançados, mostra-os (valor e data) em
 * vez dos campos.
 */
import { Alert, InputNumber } from 'antd'
import { formatBRL } from '@/utils/formatters'
import {
    AJUDA_DOS_CAMPOS, AVISO_ACRESCIMO_NAO_GERA_CREDITO, ORIGEM_DA_MULTA, ROTULO_DO_CAMPO_DE_JUROS, ROTULO_DO_CAMPO_DE_MULTA, aceitaAcrescimos,
    diasDeAtraso, ehAcrescimoPorAtraso, textoDoAtraso,
} from '@/utils/juros-por-atraso'

export interface ContaDoCampo {
    type?: string | null
    origin_type?: string | null
    is_active?: boolean | null
    reversed_at?: string | null
    due_date?: string | null
}

export interface AcrescimoLancado {
    origin_type: string
    amount: number
    paid_date: string | null
}

const diaBR = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : 'sem data')

function CampoEmReais(props: { rotulo: string; valor: number | null; onChange: (v: number | null) => void }) {
    return (
        <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ fontWeight: 500, marginBottom: 6 }}>{props.rotulo}</div>
            <InputNumber
                aria-label={props.rotulo}
                value={props.valor ?? undefined}
                onChange={(v) => props.onChange(v === null || v === undefined ? null : Number(v))}
                min={0}
                precision={2}
                decimalSeparator=","
                prefix="R$"
                placeholder="Sem valor"
                style={{ width: '100%' }}
            />
        </div>
    )
}

export function CamposDosAcrescimos(props: {
    conta: ContaDoCampo
    pagoEm: string | null
    juros: number | null
    multa: number | null
    onJuros: (v: number | null) => void
    onMulta: (v: number | null) => void
    /** Os acréscimos ativos já lançados para esta conta; `null` enquanto não foram lidos. */
    jaLancados: AcrescimoLancado[] | null
}) {
    const { conta, pagoEm, juros, multa, onJuros, onMulta, jaLancados } = props
    if (ehAcrescimoPorAtraso(conta)) {
        return <Alert data-testid="acrescimo-sem-credito" type="info" showIcon message={AVISO_ACRESCIMO_NAO_GERA_CREDITO} style={{ marginBottom: 16 }} />
    }
    if (!aceitaAcrescimos(conta)) return null
    if (jaLancados && jaLancados.length > 0) {
        return (
            <div data-testid="acrescimos-ja-lancados" style={{ marginBottom: 16, fontSize: 13, color: '#fbbf24' }}>
                {jaLancados.map((j, i) => (
                    <div key={i}>
                        {j.origin_type === ORIGEM_DA_MULTA ? 'Multa por atraso lançada' : 'Juros por atraso lançados'}: {formatBRL(j.amount)} em {diaBR(j.paid_date)} (Despesa Financeira).
                    </div>
                ))}
            </div>
        )
    }
    const atraso = textoDoAtraso(diasDeAtraso(conta.due_date, pagoEm))
    return (
        <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <CampoEmReais rotulo={ROTULO_DO_CAMPO_DE_JUROS} valor={juros} onChange={onJuros} />
                <CampoEmReais rotulo={ROTULO_DO_CAMPO_DE_MULTA} valor={multa} onChange={onMulta} />
            </div>
            {atraso && <div data-testid="acrescimos-atraso" style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{atraso}</div>}
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{AJUDA_DOS_CAMPOS}</div>
        </div>
    )
}
