/**
 * O LEVANTAMENTO MANUAL (dono do produto, 04/12/2026): "dentro de levantamentos, ter um botão, clica no botão, abre uma tela, onde a pessoa pode
 * inserir manualmente, selecionando a tipologia, adicionando um item, a tipologia, a largura, a altura, definindo as variáveis." E as respostas dele:
 * o levantamento FICA SALVO e calcula no botão (a travessia manual que já existe, como o "sim" do WhatsApp); o vendedor É SELECIONADO na janela.
 *
 * Esta parte é PURA: confere o que a tela mandou contra o contexto da empresa (as tipologias dos motores das famílias, as variáveis de cada uma e
 * os vendedores liberados) e devolve as esquadrias no mesmo formato da conversa (`ItemDoLevantamento`). Nada é suposto: o que falta ou não confere
 * volta NOMEADO, por esquadria. Os limites da tipologia seguem a regra da conversa: o limite que o motor não traz (nulo) nunca recusa.
 */
import type { ItemDoLevantamento } from './levantamento-em-montagem'

export type OpcaoDaVariavelManual = { valor: number; rotulo: string }
export type VariavelManual = { variavel: string; descricao: string | null; opcoes: OpcaoDaVariavelManual[] | null }
export type TipologiaManual = {
    tipologia: string; descricao: string | null; familia: string; rotulo: string
    larg_min_mm: number | null; larg_max_mm: number | null; alt_min_mm: number | null; alt_max_mm: number | null
    variaveis: VariavelManual[]
}
/** O vendedor que pode ser dono do levantamento: o funcionário liberado no orquestrador (o remetente autorizado, ativo). */
export type VendedorManual = { remetente_id: string; employee_id: string | null; nome: string }
export type ContextoDoLevantamentoManual = { tipologias: TipologiaManual[]; vendedores: VendedorManual[]; cores: string[]; corPadrao: string | null }

export type EsquadriaManual = {
    tipologia?: unknown; familia?: unknown; largura_mm?: unknown; altura_mm?: unknown; quantidade?: unknown
    cor_perfil?: unknown; vidro?: unknown; escolhas?: unknown
}
export type CorpoDoLevantamentoManual = { nome?: unknown; remetente_id?: unknown; itens?: unknown }

export type LevantamentoManualConferido =
    | { ok: true; nome: string; vendedor: VendedorManual; itens: ItemDoLevantamento[] }
    | { ok: false; erros: string[] }

const textoOuNulo = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)
const inteiroPositivo = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null)

export const LIMITE_DO_NOME = 120

/** A faixa de uma medida, para a frase: "de 500 a 2.400 mm", "a partir de 500 mm", "até 2.400 mm". */
export function faixaDaMedida(min: number | null, max: number | null): string | null {
    const n = (x: number) => x.toLocaleString('pt-BR')
    if (min !== null && max !== null) return `de ${n(min)} a ${n(max)} mm`
    if (min !== null) return `a partir de ${n(min)} mm`
    if (max !== null) return `até ${n(max)} mm`
    return null
}
const fora = (v: number, min: number | null, max: number | null) => (min !== null && v < min) || (max !== null && v > max)

export function conferirLevantamentoManual(corpo: CorpoDoLevantamentoManual, ctx: ContextoDoLevantamentoManual): LevantamentoManualConferido {
    const erros: string[] = []
    const nome = textoOuNulo(corpo.nome)
    if (nome === null) erros.push('Falta o nome do cliente.')
    else if (nome.length > LIMITE_DO_NOME) erros.push(`O nome do cliente passa de ${LIMITE_DO_NOME} caracteres.`)
    const vendedor = ctx.vendedores.find((v) => v.remetente_id === corpo.remetente_id) ?? null
    if (vendedor === null) erros.push('Escolha o vendedor entre os liberados no orquestrador.')
    const lista = Array.isArray(corpo.itens) ? (corpo.itens as EsquadriaManual[]) : []
    if (lista.length === 0) erros.push('Acrescente pelo menos um item.')

    const itens: ItemDoLevantamento[] = []
    lista.forEach((e, i) => {
        const n = i + 1
        const errosDaEsquadria: string[] = []
        const tipologia = textoOuNulo(e.tipologia)
        const familia = textoOuNulo(e.familia)
        const t = tipologia === null ? null : ctx.tipologias.find((x) => x.tipologia === tipologia && x.familia === familia) ?? null
        if (tipologia === null) errosDaEsquadria.push('falta a tipologia')
        else if (t === null) errosDaEsquadria.push(`a tipologia ${tipologia} não está no motor da família escolhida`)
        const largura = inteiroPositivo(e.largura_mm)
        const altura = inteiroPositivo(e.altura_mm)
        if (largura === null) errosDaEsquadria.push('falta a largura (mm, número inteiro)')
        if (altura === null) errosDaEsquadria.push('falta a altura (mm, número inteiro)')
        if (t && largura !== null && fora(largura, t.larg_min_mm, t.larg_max_mm)) errosDaEsquadria.push(`a largura ${largura.toLocaleString('pt-BR')} mm fica fora da tipologia ${t.tipologia} (${faixaDaMedida(t.larg_min_mm, t.larg_max_mm)})`)
        if (t && altura !== null && fora(altura, t.alt_min_mm, t.alt_max_mm)) errosDaEsquadria.push(`a altura ${altura.toLocaleString('pt-BR')} mm fica fora da tipologia ${t.tipologia} (${faixaDaMedida(t.alt_min_mm, t.alt_max_mm)})`)
        // quantidade não dita é 1, como na conversa (03/11/2026)
        const quantidade = e.quantidade === undefined || e.quantidade === null ? 1 : inteiroPositivo(e.quantidade)
        if (quantidade === null) errosDaEsquadria.push('a quantidade tem de ser um número inteiro maior que zero')
        const escolhas: Record<string, number> = {}
        if (e.escolhas !== undefined && e.escolhas !== null) {
            if (typeof e.escolhas !== 'object' || Array.isArray(e.escolhas)) errosDaEsquadria.push('as variáveis vieram num formato que não é o da tela')
            else for (const [variavel, valor] of Object.entries(e.escolhas as Record<string, unknown>)) {
                if (valor === null || valor === undefined || valor === '') continue
                const v = t?.variaveis.find((x) => x.variavel === variavel)
                if (!t) continue
                if (!v) { errosDaEsquadria.push(`a variável ${variavel} não é da tipologia ${t.tipologia}`); continue }
                if (typeof valor !== 'number' || !Number.isFinite(valor)) { errosDaEsquadria.push(`a variável ${variavel} precisa de um número`); continue }
                if (v.opcoes !== null && !v.opcoes.some((o) => o.valor === valor)) { errosDaEsquadria.push(`a opção ${valor} não existe na variável ${variavel}`); continue }
                escolhas[variavel] = valor
            }
        }
        if (errosDaEsquadria.length) { erros.push(`Item ${n}: ${errosDaEsquadria.join('; ')}.`); return }
        itens.push({
            ordem: n, tipologia, largura_mm: largura, altura_mm: altura, quantidade,
            cor_perfil: textoOuNulo(e.cor_perfil), vidro: textoOuNulo(e.vidro),
            escolhas: Object.keys(escolhas).length ? escolhas : null,
            familia, motor_id: null,
        })
    })
    if (erros.length || nome === null || vendedor === null) return { ok: false, erros }
    return { ok: true, nome, vendedor, itens }
}
