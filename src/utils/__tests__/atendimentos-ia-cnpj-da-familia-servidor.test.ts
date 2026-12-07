/**
 * @jest-environment node
 *
 * PORTÃO — O CNPJ DA FAMÍLIA, lido do banco (dono do produto, 06/12/2026): `lerCnpjDasFamilias` devolve o regime e a alíquota do DAS do CNPJ a que
 * as famílias do orçamento pertencem. Sem vínculo: `null` (vale o regime da empresa). Vínculos diferentes: recusa nomeada. DAS nulo segue nulo
 * (nunca zero: quem recusa o preço é `formarPrecoDoOrcamento`). Migração ainda não aplicada: `null`, o preço segue como sempre. Tudo pelo `tenant_id`.
 */
export {}
type Linha = Record<string, unknown>
const estado = { db: {} as Record<string, Linha[]>, erros: {} as Record<string, { code?: string; message: string }>, filtros: [] as Array<[string, string, unknown]> }
function cliente() {
    return {
        from: (tabela: string) => {
            const eqs: Array<[string, unknown]> = []
            const ins: Array<[string, unknown[]]> = []
            const q: Record<string, unknown> = {}
            const rodar = () => {
                eqs.forEach(([c, v]) => estado.filtros.push([tabela, c, v]))
                const erro = estado.erros[tabela]
                if (erro) return Promise.resolve({ data: null, error: erro })
                const r = (estado.db[tabela] ?? []).filter((l) => eqs.every(([c, v]) => l[c] === v) && ins.every(([c, vs]) => vs.includes(l[c])))
                return Promise.resolve({ data: r.map((l) => ({ ...l })), error: null })
            }
            q.select = () => q
            q.eq = (c: string, v: unknown) => { eqs.push([c, v]); return q }
            q.in = (c: string, vs: unknown[]) => { ins.push([c, vs]); return q }
            q.maybeSingle = () => rodar().then((r) => ({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error }))
            q.then = (ok: (v: unknown) => unknown, e?: (x: unknown) => unknown) => rodar().then(ok, e)
            return q
        },
    }
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
jest.mock('@/utils/calc-tax-preview', () => ({ fetchTaxPreview: async (): Promise<object> => ({}) }))
jest.mock('@/utils/recalc-expense-config', () => ({ mergeExpenseConfig: async (): Promise<void> => undefined }))
jest.mock('@/lib/atendimentos-ia/arquivo-do-orcamento-servidor', () => ({}))

/* eslint-disable @typescript-eslint/no-require-imports */
const { lerCnpjDasFamilias } = require('@/lib/atendimentos-ia/preco-do-orcamento-servidor') as typeof import('@/lib/atendimentos-ia/preco-do-orcamento-servidor')
/* eslint-enable @typescript-eslint/no-require-imports */

const T = 'tenant-1'
const SIMPLES = 'c-simples'
const REAL = 'c-real'
beforeEach(() => {
    estado.erros = {}
    estado.filtros = []
    estado.db = {
        orcamentista_materia_prima: [
            { tenant_id: T, familia: 'PVC', cnpj_id: null },
            { tenant_id: T, familia: 'PORTA_INTERNA_MJ', cnpj_id: SIMPLES },
            { tenant_id: T, familia: 'PORTA_INTERNA_NV', cnpj_id: SIMPLES },
            { tenant_id: T, familia: 'ALUMINIO', cnpj_id: REAL },
            { tenant_id: 'outra', familia: 'PVC', cnpj_id: 'c-outra' },
        ],
        orcamentista_empresa_cnpj: [
            { tenant_id: T, id: SIMPLES, regime_tributario: 'SIMPLES_NACIONAL', simples_anexo: 'I', simples_receita_12m: '1000000' },
            { tenant_id: T, id: REAL, regime_tributario: 'LUCRO_REAL', simples_anexo: null, simples_receita_12m: null },
            { tenant_id: 'outra', id: 'c-outra', regime_tributario: 'SIMPLES_NACIONAL', simples_anexo: 'I', simples_receita_12m: '100000' },
        ],
        simples_nacional_brackets: [
            { anexo: 'I', revenue_min: 0, revenue_max: 180000, nominal_rate: 0.04, deduction: 0 },
            { anexo: 'I', revenue_min: 720000.01, revenue_max: 1800000, nominal_rate: 0.107, deduction: 22500 },
            { anexo: 'II', revenue_min: 0, revenue_max: 180000, nominal_rate: 0.045, deduction: 0 },
        ],
    }
})

describe('lerCnpjDasFamilias', () => {
    it('família do Simples: o regime e o DAS como número', async () => {
        expect(await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ'])).toEqual({ cnpj: { regime: 'SIMPLES_NACIONAL', dasPct: 8.45 } })
    })
    it('MJ e NV no mesmo CNPJ: um vínculo só', async () => {
        expect(await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ', 'PORTA_INTERNA_NV', 'PORTA_INTERNA_MJ'])).toEqual({ cnpj: { regime: 'SIMPLES_NACIONAL', dasPct: 8.45 } })
    })
    it('sem faturamento de 12 meses, ou sem Anexo: o DAS segue NULO, nunca zero', async () => {
        estado.db.orcamentista_empresa_cnpj[0].simples_receita_12m = null
        expect(await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ'])).toEqual({ cnpj: { regime: 'SIMPLES_NACIONAL', dasPct: null } })
        estado.db.orcamentista_empresa_cnpj[0].simples_receita_12m = '1000000'
        estado.db.orcamentista_empresa_cnpj[0].simples_anexo = null
        expect(await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ'])).toEqual({ cnpj: { regime: 'SIMPLES_NACIONAL', dasPct: null } })
    })
    it('faturamento fora de toda faixa: o DAS segue NULO', async () => {
        estado.db.orcamentista_empresa_cnpj[0].simples_receita_12m = '999999999'
        expect(await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ'])).toEqual({ cnpj: { regime: 'SIMPLES_NACIONAL', dasPct: null } })
    })
    it('a coluna nova ainda não existe (000500 não aplicada): null', async () => {
        estado.erros = { orcamentista_empresa_cnpj: { code: '42703', message: 'ausente' } }
        expect(await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ'])).toEqual({ cnpj: null })
    })
    it('família sem CNPJ vinculado: null (vale o regime da empresa)', async () => {
        expect(await lerCnpjDasFamilias(T, ['PVC'])).toEqual({ cnpj: null })
    })
    it('família no CNPJ de Lucro Real: o regime LUCRO_REAL, sem DAS', async () => {
        expect(await lerCnpjDasFamilias(T, ['ALUMINIO'])).toEqual({ cnpj: { regime: 'LUCRO_REAL', dasPct: null } })
    })
    it('sem família nenhuma: null, e o banco nem é lido', async () => {
        expect(await lerCnpjDasFamilias(T, ['', ''])).toEqual({ cnpj: null })
        expect(estado.filtros).toEqual([])
    })
    it('famílias em CNPJs diferentes, ou uma sem CNPJ: recusa nomeada', async () => {
        const a = await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ', 'ALUMINIO'])
        const b = await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ', 'PVC'])
        for (const r of [a, b]) expect(r).toEqual({ recusa: expect.stringContaining('pertencem a CNPJs diferentes') })
    })
    it('só lê o tenant pedido: o vínculo de outra empresa nunca vale', async () => {
        expect(await lerCnpjDasFamilias(T, ['PVC'])).toEqual({ cnpj: null })
        expect(estado.filtros.every(([, c, v]) => c !== 'tenant_id' || v === T)).toBe(true)
    })
    it('o CNPJ apontado não existe na empresa: recusa nomeada', async () => {
        estado.db.orcamentista_empresa_cnpj = []
        expect(await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ'])).toEqual({ recusa: expect.stringContaining('não está cadastrado') })
    })
    it('migração ainda não aplicada (coluna/tabela ausente): null, o preço segue como sempre', async () => {
        for (const code of ['42703', '42P01', 'PGRST204', 'PGRST205']) {
            estado.erros = { orcamentista_materia_prima: { code, message: 'ausente' } }
            expect(await lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ'])).toEqual({ cnpj: null })
        }
    })
    it('qualquer outra falha de leitura é erro, nomeando a tabela', async () => {
        estado.erros = { orcamentista_materia_prima: { code: '57014', message: 'timeout' } }
        await expect(lerCnpjDasFamilias(T, ['PVC'])).rejects.toThrow(/orcamentista_materia_prima: timeout/)
        estado.erros = { orcamentista_empresa_cnpj: { code: '57014', message: 'timeout' } }
        await expect(lerCnpjDasFamilias(T, ['PORTA_INTERNA_MJ'])).rejects.toThrow(/orcamentista_empresa_cnpj: timeout/)
    })
})
