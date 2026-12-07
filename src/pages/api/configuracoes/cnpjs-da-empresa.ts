/**
 * GET /api/configuracoes/cnpjs-da-empresa      → { cnpjs: CnpjDaConta[] | null }  (null = migração ainda não aplicada)
 * PUT /api/configuracoes/cnpjs-da-empresa      → corpo { cnpj, nome?, regime, anexo?, receita_12m? }; cria ou atualiza um CNPJ da PRÓPRIA empresa
 *
 * O CNPJ e o regime são cadastrados pela conta (dono do produto, 06/12/2026), não pelo super admin. A alíquota do DAS não é digitada: sai do Anexo e do
 * faturamento de 12 meses. Só o administrador da conta; a empresa é a da sessão (nunca do corpo ou da URL); o autor é o usuário da sessão.
 * Grava pela função `gravar_cnpj_da_conta` (migração 20261206000500), que valida de novo e loga antes e depois.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { requireTenantAdmin } from '@/lib/get-caller-tenant'
import { supabaseAdmin } from '@/supabase/admin'
import { lerCorpoDoCnpjDaConta } from '@/lib/cnpjs-da-conta'
import { FalhaDosCnpjs, lerCnpjsDaConta } from '@/lib/cnpjs-da-conta-servidor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET' && req.method !== 'PUT') {
        res.setHeader('Allow', 'GET, PUT')
        return res.status(405).json({ error: 'Method not allowed' })
    }
    const caller = await requireTenantAdmin(req, res)
    if (!caller) return

    try {
        if (req.method === 'PUT') {
            const corpo = lerCorpoDoCnpjDaConta(req.body)
            if (corpo.erros.length > 0) return res.status(400).json({ error: 'Pedido inválido.', erros: corpo.erros })
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- o cliente do servidor não carrega o `Database` tipado do navegador
            const { error } = await (supabaseAdmin as any).rpc('gravar_cnpj_da_conta', {
                p_tenant: caller.tenant_id, p_por: caller.user_id, p_cnpj: corpo.cnpj, p_nome: corpo.nome, p_regime: corpo.regime, p_anexo: corpo.anexo, p_receita_12m: corpo.receita12m,
            })
            if (error) {
                const code = (error as { code?: string }).code
                // 22023 e P0002 são as recusas NOMEADAS da função: a frase é nossa e vai à tela. Qualquer outra é falha, sem detalhe.
                if (code === '22023' || code === 'P0002') return res.status(400).json({ error: String((error as { message?: string }).message ?? 'Pedido inválido.') })
                if (['42883', '42P01', '42703', 'PGRST202', 'PGRST205'].includes(code ?? '')) return res.status(503).json({ error: 'O cadastro de CNPJs ainda não está disponível nesta conta (migração pendente).' })
                console.error(`[cnpjs-da-empresa] gravar codigo=${code ?? '-'}`)
                return res.status(500).json({ error: 'Falha ao gravar o CNPJ.' })
            }
        }
        const cnpjs = (await lerCnpjsDaConta(caller.tenant_id)) ?? null
        return res.status(200).json({ cnpjs })
    } catch (e) {
        console.error(`[cnpjs-da-empresa] leitura=${e instanceof FalhaDosCnpjs ? `${e.onde} ${e.codigo ?? '-'}` : e instanceof Error ? e.name : '-'}`)
        return res.status(500).json({ error: 'Falha ao ler os CNPJs da empresa.' })
    }
}
