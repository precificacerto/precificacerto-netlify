/**
 * /api/atendimentos-ia/familia/textos — as INSTRUÇÕES da família e do fornecedor editadas PELA EMPRESA (dono do produto, 04/12/2026: "essas orientações
 * são instruções que devem ser consideradas no levantamento"). A mesma função do super admin (`superadmin_gravar_texto_do_caminho`), no tenant do usuário
 * logado; a leitura vai com a tela da natureza (`/api/atendimentos-ia/familia/natureza`, GET).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chamadorDoOrcamentista, MODULO_DO_ORCAMENTISTA } from '@/lib/atendimentos-ia/orcamentista-da-empresa'
import { falhaDeLeitura, gravarPelaFuncaoComAMensagemDela, metodoNaoPermitido } from '@/lib/atendimentos-ia/base-de-conhecimento-servidor'
import { lerCorpoDoTexto } from '@/lib/atendimentos-ia/textos-do-caminho'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'PUT') return metodoNaoPermitido(res, ['PUT'])
    const caller = await chamadorDoOrcamentista(req, res, 'editar', MODULO_DO_ORCAMENTISTA)
    if (!caller) return
    try {
        const lido = lerCorpoDoTexto(req.body)
        if (lido.ok === false) return res.status(400).json({ error: lido.erros.join(' '), erros: lido.erros })
        return gravarPelaFuncaoComAMensagemDela(res, 'superadmin_gravar_texto_do_caminho', { p_tenant: caller.tenant_id, p_por: caller.user_id, p_alvo: lido.alvo })
    } catch (e) {
        return falhaDeLeitura(res, e)
    }
}
