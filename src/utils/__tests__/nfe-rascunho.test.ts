/**
 * O RASCUNHO DA NF-e DE SAÍDA (dono do produto, 29/12/2026), puro: a venda vira o rascunho com os itens, os impostos e as parcelas IGUAIS
 * aos gravados (ao centavo); a falta vira pendência nomeada (nunca zero); CFOP interno × interestadual e produção × revenda; o não
 * contribuinte é indIEDest 9; o XML do rascunho (leiaute 4.00 com o IBSCBS) só sai sem pendência e traz os números da venda; o emissor não
 * configurado recusa com a frase. Dados fictícios (`fixtures/nfe-rascunho-ficticio.ts`).
 */
import { montarRascunho, cfopDeSaida, crtDoRegime, situacaoDoRascunho, type ItemLido } from '@/utils/nfe/rascunho-da-nfe'
import { gerarXmlDoRascunho, digitoDaChave } from '@/utils/nfe/xml-da-nfe'
import { emissorNaoConfigurado, emissorDaEmpresa, RECUSA_EMISSOR_NAO_CONFIGURADO } from '@/utils/nfe/emissor'
import { validarEscolhas, validarMudanca, validarNumeracao } from '@/utils/nfe/validacao-da-nfe'
import { dados, ESCOLHAS_COMPLETAS, CLIENTE_RS_PESSOA, CLIENTE_SP, ITEM_ESQUADRIA, ITEM_PORTA, VENDA } from './fixtures/nfe-rascunho-ficticio'

const HOJE = '2026-12-29'
const AGORA = '2026-12-29T10:00:00-03:00'
const ID = '22222222-2222-4222-8222-222222222222'
const campos = (p: { campo: string }[]) => p.map((x) => x.campo)
/** o `toLocaleString` da moeda separa "R$" do número com espaço não quebrável */
const sp = (v: string | undefined) => (v ?? '').replace(/\u00a0/g, ' ')

describe('a venda vira o rascunho com o que ela gravou', () => {
    const { rascunho: r, pendencias } = montarRascunho(dados(), ESCOLHAS_COMPLETAS, HOJE)

    it('sem pendência: a venda completa fica PRONTA', () => {
        expect(pendencias).toEqual([])
        expect(situacaoDoRascunho(pendencias)).toBe('PRONTA')
    })

    it('os itens: código, descrição, NCM em 8 dígitos, unidade, quantidade, valor unitário e total da venda', () => {
        expect(r.itens.map((i) => [i.cProd, i.ncm, i.uCom, i.qCom, i.vUnCom, i.vProd])).toEqual([
            ['JAN-120', '39252000', 'UN', 2, 1500, 3000],
            ['PORTA-80', '44182100', 'UN', 1, 1000.55, 1000.55],
        ])
    })

    it('os impostos são os gravados, ao centavo (o ruído do motor some no arredondamento, o valor não muda)', () => {
        const [a, b] = r.itens
        expect(a.icms).toEqual({ grupo: 'ICMS00', orig: 0, cst: '00', vBC: 3000, pICMS: 17, vICMS: 510 })
        expect(a.pis).toEqual({ grupo: 'Aliq', cst: '01', vBC: 2000, p: 1.65, v: 33 })
        expect(a.cofins).toEqual({ grupo: 'Aliq', cst: '01', vBC: 2000, p: 7.6, v: 152 })
        expect(a.ipi).toEqual({ cEnq: '999', grupo: 'IPITrib', cst: '50', vBC: 3000, pIPI: 5, vIPI: 150 })
        expect(a.ibscbs).toEqual({ cst: '000', cClassTrib: '000001', vBC: 2000, pIBSUF: 0.1, vIBSUF: 2, pIBSMun: 0, vIBSMun: 0, vIBS: 2, pCBS: 0.9, vCBS: 18 })
        expect(b.icms).toMatchObject({ vBC: 1000.55, vICMS: 170.09 })
        expect(b.pis).toMatchObject({ vBC: 830.46, v: 13.7 })
        expect(b.cofins).toMatchObject({ vBC: 830.46, v: 63.11 })
        // revenda no Lucro Real: a matriz diz que o IPI não existe — não há grupo, nem zero
        expect(b.ipi).toBeNull()
    })

    it('os totais somam os itens em centavos, e o total da nota é o da venda', () => {
        expect(r.total).toMatchObject({ vProd: 4000.55, vBC: 4000.55, vICMS: 680.09, vIPI: 150, vPIS: 46.7, vCOFINS: 215.11, vNF: 4150.55, vIBS: 2.83, vCBS: 25.47 })
        expect(r.total.vNF).toBe(VENDA.valorFinal)
    })

    it('as duplicatas são as parcelas da venda, e o detPag é a prazo pelo boleto', () => {
        expect(r.cobr?.dup).toEqual([{ nDup: '001', dVenc: '2027-01-20', vDup: 2075.27 }, { nDup: '002', dVenc: '2027-02-20', vDup: 2075.28 }])
        expect(r.cobr?.vLiq).toBe(4150.55)
        expect(r.pag.detPag).toEqual([{ indPag: 1, tPag: '15', xPag: null, vPag: 4150.55 }])
    })

    it('o frete CIF da venda é a modalidade 0; o emitente é CRT 3 (Lucro Real)', () => {
        expect(r.transp.modFrete).toBe(0)
        expect(r.emit.crt).toBe(3)
    })
})

describe('a falta vira pendência nomeada, nunca zero', () => {
    it('destinatário sem o código IBGE: pendência cMun, com onde preencher', () => {
        const { pendencias } = montarRascunho(dados({ destinatario: { ...CLIENTE_SP, codigoMunicipio: null } }), ESCOLHAS_COMPLETAS, HOJE)
        expect(pendencias).toEqual([{ secao: 'Destinatário', campo: 'cMun', oQue: 'falta o código IBGE do município do cliente (7 dígitos)', onde: 'esta tela, seção Destinatário' }])
        expect(situacaoDoRascunho(pendencias)).toBe('RASCUNHO')
    })

    it('o IBGE informado na tela resolve a pendência; IBGE de outra UF é recusado', () => {
        const sem = dados({ destinatario: { ...CLIENTE_SP, codigoMunicipio: null } })
        expect(montarRascunho(sem, { ...ESCOLHAS_COMPLETAS, destinatario: { codigoMunicipio: '3550308' } }, HOJE).pendencias).toEqual([])
        expect(montarRascunho(sem, { ...ESCOLHAS_COMPLETAS, destinatario: { codigoMunicipio: '4314902' } }, HOJE).pendencias.map((p) => p.oQue))
            .toEqual(['o código IBGE 4314902 não é de município de SP (começaria por 35)'])
    })

    it('o emitente sem IE, sem regime e sem IBGE: três pendências nomeadas', () => {
        const { pendencias } = montarRascunho(dados({ emitente: { ie: null, regime: null, codigoMunicipio: null } }), ESCOLHAS_COMPLETAS, HOJE)
        expect(campos(pendencias.filter((p) => p.secao === 'Emitente'))).toEqual(['IE', 'CRT', 'cMun'])
    })

    it('a venda sem o ICMS de um item com CST 00: pendência, e o grupo fica ausente (nunca ICMS zero)', () => {
        const semIcms: ItemLido = { ...ITEM_ESQUADRIA, tributos: ITEM_ESQUADRIA.tributos!.filter((t) => t.type !== 'ICMS') }
        const { rascunho, pendencias } = montarRascunho(dados({ venda: { itens: [semIcms, ITEM_PORTA] } }), ESCOLHAS_COMPLETAS, HOJE)
        expect(pendencias.map((p) => `${p.campo}: ${p.oQue}`)).toContain('Item 1 · ICMS: o CST 00 tributa o ICMS e a venda não gravou o ICMS deste item')
        expect(rascunho.itens[0].icms).toBeNull()
        expect(rascunho.total.vICMS).toBe(170.09)
    })

    it('a venda sem IBS/CBS no Lucro Real: a matriz diz que existem por fora — pendência para cada um', () => {
        const sem: ItemLido = { ...ITEM_PORTA, tributos: ITEM_PORTA.tributos!.filter((t) => t.type !== 'IBS' && t.type !== 'CBS') }
        const { rascunho, pendencias } = montarRascunho(dados({ venda: { itens: [ITEM_ESQUADRIA, sem] } }), ESCOLHAS_COMPLETAS, HOJE)
        expect(campos(pendencias)).toEqual(['Item 2 · IBS', 'Item 2 · CBS'])
        expect(rascunho.itens[1].ibscbs).toBeNull()
    })

    it('base × alíquota que não fecha com o valor gravado é pendência (a SEFAZ rejeitaria)', () => {
        const torto: ItemLido = { ...ITEM_PORTA, tributos: ITEM_PORTA.tributos!.map((t) => (t.type === 'ICMS' ? { ...t, amount: 171 } : t)) }
        const { pendencias } = montarRascunho(dados({ venda: { itens: [ITEM_ESQUADRIA, torto] } }), ESCOLHAS_COMPLETAS, HOJE)
        expect(sp(pendencias.find((p) => p.campo === 'Item 2 · ICMS')?.oQue)).toBe('base R$ 1.000,55 × alíquota 17% = R$ 170,09, e a venda gravou R$ 171,00: a SEFAZ rejeita a diferença')
    })

    it('sem série e sem número: pendência (sem padrão)', () => {
        const { rascunho, pendencias } = montarRascunho(dados({ serie: null, numero: null }), ESCOLHAS_COMPLETAS, HOJE)
        expect(campos(pendencias)).toEqual(['serie', 'nNF'])
        expect([rascunho.ide.serie, rascunho.ide.nNF]).toEqual([null, null])
    })

    it('sem o indicador de presença escolhido: pendência indPres', () => {
        expect(campos(montarRascunho(dados(), {}, HOJE).pendencias)).toEqual(['indPres'])
    })

    it('a soma das parcelas diferente do total da nota é pendência', () => {
        const { pendencias } = montarRascunho(dados({ venda: { parcelas: [{ vencimento: '2027-01-20', valor: 4000 }] } }), ESCOLHAS_COMPLETAS, HOJE)
        expect(pendencias.map((p) => sp(p.oQue))).toEqual(['a soma das parcelas (R$ 4.000,00) difere do total da nota (R$ 4.150,55)'])
    })
})

describe('as regras da NT 2025.002 v1.62 que o rascunho confere (lidas no original em 29/12/2026)', () => {
    const comTaxa = (ibs: number, cbs: number): ItemLido => ({ ...ITEM_PORTA, tributos: ITEM_PORTA.tributos!.map((t) => (t.type === 'IBS' ? { ...t, rate_pct: ibs, amount: Math.round(t.base * ibs * 100) / 100 } : t.type === 'CBS' ? { ...t, rate_pct: cbs, amount: Math.round(t.base * cbs * 100) / 100 } : t)) })

    it('UB18-10 e UB56-10: em 2026 o pIBSUF é 0,1% e o pCBS é 0,9% — outra alíquota gravada é pendência (a SEFAZ rejeitaria)', () => {
        const { pendencias } = montarRascunho(dados({ venda: { itens: [ITEM_ESQUADRIA, comTaxa(0.0006, 0.0054)] } }), ESCOLHAS_COMPLETAS, HOJE)
        expect(pendencias.map((p) => `${p.campo}: ${p.oQue}`)).toEqual([
            'Item 2 · pIBSUF: a venda gravou o IBS a 0,06%, e em 2026 a NF-e aceita só 0,1% (NT 2025.002, regra UB18-10; redução de alíquota pede o grupo gRed, que o rascunho não monta)',
            'Item 2 · pCBS: a venda gravou a CBS a 0,54%, e em 2026 a NF-e aceita só 0,9% (NT 2025.002, regra UB56-10; redução de alíquota pede o grupo gRed, que o rascunho não monta)',
        ])
    })

    it('CRT 1 (Simples) com IBS/CBS gravados na venda: pendência — a NT deixa o Simples para NT futura (o IBS/CBS dele começa em 2027)', () => {
        const comIbs: ItemLido = { ...ITEM_PORTA, produto: { ...ITEM_PORTA.produto!, cstIcms: '102', cstPisCofins: '49' }, regimeDaFormacao: 'SIMPLES_NACIONAL' }
        const { rascunho, pendencias } = montarRascunho(dados({ emitente: { regime: 'SIMPLES_NACIONAL' }, venda: { itens: [comIbs], valorFinal: 1000.55, parcelas: [{ vencimento: '2027-01-20', valor: 1000.55 }] } }), ESCOLHAS_COMPLETAS, HOJE)
        expect(pendencias.map((p) => p.campo)).toEqual(['Item 1 · IBS/CBS'])
        expect(rascunho.itens[0].ibscbs).toBeNull()
    })

    it('o verProc cabe nos 20 caracteres do leiaute (MOC, campo B27)', () => {
        const { rascunho, pendencias } = montarRascunho(dados(), ESCOLHAS_COMPLETAS, HOJE)
        const x = gerarXmlDoRascunho(rascunho, pendencias, ID, AGORA)
        const v = ('xml' in x ? x.xml : '').match(/<verProc>([^<]*)<\/verProc>/)?.[1] ?? ''
        expect([v, v.length <= 20]).toEqual(['Precifica Certo', true])
    })
})

describe('CFOP e destino', () => {
    it('interna 5101/5102 e interestadual 6101/6102, pela UF do destinatário e pelo tipo do produto', () => {
        expect(montarRascunho(dados(), ESCOLHAS_COMPLETAS, HOJE).rascunho.itens.map((i) => i.cfop)).toEqual(['6101', '6102'])
        const interna = montarRascunho(dados({ destinatario: { ...CLIENTE_SP, uf: 'RS', codigoMunicipio: '4314902' } }), ESCOLHAS_COMPLETAS, HOJE).rascunho
        expect(interna.itens.map((i) => i.cfop)).toEqual(['5101', '5102'])
        expect(interna.ide.idDest).toBe(1)
        expect(cfopDeSaida('PRODUZIDO', 'rs', ' RS ')).toBe('5101')
        expect(cfopDeSaida(null, 'RS', 'SP')).toBeNull()
    })

    it('o não contribuinte é indIEDest 9 e consumidor final; o contribuinte é 1 e não final', () => {
        const pf = montarRascunho(dados({ destinatario: CLIENTE_RS_PESSOA }), { ...ESCOLHAS_COMPLETAS, destinatario: { indIEDest: 9 } }, HOJE).rascunho
        expect([pf.dest?.indIEDestFinal, pf.ide.indFinal]).toEqual([9, 1])
        const pj = montarRascunho(dados(), ESCOLHAS_COMPLETAS, HOJE).rascunho
        expect([pj.dest?.indIEDestFinal, pj.ide.indFinal]).toEqual([1, 0])
    })

    it('a pessoa física sem indicador gravado nem escolhido: pendência (não vira 9 por padrão)', () => {
        const { pendencias } = montarRascunho(dados({ destinatario: CLIENTE_RS_PESSOA }), ESCOLHAS_COMPLETAS, HOJE)
        expect(campos(pendencias)).toEqual(['indIEDest'])
    })

    it('interestadual a não contribuinte: o DIFAL por item não está na venda — recusa nomeada', () => {
        const pfSp = { ...CLIENTE_RS_PESSOA, uf: 'SP', codigoMunicipio: '3550308' }
        const { pendencias } = montarRascunho(dados({ destinatario: pfSp }), { ...ESCOLHAS_COMPLETAS, destinatario: { indIEDest: 9 } }, HOJE)
        expect(campos(pendencias)).toEqual(['ICMSUFDest'])
    })

    it('o CRT pelo regime: Simples 1, MEI 4, Real 3; o híbrido não determina', () => {
        expect(['SIMPLES_NACIONAL', 'MEI', 'LUCRO_REAL', 'LUCRO_PRESUMIDO', 'SIMPLES_HIBRIDO'].map(crtDoRegime)).toEqual([1, 4, 3, 3, null])
    })
})

describe('o XML do rascunho (NF-e 4.00 com o IBSCBS da NT 2025.002)', () => {
    const { rascunho, pendencias } = montarRascunho(dados(), ESCOLHAS_COMPLETAS, HOJE)
    const x = gerarXmlDoRascunho(rascunho, pendencias, ID, AGORA)
    const xml = 'xml' in x ? x.xml : ''
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    const t = (tag: string, i = 0) => doc.getElementsByTagName(tag)[i]?.textContent ?? null

    it('é XML bem formado, no namespace da NF-e, versão 4.00, com a chave de 44 dígitos e o DV certo', () => {
        expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
        expect(doc.documentElement.namespaceURI).toBe('http://www.portalfiscal.inf.br/nfe')
        const inf = doc.getElementsByTagName('infNFe')[0]
        expect(inf.getAttribute('versao')).toBe('4.00')
        const chave = 'chave' in x ? x.chave : ''
        expect(inf.getAttribute('Id')).toBe(`NFe${chave}`)
        expect(chave).toMatch(/^43261211222333000181550010000005011\d{8}\d$/)
        expect(Number(chave[43])).toBe(digitoDaChave(chave.slice(0, 43)))
        expect(t('cDV')).toBe(chave[43])
    })

    it('traz os números da venda: ICMS, IPI, PIS, COFINS, IBS e CBS do item, e os totais', () => {
        expect([t('vBC'), t('pICMS'), t('vICMS')]).toEqual(['3000.00', '17.0000', '510.00'])
        expect([t('pIPI'), t('vIPI')]).toEqual(['5.0000', '150.00'])
        expect([t('pPIS'), t('vPIS'), t('pCOFINS'), t('vCOFINS')]).toEqual(['1.6500', '33.00', '7.6000', '152.00'])
        expect([t('CST', 4), t('cClassTrib'), t('pIBSUF'), t('vIBSUF'), t('pIBSMun'), t('vIBS'), t('pCBS'), t('vCBS')]).toEqual(['000', '000001', '0.1000', '2.00', '0.0000', '2.00', '0.9000', '18.00'])
        const tot = doc.getElementsByTagName('ICMSTot')[0]
        expect(tot.getElementsByTagName('vNF')[0].textContent).toBe('4150.55')
        expect(doc.getElementsByTagName('IBSCBSTot')[0].getElementsByTagName('vIBS')[0].textContent).toBe('2.83')
        expect(doc.getElementsByTagName('dup')).toHaveLength(2)
        expect([t('CFOP'), t('CFOP', 1), t('idDest'), t('indIEDest'), t('tpAmb')]).toEqual(['6101', '6102', '2', '1', '2'])
    })

    it('não é assinado (a assinatura é da API, com o A1 da empresa)', () => {
        expect(xml).not.toContain('Signature')
    })

    it('com pendência não sai XML: sai o motivo, com as seções', () => {
        const p = montarRascunho(dados({ destinatario: { ...CLIENTE_SP, codigoMunicipio: null } }), ESCOLHAS_COMPLETAS, HOJE)
        const r = gerarXmlDoRascunho(p.rascunho, p.pendencias, ID, AGORA)
        expect(r).toEqual({ ok: false, motivo: 'O XML do rascunho só sai sem pendência: faltam 1 (Destinatário › cMun).' })
    })

    it('o DV da chave pelo módulo 11 (chave fictícia; a soma foi conferida à parte: resto 6 → DV 5)', () => {
        expect(digitoDaChave('5206043300991100250655012000000780026730161')).toBe(5)
    })

    it('o DV é 0 quando o resto da divisão por 11 é 0 ou 1 (somas conferidas à mão: resto 0 e resto 1)', () => {
        expect(digitoDaChave('4326121122233300018155001000000501000000000')).toBe(0)
        expect(digitoDaChave('4326121122233300018155001000000501000000006')).toBe(0)
    })
})

describe('o emissor e a validação da entrada', () => {
    it('o emissor não configurado recusa cada operação com a frase nomeada', async () => {
        const e = emissorDaEmpresa()
        expect(e).toBe(emissorNaoConfigurado)
        for (const r of [await e.emitir('<NFe/>'), await e.consultar('1'), await e.cancelar('1', 'justificativa longa'), await e.cartaDeCorrecao('1', 'correção longa')]) {
            expect(r).toEqual({ ok: false, recusa: RECUSA_EMISSOR_NAO_CONFIGURADO })
        }
        expect(RECUSA_EMISSOR_NAO_CONFIGURADO).toMatch(/^Emissor de NF-e não configurado/)
    })

    it('as escolhas fora da lista ou da forma são recusadas com o nome do campo', () => {
        expect(validarEscolhas({ indPres: 7 })).toEqual({ erro: 'indPres: valor fora da lista (0, 1, 2, 3, 4, 5, 9)' })
        expect(validarEscolhas({ destinatario: { codigoMunicipio: '12345' } })).toEqual({ erro: 'destinatario.codigoMunicipio: 7 dígitos (código IBGE)' })
        expect(validarEscolhas({ destinatario: { email: 'sem-arroba' } })).toEqual({ erro: 'destinatario.email: e-mail inválido' })
        expect(validarMudanca({})).toEqual({ erro: 'escolhas, reler ou descartar' })
        expect(validarMudanca({ descartar: true })).toEqual({ valor: { descartar: true } })
        expect(validarNumeracao({ serie: 1000, proximoNumero: 1 })).toEqual({ erro: 'serie: inteiro de 0 a 999' })
        expect(validarNumeracao({ serie: 1, proximoNumero: 0 })).toEqual({ erro: 'proximoNumero: inteiro de 1 a 999.999.999' })
        expect(validarNumeracao({ serie: null, proximoNumero: null })).toEqual({ valor: { serie: null, proximoNumero: null } })
    })
})
