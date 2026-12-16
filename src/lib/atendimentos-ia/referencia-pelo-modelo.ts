/**
 * 0073 — A TERCEIRA CAMADA do discernimento (dono do produto, 30/11/2026): o dicionário é o 1º passo, o leitor determinístico de atributos o 2º, e o
 * MODELO, com o contexto da conversa e a LISTA do catálogo, o 3º. O modelo PROPÕE a referência; o CÓDIGO confere que ela existe na lista e que é única
 * (`validarReferenciaProposta`) — o que o modelo inventa não passa. Achou: usa e diz o que entendeu. Só pergunta se as três camadas falharem.
 */
import { MODELO_DAS_TAREFAS_SIMPLES, URL_DA_API_ANTHROPIC, VERSAO_DA_API_ANTHROPIC } from '@/lib/atendimentos-ia/modelo-da-ia'
import { prazo } from '@/lib/atendimentos-ia/prazo'
import { lerTextosDosAgentes } from '@/lib/atendimentos-ia/catalogo-de-agentes'
import type { MensagemDoHistorico } from '@/lib/atendimentos-ia/conversa-gravada'

export type OpcaoDoCatalogo = { referencia: string; descricao: string }
export const PRAZO_DA_REFERENCIA_MS = 12_000

// O TEXTO da tarefa mora no catálogo de agentes (agente REFERENCIA, aba Agentes — 0135): o código só lê. Era a constante INSTRUCAO_DA_REFERENCIA.

/** O código confere: a referência proposta tem de estar na lista, por igualdade, e ser a única com aquele texto. Qualquer outra coisa é null. */
export function validarReferenciaProposta(bruto: unknown, opcoes: readonly OpcaoDoCatalogo[]): string | null {
    let ref: unknown = bruto
    if (typeof bruto === 'string') {
        const m = /\{[\s\S]*\}/.exec(bruto)
        if (!m) return null
        try { ref = (JSON.parse(m[0]) as { referencia?: unknown }).referencia } catch { return null }
    } else if (bruto && typeof bruto === 'object') ref = (bruto as { referencia?: unknown }).referencia
    if (typeof ref !== 'string' || ref.trim() === '') return null
    const achadas = new Set(opcoes.filter((o) => o.referencia === ref.trim()).map((o) => o.referencia))
    return achadas.size === 1 ? ref.trim() : null
}

export const pedidoDaReferencia = (palavra: string, opcoes: readonly OpcaoDoCatalogo[]) =>
    `PALAVRA DO VENDEDOR: ${palavra}\n\nLISTA (referência | descrição):\n${opcoes.map((o) => `${o.referencia} | ${o.descricao}`).join('\n')}`

/** Pede ao modelo a referência e a CONFERE. Nunca lança: toda falha é null (e a conversa pergunta). */
export async function proporReferencia(chave: string | undefined, palavra: string, opcoes: readonly OpcaoDoCatalogo[], historico: readonly MensagemDoHistorico[] = []): Promise<string | null> {
    if (!chave || opcoes.length === 0 || palavra.trim() === '') return null
    // o texto vem do catálogo; sem ele, sem referência pelo modelo (a conversa pergunta, como em toda falha dele)
    let textos: Awaited<ReturnType<typeof lerTextosDosAgentes>>
    try { textos = await lerTextosDosAgentes() } catch { return null }
    const limite = prazo(PRAZO_DA_REFERENCIA_MS)
    try {
        const r = await fetch(URL_DA_API_ANTHROPIC, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-api-key': chave, 'anthropic-version': VERSAO_DA_API_ANTHROPIC },
            signal: limite.signal,
            body: JSON.stringify({
                // a referência é escolha conferida na lista (`validarReferenciaProposta`): o modelo mais barato (16/12/2026)
                model: MODELO_DAS_TAREFAS_SIMPLES, max_tokens: 100, output_config: { effort: 'low' }, system: textos.referencia,
                messages: [...historico, { role: 'user', content: pedidoDaReferencia(palavra, opcoes) }],
            }),
        })
        if (!r.ok) return null
        const corpo = (await r.json().catch((): null => null)) as { content?: Array<{ type?: unknown; text?: unknown }> } | null
        const bloco = Array.isArray(corpo?.content) ? corpo.content.find((b) => b.type === 'text') : undefined
        return validarReferenciaProposta(bloco?.text, opcoes)
    } catch {
        return null
    } finally {
        limite.limpar()
    }
}
