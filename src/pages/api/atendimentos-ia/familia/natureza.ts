/**
 * /api/atendimentos-ia/familia/natureza — a POLÍTICA DA FAMÍLIA editada PELA EMPRESA (dono do produto, 04/12/2026): "o padrão de arremate, guarnição,
 * é tudo copiado do superadmin e ele pode ser alterado dentro da família". A mesma tela e a mesma função do super admin (`natureza.ts` de lá), no tenant
 * do usuário logado, nunca o da query: GET lê (`lerTelaDaNatureza`), PUT grava (`superadmin_gravar_natureza`, com o log e o autor da sessão).
 * Permissão: o módulo do orçamentista, 'ver' para ler e 'editar' para gravar, com a seção ligada.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chamadorDoOrcamentista, MODULO_DO_ORCAMENTISTA } from '@/lib/atendimentos-ia/orcamentista-da-empresa'
import { falhaDeLeitura, gravarPelaFuncaoComAMensagemDela, metodoNaoPermitido } from '@/lib/atendimentos-ia/base-de-conhecimento-servidor'
import { lerLinhaDaTela } from '@/lib/atendimentos-ia/tela-da-natureza'
import { lerTelaDaNatureza, recusaDoVidroDaLinha } from '@/lib/atendimentos-ia/tela-da-natureza-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET' && req.method !== 'PUT') return metodoNaoPermitido(res, ['GET', 'PUT'])
    const caller = await chamadorDoOrcamentista(req, res, req.method === 'GET' ? 'ver' : 'editar', MODULO_DO_ORCAMENTISTA)
    if (!caller) return
    try {
        if (req.method === 'GET') return res.status(200).json(await lerTelaDaNatureza(caller.tenant_id))
        const lida = lerLinhaDaTela(req.body)
        if (lida.ok === false) return res.status(400).json({ error: lida.erros.join(' '), erros: lida.erros })
        const recusa = await recusaDoVidroDaLinha(caller.tenant_id, lida.linha)
        if (recusa !== null) return res.status(422).json({ error: recusa })
        return gravarPelaFuncaoComAMensagemDela(res, 'superadmin_gravar_natureza', { p_tenant: caller.tenant_id, p_por: caller.user_id, p_linha: lida.linha })
    } catch (e) {
        return falhaDeLeitura(res, e)
    }
}
