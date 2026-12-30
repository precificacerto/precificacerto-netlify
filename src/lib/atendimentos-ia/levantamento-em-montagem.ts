/**
 * O LEVANTAMENTO EM MONTAGEM: as esquadrias de um levantamento (`orcamentista_levantamento_item`), o
 * que a proposta da LLM muda nelas, e a próxima pendência — o campo que falta ou a escolha da
 * tipologia. Funções puras: não leem banco nem rede.
 *
 * A REGRA QUE NÃO SE NEGOCIA: a LLM PROPÕE, o código VALIDA. Cada campo passa por `valorValido`, a
 * mesma validação da pré-definição — a tipologia só da lista, a cor só da lista e exata, as medidas
 * inteiras na faixa. O que não valida é descartado e contado.
 *
 * QUAL ESQUADRIA RECEBE (nunca por semelhança):
 *   - a `ordem` dita pela LLM, quando existe;
 *   - senão, uma tipologia válida vai para a primeira esquadria SEM tipologia, ou abre a seguinte;
 *   - senão, a esquadria PADRÃO do chamador (a da pergunta em aberto, ou a única);
 *   - senão, nenhuma: `semEsquadria`, e quem chama pergunta qual é.
 *
 * HISTÓRICO: sobrescreve (decisão 3 do dono do produto, 25/10/2026). Trocar a TIPOLOGIA apaga as
 * escolhas da esquadria — as variáveis são da tipologia; trocar uma medida, não.
 *
 * VÁRIAS FAMÍLIAS (PR D, dono do produto, 02/11/2026): a tipologia vem do MOTOR de uma família da conta (a base de
 * conhecimento → a etapa 1 → o motor), não mais de uma tabela de fornecedor. A esquadria guarda de qual família é (`familia`, a
 * chave do catálogo) e o motor que a calcula (`motor_id`, o da etapa com CALCULAR_BARRAS da família), como a regra do projeto pede: "cada item diz
 * a sua". O código numa família só: a esquadria leva aquela. Em mais de uma: a esquadria fica sem família, e a pendência
 * seguinte, logo depois da tipologia, é DE QUAL FAMÍLIA — pelo rótulo do catálogo. Nunca escolhe, nunca "a primeira". A
 * resposta vem em `itens[].familia` (o rótulo ou a chave) e/ou `itens[].fornecedor` (o do motor da família), e vale só se
 * apontar, sem caixa e sem acento, UMA das famílias daquela tipologia. Trocar a tipologia ou a família apaga as escolhas: as
 * variáveis são da tipologia DAQUELE motor. (Até o PR D, a fonte era a tabela de fornecedor, em `tabela_id`.)
 *
 * O ARREMATE (dono do produto, 25/10/2026): o Padrão da tipologia é ASSUMIDO, e escolha nenhuma é
 * pendência por si. A proposta traz `escolhas` (o que o vendedor disse, em palavras, que a LLM traduz
 * para variável e número) e `opcoes_de` (as variáveis cujas opções ele pediu para ver). Pedir as opções
 * marca a variável com `null` no item, e SÓ ESSA marca vira pendência de escolha.
 *
 * Portão: `src/utils/__tests__/levantamento-em-montagem.test.ts`.
 */
import { PALHETAS_DE_PVC, VARIAVEL_DA_PALHETA, ehCorNaoBranca } from './fronteira-das-escolhas'
import { NADA_DITO, PERGUNTA_DO_CAMPO, perguntasDaTipologia, valorValido, type JaDito } from '@/lib/atendimentos-ia/pre-definicao'
import { formaCanonicaDoVidro } from '@/lib/atendimentos-ia/vidro'
import type { AmbienteDoItem } from '@/lib/atendimentos-ia/dados-do-levantamento'
import {
    escolhaPedida, escolhasDoPuxadorAPerguntar, lerEscolhasGravadas, nomeDaVariavelSemPadrao, perguntaDaEscolha, perguntaDoPuxador, validarEscolha, validarModulos, validarValorDaVariavel, variaveisAPerguntar,
    type EscolhaPendente, type VariaveisDaTipologia, type VariavelSemPadrao,
} from '@/lib/atendimentos-ia/escolhas-da-tipologia'
import { normalizarNome } from '@/lib/atendimentos-ia/nome-do-levantamento'
import { frasesDoItem, itensCitados } from '@/lib/atendimentos-ia/aplicador'
import { aberturaCompativel, aberturaDita, aberturaDoItem, cabeNosLimites, type Abertura, type CandidatoParaAProposta, type Medidas } from '@/lib/atendimentos-ia/tipologias-candidatas'

/** Os campos de uma esquadria, na ordem em que são perguntados. */
export const CAMPOS_DA_ESQUADRIA = ['tipologia', 'largura_mm', 'altura_mm', 'quantidade', 'cor_perfil', 'vidro'] as const
export type CampoDaEsquadria = (typeof CAMPOS_DA_ESQUADRIA)[number]

export type ItemDoLevantamento = {
    ordem: number
    tipologia: string | null
    largura_mm: number | null
    altura_mm: number | null
    quantidade: number | null
    cor_perfil: string | null
    vidro: string | null
    /** número = escolha do vendedor; `null` = ele pediu para ver as opções desta variável */
    escolhas: Record<string, number | null> | null
    /** De qual família da conta (a CHAVE do catálogo) é a tipologia. null = ainda não sabido (`familiaDaEsquadria` resolve). */
    familia: string | null
    /** O motor que calcula a esquadria: o da etapa 2 da família (`resolverFamilias` o põe junto com a família). */
    motor_id: string | null
    /**
     * Os AMBIENTES e a OBS do item (dono do produto, 06/11/2026; colunas da migração 20261106000002): o que vai às linhas AMBIENTES e OBS da
     * folha do levantamento. Opcionais no tipo DE PROPÓSITO: não entram no cálculo nem na identidade da esquadria, e o ausente (undefined)
     * é lido como nulo — "não informado" (`ausente-vs-falso.md`), que é o mesmo que a folha mostra em branco. Quem grava normaliza para nulo.
     */
    ambientes?: AmbienteDoItem[] | null
    obs?: string | null
    /**
     * A PAREDE ABAIXO DA JANELA, em mm (dono do produto, 30/12/2026: "A terceira medida representa o tamanho da parede que será embaixo da
     * janela"; `parede-abaixo.ts`): a terceira medida da linha da ficha ("1.60x0.90/1.20" → 1200). Só informação: fora da identidade, do cálculo e
     * de `camposDoItem` (gravada por um UPDATE próprio, `parede-abaixo-servidor.ts`). Ausente ou nula = não dita — nunca zero. Não é o peitoril de
     * alumínio (o extra da tipologia).
     */
    parede_abaixo_mm?: number | null
}

export const itemVazio = (ordem: number): ItemDoLevantamento => ({
    ordem, tipologia: null, largura_mm: null, altura_mm: null, quantidade: null, cor_perfil: null, vidro: null, escolhas: null, familia: null, motor_id: null,
    ambientes: null, obs: null,
})

/** A tipologia e a família da esquadria: é o par que decide as abas. */
export type TipologiaNaFamilia = { tipologia: string | null; familia: string | null }

/** As abas da tipologia NO MOTOR da família da esquadria, ou null quando ele não as tem — não há escolha a perguntar. */
export type DefinicaoDaTipologia = (esquadria: TipologiaNaFamilia) => VariaveisDaTipologia | null

/** Uma família da conta cujo motor tem o código: a chave, o rótulo, o fornecedor do motor e o motor do cálculo (o que a esquadria grava). */
/** `motorId` é o motor do CÁLCULO da família (a etapa com CALCULAR_BARRAS); null quando a família só levanta (04/11/2026). */
export type FamiliaDoCodigo = {
    familia: string; rotulo: string; fornecedor: string; motorId: string | null
    /**
     * 0134 (PO, 04/12/2026): o FORNECEDOR PADRÃO sai do catálogo, nunca do código. `formato` é o da família na empresa e `ordem` a do catálogo de
     * famílias. Ausente (undefined) = não sabido: a família não entra na escolha do padrão, e a pergunta de qual família continua.
     */
    formato?: 'FABRICACAO' | 'REVENDA' | null; ordem?: number
}
/** Uma opção da pergunta de qual família: o que o vendedor reconhece — o rótulo da família (e o fornecedor do motor dela). */
export type OpcaoDeFamilia = { rotulo: string; fornecedor: string }
/** As famílias da conta cujo motor tem o código, na ordem do rótulo. */
export type FamiliasDoCodigo = (codigo: string) => readonly FamiliaDoCodigo[]

const porNome = (a: string, b: string) => a.localeCompare(b, 'pt-BR')
const porOpcao = (a: OpcaoDeFamilia, b: OpcaoDeFamilia) => porNome(a.rotulo, b.rotulo) || porNome(a.fornecedor, b.fornecedor)

/**
 * O FORNECEDOR PADRÃO quando o vendedor não diz (0134, PO 04/12/2026): a primeira família, pela ordem do catálogo, entre as que têm o código e são
 * TODAS de REVENDA (o produto vem pronto: porta interna MJ antes de NV). Nada fixo no código: a ordem e o formato vêm do catálogo e da empresa.
 * Famílias de fabricação (PVC, Alumínio) com o mesmo código continuam perguntando, e uma família sem ordem ou sem formato conhecido também.
 */
export function familiaPadraoDoCodigo(opcoes: readonly FamiliaDoCodigo[]): FamiliaDoCodigo | null {
    if (opcoes.length < 2 || !opcoes.every((o) => o.formato === 'REVENDA' && typeof o.ordem === 'number')) return null
    return [...opcoes].sort((a, b) => (a.ordem as number) - (b.ordem as number))[0]
}

/**
 * De qual família é a esquadria: a guardada, se o motor dela ainda tem o código; senão, a ÚNICA cujo motor tem o código. Com o
 * código em mais de uma, as opções (o rótulo e o fornecedor do motor) — para perguntar. Sem tipologia, ou com o código em
 * nenhuma: null.
 */
export function familiaDaEsquadria(e: TipologiaNaFamilia, familiasDoCodigo: FamiliasDoCodigo): FamiliaDoCodigo | { opcoes: OpcaoDeFamilia[] } | null {
    if (e.tipologia === null) return null
    const opcoes = familiasDoCodigo(e.tipologia)
    const guardada = e.familia !== null ? opcoes.find((o) => o.familia === e.familia) : undefined
    if (guardada) return guardada
    if (opcoes.length === 1) return opcoes[0]
    if (opcoes.length === 0) return null
    const padrao = familiaPadraoDoCodigo(opcoes)
    if (padrao) return padrao
    return { opcoes: opcoes.map((o) => ({ rotulo: o.rotulo, fornecedor: o.fornecedor })).sort(porOpcao) }
}

/**
 * A família e o motor de cada esquadria, como ficam gravados (`orcamentista_levantamento_item.familia` e `motor_id`): a família
 * resolvida e o motor do CÁLCULO dela (o da etapa com CALCULAR_BARRAS; nulo quando a família só levanta). Sem família resolvida (sem tipologia, código em nenhuma, ou em mais de
 * uma — a pergunta), os dois ficam nulos: nada é escolhido.
 */
export function resolverFamilias(itens: readonly ItemDoLevantamento[], familiasDoCodigo: FamiliasDoCodigo): ItemDoLevantamento[] {
    return itens.map((i) => {
        const f = familiaDaEsquadria(i, familiasDoCodigo)
        return f && 'familia' in f ? { ...i, familia: f.familia, motor_id: f.motorId } : { ...i, familia: null, motor_id: null }
    })
}

/** "PVC Wolf ou PVC Veca" — a lista da pergunta. */
const ouLista = (nomes: readonly string[]) => (nomes.length <= 1 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} ou ${nomes[nomes.length - 1]}`)

/** Como cada opção é dita: o rótulo da família (único no catálogo). */
export const rotulosDasOpcoes = (opcoes: readonly OpcaoDeFamilia[]): string[] => opcoes.map((o) => o.rotulo)

/** A pergunta de qual família, com as opções em ordem pelo rótulo. */
export function fraseDeQualFamilia(opcoes: readonly OpcaoDeFamilia[]): string {
    // sem o código da tipologia (dono do produto, 24/11/2026, pedido 0023): com mais de um item, o "Item N:" vem na frente e diz qual
    return `Este item existe em ${opcoes.length} famílias da sua empresa: ${ouLista(rotulosDasOpcoes(opcoes))}. De qual família é?`
}

export type ContextoDaProposta = {
    /**
     * A ETAPA 1 (dono do produto, 16/12/2026: "o critério do motor, de medida mínima, máxima ou as outras coisas serão aplicadas somente depois da
     * confirmação do vendedor"): a ficha lida não confere os limites. Verdadeiro só no turno da ficha; o "sim" seguinte confere (a etapa 2).
     */
    semLimites?: boolean
    /** As tipologias candidatas, com a descrição (a abertura) e os limites: a lista de códigos é derivada delas (03/11/2026). */
    candidatos: readonly CandidatoParaAProposta[]
    /** A abertura que a MENSAGEM inteira diz (uma só das palavras), e as palavras que ela traz — o `abertura` de cada item só vale se dito. */
    aberturaDaMensagem: Abertura | null
    aberturasDitas: ReadonlySet<Abertura>
    cores: readonly string[]
    /** O texto da mensagem do vendedor: a cor dita fora da lista só conta se as palavras dela estão nele — o modelo não inventa cor (08/11/2026). */
    mensagem: string
    /** A esquadria que recebe o que vier sem ordem e sem tipologia; null quando não há como saber. */
    ordemPadrao: number | null
    /**
     * O vendedor disse que é para ACRESCENTAR (dono do produto, 21/11/2026: "alteração no levantamento pode ser a alteração do item existente OU
     * adicionar outro item [...] o defeito é o sistema decidir sozinho"): toda esquadria da proposta vira uma esquadria NOVA — nem a `ordem`, nem a
     * esquadria padrão, nem a única recebem. Ausente: as regras de sempre (quem chama já decidiu que é alteração, ou é montagem).
     */
    acrescentar?: boolean
    definicao: DefinicaoDaTipologia
    familiasDoCodigo: FamiliasDoCodigo
    /**
     * A medida fora do limite AUTORIZADA (dono do produto, 18/11/2026, decisão 1): o item cuja tipologia e medida são as que o vendedor liberou
     * não perde a tipologia pelos limites (`autorizacao-do-limite.ts`). Obrigatório: sem autorização lida, quem chama diz `() => false`.
     */
    limiteAutorizado: (item: ItemDoLevantamento) => boolean
}

export type ResultadoDaProposta = {
    itens: ItemDoLevantamento[]
    propostos: number
    descartados: number
    /** Veio valor sem ordem nem tipologia, e não há esquadria padrão: nada foi aplicado dele. */
    semEsquadria: boolean
    /** As tipologias que o CÓDIGO descartou (03/11/2026): pela abertura dita (porta × janela) ou pelos limites do motor. */
    recusas: RecusaDaTipologia[]
    /** A ABERTURA de cada esquadria tocada nesta proposta (05/11/2026), pela palavra do vendedor — para a tipologia padrão decidir. */
    aberturas: Record<number, Abertura | null>
    /**
     * A QUANTIDADE DE MÓDULOS ESCRITA NO ITEM (25/11/2026, pedido 0026), pela ordem do item em que caiu: "05 módulos verticais" → verticais 5. Vira
     * variável gravada depois de a tipologia do item estar resolvida (a conversa sabe a variável pelo motor). Só inteiro maior que zero.
     */
    modulosDitos: Record<number, { horizontais?: number; verticais?: number }>
    /** 0085: a palheta de PVC pedida em esquadria não branca (não gravada) — as ordens */
    palhetasPvcRecusadas: number[]
    /** As esquadrias (pela ordem) cuja quantidade é o 1 do padrão, não a dita (06/11/2026): o agrupamento não a deixa substituir a gravada. */
    quantidadesPadrao: number[]
    /**
     * A COR DITA E FORA DA LISTA (dono do produto, 08/11/2026): a esquadria cuja cor o vendedor DISSE (as palavras estão na mensagem) e que a
     * empresa não tem. Ela NÃO recebe a predominante — que é só da cor NÃO dita —, e a conversa pergunta nomeando a cor e a lista.
     */
    coresForaDaLista: Array<{ ordem: number; cor: string }>
}

/**
 * PORTA NÃO É JANELA e OS LIMITES (dono do produto, 03/11/2026 — `tipologias-candidatas.ts`): a tipologia proposta cai, no código, quando a
 * descrição dela contradiz a palavra do vendedor (ABERTURA) ou quando nenhuma candidata do código cabe a medida dita (LIMITES). A conversa
 * usa a recusa para a frase ao vendedor; o item fica sem tipologia, com as medidas.
 */
export type RecusaDaTipologia = { ordem: number; motivo: 'ABERTURA' | 'LIMITES'; tipologia: string; abertura: Abertura | null; medidas: Medidas }

const vazio = (v: unknown) => v === null || v === undefined

/**
 * A cor proposta pelo modelo foi DITA pelo vendedor? Todas as palavras dela (letras e números, sem caixa e sem acento) estão na mensagem.
 * "Roxo" vale em "quero roxo"; "Golden Oak" vale em "golden oak, por favor"; uma cor que o modelo tirou da lista ou da instrução, não.
 */
export function corDitaNaMensagem(cor: unknown, mensagem: string): boolean {
    if (typeof cor !== 'string') return false
    const palavras = (t: string) => normalizarNome(t).split(/[^a-z0-9]+/).filter((p) => p !== '')
    const daCor = palavras(cor)
    const daMensagem = new Set(palavras(mensagem))
    return daCor.length > 0 && daCor.every((p) => daMensagem.has(p))
}
const ordemValida = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1

/** Aplica `{ itens, escolhas, opcoes_de }` às esquadrias. Devolve uma cópia; as recebidas não mudam. */
export function aplicarProposta(atuais: readonly ItemDoLevantamento[], proposta: unknown, ctx: ContextoDaProposta): ResultadoDaProposta {
    const itens = atuais.map((i) => ({ ...i, escolhas: i.escolhas ? { ...i.escolhas } : null })).sort((a, b) => a.ordem - b.ordem)
    let propostos = 0
    let descartados = 0
    let semEsquadria = false
    const recusas: RecusaDaTipologia[] = []
    /** 0085: as esquadrias (ordem) em que o vendedor pediu palheta de PVC numa cor que não é branca */
    const palhetasPvcRecusadas: number[] = []
    const modulosDitos: Record<number, { horizontais?: number; verticais?: number }> = {}
    const coresForaDaLista: Array<{ ordem: number; cor: string }> = []
    const aberturas: Record<number, Abertura | null> = {}
    const tipologias = [...new Set(ctx.candidatos.map((c) => c.tipologia))]
    const candidatasDoCodigo = (codigo: string) => ctx.candidatos.filter((c) => c.tipologia === codigo)
    const p = (proposta && typeof proposta === 'object' ? proposta : {}) as { itens?: unknown; escolhas?: unknown; opcoes_de?: unknown }
    const proxima = () => (itens.length ? Math.max(...itens.map((i) => i.ordem)) + 1 : 1)
    // as esquadrias que JÁ receberam algo desta proposta (05/11/2026): a segunda sem número e sem tipologia não cai em cima da primeira
    const tocadas = new Set<number>()

    for (const bruto of Array.isArray(p.itens) ? p.itens : []) {
        if (!bruto || typeof bruto !== 'object') continue
        const b = bruto as Record<string, unknown>
        const validos: Partial<Record<CampoDaEsquadria, unknown>> = {}
        let corFora: string | null = null
        for (const campo of CAMPOS_DA_ESQUADRIA) {
            if (vazio(b[campo])) continue
            propostos += 1
            const v = valorValido(campo, b[campo], tipologias, ctx.cores)
            if (v === undefined) {
                descartados += 1
                // a cor DITA que a empresa não tem: guardada (não descartada calada), se as palavras dela estão na mensagem
                if (campo === 'cor_perfil' && corDitaNaMensagem(b[campo], ctx.mensagem)) corFora = String(b[campo]).trim()
            } else validos[campo] = v
        }
        const texto = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v : null)
        const fornecedor = texto(b.fornecedor)
        const familia = texto(b.familia)
        // os ambientes e a obs do item (06/11/2026) chegam JÁ VALIDADOS contra a mensagem (`lerDadosDaMensagem`): aqui só se aplicam
        const ambientes = Array.isArray(b.ambientes) && b.ambientes.length > 0 ? (b.ambientes as AmbienteDoItem[]).map((a) => ({ ambiente: a.ambiente, quantidade: a.quantidade })) : null
        const obs = texto(b.obs)
        if (Object.keys(validos).length === 0 && corFora === null && fornecedor === null && familia === null && ambientes === null && obs === null) continue

        let alvo: ItemDoLevantamento | undefined
        if (ctx.acrescentar === true) {
            alvo = itemVazio(proxima())
            itens.push(alvo)
        } else if (ordemValida(b.ordem)) {
            alvo = itens.find((i) => i.ordem === b.ordem)
            if (!alvo) { alvo = itemVazio(proxima()); itens.push(alvo) }
        } else if (validos.tipologia !== undefined) {
            // a esquadria com tipologia vai na primeira SEM tipologia que esta proposta ainda não tocou (05/11/2026, o caso da Maria Cristina:
            // "1 porta de correr" sem tipologia e "1 janela maxim ar" DP-01 na mesma mensagem — a maxim-ar caía em cima da porta)
            alvo = itens.find((i) => i.tipologia === null && !tocadas.has(i.ordem))
            if (!alvo) { alvo = itemVazio(proxima()); itens.push(alvo) }
        } else if (ctx.ordemPadrao !== null || itens.length === 1) {
            const padrao = itens.find((i) => i.ordem === (ctx.ordemPadrao ?? itens[0].ordem))
            if (padrao && !tocadas.has(padrao.ordem)) alvo = padrao
            else {
                // O CASO DO JORGE KOSS (05/11/2026): "1 porta de correr 2,50 x 2,20" e "1 janela maxim ar 60 x 60" na mesma mensagem, as duas sem
                // número e sem tipologia (o modelo pergunta qual é) — a segunda caía na mesma esquadria padrão e SOBRESCREVIA a primeira. A
                // segunda vai para a esquadria ainda não tocada: a que não tem NENHUM dos campos propostos primeiro (a resposta "Branco" para
                // duas esquadrias sem cor vai nas duas sem cor), senão qualquer não tocada; só sem nenhuma não tocada vira uma esquadria nova
                const campos = Object.keys(validos) as CampoDaEsquadria[]
                alvo = itens.find((i) => !tocadas.has(i.ordem) && campos.every((k) => vazio(i[k]))) ?? itens.find((i) => !tocadas.has(i.ordem))
                if (!alvo) { alvo = itemVazio(proxima()); itens.push(alvo) }
            }
        }
        if (!alvo) { semEsquadria = true; continue }
        tocadas.add(alvo.ordem)
        // os módulos escritos NESTE item viajam com a ordem dele: a variável só se sabe com a tipologia resolvida
        const modulosDoItem = { ...(ordemValida(b.modulos_horizontais) ? { horizontais: b.modulos_horizontais } : {}), ...(ordemValida(b.modulos_verticais) ? { verticais: b.modulos_verticais } : {}) }
        if (Object.keys(modulosDoItem).length > 0) modulosDitos[alvo.ordem] = { ...(modulosDitos[alvo.ordem] ?? {}), ...modulosDoItem }
        if (corFora !== null) coresForaDaLista.push({ ordem: alvo.ordem, cor: corFora })

        // PORTA × JANELA (decisão 1): a palavra do vendedor — a do item, se ele a escreveu, senão a da mensagem — contra a PRIMEIRA palavra
        // da descrição; nenhuma candidata do código compatível descarta a tipologia proposta. Maxim-ar e fixo não declaram, e passam.
        // a mensagem que CITA itens ("Item 10 é janela. Item 11 é pivotante", 21/12/2026): a palavra vale só para o item da frase — o "janela" do 10
        // não passa à porta do 11; a mensagem que não cita item nenhum vale para todos, como antes
        const daMensagem = itensCitados(ctx.mensagem).size > 0 ? aberturaDita(frasesDoItem(ctx.mensagem, alvo.ordem)) : ctx.aberturaDaMensagem
        const abertura = aberturaDoItem(b.abertura, ctx.aberturasDitas, daMensagem)
        aberturas[alvo.ordem] = abertura
        if (validos.tipologia !== undefined && abertura !== null && !candidatasDoCodigo(String(validos.tipologia)).some((c) => aberturaCompativel(c.descricao, abertura))) {
            descartados += 1
            recusas.push({ ordem: alvo.ordem, motivo: 'ABERTURA', tipologia: String(validos.tipologia), abertura, medidas: { largura_mm: alvo.largura_mm, altura_mm: alvo.altura_mm } })
            delete validos.tipologia
        }
        const tipologiaProposta = validos.tipologia !== undefined

        if (validos.tipologia !== undefined && validos.tipologia !== alvo.tipologia) {
            // as escolhas e a família são da tipologia: a família é a ÚNICA cujo motor tem o código, ou nenhuma (pergunta)
            const opcoes = ctx.familiasDoCodigo(String(validos.tipologia))
            alvo.escolhas = null
            alvo.familia = opcoes.length === 1 ? opcoes[0].familia : null
            alvo.motor_id = opcoes.length === 1 ? opcoes[0].motorId : null
        }
        Object.assign(alvo, validos)
        // o dito substitui: os ambientes ditos trocam a lista inteira do item; a obs dita troca a obs
        if (ambientes !== null) { propostos += 1; alvo.ambientes = ambientes }
        if (obs !== null) { propostos += 1; alvo.obs = obs }
        // OS LIMITES (decisão 2): com tipologia e alguma medida no item, se NENHUMA candidata do código cabe, a tipologia sai — nunca "a mais
        // próxima"; NULL no limite nunca descarta. As medidas ficam; a conversa diz a faixa das que sobraram.
        if (ctx.semLimites !== true && alvo.tipologia !== null && (alvo.largura_mm !== null || alvo.altura_mm !== null)) {
            const candidatas = candidatasDoCodigo(alvo.tipologia)
            if (candidatas.length > 0 && !candidatas.some((c) => cabeNosLimites(c, alvo)) && !ctx.limiteAutorizado(alvo)) {
                if (tipologiaProposta) descartados += 1
                recusas.push({ ordem: alvo.ordem, motivo: 'LIMITES', tipologia: alvo.tipologia, abertura, medidas: { largura_mm: alvo.largura_mm, altura_mm: alvo.altura_mm } })
                alvo.tipologia = null
                alvo.escolhas = null
                alvo.familia = null
                alvo.motor_id = null
            }
        }
        // O VIDRO PADRÃO DA INSTRUÇÃO (04/11/2026) SAIU (dono do produto, 13/11/2026): "a instrução de VIDRO deixando de valer como padrão mas
        // seguindo visível". O `vidro_padrao` que o modelo devolve não preenche mais nada; o padrão é o CÓDIGO da `orcamentista_vidro_padrao`,
        // por grupo de tipologia, aplicado na conversa depois da tipologia (`vidro-padrao.ts`)
        if (fornecedor !== null || familia !== null) {
            // a resposta à pergunta de qual família: a família dita (o rótulo ou a chave) e/ou o fornecedor do motor apontam UMA
            // das famílias DAQUELA tipologia; o que aponta duas, ou nenhuma, não vale
            propostos += 1
            const casam = alvo.tipologia === null ? [] : ctx.familiasDoCodigo(alvo.tipologia).filter((o) =>
                (fornecedor === null || normalizarNome(o.fornecedor) === normalizarNome(fornecedor))
                && (familia === null || normalizarNome(o.rotulo) === normalizarNome(familia) || normalizarNome(o.familia) === normalizarNome(familia)))
            if (casam.length !== 1) descartados += 1
            else if (alvo.familia !== casam[0].familia) { alvo.familia = casam[0].familia; alvo.motor_id = casam[0].motorId; alvo.escolhas = null }
        }
    }

    // a esquadria das escolhas: a dita, a padrão (a da pergunta em aberto), ou a única
    const alvoDaEscolha = (ordemDita: unknown) => {
        const ordem = ordemValida(ordemDita) ? ordemDita : ctx.ordemPadrao ?? (itens.length === 1 ? itens[0].ordem : null)
        return ordem === null ? undefined : itens.find((i) => i.ordem === ordem)
    }
    for (const bruta of Array.isArray(p.escolhas) ? p.escolhas : []) {
        const e = (bruta && typeof bruta === 'object' ? bruta : {}) as { ordem?: unknown }
        const alvo = alvoDaEscolha(e.ordem)
        const definicao = alvo ? ctx.definicao(alvo) : null
        if (!alvo || !definicao) { propostos += 1; descartados += 1; continue }
        // o VALOR de uma variável sem padrão da tipologia (06/11/2026): o mesmo par { variavel, opcao }, com o valor no lugar da opção
        const valor = validarValorDaVariavel(definicao, bruta)
        if (valor) { propostos += 1; alvo.escolhas = { ...(alvo.escolhas ?? {}), [valor.variavel]: valor.valor }; continue }
        // a QUANTIDADE DE MÓDULOS dita (24/11/2026): o mesmo par, com a quantidade no lugar da opção
        const modulos = validarModulos(definicao, bruta)
        if (modulos) { propostos += 1; alvo.escolhas = { ...(alvo.escolhas ?? {}), [modulos.variavel]: modulos.valor }; continue }
        const r = validarEscolha(definicao, lerEscolhasGravadas(alvo.escolhas), bruta)
        propostos += r.propostos
        descartados += r.descartados
        // a escolha feita sai da marca de "pediu as opções" e as outras marcas ficam
        // 0085: a palheta de PVC (37/57) numa esquadria que não é branca NÃO se grava calada: a persiana dela é de alumínio 45 mm na cor, e o agente diz
        if (r.gravar && PALHETAS_DE_PVC.includes(Number(r.gravar[VARIAVEL_DA_PALHETA])) && ehCorNaoBranca(alvo.cor_perfil)) { palhetasPvcRecusadas.push(alvo.ordem); continue }
        if (r.gravar) alvo.escolhas = { ...(alvo.escolhas ?? {}), ...r.gravar }
    }
    for (const variavel of Array.isArray(p.opcoes_de) ? p.opcoes_de : []) {
        const alvo = alvoDaEscolha(undefined)
        const definicao = alvo ? ctx.definicao(alvo) : null
        propostos += 1
        if (!alvo || !definicao || typeof variavel !== 'string' || escolhaPedida(definicao, variavel) === null) { descartados += 1; continue }
        alvo.escolhas = { ...(alvo.escolhas ?? {}), [variavel]: null }
    }
    // QUANTIDADE NÃO DITA É 1 (dono do produto, 03/11/2026): a esquadria que já diz alguma coisa e não diz quantas é uma — sem perguntar
    const quantidadesPadrao: number[] = []
    for (const i of itens) {
        if (i.quantidade === null && CAMPOS_DA_ESQUADRIA.some((c) => c !== 'quantidade' && !vazio(i[c]))) { i.quantidade = 1; quantidadesPadrao.push(i.ordem) }
    }
    return { itens, propostos, descartados, semEsquadria, recusas, aberturas, quantidadesPadrao, coresForaDaLista, modulosDitos, palhetasPvcRecusadas }
}

// ── O AGRUPAMENTO (dono do produto, 03/11/2026) ─────────────────────────────────────────────
/**
 * "Mesma tipologia + mesmas medidas + mesmas variáveis + mesmo ambiente = UM item com a quantidade somada." Hoje a esquadria não tem
 * ambiente — "não crie campo nenhum [...] deixe o código preparado para o ambiente entrar como mais um critério quando existir": quando ele
 * existir, entra NESTA lista. A cor do perfil e o vidro também entram (decisão do dono do produto, 03/11/2026): itens iguais em tudo menos na
 * cor ou no vidro continuam dois — nada dito pelo vendedor se perde.
 */
export const CRITERIOS_DO_AGRUPAMENTO = ['tipologia', 'largura_mm', 'altura_mm', 'cor_perfil', 'vidro', 'familia', 'motor_id'] as const
/** Só o item COMPLETO se funde (03/11/2026): tudo dito, menos a quantidade; e com a família resolvida. O que ainda vai receber um vidro não se junta. */
export const itemCompleto = (i: ItemDoLevantamento): boolean =>
    CAMPOS_DA_ESQUADRIA.every((c) => c === 'quantidade' || !vazio(i[c])) && i.familia !== null
// o vidro entra pela FORMA CANÔNICA (04/11/2026): "vidro 4mm" e "4 mm vidro" são o mesmo vidro; o texto que o vendedor disse continua gravado
const chaveDoAgrupamento = (i: ItemDoLevantamento): string =>
    JSON.stringify([...CRITERIOS_DO_AGRUPAMENTO.map((c) => (c === 'vidro' ? formaCanonicaDoVidro(i.vidro) || i.vidro : i[c])), Object.entries(i.escolhas ?? {}).sort(([a], [b]) => a.localeCompare(b))])

/**
 * O CAMINHO de cada esquadria desta mensagem no agrupamento (dono do produto, 06/11/2026: "registre no log, por esquadria, qual foi o caminho"):
 *   - GRAVADA_NOVA: nenhuma gravada igual — é uma esquadria nova do levantamento;
 *   - SUBSTITUIU_QUANTIDADE: igual a uma gravada, com OUTRA quantidade dita — a dita substitui a gravada;
 *   - IGNORADA_IGUAL: igual a uma gravada, com a mesma quantidade ou sem quantidade dita — nada muda;
 *   - SOMADA_NA_MENSAGEM: igual a outra esquadria DESTA mensagem — as duas linhas são duas unidades (a regra de 03/11/2026, que continua).
 */
export type CaminhoDaEsquadria = 'GRAVADA_NOVA' | 'SUBSTITUIU_QUANTIDADE' | 'IGNORADA_IGUAL' | 'SOMADA_NA_MENSAGEM'
/** De onde vem cada esquadria (pela ordem, antes de renumerar): as que já estavam GRAVADAS, e as que levam o 1 do padrão, não a quantidade dita. */
export type OrigemDosItens = { gravadas: ReadonlySet<number>; quantidadePadrao: ReadonlySet<number> }
const SEM_ORIGEM: OrigemDosItens = { gravadas: new Set(), quantidadePadrao: new Set() }

/**
 * Funde os itens completos e iguais e devolve uma cópia, quantos itens saíram e o caminho de cada esquadria desta mensagem (a ordem é a final).
 *
 * A REGRA (dono do produto, 06/11/2026, o "2 unidade(s)" da Maria Cristina): "Mesma esquadria, quantidade dita. A quantidade dita SUBSTITUI,
 * nunca soma. Para acrescentar mais uma igual, o vendedor diz o total ("2 portas"). Não reconheça "mais" nem nenhuma outra palavra para decidir
 * somar." A esquadria da mensagem igual a uma GRAVADA é ela mesma: a quantidade dita fica no lugar da gravada; sem quantidade dita (o 1 do
 * padrão), a gravada fica como está. O reenvio idêntico, portanto, não muda nada, quantas vezes vier. Duas linhas iguais DA MESMA mensagem
 * continuam somando (03/11/2026: "o agrupamento soma as unidades"), e o total delas é o que substitui a gravada. Duas GRAVADAS que ficam
 * iguais (uma alteração por número) também se somam, como antes: nenhuma é desta mensagem.
 */
/**
 * Duas linhas que viram uma (06/11/2026): os ambientes SOMAM por nome (sem caixa) e as obs diferentes se juntam com " · " — nada dito se perde.
 * O resultado continua sem nome repetido, como a CHECK do banco exige.
 */
function juntarExtras(alvo: ItemDoLevantamento, outro: ItemDoLevantamento): void {
    if (outro.ambientes && outro.ambientes.length) {
        const lista = (alvo.ambientes ?? []).map((a) => ({ ...a }))
        for (const a of outro.ambientes) {
            const igual = lista.find((x) => x.ambiente.toLocaleLowerCase('pt-BR') === a.ambiente.toLocaleLowerCase('pt-BR'))
            if (igual) igual.quantidade += a.quantidade
            else lista.push({ ...a })
        }
        alvo.ambientes = lista
    }
    if (outro.obs && outro.obs !== alvo.obs) alvo.obs = alvo.obs ? `${alvo.obs} · ${outro.obs}` : outro.obs
}

export function agruparIguais(itens: readonly ItemDoLevantamento[], origem: OrigemDosItens = SEM_ORIGEM): {
    itens: ItemDoLevantamento[]; fundidos: number; caminhos: Array<{ ordem: number; caminho: CaminhoDaEsquadria }>
} {
    const saida: ItemDoLevantamento[] = []
    const gravadaDaChave = new Map<string, ItemDoLevantamento>()
    let fundidos = 0
    const copias = [...itens].sort((a, b) => a.ordem - b.ordem).map((i) => ({ original: i.ordem, item: { ...i, escolhas: i.escolhas ? { ...i.escolhas } : null } }))
    // 1. as GRAVADAS, como antes: as iguais entre si se somam
    for (const { original, item: i } of copias) {
        if (!origem.gravadas.has(original)) continue
        if (!itemCompleto(i)) { saida.push(i); continue }
        const chave = chaveDoAgrupamento(i)
        const igual = gravadaDaChave.get(chave)
        if (!igual) { gravadaDaChave.set(chave, i); saida.push(i); continue }
        igual.quantidade = (igual.quantidade ?? 1) + (i.quantidade ?? 1)
        juntarExtras(igual, i)
        fundidos += 1
    }
    // 2. as desta MENSAGEM: juntas entre si (as linhas iguais somam), e o total contra a gravada igual (substitui ou é ignorado)
    type Grupo = { alvo: ItemDoLevantamento; gravada: boolean; quantidade: number; linhas: number; dita: boolean; primeiro: number }
    const grupos = new Map<string, Grupo>()
    const marcas: Array<{ item: ItemDoLevantamento; caminho: CaminhoDaEsquadria | Grupo }> = []
    for (const { original, item: i } of copias) {
        if (origem.gravadas.has(original)) continue
        if (!itemCompleto(i)) { saida.push(i); marcas.push({ item: i, caminho: 'GRAVADA_NOVA' }); continue }
        const chave = chaveDoAgrupamento(i)
        const q = i.quantidade ?? 1
        const dita = i.quantidade !== null && !origem.quantidadePadrao.has(original)
        const grupo = grupos.get(chave)
        if (grupo) {
            grupo.quantidade += q; grupo.linhas += 1; grupo.dita = grupo.dita || dita
            juntarExtras(grupo.alvo, i)
            fundidos += 1
            marcas.push({ item: grupo.alvo, caminho: 'SOMADA_NA_MENSAGEM' })
            continue
        }
        const gravada = gravadaDaChave.get(chave)
        const novo: Grupo = gravada
            ? { alvo: gravada, gravada: true, quantidade: q, linhas: 1, dita, primeiro: marcas.length }
            : { alvo: i, gravada: false, quantidade: q, linhas: 1, dita, primeiro: marcas.length }
        grupos.set(chave, novo)
        // a esquadria da mensagem igual a uma gravada É ela: os ambientes e a obs DITOS agora substituem os gravados (o dito substitui)
        if (gravada) { if (i.ambientes) gravada.ambientes = i.ambientes; if (i.obs) gravada.obs = i.obs; fundidos += 1; marcas.push({ item: gravada, caminho: novo }) } else { saida.push(i); marcas.push({ item: i, caminho: 'GRAVADA_NOVA' }) }
    }
    for (const g of grupos.values()) {
        if (!g.gravada) { if (g.linhas > 1) g.alvo.quantidade = g.quantidade; continue }
        // a quantidade DITA (ou mais de uma linha) substitui a gravada; a do padrão, ou a mesma, não muda nada
        const muda = (g.dita || g.linhas > 1) && g.quantidade !== g.alvo.quantidade
        if (muda) g.alvo.quantidade = g.quantidade
        marcas[g.primeiro] = { item: g.alvo, caminho: muda ? 'SUBSTITUIU_QUANTIDADE' : 'IGNORADA_IGUAL' }
    }
    const caminhos = marcas.map((m) => ({ ordem: saida.indexOf(m.item) + 1, caminho: m.caminho as CaminhoDaEsquadria }))
    return { itens: saida.map((i, k) => ({ ...i, ordem: k + 1 })), fundidos, caminhos }
}

export type Pendencia =
    /** `daPorta` (0134): a esquadria é de uma família de REVENDA (porta interna): a cor dela é a COR DA PORTA — nunca "a cor do perfil". Só aparece quando verdadeiro. */
    | { tipo: 'CAMPO'; ordem: number; campo: CampoDaEsquadria; daPorta?: true }
    | { tipo: 'FAMILIA'; ordem: number; tipologia: string; opcoes: OpcaoDeFamilia[] }
    | { tipo: 'ESCOLHA'; ordem: number; pendente: EscolhaPendente }
    /** A variável SEM PADRÃO da tipologia que o vendedor ainda não deu (06/11/2026): a esquadria não está completa sem ela. */
    | { tipo: 'VARIAVEL'; ordem: number; tipologia: string; variavel: VariavelSemPadrao }

/**
 * TODAS as pendências (dono do produto, 03/11/2026: "uma pergunta por turno que cubra TODAS as pendências do momento"), esquadria por
 * esquadria, na ordem: sem a tipologia, os campos vazios (a família e as escolhas dependem dela); com ela, DE QUAL FAMÍLIA (quando o
 * código está no motor de mais de uma), os outros campos vazios, e as escolhas que o vendedor PEDIU (o `null`; senão vale o Padrão).
 */
export function pendenciasDoLevantamento(itens: readonly ItemDoLevantamento[], definicao: DefinicaoDaTipologia, familiasDoCodigo: FamiliasDoCodigo, semVidro: (item: ItemDoLevantamento) => boolean = () => false): Pendencia[] {
    const todas: Pendencia[] = []
    for (const item of [...itens].sort((a, b) => a.ordem - b.ordem)) {
        // 0100: o vidro de item SEM tipologia resolvida não se pergunta — o padrão do formato entra depois que a tipologia fecha
        // 0074: a tipologia SEM vidro no motor (n_vidros = 0) não tem o vidro a perguntar: o campo nunca é pendência
        const faltam = CAMPOS_DA_ESQUADRIA.filter((c) => vazio(item[c]) && !(c === 'vidro' && (semVidro(item) || vazio(item.tipologia))))
        if (!faltam.includes('tipologia')) {
            const familia = familiaDaEsquadria(item, familiasDoCodigo)
            if (familia && 'opcoes' in familia) todas.push({ tipo: 'FAMILIA', ordem: item.ordem, tipologia: String(item.tipologia), opcoes: familia.opcoes })
        }
        const daPorta = item.tipologia !== null && (() => {
            const f = familiaDaEsquadria(item, familiasDoCodigo)
            if (f && 'familia' in f) return f.formato === 'REVENDA'
            const opcoes = familiasDoCodigo(item.tipologia as string)
            return opcoes.length > 0 && opcoes.every((o) => o.formato === 'REVENDA')
        })()
        for (const campo of faltam) todas.push({ tipo: 'CAMPO', ordem: item.ordem, campo, ...(daPorta ? { daPorta: true as const } : {}) })
        if (faltam.includes('tipologia')) continue
        const def = definicao(item)
        if (!def) continue
        for (const [variavel, v] of Object.entries(item.escolhas ?? {})) {
            const pendente = v === null ? escolhaPedida(def, variavel) : null
            if (pendente) todas.push({ tipo: 'ESCOLHA', ordem: item.ordem, pendente })
        }
        // o PUXADOR da pivotante (09/12/2026): tamanho e acabamento são variáveis do item e se definem SEMPRE — nunca o padrão do motor
        for (const pendente of escolhasDoPuxadorAPerguntar(def, lerEscolhasGravadas(item.escolhas, def))) {
            if (item.escolhas?.[pendente.variavel] !== null) todas.push({ tipo: 'ESCOLHA', ordem: item.ordem, pendente })
        }
        // as variáveis SEM PADRÃO da tipologia, lidas do motor (06/11/2026): perguntadas, nunca inventadas, nunca zero, nunca de outra esquadria
        for (const variavel of variaveisAPerguntar(def, lerEscolhasGravadas(item.escolhas, def))) todas.push({ tipo: 'VARIAVEL', ordem: item.ordem, tipologia: item.tipologia as string, variavel })
    }
    return todas
}

/** A primeira coisa que falta — a primeira de `pendenciasDoLevantamento`. */
export function proximaPendencia(itens: readonly ItemDoLevantamento[], definicao: DefinicaoDaTipologia, familiasDoCodigo: FamiliasDoCodigo, semVidro?: (item: ItemDoLevantamento) => boolean): Pendencia | null {
    return pendenciasDoLevantamento(itens, definicao, familiasDoCodigo, semVidro)[0] ?? null
}

/** Como cada campo é pedido quando vai junto com outros ("me diga a largura (em mm), a cor do perfil e o vidro"). */
const NOME_DO_CAMPO: Record<CampoDaEsquadria, string> = {
    tipologia: 'o tipo do item', largura_mm: 'a largura (em mm)', altura_mm: 'a altura (em mm)', quantidade: 'quantas unidades', cor_perfil: 'a cor do perfil', vidro: 'o vidro',
}
/** 0134: a cor da esquadria de REVENDA é a "cor da porta"; a de fabricação, "a cor do perfil". */
const nomeDoCampoDe = (campo: CampoDaEsquadria, daPorta: boolean) => (campo === 'cor_perfil' && daPorta ? 'a cor da porta' : NOME_DO_CAMPO[campo])
const perguntaDoCampoDe = (campo: CampoDaEsquadria, daPorta: boolean) => (campo === 'cor_perfil' && daPorta ? 'Qual a cor da porta?' : PERGUNTA_DO_CAMPO[campo])
const eLista = (xs: readonly string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`)

/**
 * UMA pergunta com TODAS as pendências (03/11/2026): por esquadria, numa linha ("Esquadria 1: … \nEsquadria 2: …" quando há mais de
 * uma), os campos que faltam juntos, a família e as escolhas pedidas. Com uma pendência só, a pergunta fixa de sempre. `cabecaDaIa`
 * é a pergunta que a IA reformulou para o CAMPO da primeira pendência (duas tipologias possíveis, linguagem de obra): entra no
 * lugar da fixa daquele campo, e o resto vem junto.
 */
export function perguntaDasPendencias(ps: readonly Pendencia[], nItens: number, cabecaDaIa: string | null = null, jaDito: JaDito = NADA_DITO): string {
    if (ps.length === 0) return ''
    const primeira = ps[0]
    if (ps.length === 1 && cabecaDaIa === null) return perguntaDaPendencia(primeira, nItens, jaDito)
    const porEsquadria = new Map<number, Pendencia[]>()
    for (const p of ps) porEsquadria.set(p.ordem, [...(porEsquadria.get(p.ordem) ?? []), p])
    const linhas = [...porEsquadria.entries()].map(([ordem, lista]) => {
        const campos = lista.flatMap((p) => (p.tipo === 'CAMPO' ? [p.campo] : []))
        const daIa = cabecaDaIa !== null && primeira.tipo === 'CAMPO' && primeira.ordem === ordem ? primeira.campo : null
        const cabecaDe = daIa ?? (campos.includes('tipologia') ? 'tipologia' : null)
        // a pergunta da tipologia não repete o que o acumulado já diz (05/11/2026)
        const cabeca = daIa !== null ? cabecaDaIa : cabecaDe === 'tipologia' ? perguntasDaTipologia(jaDito)[0] : null
        const outros = campos.filter((c) => c !== cabecaDe)
        const daPortaDaEsquadria = lista.some((p) => p.tipo === 'CAMPO' && p.daPorta === true)
        const partes: string[] = []
        if (cabeca !== null) partes.push(outros.length ? `${cabeca} E me diga ${eLista(outros.map((c) => nomeDoCampoDe(c, daPortaDaEsquadria)))}.` : cabeca)
        else if (outros.length === 1) partes.push(perguntaDoCampoDe(outros[0], daPortaDaEsquadria))
        else if (outros.length > 1) partes.push(`Me diga ${eLista(outros.map((c) => nomeDoCampoDe(c, daPortaDaEsquadria)))}.`)
        // o tamanho e a cor do puxador numa pergunta só (17/12/2026)
        const doPuxador = lista.flatMap((p) => (p.tipo === 'ESCOLHA' && (p.pendente.variavel === 'TPX' || p.pendente.variavel === 'APX') ? [p.pendente.variavel] : []))
        const doPuxadorJunto = doPuxador.length > 1 ? perguntaDoPuxador(doPuxador) : null
        for (const p of lista) {
            if (p.tipo === 'FAMILIA') partes.push(fraseDeQualFamilia(p.opcoes))
            if (p.tipo === 'ESCOLHA' && !(doPuxadorJunto !== null && doPuxador.includes(p.pendente.variavel))) partes.push(perguntaDaEscolha(p.pendente))
        }
        if (doPuxadorJunto !== null) partes.push(doPuxadorJunto)
        const valores = lista.flatMap((p) => (p.tipo === 'VARIAVEL' ? [p] : []))
        if (valores.length) partes.push(perguntaDasVariaveis(valores.map((p) => nomeDaVariavelSemPadrao(p.variavel))))
        const texto = partes.join(' ')
        return nItens > 1 ? `Item ${ordem}: ${texto}` : texto
    })
    return linhas.join('\n')
}

/**
 * A pergunta das variáveis sem padrão de uma esquadria, nomeando a variável (pela descrição da aba, nunca pelo código) e a esquadria (a
 * tipologia NÃO é nomeada: o código não vai ao vendedor, 24/11/2026; com mais de um item, o "Item N:" vem na frente): "Falta, neste item: altura da bandeira (em mm). Qual é o valor?". Sem
 * artigo: a descrição vem da aba, e o gênero dela não se deduz.
 */
export const perguntaDasVariaveis = (nomes: readonly string[]) =>
    `Falta, neste item: ${eLista(nomes)}. ${nomes.length === 1 ? 'Qual é o valor?' : 'Quais são os valores?'}`

/** A pergunta FIXA da pendência; com mais de uma esquadria, diz de qual. */
export function perguntaDaPendencia(p: Pendencia, nItens: number, jaDito: JaDito = NADA_DITO): string {
    const pergunta = p.tipo === 'CAMPO' ? (p.campo === 'tipologia' ? perguntasDaTipologia(jaDito)[0] : perguntaDoCampoDe(p.campo, p.daPorta === true))
        : p.tipo === 'FAMILIA' ? fraseDeQualFamilia(p.opcoes)
            : p.tipo === 'VARIAVEL' ? perguntaDasVariaveis([nomeDaVariavelSemPadrao(p.variavel)])
                : perguntaDaEscolha(p.pendente)
    return nItens > 1 ? `Item ${p.ordem}: ${pergunta}` : pergunta
}
