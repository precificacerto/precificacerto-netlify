/**
 * Atendimentos I.A. — o ARQUIVO DO LEVANTAMENTO na conversa (dono do produto, 06/11/2026): a folha A4 (`folha-do-levantamento.ts`) montada a
 * partir do que está GRAVADO, enviada ao vendedor no lugar da mensagem-resumo em texto. A confirmação ("sim") passa a ser sobre o arquivo.
 *
 * VOCABULÁRIO (dono do produto): o APANHADO é a COLETA; o LEVANTAMENTO é o ARQUIVO. Aqui nada se chama apanhado. (O código da pergunta em
 * aberto continua `CONFIRMAR_APANHADO`: é valor da CHECK de `orcamentista_pergunta_em_aberto.pergunta`, e trocá-lo seria migração.)
 *
 * De onde vem cada coisa da folha:
 *   - a empresa: `tenants.name`; o número, o cliente, os percentuais e o vendedor: as colunas de `orcamentista_levantamento` (20261106000002);
 *   - os itens: `orcamentista_levantamento_item` (as medidas, o vidro, a cor, as escolhas, os ambientes e a obs); a descrição e a linha da
 *     tipologia: a Detalhe do motor (os candidatos que a conversa já leu); as variáveis: a aba Variáveis da tipologia (a `definicao`);
 *   - a linha do item: "PERFIL / ACESSÓRIO:" com a cor do perfil e a do acessório ("padrão" quando não dita) e "VIDRO:" com o vidro como dito;
 *     o arremate e a guarnição — O QUE O CÁLCULO USA (a resposta do vendedor, ou o padrão do motor), por extenso e sem código de fornecedor
 *     (`arremateDaColeta`) — no RODAPÉ quando é igual em todos os itens; quando varia, na célula do item, rotulado "Acabamento:";
 *   - as pré-definições consideradas, no rodapé: o que é IGUAL em todos os itens (a cor do perfil, o arremate e guarnição), e a vedação como
 *     "padrão";
 *   - NENHUM código de fornecedor em lugar nenhum da folha (dono do produto, 26/10/2026, reafirmado em 07/11/2026): as opções do motor saem por
 *     `rotuloSemCodigo`;
 *   - nunca material, barra, peso, corte, nem valor em reais: o contrato da folha não tem campo para eles.
 *
 * Portão: `src/utils/__tests__/arquivo-do-levantamento.test.ts` e o bloco (42) de `atendimentos-ia-levantamento-por-nome.test.ts`.
 */
import { acionamentoDecidido } from '@/lib/atendimentos-ia/fronteira-das-escolhas'
import { frasesDasVariaveis } from '@/lib/atendimentos-ia/obs-do-item'
import { fraseDaParedeAbaixo } from '@/lib/atendimentos-ia/parede-abaixo'
import { comAsParedesGravadas } from '@/lib/atendimentos-ia/parede-abaixo-servidor'
import { textoSemVidro } from '@/lib/atendimentos-ia/tipologia-sem-vidro'
import { oQueAEsquadriaE, panosDaNatureza } from './tipologia-padrao'
import { supabaseAdmin } from '@/supabase/admin'
import { arremateDaColetaEmPartes, rotuloSemCodigo } from '@/lib/atendimentos-ia/apanhado'
import { separarComuns } from '@/lib/atendimentos-ia/escolhas-comuns'
import type { PoliticaDaEmpresa } from '@/lib/atendimentos-ia/politica-da-empresa'
import { lerPoliticaDaEmpresa } from '@/lib/atendimentos-ia/politica-da-empresa-servidor'
import { opcoesDaVariavel } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { variaveisSemPadrao } from '@/lib/atendimentos-ia/escolhas-da-tipologia'
import { gerarFolhaDoLevantamento, type DadosDaFolha, type FolhaGerada, type FolhaRecusada, type ItemDaFolha, type VariavelDita } from '@/lib/atendimentos-ia/folha-do-levantamento'
import { valoresDoDesenho } from '@/lib/atendimentos-ia/desenho-do-catalogo'
import { comAsFiguras, type ItemComDesenho } from '@/lib/atendimentos-ia/desenho-do-catalogo-servidor'
import type { DefinicaoDaTipologia, ItemDoLevantamento } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { nomeCasa, type CondicoesDoLevantamento, type ModoDaComissao, type PerfilDoVendedor, perfilComum } from '@/lib/atendimentos-ia/dados-do-levantamento'
import { descricaoParaOVendedor, valoresDosModulos } from '@/lib/atendimentos-ia/descricao-para-o-vendedor'
import { trilhosDoItem, type MarcosDaTipologia } from '@/lib/atendimentos-ia/trilhos-do-marco'
import { resolverPercentual } from '@/lib/atendimentos-ia/travessia-do-levantamento-plano'

/** A pergunta que acompanha o arquivo: a confirmação é sobre ELE. */
export const CONFERE_O_ARQUIVO = 'Confere? Responda sim para eu fazer o levantamento com os preços, ou diga o que muda.'
/**
 * A LINHA E A SÉRIE no arquivo (dono do produto, 16/12/2026: "o levantamento deve apresentar além da linha, a série [...] deve ter uma linha que
 * caibam as duas, que fique aparente"): o caminho do organograma, "LINHA 25 (BELÍSSIMA) › 65" → "25 (BELÍSSIMA) · SÉRIE: 65", na célula
 * "LINHA:" (dono do produto, 16/12/2026: "apresentando linha, daí no caso 2 pontos a linha, a série que seria 40, 60"); só a linha
 * (PVC) fica como está. Sem caminho, nulo: a folha não escreve a linha.
 */
export function linhaESerieNaFolha(caminho: string | null): string | null {
    const partes = (caminho ?? '').split('›').map((x) => x.trim()).filter((x) => x !== '')
    if (partes.length === 0) return null
    // o rótulo da célula já diz "LINHA:": a palavra não se repete no valor ("LINHA 25 (BELÍSSIMA)" → "25 (BELÍSSIMA)")
    const linha = partes[0].replace(/^linha\s+/i, '')
    if (partes.length === 1) return linha
    const serie = partes.slice(1).join(' › ').replace(/^s[ée]rie:?\s*/i, '')
    return `${linha} · SÉRIE: ${serie}`
}
/** O nome do item sem tipologia no arquivo da etapa 1 (16/12/2026). */
export const TIPO_A_CONFIRMAR = 'Tipo a confirmar'
export const textoDoEnvioDoArquivo = (numero: number, nome: string) => `Levantamento ${numero} “${nome}”: o arquivo está acima, para você conferir.\n\n${CONFERE_O_ARQUIVO}`

/** As colunas do levantamento que o arquivo lê (20261106000002). */
export const COLUNAS_DO_ARQUIVO = 'id, numero, nome, remetente_id, telefone, email, edificacao, endereco, obs_obra, data_entrega, comissao_percentual, comissao_modo, '
    + 'reserva_tecnica_percentual, reserva_tecnica_responsavel, lucro_projetado_percentual, vendedor_nome, vendedor_employee_id'

export type LevantamentoDoArquivo = CondicoesDoLevantamento & {
    id: string; numero: number; nome: string; remetente_id: string
    telefone: string | null; email: string | null; edificacao: string | null; endereco: string | null; obs_obra: string | null; data_entrega: string | null
    vendedor_nome: string | null; vendedor_employee_id: string | null
}

const numeroOuNulo = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)

export async function lerLevantamentoDoArquivo(tenantId: string, id: string): Promise<LevantamentoDoArquivo | null> {
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento').select(COLUNAS_DO_ARQUIVO).eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (error) throw new Error(`orcamentista_levantamento: ${error.message}`)
    if (!data) return null
    const l = data as unknown as Record<string, unknown>
    const texto = (k: string) => (typeof l[k] === 'string' && (l[k] as string).trim() !== '' ? (l[k] as string) : null)
    const modo = l.comissao_modo === 'PROPORCIONAL' || l.comissao_modo === 'CONGELADA' ? (l.comissao_modo as ModoDaComissao) : null
    return {
        id: String(l.id), numero: Number(l.numero), nome: String(l.nome), remetente_id: String(l.remetente_id),
        telefone: texto('telefone'), email: texto('email'), edificacao: texto('edificacao'), endereco: texto('endereco'), obs_obra: texto('obs_obra'),
        data_entrega: texto('data_entrega'),
        comissao_percentual: numeroOuNulo(l.comissao_percentual), comissao_modo: modo, reserva_tecnica_percentual: numeroOuNulo(l.reserva_tecnica_percentual),
        reserva_tecnica_responsavel: texto('reserva_tecnica_responsavel'), lucro_projetado_percentual: numeroOuNulo(l.lucro_projetado_percentual),
        vendedor_nome: texto('vendedor_nome'), vendedor_employee_id: texto('vendedor_employee_id'),
    }
}

export async function lerNomeDaEmpresa(tenantId: string): Promise<string | null> {
    const { data, error } = await supabaseAdmin.from('tenants').select('name').eq('id', tenantId).maybeSingle()
    if (error) throw new Error(`tenants: ${error.message}`)
    const nome = (data as { name?: unknown } | null)?.name
    return typeof nome === 'string' && nome.trim() ? nome.trim() : null
}

/** O vendedor PADRÃO: o funcionário do remetente (remetente_autorizado.employee_id); sem ele, o nome do remetente, sem vínculo. */
export async function lerVendedorDoRemetente(tenantId: string, remetenteId: string): Promise<{ employeeId: string | null; nome: string | null }> {
    const { data, error } = await supabaseAdmin.from('orcamentista_remetente_autorizado').select('nome, employee_id').eq('tenant_id', tenantId).eq('id', remetenteId).maybeSingle()
    if (error) throw new Error(`orcamentista_remetente_autorizado: ${error.message}`)
    const r = (data ?? {}) as { nome?: string | null; employee_id?: string | null }
    if (r.employee_id) {
        const { data: e, error: erro } = await supabaseAdmin.from('employees').select('id, name, is_active').eq('tenant_id', tenantId).eq('id', r.employee_id).maybeSingle()
        if (erro) throw new Error(`employees: ${erro.message}`)
        const lido = e as { name?: string | null; is_active?: boolean | null } | null
        // o funcionário INATIVO não é o vendedor padrão de um levantamento novo (dono do produto, 06/11/2026): sem padrão, a conversa pede o vendedor —
        // e o nome do remetente não entra no lugar, porque é a mesma pessoa
        if (lido && lido.is_active !== true) return { employeeId: null, nome: null }
        const nome = lido?.name?.trim() || r.nome?.trim() || null
        if (lido) return { employeeId: r.employee_id, nome }
    }
    return { employeeId: null, nome: r.nome?.trim() || null }
}

/** Um funcionário da empresa, com o que o distingue de um homônimo: o nome completo e a data do cadastro (nunca o cargo, que é dado sujo). */
export type Funcionario = { id: string; nome: string; ativo: boolean; cadastradoEm: string }

/**
 * Os funcionários da EMPRESA cujo nome CASA com o dito (toda palavra dita está no nome, sem caixa e sem acento — `nomeCasa`), do cadastrado primeiro
 * ao último: a ordem da lista que a conversa numera. Volta os ATIVOS e os INATIVOS separados: só os ativos podem ser escolhidos (`is_active = true`;
 * `status` não serve, é ACTIVE em todos — medido em 06/11/2026), e os inativos só servem para a frase que diz por que não. A conversa nunca escolhe
 * entre dois.
 */
export async function funcionariosPeloNome(tenantId: string, nome: string, normalizar: (t: string) => string): Promise<{ ativos: Funcionario[]; inativos: Funcionario[] }> {
    const { data, error } = await supabaseAdmin.from('employees').select('id, name, is_active, created_at').eq('tenant_id', tenantId)
    if (error) throw new Error(`employees: ${error.message}`)
    const achados = ((data ?? []) as Array<{ id: string; name: string | null; is_active: boolean | null; created_at: string | null }>)
        .filter((e) => e.name && nomeCasa(nome, e.name, normalizar))
        // ativo é is_active = true; o nulo não é ativo (ausente não é verdadeiro)
        .map((e) => ({ id: e.id, nome: (e.name as string).trim(), ativo: e.is_active === true, cadastradoEm: String(e.created_at ?? '') }))
        .sort((x, y) => (x.cadastradoEm < y.cadastradoEm ? -1 : x.cadastradoEm > y.cadastradoEm ? 1 : x.id.localeCompare(y.id)))
    return { ativos: achados.filter((f) => f.ativo), inativos: achados.filter((f) => !f.ativo) }
}

const perfilDaLinha = (p: Record<string, unknown>): PerfilDoVendedor => ({
    comissao_percentual: numeroOuNulo(p.comissao_percentual),
    comissao_modo: p.comissao_modo === 'PROPORCIONAL' || p.comissao_modo === 'CONGELADA' ? (p.comissao_modo as ModoDaComissao) : null,
    reserva_tecnica_percentual: numeroOuNulo(p.reserva_tecnica_percentual), lucro_projetado_percentual: numeroOuNulo(p.lucro_projetado_percentual),
})
const COLUNAS_DO_PERFIL = 'comissao_percentual, comissao_modo, reserva_tecnica_percentual, lucro_projetado_percentual'
/** A tabela que não existe no banco (a migração ainda não aplicada). */
const semATabela = (e: { code?: string } | null) => e?.code === '42P01' || e?.code === 'PGRST205'

/**
 * O PERFIL DO VENDEDOR EM CADA FAMÍLIA (dono do produto, 04/12/2026; migração 20261204001200): o padrão dos percentuais e do modo da comissão vem de
 * `orcamentista_vendedor_perfil_familia`, do vendedor naquela família. A família sem linha fica fora do mapa (não é a de outra família).
 * Sem a tabela (a janela entre o merge e a aplicação da migração), vale o perfil ÚNICO de antes, o mesmo para todas as famílias.
 */
export async function lerPerfisDoVendedor(tenantId: string, employeeId: string | null, familias: readonly (string | null)[]): Promise<Map<string, PerfilDoVendedor>> {
    const chaves = [...new Set(familias.filter((f): f is string => typeof f === 'string' && f !== ''))]
    const mapa = new Map<string, PerfilDoVendedor>()
    if (!employeeId || chaves.length === 0) return mapa
    const r = await supabaseAdmin.from('orcamentista_vendedor_perfil_familia').select(`familia, ${COLUNAS_DO_PERFIL}`)
        .eq('tenant_id', tenantId).eq('employee_id', employeeId).in('familia', chaves)
    if (r.error && semATabela(r.error)) {
        const unico = await supabaseAdmin.from('orcamentista_vendedor_perfil').select(COLUNAS_DO_PERFIL).eq('tenant_id', tenantId).eq('employee_id', employeeId).maybeSingle()
        if (unico.error) throw new Error(`orcamentista_vendedor_perfil: ${unico.error.message}`)
        if (unico.data) for (const f of chaves) mapa.set(f, perfilDaLinha(unico.data as Record<string, unknown>))
        return mapa
    }
    if (r.error) throw new Error(`orcamentista_vendedor_perfil_familia: ${r.error.message}`)
    for (const linha of (r.data ?? []) as Array<Record<string, unknown>>) mapa.set(String(linha.familia), perfilDaLinha(linha))
    return mapa
}

/** O cadastro do vendedor no levantamento: o comum às famílias dele (`perfilComum`). Sem funcionário ou sem família, sem cadastro. */
export async function lerPerfilDoVendedor(tenantId: string, employeeId: string | null, familias: readonly (string | null)[]): Promise<PerfilDoVendedor | null> {
    if (!employeeId) return null
    return perfilComum(await lerPerfisDoVendedor(tenantId, employeeId, familias), familias)
}


// ── A MONTAGEM DA FOLHA (pura) ────────────────────────────────────────────────────────────────
/** A descrição e a linha da tipologia (a folha); o TIPO e o FORNECEDOR do motor (o arquivo do orçamento, 11/11/2026), quando o candidato os tem. */
export type DetalheDaTipologia = (tipologia: string, familia: string | null) => {
    descricao: string | null; linha: string | null; tipo?: string | null; fornecedor?: string | null
    /** A linha e a série da tipologia no organograma do fornecedor ("LINHA 25 (BELÍSSIMA) › 65"). Ausente ou nulo = sem organograma: nada é escrito. */
    caminho?: string | null
    /** Os marcos de correr da tipologia (25/11/2026, `trilhos-do-marco.ts`): é deles que sai em quantos trilhos as folhas correm. Ausente = não lidos. */
    marcos?: MarcosDaTipologia | null
    /** 0074: a tipologia NÃO tem vidro no motor (n_vidros = 0): a célula do vidro diz "sem vidro" em vez de ficar em branco. Ausente = não sei (nada é dito). */
    semVidro?: boolean
} | null

/** As variáveis ditas do item: as escolhas inteiras > 0 que a aba Variáveis da tipologia conhece, com a descrição e se é sem padrão. */
export function variaveisDitas(item: Pick<ItemDoLevantamento, 'escolhas' | 'tipologia' | 'familia'>, definicao: DefinicaoDaTipologia): VariavelDita[] {
    const def = definicao(item)
    if (!def || !item.escolhas) return []
    const sem = new Set(variaveisSemPadrao(def).map((v) => v.variavel))
    return Object.entries(item.escolhas).flatMap(([codigo, valor]) => {
        if (typeof valor !== 'number' || !Number.isInteger(valor) || valor <= 0) return []
        const v = def.variaveis.find((x) => x.variavel === codigo)
        return v ? [{ variavel: codigo, descricao: (v.descricao ?? codigo).trim() || codigo, valor, semPadrao: sem.has(codigo) }] : []
    })
}

const unico = <T>(xs: readonly T[]): T | null => (new Set(xs).size === 1 ? xs[0] : null)
const forma = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()

/**
 * A COR DO ACESSÓRIO do item: a opção que o vendedor DISSE para a variável da aba cuja descrição é "COR DOS ACESSÓRIOS" (pela descrição, nunca
 * pela sigla), por extenso; não dita, "padrão" — segue o padrão da casa (dono do produto, 06/11/2026: "Branco / padrão").
 */
export function corDoAcessorio(item: Pick<ItemDoLevantamento, 'escolhas' | 'tipologia' | 'familia'>, definicao: DefinicaoDaTipologia): string {
    const def = definicao(item)
    const v = def?.variaveis.find((x) => forma(x.descricao ?? '').startsWith('COR DOS ACESSORIOS'))
    const dita = v && item.escolhas ? item.escolhas[v.variavel] : undefined
    if (!v || typeof dita !== 'number') return 'padrão'
    const opcao = (opcoesDaVariavel(v.opcoes) ?? []).find((o) => o.valor === dita)
    return opcao ? rotuloSemCodigo(opcao.rotulo, v.descricao ?? '') : 'padrão'
}

/**
 * A célula "PERFIL / ACESSÓRIO:" do item: "<cor do perfil> / <cor do acessório>". O arremate e a guarnição NÃO entram quando são comuns à obra
 * (saem no rodapé). Quando VARIAM entre os itens (dono do produto, 07/11/2026), aparecem aqui, ROTULADOS e separados das cores por " · " —
 * "Branco / padrão · Acabamento: arremate interno: 20 mm; …" —, para não se lerem como atributo do perfil.
 */
export const ROTULO_DO_ACABAMENTO = 'Acabamento:'
function perfilEAcessorio(cor: string | null, acessorio: string, arremateQueVaria: string | null): string {
    return `${cor ?? ''} / ${acessorio}${arremateQueVaria !== null ? ` · ${ROTULO_DO_ACABAMENTO} ${arremateQueVaria}` : ''}`
}

/**
 * Os MÓDULOS HORIZONTAIS da maxim-ar e do fixo: a variável cujo código é a letra entre aspas da descrição ("N" MÓDULOS HORIZONTAIS → N), com o
 * valor DITO pelo vendedor ou, sem ele, o PADRÃO da aba Variáveis — o mesmo número que o cálculo usa. Nulo quando a descrição não tem a letra
 * ou a aba não dá um número.
 */
export function modulosHorizontais(item: Pick<ItemDoLevantamento, 'escolhas' | 'tipologia' | 'familia'>, definicao: DefinicaoDaTipologia, descricao: string): number | null {
    const letra = /"([A-Z])"\s+M[ÓO]DULOS?\s+HORIZONTA/i.exec(descricao)?.[1]?.toUpperCase()
    if (!letra) return null
    const dita = item.escolhas ? item.escolhas[letra] : undefined
    if (typeof dita === 'number' && Number.isInteger(dita) && dita > 0) return dita
    const v = definicao(item)?.variaveis.find((x) => x.variavel === letra)
    const p = (v?.padrao ?? '').trim()
    return /^\d+$/.test(p) && Number(p) > 0 ? Number(p) : null
}

/**
 * Os panos da persiana que a tipologia tem por construção (13/11/2026, `docs/regras/dito-que-confere-com-a-tipologia.md`): 1 na que tem persiana
 * e não tem a variável `QP`; null quando ela não afirma — com `QP`, sem persiana, ou sem as variáveis lidas (nunca um número presumido).
 */
export function panosDaPersiana(c: { descricao: string; tipo: string | null; linha: string | null }, item: Pick<ItemDoLevantamento, 'tipologia' | 'familia'>,
    definicao: DefinicaoDaTipologia): number | null {
    const def = definicao(item)
    return panosDaNatureza(c, def ? def.variaveis.map((v) => v.variavel) : null)
}

/** O vidro do padrão da base no fim do CONSIDERADO (13/11/2026: "a linha CONSIDERADO dizendo a origem do padrão"). */
const comVidroPadrao = (considerado: string | null, vidro: string | null) => (considerado === null || vidro === null ? considerado : `${considerado} · ${vidro}`)

/** Os trilhos que entram na descrição: o número quando o motor dá UM; nulo quando não é de correr ou quando não se determina (nada é presumido). */
export function trilhosParaADescricao(marcos: MarcosDaTipologia | null | undefined, escolhas: unknown): number | null {
    const t = trilhosDoItem(marcos, escolhas)
    return t !== null && 'trilhos' in t ? t.trilhos : null
}

/**
 * A PENDÊNCIA DOS TRILHOS, para o registro (25/11/2026, pedido 0025: "Se o número de trilhos não puder ser determinado, não se escreve trilho
 * nenhum e a pendência é registrada"): os itens de correr cujo marco não dá UM número, com o motivo. Vazio = nada a registrar.
 */
export function trilhosIndeterminados(itens: ReadonlyArray<Pick<ItemDoLevantamento, 'ordem' | 'tipologia' | 'familia' | 'escolhas'>>, detalhe: DetalheDaTipologia): string[] {
    return itens.flatMap((i) => {
        const t = i.tipologia ? trilhosDoItem(detalhe(i.tipologia, i.familia)?.marcos, i.escolhas) : null
        return t !== null && 'indeterminado' in t ? [`item=${i.ordem} tipologia=${i.tipologia} motivo="${t.indeterminado}"`] : []
    })
}

export function montarDadosDaFolha(a: {
    empresa: string; levantamento: LevantamentoDoArquivo; itens: readonly ItemDoLevantamento[]; definicao: DefinicaoDaTipologia; detalhe: DetalheDaTipologia; geradoEm: Date
    /** a pré-definição do vendedor na base de conhecimento: o (b) da ordem dos três percentuais (11/11/2026) */
    doVendedor: PerfilDoVendedor | null
    /** O vidro do padrão da base, com a origem, quando é o da esquadria (`vidroNoConsiderado`, 13/11/2026); ausente, nada é escrito. */
    vidroPadrao?: (item: ItemDoLevantamento) => string | null
    /** A política da empresa (20/11/2026): o arremate que o vendedor não disse sai pela política, nunca pelo padrão do motor. Ausente, nada definido. */
    politica?: PoliticaDaEmpresa
}): DadosDaFolha {
    const ordenados = [...a.itens].sort((x, y) => x.ordem - y.ordem)
    // 0049: o que é igual em todas as esquadrias vai UMA vez nas pré-definições (observações); no item fica só o que é diferente dele
    const { comuns: arremateComuns, doItem: arremateDoItem } = separarComuns(ordenados.map((i) => arremateDaColetaEmPartes(a.definicao(i), i.escolhas, a.politica ?? {}, i.tipologia ?? '') ?? []))
    const arremateComum = arremateComuns.length ? arremateComuns.join('; ') : null
    const itens: ItemDaFolha[] = ordenados.map((i, k): ItemDaFolha => {
        const d = i.tipologia ? a.detalhe(i.tipologia, i.familia) : null
        // a cor como está gravada (a da lista da base, 05/11/2026): o arquivo não a reescreve
        const cor = i.cor_perfil
        return {
            ordem: i.ordem, tipologia: i.tipologia ?? '', descricao: d?.descricao ?? i.tipologia ?? '', linha: d?.linha ?? null, linhaESerie: linhaESerieNaFolha(d?.caminho ?? null),
            // o NOME que o vendedor lê (dono do produto, 24/11/2026, pedido 0023): a descrição RESOLVIDA com os módulos gravados no item (no antigo, o
            // Padrão do motor), sem a linha de perfil e sem o código. A tipologia que o motor não descreve fica sem nome — o código nunca entra no lugar
            // e EM QUANTOS TRILHOS as folhas correm (25/11/2026, pedido 0025), pelo marco que o motor escolhe para o item; indeterminado, nada se escreve
            nome: descricaoParaOVendedor(d?.descricao, valoresDosModulos(d?.descricao, i.escolhas, (v) => a.definicao(i)?.variaveis.find((x) => x.variavel === v)?.padrao),
                'a_definir', trilhosParaADescricao(d?.marcos, i.escolhas)) ?? '',
            quantidade: i.quantidade ?? 0, largura_mm: i.largura_mm ?? 0, altura_mm: i.altura_mm ?? 0,
            variaveis: variaveisDitas(i, a.definicao),
            // o que a esquadria É, escrito (11/11/2026): o padrão aplicado nunca em silêncio
            considerado: d && d.descricao
                ? comVidroPadrao(oQueAEsquadriaE({ descricao: d.descricao, tipo: d.tipo ?? null, linha: d.linha }, modulosHorizontais(i, a.definicao, d.descricao),
                    panosDaPersiana({ descricao: d.descricao, tipo: d.tipo ?? null, linha: d.linha }, i, a.definicao)), a.vidroPadrao?.(i) ?? null)
                : null,
            // igual em todos (ou nenhum tem arremate): nada aqui; o rodapé o diz uma vez
            perfilEAcessorio: perfilEAcessorio(cor, corDoAcessorio(i, a.definicao), arremateDoItem[k].length ? arremateDoItem[k].join('; ') : null),
            // o vidro COMO O VENDEDOR DISSE (04/11/2026: copiado, nunca completado), sem rótulo: o rótulo é o da célula ("VIDRO:")
            // 0074: a tipologia sem vidro no motor diz "sem vidro (lambri)" — nunca uma célula em branco que parece esquecimento
            vidro: i.vidro ?? (d?.semVidro ? textoSemVidro(d.descricao) : null),
            ambientes: i.ambientes && i.ambientes.length ? i.ambientes : null,
            obs: i.obs ?? null,
            // a terceira medida da ficha (30/12/2026): a parede abaixo da janela, como foi gravada; ausente, nula (a linha não sai)
            paredeAbaixo_mm: typeof i.parede_abaixo_mm === 'number' ? i.parede_abaixo_mm : null,
            frasesDaObs: ((def) => frasesDasVariaveis(def ? { ...(i.escolhas ?? {}), ...acionamentoDecidido(def, (i.escolhas ?? {}) as Record<string, number>, a.politica ?? {}, i.tipologia ?? '', i.largura_mm ?? null, i.cor_perfil ?? null) } : i.escolhas ?? null, def?.variaveis ?? null))(a.definicao(i)),
            pivotante: /pivotante/i.test(d?.descricao ?? ''),
            // a figura do catálogo entra depois, em `gerarArquivoDoLevantamento` (lê banco e Storage): esta montagem é pura,
            // e é ela que o RESUMO da conversa lê — a figura não entra no resumo, para não mexer no "sim" já dado
            figura: null, semFigura: null,
        }
    })
    // as pré-definições consideradas, no RODAPÉ: o que é igual em todos os itens e foi informado; a vedação sai como "padrão"
    const preDefinicoes: Array<{ rotulo: string; valor: string }> = []
    const cor = unico(ordenados.map((i) => i.cor_perfil ?? ''))
    if (cor) preDefinicoes.push({ rotulo: 'Cor do perfil', valor: cor })
    if (arremateComum) preDefinicoes.push({ rotulo: 'Arremate e guarnição', valor: arremateComum })
    preDefinicoes.push({ rotulo: 'Vedação', valor: 'padrão' })
    const l = a.levantamento
    return {
        empresa: a.empresa, numero: l.numero,
        cliente: { nome: l.nome, telefone: l.telefone, email: l.email, edificacao: l.edificacao, endereco: l.endereco, obsObra: l.obs_obra, dataEntrega: l.data_entrega },
        itens, preDefinicoes,
        condicoes: {
            // os três percentuais pela MESMA ordem da travessia (11/11/2026): a alteração dita, senão a pré-definição do vendedor, senão zero
            vendedor: l.vendedor_nome, comissaoPercentual: resolverPercentual(l.comissao_percentual, a.doVendedor?.comissao_percentual).valor, comissaoModo: l.comissao_modo,
            rtResponsavel: l.reserva_tecnica_responsavel, rtPercentual: resolverPercentual(l.reserva_tecnica_percentual, a.doVendedor?.reserva_tecnica_percentual).valor,
            lucroPercentual: resolverPercentual(l.lucro_projetado_percentual, a.doVendedor?.lucro_projetado_percentual).valor,
        },
        geradoEm: a.geradoEm,
    }
}

/**
 * O RESUMO da folha, determinístico: a mesma folha dá o mesmo texto, e é por ele que a conversa sabe que uma mensagem não mudou nada (R2).
 * Traz as condições comerciais (o percentual mudado é mudança) — por isso NÃO vai ao modelo: ao prompt vai `resumoDoArquivoParaOPrompt`.
 */
export function resumoDoArquivo(d: DadosDaFolha): string {
    const k = d.condicoes
    return [
        resumoDoArquivoParaOPrompt(d),
        `Vendedor: ${k.vendedor ?? '-'}; comissão ${k.comissaoPercentual ?? '-'}% (${k.comissaoModo ?? '-'}); RT ${k.rtPercentual ?? '-'}% (responsável: ${k.rtResponsavel ?? '-'}); lucro projetado ${k.lucroPercentual ?? '-'}%.`,
    ].join('\n')
}

/**
 * O que vai ao PROMPT como a pergunta em aberto, no lugar do arquivo (o modelo não lê PDF): o que a folha mostra, item por item — SEM as
 * condições comerciais: o prompt base proíbe o agente de dizer valor e percentual, e o que ele não recebe ele não repete.
 */
export function resumoDoArquivoParaOPrompt(d: DadosDaFolha): string {
    const c = d.cliente
    const cliente = [c.telefone && `telefone ${c.telefone}`, c.email && `e-mail ${c.email}`, c.edificacao && `edificação ${c.edificacao}`, c.endereco && `endereço ${c.endereco}`,
        c.obsObra && `obs da obra ${c.obsObra}`, c.dataEntrega && `entrega ${c.dataEntrega}`].filter(Boolean).join('; ')
    return [
        `Enviei ao vendedor o ARQUIVO do Levantamento ${d.numero} “${c.nome}”${cliente ? ` (${cliente})` : ''}, e ele está conferindo:`,
        // a descrição resolvida ao lado do código: é ela que o vendedor lê na folha, e a quantidade de módulos que muda tem de mudar o resumo (R2)
        ...d.itens.map((i) => `Item ${i.ordem}: ${i.tipologia}${i.nome ? ` (${i.nome})` : ''}, ${i.quantidade} unidade(s), ${i.largura_mm} x ${i.altura_mm} mm; perfil / acessório ${i.perfilEAcessorio ?? ''}; vidro ${i.vidro ?? ''}`
            + `${i.variaveis.filter((v) => v.semPadrao).map((v) => `; ${v.descricao.toLocaleLowerCase('pt-BR')} ${v.valor}`).join('')}`
            + `${i.ambientes ? `; ambientes: ${i.ambientes.map((x) => `${x.ambiente} ${x.quantidade}`).join(', ')}` : ''}${i.obs ? `; obs: ${i.obs}` : ''}`
            + `${typeof i.paredeAbaixo_mm === 'number' ? `; ${fraseDaParedeAbaixo(i.paredeAbaixo_mm)}` : ''}.`),
        // o que é comum à obra (a cor, o arremate e a guarnição) mora nas pré-definições: sem esta linha, trocar o arremate não mudaria o resumo,
        // e o arquivo novo não sairia (R2)
        `Pré-definições: ${d.preDefinicoes.map((p) => `${p.rotulo}: ${p.valor}`).join('; ')}.`,
        `Vendedor: ${d.condicoes.vendedor ?? '-'}.`,
        CONFERE_O_ARQUIVO,
    ].join('\n')
}

/** A folha do levantamento GRAVADO: lê o levantamento, a empresa e os itens, e gera. A recusa nomeada volta como está. */
/** O levantamento que não se lê na empresa: a mesma frase para a conversa e para a rota do arquivo (que a responde com 404). */
export const FRASE_DO_LEVANTAMENTO_NAO_ACHADO = 'O levantamento não foi achado.'
/**
 * O que a escolha do DESENHO DO CATÁLOGO precisa de cada item, na MESMA ordem da folha (16/11/2026): a tipologia, a
 * descrição do motor e os valores que a condição lê (as escolhas gravadas e o padrão numérico da aba Variáveis).
 * Puro: quem lê o catálogo e o Storage é `desenho-do-catalogo-servidor.ts`.
 */
export function desenhosParaAFolha(a: { itens: readonly ItemDoLevantamento[]; definicao: DefinicaoDaTipologia; detalhe: DetalheDaTipologia }): ItemComDesenho[] {
    return [...a.itens].sort((x, y) => x.ordem - y.ordem).map((i) => {
        const d = i.tipologia ? a.detalhe(i.tipologia, i.familia) : null
        return { tipologia: i.tipologia ?? '', descricao: d?.descricao ?? i.tipologia ?? null, familia: i.familia ?? null, valores: valoresDoDesenho(a.definicao(i), i.escolhas ?? {}, i.cor_perfil) }
    })
}

/**
 * `definicaoDoDesenho` (pedido 0037): a aba Variáveis COMPLETA, com o Padrão, para a escolha do desenho — a condição do catálogo lê o padrão
 * numérico. A conversa passa a `definicao` do agente (sem o Padrão) para o resto da folha e esta para a figura; sem ela, vale a `definicao`.
 */
export async function gerarArquivoDoLevantamento(a: {
    tenantId: string; levantamentoId: string; itens: readonly ItemDoLevantamento[]; definicao: DefinicaoDaTipologia; detalhe: DetalheDaTipologia; geradoEm?: Date
    definicaoDoDesenho?: DefinicaoDaTipologia
    vidroPadrao?: (item: ItemDoLevantamento) => string | null
    /**
     * A ETAPA 1 (16/12/2026): o arquivo para o vendedor conferir antes do "sim" — sem critério nem motor: cada item diz o PEDIDO (o que a ficha
     * disse dele) no lugar da tipologia, sem figura, sem o considerado e sem as variáveis; o item sem pedido diz "Tipo a confirmar".
     */
    paraConferir?: { pedidos: ReadonlyMap<number, string> }
}): Promise<{ dados: DadosDaFolha | null; folha: FolhaGerada | FolhaRecusada }> {
    const [levantamento, empresa] = await Promise.all([lerLevantamentoDoArquivo(a.tenantId, a.levantamentoId), lerNomeDaEmpresa(a.tenantId)])
    if (!levantamento) return { dados: null, folha: { ok: false, recusas: [FRASE_DO_LEVANTAMENTO_NAO_ACHADO] } }
    const [doVendedor, politica] = await Promise.all([lerPerfilDoVendedor(a.tenantId, levantamento.vendedor_employee_id, a.itens.map((i) => (i as { familia?: string | null }).familia ?? null)), lerPoliticaDaEmpresa(a.tenantId, (() => { const f = [...new Set(a.itens.map((i) => (i as { familia?: string | null }).familia ?? null))]; return f.length === 1 ? f[0] : null })())])
    // a parede abaixo da janela (30/12/2026) é gravada por um UPDATE próprio, fora de `camposDoItem`: o item que não a traz a recebe do banco
    const comParede = await comAsParedesGravadas(a.tenantId, a.levantamentoId, a.itens)
    const dados = montarDadosDaFolha({ empresa: empresa ?? '', levantamento, itens: comParede, definicao: a.definicao, detalhe: a.detalhe, geradoEm: a.geradoEm ?? new Date(), doVendedor, vidroPadrao: a.vidroPadrao, politica })
    // a pendência dos trilhos fica no log (25/11/2026): a folha sai sem trilho nesses itens, e nunca com um presumido
    for (const pendencia of trilhosIndeterminados(a.itens, a.detalhe)) console.error(`[TRILHOS] indeterminado levantamento=${a.levantamentoId} ${pendencia}`)
    // A FIGURA IMPORTADA só na FOLHA, nunca em `dados` (16/11/2026): `dados` é o que vira o RESUMO que o vendedor confere,
    // e pôr a imagem nele mudaria o resumo — e, com ele, o "sim" já dado.
    const paraODesenho = desenhosParaAFolha({ itens: a.itens, definicao: a.definicaoDoDesenho ?? a.definicao, detalhe: a.detalhe })
    const itens = await comAsFiguras(
        dados.itens,
        paraODesenho.map((x) => (x.tipologia === '' ? null : x)),
        (i, d): ItemDaFolha => ('imagem' in d ? { ...i, figura: d.imagem, semFigura: null } : { ...i, figura: null, semFigura: d.frase }),
    )
    // A FALTA DA FIGURA É REGISTRADA (pedido 0037): cada item sem figura vai ao log com o motivo — sem isto, a falta só existia dentro do PDF
    const semFigura = itens.filter((i) => i.semFigura !== null)
    if (semFigura.length) console.error(`[DESENHO] levantamento=${a.levantamentoId} itens=${itens.length} sem_figura=${semFigura.length} ${semFigura.map((i) => `e${i.ordem}:"${i.semFigura}"`).join(' ')}`)
    const conferir = a.paraConferir
    // a tipologia ENTENDIDA vai no arquivo (dono do produto, 16/12/2026: "O levantamento ele já deve trazer junto a tipologia [...] para já ficar
    // pronto e organizado"); o item que a leitura não fechou diz o pedido (o que a ficha disse dele) ou "Tipo a confirmar"
    const nomeados = conferir ? itens.map((i): ItemDaFolha => (i.tipologia.trim() !== '' ? i
        : { ...i, nome: conferir.pedidos.get(i.ordem) ?? TIPO_A_CONFIRMAR, considerado: null, variaveis: [], figura: null, semFigura: null })) : itens
    return { dados, folha: gerarFolhaDoLevantamento({ ...dados, itens: nomeados }, conferir !== undefined) }
}
