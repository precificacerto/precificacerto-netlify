/**
 * O CICLO DE CONSULTA DO AGENTE NOVO — etapa 2 do plano do agente orçamentista (08/12/2026).
 *
 * Antes de propor o levantamento (`registrar_levantamento`), o modelo pode CONSULTAR o sistema: o catálogo de tipologias da empresa (inteiro, não
 * só a lista filtrada que vai no prompt), a conferência de uma tipologia contra a medida e a palavra porta/janela, e as cores da empresa. Assim ele
 * fecha a tipologia com compreensão e contexto, em vez de adivinhar ou perguntar.
 *
 * Os princípios, invioláveis:
 * - As ferramentas são SÓ DE LEITURA e leem SÓ o que o servidor já carregou para a empresa desta conversa (`DadosDaConsulta`). Nada que o modelo
 *   devolve escolhe empresa: o tenant não é parâmetro de ferramenta nenhuma.
 * - Nenhuma devolve dinheiro: o catálogo de tipologias e a lista de cores não têm preço.
 * - A consulta não grava nada. Quem grava continua sendo `registrar_levantamento`, validado pelo código como sempre.
 * - Só vale com o interruptor do agente novo ligado (`agente-novo.ts`).
 */
import type { CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'
import { aberturaCompativel, aberturaDaDescricao, cabeNosLimites, type Abertura } from '@/lib/atendimentos-ia/tipologias-candidatas'

/** O que a consulta enxerga: o que o servidor leu para a empresa desta conversa. */
export type DadosDaConsulta = { candidatos: readonly CandidatoDeTipologia[]; cores: readonly string[] }

export const CONSULTAR_TIPOLOGIAS = 'consultar_tipologias'
export const CONFERIR_TIPOLOGIA = 'conferir_tipologia'
export const CONSULTAR_CORES = 'consultar_cores'

/** Quantas rodadas de consulta cabem numa mensagem; a última avisa o modelo para registrar. */
export const RODADAS_DE_CONSULTA = 4
/** Quantas tipologias uma consulta devolve, no máximo (o resto é contado, não escondido). */
export const MAXIMO_POR_CONSULTA = 25

const ABERTURA = { type: 'string', enum: ['porta', 'janela'], description: 'A palavra que o vendedor usou para a esquadria. Porta nunca vira JANELA e janela nunca vira PORTA; maxim-ar e fixo servem às duas.' }
const MEDIDA = (qual: string) => ({ type: 'integer', description: `A ${qual} dita, em mm. Fora dos limites da tipologia, ela não serve.` })

export const FERRAMENTAS_DE_CONSULTA = [
    {
        name: CONSULTAR_TIPOLOGIAS,
        description: 'Procura no catálogo COMPLETO de tipologias da empresa (a lista do prompt pode vir filtrada). Devolve código, descrição, tipo, linha, '
            + 'limites e se a medida dada cabe. Use para fechar a tipologia de uma esquadria pelo que o vendedor disse. Só leitura.',
        input_schema: {
            type: 'object',
            properties: {
                busca: { type: 'string', description: 'Palavras da descrição (ex.: "correr 2 folhas", "maxim-ar", "porta giro"). Todas precisam aparecer. Vazio lista tudo.' },
                abertura: ABERTURA,
                largura_mm: MEDIDA('largura'),
                altura_mm: MEDIDA('altura'),
            },
            additionalProperties: false,
        },
    },
    {
        name: CONFERIR_TIPOLOGIA,
        description: 'Confere um código de tipologia contra a medida e a palavra porta/janela, do mesmo jeito que o sistema vai conferir ao gravar. Só leitura.',
        input_schema: {
            type: 'object',
            properties: { codigo: { type: 'string', description: 'O código da tipologia (ex.: DP-02).' }, abertura: ABERTURA, largura_mm: MEDIDA('largura'), altura_mm: MEDIDA('altura') },
            required: ['codigo'],
            additionalProperties: false,
        },
    },
    {
        name: CONSULTAR_CORES,
        description: 'As cores de perfil da empresa, escritas como o sistema as conhece. Só leitura.',
        input_schema: { type: 'object', properties: {}, additionalProperties: false },
    },
] as const

export const NOMES_DE_CONSULTA: ReadonlySet<string> = new Set(FERRAMENTAS_DE_CONSULTA.map((f) => f.name))

/** O texto do sistema que só entra com o interruptor ligado: como e quando consultar. */
export const INSTRUCAO_DO_CICLO = [
    'CONSULTA ANTES DE PROPOR (as ferramentas consultar_tipologias, conferir_tipologia e consultar_cores leem o sistema da empresa e não gravam nada):',
    '- Antes de chamar registrar_levantamento, feche a TIPOLOGIA de cada esquadria: com o que o vendedor disse (a palavra porta ou janela, o formato, as folhas) e o natural no que ele não disse, procure no catálogo e confira a medida. Havendo uma que serve, ponha o código dela em tipologia — não deixe vazio nem pergunte o que o catálogo e o dito já fecham.',
    '- O que o vendedor já disse (vidro, cor, medida, quantidade) nunca se pergunta de novo: copie.',
    '- QUANTIDADE: "2 janelas de 0,80 x 0,80" é UMA esquadria com quantidade 2 — nunca duas esquadrias de 1.',
    '- A lista do prompt pode vir filtrada pela mensagem: quando a tipologia certa não está nela, procure no catálogo completo.',
    '- Consulte só o necessário e termine SEMPRE chamando registrar_levantamento.',
].join('\n')

/** O resultado de uma consulta: o texto que volta ao modelo e se foi erro de uso. */
export type ResultadoDaConsulta = { texto: string; erro: boolean }

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const inteiroOuNulo = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null)
const aberturaOuNula = (v: unknown): Abertura | null => (v === 'porta' || v === 'janela' ? v : null)
const faixa = (min: number | null, max: number | null) => (min === null && max === null ? 'sem limite no arquivo' : `${min ?? '—'} a ${max ?? '—'}`)

function linha(c: CandidatoDeTipologia, medidas: { largura_mm: number | null; altura_mm: number | null }): string {
    const comMedida = medidas.largura_mm !== null || medidas.altura_mm !== null
    return [c.tipologia, c.descricao ?? '(sem descrição)', c.tipo ?? '—', c.linha ?? '—', `L ${faixa(c.larg_min_mm, c.larg_max_mm)}`, `A ${faixa(c.alt_min_mm, c.alt_max_mm)}`,
        ...(comMedida ? [cabeNosLimites(c, medidas) ? 'a medida cabe' : 'a medida NÃO cabe'] : [])].join(' | ')
}

/** Executa UMA consulta. Entrada inválida é erro de uso, dito ao modelo; nunca exceção. */
export function executarConsulta(nome: string, entrada: unknown, dados: DadosDaConsulta): ResultadoDaConsulta {
    const e = (entrada && typeof entrada === 'object' ? entrada : {}) as Record<string, unknown>
    const medidas = { largura_mm: inteiroOuNulo(e.largura_mm), altura_mm: inteiroOuNulo(e.altura_mm) }
    const abertura = aberturaOuNula(e.abertura)
    if (nome === CONSULTAR_CORES) {
        return { texto: dados.cores.length ? `Cores da empresa: ${dados.cores.join(', ')}` : 'A empresa não tem cores cadastradas.', erro: false }
    }
    if (nome === CONFERIR_TIPOLOGIA) {
        const codigo = typeof e.codigo === 'string' ? e.codigo.trim() : ''
        if (codigo === '') return { texto: 'Informe o código da tipologia em "codigo".', erro: true }
        // o código cru é a identidade (codigo-do-motor-nao-se-normaliza): a busca é exata
        const achadas = dados.candidatos.filter((c) => c.tipologia === codigo)
        if (achadas.length === 0) return { texto: `${codigo}: não existe no catálogo da empresa.`, erro: false }
        return {
            texto: achadas.map((c) => {
                const porta = aberturaCompativel(c.descricao, abertura) ? '' : ` | NÃO serve: a descrição é de ${aberturaDaDescricao(c.descricao)} e foi dito ${abertura}`
                return `${linha(c, medidas)}${porta}`
            }).join('\n'),
            erro: false,
        }
    }
    if (nome === CONSULTAR_TIPOLOGIAS) {
        const palavras = semAcento(typeof e.busca === 'string' ? e.busca : '').split(/[^a-z0-9-]+/).filter((p) => p.length > 1)
        const achadas = dados.candidatos.filter((c) => {
            const texto = semAcento([c.tipologia, c.descricao, c.tipo, c.linha].filter(Boolean).join(' '))
            return palavras.every((p) => texto.includes(p)) && aberturaCompativel(c.descricao, abertura)
        })
        if (achadas.length === 0) return { texto: 'Nenhuma tipologia do catálogo da empresa tem todas essas palavras com essa abertura.', erro: false }
        // as que cabem primeiro, na ordem do catálogo; as que não cabem continuam listadas, marcadas
        const ordenadas = [...achadas.filter((c) => cabeNosLimites(c, medidas)), ...achadas.filter((c) => !cabeNosLimites(c, medidas))]
        const mostradas = ordenadas.slice(0, MAXIMO_POR_CONSULTA)
        const resto = ordenadas.length - mostradas.length
        return {
            texto: ['código | descrição | tipo | linha | largura | altura' + (medidas.largura_mm !== null || medidas.altura_mm !== null ? ' | medida' : ''),
                ...mostradas.map((c) => linha(c, medidas)),
                ...(resto > 0 ? [`… e mais ${resto}: refine a busca.`] : [])].join('\n'),
            erro: false,
        }
    }
    return { texto: `A ferramenta ${nome} não existe.`, erro: true }
}

/** O aviso que vai junto do resultado da última rodada permitida. */
export const AVISO_DA_ULTIMA_RODADA = 'Limite de consultas desta mensagem atingido: chame agora registrar_levantamento com o que já sabe.'
