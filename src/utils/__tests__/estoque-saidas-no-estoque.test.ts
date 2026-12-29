/**
 * AS SAÍDAS NO ESTOQUE (dono do produto, 31/12/2026: "Saídas no estoque"), a parte pura: a NF-e de saída sai dos lotes mais antigos (PEPS) como
 * as outras saídas, com o custo certo; o estorno dela volta aos mesmos lotes; o plano de cada item pela classificação do código (sem
 * classificação e sem fator são recusas nomeadas; o produto da obra e o que não controla estoque não baixam); o disponível do dia em diante;
 * a tradução das recusas do banco; e a validação do corpo da rota. Dados fictícios.
 */
import { fichaDoItem, panoramaDoItem, type MovimentoGravado } from '@/utils/estoque/peps'
import { disponivelAPartirDe, fatorDaSaida, lerSaidaParaOEstoque, planejarItem, traduzirRecusaDaSaida, type VinculoDaSaida } from '@/utils/estoque/saida-da-nfe'
import { validarSaidaNoEstoque } from '@/utils/sped/validacao-do-sped'
import { notaDeSaidaXml } from './fixtures/nfe-para-sped'

let seq = 0
const quando = () => `2026-11-28T00:00:${String(++seq).padStart(2, '0')}Z`
const entrada = (data: string, q: number, custo: number, id = `e${seq + 1}`): MovimentoGravado =>
    ({ id, itemId: 'I', data, tipo: 'AJUSTE_ENTRADA', quantidade: q, lote: { id: `L-${id}`, custoUnitario: custo, rotulo: `lote ${id}` }, estornoDe: null, criadoEm: quando() })
const saidaNfe = (data: string, q: number, id = `n${seq + 1}`): MovimentoGravado => ({ id, itemId: 'I', data, tipo: 'SAIDA_NFE', quantidade: q, lote: null, estornoDe: null, criadoEm: quando() })
const estorno = (data: string, de: MovimentoGravado, id = `x${seq + 1}`): MovimentoGravado => ({ id, itemId: 'I', data, tipo: 'ESTORNO', quantidade: de.quantidade, lote: null, estornoDe: de.id, criadoEm: quando() })

describe('a NF-e de saída no PEPS', () => {
    it('sai dos lotes mais antigos: 10 a R$ 100 e 10 a R$ 120, a NF-e de 12 vale R$ 1.240 (10 × 100 + 2 × 120); sobram 8 a R$ 120', () => {
        const a = entrada('2026-11-03', 10, 100); const b = entrada('2026-11-10', 10, 120); const s = saidaNfe('2026-11-21', 12)
        const linha = fichaDoItem([a, b, s]).find((l) => l.movimento.id === s.id)!
        expect(linha.valor).toBe(-1240)
        expect(linha.custoUnitario).toBe(103.333333)
        expect(linha.consumos.map((c) => [c.loteId, c.quantidade, c.custoUnitario])).toEqual([[`L-${a.id}`, 10, 100], [`L-${b.id}`, 2, 120]])
        expect([linha.saldoQuantidade, linha.saldoValor]).toEqual([8, 960])
        expect(panoramaDoItem('I', [a, b, s], '2026-11-01', '2026-11-30')).toMatchObject({ saidas: { quantidade: 12, valor: 1240 }, final: { quantidade: 8, valor: 960 } })
    })
    it('o estorno da NF-e (a nota cancelada) devolve aos MESMOS lotes: a próxima saída consome de novo o lote de R$ 100', () => {
        const a = entrada('2026-11-03', 10, 100); const b = entrada('2026-11-10', 10, 120); const s = saidaNfe('2026-11-21', 12); const x = estorno('2026-11-25', s)
        const depois = saidaNfe('2026-11-26', 5)
        const f = fichaDoItem([a, b, s, x, depois])
        const ex = f.find((l) => l.movimento.id === x.id)!
        expect([ex.valor, ex.quantidade, ex.saldoQuantidade, ex.saldoValor]).toEqual([1240, 12, 20, 2200])
        expect(ex.consumos.map((c) => [c.loteId, c.quantidade])).toEqual([[`L-${a.id}`, 10], [`L-${b.id}`, 2]])
        expect(f.find((l) => l.movimento.id === depois.id)!.consumos.map((c) => [c.loteId, c.quantidade, c.custoUnitario])).toEqual([[`L-${a.id}`, 5, 100]])
    })
})

describe('o disponível para a saída: o menor saldo do dia da saída em diante', () => {
    const a = entrada('2026-11-01', 10, 100); const b = entrada('2026-11-15', 10, 120); const s = saidaNfe('2026-11-20', 12)
    it('no dia 25, 8 (20 − 12); no dia 16, também 8, porque a saída de 20/11 viria depois (a retroativa não deixa um dia seguinte negativo)', () => {
        expect(disponivelAPartirDe([a, b, s], '2026-11-25')).toBe(8)
        expect(disponivelAPartirDe([a, b, s], '2026-11-16')).toBe(8)
        expect(disponivelAPartirDe([a, b, s], '2026-11-05')).toBe(8)
        expect(disponivelAPartirDe([a, b, s], '2026-10-30')).toBe(0)
        expect(disponivelAPartirDe([a, b, s, estorno('2026-11-22', s)], '2026-11-25')).toBe(20)
        expect(disponivelAPartirDe([], '2026-11-25')).toBe(0)
    })
})

describe('o plano de cada item pela classificação do código', () => {
    const item = { numero: 2, codigo: 'MERC-9', descricao: 'MERCADORIA FICTICIA', unidade: 'UN', quantidade: 12 }
    const mercadoria: VinculoDaSaida = { codigo: 'MERC-9', classe: 'ESTOQUE', itemId: 'I', item: { descricao: 'MERCADORIA FICTICIA', unidadeEstoque: 'UN' } }
    it('sem classificação: pendência nomeada com o código (nada é presumido)', () => {
        expect(planejarItem({ data: '2026-11-21' }, item, undefined, [])).toEqual({ ok: false, motivo: 'SEM_CLASSIFICACAO',
            detalhe: 'o código MERC-9 ("MERCADORIA FICTICIA") não está classificado: diga se é mercadoria do estoque, produto da obra ou se não controla estoque' })
    })
    it('produto da obra e o que não controla estoque: vão ao banco sem fator e sem quantidade no estoque (não baixam)', () => {
        for (const classe of ['OBRA', 'SEM_ESTOQUE'] as const) {
            expect(planejarItem({ data: '2026-11-21' }, item, { codigo: 'MERC-9', classe, itemId: null, item: null }, [])).toEqual({ ok: true, classe, quantidadeNoEstoque: null,
                corpo: { n_item: 2, codigo: 'MERC-9', data: '2026-11-21', quantidade_comercial: 12, unidade_comercial: 'UN', fator: null } })
        }
    })
    it('mercadoria na mesma unidade (sem espaço e sem caixa): fator 1', () => {
        expect(planejarItem({ data: '2026-11-21' }, { ...item, unidade: ' un ' }, mercadoria, [])).toMatchObject({ ok: true, classe: 'ESTOQUE', quantidadeNoEstoque: 12, corpo: { fator: 1, unidade_comercial: ' un ' } })
    })
    it('noutra unidade, o fator do 0220 (a ligação do fornecedor do item nessa unidade); sem ele, ou com dois diferentes, recusa nomeada', () => {
        expect(planejarItem({ data: '2026-11-21' }, { ...item, unidade: 'CX', quantidade: 3 }, mercadoria, [{ unidade: 'cx', fator: 2 }, { unidade: 'PC', fator: 6 }])).toMatchObject({ ok: true, quantidadeNoEstoque: 6, corpo: { fator: 2 } })
        expect(planejarItem({ data: '2026-11-21' }, { ...item, unidade: 'KG' }, mercadoria, [{ unidade: 'CX', fator: 2 }])).toEqual({ ok: false, motivo: 'SEM_FATOR',
            detalhe: 'a NF-e de saída vende o código MERC-9 em KG e o item "MERCADORIA FICTICIA" é controlado em UN: não há fator de KG para UN nas ligações do fornecedor desse item (0220). Ligue uma entrada nessa unidade, ou classifique o código de outro jeito' })
        expect(fatorDaSaida('MERC-9', 'CX', { descricao: 'M', unidadeEstoque: 'UN' }, [{ unidade: 'CX', fator: 2 }, { unidade: 'CX', fator: 3 }])).toEqual({ recusa: 'o item "M" tem fatores diferentes para CX nas ligações do fornecedor (2 e 3): a saída do código MERC-9 não escolhe um deles' })
        expect(fatorDaSaida('MERC-9', 'CX', { descricao: 'M', unidadeEstoque: 'UN' }, [{ unidade: 'CX', fator: 2 }, { unidade: 'CX', fator: 2 }])).toEqual({ fator: 2 })
    })
    it('o código é comparado CRU: "merc-9" não é "MERC-9"', () => {
        expect(planejarItem({ data: '2026-11-21' }, { ...item, codigo: 'merc-9' }, undefined, [])).toMatchObject({ ok: false, motivo: 'SEM_CLASSIFICACAO' })
    })
})

describe('a leitura da NF-e de saída para o estoque', () => {
    const xml = notaDeSaidaXml({ numero: 502, data: '2026-11-21', saida: '2026-11-23', destCnpj: '11444777000161', destNome: 'CLIENTE FICTICIO LTDA', destIe: '222333440003', destUf: 'SP', destMun: '3550308',
        modFrete: '0', aPrazo: false, vNF: 1200, itens: [{ codigo: ' MERC-9', unidade: 'CX', descricao: 'MERCADORIA', cfop: '5102', quantidade: 3, valorProduto: 1200, cst: '00', bc: 1200, aliq: 18, icms: 216 }] })
    it('os itens com o cProd, a unidade e a quantidade comercial; a data é a de saída (dhSaiEnt), não a de emissão', () => {
        const r = lerSaidaParaOEstoque(xml, '11222333000181')
        expect(r).toMatchObject({ ok: true, nota: { numero: '502', emitidaEm: '2026-11-21', data: '2026-11-23', itens: [{ numero: 1, unidade: 'CX', quantidade: 3, descricao: 'MERCADORIA' }] } })
        expect((r as { nota: { itens: Array<{ codigo: string }> } }).nota.itens[0].codigo).toMatch(/MERC-9$/)
    })
    it('a nota de outro emitente não vira item de estoque (a mesma recusa do SPED)', () => {
        expect(lerSaidaParaOEstoque(xml, '11444777000161')).toMatchObject({ ok: false, motivo: expect.stringContaining('é de outro emitente') })
    })
})

describe('as recusas do banco com a acentuação de volta', () => {
    it('saldo insuficiente, sem classificação, sem fator e o mês fechado', () => {
        expect(traduzirRecusaDaSaida('saldo insuficiente: o item MERCADORIA X tem 8 UN disponivel(is) a partir de 25/11/2026 e a NF-e de saida pede 9.5; faltam 1.5 UN'))
            .toBe('Saldo insuficiente: o item "MERCADORIA X" tem 8 UN disponível(is) a partir de 25/11/2026 e a NF-e de saída pede 9,5; faltam 1,5 UN. Nenhum lote é inventado: lance a entrada que falta ou classifique o código de outro jeito.')
        expect(traduzirRecusaDaSaida('sem classificacao: o codigo J-1 da NF-e de saida nao esta classificado no estoque')).toBe('O código J-1 da NF-e de saída não está classificado no estoque.')
        expect(traduzirRecusaDaSaida('sem fator: a saida em CX do item MERCADORIA X (MERC-9) pede o fator de conversao para UN')).toBe('A saída em CX do item "MERCADORIA X" (código MERC-9) pede o fator de conversão para UN.')
        expect(traduzirRecusaDaSaida('mes fechado: o movimento de 21/11/2026 cai no estoque fechado ate 30/11/2026; reabra o mes (administrador, com o motivo) antes de lancar'))
            .toBe('Mês fechado: o lançamento de 21/11/2026 cai no estoque fechado até 30/11/2026. Reabra o mês (administrador, com o motivo) antes de lançar.')
        expect(traduzirRecusaDaSaida('a saida da classe OBRA nao baixou o estoque: nada a estornar')).toBe('Esta saída (Produto da obra) não baixou o estoque: nada a estornar.')
    })
})

describe('o corpo da rota /api/sped/saidas-no-estoque', () => {
    it('classificar: o código cru, a classe e o item só na mercadoria; campo a mais é recusado', () => {
        expect(validarSaidaNoEstoque({ acao: 'classificar', codigo: ' J-1', classe: 'OBRA', itemId: null })).toEqual({ ok: true, valor: { acao: 'classificar', codigo: ' J-1', classe: 'OBRA', itemId: null, descricao: null } })
        expect(validarSaidaNoEstoque({ acao: 'classificar', codigo: 'M', classe: 'ESTOQUE', itemId: null })).toEqual({ ok: false, erro: 'Escolha o item do estoque que esta mercadoria baixa.' })
        expect(validarSaidaNoEstoque({ acao: 'classificar', codigo: 'M', classe: 'OBRA', itemId: '0b0b0b0b-0000-4000-8000-000000000009' })).toEqual({ ok: false, erro: 'Só a mercadoria do estoque recebe item.' })
        expect(validarSaidaNoEstoque({ acao: 'classificar', codigo: 'M', classe: 'VENDA', itemId: null })).toEqual({ ok: false, erro: 'A classe é ESTOQUE, OBRA ou SEM_ESTOQUE.' })
        expect(validarSaidaNoEstoque({ acao: 'classificar', codigo: 'M', classe: 'OBRA', tenant_id: 'x' })).toEqual({ ok: false, erro: 'campo não aceito: tenant_id.' })
        expect(validarSaidaNoEstoque({ acao: 'classificar', codigo: '', classe: 'OBRA' })).toMatchObject({ ok: false })
    })
    it('aplicar: só a competência', () => {
        expect(validarSaidaNoEstoque({ acao: 'aplicar', competencia: '2026-11' })).toEqual({ ok: true, valor: { acao: 'aplicar', competencia: '2026-11' } })
        expect(validarSaidaNoEstoque({ acao: 'aplicar', competencia: '2026-13' })).toMatchObject({ ok: false })
        expect(validarSaidaNoEstoque({ acao: 'apagar' })).toMatchObject({ ok: false })
    })
})
