/**
 * PUT /api/super-admin/base-de-conhecimento/mao-de-obra-da-materia-prima?tenant=<uuid>
 *     corpo: { materia_prima: <uuid>, mao_de_obra_id: <uuid> | null }
 *
 * Vincula a FAMÍLIA (a matéria-prima da empresa) a uma mão de obra produtiva da mesma empresa (dono do produto, 08/12/2026), pela função
 * `superadmin_definir_mao_de_obra_da_materia_prima` (migração 20261208000500). Nulo = a principal. A mão de obra ou a matéria-prima de outra empresa
 * recebem a mesma recusa; a arquivada e a principal por id são recusadas pela função. O autor é o usuário da sessão; `por` no corpo é erro.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { superAdminOu404 } from '@/lib/get-caller-tenant'
import { lerCorpoDaMaoDeObraDaMateriaPrima } from '@/lib/atendimentos-ia/base-de-conhecimento'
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

        const corpo = lerCorpoDaMaoDeObraDaMateriaPrima(req.body)
        if (corpo.erros.length > 0) return recusaNomeada(res, corpo.erros)
        return gravarPelaFuncaoComAMensagemDela(res, 'superadmin_definir_mao_de_obra_da_materia_prima', {
            p_tenant: tenantId, p_por: caller.user_id, p_materia_prima: corpo.materia_prima, p_mao_de_obra_id: corpo.mao_de_obra_id,
        })
    } catch (e) {
        return falhaDeLeitura(res, e)
    }
}
