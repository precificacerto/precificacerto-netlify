/**
 * @jest-environment node
 *
 * O ACEITE DA NOTA COM A CONDIÇÃO DE PAGAMENTO (dono do produto, 28/12/2026): "as condições de pagamento estão atreladas a cada XML [...] um
 * ACEITE de entrada [...] os vencimentos são muito importantes para nutrir o fluxo de caixa" e "as parcelas que vierem com a nota carregam as
 * credenciais de identificação da nota e do fornecedor, bem como o valor".
 *  - a LEITURA do pagamento no XML (`pag/detPag`, `cobr/fat`, `cobr/dup`; o grupo ausente é nulo) e o mapa do `tPag`;
 *  - a SUGESTÃO do passo (as duplicatas preenchidas; sem cobrança, o usuário informa) e a CONFERÊNCIA (a soma que não fecha é recusa);
 *  - as ROTAS: a confirmação grava estoque e contas numa chamada só; sem condição, a nota fica pendente; a chave repetida não duplica; o
 *    Fluxo de Caixa exige o módulo cash_flow; a entrada manual com a condição; a origem lida do vínculo.
 * O banco é fingido; a transação de verdade está no harness `scripts/harness/contas-a-pagar-da-nota`. As notas são fictícias.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { lerNfe, type NotaFiscalLida } from '@/utils/estoque/nfe'
import {
    MEIOS_DA_NFE, sugerirVinculos, palavrasDoFornecedor, categoriaPadrao, cnpjFormatado, conferirCondicao, descricaoDaParcela, nomeDoMeio, parcelasPorPrazos, sugerirCondicao, type CondicaoEnviada, type ParcelaEnviada,
} from '@/utils/estoque/condicao-de-pagamento'
import { validarCondicao, validarImportacao } from '@/utils/estoque/validacao'
import { chaveFicticia, nfeFicticia, type PagamentoFicticio } from './fixtures/nfe-ficticia'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const CNPJ_EMPRESA = '99999999000191'
const CNPJ = '11111111000191'
const MP = 'Matéria Prima - Base dos produtos'
const ITEM = { codigo: 'P-10', quantidade: 10, valorProduto: 1000, icms: { cst: '00', valor: 120 }, pis: { cst: '01', valor: 16.5 }, cofins: { cst: '01', valor: 76 } }
const TRES_DUPLICATAS: PagamentoFicticio = {
    pag: [{ indPag: '1', tPag: '15', vPag: 1240 }],
    fatura: { nFat: '123', vOrig: 1240, vDesc: 0, vLiq: 1240 },
    duplicatas: [{ nDup: '001', dVenc: '2026-12-31', vDup: 413.33 }, { nDup: '002', dVenc: '2027-01-30', vDup: 413.33 }, { nDup: '003', dVenc: '2027-03-01', vDup: 413.34 }],
}
const xml = (numero: number, pagamento?: PagamentoFicticio, valorTotal: number | null = 1240) =>
    nfeFicticia({ numero, cnpj: CNPJ, destinatario: CNPJ_EMPRESA, itens: [ITEM], valorTotal, pagamento })
const lida = (x: string): NotaFiscalLida => { const r = lerNfe(x); if ('motivo' in r) throw new Error(r.motivo); return r.nota }

describe('a leitura do pagamento no XML', () => {
    it('lê o detPag (indPag, tPag, vPag), a fatura (nFat, vOrig, vDesc, vLiq) e cada duplicata (nDup, dVenc, vDup)', () => {
        expect(lida(xml(1, TRES_DUPLICATAS)).pagamento).toEqual({
            formas: [{ indicador: '1', codigo: '15', valor: 1240 }],
            fatura: { numero: '123', valorOriginal: 1240, desconto: 0, valorLiquido: 1240 },
            duplicatas: [{ numero: '001', vencimento: '2026-12-31', valor: 413.33 }, { numero: '002', vencimento: '2027-01-30', valor: 413.33 }, { numero: '003', vencimento: '2027-03-01', valor: 413.34 }],
        })
    })
    it('o grupo ausente é NULO, nunca lista vazia nem zero; o leiaute 3.10 (pag repetido, sem detPag) também lê', () => {
        expect(lida(xml(1)).pagamento).toEqual({ formas: null, fatura: null, duplicatas: null })
        expect(lida(xml(1, { pag: [{ tPag: '17', vPag: 1240 }] })).pagamento).toEqual({ formas: [{ indicador: null, codigo: '17', valor: 1240 }], fatura: null, duplicatas: null })
        expect(lida(xml(1, { leiaute310: true, pag: [{ tPag: '01', vPag: 240 }, { tPag: '15', vPag: 1000 }] })).pagamento.formas).toEqual([
            { indicador: null, codigo: '01', valor: 240 }, { indicador: null, codigo: '15', valor: 1000 }])
    })
    it('o vencimento que não é data e o valor que não é número recusam nomeando a duplicata', () => {
        const r1 = lerNfe(xml(1, { duplicatas: [{ nDup: '001', dVenc: '2026-02-30', vDup: 10 }] }))
        expect('motivo' in r1 && r1.motivo).toBe('duplicata 1: o vencimento (dVenc) não é uma data ("2026-02-30")')
        const r2 = lerNfe(xml(1, TRES_DUPLICATAS).replace('<vDup>413.34</vDup>', '<vDup>413,34</vDup>'))
        expect('motivo' in r2 && r2.motivo).toBe('duplicata 3: vDup não é número ("413,34")')
    })
})

describe('o mapa do meio de pagamento (tPag)', () => {
    it('cada código do leiaute com o nome, e a forma do caixa só quando é uma só', () => {
        expect(Object.fromEntries(Object.entries(MEIOS_DA_NFE).map(([c, m]) => [c, m.forma]))).toEqual({
            '01': 'DINHEIRO', '02': 'CHEQUE', '03': 'CARTAO_CREDITO', '04': 'CARTAO_DEBITO', '05': null, '10': null, '11': null, '12': null, '13': null,
            '15': 'BOLETO', '16': null, '17': 'PIX', '18': 'TRANSFERENCIA', '19': null, '20': 'PIX', '21': null, '22': null, '90': null, '99': null,
        })
        expect(['01', '03', '04', '15', '16', '17', '18', '90', '99'].map(nomeDoMeio)).toEqual([
            'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto bancário', 'Depósito bancário', 'PIX (dinâmico)', 'Transferência bancária ou carteira digital', 'Sem pagamento', 'Outros'])
        expect(nomeDoMeio('42')).toBe('código 42 (fora da tabela do leiaute)')
    })
})

describe('o passo "Condição de pagamento": a sugestão e a conferência', () => {
    it('COM 3 duplicatas: a tabela vem preenchida (duplicata, vencimento, valor) e o boleto do tPag 15 é a forma', () => {
        const s = sugerirCondicao(lida(xml(1, TRES_DUPLICATAS)))
        expect(s).toMatchObject({ origem: 'DUPLICATAS', valorAPagar: 1240, forma: 'BOLETO', avisos: [] })
        expect(s.parcelas).toEqual([{ data: '2026-12-31', valor: 413.33, duplicata: '001' }, { data: '2027-01-30', valor: 413.33, duplicata: '002' }, { data: '2027-03-01', valor: 413.34, duplicata: '003' }])
    })
    it('SEM cobrança: nada é sugerido (o usuário informa); dois meios não decidem a forma; o vLiq diferente do vNF e a soma que não fecha avisam', () => {
        const sem = sugerirCondicao(lida(xml(1, { pag: [{ tPag: '01', vPag: 240 }, { tPag: '15', vPag: 1000 }] })))
        expect(sem).toMatchObject({ origem: 'INFORMAR', parcelas: [], forma: null })
        expect(sem.avisos).toEqual(['A nota declara mais de um meio de pagamento (Dinheiro, Boleto bancário): escolha a forma das parcelas.'])
        const torta = sugerirCondicao(lida(xml(1, { fatura: { vLiq: 1000 }, duplicatas: [{ nDup: '1', dVenc: '2027-01-10', vDup: 1000 }] })))
        expect(torta.avisos).toEqual([
            'O líquido da fatura (vLiq R$ 1.000,00) difere do total da nota (vNF R$ 1.240,00): a diferença pode ter sido paga no ato. As parcelas fecham o total da nota.',
            'As duplicatas da nota somam R$ 1.000,00 e o total da nota é R$ 1.240,00: ajuste as parcelas até a soma fechar.'])
        expect(sugerirCondicao(lida(xml(1, undefined, null))).avisos).toEqual(['A nota não traz o valor total (vNF): sem ele as contas a pagar não podem ser lançadas.'])
    })
    it('os atalhos de prazo: 30/60/90 e 28 dias a partir da data base, o centavo da sobra na última', () => {
        expect(parcelasPorPrazos(1000, [30, 60, 90], '2026-12-01')).toEqual([{ data: '2026-12-31', valor: 333.33 }, { data: '2027-01-30', valor: 333.33 }, { data: '2027-03-01', valor: 333.34 }])
        expect(parcelasPorPrazos(50, [28], '2026-02-01')).toEqual([{ data: '2026-03-01', valor: 50 }])
        expect(parcelasPorPrazos(50, [0], '2026-12-05')).toEqual([{ data: '2026-12-05', valor: 50 }])
    })
    const nota = { numero: '123', serie: '1', fornecedor: 'Perfis Ficticios Ltda', cnpj: CNPJ, valorAPagar: 1240, duplicatas: ['001', '002', '003'] }
    const tres: CondicaoEnviada = { modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: MP, parcelas: [
        { vencimento: '2026-12-31', valor: 413.33, duplicata: '001', pagaEm: null, lancamentoExistente: null }, { vencimento: '2027-01-30', valor: 413.33, duplicata: '002', pagaEm: null, lancamentoExistente: null },
        { vencimento: '2027-03-01', valor: 413.34, duplicata: '003', pagaEm: null, lancamentoExistente: null }] }
    const parcelasDe = (c: CondicaoEnviada) => (c.modo === 'CONTAS_A_PAGAR' ? c.parcelas : [])
    it('a condição que fecha vira as 3 parcelas com a identificação da nota e do fornecedor na descrição', () => {
        const r = conferirCondicao(tres, nota, 'LUCRO_REAL')
        expect(r).toEqual({ ok: true, financeiro: { modo: 'CONTAS_A_PAGAR', valor_a_pagar: 1240, forma: 'BOLETO', grupo: 'CUSTO_PRODUTOS', categoria: MP, parcelas: [
            { numero: 1, vencimento: '2026-12-31', valor: 413.33, duplicata: '001', paga_em: null, lancamento_existente: null, descricao: 'NF 123-1 · Dup 001 (1/3) · Perfis Ficticios Ltda · CNPJ 11.111.111/0001-91' },
            { numero: 2, vencimento: '2027-01-30', valor: 413.33, duplicata: '002', paga_em: null, lancamento_existente: null, descricao: 'NF 123-1 · Dup 002 (2/3) · Perfis Ficticios Ltda · CNPJ 11.111.111/0001-91' },
            { numero: 3, vencimento: '2027-03-01', valor: 413.34, duplicata: '003', paga_em: null, lancamento_existente: null, descricao: 'NF 123-1 · Dup 003 (3/3) · Perfis Ficticios Ltda · CNPJ 11.111.111/0001-91' }] } })
    })
    it('a SOMA que não fecha é recusada com os dois valores; e a forma, a categoria, a duplicata alheia e o total ausente, com o nome', () => {
        const torta: CondicaoEnviada = { ...tres, parcelas: [...parcelasDe(tres).slice(0, 2), { vencimento: '2027-03-01', valor: 413.33, duplicata: '003', pagaEm: null, lancamentoExistente: null }] }
        expect(conferirCondicao(torta, nota, 'LUCRO_REAL')).toEqual({ ok: false, erro: 'A soma das parcelas (R$ 1.239,99) não fecha o total da nota (R$ 1.240,00): diferença de R$ 0,01.' })
        expect(conferirCondicao({ ...tres, forma: 'LANCAMENTOS_A_RECEBER' } as CondicaoEnviada, nota, 'LUCRO_REAL')).toMatchObject({ ok: false, erro: expect.stringMatching(/^A forma de pagamento "LANCAMENTOS_A_RECEBER" não é uma das do caixa/) })
        expect(conferirCondicao({ ...tres, categoria: 'Inventada' } as CondicaoEnviada, nota, 'LUCRO_REAL')).toEqual({ ok: false, erro: 'A categoria "Inventada" não é uma das categorias de despesa do regime da empresa.' })
        expect(conferirCondicao({ ...tres, parcelas: [{ ...parcelasDe(tres)[0], duplicata: '999' }, ...parcelasDe(tres).slice(1)] } as CondicaoEnviada, nota, 'LUCRO_REAL'))
            .toEqual({ ok: false, erro: 'A parcela 1 aponta a duplicata 999, que não está na nota (001, 002, 003).' })
        expect(conferirCondicao(tres, { ...nota, valorAPagar: null }, 'LUCRO_REAL')).toEqual({ ok: false, erro: 'A nota 123-1 não traz o valor total (vNF): as contas a pagar não podem ser lançadas sem ele.' })
        expect(conferirCondicao({ modo: 'SEM_FINANCEIRO', motivo: 'pago pelo sócio' }, nota, 'LUCRO_REAL')).toEqual({ ok: true, financeiro: { modo: 'SEM_FINANCEIRO', motivo: 'pago pelo sócio' } })
    })
    it('a categoria padrão é a matéria-prima do Custo dos Produtos do regime; o regime sem ela não tem padrão (o usuário escolhe)', () => {
        expect(categoriaPadrao('LUCRO_REAL')).toBe(MP)
        expect(categoriaPadrao('SIMPLES_NACIONAL')).toBe('Matéria-prima — Base dos produtos')
        expect(categoriaPadrao(null)).toBeNull()
        expect(cnpjFormatado('12345678000190')).toBe('12.345.678/0001-90')
        expect(descricaoDaParcela({ numero: '9', serie: '2', fornecedor: ' X ', cnpj: CNPJ }, null, 1, 1)).toBe('NF 9-2 (1/1) · X · CNPJ 11.111.111/0001-91')
    })
    it('a validação do corpo: o modo, a forma, a parcela sem vencimento e o campo a mais são recusados', () => {
        expect(validarCondicao({ modo: 'X' }, 'c')).toEqual({ ok: false, erro: 'c: o modo é CONTAS_A_PAGAR ou SEM_FINANCEIRO.' })
        expect(validarCondicao({ modo: 'SEM_FINANCEIRO', motivo: 'ok' }, 'c')).toEqual({ ok: false, erro: 'c: lançar sem financeiro exige o motivo (3 a 500 caracteres).' })
        expect(validarCondicao({ ...tres, parcelas: [{ vencimento: '', valor: 1 }] }, 'c')).toEqual({ ok: false, erro: 'c, parcela 1: o vencimento é inválido (AAAA-MM-DD).' })
        expect(validarCondicao({ ...tres, pago: true }, 'c')).toEqual({ ok: false, erro: 'c: campo não aceito: pago.' })
        expect(validarImportacao({ arquivos: [{ nome: 'a.xml', texto: '<a/>' }], condicoes: [] }, true)).toEqual({ ok: false, erro: 'corpo: campo não aceito: condicoes.' })
    })
})

// ── as rotas ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const estado = {
    db: {} as Record<string, Linha[]>,
    rpcs: [] as Array<{ nome: string; args: Linha }>,
    chamador: { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false } as Linha | null,
    /** A releitura não enxerga as notas gravadas (a corrida entre duas abas). */
    releituraCega: false,
}
let ids = 0
const novoId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`

/** A função fingida: a idempotência pela chave, a nota, o aceite, os lançamentos e as ligações (o banco real: harness). */
function registrar(a: Linha) {
    const nota = a.p_nota as Linha & { fornecedor: Linha }
    const f = a.p_financeiro as Linha & { parcelas?: Linha[] }
    const db = estado.db
    if (nota.chave && (db.estoque_nota ?? []).some((n) => n.chave === nota.chave)) return { data: null as unknown, error: { code: '23505', message: `nota ja importada: chave ${nota.chave}` } }
    const notaId = novoId()
    ;(db.estoque_nota ??= []).push({ id: notaId, tenant_id: a.p_tenant, chave: nota.chave, numero: nota.numero, serie: nota.serie, fornecedor: { cnpj: (nota.fornecedor as Linha).cnpj } })
    for (const [i, p] of (f.parcelas ?? []).entries()) {
        const id = novoId()
        ;(db.cash_entries ??= []).push({ id, origin_id: notaId, amount: p.valor })
        ;(db.estoque_nota_parcela ??= []).push({ nota_id: notaId, cash_entry_id: id, parcela: i + 1, de: f.parcelas!.length, duplicata: p.duplicata })
    }
    return { data: { nota_id: notaId, lotes: 1, contas: (f.parcelas ?? []).length }, error: null }
}

function cliente() {
    return {
        rpc: (nome: string, args: Linha) => {
            estado.rpcs.push({ nome, args })
            if (nome === 'estoque_registrar_nota_com_financeiro') return Promise.resolve(registrar(args))
            return Promise.resolve({ data: null, error: { code: 'PGRST202', message: nome } })
        },
        from: (tabela: string) => {
            const filtros: Array<[string, string, unknown]> = []
            const q: Record<string, unknown> = {}
            const rodar = () => {
                const casa = (l: Linha) => filtros.every(([tipo, c, v]) => (tipo === 'in' ? (v as unknown[]).includes(l[c]) : tipo === 'is' ? l[c] == v : l[c] === v))
                if (estado.releituraCega && tabela === 'estoque_nota') return Promise.resolve({ data: [], error: null })
                return Promise.resolve({ data: (estado.db[tabela] ?? []).filter(casa), error: null })
            }
            for (const m of ['select', 'order', 'range', 'not', 'lte', 'gte', 'or']) q[m] = () => q
            q.eq = (c: string, v: unknown) => { filtros.push(['eq', c, v]); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push(['in', c, v]); return q }
            q.is = (c: string, v: unknown) => { filtros.push(['is', c, v]); return q }
            q.single = () => rodar().then((r) => ({ data: (r.data as Linha[])[0] ?? null, error: null as unknown }))
            q.maybeSingle = q.single
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
            return q
        },
    }
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async (_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) => {
        if (!estado.chamador) { res.status(401).json({ error: 'Unauthorized' }); return null }
        return estado.chamador
    },
}))

/* eslint-disable @typescript-eslint/no-require-imports */
type Rota = (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const previa = require('@/pages/api/estoque/notas/previa').default as Rota
const confirmar = require('@/pages/api/estoque/notas/confirmar').default as Rota
const manual = require('@/pages/api/estoque/notas/manual').default as Rota
const origem = require('@/pages/api/cash-entries/origem-das-notas').default as Rota
const vinculos = require('@/pages/api/estoque/notas/vinculos').default as Rota
/* eslint-enable @typescript-eslint/no-require-imports */

async function chamar(r0: Rota, method: string, body?: unknown) {
    const r = { status: 0, corpo: undefined as unknown as Linha }
    const res = { status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    await r0({ method, body, query: {}, cookies: {} } as unknown as NextApiRequest, res)
    return r
}
const aceiteDasTres = (numero: number) => ({ chave: chaveFicticia(CNPJ, numero), modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: MP, parcelas: [
    { vencimento: '2026-12-31', valor: 413.33, duplicata: '001' }, { vencimento: '2027-01-30', valor: 413.33, duplicata: '002' }, { vencimento: '2027-03-01', valor: 413.34, duplicata: '003' }] })

beforeEach(() => {
    ids = 0
    estado.rpcs = []
    estado.releituraCega = false
    estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
    estado.db = {
        tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'INDUSTRIALIZACAO' }],
        tenants: [{ id: T, cnpj_cpf: '99.999.999/0001-91' }],
        user_module_permissions: [],
        estoque_fornecedor: [{ id: 'F', tenant_id: T, cnpj: CNPJ }],
        estoque_item_fornecedor: [{ tenant_id: T, fornecedor_id: 'F', codigo_fornecedor: 'P-10', unidade_comercial: 'BR', fator_conversao: 1, item: { id: 'I1', descricao: 'PERFIL', unidade_estoque: 'BR' } }],
    }
})

describe('o aceite pelas rotas', () => {
    it('a PRÉVIA traz o passo da condição: as 3 duplicatas da nota, as categorias do regime e a padrão', async () => {
        const r = await chamar(previa, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }] })
        const passo = r.corpo.passo as { sugestoes: Record<string, Linha>; categoriaPadrao: string; categorias: unknown[] }
        expect(passo.sugestoes[chaveFicticia(CNPJ, 1)]).toMatchObject({ origem: 'DUPLICATAS', forma: 'BOLETO', valorAPagar: 1240 })
        expect(passo.categoriaPadrao).toBe(MP)
        expect(passo.categorias.length).toBeGreaterThan(0)
    })
    it('o XML com 3 duplicatas, aceito, grava estoque e 3 contas a pagar numa chamada só, com os vencimentos e as duplicatas', async () => {
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }], condicoes: [aceiteDasTres(1)] })
        expect(r.status).toBe(200)
        expect(r.corpo.gravadas).toEqual([{ arquivo: 'a.xml', chave: chaveFicticia(CNPJ, 1), notaId: expect.any(String), lotes: 1, financeiro: 'CONTAS_A_PAGAR', contas: 3, vinculadas: 0 }])
        expect(estado.rpcs.map((x) => x.nome)).toEqual(['estoque_registrar_nota_com_financeiro'])
        const f = estado.rpcs[0].args.p_financeiro as Linha & { parcelas: Linha[] }
        expect(f).toMatchObject({ modo: 'CONTAS_A_PAGAR', valor_a_pagar: 1240, forma: 'BOLETO', grupo: 'CUSTO_PRODUTOS', categoria: MP })
        expect(f.parcelas.map((p) => [p.vencimento, p.valor, p.duplicata])).toEqual([['2026-12-31', 413.33, '001'], ['2027-01-30', 413.33, '002'], ['2027-03-01', 413.34, '003']])
        expect((estado.rpcs[0].args.p_nota as Linha).valor_total).toBe(1240)
    })
    it('o XML SEM cobrança e sem condição não entra: fica pendente pedindo a condição, e nada é chamado', async () => {
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'sem.xml', texto: xml(2) }] })
        expect(r.corpo).toEqual({ gravadas: [], pendentes: [{ arquivo: 'sem.xml', status: 'SEM_CONDICAO', motivo: 'falta a condição de pagamento desta nota (as parcelas, ou "lançar sem financeiro" com o motivo): a nota não entra sem o aceite' }] })
        expect(estado.rpcs).toEqual([])
    })
    it('a soma que não fecha o total da nota fica pendente com os dois valores, sem gravar', async () => {
        const c = aceiteDasTres(1); c.parcelas[2].valor = 400
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }], condicoes: [c] })
        expect(r.corpo.pendentes).toEqual([{ arquivo: 'a.xml', status: 'CONDICAO_RECUSADA', motivo: 'A soma das parcelas (R$ 1.226,66) não fecha o total da nota (R$ 1.240,00): diferença de R$ 13,34.' }])
        expect(estado.rpcs).toEqual([])
    })
    it('a mesma chave duas vezes não duplica nem o estoque nem o financeiro: a segunda é DUPLICADA na releitura; na corrida, a função recusa', async () => {
        await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }], condicoes: [aceiteDasTres(1)] })
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }], condicoes: [aceiteDasTres(1)] })
        expect(r.corpo.pendentes).toEqual([{ arquivo: 'a.xml', status: 'DUPLICADA', motivo: `a chave ${chaveFicticia(CNPJ, 1)} já foi importada` }])
        expect([estado.rpcs.length, estado.db.estoque_nota.length, estado.db.cash_entries.length]).toEqual([1, 1, 3])
        // a corrida (a releitura não viu a primeira, gravada por outra aba no meio): a função recusa pela chave, e nada novo entra
        estado.releituraCega = true
        const rc = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }], condicoes: [aceiteDasTres(1)] })
        expect((rc.corpo.pendentes as Linha[])[0]).toEqual({ arquivo: 'a.xml', status: 'RECUSADA', motivo: `nota já importada: chave ${chaveFicticia(CNPJ, 1)}` })
        expect([estado.rpcs.length, estado.db.estoque_nota.length]).toEqual([2, 1])
        expect(estado.db.cash_entries.length).toBe(3)
    })
    it('lançar contas a pagar exige editar o Fluxo de Caixa (cash_flow); "sem financeiro" exige só o estoque', async () => {
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'vendedor', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'stock', can_edit: true }]
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }], condicoes: [aceiteDasTres(1)] })
        expect([r.status, r.corpo.error]).toEqual([403, 'Sem permissão para lançar no Fluxo de Caixa: as contas a pagar da nota exigem editar o Fluxo de Caixa. Peça a permissão, ou lance sem financeiro com o motivo.'])
        expect(estado.rpcs).toEqual([])
        const s = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }], condicoes: [{ chave: chaveFicticia(CNPJ, 1), modo: 'SEM_FINANCEIRO', motivo: 'pago pelo sócio' }] })
        expect((s.corpo.gravadas as Linha[])[0]).toMatchObject({ financeiro: 'SEM_FINANCEIRO', contas: 0 })
        expect(estado.rpcs[0].args.p_financeiro).toEqual({ modo: 'SEM_FINANCEIRO', motivo: 'pago pelo sócio' })
    })
    it('a ENTRADA MANUAL com a condição: o total informado, as parcelas (a duplicata informada) e a mesma função; sem condição, recusa', async () => {
        estado.db.estoque_item = [{ id: '00000000-0000-4000-8000-0000000000aa', tenant_id: T, descricao: 'VEDACAO', unidade_estoque: 'UN' }]
        const corpo = { cnpj: '22222222000191', razaoSocial: 'Papel Ficticio Ltda', uf: 'RS', numero: '77', serie: '1', emitidaEm: '2026-12-02', dataEntrada: '2026-12-03',
            itens: [{ itemId: '00000000-0000-4000-8000-0000000000aa', codigoFornecedor: 'V-1', unidadeComercial: 'UN', fator: 1, quantidade: 4, valorProduto: 100 }], valorTotal: 100,
            condicao: { modo: 'CONTAS_A_PAGAR', forma: 'PIX', categoria: MP, parcelas: [{ vencimento: '2027-01-02', valor: 60, duplicata: 'BOL-1' }, { vencimento: '2027-02-01', valor: 40 }] } }
        const r = await chamar(manual, 'POST', corpo)
        expect(r.status).toBe(200)
        expect(estado.rpcs.map((x) => x.nome)).toEqual(['estoque_registrar_nota_com_financeiro'])
        expect((estado.rpcs[0].args.p_nota as Linha).valor_total).toBe(100)
        expect((estado.rpcs[0].args.p_financeiro as { parcelas: Linha[] }).parcelas.map((p) => p.descricao)).toEqual([
            'NF 77-1 · Dup BOL-1 (1/2) · Papel Ficticio Ltda · CNPJ 22.222.222/0001-91', 'NF 77-1 (2/2) · Papel Ficticio Ltda · CNPJ 22.222.222/0001-91'])
        const semCondicao = Object.fromEntries(Object.entries(corpo).filter(([k]) => k !== 'condicao'))
        expect((await chamar(manual, 'POST', { ...semCondicao, numero: '78' })).corpo.error).toBe('Condição de pagamento: informe a condição de pagamento.')
        expect((await chamar(manual, 'POST', { ...corpo, numero: '79', valorTotal: 90 })).corpo.error).toBe('A soma das parcelas (R$ 100,00) não fecha o total da nota (R$ 90,00): diferença de R$ 10,00.')
        expect(estado.rpcs.length).toBe(1)
    })
})

describe('a ORIGEM no Fluxo de Caixa, lida do vínculo', () => {
    const NOTA = { id: 'N1', numero: '123', serie: '1', chave: chaveFicticia(CNPJ, 123), emitida_em: '2026-12-01', data_entrada: '2026-12-01', valor_total: 1240, origem: 'XML',
        fornecedor: { id: 'F', cnpj: CNPJ, razao_social: 'Perfis Ficticios Ltda', uf: 'SP' } }
    const L1 = '00000000-0000-4000-8000-0000000000c1'
    beforeEach(() => {
        // a descrição do lançamento foi editada no Financeiro: a origem não a lê
        estado.db.cash_entries = [{ id: L1, tenant_id: T, amount: 413.33, description: 'texto editado à mão' }]
        estado.db.estoque_nota_parcela = [{ tenant_id: T, cash_entry_id: L1, nota_id: 'N1', parcela: 1, de: 3, duplicata: '001', nota: NOTA }]
    })
    it('a conta a pagar traz a chave, o CNPJ, a razão social, a UF, a duplicata, a parcela e o total da nota, lidos da nota e do fornecedor', async () => {
        const r = await chamar(origem, 'POST', { lancamentos: [L1] })
        expect(r.status).toBe(200)
        expect(r.corpo.origens).toEqual({ [L1]: { notaId: 'N1', numero: '123', serie: '1', chave: chaveFicticia(CNPJ, 123), emitidaEm: '2026-12-01', valorTotal: 1240, origem: 'XML',
            fornecedor: { id: 'F', cnpj: CNPJ, razaoSocial: 'Perfis Ficticios Ltda', uf: 'SP' }, parcela: 1, de: 3, duplicata: '001' } })
        // trocar a razão social no FORNECEDOR troca o que a conta mostra: não há cópia no lançamento
        ;(NOTA.fornecedor as Linha).razao_social = 'Perfis Ficticios S.A.'
        expect(((await chamar(origem, 'POST', { lancamentos: [L1] })).corpo.origens as Record<string, { fornecedor: Linha }>)[L1].fornecedor.razaoSocial).toBe('Perfis Ficticios S.A.')
        ;(NOTA.fornecedor as Linha).razao_social = 'Perfis Ficticios Ltda'
    })
    it('exige ver o Fluxo de Caixa; o id que não é uuid e o campo a mais são recusados; GET é 405', async () => {
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'vendedor', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'stock', can_edit: true }]
        expect((await chamar(origem, 'POST', { lancamentos: [L1] })).status).toBe(403)
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
        expect((await chamar(origem, 'POST', { lancamentos: ['x'] })).corpo.error).toBe('Os lançamentos têm de ser uma lista de até 1.000 ids.')
        expect((await chamar(origem, 'POST', { lancamentos: [], tenant: T })).corpo.error).toBe('corpo: campo não aceito: tenant.')
        expect((await chamar(origem, 'GET')).status).toBe(405)
    })
})

describe('o crédito por momento: o IS no custo, o CBS e o IBS destacados para a liquidação, o livro', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { custoDaEntrada } = require('@/utils/estoque/custo-da-entrada') as typeof import('@/utils/estoque/custo-da-entrada')
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { resumirLivro } = require('@/utils/creditos/livro-de-creditos') as typeof import('@/utils/creditos/livro-de-creditos')
    const NOTA_3000 = nfeFicticia({ numero: 300, cnpj: CNPJ, destinatario: CNPJ_EMPRESA, valorTotal: 3005, itens: [
        { codigo: 'V-1', quantidade: 10, valorProduto: 3000, icms: { cst: '00', valor: 360 }, ibscbs: { ibs: 10, cbs: 270 }, impostoSeletivo: 5 }] })
    it('o IS vai ao custo do lote (bruto e não recuperável), sem crédito; o CBS e o IBS não entram no custo', () => {
        const it0 = lida(NOTA_3000).itens[0]
        expect(it0.tributos).toMatchObject({ cbsValor: 270, ibsValor: 10, isValor: 5 })
        const c = custoDaEntrada(it0, { regime: 'LUCRO_REAL', segmento: 'INDUSTRIALIZACAO' })
        if ('recusa' in c) throw new Error(c.recusa)
        // crédito: ICMS 360 + PIS/COFINS do comprador sobre 3000 − 360 = 2640 (43,56 + 200,64), mesmo sem vPIS/vCOFINS na nota
        expect([c.valorBruto, c.creditoTotal, c.naoRecuperavel, c.valorLiquido]).toEqual([3005, 604.2, 5, 2400.8])
        expect(c.informativo).toEqual({ ibs: 10, cbs: 270, is: 5 })
        const semIs = custoDaEntrada({ ...it0, tributos: { ...it0.tributos, isValor: null } }, { regime: 'LUCRO_REAL', segmento: 'INDUSTRIALIZACAO' })
        expect('recusa' in semIs ? null : [semIs.valorBruto, semIs.naoRecuperavel]).toEqual([3000, 0])
    })
    it('a confirmação manda ao banco o CBS, o IBS e o IS destacados (a soma dos itens), que a função divide pelas parcelas', async () => {
        estado.db.estoque_item_fornecedor.push({ tenant_id: T, fornecedor_id: 'F', codigo_fornecedor: 'V-1', unidade_comercial: 'BR', fator_conversao: 1, item: { id: 'I2', descricao: 'VIDRO', unidade_estoque: 'BR' } })
        const c = { chave: chaveFicticia(CNPJ, 300), modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: MP, parcelas: [
            { vencimento: '2027-01-19', valor: 1001.67 }, { vencimento: '2027-02-18', valor: 1001.67 }, { vencimento: '2027-03-20', valor: 1001.66 }] }
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'c.xml', texto: NOTA_3000 }], condicoes: [c] })
        expect(r.status).toBe(200)
        // (20261229000002) os totais do ICMSTot vão junto; a nota fictícia não os traz: nulos, nunca zero
        expect((estado.rpcs[0].args.p_nota as Linha).destacados).toEqual({ cbs: 270, ibs: 10, is: 5, produtos: null, icms: null, pis: null, cofins: null, ipi: null })
        // a nota sem IBS/CBS manda nulo, nunca zero
        estado.rpcs = []
        await chamar(confirmar, 'POST', { arquivos: [{ nome: 'a.xml', texto: xml(1, TRES_DUPLICATAS) }], condicoes: [aceiteDasTres(1)] })
        expect((estado.rpcs[0].args.p_nota as Linha).destacados).toEqual({ cbs: null, ibs: null, is: null, produtos: null, icms: null, pis: null, cofins: null, ipi: null })
    })
    it('o resumo do livro: CBS 90/90/90 a apropriar; a baixa da 1ª põe 90 no mês do pagamento; 2026 é ano de teste à parte; o estornado não soma', () => {
        const cbs = (status: 'A_APROPRIAR' | 'APROPRIADO' | 'ESTORNADO', competencia: string | null, anoTeste = false) => ({ tributo: 'CBS' as const, valor: 90, momento: 'LIQUIDACAO' as const, status, competencia, anoTeste })
        expect(resumirLivro([cbs('A_APROPRIAR', null), cbs('A_APROPRIAR', null), cbs('A_APROPRIAR', null)]))
            .toEqual([{ periodo: 'A_APROPRIAR', tributo: 'CBS', celula: { apropriado: 0, aApropriar: 270, anoTeste: 0, estornado: 0 } }])
        expect(resumirLivro([cbs('APROPRIADO', '2027-01-18'), cbs('A_APROPRIAR', null), cbs('ESTORNADO', null),
            { tributo: 'ICMS', valor: 360, momento: 'ENTRADA', status: 'APROPRIADO', competencia: '2026-12-20', anoTeste: false }, cbs('APROPRIADO', '2026-12-28', true)])).toEqual([
            { periodo: '2026-12', tributo: 'ICMS', celula: { apropriado: 360, aApropriar: 0, anoTeste: 0, estornado: 0 } },
            { periodo: '2026-12', tributo: 'CBS', celula: { apropriado: 0, aApropriar: 0, anoTeste: 90, estornado: 0 } },
            { periodo: '2027-01', tributo: 'CBS', celula: { apropriado: 90, aApropriar: 0, anoTeste: 0, estornado: 0 } },
            { periodo: 'A_APROPRIAR', tributo: 'CBS', celula: { apropriado: 0, aApropriar: 90, anoTeste: 0, estornado: 90 } },
        ])
    })
})

describe('o PASSADO: a parcela já paga e o vínculo a um lançamento que já existe', () => {
    const P = (o: Partial<ParcelaEnviada> = {}): ParcelaEnviada => ({ vencimento: '2026-11-04', valor: 1000, duplicata: null, pagaEm: null, lancamentoExistente: null, ...o })
    const E1 = '00000000-0000-4000-8000-0000000000e1'
    const E2 = '00000000-0000-4000-8000-0000000000e2'
    const notaAntiga = { numero: '400', serie: '1', fornecedor: 'Ferragens Antigas Ltda', cnpj: CNPJ, valorAPagar: 3000, duplicatas: null as string[] | null }
    it('a validação: o pagamento no futuro, a data inválida, o id que não é uuid e o vínculo com data própria são recusados', () => {
        const c = (p: Record<string, unknown>) => validarCondicao({ modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: MP, parcelas: [p] }, 'c', '2026-12-28')
        expect(c({ vencimento: '2026-11-04', valor: 1, pagaEm: '2026-12-29' })).toEqual({ ok: false, erro: 'c, parcela 1: a data do pagamento 29/12/2026 está no futuro.' })
        expect(c({ vencimento: '2026-11-04', valor: 1, pagaEm: '2026-02-30' })).toEqual({ ok: false, erro: 'c, parcela 1: a data do pagamento é inválida (AAAA-MM-DD).' })
        expect(c({ vencimento: '2026-11-04', valor: 1, lancamentoExistente: 'x' })).toEqual({ ok: false, erro: 'c, parcela 1: o lançamento existente é inválido.' })
        expect(c({ vencimento: '2026-11-04', valor: 1, pagaEm: '2026-11-03', lancamentoExistente: E1 }))
            .toEqual({ ok: false, erro: 'c, parcela 1: a parcela vinculada a um lançamento existente herda o pagamento de lá; não informe a data.' })
        expect(c({ vencimento: '2026-11-04', valor: 1, pagaEm: '2026-11-03' })).toMatchObject({ ok: true, valor: { parcelas: [{ pagaEm: '2026-11-03', lancamentoExistente: null }] } })
    })
    it('a conferência: a vinculada entra na soma pelo valor que a conta TEM; a que não é vinculável é recusada; a já paga segue com a data', () => {
        const c: CondicaoEnviada = { modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: MP, parcelas: [
            P({ lancamentoExistente: E1, valor: 999 }), P({ vencimento: '2026-12-04', pagaEm: '2026-12-03' }), P({ vencimento: '2027-01-04' })] }
        const r = conferirCondicao(c, notaAntiga, 'LUCRO_REAL', new Map([[E1, { valor: 1000 }]]))
        expect('financeiro' in r && r.financeiro.modo === 'CONTAS_A_PAGAR' ? r.financeiro.parcelas.map((p) => [p.valor, p.lancamento_existente, p.paga_em]) : r)
            .toEqual([[1000, E1, null], [1000, null, '2026-12-03'], [1000, null, null]])
        expect(conferirCondicao(c, notaAntiga, 'LUCRO_REAL', new Map())).toEqual({ ok: false,
            erro: 'A parcela 1 aponta um lançamento que não pode ser vinculado (não é despesa ativa desta empresa, foi estornado ou já está ligado a outra nota).' })
        const dobrada: CondicaoEnviada = { ...c, parcelas: [P({ lancamentoExistente: E1, valor: 1500 }), P({ lancamentoExistente: E1, valor: 1500 })] } as CondicaoEnviada
        expect(conferirCondicao(dobrada, notaAntiga, 'LUCRO_REAL', new Map([[E1, { valor: 1500 }]]))).toEqual({ ok: false, erro: 'O mesmo lançamento existente está em duas parcelas.' })
    })
    it('as sugestões: valor igual (± R$ 0,05) e vencimento ou pagamento a até 5 dias; o fornecedor e o número na descrição ordenam; até 3', () => {
        const c = (id: string, valor: number, vencimento: string | null, pagoEm: string | null, descricao: string) => ({ id, valor, vencimento, pagoEm, descricao, categoria: null as string | null })
        const s = sugerirVinculos([{ vencimento: '2026-11-04', valor: 1000 }], [
            c('a', 1000.05, '2026-11-09', null, 'Boleto qualquer'),
            c('b', 1000, '2026-10-20', '2026-11-03', 'Boleto Ferragens Antigas NF 400'),
            c('c', 1000.06, '2026-11-04', null, 'Boleto Ferragens'),
            c('d', 1000, '2026-11-10', null, 'Boleto Ferragens'),
            c('e', 999.98, '2026-11-01', null, 'FERRAGENS ANTIGAS'),
            c('f', 1000, '2026-11-04', null, 'outra coisa'),
        ], { numero: '400', fornecedor: 'Ferragens Antigas Ltda' })[0]
        expect(s.map((x) => [x.id, x.motivos])).toEqual([
            ['b', ['o fornecedor está na descrição', 'o número 400 está na descrição']], ['e', ['o fornecedor está na descrição']], ['f', []]])
        expect(palavrasDoFornecedor('Comércio de Ferragens Antigas LTDA - ME')).toEqual(['ferragens', 'antigas'])
    })
    const nota401 = () => xml(401, { duplicatas: [{ nDup: '1', dVenc: '2026-11-04', vDup: 1000 }, { nDup: '2', dVenc: '2026-12-04', vDup: 240 }] })
    const aceite401 = (parcela1: Record<string, unknown>) => ({ chave: chaveFicticia(CNPJ, 401), modo: 'CONTAS_A_PAGAR', forma: 'BOLETO', categoria: MP, parcelas: [
        { vencimento: '2026-11-04', valor: 1000, duplicata: '1', ...parcela1 }, { vencimento: '2026-12-04', valor: 240, duplicata: '2', pagaEm: '2026-12-03' }] })
    it('a confirmação com uma parcela vinculada ao lançamento pago e outra já paga: o banco recebe o vínculo (com o valor da conta) e a data', async () => {
        estado.db.cash_entries = [{ id: E1, tenant_id: T, type: 'EXPENSE', amount: 1000, due_date: '2026-11-04', paid_date: '2026-11-03', description: 'Boleto Fornecedor', is_active: true }]
        const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'v.xml', texto: nota401() }], condicoes: [aceite401({ lancamentoExistente: E1, valor: 999.97 })] })
        expect(r.status).toBe(200)
        const f = estado.rpcs[0].args.p_financeiro as { parcelas: Linha[] }
        expect(f.parcelas.map((p) => [p.valor, p.lancamento_existente, p.paga_em])).toEqual([[1000, E1, null], [240, null, '2026-12-03']])
    })
    it('o lançamento de outra empresa, a receita e o já vinculado não são vinculáveis: a nota fica pendente com o motivo, sem gravar', async () => {
        for (const linha of [{ tenant_id: 'outra', type: 'EXPENSE' }, { tenant_id: T, type: 'INCOME' }, { tenant_id: T, type: 'EXPENSE', ligada: true }]) {
            estado.rpcs = []
            estado.db.cash_entries = [{ id: E2, amount: 1000, due_date: '2026-11-04', paid_date: null, description: 'x', is_active: true, ...linha }]
            estado.db.estoque_nota_parcela = linha.ligada ? [{ tenant_id: T, cash_entry_id: E2 }] : []
            const r = await chamar(confirmar, 'POST', { arquivos: [{ nome: 'v.xml', texto: nota401() }], condicoes: [aceite401({ lancamentoExistente: E2 })] })
            expect(r.corpo.pendentes).toEqual([{ arquivo: 'v.xml', status: 'CONDICAO_RECUSADA',
                motivo: 'A parcela 1 aponta um lançamento que não pode ser vinculado (não é despesa ativa desta empresa, foi estornado ou já está ligado a outra nota).' }])
            expect(estado.rpcs).toEqual([])
        }
    })
    it('a rota das sugestões: as despesas parecidas, sem as já vinculadas; exige ver o Fluxo de Caixa; campo a mais é recusado', async () => {
        estado.db.cash_entries = [
            { id: E1, tenant_id: T, type: 'EXPENSE', amount: 1000, due_date: '2026-11-04', paid_date: '2026-11-03', description: 'Boleto Ferragens', is_active: true },
            { id: E2, tenant_id: T, type: 'EXPENSE', amount: 1000, due_date: '2026-11-05', paid_date: null, description: 'outra', is_active: true },
        ]
        estado.db.estoque_nota_parcela = [{ tenant_id: T, cash_entry_id: E2 }]
        const r = await chamar(vinculos, 'POST', { numero: '401', fornecedor: 'Ferragens Antigas', parcelas: [{ vencimento: '2026-11-04', valor: 1000 }] })
        expect(r.status).toBe(200)
        expect((r.corpo.sugestoes as Linha[][])[0].map((x) => x.id)).toEqual([E1])
        expect((await chamar(vinculos, 'POST', { numero: '401', fornecedor: 'F', parcelas: [{ vencimento: '2026-11-04', valor: 1000 }], tenant: T })).corpo.error).toBe('corpo: campo não aceito: tenant.')
        estado.chamador = { user_id: 'u', tenant_id: T, role: 'vendedor', is_super_admin: false }
        estado.db.user_module_permissions = [{ user_id: 'u', tenant_id: T, module: 'stock', can_edit: true }]
        expect((await chamar(vinculos, 'POST', { numero: '401', fornecedor: 'F', parcelas: [{ vencimento: '2026-11-04', valor: 1000 }] })).status).toBe(403)
    })
})
