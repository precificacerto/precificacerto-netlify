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
export const CONFERIR_PROPOSTA = 'conferir_proposta'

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
    {
        name: CONFERIR_PROPOSTA,
        description: 'CONFERE o rascunho das esquadrias ANTES de registrar, com as mesmas regras do sistema: medida que falta, a mesma medida em duas '
            + 'linhas (junte numa só, com a quantidade somada), a soma dos ambientes diferente da quantidade, tipologia que não existe, que contradiz '
            + 'porta/janela ou em que a medida não cabe, e cor fora da lista da empresa. Devolve os problemas e o total de unidades. Só leitura: não grava.',
        input_schema: {
            type: 'object',
            properties: {
                itens: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            largura_mm: { type: 'integer' }, altura_mm: { type: 'integer' }, quantidade: { type: 'integer' },
                            tipologia: { type: 'string' }, abertura: ABERTURA, cor_perfil: { type: 'string' },
                            ambientes: { type: 'array', items: { type: 'object', properties: { ambiente: { type: 'string' }, quantidade: { type: 'integer' } }, additionalProperties: false } },
                        },
                        additionalProperties: false,
                    },
                },
            },
            required: ['itens'],
            additionalProperties: false,
        },
    },
] as const

export const NOMES_DE_CONSULTA: ReadonlySet<string> = new Set(FERRAMENTAS_DE_CONSULTA.map((f) => f.name))

/** O texto do sistema que só entra com o interruptor ligado: como e quando consultar. */
export const INSTRUCAO_DO_CICLO = [
    'CONSULTA ANTES DE PROPOR (as ferramentas consultar_tipologias, conferir_tipologia, consultar_cores e conferir_proposta leem o sistema da empresa e não gravam nada):',
    '- Antes de chamar registrar_levantamento, feche a TIPOLOGIA de cada esquadria: com o que o vendedor disse (a palavra porta ou janela, o formato, as folhas) e o natural no que ele não disse, procure no catálogo e confira a medida. Havendo uma que serve, ponha o código dela em tipologia — não deixe vazio nem pergunte o que o catálogo e o dito já fecham.',
    '- O que o vendedor já disse (vidro, cor, medida, quantidade) nunca se pergunta de novo: copie.',
    '- O MAIS ESPECÍFICO VALE MAIS (dono do produto, 21/12/2026), do mais forte para o mais fraco: (1) o que está anotado no ITEM — desenho, cor, vidro, formato, item circulado, seta, escrito à mão na linha dele; (2) a observação escrita à mão para a ficha toda (ex.: "alumínio branco linha 25" no rodapé); (3) o impresso da ficha (as colunas marcadas); (4) a legenda da mensagem; (5) a regra da ficha, o natural no que ninguém disse. Quando duas fontes discordam, siga essa ordem e diga a discordância em uma frase curta, sem travar.',
    '- A FICHA VALE MAIS QUE A LEGENDA (a regra acima, aplicada à cor): a cor geral escrita na ficha (no rodapé ou no cabeçalho, ex.: "alumínio branco linha 25") vale para todos os itens — a cor da legenda da mensagem NÃO a substitui. Só o item que a ficha marca com outra cor (circulado, anotado na linha) fica com a dele.',
    '- QUANTIDADE: "2 janelas de 0,80 x 0,80" é UMA esquadria com quantidade 2 — nunca duas esquadrias de 1.',
    '- A lista do prompt pode vir filtrada pela mensagem: quando a tipologia certa não está nela, procure no catálogo completo.',
    '- CONFIRA ANTES DE GRAVAR: com mais de uma esquadria, ou com foto/PDF, chame conferir_proposta com o rascunho e corrija o que ela apontar (junte as medidas repetidas, acerte a soma dos ambientes, tire a tipologia que não serve) antes de registrar.',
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
    if (nome === CONFERIR_PROPOSTA) return conferirProposta(e.itens, dados)
    return { texto: `A ferramenta ${nome} não existe.`, erro: true }
}

/**
 * A CONFERÊNCIA DO RASCUNHO (08/12/2026): o modelo confere antes de gravar, como quem roda o teste antes de entregar. As mesmas regras que o código
 * aplica depois (`aplicarProposta`, `ambientesDitos`, o agrupamento), ditas ao modelo enquanto ele ainda pode corrigir. Não substitui a
 * conferência do código: ela continua valendo ao gravar.
 */
function conferirProposta(bruto: unknown, dados: DadosDaConsulta): ResultadoDaConsulta {
    if (!Array.isArray(bruto) || bruto.length === 0) return { texto: 'Mande o rascunho em "itens": uma entrada por esquadria.', erro: true }
    const problemas: string[] = []
    const itens = bruto.map((x, i) => {
        const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
        return {
            n: i + 1, largura_mm: inteiroOuNulo(r.largura_mm), altura_mm: inteiroOuNulo(r.altura_mm), quantidade: inteiroOuNulo(r.quantidade),
            tipologia: typeof r.tipologia === 'string' && r.tipologia.trim() ? r.tipologia.trim() : null, abertura: aberturaOuNula(r.abertura),
            cor: typeof r.cor_perfil === 'string' && r.cor_perfil.trim() ? r.cor_perfil.trim() : null,
            ambientes: Array.isArray(r.ambientes) ? r.ambientes as Array<Record<string, unknown>> : null,
        }
    })
    let total = 0
    const vistas = new Map<string, number>()
    for (const it of itens) {
        const q = it.quantidade ?? 1
        total += q
        if (it.largura_mm === null || it.altura_mm === null) problemas.push(`item ${it.n}: falta ${it.largura_mm === null ? 'a largura' : 'a altura'} (não estime: se não está escrita, fica para pergunta)`)
        // a mesma medida e o mesmo tipo em duas linhas: é uma esquadria só (a tipologia diferente, quando dita, distingue)
        if (it.largura_mm !== null && it.altura_mm !== null) {
            const chave = `${it.largura_mm}x${it.altura_mm}|${it.abertura ?? '-'}|${it.tipologia ?? '-'}`
            const antes = vistas.get(chave)
            if (antes !== undefined) problemas.push(`item ${it.n}: a mesma medida ${it.largura_mm} x ${it.altura_mm} do item ${antes} — junte numa linha só, com a quantidade somada e os ambientes de cada uma`)
            else vistas.set(chave, it.n)
        }
        if (it.ambientes) {
            const soma = it.ambientes.reduce((s, a) => s + (inteiroOuNulo(a?.quantidade) ?? 0), 0)
            if (soma !== q) problemas.push(`item ${it.n}: a soma dos ambientes é ${soma} e a quantidade é ${q} — as duas têm de bater`)
        }
        if (it.tipologia !== null) {
            // o código cru é a identidade (codigo-do-motor-nao-se-normaliza)
            const doCodigo = dados.candidatos.filter((c) => c.tipologia === it.tipologia)
            const medidas = { largura_mm: it.largura_mm, altura_mm: it.altura_mm }
            if (doCodigo.length === 0) problemas.push(`item ${it.n}: a tipologia ${it.tipologia} não existe no catálogo da empresa`)
            else if (!doCodigo.some((c) => aberturaCompativel(c.descricao, it.abertura))) problemas.push(`item ${it.n}: ${it.tipologia} é ${aberturaDaDescricao(doCodigo[0].descricao)} e foi dito ${it.abertura}`)
            else if (!doCodigo.some((c) => cabeNosLimites(c, medidas))) problemas.push(`item ${it.n}: a medida não cabe nos limites da ${it.tipologia} (${doCodigo.map((c) => `L ${faixa(c.larg_min_mm, c.larg_max_mm)}, A ${faixa(c.alt_min_mm, c.alt_max_mm)}`).join('; ')})`)
        }
        if (it.cor !== null && dados.cores.length > 0 && !dados.cores.some((c) => semAcento(c) === semAcento(it.cor as string))) {
            problemas.push(`item ${it.n}: a cor ${it.cor} não está na lista da empresa (${dados.cores.join(', ')}) — só registre se o vendedor a disse; o sistema vai perguntar`)
        }
    }
    const resumo = `${itens.length} ${itens.length === 1 ? 'esquadria' : 'esquadrias'}, ${total} ${total === 1 ? 'unidade' : 'unidades'} no total.`
    return { texto: problemas.length ? [`${problemas.length} ${problemas.length === 1 ? 'problema' : 'problemas'}:`, ...problemas.map((p) => `- ${p}`), resumo].join('\n') : `Nenhum problema. ${resumo}`, erro: false }
}

/** O aviso que vai junto do resultado da última rodada permitida. */
export const AVISO_DA_ULTIMA_RODADA = 'Limite de consultas desta mensagem atingido: chame agora registrar_levantamento com o que já sabe.'
