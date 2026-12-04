/**
 * Estado da DEMONSTRAÇÃO de Clientes › Contratos (04/12/2026). Vive só nesta aba do navegador (sessionStorage); nada vai
 * ao banco e nada vai ao provedor de assinatura. A persistência real (tabelas com RLS, adaptador do provedor, webhook)
 * está em `ESPEC_Contratos_ZapSign_por_CNPJ` e é Nível 3.
 */
import { useSyncExternalStore } from 'react'
import type { NaturezaDoContrato } from './modelos-de-referencia'
import type { ItemDoContrato, Parcela, Titular } from './contratos'

export type OrigemDoModelo = 'referencia' | 'arquivo' | 'colado'
export type ModeloDaEmpresa = { natureza: NaturezaDoContrato; origem: OrigemDoModelo; nomeArquivo: string; texto: string; versao: number; atualizadoEm: string }

export type Disparo = 'automatico' | 'manual'
export type Destino = 'cliente' | 'vendedor' | 'os_dois'
export type EnvioDaEmpresa = { disparo: Disparo; destino: Destino; testemunhas: boolean }

export type StatusDoContrato = 'falta_dado' | 'pronto' | 'enviado' | 'assinado_parcial' | 'assinado' | 'recusado' | 'cancelado'
export type Signatario = { nome: string; papel: 'empresa' | 'titular' | 'testemunha'; whatsapp?: string; email?: string; link: string; assinadoEm?: string }
export type EventoDoContrato = { quando: string; oque: string }

export type Contrato = {
    id: string
    empresaChave: string
    clienteId?: string
    clienteNome: string
    proposta: string
    vendedor: string
    obraEndereco: string
    titulares: Titular[]
    itens: ItemDoContrato[]
    valorTotal: number
    parcelas: Parcela[]
    versaoModelo: number
    texto: string
    faltando: string[]
    status: StatusDoContrato
    signatarios: Signatario[]
    criadoEm: string
    enviadoEm?: string
    assinadoEm?: string
    eventos: EventoDoContrato[]
}

export type ProvedorDeAssinatura = { provedor: 'autentique' | 'zapsign'; ambiente: 'sandbox' | 'producao'; ativo: boolean }

export type EstadoContratos = {
    provedor: ProvedorDeAssinatura
    modelos: Record<string, ModeloDaEmpresa>
    envio: Record<string, EnvioDaEmpresa>
    contratos: Contrato[]
}

export const ENVIO_PADRAO: EnvioDaEmpresa = { disparo: 'automatico', destino: 'cliente', testemunhas: false }

const CHAVE = 'pc-demonstracao-contratos-v1'
const INICIAL: EstadoContratos = { provedor: { provedor: 'autentique', ambiente: 'sandbox', ativo: false }, modelos: {}, envio: {}, contratos: [] }

let estado: EstadoContratos | null = null
const ouvintes = new Set<() => void>()
function ler(): EstadoContratos {
    if (estado) return estado
    try {
        const s = typeof window !== 'undefined' ? window.sessionStorage.getItem(CHAVE) : null
        estado = s ? { ...INICIAL, ...(JSON.parse(s) as Partial<EstadoContratos>) } : INICIAL
    } catch {
        estado = INICIAL
    }
    return estado
}
export function gravarContratos(muda: (e: EstadoContratos) => EstadoContratos) {
    estado = muda(ler())
    try { window.sessionStorage.setItem(CHAVE, JSON.stringify(estado)) } catch { /* sem sessionStorage: fica só na memória */ }
    ouvintes.forEach((o) => o())
}
export function useEstadoContratos(): EstadoContratos {
    return useSyncExternalStore((o) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }, ler, () => INICIAL)
}

/** A empresa que vende o que ela mesma fabrica assina como indústria; a que revende, como revenda. */
export function naturezaPadrao(familiasQueVende: string): NaturezaDoContrato {
    return /revenda/i.test(familiasQueVende) ? 'revenda' : 'industria'
}

/** O status depois de gerar: com falta → falta_dado; completo → enviado no disparo automático, pronto no manual. */
export function statusAoGerar(faltando: string[], disparo: Disparo): StatusDoContrato {
    if (faltando.length) return 'falta_dado'
    return disparo === 'automatico' ? 'enviado' : 'pronto'
}

/** Depois de uma assinatura: todos os signatários assinaram → assinado; senão, parcial. */
export function statusAposAssinatura(signatarios: Signatario[]): StatusDoContrato {
    return signatarios.every((s) => s.assinadoEm) ? 'assinado' : 'assinado_parcial'
}

export const ROTULO_DO_STATUS: Record<StatusDoContrato, { texto: string; cor: string }> = {
    falta_dado: { texto: 'Falta dado', cor: 'red' },
    pronto: { texto: 'Pronto para enviar', cor: 'gold' },
    enviado: { texto: 'Aguardando assinatura', cor: 'blue' },
    assinado_parcial: { texto: 'Assinado em parte', cor: 'cyan' },
    assinado: { texto: 'Assinado', cor: 'green' },
    recusado: { texto: 'Recusado', cor: 'volcano' },
    cancelado: { texto: 'Cancelado', cor: 'default' },
}
