/**
 * /api/atendimentos-ia/relatorios-agrupados?ids=a,b&aba=materiais|corte|barras|orientativo — o RELATÓRIO AGRUPADO POR FAMÍLIA (pedido 0111): GET,
 * só leitura. Quem pode ver o orçamentista lê — e, desde 26/12/2026, quem vê os Pedidos ou o PCP, de orçamentos em obras do tenant (`acesso-pelos-pedidos.ts`); o tenant é o do usuário logado, e orçamento de outra conta é 404. Família diferente, sem família,
 * menos de dois ou repetido: 400 com a frase nomeada. Nada é gravado e nada é recalculado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chamadorDosRelatoriosIA } from '@/lib/atendimentos-ia/acesso-pelos-pedidos'
import { ErroNaoEncontrado } from '@/lib/atendimentos-ia/orcamentos-ia'
import { responderErroDoOrcamento } from '@/lib/atendimentos-ia/orcamentos-ia-rota'
import { ABAS_AGRUPADAS, cabecalhoDoAgrupado, lerRelatorioAgrupado, type AbaAgrupada } from '@/lib/atendimentos-ia/relatorios-agrupados-servidor'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const FRASE_DA_ABA_INVALIDA = `a aba tem de ser ${ABAS_AGRUPADAS.join(', ')}`

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
    const ids = (typeof req.query.ids === 'string' ? req.query.ids : '').split(',').map((x) => x.trim()).filter((x) => x !== '')
    // 26/12/2026 (dono do produto): quem vê os Pedidos ou o PCP abre o MESMO relatório, de orçamentos em obras do tenant
    const caller = await chamadorDosRelatoriosIA(req, res, ids)
    if (!caller) return
    const aba = typeof req.query.aba === 'string' ? req.query.aba : ''
    if (!(ABAS_AGRUPADAS as readonly string[]).includes(aba)) return res.status(400).json({ error: FRASE_DA_ABA_INVALIDA })
    try {
        if (ids.some((id) => !UUID.test(id))) throw new ErroNaoEncontrado()
        const agrupado = await cabecalhoDoAgrupado(caller.tenant_id, ids)
        const relatorio = await lerRelatorioAgrupado(caller.tenant_id, agrupado, aba as AbaAgrupada)
        if ('semMigracao' in relatorio) return res.status(503).json({ error: relatorio.semMigracao, sem_migracao: true })
        return res.status(200).json({ agrupado, relatorio })
    } catch (e) {
        return responderErroDoOrcamento(res, e, 'relatorios-agrupados')
    }
}
