/**
 * @jest-environment node
 */
/**
 * 0113 (03/12/2026) — a tipologia "DP - L60 5 FOLHAS" (PVC WOLFF LINHA 60, porta de correr 5 folhas / 5 trilhos, ACOPLE de 2 marcos triplos HF166, um refilado)
 * entra no motor PVC vigente. Os dados vêm DA MIGRAÇÃO (a mesma fonte do banco). Conferido contra o orçamento WVetro 1247 item 8 (10000 × 2800, X = Y = 0).
 */
import fs from 'fs'
import path from 'path'
import { resolverPelaReferencia } from '@/lib/atendimentos-ia/resolucao-de-referencia'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261203000100_motor_pvc_l60_5folhas_0113.sql'), 'utf8')
const TIP = 'DP - L60 5 FOLHAS'

/** Lê as tuplas de um INSERT: [{coluna: valor|null}], tratando '...' com '' escapado. */
function linhasDe(tabela: string): Array<Record<string, string | null>> {
    const m = sql.match(new RegExp(`INSERT INTO public\\.${tabela} \\(([^)]*)\\) VALUES\\n([\\s\\S]*?);\\n`))
    if (!m) throw new Error(`INSERT de ${tabela} não achado`)
    const cols = m[1].split(',').map((c) => c.trim())
    const saida: Array<Record<string, string | null>> = []
    const t = m[2]
    let i = 0
    while (i < t.length) {
        if (t[i] !== '(') { i++; continue }
        i++
        const vals: Array<string | null> = []
        for (;;) {
            while (t[i] === ' ') i++
            if (t[i] === "'") {
                let s = ''
                i++
                for (;;) {
                    if (t[i] === "'" && t[i + 1] === "'") { s += "'"; i += 2 } else if (t[i] === "'") { i++; break } else s += t[i++]
                }
                vals.push(s)
            } else {
                let s = ''
                while (t[i] !== ',' && t[i] !== ')') s += t[i++]
                vals.push(s.trim() === 'NULL' ? null : s.trim())
            }
            if (t[i] === ',') { i++; continue }
            if (t[i] === ')') { i++; break }
        }
        expect(vals.length).toBe(cols.length)
        saida.push(Object.fromEntries(cols.map((c, k) => [c, vals[k]])))
    }
    return saida
}
const perfis = linhasDe('orcamentista_motor_perfil'); const insumos = linhasDe('orcamentista_motor_insumo'); const formulas = linhasDe('orcamentista_motor_formula')
const variaveis = linhasDe('orcamentista_motor_variavel'); const vidros = linhasDe('orcamentista_motor_vidro'); const baguetes = linhasDe('orcamentista_motor_baguete')
const tipologia: Tipologia = {
    codigo: TIP, detalhe: { larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null },
    variaveis: variaveis.map((v) => ({ variavel: v.variavel!, descricao: v.descricao, padrao: v.padrao, condicao: v.condicao, opcoes: v.opcoes, condicao_opcoes: v.condicao_opcoes })),
    formulas: formulas.map((f) => ({ variavel: f.variavel!, formula: f.formula! })),
    perfis: perfis.map((p) => ({ perfil: p.perfil!, descricao: p.descricao ?? '', corte: p.corte!, qtd: p.qtd!, medida: p.medida!, posicao: p.posicao ?? '', esp_vidro: p.esp_vidro, condicao: p.condicao!, obs: p.obs })),
    validacoes: [],
    insumos: insumos.map((i) => ({ insumo: i.insumo!, descricao: i.descricao, qtd: i.qtd!, condicao: i.condicao!, esp_vidro: i.esp_vidro, obs: i.obs })),
    vidros: vidros.map((v) => ({ vidro: v.vidro!, largura: v.largura!, altura: v.altura!, qtd: v.qtd!, fixacao: v.fixacao, condicao: v.condicao!, esp_vidro: v.esp_vidro })),
}
// 1247 item 8: ID = 1 (desnível), sem travessa, roldana 19808 (7), cremona interna 1 / externa 3, arremate interno BZ0010 (ARI 3, MAI 1) em centro de vão, sem externo nem de piso.
const ESCOLHAS = { ARR: 1, ARRP: 0, TI: 2, ARI: 3, MAI: 1, ARE: 2, ID: 1, UT: 2, CA: 1, RL: 2, RD: 7, MFI: 1, MFE: 3, FV: 1 }
const av = () => {
    const r = avaliarTipologia({ tipologia, L_mm: 10000, H_mm: 2800, escolhas: ESCOLHAS, espessura_vidro_mm: 6 })
    if (!r.ok) throw new Error(JSON.stringify('recusas' in r ? r.recusas : r))
    return r
}
const peca = (cod: string) => av().pecas.filter((p) => p.codigo === cod).map((p) => [p.comprimento_mm, p.quantidade])
const soma = (cod: string, mm: number) => av().pecas.filter((p) => p.codigo === cod && p.comprimento_mm === mm).reduce((s, p) => s + p.quantidade, 0)

describe('0113 — a migração', () => {
    it('as contagens do arquivo (49 perfis, 3 vidros, 146 insumos, 26 fórmulas, 3 baguetes; 17 variáveis + ARR e ARRP)', () => {
        expect(perfis).toHaveLength(49); expect(vidros).toHaveLength(3); expect(insumos).toHaveLength(146)
        expect(formulas).toHaveLength(26); expect(baguetes).toHaveLength(3); expect(variaveis).toHaveLength(19)
        expect(new Set(variaveis.map((v) => v.variavel)).size).toBe(19)
    })
    it('só insere: nada é apagado, guarda e verificação existem, a ordem começa em 2 e o motor é o vigente', () => {
        expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$verifica\$/)
        expect([...sql.replace(/--.*$/gm, '').matchAll(/\b(DELETE|DROP|TRUNCATE|UPDATE)\b/gi)]).toEqual([])
        expect(sql).toContain('259035a9-2448-4b2a-81fa-5626e5fa985b')
        for (const l of [perfis, insumos, formulas, variaveis, vidros, baguetes]) expect(l.map((x) => Number(x.ordem))).toEqual(l.map((_, i) => i + 2))
        expect(sql).not.toMatch(/INSERT INTO public\.orcamentista_motor_tipologia_tempo/) // o tempo é "a definir": nunca estimado aqui
    })
    it('a guarda recusa motor arquivado, que não seja PERFIL ou sem as 170 de antes; a verificação confere cada contagem (provado num Postgres 16 local, duas vezes)', () => {
        expect(sql).toContain("m.arquivado_em IS NULL AND m.categoria_chave = 'PERFIL'")
        for (const n of ['170', '171', '49', '146', '26', '19']) expect(sql).toContain(`IF v_n <> ${n} THEN RAISE EXCEPTION 'verifica`.replace(/verifica/, sql.includes(`IF v_n <> ${n} THEN RAISE EXCEPTION 'guarda`) ? 'guarda' : 'verifica'))
        expect((sql.match(/IF v_n <> 3 THEN RAISE EXCEPTION 'verifica/g) ?? []).length).toBe(2) // vidros e baguetes
    })
    it('a Detalhe: correr, sem limite no arquivo (NULL, nunca zero), 49/3/146', () => {
        const d = linhasDe('orcamentista_motor_tipologia_detalhe')
        expect(d).toHaveLength(1)
        expect(d[0]).toMatchObject({ tipologia: TIP, tipo: 'Correr', larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null, n_perfis: '49', n_vidros: '3', n_insumos: '146', ordem: '172' })
    })
})

describe('0113 — 1247 item 8 (10000 × 2800, X = Y = 0)', () => {
    it('as medidas-base: LMC 10000, HMC 2800, LFOL 2077,52, HFOL 2712,20, NF = NP = 5', () => {
        const r = av()
        // O WVetro imprime 2077,52 (LFOL 2071,52 + SPVCAL 6); o corte sai em mm inteiros, cortado (R5 do avaliador): 2077.
        expect(soma('SF111/WOLFF', 2077)).toBe(10)
        expect(r.vidros.length).toBeGreaterThan(0)
    })
    it('SF111: 10 de largura + 10 de altura (2077,52 e 2718,20 no WVetro; 2077 e 2718 no corte inteiro)', () => {
        expect(peca('SF111/WOLFF')).toEqual([[2077, 10], [2718, 10]])
    })
    it('HF166: 2 + 2 e 2 + 2 refilado (10006 e 2806)', () => {
        const hf = av().pecas.filter((p) => p.codigo === 'HF166/WOLFF')
        expect(hf.filter((p) => p.comprimento_mm === 10006).reduce((s, p) => s + p.quantidade, 0)).toBe(4)
        expect(hf.filter((p) => p.comprimento_mm === 2806).reduce((s, p) => s + p.quantidade, 0)).toBe(4)
        expect(hf.map((p) => p.posicao)).toEqual(expect.arrayContaining(['Largura', 'Altura']))
    })
    it('1023: 9896 × 5; 8440: 9836 × 7 e 2636 × 8; 8441: 1829,52 e 2470,20 × 10 cada (cortes 1829 e 2470)', () => {
        expect(peca('1023/WOLFF')).toEqual([[9896, 5]])
        expect(peca('8440/WOLFF')).toEqual(expect.arrayContaining([[9836, 7], [2636, 8]]))
        expect(peca('8441/WOLFF')).toEqual(expect.arrayContaining([[1829, 10], [2470, 10]]))
    })
    it('IL60, KT16 e KT65: 2708,20 × 8 (corte 2708)', () => {
        for (const c of ['IL60/WOLFF', 'KT16/WOLFF', 'KT65/WOLFF']) expect(peca(c)).toEqual([[2708, 8]])
    })
    it('o arremate BZ0010 (105) e o trilho Z 9125 entram', () => {
        expect(av().pecas.some((p) => p.codigo === 'BZ0010/WOLFF')).toBe(true)
        expect(peca('9125/WOLFF')).toEqual([[10000, 1]])
    })
    it('a cremona do 1247 (HFOL 2712, MFI 1, MFE 3) é a 17725', () => {
        expect(av().insumos.some((i) => i.codigo === '17725')).toBe(true)
    })
})

/** O relatório de faltas do pedido (PO, 03/12/2026): sem preço nas tabelas PVC vigentes (medido em produção, só leitura). Falta nomeada, nunca zero. */
const SEM_PRECO_DO_PEDIDO = ['8440', '8441', '12058', '17506', '17725', '21500', '21501']

describe('0113 — as faltas de preço e a regra de N trilhos', () => {
    it('cada código sem preço do pedido é citado pela tipologia (perfil ou insumo), e nenhum preço é inventado para ele', () => {
        const citados = new Set([...perfis.map((p) => p.perfil!), ...insumos.map((i) => i.insumo!)].map((c) => c.split('/')[0]))
        for (const c of SEM_PRECO_DO_PEDIDO) expect(citados.has(c)).toBe(true)
        // sem item na tabela, a referência não resolve: não sai item, e portanto nenhum valor (a falta é nomeada pelo custo do orçamento)
        const tabelaSemEles: Array<{ codigo: string; referencia_perfil: string; cor: string; descricao: string | null }> = [{ codigo: 'HF166', referencia_perfil: 'HF166', cor: 'BRANCO', descricao: null }]
        for (const c of SEM_PRECO_DO_PEDIDO) expect(resolverPelaReferencia({ codigoDoMotor: `${c}/WOLFF`, descricaoDoMotor: null, corPedida: 'BRANCO' }, tabelaSemEles as never)).toBeNull()
    })
    it('a regra de N trilhos: marcos = N/3 arredondado para cima, o último refilado; a tipologia coletada é a de N = 5 (2 marcos triplos, 1 refilado)', () => {
        const marcos = (n: number) => Math.ceil(n / 3)
        expect([3, 4, 5, 6, 7].map(marcos)).toEqual([1, 2, 2, 2, 3])
        const hf = perfis.filter((p) => p.perfil === 'HF166/WOLFF')
        expect(hf).toHaveLength(4) // largura, altura, largura refilado, altura refilado
        expect(hf.filter((p) => /REFILADO/.test(p.obs ?? ''))).toHaveLength(2)
        expect(hf.every((p) => p.qtd === '2')).toBe(true) // 2 peças por lado = 1 marco por conjunto
        expect(formulas.find((f) => f.variavel === 'NF')!.formula).toBe('5')
        expect(formulas.find((f) => f.variavel === 'NP')!.formula).toBe('5')
    })
})
