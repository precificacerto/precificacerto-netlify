/**
 * As MÃOS DE OBRA PRODUTIVAS da empresa — as vertentes de produção (dono do produto, 08/12/2026).
 *
 * Um escritório, várias vertentes (ex.: "Alumínio", "Vidro"), cada uma com o seu grupo de pessoas e o seu rótulo.
 * Tabela `mao_de_obra_produtiva` (migração 20261208000200). Quem não tem vertente é da PRINCIPAL:
 *  - lançamento do grupo MAO_DE_OBRA_PRODUTIVA com `mao_de_obra_id` nulo;
 *  - família do orçamentista com `mao_de_obra_id` nulo.
 * A principal pode ter linha (só para guardar o rótulo) ou não ter (rótulo "Principal"); os minutos dela continuam em
 * `tenant_settings`. As outras guardam funcionários × horas por funcionário.
 *
 * Este arquivo é puro (sem banco): a lista da tela, o rótulo e os minutos.
 */

export interface MaoDeObraProdutiva {
  id: string
  tenant_id: string
  nome: string
  principal: boolean
  ordem: number
  funcionarios: number | null
  horas_mensais_por_funcionario: number | null
  arquivada_em: string | null
}

/** O rótulo da principal quando a empresa nunca o trocou. */
export const ROTULO_PADRAO_DA_PRINCIPAL = 'Principal'

/** Uma opção da lista: `id` nulo = a principal. */
export interface VertenteDaLista {
  id: string | null
  nome: string
  principal: boolean
}

/**
 * As vertentes ATIVAS, a principal primeiro (ela existe sempre, com ou sem linha), depois as outras pela ordem e
 * pelo nome. Arquivada não entra: não se lança mais nela.
 */
export function vertentesAtivas(linhas: ReadonlyArray<MaoDeObraProdutiva>): VertenteDaLista[] {
  const principal = linhas.find((l) => l.principal)
  const outras = linhas
    .filter((l) => !l.principal && !l.arquivada_em)
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'))
  return [
    { id: null, nome: principal?.nome ?? ROTULO_PADRAO_DA_PRINCIPAL, principal: true },
    ...outras.map((l) => ({ id: l.id, nome: l.nome, principal: false })),
  ]
}

/**
 * O rótulo de uma vertente pelo id. Nulo = a principal. Id que não está na lista (arquivada, ou de antes de a
 * lista carregar) mostra o nome da arquivada se houver; senão diz que é desconhecida — nunca vira a principal
 * em silêncio (`docs/regras/ausente-vs-falso.md`).
 */
export function rotuloDaVertente(id: string | null | undefined, linhas: ReadonlyArray<MaoDeObraProdutiva>): string {
  if (!id) return linhas.find((l) => l.principal)?.nome ?? ROTULO_PADRAO_DA_PRINCIPAL
  const linha = linhas.find((l) => l.id === id)
  if (!linha) return 'Mão de obra não encontrada'
  return linha.arquivada_em ? `${linha.nome} (arquivada)` : linha.nome
}

/**
 * Os minutos produtivos do mês de uma vertente secundária: funcionários × horas × 60. Zero quando falta um dos
 * dois — o chamador trata zero como "sem minutos", não como "custo zero".
 */
export function minutosMensaisDaVertente(linha: Pick<MaoDeObraProdutiva, 'funcionarios' | 'horas_mensais_por_funcionario'>): number {
  const f = Number(linha.funcionarios)
  const h = Number(linha.horas_mensais_por_funcionario)
  if (!(f >= 1) || !(h > 0)) return 0
  return f * h * 60
}

/** Tem alguma vertente além da principal? Sem nenhuma, a tela não pergunta "qual mão de obra". */
export function temVertenteAlemDaPrincipal(linhas: ReadonlyArray<MaoDeObraProdutiva>): boolean {
  return linhas.some((l) => !l.principal && !l.arquivada_em)
}

/** A forma do rótulo, a mesma do CHECK da tabela: sem espaço nas pontas, de 1 a 60 caracteres. */
export function rotuloValido(nome: string): boolean {
  return nome === nome.trim() && nome.length >= 1 && nome.length <= 60
}

/** Uma linha de vertente no Hub (sob o grupo de mão de obra produtiva). */
export interface VertenteNoHub {
  /** `null` = a principal. */
  id: string | null
  rotulo: string
  values: Record<string, number>
  /** R$/mês: a média do Hub da vertente (soma ÷ meses com valor). */
  mediaMensal: number
  /**
   * R$/min = média ÷ minutos da vertente. Nulo quando não há minutos (secundária sem funcionários/horas) e
   * sempre na principal, cujos minutos ficam na aba Cálculo e cujo custo por minuto já é o de hoje.
   */
  custoPorMinuto: number | null
}

/**
 * As linhas das vertentes no Hub: as que têm lançamento e as ativas cadastradas, a principal primeiro e as outras na
 * ordem da lista. Vazio quando a empresa só tem a principal — aí o grupo não se divide.
 */
export function vertentesNoHub(
  porVertente: ReadonlyArray<{ maoDeObraId: string | null; values: Record<string, number>; averageRS: number }> | undefined,
  linhas: ReadonlyArray<MaoDeObraProdutiva>,
): VertenteNoHub[] {
  const dados = porVertente ?? []
  const algumaSecundaria = temVertenteAlemDaPrincipal(linhas) || dados.some((d) => d.maoDeObraId !== null)
  if (!algumaSecundaria) return []

  const ids: Array<string | null> = [null, ...vertentesAtivas(linhas).filter((v) => !v.principal).map((v) => v.id)]
  for (const d of dados) if (!ids.includes(d.maoDeObraId)) ids.push(d.maoDeObraId)

  return ids.map((id) => {
    const d = dados.find((x) => x.maoDeObraId === id)
    const mediaMensal = d?.averageRS ?? 0
    const linha = id ? linhas.find((l) => l.id === id) : undefined
    const minutos = linha ? minutosMensaisDaVertente(linha) : 0
    return {
      id,
      rotulo: rotuloDaVertente(id, linhas),
      values: d?.values ?? {},
      mediaMensal,
      custoPorMinuto: id && minutos > 0 ? Math.round((mediaMensal / minutos) * 10000) / 10000 : null,
    }
  })
}

/** O valor da opção "principal" no select do lançamento (o lançamento dela grava `mao_de_obra_id` nulo). */
export const ESCOLHA_DA_PRINCIPAL = 'PRINCIPAL'

/**
 * O `mao_de_obra_id` que o lançamento grava. Só o grupo de MO produtiva tem vertente: em outro grupo, uma escolha
 * que sobrou no formulário (o usuário trocou de categoria depois de escolher) NÃO vai para o banco. A principal
 * e "sem escolha" gravam nulo.
 */
export function maoDeObraDoLancamento(grupo: string | null | undefined, escolha: unknown): string | null {
  if (grupo !== 'MAO_DE_OBRA_PRODUTIVA') return null
  if (typeof escolha !== 'string' || !escolha || escolha === ESCOLHA_DA_PRINCIPAL) return null
  return escolha
}
