/**
 * A leitura do pedido da rota /api/maos-de-obra — puro, para ser testado sem banco.
 *
 * Quatro ações: criar uma vertente, editar uma vertente, arquivar uma vertente e renomear a principal. Nada aqui
 * confia no corpo para o tenant: o tenant vem da sessão, na rota.
 */
import { rotuloValido } from '@/utils/maos-de-obra-produtivas'

export type PedidoMaoDeObra =
  | { acao: 'criar'; nome: string; funcionarios: number; horas: number }
  | { acao: 'editar'; id: string; nome: string; funcionarios: number; horas: number }
  | { acao: 'arquivar'; id: string }
  | { acao: 'renomear_principal'; nome: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function lerNome(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const nome = v.trim()
  return rotuloValido(nome) ? nome : null
}

function lerFuncionarios(v: unknown): number | null {
  const n = Number(v)
  return Number.isInteger(n) && n >= 1 && n <= 10000 ? n : null
}

function lerHoras(v: unknown): number | null {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 && n <= 744 ? Math.round(n * 100) / 100 : null
}

/** O pedido lido, ou a recusa com o nome do campo que faltou. */
export function lerPedidoMaoDeObra(corpo: unknown): { pedido: PedidoMaoDeObra } | { erro: string } {
  const b = (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>
  const acao = b.acao
  if (acao === 'arquivar') {
    if (typeof b.id !== 'string' || !UUID.test(b.id)) return { erro: 'id da mão de obra inválido' }
    return { pedido: { acao, id: b.id } }
  }
  const nome = lerNome(b.nome)
  if (!nome) return { erro: 'O nome da mão de obra precisa ter de 1 a 60 caracteres' }
  if (acao === 'renomear_principal') return { pedido: { acao, nome } }
  if (acao !== 'criar' && acao !== 'editar') return { erro: 'ação desconhecida' }
  const funcionarios = lerFuncionarios(b.funcionarios)
  if (funcionarios == null) return { erro: 'Informe o número de funcionários da mão de obra (1 ou mais)' }
  const horas = lerHoras(b.horas)
  if (horas == null) return { erro: 'Informe as horas por funcionário no mês (mais que 0 e até 744)' }
  if (acao === 'criar') return { pedido: { acao, nome, funcionarios, horas } }
  if (typeof b.id !== 'string' || !UUID.test(b.id)) return { erro: 'id da mão de obra inválido' }
  return { pedido: { acao, id: b.id, nome, funcionarios, horas } }
}
