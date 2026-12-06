/**
 * Os CNPJs da empresa, cadastrados PELA PRÓPRIA CONTA em Configurações → Fiscal / Tributário (dono do produto, 06/12/2026). Cada CNPJ tem o regime (Lucro
 * Real ou Simples Nacional) e, no Simples, o Anexo e o faturamento dos últimos 12 meses: a alíquota do DAS é CALCULADA desses dois pelo servidor (nunca
 * digitada), e a tela mostra o que o servidor calculou. Sem Anexo ou sem faturamento = DAS não calculado, e a tela diz que o preço das famílias do CNPJ não
 * se forma até lá. A rota é `/api/configuracoes/cnpjs-da-empresa` (só o administrador da conta); sem ela (migração pendente ou sem permissão), o cartão não aparece.
 */
import React from 'react'
import { Alert, Button, Card, Input, InputNumber, Radio, Select, Space, Typography } from 'antd'
import { chamarRota } from '@/page-parts/atendimentos-ia/api'

export type CnpjDaConta = {
    id: string; cnpj: string; nome: string | null; regime_tributario: 'LUCRO_REAL' | 'SIMPLES_NACIONAL'
    simples_anexo: string | null; simples_receita_12m: number | null; das_calculado_pct: number | null
}
export const ROTA_DOS_CNPJS_DA_CONTA = '/api/configuracoes/cnpjs-da-empresa'
export const FRASE_DO_DAS_A_CALCULAR = 'Informe o Anexo e o faturamento dos últimos 12 meses: sem eles o DAS não se calcula e o preço das famílias deste CNPJ não se forma.'
const ROTULO: Record<CnpjDaConta['regime_tributario'], string> = { LUCRO_REAL: 'Lucro Real', SIMPLES_NACIONAL: 'Simples Nacional' }
const ANEXOS = [
    { value: 'I', label: 'Anexo I — Comércio' }, { value: 'II', label: 'Anexo II — Indústria' }, { value: 'III', label: 'Anexo III — Serviços' },
    { value: 'IV', label: 'Anexo IV — Serviços' }, { value: 'V', label: 'Anexo V — Serviços' },
]
export const mascaraDoCnpj = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
export const dasComoTexto = (v: number | null) => (v === null || v === undefined ? '' : String(v).replace('.', ','))

type Gravar = (c: { cnpj: string; nome: string; regime: CnpjDaConta['regime_tributario']; anexo: string | null; receita_12m: number | null }) => Promise<void>

function Linha({ c, aoGravar }: { c: CnpjDaConta; aoGravar: Gravar }) {
    const [regime, setRegime] = React.useState(c.regime_tributario)
    const [anexo, setAnexo] = React.useState<string | null>(c.simples_anexo)
    const [receita, setReceita] = React.useState<number | null>(c.simples_receita_12m)
    const [gravando, setGravando] = React.useState(false)
    const [erro, setErro] = React.useState<string | null>(null)
    const simples = regime === 'SIMPLES_NACIONAL'
    const mudou = regime !== c.regime_tributario || (simples && (anexo !== c.simples_anexo || receita !== c.simples_receita_12m))
    async function salvar() {
        setGravando(true); setErro(null)
        try { await aoGravar({ cnpj: c.cnpj, nome: c.nome ?? '', regime, anexo: simples ? anexo : null, receita_12m: simples ? receita : null }) } catch (e) { setErro((e as Error).message) } finally { setGravando(false) }
    }
    return (
        <div data-cnpj-da-conta={c.cnpj} style={{ marginBottom: 16 }}>
            <Space wrap align="center">
                <Typography.Text strong>{mascaraDoCnpj(c.cnpj)}</Typography.Text>
                {c.nome && <Typography.Text type="secondary">{c.nome}</Typography.Text>}
                <Radio.Group value={regime} optionType="button" onChange={(e) => { setRegime(e.target.value); if (e.target.value !== 'SIMPLES_NACIONAL') { setAnexo(null); setReceita(null) } }}
                    options={(['LUCRO_REAL', 'SIMPLES_NACIONAL'] as const).map((r) => ({ value: r, label: ROTULO[r] }))} />
            </Space>
            {simples && (
                <Space wrap align="center" style={{ marginTop: 8, display: 'flex' }}>
                    <Select aria-label={`Anexo do Simples de ${mascaraDoCnpj(c.cnpj)}`} style={{ minWidth: 190 }} placeholder="Anexo" value={anexo ?? undefined} options={ANEXOS} onChange={(v) => setAnexo(v)} allowClear onClear={() => setAnexo(null)} />
                    <InputNumber aria-label={`Faturamento de 12 meses de ${mascaraDoCnpj(c.cnpj)}`} style={{ width: 220 }} min={0} step={1000} placeholder="Faturamento 12 meses (R$)" value={receita ?? undefined}
                        onChange={(v) => setReceita(typeof v === 'number' && v > 0 ? v : null)} />
                    {c.das_calculado_pct !== null && !mudou && <Typography.Text data-das-calculado>{`DAS calculado: ${dasComoTexto(c.das_calculado_pct)}%`}</Typography.Text>}
                </Space>
            )}
            <div style={{ marginTop: 8 }}><Button type="primary" disabled={!mudou} loading={gravando} onClick={salvar}>Salvar</Button></div>
            {simples && c.regime_tributario === 'SIMPLES_NACIONAL' && c.das_calculado_pct === null && !mudou && <div style={{ marginTop: 6 }} data-das-a-calcular><Alert type="warning" showIcon message={FRASE_DO_DAS_A_CALCULAR} /></div>}
            {erro && <div style={{ marginTop: 6 }} data-erro-do-cnpj><Alert type="error" showIcon message="O CNPJ não foi salvo." description={erro} /></div>}
        </div>
    )
}

export function CnpjsDaConta() {
    const [cnpjs, setCnpjs] = React.useState<CnpjDaConta[] | null | undefined>(undefined)
    const [novo, setNovo] = React.useState('')
    const [erro, setErro] = React.useState<string | null>(null)
    React.useEffect(() => {
        let vivo = true
        chamarRota<{ cnpjs: CnpjDaConta[] | null }>(ROTA_DOS_CNPJS_DA_CONTA).then((r) => { if (vivo) setCnpjs(r.cnpjs) }).catch(() => { if (vivo) setCnpjs(null) })
        return () => { vivo = false }
    }, [])
    const gravar: Gravar = async (c) => {
        const r = await chamarRota<{ cnpjs: CnpjDaConta[] | null }>(ROTA_DOS_CNPJS_DA_CONTA, 'PUT', c)
        setCnpjs(r.cnpjs)
    }
    async function acrescentar() {
        setErro(null)
        try { await gravar({ cnpj: novo, nome: '', regime: 'LUCRO_REAL', anexo: null, receita_12m: null }); setNovo('') } catch (e) { setErro((e as Error).message) }
    }
    if (!cnpjs) return null
    return (
        <Card data-bloco="cnpjs-da-conta" title="CNPJs da empresa" style={{ marginTop: 16 }}>
            <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
                Cada CNPJ tem o seu regime. No Simples Nacional, IRPJ, CSLL, ICMS e PIS/COFINS viram uma linha só, o DAS, calculado do Anexo e do faturamento dos últimos 12 meses; comissão, lucro, reserva e despesas seguem.
            </Typography.Paragraph>
            {cnpjs.length === 0 && <Typography.Text type="secondary">Nenhum CNPJ cadastrado.</Typography.Text>}
            {cnpjs.map((c) => <Linha key={`${c.id}:${c.regime_tributario}:${c.simples_anexo}:${c.simples_receita_12m}`} c={c} aoGravar={gravar} />)}
            <Space wrap style={{ marginTop: 8 }}>
                <Input aria-label="Novo CNPJ" style={{ width: 220 }} placeholder="CNPJ (14 dígitos)" value={novo} onChange={(e) => setNovo(e.target.value)} />
                <Button disabled={novo.replace(/\D/g, '').length !== 14} onClick={acrescentar}>+ Adicionar CNPJ</Button>
            </Space>
            {erro && <div style={{ marginTop: 8 }} data-erro-do-cnpj-novo><Alert type="error" showIcon message="O CNPJ não foi adicionado." description={erro} /></div>}
        </Card>
    )
}
