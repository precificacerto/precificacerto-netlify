/**
 * O DESENHO DA TIPOLOGIA, lido do banco e do Storage — a metade impura de `desenho-do-catalogo.ts`.
 *
 * A escolha é dele, e é UMA SÓ (regra do dono do produto, 11/11/2026): "Nenhuma cópia do critério. Se o levantamento
 * e o orçamento escolherem por caminhos diferentes, um dia mostram figuras diferentes para o mesmo item, e aí
 * ninguém sabe qual foi confirmada." Aqui só se lê o catálogo, se baixa o arquivo e se devolve o que o PDF desenha.
 *
 * SÓ SERVIDOR (`service_role`): a tabela e o bucket são do catálogo da plataforma, não da conta.
 *
 * SEM A MIGRAÇÃO, ou com o Storage fora do ar, NÃO SE DESENHA NADA e a falta é nomeada — nunca a figura mais
 * parecida, nunca uma caixa vazia sem explicação.
 */
import sharp from 'sharp'
import { alturaDaTarja } from './tarja-do-desenho'
import { supabaseAdmin } from '@/supabase/admin'
import { BUCKET_DO_CATALOGO } from '@/utils/atendimentos-ia-catalogo'
import { escolherDesenho, fraseDoDesenhoAproximado, soFigurasProprias, type DesenhoDoCatalogo, type EscolhaDoDesenho } from './desenho-do-catalogo'

export const TABELA_DOS_DESENHOS = 'orcamentista_tipologia_desenho'
/** As colunas que a escolha lê. `codigo_dp` NÃO está aqui: é dado, nunca chave (12/11/2026). */
export const COLUNAS_DO_DESENHO = 'fonte, grupo, codigo, descricao, condicao, caminho_no_storage'
export const fraseSemCatalogo = 'o catálogo de desenhos ainda não foi importado: os itens saem sem figura'
export const fraseDoArquivoQueNaoBaixou = () =>
    'o desenho desta tipologia não pôde ser lido do Storage: o item sai sem figura'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a tabela do catálogo é posterior a `database.types.ts`
const db = () => supabaseAdmin as any
const semTabela = (codigo: string | undefined) => codigo === '42P01' || codigo === 'PGRST205'

export type CatalogoDeDesenhos =
    | { ok: true; linhas: DesenhoDoCatalogo[] }
    | { ok: false; motivo: 'sem_migracao' | 'falhou'; detalhe: string }

/** O catálogo inteiro, de mil em mil (o PostgREST corta em mil, e cortar aqui deixaria tipologia sem figura sem razão). */
export async function lerCatalogoDeDesenhos(): Promise<CatalogoDeDesenhos> {
    const linhas: DesenhoDoCatalogo[] = []
    const PAGINA = 1000
    for (let de = 0; ; de += PAGINA) {
        const { data, error } = await db().from(TABELA_DOS_DESENHOS).select(COLUNAS_DO_DESENHO).order('codigo').range(de, de + PAGINA - 1)
        if (error) return { ok: false, motivo: semTabela(error.code) ? 'sem_migracao' : 'falhou', detalhe: `${TABELA_DOS_DESENHOS}: ${error.code ?? error.message}` }
        const pagina = (data ?? []) as DesenhoDoCatalogo[]
        linhas.push(...pagina)
        // só as figuras refeitas (22/12/2026): a do WVetro nunca chega ao PDF
        if (pagina.length < PAGINA) return { ok: true, linhas: soFigurasProprias(linhas) }
    }
}

/** A imagem que o jsPDF desenha: o data URL e o formato, pelo que o nome do arquivo diz. */
export type ImagemDoDesenho = { dados: string; formato: 'PNG' | 'JPEG' }
export const formatoDoArquivo = (caminho: string): 'PNG' | 'JPEG' | null =>
    (/\.png$/i.test(caminho) ? 'PNG' : /\.jpe?g$/i.test(caminho) ? 'JPEG' : null)

/**
 * A figura SEM a tarja da marca W.VETRO (dono do produto, 16/11/2026): mede a faixa pela assinatura (`alturaDaTarja`) e corta essas linhas do
 * topo, no mesmo formato. Sem tarja, os bytes voltam INTACTOS. Se a imagem não se lê, também voltam intactos: a falta de leitura não pode tirar
 * a figura do item (e a figura sem tarja é a maioria — no orçamento 8, 3 de 4).
 */
export async function semATarja(bruto: Buffer, formato: 'PNG' | 'JPEG'): Promise<Buffer> {
    try {
        const { data, info } = await sharp(bruto).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        const c = info.channels
        const corte = alturaDaTarja(info.width, info.height, (x, y) => {
            const i = (y * info.width + x) * c
            return [data[i], data[i + 1], data[i + 2], data[i + 3]]
        })
        if (corte === 0) return bruto
        const recortada = sharp(bruto).extract({ left: 0, top: corte, width: info.width, height: info.height - corte })
        return formato === 'PNG' ? await recortada.png().toBuffer() : await recortada.jpeg({ quality: 92 }).toBuffer()
    } catch (e) {
        console.warn('[DESENHO] a tarja nao foi medida:', e instanceof Error ? e.message : e)
        return bruto
    }
}

/** Baixa UM desenho do bucket. Nulo quando não baixa — e quem chama nomeia a falta, nunca desenha outra coisa. */
export async function baixarDesenho(caminho: string): Promise<ImagemDoDesenho | null> {
    const formato = formatoDoArquivo(caminho)
    if (formato === null) return null
    try {
        const { data, error } = await db().storage.from(BUCKET_DO_CATALOGO).download(caminho)
        if (error || !data) return null
        const bruto = Buffer.from(await data.arrayBuffer())
        if (bruto.length === 0) return null
        // a TARJA da marca W.VETRO sai antes de a figura ir a qualquer PDF (16/11/2026, `tarja-do-desenho.ts`)
        const b64 = (await semATarja(bruto, formato)).toString('base64')
        return { dados: `data:image/${formato === 'PNG' ? 'png' : 'jpeg'};base64,${b64}`, formato }
    } catch {
        return null
    }
}

export type DesenhoDoItem =
    | { imagem: ImagemDoDesenho; degrau: 'por_variavel' | 'principal' | 'aproximado_pvc' }
    | { frase: string }
export type ItemComDesenho = { tipologia: string; descricao: string | null; familia: string | null; valores: Readonly<Record<string, number>> }

/**
 * Os desenhos de uma lista de itens, na mesma ordem. UM download por caminho (dois itens da mesma tipologia com as
 * mesmas escolhas baixam uma vez só), e a falta de cada item vai NOMEADA.
 */
export async function desenhosDosItens(itens: readonly ItemComDesenho[], catalogo: CatalogoDeDesenhos): Promise<DesenhoDoItem[]> {
    if (!catalogo.ok) return itens.map(() => ({ frase: fraseSemCatalogo }))
    const escolhas: EscolhaDoDesenho[] = itens.map((i) => escolherDesenho(i, catalogo.linhas))
    // o rastro da reserva (0109): no PDF não aparece diferença; no log, de onde veio a figura
    escolhas.forEach((e, k) => { if ('codigo' in e) console.info(`[DESENHO] ${itens[k].tipologia}: ${fraseDoDesenhoAproximado(e.codigo)}`) })
    const caminhos = [...new Set(escolhas.flatMap((e) => ('caminho' in e ? [e.caminho] : [])))]
    const baixados = new Map<string, ImagemDoDesenho | null>()
    for (const c of caminhos) baixados.set(c, await baixarDesenho(c))
    return escolhas.map((e) => {
        if (!('caminho' in e)) return { frase: e.frase }
        const imagem = baixados.get(e.caminho) ?? null
        return imagem === null ? { frase: fraseDoArquivoQueNaoBaixou() } : { imagem, degrau: e.degrau }
    })
}

/**
 * A FIGURA (ou a frase da falta) em cada item — o ÚNICO caminho dos lugares que mostram o desenho (o arquivo do
 * levantamento, o arquivo do orçamento e a tela), para nunca mostrarem figuras diferentes do mesmo item.
 *
 * `alvos` é a lista PARALELA a `itens`: o que cada um é para a escolha, ou `null` quando não há tipologia — e aí o
 * item fica como está, sem figura e sem frase (não há tipologia a nomear). `por` devolve o item com a figura ou com a
 * frase da falta.
 */
export async function comAsFiguras<T>(
    itens: readonly T[],
    alvos: ReadonlyArray<ItemComDesenho | null>,
    por: (i: T, d: DesenhoDoItem) => T,
    catalogo?: CatalogoDeDesenhos,
): Promise<T[]> {
    const escolher = itens.map((_i, k) => ({ k, d: alvos[k] ?? null })).filter((x): x is { k: number; d: ItemComDesenho } => x.d !== null)
    if (escolher.length === 0) return [...itens]
    const desenhos = await desenhosDosItens(escolher.map((x) => x.d), catalogo ?? (await lerCatalogoDeDesenhos()))
    const porItem = new Map(escolher.map((x, i) => [x.k, desenhos[i]]))
    return itens.map((i, k) => {
        const d = porItem.get(k)
        return d === undefined ? i : por(i, d)
    })
}
