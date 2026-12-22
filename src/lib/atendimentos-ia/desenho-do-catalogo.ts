/**
 * O DESENHO DA TIPOLOGIA, do catálogo importado (`orcamentista_tipologia_desenho`) — a regra do dono do produto de
 * 11/11/2026, implementada em 16/11/2026, quando ele viu que "os desenhos do orçamento e também do levantamento não
 * são os desenhos ao qual a gente escolheu".
 *
 * MEDIDO em 16/11/2026, antes de escrever: os 3.190 desenhos importados em 15/11 NÃO ERAM LIDOS POR NINGUÉM — a
 * única consulta à tabela era a conferência índice × Storage. O levantamento e o orçamento desenhavam um RETÂNGULO
 * gerado por código a partir da descrição ("02 folhas" → duas divisões), que é justamente o que a regra proíbe:
 * "desenho errado é pior que desenho nenhum [...] nunca a figura mais parecida".
 *
 * OS DOIS DEGRAUS, como a regra os escreve:
 *   1. o desenho POR VARIÁVEL cuja CONDIÇÃO casa com as escolhas gravadas do item (o mesmo `avaliarTexto` do motor);
 *   2. não havendo, o desenho do ÍNDICE PRINCIPAL com a MESMA DESCRIÇÃO, ignorando a linha (EUROPA 42/60) e o grupo
 *      — porque a imagem é da forma, não do material.
 *
 * E a recusa, que é metade da regra: variável sem valor, tipologia sem candidata ou duas candidatas sem desempate
 * NÃO DESENHAM NADA, e a folha diz por quê, nomeado. Nunca a figura mais parecida.
 *
 * Puro: não lê banco nem Storage. Quem lê é `desenho-do-catalogo-servidor.ts`, e os três lugares que mostram o
 * desenho (o arquivo do levantamento, a tela do orçamento e o arquivo do orçamento) usam ESTA escolha — nenhuma
 * cópia do critério, para nunca mostrarem figuras diferentes do mesmo item.
 */
import { avaliarTexto } from './avaliador-de-formulas'

/** Uma linha do catálogo de desenhos, como a tabela a guarda. */
export type DesenhoDoCatalogo = {
    fonte: string
    grupo: string | null
    codigo: string
    descricao: string | null
    condicao: string | null
    caminho_no_storage: string | null
}
/**
 * A FIGURA PRÓPRIA (dono do produto, 22/12/2026: "Todas figuras levantamento e orçamentos, foram refeitas, portanto não podem ter marcas do
 * Wvetro"): só a figura refeita, gravada em `tipologias/proprio-…/` (a 0110, 02/12/2026, e as seguintes), sai no levantamento e no orçamento. As
 * dos zips do WVetro (`tipologias/aluminio/`, `pvc/`, `blindex-…/`, `portas-revestidas-…/`, `portoes-…/`) trazem a marca — a do item 2 do
 * levantamento 43, a BL40-PC201, saiu com o logo W numa faixa cinza que a tarja (azul) não alcança. A tipologia sem figura própria sai SEM
 * FIGURA, nomeada (a regra de 11/11/2026), até a figura ser refeita.
 */
export const figuraPropria = (caminho: string | null | undefined): boolean => /^tipologias\/proprio-[a-z0-9-]+\//.test(caminho ?? '')
// a linha SEM arquivo fica: a falta dela já é nomeada ("está no índice sem arquivo no Storage"); sai só a que aponta um arquivo do WVetro
export const soFigurasProprias = <T extends Pick<DesenhoDoCatalogo, 'caminho_no_storage'>>(linhas: readonly T[]): T[] =>
    linhas.filter((l) => l.caminho_no_storage === null || figuraPropria(l.caminho_no_storage))
export const FONTE_POR_VARIAVEL = 'por_variavel'
export const FONTE_PRINCIPAL = 'principal'

export type EscolhaDoDesenho =
    | { caminho: string; degrau: 'por_variavel' | 'principal'; condicao: string | null }
    | { caminho: string; degrau: 'aproximado_pvc'; condicao: null; codigo: string }
    | { motivo: MotivoSemDesenho; frase: string }
export type MotivoSemDesenho = 'SEM_CANDIDATA' | 'VARIAVEL_SEM_VALOR' | 'DUAS_CANDIDATAS' | 'SEM_ARQUIVO'

/**
 * O código cru é a identidade (`codigo-do-motor-nao-se-normaliza.md`): só os espaços das pontas saem, e a caixa não conta. E os espaços REPETIDOS
 * contam como um (dono do produto, 02/12/2026, pedido 0109): "ACOPLE. PVNRIP04  AM" do motor é o "ACOPLE. PVNRIP04 AM" do catálogo de desenhos.
 * Nada mais se normaliza: hífen, ponto e barra continuam distinguindo.
 */
export const chaveDoCodigo = (v: string | null | undefined) => (v ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
const chave = chaveDoCodigo
/**
 * A descrição comparável: sem caixa, sem acento, sem pontuação e sem a LINHA e o GRUPO — a regra manda ignorá-los,
 * porque "a imagem é da forma, não do material". A linha vem depois do último "|" ("… | EUROPA 42").
 */
export function descricaoComparavel(d: string | null | undefined): string {
    const semLinha = (d ?? '').split('|').slice(0, -1).join('|') || (d ?? '')
    return semLinha.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()
}

/** O GRUPO e a FAMÍLIA na mesma forma, para o desempate: "PVC" = "pvc", "Blindex / vidro temperado" = "BLINDEX VIDRO TEMPERADO". */
export const grupoComparavel = (g: string | null | undefined) =>
    (g ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()

// As frases do SEM FIGURA saem na folha, que o vendedor lê: sem o código da tipologia (dono do produto, 24/11/2026, pedido 0023) — a linha
// está dentro do item, e é ele que ela nomeia.
export const fraseSemCandidata = () =>
    'o desenho desta tipologia não está no catálogo de desenhos: o item sai sem figura'
export const fraseDeVariavelSemValor = (variavel: string) =>
    `o desenho desta tipologia depende da variável ${variavel}, que não tem valor neste item: o item sai sem figura`
export const fraseDeDuasCandidatas = (quantas: number) =>
    `o desenho desta tipologia tem ${quantas} condições que casam com este item, e nenhuma desempata: o item sai sem figura`
/** O rastro da reserva (0109), com o código do desenho do PVC usado. */
export const fraseDoDesenhoAproximado = (codigo: string) => `desenho aproximado do PVC (código ${codigo})`
export const fraseSemArquivo = () =>
    'o desenho desta tipologia está no índice sem arquivo no Storage: o item sai sem figura'

/**
 * OS VALORES que a CONDIÇÃO do desenho lê: as escolhas gravadas do item e, nas variáveis que o vendedor não disse,
 * o PADRÃO da aba Variáveis da tipologia — só quando esse padrão é um NÚMERO. Padrão que é fórmula não se adivinha
 * aqui: a variável fica sem valor, e a falta sai NOMEADA (`VARIAVEL_SEM_VALOR`), que é o que a regra manda.
 *
 * MEDIDO em 16/11/2026, nas 771 condições importadas: dos 310 pares código × variável, **304** são variável da aba
 * com padrão numérico e **6** são de tipologia que o motor da conta não tem (DP-105, DP-113, DP-121, DP-142, DP-165);
 * **nenhuma** é fórmula. Então ler o padrão numérico resolve tudo o que há, e o resto recusa pelo nome.
 */
export function valoresDoDesenho(
    def: { variaveis: ReadonlyArray<{ variavel: string; padrao: string | null }> } | null,
    escolhas: Readonly<Record<string, number>>,
    corDoPerfil?: string | null,
): Record<string, number> {
    const valores: Record<string, number> = {}
    for (const v of def?.variaveis ?? []) {
        const padrao = (v.padrao ?? '').trim()
        if (/^\d+$/.test(padrao)) valores[v.variavel] = Number(padrao)
    }
    // a escolha do vendedor vence o padrão, sempre
    for (const [nome, valor] of Object.entries(escolhas)) if (Number.isFinite(valor)) valores[nome] = valor
    // A COR do item (0141, PO 05/12/2026: "a figura tem que ser coerente com a cor"): a condição do catálogo lê COR_BRANCO e COR_PRETO (1 ou 0).
    // Cor dita que não é uma das duas: as duas valem 0, e a figura sem condição (`principal`) é a que serve. Cor ausente: nenhuma entra
    // (`ausente-vs-falso.md`), e a condição que a lê recusa NOMEADA, em vez de fingir que a cor não era branca.
    const cor = corComparavel(corDoPerfil)
    if (cor !== '') { // a palavra, não a cor inteira: "PRETO LISO", "PRETO TEXTURADO" e "PINTURA PRETO FOSCO" são pretos na figura; "PRETO" sozinho também
        const palavras = cor.split(/[^A-Z0-9]+/)
        valores[VARIAVEL_COR_BRANCO] = palavras.includes('BRANCO') && !palavras.includes('PRETO') ? 1 : 0
        valores[VARIAVEL_COR_PRETO] = palavras.includes('PRETO') && !palavras.includes('BRANCO') ? 1 : 0 }
    return valores
}
export const VARIAVEL_COR_BRANCO = 'COR_BRANCO'
export const VARIAVEL_COR_PRETO = 'COR_PRETO'
const corComparavel = (c: string | null | undefined) => (c ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()

/** Os caminhos das candidatas cujo GRUPO é a família do item. Sem família, nenhuma (o desempate não acontece). */
function familiaDoGrupo(candidatas: readonly DesenhoDoCatalogo[], familia: string | null | undefined): string[] {
    const f = grupoComparavel(familia)
    if (f === '') return []
    return [...new Set(candidatas.filter((d) => grupoComparavel(d.grupo) === f).map((d) => (d.caminho_no_storage ?? '').trim()).filter((c) => c !== ''))]
}

/**
 * O desenho deste item. `valores` são as escolhas e variáveis gravadas (os mesmos nomes do motor: HI, UT, NF…).
 * `descricao` é a da tipologia, para o degrau 2.
 */
export function escolherDesenho(
    item: { tipologia: string; descricao: string | null; familia?: string | null; valores: Readonly<Record<string, number>> },
    catalogo: readonly DesenhoDoCatalogo[],
): EscolhaDoDesenho {
    // O CÓDIGO DO MOTOR NÃO SE NORMALIZA, e o `codigo_dp` é DADO, NUNCA CHAVE (dono do produto, 12/11/2026): a escolha casa
    // pelo `codigo` cru — é ele que o motor cita, e é ele que distingue DP-017 (peitoril) de DP-17 (persiana).
    const doCodigo = catalogo.filter((d) => d.fonte === FONTE_POR_VARIAVEL && chave(d.codigo) === chave(item.tipologia))

    // DEGRAU 1: a condição que casa com as escolhas gravadas
    if (doCodigo.length > 0) {
        const casam: DesenhoDoCatalogo[] = []
        let semValor: string | null = null
        for (const d of doCodigo) {
            const texto = (d.condicao ?? '').trim()
            if (texto === '') continue
            const r = avaliarTexto(texto, item.valores)
            // `'recusa' in r`, e não `r.ok`: com `strictNullChecks: false` (o tsconfig daqui) o tsc não estreita a união pelo booleano
            if ('recusa' in r) {
                // a variável sem valor é recusa NOMEADA, nunca uma candidata a menos em silêncio
                if (r.recusa.motivo === 'VARIAVEL_SEM_VALOR') semValor = semValor ?? (r.recusa.variavel ?? '?')
                continue
            }
            if (r.valor === true || (typeof r.valor === 'number' && r.valor !== 0)) casam.push(d)
        }
        if (casam.length === 1) {
            const caminho = (casam[0].caminho_no_storage ?? '').trim()
            if (caminho === '') return { motivo: 'SEM_ARQUIVO', frase: fraseSemArquivo() }
            return { caminho, degrau: 'por_variavel', condicao: casam[0].condicao }
        }
        if (casam.length > 1) return { motivo: 'DUAS_CANDIDATAS', frase: fraseDeDuasCandidatas(casam.length) }
        if (semValor !== null) return { motivo: 'VARIAVEL_SEM_VALOR', frase: fraseDeVariavelSemValor(semValor) }
    }

    // O CÓDIGO EXATO DA TIPOLOGIA (0105): a linha `principal` cujo código é o da tipologia do motor é a figura dela. Desde o 0109 vem ANTES da
    // descrição FORA do PVC: a descrição sozinha errava no alumínio — L30-PG104CL levava a figura da L30-PG204CL (mesma descrição) e L42-PG104CL
    // ficava sem figura (duas candidatas). No PVC continua DEPOIS (a garantia do 0105: o que a descrição já achava não muda de figura).
    const doCodigoExato = (): EscolhaDoDesenho | null => {
        const porCodigo = catalogo.filter((d) => d.fonte === FONTE_PRINCIPAL && chave(d.codigo) !== '' && chave(d.codigo) === chave(item.tipologia))
        if (porCodigo.length === 0) return null
        const caminhos = [...new Set(porCodigo.map((d) => (d.caminho_no_storage ?? '').trim()).filter((c) => c !== ''))]
        if (caminhos.length === 1) return { caminho: caminhos[0], degrau: 'principal', condicao: null }
        if (caminhos.length > 1) {
            const doGrupo = familiaDoGrupo(porCodigo, item.familia)
            if (doGrupo.length === 1) return { caminho: doGrupo[0], degrau: 'principal', condicao: null }
            return { motivo: 'DUAS_CANDIDATAS', frase: fraseDeDuasCandidatas(caminhos.length) }
        }
        return { motivo: 'SEM_ARQUIVO', frase: fraseSemArquivo() }
    }
    const pvc = grupoComparavel(item.familia) === 'PVC'
    if (!pvc) {
        const r = doCodigoExato()
        if (r) return r
    }

    // DEGRAU 2: o índice principal com a mesma descrição, ignorando a linha e o grupo
    const alvo = descricaoComparavel(item.descricao)
    if (alvo !== '') {
        const porDescricao = catalogo.filter((d) => d.fonte === FONTE_PRINCIPAL && descricaoComparavel(d.descricao) === alvo)
        const caminhos = [...new Set(porDescricao.map((d) => (d.caminho_no_storage ?? '').trim()).filter((c) => c !== ''))]
        if (caminhos.length === 1) return { caminho: caminhos[0], degrau: 'principal', condicao: null }
        if (caminhos.length > 1) {
            // O DESEMPATE PELO GRUPO DA FAMÍLIA (medido em 16/11/2026, e relatado ao dono do produto): a MESMA forma existe em
            // materiais diferentes — "JANELA DE CORRER 02 FOLHAS MÓVEIS" está no grupo PVC e no Blindex, com desenhos
            // diferentes. Ignorar o grupo, como a regra manda para a LINHA, deixaria DP-02, DP-09, DP-11 e DP-20 — as janelas
            // de correr de 2, 3 e 4 folhas — SEM figura. O grupo do catálogo é o MATERIAL, e a família do item o nomeia: a
            // esquadria de PVC só pode levar o desenho de PVC. Isto NÃO é escolher "a mais parecida": é descartar a de outro
            // material. Sem família, ou com mais de uma no grupo, continua sendo recusa nomeada.
            const doGrupo = familiaDoGrupo(porDescricao, item.familia)
            if (doGrupo.length === 1) return { caminho: doGrupo[0], degrau: 'principal', condicao: null }
            return { motivo: 'DUAS_CANDIDATAS', frase: fraseDeDuasCandidatas(caminhos.length) }
        }
        if (porDescricao.length > 0) return { motivo: 'SEM_ARQUIVO', frase: fraseSemArquivo() }
    }
    if (pvc) {
        const r = doCodigoExato()
        if (r) return r
    }
    // A RESERVA (dono do produto, 02/12/2026, pedido 0109): sem desenho próprio, o do catálogo PVC de descrição mais parecida — mesma abertura,
    // janela ou porta, o mesmo número de folhas/módulos, e os acessórios (persiana, bandeira, peitoril, veneziana, lambri/ripado) desempatam. Sem
    // nenhum parecido razoável, fica sem figura. No PDF não aparece diferença; no rastro, "desenho aproximado do PVC (código X)".
    const reserva = desenhoAproximadoDoPvc(item.descricao, catalogo, item.familia)
    if (reserva) return { caminho: reserva.caminho, degrau: 'aproximado_pvc', condicao: null, codigo: reserva.codigo }
    return { motivo: 'SEM_CANDIDATA', frase: fraseSemCandidata() }
}

// ── A RESERVA PELO PVC (0109) ─────────────────────────────────────────────────────────────────────────────────────────────────────
export type Abertura = 'PORTINHOLA' | 'SANFONADA' | 'PIVOTANTE' | 'MAXIM-AR' | 'CORRER' | 'GIRO' | 'BASCULANTE' | 'FIXO'
export type FormaDaDescricao = { abertura: Abertura | null; tipo: 'JANELA' | 'PORTA' | null; folhas: number | null; extras: string[] }
const ABERTURAS: ReadonlyArray<[Abertura, RegExp]> = [
    ['PORTINHOLA', /\bPORTINHOLA\b/], ['SANFONADA', /\bSANFONAD[AO]S?\b/], ['PIVOTANTE', /\bPIVOTANTE\b|\bPIVO\b/], ['MAXIM-AR', /\bMAXIM ?AR\b|\bMAXIMAR\b/],
    ['CORRER', /\bCORRER\b/], ['GIRO', /\bGIRO\b|\bABRIR\b/], ['BASCULANTE', /\bBASCULANTE\b/], ['FIXO', /\bFIX[OA]S?\b/],
]
const EXTRAS: ReadonlyArray<[string, RegExp]> = [
    ['PERSIANA', /\bPERSIANA\b/], ['BANDEIRA', /\bBANDEIRAS?\b/], ['PEITORIL', /\bPEITORIL\b/], ['VENEZIANA', /\bVENEZIANA\b/], ['LAMBRI', /\bLAMBRI\b|\bRIPADO\b/],
    // 0120: a tela é acessório como os outros — e a figura com tela só serve a quem tem tela (e vice-versa)
    ['TELA', /\bTELAS?\b/],
]
/** A forma que a descrição diz: a primeira abertura da lista (a mais específica), janela ou porta, o número de folhas ou módulos e os acessórios. */
export function formaDaDescricao(d: string | null | undefined): FormaDaDescricao {
    const t = descricaoComparavel(d).replace(/\bMAXIM AR\b/g, 'MAXIM AR')
    const abertura = ABERTURAS.find(([, re]) => re.test(t))?.[0] ?? null
    const j = t.search(/\bJANELA\b/), p = t.search(/\bPORTA\b/)
    const tipo = j < 0 && p < 0 ? null : j < 0 ? 'PORTA' : p < 0 ? 'JANELA' : j < p ? 'JANELA' : 'PORTA'
    const n = /\b0*(\d{1,2}) (?:FOLHAS?|MODULOS?)\b/.exec(t)
    return { abertura, tipo, folhas: n ? Number(n[1]) : null, extras: EXTRAS.filter(([, re]) => re.test(t)).map(([k]) => k) }
}
/**
 * 0120 (dono do produto, 03/12/2026): quantas folhas de VIDRO e quantas TELAS a descrição diz, na mesma medida para qualquer fornecedor.
 * "02 FOLHAS DE CORRER + 01 (DE CORRER) PARA TELA" = 2 vidros + 1 tela = "03 FOLHAS MÓVEIS | 02 VIDROS - 01 TELA"; "06 FOLHAS | 04 VIDROS - 02 TELAS" = 4 + 2.
 * O número de vidros dito ("N VIDROS", "N PARA VIDRO") vale; sem ele, as folhas ditas são as de vidro e a tela vem a mais. Sem tela: telas 0 e vidros = folhas.
 */
export function vidrosETelasDaDescricao(d: string | null | undefined): { vidros: number | null; telas: number } {
    const t = descricaoComparavel(d)
    const temTela = /\bTELAS?\b/.test(t)
    const nTelas = /\b0*(\d{1,2}) (?:DE CORRER )?(?:PARA )?TELAS?\b/.exec(t)
    const telas = !temTela ? 0 : nTelas ? Number(nTelas[1]) : 1
    const nVidros = /\b0*(\d{1,2}) (?:PARA )?VIDROS?\b/.exec(t)
    const nFolhas = /\b0*(\d{1,2}) (?:FOLHAS?|MODULOS?)\b/.exec(t)
    return { vidros: nVidros ? Number(nVidros[1]) : nFolhas ? Number(nFolhas[1]) : null, telas }
}
/**
 * A figura por SEMÂNTICA (0109, ampliada no 0120): vale para qualquer família e fornecedor quando a descrição diz a mesma coisa. Do catálogo (linha
 * `principal`, com arquivo, de QUALQUER grupo) o mais parecido: mesma abertura, janela ou porta, o mesmo número de folhas de vidro e de telas, e os
 * acessórios (persiana, bandeira, peitoril, veneziana, lambri/ripado, tela) desempatam; no empate, o grupo da família do item; depois o menor código.
 * Nulo quando nenhum é razoável. O nome ficou (`...DoPvc`) por ser o do 0109.
 */
export function desenhoAproximadoDoPvc(descricao: string | null | undefined, catalogo: readonly DesenhoDoCatalogo[], familia?: string | null): { caminho: string; codigo: string } | null {
    const alvo = formaDaDescricao(descricao)
    // razoável: a abertura e janela/porta ditas e iguais; o número de folhas, quando a descrição o diz, igual
    if (alvo.abertura === null || alvo.tipo === null) return null
    const vt = vidrosETelasDaDescricao(descricao)
    const grupoDoItem = grupoComparavel(familia)
    let melhor: { caminho: string; codigo: string; pontos: number; doGrupo: boolean } | null = null
    for (const d of catalogo) {
        const caminho = (d.caminho_no_storage ?? '').trim()
        if (d.fonte !== FONTE_PRINCIPAL || caminho === '') continue
        const f = formaDaDescricao(d.descricao)
        if (f.abertura !== alvo.abertura || f.tipo !== alvo.tipo) continue
        const fvt = vidrosETelasDaDescricao(d.descricao)
        // com tela só figura com tela, sem tela só figura sem tela; e a contagem é a de vidros + telas
        if ((vt.telas > 0) !== (fvt.telas > 0) || vt.telas !== fvt.telas) continue
        if (alvo.folhas !== null && fvt.vidros !== vt.vidros) continue
        const pontos = EXTRAS.reduce((s, [k]) => s + (alvo.extras.includes(k) === f.extras.includes(k) ? 1 : 0), 0)
        const doGrupo = grupoDoItem !== '' && grupoComparavel(d.grupo) === grupoDoItem
        // desempate: mais acessórios iguais; depois o grupo da família do item; depois o menor código (a escolha é sempre a mesma)
        if (!melhor || pontos > melhor.pontos || (pontos === melhor.pontos && ((doGrupo && !melhor.doGrupo) || (doGrupo === melhor.doGrupo && chave(d.codigo) < chave(melhor.codigo))))) melhor = { caminho, codigo: d.codigo, pontos, doGrupo }
    }
    return melhor ? { caminho: melhor.caminho, codigo: melhor.codigo } : null
}
