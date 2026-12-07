/**
 * PUT /api/super-admin/atendimentos-ia/catalogo/agentes/familia — `{ familia, etapa_catalogo_id, instrucao }`: grava a INSTRUÇÃO DA ETAPA de uma família no
 * catálogo (`superadmin_gravar_instrucao_da_familia`, migração 20261204001300, com log). Vale na hora para toda empresa que NÃO alterou a dela; quem alterou
 * continua com a versão dela e recebe o aviso na aba — nenhuma cópia de empresa é sobrescrita. Só a etapa que usa o modelo (GERAR_LEVANTAMENTO).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { requireSuperAdmin } from '@/lib/get-caller-tenant'
import { codigoDoErro, falhaInterna } from '@/lib/atendimentos-ia/repositorio'
import { gravarInstrucaoDaFamilia } from '@/lib/atendimentos-ia/catalogo-de-agentes'
import { ehUuid } from '@/utils/atendimentos-ia-catalogo'
import { LIMITE_DA_INSTRUCAO_DA_FAMILIA, fraseDoLimiteDaInstrucao, fraseDoTextoVazio } from '@/utils/atendimentos-ia-agentes'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') return res.status(405).json({ error: 'Method not allowed' })
  const caller = await requireSuperAdmin(req, res)
  if (!caller) return
  const b = (req.body ?? {}) as { familia?: unknown; etapa_catalogo_id?: unknown; instrucao?: unknown }
  if (typeof b.familia !== 'string' || !/^[A-Z][A-Z0-9_]{0,39}$/.test(b.familia) || !ehUuid(b.etapa_catalogo_id) || typeof b.instrucao !== 'string') {
    return res.status(400).json({ error: 'O corpo precisa de "familia", "etapa_catalogo_id" e "instrucao".' })
  }
  const n = [...b.instrucao.trim()].length
  if (n === 0) return res.status(400).json({ error: fraseDoTextoVazio })
  if (n > LIMITE_DA_INSTRUCAO_DA_FAMILIA) return res.status(400).json({ error: fraseDoLimiteDaInstrucao(n) })
  try {
    return res.status(200).json(await gravarInstrucaoDaFamilia(caller.user_id, b.familia, b.etapa_catalogo_id, b.instrucao))
  } catch (e) {
    const codigo = codigoDoErro(e)
    if (codigo === 'P0002') return res.status(404).json({ error: 'A família ou a etapa não existe no catálogo.' })
    if (codigo === '42501') return res.status(403).json({ error: 'Só o super admin altera o catálogo.' })
    if (codigo === '22023' && e instanceof Error && e.message.trim() !== '') return res.status(409).json({ error: e.message })
    return falhaInterna(res, 'catalogo de agentes familia PUT', e, 'Não foi possível gravar a instrução da família.')
  }
}
