/**
 * O parcelamento do orçamento (dono do produto, 24/12/2026): "com entrada, então é 1 mais 2; sem entrada seria 3 corridos, e aí ele já considera
 * ali os dias, que podem ser alterados também manualmente." Ver `src/utils/parcelamento-do-orcamento.ts`.
 */
import {
    QUANTIDADES, conferirParcelas, efetivacaoDasParcelas, formatoExigeParcelas, gerarParcelas, gravaAsParcelas, modoDoFormato, parcelamentoParaGravar,
} from '../parcelamento-do-orcamento'

describe('gerarParcelas', () => {
    it('com entrada, 3 vezes de R$ 3.000: 1.000 hoje + 1.000 em 30 + 1.000 em 60', () => {
        expect(gerarParcelas({ total: 3000, quantidade: 3, comEntrada: true, dataBase: '2026-12-24' })).toEqual([
            { data: '2026-12-24', valor: 1000 },
            { data: '2027-01-23', valor: 1000 },
            { data: '2027-02-22', valor: 1000 },
        ])
    })

    it('sem entrada, 3 vezes: 30/60/90 dias da data base', () => {
        expect(gerarParcelas({ total: 3000, quantidade: 3, comEntrada: false, dataBase: '2026-12-24' })).toEqual([
            { data: '2027-01-23', valor: 1000 },
            { data: '2027-02-22', valor: 1000 },
            { data: '2027-03-24', valor: 1000 },
        ])
    })

    it('o arredondamento de centavos fecha na ÚLTIMA parcela: R$ 100 em 3 = 33,33 + 33,33 + 33,34', () => {
        const p = gerarParcelas({ total: 100, quantidade: 3, comEntrada: false, dataBase: '2026-01-01' })
        expect(p.map((x) => x.valor)).toEqual([33.33, 33.33, 33.34])
        expect(conferirParcelas(p, 100)).toEqual({ ok: true })
    })

    it('R$ 1.000,01 em 2 com entrada: 500,00 no ato + 500,01; uma vez só é o total inteiro', () => {
        expect(gerarParcelas({ total: 1000.01, quantidade: 2, comEntrada: true, dataBase: '2026-02-01' })).toEqual([
            { data: '2026-02-01', valor: 500 },
            { data: '2026-03-03', valor: 500.01 },
        ])
        expect(gerarParcelas({ total: 750.5, quantidade: 1, comEntrada: false, dataBase: '2026-02-01' })).toEqual([{ data: '2026-03-03', valor: 750.5 }])
    })

    it('quantidade fora de 1..12 e total negativo são erro de quem chama; a tela oferece 1..12', () => {
        expect(QUANTIDADES).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
        expect(() => gerarParcelas({ total: 10, quantidade: 0, comEntrada: false, dataBase: '2026-01-01' })).toThrow('fora de 1 a 12')
        expect(() => gerarParcelas({ total: 10, quantidade: 13, comEntrada: false, dataBase: '2026-01-01' })).toThrow('fora de 1 a 12')
        expect(() => gerarParcelas({ total: 10, quantidade: 1.5, comEntrada: false, dataBase: '2026-01-01' })).toThrow('fora de 1 a 12')
        expect(() => gerarParcelas({ total: -1, quantidade: 2, comEntrada: false, dataBase: '2026-01-01' })).toThrow('total inválido')
        expect(() => gerarParcelas({ total: 10, quantidade: 2, comEntrada: false, dataBase: '24/12/2026' })).toThrow('AAAA-MM-DD')
        expect(gerarParcelas({ total: 12, quantidade: 12, comEntrada: false, dataBase: '2026-01-01' })).toHaveLength(12)
    })
})

describe('conferirParcelas — a edição manual', () => {
    const geradas = () => gerarParcelas({ total: 3000, quantidade: 3, comEntrada: true, dataBase: '2026-12-24' })

    it('a data e o valor editados que ainda fecham o total são aceitos', () => {
        const p = geradas()
        p[1] = { data: '2027-01-10', valor: 1500 }
        p[2] = { data: '2027-02-10', valor: 500 }
        expect(conferirParcelas(p, 3000)).toEqual({ ok: true })
    })

    it('a edição que não fecha é recusada com os dois números e a diferença', () => {
        const p = geradas()
        p[2] = { ...p[2], valor: 900 }
        expect(conferirParcelas(p, 3000)).toEqual({
            ok: false,
            erro: 'A soma das parcelas (R$ 2.900,00) não fecha o total do orçamento (R$ 3.000,00): diferença de R$ 100,00.',
        })
        p[2] = { ...p[2], valor: 1000.01 }
        expect(conferirParcelas(p, 3000)).toEqual({
            ok: false,
            erro: 'A soma das parcelas (R$ 3.000,01) não fecha o total do orçamento (R$ 3.000,00): diferença de R$ 0,01.',
        })
    })

    it('parcela sem data, sem valor ou com valor negativo é recusa nomeada pelo número da parcela; lista vazia também', () => {
        const p = geradas()
        expect(conferirParcelas([p[0], { data: null, valor: 1000 }, p[2]], 3000)).toEqual({ ok: false, erro: 'A parcela 2 está sem data.' })
        expect(conferirParcelas([p[0], p[1], { data: '2027-02-22', valor: 0 }], 3000)).toEqual({ ok: false, erro: 'A parcela 3 está sem valor (tem de ser maior que zero).' })
        expect(conferirParcelas([{ data: '2026-12-24', valor: -5 }], -5)).toEqual({ ok: false, erro: 'A parcela 1 está sem valor (tem de ser maior que zero).' })
        expect(conferirParcelas([], 0)).toEqual({ ok: false, erro: 'Informe ao menos uma parcela (data e valor).' })
    })
})

describe('o formato decide o parcelamento e a efetivação', () => {
    it('os modos dos formatos que o sistema já tinha', () => {
        for (const f of ['PIX', 'DINHEIRO', 'TRANSFERENCIA', 'CHEQUE', 'BOLETO', 'CHEQUE_PRE_DATADO']) expect(modoDoFormato(f)).toBe('PARCELAS')
        expect(modoDoFormato('CARTAO_CREDITO')).toBe('SO_QUANTIDADE')
        expect(modoDoFormato('CARTAO_DEBITO')).toBe('A_VISTA')
        expect(modoDoFormato('LANCAMENTOS_A_RECEBER')).toBe('A_RECEBER')
        expect(modoDoFormato(undefined)).toBe('A_VISTA')
        expect(modoDoFormato('OUTRO')).toBe('A_VISTA')
        expect(formatoExigeParcelas('BOLETO')).toBe(true)
        expect(formatoExigeParcelas('CHEQUE_PRE_DATADO')).toBe(true)
        expect(formatoExigeParcelas('PIX')).toBe(false)
    })

    it('grava a tabela: boleto/cheque pré-datado sempre; Pix e afins só com 2+ vezes; cartão e débito nunca', () => {
        expect(gravaAsParcelas('BOLETO', 1)).toBe(true)
        expect(gravaAsParcelas('CHEQUE_PRE_DATADO', 1)).toBe(true)
        expect(gravaAsParcelas('PIX', 1)).toBe(false)
        expect(gravaAsParcelas('PIX', 2)).toBe(true)
        expect(gravaAsParcelas('CARTAO_CREDITO', 5)).toBe(false)
        expect(gravaAsParcelas('CARTAO_DEBITO', 3)).toBe(false)
        expect(gravaAsParcelas('LANCAMENTOS_A_RECEBER', 3)).toBe(false)
    })

    it('a efetivação: com parcelas lança as parcelas; boleto sem parcela recusa; à vista e cartão seguem o caminho de antes', () => {
        expect(efetivacaoDasParcelas('PIX', 3)).toBe('PARCELAS')
        expect(efetivacaoDasParcelas('BOLETO', 2)).toBe('PARCELAS')
        expect(efetivacaoDasParcelas('BOLETO', 0)).toBe('EXIGE_PARCELAS')
        expect(efetivacaoDasParcelas('CHEQUE_PRE_DATADO', 0)).toBe('EXIGE_PARCELAS')
        expect(efetivacaoDasParcelas('PIX', 0)).toBe('NAO')
        expect(efetivacaoDasParcelas('CARTAO_CREDITO', 3)).toBe('NAO')
        expect(efetivacaoDasParcelas('LANCAMENTOS_A_RECEBER', 3)).toBe('NAO')
    })
})

describe('parcelamentoParaGravar — o que o orçamento grava', () => {
    const geradas = gerarParcelas({ total: 3000, quantidade: 3, comEntrada: true, dataBase: '2026-12-24' })

    it('Pix com entrada em 3: as três linhas, a quantidade, o preset customizado e a entrada', () => {
        expect(parcelamentoParaGravar({ formato: 'PIX', comEntrada: true, quantidade: 3, parcelas: geradas, total: 3000 })).toEqual({
            ok: true,
            colunas: { installment_preset: 'customizado', installments: 3, parcelamento_com_entrada: true },
            linhas: [{ data: '2026-12-24', valor: 1000 }, { data: '2027-01-23', valor: 1000 }, { data: '2027-02-22', valor: 1000 }],
        })
    })

    it('a tabela que não fecha o total recusa o salvar, com a frase da conferência', () => {
        const editada = geradas.map((x, i) => (i === 2 ? { ...x, valor: 999 } : x))
        expect(parcelamentoParaGravar({ formato: 'BOLETO', comEntrada: false, quantidade: 3, parcelas: editada, total: 3000 })).toEqual({
            ok: false,
            erro: 'Parcelamento: A soma das parcelas (R$ 2.999,00) não fecha o total do orçamento (R$ 3.000,00): diferença de R$ 1,00.',
        })
    })

    it('cartão de crédito grava só a quantidade; débito e a receber, 1 e nada mais; Pix uma vez é à vista, sem linha', () => {
        expect(parcelamentoParaGravar({ formato: 'CARTAO_CREDITO', comEntrada: true, quantidade: 5, parcelas: geradas, total: 3000 })).toEqual({
            ok: true, colunas: { installment_preset: null, installments: 5, parcelamento_com_entrada: null }, linhas: [],
        })
        expect(parcelamentoParaGravar({ formato: 'CARTAO_DEBITO', comEntrada: true, quantidade: 5, parcelas: geradas, total: 3000 })).toEqual({
            ok: true, colunas: { installment_preset: null, installments: 1, parcelamento_com_entrada: null }, linhas: [],
        })
        expect(parcelamentoParaGravar({ formato: 'LANCAMENTOS_A_RECEBER', comEntrada: false, quantidade: 4, parcelas: [], total: 3000 })).toEqual({
            ok: true, colunas: { installment_preset: null, installments: 1, parcelamento_com_entrada: null }, linhas: [],
        })
        expect(parcelamentoParaGravar({ formato: 'PIX', comEntrada: true, quantidade: 1, parcelas: [], total: 3000 })).toEqual({
            ok: true, colunas: { installment_preset: null, installments: 1, parcelamento_com_entrada: null }, linhas: [],
        })
        expect(parcelamentoParaGravar({ formato: undefined, comEntrada: false, quantidade: 3, parcelas: [], total: 10 })).toEqual({
            ok: true, colunas: { installment_preset: null, installments: 1, parcelamento_com_entrada: null }, linhas: [],
        })
    })

    it('boleto uma vez também grava a linha (a efetivação exige data), e sem linha recusa', () => {
        const uma = gerarParcelas({ total: 500, quantidade: 1, comEntrada: false, dataBase: '2026-12-24' })
        expect(parcelamentoParaGravar({ formato: 'BOLETO', comEntrada: false, quantidade: 1, parcelas: uma, total: 500 })).toEqual({
            ok: true, colunas: { installment_preset: 'customizado', installments: 1, parcelamento_com_entrada: false }, linhas: [{ data: '2027-01-23', valor: 500 }],
        })
        expect(parcelamentoParaGravar({ formato: 'BOLETO', comEntrada: false, quantidade: 1, parcelas: [], total: 500 })).toEqual({
            ok: false, erro: 'Parcelamento: Informe ao menos uma parcela (data e valor).',
        })
    })
})

describe('a fiação: as duas telas que efetivam leem a MESMA decisão (copia-divergente.md)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs')
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path')
    const ler = (p: string) => fs.readFileSync(path.resolve(__dirname, '../../pages', p), 'utf8')

    it('vendas: as parcelas do orçamento viram entradas de caixa quando efetivacaoDasParcelas diz, e o editor aparece pela mesma regra', () => {
        const v = ler('vendas/index.tsx')
        expect(v).toContain("const usaAsParcelas = efetivacaoDasParcelas(values.payment_method, registerCustomInstallments.filter(r => r.date && r.amount > 0).length) !== 'NAO'")
        expect(v).toContain("if (efetivacaoDasParcelas(pm, registerCustomInstallments.filter(r => r.date && r.amount > 0).length) === 'NAO') return null")
        expect(v).not.toContain('isBoletoOrCheque')
    })
    it('orçamentos (Finalizar): idem', () => {
        const o = ler('orcamentos/index.tsx')
        expect(o).toContain("} else if (efetivacaoDasParcelas(values.payment_method, customInstallments.filter(r => r.date && r.amount > 0).length) !== 'NAO') {")
        expect(o).toContain("if (efetivacaoDasParcelas(pm, customInstallments.filter(r => r.date && r.amount > 0).length) === 'NAO') return null")
        expect(o).not.toContain("} else if (values.payment_method === 'CHEQUE_PRE_DATADO' || values.payment_method === 'BOLETO') {")
    })
})
