/**
 * @jest-environment node
 */
/**
 * 0112 (02/12/2026) — as famílias PORTA INTERNA MJ e NV (REVENDA) da De Paula. Os dados vêm DA MIGRAÇÃO (a mesma fonte do banco): os dois motores
 * simples e as 5 tabelas. O preço da porta é o do item da tabela (custo líquido = custo, todos os créditos 0), achado por (referência, cor); as regras
 * do PO (adendo de 02/12/2026): MJ com LM > 185 ou H > 2150 soma 1x PI-AD-MEDIDA (80,00); a pintura laca vale 220,00 e a bandeira 340,00.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia, type Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { resolverPelaReferencia, type ItemResolvivel } from '@/lib/atendimentos-ia/resolucao-de-referencia'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261202000200_portas_internas_mj_nv_0112.sql'), 'utf8')
const motores = [...sql.matchAll(/\$motor\$(\{[\s\S]*?\})\$motor\$::jsonb/g)].map((m) => JSON.parse(m[1]) as Record<string, any>) // eslint-disable-line @typescript-eslint/no-explicit-any
const [MJ, NV] = motores
type Linha = ItemResolvivel & { custo: number; custo_liquido: number; tabela: string }
const blocos = [...sql.matchAll(/INSERT INTO public\.orcamentista_tabela \([^\n]*?'(PORTA_INTERNA_(?:MJ|NV))', true[\s\S]*?\n\s*INSERT INTO public\.orcamentista_tabela_item [^\n]*? VALUES\n([\s\S]*?);\n/g)]
const itens: Record<'MJ' | 'NV', Linha[]> = { MJ: [], NV: [] }
for (const b of blocos) {
    const fam = b[1].endsWith('MJ') ? 'MJ' : 'NV'
    for (const l of b[2].split('\n')) {
        const m = l.match(/^\s*\(v_tab, '([^']+)', '((?:[^']|'')*)', '([^']+)', (NULL|'[^']+'), ([\d.]+), ([\d.]+), 0, 0,/)
        if (!m) continue
        itens[fam].push({ codigo: m[1], descricao: m[2], referencia_perfil: m[3], cor: m[4] === 'NULL' ? null : m[4].slice(1, -1), custo: Number(m[5]), custo_liquido: Number(m[6]), tabela: b[1] })
    }
}
const tip = (motor: Record<string, any>, codigo: string): Tipologia => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    codigo, detalhe: { larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null },
    variaveis: motor.variaveis_da_tipologia.filter((v: any) => v.tipologia === codigo).map((v: any) => ({ variavel: v.variavel, descricao: v.descricao, padrao: v.padrao, condicao: v.condicao, opcoes: v.opcoes, condicao_opcoes: v.condicao_opcoes })), // eslint-disable-line @typescript-eslint/no-explicit-any
    formulas: motor.formulas_da_tipologia.filter((f: any) => f.tipologia === codigo).map((f: any) => ({ variavel: f.variavel, formula: f.formula })), // eslint-disable-line @typescript-eslint/no-explicit-any
    perfis: [], validacoes: [],
    insumos: motor.insumos.filter((i: any) => i.tipologia === codigo).map((i: any) => ({ insumo: i.insumo, descricao: i.descricao, qtd: i.qtd, condicao: i.condicao, esp_vidro: i.esp_vidro, obs: i.obs })), // eslint-disable-line @typescript-eslint/no-explicit-any
})
/** O preço do pedido: cada insumo que o motor liga, pelo (referência, cor) da tabela da família. */
function precoDe(fam: 'MJ' | 'NV', codigo: string, L: number, H: number, cor: string, escolhas: Record<string, number> = {}) {
    const motor = fam === 'MJ' ? MJ : NV
    const r = avaliarTipologia({ tipologia: tip(motor, codigo), L_mm: L, H_mm: H, escolhas })
    if (!r.ok) throw new Error(JSON.stringify('recusas' in r ? r.recusas : r))
    let total = 0
    const linhas: Array<{ codigo: string; q: number; valor: number }> = []
    for (const i of r.insumos) {
        const res = resolverPelaReferencia({ codigoDoMotor: i.codigo, descricaoDoMotor: null, corPedida: cor }, itens[fam])
        if (!res || !('item' in res)) throw new Error(`sem preço: ${i.codigo} ${JSON.stringify(res)}`)
        const item = res.item as Linha
        linhas.push({ codigo: i.codigo, q: i.quantidade, valor: item.custo_liquido })
        total += item.custo_liquido * i.quantidade
    }
    return { total: Math.round(total * 100) / 100, linhas }
}

describe('0112 — a migração', () => {
    it('dois motores (MJ 6 tipologias, NV 4); 30 itens de preço; custo líquido = custo e crédito 0 em todos', () => {
        expect(motores).toHaveLength(2)
        expect(MJ.detalhes).toHaveLength(6); expect(NV.detalhes).toHaveLength(4)
        expect(itens.MJ.length + itens.NV.length).toBe(30)
        for (const i of [...itens.MJ, ...itens.NV]) expect(i.custo_liquido).toBe(i.custo)
    })
    it('a guarda e a verificação existem, a sigla tem 3 letras, e nada é apagado', () => {
        expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$verifica\$/)
        expect(sql).toContain("'PMJ'"); expect(sql).toContain("'PNV'")
        expect([...sql.replace(/--.*$/gm, '').matchAll(/\b(DELETE|DROP|TRUNCATE)\b/gi)]).toEqual([])
        expect(sql).toMatch(/'REVENDA'/)
    })
    it('o NV não tem a categoria ADICIONAL nem o insumo de medida; o MJ não tem variável de guarnição nem item de usinagem', () => {
        expect(NV.insumos.some((i: any) => i.insumo === 'PI-AD-MEDIDA')).toBe(false) // eslint-disable-line @typescript-eslint/no-explicit-any
        expect(sql.replace(/--.*$/gm, '')).not.toMatch(/USINAGEM/i)
        expect(MJ.variaveis_da_tipologia.some((v: any) => /GUARN/i.test(v.variavel + v.descricao))).toBe(false) // eslint-disable-line @typescript-eslint/no-explicit-any
    })
})

describe('0112 — o preço pelos casos do PO', () => {
    it('MJ giro Pet Branco 800×2100, marco 140 = 1.487,91', () => {
        expect(precoDe('MJ', 'PI-GIRO', 800, 2100, 'BRANCO', { LM: 140 }).total).toBe(1487.91)
    })
    it('MJ giro Preto 800×2200, marco 200 = 1.793,88 + 80,00 do adicional de medida', () => {
        const r = precoDe('MJ', 'PI-GIRO', 800, 2200, 'PRETO', { LM: 200 })
        expect(r.total).toBe(1873.88)
        expect(r.linhas.find((l) => l.codigo === 'PI-AD-MEDIDA')).toMatchObject({ q: 1, valor: 80 })
    })
    it('o adicional de medida só entra com LM > 185 OU H > 2150 (a fronteira: 185 e 2150 não)', () => {
        const tem = (L: number, H: number, LM: number) => precoDe('MJ', 'PI-GIRO', L, H, 'BRANCO', { LM }).linhas.some((l) => l.codigo === 'PI-AD-MEDIDA')
        expect(tem(800, 2150, 185)).toBe(false); expect(tem(800, 2150, 186)).toBe(true); expect(tem(800, 2151, 185)).toBe(true)
    })
    it('NV correr Pet Branco = 1.450,00, sem regra de medida mesmo com marco 200 e altura 2200', () => {
        expect(precoDe('NV', 'PI-CORRER', 900, 2100, 'BRANCO', { LM: 140 }).total).toBe(1450)
        expect(precoDe('NV', 'PI-CORRER', 900, 2200, 'BRANCO', { LM: 200 }).total).toBe(1450)
    })
    it('MJ giro Branco 800×2100 marco 140 com pintura laca + bandeira + negativo 2 lados = 2.123,91', () => {
        expect(precoDe('MJ', 'PI-GIRO', 800, 2100, 'BRANCO', { LM: 140, PIN: 1, BAN: 1, NEG: 2 }).total).toBe(2123.91)
    })
    it('a pintura laca vale 220,00 e a bandeira 340,00', () => {
        const r = precoDe('MJ', 'PI-GIRO', 800, 2100, 'BRANCO', { LM: 140, PIN: 1, BAN: 1 })
        expect(r.linhas.find((l) => l.codigo === 'PI-AD-PINTURA-LACA')?.valor).toBe(220)
        expect(r.linhas.find((l) => l.codigo === 'PI-AD-BANDEIRA')?.valor).toBe(340)
    })
})
