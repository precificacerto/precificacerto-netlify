/**
 * O PONTO DE INTEGRAÇÃO COM A API DE EMISSÃO (dono do produto, 29/12/2026): a empresa vai contratar uma API que assina com o certificado A1
 * dela, transmite à SEFAZ e devolve o XML autorizado e o DANFE. Até lá, o emissor é o "não configurado", que recusa cada operação com a frase
 * nomeada — nunca finge que emitiu.
 *
 * Quando a API entrar: uma implementação desta interface (o provedor escolhido), escolhida por `emissorDaEmpresa`. A nota autorizada alimenta
 * o SPED (C100/C190 de saída e a apuração), no lugar da importação do XML de saída; e NÃO move o estoque (#649).
 */
export type ResultadoDoEmissor =
    | { ok: true; situacao: 'AUTORIZADA' | 'PROCESSANDO' | 'REJEITADA' | 'CANCELADA'; chave: string | null; protocolo: string | null; xmlAutorizado: string | null; motivo: string | null }
    | { ok: false; recusa: string }

export interface EmissorDeNfe {
    readonly nome: string
    /** Recebe o XML do rascunho (não assinado); a API assina, transmite e devolve o resultado. */
    emitir(xmlDoRascunho: string): Promise<ResultadoDoEmissor>
    consultar(chave: string): Promise<ResultadoDoEmissor>
    /** Justificativa de 15 a 1000 caracteres (a SEFAZ exige). */
    cancelar(chave: string, justificativa: string): Promise<ResultadoDoEmissor>
    /** Correção de 15 a 1000 caracteres; não corrige valor, imposto, destinatário nem data. */
    cartaDeCorrecao(chave: string, correcao: string): Promise<ResultadoDoEmissor>
}

export const RECUSA_EMISSOR_NAO_CONFIGURADO =
    'Emissor de NF-e não configurado: a empresa ainda não contratou a API de emissão (ela assina com o certificado A1, transmite à SEFAZ e devolve o XML autorizado). O rascunho fica salvo; nada foi enviado.'

const recusa = async (): Promise<ResultadoDoEmissor> => ({ ok: false, recusa: RECUSA_EMISSOR_NAO_CONFIGURADO })

export const emissorNaoConfigurado: EmissorDeNfe = {
    nome: 'não configurado',
    emitir: recusa,
    consultar: recusa,
    cancelar: recusa,
    cartaDeCorrecao: recusa,
}

/** O emissor da empresa. Hoje nenhuma tem API contratada: todas recebem o "não configurado" (a escolha por empresa entra com a API). */
export function emissorDaEmpresa(): EmissorDeNfe {
    return emissorNaoConfigurado
}
