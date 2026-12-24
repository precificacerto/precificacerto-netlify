/**
 * A PREVISÃO DE ENTREGA do orçamento (dono do produto, 24/12/2026): "abaixo deles, acima da observação, nós vamos ter ali mais uma forma de
 * previsão de entrega, que também deve ter o asterisco de obrigatório preencher. Essa data ela vai ser inserida posteriormente numa seção chamada
 * PCP". A coluna é `budgets.delivery_forecast` (migração 20261224000001); o PCP a lê pela venda (`sales.budget_id`).
 *
 * A migração entra PENDENTE e é aplicada pelo pipeline DEPOIS do merge. Na janela, gravar o orçamento com a coluna daria erro e travaria o salvar:
 * por isso `gravarComPrevisao` tenta com a data e, se o banco responder que a COLUNA `delivery_forecast` não existe, grava o orçamento sem ela e
 * devolve `semEstrutura` — a tela avisa com a frase nomeada. Qualquer outro erro (inclusive outra coluna ausente) volta como veio.
 */
import { ehEstruturaAusente } from './datas-do-pcp'

export const CAMPO_DA_PREVISAO = 'delivery_forecast'
export const AVISO_PREVISAO_SEM_ESTRUTURA =
    'Orçamento salvo, mas a previsão de entrega ainda não foi gravada: a estrutura do PCP ainda não foi aplicada no banco (migração 20261224000001, aplicada depois do merge).'

/** O valor do DatePicker ('AAAA-MM-DD'), ou nulo quando vazio — nulo é "não informada", nunca uma data inventada. */
export function previsaoParaGravar(valor: { format: (f: string) => string } | null | undefined): string | null {
    return valor ? valor.format('YYYY-MM-DD') : null
}

function faltaAColunaDaPrevisao(erro: unknown): boolean {
    if (!ehEstruturaAusente(erro)) return false
    const e = erro as { message?: unknown; details?: unknown; hint?: unknown }
    return [e.message, e.details, e.hint].some((t) => typeof t === 'string' && t.includes(CAMPO_DA_PREVISAO))
}

/** A resposta do cliente do Supabase sem tipo de tabela (a página grava por `supabase as any`): a que vale quando o chamador não diz outra. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o mesmo `any` que a página já recebia do `(supabase as any)`; não se acrescenta outro
export type RespostaSemTipo = { data: any; error: any }

export async function gravarComPrevisao<R extends { error: unknown } = RespostaSemTipo>(
    payload: Record<string, unknown>,
    gravar: (p: Record<string, unknown>) => PromiseLike<R>,
): Promise<R & { semEstrutura: boolean }> {
    const primeira = await gravar(payload)
    if (!faltaAColunaDaPrevisao(primeira.error)) return { ...primeira, semEstrutura: false }
    const semAPrevisao = { ...payload }
    delete semAPrevisao[CAMPO_DA_PREVISAO]
    const segunda = await gravar(semAPrevisao)
    return { ...segunda, semEstrutura: !segunda.error }
}
