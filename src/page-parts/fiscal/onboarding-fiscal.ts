/**
 * A lógica do onboarding fiscal (Configurações › Notas fiscais, 04/12/2026), separada da tela para ser testada:
 * o que falta para cada empresa emitir, o CRT a partir do regime da conta, e a leitura das consultas públicas
 * (CNPJ na BrasilAPI e CEP no ViaCEP) para pré-preencher os dados.
 */
import type { Crt, EmpresaEmitente } from './estado-fiscal'

export const apenasDigitos = (v: string | undefined | null) => (v ?? '').replace(/\D/g, '')

export function mascaraCnpj(v: string): string {
    const d = apenasDigitos(v).slice(0, 14)
    if (d.length !== 14) return v
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

/** O regime da conta (tenant_settings.tax_regime) vira o CRT da nota. Sem regime, nulo: o cliente escolhe. */
export function crtDoRegime(regime: string | null | undefined): Crt | null {
    switch (regime) {
        case 'MEI': return 4
        case 'SIMPLES_NACIONAL': return 1
        case 'LUCRO_PRESUMIDO':
        case 'LUCRO_PRESUMIDO_RET':
        case 'LUCRO_REAL': return 3
        default: return null
    }
}

export const ROTULO_DO_CRT: Record<Crt, string> = {
    1: '1 — Simples Nacional',
    2: '2 — Simples Nacional, excesso de sublimite',
    3: '3 — Regime normal (Lucro Presumido ou Real)',
    4: '4 — MEI',
}

export type EtapaDaAtivacao = 'dados' | 'certificado' | 'numeracao' | 'teste' | 'producao' | 'recebimento'
export type SituacaoDaEtapa = { etapa: EtapaDaAtivacao; rotulo: string; pronta: boolean; falta: string[]; aguardaProvedor?: boolean }

/** O que falta para cada etapa. `hoje` em AAAA-MM-DD. */
export function situacaoDaEmpresa(e: EmpresaEmitente, hoje: string): SituacaoDaEtapa[] {
    const faltaDados: string[] = []
    if (apenasDigitos(e.cnpj).length !== 14) faltaDados.push('CNPJ')
    if (!(e.razaoSocial ?? e.nome)) faltaDados.push('Razão social')
    if (!e.ie) faltaDados.push('Inscrição estadual')
    if (!e.logradouro || !e.numero || !e.bairro) faltaDados.push('Endereço')
    if (apenasDigitos(e.cep).length !== 8) faltaDados.push('CEP')
    if (apenasDigitos(e.cMun).length !== 7) faltaDados.push('Código IBGE do município')
    if (!e.uf) faltaDados.push('UF')

    const faltaCert: string[] = []
    const validade = e.certificado?.validoAte ?? ''
    if (!e.certificado) faltaCert.push('Certificado A1 lido')
    else {
        if (apenasDigitos(e.certificado.cnpj) !== apenasDigitos(e.cnpj)) faltaCert.push('Certificado de outro CNPJ')
        if (validade && validade < hoje) faltaCert.push('Certificado vencido')
    }

    const faltaNum: string[] = []
    if (!e.serie || e.serie < 1) faltaNum.push('Série')
    if (e.ultimoNumero === undefined || e.ultimoNumero === null || e.ultimoNumero < 0) faltaNum.push('Último número emitido')

    return [
        { etapa: 'dados', rotulo: 'Dados da empresa', pronta: faltaDados.length === 0, falta: faltaDados },
        { etapa: 'certificado', rotulo: 'Certificado digital', pronta: faltaCert.length === 0, falta: faltaCert },
        { etapa: 'numeracao', rotulo: 'Série e numeração', pronta: faltaNum.length === 0, falta: faltaNum },
        { etapa: 'teste', rotulo: 'Nota de teste (homologação)', pronta: false, falta: [], aguardaProvedor: true },
        { etapa: 'producao', rotulo: 'Emissão em produção', pronta: e.ambiente === 'producao', falta: [], aguardaProvedor: true },
        { etapa: 'recebimento', rotulo: 'Recebimento automático das notas de compra', pronta: !!e.recebimentoAtivo, falta: [], aguardaProvedor: true },
    ]
}

/** O que a BrasilAPI devolve do CNPJ, só os campos usados. */
export type RespostaCnpj = {
    razao_social?: string; nome_fantasia?: string; cnae_fiscal?: number | string; cnae_fiscal_descricao?: string
    logradouro?: string; descricao_tipo_de_logradouro?: string; numero?: string; complemento?: string; bairro?: string
    cep?: string | number; municipio?: string; uf?: string; codigo_municipio_ibge?: number | string
    ddd_telefone_1?: string; email?: string | null; opcao_pelo_simples?: boolean | null; opcao_pelo_mei?: boolean | null
    descricao_situacao_cadastral?: string
}

/** Os campos da empresa vindos da consulta de CNPJ. Campo ausente na resposta não sobrescreve (ausente ≠ vazio). */
export function dadosDaConsultaDeCnpj(r: RespostaCnpj): Partial<EmpresaEmitente> & { situacao?: string; crtSugerido?: Crt } {
    const out: Partial<EmpresaEmitente> & { situacao?: string; crtSugerido?: Crt } = {}
    const txt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
    const razao = txt(r.razao_social); if (razao) { out.razaoSocial = razao; out.nome = razao }
    const fantasia = txt(r.nome_fantasia); if (fantasia) out.nomeFantasia = fantasia
    if (r.cnae_fiscal !== undefined && r.cnae_fiscal !== null && `${r.cnae_fiscal}`.trim()) out.cnae = `${r.cnae_fiscal}${r.cnae_fiscal_descricao ? ` — ${r.cnae_fiscal_descricao}` : ''}`
    const tipo = txt(r.descricao_tipo_de_logradouro); const lograd = txt(r.logradouro)
    if (lograd) out.logradouro = tipo && !lograd.toUpperCase().startsWith(tipo.toUpperCase()) ? `${tipo} ${lograd}` : lograd
    const numero = txt(r.numero); if (numero) out.numero = numero
    const compl = txt(r.complemento); if (compl) out.complemento = compl
    const bairro = txt(r.bairro); if (bairro) out.bairro = bairro
    const cep = apenasDigitos(`${r.cep ?? ''}`); if (cep.length === 8) out.cep = `${cep.slice(0, 5)}-${cep.slice(5)}`
    const mun = txt(r.municipio); if (mun) out.xMun = mun
    const uf = txt(r.uf); if (uf) out.uf = uf.toUpperCase()
    const ibge = apenasDigitos(`${r.codigo_municipio_ibge ?? ''}`); if (ibge.length === 7) out.cMun = ibge
    const fone = txt(r.ddd_telefone_1); if (fone) out.telefone = fone
    const email = txt(r.email); if (email) out.email = email.toLowerCase()
    const sit = txt(r.descricao_situacao_cadastral); if (sit) out.situacao = sit
    if (r.opcao_pelo_mei === true) out.crtSugerido = 4
    else if (r.opcao_pelo_simples === true) out.crtSugerido = 1
    else if (r.opcao_pelo_simples === false) out.crtSugerido = 3
    return out
}

/** O ViaCEP devolve `ibge` (7 dígitos) e o endereço; `erro: true` quando o CEP não existe. */
export type RespostaCep = { erro?: boolean | string; logradouro?: string; bairro?: string; localidade?: string; uf?: string; ibge?: string }
export function dadosDaConsultaDeCep(r: RespostaCep): Partial<EmpresaEmitente> | null {
    if (r.erro) return null
    const out: Partial<EmpresaEmitente> = {}
    if (apenasDigitos(r.ibge).length === 7) out.cMun = apenasDigitos(r.ibge)
    if (r.localidade) out.xMun = r.localidade.toUpperCase()
    if (r.uf) out.uf = r.uf.toUpperCase()
    if (r.logradouro) out.logradouro = r.logradouro.toUpperCase()
    if (r.bairro) out.bairro = r.bairro.toUpperCase()
    return out
}

/** Junta a consulta à empresa: só preenche o que está vazio, a não ser que `sobrescrever` seja verdadeiro. */
export function preencherVazios<T extends object>(atual: T, novo: Partial<T>, sobrescrever = false): T {
    const out = { ...atual }
    for (const [k, v] of Object.entries(novo) as Array<[keyof T, T[keyof T]]>) {
        if (v === undefined) continue
        const cur = out[k] as unknown
        if (sobrescrever || cur === undefined || cur === null || cur === '') out[k] = v
    }
    return out
}

/** Dias até o vencimento, contados de `hoje` (AAAA-MM-DD). Negativo = vencido. */
export function diasAteVencer(validoAte: string, hoje: string): number {
    return Math.round((new Date(`${validoAte}T12:00:00Z`).getTime() - new Date(`${hoje}T12:00:00Z`).getTime()) / 86400000)
}
