/**
 * PUT /api/super-admin/base-de-conhecimento/cnpj-da-materia-prima?tenant=<uuid>
 *     corpo: { materia_prima: <uuid>, cnpj_id: <uuid> | null }
 *
 * Vincula a FAMÍLIA (a matéria-prima da empresa) a um CNPJ da mesma empresa (dono do produto, 06/12/2026), pela função
 * `superadmin_definir_cnpj_da_materia_prima` (migração 20261206000400). Nulo desvincula: a família volta a valer o regime da empresa. O CNPJ ou a
 * matéria-prima de outra empresa recebem a mesma recusa. O autor é o usuário da sessão; `por` no corpo é erro.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { superAdminOu404 } from '@/lib/get-caller-tenant'
import { lerCorpoDoCnpjDaMateriaPrima } from '@/lib/atendimentos-ia/base-de-conhecimento'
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

        const corpo = lerCorpoDoCnpjDaMateriaPrima(req.body)
        if (corpo.erros.length > 0) return recusaNomeada(res, corpo.erros)
        return gravarPelaFuncaoComAMensagemDela(res, 'superadmin_definir_cnpj_da_materia_prima', {
            p_tenant: tenantId, p_por: caller.user_id, p_materia_prima: corpo.materia_prima, p_cnpj_id: corpo.cnpj_id,
        })
    } catch (e) {
        return falhaDeLeitura(res, e)
    }
}
