/**
 * Os CNPJs da empresa e o CNPJ da família (dono do produto, 06/12/2026).
 *
 * `CnpjsDaEmpresa`: o cartão SÓ DE LEITURA — os CNPJs são cadastrados pela própria conta (Configurações), cada um com o regime e, no Simples, o DAS CALCULADO
 * do Anexo e do faturamento de 12 meses. Sem cálculo = não informado (nunca zero): a família do CNPJ fica sem preço até existir, e a tela diz isso.
 * `CnpjDaFamilia`: na família, o botão Lucro Real / Simples Nacional; escolher o regime seleciona o CNPJ sozinho quando a empresa tem só um daquele regime,
 * e pede a escolha quando tem mais de um. A nota fiscal sairá pelo CNPJ vinculado (a emissão ainda não lê este vínculo).
 * Só aparece com a migração aplicada (`cnpjs_da_empresa` presente na leitura).
 */
import React from 'react'
import { Alert, Button, Radio, Select, Space, Typography, Card } from 'antd'
import type { CnpjDaEmpresa } from './arvore'

export type RegimeDoCnpjNaTela = CnpjDaEmpresa['regime_tributario']
export const ROTULO_DO_REGIME: Record<RegimeDoCnpjNaTela, string> = { LUCRO_REAL: 'Lucro Real', SIMPLES_NACIONAL: 'Simples Nacional' }
export const FRASE_DO_DAS_NAO_INFORMADO = 'Alíquota do DAS não calculada: a empresa precisa informar, em Configurações, o Anexo e o faturamento dos últimos 12 meses deste CNPJ; sem isso o preço das famílias dele não se forma.'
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
export const dasComoTexto = (v: CnpjDaEmpresa['das_calculado_pct']) => (v === null || v === undefined ? '' : String(v).replace('.', ','))
export const dasNaoCalculado = (c: CnpjDaEmpresa) => c.regime_tributario === 'SIMPLES_NACIONAL' && (c.das_calculado_pct === null || c.das_calculado_pct === undefined)

/** Os CNPJs da empresa, SÓ LEITURA: quem os cadastra é a própria conta, em Configurações. O DAS é o calculado do Anexo e do faturamento de 12 meses. */
export function CnpjsDaEmpresa({ cnpjs }: { cnpjs: CnpjDaEmpresa[] }) {
    return (
        <Card data-bloco="cnpjs-da-empresa" title="CNPJs da empresa" style={{ marginBottom: 16 }}>
            <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
                Cadastrados pela própria empresa, em Configurações da conta. No Simples Nacional o DAS é calculado do Anexo e do faturamento dos últimos 12 meses; aqui só se leem.
            </Typography.Paragraph>
            {cnpjs.length === 0 && <Typography.Text type="secondary">Nenhum CNPJ cadastrado pela empresa.</Typography.Text>}
            {cnpjs.map((c) => (
                <div key={c.id} data-cnpj-da-empresa={c.cnpj} style={{ marginBottom: 8 }}>
                    <Space wrap align="center">
                        <Typography.Text strong>{mascaraDoCnpj(c.cnpj)}</Typography.Text>
                        {c.nome && <Typography.Text type="secondary">{c.nome}</Typography.Text>}
                        <Typography.Text>{ROTULO_DO_REGIME[c.regime_tributario]}</Typography.Text>
                        {c.regime_tributario === 'SIMPLES_NACIONAL' && !dasNaoCalculado(c) && <Typography.Text data-das-calculado>{`DAS ${dasComoTexto(c.das_calculado_pct)}%`}</Typography.Text>}
                    </Space>
                    {dasNaoCalculado(c) && <div style={{ marginTop: 6 }} data-das-nao-informado><Alert type="warning" showIcon message={FRASE_DO_DAS_NAO_INFORMADO} /></div>}
                </div>
            ))}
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
            {atual?.regime_tributario === 'SIMPLES_NACIONAL' && dasNaoCalculado(atual) && (
                <div style={{ marginTop: 6 }} data-das-nao-informado><Alert type="warning" showIcon message={FRASE_DO_DAS_NAO_INFORMADO} /></div>
            )}
            {erro && <div style={{ marginTop: 6 }} data-erro-do-vinculo><Alert type="error" showIcon message="O CNPJ da família não foi salvo." description={erro} /></div>}
        </div>
    )
}
