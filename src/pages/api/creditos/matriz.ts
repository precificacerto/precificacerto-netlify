/**
 * GET /api/creditos/matriz — quem pode creditar o quê na seção "Créditos" das despesas, pela matriz que já existe (`resolverFlagsDoItem`:
 * regime × destinação × segmento), para cada destinação. Lê o regime e o segmento da empresa do chamador; nada é regra nova. Login e o módulo
 * `cash_flow` (ver) no servidor.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDosCreditos } from '@/lib/creditos/porta-dos-creditos'
import { lerContextoFiscal } from '@/lib/estoque/estoque-servidor'
import { responderErro } from '@/lib/estoque/rota-do-estoque'
import { DESTINACOES, matrizDaDespesa } from '@/utils/creditos/credito-da-despesa'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDosCreditos(req, res, 'GET', 'ver')
    if (!caller) return
    try {
        const { fiscal } = await lerContextoFiscal(caller.tenant_id)
        return res.status(200).json({ regime: fiscal.regime, segmento: fiscal.segmento, matriz: Object.fromEntries(DESTINACOES.map((d) => [d, matrizDaDespesa(fiscal.regime, fiscal.segmento, d)])) })
    } catch (e) { return responderErro(res, e, 'ler a matriz de créditos') }
}
