/**
 * Atendimentos I.A. — O MOTOR DA CONVERSA VEM DA FAMÍLIA, pelas ETAPAS DECLARADAS dela (PR D, 02/11/2026; a ação manda, 04/11/2026). SÓ SERVIDOR.
 *
 * ══ A ORIGEM ══
 *   família da conta (a base de conhecimento: `orcamentista_materia_prima.familia`, as distintas)
 *     → `orcamentista_familia_etapa` da família-instância, TODAS, na ordem do número
 *     → o item do catálogo que cada uma seleciona (`orcamentista_etapa_catalogo`: nome, AÇÃO, abas)
 *     → `motor_id` → `orcamentista_motor` (não arquivado, com tipologias importadas por `motor_id`).
 *
 * ══ A AÇÃO MANDA; O NÚMERO É SÓ ORDEM (dono do produto, 04/11/2026) ══
 *   "Quem executa levantamento é a etapa com GERAR_LEVANTAMENTO, quem calcula é a com CALCULAR_BARRAS, onde quer que estejam na ordem. Se o
 *   papel vier pelo número, trocar a ordem no catálogo troca os motores em silêncio — inaceitável num número que vira preço." Até aqui a etapa
 *   era lida pelo NÚMERO (1 = levantamento, 2 = cálculo) e a terceira era ignorada em silêncio. Agora:
 *   - o motor do LEVANTAMENTO (a lista de tipologias e as Variáveis que a conversa pergunta) é o da etapa com GERAR_LEVANTAMENTO;
 *   - o motor do CÁLCULO (as abas, as regras, as fórmulas da linha e o tempo) é o da etapa com CALCULAR_BARRAS — e a família SEM essa etapa
 *     só levanta: o levantamento sai gravado, sem barras, mão de obra ou preço (`levantamento-da-conversa.ts`);
 *   - a INSTRUÇÃO da etapa que fala com o modelo (GERAR_LEVANTAMENTO) vai ao prompt, só quando preenchida — "apenas a instrução da ETAPA
 *     CORRENTE, nunca a de todas"; a escrita numa etapa cujo executor não usa o modelo (CALCULAR_BARRAS) não tem efeito, e a conversa a anota.
 *
 * ══ UMA SÓ CONFERÊNCIA, UM SÓ VOCABULÁRIO ══
 *   A conferência é `conferirEtapasParaExecutar` (`atendimentos-ia-etapas.ts`), a mesma que a tela da base de conhecimento mostra: família sem
 *   tipo, sem etapas, etapa sem motor, ação fora da lista, ação SEM EXECUTOR (APANHAR, CONFIRMAR e ENVIAR existem no catálogo e não têm código:
 *   etapa com uma delas é erro nomeado, nunca ignorada), ação REPETIDA, e CÁLCULO SEM LEVANTAMENTO antes dele. A conferência por número que este
 *   arquivo tinha saiu: "duas listas de frases de falta para a mesma coisa é como elas se tornam divergentes". O fornecedor por categoria NÃO é
 *   conferido aqui (`categoriasSemFornecedor: null` = não conferido): o preço tem a sua própria conferência (`levantamento-da-conversa.ts`), e a De
 *   Paula tem cinco categorias sem fornecedor por desenho (31/10/2026) — conferir aqui a recusaria inteira.
 *   Ficam deste arquivo as faltas que precisam do banco: o motor arquivado, o motor sem conteúdo importado, e duas famílias-instância da MESMA
 *   família com etapas ou motores diferentes (dono do produto, 02/11/2026: não escolho). Nunca fallback, nunca "a primeira", nunca ler o motor
 *   por `tabela_id`. A falta de tabela de preço vigente é do preço e mora em `levantamento-da-conversa.ts`, com a mesma forma de frase.
 */
import { supabaseAdmin } from '@/supabase/admin'
import { fraseDaEtapaSemInstrucao, instrucaoEfetiva, lerInstrucoesDasFamilias } from './catalogo-de-agentes'
import type { FormatoDaFamilia } from './base-de-conhecimento'
import {
    ACAO_QUE_USA_O_MODELO, EXECUTOR_DA_ACAO, conferirEtapasParaExecutar, ehAcaoDaEtapa, etapaLida,
    type AcaoDaEtapa, type EtapaConferivel, type ExecutorDaEtapa,
} from '@/utils/atendimentos-ia-etapas'

// O cliente admin não tem os tipos destas tabelas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Linha = Record<string, any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabaseAdmin as any

export const SECAO_DAS_FAMILIAS = 'Base de conhecimento › Famílias'
export const SECAO_DAS_ETAPAS = 'Base de conhecimento › Etapas da família'
export const SECAO_DOS_MOTORES = 'Catálogo › Motores'
export const SECAO_DOS_FORNECEDORES = 'Catálogo › Fornecedores'

/** O padrão do dono do produto, 02/11/2026: "Falta de configuração — <o que falta>: verifique o catálogo em <seção>". */
export const fraseDeFalta = (oQueFalta: string, secao: string) => `Falta de configuração — ${oQueFalta}: verifique o catálogo em ${secao}.`

export const FRASE_SEM_FAMILIA = fraseDeFalta('a base de conhecimento da empresa não tem família', SECAO_DAS_FAMILIAS)
/** "a etapa 2 ("Relação de barras")": a etapa é dita pelo número E pelo nome do catálogo — nunca por um nome fixo no código. */
const etapaDita = (e: Pick<EtapaConferivel, 'numero' | 'rotulo'>) => `a etapa ${e.numero} ("${e.rotulo}")`
export const fraseDoMotorArquivado = (motor: string, familia: string, e: Pick<EtapaConferivel, 'numero' | 'rotulo'>) =>
    fraseDeFalta(`o motor ${motor}, d${etapaDita(e)} da família ${familia}, está arquivado`, SECAO_DOS_MOTORES)
export const fraseDoMotorSemConteudo = (motor: string, familia: string, e: Pick<EtapaConferivel, 'numero' | 'rotulo'>) =>
    fraseDeFalta(`o motor ${motor}, d${etapaDita(e)} da família ${familia}, não tem tipologias importadas`, SECAO_DOS_MOTORES)
/** A tabela da lista de tipologias não está no banco (a leitura volta com erro): recusa nomeada, como antes do PR D. */
export const FRASE_SEM_LISTA_DE_TIPOLOGIAS = 'Ainda não consigo escolher a tipologia: a lista de tipologias do motor, com a descrição de cada uma, ainda não foi carregada.'
export const fraseDosMotoresDivergentes = (familias: readonly string[], rotulo: string, acao: AcaoDaEtapa) =>
    fraseDeFalta(`as famílias ${familias.join(' e ')} (${rotulo}) apontam motores diferentes na etapa de ${ROTULO_CURTO_DA_ACAO[acao]}`, SECAO_DAS_ETAPAS)
/** Duas instâncias da mesma família com formatos diferentes (23/11/2026): o formato é da família, e não escolho qual vale. */
export const fraseDosFormatosDivergentes = (familias: readonly string[], rotulo: string) =>
    fraseDeFalta(`as famílias ${familias.join(' e ')} (${rotulo}) têm formatos diferentes (fabricação e revenda)`, SECAO_DAS_FAMILIAS)
/** O formato que o banco guardou, ou null: só FABRICACAO e REVENDA são formato (a CHECK diz o mesmo); o resto, inclusive ausente, é "não escolhido". */
export const formatoLido = (v: unknown): FormatoDaFamilia | null => (v === 'FABRICACAO' || v === 'REVENDA' ? v : null)
/** Duas instâncias da mesma família com mãos de obra diferentes (08/12/2026): a mão de obra é da família, e não escolho qual vale. */
export const fraseDasMaosDeObraDivergentes = (familias: readonly string[], rotulo: string) =>
    fraseDeFalta(`as famílias ${familias.join(' e ')} (${rotulo}) apontam mãos de obra produtivas diferentes`, SECAO_DAS_FAMILIAS)
/** A mão de obra que o banco guardou na família: um id, ou null (a principal; também a coluna ausente, antes da 20261208000400). */
export const maoDeObraLida = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
export const fraseDasEtapasDivergentes = (familias: readonly string[], rotulo: string) =>
    fraseDeFalta(`as famílias ${familias.join(' e ')} (${rotulo}) não declaram as mesmas etapas`, SECAO_DAS_ETAPAS)
const ROTULO_CURTO_DA_ACAO: Record<AcaoDaEtapa, string> = {
    APANHAR: 'apanhado', CONFIRMAR: 'confirmação', GERAR_LEVANTAMENTO: 'levantamento', CALCULAR_BARRAS: 'cálculo', ENVIAR: 'envio',
}

export type MotorDaEtapa = { id: string; nome: string }
/** Uma etapa da família como a conversa a executa: a ordem (o número), o item do catálogo, a ação, o executor dela e o motor. Todas conferidas. */
export type EtapaExecutavel = { numero: number; rotulo: string; acao: AcaoDaEtapa; executor: ExecutorDaEtapa; instrucao: string; motor: MotorDaEtapa }
/** A instrução da etapa corrente, como vai ao prompt: identificada pela etapa (número e nome do catálogo) e pela família. */
export type InstrucaoDaEtapa = { numero: number; rotulo: string; texto: string; familia: string }
/** Uma instrução escrita numa etapa cujo executor NÃO usa o modelo: sem efeito, e dita. */
export type InstrucaoSemEfeito = { numero: number; rotulo: string; acao: AcaoDaEtapa; caracteres: number }
/** Uma família da conta, com as etapas declaradas e o motor de cada papel. */
export type FonteDaFamilia = {
    /** A CHAVE do catálogo (a que o item de levantamento grava em `familia`). */
    familia: string
    /** O rótulo do catálogo ("PVC Wolf"): é como o vendedor a reconhece. */
    rotulo: string
    /** O fornecedor do motor do levantamento (o motor tem fornecedor): entra na pergunta "de qual é" quando há mais de uma família. */
    fornecedor: string
    /**
     * O id do fornecedor do motor do levantamento (15/12/2026): é por ele que se lê o organograma (`orcamentista_fornecedor_tipologia`) junto com a
     * lista de tipologias, na mesma onda. NULL = o motor não tem fornecedor gravado, e a lista sai sem caminho.
     */
    fornecedorId: string | null
    /** As etapas na ordem declarada, todas com executor e com motor. */
    etapas: EtapaExecutavel[]
    /** O motor da etapa com GERAR_LEVANTAMENTO. Sempre há uma: etapa sem executor é falta, e o cálculo exige um levantamento antes. */
    levantamento: MotorDaEtapa
    /** O motor da etapa com CALCULAR_BARRAS; null = a família só levanta, não calcula. */
    calculo: MotorDaEtapa | null
    /** A instrução da etapa que fala com o modelo, só quando preenchida. */
    instrucaoDoLevantamento: InstrucaoDaEtapa | null
    /**
     * A DESCRIÇÃO do item do catálogo da etapa que fala com o modelo (GERAR_LEVANTAMENTO; migração 20261120000001): o que ela entrega e o que
     * NÃO é dela. Só quando escrita; sem a coluna no banco, null.
     */
    descricaoDoLevantamento: InstrucaoDaEtapa | null
    /** As instruções sem efeito (escritas em etapas cujo executor não usa o modelo). */
    instrucoesSemEfeito: InstrucaoSemEfeito[]
    /**
     * O FORMATO da família (dono do produto, 23/11/2026; migração 20261123000001): FABRICACAO ou REVENDA. null = não escolhido — o cálculo recusa
     * nomeando a família, nunca assume a fabricação. A revenda não tem tempo de fabricação nem mão de obra: o preço é o do produto de revenda.
     */
    formato: FormatoDaFamilia | null
    /**
     * A MÃO DE OBRA PRODUTIVA da família (dono do produto, 08/12/2026): o id da vertente que fabrica, ou null = a principal. O custo por minuto da
     * vertente é a média dela no Hub dividida pelos minutos dela (Configurações → Equipe).
     */
    maoDeObraId: string | null
    /** A ordem da família no catálogo (0134): decide o fornecedor padrão entre as de revenda do mesmo código. */
    ordem: number
}
export type MotivoDaFalta = 'SEM_FAMILIA' | 'ETAPAS' | 'MOTOR_ARQUIVADO' | 'MOTOR_SEM_CONTEUDO' | 'MOTORES_DIVERGENTES' | 'FORMATOS_DIVERGENTES' | 'MAOS_DE_OBRA_DIVERGENTES' | 'SEM_LISTA_DE_TIPOLOGIAS' | 'SEM_INSTRUCAO'
export type MotoresDaConta = { ok: true; familias: FonteDaFamilia[] } | { ok: false; motivo: MotivoDaFalta; frase: string; detalhe: string }

async function ler(onde: string, p: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<Linha[]> {
    const { data, error } = await p
    if (error) throw new Error(`${onde}: ${error.message ?? error.code ?? 'erro'}`)
    return (data ?? []) as Linha[]
}

/**
 * As tipologias importadas do motor, contadas por `motor_id` — o que antes se contava por `tabela_id` (`tabelas-da-conta.ts`). A leitura
 * que volta com erro (a tabela ainda não está no banco) devolve o código do erro: quem chama recusa com nome, não lança.
 */
export async function contarTipologiasDoMotor(motorId: string): Promise<number | { erro: string }> {
    const { count, error } = await db().from('orcamentista_motor_tipologia_detalhe').select('motor_id', { count: 'exact', head: true }).eq('motor_id', motorId)
    if (error) return { erro: String(error.code ?? '-') }
    return count ?? 0
}

const porTexto = (a: string, b: string) => a.localeCompare(b, 'pt-BR')
const porNumero = (a: { numero: number }, b: { numero: number }) => a.numero - b.numero

/** O bloco da instrução da etapa corrente no `sistema()` do prompt: nenhuma linha sem instrução (quem chama só o inclui quando há). */
export const CABECALHO_DA_INSTRUCAO_DA_ETAPA =
    'INSTRUÇÃO DA ETAPA CORRENTE — escrita pelo consultor na etapa de levantamento da família; vale para este levantamento. '
    + 'Ela NÃO manda em número: preço, medida e quantidade só saem do cálculo do sistema; e as regras de NUNCA do prompt base valem acima dela.'
export function blocoDasInstrucoesDasEtapas(instrucoes: readonly InstrucaoDaEtapa[], variasFamilias: boolean): string[] {
    if (instrucoes.length === 0) return []
    return [CABECALHO_DA_INSTRUCAO_DA_ETAPA, ...instrucoes.flatMap((i) => [`[Etapa ${i.numero} — ${i.rotulo}${variasFamilias ? ` — família ${i.familia}` : ''}]`, i.texto])]
}

/**
 * Os itens do catálogo de etapas COM a descrição (20261120000001), numa leitura só; sem a coluna (a migração pendente: 42703/PGRST204), a
 * leitura de antes — a conversa segue sem a descrição, nunca para por ela.
 */
async function lerItensComDescricao(ids: readonly string[]): Promise<Linha[]> {
    const r = await db().from('orcamentista_etapa_catalogo').select('id, nome, acao, abas, descricao').in('id', ids)
    if (r.error && (r.error.code === '42703' || r.error.code === 'PGRST204')) {
        return ler('orcamentista_etapa_catalogo', db().from('orcamentista_etapa_catalogo').select('id, nome, acao, abas').in('id', ids))
    }
    return ler('orcamentista_etapa_catalogo', Promise.resolve(r))
}

/** O bloco da DESCRIÇÃO da etapa corrente (20261120000001): escrita no catálogo, vale para toda conta; nenhuma linha sem descrição. */
export const CABECALHO_DA_DESCRICAO_DA_ETAPA =
    'O QUE ESTA ETAPA ENTREGA E O QUE NÃO É DELA — escrito no catálogo de etapas da plataforma. Fique dentro dela: o que ela diz que não é '
    + 'desta etapa, não faça nem prometa.'
export function blocoDasDescricoesDasEtapas(descricoes: readonly InstrucaoDaEtapa[], variasFamilias: boolean): string[] {
    if (descricoes.length === 0) return []
    return [CABECALHO_DA_DESCRICAO_DA_ETAPA, ...juntarAsIguais(descricoes).flatMap((d) => [`[Etapa ${d.numero} — ${d.rotulo}${variasFamilias ? ` — ${d.familias.length > 1 ? 'famílias' : 'família'} ${d.familias.join(', ')}` : ''}]`, d.texto])]
}

/**
 * O TEXTO IGUAL VAI UMA VEZ (dono do produto, 21/12/2026: "otimizar os prompts [...] diminuindo o ruído de referência"): a descrição da etapa vem do
 * catálogo e é a mesma em toda família que a usa — medido no prompt de 21/12/2026, o mesmo parágrafo ia três vezes. A mesma etapa (número e
 * rótulo) com o mesmo texto vira uma entrada só, com as famílias juntas, na ordem em que apareceram.
 */
export function juntarAsIguais(xs: readonly InstrucaoDaEtapa[]): Array<InstrucaoDaEtapa & { familias: string[] }> {
    const porChave = new Map<string, InstrucaoDaEtapa & { familias: string[] }>()
    for (const x of xs) {
        const chave = `${x.numero}\u0000${x.rotulo}\u0000${x.texto}`
        const ja = porChave.get(chave)
        if (ja) { if (!ja.familias.includes(x.familia)) ja.familias.push(x.familia) } else porChave.set(chave, { ...x, familias: [x.familia] })
    }
    return [...porChave.values()]
}

/**
 * As famílias da conta, cada uma com as etapas declaradas conferidas e o motor de cada papel. Lê só dados da conta (`tenant_id`) e o catálogo
 * global (famílias, itens de etapa, motores). A primeira falta encontrada é a resposta, na ordem: família → a conferência das etapas
 * (`conferirEtapasParaExecutar`, família-instância por família-instância, pelo nome) → as instâncias da mesma família divergentes → o motor de
 * cada etapa (arquivado, conteúdo).
 */
/** As etapas das instâncias da empresa. A coluna `instrucao_origem` é da migração 20261204001300: antes dela, a leitura vai sem ela (42703). */
async function lerEtapasDaEmpresa(tenantId: string, materiaPrimaIds: string[]): Promise<Linha[]> {
    const q = (colunas: string) => db().from('orcamentista_familia_etapa').select(colunas).eq('tenant_id', tenantId).in('materia_prima_id', materiaPrimaIds)
    const primeira = await q('id, materia_prima_id, numero, etapa_catalogo_id, instrucao, instrucao_origem, motor_id')
    if (primeira.error && (primeira.error.code === '42703' || primeira.error.code === 'PGRST204' || /instrucao_origem/.test(primeira.error.message ?? ''))) {
        return ler('orcamentista_familia_etapa', q('id, materia_prima_id, numero, etapa_catalogo_id, instrucao, motor_id'))
    }
    return ler('orcamentista_familia_etapa', Promise.resolve(primeira))
}

export async function lerMotoresDaConta(tenantId: string): Promise<MotoresDaConta> {
    const instancias = (await ler('orcamentista_materia_prima', db().from('orcamentista_materia_prima').select('id, nome, familia, formato, mao_de_obra_id').eq('tenant_id', tenantId)))
        .filter((m) => typeof m.familia === 'string' && m.familia !== '')
        .sort((a, b) => porTexto(String(a.nome ?? ''), String(b.nome ?? '')) || porTexto(String(a.id), String(b.id)))
    if (instancias.length === 0) return { ok: false, motivo: 'SEM_FAMILIA', frase: FRASE_SEM_FAMILIA, detalhe: '' }

    const chaves = [...new Set(instancias.map((m) => String(m.familia)))]
    // o catálogo de famílias e TODAS as etapas das instâncias só dependem das instâncias: vão juntos (04/11/2026)
    const [catalogo, linhas, instrucoesDoCatalogo] = await Promise.all([
        ler('orcamentista_familia_catalogo', db().from('orcamentista_familia_catalogo').select('chave, rotulo, ordem').in('chave', chaves)),
        lerEtapasDaEmpresa(tenantId, instancias.map((m) => String(m.id))),
        // A INSTRUÇÃO DA ETAPA POR FAMÍLIA mora no catálogo (0135, 04/12/2026): a ordem de leitura é o texto da empresa (só se ela alterou) → o catálogo → falta
        lerInstrucoesDasFamilias(),
    ])
    // a instrução EFETIVA de cada etapa da empresa, pela ordem de leitura
    const instrucaoDoCatalogo = (familia: string, etapaCatalogoId: string) =>
        instrucoesDoCatalogo.find((x) => x.familia === familia && x.etapaCatalogoId === etapaCatalogoId)?.instrucao ?? null
    const instrucaoEfetivaDa = (m: Linha, e: EtapaConferivel) => instrucaoEfetiva(
        // linha SEM a marca (antes da migração 20261204001300): vale o texto da empresa, como era
        { instrucao: e.instrucao, origem: String(linhas.find((l) => String(l.id) === e.id)?.instrucao_origem ?? 'EMPRESA') },
        instrucaoDoCatalogo(String(m.familia), e.etapa_catalogo_id),
    )
    const rotuloDa = new Map(catalogo.map((f) => [String(f.chave), String(f.rotulo)]))
    const ordemDa = new Map(catalogo.map((f) => [String(f.chave), Number(f.ordem)]))
    const rotulo = (chave: string) => rotuloDa.get(chave) ?? chave
    const nomeDa = (m: Linha) => (typeof m.nome === 'string' && m.nome.trim() !== '' ? m.nome.trim() : rotulo(String(m.familia)))

    // o item do catálogo de cada etapa (nome, ação, abas) e os motores que as etapas apontam só dependem das etapas: vão juntos. O motor é
    // lido ANTES da conferência de propósito: a leitura que ela recusaria (etapa sem motor fica fora da lista) não custa nada, e a resposta
    // continua sendo a frase da conferência
    const idsDosItens = [...new Set(linhas.map((l) => String(l.etapa_catalogo_id)))]
    const idsDosMotores = [...new Set(linhas.map((l) => l.motor_id).filter((id): id is string => typeof id === 'string' && id !== ''))]
    const [itensLidos, motores] = await Promise.all([
        idsDosItens.length > 0 ? lerItensComDescricao(idsDosItens) : Promise.resolve([] as Linha[]),
        idsDosMotores.length > 0 ? ler('orcamentista_motor', db().from('orcamentista_motor').select('id, nome, fornecedor_id, arquivado_em').in('id', idsDosMotores)) : Promise.resolve([] as Linha[]),
    ])
    const itens = new Map<string, Linha>(itensLidos.map((c) => [String(c.id), c]))
    const etapasDe = (m: Linha): EtapaConferivel[] => linhas.filter((l) => String(l.materia_prima_id) === String(m.id)).map((l) => {
        // a FK (RESTRICT, NOT NULL) garante o item; se ele não vier, é erro — nunca uma etapa sem nome
        const item = itens.get(String(l.etapa_catalogo_id))
        if (!item) throw new Error(`orcamentista_familia_etapa: a etapa ${String(l.numero)} aponta o item ${String(l.etapa_catalogo_id)}, que o catálogo de etapas não devolveu`)
        return etapaLida(l, item)
    }).sort(porNumero)

    // 1. a conferência de cada família-instância: A conferência, a mesma da tela (o fornecedor por categoria fica para o preço)
    const conferidas = new Map<string, EtapaConferivel[]>()
    for (const m of instancias) {
        const etapas = etapasDe(m)
        const r = conferirEtapasParaExecutar(etapas, { nome: nomeDa(m), familia: String(m.familia), categoriasSemFornecedor: null })
        if (r.ok === false) return { ok: false, motivo: 'ETAPAS', frase: r.erros.join('\n'), detalhe: `materia_prima=${m.id} erros=${r.erros.length}` }
        conferidas.set(String(m.id), etapas)
    }
    // 2. a mesma família em duas instâncias declara as MESMAS etapas (ação → motor); senão, não escolho
    for (const chave of chaves) {
        const dela = instancias.filter((m) => String(m.familia) === chave)
        if (dela.length < 2) continue
        const mapaDe = (m: Linha) => new Map(conferidas.get(String(m.id))!.map((e) => [e.acao, String(e.motor_id)]))
        const primeiro = mapaDe(dela[0])
        for (const m of dela.slice(1)) {
            const outro = mapaDe(m)
            const acoes = [...new Set([...primeiro.keys(), ...outro.keys()])].sort()
            if (acoes.some((a) => !primeiro.has(a) || !outro.has(a))) {
                return { ok: false, motivo: 'MOTORES_DIVERGENTES', frase: fraseDasEtapasDivergentes(dela.map(nomeDa), rotulo(chave)), detalhe: `familia=${chave}` }
            }
            const diferente = acoes.find((a) => primeiro.get(a) !== outro.get(a))
            if (diferente !== undefined && ehAcaoDaEtapa(diferente)) {
                return { ok: false, motivo: 'MOTORES_DIVERGENTES', frase: fraseDosMotoresDivergentes(dela.map(nomeDa), rotulo(chave), diferente), detalhe: `familia=${chave} acao=${diferente}` }
            }
        }
    }
    // 2b. a mesma família em duas instâncias tem o MESMO formato (23/11/2026); o não escolhido conta como um formato a mais
    for (const chave of chaves) {
        const dela = instancias.filter((m) => String(m.familia) === chave)
        if (new Set(dela.map((m) => formatoLido(m.formato))).size > 1) {
            return { ok: false, motivo: 'FORMATOS_DIVERGENTES', frase: fraseDosFormatosDivergentes(dela.map(nomeDa), rotulo(chave)), detalhe: `familia=${chave}` }
        }
        // 2c. e a MESMA mão de obra produtiva (08/12/2026); a principal (nulo) conta como uma
        if (new Set(dela.map((m) => maoDeObraLida(m.mao_de_obra_id))).size > 1) {
            return { ok: false, motivo: 'MAOS_DE_OBRA_DIVERGENTES', frase: fraseDasMaosDeObraDivergentes(dela.map(nomeDa), rotulo(chave)), detalhe: `familia=${chave}` }
        }
    }
    // 3. os motores: não arquivados e com conteúdo importado por motor_id. A contagem de cada motor e os fornecedores deles só dependem dos
    // motores lidos: vão juntos (04/11/2026); a ordem das RECUSAS continua a de antes (instância a instância, etapa a etapa)
    const motorDe = new Map(motores.map((x) => [String(x.id), x]))
    const fIds = [...new Set(motores.map((x) => String(x.fornecedor_id ?? '')).filter((x) => x !== ''))]
    const [contagens, fornecedores] = await Promise.all([
        Promise.all(idsDosMotores.map(async (id) => [id, await contarTipologiasDoMotor(id)] as const)),
        fIds.length ? ler('orcamentista_fornecedor', db().from('orcamentista_fornecedor').select('id, nome').in('id', fIds)) : Promise.resolve([] as Linha[]),
    ])
    const conteudo = new Map<string, number | { erro: string }>(contagens)
    for (const m of instancias) {
        for (const e of conferidas.get(String(m.id))!) {
            const id = String(e.motor_id)
            const motor = motorDe.get(id)
            const nomeDoMotor = String(motor?.nome ?? id)
            if (!motor) throw new Error(`orcamentista_motor: o motor ${id} da etapa ${e.numero} não veio`)
            if (motor.arquivado_em != null) return { ok: false, motivo: 'MOTOR_ARQUIVADO', frase: fraseDoMotorArquivado(nomeDoMotor, nomeDa(m), e), detalhe: `motor=${id}` }
            const tipologias = conteudo.get(id)
            if (tipologias === undefined) throw new Error(`orcamentista_motor_tipologia_detalhe: a contagem do motor ${id} não veio`)
            if (typeof tipologias === 'object') return { ok: false, motivo: 'SEM_LISTA_DE_TIPOLOGIAS', frase: FRASE_SEM_LISTA_DE_TIPOLOGIAS, detalhe: `codigo=${tipologias.erro}` }
            if (tipologias === 0) return { ok: false, motivo: 'MOTOR_SEM_CONTEUDO', frase: fraseDoMotorSemConteudo(nomeDoMotor, nomeDa(m), e), detalhe: `motor=${id}` }
        }
    }

    // a etapa que fala com o modelo e não tem instrução (nem da empresa alterada, nem do catálogo): falta nomeada, nunca prompt pela metade
    for (const m of instancias) {
        for (const e of conferidas.get(String(m.id))!) {
            if (e.acao === ACAO_QUE_USA_O_MODELO && instrucaoEfetivaDa(m, e).fonte === 'NENHUMA') {
                return { ok: false, motivo: 'SEM_INSTRUCAO', frase: fraseDaEtapaSemInstrucao(e.numero, e.rotulo, rotulo(String(m.familia))), detalhe: `materia_prima=${m.id} etapa=${e.numero}` }
            }
        }
    }

    const nomeDoFornecedor = new Map(fornecedores.map((f) => [String(f.id), String(f.nome ?? '').trim()]))
    const familias: FonteDaFamilia[] = chaves.map((chave) => {
        const m = instancias.find((x) => String(x.familia) === chave)!
        const etapas: EtapaExecutavel[] = conferidas.get(String(m.id))!.map((e) => {
            // a conferência garantiu a ação da lista, com executor, e o motor
            const acao = e.acao as AcaoDaEtapa
            const x = motorDe.get(String(e.motor_id))!
            return { numero: e.numero, rotulo: e.rotulo, acao, executor: EXECUTOR_DA_ACAO[acao]!, instrucao: instrucaoEfetivaDa(m, e).texto, motor: { id: String(x.id), nome: String(x.nome) } }
        })
        const doLevantamento = etapas.find((e) => e.executor === 'levantamento')!
        const doCalculo = etapas.find((e) => e.executor === 'calculo') ?? null
        const comInstrucao = etapas.filter((e) => e.instrucao !== '')
        // a descrição do item do catálogo da etapa que fala com o modelo, quando escrita
        const descricaoDa = (e: EtapaExecutavel): InstrucaoDaEtapa | null => {
            const itemId = conferidas.get(String(m.id))!.find((x) => x.numero === e.numero)?.etapa_catalogo_id
            const d = itemId === undefined ? undefined : itens.get(String(itemId))?.descricao
            return typeof d === 'string' && d.trim() !== '' ? { numero: e.numero, rotulo: e.rotulo, texto: d.trim(), familia: rotulo(chave) } : null
        }
        const corrente = comInstrucao.find((e) => e.acao === ACAO_QUE_USA_O_MODELO) ?? null
        return {
            familia: chave, rotulo: rotulo(chave),
            fornecedor: nomeDoFornecedor.get(String(motorDe.get(doLevantamento.motor.id)!.fornecedor_id ?? '')) || '(fornecedor sem nome)',
            fornecedorId: String(motorDe.get(doLevantamento.motor.id)!.fornecedor_id ?? '') || null,
            etapas, levantamento: doLevantamento.motor, calculo: doCalculo === null ? null : doCalculo.motor,
            instrucaoDoLevantamento: corrente === null ? null : { numero: corrente.numero, rotulo: corrente.rotulo, texto: corrente.instrucao, familia: rotulo(chave) },
            descricaoDoLevantamento: descricaoDa(doLevantamento),
            instrucoesSemEfeito: comInstrucao.filter((e) => e.acao !== ACAO_QUE_USA_O_MODELO).map((e) => ({ numero: e.numero, rotulo: e.rotulo, acao: e.acao, caracteres: [...e.instrucao].length })),
            formato: formatoLido(m.formato), maoDeObraId: maoDeObraLida(m.mao_de_obra_id), ordem: ordemDa.get(chave) ?? Number.MAX_SAFE_INTEGER,
        }
    }).sort((a, b) => porTexto(a.rotulo, b.rotulo))
    return { ok: true, familias }
}
