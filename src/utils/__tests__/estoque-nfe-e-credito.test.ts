/**
 * @jest-environment node
 *
 * O ESTOQUE (dono do produto, 28/12/2026): a LEITURA DA NF-e (o leitor seguro: XXE, DOCTYPE, entidade, o que não é NF-e modelo 55, a chave) e o
 * CUSTO DA ENTRADA (o crédito recuperável e o não recuperável pela matriz regime × segmento de `custo-liquido-do-item.ts`; a conversão para a
 * unidade de estoque). As notas são fictícias (`fixtures/nfe-ficticia.ts`).
 */
import { lerNfe, digitoDaChave, type NotaFiscalLida } from '@/utils/estoque/nfe'
import { lerXml, XmlRecusado, TAMANHO_MAXIMO_DO_XML } from '@/utils/estoque/xml-seguro'
import { custoDaEntrada, naUnidadeDeEstoque, recusaDoContexto } from '@/utils/estoque/custo-da-entrada'
import { chaveFicticia, nfeFicticia } from './fixtures/nfe-ficticia'

const LR = { regime: 'LUCRO_REAL', segmento: 'INDUSTRIALIZACAO' }
const SIMPLES = { regime: 'SIMPLES_NACIONAL', segmento: 'INDUSTRIALIZACAO' }
const lida = (xml: string): NotaFiscalLida => {
    const r = lerNfe(xml)
    if ('motivo' in r) throw new Error(r.motivo)
    return r.nota
}
const motivo = (xml: string): string => { const r = lerNfe(xml); return 'motivo' in r ? r.motivo : 'LEU' }

/** A nota do caso do Lucro Real: 10 barras de R$ 1.000, IPI 50, ICMS 120, PIS 16,50, COFINS 76, frete 30, desconto 10. */
const NOTA_LR = nfeFicticia({ itens: [{ codigo: 'P-10', quantidade: 10, valorProduto: 1000, frete: 30, desconto: 10,
    icms: { cst: '00', valor: 120 }, ipi: { cst: '50', valor: 50 }, pis: { cst: '01', valor: 16.5 }, cofins: { cst: '01', valor: 76 } }] })

describe('o leitor seguro do XML', () => {
    it('recusa DOCTYPE e ENTITY (a porta do XXE e da bomba de entidades), em qualquer caixa', () => {
        const xxe = '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><nfeProc>&xxe;</nfeProc>'
        expect(() => lerXml(xxe)).toThrow(XmlRecusado)
        expect(motivo(xxe)).toBe('XML recusado: o XML declara DOCTYPE ou ENTITY (entidade externa): recusado')
        expect(motivo('<!doctype x><x/>')).toBe('XML recusado: o XML declara DOCTYPE ou ENTITY (entidade externa): recusado')
        // a entidade que não é uma das cinco do XML (sem DOCTYPE): recusada, nunca resolvida
        expect(motivo('<NFe><x>&xxe;</x></NFe>')).toBe('XML recusado: entidade não permitida: &xxe;')
        expect(motivo('<NFe><x>a & b</x></NFe>')).toBe('XML recusado: "&" solto no texto (não é uma entidade)')
    })
    it('lê as cinco entidades do XML e as numéricas (uma vez só: "&amp;lt;" é o texto "&lt;")', () => {
        const r = lerXml('<a x="1 &amp; 2"><b>&lt;&gt;&quot;&apos;&#65;&#x42;&amp;lt;</b></a>')
        expect(r.atributos.x).toBe('1 & 2')
        expect(r.filhos[0].texto).toBe('<>"\'AB&lt;')
    })
    it('recusa o arquivo grande demais, a marcação quebrada e dois elementos raiz', () => {
        expect(motivo('<a>' + 'x'.repeat(TAMANHO_MAXIMO_DO_XML) + '</a>')).toMatch(/^XML recusado: arquivo com \d+ caracteres, acima do limite/)
        expect(motivo('<NFe><a></b></NFe>')).toBe('XML recusado: fechamento </b> sem a abertura correspondente')
        expect(motivo('<NFe>')).toBe('XML recusado: <NFe> sem fechamento')
        expect(motivo('<a/><b/>')).toBe('XML recusado: mais de um elemento raiz')
    })
    it('recusa o que não é NF-e modelo 55: outra raiz, a NFC-e (65), a chave com o dígito errado, o emitente sem CNPJ', () => {
        expect(motivo('<cteProc><CTe/></cteProc>')).toBe('não é uma NF-e: o elemento raiz é <cteProc> (esperado nfeProc ou NFe)')
        expect(motivo(nfeFicticia({ modelo: '65', itens: [{ codigo: 'A', quantidade: 1, valorProduto: 1 }] }))).toBe('modelo 65: só a NF-e modelo 55 entra no estoque')
        const boa = chaveFicticia('11111111000191', 5)
        const errada = boa.slice(0, 43) + String((Number(boa[43]) + 1) % 10)
        expect(motivo(nfeFicticia({ chave: errada, itens: [{ codigo: 'A', quantidade: 1, valorProduto: 1 }] }))).toBe(`a chave ${errada} tem o dígito verificador errado`)
        expect(motivo(nfeFicticia({ cnpj: '123', chave: boa, itens: [{ codigo: 'A', quantidade: 1, valorProduto: 1 }] }))).toBe('o emitente não tem CNPJ de 14 dígitos (CPF ou ausente): o fornecedor do estoque é identificado pelo CNPJ')
    })
    it('o dígito verificador da chave é o módulo 11 (pesos 2 a 9 da direita; resto 0 ou 1 dá 0)', () => {
        expect(digitoDaChave('0000000000000000000000000000000000000000010')).toBe(8)   // 1 × 3 = 3; 11 − 3
        expect(digitoDaChave('0000000000000000000000000000000000000000000')).toBe(0)
        expect(digitoDaChave('0000000000000000000000000000000000000000001')).toBe(9)
    })
    it('extrai o emitente, a nota e cada item com os tributos (o prefixo do espaço de nomes não importa)', () => {
        const n = lida(NOTA_LR)
        expect(n).toMatchObject({ numero: '123', serie: '1', emitidaEm: '2026-12-01', modelo: '55', assinada: true, autorizada: true,
            emitente: { cnpj: '11111111000191', nome: 'FORNECEDOR FICTICIO & FILHOS LTDA', uf: 'SP' }, destinatario: { cnpj: '99999999000191' } })
        expect(n.chave).toBe(chaveFicticia('11111111000191', 123))
        expect(n.itens[0]).toMatchObject({ numero: 1, codigo: 'P-10', unidade: 'BR', quantidade: 10, valorProduto: 1000, frete: 30, desconto: 10, seguro: null, ncm: '76042990', cfop: '6101', ean: null })
        expect(n.itens[0].tributos).toMatchObject({ icmsCst: '00', icmsValor: 120, ipiCst: '50', ipiValor: 50, pisCst: '01', pisValor: 16.5, cofinsCst: '01', cofinsValor: 76, icmsStValor: null })
        const comPrefixo = NOTA_LR.replace(/<(\/?)(\w+)/g, (_t, b, n2) => `<${b}nfe:${n2}`).replace('<nfe:?xml', '<?xml')
        expect(lida(comPrefixo.replace('<?xml version="1.0" encoding="UTF-8"?>', '')).itens[0].codigo).toBe('P-10')
    })
    it('a NF-e sem o protocolo lê, e diz que não está autorizada; o número que não é número recusa nomeando o campo', () => {
        expect(lida(nfeFicticia({ protocolo: false, itens: [{ codigo: 'A', quantidade: 1, valorProduto: 1 }] })).autorizada).toBe(false)
        expect(motivo(NOTA_LR.replace('<vProd>1000.00</vProd>', '<vProd>1.000,00</vProd>'))).toBe('item 1: vProd não é número ("1.000,00")')
    })
})

describe('o custo da entrada pela matriz regime × segmento', () => {
    const item = () => lida(NOTA_LR).itens[0]
    it('LUCRO REAL na indústria: ICMS, PIS, COFINS e IPI creditam; frete e desconto entram no custo', () => {
        const c = custoDaEntrada(item(), LR)
        if ('recusa' in c) throw new Error(c.recusa)
        expect(c.valorBruto).toBe(1070)            // 1000 + 30 − 10 + IPI 50
        // PIS e COFINS: o crédito do COMPRADOR (dono do produto, 30/12/2026), não o vPIS/vCOFINS da nota (16,50 e 76,00, o débito do
        // fornecedor): base = 1000 − 10 + 30 − ICMS 120 = 900 (o IPI fora) → PIS 1,65% = 14,85 · COFINS 7,6% = 68,40
        expect(c.creditos).toEqual({ icms: 120, pis: 14.85, cofins: 68.4, ipi: 50 })
        expect(c.creditoTotal).toBe(253.25)
        expect(c.naoRecuperavel).toBe(20)          // frete 30 − desconto 10 (o IPI creditou)
        expect(c.valorLiquido).toBe(816.75)
        expect(c.cstEntrada).toEqual({ pis: '50', cofins: '50' })
    })
    it('SIMPLES NACIONAL: nada credita (o imposto está no DAS) — o IPI vira custo, e o motivo é o da matriz', () => {
        const c = custoDaEntrada(item(), SIMPLES)
        if ('recusa' in c) throw new Error(c.recusa)
        expect(c.creditos).toEqual({ icms: 0, pis: 0, cofins: 0, ipi: 0 })
        expect(c.valorLiquido).toBe(1070)
        expect(c.naoRecuperavel).toBe(70)          // IPI 50 + frete 30 − desconto 10
        expect(c.semCredito.icms).toMatch(/Simples Nacional e no MEI/)
    })
    it('REVENDA no Lucro Real: o IPI não credita (não há industrialização) e entra no custo; ICMS e PIS/COFINS creditam', () => {
        const c = custoDaEntrada(item(), { regime: 'LUCRO_REAL', segmento: 'REVENDA' })
        if ('recusa' in c) throw new Error(c.recusa)
        expect(c.creditos).toEqual({ icms: 120, pis: 14.85, cofins: 68.4, ipi: 0 })
        expect(c.valorLiquido).toBe(866.75)
    })
    it('LUCRO PRESUMIDO: PIS/COFINS não credita (cumulativo, o padrão da matriz); o CST que veda (ICMS 60) também não', () => {
        const c = custoDaEntrada(item(), { regime: 'LUCRO_PRESUMIDO', segmento: 'INDUSTRIALIZACAO' })
        if ('recusa' in c) throw new Error(c.recusa)
        expect(c.creditos).toEqual({ icms: 120, pis: 0, cofins: 0, ipi: 50 })
        const st = lida(nfeFicticia({ itens: [{ codigo: 'X', quantidade: 1, valorProduto: 100, icms: { cst: '60', valor: 12, st: 8 } }] })).itens[0]
        const c2 = custoDaEntrada(st, LR)
        if ('recusa' in c2) throw new Error(c2.recusa)
        expect(c2.creditos.icms).toBe(0)
        expect(c2.valorBruto).toBe(108)            // a ST soma ao custo
        expect(c2.naoRecuperavel).toBe(8)
    })
    it('o emitente do Simples (CSOSN 101): credita o vCredICMSSN que a nota declara; sem o campo, nada', () => {
        const sn = lida(nfeFicticia({ itens: [{ codigo: 'X', quantidade: 1, valorProduto: 200, icms: { csosn: '101', credSn: 5 } }, { codigo: 'Y', quantidade: 1, valorProduto: 200, icms: { csosn: '102' } }] }))
        const a = custoDaEntrada(sn.itens[0], LR); const b = custoDaEntrada(sn.itens[1], LR)
        if ('recusa' in a || 'recusa' in b) throw new Error('recusou')
        expect([a.creditos.icms, b.creditos.icms]).toEqual([5, 0])
    })
    it('FALTOU DADO: recusa nomeada — regime ausente, segmento sem destinação, CST que credita sem o valor do imposto', () => {
        expect(recusaDoContexto({ regime: null, segmento: 'INDUSTRIALIZACAO' })).toBe('A empresa não tem o regime tributário configurado (Configurações › Fiscal): o crédito da nota não se calcula sem ele.')
        expect(recusaDoContexto({ regime: 'LUCRO_REAL', segmento: 'SERVICO' })).toBe('O segmento SERVICO não tem destinação de estoque definida (só INDUSTRIALIZACAO → insumo e REVENDA → revenda): o crédito não se calcula.')
        const semValor = lida(nfeFicticia({ itens: [{ codigo: 'X', quantidade: 1, valorProduto: 100, icms: { cst: '00' } }] })).itens[0]
        expect(custoDaEntrada(semValor, LR)).toEqual({ ok: false, recusa: 'item 1: ICMS com CST 00 sem o valor do imposto na nota' })
    })
})

describe('a conversão para a unidade de estoque (o custo na unidade de compra, dividido pela medida)', () => {
    it('10 barras de 6 m a R$ 807,50: 60 m a R$ 13,458333/m; fator 1: 10 BR a R$ 80,75', () => {
        expect(naUnidadeDeEstoque(10, 807.5, 6)).toEqual({ ok: true, quantidade: 60, custoUnitario: 13.458333 })
        expect(naUnidadeDeEstoque(10, 807.5, 1)).toEqual({ ok: true, quantidade: 10, custoUnitario: 80.75 })
    })
    it('o fator ausente, zero ou negativo é recusa: nunca 1', () => {
        for (const f of [null, 0, -2, Number.NaN]) {
            expect(naUnidadeDeEstoque(10, 100, f)).toEqual({ ok: false, recusa: 'o fator de conversão para a unidade de estoque não foi informado (ou não é positivo)' })
        }
    })
})
