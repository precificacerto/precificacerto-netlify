/**
 * /api/atendimentos-ia/orcamentos/[id]/tipologias — a leitura do motor para o POP-UP "Adicionar item" do orçamento (dono do produto, 07/12/2026).
 *   GET              : as tipologias da família do orçamento (de todas as famílias da empresa, se o orçamento não tem família).
 *   GET ?familia&tipologia : as variáveis da tipologia, com as opções por extenso.
 * Só leitura; o tenant é o do chamador. A gravação do item é o PATCH do orçamento (`alterarOrcamento`), que confere o que o pop-up mandou.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chamadorDoOrcamentista, MODULO_DO_ORCAMENTISTA } from '@/lib/atendimentos-ia/orcamentista-da-empresa'
import { ErroNaoEncontrado, lerOrcamento } from '@/lib/atendimentos-ia/orcamentos-ia'
import { responderErroDoOrcamento } from '@/lib/atendimentos-ia/orcamentos-ia-rota'
import { tipologiasDoPopup, variaveisDoPopup } from '@/lib/atendimentos-ia/item-manual-do-orcamento'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
    const caller = await chamadorDoOrcamentista(req, res, 'editar', MODULO_DO_ORCAMENTISTA)
    if (!caller) return
    const id = typeof req.query.id === 'string' ? req.query.id : ''
    try {
        if (!UUID.test(id)) throw new ErroNaoEncontrado()
        const orcamento = await lerOrcamento(caller.tenant_id, id)
        const familia = typeof req.query.familia === 'string' ? req.query.familia : ''
        const tipologia = typeof req.query.tipologia === 'string' ? req.query.tipologia : ''
        if (familia && tipologia) {
            // a família do orçamento, quando ele tem uma, é a única que vale: o pop-up não troca a família do orçamento
            if (orcamento.familia && orcamento.familia !== familia) return res.status(400).json({ error: 'A família não é a do orçamento.' })
            const v = await variaveisDoPopup(caller.tenant_id, familia, tipologia)
            return 'frase' in v ? res.status(422).json({ error: v.frase }) : res.status(200).json({ variaveis: v.variaveis })
        }
        const t = await tipologiasDoPopup(caller.tenant_id, orcamento.familia ?? null)
        return 'frase' in t ? res.status(422).json({ error: t.frase }) : res.status(200).json({ familia: orcamento.familia ?? null, tipologias: t.tipologias })
    } catch (e) {
        return responderErroDoOrcamento(res, e, 'tipologias')
    }
}
