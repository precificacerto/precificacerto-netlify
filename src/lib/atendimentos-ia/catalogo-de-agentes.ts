/**
 * O CATÁLOGO DE AGENTES — a leitura que a conversa e a tela do super admin fazem (PO, 04/12/2026, pedido 0134+0135, parte A; migração
 * 20261204001300). SÓ SERVIDOR (`supabaseAdmin`).
 *
 * "O código só LÊ do catálogo." Os textos dos quatro agentes de atendimento — o prompt base, o agente de levantamento, a redação da resposta e o
 * resolvedor de referência — moram em `orcamentista_agente_secao`, em seções (papel, regras, o que perguntar, o que não perguntar, tarefa),
 * e quem muda é o super admin, na aba Agentes do catálogo. O que era constante no código virou a SEMENTE da migração.
 *
 * COMO O TEXTO SE MONTA: as seções de um (agente, slot), na ordem, cada uma separada da anterior por uma quebra de linha ou por uma linha em branco
 * (`em_branco_antes`). É o mesmo texto que o código tinha, byte a byte (a migração semeou assim e o harness conferiu).
 *
 * SEM TEXTO NÃO HÁ AGENTE: seção ausente é FALTA DE CONFIGURAÇÃO NOMEADA (`FaltaDeConfiguracao`), nunca um prompt pela metade, nunca um texto
 * de reserva no código.
 *
 * A INSTRUÇÃO DA ETAPA POR FAMÍLIA (`orcamentista_familia_instrucao_catalogo`) segue a ordem de leitura: o texto da EMPRESA (só se ela o alterou:
 * `instrucao_origem = 'EMPRESA'`) → o do CATÁLOGO → falta nomeada. A leitura da etapa da empresa está em `motor-da-familia.ts`; aqui moram a
 * montagem do texto e a leitura do catálogo de instruções.
 */
import { supabaseAdmin } from '@/supabase/admin'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabaseAdmin as any

import {
    juntarSecoes, LIMITE_DA_INSTRUCAO_DA_FAMILIA, LIMITE_DA_SECAO, ROTULO_DO_TIPO_DE_SECAO, TIPOS_DE_SECAO,
    type AgenteDoCatalogo, type EmpresaDaInstrucao, type PainelDosAgentes, type SecaoDoAgente, type TextosDosAgentes, type TipoDeSecao,
} from '@/utils/atendimentos-ia-agentes'
export { LIMITE_DA_INSTRUCAO_DA_FAMILIA, LIMITE_DA_SECAO, ROTULO_DO_TIPO_DE_SECAO, TIPOS_DE_SECAO }
export type { AgenteDoCatalogo, EmpresaDaInstrucao, PainelDosAgentes, SecaoDoAgente, TextosDosAgentes, TipoDeSecao }

/** O que cada texto do código lê: (agente, slot). A lista é do CÓDIGO (o que ele usa); o texto é do catálogo. */
export const SLOTS_LIDOS = [
    { campo: 'base', agente: 'BASE', slot: 'UNICO' },
    { campo: 'levantamentoAntes', agente: 'LEVANTAMENTO', slot: 'ANTES' },
    { campo: 'levantamentoDepois', agente: 'LEVANTAMENTO', slot: 'DEPOIS' },
    { campo: 'redacao', agente: 'REDACAO', slot: 'UNICO' },
    { campo: 'referencia', agente: 'REFERENCIA', slot: 'UNICO' },
] as const satisfies ReadonlyArray<{ campo: Exclude<keyof TextosDosAgentes, 'leituraDoCroqui'>; agente: string; slot: string }>

/** O agente OPCIONAL (08/12/2026): a leitura de croqui, que vale para toda empresa e só vai ao modelo junto da foto ou do PDF. Ausente é nulo. */
export const SLOT_DA_LEITURA_DO_CROQUI = { agente: 'CROQUI', slot: 'UNICO' } as const

/** A falta de configuração: a frase já diz o que falta e onde ver (o padrão do PR D: "Falta de configuração — <o que falta>: verifique o catálogo em <seção>"). */
export class FaltaDeConfiguracao extends Error {
    readonly frase: string
    constructor(frase: string) { super(frase); this.name = 'FaltaDeConfiguracao'; this.frase = frase }
}
export const fraseDoAgenteSemTexto = (nome: string, slot: string) =>
    `Falta de configuração — o agente "${nome}" está sem texto (parte ${slot}): verifique o catálogo em Agentes.`
export const fraseDaEtapaSemInstrucao = (numero: number, rotulo: string, familia: string) =>
    `Falta de configuração — a etapa ${numero} ("${rotulo}") da família ${familia} está sem instrução: verifique o catálogo em Agentes.`

export { juntarSecoes }

const secaoLida = (l: Record<string, unknown>): SecaoDoAgente => ({
    id: String(l.id), agente: String(l.agente), slot: String(l.slot), ordem: Number(l.ordem), tipo: l.tipo as TipoDeSecao, titulo: String(l.titulo),
    emBrancoAntes: l.em_branco_antes === true, texto: String(l.texto), versao: Number(l.versao), atualizadoEm: String(l.atualizado_em),
})

export async function lerAgentesESecoes(): Promise<{ agentes: AgenteDoCatalogo[]; secoes: SecaoDoAgente[] }> {
    const [a, s] = await Promise.all([
        db().from('orcamentista_agente_catalogo').select('chave, nome, descricao, ordem').order('ordem', { ascending: true }),
        db().from('orcamentista_agente_secao').select('id, agente, slot, ordem, tipo, titulo, em_branco_antes, texto, versao, atualizado_em').order('ordem', { ascending: true }),
    ])
    if (a.error) throw new Error(`orcamentista_agente_catalogo: ${a.error.message}`)
    if (s.error) throw new Error(`orcamentista_agente_secao: ${s.error.message}`)
    return {
        agentes: ((a.data ?? []) as Array<Record<string, unknown>>).map((x) => ({ chave: String(x.chave), nome: String(x.nome), descricao: String(x.descricao), ordem: Number(x.ordem) })),
        secoes: ((s.data ?? []) as Array<Record<string, unknown>>).map(secaoLida),
    }
}

/** Os textos que a conversa usa, montados do catálogo. Faltou um: `FaltaDeConfiguracao`, nomeando o agente. */
export function montarTextosDosAgentes(agentes: readonly AgenteDoCatalogo[], secoes: readonly SecaoDoAgente[]): TextosDosAgentes {
    const nomeDe = (chave: string) => agentes.find((a) => a.chave === chave)?.nome ?? chave
    const saida = {} as TextosDosAgentes
    for (const { campo, agente, slot } of SLOTS_LIDOS) {
        const doSlot = secoes.filter((x) => x.agente === agente && x.slot === slot).sort((x, y) => x.ordem - y.ordem)
        if (doSlot.length === 0 || doSlot.every((x) => x.texto.trim() === '')) throw new FaltaDeConfiguracao(fraseDoAgenteSemTexto(nomeDe(agente), slot))
        saida[campo] = juntarSecoes(doSlot)
    }
    const doCroqui = secoes.filter((x) => x.agente === SLOT_DA_LEITURA_DO_CROQUI.agente && x.slot === SLOT_DA_LEITURA_DO_CROQUI.slot).sort((x, y) => x.ordem - y.ordem)
    saida.leituraDoCroqui = doCroqui.some((x) => x.texto.trim() !== '') ? juntarSecoes(doCroqui) : null
    return saida
}

/** A leitura da conversa: uma consulta só, sem cache (mudar o catálogo vale na hora). */
export async function lerTextosDosAgentes(): Promise<TextosDosAgentes> {
    const { agentes, secoes } = await lerAgentesESecoes()
    return montarTextosDosAgentes(agentes, secoes)
}

export type InstrucaoDaFamiliaNoCatalogo = { familia: string; etapaCatalogoId: string; instrucao: string; versao: number; atualizadoEm: string }

export async function lerInstrucoesDasFamilias(): Promise<InstrucaoDaFamiliaNoCatalogo[]> {
    const { data, error } = await db().from('orcamentista_familia_instrucao_catalogo').select('familia, etapa_catalogo_id, instrucao, versao, atualizado_em')
    // antes da migração a tabela não existe (42P01 / PGRST205): vale o texto da empresa, como era
    if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') return []
        throw new Error(`orcamentista_familia_instrucao_catalogo: ${error.message}`)
    }
    return ((data ?? []) as Array<Record<string, unknown>>).map((x) => ({
        familia: String(x.familia), etapaCatalogoId: String(x.etapa_catalogo_id), instrucao: String(x.instrucao), versao: Number(x.versao), atualizadoEm: String(x.atualizado_em),
    }))
}

/**
 * A ORDEM DE LEITURA da instrução de uma etapa (PO, 04/12/2026): o texto da EMPRESA só se ela o alterou → o do CATÁLOGO → vazio (a falta é de quem chama,
 * que sabe se a etapa usa o modelo). Pura: quem lê o banco entrega os dois lados.
 */
export function instrucaoEfetiva(
    daEmpresa: { instrucao: string; origem: string },
    doCatalogo: string | null,
): { texto: string; fonte: 'EMPRESA' | 'CATALOGO' | 'NENHUMA' } {
    if (daEmpresa.origem === 'EMPRESA' && daEmpresa.instrucao.trim() !== '') return { texto: daEmpresa.instrucao.trim(), fonte: 'EMPRESA' }
    if (doCatalogo !== null && doCatalogo.trim() !== '') return { texto: doCatalogo.trim(), fonte: 'CATALOGO' }
    return { texto: '', fonte: 'NENHUMA' }
}

/**
 * O PAINEL da aba Agentes (super admin): os agentes com as seções, e, por FAMÍLIA, a instrução da etapa que usa o modelo com as empresas que a leem —
 * quem não alterou (lê o catálogo) e quem alterou (a versão dela vale; o aviso diz se o catálogo mudou depois). Nada é sobrescrito aqui.
 */
export async function lerPainelDosAgentes(): Promise<PainelDosAgentes> {
    const { agentes, secoes } = await lerAgentesESecoes()
    const [familias, etapas, instrucoes, linhas] = await Promise.all([
        db().from('orcamentista_familia_catalogo').select('chave, rotulo, ordem').order('ordem', { ascending: true }),
        db().from('orcamentista_etapa_catalogo').select('id, nome, ordem').eq('acao', 'GERAR_LEVANTAMENTO').order('ordem', { ascending: true }),
        lerInstrucoesDasFamilias(),
        db().from('orcamentista_familia_etapa').select('tenant_id, familia, etapa_catalogo_id, instrucao_origem, instrucao_base_versao'),
    ])
    for (const [onde, r] of [['orcamentista_familia_catalogo', familias], ['orcamentista_etapa_catalogo', etapas], ['orcamentista_familia_etapa', linhas]] as const) {
        if (r.error) throw new Error(`${onde}: ${r.error.message}`)
    }
    const tenantIds = [...new Set(((linhas.data ?? []) as Array<Record<string, unknown>>).map((l) => String(l.tenant_id)))]
    const nomes = new Map<string, string>()
    if (tenantIds.length > 0) {
        const t = await db().from('tenants').select('id, name').in('id', tenantIds)
        if (t.error) throw new Error(`tenants: ${t.error.message}`)
        for (const x of (t.data ?? []) as Array<Record<string, unknown>>) nomes.set(String(x.id), String(x.name ?? ''))
    }
    const painel: PainelDosAgentes['familias'] = []
    for (const f of (familias.data ?? []) as Array<Record<string, unknown>>) {
        for (const e of (etapas.data ?? []) as Array<Record<string, unknown>>) {
            const doCatalogo = instrucoes.find((x) => x.familia === String(f.chave) && x.etapaCatalogoId === String(e.id)) ?? null
            const empresas: EmpresaDaInstrucao[] = ((linhas.data ?? []) as Array<Record<string, unknown>>)
                .filter((l) => String(l.familia) === String(f.chave) && String(l.etapa_catalogo_id) === String(e.id))
                .map((l) => {
                    const origem = l.instrucao_origem === 'EMPRESA' ? 'EMPRESA' as const : 'CATALOGO' as const
                    const base = l.instrucao_base_versao == null ? null : Number(l.instrucao_base_versao)
                    return {
                        tenantId: String(l.tenant_id), nome: nomes.get(String(l.tenant_id)) ?? String(l.tenant_id), origem, baseVersao: base,
                        avisoDeCatalogoNovo: origem === 'EMPRESA' && doCatalogo !== null && (base === null || base < doCatalogo.versao),
                    }
                })
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
            painel.push({
                familia: String(f.chave), familiaRotulo: String(f.rotulo), etapaCatalogoId: String(e.id), etapaNome: String(e.nome),
                instrucao: doCatalogo?.instrucao ?? null, versao: doCatalogo?.versao ?? null, atualizadoEm: doCatalogo?.atualizadoEm ?? null, empresas,
            })
        }
    }
    return { agentes: agentes.map((a) => ({ ...a, secoes: secoes.filter((x) => x.agente === a.chave) })), familias: painel }
}

/** Grava o texto de uma seção (`superadmin_gravar_agente_secao`) e devolve a linha nova. A recusa da função (22023, 42501, P0002) sobe com o código. */
export async function gravarSecaoDoAgente(por: string, id: string, texto: string): Promise<Record<string, unknown>> {
    const { data, error } = await db().rpc('superadmin_gravar_agente_secao', { p_por: por, p_id: id, p_texto: texto })
    if (error) throw Object.assign(new Error(error.message), { code: error.code })
    return data as Record<string, unknown>
}

export async function gravarInstrucaoDaFamilia(por: string, familia: string, etapaCatalogoId: string, instrucao: string): Promise<Record<string, unknown>> {
    const { data, error } = await db().rpc('superadmin_gravar_instrucao_da_familia', { p_por: por, p_familia: familia, p_etapa_catalogo_id: etapaCatalogoId, p_instrucao: instrucao })
    if (error) throw Object.assign(new Error(error.message), { code: error.code })
    return data as Record<string, unknown>
}
