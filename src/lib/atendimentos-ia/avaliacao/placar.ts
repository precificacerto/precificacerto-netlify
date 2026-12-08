/**
 * O PLACAR DA AVALIAÇÃO DO AGENTE (etapa 0, 08/12/2026): compara o levantamento que o agente gravou com o GABARITO de um caso real
 * anonimizado (`scripts/avaliacao-do-agente/casos/`). Parte pura: nada de banco, nada de rede.
 *
 * Como conta:
 *   - cada esquadria do gabarito é casada com UMA gravada de mesma largura e altura (em mm, exatas), preferindo a de mesma tipologia;
 *   - cada esquadria do gabarito vale uma checagem de PRESENÇA, mais uma por campo que o gabarito afirma (tipologia, quantidade, cor,
 *     vidro); o campo nulo no gabarito é "não conferido" (ausente não é falso: `docs/regras/ausente-vs-falso.md`) e não entra na conta;
 *   - cada esquadria gravada que não casou com nenhuma do gabarito é uma checagem falha (a esquadria inventada);
 *   - o nome do cliente é uma checagem quando o gabarito o afirma.
 * A nota é acertos ÷ checagens, de 0 a 100, com uma casa.
 */
import { normalizarNome } from '@/lib/atendimentos-ia/nome-do-levantamento'

export type EsquadriaDoGabarito = {
    largura_mm: number
    altura_mm: number
    quantidade: number
    /** Nulo: o gabarito não afirma a tipologia (o croqui não diz o tipo). */
    tipologia: string | null
    cor_perfil: string | null
    vidro_codigo: string | null
}

export type EsquadriaGravada = {
    largura_mm: number | null
    altura_mm: number | null
    quantidade: number | null
    tipologia: string | null
    cor_perfil: string | null
    vidro_codigo: string | null
}

export type Gabarito = { cliente: string | null; esquadrias: EsquadriaDoGabarito[] }

export type Conferencia = {
    esquadria: EsquadriaDoGabarito
    achada: boolean
    /** Por campo afirmado no gabarito: true acertou, false errou. O campo que o gabarito não afirma não aparece. */
    campos: Partial<Record<'tipologia' | 'quantidade' | 'cor_perfil' | 'vidro_codigo', { esperado: string | number; obtido: string | number | null; certo: boolean }>>
}

export type Placar = {
    nota: number
    acertos: number
    checagens: number
    achadas: number
    esperadas: number
    inventadas: EsquadriaGravada[]
    cliente: { esperado: string; obtido: string | null; certo: boolean } | null
    conferencias: Conferencia[]
}

const igualSemCaixa = (a: string | null, b: string) => a !== null && a.trim().toUpperCase() === b.trim().toUpperCase()

export function pontuar(gabarito: Gabarito, gravadas: readonly EsquadriaGravada[], clienteGravado: string | null): Placar {
    const livres = [...gravadas]
    const conferencias: Conferencia[] = []
    let acertos = 0
    let checagens = 0
    for (const g of gabarito.esquadrias) {
        const mesmaMedida = livres.filter((x) => x.largura_mm === g.largura_mm && x.altura_mm === g.altura_mm)
        const par = (g.tipologia !== null ? mesmaMedida.find((x) => x.tipologia === g.tipologia) : undefined) ?? mesmaMedida[0]
        checagens += 1
        const conferencia: Conferencia = { esquadria: g, achada: par !== undefined, campos: {} }
        if (par !== undefined) {
            acertos += 1
            livres.splice(livres.indexOf(par), 1)
        }
        const conferir = (campo: keyof Conferencia['campos'], esperado: string | number | null, obtido: string | number | null, certo: (o: string | number | null) => boolean) => {
            if (esperado === null) return
            checagens += 1
            const ok = par !== undefined && certo(obtido)
            if (ok) acertos += 1
            conferencia.campos[campo] = { esperado, obtido: par === undefined ? null : obtido, certo: ok }
        }
        conferir('tipologia', g.tipologia, par?.tipologia ?? null, (o) => o === g.tipologia)
        conferir('quantidade', g.quantidade, par?.quantidade ?? null, (o) => o === g.quantidade)
        conferir('cor_perfil', g.cor_perfil, par?.cor_perfil ?? null, (o) => typeof o === 'string' && g.cor_perfil !== null && igualSemCaixa(o, g.cor_perfil))
        conferir('vidro_codigo', g.vidro_codigo, par?.vidro_codigo ?? null, (o) => typeof o === 'string' && g.vidro_codigo !== null && igualSemCaixa(o, g.vidro_codigo))
        conferencias.push(conferencia)
    }
    checagens += livres.length
    let cliente: Placar['cliente'] = null
    if (gabarito.cliente !== null) {
        checagens += 1
        const certo = clienteGravado !== null && normalizarNome(clienteGravado) === normalizarNome(gabarito.cliente)
        if (certo) acertos += 1
        cliente = { esperado: gabarito.cliente, obtido: clienteGravado, certo }
    }
    const nota = checagens === 0 ? 0 : Math.round((acertos / checagens) * 1000) / 10
    return { nota, acertos, checagens, achadas: conferencias.filter((c) => c.achada).length, esperadas: gabarito.esquadrias.length, inventadas: livres, cliente, conferencias }
}
