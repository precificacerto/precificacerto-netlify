import { crtDoRegime, situacaoDaEmpresa, dadosDaConsultaDeCnpj, dadosDaConsultaDeCep, preencherVazios, mascaraCnpj, diasAteVencer } from '../onboarding-fiscal'
import type { EmpresaEmitente } from '../estado-fiscal'

const completa: EmpresaEmitente = {
    chave: 'x', nome: 'ESQUADRIAS DE PAULA LTDA', razaoSocial: 'ESQUADRIAS DE PAULA LTDA', cnpj: '94.328.960/0001-29', ie: '128/0031015', uf: 'RS', crt: 3,
    serie: 1, proximoNumero: 0, ultimoNumero: 1597, certificadoValidade: '', familiasQueVende: '',
    logradouro: 'ESTRADA DA BARRA', numero: '290', bairro: 'LAJEADINHO', cep: '95760-000', cMun: '4319802', xMun: 'SAO SEBASTIAO DO CAI',
    certificado: { cnpj: '94328960000129', razaoSocial: 'ESQUADRIAS DE PAULA LTDA', validoDe: '2026-07-22', validoAte: '2027-07-22', emissor: 'AC', arquivo: 'a.pfx', lidoEm: '2026-12-04' },
}
const etapa = (e: EmpresaEmitente, nome: string) => situacaoDaEmpresa(e, '2026-12-04').find((s) => s.etapa === nome)!

describe('crtDoRegime', () => {
    it('mapeia o regime da conta para o CRT da nota', () => {
        expect(crtDoRegime('SIMPLES_NACIONAL')).toBe(1)
        expect(crtDoRegime('MEI')).toBe(4)
        expect(crtDoRegime('LUCRO_REAL')).toBe(3)
        expect(crtDoRegime('LUCRO_PRESUMIDO')).toBe(3)
        expect(crtDoRegime('SIMPLES_HIBRIDO')).toBeNull()
        expect(crtDoRegime(undefined)).toBeNull()
    })
})

describe('situacaoDaEmpresa', () => {
    it('empresa completa: dados, certificado e numeração prontos; teste, produção e recebimento aguardam o provedor', () => {
        const s = situacaoDaEmpresa(completa, '2026-12-04')
        expect(s.filter((x) => x.pronta).map((x) => x.etapa)).toEqual(['dados', 'certificado', 'numeracao'])
        expect(s.filter((x) => x.aguardaProvedor).map((x) => x.etapa)).toEqual(['teste', 'producao', 'recebimento'])
    })
    it('nomeia o que falta nos dados', () => {
        expect(etapa({ ...completa, ie: '', cMun: '43198' }, 'dados').falta).toEqual(['Inscrição estadual', 'Código IBGE do município'])
    })
    it('recusa certificado de outro CNPJ e certificado vencido', () => {
        expect(etapa({ ...completa, certificado: { ...completa.certificado!, cnpj: '53854800000136' } }, 'certificado').falta).toEqual(['Certificado de outro CNPJ'])
        expect(etapa({ ...completa, certificado: { ...completa.certificado!, validoAte: '2026-12-03' } }, 'certificado').falta).toEqual(['Certificado vencido'])
        expect(etapa({ ...completa, certificado: undefined }, 'certificado').falta).toEqual(['Certificado A1 lido'])
    })
    it('sem último número, a numeração não fica pronta (ausente não vira zero)', () => {
        expect(etapa({ ...completa, ultimoNumero: undefined }, 'numeracao').falta).toEqual(['Último número emitido'])
        expect(etapa({ ...completa, ultimoNumero: 0 }, 'numeracao').pronta).toBe(true)
    })
})

describe('consultas públicas', () => {
    it('CNPJ: monta o endereço, o IBGE, o CNAE e sugere o CRT pelo Simples', () => {
        const d = dadosDaConsultaDeCnpj({
            razao_social: 'ESQUADRIAS DE PAULA LTDA', nome_fantasia: '', cnae_fiscal: 2512800, cnae_fiscal_descricao: 'Fabricação de esquadrias de metal',
            descricao_tipo_de_logradouro: 'ESTRADA', logradouro: 'DA BARRA', numero: '290', bairro: 'LAJEADINHO', cep: '95760000',
            municipio: 'SAO SEBASTIAO DO CAI', uf: 'rs', codigo_municipio_ibge: 4319802, opcao_pelo_simples: false, descricao_situacao_cadastral: 'ATIVA',
        })
        expect(d).toEqual({
            razaoSocial: 'ESQUADRIAS DE PAULA LTDA', nome: 'ESQUADRIAS DE PAULA LTDA', cnae: '2512800 — Fabricação de esquadrias de metal',
            logradouro: 'ESTRADA DA BARRA', numero: '290', bairro: 'LAJEADINHO', cep: '95760-000', xMun: 'SAO SEBASTIAO DO CAI', uf: 'RS',
            cMun: '4319802', situacao: 'ATIVA', crtSugerido: 3,
        })
        expect('nomeFantasia' in d).toBe(false)
    })
    it('CNPJ do MEI e do Simples', () => {
        expect(dadosDaConsultaDeCnpj({ opcao_pelo_mei: true, opcao_pelo_simples: true }).crtSugerido).toBe(4)
        expect(dadosDaConsultaDeCnpj({ opcao_pelo_simples: true }).crtSugerido).toBe(1)
        expect(dadosDaConsultaDeCnpj({ opcao_pelo_simples: null }).crtSugerido).toBeUndefined()
    })
    it('CEP: traz o IBGE; CEP inexistente devolve nulo', () => {
        expect(dadosDaConsultaDeCep({ ibge: '4319802', localidade: 'São Sebastião do Caí', uf: 'rs' })).toEqual({ cMun: '4319802', xMun: 'SÃO SEBASTIÃO DO CAÍ', uf: 'RS' })
        expect(dadosDaConsultaDeCep({ erro: true })).toBeNull()
    })
    it('preencherVazios não sobrescreve o que o cliente digitou, a menos que peça', () => {
        expect(preencherVazios({ ie: '123', cMun: '' }, { ie: '999', cMun: '4319802' })).toEqual({ ie: '123', cMun: '4319802' })
        expect(preencherVazios({ ie: '123' }, { ie: '999' }, true)).toEqual({ ie: '999' })
    })
    it('mascaraCnpj', () => {
        expect(mascaraCnpj('94328960000129')).toBe('94.328.960/0001-29')
        expect(mascaraCnpj('123')).toBe('123')
    })
})

describe('diasAteVencer', () => {
    it('conta os dias e fica negativo depois do vencimento', () => {
        expect(diasAteVencer('2027-07-22', '2027-06-22')).toBe(30)
        expect(diasAteVencer('2027-07-22', '2027-07-23')).toBe(-1)
    })
})
