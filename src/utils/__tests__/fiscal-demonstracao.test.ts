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
    it('existe, entre Financeiro e Produção (ordem alfabética)', () => {
        // 07/12/2026 (dono do produto): setores com o nome da seção do menu, em ordem alfabética, todos habilitados (`decisao-sob-regra-da-epoca.md`)
        expect(SETORES_DOS_AGENTES.map((s) => s.setor)).toEqual(['Comercial', 'Compras', 'Financeiro', 'Fiscal', 'Produção'])
    })
    it('a trava da confirmação manual está escrita, e o agente não decide tributação', () => {
        expect(fiscal && 'travas' in fiscal).toBe(true)
        const travas = fiscal && 'travas' in fiscal ? fiscal.travas.join(' | ') : ''
        expect(travas).toMatch(/Sem a confirmação manual, a nota fica em rascunho/)
        expect(travas).toMatch(/não decide tributação/)
        expect(fiscal?.faz.join(' | ')).toMatch(/Só transmite depois do "confirmo"/)
    })
})

// ── 03/12/2026, à tarde: emissão completa (cliente fiscal, empresas, regras, leiaute) e recebimento (CT-e) ─────────────────
/* eslint-disable @typescript-eslint/no-require-imports */
const RF = require('@/page-parts/fiscal/regras-fiscais') as typeof import('@/page-parts/fiscal/regras-fiscais')
const DF = require('@/page-parts/fiscal/demonstracao-fiscal.component') as typeof import('@/page-parts/fiscal/demonstracao-fiscal.component')

describe('CPF e CNPJ pelos dígitos verificadores', () => {
    it('válidos e inválidos', () => {
        expect(DF.cnpjValido('94.328.960/0001-29')).toBe(true)
        expect(DF.cnpjValido('94.328.960/0001-28')).toBe(false)
        expect(DF.cnpjValido('11111111111111')).toBe(false)
        expect(DF.cpfValido('529.982.247-25')).toBe(true)
        expect(DF.cpfValido('529.982.247-24')).toBe(false)
        expect(DF.cpfValido('')).toBe(false)
    })
})

describe('pendenciasDoCliente — o destinatário da nota', () => {
    const base = { name: 'Fulano', document: '529.982.247-25', is_pj: false, email: 'a@b.c', street: 'Rua A', number: '1', neighborhood: 'Centro', cep: '93000000', city: 'Caí', state_code: 'RS', ie: null as string | null, is_icms_contributor: null as boolean | null }
    it('sem complemento: faltam o indicador de IE e o código IBGE', () => {
        expect(DF.pendenciasDoCliente(base)).toEqual(['indicador de IE (contribuinte, isento ou não contribuinte)', 'código IBGE do município (7 dígitos)'])
    })
    it('com o complemento completo: nada falta; contribuinte sem IE: falta a IE', () => {
        expect(DF.pendenciasDoCliente(base, { indIEDest: 9, cMun: '4319802' })).toEqual([])
        expect(DF.pendenciasDoCliente(base, { indIEDest: 1, cMun: '4319802' })).toEqual(['inscrição estadual (é contribuinte)'])
    })
    it('CPF inválido é nomeado; CNPJ é cobrado de pessoa jurídica', () => {
        expect(DF.pendenciasDoCliente({ ...base, document: '111.111.111-11' }, { indIEDest: 9, cMun: '4319802' })).toEqual(['CPF inválido'])
        expect(DF.pendenciasDoCliente({ ...base, is_pj: true, document: '' }, { indIEDest: 9, cMun: '4319802' })).toEqual(['CNPJ'])
    })
})

describe('operação → CFOP pela UF', () => {
    const venda = RF.OPERACOES.find((o) => o.chave === 'venda_producao')!
    it('RS → RS: 5101; RS → SC: 6101; sem UF do destinatário: nulo', () => {
        expect(RF.cfopDaOperacao(venda, 'RS', 'RS')).toBe('5101')
        expect(RF.cfopDaOperacao(venda, 'RS', 'sc')).toBe('6101')
        expect(RF.cfopDaOperacao(venda, 'RS', null)).toBeNull()
    })
    it('devolução e entrega futura (remessa) exigem a nota referenciada; devolução tem finalidade 4', () => {
        const dev = RF.OPERACOES.find((o) => o.chave === 'devolucao_compra')!
        expect([dev.finNFe, dev.exigeReferencia, RF.OPERACOES.find((o) => o.chave === 'entrega_futura_remessa')!.exigeReferencia]).toEqual([4, true, true])
    })
})

describe('regras tributárias e impostos', () => {
    it('a regra mais específica vence; sem NCM ou UF: nula', () => {
        const especifica = { ...RF.REGRAS_INICIAIS[0], id: 'x', tipoCliente: 'nao_contribuinte' as const, icmsPct: 12 }
        expect(RF.regraDaLinha([...RF.REGRAS_INICIAIS, especifica], '39252000', 'RS', 'nao_contribuinte', 'venda_producao')?.id).toBe('x')
        expect(RF.regraDaLinha(RF.REGRAS_INICIAIS, '39252000', 'RS', 'contribuinte', 'venda_producao')?.id).toBe('pvc-rs')
        expect(RF.regraDaLinha(RF.REGRAS_INICIAIS, '39252000', 'AM', 'contribuinte', 'venda_producao')).toBeNull()
        expect(RF.regraDaLinha(RF.REGRAS_INICIAIS, null, 'RS', 'contribuinte', 'venda_producao')).toBeNull()
    })
    it('a nota real da Kumer: 2.303,45 → ICMS 391,59 → base IBS/CBS 1.911,86 → CBS 17,21 e IBS 1,91', () => {
        const i = RF.calcularImpostos(2303.45, RF.REGRAS_INICIAIS[0], { simples: false, interestadualNaoContribuinte: false })
        expect([i.vICMS, i.vBCIbsCbs, i.vCBS, i.vIBSUF, i.vICMSUFDest]).toEqual([391.59, 1911.86, 17.21, 1.91, 0])
        expect([i.vPIS, i.vCOFINS]).toEqual([31.55, 145.3]) // 1.911,86 × 1,65% e × 7,60%
    })
    it('DIFAL só para não contribuinte em outra UF: (interna do destino − interestadual) × base', () => {
        const i = RF.calcularImpostos(1000, RF.REGRAS_INICIAIS[1], { simples: false, interestadualNaoContribuinte: true })
        expect([i.vICMS, i.vICMSUFDest]).toEqual([120, 50])
    })
    it('Simples Nacional: sem destaque', () => {
        expect(RF.calcularImpostos(1000, RF.REGRAS_INICIAIS[0], { simples: true, interestadualNaoContribuinte: false }).vICMS).toBe(0)
    })
})

describe('duplicatas', () => {
    it('3 parcelas de 1.000,00: 333,33 + 333,33 + 333,34, a cada 30 dias', () => {
        expect(RF.gerarDuplicatas(1000, 3, '2026-12-10')).toEqual([
            { nDup: '001', dVenc: '2026-12-10', vDup: 333.33 }, { nDup: '002', dVenc: '2027-01-09', vDup: 333.33 }, { nDup: '003', dVenc: '2027-02-08', vDup: 333.34 },
        ])
        expect(RF.gerarDuplicatas(1000, 2, '')).toEqual([])
    })
})

describe('a nota no leiaute oficial (o que o provedor recebe)', () => {
    const regra = RF.REGRAS_INICIAIS[0]
    const item = { cProd: 'DP-12', xProd: 'DP-12 · 1850 × 1400 mm', ncm: '39252000', cest: null as string | null, cfop: '5101', qCom: 1, vUnCom: 2303.45, vProd: 2303.45, orig: 0, regra, impostos: RF.calcularImpostos(2303.45, regra, { simples: false, interestadualNaoContribuinte: false }) }
    const dest = { cpfCnpj: '529.982.247-25', nome: 'Fulano', indIEDest: 9 as const, ie: null as string | null, email: 'a@b.c', xLgr: 'Rua A', nro: '1', xBairro: 'Centro', cMun: '4319802', xMun: 'Caí', uf: 'RS', cep: '93000-000' }
    const op = RF.OPERACOES[0]
    const nfe = RF.montarNfe({ emitente: { cnpj: '94.328.960/0001-29', nome: 'Esquadrias De Paula', ie: '123', crt: 3, uf: 'RS', serie: 1 }, destinatario: dest, operacao: op, consumidorFinal: true, indPres: 9, itens: [item],
        entrega: { xLgr: 'Obra', xMun: 'Caí', uf: 'RS' }, modFrete: 0, veiculo: { placa: 'abc1d23', uf: 'RS' }, volumes: { qVol: 1, pesoB: 50, pesoL: 48 }, tPag: '15', duplicatas: RF.gerarDuplicatas(2303.45, 1, '2026-12-10'),
        infCpl: ['CNO da obra: 90.000'], refNFe: null, autXML: ['12.345.678/0001-95'], respTec: { cnpj: '11.222.333/0001-81', xContato: 'Suporte', email: 's@p.c', fone: '(51) 9999-0000' }, simples: false })
    it('cabeçalho, emitente e destinatário com as tags do leiaute', () => {
        expect(nfe.ide).toMatchObject({ natOp: op.natOp, mod: 55, serie: 1, tpNF: 1, idDest: 1, finNFe: 1, indFinal: 1, indPres: 9 })
        expect(nfe.emit).toEqual({ CNPJ: '94328960000129', xNome: 'Esquadrias De Paula', IE: '123', CRT: 3 })
        expect(nfe.dest).toMatchObject({ CPF: '52998224725', indIEDest: 9, enderDest: { cMun: '4319802', CEP: '93000000', cPais: 1058 } })
        expect('IE' in nfe.dest).toBe(false)
    })
    it('item com SEM GTIN, NCM, CFOP e os grupos ICMS, PIS, COFINS e IBSCBS', () => {
        const d = nfe.det[0]
        expect(d.prod).toMatchObject({ cProd: 'DP-12', cEAN: 'SEM GTIN', NCM: '39252000', CFOP: '5101', uCom: 'UN', vProd: 2303.45 })
        expect(d.imposto).toMatchObject({ ICMS: { orig: 0, CST: '00', vICMS: 391.59 }, IBSCBS: { vBC: 1911.86, vCBS: 17.21, vIBSUF: 1.91 } })
    })
    it('entrega (obra), transporte com veículo próprio, cobrança, pagamento, CNO, autXML e responsável técnico', () => {
        expect(nfe.entrega).toEqual({ xLgr: 'Obra', xMun: 'Caí', uf: 'RS' })
        expect(nfe.transp).toEqual({ modFrete: 0, veicTransp: { placa: 'ABC1D23', UF: 'RS' }, vol: [{ qVol: 1, pesoL: 48, pesoB: 50 }] })
        expect(nfe.cobr?.dup).toEqual([{ nDup: '001', dVenc: '2026-12-10', vDup: 2303.45 }])
        expect(nfe.pag.detPag).toEqual([{ tPag: '15', vPag: 2303.45 }])
        expect(nfe.infAdic?.infCpl).toBe('CNO da obra: 90.000')
        expect(nfe.autXML).toEqual([{ CNPJ: '12345678000195' }])
        expect(nfe.infRespTec).toEqual({ CNPJ: '11222333000181', xContato: 'Suporte', email: 's@p.c', fone: '5199990000' })
    })
    it('pendências nomeadas: sem cClassTrib, sem responsável técnico, devolução sem a chave', () => {
        expect(RF.pendenciasDaNota({ destinatario: dest, itens: [item], operacao: op, refNFe: null, respTec: null, simples: false })).toEqual(['item 1: cClassTrib do IBS/CBS', 'responsável técnico (CNPJ da software house)'])
        const dev = RF.OPERACOES.find((o) => o.chave === 'devolucao_compra')!
        expect(RF.pendenciasDaNota({ destinatario: dest, itens: [{ ...item, regra: { ...regra, cClassTrib: '000001' } }], operacao: dev, refNFe: '123', respTec: { cnpj: '1', xContato: '', email: '', fone: '' }, simples: false })).toEqual(['chave da nota referenciada (44 dígitos)'])
    })
    it('Simples: ICMSSN com o CSOSN da empresa, PIS/COFINS 49, e o texto legal', () => {
        const s = RF.montarNfe({ ...{ emitente: { cnpj: '53.854.800/0001-36', nome: 'Comércio', ie: '1', crt: 1 as const, uf: 'RS', serie: 2 }, destinatario: dest, operacao: RF.OPERACOES[1], consumidorFinal: true, indPres: 9 },
            itens: [{ ...item, impostos: RF.calcularImpostos(100, regra, { simples: true, interestadualNaoContribuinte: false }) }], entrega: null, modFrete: 9, veiculo: null, volumes: null, tPag: '17', duplicatas: [],
            infCpl: DF.informacoesAdicionais(true, null), refNFe: null, autXML: [], respTec: null, simples: true, csosn: '103' })
        expect(s.det[0].imposto).toEqual({ ICMSSN: { orig: 0, CSOSN: '103' }, PIS: { CST: '49' }, COFINS: { CST: '49' } })
        expect(s.infAdic?.infCpl).toMatch(/optante pelo Simples Nacional/)
    })
})

describe('CT-e de frete', () => {
    const CTE = `<cteProc><CTe><infCte Id="CTe43261212345678000199570010000001231000001234"><ide><CFOP>5353</CFOP><nCT>123</nCT></ide>
<emit><CNPJ>12345678000199</CNPJ><xNome>TRANSPORTES SUL</xNome></emit><rem><xNome>METAFIX</xNome></rem><dest><xNome>ESQUADRIAS DE PAULA</xNome></dest>
<vPrest><vTPrest>500.00</vTPrest></vPrest><imp><ICMS><ICMS00><vICMS>60.00</vICMS></ICMS00></ICMS></imp></infCte></CTe></cteProc>`
    it('lê emitente, valor da prestação, ICMS, CFOP e as partes', () => {
        expect(RF.lerXmlDoCte(CTE)).toEqual({ chave: '43261212345678000199570010000001231000001234', numero: '123', cfop: '5353', emitente: { cnpj: '12345678000199', nome: 'TRANSPORTES SUL' }, valorPrestacao: 500, vICMS: 60, remetente: 'METAFIX', destinatario: 'ESQUADRIAS DE PAULA' })
    })
    it('NF-e não é CT-e', () => { expect(RF.lerXmlDoCte(XML)).toBeNull() })
})

describe('NCM da porta de madeira', () => {
    it('PORTA → 4418.21.00 (a confirmar); MADEIRA sem família específica continua a definir', () => {
        expect(DF.ncmDaFamilia('PORTA INTERNA MJ')).toBe('44182100')
        expect(DF.ncmDaFamilia('MADEIRA')).toBeNull()
    })
})

describe('a aba Créditos saiu do Controle Financeiro e foi para Fiscal › Créditos (03/12/2026)', () => {
    const fs = require('fs') as typeof import('fs')
    const path = require('path') as typeof import('path')
    const ler = (f: string) => fs.readFileSync(path.join(process.cwd(), f), 'utf8')
    it('o Controle Financeiro não monta mais o CreditosTab; a página do Fiscal monta, com o módulo fiscal', () => {
        expect(ler('src/pages/controle-financeiro/index.tsx')).not.toMatch(/<CreditosTab/)
        const pagina = ler('src/pages/fiscal/creditos.tsx')
        expect(pagina).toMatch(/<CreditosTab tenantId=\{tenantId\} \/>/)
        expect(pagina).toMatch(/canView\(MODULES\.FISCAL\)/)
        expect(ler('src/components/layout/nav.component.tsx')).toMatch(/key: 'fiscal-creditos', label: 'Créditos', icon: 'bar-chart', href: ROUTES\.FISCAL_CREDITOS, section: 'fiscal', module: MODULES\.FISCAL/)
    })
})
