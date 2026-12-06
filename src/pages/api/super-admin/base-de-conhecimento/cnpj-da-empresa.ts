/**
 * PUT /api/super-admin/base-de-conhecimento/cnpj-da-empresa?tenant=<uuid>
 *     corpo: { cnpj, nome?, regime: 'LUCRO_REAL' | 'SIMPLES_NACIONAL', das? }
 *
 * Cria ou atualiza um CNPJ da empresa (dono do produto, 06/12/2026) pela função `superadmin_gravar_cnpj_da_empresa` (migração 20261206000400): o regime
 * e, no Simples Nacional, a alíquota única do DAS em %. DAS vazio = não informado (nunca zero): a família do CNPJ fica sem preço até ele existir.
 * O autor é o usuário da sessão; `por` no corpo é erro. O portão (super admin ou 404; empresa uuid e existente) está em `base-de-conhecimento-servidor.ts`.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { superAdminOu404 } from '@/lib/get-caller-tenant'
import { lerCorpoDoCnpjDaEmpresa } from '@/lib/atendimentos-ia/base-de-conhecimento'
import {
    empresaDoPedido, falhaDeLeitura, gravarPelaFuncaoComAMensagemDela, metodoNaoPermitido, recusaNomeada,
} from '@/lib/atendimentos-ia/base-de-conhecimento-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await superAdminOu404(req, res)
    if (!caller) return
    if (req.method !== 'PUT') return metodoNaoPermitido(res, ['PUT'])

    try {
        const tenantId = await empresaDoPedido(req, res)
        if (!tenantId) return

        const corpo = lerCorpoDoCnpjDaEmpresa(req.body)
        if (corpo.erros.length > 0) return recusaNomeada(res, corpo.erros)
        return gravarPelaFuncaoComAMensagemDela(res, 'superadmin_gravar_cnpj_da_empresa', {
            p_tenant: tenantId, p_por: caller.user_id, p_cnpj: corpo.cnpj, p_nome: corpo.nome, p_regime: corpo.regime, p_das: corpo.das,
        })
    } catch (e) {
        return falhaDeLeitura(res, e)
    }
}
