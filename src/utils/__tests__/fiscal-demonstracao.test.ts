/**
 * Fiscal (demonstração, 03/12/2026): as regras puras que a tela usa de verdade — a leitura do XML da NF-e, o CFOP de entrada pelo destino,
 * o crédito em cascata (ICMS, depois PIS/COFINS; ST sem crédito) e a linha da nota de saída (a tipologia é o produto fiscal).
 */
import { cfopDeEntrada, creditoDoItem, descricaoDaLinha, lerXmlDaNfe, ncmDaFamilia } from '@/page-parts/fiscal/demonstracao-fiscal.component'

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe43261212345678000199550010000431771234567890" versao="4.00">
<ide><natOp>VENDA DE MERCADORIA</natOp><serie>1</serie><nNF>43177</nNF><dhEmi>2026-11-28T10:00:00-03:00</dhEmi></ide>
<emit><CNPJ>12345678000199</CNPJ><xNome>METAFIX LTDA</xNome><enderEmit><UF>RS</UF></enderEmit></emit>
<dest><CNPJ>94328960000129</CNPJ><xNome>ESQUADRIAS DE PAULA</xNome></dest>
<det nItem="1"><prod><cProd>17725</cProd><xProd>CREMONA DE CORRER E25 2140MM</xProd><NCM>83024100</NCM><CFOP>5102</CFOP><uCom>UN</uCom><qCom>2.0000</qCom><vUnCom>100.00</vUnCom><vProd>200.00</vProd></prod>
<imposto><ICMS><ICMS00><pICMS>12.00</pICMS><vICMS>24.00</vICMS></ICMS00></ICMS><IPI><IPITrib><vIPI>10.00</vIPI></IPITrib></IPI></imposto></det>
<det nItem="2"><prod><cProd>BRA-705</cProd><xProd>BRACO</xProd><NCM>83024900</NCM><CFOP>5403</CFOP><uCom>PR</uCom><qCom>1</qCom><vUnCom>35.90</vUnCom><vProd>35.90</vProd><vFrete>1.00</vFrete></prod>
<imposto><ICMS><ICMS10><vICMS>4.31</vICMS><vICMSST>3.50</vICMSST></ICMS10></ICMS></imposto></det>
<total><ICMSTot><vProd>235.90</vProd><vST>3.50</vST><vNF>250.40</vNF></ICMSTot></total>
<cobr><dup><nDup>001</nDup><dVenc>2026-12-28</dVenc><vDup>125.20</vDup></dup><dup><nDup>002</nDup><dVenc>2027-01-27</dVenc><vDup>125.20</vDup></dup></cobr>
</infNFe></NFe></nfeProc>`

describe('lerXmlDaNfe', () => {
    const n = lerXmlDaNfe(XML)!
    it('lê cabeçalho, emitente, chave e totais', () => {
        expect(n).not.toBeNull()
        expect([n.numero, n.serie, n.emitente.nome, n.emitente.cnpj, n.emitente.uf, n.destinatario.cnpj]).toEqual(['43177', '1', 'METAFIX LTDA', '12345678000199', 'RS', '94328960000129'])
        expect(n.chave).toBe('43261212345678000199550010000431771234567890')
        expect([n.valorProdutos, n.valorIcmsSt, n.valorNota]).toEqual([235.9, 3.5, 250.4])
    })
    it('lê os itens com os impostos de cada um', () => {
        expect(n.itens.map((i) => [i.numero, i.codigo, i.cfop, i.quantidade, i.valorProdutos, i.vIcms, i.vIcmsSt, i.vIpi, i.frete, i.pIcms])).toEqual([
            [1, '17725', '5102', 2, 200, 24, 0, 10, 0, 12],
            [2, 'BRA-705', '5403', 1, 35.9, 4.31, 3.5, 0, 1, null],
        ])
    })
    it('lê as parcelas (contas a pagar)', () => {
        expect(n.parcelas).toEqual([{ numero: '001', vencimento: '2026-12-28', valor: 125.2 }, { numero: '002', vencimento: '2027-01-27', valor: 125.2 }])
    })
    it('texto que não é NF-e → nulo', () => {
        expect(lerXmlDaNfe('<root><a/></root>')).toBeNull()
        expect(lerXmlDaNfe('isto não é xml')).toBeNull()
    })
})

describe('cfopDeEntrada', () => {
    it.each([
        ['5102', 'industrializacao', '1101'], ['5102', 'revenda', '1102'], ['6101', 'industrializacao', '2101'], ['6102', 'revenda', '2102'],
        ['5403', 'industrializacao', '1401'], ['5405', 'revenda', '1403'], ['6403', 'revenda', '2403'],
        ['5102', 'uso_consumo', '1556'], ['6102', 'uso_consumo', '2556'], ['5405', 'uso_consumo', '1407'],
    ] as const)('%s + %s → %s', (saida, destino, entrada) => expect(cfopDeEntrada(saida, destino)).toBe(entrada))
    it('CFOP que não é de saída vai à revisão (nulo)', () => {
        expect(cfopDeEntrada('1102', 'revenda')).toBeNull()
        expect(cfopDeEntrada('', 'revenda')).toBeNull()
    })
})

describe('creditoDoItem — a cascata', () => {
    it('BRA-705 da regra do ICMS-ST: ICMS 4,31; PIS/COFINS sobre o saldo; ST sem crédito, no custo', () => {
        const c = creditoDoItem({ valorProdutos: 35.9, desconto: 0, frete: 0, vIcms: 4.31, vIcmsSt: 3.5, vIpi: 0 }, 'industrializacao')
        expect(c.credIcms).toBe(4.31)
        expect(c.credPisCofins).toBe(2.92) // (35,90 − 4,31) × 9,25% = 2,922
        expect(c.valorPago).toBe(39.4)
        expect(c.custoLiquido).toBe(Math.round((39.4 - 4.31 - 2.92) * 100) / 100)
    })
    it('industrialização credita o IPI; revenda não; uso e consumo não credita nada', () => {
        const v = { valorProdutos: 200, desconto: 0, frete: 0, vIcms: 24, vIcmsSt: 0, vIpi: 10 }
        expect(creditoDoItem(v, 'industrializacao').credIpi).toBe(10)
        expect(creditoDoItem(v, 'revenda').credIpi).toBe(0)
        expect(creditoDoItem(v, 'uso_consumo')).toEqual({ valorPago: 210, credIcms: 0, credPisCofins: 0, credIpi: 0, creditoTotal: 0, custoLiquido: 210 })
        expect(creditoDoItem(v, 'industrializacao').credPisCofins).toBe(16.28) // (200 − 24) × 9,25%
    })
    it('nunca soma os percentuais num pacote: com ICMS 12% no bruto 100, o efetivo é 20,14%, não 21,25%', () => {
        const c = creditoDoItem({ valorProdutos: 100, desconto: 0, frete: 0, vIcms: 12, vIcmsSt: 0, vIpi: 0 }, 'revenda')
        expect(c.creditoTotal).toBe(20.14)
    })
})

describe('a linha da nota de saída', () => {
    it('código da tipologia + medida + cor + vidro', () => {
        expect(descricaoDaLinha({ tipologia: 'DP-12', larguraMm: 1850, alturaMm: 1400, cor: 'PRETO', vidro: 'temperado 6mm' })).toBe('DP-12 · 1850 × 1400 mm · PRETO · vidro temperado 6mm')
        // o vidro que já vem escrito "VIDRO …" (do catálogo) não repete a palavra
        expect(descricaoDaLinha({ tipologia: 'DP-51', larguraMm: 2970, alturaMm: 2100, cor: 'AMADEIRADO GOLDEN OAK', vidro: 'VIDRO TEMPERADO INCOLOR 06MM' })).toBe('DP-51 · 2970 × 2100 mm · AMADEIRADO GOLDEN OAK · VIDRO TEMPERADO INCOLOR 06MM')
        expect(descricaoDaLinha({ tipologia: null, larguraMm: null, alturaMm: 1400, cor: null, vidro: null })).toBe('TIPOLOGIA SEM CÓDIGO')
    })
    it('NCM pela família; madeira não tem NCM único e fica a definir', () => {
        expect([ncmDaFamilia('PVC'), ncmDaFamilia('ALUMINIO'), ncmDaFamilia('MADEIRA'), ncmDaFamilia(null)]).toEqual(['39252000', '76101000', null, null])
    })
})

describe('o setor Fiscal dos agentes (03/12/2026): leva a nota até o fim, efetivação manual', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { SETORES_DOS_AGENTES } = require('@/page-parts/fluxo-da-venda/demonstracao.component') as typeof import('@/page-parts/fluxo-da-venda/demonstracao.component')
    const fiscal = SETORES_DOS_AGENTES.find((s) => s.setor.startsWith('Fiscal'))
    it('existe, entre Suprimentos e Financeiro', () => {
        expect(SETORES_DOS_AGENTES.map((s) => s.setor.split(' ')[0])).toEqual(['Comercial', 'Suprimentos', 'Fiscal', 'Financeiro'])
    })
    it('a trava da confirmação manual está escrita, e o agente não decide tributação', () => {
        expect(fiscal && 'travas' in fiscal).toBe(true)
        const travas = fiscal && 'travas' in fiscal ? fiscal.travas.join(' | ') : ''
        expect(travas).toMatch(/Sem a confirmação manual, a nota fica em rascunho/)
        expect(travas).toMatch(/não decide tributação/)
        expect(fiscal?.faz.join(' | ')).toMatch(/Só transmite depois do "confirmo"/)
    })
})
