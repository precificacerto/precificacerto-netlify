/**
 * Atendimentos I.A. — a BASE DE CONHECIMENTO: os campos, os domínios, a leitura do corpo e o
 * EFETIVO. Funções puras: não leem banco nem rede. As rotas estão em
 * `src/pages/api/super-admin/base-de-conhecimento/`; a gravação, nas funções da migração
 * `20261023000001`.
 *
 * ══ AUSENTE × NULL × FALSE — os três estados do corpo, e nenhum colapsa ══
 *   - chave AUSENTE no JSON  → não mexer (a função faz `antes || corpo`);
 *   - chave com NULL         → limpar. Na base da empresa, isso é VOLTAR A HERDAR o padrão do nicho;
 *   - chave com FALSE        → gravar false ("esta casa expressamente não usa").
 * O parser JSON do Next preserva os três: a chave ausente não aparece em `Object.keys`, a com null
 * aparece com `null`. Nada aqui troca `null` por default nem descarta chave com valor falsy.
 *
 * ══ OS DOMÍNIOS são os dos CHECK do banco ══
 * Validados ANTES de gravar, para o erro chegar NOMEADO (`campo` + `mensagem`) e não como violação
 * de constraint. A fonte das tabelas é a migração `20261022000004`; o portão
 * `base-de-conhecimento-rotas.test.ts` confere que `CAMPOS_DE_ESQUADRIAS` tem exatamente as colunas
 * de lá (`copia-divergente.md`).
 *
 * Portões: `base-de-conhecimento-rotas.test.ts` (rotas) e `scripts/harness/base-de-conhecimento/`
 * (as funções, num Postgres real).
 */

export type Dominio =
    | { tipo: 'texto' }
    | { tipo: 'textos' }
    | { tipo: 'booleano' }
    | { tipo: 'inteiro'; positivo: boolean }
    | { tipo: 'mapaDeTexto' }
    | { tipo: 'numero'; minimo: number; maximo: number | null }
    | { tipo: 'opcao'; opcoes: readonly string[] }

const TEXTO: Dominio = { tipo: 'texto' }
const BOOLEANO: Dominio = { tipo: 'booleano' }
const MM_POSITIVO: Dominio = { tipo: 'inteiro', positivo: true }
const INTEIRO: Dominio = { tipo: 'inteiro', positivo: false }
const NAO_NEGATIVO: Dominio = { tipo: 'numero', minimo: 0, maximo: null }
const PERCENTUAL_0_A_100: Dominio = { tipo: 'numero', minimo: 0, maximo: 100 }

/** As colunas de configuração de `orcamentista_esquadrias_base` e `_padrao`, na ordem da tabela. */
export const CAMPOS_DE_ESQUADRIAS: Readonly<Record<string, Dominio>> = {
    fornecedor_perfil: TEXTO,
    linha_perfil: TEXTO,
    cor_perfil_predominante: TEXTO,
    cores_perfil: { tipo: 'textos' },
    vidro_predominante: TEXTO,
    vidros: { tipo: 'textos' },
    usa_arremate_interno: BOOLEANO,
    guarnicao_interna: TEXTO,
    guarnicao_interna_mm: MM_POSITIVO,
    usa_arremate_externo: BOOLEANO,
    guarnicao_externa: TEXTO,
    guarnicao_externa_mm: MM_POSITIVO,
    montagem_arremate_externo: TEXTO,
    medida_arremate_externo: TEXTO,
    usa_contramarco: BOOLEANO,
    cor_acessorio_por_perfil: { tipo: 'mapaDeTexto' },
    regiao_litoranea: BOOLEANO,
    modelo_interlock: TEXTO,
    fechamento_folha_interna: TEXTO,
    fechamento_folha_externa: TEXTO,
    macaneta_sem_chave: TEXTO,
    solda: TEXTO,
    vedacao: TEXTO,
    folga_instalacao_x: INTEIRO,
    folga_instalacao_y: INTEIRO,
    barra_mm: MM_POSITIVO,
    serra_mm: MM_POSITIVO,
}

export const MODOS_DO_ADICIONAL = ['NAO_COBRA', 'VALOR', 'PERCENTUAL'] as const

/** As colunas de `orcamentista_base_conhecimento`: frete e instalação, em qualquer nicho. */
export const CAMPOS_DOS_ADICIONAIS: Readonly<Record<string, Dominio>> = {
    frete_modo: { tipo: 'opcao', opcoes: MODOS_DO_ADICIONAL },
    frete_valor: NAO_NEGATIVO,
    frete_percentual: NAO_NEGATIVO,
    frete_base: { tipo: 'opcao', opcoes: ['VALOR_POS_DESCONTO', 'CUSTO_DO_FRETE'] },
    instalacao_modo: { tipo: 'opcao', opcoes: MODOS_DO_ADICIONAL },
    instalacao_valor: NAO_NEGATIVO,
    instalacao_percentual: NAO_NEGATIVO,
    instalacao_base: { tipo: 'opcao', opcoes: ['VALOR_POS_DESCONTO', 'CUSTO_DA_INSTALACAO'] },
}

const CAMPOS_DO_AMBIENTE: Readonly<Record<string, Dominio>> = { ambiente: TEXTO, vidro_padrao: TEXTO, tipologia_usual: TEXTO }

const CAMPOS_DO_VENDEDOR: Readonly<Record<string, Dominio>> = {
    employee_id: TEXTO,
    comissao_percentual: PERCENTUAL_0_A_100,
    comissao_modo: { tipo: 'opcao', opcoes: ['PROPORCIONAL', 'CONGELADA'] },
    reserva_tecnica_percentual: PERCENTUAL_0_A_100,
    lucro_projetado_percentual: PERCENTUAL_0_A_100,
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const INT4_MIN = -2147483648
const INT4_MAX = 2147483647

/**
 * O nicho que tem esquadrias. O schema não impede padrão de esquadrias num nicho de outra natureza
 * (um CHECK não lê outra tabela) — limite aceito pelo dono do produto, 22/10/2026, que fica COM A
 * ROTA. A identificação é pelo par (modelo, nome) de `orcamentista_nicho`: renomear o nicho
 * Esquadrias no catálogo muda o que esta função reconhece. Por isso a rota procura no catálogo
 * inteiro e NOMEIA a falha quando nenhum ou mais de um casa (`exigirNichoDasEsquadrias`).
 */
export const NICHO_DAS_ESQUADRIAS = { modelo: 'FABRICACAO', nome: 'Esquadrias' } as const
export function ehNichoDasEsquadrias(nicho: { modelo?: unknown; nome?: unknown } | null | undefined): boolean {
    return !!nicho && nicho.modelo === NICHO_DAS_ESQUADRIAS.modelo
        && typeof nicho.nome === 'string' && nicho.nome.trim().toLowerCase() === NICHO_DAS_ESQUADRIAS.nome.toLowerCase()
}

// ── A LEITURA DO CORPO ─────────────────────────────────────────────────────────────────────
export type ErroNomeado = { campo: string; mensagem: string }
type Leitura<T> = { valor: T | null; erros: ErroNomeado[] }

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** O valor normalizado, ou a mensagem do que está errado. NULL não passa por aqui: é sempre "limpar". */
function lerValor(d: Dominio, v: unknown): { ok: true; valor: unknown } | { ok: false; mensagem: string } {
    switch (d.tipo) {
        case 'texto':
            return typeof v === 'string' && v.trim() !== '' ? { ok: true, valor: v.trim() } : { ok: false, mensagem: 'tem de ser um texto preenchido (para limpar, envie null)' }
        case 'textos':
            return Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim() !== '')
                ? { ok: true, valor: (v as string[]).map((x) => x.trim()) }
                : { ok: false, mensagem: 'tem de ser uma lista de textos preenchidos' }
        case 'booleano':
            return typeof v === 'boolean' ? { ok: true, valor: v } : { ok: false, mensagem: 'tem de ser true ou false' }
        case 'inteiro':
            if (typeof v !== 'number' || !Number.isInteger(v) || v < INT4_MIN || v > INT4_MAX) return { ok: false, mensagem: 'tem de ser um número inteiro' }
            return d.positivo && v <= 0 ? { ok: false, mensagem: 'tem de ser maior que zero' } : { ok: true, valor: v }
        case 'numero':
            if (typeof v !== 'number' || !Number.isFinite(v)) return { ok: false, mensagem: 'tem de ser um número' }
            if (v < d.minimo) return { ok: false, mensagem: `não pode ser menor que ${d.minimo}` }
            return d.maximo !== null && v > d.maximo ? { ok: false, mensagem: `não pode ser maior que ${d.maximo}` } : { ok: true, valor: v }
        case 'mapaDeTexto':
            return ehObjeto(v) && Object.entries(v).every(([k, x]) => k.trim() !== '' && typeof x === 'string' && x.trim() !== '')
                ? { ok: true, valor: v }
                : { ok: false, mensagem: 'tem de ser um mapa de texto para texto, ex.: {"branco":"branco"}' }
        case 'opcao':
            return typeof v === 'string' && d.opcoes.includes(v) ? { ok: true, valor: v } : { ok: false, mensagem: `tem de ser um destes: ${d.opcoes.join(', ')}` }
    }
}

/**
 * Lê um objeto de campos preservando os três estados: só as chaves PRESENTES saem no resultado;
 * a com null sai null; o resto sai normalizado. Chave fora de `campos` é erro nomeado.
 */
export function lerCampos(bruto: unknown, campos: Readonly<Record<string, Dominio>>, prefixo: string, obrigatorios: readonly string[] = []): Leitura<Record<string, unknown>> {
    if (!ehObjeto(bruto)) return { valor: null, erros: [{ campo: prefixo, mensagem: 'tem de ser um objeto' }] }
    const erros: ErroNomeado[] = []
    const valor: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(bruto)) {
        const d = campos[k]
        if (!d) { erros.push({ campo: `${prefixo}.${k}`, mensagem: 'campo desconhecido' }); continue }
        if (v === null) {
            if (obrigatorios.includes(k)) erros.push({ campo: `${prefixo}.${k}`, mensagem: 'é obrigatório' })
            else valor[k] = null
            continue
        }
        const lido = lerValor(d, v)
        if (lido.ok === true) valor[k] = lido.valor
        else erros.push({ campo: `${prefixo}.${k}`, mensagem: (lido as { mensagem: string }).mensagem })
    }
    for (const k of obrigatorios) if (!(k in bruto)) erros.push({ campo: `${prefixo}.${k}`, mensagem: 'é obrigatório' })
    return { valor, erros }
}

/** A coerência de frete e instalação, sobre o estado RESULTANTE (o que já estava + o corpo). */
export function errosDeCoerenciaDosAdicionais(estado: Record<string, unknown>, prefixo = 'adicionais'): ErroNomeado[] {
    const erros: ErroNomeado[] = []
    for (const x of ['frete', 'instalacao']) {
        const modo = estado[`${x}_modo`] ?? null
        const tem = (c: string) => estado[`${x}_${c}`] !== null && estado[`${x}_${c}`] !== undefined
        const exige = (c: string, quer: boolean, porque: string) => {
            if (tem(c) !== quer) erros.push({ campo: `${prefixo}.${x}_${c}`, mensagem: quer ? `é obrigatório ${porque}` : `tem de ser nulo ${porque}` })
        }
        if (modo === 'VALOR') {
            exige('valor', true, 'com modo VALOR'); exige('percentual', false, 'com modo VALOR'); exige('base', false, 'com modo VALOR')
        } else if (modo === 'PERCENTUAL') {
            exige('percentual', true, 'com modo PERCENTUAL'); exige('base', true, 'com modo PERCENTUAL'); exige('valor', false, 'com modo PERCENTUAL')
        } else {
            const porque = modo === 'NAO_COBRA' ? 'com modo NAO_COBRA' : 'sem modo'
            exige('valor', false, porque); exige('percentual', false, porque); exige('base', false, porque)
        }
    }
    return erros
}

/** O corpo do PUT da base da empresa: `{ esquadrias?, adicionais? }`, ao menos um, nenhum vazio. */
export function lerCorpoDaBase(corpo: unknown): { esquadrias: Record<string, unknown> | null; adicionais: Record<string, unknown> | null; erros: ErroNomeado[] } {
    if (!ehObjeto(corpo)) return { esquadrias: null, adicionais: null, erros: [{ campo: 'corpo', mensagem: 'tem de ser um objeto' }] }
    const erros: ErroNomeado[] = []
    for (const k of Object.keys(corpo)) if (k !== 'esquadrias' && k !== 'adicionais') erros.push({ campo: k, mensagem: 'campo desconhecido' })
    if (!('esquadrias' in corpo) && !('adicionais' in corpo)) erros.push({ campo: 'corpo', mensagem: 'envie esquadrias e/ou adicionais' })
    const ler = (k: 'esquadrias' | 'adicionais', campos: Readonly<Record<string, Dominio>>) => {
        if (!(k in corpo)) return null
        const lido = lerCampos(corpo[k], campos, k)
        erros.push(...lido.erros)
        if (lido.valor && Object.keys(lido.valor).length === 0 && lido.erros.length === 0) erros.push({ campo: k, mensagem: 'está vazio' })
        return lido.valor
    }
    const esquadrias = ler('esquadrias', CAMPOS_DE_ESQUADRIAS)
    const adicionais = ler('adicionais', CAMPOS_DOS_ADICIONAIS)
    return { esquadrias, adicionais, erros }
}

/** O corpo do PUT do padrão do nicho: `{ esquadrias }`. */
export function lerCorpoDoPadrao(corpo: unknown): { esquadrias: Record<string, unknown> | null; erros: ErroNomeado[] } {
    if (!ehObjeto(corpo)) return { esquadrias: null, erros: [{ campo: 'corpo', mensagem: 'tem de ser um objeto' }] }
    const erros: ErroNomeado[] = Object.keys(corpo).filter((k) => k !== 'esquadrias').map((k) => ({ campo: k, mensagem: 'campo desconhecido' }))
    if (!('esquadrias' in corpo)) return { esquadrias: null, erros: [...erros, { campo: 'esquadrias', mensagem: 'é obrigatório' }] }
    const lido = lerCampos(corpo.esquadrias, CAMPOS_DE_ESQUADRIAS, 'esquadrias')
    erros.push(...lido.erros)
    if (lido.valor && Object.keys(lido.valor).length === 0 && lido.erros.length === 0) erros.push({ campo: 'esquadrias', mensagem: 'está vazio' })
    return { esquadrias: lido.valor, erros }
}

/** Uma lista é o ESTADO inteiro: item que não vier sai. Dentro do item, ausente × null × false como sempre. */
function lerLista(corpo: unknown, chave: string, campos: Readonly<Record<string, Dominio>>, chaveDoItem: string, validarChave?: (v: unknown) => string | null) {
    if (!ehObjeto(corpo)) return { lista: null, erros: [{ campo: 'corpo', mensagem: 'tem de ser um objeto' }] }
    const erros: ErroNomeado[] = Object.keys(corpo).filter((k) => k !== chave).map((k) => ({ campo: k, mensagem: 'campo desconhecido' }))
    const bruta = corpo[chave]
    if (!Array.isArray(bruta)) return { lista: null, erros: [...erros, { campo: chave, mensagem: 'tem de ser uma lista' }] }
    const lista: Record<string, unknown>[] = []
    const vistos = new Set<string>()
    bruta.forEach((item, i) => {
        const prefixo = `${chave}[${i}]`
        const lido = lerCampos(item, campos, prefixo, [chaveDoItem])
        erros.push(...lido.erros)
        if (!lido.valor) return
        const k = lido.valor[chaveDoItem]
        if (typeof k === 'string') {
            const problema = validarChave ? validarChave(k) : null
            if (problema) erros.push({ campo: `${prefixo}.${chaveDoItem}`, mensagem: problema })
            else if (vistos.has(k.toLowerCase())) erros.push({ campo: `${prefixo}.${chaveDoItem}`, mensagem: 'repetido na lista' })
            vistos.add(k.toLowerCase())
        }
        lista.push(lido.valor)
    })
    return { lista, erros }
}

/**
 * A MARCA DA EMPRESA (dono do produto, 16/11/2026): a logo que o cabeçalho do arquivo do orçamento já desenha e que
 * nenhuma tela gravava. Um data URL de PNG ou JPEG, ou null para limpar; vazio e só-espaço contam como null.
 *
 * O limite de 400.000 caracteres (~300 KB de imagem) é o mesmo da função `superadmin_gravar_marca_da_empresa`: a
 * recusa aqui é a frase que o usuário lê antes de subir, e a do banco é a que não deixa passar por outro caminho.
 */
export const LIMITE_DA_MARCA = 400_000
export const FORMA_DA_MARCA = /^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/]+={0,2}$/i
export const fraseDaMarcaForaDoFormato = 'a marca tem de ser uma imagem PNG ou JPEG'
export const fraseDaMarcaGrande = (n: number) =>
    `a marca tem ${Math.round(n / 1000)} mil caracteres, acima do limite de ${Math.round(LIMITE_DA_MARCA / 1000)} mil (cerca de 300 KB de imagem)`

export function lerCorpoDaMarca(corpo: unknown): { erros: ErroNomeado[]; logo: string | null } {
    const c = (corpo ?? {}) as Record<string, unknown>
    if (!('logo' in c)) return { erros: [{ campo: 'logo', mensagem: 'obrigatório: a marca, ou null para limpar' }], logo: null }
    const v = c.logo
    if (v === null) return { erros: [], logo: null }
    if (typeof v !== 'string') return { erros: [{ campo: 'logo', mensagem: 'tem de ser texto (o data URL da imagem) ou null' }], logo: null }
    const aparado = v.trim()
    if (aparado === '') return { erros: [], logo: null }
    if (!FORMA_DA_MARCA.test(aparado)) return { erros: [{ campo: 'logo', mensagem: fraseDaMarcaForaDoFormato }], logo: null }
    if (aparado.length > LIMITE_DA_MARCA) return { erros: [{ campo: 'logo', mensagem: fraseDaMarcaGrande(aparado.length) }], logo: null }
    return { erros: [], logo: aparado }
}

/**
 * AS OBSERVAÇÕES DO ORÇAMENTO (dono do produto, 16/11/2026): o texto fixo da empresa que o bloco "OBSERVAÇÕES" do
 * arquivo imprime — prazos, validade, exclusões. Ele mandou como modelo o orçamento 1154 da De Paula e pediu ênfase
 * nesse quesito; perguntado de onde o texto deve vir, escolheu a BASE DE CONHECIMENTO DA EMPRESA.
 *
 * Texto, ou null para limpar; vazio e só-espaço contam como null (`ausente-vs-falso.md`). O limite de 3.000
 * caracteres é o mesmo da função `superadmin_gravar_observacoes_do_orcamento`: a recusa aqui é a frase que o
 * usuário lê antes de salvar, e a do banco é a que não deixa passar por outro caminho.
 */
export const LIMITE_DAS_OBSERVACOES = 3000
export const fraseDasObservacoesGrandes = (n: number) =>
    `as observações têm ${n} caracteres, acima do limite de ${LIMITE_DAS_OBSERVACOES}`

export function lerCorpoDasObservacoes(corpo: unknown): { erros: ErroNomeado[]; observacoes: string | null } {
    const c = (corpo ?? {}) as Record<string, unknown>
    if (!('observacoes' in c)) return { erros: [{ campo: 'observacoes', mensagem: 'obrigatório: o texto, ou null para limpar' }], observacoes: null }
    const v = c.observacoes
    if (v === null) return { erros: [], observacoes: null }
    if (typeof v !== 'string') return { erros: [{ campo: 'observacoes', mensagem: 'tem de ser texto ou null' }], observacoes: null }
    const aparado = v.trim()
    if (aparado === '') return { erros: [], observacoes: null }
    if (aparado.length > LIMITE_DAS_OBSERVACOES) return { erros: [{ campo: 'observacoes', mensagem: fraseDasObservacoesGrandes(aparado.length) }], observacoes: null }
    return { erros: [], observacoes: aparado }
}

export function lerCorpoDosAmbientes(corpo: unknown) {
    return lerLista(corpo, 'ambientes', CAMPOS_DO_AMBIENTE, 'ambiente')
}

export function lerCorpoDosVendedores(corpo: unknown) {
    return lerLista(corpo, 'vendedores', CAMPOS_DO_VENDEDOR, 'employee_id', (v) => (typeof v === 'string' && UUID.test(v) ? null : 'tem de ser o id (uuid) de um funcionário'))
}

// ── O EFETIVO ──────────────────────────────────────────────────────────────────────────────
export type Origem = 'empresa' | 'nicho' | 'sem valor'
export type Efetivo = Record<string, { valor: unknown; origem: Origem }>

/**
 * COALESCE(empresa, nicho), campo a campo, com a ORIGEM. `false` da empresa é decisão e vence o
 * `true` do nicho; só NULL (ou linha inexistente) herda.
 */
export function efetivoDasEsquadrias(empresa: Record<string, unknown> | null, nicho: Record<string, unknown> | null): Efetivo {
    const efetivo: Efetivo = {}
    for (const c of Object.keys(CAMPOS_DE_ESQUADRIAS)) {
        const e = empresa ? empresa[c] : null
        const n = nicho ? nicho[c] : null
        if (e !== null && e !== undefined) efetivo[c] = { valor: e, origem: 'empresa' }
        else if (n !== null && n !== undefined) efetivo[c] = { valor: n, origem: 'nicho' }
        else efetivo[c] = { valor: null, origem: 'sem valor' }
    }
    return efetivo
}

// ── OS TRÊS NÍVEIS — o corpo é um ENVELOPE, e o conteúdo é da função ─────────────────────────
/**
 * O corpo das rotas dos três níveis: um objeto com UMA chave, e só ela. O VALOR vai à função como
 * veio — a rota não revalida o que a função valida (tipo, catálogo, ordem, principal, nicho), e não
 * tira nem acrescenta nada: null, false e ausente chegam à função intactos.
 *
 * O que a rota recusa é só o ENVELOPE: chave a mais, chave a menos, e `por` — o autor é o usuário
 * da SESSÃO, e um `por` no corpo é erro, não dado.
 */
export function lerEnvelope(corpo: unknown, chave: string): { valor: unknown; erros: ErroNomeado[] } {
    if (!ehObjeto(corpo)) return { valor: null, erros: [{ campo: 'corpo', mensagem: 'tem de ser um objeto' }] }
    const erros: ErroNomeado[] = Object.keys(corpo).filter((k) => k !== chave).map((k) => (k === 'por'
        ? { campo: 'por', mensagem: 'o autor é o usuário da sessão: `por` no corpo não é aceito' }
        : { campo: k, mensagem: 'campo desconhecido' }))
    if (!(chave in corpo)) erros.push({ campo: chave, mensagem: 'obrigatório' })
    return { valor: erros.length === 0 ? corpo[chave] : null, erros }
}

/** O corpo de um DELETE: vazio. Qualquer chave é erro nomeado — `por` com a mensagem dele. */
export function errosDoCorpoVazio(corpo: unknown): ErroNomeado[] {
    if (corpo === undefined || corpo === null || corpo === '') return []
    if (!ehObjeto(corpo)) return [{ campo: 'corpo', mensagem: 'tem de ser vazio' }]
    return Object.keys(corpo).map((k) => (k === 'por'
        ? { campo: 'por', mensagem: 'o autor é o usuário da sessão: `por` no corpo não é aceito' }
        : { campo: k, mensagem: 'campo desconhecido: este pedido não tem corpo' }))
}

/** O nome (o título da família na tela) tem de 1 a 80 caracteres: o mesmo limite que a função do banco confere. */
export const LIMITE_DO_NOME_DA_MATERIA_PRIMA = 80

/**
 * O corpo do PUT /nome-da-materia-prima: `{ materia_prima: uuid, nome: texto }`. O título da família é DIGITADO pelo consultor
 * (dono do produto, 27/10/2026) e é o `nome` da matéria-prima; a função confere de novo (1 a 80 caracteres, sem repetir outro nome da
 * mesma empresa). Aqui só o formato: campo a mais é erro, e o autor é o da sessão (`por` não é aceito).
 */
export function lerCorpoDoNomeDaMateriaPrima(corpo: unknown): { materia_prima: string; nome: string; erros: ErroNomeado[] } {
    const b = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null
    if (!b) return { materia_prima: '', nome: '', erros: [{ campo: 'corpo', mensagem: 'o corpo é { materia_prima, nome }' }] }
    const erros: ErroNomeado[] = Object.keys(b).filter((k) => k !== 'materia_prima' && k !== 'nome').map((k) => (k === 'por'
        ? { campo: 'por', mensagem: 'o autor é o usuário da sessão: `por` no corpo não é aceito' }
        : { campo: k, mensagem: 'campo desconhecido (só materia_prima e nome)' }))
    if (typeof b.materia_prima !== 'string' || !UUID.test(b.materia_prima)) erros.push({ campo: 'materia_prima', mensagem: 'obrigatório: o id da matéria-prima' })
    const nome = typeof b.nome === 'string' ? b.nome.trim() : ''
    if (typeof b.nome !== 'string') erros.push({ campo: 'nome', mensagem: 'obrigatório: o nome é um texto' })
    else if (nome === '') erros.push({ campo: 'nome', mensagem: 'o nome não pode ficar vazio' })
    else if ([...nome].length > LIMITE_DO_NOME_DA_MATERIA_PRIMA) erros.push({ campo: 'nome', mensagem: `o nome passa de ${LIMITE_DO_NOME_DA_MATERIA_PRIMA} caracteres` })
    return { materia_prima: typeof b.materia_prima === 'string' ? b.materia_prima : '', nome, erros }
}

/**
 * O corpo do PUT /familia-da-materia-prima: `{ materia_prima: uuid, familia: texto | null }`. A família AUSENTE não é
 * null — ausente não limpa por omissão: quem quer limpar manda `null`. O autor é o da sessão (`por` é erro).
 */
export function lerCorpoDaFamiliaDaMateriaPrima(corpo: unknown): { materia_prima: string; familia: string | null; erros: ErroNomeado[] } {
    const b = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null
    if (!b) return { materia_prima: '', familia: null, erros: [{ campo: 'corpo', mensagem: 'o corpo é { materia_prima, familia }' }] }
    const erros: ErroNomeado[] = Object.keys(b).filter((k) => k !== 'materia_prima' && k !== 'familia').map((k) => (k === 'por'
        ? { campo: 'por', mensagem: 'o autor é o usuário da sessão: `por` no corpo não é aceito' }
        : { campo: k, mensagem: 'campo desconhecido (só materia_prima e familia)' }))
    if (typeof b.materia_prima !== 'string' || !UUID.test(b.materia_prima)) erros.push({ campo: 'materia_prima', mensagem: 'obrigatório: o id da matéria-prima' })
    if (!('familia' in b)) erros.push({ campo: 'familia', mensagem: 'obrigatório: a família da lista, ou null para limpar' })
    else if (b.familia !== null && (typeof b.familia !== 'string' || b.familia.trim() === '')) erros.push({ campo: 'familia', mensagem: 'a família é um texto da lista, ou null para limpar' })
    return { materia_prima: typeof b.materia_prima === 'string' ? b.materia_prima : '', familia: typeof b.familia === 'string' ? b.familia.trim() : null, erros }
}

// ── O FORMATO DA FAMÍLIA: PRODUZIDO (FABRICACAO) OU REVENDA (dono do produto, 23/11/2026; migração 20261123000001) ──────────
/**
 * "O formato é carregado pela FAMÍLIA, e a escolha entre principal e secundário acontece na tela da família." O PRINCIPAL é o modelo
 * que a conta já tem (`orcamentista_config.modelo`); o SECUNDÁRIO é o outro dos dois. A conta não ganha coluna. NULL = não escolhido
 * (as famílias de antes da migração) — nunca o principal por omissão (`ausente-vs-falso.md`).
 */
export const FORMATOS_DA_FAMILIA = ['FABRICACAO', 'REVENDA'] as const
export type FormatoDaFamilia = typeof FORMATOS_DA_FAMILIA[number]
export const NOME_DO_FORMATO: Record<FormatoDaFamilia, string> = { FABRICACAO: 'Fabricação', REVENDA: 'Revenda' }
export const FORMATO_NAO_ESCOLHIDO = 'Formato não escolhido: escolha se a família é de fabricação ou de revenda.'
export const FORMATO_COM_PENDENCIA = 'Salve as alterações antes de trocar o formato: a tela é relida.'

/** O formato do modelo da conta, ou null quando o modelo não é um dos dois (a tela então não diz qual é o principal). */
export function formatoPrincipal(modeloDaConta: unknown): FormatoDaFamilia | null {
    return (FORMATOS_DA_FAMILIA as readonly unknown[]).includes(modeloDaConta) ? (modeloDaConta as FormatoDaFamilia) : null
}

/** As duas opções do seletor, o principal primeiro: "Principal (Fabricação)" e "Secundário (Revenda)". Sem principal, só os nomes. */
export function opcoesDoFormato(modeloDaConta: unknown): Array<{ value: FormatoDaFamilia; label: string }> {
    const principal = formatoPrincipal(modeloDaConta)
    if (!principal) return FORMATOS_DA_FAMILIA.map((f) => ({ value: f, label: NOME_DO_FORMATO[f] }))
    const secundario = FORMATOS_DA_FAMILIA.find((f) => f !== principal) as FormatoDaFamilia
    return [
        { value: principal, label: `Principal (${NOME_DO_FORMATO[principal]})` },
        { value: secundario, label: `Secundário (${NOME_DO_FORMATO[secundario]})` },
    ]
}

/**
 * O corpo do PUT /formato-da-materia-prima: `{ materia_prima: uuid, formato: 'FABRICACAO' | 'REVENDA' }`. Null não limpa: a família
 * não volta a "não escolhido" pela tela (a função do banco recusa igual). O autor é o da sessão (`por` é erro).
 */
export function lerCorpoDoFormatoDaMateriaPrima(corpo: unknown): { materia_prima: string; formato: FormatoDaFamilia | null; erros: ErroNomeado[] } {
    const b = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null
    if (!b) return { materia_prima: '', formato: null, erros: [{ campo: 'corpo', mensagem: 'o corpo é { materia_prima, formato }' }] }
    const erros: ErroNomeado[] = Object.keys(b).filter((k) => k !== 'materia_prima' && k !== 'formato').map((k) => (k === 'por'
        ? { campo: 'por', mensagem: 'o autor é o usuário da sessão: `por` no corpo não é aceito' }
        : { campo: k, mensagem: 'campo desconhecido (só materia_prima e formato)' }))
    if (typeof b.materia_prima !== 'string' || !UUID.test(b.materia_prima)) erros.push({ campo: 'materia_prima', mensagem: 'obrigatório: o id da matéria-prima' })
    const formato = typeof b.formato === 'string' ? b.formato.trim().toUpperCase() : null
    if (!formato || !(FORMATOS_DA_FAMILIA as readonly string[]).includes(formato)) erros.push({ campo: 'formato', mensagem: 'obrigatório: FABRICACAO ou REVENDA' })
    return {
        materia_prima: typeof b.materia_prima === 'string' ? b.materia_prima : '',
        formato: formato && (FORMATOS_DA_FAMILIA as readonly string[]).includes(formato) ? (formato as FormatoDaFamilia) : null,
        erros,
    }
}

// ── OS CAMPOS DA CATEGORIA: SÓ cores, cor_predominante E serra_mm FICAM (dono do produto, 03/11/2026; antes, 30/10/2026) ──────
/**
 * "CAMPOS DA CATEGORIA VIRAM UM CAMPO DE INSTRUÇÃO." Os campos estruturados das categorias saíram da tela e da gravação, e a migração
 * `20261103000002` apagou as definições e o valor gravado. FICAM só os que o cálculo lê, como exceção — "número que o cálculo usa não pode
 * sair de texto livre": `cores` (a lista que valida a cor da esquadria e escolhe a variante no motor, `lerCoresDaEmpresa`), `serra_mm` (o
 * desconto da serra no agrupador de barras, `lerSerra`) e `cor_predominante` (CORREÇÃO do dono do produto, 03/11/2026, antes de aplicar: "é a
 * fonte da cor padrão — cor não dita = config.cor_predominante da categoria Perfil"; apagá-la deixaria a conversa sem cor padrão), os três do
 * PERFIL. Toda outra chave de `config` é recusa nomeada AQUI, antes da função.
 * (Em 30/10/2026 a lista era a inversa: cinco chaves do Perfil fora da tela; a de agora é a que fica, e tudo o mais sai.)
 */
export const CAMPOS_QUE_FICAM: Readonly<Record<string, readonly string[]>> = { PERFIL: ['cores', 'cor_predominante', 'serra_mm'] }
export const campoForaDaTela = (categoria: string, chave: string) => !(CAMPOS_QUE_FICAM[categoria] ?? []).includes(chave)
export const fraseDoCampoForaDaTela = (chave: string) =>
    `o campo "${chave}" saiu da base de conhecimento: o que a categoria precisa dizer vai na instrução dela (texto livre). Ficam só as cores, a cor predominante e a serra do Perfil.`

/** As chaves do `config` que saíram da tela e da gravação: erro nomeado para cada uma (a rota recusa antes da função). */
export function errosDosCamposForaDaTela(categoria: string, config: unknown): ErroNomeado[] {
    if (!ehObjeto(config)) return []
    return Object.keys(config).filter((k) => campoForaDaTela(categoria, k)).map((k) => ({ campo: `config.${k}`, mensagem: fraseDoCampoForaDaTela(k) }))
}

// ── A INSTRUÇÃO DA CATEGORIA (dono do produto, 03/11/2026; coluna `orcamentista_mp_categoria.instrucao`, migração `20261103000002`) ──
/**
 * UM campo de texto livre por categoria, que a conversa manda ao modelo identificado pela categoria ("dúvida de vidro -> lê a instrução de VIDRO
 * -> busca o preço na tabela do fornecedor"). Até 1.500 caracteres, contados como o banco conta (`char_length`, pontos de código) — a CHECK
 * `orcamentista_mp_categoria_instrucao_forma` e a função `superadmin_gravar_instrucao_da_categoria` dizem o mesmo. Sem as pontas; vazio é NULL
 * ("não informada", nunca texto vazio).
 */
export const LIMITE_DA_INSTRUCAO = 1500
export const caracteresDaInstrucao = (texto: string) => [...texto].length
export const fraseDoLimiteDaInstrucao = (n: number) =>
    `a instrução tem ${n.toLocaleString('pt-BR')} caracteres; o limite é ${LIMITE_DA_INSTRUCAO.toLocaleString('pt-BR')}`
/** As listas de vidro, ferragem e acabamento saíram da tela (03/11/2026): a árvore que ainda as manda é recusa nomeada, antes da função. */
export const LISTAS_QUE_SAIRAM = ['vidros', 'ferragens', 'instalacao'] as const
export const fraseDaListaQueSaiu = (lista: string) =>
    `a lista "${lista}" saiu da base de conhecimento: o que a categoria precisa dizer vai na instrução dela (texto livre).`

/** A instrução de uma categoria na árvore: texto ou null, até o limite depois de aparar. */
function errosDaInstrucao(valor: unknown): string[] {
    if (valor === null) return []
    if (typeof valor !== 'string') return ['a instrução é um texto']
    const n = caracteresDaInstrucao(valor.trim())
    return n > LIMITE_DA_INSTRUCAO ? [fraseDoLimiteDaInstrucao(n)] : []
}

export function errosDosCamposForaDaTelaNaArvore(arvore: unknown): ErroNomeado[] {
    if (!ehObjeto(arvore) || !Array.isArray(arvore.materias_primas)) return []
    return arvore.materias_primas.flatMap((mp, i) => (!ehObjeto(mp) || !Array.isArray(mp.categorias) ? [] : mp.categorias.flatMap((c, j) => {
        if (!ehObjeto(c) || typeof c.categoria_chave !== 'string') return []
        const caminho = `arvore.materias_primas[${i}].categorias[${j}]`
        return [
            ...errosDosCamposForaDaTela(c.categoria_chave, c.config).map((e) => ({ ...e, campo: `${caminho}.${e.campo}` })),
            ...LISTAS_QUE_SAIRAM.filter((l) => l in c).map((l) => ({ campo: `${caminho}.${l}`, mensagem: fraseDaListaQueSaiu(l) })),
            ...('instrucao' in c ? errosDaInstrucao(c.instrucao).map((mensagem) => ({ campo: `${caminho}.instrucao`, mensagem })) : []),
        ]
    })))
}

// ── O CNPJ DA EMPRESA E O VÍNCULO DA FAMÍLIA (dono do produto, 06/12/2026) ─────────────────────────────────────────────────
export const REGIMES_DO_CNPJ = ['LUCRO_REAL', 'SIMPLES_NACIONAL'] as const
export type RegimeDoCnpj = (typeof REGIMES_DO_CNPJ)[number]

/**
 * O corpo do PUT /cnpj-da-empresa: `{ cnpj, nome?, regime, das? }`. O CNPJ chega com ou sem máscara e segue só com os 14 dígitos. O DAS é a
 * alíquota em % (aceita vírgula): vazio ou nulo = NÃO INFORMADO (nunca zero), e só vale no Simples, entre 0 e 100 (exclusive). Zero, texto e
 * fora da faixa são recusa nomeada: `ausente-vs-falso`.
 */
export function lerCorpoDoCnpjDaEmpresa(corpo: unknown): { cnpj: string; nome: string | null; regime: RegimeDoCnpj | null; das: number | null; erros: ErroNomeado[] } {
    const vazio = { cnpj: '', nome: null as string | null, regime: null as RegimeDoCnpj | null, das: null as number | null }
    const b = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null
    if (!b) return { ...vazio, erros: [{ campo: 'corpo', mensagem: 'o corpo é { cnpj, nome, regime, das }' }] }
    const erros: ErroNomeado[] = Object.keys(b).filter((k) => !['cnpj', 'nome', 'regime', 'das'].includes(k)).map((k) => (k === 'por'
        ? { campo: 'por', mensagem: 'o autor é o usuário da sessão: `por` no corpo não é aceito' }
        : { campo: k, mensagem: 'campo desconhecido (só cnpj, nome, regime e das)' }))
    const cnpj = typeof b.cnpj === 'string' ? b.cnpj.replace(/\D/g, '') : ''
    if (!/^[0-9]{14}$/.test(cnpj)) erros.push({ campo: 'cnpj', mensagem: 'obrigatório: o CNPJ, com 14 dígitos' })
    const regime = typeof b.regime === 'string' ? b.regime.trim().toUpperCase() : ''
    const regimeValido = (REGIMES_DO_CNPJ as readonly string[]).includes(regime) ? (regime as RegimeDoCnpj) : null
    if (!regimeValido) erros.push({ campo: 'regime', mensagem: 'obrigatório: LUCRO_REAL ou SIMPLES_NACIONAL' })
    let nome: string | null = null
    if (b.nome !== undefined && b.nome !== null && b.nome !== '') {
        if (typeof b.nome !== 'string') erros.push({ campo: 'nome', mensagem: 'tem de ser texto' })
        else if (b.nome.trim().length > 120) erros.push({ campo: 'nome', mensagem: 'no máximo 120 caracteres' })
        else nome = b.nome.trim() === '' ? null : b.nome.trim()
    }
    let das: number | null = null
    const bruto = b.das
    if (bruto !== undefined && bruto !== null && !(typeof bruto === 'string' && bruto.trim() === '')) {
        const n = typeof bruto === 'number' ? bruto : typeof bruto === 'string' && /^[0-9]+([.,][0-9]+)?$/.test(bruto.trim()) ? Number(bruto.trim().replace(',', '.')) : NaN
        if (!Number.isFinite(n) || n <= 0 || n >= 100) erros.push({ campo: 'das', mensagem: 'a alíquota do DAS é um número maior que 0 e menor que 100 (em %); vazio = não informada' })
        else if (regimeValido !== 'SIMPLES_NACIONAL') erros.push({ campo: 'das', mensagem: 'a alíquota do DAS é só do Simples Nacional' })
        else das = n
    }
    return { cnpj, nome, regime: regimeValido, das, erros }
}

/** O corpo do PUT /cnpj-da-materia-prima: `{ materia_prima: uuid, cnpj_id: uuid | null }`. Nulo desvincula (volta ao regime da empresa). */
export function lerCorpoDoCnpjDaMateriaPrima(corpo: unknown): { materia_prima: string; cnpj_id: string | null; erros: ErroNomeado[] } {
    const b = corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null
    if (!b) return { materia_prima: '', cnpj_id: null, erros: [{ campo: 'corpo', mensagem: 'o corpo é { materia_prima, cnpj_id }' }] }
    const erros: ErroNomeado[] = Object.keys(b).filter((k) => k !== 'materia_prima' && k !== 'cnpj_id').map((k) => (k === 'por'
        ? { campo: 'por', mensagem: 'o autor é o usuário da sessão: `por` no corpo não é aceito' }
        : { campo: k, mensagem: 'campo desconhecido (só materia_prima e cnpj_id)' }))
    if (typeof b.materia_prima !== 'string' || !UUID.test(b.materia_prima)) erros.push({ campo: 'materia_prima', mensagem: 'obrigatório: o id da matéria-prima' })
    if (!('cnpj_id' in b)) erros.push({ campo: 'cnpj_id', mensagem: 'obrigatório: o id do CNPJ, ou null para desvincular' })
    else if (b.cnpj_id !== null && (typeof b.cnpj_id !== 'string' || !UUID.test(b.cnpj_id))) erros.push({ campo: 'cnpj_id', mensagem: 'tem de ser o id (uuid) de um CNPJ da empresa, ou null' })
    return { materia_prima: typeof b.materia_prima === 'string' ? b.materia_prima : '', cnpj_id: typeof b.cnpj_id === 'string' ? b.cnpj_id : null, erros }
}
