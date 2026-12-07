/**
 * A permissão por SEÇÃO do menu (dono do produto, 07/12/2026): "a premissa da permissão é por seção do menu... a gente vê pelo
 * rótulo do menu... e tudo que contém dentro dele fica pré-acionado". O rótulo da seção, em Permissões de Acesso, tem o mesmo
 * Não ver / Visualizar / Editar dos itens: escolher ali aplica a todos os itens da seção, e cada item continua ajustável.
 * Nada muda na gravação: as chaves são as dos módulos, como antes.
 */
export type EstadoDaPermissao = 'none' | 'view' | 'edit'
export type Permissoes = Record<string, { can_view: boolean; can_edit: boolean }>

export function estadoDoModulo(perms: Permissoes, modulo: string): EstadoDaPermissao {
    const p = perms[modulo]
    if (p?.can_edit) return 'edit'
    if (p?.can_view) return 'view'
    return 'none'
}

/** O estado da seção: o comum a todos os itens, ou `null` quando eles diferem (a seção fica sem marca). */
export function estadoDaSecao(perms: Permissoes, modulos: readonly string[]): EstadoDaPermissao | null {
    if (modulos.length === 0) return null
    const primeiro = estadoDoModulo(perms, modulos[0])
    return modulos.every((m) => estadoDoModulo(perms, m) === primeiro) ? primeiro : null
}

export function comEstado(perms: Permissoes, modulos: readonly string[], estado: EstadoDaPermissao): Permissoes {
    const novas = { ...perms }
    for (const m of modulos) novas[m] = { can_view: estado === 'view' || estado === 'edit', can_edit: estado === 'edit' }
    return novas
}
