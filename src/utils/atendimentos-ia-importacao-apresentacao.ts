/**
 * Atendimentos I.A. — a APRESENTAÇÃO da importação: a ordem das tipologias, a data, e os avisos
 * em língua de gente.
 *
 * ══════════════════════════════════════════════════════════════════════════════════════════
 * REGRA INVIOLÁVEL: a tela mostra apenas o nome da conta e a configuração do Atendimentos I.A.
 * Nada do conteúdo da conta — nem clientes, nem orçamentos, nem funcionários, nem valores. O
 * super admin não tem tenant e não pode enxergar dado de cliente por construção.
 * ══════════════════════════════════════════════════════════════════════════════════════════
 *
 * SEPARADO DO LEITOR DE PROPÓSITO: o leitor (`atendimentos-ia-importacao.ts`) importa o `exceljs`,
 * e a tela que importasse dele levaria o `exceljs` inteiro para o navegador. Daqui só se importa
 * TIPO do leitor (`import type`, apagado na compilação).
 */
import type { Aviso, TipologiaLida } from '@/utils/atendimentos-ia-importacao'

/**
 * As tipologias da MAIOR para a MENOR proporção de regras condicionais; empate pelo nome. Quem
 * chama é a ROTA (`tabelas/[id]/conteudo`): a tela recebe a lista já ordenada e não calcula nada.
 */
export function ordenarPorProporcaoDeCondicionais<T extends Pick<TipologiaLida, 'tipologia' | 'n_regras' | 'n_condicionais'>>(tipologias: T[]): T[] {
    const proporcao = (t: T) => (t.n_regras > 0 ? t.n_condicionais / t.n_regras : 0)
    return [...tipologias].sort((a, b) => proporcao(b) - proporcao(a) || a.tipologia.localeCompare(b.tipologia))
}

/** A data e a hora de uma importação, como a tela mostra. */
export const quandoFoiImportado = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const ondeNaPlanilha = (a: { aba: string; linha: number }, coluna?: number) =>
    `Aba "${a.aba}", linha ${a.linha}${coluna !== undefined ? `, coluna ${coluna}` : ''}`

/**
 * O aviso como quem NÃO leu o código entende: um título e um texto. O `tipo` é identificador
 * interno e nunca aparece na tela.
 */
export function textoDoAviso(a: Aviso): { titulo: string; texto: string } {
    switch (a.tipo) {
        case 'celula_com_erro':
            return { titulo: 'Célula com erro na planilha', texto: `${ondeNaPlanilha(a, a.coluna)}: ${a.mensagem}. O valor foi gravado em branco.` }
        case 'celula_nao_numerica':
            return { titulo: 'Valor que não é número', texto: `${ondeNaPlanilha(a, a.coluna)}: ${a.mensagem}. O valor foi gravado em branco.` }
        case 'codigo_normalizado':
            return { titulo: 'Código ajustado', texto: `${ondeNaPlanilha(a)}: o código "${a.antes}" foi lido como "${a.depois}" — a vírgula virou ponto, para casar com a tabela de preço. O separador fica: ele distingue um produto do outro.` }
        case 'codigo_repetido':
            return {
                titulo: 'Código repetido na tabela de preço',
                texto: a.valores_batem
                    ? `O código ${a.codigo} aparece nas linhas ${a.linhas[0]} ("${a.secoes[0] ?? 'sem seção'}") e ${a.linhas[1]} ("${a.secoes[1] ?? 'sem seção'}"), com os mesmos valores. Ficou a primeira.`
                    : `VALORES DIFERENTES — o código ${a.codigo} aparece nas linhas ${a.linhas[0]} ("${a.secoes[0] ?? 'sem seção'}") e ${a.linhas[1]} ("${a.secoes[1] ?? 'sem seção'}") com preços diferentes. Ficou a primeira; a decisão volta para o dono do produto.`,
            }
        case 'aliquota_divergente_no_cabecalho':
            return { titulo: 'Alíquota que não fecha no cabeçalho', texto: `${ondeNaPlanilha(a)}: ${a.mensagem}.` }
        case 'codigo_do_motor_sem_preco':
            return { titulo: 'Códigos do motor sem preço', texto: `${a.codigos.length} código(s) do motor não estão na tabela de preço: ${a.codigos.join(', ')}.` }
        case 'tipologia_em_mais_de_uma_linha':
            return { titulo: 'Tipologia em mais de uma linha', texto: `A tipologia ${a.tipologia} aparece nas linhas ${a.linhas.join(', ')}; a linha dela ficou em branco.` }
        case 'tipologia_condicional_sem_variavel':
            return { titulo: 'Condição que não foi lida', texto: `A tipologia ${a.tipologia} tem ${a.n_condicionais} regra(s) com condição, e nenhuma variável foi encontrada nelas (ex.: "${a.exemplo}").` }
        case 'itens_sem_categoria_do_fornecedor':
            return { titulo: 'Itens sem a categoria do fornecedor', texto: a.mensagem }
        case 'tabela_sem_categoria_declarada':
            return { titulo: 'Tabela sem categoria declarada', texto: a.mensagem }
        // o bloco tributário (02/11/2026): o que veio no arquivo foi gravado; o aviso diz o recalculado ou o que faltou para recalcular
        case 'bloco_tributario_divergente':
            return { titulo: 'Crédito ou líquido diferente do recalculado', texto: `${ondeNaPlanilha(a)}: ${a.mensagem}.` }
        case 'bloco_tributario_nao_recalculavel':
            return { titulo: 'Crédito não recalculável', texto: `${ondeNaPlanilha(a)}: ${a.mensagem}.` }
        // o layout único (02/11/2026)
        case 'itens_sem_custo':
            return { titulo: 'Itens sem custo', texto: a.mensagem }
        case 'tabela_sem_valor_por_barra':
            return { titulo: 'Itens sem valor por barra', texto: a.mensagem }
        case 'colunas_sem_destino_no_layout_unico':
            return { titulo: 'Colunas que o banco ainda não guarda', texto: a.mensagem }
        case 'itens_sem_referencia':
            return { titulo: 'Vidros sem a referência', texto: a.mensagem }
        case 'linhas_sem_referencia':
            return { titulo: 'Linhas sem referência', texto: a.mensagem }
        // as opcionais de 12% do layout único (12/11/2026): ausente é falta nomeada, nunca zero
        case 'coluna_de_12_ausente':
            return { titulo: 'Sem o valor de 12%', texto: a.mensagem }
        case 'itens_sem_valor_de_12':
            return { titulo: 'Itens sem o valor de 12%', texto: a.mensagem }
        // as abas por cor (pedido 0058): o metro derivado da barra e as colunas opcionais que a aba não trouxe
        case 'valor_do_metro_derivado':
            return { titulo: 'Valor do metro calculado da barra', texto: a.mensagem }
        case 'colunas_opcionais_ausentes':
            return { titulo: 'Colunas que a aba não trouxe', texto: a.mensagem }
        // a coluna Cor do motor (08/11/2026): aviso, nunca recusa — o texto foi gravado como veio
        case 'cor_com_espaco_multiplo':
            return { titulo: 'Cor com espaço duplo', texto: a.mensagem }
        case 'cor_em_grafias_de_espacamento':
            return { titulo: 'A mesma cor com espaçamentos diferentes', texto: a.mensagem }
        case 'cor_em_grafias_de_caixa':
            return { titulo: 'A mesma cor com maiúsculas e minúsculas diferentes', texto: a.mensagem }
    }
}

// ── O RESUMO das linhas SEM REFERÊNCIA (dono do produto, pedido 0104, 02/12/2026) ───────────────────────────────────────────────
/**
 * "A tipologia define os materiais; o motor pede cada material pela REFERÊNCIA e a tabela do fornecedor devolve valor e descrição." O resumo da
 * importação diz QUANTAS linhas ficaram sem referência e QUAIS (o código do fornecedor de cada uma), em toda categoria: a linha sem referência é
 * a que a tabela grava sem `referencia_perfil` e sem `codigo_wvetro` (a do vidro). A lista vai até `LIMITE_DOS_CODIGOS_SEM_REFERENCIA`, na ordem
 * do arquivo, e o total é sempre o inteiro. Conta o que VAI SER GRAVADO: chamar depois de `referenciasDaCategoria`.
 */
export const LIMITE_DOS_CODIGOS_SEM_REFERENCIA = 50
export type ResumoSemReferencia = { total: number; codigos: string[] }
export function resumoSemReferencia(itens: ReadonlyArray<{ codigo: string; codigo_wvetro: string | null; referencia_perfil: string | null }>): ResumoSemReferencia {
    const sem = itens.filter((i) => i.referencia_perfil === null && i.codigo_wvetro === null).map((i) => i.codigo)
    return { total: sem.length, codigos: sem.slice(0, LIMITE_DOS_CODIGOS_SEM_REFERENCIA) }
}
/** O resumo numa frase: o total, os códigos (dizendo quando a lista foi cortada) e o que fazer. Zero também é dito. */
export function fraseDoResumoSemReferencia(r: ResumoSemReferencia): string {
    if (r.total === 0) return 'Nenhuma linha ficou sem referência.'
    const n = r.total.toLocaleString('pt-BR')
    const quais = r.total > r.codigos.length
        ? `códigos do fornecedor (os ${r.codigos.length} primeiros de ${n}): ${r.codigos.join(', ')}`
        : `${r.total === 1 ? 'código do fornecedor' : 'códigos do fornecedor'}: ${r.codigos.join(', ')}`
    return `${n} ${r.total === 1 ? 'linha ficou' : 'linhas ficaram'} sem referência — ${quais}. `
        + `A tipologia pede o material pela referência: preencha a coluna REFERÊNCIA ${r.total === 1 ? 'desta linha' : 'destas linhas'} no arquivo.`
}
