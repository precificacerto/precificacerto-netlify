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
