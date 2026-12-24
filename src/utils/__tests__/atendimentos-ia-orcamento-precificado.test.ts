/**
 * @jest-environment node
 *
 * PORTÃO — a PRECIFICAÇÃO FINAL DO ORÇAMENTO I.A., do lado do servidor e das regras puras (o 1b, dono do produto, 09/11/2026):
 *   (1) `estadoDoCalculo`: "cálculo incompleto" quando um item aponta um cálculo e o orçamento está sem os totais (o passo zero), ou parte
 *       dos itens não tem cálculo; "desatualizado" quando um item foi alterado depois do cálculo;
 *   (2) `entradaDoMotor`: o produto entra como sempre; o orçamento entra pelo LÍQUIDO e pelos MINUTOS (a forma da D2);
 *   (3) as faltas do fiscal: sem NCM recusa; o NCM só na folha (0000.00.00); a UF existe exatamente na venda interestadual;
 *   (4) a rota: GET lê com o tenant; PATCH grava SÓ no orçamento, com o tenant, o preço, o fiscal e os percentuais; recusa (400) com a falta
 *       nomeada e nada gravado; (409) com o cálculo incompleto; a UF que não existe (a FK, 23503) é 400; sem a migração, 503; o id que não é
 *       UUID não lê o banco.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import {
    entradaDoMotor, estadoDoCalculo, faltasDoFiscal, reconciliacaoNaTela, FALTA_DA_UF, FALTA_DO_ESCOPO, FALTA_DA_REFERENCIA_DO_TENANT, FRASE_CALCULO_INCOMPLETO, PRESET_DA_COMERCIALIZACAO, faltasDaPrecificacao, fiscalDoOrcamento, fiscalDivergente, rastroDoFiscalSobrescrito, FRASE_FISCAL_DA_REVENDA, fraseDoFiscalDivergente,
    MODO_PRODUTO, SOBRA_DA_UF, faltaDoNcmFora, type ItemNaPrecificacao, internaParaGravar, faltaDaInternaDivergente, FALTA_DA_INTERNA,
} from '@/lib/atendimentos-ia/precificacao-do-orcamento'

type Linha = Record<string, unknown>
const estado = {
    db: {} as Record<string, Linha[]>,
    ops: [] as Array<{ tabela: string; op: string; carga?: unknown; filtros: Array<[string, unknown]> }>,
    erros: {} as Record<string, { code: string; message: string } | undefined>,
    papel: 'admin',
}
function cliente() {
    return {
        from: (tabela: string) => {
            const filtros: Array<[string, unknown]> = []
            let op = 'select'
            let carga: unknown
            let colunas = ''
            const q: Record<string, unknown> = {}
            const rodar = () => {
                estado.ops.push({ tabela, op, carga, filtros })
                // a gravação dos tributos manuais (0044) é um update À PARTE, com a sua própria falha injetável
                const soTributos = op === 'update' && carga !== null && typeof carga === 'object' && Object.keys(carga as object).join() === 'tributos_manuais'
                const soLeituraDosTributos = op === 'select' && colunas === 'tributos_manuais'
                const erro = soLeituraDosTributos && estado.erros['tributos_manuais:select'] ? estado.erros['tributos_manuais:select'] : soTributos && estado.erros['tributos_manuais:update'] ? estado.erros['tributos_manuais:update'] : estado.erros[`${tabela}:${op}`]
                if (erro) return Promise.resolve({ data: null, error: erro })
                const r = (estado.db[tabela] ?? []).filter((l) => filtros.every(([c, v]) => (v === NULO ? (l[c] ?? null) === null : l[c] === v)))
                if (op === 'update') r.forEach((l) => Object.assign(l, carga as Linha))
                return Promise.resolve({ data: r.map((l) => ({ ...l })), error: null })
            }
            q.select = (c?: string) => { colunas = c ?? ''; return q }
            q.order = () => q
            q.limit = () => q
            q.in = () => q
            q.eq = (c: string, v: unknown) => { filtros.push([c, v]); return q }
            // o `.is(coluna, null)` do PostgREST: a coluna nula (ou ausente na linha de teste, como a `removido_em` de antes da 20261113000002)
            q.is = (c: string, v: null) => { filtros.push([c, v === null ? NULO : v]); return q }
            q.update = (c: unknown) => { op = 'update'; carga = c; return q }
            q.maybeSingle = () => rodar().then((r) => ({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error }))
            q.then = (ok: (v: unknown) => unknown, e?: (x: unknown) => unknown) => rodar().then(ok, e)
            return q
        },
    }
}
const NULO = Symbol('is null')

jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
// o arquivo tem portão próprio (`atendimentos-ia-arquivo-do-orcamento.test.ts`); aqui importa O QUE a gravação lhe passa, e quando
const arquivo = {
    chamadas: [] as Array<{ tenantId: string; id: string; autor: string; dados: Record<string, unknown> }>,
    recusa: null as string[] | null,
    falha: null as string | null,
}
jest.mock('@/lib/atendimentos-ia/arquivo-do-orcamento-servidor', () => ({
    itensDoArquivo: async (): Promise<{ itens: unknown[]; linhas: unknown[] }> => ({ itens: [{ ordem: 1, quantidade: 1 }], linhas: [] }),
    lerClienteDoOrcamento: async (tenantId: string): Promise<Record<string, unknown> | null> => (tenantId === 'T' ? { nome: 'Cliente', telFixo: null, celular: '(51) 99999-0000', email: null, tel2: null,
        endereco: 'Porto Alegre', ieRg: null, cep: null, cnpjCpf: null } : null),
    lerDadosDoArquivo: async (_t: string, _id: string, a: Record<string, unknown>) => ({ dados: { ...a }, calculoId: 'c-1' }),
    gerarEGravarArquivo: async (tenantId: string, id: string, autor: string, dados: Record<string, unknown>) => {
        arquivo.chamadas.push({ tenantId, id, autor, dados })
        if (arquivo.falha) throw new Error(arquivo.falha)
        return arquivo.recusa ? { ok: false, recusas: arquivo.recusa } : { ok: true, arquivo: { id: 'arq-1', nomeDoArquivo: 'Orcamento 7 - Cliente.pdf' } }
    },
}))
// o gravador do produto do orçamento (23/12/2026) tem portão próprio (`atendimentos-ia-preco-do-orcamento-servidor.test.ts`); aqui, QUE a rota o chama
// DEPOIS do preço gravado, e o que ela devolve com o resultado dele
const produto = { chamadas: [] as Array<{ tenantId: string; id: string; gravadoAntes: boolean }>, resultado: null as unknown, falha: null as string | null }
jest.mock('@/lib/atendimentos-ia/produto-do-orcamento-servidor', () => ({
    gravarProdutoDoOrcamento: async (tenantId: string, id: string) => {
        produto.chamadas.push({ tenantId, id, gravadoAntes: estado.ops.some((o) => o.tabela === 'orcamentista_orcamento' && o.op === 'update') })
        if (produto.falha) throw new Error(produto.falha)
        return produto.resultado ?? { recusa: 'o vendedor X não tem tabela de produtos.' }
    },
}))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async () => ({ user_id: 'usuario', tenant_id: 'T', role: estado.papel, is_super_admin: false }),
}))
/* eslint-disable @typescript-eslint/no-require-imports */
const rota = require('@/pages/api/atendimentos-ia/orcamentos/[id]/precificacao').default
const { fraseDaFalhaDoArquivo } = require('@/lib/atendimentos-ia/orcamento-precificado') as { fraseDaFalhaDoArquivo: (e: unknown) => string }
/* eslint-enable @typescript-eslint/no-require-imports */

const ID = '30000000-0000-4000-8000-000000000001'
const item = (k: number, extra: Partial<ItemNaPrecificacao> = {}): ItemNaPrecificacao => ({
    id: `i-${k}`, ordem: k, tipologia: 'DP-02', largura_mm: 1500, altura_mm: 1200, quantidade: 1,
    calculo_id: 'c-1', calculado_em: '2026-11-09T12:00:00.000Z', atualizado_em: '2026-11-09T12:00:00.000Z',
    custo_bruto_materiais: 800, custo_liquido_materiais: 700, tempo_fabricacao_min: 90, valor_minuto: 0.5, custo_fabricacao: 45,
    custo_liquido_total: 745, ...extra,
})
const totais = { valor_total_bruto: 845, valor_total_liquido: 745 }

function montar(extra: Linha = {}, itens: Linha[] = [{ ...item(1), familia: 'PVC', tenant_id: 'T', orcamento_id: ID }]) {
    arquivo.chamadas = []
    arquivo.recusa = null
    arquivo.falha = null
    estado.ops = []
    estado.erros = {}
    estado.papel = 'admin'
    estado.db = {
        orcamentista_config: [{ tenant_id: 'T', ativo: true }, { tenant_id: 'OUTRA', ativo: true }],
        user_module_permissions: [],
        orcamentista_orcamento: [
            { id: ID, tenant_id: 'T', numero: 7, nome: 'Cliente', comissao_percentual: '5', reserva_tecnica_percentual: '3', lucro_projetado_percentual: '10',
              valor_total_bruto: '845', valor_total_liquido: '745', valor_venda: null, ncm_code: null, sale_scope: null, buyer_type: null, uf_destino: null, ...extra },
            { id: ID, tenant_id: 'OUTRA', numero: 7, nome: 'De outra empresa' },
        ],
        orcamentista_orcamento_item: itens,
        // o formato da família (23/11/2026): a do orçamento é FABRICACAO — e a de outra empresa, REVENDA, não pode valer aqui
        orcamentista_materia_prima: [{ tenant_id: 'T', familia: 'PVC', formato: 'FABRICACAO' }, { tenant_id: 'OUTRA', familia: 'PVC', formato: 'REVENDA' }],
    }
}
async function chamar(method: string, id: string, body: unknown = {}) {
    const saida = { status: 0, corpo: {} as Record<string, unknown> }
    const res = { status(n: number) { saida.status = n; return res }, json(b: Record<string, unknown>) { saida.corpo = b; return res }, end() { return res }, setHeader() { return res } } as unknown as NextApiResponse
    await rota({ method, body, query: { id }, headers: {}, cookies: {} } as unknown as NextApiRequest, res)
    return saida
}
const CORPO_BOM = {
    valor_venda: 3105.8, valor_operacao_interna: 3105.8, ncm_code: '7610.10.00', sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null as string | null,
    comissao_percentual: 5, reserva_tecnica_percentual: 3, lucro_projetado_percentual: 10,
}
const escritas = () => estado.ops.filter((o) => o.op !== 'select')
// 0071: o snapshot por item é escrita na tabela dos itens; as de antes contam só as do orçamento
const escritasDoOrcamento = () => escritas().filter((o) => o.tabela === 'orcamentista_orcamento')
const escritasDosItens = () => escritas().filter((o) => o.tabela === 'orcamentista_orcamento_item')
const doOrcamento = () => estado.ops.filter((o) => o.tabela.startsWith('orcamentista_orcamento'))

describe('(1) o estado do cálculo gravado', () => {
    it('completo: todos os itens calculados e os totais gravados', () => {
        expect(estadoDoCalculo({ ...totais, itens: [item(1), item(2)] })).toBe('completo')
    })
    it('0141: o item de REVENDA (tempo, valor do minuto e fabricação nulos juntos) é completo; a fabricação pela metade é incompleta', () => {
        const revenda = (n: number) => ({ ...item(n), tempo_fabricacao_min: null as number | null, valor_minuto: null as number | null, custo_fabricacao: null as number | null })
        expect(estadoDoCalculo({ ...totais, itens: [revenda(1), revenda(2)] })).toBe('completo')
        expect(estadoDoCalculo({ ...totais, itens: [{ ...item(1), tempo_fabricacao_min: null }] })).toBe('incompleto')
        expect(estadoDoCalculo({ ...totais, itens: [{ ...item(1), custo_fabricacao: null }] })).toBe('incompleto')
    })
    it('INCOMPLETO: item com cálculo e o orçamento sem os totais (o passo zero parou no meio)', () => {
        expect(estadoDoCalculo({ valor_total_bruto: null, valor_total_liquido: null, itens: [item(1)] })).toBe('incompleto')
        expect(estadoDoCalculo({ valor_total_bruto: 845, valor_total_liquido: null, itens: [item(1)] })).toBe('incompleto')
    })
    it('INCOMPLETO: parte dos itens sem cálculo, mesmo com os totais', () => {
        expect(estadoDoCalculo({ ...totais, itens: [item(1), item(2, { calculo_id: null })] })).toBe('incompleto')
    })
    it('INCOMPLETO: o item calculado sem os valores', () => {
        expect(estadoDoCalculo({ ...totais, itens: [item(1, { custo_liquido_materiais: null })] })).toBe('incompleto')
    })
    it('sem cálculo: nenhum item calculado; sem itens: nenhum item', () => {
        expect(estadoDoCalculo({ valor_total_bruto: null, valor_total_liquido: null, itens: [item(1, { calculo_id: null })] })).toBe('sem_calculo')
        expect(estadoDoCalculo({ ...totais, itens: [] })).toBe('sem_itens')
    })
    it('DESATUALIZADO: um item alterado depois do cálculo; no mesmo instante não', () => {
        expect(estadoDoCalculo({ ...totais, itens: [item(1, { atualizado_em: '2026-11-09T12:00:01.000Z' })] })).toBe('desatualizado')
        expect(estadoDoCalculo({ ...totais, itens: [item(1)] })).toBe('completo')
    })
})

describe('(2) a entrada do motor — o único ponto em que os dois modos divergem no cálculo', () => {
    const produto = { itemsPriceSum: 930.78, workloadMinutes: 150 }
    it('no produto, a soma dos itens e os minutos digitados, como sempre', () => {
        expect(entradaDoMotor(MODO_PRODUTO, produto)).toEqual({ totalItemsCost: 930.78, productWorkloadMinutes: 150, maoDeObraDasVertentes: 0 })
    })
    it('no orçamento, o LÍQUIDO dos materiais e os MINUTOS dos itens — nunca a fabricação no custo, e nunca o do produto', () => {
        const e = entradaDoMotor({ tipo: 'orcamento', itens: [item(1), item(2, { custo_liquido_materiais: 300, tempo_fabricacao_min: 30 })] }, produto)
        expect(e).toEqual({ totalItemsCost: 1000, productWorkloadMinutes: 120, maoDeObraDasVertentes: 0 })
    })
    it('a VERTENTE (08/12/2026): o item da família com vertente entra pela FABRICAÇÃO gravada, em R$, e os minutos dele NÃO vão à principal', () => {
        const e = entradaDoMotor({ tipo: 'orcamento', itens: [
            item(1), item(2, { custo_liquido_materiais: 300, tempo_fabricacao_min: 30, custo_fabricacao: 77.5, mao_de_obra_da_vertente: true }),
        ] }, produto)
        expect(e).toEqual({ totalItemsCost: 1000, productWorkloadMinutes: 90, maoDeObraDasVertentes: 77.5 })
    })
    it('a reconciliação: fecha até um centavo, e não fecha por dois', () => {
        expect(reconciliacaoNaTela([item(1)], 745.01).fecha).toBe(true)
        expect(reconciliacaoNaTela([item(1)], 744.99).fecha).toBe(true)
        expect(reconciliacaoNaTela([item(1)], 745.02).fecha).toBe(false)
        expect(reconciliacaoNaTela([item(1)], 744.98).fecha).toBe(false)
    })
})

describe('(3b) o preset da comercialização e a referência do tenant (dono do produto, 11/11/2026)', () => {
    it('o preset é INTRAESTADUAL, CONSUMIDOR_FINAL, sem UF e sem NCM', () => {
        expect(PRESET_DA_COMERCIALIZACAO).toEqual({ sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null, ncm_code: null })
    })
    const orcCompleto: Parameters<typeof faltasDaPrecificacao>[0]['orcamento'] = { id: 'o', numero: 1, nome: 'x', comissao_percentual: 0, reserva_tecnica_percentual: 0,
        lucro_projetado_percentual: 0, ...totais, valor_venda: null, valor_operacao_interna: null, ncm_code: null, sale_scope: null, buyer_type: null, uf_destino: null, itens: [item(1)],
        formato: { formato: 'FABRICACAO' as const } }
    const fiscal = { ncm_code: null as string | null, sale_scope: 'INTRAESTADUAL' as const, buyer_type: 'CONSUMIDOR_FINAL' as const, uf_destino: null as string | null }
    it('sem NCM e SEM a referência do tenant: a falta nomeada, e o preço não se grava (nunca um zero inventado)', () => {
        expect(faltasDaPrecificacao({ orcamento: orcCompleto, fiscal, aliquotaDoNcm: false, referenciaDoTenant: false, custoDoMotor: 745 })).toEqual([FALTA_DA_REFERENCIA_DO_TENANT])
    })
    it('sem NCM COM a referência, ou num regime que não apura por ela: nenhuma falta', () => {
        expect(faltasDaPrecificacao({ orcamento: orcCompleto, fiscal, aliquotaDoNcm: false, referenciaDoTenant: true, custoDoMotor: 745 })).toEqual([])
        expect(faltasDaPrecificacao({ orcamento: orcCompleto, fiscal, aliquotaDoNcm: null, referenciaDoTenant: null, custoDoMotor: 745 })).toEqual([])
    })
    it('COM NCM a referência não é cobrada: quem responde é a alíquota do NCM', () => {
        const comNcm = { ...fiscal, ncm_code: '7610.10.00' }
        expect(faltasDaPrecificacao({ orcamento: orcCompleto, fiscal: comNcm, aliquotaDoNcm: true, referenciaDoTenant: false, custoDoMotor: 745 })).toEqual([])
    })
})

describe('(3c) o fiscal pelo MODELO e o fiscal divergente (dono do produto, 11/11/2026)', () => {
    it('industrialização: o preset; revenda: recusa nomeada (o NCM e o ICMS vêm de cada produto, e ainda não existe)', () => {
        expect(fiscalDoOrcamento('PRODUZIDO')).toEqual({ fiscal: { sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null, ncm_code: null } })
        expect(fiscalDoOrcamento('REVENDA')).toEqual({ recusa: FRASE_FISCAL_DA_REVENDA })
    })
    it('a divergência: só o valor GRAVADO diferente do preset; o nulo (o orçamento de antes do preset) e o próprio preset não divergem', () => {
        expect(fiscalDivergente({ sale_scope: null, buyer_type: null, uf_destino: null, ncm_code: null })).toEqual([])
        expect(fiscalDivergente({ ...PRESET_DA_COMERCIALIZACAO })).toEqual([])
        const d = fiscalDivergente({ sale_scope: 'INTERESTADUAL', buyer_type: 'CONTRIBUINTE_PJ', uf_destino: 'SP', ncm_code: '7610.10.00' })
        expect(d).toEqual([
            { campo: 'sale_scope', gravado: 'INTERESTADUAL', preset: 'INTRAESTADUAL' }, { campo: 'buyer_type', gravado: 'CONTRIBUINTE_PJ', preset: 'CONSUMIDOR_FINAL' },
            { campo: 'uf_destino', gravado: 'SP', preset: null }, { campo: 'ncm_code', gravado: '7610.10.00', preset: null },
        ])
        expect(rastroDoFiscalSobrescrito(d)).toBe('sale_scope:INTERESTADUAL->INTRAESTADUAL;buyer_type:CONTRIBUINTE_PJ->CONSUMIDOR_FINAL;uf_destino:SP->null;ncm_code:7610.10.00->null')
        expect(fraseDoFiscalDivergente(d)).toContain('o tipo de comprador CONTRIBUINTE_PJ')
    })
})

describe('(3) as faltas do fiscal', () => {
    const bom = { ncm_code: '7610.10.00', sale_scope: 'INTRAESTADUAL' as const, buyer_type: 'CONSUMIDOR_FINAL' as const, uf_destino: null as string | null }
    it('completo: nenhuma falta', () => { expect(faltasDoFiscal(bom)).toEqual([]) })
    it('sem NCM NÃO é falta (dono do produto, 11/11/2026: "enquanto não emitimos nota, o NCM não bloqueia nada"); vazio é o mesmo que nulo', () => {
        expect(faltasDoFiscal({ ...bom, ncm_code: null })).toEqual([])
        expect(faltasDoFiscal({ ...bom, ncm_code: '  ' })).toEqual([])
    })
    it('o NCM só na FOLHA de oito dígitos: os níveis da hierarquia e o código sem pontos são falta', () => {
        for (const n of ['0101', '01012', '010221', '76101000', '7610.10.0']) expect(faltasDoFiscal({ ...bom, ncm_code: n })).toEqual([faltaDoNcmFora(n)])
    })
    it('a UF: obrigatória na interestadual, recusada na intraestadual e com o escopo nulo', () => {
        expect(faltasDoFiscal({ ...bom, sale_scope: 'INTERESTADUAL' })).toEqual([FALTA_DA_UF])
        expect(faltasDoFiscal({ ...bom, sale_scope: 'INTERESTADUAL', uf_destino: 'SP' })).toEqual([])
        expect(faltasDoFiscal({ ...bom, uf_destino: 'SP' })).toEqual([SOBRA_DA_UF])
        expect(faltasDoFiscal({ ...bom, sale_scope: null, uf_destino: 'SP' })).toEqual([FALTA_DO_ESCOPO, SOBRA_DA_UF])
    })
})

describe('(3b) a operação interna que se grava (20261110000001, dono do produto, 10/11/2026)', () => {
    it('a interna ao centavo; com o precificado igual ou a um centavo, grava', () => {
        expect(internaParaGravar(3257.804, 3257.8)).toEqual({ interna: 3257.8 })
        expect(internaParaGravar(3257.8, 3257.81)).toEqual({ interna: 3257.8 })
        expect(internaParaGravar(3257.8, 3257.79)).toEqual({ interna: 3257.8 })
    })
    it('divergindo em MAIS de um centavo, recusa nomeando os dois — nenhum dos dois serve', () => {
        expect(internaParaGravar(3257.8, 3257.82)).toEqual({ falta: faltaDaInternaDivergente(3257.8, 3257.82) })
        expect(internaParaGravar(14164.74, 13860.11)).toEqual({ falta: faltaDaInternaDivergente(14164.74, 13860.11) })
    })
    it('sem interna formada (zero, negativa, NaN): a falta', () => {
        for (const v of [0, -1, NaN, 0.004]) expect(internaParaGravar(v, v)).toEqual({ falta: FALTA_DA_INTERNA })
    })
})

describe('(4) a rota da precificação', () => {
    it('GET lê o orçamento DA EMPRESA, com os numéricos como número e os itens com os valores do cálculo', async () => {
        montar()
        const r = await chamar('GET', ID)
        expect(r.status).toBe(200)
        const o = r.corpo.orcamento as Record<string, unknown>
        expect(o.nome).toBe('Cliente')
        expect(o.comissao_percentual).toBe(5)
        expect(o.valor_total_liquido).toBe(745)
        expect((o.itens as Linha[])[0].custo_liquido_materiais).toBe(700)
        // o orçamento, os itens e o NÚMERO EXIBIDO (23/11/2026, relido pelo id): três leituras, nenhuma escrita
        expect(doOrcamento().map((x) => x.op)).toEqual(['select', 'select', 'select', 'select']) // + a leitura à parte dos tributos manuais (0044)
        expect(o.numero_exibido).toBe(String(o.numero))
        // e os itens como o arquivo os mostra (a faixa antes do salvar)
        expect(r.corpo.itens_do_arquivo).toEqual([{ ordem: 1, quantidade: 1 }])
        // e o TOPO: o cliente do levantamento, com os campos sem dado nulos (a tela os mostra em branco) — 11/11/2026
        expect(r.corpo.cliente).toEqual({ nome: 'Cliente', telFixo: null, celular: '(51) 99999-0000', email: null, tel2: null, endereco: 'Porto Alegre', ieRg: null, cep: null, cnpjCpf: null })
        for (const op of doOrcamento()) expect(op.filtros).toContainEqual(['tenant_id', 'T'])
    })
    it('a VERTENTE (08/12/2026): o item da família vinculada a uma mão de obra produtiva sai marcado; sem vínculo, não', async () => {
        montar()
        const marca = async () => (((await chamar('GET', ID)).corpo.orcamento as Record<string, unknown>).itens as Linha[])[0].mao_de_obra_da_vertente
        expect(await marca()).toBe(false)
        estado.db.orcamentista_materia_prima[0].mao_de_obra_id = 'v1'
        expect(await marca()).toBe(true)
    })
    it('o FORMATO (23/11/2026) é o da família na base DESTA empresa — o REVENDA da outra não vale aqui — e a leitura leva o tenant', async () => {
        montar()
        const r = await chamar('GET', ID)
        expect((r.corpo.orcamento as Record<string, unknown>).formato).toEqual({ formato: 'FABRICACAO' })
        const daMp = estado.ops.filter((o) => o.tabela === 'orcamentista_materia_prima')
        // três leituras: o formato da família, a mão de obra dela (08/12/2026) e o CNPJ da família (07/12/2026); todas levam o tenant
        expect(daMp.length).toBe(3)
        for (const o of daMp) expect(o.filtros).toContainEqual(['tenant_id', 'T'])
        estado.db.orcamentista_materia_prima[0].formato = 'REVENDA'
        expect(((await chamar('GET', ID)).corpo.orcamento as Record<string, unknown>).formato).toEqual({ formato: 'REVENDA' })
    })
    it('duas instâncias da família com formatos diferentes, ou a família sem formato: recusa nomeada no formato — e o PATCH não grava (409)', async () => {
        montar()
        estado.db.orcamentista_materia_prima.push({ tenant_id: 'T', familia: 'PVC', formato: 'REVENDA' })
        const f = ((await chamar('GET', ID)).corpo.orcamento as Record<string, unknown>).formato as { recusa: string }
        expect(f.recusa).toBe('o formato da família PVC: as instâncias dela na base de conhecimento têm formatos diferentes')
        estado.ops = []
        const p = await chamar('PATCH', ID, CORPO_BOM)
        expect(p.status).toBe(409)
        expect(escritas()).toEqual([])
        montar()
        estado.db.orcamentista_materia_prima[0].formato = null
        expect((((await chamar('GET', ID)).corpo.orcamento as Record<string, unknown>).formato as { recusa: string }).recusa)
            .toBe('o formato (fabricação ou revenda) da família PVC: escolha-o na base de conhecimento da empresa')
    })
    it('o item REMOVIDO (a marca da 20261113000002) não chega à precificação: nem nos itens, nem na faixa do arquivo', async () => {
        montar({}, [{ ...item(1), familia: 'PVC', tenant_id: 'T', orcamento_id: ID }, { ...item(2), familia: 'PVC', id: 'i-removido', tenant_id: 'T', orcamento_id: ID, removido_em: '2026-11-13T12:00:00.000Z' }])
        const r = await chamar('GET', ID)
        expect(((r.corpo.orcamento as Record<string, unknown>).itens as Linha[]).map((i) => i.ordem)).toEqual([1])
    })
    it('PATCH grava SÓ no orçamento, com o tenant: o preço, o fiscal e os percentuais', async () => {
        montar()
        const r = await chamar('PATCH', ID, CORPO_BOM)
        expect(r.status).toBe(200)
        const e = escritasDoOrcamento()
        expect(e).toHaveLength(1)
        expect(e[0].tabela).toBe('orcamentista_orcamento')
        expect(e[0].filtros).toEqual([['tenant_id', 'T'], ['id', ID]])
        expect(e[0].carga).toMatchObject({ ...CORPO_BOM, ...PRESET_DA_COMERCIALIZACAO })
        expect(Object.keys(e[0].carga as Linha).sort()).toEqual([...Object.keys(CORPO_BOM), 'atualizado_em', 'editado_manualmente_em', 'editado_manualmente_por'].sort())
        // o salvar da tela é EDIÇÃO MANUAL (11/11/2026): a marca inteira, com quem salvou
        expect(e[0].carga).toMatchObject({ editado_manualmente_por: 'usuario' })
        expect((e[0].carga as Linha).editado_manualmente_em).toBe((e[0].carga as Linha).atualizado_em)
        expect(r.corpo.fiscal_sobrescrito).toEqual([])
        // 0071: o snapshot por item vai à tabela dos itens, com o tenant e o orçamento, e Σ por dentro = a interna
        expect(escritasDosItens().reduce((t, o) => t + Math.round(Number((o.carga as Linha).valor_por_dentro) * 100), 0)).toBe(Math.round(3105.8 * 100))
        expect(escritasDosItens().every((o) => o.filtros.some((f) => f[0] === 'tenant_id' && f[1] === 'T'))).toBe(true)
    })
    it('23/12/2026 — depois do preço gravado, a rota GRAVA O PRODUTO pelo gravador único, no tenant, e devolve o que ele gravou', async () => {
        montar()
        produto.chamadas = []
        produto.falha = null
        produto.resultado = { produto: { id: 'p-1', code: 'IA-7', sale_price: 3105.8, commission_table_id: 'tab' }, tabela: { id: 'tab', nome: 'Orçamentos' } }
        const r = await chamar('PATCH', ID, CORPO_BOM)
        expect(r.status).toBe(200)
        expect(produto.chamadas).toEqual([{ tenantId: 'T', id: ID, gravadoAntes: true }])
        expect(r.corpo).toMatchObject({ produto_do_orcamento: { code: 'IA-7' }, tabela_do_vendedor: { id: 'tab', nome: 'Orçamentos' }, aviso_da_tabela: null })
        // a RECUSA do produto não desfaz a precificação: 200, o aviso nomeado, e nada de produto
        produto.resultado = { recusa: 'o vendedor X não tem tabela de produtos.' }
        const s2 = await chamar('PATCH', ID, CORPO_BOM)
        expect(s2.status).toBe(200)
        expect(s2.corpo).toMatchObject({ produto_do_orcamento: null, tabela_do_vendedor: null, aviso_da_tabela: 'A precificação foi salva, mas o orçamento não entrou em tabela de produtos: o vendedor X não tem tabela de produtos.' })
        // a FALHA também: 200 e o aviso que diz a falha
        produto.falha = 'products: fora do ar'
        const f = await chamar('PATCH', ID, CORPO_BOM)
        expect(f.status).toBe(200)
        expect(f.corpo.aviso_da_tabela).toBe('A precificação foi salva, mas o produto do orçamento não foi gravado: products: fora do ar')
        produto.resultado = null
        produto.falha = null
    })
    it('0044: GET traz os tributos manuais gravados; com a coluna ainda não aplicada, a leitura segue (nulo) e NÃO falha', async () => {
        montar({ tributos_manuais: { icms: { pct: 12 }, cbs: { pct: 500 } } })
        const r = await chamar('GET', ID)
        expect(r.status).toBe(200)
        expect((r.corpo.orcamento as Record<string, unknown>).tributos_manuais).toEqual({ icms: { pct: 12 } })
        montar()
        estado.erros['tributos_manuais:select'] = { code: '42703', message: 'column tributos_manuais does not exist' }
        const s = await chamar('GET', ID)
        expect(s.status).toBe(200)
        expect((s.corpo.orcamento as Record<string, unknown>).tributos_manuais).toBeNull()
    })
    it('0044: PATCH sem falar nos tributos manuais NÃO os toca (uma escrita só, sem a chave)', async () => {
        montar()
        await chamar('PATCH', ID, CORPO_BOM)
        expect(escritasDoOrcamento()).toHaveLength(1)
        expect(Object.keys(escritasDoOrcamento()[0].carga as Linha)).not.toContain('tributos_manuais')
    })
    it('0044: PATCH com tributos manuais grava À PARTE do preço, com o tenant, e marca só o editado', async () => {
        montar()
        const r = await chamar('PATCH', ID, { ...CORPO_BOM, tributos_manuais: { icms: { pct: 12 }, reducao_ibs: { pct: '17,5' } } })
        expect(r.status).toBe(200)
        const e = escritasDoOrcamento()
        expect(e).toHaveLength(2)
        expect(Object.keys(e[0].carga as Linha)).not.toContain('tributos_manuais')
        expect(e[1].carga).toEqual({ tributos_manuais: { icms: { pct: 12 }, reducao_ibs: { pct: 17.5 } } })
        expect(e[1].filtros).toEqual([['tenant_id', 'T'], ['id', ID]])
    })
    it('0044: tributos_manuais null limpa (volta às credenciais)', async () => {
        montar()
        await chamar('PATCH', ID, { ...CORPO_BOM, tributos_manuais: null })
        expect(escritas()[1].carga).toEqual({ tributos_manuais: null })
    })
    it('0044: tributo fora de 0..100 ou desconhecido recusa (400) NOMEANDO e não grava nada', async () => {
        montar()
        const r = await chamar('PATCH', ID, { ...CORPO_BOM, tributos_manuais: { cbs: { pct: 120 }, xx: { pct: 1 } } })
        expect(r.status).toBe(400)
        expect(JSON.stringify(r.corpo)).toContain('CBS: tem de ser um percentual de 0 a 100.')
        expect((r.corpo.erros as string[]).join(' ')).toContain('"xx" não é um tributo editável')
        expect(escritas()).toHaveLength(0)
    })
    it('0044: a coluna ainda não aplicada — a edição recusa com a frase nomeada; o preço já está salvo; limpar (null) segue sem erro', async () => {
        montar()
        estado.erros['tributos_manuais:update'] = { code: '42703', message: 'column tributos_manuais does not exist' }
        const r = await chamar('PATCH', ID, { ...CORPO_BOM, tributos_manuais: { icms: { pct: 12 } } })
        expect(r.status).toBe(400)
        expect(JSON.stringify(r.corpo)).toContain('migração 20261127000001')
        const l = await chamar('PATCH', ID, { ...CORPO_BOM, tributos_manuais: null })
        expect(l.status).toBe(200)
    })
    it('PATCH grava a OPERAÇÃO INTERNA com a venda, e GERA O ARQUIVO com o rateio exato, autor = quem salvou (11/11/2026)', async () => {
        montar()
        const r = await chamar('PATCH', ID, { ...CORPO_BOM, valor_venda: 3105.8, valor_operacao_interna: 3105.8 })
        expect(r.status).toBe(200)
        expect(escritas()[0].carga).toMatchObject({ valor_operacao_interna: 3105.8, valor_venda: 3105.8 })
        expect(r.corpo.arquivo).toEqual({ id: 'arq-1', nomeDoArquivo: 'Orcamento 7 - Cliente.pdf' })
        expect(r.corpo.recusas_do_arquivo).toEqual([])
        expect(arquivo.chamadas).toHaveLength(1)
        const c = arquivo.chamadas[0]
        expect([c.tenantId, c.id, c.autor]).toEqual(['T', ID, 'usuario'])
        expect(c.dados).toMatchObject({ operacaoInterna: 3105.8, valorVenda: 3105.8, rateio: [{ ordem: 1, quantidade: 1, unitario: 310580, total: 310580 }] })
    })
    it('0138 — o rateio que antes não fechava (dois itens de 2 un. e 1 centavo ímpar) NÃO recusa mais: o preço fica salvo e o arquivo sai, com o centavo no item de maior valor', async () => {
        montar({}, [{ ...item(1, { quantidade: 2 }), familia: 'PVC', tenant_id: 'T', orcamento_id: ID }, { ...item(2, { quantidade: 2 }), familia: 'PVC', tenant_id: 'T', orcamento_id: ID }])
        const r = await chamar('PATCH', ID, { ...CORPO_BOM, valor_venda: 10.01, valor_operacao_interna: 10.01 })
        expect(r.status).toBe(200)
        expect(r.corpo.recusas_do_arquivo ?? []).toEqual([])
        expect(arquivo.chamadas).toHaveLength(1)
    })
    it('a recusa do próprio arquivo (a venda diferente da interna, por exemplo) também volta nomeada, com o preço salvo', async () => {
        montar()
        arquivo.recusa = ['o valor de venda é diferente da operação interna']
        const r = await chamar('PATCH', ID, { ...CORPO_BOM, valor_venda: 3200, valor_operacao_interna: 3105.8 })
        expect(r.status).toBe(200)
        expect(r.corpo.arquivo).toBeNull()
        expect(r.corpo.recusas_do_arquivo).toEqual(['o valor de venda é diferente da operação interna'])
    })
    it('a FALHA do arquivo depois do preço gravado (Storage, leitura) é 200 com a recusa nomeada, nunca 500: o preço está salvo', async () => {
        montar()
        arquivo.falha = 'storage atendimentos-ia: fora do ar'
        const r = await chamar('PATCH', ID, CORPO_BOM)
        expect(r.status).toBe(200)
        expect(r.corpo.arquivo).toBeNull()
        expect(r.corpo.recusas_do_arquivo).toEqual([fraseDaFalhaDoArquivo(new Error('storage atendimentos-ia: fora do ar'))])
        expect((r.corpo.recusas_do_arquivo as string[])[0]).toContain('storage atendimentos-ia: fora do ar')
        expect((r.corpo.orcamento as Record<string, unknown>).valor_venda).toBe(3105.8)
    })
    it('a operação interna ausente, fora do centavo, ou acima da venda: 400, e nada é gravado nem gerado', async () => {
        for (const extra of [{ valor_operacao_interna: null }, { valor_operacao_interna: 0 }, { valor_operacao_interna: 3105.805 }, { valor_operacao_interna: 3105.81 }]) {
            montar()
            const r = await chamar('PATCH', ID, { ...CORPO_BOM, ...extra })
            expect(r.status).toBe(400)
            expect(escritas()).toEqual([])
            expect(arquivo.chamadas).toEqual([])
        }
    })
    it('a interna fora do centavo e ABAIXO da venda é recusada pelo próprio nome (não pela venda): 400, nada gravado', async () => {
        montar()
        const r = await chamar('PATCH', ID, { ...CORPO_BOM, valor_operacao_interna: 3000.005 })
        expect(r.status).toBe(400)
        expect(r.corpo.erros).toEqual(['Operação interna: tem de estar em centavos (veio 3000.005).'])
        expect(escritas()).toEqual([])
    })
    it('PATCH sem NCM (11/11/2026): 200, e o NCM é gravado NULO — o NCM não bloqueia nada', async () => {
        montar()
        const r = await chamar('PATCH', ID, { ...CORPO_BOM, ncm_code: null })
        expect(r.status).toBe(200)
        const carga = escritas().find((o) => o.tabela === 'orcamentista_orcamento')!.carga as Record<string, unknown>
        expect(carga).toHaveProperty('ncm_code', null)
        expect(carga).toMatchObject({ sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null })
    })
    it('PATCH com valor de venda zero, negativo ou texto: 400', async () => {
        for (const v of [0, -1, 'abc', null]) {
            montar()
            const r = await chamar('PATCH', ID, { ...CORPO_BOM, valor_venda: v })
            expect(r.status).toBe(400)
            expect(escritas()).toEqual([])
        }
    })
    it('o orçamento com fiscal DIVERGENTE: o GET o aponta, e o salvar NÃO recusa — sobrescreve com o preset e REGISTRA no rastro o que sobrescreveu', async () => {
        montar({ sale_scope: 'INTERESTADUAL', uf_destino: 'SP' })
        const g = await chamar('GET', ID)
        expect(g.corpo.fiscal_divergente).toEqual([{ campo: 'sale_scope', gravado: 'INTERESTADUAL', preset: 'INTRAESTADUAL' }, { campo: 'uf_destino', gravado: 'SP', preset: null }])
        const log = jest.spyOn(console, 'error').mockImplementation(() => {})
        try {
            const r = await chamar('PATCH', ID, CORPO_BOM)
            expect(r.status).toBe(200)
            expect(escritas()[0].carga).toMatchObject({ sale_scope: 'INTRAESTADUAL', uf_destino: null })
            expect(r.corpo.fiscal_sobrescrito).toEqual(g.corpo.fiscal_divergente)
            expect(log.mock.calls.map((c) => String(c[0]))).toContain(`[ORCAMENTO-IA precificacao] orcamento=${ID} fiscal_sobrescrito=sale_scope:INTERESTADUAL->INTRAESTADUAL;uf_destino:SP->null`)
        } finally { log.mockRestore() }
    })
    it('sem divergência, o salvar não escreve rastro de sobrescrita', async () => {
        montar()
        const log = jest.spyOn(console, 'error').mockImplementation(() => {})
        try {
            expect((await chamar('PATCH', ID, CORPO_BOM)).status).toBe(200)
            expect(log.mock.calls.some((c) => String(c[0]).includes('fiscal_sobrescrito'))).toBe(false)
        } finally { log.mockRestore() }
    })
    it('PATCH com percentual fora de 0..100: 400, e nada é gravado', async () => {
        montar()
        expect((await chamar('PATCH', ID, { ...CORPO_BOM, lucro_projetado_percentual: 101 })).status).toBe(400)
        expect(escritas()).toEqual([])
    })
    it('o FISCAL é sempre o preset (11/11/2026): NCM, escopo, comprador e UF do corpo são IGNORADOS, e o orçamento grava o preset', async () => {
        for (const extra of [{ sale_scope: 'INTERESTADUAL', uf_destino: 'SP' }, { buyer_type: 'CONTRIBUINTE_PJ' }, { ncm_code: '7610.10.00' }, { sale_scope: 'EXPORTACAO', buyer_type: 'X', uf_destino: 'sp' }]) {
            montar()
            const r = await chamar('PATCH', ID, { ...CORPO_BOM, ...extra })
            expect(r.status).toBe(200)
            expect(escritas()[0].carga).toMatchObject({ sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null, ncm_code: null })
        }
    })
    it('PATCH com o cálculo incompleto: 409 "cálculo incompleto — recalcule", e nada é gravado', async () => {
        montar({ valor_total_bruto: null, valor_total_liquido: null })
        const r = await chamar('PATCH', ID, CORPO_BOM)
        expect(r.status).toBe(409)
        expect(r.corpo.error).toBe(FRASE_CALCULO_INCOMPLETO)
        expect(escritas()).toEqual([])
    })
    it('o orçamento de OUTRA empresa: 404, e nada é gravado', async () => {
        montar()
        estado.db.orcamentista_orcamento = estado.db.orcamentista_orcamento.filter((o) => o.tenant_id !== 'T')
        expect((await chamar('PATCH', ID, CORPO_BOM)).status).toBe(404)
        expect(escritas()).toEqual([])
    })
    it('sem a migração (a coluna não existe): 503 com a frase', async () => {
        montar()
        estado.erros['orcamentista_orcamento:select'] = { code: '42703', message: 'column ncm_code does not exist' }
        const r = await chamar('GET', ID)
        expect(r.status).toBe(503)
        expect(r.corpo.sem_migracao).toBe(true)
    })
    it('o id que não é UUID não lê o banco; outro método é 405', async () => {
        montar()
        expect((await chamar('GET', 'nao-e-uuid')).status).toBe(404)
        expect(doOrcamento()).toEqual([])
        expect((await chamar('DELETE', ID)).status).toBe(405)
    })
})
