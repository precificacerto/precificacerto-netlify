/**
 * O PERFIL DO VENDEDOR POR FAMÍLIA na tela de Funcionários (dono do produto, 04/12/2026): "lá nos funcionários [...] tem que ter uma opção de famílias
 * [...] da família vai aparecer o formato que ele trabalha, se é congelado, se é proporcional [...] PVC, alumínio, [...] as portas, que é revenda.
 * Uma seção para cada um, container para cada um." O perfil único saiu (decisão do mesmo dia): é um por família, em
 * `orcamentista_vendedor_perfil_familia` (migração 20261204001200), gravado por `orcamentista_gravar_perfil_do_vendedor`.
 *
 * Puro: o que a tela mostra e o que a rota aceita. Percentual de 0 a 100 ou vazio (null); o modo da lista ou vazio. Vazio não é zero
 * (`ausente-vs-falso.md`): o percentual vazio cai no zero só na travessia, nomeado como "zero por ausência".
 */
export const MODOS_DA_COMISSAO = [
    { valor: 'PROPORCIONAL', rotulo: 'Proporcional' },
    { valor: 'CONGELADA', rotulo: 'Congelada' },
] as const
export type ModoDoPerfil = (typeof MODOS_DA_COMISSAO)[number]['valor']

export const CAMPOS_DO_PERFIL_NA_TELA = [
    { campo: 'comissao_modo', rotulo: 'Formato da comissão' },
    { campo: 'comissao_percentual', rotulo: 'Comissão (%)' },
    { campo: 'lucro_projetado_percentual', rotulo: 'Lucro projetado (%)' },
    { campo: 'reserva_tecnica_percentual', rotulo: 'Reserva técnica (%)' },
] as const
export type CampoDoPerfilNaTela = (typeof CAMPOS_DO_PERFIL_NA_TELA)[number]['campo']
export type ValoresDoPerfil = { comissao_modo: ModoDoPerfil | null; comissao_percentual: number | null; lucro_projetado_percentual: number | null; reserva_tecnica_percentual: number | null }

/** Uma família da empresa, na ordem do catálogo, com o perfil do vendedor nela (null: nunca gravado). */
export type FamiliaDoPerfil = { familia: string; rotulo: string; valores: ValoresDoPerfil | null }
export type PerfilPorFamiliaLido = { pendente: true } | { pendente: false; familias: FamiliaDoPerfil[] }

export const FRASE_SEM_A_MIGRACAO = 'O perfil do vendedor por família entra quando a migração 20261204001200 for aplicada.'
export const FRASE_SEM_FAMILIA = 'Esta empresa ainda não tem família. Cadastre as famílias na base de conhecimento para definir o perfil do vendedor em cada uma.'

const ehPercentual = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100

export function lerCorpoDoPerfil(corpo: unknown): { ok: true; familia: string; valores: Partial<ValoresDoPerfil> } | { ok: false; erros: string[] } {
    const erros: string[] = []
    const c = (corpo && typeof corpo === 'object' && !Array.isArray(corpo) ? corpo : {}) as Record<string, unknown>
    const familia = typeof c.familia === 'string' && /^[A-Z][A-Z0-9_]{0,39}$/.test(c.familia) ? c.familia : null
    if (familia === null) erros.push('Falta a família.')
    const v = (c.valores && typeof c.valores === 'object' && !Array.isArray(c.valores) ? c.valores : null) as Record<string, unknown> | null
    if (v === null) { erros.push('Faltam os valores.'); return { ok: false, erros } }
    const valores: Partial<ValoresDoPerfil> = {}
    const conhecidos = new Set<string>(CAMPOS_DO_PERFIL_NA_TELA.map((x) => x.campo))
    for (const [k, valor] of Object.entries(v)) {
        if (!conhecidos.has(k)) { erros.push(`Campo desconhecido: ${k}.`); continue }
        const rotulo = CAMPOS_DO_PERFIL_NA_TELA.find((x) => x.campo === k)!.rotulo
        if (valor === null) { (valores as Record<string, unknown>)[k] = null; continue }
        if (k === 'comissao_modo') {
            if (MODOS_DA_COMISSAO.some((m) => m.valor === valor)) valores.comissao_modo = valor as ModoDoPerfil
            else erros.push(`${rotulo}: escolha Proporcional ou Congelada.`)
        } else if (ehPercentual(valor)) (valores as Record<string, unknown>)[k] = valor
        else erros.push(`${rotulo}: um número de 0 a 100, ou vazio.`)
    }
    if (erros.length || familia === null) return { ok: false, erros }
    return { ok: true, familia, valores }
}

/** A linha gravada, como a tela a lê: o que não é da forma vira vazio (nunca um valor inventado). */
export function valoresDaLinha(l: Record<string, unknown>): ValoresDoPerfil {
    const pct = (x: unknown) => (x === null || x === undefined || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null)
    return {
        comissao_modo: MODOS_DA_COMISSAO.some((m) => m.valor === l.comissao_modo) ? (l.comissao_modo as ModoDoPerfil) : null,
        comissao_percentual: pct(l.comissao_percentual),
        lucro_projetado_percentual: pct(l.lucro_projetado_percentual),
        reserva_tecnica_percentual: pct(l.reserva_tecnica_percentual),
    }
}
