/**
 * O CATÁLOGO DE AGENTES, o que a TELA e o servidor dividem (PO, 04/12/2026, pedido 0135; migração 20261204001300). Sem servidor aqui: a tela o importa.
 * A leitura do banco e a montagem do texto estão em `src/lib/atendimentos-ia/catalogo-de-agentes.ts`.
 */
export const TIPOS_DE_SECAO = ['CABECALHO', 'PAPEL', 'REGRAS', 'PERGUNTAR', 'NAO_PERGUNTAR', 'TAREFA'] as const
export type TipoDeSecao = (typeof TIPOS_DE_SECAO)[number]
export const ROTULO_DO_TIPO_DE_SECAO: Record<TipoDeSecao, string> = {
    CABECALHO: 'Cabeçalho', PAPEL: 'Papel', REGRAS: 'Regras', PERGUNTAR: 'O que perguntar', NAO_PERGUNTAR: 'O que não perguntar', TAREFA: 'Tarefa',
}
export const LIMITE_DA_SECAO = 12000
export const LIMITE_DA_INSTRUCAO_DA_FAMILIA = 4000

export type SecaoDoAgente = {
    id: string; agente: string; slot: string; ordem: number; tipo: TipoDeSecao; titulo: string; emBrancoAntes: boolean; texto: string
    versao: number; atualizadoEm: string
}
export type AgenteDoCatalogo = { chave: string; nome: string; descricao: string; ordem: number }
/**
 * `leituraDoCroqui` (08/12/2026, migração 20261208000300): o agente CROQUI do catálogo, OPCIONAL — nulo quando o catálogo não o tem ou o texto está
 * vazio, e então a foto e o PDF seguem sem a leitura de planta baixa. Nunca é falta de configuração: a conversa sem croqui funciona como antes.
 */
export type TextosDosAgentes = { base: string; levantamentoAntes: string; levantamentoDepois: string; redacao: string; referencia: string; leituraDoCroqui: string | null }


/** Junta as seções (já na ordem) de UM (agente, slot): quebra de linha, ou linha em branco quando a seção a pede. */
export const juntarSecoes = (secoes: ReadonlyArray<Pick<SecaoDoAgente, 'texto' | 'emBrancoAntes'>>): string =>
    secoes.map((s, i) => (i === 0 ? '' : s.emBrancoAntes ? '\n\n' : '\n') + s.texto).join('')


export type EmpresaDaInstrucao = {
    tenantId: string; nome: string
    /** 'CATALOGO' = a copia dela e a do catalogo (nao alterada); 'EMPRESA' = ela alterou e a versao dela vale */
    origem: 'CATALOGO' | 'EMPRESA'
    /** A versao do catalogo em que a alteracao dela se baseou (null quando o catalogo nao tinha a instrucao). */
    baseVersao: number | null
    /** Alterada pela empresa E o catalogo mudou depois da versao em que ela se baseou: so AVISO, nunca sobrescrita. */
    avisoDeCatalogoNovo: boolean
}
export type InstrucaoDaFamiliaNoPainel = {
    familia: string; familiaRotulo: string; etapaCatalogoId: string; etapaNome: string
    /** null = o catalogo ainda nao tem a instrucao desta familia (a conversa recusa, nomeando a falta) */
    instrucao: string | null; versao: number | null; atualizadoEm: string | null
    empresas: EmpresaDaInstrucao[]
}
export type PainelDosAgentes = {
    agentes: Array<AgenteDoCatalogo & { secoes: SecaoDoAgente[] }>
    familias: InstrucaoDaFamiliaNoPainel[]
}

export const rotaDosAgentes = '/api/super-admin/atendimentos-ia/catalogo/agentes'
export const rotaDaSecaoDoAgente = (id: string) => `${rotaDosAgentes}/secao/${id}`
export const rotaDaInstrucaoDaFamilia = `${rotaDosAgentes}/familia`

export const fraseDoTextoVazio = 'O texto não pode ficar vazio: o agente ficaria sem texto e a conversa recusaria.'
export const fraseDoLimiteDaSecao = (n: number) => `O texto tem ${n.toLocaleString('pt-BR')} caracteres; o limite é ${LIMITE_DA_SECAO.toLocaleString('pt-BR')}.`
export const fraseDoLimiteDaInstrucao = (n: number) => `A instrução tem ${n.toLocaleString('pt-BR')} caracteres; o limite é ${LIMITE_DA_INSTRUCAO_DA_FAMILIA.toLocaleString('pt-BR')}.`
export const AVISO_DO_AGENTE_GLOBAL = 'O texto do agente é do catálogo e vale na hora para toda empresa; o que é da empresa (nome, prazos, validade, comissão, margens, observações) fica no contexto dela.'
export const AVISO_DA_INSTRUCAO_DA_FAMILIA = 'A instrução da etapa de cada família vale na hora para quem não a alterou. Quem alterou continua com a versão dela e recebe o aviso abaixo, sem sobrescrita.'
