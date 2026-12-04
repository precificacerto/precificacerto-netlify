/**
 * @jest-environment node
 */
import forge from 'node-forge'
import { lerCertificadoA1, FalhaNaLeituraDoCertificado } from '../ler-certificado'

const asn1 = forge.asn1

// Uma chave só para todos os casos (gerar RSA é lento).
const chaves = forge.pki.rsa.generateKeyPair({ bits: 1024, e: 0x10001 })

function sanComCnpj(cnpj: string): string {
    // otherName [0] { OID 2.16.76.1.3.3, [0] EXPLICIT OCTET STRING "<cnpj>" }
    const otherName = asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [
        asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OID, false, asn1.oidToDer('2.16.76.1.3.3').getBytes()),
        asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0, true, [asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OCTETSTRING, false, cnpj)]),
    ])
    return asn1.toDer(asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, [otherName])).getBytes()
}

function gerarPfx(opcoes: { cn: string; cnpjNoSan?: string; senha: string; ate?: string }): Buffer {
    const cert = forge.pki.createCertificate()
    cert.publicKey = chaves.publicKey
    cert.serialNumber = '01'
    cert.validity.notBefore = new Date('2026-07-22T00:00:00Z')
    cert.validity.notAfter = new Date(`${opcoes.ate ?? '2027-07-22'}T00:00:00Z`)
    cert.setSubject([{ shortName: 'CN', value: opcoes.cn }, { shortName: 'O', value: 'ICP-Brasil' }])
    cert.setIssuer([{ shortName: 'CN', value: 'AC TESTE RFB G5' }])
    const exts: unknown[] = [{ name: 'basicConstraints', cA: false }]
    if (opcoes.cnpjNoSan) exts.push({ id: '2.5.29.17', critical: false, value: sanComCnpj(opcoes.cnpjNoSan) })
    cert.setExtensions(exts as never)
    cert.sign(chaves.privateKey, forge.md.sha256.create())
    const p12 = forge.pkcs12.toPkcs12Asn1(chaves.privateKey, [cert], opcoes.senha, { algorithm: '3des' })
    return Buffer.from(asn1.toDer(p12).getBytes(), 'binary')
}

describe('lerCertificadoA1', () => {
    it('lê o CNPJ do subjectAltName (OID 2.16.76.1.3.3), a razão social do CN e a validade', () => {
        const pfx = gerarPfx({ cn: 'ESQUADRIAS DE PAULA LTDA', cnpjNoSan: '94328960000129', senha: 's3nh@' })
        expect(lerCertificadoA1(pfx, 's3nh@')).toEqual({
            cnpj: '94328960000129',
            razaoSocial: 'ESQUADRIAS DE PAULA LTDA',
            validoDe: '2026-07-22',
            validoAte: '2027-07-22',
            emissor: 'AC TESTE RFB G5',
        })
    })

    it('sem o subjectAltName, lê o CNPJ do CN no formato "RAZAO:CNPJ"', () => {
        const pfx = gerarPfx({ cn: 'DE PAULA COMERCIO E SERVICO LTDA:53854800000136', senha: 'x' })
        const lido = lerCertificadoA1(pfx, 'x')
        expect(lido.cnpj).toBe('53854800000136')
        expect(lido.razaoSocial).toBe('DE PAULA COMERCIO E SERVICO LTDA')
    })

    it('senha errada recusa com nome, sem devolver dado', () => {
        const pfx = gerarPfx({ cn: 'X LTDA:94328960000129', senha: 'certa' })
        expect(() => lerCertificadoA1(pfx, 'errada')).toThrow(FalhaNaLeituraDoCertificado)
        try { lerCertificadoA1(pfx, 'errada') } catch (e) { expect((e as FalhaNaLeituraDoCertificado).motivo).toBe('senha_ou_arquivo') }
    })

    it('arquivo que não é .pfx recusa como senha_ou_arquivo', () => {
        try { lerCertificadoA1(Buffer.from('nao sou um certificado'), 'x'); throw new Error('não recusou') } catch (e) {
            expect((e as FalhaNaLeituraDoCertificado).motivo).toBe('senha_ou_arquivo')
        }
    })

    it('certificado sem CNPJ (e-CPF) recusa como sem_cnpj', () => {
        const pfx = gerarPfx({ cn: 'FULANO DE TAL:12345678901', senha: 'x' })
        try { lerCertificadoA1(pfx, 'x'); throw new Error('não recusou') } catch (e) {
            expect((e as FalhaNaLeituraDoCertificado).motivo).toBe('sem_cnpj')
        }
    })
})
