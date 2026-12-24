/**
 * GET /api/orcamentos/precificacoes-ia — TODAS as precificações da conta, para a lista do Novo Orçamento (`lerPrecificacoesDaConta`).
 * GET /api/orcamentos/precificacoes-ia?codigos=IA-24,IA-25 — o número exibido, o cliente e o vendedor de cada uma que o Novo Orçamento acrescenta.
 * (dono do produto, 23/12/2026.) Só leitura, no tenant do chamador; o vendedor só recebe as dele.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { chamadorDasPrecificacoes, filtrarPeloChamador, lerPrecificacoesDaConta, lerPrecificacoesParaOOrcamento } from '@/lib/atendimentos-ia/precificacoes-para-o-orcamento-servidor'

const LIMITE_DE_CODIGOS = 50

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Método não permitido' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const lista = req.query.codigos === undefined
    const bruto = typeof req.query.codigos === 'string' ? req.query.codigos : ''
    const codigos = bruto.split(',').map((c) => c.trim()).filter(Boolean)
    if (!lista && codigos.length === 0) return res.status(400).json({ error: 'Informe os códigos (codigos=IA-1,IA-2).' })
    if (codigos.length > LIMITE_DE_CODIGOS) return res.status(400).json({ error: `No máximo ${LIMITE_DE_CODIGOS} códigos por vez.` })
    try {
        let chamador: Awaited<ReturnType<typeof chamadorDasPrecificacoes>>
        try { chamador = await chamadorDasPrecificacoes(caller) } catch { return res.status(502).json({ error: 'Falha ao ler o funcionário do usuário' }) }
        const { administrador, employeeId } = chamador
        if (lista) return res.status(200).json({ precificacoes: filtrarPeloChamador(await lerPrecificacoesDaConta(caller.tenant_id), { administrador, employeeId }) })
        const lidas = await lerPrecificacoesParaOOrcamento(caller.tenant_id, codigos)
        return res.status(200).json({ precificacoes: filtrarPeloChamador(lidas, { administrador, employeeId }) })
    } catch {
        return res.status(502).json({ error: 'Falha ao ler as precificações I.A.' })
    }
}
