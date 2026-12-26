/**
 * PUT /api/producao/pcp/prazos — grava os prazos por categoria do PCP (dono do produto, 24/12/2026: "nós precisamos inserir ou detalhar,
 * instruir previsão de data de compra que antecede o limite da previsão de entrega"). Login, módulo `orders` (editar), tenant do chamador em toda
 * gravação, a categoria tem de estar no catálogo, e os dias validados (`validarPrazos`) antes do banco, que confere de novo pelas CHECKs.
 * Limpar um prazo é mandá-lo nulo: não há caminho de apagar. Sem a migração 20261224000001: 409 com o aviso nomeado, nada gravado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { AVISO_COTACAO_SEM_ESTRUTURA, FalhaNaLeituraDoPcp, gravarPrazosDoPcp, lerCategoriasDoPcp, lerPrazosDoPcp } from '@/lib/pcp/pcp-servidor'
import { AVISO_ESTRUTURA_AUSENTE, validarPrazos } from '@/utils/pcp/datas-do-pcp'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'PUT') { res.setHeader('Allow', 'PUT'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    if (!(await podeEditarModulo(caller as ChamadorAutorizado, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para editar os pedidos.' })
    try {
        const categorias = await lerCategoriasDoPcp(caller.tenant_id)
        const v = validarPrazos(req.body, new Set(categorias.map((c) => c.chave)))
        if (!v.ok) return res.status(400).json({ error: v.erro })
        const g = await gravarPrazosDoPcp(caller.tenant_id, caller.user_id, v.prazos)
        if (!g.estrutura) return res.status(409).json({ error: AVISO_ESTRUTURA_AUSENTE })
        if (g.recusa) return res.status(400).json({ error: g.recusa })
        const lidos = await lerPrazosDoPcp(caller.tenant_id)
        return res.status(200).json({ prazos: lidos.prazos, ...(g.semCotacao ? { aviso: AVISO_COTACAO_SEM_ESTRUTURA } : {}) })
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoPcp) return res.status(502).json({ error: `Falha ao gravar ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao gravar os prazos do PCP' })
    }
}
