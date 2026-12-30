/**
 * O campo "Multa por atraso" e o "Resumo da parcela" do "Registrar pagamento" do Fluxo de Caixa (dono do produto, 29/12/2026).
 *
 * - O campo aparece em toda conta a pagar que aceita multa (`aceitaMulta`: despesa ativa, não estornada, que não seja ela mesma multa nem
 *   espelho de estorno), inclusive a parcela de nota. Vazio é sem multa. O atraso em dias é só informação. Na conta que JÁ É multa, o campo dá
 *   lugar ao aviso de que ela não gera crédito; na conta que já tem multa lançada, mostra-a (valor e data) em vez do campo.
 * - O resumo é só leitura (`resumoDaParcela`), com o que a seção Créditos da conta lê (`/api/creditos/conta`). Não há campo de crédito aqui:
 *   o CBS/IBS da parcela é apropriado pelo gatilho do livro na baixa, e o resumo só mostra a fatia e a situação dela.
 */
import { useEffect, useState } from 'react'
import { Alert, InputNumber } from 'antd'
import { formatBRL } from '@/utils/formatters'
import { FIM_DO_TESTE_DA_REFORMA_NA_TELA } from '@/utils/creditos/teste-da-reforma'
import {
    AJUDA_DO_CAMPO_DE_MULTA, AVISO_MULTA_NAO_GERA_CREDITO, ROTULO_DO_CAMPO_DE_MULTA, aceitaMulta, diasDeAtraso, ehMultaPorAtraso, textoDoAtraso,
} from '@/utils/multa-por-atraso'
import {
    AVISO_RESUMO_SEM_DOCUMENTO, MARCA_PROPORCIONAL, avisoDoValorAlterado, resumoDaParcela, type CreditoDoResumo, type NotaDoResumo, type ParcelaDoResumo, type ResumoDaParcela,
} from '@/utils/resumo-da-parcela'

export interface ContaDoCampo {
    type?: string | null
    origin_type?: string | null
    is_active?: boolean | null
    reversed_at?: string | null
    due_date?: string | null
}

export interface MultaLancada {
    amount: number
    paid_date: string | null
}

const diaBR = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : 'sem data')

export function CampoDaMulta(props: {
    conta: ContaDoCampo
    pagoEm: string | null
    multa: number | null
    onMulta: (v: number | null) => void
    /** As multas ativas já lançadas para esta conta; `null` enquanto não foram lidas. */
    jaLancadas: MultaLancada[] | null
}) {
    const { conta, pagoEm, multa, onMulta, jaLancadas } = props
    if (ehMultaPorAtraso(conta)) {
        return <Alert data-testid="multa-sem-credito" type="info" showIcon message={AVISO_MULTA_NAO_GERA_CREDITO} style={{ marginBottom: 16 }} />
    }
    if (!aceitaMulta(conta)) return null
    if (jaLancadas && jaLancadas.length > 0) {
        return (
            <div data-testid="multa-ja-lancada" style={{ marginBottom: 16, fontSize: 13, color: '#fbbf24' }}>
                {jaLancadas.map((j, i) => (
                    <div key={i}>Multa por atraso lançada: {formatBRL(j.amount)} em {diaBR(j.paid_date)} (Despesa Financeira).</div>
                ))}
            </div>
        )
    }
    const atraso = textoDoAtraso(diasDeAtraso(conta.due_date, pagoEm))
    return (
        <div style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 500, marginBottom: 6 }}>{ROTULO_DO_CAMPO_DE_MULTA}</div>
            <InputNumber
                aria-label={ROTULO_DO_CAMPO_DE_MULTA}
                value={multa ?? undefined}
                onChange={(v) => onMulta(v === null || v === undefined ? null : Number(v))}
                min={0}
                precision={2}
                decimalSeparator=","
                prefix="R$"
                placeholder="Sem multa"
                style={{ width: '100%' }}
            />
            {atraso && <div data-testid="multa-atraso" style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{atraso}</div>}
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{AJUDA_DO_CAMPO_DE_MULTA}</div>
        </div>
    )
}

/** O quadro do resumo, só leitura. */
export function QuadroDoResumo({ resumo }: { resumo: ResumoDaParcela }) {
    const proporcional = resumo.linhas.some((l) => l.proporcional)
    return (
        <div data-testid="resumo-da-parcela" style={{ marginBottom: 16, padding: 12, border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Resumo da parcela</div>
            {resumo.semDocumento && <Alert type="warning" showIcon message={AVISO_RESUMO_SEM_DOCUMENTO} style={{ marginBottom: 8 }} />}
            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                <tbody>
                    {resumo.linhas.map((l) => {
                        const cor = l.tipo === 'detalhe' ? '#94a3b8' : undefined
                        const peso = l.tipo === 'total' ? 600 : 400
                        return (
                            <tr key={l.chave} data-chave={l.chave}>
                                <td style={{ padding: '2px 0', paddingLeft: l.tipo === 'detalhe' ? 18 : 0, color: cor, fontWeight: peso }}>{l.rotulo}</td>
                                <td style={{ padding: '2px 0', textAlign: 'right', color: cor, fontWeight: peso }}>{formatBRL(l.valor)}</td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
            {proporcional && <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>Valores da nota: {MARCA_PROPORCIONAL}.</div>}
            {resumo.anoDeTeste > 0 && (
                <div style={{ fontSize: 11, color: '#64748b' }}>CBS/IBS em teste desta parcela: {formatBRL(resumo.anoDeTeste)} (teste até {FIM_DO_TESTE_DA_REFORMA_NA_TELA}, sem efeito no custo).</div>
            )}
        </div>
    )
}

type SecaoLida = {
    situacao: string
    parcelas: ParcelaDoResumo[]
    creditos: CreditoDoResumo[]
    resumo?: { regime: string | null; nota: NotaDoResumo | null }
}

/**
 * O resumo da parcela aberta no modal: lê a seção da conta e recalcula a cada multa ou valor digitado. Sem a leitura, não aparece. Quando o
 * valor digitado difere da parcela de uma nota ou documento, o aviso (não bloqueante) diz que os créditos continuam os da nota.
 */
export function ResumoDaParcelaDoModal({ contaId, multa, valorDigitado = null }: { contaId: string; multa: number | null; valorDigitado?: number | null }) {
    const [secao, setSecao] = useState<SecaoLida | null>(null)
    useEffect(() => {
        let vivo = true
        setSecao(null)
        fetch(`/api/creditos/conta?id=${encodeURIComponent(contaId)}`)
            .then(async (r) => (r.ok ? ((await r.json()) as SecaoLida) : null))
            .then((s) => { if (vivo) setSecao(s) })
            .catch(() => { if (vivo) setSecao(null) })
        return () => { vivo = false }
    }, [contaId])
    if (!secao) return null
    const comDocumento = secao.situacao !== 'SEM_DOCUMENTO' && secao.situacao !== 'NOTA_DE_COMPRA_ANTIGA'
    const resumo = resumoDaParcela({
        parcelaId: contaId,
        parcelas: secao.parcelas,
        regime: secao.resumo?.regime ?? null,
        comDocumento,
        nota: secao.resumo?.nota ?? null,
        creditos: secao.creditos,
        multa,
        valorPago: valorDigitado,
    })
    const aviso = avisoDoValorAlterado({ comDocumento, valorDaParcela: secao.parcelas.find((p) => p.id === contaId)?.valor ?? null, valorDigitado, formatar: formatBRL })
    return (
        <>
            {aviso && <Alert data-testid="aviso-valor-alterado" type="info" showIcon message={aviso} style={{ marginBottom: 8 }} />}
            {resumo && <QuadroDoResumo resumo={resumo} />}
        </>
    )
}
