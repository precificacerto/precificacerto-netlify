import { opcoesDaVariavel } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { rotuloSemCodigo } from './apanhado'

/**
 * A LINHA "OBS:" de cada item (pedido 0124, dono do produto): as variáveis INDIVIDUAIS do item em texto curto e legível
 * (nunca o código), mais o texto livre da observação do item. Sem nada definido, "—". A fonte é a escolha gravada no item
 * lida pelo dicionário da tipologia (a opção por extenso), nunca uma tradução escrita à mão do valor.
 */
export const OBS_VAZIA = '—'

/** O que cada variável individual é para o leitor: o prefixo da frase (vazio = a opção já diz tudo, "fechadura multiponto"). */
const VARIAVEIS_DA_OBS: ReadonlyArray<readonly [string, string]> = [
    ['LF', 'abertura'], ['MF', ''], ['MFI', 'fecho interno'], ['MFE', 'fecho externo'], ['MFV', 'fecho'], ['MODM', 'maçaneta'],
    ['MD', 'motor'], ['AE', 'acionamento'], ['LA', 'lado do recolhedor'], ['LR', 'lado da fita'], ['PP', 'persiana'], ['TB', 'persiana'],
    ['LT', 'lado da tela'], ['MT', 'tela'],
]

type VariavelDoDicionario = { variavel: string; descricao?: string | null; opcoes?: string | null }

const minuscula = (t: string) => t.toLocaleLowerCase('pt-BR')
const maiuscula1 = (t: string) => (t ? t[0].toLocaleUpperCase('pt-BR') + t.slice(1) : t)

/** "VISTO DE DENTRO: LADO ESQUERDO" → "lado esquerdo (visto de dentro)". */
function limparOpcao(rotulo: string): string {
    const t = minuscula(rotuloSemCodigo(rotulo, '')).replace(/\s+/g, ' ').trim()
    const m = /^visto de (dentro|fora)\s*:\s*(.+)$/.exec(t)
    return m ? `${m[2]} (visto de ${m[1]})` : t
}

/** As frases das variáveis do item: só as do conjunto acima, na ordem dele, com a opção por extenso. */
export function frasesDasVariaveis(escolhas: Readonly<Record<string, number | null>> | null, variaveis: readonly VariavelDoDicionario[] | null): string[] {
    if (!escolhas || !variaveis) return []
    const frases: string[] = []
    for (const [codigo, prefixo] of VARIAVEIS_DA_OBS) {
        const valor = escolhas[codigo]
        const v = variaveis.find((x) => x.variavel === codigo)
        if (typeof valor !== 'number' || !Number.isInteger(valor) || valor <= 0 || !v) continue
        const opcao = opcoesDaVariavel(v.opcoes ?? null)?.find((o) => o.valor === valor)
        if (!opcao) continue
        const texto = limparOpcao(opcao.rotulo)
        if (!texto) continue
        frases.push(maiuscula1(prefixo ? `${prefixo}: ${texto}` : texto))
    }
    return frases
}

/** O texto da linha OBS: as frases das variáveis e o texto livre, separados por "; "; "—" quando não há nada. */
export function textoDaObs(frases: readonly string[], obsLivre: string | null | undefined): string {
    const livre = (obsLivre ?? '').replace(/\s+/g, ' ').trim()
    const partes = [...frases, ...(livre ? [livre] : [])]
    return partes.length ? partes.join('; ') : OBS_VAZIA
}
