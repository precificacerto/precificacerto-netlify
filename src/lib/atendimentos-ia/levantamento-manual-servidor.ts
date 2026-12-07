/**
 * O LEVANTAMENTO MANUAL no servidor (dono do produto, 04/12/2026): lê o contexto da empresa para a janela e GRAVA o levantamento que a tela mandou.
 * Grava dado de conta: uma linha em `orcamentista_levantamento` e uma por esquadria em `orcamentista_levantamento_item`, sempre no tenant do
 * chamador. A esquadria sai pelos mesmos caminhos da conversa: a família e o motor por `resolverFamilias`, o vidro padrão da empresa só quando o
 * vidro não foi dito (`vidroPadraoDaEsquadria`), as colunas por `camposDoItem` e o estado por `pendenciasDoLevantamento` (sem pendência é
 * COMPLETO, e só o COMPLETO atravessa). Calcular e precificar é a travessia manual que já existe (`/api/atendimentos-ia/orcamentos/atravessar`).
 */
import { supabaseAdmin } from '@/supabase/admin'
import { opcoesDaVariavel } from './avaliador-de-formulas'
import { camposDoItem } from './conversa-da-ia'
import { familiasDoCodigo, lerFamiliasDaEmpresa, type FamiliasDaEmpresaLidas, lerPerfilDaEmpresa, lerVariaveisDasTipologias } from './levantamento-da-conversa'
import { pendenciasDoLevantamento, perguntaDasPendencias, resolverFamilias, type DefinicaoDaTipologia, type ItemDoLevantamento } from './levantamento-em-montagem'
import { conferirLevantamentoManual, type ContextoDoLevantamentoManual, type CorpoDoLevantamentoManual } from './levantamento-manual'
import { normalizarNome } from './nome-do-levantamento'
import { tipologiaSemVidro } from './tipologia-sem-vidro'
import { lerVidrosPadraoDaConta, vidroPadraoDaEsquadria } from './vidro-padrao'
import type { VariaveisDaTipologia } from './escolhas-da-tipologia'

export type ResultadoDoManual =
    | { ok: true; id: string; numero: number; estado: 'COMPLETO' | 'EM_MONTAGEM'; pendencias: string | null }
    | { ok: false; status: number; erros: string[] }

type Lidos = { tabela: FamiliasDaEmpresaLidas; contexto: ContextoDoLevantamentoManual; variaveisPorFamilia: Record<string, Record<string, VariaveisDaTipologia>> }

async function lerTudo(tenantId: string): Promise<Lidos | { recusa: string }> {
    const tabela = await lerFamiliasDaEmpresa(tenantId)
    if ('frase' in tabela) return { recusa: tabela.frase }
    const [variaveisLidas, perfil, vendedores] = await Promise.all([
        Promise.all(tabela.familias.map(async (f) => [f.familia, await lerVariaveisDasTipologias(f.levantamento.id, 'agente')] as const)),
        lerPerfilDaEmpresa(tenantId),
        supabaseAdmin.from('orcamentista_remetente_autorizado').select('id, nome, employee_id').eq('tenant_id', tenantId).eq('ativo', true),
    ])
    if (vendedores.error) throw new Error(`orcamentista_remetente_autorizado: ${vendedores.error.message}`)
    const variaveisPorFamilia = Object.fromEntries(variaveisLidas)
    const contexto: ContextoDoLevantamentoManual = {
        tipologias: tabela.candidatos.map((c) => ({
            tipologia: c.tipologia, descricao: c.descricao, familia: c.familia, rotulo: c.rotulo,
            larg_min_mm: c.larg_min_mm, larg_max_mm: c.larg_max_mm, alt_min_mm: c.alt_min_mm, alt_max_mm: c.alt_max_mm,
            variaveis: (variaveisPorFamilia[c.familia]?.[c.tipologia]?.variaveis ?? []).map((v) => ({ variavel: v.variavel, descricao: v.descricao, opcoes: opcoesDaVariavel(v.opcoes) })),
        })),
        vendedores: ((vendedores.data ?? []) as Array<{ id: string; nome: string | null; employee_id: string | null }>)
            .map((v) => ({ remetente_id: v.id, employee_id: v.employee_id, nome: (v.nome ?? '').trim() || 'Sem nome' }))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
        cores: perfil.cores, corPadrao: perfil.corPredominante,
    }
    return { tabela, contexto, variaveisPorFamilia }
}

/** O que a janela precisa: as tipologias com limites e variáveis, os vendedores e as cores. Só lê. */
export async function contextoDoLevantamentoManual(tenantId: string): Promise<{ ok: true; contexto: ContextoDoLevantamentoManual } | { ok: false; recusa: string }> {
    const lidos = await lerTudo(tenantId)
    return 'recusa' in lidos ? { ok: false, recusa: lidos.recusa } : { ok: true, contexto: lidos.contexto }
}

export async function criarLevantamentoManual(tenantId: string, corpo: CorpoDoLevantamentoManual): Promise<ResultadoDoManual> {
    const lidos = await lerTudo(tenantId)
    if ('recusa' in lidos) return { ok: false, status: 422, erros: [lidos.recusa] }
    const { tabela } = lidos
    const conferido = conferirLevantamentoManual(corpo, lidos.contexto)
    // `'erros' in`, e não `.ok`: com `strictNullChecks: false` o tsc não estreita a união pelo booleano
    if ('erros' in conferido) return { ok: false, status: 400, erros: conferido.erros }

    const doCodigo = familiasDoCodigo(tabela)
    const itens: ItemDoLevantamento[] = resolverFamilias(conferido.itens, doCodigo)
    // o vidro padrão da empresa entra SÓ na esquadria sem vidro dito, como na conversa; o código do padrão vai junto
    const vidros = itens.some((i) => i.vidro === null) ? await lerVidrosPadraoDaConta(tenantId) : null
    const codigoDoVidro = new Map<number, string>()
    if (vidros?.ok) for (const i of itens) {
        if (i.vidro !== null) continue
        const aplicado = vidroPadraoDaEsquadria(vidros, i, tabela.candidatos)
        if (aplicado) { i.vidro = aplicado.texto; codigoDoVidro.set(i.ordem, aplicado.codigo) }
    }
    const definicao: DefinicaoDaTipologia = (e) => (e.tipologia !== null && e.familia !== null ? lidos.variaveisPorFamilia[e.familia]?.[e.tipologia] ?? null : null)
    const pendencias = pendenciasDoLevantamento(itens, definicao, doCodigo, (i) => tipologiaSemVidro(i, tabela.candidatos))
    const estado = pendencias.length === 0 ? 'COMPLETO' : 'EM_MONTAGEM'

    const { vendedor, nome } = conferido
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento')
        .insert({ tenant_id: tenantId, remetente_id: vendedor.remetente_id, nome, nome_normalizado: normalizarNome(nome), estado, vendedor_employee_id: vendedor.employee_id, vendedor_nome: vendedor.nome })
        .select('id, numero').single()
    if (error?.code === '23505') return { ok: false, status: 409, erros: [`O vendedor ${vendedor.nome} já tem um levantamento com o nome "${nome}". Use outro nome ou abra o existente.`] }
    if (error || !data) throw new Error(`orcamentista_levantamento: ${error?.message ?? 'sem linha'}`)
    const lev = data as { id: string; numero: number }
    const linhas = itens.map((i) => ({ tenant_id: tenantId, levantamento_id: lev.id, ...camposDoItem(i), vidro_codigo: codigoDoVidro.get(i.ordem) ?? null }))
    const gravados = await supabaseAdmin.from('orcamentista_levantamento_item').insert(linhas).select('id')
    if (gravados.error || (gravados.data ?? []).length !== linhas.length) {
        // o levantamento que acabou de nascer não fica pela metade: sai, com as esquadrias que tiverem entrado (cascata), só ele e só neste tenant
        await supabaseAdmin.from('orcamentista_levantamento').delete().eq('id', lev.id).eq('tenant_id', tenantId)
        throw new Error(`orcamentista_levantamento_item: ${gravados.error?.message ?? `gravou ${(gravados.data ?? []).length} de ${linhas.length}`}`)
    }
    return { ok: true, id: lev.id, numero: lev.numero, estado, pendencias: pendencias.length ? perguntaDasPendencias(pendencias, itens.length) : null }
}
