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

/**
 * As colunas NOVAS do orçamento que o gravador sabe tirar quando o banco ainda não as tem: a previsão (migração 20261224000001) e a entrada do
 * parcelamento (migração 20261224000002 — dono do produto, 24/12/2026: "vai ser com entrada ou sem entrada"). Sem a segunda, o orçamento grava
 * as parcelas (que já tinham tabela) e só a marca "com entrada" fica de fora, com o aviso nomeado.
 */
export const CAMPO_DA_ENTRADA = 'parcelamento_com_entrada'
/** Os DIAS DE INSTALAÇÃO da obra (dono do produto, 25/12/2026: "a quantidade de dias que levará para finalizar aquela obra"), migração 20261224000002. */
export const CAMPO_DA_INSTALACAO = 'dias_instalacao'
const CAMPOS_NOVOS = [CAMPO_DA_PREVISAO, CAMPO_DA_ENTRADA, CAMPO_DA_INSTALACAO] as const
export const AVISO_ENTRADA_SEM_ESTRUTURA =
    'Orçamento salvo, mas a marca "com entrada" do parcelamento ainda não foi gravada: a coluna nova ainda não foi aplicada no banco (migração 20261224000002, aplicada depois do merge). As parcelas foram gravadas.'
export const AVISO_INSTALACAO_NAO_GRAVADA =
    'Orçamento salvo, mas os dias de instalação ainda não foram gravados: a coluna nova ainda não foi aplicada no banco (migração 20261224000002, aplicada depois do merge).'

/** A faixa dos dias de instalação: a mesma da CHECK `budgets_dias_instalacao_faixa`. */
export const DIAS_DE_INSTALACAO_MIN = 1
export const DIAS_DE_INSTALACAO_MAX = 365
/**
 * O valor do campo, ou nulo quando vazio — nulo é "não informado", nunca um default (`ausente-vs-falso.md`). Fora da faixa ou não inteiro também
 * vira nulo aqui; o formulário já recusa antes (o campo tem min, max e precisão 0).
 */
export function diasDeInstalacaoParaGravar(valor: unknown): number | null {
    if (valor === null || valor === undefined || valor === '') return null
    const n = Number(valor)
    return Number.isInteger(n) && n >= DIAS_DE_INSTALACAO_MIN && n <= DIAS_DE_INSTALACAO_MAX ? n : null
}

function colunaNovaAusente(erro: unknown, payload: Record<string, unknown>): string | null {
    if (!ehEstruturaAusente(erro)) return null
    const e = erro as { message?: unknown; details?: unknown; hint?: unknown }
    const textos = [e.message, e.details, e.hint].filter((t): t is string => typeof t === 'string')
    return CAMPOS_NOVOS.find((c) => c in payload && textos.some((t) => t.includes(c))) ?? null
}

/** A resposta do cliente do Supabase sem tipo de tabela (a página grava por `supabase as any`): a que vale quando o chamador não diz outra. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o mesmo `any` que a página já recebia do `(supabase as any)`; não se acrescenta outro
export type RespostaSemTipo = { data: any; error: any }

/**
 * Grava; se o banco disser que uma das COLUNAS NOVAS não existe, regrava sem ela (no máximo uma vez por coluna). `semEstrutura`: a previsão
 * ficou de fora; `semColunas`: todas as que ficaram. Qualquer outro erro volta como veio.
 */
export async function gravarComPrevisao<R extends { error: unknown } = RespostaSemTipo>(
    payload: Record<string, unknown>,
    gravar: (p: Record<string, unknown>) => PromiseLike<R>,
): Promise<R & { semEstrutura: boolean; semColunas: string[] }> {
    let atual = { ...payload }
    const tiradas: string[] = []
    let resposta = await gravar(atual)
    for (let i = 0; i < CAMPOS_NOVOS.length; i++) {
        const coluna = colunaNovaAusente(resposta.error, atual)
        if (!coluna) break
        tiradas.push(coluna)
        atual = { ...atual }
        delete atual[coluna]
        resposta = await gravar(atual)
    }
    const ok = !resposta.error
    return { ...resposta, semEstrutura: ok && tiradas.includes(CAMPO_DA_PREVISAO), semColunas: ok ? tiradas : [] }
}
