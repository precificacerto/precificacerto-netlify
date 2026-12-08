/**
 * O VALOR DO MINUTO DAS VERTENTES DE MÃO DE OBRA PRODUTIVA (dono do produto, 08/12/2026): "a produção de hoje, que é a principal, se manteve da
 * mesma forma. A outra só espelha: considera um outro grupo, pega o valor do grupo e divide pelos minutos que foram considerados."
 *
 *   valor do minuto da vertente = média mensal da vertente no Hub (as despesas de MÃO DE OBRA PRODUTIVA lançadas com ela)
 *                                 ÷ minutos da vertente (funcionários × horas por funcionário × 60, Configurações → Equipe)
 *
 * A média vem do MESMO Hub e da MESMA janela que a principal usa (`recalcExpenseConfigFromCashflow`: o histórico quando há meses, senão o mês
 * anterior). Só a produtiva da vertente: a administrativa e a fixa ficam na principal (dono do produto, 08/12/2026). A mão de obra do SERVIÇO
 * (prestador) é calculada de outro jeito e não é tocada — quem chama não usa vertente no serviço.
 *
 * Toda leitura é DESTA empresa (`tenant_id`): o cliente é o do servidor, e o Hub filtra por tenant em cada consulta. Falta de dado é recusa
 * nomeada, nunca zero nem a principal no lugar (`faltou-dado-recusa-nomeada.md`).
 */
import { supabaseAdmin } from '@/supabase/admin'
import { calculateHubData, calculateHubDataPrevMonth, GRUPO_MO_PRODUTIVA, type ClienteDoHub, type HubData } from '@/utils/hub-engine'
import { minutosMensaisDaVertente } from '@/utils/maos-de-obra-produtivas'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- o cliente do servidor não carrega o `Database` tipado do navegador
const db = () => supabaseAdmin as any

export type ValorDaVertente =
    | { ok: true; id: string; rotulo: string; custoMensal: number; funcionarios: number; horas: number; minutos: number; valorDoMinuto: number }
    | { ok: false; id: string; falta: string }

const SECAO = 'Configurações → Equipe'
export const fraseDaVertenteInexistente = () => `a mão de obra produtiva da família não existe nesta empresa (${SECAO})`
export const fraseDaVertenteArquivada = (rotulo: string) => `a mão de obra produtiva "${rotulo}" da família está arquivada: escolha outra na família`
export const fraseDaVertenteSemMinutos = (rotulo: string) => `a mão de obra produtiva "${rotulo}" não tem funcionários e horas (${SECAO}): sem os minutos dela o valor do minuto não existe`
export const fraseDaVertenteSemCusto = (rotulo: string) =>
    `a mão de obra produtiva "${rotulo}" não tem despesa de mão de obra produtiva lançada com ela no fluxo de caixa: sem o custo dela o valor do minuto não existe`

/** A linha da vertente e a média dela no Hub viram o valor do minuto, ou a falta nomeada. Pura. */
export function valorDaVertente(
    id: string,
    linha: { nome: string; principal: boolean; funcionarios: number | null; horas_mensais_por_funcionario: number | string | null; arquivada_em: string | null } | undefined,
    mediaNoHub: number | null,
): ValorDaVertente {
    if (!linha || linha.principal) return { ok: false, id, falta: fraseDaVertenteInexistente() }
    if (linha.arquivada_em) return { ok: false, id, falta: fraseDaVertenteArquivada(linha.nome) }
    const funcionarios = Number(linha.funcionarios)
    const horas = Number(linha.horas_mensais_por_funcionario)
    const minutos = minutosMensaisDaVertente({ funcionarios: linha.funcionarios, horas_mensais_por_funcionario: linha.horas_mensais_por_funcionario === null ? null : horas })
    if (!(minutos > 0)) return { ok: false, id, falta: fraseDaVertenteSemMinutos(linha.nome) }
    const custo = Number(mediaNoHub)
    if (mediaNoHub === null || !Number.isFinite(custo) || !(custo > 0)) return { ok: false, id, falta: fraseDaVertenteSemCusto(linha.nome) }
    return { ok: true, id, rotulo: linha.nome, custoMensal: custo, funcionarios, horas, minutos, valorDoMinuto: custo / minutos }
}

/** A média mensal de cada vertente no Hub, pela janela da principal. Pura. */
export function mediasDasVertentes(todos: HubData, anterior: HubData | null): Map<string, number> {
    const hub = todos.months.length > 0 || !anterior ? todos : anterior
    const linha = hub.rows.find((r) => r.group === GRUPO_MO_PRODUTIVA)
    return new Map((linha?.porVertente ?? []).filter((v) => v.maoDeObraId !== null).map((v) => [v.maoDeObraId as string, v.averageRS]))
}

/** O valor do minuto de cada vertente pedida (ids distintos), desta empresa. Sem ids, nada é lido. */
export async function lerVertentesDaEmpresa(tenantId: string, ids: readonly string[]): Promise<Map<string, ValorDaVertente>> {
    const pedidos = [...new Set(ids.filter((x) => x !== ''))]
    if (pedidos.length === 0) return new Map()
    const cliente = supabaseAdmin as unknown as ClienteDoHub
    const [linhas, todos] = await Promise.all([
        db().from('mao_de_obra_produtiva').select('id, nome, principal, funcionarios, horas_mensais_por_funcionario, arquivada_em').eq('tenant_id', tenantId).in('id', pedidos),
        calculateHubData(tenantId, cliente),
    ])
    if (linhas.error) throw new Error(`mao_de_obra_produtiva: ${linhas.error.message}`)
    const anterior = todos.months.length > 0 ? null : await calculateHubDataPrevMonth(tenantId, cliente)
    const medias = mediasDasVertentes(todos, anterior)
    const porId = new Map(((linhas.data ?? []) as Array<{ id: string } & Parameters<typeof valorDaVertente>[1] & object>).map((l) => [String(l.id), l]))
    return new Map(pedidos.map((id) => [id, valorDaVertente(id, porId.get(id), medias.get(id) ?? null)]))
}
