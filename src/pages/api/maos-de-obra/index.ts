/**
 * /api/maos-de-obra — grava as mãos de obra produtivas (vertentes) da empresa. Dono do produto, 08/12/2026.
 *
 * A tabela `mao_de_obra_produtiva` não tem política de escrita: só esta rota grava, com service_role, depois de
 * conferir no servidor que o chamador é ADMIN da empresa (`requireTenantAdmin`; Configurações é tela de admin). O tenant vem da sessão.
 * A leitura é direta do navegador, pela RLS por tenant.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseAdmin } from '@/supabase/admin'
import { requireTenantAdmin } from '@/lib/get-caller-tenant'
import { lerPedidoMaoDeObra } from '@/lib/pedido-mao-de-obra'

const TABELA = 'mao_de_obra_produtiva'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const caller = await requireTenantAdmin(req, res)
  if (!caller) return
  // A empresa e o autor são os da SESSÃO: corpo que tenta dizê-los é recusa, não é ignorado em silêncio.
  const corpo = (req.body ?? {}) as Record<string, unknown>
  if ('tenant_id' in corpo || 'atualizado_por' in corpo) {
    return res.status(400).json({ error: 'A empresa e o autor vêm da sessão, não do pedido' })
  }

  const lido = lerPedidoMaoDeObra(req.body)
  if ('erro' in lido) return res.status(400).json({ error: lido.erro })
  const pedido = lido.pedido
  const tenantId = caller.tenant_id
  // A tabela é nova e o `database.types.ts` ainda não a conhece.
  const tabela = () => (supabaseAdmin as unknown as { from: (t: string) => any }).from(TABELA)
  const carimbo = { atualizado_em: new Date().toISOString(), atualizado_por: caller.user_id }

  try {
    if (pedido.acao === 'renomear_principal') {
      const { data: existente, error: e1 } = await tabela().select('id').eq('tenant_id', tenantId).eq('principal', true).maybeSingle()
      if (e1) throw e1
      const { error } = existente
        ? await tabela().update({ nome: pedido.nome, ...carimbo }).eq('id', existente.id).eq('tenant_id', tenantId)
        : await tabela().insert({ tenant_id: tenantId, nome: pedido.nome, principal: true, ordem: 1, ...carimbo })
      if (error) throw error
      return res.status(200).json({ ok: true })
    }

    if (pedido.acao === 'criar') {
      const { data: ultimas, error: e1 } = await tabela().select('ordem').eq('tenant_id', tenantId).order('ordem', { ascending: false }).limit(1)
      if (e1) throw e1
      const ordem = Math.max(1, Number(ultimas?.[0]?.ordem) || 1) + 1
      const { data, error } = await tabela().insert({
        tenant_id: tenantId, nome: pedido.nome, principal: false, ordem,
        funcionarios: pedido.funcionarios, horas_mensais_por_funcionario: pedido.horas, ...carimbo,
      }).select('id').single()
      if (error) throw error
      return res.status(200).json({ ok: true, id: data.id })
    }

    // editar e arquivar: a linha tem de ser da empresa e não pode ser a principal.
    const { data: linha, error: e1 } = await tabela().select('id, principal, arquivada_em').eq('id', pedido.id).eq('tenant_id', tenantId).maybeSingle()
    if (e1) throw e1
    if (!linha) return res.status(404).json({ error: 'Mão de obra não encontrada' })
    if (linha.principal) return res.status(400).json({ error: 'A mão de obra principal não se arquiva nem tem minutos próprios: os dela ficam na aba Cálculo' })

    const mudanca = pedido.acao === 'arquivar'
      ? { arquivada_em: new Date().toISOString(), ...carimbo }
      : { nome: pedido.nome, funcionarios: pedido.funcionarios, horas_mensais_por_funcionario: pedido.horas, ...carimbo }
    const { error } = await tabela().update(mudanca).eq('id', pedido.id).eq('tenant_id', tenantId)
    if (error) throw error
    return res.status(200).json({ ok: true })
  } catch (error: any) {
    // 23505: o índice de rótulo único por empresa.
    if (error?.code === '23505') return res.status(409).json({ error: 'Já existe uma mão de obra com esse nome' })
    console.error('mãos de obra:', error?.message || 'erro desconhecido')
    return res.status(500).json({ error: 'Erro ao gravar a mão de obra' })
  }
}
