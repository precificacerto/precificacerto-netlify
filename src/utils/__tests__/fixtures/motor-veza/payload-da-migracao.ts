/**
 * O payload do motor VEZA, LIDO DA MIGRAÇÃO (a mesma fonte que o banco recebe) — nunca de uma cópia: os portões do motor VEZA e a carga em
 * produção não podem divergir. Monta a `Tipologia` do avaliador a partir das linhas do payload.
 */
import fs from 'fs'
import path from 'path'
import type { Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'

export const DIR_DAS_MIGRACOES = path.join(__dirname, '../../../../../supabase/migrations')
const arquivos = () => fs.readdirSync(DIR_DAS_MIGRACOES).filter((f) => /^2026120100\d{4}_motor_veza_/.test(f)).sort()
/** O arquivo que cria o motor, os de carga (20261201000010-49) e o de conferência (20261201000050), em ordem. */
export const ARQUIVOS_DA_CARGA = () => arquivos()
export const ARQUIVO_DA_CRIACAO = '20261201000001_motor_veza_aluminio.sql'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Linha = Record<string, any>
export type Payload = Record<string, Linha[]> & { contagens: Record<string, number> }

const jsonDe = (sql: string): unknown => {
    const a = sql.indexOf('$veza$') + '$veza$'.length
    const b = sql.indexOf('$veza$::jsonb')
    if (a < 6 || b < a) throw new Error('payload $veza$ não encontrado na migração')
    return JSON.parse(sql.slice(a, b))
}

/** Remonta o payload INTEIRO do motor: o que a função recebe na criação mais todos os lotes, na ordem em que o pipeline os aplica. */
export function lerPayloadDaMigracao(): Payload {
    const payload = jsonDe(fs.readFileSync(path.join(DIR_DAS_MIGRACOES, ARQUIVO_DA_CRIACAO), 'utf8')) as Payload
    for (const f of arquivos()) {
        const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')
        const lista = /^-- LISTA: (\w+)$/m.exec(sql)?.[1]
        if (!lista) continue
        payload[lista] = [...(payload[lista] ?? []), ...(jsonDe(sql) as Linha[])]
    }
    return payload
}

export function tipologiaDoPayload(p: Payload, codigo: string): Tipologia {
    const d = p.detalhes.find((x) => x.tipologia === codigo)
    if (!d) throw new Error(`tipologia ${codigo} não está no payload`)
    const da = (k: string) => p[k].filter((x) => x.tipologia === codigo)
    return {
        codigo,
        detalhe: { larg_min_mm: d.larg_min_mm, larg_max_mm: d.larg_max_mm, alt_min_mm: d.alt_min_mm, alt_max_mm: d.alt_max_mm },
        variaveis: da('variaveis_da_tipologia').map((x) => ({ variavel: x.variavel, descricao: x.descricao, padrao: x.padrao, condicao: x.condicao, opcoes: x.opcoes, condicao_opcoes: x.condicao_opcoes })),
        formulas: da('formulas_da_tipologia').map((x) => ({ variavel: x.variavel, formula: x.formula })),
        perfis: da('perfis').map((x) => ({ perfil: x.perfil, descricao: x.descricao ?? '', corte: x.corte ?? '', qtd: x.qtd, medida: x.medida, posicao: x.posicao ?? '', esp_vidro: x.esp_vidro, condicao: x.condicao ?? 'sempre', obs: x.obs })),
        validacoes: da('validacoes').map((x) => ({ condicao: x.condicao_valida, mensagem: x.mensagem })),
        insumos: da('insumos').map((x) => ({ insumo: x.insumo, descricao: x.descricao, qtd: x.qtd, condicao: x.condicao ?? 'sempre', esp_vidro: x.esp_vidro, obs: x.obs })),
        vidros: da('vidros').map((x) => ({ vidro: x.vidro, largura: x.largura, altura: x.altura, qtd: x.qtd, fixacao: x.fixacao, condicao: x.condicao ?? 'sempre', esp_vidro: x.esp_vidro })),
    }
}
