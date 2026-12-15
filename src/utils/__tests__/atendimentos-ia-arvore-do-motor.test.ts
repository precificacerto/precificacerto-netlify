/**
 * @jest-environment node
 *
 * PORTÃO — A ÁRVORE DO MOTOR (dono do produto, 15/12/2026): Fornecedor → Linha → Série → Tipologia, lida da coluna `linha` do arquivo.
 *   - os 19 valores distintos da `linha` do motor VEZA v2 em produção, medidos em 15/12/2026, cada um com a linha e a série que a tela mostra
 *     (`a-coluna-que-parece-enumeracao.md`: os valores distintos são a medição);
 *   - a linha vazia não some (vai a "Sem linha no arquivo"), e a ordem da árvore;
 *   - a ROTA: só super admin, só GET, o id, a tipologia, o 404, o 500, a paginação de mil em mil e as abas de UMA tipologia.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { linhaESerie, montarArvore, SEM_LINHA } from '@/lib/atendimentos-ia/arvore-do-motor'

/** Os 19 valores de `orcamentista_motor_tipologia.linha` do VEZA Alumínio v2, medidos em produção em 15/12/2026, com a leitura esperada. */
const MEDIDOS_EM_PRODUCAO: Array<[string, string, string | null]> = [
    ['VEZA | ACOPLE', 'ACOPLE', null],
    ['VEZA | BELÍSSIMA 40', 'BELÍSSIMA', '40'],
    ['VEZA | BELÍSSIMA 65', 'BELÍSSIMA', '65'],
    ['VEZA | BELÍSSIMA 80', 'BELÍSSIMA', '80'],
    ['VEZA | FIXO', 'FIXO', null],
    ['VEZA | LINHA 25', 'LINHA', '25'],
    ['VEZA | LINHA 30', 'LINHA', '30'],
    ['VEZA | LINHA 42', 'LINHA', '42'],
    ['VEZA | LINHA 45 EURO DOOR', 'LINHA 45 EURO DOOR', null],
    ['VEZA | MAXIM-AR', 'MAXIM-AR', null],
    ['VEZA | PIVOTANTE MINIMALISTA', 'PIVOTANTE MINIMALISTA', null],
    ['VEZA | PORTÃO CONTRA PESO', 'PORTÃO CONTRA PESO', null],
    ['VEZA | PORTÃO DE CORRER', 'PORTÃO DE CORRER', null],
    ['VEZA | PORTÃO DE GIRO', 'PORTÃO DE GIRO', null],
    ['VEZA | REVESTIMENTO', 'REVESTIMENTO', null],
    ['VEZA | ROMANA 125', 'ROMANA', '125'],
    ['VEZA | ROMANA 60', 'ROMANA', '60'],
    ['VEZA | ROMANA 80', 'ROMANA', '80'],
    ['VEZA | STRONG LINE MINIMALISTA', 'STRONG LINE MINIMALISTA', null],
]

describe('(1) a linha e a série', () => {
    it.each(MEDIDOS_EM_PRODUCAO)('%s → linha %s, série %s', (texto, linha, serie) => {
        expect(linhaESerie(texto)).toEqual({ linha, serie })
    })
    it('sem " | " o texto inteiro é a linha; o número no fim ainda é série', () => {
        expect(linhaESerie('EUROPA 42')).toEqual({ linha: 'EUROPA', serie: '42' })
        expect(linhaESerie('DESIGN')).toEqual({ linha: 'DESIGN', serie: null })
    })
    it('nula, vazia, só espaço ou só o fornecedor: "Sem linha no arquivo", nunca some', () => {
        for (const t of [null, '', '   ', 'VEZA | ']) expect(linhaESerie(t)).toEqual({ linha: SEM_LINHA, serie: null })
    })
    it('o número só é série no FIM: "LINHA 45 EURO DOOR" não tem série, e "40X" não é número', () => {
        expect(linhaESerie('VEZA | BELÍSSIMA 40X')).toEqual({ linha: 'BELÍSSIMA 40X', serie: null })
    })
})

describe('(2) a árvore', () => {
    const arvore = montarArvore([
        { tipologia: 'BL65-PC200', linha: 'VEZA | BELÍSSIMA 65', descricao: 'PORTA' },
        { tipologia: 'BL40-JC200', linha: 'VEZA | BELÍSSIMA 40', descricao: 'JANELA' },
        { tipologia: 'BL40-100', linha: 'VEZA | BELÍSSIMA 40', descricao: null },
        { tipologia: 'RO125-PC200', linha: 'VEZA | ROMANA 125', descricao: null },
        { tipologia: 'RO60-JC200', linha: 'VEZA | ROMANA 60', descricao: null },
        { tipologia: 'X-1', linha: null, descricao: null },
        { tipologia: 'BELMAX-200', linha: 'VEZA | MAXIM-AR', descricao: null },
    ])
    it('linhas em ordem alfabética, "Sem linha no arquivo" por último, com o total de cada uma', () => {
        expect(arvore.map((l) => [l.linha, l.total])).toEqual([['BELÍSSIMA', 3], ['MAXIM-AR', 1], ['ROMANA', 2], [SEM_LINHA, 1]])
    })
    it('séries em ordem NUMÉRICA (60 antes de 125) e tipologias por código', () => {
        expect(arvore[2].series.map((s) => s.serie)).toEqual(['60', '125'])
        expect(arvore[0].series.map((s) => [s.serie, s.tipologias.map((t) => t.tipologia)])).toEqual([['40', ['BL40-100', 'BL40-JC200']], ['65', ['BL65-PC200']]])
    })
    it('a linha sem série tem uma série nula, e a descrição viaja com a tipologia', () => {
        expect(arvore[1].series).toEqual([{ serie: null, tipologias: [{ tipologia: 'BELMAX-200', descricao: null }] }])
        expect(arvore[0].series[0].tipologias[1].descricao).toBe('JANELA')
    })
})

// ── (3) A ROTA ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const MOTOR = '00000000-0000-4000-8000-0000000000b1'
const estado = {
    superAdmin: true,
    falhar: false,
    orcamentista_motor: [{ id: MOTOR, nome: 'VEZA Alumínio v2', arquivado_em: null, fornecedor_id: 'f1' }] as Array<Record<string, unknown>>,
    orcamentista_fornecedor: [{ id: 'f1', nome: 'VEZA' }] as Array<Record<string, unknown>>,
    orcamentista_motor_tipologia: [] as Array<Record<string, unknown>>,
    orcamentista_motor_tipologia_detalhe: [] as Array<Record<string, unknown>>,
    orcamentista_motor_perfil: [] as Array<Record<string, unknown>>,
    orcamentista_motor_insumo: [] as Array<Record<string, unknown>>,
    orcamentista_motor_vidro: [] as Array<Record<string, unknown>>,
    orcamentista_motor_variavel: [] as Array<Record<string, unknown>>,
    orcamentista_motor_formula: [] as Array<Record<string, unknown>>,
    selecoes: [] as Array<[string, string]>,
}
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (nome: string) => {
            const filtros: Array<[string, unknown]> = []
            let faixa: [number, number] | null = null
            let ordem: string | null = null
            const q: Record<string, unknown> = {}
            q.select = (cols: string) => { estado.selecoes.push([nome, cols]); return q }
            q.eq = (c: string, v: unknown) => { filtros.push([c, v]); return q }
            q.order = (c: string) => { ordem = c; return q }
            q.range = (a: number, b: number) => { faixa = [a, b]; return q }
            q.then = (ok: (r: unknown) => unknown) => {
                if (estado.falhar) return Promise.resolve({ data: null, error: { message: 'caiu', code: 'XX000' } }).then(ok)
                let linhas = ((estado as unknown as Record<string, Array<Record<string, unknown>>>)[nome]).filter((l) => filtros.every(([c, v]) => l[c] === v))
                if (ordem === 'ordem') linhas = [...linhas].sort((a, b) => (a.ordem as number) - (b.ordem as number))
                linhas = faixa ? linhas.slice(faixa[0], faixa[1] + 1) : linhas.slice(0, 1000)
                return Promise.resolve({ data: linhas, error: null }).then(ok)
            }
            return q
        },
    },
}))
jest.mock('@/lib/get-caller-tenant', () => ({
    superAdminOu404: async (_req: unknown, res: { status: (n: number) => { json: (b: unknown) => unknown } }): Promise<{ user_id: string; tenant_id: null; role: string; is_super_admin: boolean } | null> => {
        if (estado.superAdmin) return { user_id: 'u1', tenant_id: null, role: 'super_admin', is_super_admin: true }
        res.status(404).json({ error: 'Not found' })
        return null
    },
}))
// eslint-disable-next-line @typescript-eslint/no-require-imports
const rota = require('@/pages/api/super-admin/atendimentos-ia/motores/[id]/tipologias').default as (req: NextApiRequest, res: NextApiResponse) => Promise<unknown>
async function chamar(query: Record<string, unknown>, metodo = 'GET') {
    const r = { status: 0, corpo: undefined as unknown }
    const res = { status(n: number) { r.status = n; return res }, json(b: unknown) { r.corpo = b; return res }, setHeader() { return res } }
    await rota({ method: metodo, query } as unknown as NextApiRequest, res as unknown as NextApiResponse)
    return r as { status: number; corpo: Record<string, unknown> }
}

const tip = (tipologia: string, linha: string | null, motor = MOTOR) => ({ motor_id: motor, tipologia, linha })
beforeEach(() => {
    estado.superAdmin = true
    estado.falhar = false
    estado.selecoes = []
    estado.orcamentista_motor_tipologia = [tip('BL40-PC200VZ', 'VEZA | BELÍSSIMA 40'), tip('BL65-PC200VZ', 'VEZA | BELÍSSIMA 65'), tip('OUTRO', 'X | Y', 'outro-motor')]
    estado.orcamentista_motor_tipologia_detalhe = [{ motor_id: MOTOR, tipologia: 'BL40-PC200VZ', descricao: 'PORTA DE CORRER 2 FOLHAS', tipo: 'Porta', larg_min_mm: null, larg_max_mm: 3000, alt_min_mm: 600, alt_max_mm: 2600 }]
    estado.orcamentista_motor_perfil = [
        { motor_id: MOTOR, tipologia: 'BL40-PC200VZ', ordem: 2, perfil: 'US-280/VEZA', descricao: 'PALHETA', corte: '90/90', qtd: '36', medida: '(L-FEL-136)/2', posicao: null, esp_vidro: null, condicao: 'sempre', obs: null, cor_fixa: null },
        { motor_id: MOTOR, tipologia: 'BL40-PC200VZ', ordem: 1, perfil: 'CL-006/VEZA', descricao: 'CANTONEIRA', corte: '90/90', qtd: '2', medida: 'H-FEH', posicao: null, esp_vidro: null, condicao: 'sempre', obs: null, cor_fixa: 'NATURAL' },
        { motor_id: MOTOR, tipologia: 'BL65-PC200VZ', ordem: 1, perfil: 'US-280/VEZA', descricao: 'PALHETA', corte: null, qtd: '34', medida: 'L', posicao: null, esp_vidro: null, condicao: 'sempre', obs: null, cor_fixa: null },
    ]
    estado.orcamentista_motor_formula = [{ motor_id: MOTOR, tipologia: 'BL40-PC200VZ', ordem: 1, variavel: 'HFOL', descricao: null, formula: '(H-FEH-130)' }]
})

describe('(3) a rota', () => {
    it('só o super admin; só GET; o id tem de ser id; a tipologia tem de ser código', async () => {
        estado.superAdmin = false
        expect((await chamar({ id: MOTOR })).status).toBe(404)
        estado.superAdmin = true
        expect((await chamar({ id: MOTOR }, 'POST')).status).toBe(405)
        expect((await chamar({ id: 'x' })).status).toBe(400)
        expect((await chamar({ id: MOTOR, tipologia: '' })).status).toBe(400)
        expect((await chamar({ id: MOTOR, tipologia: ['A', 'B'] })).status).toBe(400)
        expect((await chamar({ id: MOTOR, tipologia: 'A'.repeat(201) })).status).toBe(400)
        expect((await chamar({ id: MOTOR, tipologia: 'A'.repeat(200) })).status).toBe(404)
    })
    it('o motor que não existe é 404; a falha do banco é 500 com a frase', async () => {
        expect((await chamar({ id: '00000000-0000-4000-8000-0000000000ff' })).status).toBe(404)
        estado.falhar = true
        const r = await chamar({ id: MOTOR })
        expect(r.status).toBe(500)
        expect(JSON.stringify(r.corpo)).toContain('Não foi possível ler as tipologias do motor.')
    })
    it('a árvore: o fornecedor, as linhas e séries, só as tipologias DESTE motor, com a descrição da Detalhe', async () => {
        const r = await chamar({ id: MOTOR })
        expect(r.status).toBe(200)
        expect(r.corpo.motor).toEqual({ id: MOTOR, nome: 'VEZA Alumínio v2', arquivado: false, fornecedor: 'VEZA' })
        expect(r.corpo.total).toBe(2)
        expect(r.corpo.linhas).toEqual([{ linha: 'BELÍSSIMA', total: 2, series: [
            { serie: '40', tipologias: [{ tipologia: 'BL40-PC200VZ', descricao: 'PORTA DE CORRER 2 FOLHAS' }] },
            { serie: '65', tipologias: [{ tipologia: 'BL65-PC200VZ', descricao: null }] },
        ] }])
    })
    it('pagina de mil em mil: com 2.500 tipologias, nenhuma fica de fora', async () => {
        estado.orcamentista_motor_tipologia = Array.from({ length: 2500 }, (_, i) => tip(`T${String(i).padStart(4, '0')}`, 'VEZA | LINHA 30'))
        const r = await chamar({ id: MOTOR })
        expect(r.corpo.total).toBe(2500)
        expect((r.corpo.linhas as Array<{ total: number }>)[0].total).toBe(2500)
    })
    it('UMA tipologia: a Detalhe, a linha e a série, e as abas só dela, na ordem do arquivo, com a cor fixa', async () => {
        const r = await chamar({ id: MOTOR, tipologia: 'BL40-PC200VZ' })
        expect(r.status).toBe(200)
        expect(r.corpo.linha).toBe('BELÍSSIMA')
        expect(r.corpo.serie).toBe('40')
        expect(r.corpo.linha_do_arquivo).toBe('VEZA | BELÍSSIMA 40')
        expect(r.corpo.detalhe).toEqual({ descricao: 'PORTA DE CORRER 2 FOLHAS', tipo: 'Porta', larg_min_mm: null, larg_max_mm: 3000, alt_min_mm: 600, alt_max_mm: 2600 })
        const abas = r.corpo.abas as Record<string, Array<Record<string, unknown>>>
        expect(abas.perfis.map((p) => [p.perfil, p.qtd, p.medida, p.cor_fixa])).toEqual([['CL-006/VEZA', '2', 'H-FEH', 'NATURAL'], ['US-280/VEZA', '36', '(L-FEL-136)/2', null]])
        expect(abas.formulas.map((f) => [f.variavel, f.formula])).toEqual([['HFOL', '(H-FEH-130)']])
        expect(abas.insumos).toEqual([])
        expect(abas.vidros).toEqual([])
        expect(abas.variaveis).toEqual([])
        expect(estado.selecoes.find(([t]) => t === 'orcamentista_motor_perfil')![1]).toContain('cor_fixa')
    })
    it('a tipologia de OUTRO motor, ou que não existe, é 404 nomeando o código', async () => {
        for (const codigo of ['OUTRO', 'NAO-EXISTE']) {
            const r = await chamar({ id: MOTOR, tipologia: codigo })
            expect(r.status).toBe(404)
            expect(r.corpo.error).toBe(`A tipologia ${codigo} não está neste motor.`)
        }
    })
    it('a tipologia sem Detalhe vem com detalhe nulo, não com limites zerados', async () => {
        const r = await chamar({ id: MOTOR, tipologia: 'BL65-PC200VZ' })
        expect(r.corpo.detalhe).toBeNull()
    })
})
