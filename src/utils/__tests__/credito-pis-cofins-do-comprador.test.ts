/**
 * O CRÉDITO DE PIS E DE COFINS DO COMPRADOR (dono do produto, 30/12/2026: "O livro dos créditos das compras do PIS e COFINS deve existir da mesma
 * forma que o ICMS. Ele gera um crédito por dentro. Lembrando que o cálculo de identificação do PIS e COFINS é diferente do ICMS.").
 *
 * Até 30/12/2026 o livro copiava o vPIS/vCOFINS que o FORNECEDOR destacou (o débito dele). Cada asserção abaixo foi escrita para falhar com
 * aquela regra: a base do comprador (valor − ICMS destacado, sem o IPI) dá outro número que o destaque, a compra do Simples (destaque zero)
 * credita, e a energia elétrica credita sem o usuário digitar. Os contrastes (o Presumido, o Simples, o monofásico) estão marcados como tais.
 * Fontes: Lei 10.637/2002 e Lei 10.833/2003, art. 2º e art. 3º (§1º, §2º III pela Lei 14.592/2023); IN RFB 2.121/2022 arts. 160, 169, 171 e 173;
 * STJ, Tema 1.373 (IPI fora da base); ADI RFB 15/2007 (fornecedor do Simples). Dados fictícios.
 */
import { custoDaEntrada } from '@/utils/estoque/custo-da-entrada'
import { lerNfe, type NotaFiscalLida } from '@/utils/estoque/nfe'
import { aliquotasDoCreditoPisCofins, basePisCofinsDaAquisicao, creditoPisCofinsDoComprador } from '@/utils/creditos/credito-pis-cofins'
import { creditoPisCofinsDaDespesa, aquisicaoDoDocumentoManual } from '@/utils/creditos/credito-da-despesa'
import { validarCreditos } from '@/utils/creditos/validacao-dos-creditos'
import { creditosDeDespesaDoLivro, type CreditoDoLivroNaDre } from '@/utils/creditos/creditos-do-livro-na-dre'
import { montarSecaoDeCreditosSobreDespesas, LINHAS_DA_SECAO } from '@/utils/creditos/creditos-sobre-despesas'
import { baseDoTributo } from '@/utils/custo-liquido-do-item'
import { nfeFicticia } from './fixtures/nfe-ficticia'

const lida = (xml: string): NotaFiscalLida => {
    const l = lerNfe(xml)
    if ('motivo' in l) throw new Error(l.motivo)
    return l.nota
}
const INDUSTRIA_LR = { regime: 'LUCRO_REAL', segmento: 'INDUSTRIALIZACAO' }
const REVENDA_LR = { regime: 'LUCRO_REAL', segmento: 'REVENDA' }

/** A compra do comando: R$ 1.000 de mercadoria, ICMS 180, IPI 50; o fornecedor do Lucro Real destacou PIS 16,50 e COFINS 76,00 (sobre 1.000). */
const COMPRA_LR = lida(nfeFicticia({ itens: [{ codigo: 'P', quantidade: 1, valorProduto: 1000, icms: { cst: '00', valor: 180 }, ipi: { cst: '00', valor: 50 },
    pis: { cst: '01', valor: 16.5 }, cofins: { cst: '01', valor: 76 } }] })).itens[0]

describe('a compra de R$ 1.000 com ICMS 180 e IPI 50, de fornecedor do Lucro Real', () => {
    it('>>> IPI RECUPERÁVEL (indústria): o crédito é do comprador sobre 1.000 − 180 = 820 → PIS 13,53 · COFINS 62,32, e NÃO o destacado 16,50/76,00 <<<', () => {
        const c = custoDaEntrada(COMPRA_LR, INDUSTRIA_LR)
        if ('recusa' in c) throw new Error(c.recusa)
        expect(c.creditos).toEqual({ icms: 180, pis: 13.53, cofins: 62.32, ipi: 50 })
        expect(c.cstEntrada).toEqual({ pis: '50', cofins: '50' })
    })

    it('>>> IPI NÃO RECUPERÁVEL (revenda): o IPI fica no custo e FORA da base do PIS/COFINS (IN 2.121 art. 171; STJ Tema 1.373) — o mesmo 13,53/62,32 <<<', () => {
        const c = custoDaEntrada(COMPRA_LR, REVENDA_LR)
        if ('recusa' in c) throw new Error(c.recusa)
        expect(c.creditos).toEqual({ icms: 180, pis: 13.53, cofins: 62.32, ipi: 0 })
        // o líquido: 1.050 − 180 − 13,53 − 62,32
        expect(c.valorLiquido).toBe(794.15)
    })

    it('frete e seguro pagos na aquisição entram na base; o desconto sai (IN 2.121 art. 173 §2º)', () => {
        expect(basePisCofinsDaAquisicao({ valorDaMercadoria: 1000, desconto: 10, frete: 30, seguro: 5, outras: 0, icmsDestacado: 180 })).toBe(845)
    })
})

describe('a compra de fornecedor do SIMPLES (o XML traz PIS/COFINS zerado, CST 49 ou 99)', () => {
    it('>>> o crédito EXISTE: (1.000 − 0) × 1,65% = 16,50 e × 7,6% = 76,00 — a regra antiga dava zero (copiava o destacado) <<<', () => {
        for (const cst of ['49', '99']) {
            const sn = lida(nfeFicticia({ itens: [{ codigo: 'S', quantidade: 1, valorProduto: 1000, icms: { csosn: '102' }, pis: { cst }, cofins: { cst } }] })).itens[0]
            const c = custoDaEntrada(sn, INDUSTRIA_LR)
            if ('recusa' in c) throw new Error(c.recusa)
            expect([cst, c.creditos.pis, c.creditos.cofins]).toEqual([cst, 16.5, 76])
        }
    })
})

describe('quem não credita — os contrastes', () => {
    it('a empresa no LUCRO PRESUMIDO (cumulativo): sem crédito de PIS/COFINS, e sem CST de entrada de crédito', () => {
        const c = custoDaEntrada(COMPRA_LR, { regime: 'LUCRO_PRESUMIDO', segmento: 'INDUSTRIALIZACAO' })
        if ('recusa' in c) throw new Error(c.recusa)
        expect([c.creditos.pis, c.creditos.cofins]).toEqual([0, 0])
        expect(c.cstEntrada).toEqual({ pis: null, cofins: null })
    })

    it('o produto MONOFÁSICO (CST 04 do fornecedor): sem crédito, com o CST de entrada 73 e o motivo', () => {
        const mono = lida(nfeFicticia({ itens: [{ codigo: 'M', quantidade: 1, valorProduto: 100, icms: { cst: '00', valor: 18 }, pis: { cst: '04' }, cofins: { cst: '04' } }] })).itens[0]
        const c = custoDaEntrada(mono, REVENDA_LR)
        if ('recusa' in c) throw new Error(c.recusa)
        expect([c.creditos.pis, c.creditos.cofins]).toEqual([0, 0])
        expect(c.cstEntrada).toEqual({ pis: '73', cofins: '73' })
        expect(c.semCredito.pis).toBe('CST 04 do fornecedor — operação monofásica, revenda a alíquota zero: a aquisição não dá crédito de PIS/COFINS')
    })
})

describe('sem alíquota, recusa nomeada (nunca 9,25% presumido)', () => {
    it('a alíquota do crédito vem do regime: 1,65% e 7,6% no Lucro Real; nenhuma nos outros', () => {
        expect(aliquotasDoCreditoPisCofins('LUCRO_REAL')).toEqual({ pis: 1.65, cofins: 7.6 })
        expect(aliquotasDoCreditoPisCofins('LUCRO_PRESUMIDO')).toEqual({ pis: null, cofins: null })
    })

    it('>>> a matriz deixa creditar e o regime não tem alíquota declarada: RECUSA com o nome do regime e do tributo <<<', () => {
        const r = creditoPisCofinsDoComprador({ credita: true, motivoDaMatriz: null, regime: 'LUCRO_PRESUMIDO', base: 820, cstPis: '01', cstCofins: '01', onde: 'item 1' })
        expect(r).toEqual({ ok: false, recusa: 'item 1: o regime LUCRO_PRESUMIDO credita PIS, mas não tem a alíquota do crédito de PIS declarada: o crédito não se calcula' })
        const s = creditoPisCofinsDoComprador({ credita: true, motivoDaMatriz: null, regime: 'LUCRO_REAL', base: 820, cstPis: '01', cstCofins: '01', onde: 'item 1' }, { pis: 1.65, cofins: null })
        expect(s).toEqual({ ok: false, recusa: 'item 1: o regime LUCRO_REAL credita COFINS, mas não tem a alíquota do crédito de COFINS declarada: o crédito não se calcula' })
    })
})

describe('a seção Créditos das despesas: a MESMA função', () => {
    it('>>> a conta de ENERGIA (NF3e, uso e consumo) no Lucro Real credita PIS/COFINS (art. 3º III): (530 − ICMS 30) → 8,25 + 38,00 <<<', () => {
        const a = aquisicaoDoDocumentoManual(530, 30)
        if ('falta' in a) throw new Error(a.falta)
        expect(creditoPisCofinsDaDespesa({ ...REVENDA_LR, destinacao: 'USO_CONSUMO', tipo: 'NF3E', aquisicoes: [a] })).toEqual({ ok: true, pis: 8.25, cofins: 38, base: 500, motivo: null })
        // contraste: a conta de ÁGUA (fatura) de uso e consumo não credita; a energia no Presumido também não
        expect(creditoPisCofinsDaDespesa({ ...REVENDA_LR, destinacao: 'USO_CONSUMO', tipo: 'FATURA', aquisicoes: [a] })).toMatchObject({ ok: true, pis: 0, cofins: 0 })
        expect(creditoPisCofinsDaDespesa({ regime: 'LUCRO_PRESUMIDO', segmento: 'REVENDA', destinacao: 'USO_CONSUMO', tipo: 'NF3E', aquisicoes: [a] })).toMatchObject({ ok: true, pis: 0, cofins: 0 })
    })

    it('>>> o crédito de PIS/COFINS digitado é recusado: o valor que alguém digitaria é o destacado do fornecedor <<<', () => {
        expect(validarCreditos({ PIS: 2.97 })).toEqual({ ok: false, erro: expect.stringMatching(/^O crédito de PIS e de COFINS não é digitado/) })
        expect(validarCreditos({ COFINS: 1 })).toEqual({ ok: false, erro: expect.stringMatching(/^O crédito de PIS e de COFINS não é digitado/) })
    })

    it('sem o ICMS destacado ou sem o total, a base não existe: o que falta é nomeado', () => {
        expect(aquisicaoDoDocumentoManual(530, null)).toEqual({ falta: 'Informe o ICMS destacado no documento (zero, se não houver): ele sai da base do crédito de PIS e de COFINS.' })
        expect(aquisicaoDoDocumentoManual(null, 0)).toEqual({ falta: 'Informe o total do documento: o crédito de PIS e de COFINS é calculado sobre ele.' })
    })
})

describe('a DRE e o Hub: o PIS/COFINS do livro entra no grupo "por dentro", uma vez', () => {
    it('>>> a conta de energia: ICMS 30 + PIS 8,25 + COFINS 38,00 → por dentro 76,25, total 76,25 (nada em dobro, nada por fora) <<<', () => {
        const a = aquisicaoDoDocumentoManual(530, 30)
        if ('falta' in a) throw new Error(a.falta)
        const pc = creditoPisCofinsDaDespesa({ ...REVENDA_LR, destinacao: 'USO_CONSUMO', tipo: 'NF3E', aquisicoes: [a] })
        if ('recusa' in pc) throw new Error(pc.recusa)
        const conta = { grupo: 'DESPESA_FIXA', ativa: true, tributosAntigos: {}, categoria: 'Energia elétrica', descricao: 'Luz' }
        const livro: CreditoDoLivroNaDre[] = [
            { tributo: 'ICMS', valor: 30, status: 'APROPRIADO', competencia: '2027-01-06', anoTeste: false, conta },
            { tributo: 'PIS', valor: pc.pis, status: 'APROPRIADO', competencia: '2027-01-06', anoTeste: false, conta },
            { tributo: 'COFINS', valor: pc.cofins, status: 'APROPRIADO', competencia: '2027-01-06', anoTeste: false, conta },
        ]
        const secao = montarSecaoDeCreditosSobreDespesas(creditosDeDespesaDoLivro(livro), 'LUCRO_REAL', (m) => m)
        const linha = (k: string) => secao.linhasPorMes['2027-01'].find((l) => l.key === k)?.valor ?? null
        expect(linha(LINHAS_DA_SECAO.total.key)).toBe(76.25)
        expect(linha(LINHAS_DA_SECAO.porDentro.key)).toBe(76.25)
        expect(linha(LINHAS_DA_SECAO.porFora.key)).toBeNull()
    })
})

describe('copia-divergente: o cadastro do item usa a MESMA base', () => {
    it('baseDoTributo(PIS_COFINS) = valor − ICMS destacado, pela função do livro (o IPI fora)', () => {
        expect(baseDoTributo({ base: 1000, icmsPct: 18, ipiPct: 5 }, 'PIS_COFINS')).toBe(basePisCofinsDaAquisicao({ valorDaMercadoria: 1000, desconto: null, frete: null, seguro: null, outras: null, icmsDestacado: 180 }))
        expect(baseDoTributo({ base: 1000, icmsPct: 18, ipiPct: 5 }, 'PIS_COFINS')).toBe(820)
    })
})
