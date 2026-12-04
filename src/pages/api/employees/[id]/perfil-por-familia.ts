/**
 * /api/employees/[id]/perfil-por-familia — o PERFIL DO VENDEDOR EM CADA FAMÍLIA, na tela de Funcionários (dono do produto, 04/12/2026; migração
 * 20261204000700). GET: as famílias da empresa (as das matérias-primas dela, na ordem do catálogo) com o perfil do funcionário em cada uma. PUT: uma
 * família por vez, pela função `orcamentista_gravar_perfil_do_vendedor` (log com o autor da sessão). Sempre no tenant do chamador, nunca o da query.
 * Permissão: o módulo `employees` — 'ver' para ler, 'editar' para gravar (a mesma de salvar o funcionário).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { supabaseAdmin } from '@/supabase/admin'
import { getCallerContext } from '@/lib/get-caller-tenant'
import { podeEditarModulo, podeVerModulo, type ChamadorAutorizado } from '@/lib/permissao-do-modulo'
import { gravarPelaFuncaoComAMensagemDela } from '@/lib/atendimentos-ia/base-de-conhecimento-servidor'
import { lerCorpoDoPerfil, valoresDaLinha, type FamiliaDoPerfil, type PerfilPorFamiliaLido } from '@/lib/perfil-do-vendedor-por-familia'

const MODULO_DE_FUNCIONARIOS = 'employees'
const semATabela = (e: { code?: string } | null) => e?.code === '42P01' || e?.code === 'PGRST205'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET' && req.method !== 'PUT') { res.setHeader('Allow', 'GET, PUT'); return res.status(405).json({ error: 'Método não permitido.' }) }
    const caller = await getCallerContext(req, res)
    if (!caller) return
    const autorizado = caller as unknown as ChamadorAutorizado
    const pode = req.method === 'GET' ? await podeVerModulo(autorizado, MODULO_DE_FUNCIONARIOS) : await podeEditarModulo(autorizado, MODULO_DE_FUNCIONARIOS)
    if (!pode) return res.status(403).json({ error: 'Sem permissão para esta ação em Funcionários.' })
    const employeeId = typeof req.query.id === 'string' ? req.query.id : ''
    try {
        // o funcionário de outra empresa e o inexistente recebem a mesma resposta
        const { data: emp, error: e1 } = await supabaseAdmin.from('employees').select('id').eq('tenant_id', caller.tenant_id).eq('id', employeeId).maybeSingle()
        if (e1) throw new Error(`employees: ${e1.message}`)
        if (!emp) return res.status(404).json({ error: 'Funcionário não encontrado.' })

        if (req.method === 'PUT') {
            const lido = lerCorpoDoPerfil(req.body)
            if ('erros' in lido) return res.status(400).json({ error: lido.erros.join(' '), erros: lido.erros })
            return gravarPelaFuncaoComAMensagemDela(res, 'orcamentista_gravar_perfil_do_vendedor', {
                p_tenant: caller.tenant_id, p_por: caller.user_id, p_employee: employeeId, p_familia: lido.familia, p_valores: lido.valores,
            })
        }

        const [mps, perfis] = await Promise.all([
            supabaseAdmin.from('orcamentista_materia_prima').select('familia').eq('tenant_id', caller.tenant_id).not('familia', 'is', null),
            supabaseAdmin.from('orcamentista_vendedor_perfil_familia').select('familia, comissao_percentual, comissao_modo, reserva_tecnica_percentual, lucro_projetado_percentual')
                .eq('tenant_id', caller.tenant_id).eq('employee_id', employeeId),
        ])
        if (perfis.error && semATabela(perfis.error)) return res.status(200).json({ pendente: true } satisfies PerfilPorFamiliaLido)
        if (mps.error) throw new Error(`orcamentista_materia_prima: ${mps.error.message}`)
        if (perfis.error) throw new Error(`orcamentista_vendedor_perfil_familia: ${perfis.error.message}`)
        const chaves = [...new Set(((mps.data ?? []) as Array<{ familia: string | null }>).map((m) => m.familia).filter((f): f is string => !!f))]
        const catalogo = chaves.length
            ? await supabaseAdmin.from('orcamentista_familia_catalogo').select('chave, rotulo, ordem').in('chave', chaves)
            : { data: [] as Array<{ chave: string; rotulo: string | null; ordem: number | null }>, error: null as { message: string } | null }
        if (catalogo.error) throw new Error(`orcamentista_familia_catalogo: ${catalogo.error.message}`)
        const doCatalogo = new Map(((catalogo.data ?? []) as Array<{ chave: string; rotulo: string | null; ordem: number | null }>).map((f) => [f.chave, f]))
        const ordemDe = (f: string) => doCatalogo.get(f)?.ordem ?? Number.MAX_SAFE_INTEGER
        const gravados = new Map(((perfis.data ?? []) as Array<Record<string, unknown>>).map((l) => [String(l.familia), valoresDaLinha(l)]))
        const familias: FamiliaDoPerfil[] = chaves
            .map((f) => ({ familia: f, rotulo: (doCatalogo.get(f)?.rotulo ?? '').trim() || f, valores: gravados.get(f) ?? null }))
            .sort((a, b) => ordemDe(a.familia) - ordemDe(b.familia) || a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
        return res.status(200).json({ pendente: false, familias } satisfies PerfilPorFamiliaLido)
    } catch (e) {
        console.error(`[FUNCIONARIOS] perfil-por-familia: ${e instanceof Error ? e.message : String(e)}`)
        return res.status(500).json({ error: 'Não foi possível ler o perfil do vendedor.' })
    }
}

