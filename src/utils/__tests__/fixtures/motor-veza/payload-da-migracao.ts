/**
 * O payload do motor VEZA, LIDO DA MIGRAÇÃO (a mesma fonte que o banco recebe) — nunca de uma cópia: os portões do motor VEZA e a carga em
 * produção não podem divergir. Monta a `Tipologia` do avaliador a partir das linhas do payload.
 */
import fs from 'fs'
import path from 'path'
import type { Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'

export const DIR_DAS_MIGRACOES = path.join(__dirname, '../../../../../supabase/migrations')
/** A SEMENTE (cria o motor) e, depois dela, os lotes de carga e a conferência: a API de gestão do Supabase recusa corpo grande (413), então a carga vai em vários arquivos. */
export const ARQUIVO_DA_MIGRACAO = path.join(DIR_DAS_MIGRACOES, '20261201000001_motor_veza_aluminio.sql')
export const ARQUIVOS_DA_CARGA = (versao: 'v1' | 'v2' = 'v1'): string[] =>
    fs.readdirSync(DIR_DAS_MIGRACOES)
        .filter((f) => (versao === 'v1'
            ? /^20261201\d+_motor_veza_aluminio.*\.sql$/.test(f) || f === '20261201000060_liga_motor_veza_a_aluminio.sql'
            : /^20261202\d+_motor_veza_aluminio_v2.*\.sql$/.test(f)))
        .sort().map((f) => path.join(DIR_DAS_MIGRACOES, f))

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Linha = Record<string, any>
export type Payload = Record<string, Linha[]> & { contagens: Record<string, number> }

/** Remonta o payload do motor: cada `-- @@LISTA <chave> <n>` das migrações traz o JSON da lista entre `$veza$` e `$veza$::jsonb`. */
export function lerPayloadDaMigracao(versao: 'v1' | 'v2' = 'v1'): Payload {
    const payload: Record<string, Linha[]> = {}
    let contagens: Record<string, number> | null = null
    const arquivos = ARQUIVOS_DA_CARGA(versao)
    if (arquivos.length < 3) throw new Error('migrações do motor VEZA não encontradas')
    for (const arq of arquivos) {
        const sql = fs.readFileSync(arq, 'utf8')
        const c = /-- @@CONTAGENS (\{.*\})/.exec(sql)
        if (c) contagens = JSON.parse(c[1])
        const partes = sql.split('-- @@LISTA ').slice(1)
        for (const parte of partes) {
            const chave = parte.slice(0, parte.indexOf(' '))
            const a = parte.indexOf('$veza$') + '$veza$'.length
            const b = parte.indexOf('$veza$::jsonb')
            if (a < 6 || b < a) throw new Error(`lista ${chave} sem JSON em ${arq}`)
            ;(payload[chave] ||= []).push(...JSON.parse(parte.slice(a, b)))
        }
    }
    if (!contagens) throw new Error('migração de conferência sem @@CONTAGENS')
    return { ...payload, contagens } as Payload
}

export function tipologiaDoPayload(p: Payload, codigo: string): Tipologia {
    const d = p.detalhes.find((x) => x.tipologia === codigo)
    if (!d) throw new Error(`tipologia ${codigo} não está no payload`)
    const da = (k: string) => p[k].filter((x) => x.tipologia === codigo)
    return {
        codigo,
        detalhe: { larg_min_mm: d.larg_min_mm ?? null, larg_max_mm: d.larg_max_mm ?? null, alt_min_mm: d.alt_min_mm ?? null, alt_max_mm: d.alt_max_mm ?? null },
        variaveis: da('variaveis_da_tipologia').map((x) => ({ variavel: x.variavel, descricao: x.descricao, padrao: x.padrao ?? null, condicao: x.condicao, opcoes: x.opcoes ?? null, condicao_opcoes: x.condicao_opcoes ?? null })),
        formulas: da('formulas_da_tipologia').map((x) => ({ variavel: x.variavel, formula: x.formula })),
        perfis: da('perfis').map((x) => ({ perfil: x.perfil, descricao: x.descricao ?? '', corte: x.corte ?? '', qtd: x.qtd, medida: x.medida, posicao: x.posicao ?? '', esp_vidro: x.esp_vidro ?? null, condicao: x.condicao ?? 'sempre', obs: x.obs ?? null })),
        validacoes: da('validacoes').map((x) => ({ condicao: x.condicao_valida, mensagem: x.mensagem })),
        insumos: da('insumos').map((x) => ({ insumo: x.insumo, descricao: x.descricao, qtd: x.qtd, condicao: x.condicao ?? 'sempre', esp_vidro: x.esp_vidro ?? null, obs: x.obs ?? null })),
        vidros: da('vidros').map((x) => ({ vidro: x.vidro, largura: x.largura, altura: x.altura, qtd: x.qtd, fixacao: x.fixacao, condicao: x.condicao ?? 'sempre', esp_vidro: x.esp_vidro ?? null })),
    }
}
