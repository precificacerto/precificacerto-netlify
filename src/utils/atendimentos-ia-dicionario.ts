/**
 * O DICIONARIO DO AGENTE (dono do produto, pedido 0060, 28/11/2026): palavra do vendedor -> REFERENCIA UNICA do catalogo. O agente procura toda
 * palavra de vidro, tipologia, cor, acionamento e abertura AQUI, antes do modelo (a da empresa primeiro, depois a geral): achou = usa sem perguntar e
 * diz o que entendeu; nao achou = pergunta, nunca chuta. A tabela e `orcamentista_dicionario` (migracao 20261128000001): `tenant_id` NULO e o
 * geral (so o super admin escreve), preenchido e o da empresa (so o admin dela). Desativa, nunca apaga.
 *
 * Este modulo e PURO (sem banco): a normalizacao (a MESMA da funcao `orcamentista_normalizar_expressao` do banco), as frases, a leitura do corpo e a
 * procura. O portao `atendimentos-ia-dicionario.test.ts` prova a paridade da normalizacao.
 */

export const TIPOS_DO_DICIONARIO = ['VIDRO', 'TIPOLOGIA', 'COR', 'ACIONAMENTO', 'ABERTURA'] as const
export type TipoDoDicionario = (typeof TIPOS_DO_DICIONARIO)[number]
export const ROTULO_DO_TIPO: Record<TipoDoDicionario, string> = { VIDRO: 'Vidro', TIPOLOGIA: 'Tipologia', COR: 'Cor', ACIONAMENTO: 'Acionamento', ABERTURA: 'Abertura' }
export const ehTipoDoDicionario = (v: unknown): v is TipoDoDicionario => (TIPOS_DO_DICIONARIO as readonly unknown[]).includes(v)

/** Uma linha do dicionario, como as telas e o agente a leem. `tenant_id` nulo = geral. */
export type LinhaDoDicionario = {
    id: string
    tenant_id: string | null
    tipo: TipoDoDicionario
    expressao: string
    expressao_normalizada: string
    referencia: string
    ativo: boolean
    /** 0073: nulo na linha da EMPRESA = aprendida pelo agente (o PO a revisa na tela). */
    criado_por?: string | null
    criado_em?: string
    atualizado_em?: string
}

const ACENTOS = 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ'
const SEM_ACENTO = 'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn'
/** A normalizacao do banco (`orcamentista_normalizar_expressao`): troca os acentos, colapsa os espacos, apara, minuscula. */
export function normalizarExpressao(texto: string): string {
    let t = ''
    for (const ch of texto) { const i = ACENTOS.indexOf(ch); t += i >= 0 ? SEM_ACENTO[i] : ch }
    return t.replace(/\s+/g, ' ').trim().toLowerCase()
}

export const LIMITE_DA_EXPRESSAO = 120
export type CorpoDoDicionario = { tipo: TipoDoDicionario; expressao: string; referencia: string }
export const fraseDoTipoInvalido = `O tipo do dicionario e um destes: ${TIPOS_DO_DICIONARIO.join(', ')}.`.replace('dicionario', 'dicionário')
export const FRASE_DA_EXPRESSAO_VAZIA = 'Escreva a expressão do vendedor (a palavra ou frase que ele usa).'
export const FRASE_DA_REFERENCIA_VAZIA = 'Escolha a referência do catálogo.'
export const fraseDaExpressaoLonga = `A expressão tem no máximo ${LIMITE_DA_EXPRESSAO} caracteres.`
export const fraseDaExpressaoRepetida = (expressao: string, referencia: string) => `A expressão “${expressao}” já existe neste dicionário, apontando para ${referencia}. Edite a existente ou desative-a antes.`
export const fraseDaReferenciaForaDoCatalogo = (tipo: TipoDoDicionario, referencia: string) => `A referência “${referencia}” não existe no catálogo de ${ROTULO_DO_TIPO[tipo].toLowerCase()}. Escolha uma da lista.`
export const FRASE_SEM_MIGRACAO_DO_DICIONARIO = 'O dicionário ainda não foi criado no banco (migração 20261128000001 pendente).'

export type LeituraDoCorpo = { ok: true; corpo: CorpoDoDicionario } | { ok: false; erro: string }
/** O corpo de criar: tipo, expressao e referencia (aparados). Nada de tenant: o escopo vem do chamador. */
export function lerCorpoDoDicionario(b: unknown): LeituraDoCorpo {
    const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>
    if (!ehTipoDoDicionario(o.tipo)) return { ok: false, erro: fraseDoTipoInvalido }
    const expressao = typeof o.expressao === 'string' ? o.expressao.trim().replace(/\s+/g, ' ') : ''
    const referencia = typeof o.referencia === 'string' ? o.referencia.trim() : ''
    if (expressao === '') return { ok: false, erro: FRASE_DA_EXPRESSAO_VAZIA }
    if (expressao.length > LIMITE_DA_EXPRESSAO) return { ok: false, erro: fraseDaExpressaoLonga }
    if (referencia === '') return { ok: false, erro: FRASE_DA_REFERENCIA_VAZIA }
    return { ok: true, corpo: { tipo: o.tipo, expressao, referencia } }
}

/** O que o agente achou: a referencia, de onde veio (empresa ou geral) e a expressao do dicionario. */
export type AchadoNoDicionario = { referencia: string; escopo: 'empresa' | 'geral'; expressao: string }

/**
 * Procura a palavra no dicionario: a da EMPRESA primeiro, depois a GERAL; so as ATIVAS; pela expressao normalizada (sem acento, sem caixa).
 * Nunca por aproximacao: igual ou nada.
 */
export function procurarNoDicionario(tipo: TipoDoDicionario, texto: string | null | undefined, linhas: readonly LinhaDoDicionario[], tenantId: string | null): AchadoNoDicionario | null {
    if (typeof texto !== 'string' || texto.trim() === '') return null
    const norma = normalizarExpressao(texto)
    const dosTipo = linhas.filter((l) => l.ativo && l.tipo === tipo && l.expressao_normalizada === norma)
    const daEmpresa = tenantId === null ? undefined : dosTipo.find((l) => l.tenant_id === tenantId)
    if (daEmpresa) return { referencia: daEmpresa.referencia, escopo: 'empresa', expressao: daEmpresa.expressao }
    const geral = dosTipo.find((l) => l.tenant_id === null)
    return geral ? { referencia: geral.referencia, escopo: 'geral', expressao: geral.expressao } : null
}

/** O dicionario tem alguma linha ativa para o tipo (a empresa ou a geral)? Sem nenhuma, o agente segue como antes de o dicionario existir. */
export const dicionarioTemLinhas = (tipo: TipoDoDicionario, linhas: readonly LinhaDoDicionario[], tenantId: string | null): boolean =>
    linhas.some((l) => l.ativo && l.tipo === tipo && (l.tenant_id === null || l.tenant_id === tenantId))

/** O que o agente diz que entendeu: "“incolor 6 mm” é VIDRO FLOAT (COMUM) INCOLOR 06MM". */
export const fraseDoQueEntendi = (expressao: string, descricao: string) => `“${expressao.trim()}” é ${descricao}`
export const fraseDaPalavraForaDoDicionario = (tipo: TipoDoDicionario, expressao: string) =>
    `não achei “${expressao.trim()}” no dicionário de ${ROTULO_DO_TIPO[tipo].toLowerCase()}: me diga qual é`
