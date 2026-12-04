/**
 * O estado da DEMONSTRAÇÃO do Fiscal (03/12/2026): regras tributárias, o complemento fiscal dos clientes (indicador de IE, código IBGE, consumidor
 * final, construtora, apelidos e obras), as empresas emitentes e o responsável técnico. Vive só nesta aba do navegador (sessionStorage); nada vai
 * ao banco. As três telas do Fiscal leem e escrevem o mesmo estado.
 */
import { useSyncExternalStore } from 'react'
import { REGRAS_INICIAIS, type RegraTributaria, type ResponsavelTecnico } from './regras-fiscais'

export type Obra = { id: string; nome: string; endereco: string; xMun: string; uf: string; cMun: string; cno: string }
export type ComplementoFiscal = {
    indIEDest?: 1 | 2 | 9; cMun?: string; consumidorFinal?: boolean; construtora?: boolean; emails?: string
    apelidos?: string[]; obras?: Obra[]
}
/** CRT da NF-e: 1 Simples Nacional, 2 Simples com excesso de sublimite, 3 Regime normal, 4 MEI. */
export type Crt = 1 | 2 | 3 | 4
export type CertificadoDaEmpresa = { cnpj: string; razaoSocial: string; validoDe: string; validoAte: string; emissor: string; arquivo: string; lidoEm: string }
export type EmpresaEmitente = {
    chave: string; nome: string; cnpj: string; ie: string; uf: string; crt: Crt; serie: number; proximoNumero: number
    csosn?: string; certificadoValidade: string; familiasQueVende: string
    // Onboarding em Configurações › Notas fiscais (04/12/2026). Opcionais: as empresas antigas da demonstração não os têm.
    razaoSocial?: string; nomeFantasia?: string; im?: string; cnae?: string
    cep?: string; logradouro?: string; numero?: string; complemento?: string; bairro?: string; xMun?: string; cMun?: string
    telefone?: string; email?: string
    ultimoNumero?: number; ambiente?: 'homologacao' | 'producao'; recebimentoAtivo?: boolean
    certificado?: CertificadoDaEmpresa
}
export type EstadoFiscal = {
    regras: RegraTributaria[]
    clientes: Record<string, ComplementoFiscal>
    empresas: EmpresaEmitente[]
    respTec: ResponsavelTecnico
    autXML: string[]
}

/** As duas empresas das notas reais (DANFEs Kumer, 03/12/2026): série, regime, IE e endereço lidos das notas; numeração e código IBGE a preencher. */
export const EMPRESAS_INICIAIS: EmpresaEmitente[] = [
    { chave: 'esquadrias', nome: 'Esquadrias De Paula', cnpj: '94.328.960/0001-29', ie: '128/0031015', uf: 'RS', crt: 3, serie: 1, proximoNumero: 0, certificadoValidade: '2027-07-22', familiasQueVende: 'PVC, ALUMINIO (produção própria, CFOP 5101)',
      razaoSocial: 'ESQUADRIAS DE PAULA LTDA', logradouro: 'ESTRADA DA BARRA', numero: '290', bairro: 'LAJEADINHO', xMun: 'SAO SEBASTIAO DO CAI', cep: '95760-000', ambiente: 'homologacao' },
    { chave: 'comercio', nome: 'De Paula Comércio e Serviço', cnpj: '53.854.800/0001-36', ie: '128/0063294', uf: 'RS', crt: 1, serie: 2, proximoNumero: 0, csosn: '103', certificadoValidade: '', familiasQueVende: 'PORTA (revenda das portas de giro, CFOP 5102)',
      razaoSocial: 'DE PAULA COMERCIO E SERVICO LTDA', logradouro: 'RUA DOS PINHEIROS', numero: '80', bairro: 'BARRA DO CADEIA', xMun: 'SAO SEBASTIAO DO CAI', cep: '95760-000', ambiente: 'homologacao' },
]

const CHAVE = 'pc-demonstracao-fiscal-v1'
const INICIAL: EstadoFiscal = { regras: REGRAS_INICIAIS, clientes: {}, empresas: EMPRESAS_INICIAIS, respTec: { cnpj: '', xContato: '', email: '', fone: '' }, autXML: [] }

let estado: EstadoFiscal | null = null
const ouvintes = new Set<() => void>()
function ler(): EstadoFiscal {
    if (estado) return estado
    try {
        const s = typeof window !== 'undefined' ? window.sessionStorage.getItem(CHAVE) : null
        estado = s ? { ...INICIAL, ...(JSON.parse(s) as Partial<EstadoFiscal>) } : INICIAL
    } catch {
        estado = INICIAL
    }
    return estado
}
export function gravarFiscal(muda: (e: EstadoFiscal) => EstadoFiscal) {
    estado = muda(ler())
    try { window.sessionStorage.setItem(CHAVE, JSON.stringify(estado)) } catch { /* sem sessionStorage: fica só na memória */ }
    ouvintes.forEach((o) => o())
}
export function useEstadoFiscal(): EstadoFiscal {
    return useSyncExternalStore((o) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }, ler, () => INICIAL)
}
