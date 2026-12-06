/**
 * Os CNPJs da empresa e o CNPJ da família (dono do produto, 06/12/2026).
 *
 * `CnpjsDaEmpresa`: o cartão do onboarding da conta — cada CNPJ com o regime (Lucro Real ou Simples Nacional) e, no Simples, a alíquota ÚNICA do DAS em %.
 * Alíquota vazia = não informada (nunca zero): a família do CNPJ fica sem preço até ela existir, e a tela diz isso.
 * `CnpjDaFamilia`: na família, o botão Lucro Real / Simples Nacional; escolher o regime seleciona o CNPJ sozinho quando a empresa tem só um daquele regime,
 * e pede a escolha quando tem mais de um. A nota fiscal sairá pelo CNPJ vinculado (a emissão ainda não lê este vínculo).
 * Só aparece com a migração aplicada (`cnpjs_da_empresa` presente na leitura).
 */
import React from 'react'
import { Alert, Button, Input, Radio, Select, Space, Typography, Card } from 'antd'
import type { CnpjDaEmpresa } from './arvore'

export type RegimeDoCnpjNaTela = CnpjDaEmpresa['regime_tributario']
export const ROTULO_DO_REGIME: Record<RegimeDoCnpjNaTela, string> = { LUCRO_REAL: 'Lucro Real', SIMPLES_NACIONAL: 'Simples Nacional' }
export const FRASE_DO_DAS_NAO_INFORMADO = 'Alíquota do DAS não informada: o preço das famílias deste CNPJ não se forma até ela ser preenchida.'
export const FRASE_DO_CNPJ_COM_MAIS_DE_UM = 'A empresa tem mais de um CNPJ neste regime: escolha por qual a família compra, precifica e emite.'
export const FRASE_SEM_CNPJ_NO_REGIME = 'A empresa não tem CNPJ cadastrado neste regime: cadastre-o em "CNPJs da empresa".'

export const mascaraDoCnpj = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')

/** Os CNPJs do regime escolhido. Pura. */
export const cnpjsDoRegime = (cnpjs: CnpjDaEmpresa[], regime: RegimeDoCnpjNaTela) => cnpjs.filter((c) => c.regime_tributario === regime)
/** O CNPJ que se seleciona sozinho ao escolher o regime: o único daquele regime; senão `null` (a escolha é do usuário). Pura. */
export const cnpjAutomatico = (cnpjs: CnpjDaEmpresa[], regime: RegimeDoCnpjNaTela): CnpjDaEmpresa | null => {
    const l = cnpjsDoRegime(cnpjs, regime)
    return l.length === 1 ? l[0] : null
}
export const dasComoTexto = (v: CnpjDaEmpresa['das_aliquota_pct']) => (v === null || v === undefined || v === '' ? '' : String(v).replace('.', ','))

type Gravar = (c: { cnpj: string; nome: string; regime: RegimeDoCnpjNaTela; das: string }) => Promise<void>

function LinhaDoCnpj({ c, aoGravar }: { c: CnpjDaEmpresa; aoGravar: Gravar }) {
    const [regime, setRegime] = React.useState<RegimeDoCnpjNaTela>(c.regime_tributario)
    const [das, setDas] = React.useState(dasComoTexto(c.das_aliquota_pct))
    const [gravando, setGravando] = React.useState(false)
    const [erro, setErro] = React.useState<string | null>(null)
    const mudou = regime !== c.regime_tributario || das !== dasComoTexto(c.das_aliquota_pct)
    async function salvar() {
        setGravando(true); setErro(null)
        try { await aoGravar({ cnpj: c.cnpj, nome: c.nome ?? '', regime, das: regime === 'SIMPLES_NACIONAL' ? das : '' }) } catch (e) { setErro((e as Error).message) } finally { setGravando(false) }
    }
    return (
        <div data-cnpj-da-empresa={c.cnpj} style={{ marginBottom: 12 }}>
            <Space wrap align="center">
                <Typography.Text strong>{mascaraDoCnpj(c.cnpj)}</Typography.Text>
                {c.nome && <Typography.Text type="secondary">{c.nome}</Typography.Text>}
                <Radio.Group value={regime} onChange={(e) => { setRegime(e.target.value); if (e.target.value !== 'SIMPLES_NACIONAL') setDas('') }} optionType="button"
                    options={(['LUCRO_REAL', 'SIMPLES_NACIONAL'] as const).map((r) => ({ value: r, label: ROTULO_DO_REGIME[r] }))} />
                {regime === 'SIMPLES_NACIONAL' && (
                    <Input aria-label={`Alíquota do DAS de ${mascaraDoCnpj(c.cnpj)}`} style={{ width: 150 }} suffix="%" placeholder="DAS (%)" value={das} inputMode="decimal" onChange={(e) => setDas(e.target.value)} />
                )}
                <Button type="primary" disabled={!mudou} loading={gravando} onClick={salvar}>Salvar</Button>
            </Space>
            {regime === 'SIMPLES_NACIONAL' && das.trim() === '' && <div style={{ marginTop: 6 }} data-das-nao-informado><Alert type="warning" showIcon message={FRASE_DO_DAS_NAO_INFORMADO} /></div>}
            {erro && <div style={{ marginTop: 6 }} data-erro-do-cnpj><Alert type="error" showIcon message="O CNPJ não foi salvo." description={erro} /></div>}
        </div>
    )
}

export function CnpjsDaEmpresa({ cnpjs, aoGravar }: { cnpjs: CnpjDaEmpresa[]; aoGravar: Gravar }) {
    const [novo, setNovo] = React.useState('')
    const [erro, setErro] = React.useState<string | null>(null)
    async function acrescentar() {
        setErro(null)
        try { await aoGravar({ cnpj: novo, nome: '', regime: 'LUCRO_REAL', das: '' }); setNovo('') } catch (e) { setErro((e as Error).message) }
    }
    return (
        <Card data-bloco="cnpjs-da-empresa" title="CNPJs da empresa" style={{ marginBottom: 16 }}>
            <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
                Cada CNPJ tem o seu regime. No Simples Nacional, IRPJ, CSLL, ICMS e PIS/COFINS viram uma linha só, o DAS, na alíquota que você informa aqui; comissão, lucro, reserva e despesas seguem.
            </Typography.Paragraph>
            {cnpjs.length === 0 && <Typography.Text type="secondary">Nenhum CNPJ cadastrado.</Typography.Text>}
            {cnpjs.map((c) => <LinhaDoCnpj key={`${c.id}:${c.regime_tributario}:${c.das_aliquota_pct}`} c={c} aoGravar={aoGravar} />)}
            <Space wrap style={{ marginTop: 8 }}>
                <Input aria-label="Novo CNPJ" style={{ width: 220 }} placeholder="CNPJ (14 dígitos)" value={novo} onChange={(e) => setNovo(e.target.value)} />
                <Button disabled={novo.replace(/\D/g, '').length !== 14} onClick={acrescentar}>+ Adicionar CNPJ</Button>
            </Space>
            {erro && <div style={{ marginTop: 8 }} data-erro-do-cnpj-novo><Alert type="error" showIcon message="O CNPJ não foi adicionado." description={erro} /></div>}
        </Card>
    )
}

/** O botão Lucro Real / Simples Nacional da família: escolher o regime seleciona o CNPJ (sozinho, se só houver um). */
export function CnpjDaFamilia({ cnpjs, cnpjId, travado, aoVincular }: {
    cnpjs: CnpjDaEmpresa[]; cnpjId: string | null; travado: boolean; aoVincular: (cnpjId: string | null) => Promise<void>
}) {
    const [gravando, setGravando] = React.useState(false)
    const [erro, setErro] = React.useState<string | null>(null)
    const atual = cnpjs.find((c) => c.id === cnpjId) ?? null
    const [regimeEscolhido, setRegimeEscolhido] = React.useState<RegimeDoCnpjNaTela | null>(null)
    const regime = regimeEscolhido ?? atual?.regime_tributario ?? null
    async function vincular(id: string | null) {
        setGravando(true); setErro(null)
        try { await aoVincular(id); setRegimeEscolhido(null) } catch (e) { setErro((e as Error).message) } finally { setGravando(false) }
    }
    function escolherRegime(r: RegimeDoCnpjNaTela) {
        setRegimeEscolhido(r)
        const auto = cnpjAutomatico(cnpjs, r)
        if (auto && auto.id !== cnpjId) void vincular(auto.id)
    }
    const doRegime = regime ? cnpjsDoRegime(cnpjs, regime) : []
    return (
        <div data-cnpj-da-familia style={{ marginBottom: 12 }}>
            <Space wrap align="center">
                <Typography.Text strong>Regime / CNPJ:</Typography.Text>
                <Radio.Group value={regime} disabled={travado || gravando} optionType="button" onChange={(e) => escolherRegime(e.target.value)}
                    options={(['LUCRO_REAL', 'SIMPLES_NACIONAL'] as const).map((r) => ({ value: r, label: ROTULO_DO_REGIME[r] }))} />
                {regime && doRegime.length > 1 && (
                    <Select aria-label="CNPJ da família" style={{ minWidth: 260 }} placeholder="Escolha o CNPJ" loading={gravando} disabled={travado || gravando}
                        value={atual && atual.regime_tributario === regime ? atual.id : undefined} onChange={(id) => vincular(id)}
                        options={doRegime.map((c) => ({ value: c.id, label: `${mascaraDoCnpj(c.cnpj)}${c.nome ? ` — ${c.nome}` : ''}` }))} />
                )}
                {atual && <Typography.Text type="secondary" data-cnpj-vinculado>{mascaraDoCnpj(atual.cnpj)}</Typography.Text>}
                {atual && <Button size="small" disabled={travado || gravando} onClick={() => vincular(null)}>Desvincular</Button>}
            </Space>
            {regime && doRegime.length === 0 && <div style={{ marginTop: 6 }}><Alert type="warning" showIcon message={FRASE_SEM_CNPJ_NO_REGIME} /></div>}
            {regime && doRegime.length > 1 && !atual && <div style={{ marginTop: 6 }}><Alert type="info" showIcon message={FRASE_DO_CNPJ_COM_MAIS_DE_UM} /></div>}
            {atual?.regime_tributario === 'SIMPLES_NACIONAL' && (atual.das_aliquota_pct === null || atual.das_aliquota_pct === '') && (
                <div style={{ marginTop: 6 }} data-das-nao-informado><Alert type="warning" showIcon message={FRASE_DO_DAS_NAO_INFORMADO} /></div>
            )}
            {erro && <div style={{ marginTop: 6 }} data-erro-do-vinculo><Alert type="error" showIcon message="O CNPJ da família não foi salvo." description={erro} /></div>}
        </div>
    )
}
