/**
 * Atendimentos I.A. — a LEITURA DO CROQUI (planta baixa) e o PADRÃO POR AMBIENTE da empresa (dono do produto, 08/12/2026). Puro.
 *
 * O pedido, como foi dito: "Você vai receber uma planta baixa e tem que sair dali o levantamento." E: "por via de regra existe através dos
 * desenhos como fazer e medidas como ter uma pretensão [...] caso ele tenha identificação por ambiente, que são padrão, tipo o quarto vai ser
 * persiana [...] E caso ele tenha uma dúvida, ele pode me perguntar." E: "Não necessariamente os ambientes sempre vão ser assim."
 *
 * ══ AS DUAS PARTES ══
 *   1. A LEITURA DO CROQUI é saber de toda empresa (como se lê uma planta baixa): mora no CATÁLOGO DE AGENTES do super admin (o agente CROQUI;
 *      dono do produto: "Ali a gente pode trazer o contexto da leitura de croquis, porque serve para todas as empresas"), e vai com a FOTO ou o
 *      PDF, no fim da instrução que acompanha o anexo (`instrucaoComCroqui`) — a mensagem sem anexo não paga por ela.
 *   2. O PADRÃO POR AMBIENTE é de cada empresa: `orcamentista_padrao_ambiente` (ambiente → tipologia usual e vidro padrão), editado na base de
 *      conhecimento. Entra no `sistema()` só com linha preenchida; é PONTO DE PARTIDA, nunca regra: o que o vendedor ou o croqui disserem vence,
 *      e o ambiente fora da lista, ou o padrão que não cabe na medida, vira pergunta.
 *
 * O código continua conferindo tudo como antes: a tipologia pela lista, a abertura e os limites; as medidas e o vidro lidos só da imagem
 * passam pela confirmação curta; e o levantamento inteiro pelo apanhado. Nada aqui grava.
 */

/**
 * A instrução do anexo com a LEITURA DO CROQUI no fim, quando o catálogo a tem (o agente CROQUI, migração 20261208000100, editável pelo super admin
 * e o mesmo para toda empresa). Sem ela (nula), a instrução do anexo vai como sempre. Só existe com foto ou PDF: a mensagem sem anexo não paga por ela.
 */
export const instrucaoComCroqui = (instrucao: string, leituraDoCroqui: string | null): string =>
    leituraDoCroqui === null ? instrucao : `${instrucao}\n${leituraDoCroqui}`

/** Uma linha do padrão por ambiente da empresa: o que foi preenchido (nulo = não preenchido). */
export type PadraoDoAmbiente = { ambiente: string; tipologiaUsual: string | null; vidroPadrao: string | null }

export const CABECALHO_DOS_PADROES_DE_AMBIENTE =
    'PADRÃO POR AMBIENTE DA EMPRESA (base de conhecimento) — ponto de partida, NÃO regra. Use só para a esquadria cujo ambiente está abaixo e '
    + 'quando o vendedor (ou o croqui) NÃO disse a tipologia ou o vidro dela: a tipologia usual orienta a escolha na lista do motor (nunca fora '
    + 'dela, e nunca se a medida não cabe), e o vidro padrão vai em vidro_padrao. O que foi dito vence sempre. Ambiente fora desta lista, ou '
    + 'padrão que não serve para a abertura do desenho: pergunte.'

const textoOuNulo = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

/** As linhas lidas do banco que dizem alguma coisa: ambiente com nome e com tipologia usual ou vidro padrão. Ordem pelo nome do ambiente. */
export function padroesPreenchidos(linhas: ReadonlyArray<{ ambiente?: unknown; tipologia_usual?: unknown; vidro_padrao?: unknown }>): PadraoDoAmbiente[] {
    return linhas
        .map((l) => ({ ambiente: textoOuNulo(l.ambiente), tipologiaUsual: textoOuNulo(l.tipologia_usual), vidroPadrao: textoOuNulo(l.vidro_padrao) }))
        .filter((p): p is PadraoDoAmbiente => p.ambiente !== null && (p.tipologiaUsual !== null || p.vidroPadrao !== null))
        .sort((a, b) => a.ambiente.localeCompare(b.ambiente, 'pt-BR'))
}

/** A seção do `sistema()`: nenhuma linha quando a empresa não preencheu padrão nenhum. */
export function blocoDosPadroesDeAmbiente(padroes: readonly PadraoDoAmbiente[]): string[] {
    if (padroes.length === 0) return []
    return [
        CABECALHO_DOS_PADROES_DE_AMBIENTE,
        ...padroes.map((p) => `- ${p.ambiente}: ${[p.tipologiaUsual && `tipologia usual ${p.tipologiaUsual}`, p.vidroPadrao && `vidro padrão ${p.vidroPadrao}`].filter(Boolean).join('; ')}`),
    ]
}
