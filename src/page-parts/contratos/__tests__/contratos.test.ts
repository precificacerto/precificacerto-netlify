import {
    clausulaDePagamento, dataPorExtenso, gerarContrato, inteiroPorExtenso, lerModelo, preencherModelo, reaisPorExtenso,
    type DadosDoContrato,
} from '../contratos'
import { modeloDeReferencia } from '../modelos-de-referencia'
import { naturezaPadrao, statusAoGerar, statusAposAssinatura } from '../estado-contratos'

describe('por extenso', () => {
    it.each([
        [1, 'um'], [17, 'dezessete'], [9, 'nove'], [100, 'cem'], [101, 'cento e um'], [1500, 'mil e quinhentos'],
        [1234, 'mil duzentos e trinta e quatro'], [60000, 'sessenta mil'], [1200000, 'um milhão e duzentos mil'],
        [2000500, 'dois milhões e quinhentos'],
    ])('%d → %s', (n, t) => expect(inteiroPorExtenso(n)).toBe(t))

    it.each([
        [60000, 'sessenta mil reais'], [20000, 'vinte mil reais'], [1, 'um real'], [0.5, 'cinquenta centavos'],
        [1234.56, 'mil duzentos e trinta e quatro reais e cinquenta e seis centavos'], [1000000, 'um milhão de reais'],
    ])('R$ %d → %s', (v, t) => expect(reaisPorExtenso(v)).toBe(t))

    it('data', () => expect(dataPorExtenso('2026-12-01')).toBe('01 de dezembro de 2026'))
})

describe('modelo', () => {
    it('lê variáveis, condições e acusa o que falta e o que o sistema não conhece', () => {
        const l = lerModelo('Comprador {{COMPRADORES}} paga {{VALOR_TOTAL}} {{#SINAL}}sinal{{/SINAL}} {{CAMPO_ESTRANHO}}')
        expect(l.condicoes).toEqual(['SINAL'])
        expect(l.desconhecidas).toEqual(['CAMPO_ESTRANHO'])
        expect(l.faltamNoModelo).toEqual(['LISTA_DE_PRODUTOS', 'CLAUSULA_PAGAMENTO'])
    })

    it('campo vazio não vira texto: fica o marcador e entra na recusa', () => {
        const r = preencherModelo('A {{OBRA_ENDERECO}} B {{CIDADE}}', { OBRA_ENDERECO: '  ', CIDADE: 'Caí' }, {})
        expect(r.texto).toBe('A {{OBRA_ENDERECO}} B Caí')
        expect(r.faltando).toEqual(['endereço da obra'])
    })

    it('bloco condicional entra só com a condição', () => {
        expect(preencherModelo('x{{#SINAL}} com sinal{{/SINAL}}.', {}, { SINAL: true }).texto).toBe('x com sinal.')
        expect(preencherModelo('x{{#SINAL}} com sinal{{/SINAL}}.', {}, { SINAL: false }).texto).toBe('x.')
    })

    it('os dois modelos de referência têm os campos obrigatórios e nenhum campo desconhecido', () => {
        for (const n of ['industria', 'revenda'] as const) {
            const l = lerModelo(modeloDeReferencia(n))
            expect(l.faltamNoModelo).toEqual([])
            expect(l.desconhecidas).toEqual([])
        }
    })

    it('revenda não fala em fabricação das esquadrias; indústria fala', () => {
        expect(modeloDeReferencia('revenda')).not.toMatch(/fabricação das esquadrias/)
        expect(modeloDeReferencia('revenda')).toMatch(/confirmação do pedido junto ao fornecedor/)
        expect(modeloDeReferencia('industria')).toMatch(/início da fabricação das esquadrias/)
    })
})

describe('cláusula de pagamento', () => {
    it('pagamento único na instalação', () => {
        const c = clausulaDePagamento([{ valor: 20000, evento: 'na data da instalação dos produtos' }], 20000)
        expect(c.faltando).toEqual([])
        expect(c.texto).toBe('que será pago na data da instalação dos produtos.')
        expect(c.pagamentoNaEntrega).toBe(true)
        expect(c.temSinal).toBe(false)
    })

    it('sinal + saldo (gabarito da proposta 1225)', () => {
        const c = clausulaDePagamento([
            { valor: 20000, evento: 'na data da medição final das esquadrias, prevista para o mês de junho de 2027' },
            { valor: 40000, vencimento: '2026-12-01', forma: 'espécie e cheque', sinal: true },
        ], 60000)
        expect(c.temSinal).toBe(true)
        expect(c.texto).toContain('2.1.1. O valor de R$ 40.000,00 (quarenta mil reais), a título de sinal e princípio de pagamento, será pago em 01/12/2026, em moeda corrente nacional, mediante espécie e cheque.')
        expect(c.texto).toContain('2.1.2. O saldo restante no valor de R$ 20.000,00 (vinte mil reais) será pago na data da medição final')
    })

    it('três parcelas numeradas', () => {
        const c = clausulaDePagamento([{ valor: 100, vencimento: '2027-01-10' }, { valor: 100, vencimento: '2027-02-10' }, { valor: 100, vencimento: '2027-03-10' }], 300)
        expect(c.texto).toContain('2.1.3. A 3ª parcela, no valor de R$ 100,00 (cem reais), será paga em 10/03/2027.')
    })

    it('soma diferente do total é recusa com os dois números', () => {
        expect(clausulaDePagamento([{ valor: 100, vencimento: '2027-01-10' }], 100.01).faltando)
            .toEqual(['soma das parcelas (R$ 100,00) igual ao valor total (R$ 100,01)'])
    })

    it('parcela sem data e sem evento, e dois sinais, são recusas', () => {
        const f = clausulaDePagamento([{ valor: 50, sinal: true, vencimento: '2027-01-01' }, { valor: 50, sinal: true }], 100).faltando
        expect(f).toContain('data ou evento da parcela 2')
        expect(f).toContain('um único sinal (há mais de uma parcela marcada como sinal)')
    })
})

const BASE: DadosDoContrato = {
    empresa: { razaoSocial: 'ESQUADRIAS DE PAULA LTDA', cnpj: '94.328.960/0001-29', endereco: 'ESTRADA DA BARRA, 290', email: 'contato@exemplo.com', cidade: 'SAO SEBASTIAO DO CAI/RS' },
    titulares: [{ nome: 'Maria Exemplo', documento: '123.456.789-09', email: 'maria@exemplo.com' }],
    obraEndereco: 'Rua A, 1',
    proposta: '39-PVC',
    propostaDataEnvio: '2026-11-30',
    vendedor: 'Vendedor Exemplo',
    itens: [{ quantidade: 17, descricao: 'esquadrias em PVC Branco' }],
    valorTotal: 60000,
    parcelas: [{ valor: 40000, vencimento: '2026-12-01', forma: 'PIX', sinal: true }, { valor: 20000, evento: 'na data da medição final' }],
    data: '2026-12-04',
}

describe('contrato inteiro', () => {
    it('completo: sem falta e sem marcador sobrando; entra a 4.1.1 (sinal) e não a 4.3.1', () => {
        const g = gerarContrato(modeloDeReferencia('industria'), BASE)
        expect(g.faltando).toEqual([])
        expect(g.texto).not.toMatch(/\{\{/)
        expect(g.texto).toContain('17 (dezessete) esquadrias em PVC Branco, conforme proposta nº 39-PVC.')
        expect(g.texto).toContain('MARIA EXEMPLO, inscrito(a) no CPF sob nº 123.456.789-09')
        expect(g.texto).toContain('4.1.1.')
        expect(g.texto).not.toContain('4.3.1.')
        expect(g.texto).toContain('SAO SEBASTIAO DO CAI/RS, 04 de dezembro de 2026.')
    })

    it('faltou CPF: recusa nomeada pelo titular, sem a recusa genérica da variável', () => {
        const g = gerarContrato(modeloDeReferencia('revenda'), { ...BASE, titulares: [{ nome: 'Maria Exemplo', documento: '', email: 'maria@exemplo.com' }] })
        expect(g.faltando).toEqual(['CPF/CNPJ do titular Maria Exemplo'])
    })

    it('dois titulares assinam juntos', () => {
        const g = gerarContrato(modeloDeReferencia('industria'), { ...BASE, titulares: [...BASE.titulares, { nome: 'José Exemplo', documento: '987.654.321-00', email: 'jose@exemplo.com' }] })
        expect(g.texto).toContain('MARIA EXEMPLO e JOSÉ EXEMPLO')
    })
})

describe('estado', () => {
    it('natureza pela família que a empresa vende', () => {
        expect(naturezaPadrao('PORTA (revenda das portas de giro, CFOP 5102)')).toBe('revenda')
        expect(naturezaPadrao('PVC, ALUMINIO (produção própria, CFOP 5101)')).toBe('industria')
    })
    it('status ao gerar e depois das assinaturas', () => {
        expect(statusAoGerar(['x'], 'automatico')).toBe('falta_dado')
        expect(statusAoGerar([], 'automatico')).toBe('enviado')
        expect(statusAoGerar([], 'manual')).toBe('pronto')
        expect(statusAposAssinatura([{ nome: 'a', papel: 'empresa', link: '', assinadoEm: 'x' }, { nome: 'b', papel: 'titular', link: '' }])).toBe('assinado_parcial')
        expect(statusAposAssinatura([{ nome: 'a', papel: 'empresa', link: '', assinadoEm: 'x' }])).toBe('assinado')
    })
})
