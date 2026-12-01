/**
 * A POLÍTICA DA EMPRESA nas escolhas do motor (dono do produto, 20/11/2026): a terceira categoria de variável.
 *
 * > "Essa seção de arremate, acabamento, de instalação, é muito peculiar e individual de cada empresa. Por isso cada empresa atrela na sua base de
 * > conhecimento o formato que ela considera a política de trabalho."
 *
 * As três categorias:
 *   (a) VARIAÇÃO DE PRODUTO — travessa, bandeira, lado de giro: só entra com pedido explícito do vendedor;
 *   (b) POLÍTICA DA EMPRESA — arremates, contramarco, folga de instalação, solda, vedação: entra SEMPRE, sem perguntar, com o valor que a EMPRESA
 *       definiu (este módulo);
 *   (c) PADRÃO DO MOTOR — não vale sozinho para nada que acrescente peça (`fronteira-das-escolhas.ts`).
 *
 * ONDE MORA: `orcamentista_esquadrias_base` (a empresa, por tenant) sobre `orcamentista_esquadrias_padrao` (o NICHO, o modelo do ramo), campo a campo,
 * pela regra da migração 20261022000004 — "NULL é herança, FALSE é decisão", COALESCE(empresa, nicho) — já escrita em `efetivoDasEsquadrias`. O campo
 * que nem a empresa nem o nicho definem NÃO é política: cai na categoria (c).
 *
 * A TRADUÇÃO do campo para a opção do motor é ESTRITA, pelo próprio rótulo da opção na aba Variáveis (o dado diz, o código não adivinha): o texto da
 * política tem de ser o COMEÇO do rótulo (sem acento, sem espaço, sem caixa) — "BZ1770" casa "BZ1770 - ARREMATE 70MM [50,00]"; "VAO+50MM (CORTE 90/90)"
 * casa "VÃO+50MM (CORTE 90/90) - PARA AJUSTE EM OBRA [50,00]". O booleano casa o rótulo "SIM" ou "NÃO". O que não casa NENHUMA opção, ou casa mais
 * de uma, é recusa nomeada (a tipologia, o campo, o valor e as opções que existem) — nunca "a mais parecida". `usa_arremate_* = false` é "a opção que
 * não acrescenta a peça": quem a acha é a fronteira, pelas peças (`SEM_A_PECA`), não uma palavra do rótulo.
 *
 * FORA DO MAPA, de propósito (20/11/2026, medido no motor 259035a9): o FECHAMENTO (MFI, MFE) e o INTERLOCK (INT). O fechamento não se diz com UM
 * texto para todas as tipologias — "CREMONA + MACANETA" não começa nenhuma opção, e "CREMONA COM MAÇANETA" começa DUAS (SEM CHAVE e COM CHAVE) em
 * 64 tipologias do MFI e 61 do MFE: a tradução estrita recusaria o orçamento. O interlock varia por tipologia e é do motor (natureza CÁLCULO, dono
 * do produto, 20/11/2026). Os dois voltam pela estrutura da natureza (empresa, família, linha, formato, variável), não por esta lista.
 *
 * O QUE NÃO É LIDO DAQUI, e é de propósito (dono do produto, 20/11/2026, decisão de 03/11/2026): `cores_perfil`, `cor_perfil_predominante` e `serra_mm`
 * têm homônimos nestas duas tabelas, mas a FONTE ATIVA é `orcamentista_mp_categoria.config` da categoria PERFIL (`cores`, `cor_predominante`,
 * `serra_mm`), de onde o cálculo lê hoje. Os campos daqui ficam MORTOS para esses três. DÍVIDA, a unificar com migração própria: uma fonte só.
 * `barra_mm` e `solda` também não são lidos daqui: o aproveitamento é do motor (`orcamentista_motor_otimizacao`).
 */
import { opcoesDaVariavel, type VariavelDaTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { efetivoDasEsquadrias } from '@/lib/atendimentos-ia/base-de-conhecimento'
import type { NaturezaResolvida } from '@/lib/atendimentos-ia/natureza-da-variavel'

/**
 * A política da empresa. Duas fontes, e a NATUREZA manda quando existe (`natureza-da-variavel.ts`, migração `20261121000001`):
 *   - `porVariavel` — a natureza de cada variável do motor para a família da esquadria (POLITICA com a opção em texto; ITEM; CALCULO). Presente,
 *     é ela que vale, para QUALQUER variável, não só as cinco do mapa;
 *   - os CAMPOS de `orcamentista_esquadrias_base`/`_padrao` pelo mapa de 20/11/2026 — o caminho de antes, que vale enquanto a migração da
 *     natureza não está aplicada (a tabela não existe).
 * Ausente = a política não define.
 */
export type PoliticaDaEmpresa = Readonly<Partial<Record<CampoDaPolitica, string | boolean>>> & {
    readonly porVariavel?: Readonly<Record<string, NaturezaResolvida>>
    /** A natureza POR TIPOLOGIA (20261201000080): para a tipologia que tem linha própria, a linha dela vence a da família (`porVariavel`). Só as tipologias que têm. */
    readonly porTipologia?: Readonly<Record<string, Readonly<Record<string, NaturezaResolvida>>>>
}

/**
 * O MAPA, fechado: a variável do motor e os campos da política que a decidem. `usa` é o booleano que liga ou desliga a peça; `valor` é o texto
 * que escolhe a opção. Variável fora do mapa não é política — é (a) ou (c).
 */
export const MAPA_DA_POLITICA = {
    ARI: { usa: 'usa_arremate_interno', valor: 'guarnicao_interna' },
    ARE: { usa: 'usa_arremate_externo', valor: 'guarnicao_externa' },
    MAE: { valor: 'medida_arremate_externo' },
    MTE: { valor: 'montagem_arremate_externo' },
    RL: { booleano: 'regiao_litoranea' },
} as const satisfies Record<string, { usa?: string; valor?: string; booleano?: string }>
export type VariavelDaPolitica = keyof typeof MAPA_DA_POLITICA
type Entrada = { usa?: string; valor?: string; booleano?: string }
const CAMPOS = [...new Set(Object.values(MAPA_DA_POLITICA as Record<string, Entrada>).flatMap((m) => [m.usa, m.valor, m.booleano]).filter((c): c is string => !!c))] as CampoDaPolitica[]
/** Os campos que o mapa lê, por extenso: uma união literal, para não colidir com a chave `porVariavel`. */
export type CampoDaPolitica = 'usa_arremate_interno' | 'guarnicao_interna' | 'usa_arremate_externo' | 'guarnicao_externa' | 'medida_arremate_externo'
    | 'montagem_arremate_externo' | 'regiao_litoranea'

/** A política efetiva, das duas linhas (a da empresa e a do nicho), só com os campos do mapa e só os definidos. */
export function politicaEfetiva(empresa: Record<string, unknown> | null, nicho: Record<string, unknown> | null): PoliticaDaEmpresa {
    const efetivo = efetivoDasEsquadrias(empresa, nicho)
    const p: Record<string, string | boolean> = {}
    for (const c of CAMPOS) {
        const v = efetivo[c]?.valor
        if (typeof v === 'boolean') p[c] = v
        else if (typeof v === 'string' && v.trim() !== '') p[c] = v.trim()
    }
    return p
}

const forma = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, '')

export type TraducaoDaPolitica =
    /** `ajuste`: a opção NÃO é a da política (ela não existe nesta variação do motor) — é a de ajuste em obra, ou a 1; diz qual e por quê */
    /** `equivalencia`: a opção é a da política com outro rótulo (a lista não separa a chave) — diz qual e por quê, para o rastro */
    /** `pelaTipologia`: a lista da tipologia não tem a opção da política, e entrou o PADRÃO da tipologia — diz qual e por quê, para o rastro */
    | { valor: number; campo: string; ajuste?: string; equivalencia?: string; pelaTipologia?: string }
    | { semAPeca: true; campo: string }
    | { recusa: string; campo: string }
    | null

/**
 * O RÓTULO SEM O CÓDIGO NA FRENTE (dono do produto, 27/11/2026, pedido 0040): o motor escreve parte das opções com o código da peça antes do nome
 * ("IL42 - INTERLOCK + CAPA", "IL36 - ÚNICO") e parte sem ele ("INTERLOCK + CAPA", na DP-69). A política diz o nome, não o código. A opção casa pelo
 * começo do rótulo inteiro OU do rótulo sem o prefixo "<código> - "; a ambiguidade (mais de uma opção casando) continua recusa nomeada.
 */
const PREFIXO_DE_CODIGO = /^\s*[A-Z0-9][A-Z0-9./]*\s+-\s+/i
export const rotuloSemCodigo = (rotulo: string): string => rotulo.replace(PREFIXO_DE_CODIGO, '')
/** A opção cujo rótulo, inteiro ou sem o código na frente, começa pelo texto (já na `forma`). */
const comecaPor = (rotulo: string, texto: string) => forma(rotulo).startsWith(texto) || forma(rotuloSemCodigo(rotulo)).startsWith(texto)
/** O rótulo, inteiro ou sem o código na frente, é exatamente o texto (já na `forma`). */
const eIgualA = (rotulo: string, texto: string) => forma(rotulo) === texto || forma(rotuloSemCodigo(rotulo)) === texto

/** As opções da variável, por extenso, para a recusa. */
const listaDasOpcoes = (opcoes: ReadonlyArray<{ valor: number; rotulo: string }>) => opcoes.map((o) => `${o.valor} = ${o.rotulo}`).join('; ')

/**
 * A opção que a política escolhe para a variável desta tipologia. Null quando a variável não é da política, ou a política não a define (cai na (c)).
 */
export function traduzirPolitica(tipologia: string, v: Pick<VariavelDaTipologia, 'variavel' | 'opcoes' | 'padrao'>, politica: PoliticaDaEmpresa, corDoPerfil: string | null = null): TraducaoDaPolitica {
    if (politica.porVariavel !== undefined) return traduzirPelaNatureza(tipologia, v, politica.porTipologia?.[tipologia]?.[v.variavel] ?? politica.porVariavel[v.variavel], corDoPerfil)
    const mapa = (MAPA_DA_POLITICA as Record<string, Entrada>)[v.variavel]
    if (!mapa) return null
    const opcoes = opcoesDaVariavel(v.opcoes) ?? []
    const casam = (texto: string) => opcoes.filter((o) => comecaPor(o.rotulo, forma(texto)))
    const recusa = (campo: string, valor: string, achadas: number) => ({
        campo,
        recusa: `a política da empresa diz ${campo} = "${valor}", e na tipologia ${tipologia} ${achadas === 0 ? 'nenhuma opção' : 'mais de uma opção'} de ${v.variavel} começa assim (${listaDasOpcoes(opcoes)}): corrija a política ou o motor`,
    })
    if (mapa.booleano) {
        const b = politica[mapa.booleano as CampoDaPolitica]
        if (typeof b !== 'boolean') return null
        const rotulo = b ? 'SIM' : 'NAO'
        const achadas = opcoes.filter((o) => forma(o.rotulo) === rotulo)
        return achadas.length === 1 ? { valor: achadas[0].valor, campo: mapa.booleano } : recusa(mapa.booleano, b ? 'SIM' : 'NÃO', achadas.length)
    }
    if (mapa.usa) {
        const usa = politica[mapa.usa as CampoDaPolitica]
        if (usa === false) return { semAPeca: true, campo: mapa.usa }
        if (usa !== true) return null
    }
    const campo = mapa.valor as string
    const texto = politica[campo as CampoDaPolitica]
    if (typeof texto !== 'string') {
        // "usa" sem dizer qual: a política não diz a opção, e a fronteira não escolhe por ela
        return mapa.usa ? { campo: mapa.usa, recusa: `a política da empresa diz ${mapa.usa} = sim, mas não diz qual (${campo} vazio) para ${v.variavel} da tipologia ${tipologia} (${listaDasOpcoes(opcoes)})` } : null
    }
    const achadas = casam(texto)
    return achadas.length === 1 ? { valor: achadas[0].valor, campo } : recusa(campo, texto, achadas.length)
}

/**
 * O ARREMATE NA MEDIDA DO VÃO é POLÍTICA POR EMPRESA (dono do produto, 27/11/2026, pedido 0042): a linha `ARREMATE_NA_MEDIDA_DO_VAO` = SIM da natureza
 * (`orcamentista_natureza_da_variavel`, sem migração) liga: o BZ1770 e o BZ0010 saem com a medida do vão, como o WVetro 1207. Sem a linha, ou com outra
 * opção, o motor mantém o acréscimo da opção do arremate — as outras contas não mudam.
 */
export const VARIAVEL_DO_ARREMATE_NA_MEDIDA_DO_VAO = 'ARREMATE_NA_MEDIDA_DO_VAO'
export function arremateNaMedidaDoVaoDaPolitica(politica: PoliticaDaEmpresa): boolean {
    const n = politica.porVariavel?.[VARIAVEL_DO_ARREMATE_NA_MEDIDA_DO_VAO]
    return n !== undefined && n.natureza === 'POLITICA' && n.opcao !== null && forma(n.opcao) === 'SIM'
}

/** A natureza da variável na política, quando a política vem da estrutura da natureza; senão null (o caminho de antes não tem natureza). */
export function naturezaNaPolitica(politica: PoliticaDaEmpresa, variavel: string, tipologia: string | null = null): NaturezaResolvida | null {
    return (tipologia === null ? undefined : politica.porTipologia?.[tipologia]?.[variavel]) ?? politica.porVariavel?.[variavel] ?? null
}

/**
 * A opção que a NATUREZA POLITICA escolhe: o texto guardado tem de ser o COMEÇO do rótulo de exatamente UMA opção (sem acento, sem espaço, sem
 * caixa); SIM e NÃO casam o rótulo inteiro. Nenhuma ou mais de uma é recusa nomeada, como no caminho de antes. ITEM, CALCULO ou sem linha: null —
 * não é política (a fronteira trata).
 */
/**
 * O ARREMATE EXTERNO SEM O "VÃO+50" (dono do produto, 21/11/2026): "onde não houver VÃO+50, usa a opção de ajuste em obra que aquela variação
 * oferece". Medido no motor da Wolff: a DP-113 só tem VÃO+40; a DP-49 tem variações com +50 e outras só com +100; a DP-90, a DP-91 e a DP-116, umas
 * com +50 e outras com +90. A regra, só para as variáveis daqui:
 *   1. o texto da política casa a opção (como em toda variável);
 *   2. não casando NENHUMA, a opção de AJUSTE EM OBRA daquela variação — o rótulo do motor diz "AJUSTE EM OBRA" e "CORTE 90/90" —, a de MENOR
 *      acréscimo (os milímetros do "+NNMM") quando houver mais de uma;
 *   3. sem nenhuma de ajuste, o PADRÃO DA TIPOLOGIA (22/11/2026; era a opção 1 fixa); sem padrão válido, recusa nomeada.
 * Nunca se inventa opção: só as que o motor da variação oferece. A troca nunca é calada: a tradução devolve `ajuste` (qual e por quê), a fronteira
 * marca a origem e o cálculo a registra no rastro. Mais de uma opção casando continua recusa nomeada (a ambiguidade não é a falta).
 */
export const VARIAVEIS_COM_AJUSTE_EM_OBRA: ReadonlySet<string> = new Set(['MAE'])
const ACRESCIMO = /\+\s*(\d+(?:[.,]\d+)?)\s*MM/i
export function opcaoDeAjusteEmObra(opcoes: ReadonlyArray<{ valor: number; rotulo: string }>): { valor: number; rotulo: string } | null {
    const deAjuste = opcoes.flatMap((o) => {
        const r = forma(o.rotulo)
        const m = ACRESCIMO.exec(o.rotulo)
        return r.includes('AJUSTEEMOBRA') && r.includes('CORTE90/90') && m ? [{ o, mm: Number(m[1].replace(',', '.')) }] : []
    })
    if (deAjuste.length === 0) return null
    return deAjuste.reduce((a, b) => (b.mm < a.mm || (b.mm === a.mm && b.o.valor < a.o.valor) ? b : a)).o
}

/** O padrão da tipologia (a opção que a lista dela marca), ou null quando não há padrão válido na lista. */
function padraoDaTipologia(v: Pick<VariavelDaTipologia, 'opcoes' | 'padrao'>): { valor: number; rotulo: string } | null {
    const p = (v.padrao ?? '').trim()
    return (/^\d+$/.test(p) ? (opcoesDaVariavel(v.opcoes) ?? []).find((o) => o.valor === Number(p)) : undefined) ?? null
}

/**
 * O VALOR `COR DO PERFIL` (dono do produto, 01/12/2026, pedido 0096): a opção de cor que é a cor do perfil da esquadria. A opção do motor escreve
 * "PINTURA BRANCO BRILHANTE", "PINTURA PRETO FOSCO"; a cor do item diz "BRANCO", "PRETO FOSCO". Casa a cor com o rótulo sem o "PINTURA " na frente
 * (a cor é o começo do rótulo, ou o rótulo é o começo da cor); exatamente UMA opção. Sem cor dita, ou sem opção que a tenha, ou com mais de uma,
 * vale o padrão do motor e a falta vai para o rastro (`pelaTipologia`); sem padrão válido, recusa nomeada. Nunca "a mais parecida".
 */
export const OPCAO_COR_DO_PERFIL = 'COR DO PERFIL'
const semPintura = (rotulo: string) => forma(rotulo).replace(/^PINTURA/, '')
function traduzirCorDoPerfil(tipologia: string, v: Pick<VariavelDaTipologia, 'variavel' | 'opcoes' | 'padrao'>, cor: string | null): TraducaoDaPolitica {
    const opcoes = opcoesDaVariavel(v.opcoes) ?? []
    const c = cor === null ? '' : forma(cor).replace(/^PINTURA/, '')
    const achadas = c === '' ? [] : opcoes.filter((o) => { const r = semPintura(o.rotulo); return r !== '' && (r.startsWith(c) || c.startsWith(r)) })
    if (achadas.length === 1) return { valor: achadas[0].valor, campo: v.variavel }
    const motivo = c === '' ? 'o item não diz a cor do perfil' : achadas.length === 0 ? `nenhuma opção de ${v.variavel} é a cor "${cor}"` : `mais de uma opção de ${v.variavel} é a cor "${cor}"`
    const padrao = padraoDaTipologia(v)
    if (padrao !== null) {
        return { valor: padrao.valor, campo: v.variavel, pelaTipologia:
            `a política diz ${v.variavel} = "${OPCAO_COR_DO_PERFIL}", mas ${motivo} na tipologia ${tipologia}; entrou o padrão da tipologia, ${padrao.valor} = ${padrao.rotulo} (falta a cor do perfil)` }
    }
    return { campo: v.variavel, recusa: `a política da empresa diz ${v.variavel} = "${OPCAO_COR_DO_PERFIL}", mas ${motivo} na tipologia ${tipologia} e ela não tem padrão válido (${listaDasOpcoes(opcoes)}): informe a cor ou corrija o motor` }
}

function traduzirPelaNatureza(tipologia: string, v: Pick<VariavelDaTipologia, 'variavel' | 'opcoes' | 'padrao'>, n: NaturezaResolvida | undefined, corDoPerfil: string | null = null): TraducaoDaPolitica {
    if (!n || n.natureza !== 'POLITICA') return null
    const opcoes = opcoesDaVariavel(v.opcoes) ?? []
    // POLITICA SEM PADRÃO (dono do produto, 01/12/2026, pedido 0096): "vale o padrão da tipologia no motor, o agente não pergunta"
    if (n.opcao === null) {
        const padrao = padraoDaTipologia(v)
        if (padrao !== null) {
            return { valor: padrao.valor, campo: v.variavel, pelaTipologia:
                `a política diz ${v.variavel} = o padrão da tipologia; entrou ${padrao.valor} = ${padrao.rotulo} na tipologia ${tipologia}` }
        }
        return { campo: v.variavel, recusa: `a política da empresa diz ${v.variavel} = o padrão da tipologia, e a tipologia ${tipologia} não tem padrão válido na lista (${listaDasOpcoes(opcoes)}): corrija o motor` }
    }
    if (forma(n.opcao) === forma(OPCAO_COR_DO_PERFIL)) return traduzirCorDoPerfil(tipologia, v, corDoPerfil)
    const texto = forma(n.opcao)
    const booleano = texto === 'SIM' || texto === 'NAO'
    // O RÓTULO EXATO VALE ANTES DO "COMEÇA COM" (dono do produto, 01/12/2026, pedido 0096): "FECHO OCULTO + MAÇANETA" é o rótulo inteiro de uma opção e o
    // começo de "FECHO OCULTO + MAÇANETA ROLDANA DUPLA…": igualdade com UMA opção decide; só sem igualdade vale o começo (e a ambiguidade continua recusa)
    const exatas = booleano ? [] : opcoes.filter((o) => eIgualA(o.rotulo, texto))
    const achadas = booleano ? opcoes.filter((o) => forma(o.rotulo) === texto) : exatas.length === 1 ? exatas : opcoes.filter((o) => comecaPor(o.rotulo, texto))
    // A CHAVE QUE A LISTA NÃO SEPARA (dono do produto, 22/11/2026, medido no motor ativo): "CREMONA COM MAÇANETA" (EUROPA 42) e "CREMONA COM
    // MAÇANETA SEM CHAVE" (as que separam) acionam os MESMOS insumos; "COM CHAVE" é outra peça. Nenhuma lista oferece COM CHAVE sem oferecer SEM
    // CHAVE. Então, sem casar pelo texto, e SÓ quando nenhuma opção da tipologia fala em chave, "X SEM CHAVE" casa a opção "X". Nunca por prefixo
    // genérico ("CREMONA COM MAÇANETA" é o começo de "… COM CHAVE"): a equivalência vale pela ausência de ambiguidade na lista, e vai ao rastro.
    if (achadas.length === 0 && texto.endsWith('SEMCHAVE') && !opcoes.some((o) => forma(o.rotulo).includes('CHAVE'))) {
        const semAChave = texto.slice(0, -'SEMCHAVE'.length)
        const iguais = opcoes.filter((o) => eIgualA(o.rotulo, semAChave))
        if (iguais.length === 1) {
            return { valor: iguais[0].valor, campo: v.variavel, equivalencia:
                `a política diz ${v.variavel} = "${n.opcao}", e a lista da tipologia ${tipologia} não fala em chave; entrou a opção ${iguais[0].valor} = ${iguais[0].rotulo} (a mesma peça, por equivalência)` }
        }
    }
    if (achadas.length === 1) return { valor: achadas[0].valor, campo: v.variavel }
    if (achadas.length === 0 && VARIAVEIS_COM_AJUSTE_EM_OBRA.has(v.variavel)) {
        const ajuste = opcaoDeAjusteEmObra(opcoes)
        const motivo = (o: { valor: number; rotulo: string }, porque: string) =>
            `a política diz ${v.variavel} = "${n.opcao}", que a tipologia ${tipologia} não oferece; entrou a opção ${o.valor} = ${o.rotulo} (${porque})`
        if (ajuste !== null) return { valor: ajuste.valor, campo: v.variavel, ajuste: motivo(ajuste, 'ajuste em obra de menor acréscimo') }
        // sem NENHUMA opção de ajuste: o PADRÃO DA TIPOLOGIA (dono do produto, 22/11/2026: "o padrão da tipologia só quando não houver NENHUMA
        // opção de ajuste"), no lugar da opção 1 fixa de 21/11. Sem padrão válido na lista, recusa nomeada
        const p = (v.padrao ?? '').trim()
        const padrao = /^\d+$/.test(p) ? opcoes.find((o) => o.valor === Number(p)) : undefined
        if (padrao) return { valor: padrao.valor, campo: v.variavel, ajuste: motivo(padrao, 'sem opção de ajuste em obra: o padrão da tipologia') }
        return { campo: v.variavel, recusa: `a política da empresa diz ${v.variavel} = "${n.opcao}", e na tipologia ${tipologia} nenhuma opção de ${v.variavel} começa assim, nem há uma de ajuste em obra, nem um padrão na lista (${listaDasOpcoes(opcoes)}): corrija a política ou o motor` }
    }
    // A TIPOLOGIA MANDA (dono do produto, 22/11/2026, regra geral: qualquer variável, empresa ou fornecedor): "O critério que nós temos que tomar
    // como regra é a TIPOLOGIA. A tipologia vai informar como que deve ser feito. O motor, ele só define as proporções." A política escolhe ENTRE o
    // que a tipologia oferece e nunca impõe opção que ela não tem. Quando a lista NÃO tem a opção da política — nenhuma começa pelo texto e nenhuma é
    // o começo dele —, não é falta: é a tipologia dizendo que ali não cabe (a folha de veneziana não leva maçaneta), e vale o PADRÃO dela, no rastro.
    // Quando a lista TEM uma opção que é o começo do texto (a "CREMONA COM MAÇANETA" de uma lista que separa a chave), o texto diverge de uma opção
    // que existe: aí é falta, e se pergunta. Mais de uma casando é ambiguidade: também se pergunta.
    if (achadas.length === 0 && !opcoes.some((o) => [forma(o.rotulo), forma(rotuloSemCodigo(o.rotulo))].some((r) => r !== '' && texto.startsWith(r)))) {
        const p = (v.padrao ?? '').trim()
        const padrao = /^\d+$/.test(p) ? opcoes.find((o) => o.valor === Number(p)) : undefined
        if (padrao) {
            return { valor: padrao.valor, campo: v.variavel, pelaTipologia:
                `a política diz ${v.variavel} = "${n.opcao}", que a tipologia ${tipologia} não oferece; entrou o padrão da tipologia, ${padrao.valor} = ${padrao.rotulo}` }
        }
    }
    return {
        campo: v.variavel,
        recusa: `a política da empresa diz ${v.variavel} = "${n.opcao}", e na tipologia ${tipologia} ${achadas.length === 0 ? 'nenhuma opção' : 'mais de uma opção'} de ${v.variavel} começa assim (${listaDasOpcoes(opcoes)}): corrija a política ou o motor`,
    }
}
