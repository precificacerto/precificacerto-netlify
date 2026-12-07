/**
 * O ITEM MANUAL DO ORÇAMENTO (dono do produto, 07/12/2026): "na parte dos itens [...] deve ter um botão de adicionar itens, para fazer manualmente, e abrir
 * um pop-up onde a gente insere a tipologia, a largura, a altura, a quantidade e as variáveis que compõem". Vale para toda família (PVC, alumínio, portas...).
 *
 * Este módulo é a leitura do motor para o pop-up e a validação do que ele manda: a tipologia existe na família, e cada variável é da tipologia, com
 * opção que a aba Variáveis oferece. Variável deixada em branco não é gravada: vale o padrão do motor, ou a recusa nomeada do cálculo
 * (`faltou-dado-recusa-nomeada.md`). Nunca se escolhe no lugar de quem digita.
 */
import { opcoesDaVariavel } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { temPadraoNoMotor, type VariavelDoAgente } from '@/lib/atendimentos-ia/escolhas-da-tipologia'
import { lerFamiliasDaEmpresa, lerVariaveisDasTipologias, type CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'

export type VariavelDoPopup = {
    variavel: string
    descricao: string
    /** As opções por extenso, como a aba as dá; nulo = a variável é um número livre (maior que zero). */
    opcoes: Array<{ valor: number; rotulo: string }> | null
    /** O motor tem padrão: em branco, vale ele. Sem padrão e em branco, o cálculo recusa nomeando a variável. */
    tem_padrao: boolean
}
export type TipologiaDoPopup = Pick<CandidatoDeTipologia, 'tipologia' | 'descricao' | 'familia' | 'rotulo' | 'larg_min_mm' | 'larg_max_mm' | 'alt_min_mm' | 'alt_max_mm'>
export type TipologiasDoPopup = { ok: true; tipologias: TipologiaDoPopup[] } | { ok: false; frase: string }

/** As tipologias que o pop-up oferece: as da família do orçamento; sem família no orçamento (manual), as de todas as famílias da empresa. */
export async function tipologiasDoPopup(tenantId: string, familiaDoOrcamento: string | null): Promise<TipologiasDoPopup> {
    const f = await lerFamiliasDaEmpresa(tenantId)
    if (f.ok === false) return { ok: false, frase: f.frase }
    const lista = f.candidatos.filter((c) => familiaDoOrcamento === null || c.familia === familiaDoOrcamento)
    if (lista.length === 0) return { ok: false, frase: 'Nenhuma tipologia encontrada para a família deste orçamento: verifique o motor no catálogo.' }
    return {
        ok: true,
        tipologias: lista.map(({ tipologia, descricao, familia, rotulo, larg_min_mm, larg_max_mm, alt_min_mm, alt_max_mm }) => ({ tipologia, descricao, familia, rotulo, larg_min_mm, larg_max_mm, alt_min_mm, alt_max_mm })),
    }
}

/** As variáveis da tipologia, na ordem da aba: as de opção (escolha) e as sem opção e sem padrão (número que só quem digita sabe). */
export async function variaveisDoPopup(tenantId: string, familia: string, tipologia: string): Promise<{ ok: true; variaveis: VariavelDoPopup[] } | { ok: false; frase: string }> {
    const f = await lerFamiliasDaEmpresa(tenantId)
    if (f.ok === false) return { ok: false, frase: f.frase }
    const fam = f.familias.find((x) => x.familia === familia)
    if (!fam) return { ok: false, frase: `A família ${familia} não é da empresa.` }
    if (!f.candidatos.some((c) => c.familia === familia && c.tipologia === tipologia)) return { ok: false, frase: `A tipologia ${tipologia} não é da família ${fam.rotulo}.` }
    const todas = await lerVariaveisDasTipologias(fam.levantamento.id, 'agente')
    const vars = (todas[tipologia]?.variaveis ?? []) as VariavelDoAgente[]
    const saida: VariavelDoPopup[] = []
    for (const v of vars) {
        const opcoes = opcoesDaVariavel(v.opcoes)
        const tem = temPadraoNoMotor(v)
        if (opcoes && opcoes.length) saida.push({ variavel: v.variavel, descricao: (v.descricao ?? '').trim() || v.variavel, opcoes, tem_padrao: tem })
        else if (!tem) saida.push({ variavel: v.variavel, descricao: (v.descricao ?? '').trim() || v.variavel, opcoes: null, tem_padrao: false })
    }
    return { ok: true, variaveis: saida }
}

/** As recusas das variáveis do item: variável que a tipologia não tem, ou opção que a aba não oferece. Lista vazia = confere. */
export async function recusasDasVariaveis(tenantId: string, familia: string, tipologia: string, escolhas: Readonly<Record<string, number>>): Promise<string[]> {
    if (Object.keys(escolhas).length === 0) return []
    const r = await variaveisDoPopup(tenantId, familia, tipologia)
    if (r.ok === false) return [r.frase]
    const recusas: string[] = []
    for (const [codigo, valor] of Object.entries(escolhas)) {
        const v = r.variaveis.find((x) => x.variavel === codigo)
        if (!v) { recusas.push(`A variável ${codigo} não é escolha da tipologia ${tipologia}.`); continue }
        if (v.opcoes && !v.opcoes.some((o) => o.valor === valor)) recusas.push(`${v.descricao}: a opção ${valor} não existe na tipologia ${tipologia}.`)
    }
    return recusas
}
