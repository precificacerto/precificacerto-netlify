/**
 * AS SAÍDAS NO ESTOQUE (dono do produto, 31/12/2026: "Saídas no estoque"). Puro. A NF-e de saída importada no SPED (`sped_nota_saida`) passa a
 * baixar o estoque — mas SÓ o que o usuário classificou como mercadoria do estoque.
 *
 * O CUIDADO CENTRAL: a empresa típica fabrica esquadrias por obra, e os componentes JÁ SÃO BAIXADOS na finalização da produção (a baixa por
 * obra, K230/K235). A NF-e dessa obra lista o produto acabado, que não é item de estoque: baixar de novo seria DUPLICAR. Por isso cada item da
 * nota é casado pelo CÓDIGO DO PRODUTO na nota da própria empresa (cProd, cru, sem normalizar: `codigo-do-motor-nao-se-normaliza.md`) com a
 * CLASSIFICAÇÃO lembrada daquele código:
 *  - ESTOQUE: mercadoria/insumo controlado no estoque, ligado a um item → baixa PEPS na data de saída (dhSaiEnt; sem ela, a emissão);
 *  - OBRA: produto da obra, já baixado na produção → não baixa;
 *  - SEM_ESTOQUE: não controla estoque (serviço, frete etc.) → não baixa.
 * Sem classificação, o item fica PENDENTE com o nome (o SPED do mês e o fechamento recusam até resolver): nada é presumido
 * (`faltou-dado-recusa-nomeada.md`).
 *
 * A UNIDADE: a nota na mesma unidade do item (comparada sem espaços e em maiúsculas, como o 0220 do gerador) tem fator 1; noutra unidade, o
 * fator é o das ligações do fornecedor desse item nessa unidade (o 0220 que já existe); sem ele, ou com dois fatores diferentes, recusa nomeada.
 */
import { lerNfe } from './nfe'
import { ordenar, TIPOS_DE_ENTRADA, type MovimentoGravado } from './peps'
import { lerNotaDeSaida } from '@/utils/sped/nfe-de-saida'
import { traduzirMesFechado } from '@/utils/sped/mes-fechado'

export type ClasseDaSaida = 'ESTOQUE' | 'OBRA' | 'SEM_ESTOQUE'
export const CLASSES_DA_SAIDA: Record<ClasseDaSaida, { rotulo: string; explicacao: string }> = {
    ESTOQUE: { rotulo: 'Mercadoria do estoque', explicacao: 'mercadoria ou insumo controlado no estoque: baixa dos lotes mais antigos (PEPS) na data de saída' },
    OBRA: { rotulo: 'Produto da obra', explicacao: 'produto fabricado na obra: os componentes já foram baixados na finalização da produção, e a nota não baixa de novo' },
    SEM_ESTOQUE: { rotulo: 'Não controla estoque', explicacao: 'serviço, frete ou outro item que não tem estoque: não baixa' },
}
export const ehClasseDaSaida = (v: unknown): v is ClasseDaSaida => typeof v === 'string' && Object.prototype.hasOwnProperty.call(CLASSES_DA_SAIDA, v)

export type ItemDaNotaDeSaida = { numero: number; codigo: string; descricao: string; unidade: string; quantidade: number }
export type NotaDeSaidaParaOEstoque = { chave: string; numero: string; serie: string; emitidaEm: string; data: string; itens: ItemDaNotaDeSaida[] }

/** Relê o XML guardado pelo leitor seguro (a mesma conferência do SPED: da empresa, autorizada, de saída) e devolve os itens com o cProd. */
export function lerSaidaParaOEstoque(xml: string, cnpjDaEmpresa: string | null): { ok: true; nota: NotaDeSaidaParaOEstoque } | { ok: false; motivo: string } {
    const s = lerNotaDeSaida(xml, cnpjDaEmpresa)
    if (!('nota' in s)) return { ok: false, motivo: s.motivo }
    const n = lerNfe(xml)
    if (!('nota' in n)) return { ok: false, motivo: n.motivo }
    return {
        ok: true,
        nota: {
            chave: s.nota.chave, numero: s.nota.numero, serie: s.nota.serie, emitidaEm: s.nota.emitidaEm, data: dataDaSaida(s.nota),
            itens: n.nota.itens.map((i) => ({ numero: i.numero, codigo: i.codigo, descricao: i.descricao, unidade: i.unidade, quantidade: i.quantidade })),
        },
    }
}

/** A data do movimento: a de saída (dhSaiEnt), se a nota a traz; senão, a de emissão. */
export const dataDaSaida = (n: { saidaEm: string | null; emitidaEm: string }) => n.saidaEm ?? n.emitidaEm

export const unidadeNormalizada = (u: string) => u.trim().toUpperCase()
export type ConversaoDoItem = { unidade: string; fator: number }

/** O fator da unidade da nota para a unidade do estoque: 1 na mesma unidade; senão o do 0220 (as ligações do fornecedor do item nessa unidade). */
export function fatorDaSaida(codigo: string, unidadeDaNota: string, item: { descricao: string; unidadeEstoque: string }, conversoes: readonly ConversaoDoItem[]): { fator: number } | { recusa: string } {
    const u = unidadeNormalizada(unidadeDaNota)
    if (u === unidadeNormalizada(item.unidadeEstoque)) return { fator: 1 }
    const fatores = [...new Set(conversoes.filter((c) => unidadeNormalizada(c.unidade) === u).map((c) => c.fator))]
    if (fatores.length === 1) return { fator: fatores[0] }
    if (!fatores.length) {
        return { recusa: `a NF-e de saída vende o código ${codigo} em ${unidadeDaNota} e o item "${item.descricao}" é controlado em ${item.unidadeEstoque}: não há fator de ${unidadeDaNota} para ${item.unidadeEstoque} nas ligações do fornecedor desse item (0220). Ligue uma entrada nessa unidade, ou classifique o código de outro jeito` }
    }
    return { recusa: `o item "${item.descricao}" tem fatores diferentes para ${unidadeDaNota} nas ligações do fornecedor (${fatores.join(' e ')}): a saída do código ${codigo} não escolhe um deles` }
}

export type VinculoDaSaida = { codigo: string; classe: ClasseDaSaida; itemId: string | null; item: { descricao: string; unidadeEstoque: string } | null }
export type CorpoDaSaida = { n_item: number; codigo: string; data: string; quantidade_comercial: number; unidade_comercial: string; fator: number | null }
export type PlanoDoItem =
    | { ok: true; classe: ClasseDaSaida; corpo: CorpoDaSaida; quantidadeNoEstoque: number | null }
    | { ok: false; motivo: 'SEM_CLASSIFICACAO' | 'SEM_FATOR'; detalhe: string }

/** O que gravar para UM item da nota, pela classificação do código; o banco confere o saldo e o mês fechado. */
export function planejarItem(nota: { data: string }, item: ItemDaNotaDeSaida, vinculo: VinculoDaSaida | undefined, conversoes: readonly ConversaoDoItem[]): PlanoDoItem {
    if (!vinculo) return { ok: false, motivo: 'SEM_CLASSIFICACAO', detalhe: `o código ${item.codigo} ("${item.descricao}") não está classificado: diga se é mercadoria do estoque, produto da obra ou se não controla estoque` }
    const corpo: CorpoDaSaida = { n_item: item.numero, codigo: item.codigo, data: nota.data, quantidade_comercial: item.quantidade, unidade_comercial: item.unidade, fator: null }
    if (vinculo.classe !== 'ESTOQUE') return { ok: true, classe: vinculo.classe, corpo, quantidadeNoEstoque: null }
    if (!vinculo.item) return { ok: false, motivo: 'SEM_FATOR', detalhe: `o código ${item.codigo} está ligado a um item que não existe mais nesta empresa` }
    const f = fatorDaSaida(item.codigo, item.unidade, vinculo.item, conversoes)
    if ('recusa' in f) return { ok: false, motivo: 'SEM_FATOR', detalhe: f.recusa }
    return { ok: true, classe: 'ESTOQUE', corpo: { ...corpo, fator: f.fator }, quantidadeNoEstoque: Math.round(item.quantidade * f.fator * 1e6) / 1e6 }
}

/**
 * O que está disponível para uma saída na data: o menor saldo do fim do dia da saída em diante (a saída retroativa não pode deixar um dia
 * seguinte negativo). É a prévia da tela; quem decide é o banco (`estoque_registrar_saida`, a mesma conta sob a trava da empresa).
 */
export function disponivelAPartirDe(movimentos: readonly MovimentoGravado[], data: string): number {
    const porDia = new Map<string, number>()
    for (const m of ordenar(movimentos)) {
        const sinal = TIPOS_DE_ENTRADA.includes(m.tipo) || m.tipo === 'ESTORNO' ? 1 : -1
        porDia.set(m.data, (porDia.get(m.data) ?? 0) + sinal * m.quantidade)
    }
    let saldo = 0
    let noDia = 0
    let depois = Infinity
    for (const [dia, q] of [...porDia.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
        saldo = Math.round((saldo + q) * 1e6) / 1e6
        if (dia <= data) noDia = saldo
        else depois = Math.min(depois, saldo)
    }
    return Math.min(noDia, depois)
}

const numero = (t: string) => Number(t).toLocaleString('pt-BR', { maximumFractionDigits: 6 })

/** As recusas do banco (ASCII no corpo das funções) com a acentuação de volta, para a tela. */
export function traduzirRecusaDaSaida(mensagem: string): string {
    let m = /^saldo insuficiente: o item (.+) tem (\S+) (\S+) disponivel\(is\) a partir de (\S+) e a NF-e de saida pede (\S+); faltam (\S+) (\S+)$/.exec(mensagem)
    if (m) return `Saldo insuficiente: o item "${m[1]}" tem ${numero(m[2])} ${m[3]} disponível(is) a partir de ${m[4]} e a NF-e de saída pede ${numero(m[5])}; faltam ${numero(m[6])} ${m[7]}. Nenhum lote é inventado: lance a entrada que falta ou classifique o código de outro jeito.`
    m = /^sem classificacao: o codigo (.+) da NF-e de saida nao esta classificado no estoque$/.exec(mensagem)
    if (m) return `O código ${m[1]} da NF-e de saída não está classificado no estoque.`
    m = /^sem fator: a saida em (\S+) do item (.+) \((.+)\) pede o fator de conversao para (\S+)$/.exec(mensagem)
    if (m) return `A saída em ${m[1]} do item "${m[2]}" (código ${m[3]}) pede o fator de conversão para ${m[4]}.`
    if (mensagem === 'nota de saida nao encontrada nesta empresa') return 'A NF-e de saída não é desta empresa.'
    m = /^a saida da classe (\S+) nao baixou o estoque: nada a estornar$/.exec(mensagem)
    if (m) return `Esta saída (${CLASSES_DA_SAIDA[m[1] as ClasseDaSaida]?.rotulo ?? m[1]}) não baixou o estoque: nada a estornar.`
    m = /^o estorno e de (\S+) ou depois \(a data da saida\)$/.exec(mensagem)
    if (m) return `O estorno é de ${m[1]} ou depois (a data da saída).`
    return traduzirMesFechado(mensagem)
}
