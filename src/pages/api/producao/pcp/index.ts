/**
 * GET /api/producao/pcp — o calendário do PCP (dono do produto, 24/12/2026): as obras (vendas efetivadas com a previsão de entrega do orçamento),
 * as categorias-coluna e os prazos de cada categoria, no tenant do chamador. Login (`getCallerContext`) e o módulo `pcp` (ver) conferidos no
 * servidor: esconder o menu não é proteger. Sem a migração 20261224000001, responde 200 com `estrutura` falso e o aviso nomeado — nunca 500.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeVerModulo, podeEditarModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { FalhaNaLeituraDoPcp, colunasDoCalendario, lerCategoriasDoPcp, lerObrasDoPcp, lerPrazosDoPcp } from '@/lib/pcp/pcp-servidor'
import { AVISO_ESTRUTURA_AUSENTE, hojeEmSaoPaulo } from '@/utils/pcp/datas-do-pcp'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const chamador = caller as ChamadorAutorizado
    if (!(await podeVerModulo(chamador, MODULES.PCP))) return res.status(403).json({ error: 'Sem permissão para ver o PCP.' })
    try {
        const [categorias, prazos, obras, podeEditar] = await Promise.all([
            lerCategoriasDoPcp(caller.tenant_id), lerPrazosDoPcp(caller.tenant_id), lerObrasDoPcp(caller.tenant_id), podeEditarModulo(chamador, MODULES.PCP),
        ])
        const conhecidas = new Set(categorias.map((c) => c.chave))
        const prazosDoCatalogo = prazos.prazos.filter((p) => conhecidas.has(p.categoria))
        const avisos: string[] = []
        if (!prazos.estrutura || !obras.estrutura) avisos.push(AVISO_ESTRUTURA_AUSENTE)
        if (obras.semPrevisao > 0) {
            avisos.push(`${obras.semPrevisao} venda(s) efetivada(s) sem previsão de entrega no orçamento (os de antes de 24/12/2026): não entram no calendário até a previsão ser preenchida no orçamento.`)
        }
        return res.status(200).json({
            hoje: hojeEmSaoPaulo(),
            estrutura: { previsao: obras.estrutura, prazos: prazos.estrutura },
            podeEditar,
            categorias,
            colunas: colunasDoCalendario(categorias, prazosDoCatalogo),
            prazos: prazosDoCatalogo,
            obras: obras.obras,
            avisos,
        })
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoPcp) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao ler o PCP' })
    }
}
