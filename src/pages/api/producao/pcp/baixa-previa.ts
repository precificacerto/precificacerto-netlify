/**
 * GET /api/producao/pcp/baixa-previa?vendaId=… — o que a finalização vai baixar do estoque, ANTES de confirmar (dono do produto, 28/12/2026: "a
 * confirmação lista 'N materiais sem cadastro: códigos…' e deixa finalizar"). Nada é gravado. Login e o módulo `orders` (editar, o mesmo da
 * finalização) no servidor; a venda tem de ser obra efetivada do tenant. Sem a migração do estoque: `estrutura: false` e o aviso.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { MODULES } from '@/hooks/use-permissions.hook'
import { AVISO_ESTOQUE_SEM_ESTRUTURA, FalhaNoEstoque, prepararBaixa, SemEstrutura } from '@/lib/estoque/estoque-servidor'
import { ehObraDoTenant } from '@/lib/pcp/pedidos-de-compra-servidor'
import { fraseDasPendencias } from '@/utils/estoque/baixa-da-producao'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    if (!(await podeEditarModulo(caller as ChamadorAutorizado, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para editar os pedidos.' })
    const vendaId = typeof req.query.vendaId === 'string' && UUID.test(req.query.vendaId) ? req.query.vendaId : null
    if (!vendaId) return res.status(400).json({ error: 'A venda é inválida.' })
    try {
        if (!(await ehObraDoTenant(caller.tenant_id, vendaId))) return res.status(404).json({ error: 'A venda não é uma obra efetivada desta empresa.' })
        const b = await prepararBaixa(caller.tenant_id, vendaId)
        return res.status(200).json({
            estrutura: true,
            itens: b.itens.map((i) => ({ ...i, descricao: b.itensDoEstoque.get(i.itemId)?.descricao ?? null, unidade: b.itensDoEstoque.get(i.itemId)?.unidadeEstoque ?? null })),
            pendencias: b.pendencias.map((p) => ({ codigo: p.codigo, descricao: p.descricao, unidade: p.unidade, quantidade: p.quantidade, motivo: p.motivo, detalhe: p.detalhe })),
            frase: fraseDasPendencias(b.pendencias),
            itensSemCalculo: b.itensSemCalculo,
        })
    } catch (e) {
        if (e instanceof SemEstrutura) return res.status(200).json({ estrutura: false, aviso: AVISO_ESTOQUE_SEM_ESTRUTURA, itens: [], pendencias: [], frase: null, itensSemCalculo: [] })
        if (e instanceof FalhaNoEstoque) return res.status(502).json({ error: `Falha ao ler ${e.onde}` })
        return res.status(500).json({ error: 'Falha ao preparar a baixa' })
    }
}
