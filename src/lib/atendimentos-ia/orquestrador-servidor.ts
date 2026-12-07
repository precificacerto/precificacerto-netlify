/**
 * O ORQUESTRADOR DOS SETORES — a parte com banco: lê o que a decisão precisa, decide (`orquestrador.ts`) e REGISTRA a decisão
 * em `orquestrador_roteamento` (migração 20261207000200), SEM o texto da mensagem.
 *
 * MODO SOMBRA: esta função não responde, não envia e não muda a conversa. A rota a chama antes de `conduzirMensagem`, e o
 * orçamentista responde como sempre. A promoção para o modo ativo é outra etapa (seção 11 da especificação).
 *
 * NUNCA LANÇA. Tabela ausente (a migração pendente, 42P01/PGRST205) é `'sem-migracao'`; qualquer outra falha é `'falhou'` e
 * vai para o log sem o texto. A conversa segue igual nos três casos.
 *
 * QUEM PODE O QUÊ (seção 3.1): a pessoa chegou aqui porque está na lista ativa do orçamentista, e isso é o COMERCIAL de hoje
 * (seção 4.1, "se falhar"). Os outros setores exigem os três: atribuição ativa da pessoa, o setor habilitado na empresa e o
 * setor implantado na plataforma. Com um setor só, a decisão é UNICO e nada mais é lido.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { decidirSetor, SETORES, type Decisao, type Setor } from '@/lib/atendimentos-ia/orquestrador'
import { HORAS_DA_PERGUNTA_EM_ABERTO, TABELA_DA_PERGUNTA } from '@/lib/atendimentos-ia/pergunta-em-aberto'

export const MODO_DO_ORQUESTRADOR = 'SOMBRA' as const
const HORAS_DO_SETOR_ATIVO = 24
const VIOLACAO_DE_UNICIDADE = '23505'

export type ResultadoDoOrquestrador = { estado: 'registrado'; decisao: Decisao } | { estado: 'sem-migracao' } | { estado: 'falhou' }

type Erro = { code?: string; message?: string } | null
const tabelaAusente = (e: Erro) => e?.code === 'PGRST205' || e?.code === '42P01'
const ehSetor = (v: unknown): v is Setor => typeof v === 'string' && (SETORES as readonly string[]).includes(v)

class SemMigracao extends Error {}
function conferir(error: Erro, onde: string) {
    if (!error) return
    if (tabelaAusente(error)) throw new SemMigracao(onde)
    throw new Error(`${onde}: ${error.message ?? error.code ?? 'erro'}`)
}

export type PedidoAoOrquestrador = {
    tenantId: string
    remetenteId: string
    conversaId: string
    mensagemId: string
    texto: string
    soMidia: boolean
    agora?: Date
}

/** Os setores que a pessoa pode acionar e os gatilhos de cada um. */
async function permissoes(tenantId: string, remetenteId: string): Promise<{ permitidos: Setor[]; gatilhos: Partial<Record<Setor, string[]>> }> {
    const [setores, atribuicoes] = await Promise.all([
        supabaseAdmin.from('orquestrador_setor').select('chave, implantado'),
        supabaseAdmin.from('orquestrador_atribuicao').select('setor').eq('tenant_id', tenantId).eq('remetente_id', remetenteId).eq('ativo', true),
    ])
    conferir(setores.error, 'orquestrador_setor')
    conferir(atribuicoes.error, 'orquestrador_atribuicao')
    const implantados = new Set(((setores.data ?? []) as Array<{ chave: unknown; implantado: unknown }>).filter((s) => s.implantado === true).map((s) => s.chave))
    const atribuidos = new Set(((atribuicoes.data ?? []) as Array<{ setor: unknown }>).map((a) => a.setor).filter(ehSetor))
    const candidatos = SETORES.filter((s) => s !== 'COMERCIAL' && atribuidos.has(s) && implantados.has(s))
    const base: Setor[] = implantados.has('COMERCIAL') ? ['COMERCIAL'] : []
    if (candidatos.length === 0) return { permitidos: base, gatilhos: {} }

    const [empresa, padrao] = await Promise.all([
        supabaseAdmin.from('orquestrador_setor_empresa').select('setor, habilitado, gatilhos').eq('tenant_id', tenantId),
        supabaseAdmin.from('orquestrador_setor_padrao').select('setor, gatilhos'),
    ])
    conferir(empresa.error, 'orquestrador_setor_empresa')
    conferir(padrao.error, 'orquestrador_setor_padrao')
    const daEmpresa = new Map(((empresa.data ?? []) as Array<{ setor: unknown; habilitado: unknown; gatilhos: unknown }>).map((l) => [l.setor, l]))
    const doPadrao = new Map(((padrao.data ?? []) as Array<{ setor: unknown; gatilhos: unknown }>).map((l) => [l.setor, l.gatilhos]))
    // sem linha da empresa = setor desligado (o COMMENT da tabela); o COMERCIAL é o de hoje e não depende dela
    const permitidos: Setor[] = [...base, ...candidatos.filter((s) => daEmpresa.get(s)?.habilitado === true)]
    const gatilhos: Partial<Record<Setor, string[]>> = {}
    for (const s of permitidos) {
        // campo NULL na empresa = usa o do padrão (ausente, não vazio)
        const g = daEmpresa.get(s)?.gatilhos ?? doPadrao.get(s)
        if (Array.isArray(g)) gatilhos[s] = g.filter((x): x is string => typeof x === 'string')
    }
    return { permitidos, gatilhos }
}

/** R1 — hoje só o COMERCIAL guarda pergunta em aberto (`orcamentista_pergunta_em_aberto`); a expirada não conta. */
async function perguntaAberta(tenantId: string, remetenteId: string, agora: Date): Promise<Setor | null> {
    const { data, error } = await supabaseAdmin.from(TABELA_DA_PERGUNTA).select('criado_em').eq('tenant_id', tenantId).eq('remetente_id', remetenteId).maybeSingle()
    // sem a tabela da pergunta (migração antiga pendente) não há pergunta em aberto; outra falha é falha
    if (tabelaAusente(error)) return null
    conferir(error, TABELA_DA_PERGUNTA)
    const criado = Date.parse(String((data as { criado_em?: unknown } | null)?.criado_em ?? ''))
    if (!Number.isFinite(criado)) return null
    return agora.getTime() - criado <= HORAS_DA_PERGUNTA_EM_ABERTO * 3_600_000 ? 'COMERCIAL' : null
}

/** R4 — o setor da decisão mais recente desta conversa nas últimas 24 h. */
async function setorAtivo(tenantId: string, conversaId: string, mensagemId: string, agora: Date): Promise<Setor | null> {
    const desde = new Date(agora.getTime() - HORAS_DO_SETOR_ATIVO * 3_600_000).toISOString()
    const { data: anteriores, error } = await supabaseAdmin.from('orcamentista_mensagem').select('id')
        .eq('tenant_id', tenantId).eq('conversa_id', conversaId).eq('direcao', 'entrada').gte('criado_em', desde)
        .order('criado_em', { ascending: false }).limit(20)
    conferir(error, 'orcamentista_mensagem')
    const ids = ((anteriores ?? []) as Array<{ id: string }>).map((m) => m.id).filter((id) => id !== mensagemId)
    if (ids.length === 0) return null
    const { data, error: erroR } = await supabaseAdmin.from('orquestrador_roteamento').select('setor')
        .eq('tenant_id', tenantId).in('mensagem_id', ids).not('setor', 'is', null).order('criado_em', { ascending: false }).limit(1)
    conferir(erroR, 'orquestrador_roteamento')
    const s = ((data ?? []) as Array<{ setor: unknown }>)[0]?.setor
    return ehSetor(s) ? s : null
}

export async function orquestrarEmSombra(p: PedidoAoOrquestrador): Promise<ResultadoDoOrquestrador> {
    const agora = p.agora ?? new Date()
    try {
        const { permitidos, gatilhos } = await permissoes(p.tenantId, p.remetenteId)
        const variosSetores = permitidos.length > 1
        const [aberta, ativo] = variosSetores
            ? await Promise.all([perguntaAberta(p.tenantId, p.remetenteId, agora), setorAtivo(p.tenantId, p.conversaId, p.mensagemId, agora)])
            : [null, null]
        const decisao = decidirSetor({ texto: p.texto, soMidia: p.soMidia, permitidos, gatilhos, perguntaAberta: aberta, setorAtivo: ativo })
        const { error } = await supabaseAdmin.from('orquestrador_roteamento').insert({
            mensagem_id: p.mensagemId,
            tenant_id: p.tenantId,
            setor: decisao.setor,
            regra: decisao.regra,
            setor_pretendido: decisao.setorPretendido,
            modo: MODO_DO_ORQUESTRADOR,
        })
        // a mesma entrada de novo (o reenvio do WUZAPI): a decisão de antes fica
        if (error && error.code !== VIOLACAO_DE_UNICIDADE) conferir(error, 'orquestrador_roteamento')
        return { estado: 'registrado', decisao }
    } catch (e) {
        if (e instanceof SemMigracao) return { estado: 'sem-migracao' }
        console.error(`[orquestrador] falhou: ${e instanceof Error ? e.message : 'erro desconhecido'}`)
        return { estado: 'falhou' }
    }
}
