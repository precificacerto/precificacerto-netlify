/**
 * Lê um certificado digital e-CNPJ A1 (.pfx / .p12) com a senha e devolve o que o onboarding fiscal precisa:
 * CNPJ, razão social, validade e emissor (dono do produto, 04/12/2026 — ESPEC_Onboarding_Fiscal_em_Configuracoes).
 *
 * Só leitura: nada é gravado aqui. A senha não sai desta função e não vai para log.
 *
 * Onde o ICP-Brasil põe o CNPJ:
 *  1. no `subjectAltName`, no otherName de OID 2.16.76.1.3.3 (o CNPJ da pessoa jurídica titular) — a fonte oficial;
 *  2. no CN do titular, no formato "RAZAO SOCIAL:14 dígitos" — usado quando o (1) não é legível.
 * Sem CNPJ em nenhum dos dois, a leitura recusa com nome (um e-CPF ou outro certificado não serve para emitir NF-e).
 */
import forge from 'node-forge'

export type CertificadoLido = {
    cnpj: string // 14 dígitos, sem máscara
    razaoSocial: string
    validoDe: string // AAAA-MM-DD
    validoAte: string // AAAA-MM-DD
    emissor: string
}

export class FalhaNaLeituraDoCertificado extends Error {
    constructor(public motivo: 'senha_ou_arquivo' | 'sem_certificado' | 'sem_cnpj', mensagem: string) {
        super(mensagem)
        this.name = 'FalhaNaLeituraDoCertificado'
    }
}

const OID_CNPJ_ICP_BRASIL = '2.16.76.1.3.3'

function dataIso(d: Date): string {
    return d.toISOString().slice(0, 10)
}

/** Procura o otherName 2.16.76.1.3.3 dentro do subjectAltName (estrutura ASN.1 crua). */
function cnpjDoSubjectAltName(cert: forge.pki.Certificate): string | null {
    const ext = cert.getExtension('subjectAltName') as { value?: string } | null
    if (!ext || typeof ext.value !== 'string') return null
    let asn1: forge.asn1.Asn1
    try {
        asn1 = forge.asn1.fromDer(ext.value)
    } catch {
        return null
    }
    const nomes = Array.isArray(asn1.value) ? (asn1.value as forge.asn1.Asn1[]) : []
    for (const nome of nomes) {
        // otherName = [0] { type-id OID, [0] EXPLICIT value }
        if (nome.tagClass !== forge.asn1.Class.CONTEXT_SPECIFIC || nome.type !== 0 || !Array.isArray(nome.value)) continue
        const [oid, valor] = nome.value as forge.asn1.Asn1[]
        if (!oid || typeof oid.value !== 'string') continue
        if (forge.asn1.derToOid(oid.value) !== OID_CNPJ_ICP_BRASIL) continue
        const texto = textoDoAsn1(valor)
        const digitos = texto.replace(/\D/g, '')
        if (digitos.length >= 14) return digitos.slice(0, 14)
    }
    return null
}

function textoDoAsn1(no: forge.asn1.Asn1 | undefined): string {
    if (!no) return ''
    if (typeof no.value === 'string') return no.value
    if (Array.isArray(no.value)) return (no.value as forge.asn1.Asn1[]).map(textoDoAsn1).join('')
    return ''
}

function campo(attrs: forge.pki.CertificateField[], nome: string): string {
    const a = attrs.find((x) => x.shortName === nome || x.name === nome)
    return a && typeof a.value === 'string' ? a.value : ''
}

/** Lê o .pfx. `arquivo` são os bytes do arquivo (Buffer ou binário em string). */
export function lerCertificadoA1(arquivo: Buffer, senha: string): CertificadoLido {
    let p12: forge.pkcs12.Pkcs12Pfx
    try {
        const der = forge.util.createBuffer(arquivo.toString('binary'))
        const asn1 = forge.asn1.fromDer(der)
        p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, senha)
    } catch {
        throw new FalhaNaLeituraDoCertificado('senha_ou_arquivo', 'Senha incorreta ou arquivo que não é um certificado A1 (.pfx).')
    }

    const bolsas = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
    const certs = bolsas.map((b) => b.cert).filter((c): c is forge.pki.Certificate => !!c)
    if (certs.length === 0) throw new FalhaNaLeituraDoCertificado('sem_certificado', 'O arquivo não traz certificado.')

    // O certificado do titular é o que tem a chave privada; sem o casamento, o primeiro que não é autoridade (sem basicConstraints cA).
    const chaves = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []
    const idDaChave = chaves[0]?.attributes?.localKeyId?.[0]
    const titular =
        (idDaChave && bolsas.find((b) => b.attributes?.localKeyId?.[0] === idDaChave)?.cert) ||
        certs.find((c) => !(c.getExtension('basicConstraints') as { cA?: boolean } | null)?.cA) ||
        certs[0]

    const cn = campo(titular.subject.attributes, 'CN')
    const [nomeDoCn, cnpjDoCn] = cn.includes(':') ? [cn.slice(0, cn.lastIndexOf(':')), cn.slice(cn.lastIndexOf(':') + 1)] : [cn, '']
    const cnpj = cnpjDoSubjectAltName(titular) ?? (cnpjDoCn.replace(/\D/g, '').length === 14 ? cnpjDoCn.replace(/\D/g, '') : null)
    if (!cnpj) throw new FalhaNaLeituraDoCertificado('sem_cnpj', 'O certificado não tem CNPJ: para emitir NF-e é preciso um e-CNPJ A1.')

    return {
        cnpj,
        razaoSocial: (nomeDoCn || campo(titular.subject.attributes, 'O')).trim(),
        validoDe: dataIso(titular.validity.notBefore),
        validoAte: dataIso(titular.validity.notAfter),
        emissor: campo(titular.issuer.attributes, 'CN') || campo(titular.issuer.attributes, 'O'),
    }
}
