/**
 * /api/compras/pedidos — os PEDIDOS DE COMPRA (dono do produto, 24/12/2026: "Esses pedidos, eles vão existir a partir do PCP"). Um por obra ×
 * categoria, com as datas limite do PCP (relidas na hora) e o que já foi comprado e recebido.
 *  - GET: login (`getCallerContext`) e o módulo `orders` (ver), conferidos no servidor. Sem a migração 20261224000002, responde 200 com os
 *    pedidos em aberto, `estrutura.pedidos` falso e o aviso nomeado — nunca 500.
 *  - PUT: o módulo `orders` (editar); o corpo é validado (`validarAcao`: venda, categoria do catálogo, ação, data até hoje; nada de tenant no
 *    corpo) e a venda tem de ser obra efetivada do tenant do chamador. Sem a migração: 409 com o aviso, nada gravado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { FalhaNaLeituraDoPcp, colunasDoCalendario, lerCategoriasDoPcp, lerObrasDoPcp, lerPrazosDoPcp } from '@/lib/pcp/pcp-servidor'
import { gravarAcaoDoPedido, lerRegistrosDosPedidos } from '@/lib/pcp/pedidos-de-compra-servidor'
import { AVISO_ESTRUTURA_AUSENTE, hojeEmSaoPaulo } from '@/utils/pcp/datas-do-pcp'
import { AVISO_PEDIDOS_SEM_ESTRUTURA, montarPedidos, validarAcao } from '@/utils/pcp/pedidos-de-compra'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET' && req.method !== 'PUT') { res.setHeader('Allow', 'GET, PUT'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const chamador = caller as ChamadorAutorizado
    const hoje = hojeEmSaoPaulo()
    try {
        if (req.method === 'PUT') {
            if (!(await podeEditarModulo(chamador, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para editar os pedidos.' })
            const categorias = await lerCategoriasDoPcp(caller.tenant_id)
            const v = validarAcao(req.body, new Set(categorias.map((c) => c.chave)), hoje)
            if (!v.ok) return res.status(400).json({ error: v.erro })
            const g = await gravarAcaoDoPedido(caller.tenant_id, caller.user_id, v.acao)
            if (!g.estrutura) return res.status(409).json({ error: AVISO_PEDIDOS_SEM_ESTRUTURA })
            if (g.recusa) return res.status(400).json({ error: g.recusa })
            return res.status(200).json({ estado: g.estado })
        }
        if (!(await podeVerModulo(chamador, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para ver os pedidos.' })
        const [categorias, prazos, obras, registros, podeEditar] = await Promise.all([
            lerCategoriasDoPcp(caller.tenant_id), lerPrazosDoPcp(caller.tenant_id), lerObrasDoPcp(caller.tenant_id),
            lerRegistrosDosPedidos(caller.tenant_id), podeEditarModulo(chamador, MODULES.ORDERS),
        ])
        const conhecidas = new Set(categorias.map((c) => c.chave))
        const prazosDoCatalogo = prazos.prazos.filter((p) => conhecidas.has(p.categoria))
        const avisos: string[] = []
        if (!prazos.estrutura || !obras.estrutura) avisos.push(AVISO_ESTRUTURA_AUSENTE)
        if (!registros.estrutura) avisos.push(AVISO_PEDIDOS_SEM_ESTRUTURA)
        if (obras.semPrevisao > 0) {
            avisos.push(`${obras.semPrevisao} venda(s) efetivada(s) sem previsão de entrega no orçamento: os pedidos delas não têm data limite até a previsão ser preenchida.`)
        }
        return res.status(200).json({
            hoje,
            estrutura: { pcp: prazos.estrutura && obras.estrutura, pedidos: registros.estrutura },
            podeEditar,
            categorias,
            pedidos: montarPedidos(obras.obras, colunasDoCalendario(categorias, prazosDoCatalogo), prazosDoCatalogo,
                registros.registros.filter((r) => conhecidas.has(r.categoria)), hoje),
            avisos,
        })
    } catch (e) {
        if (e instanceof FalhaNaLeituraDoPcp) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
        return res.status(500).json({ error: 'Falha nos pedidos de compra' })
    }
}
