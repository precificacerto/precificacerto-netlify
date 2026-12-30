/**
 * @jest-environment node
 *
 * O XML DO RASCUNHO CONTRA O XSD OFICIAL (Pacote de Liberação nº 010i v1.02, NT 2025.002 v1.60; `docs/fiscal/nfe/PL_010i_v1.02/`).
 * Método (LEIA-ME da pasta): o `TNFe` exige `ds:Signature`, e o rascunho não é assinado. Só a CÓPIA que valida recebe uma assinatura
 * FICTÍCIA na forma do `xmldsig-core-schema_v1.01.xsd`, e o `xmllint` valida pelo `nfe_v4.00.xsd`. Três rascunhos completos fictícios:
 * Lucro Real interestadual com IPI e IBS/CBS; Simples para pessoa física (CSOSN 102, PIS/COFINS 49 sem valor); e regime normal interno
 * com ICMS 41, IPI não tributado, transportadora, volumes e "Lançamentos a receber" (tPag 99 com a descrição). Os hashes dos XSD são
 * conferidos: um XSD trocado não passa por oficial.
 */
import { execFileSync } from 'child_process'
import { createHash } from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { montarRascunho, type ItemLido } from '@/utils/nfe/rascunho-da-nfe'
import { gerarXmlDoRascunho } from '@/utils/nfe/xml-da-nfe'
import { reprecificarVenda, itemDaNota } from '@/utils/nfe/itens-reprecificados'
import { distributeDiscountToItems } from '@/utils/distribute-discount'
import { ALUMINIO, PVC, linhaIa, precificar } from './fixtures/nfe-familias-ficticias'
import { dados, dadosDoPvc, ESCOLHAS_COMPLETAS, CLIENTE_RS_PESSOA, CLIENTE_SP, ITEM_ESQUADRIA, ITEM_PORTA, ITEM_PVC, VENDA } from './fixtures/nfe-rascunho-ficticio'

const PASTA = path.join(process.cwd(), 'docs/fiscal/nfe/PL_010i_v1.02')
const HASHES: Record<string, string> = {
    'DFeTiposBasicos_v1.00.xsd': 'e7e675cf0be2842487ed2b50da946f1acc1d9a527d981b6e47bc3f761af3e851',
    'leiauteNFe_v4.00.xsd': '920eaf722fb4bf1dc807ae23629cc6dca2829a5db46661f635392a1e32cd44ea',
    'nfe_v4.00.xsd': 'adce3646c13ceb54922ec3142fc1dc45bd4fb839ac35ad583e86c733c07d27df',
    'tiposBasico_v4.00.xsd': '772619c85723e598840667ca66e7298a250442df47eeb94b397d2a333ce62047',
    'xmldsig-core-schema_v1.01.xsd': 'f56744a5f51c03f027de13f39f869307091781a9ef1d91b1ebe14719ce28e1ac',
}
const ASSINATURA_FICTICIA = '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo><CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>'
    + '<SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"/><Reference URI="#NFe"><Transforms><Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/>'
    + '<Transform Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/></Transforms><DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"/><DigestValue>AAAA</DigestValue>'
    + '</Reference></SignedInfo><SignatureValue>AAAA</SignatureValue><KeyInfo><X509Data><X509Certificate>AAAA</X509Certificate></X509Data></KeyInfo></Signature>'
const ID = '22222222-2222-4222-8222-222222222222'
const AGORA = '2026-12-29T10:00:00-03:00'

/** Valida pelo xmllint; devolve a saída (vazia = válido). Sem xmllint, o teste FALHA (não pula): o portão tem de rodar. */
function validar(xml: string): string {
    const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nfe-xsd-')), 'nfe.xml')
    fs.writeFileSync(arq, xml.replace('</infNFe></NFe>', `</infNFe>${ASSINATURA_FICTICIA}</NFe>`))
    try {
        execFileSync('xmllint', ['--noout', '--schema', path.join(PASTA, 'nfe_v4.00.xsd'), arq], { stdio: 'pipe' })
        return ''
    } catch (e) {
        const err = e as { code?: string; stderr?: Buffer }
        if (err.code === 'ENOENT') throw new Error('xmllint não encontrado: instale libxml2-utils (o CI instala no passo dos testes)')
        return String(err.stderr ?? e)
    }
}
function xmlDe(r: ReturnType<typeof montarRascunho>): string {
    expect(r.pendencias).toEqual([])
    const x = gerarXmlDoRascunho(r.rascunho, r.pendencias, ID, AGORA)
    if (!('xml' in x)) throw new Error('sem XML')
    return x.xml
}

describe('o XSD oficial (PL 010i v1.02)', () => {
    it('os cinco XSD são os do pacote oficial (sha256)', () => {
        for (const [arq, h] of Object.entries(HASHES)) expect([arq, createHash('sha256').update(fs.readFileSync(path.join(PASTA, arq))).digest('hex')]).toEqual([arq, h])
    })

    it('o contraste: um XML com campo fora do esquema é recusado pelo validador (o portão enxerga)', () => {
        const xml = xmlDe(montarRascunho(dados(), ESCOLHAS_COMPLETAS, '2026-12-29')).replace('<indTot>1</indTot>', '<indTot>7</indTot>')
        expect(validar(xml)).toMatch(/indTot': \[facet 'enumeration'\] The value '7' is not an element of the set/)
    })
})

describe('o XML de rascunhos completos fictícios valida no XSD', () => {
    it('Lucro Real, interestadual, ICMS 00, IPI, PIS/COFINS 01, IBS/CBS, boleto em duas parcelas', () => {
        expect(validar(xmlDe(montarRascunho(dados(), ESCOLHAS_COMPLETAS, '2026-12-29')))).toBe('')
    })

    it('Simples Nacional para pessoa física no RS: CSOSN 102, PIS/COFINS 49 sem valor, PIX à vista', () => {
        const item: ItemLido = {
            ...ITEM_ESQUADRIA, quantidade: 1, valorUnitario: 890, tributos: [{ type: 'DAS', base: 890, rate_pct: 0.06, amount: 53.4 }], regimeDaFormacao: 'SIMPLES_NACIONAL',
            produto: { ...ITEM_ESQUADRIA.produto!, cstIcms: '102', cstPisCofins: '49', cstIpi: null, ipiEnquadramento: null, cstIbsCbs: null, cclassTrib: null },
        }
        const r = montarRascunho(dados({
            emitente: { regime: 'SIMPLES_NACIONAL' }, destinatario: CLIENTE_RS_PESSOA,
            venda: { itens: [item], valorFinal: 890, formaPagamento: 'PIX', parcelas: [{ vencimento: '2026-12-20', valor: 890 }] },
        }), { indPres: 1, destinatario: { indIEDest: 9 } }, '2026-12-29')
        expect(validar(xmlDe(r))).toBe('')
    })

    it('CRT 2 (Simples híbrido com a resposta explícita) interno, com a inscrição municipal e o CNAE do emitente (cadastro fiscal, 29/12/2026)', () => {
        const item: ItemLido = {
            ...ITEM_ESQUADRIA, quantidade: 1, valorUnitario: 100, regimeDaFormacao: 'SIMPLES_HIBRIDO', tributos: [{ type: 'ICMS', base: 100, rate_pct: 0.17, amount: 17 }, { type: 'PIS', base: 100, rate_pct: 0.0165, amount: 1.65 }, { type: 'COFINS', base: 100, rate_pct: 0.076, amount: 7.6 }],
            produto: { ...ITEM_ESQUADRIA.produto!, cstIcms: '00', cstIpi: '53' },
        }
        const r = montarRascunho(dados({
            emitente: { regime: 'SIMPLES_HIBRIDO', crtDoSimplesHibrido: 2, inscricaoMunicipal: '123456', cnae: '2512-8/00' },
            destinatario: { ...CLIENTE_SP, uf: 'RS', ie: '2243658792', codigoMunicipio: '4314902', municipio: 'Porto Alegre' },
            venda: { itens: [item], valorFinal: 100, formaPagamento: 'PIX', modoFrete: 'FOB', parcelas: [{ vencimento: '2026-12-20', valor: 100 }] },
        }), { indPres: 9 }, '2026-12-29')
        const xml = xmlDe(r)
        expect(validar(xml)).toBe('')
        expect(xml).toContain('<IE>2243658792</IE><IM>123456</IM><CNAE>2512800</CNAE><CRT>2</CRT></emit>')
        expect(xml).toContain('<CFOP>5101</CFOP>')
    })

    it('regime normal interno: ICMS 41, IPI 53, transportadora, volumes e lançamentos a receber (tPag 99 com a descrição)', () => {
        const item: ItemLido = {
            ...ITEM_ESQUADRIA, quantidade: 3, valorUnitario: 100, tributos: [{ type: 'PIS', base: 300, rate_pct: 0.0165, amount: 4.95 }, { type: 'COFINS', base: 300, rate_pct: 0.076, amount: 22.8 },
                { type: 'IBS', base: 300, rate_pct: 0.001, amount: 0.3 }, { type: 'CBS', base: 300, rate_pct: 0.009, amount: 2.7 }],
            produto: { ...ITEM_ESQUADRIA.produto!, cstIcms: '41', cstIpi: '53' },
        }
        const r = montarRascunho(dados({
            destinatario: { ...CLIENTE_SP, uf: 'RS', ie: '2243658792', codigoMunicipio: '4314902', municipio: 'Porto Alegre' },
            venda: { itens: [item], valorFinal: 300, formaPagamento: 'LANCAMENTOS_A_RECEBER', modoFrete: 'FOB', parcelas: [{ vencimento: '2027-01-10', valor: 300 }] },
        }), { indPres: 9, transportadora: { nome: 'Transportes Ficticios Ltda', documento: '11.444.777/0001-61', uf: 'RS', municipio: 'Porto Alegre' }, volumes: { quantidade: 3, pesoBruto: 45.5, pesoLiquido: 42 } }, '2026-12-29')
        const xml = xmlDe(r)
        expect(validar(xml)).toBe('')
        // tPag 99 exige a descrição (MOC, YA02a xPag): o XSD não a obriga, a regra sim
        expect(xml).toContain('<tPag>99</tPag><xPag>Lançamentos a receber</xPag>')
        expect(VENDA.codigo).toBe('VEN-0042')
    })

    it('nota parcial (12,5 m de 43 PVC, a porta excluída): qCom fracionário, valores proporcionais, sem cobrança', () => {
        const r = montarRascunho(dadosDoPvc([ITEM_PVC, ITEM_PORTA], 2674.84), { ...ESCOLHAS_COMPLETAS, itens: { [ITEM_PVC.saleItemId]: { quantidade: 12.5 }, [ITEM_PORTA.saleItemId]: { excluido: true } } }, '2026-12-29')
        const xml = xmlDe(r)
        expect(validar(xml)).toBe('')
        expect(xml).toContain('<qCom>12.5000</qCom><vUnCom>37.37</vUnCom><vProd>467.13</vProd>')
        expect(xml).not.toContain('<cobr>')
    })

    it('nota montada por família (emissão por cliente, 30/12/2026): alumínio e PVC pós-desconto, IPI e IBS/CBS por fora, o pedido por item (xPed/nItemPed)', () => {
        const P7 = precificar(ALUMINIO, 9000, 9540, { ibs: 9, cbs: 81, ipi: 450 })
        const P8 = precificar(PVC, 4000, 4240, { ibs: 4, cbs: 36, ipi: 200 })
        const [u7, u8] = distributeDiscountToItems([{ quantity: 1, unit_price: 9540 }, { quantity: 1, unit_price: 4240 }], 13000).map((x) => Number(x.unit_price))
        const linhas = [linhaIa(7, 'si-a7', u7, 9000, 450), linhaIa(8, 'si-p8', u8, 4000, 200)]
        const rep = reprecificarVenda({ saleId: 'v1', valorFinal: 13000, linhas, precificacoes: new Map([[7, P7], [8, P8]]) })
        const itens = rep.itens.map((i) => itemDaNota(i, linhas.find((l) => l.saleItemId === i.saleItemId)!, { saleId: 'v1', codigo: 'VD-SERG01', nItemPed: i.nItemPed }))
        const r = montarRascunho(dados({ venda: { itens, valorFinal: null, parcelas: [], formaPagamento: null } }), { ...ESCOLHAS_COMPLETAS, formaPagamento: 'PIX' }, '2026-12-30')
        const comOrigem = montarRascunho({ ...dados({ venda: { itens, valorFinal: null, parcelas: [], formaPagamento: null } }), origem: 'SELECAO' }, { ...ESCOLHAS_COMPLETAS, formaPagamento: 'PIX' }, '2026-12-30')
        const xml = xmlDe(comOrigem)
        expect(validar(xml)).toBe('')
        expect(r.rascunho.itens).toHaveLength(5)
        expect(xml).toContain('<indTot>1</indTot><xPed>VD-SERG01</xPed><nItemPed>1</nItemPed>')
        // o travessão da descrição do item vira hífen (o TString do leiaute aceita só até o Latin-1)
        expect(xml).toContain('<xProd>Item 1 - JANELA DE CORRER 2 FOLHAS 1200 x 1000 mm</xProd>')
        // o vNF: o por dentro + o IPI dos itens (o IBS/CBS não soma em 2026); com o IBS/CBS, a venda inteira (13.000,00), ao centavo
        const t = comOrigem.rascunho.total
        expect(Math.round((t.vNF + (t.vIBS ?? 0) + (t.vCBS ?? 0)) * 100)).toBe(1300000)
        expect(xml).not.toContain('<cobr>')
    })

    it('nota com valor e ICMS alterados à mão (com motivo): o valor unitário e o ICMS novos validam', () => {
        const r = montarRascunho(dadosDoPvc(), { ...ESCOLHAS_COMPLETAS, itens: { [ITEM_PVC.saleItemId]: { quantidade: 20, valorUnitario: { valor: 40.1234, motivo: 'preço combinado' }, tributos: { ICMS: { aliquota: 12, motivo: 'convênio' } } } } }, '2026-12-29')
        const xml = xmlDe(r)
        expect(validar(xml)).toBe('')
        expect(xml).toContain('<vUnCom>40.1234</vUnCom><vProd>802.47</vProd>')
        expect(xml).toContain('<pICMS>12.0000</pICMS><vICMS>88.98</vICMS>')
    })
})
