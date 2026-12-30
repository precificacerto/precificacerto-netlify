/**
 * O XML DO RASCUNHO, no leiaute NF-e 4.00 (MOC 7.0) com o grupo IBSCBS e o total IBSCBSTot da NT 2025.002-RTC (v1.61, dez/2026: grupos UB e
 * W03, lidos pelo texto da NT publicada no portal da SVRS). PURO; NÃO ASSINADO: a assinatura é da API de emissão, com o A1 da empresa.
 *
 * Só sai XML de rascunho SEM pendência: com campo obrigatório ausente o XML seria inválido, e um XML inválido com cara de pronto é pior que a
 * recusa nomeada. A chave de acesso é a do rascunho (o número e a série configurados, cNF derivado do id do rascunho, tpAmb 2 homologação):
 * o número definitivo é confirmado pela API.
 *
 * VALIDADO contra o XSD oficial do Pacote de Liberação nº 010i v1.02 (NT 2025.002 v1.60; `docs/fiscal/nfe/PL_010i_v1.02/`, o método no LEIA-ME
 * de lá): `nfe-xsd.test.ts` valida três rascunhos completos fictícios com o xmllint. O `verProc` tem no máximo 20 caracteres (MOC, B27).
 */
import { createHash } from 'crypto'
import type { Pendencia, RascunhoDaNfe, PisCofinsDoItem } from './rascunho-da-nfe'

const so = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
const n2 = (v: number) => v.toFixed(2)
const n4 = (v: number) => v.toFixed(4)
/** TDec_1110v: até 10 casas, sem zeros à direita (o leiaute aceita "250" e "250.5"). */
const n10 = (v: number) => v.toFixed(10).replace(/\.?0+$/, '')
/**
 * O texto do leiaute (TString: o padrão `[!-ÿ]`) aceita só até o Latin-1: o travessão, as aspas curvas e os demais de fora viram o equivalente
 * ASCII ("Item 2 — PORTA" → "Item 2 - PORTA"; achado pela validação no XSD da nota montada por família, 30/12/2026), e o resto de fora cai.
 */
export const noLeiaute = (s: string) => s.replace(/[\u2012-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, '...').replace(/[^\u0000-\u00ff]/g, '')
const tag = (nome: string, valor: string | number | null | undefined) => (valor === null || valor === undefined || valor === '' ? '' : `<${nome}>${typeof valor === 'number' ? valor : esc(noLeiaute(String(valor)).trim())}</${nome}>`)

/** Dígito verificador da chave (módulo 11, pesos 2 a 9 da direita para a esquerda; resto 0 ou 1 → 0). */
export function digitoDaChave(chave43: string): number {
    let soma = 0
    let peso = 2
    for (let i = chave43.length - 1; i >= 0; i--) { soma += Number(chave43[i]) * peso; peso = peso === 9 ? 2 : peso + 1 }
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
}

/** cNF de 8 dígitos derivado do id do rascunho (determinístico; nunca igual ao nNF). */
export function codigoNumerico(idDoRascunho: string, nNF: number): string {
    const h = createHash('sha256').update(idDoRascunho).digest('hex')
    let c = String(parseInt(h.slice(0, 12), 16) % 100000000).padStart(8, '0')
    if (Number(c) === nNF) c = String((Number(c) + 1) % 100000000).padStart(8, '0')
    return c
}

export function chaveDoRascunho(r: RascunhoDaNfe, idDoRascunho: string, emissao: string): string {
    const aamm = `${emissao.slice(2, 4)}${emissao.slice(5, 7)}`
    const base = `${r.ide.cUF}${aamm}${so(r.emit.cnpj).padStart(14, '0')}55${String(r.ide.serie).padStart(3, '0')}${String(r.ide.nNF).padStart(9, '0')}1${codigoNumerico(idDoRascunho, r.ide.nNF ?? 0)}`
    return `${base}${digitoDaChave(base)}`
}

function pisCofins(nome: 'PIS' | 'COFINS', g: PisCofinsDoItem): string {
    const p = nome === 'PIS' ? 'pPIS' : 'pCOFINS'
    const v = nome === 'PIS' ? 'vPIS' : 'vCOFINS'
    if (g.grupo === 'NT') return `<${nome}><${nome}NT>${tag('CST', g.cst)}</${nome}NT></${nome}>`
    const corpo = `${tag('CST', g.cst)}${tag('vBC', n2(g.vBC))}${tag(p, n4(g.p))}${tag(v, n2(g.v))}`
    return g.grupo === 'Aliq' ? `<${nome}><${nome}Aliq>${corpo}</${nome}Aliq></${nome}>` : `<${nome}><${nome}Outr>${corpo}</${nome}Outr></${nome}>`
}

export type XmlDoRascunho = { ok: true; xml: string; chave: string } | { ok: false; motivo: string }

export function gerarXmlDoRascunho(r: RascunhoDaNfe, pendencias: readonly Pendencia[], idDoRascunho: string, agora: string): XmlDoRascunho {
    if (pendencias.length) return { ok: false, motivo: `O XML do rascunho só sai sem pendência: faltam ${pendencias.length} (${pendencias.slice(0, 3).map((x) => `${x.secao} › ${x.campo}`).join('; ')}${pendencias.length > 3 ? '; …' : ''}).` }
    const e = r.emit
    const d = r.dest!
    const chave = chaveDoRascunho(r, idDoRascunho, agora)
    const docDest = so(d.documento)
    const ide = [
        tag('cUF', r.ide.cUF), tag('cNF', chave.slice(35, 43)), tag('natOp', r.ide.natOp), tag('mod', '55'), tag('serie', r.ide.serie), tag('nNF', r.ide.nNF),
        tag('dhEmi', agora), tag('tpNF', r.ide.tpNF), tag('idDest', r.ide.idDest), tag('cMunFG', e.codigoMunicipio), tag('tpImp', 1), tag('tpEmis', 1), tag('cDV', chave.slice(43)),
        tag('tpAmb', 2), tag('finNFe', r.ide.finNFe), tag('indFinal', r.ide.indFinal), tag('indPres', r.ide.indPres),
        [2, 3, 4, 9].includes(r.ide.indPres ?? -1) ? tag('indIntermed', 0) : '',
        tag('procEmi', 0), tag('verProc', 'Precifica Certo'),
    ].join('')
    const emit = `<emit>${tag('CNPJ', so(e.cnpj))}${tag('xNome', e.razaoSocial)}<enderEmit>${tag('xLgr', e.logradouro)}${tag('nro', e.numero)}${tag('xCpl', e.complemento)}${tag('xBairro', e.bairro)}${tag('cMun', e.codigoMunicipio)}${tag('xMun', e.municipio)}${tag('UF', (e.uf ?? '').toUpperCase())}${tag('CEP', so(e.cep))}${tag('cPais', 1058)}${tag('xPais', 'BRASIL')}${tag('fone', so(e.fone))}</enderEmit>${tag('IE', so(e.ie))}${so(e.inscricaoMunicipal) ? `${tag('IM', (e.inscricaoMunicipal ?? '').trim())}${so(e.cnae).length === 7 ? tag('CNAE', so(e.cnae)) : ''}` : ''}${tag('CRT', e.crt)}</emit>`
    const dest = `<dest>${docDest.length === 14 ? tag('CNPJ', docDest) : tag('CPF', docDest)}${tag('xNome', d.nome)}<enderDest>${tag('xLgr', d.logradouro)}${tag('nro', d.numero)}${tag('xCpl', d.complemento)}${tag('xBairro', d.bairro)}${tag('cMun', d.codigoMunicipio)}${tag('xMun', d.municipio)}${tag('UF', (d.uf ?? '').toUpperCase())}${tag('CEP', so(d.cep))}${tag('cPais', 1058)}${tag('xPais', 'BRASIL')}</enderDest>${tag('indIEDest', d.indIEDestFinal)}${d.indIEDestFinal === 1 ? tag('IE', so(d.ie)) : ''}${tag('email', d.email)}</dest>`
    const det = r.itens.map((i) => {
        const prod = [
            tag('cProd', i.cProd), tag('cEAN', 'SEM GTIN'), tag('xProd', i.xProd), tag('NCM', i.ncm), tag('CEST', i.cest), tag('CFOP', i.cfop), tag('uCom', i.uCom), tag('qCom', n4(i.qCom)),
            tag('vUnCom', n10(i.vUnCom)), tag('vProd', n2(i.vProd)), tag('cEANTrib', 'SEM GTIN'), tag('uTrib', i.uCom), tag('qTrib', n4(i.qCom)), tag('vUnTrib', n10(i.vUnCom)),
            i.vFrete ? tag('vFrete', n2(i.vFrete)) : '', i.vDesc ? tag('vDesc', n2(i.vDesc)) : '', i.vOutro ? tag('vOutro', n2(i.vOutro)) : '', tag('indTot', 1),
            // o pedido de onde o item veio (I60/I61): por item, depois do indTot (e do DI/detExport, que o rascunho não monta)
            i.xPed ? tag('xPed', i.xPed) : '', i.xPed && i.nItemPed ? tag('nItemPed', i.nItemPed) : '',
        ].join('')
        const ic = i.icms!
        const icms = ic.grupo === 'ICMS00' ? `<ICMS00>${tag('orig', ic.orig)}${tag('CST', ic.cst)}${tag('modBC', 3)}${tag('vBC', n2(ic.vBC))}${tag('pICMS', n4(ic.pICMS))}${tag('vICMS', n2(ic.vICMS))}</ICMS00>`
            : ic.grupo === 'ICMS40' ? `<ICMS40>${tag('orig', ic.orig)}${tag('CST', ic.cst)}</ICMS40>`
                : `<ICMSSN102>${tag('orig', ic.orig)}${tag('CSOSN', ic.csosn)}</ICMSSN102>`
        const ipi = i.ipi ? `<IPI>${tag('cEnq', i.ipi.cEnq)}${i.ipi.grupo === 'IPITrib' ? `<IPITrib>${tag('CST', i.ipi.cst)}${tag('vBC', n2(i.ipi.vBC))}${tag('pIPI', n4(i.ipi.pIPI))}${tag('vIPI', n2(i.ipi.vIPI))}</IPITrib>` : `<IPINT>${tag('CST', i.ipi.cst)}</IPINT>`}</IPI>` : ''
        const g = i.ibscbs
        const ibs = g ? `<IBSCBS>${tag('CST', g.cst)}${tag('cClassTrib', g.cClassTrib)}<gIBSCBS>${tag('vBC', n2(g.vBC))}<gIBSUF>${tag('pIBSUF', n4(g.pIBSUF))}${tag('vIBSUF', n2(g.vIBSUF))}</gIBSUF><gIBSMun>${tag('pIBSMun', n4(g.pIBSMun))}${tag('vIBSMun', n2(g.vIBSMun))}</gIBSMun>${tag('vIBS', n2(g.vIBS))}<gCBS>${tag('pCBS', n4(g.pCBS))}${tag('vCBS', n2(g.vCBS))}</gCBS></gIBSCBS></IBSCBS>` : ''
        return `<det nItem="${i.nItem}"><prod>${prod}</prod><imposto><ICMS>${icms}</ICMS>${ipi}${pisCofins('PIS', i.pis!)}${pisCofins('COFINS', i.cofins!)}${ibs}</imposto></det>`
    }).join('')
    const t = r.total
    const icmsTot = `<ICMSTot>${tag('vBC', n2(t.vBC))}${tag('vICMS', n2(t.vICMS))}${tag('vICMSDeson', '0.00')}${tag('vFCP', '0.00')}${tag('vBCST', '0.00')}${tag('vST', '0.00')}${tag('vFCPST', '0.00')}${tag('vFCPSTRet', '0.00')}${tag('vProd', n2(t.vProd))}${tag('vFrete', n2(t.vFrete))}${tag('vSeg', '0.00')}${tag('vDesc', n2(t.vDesc))}${tag('vII', '0.00')}${tag('vIPI', n2(t.vIPI))}${tag('vIPIDevol', '0.00')}${tag('vPIS', n2(t.vPIS))}${tag('vCOFINS', n2(t.vCOFINS))}${tag('vOutro', n2(t.vOutro))}${tag('vNF', n2(t.vNF))}</ICMSTot>`
    const ibsTot = t.vIBS !== null ? `<IBSCBSTot>${tag('vBCIBSCBS', n2(t.vBCIBSCBS ?? 0))}<gIBS><gIBSUF>${tag('vDif', '0.00')}${tag('vDevTrib', '0.00')}${tag('vIBSUF', n2(t.vIBSUF ?? 0))}</gIBSUF><gIBSMun>${tag('vDif', '0.00')}${tag('vDevTrib', '0.00')}${tag('vIBSMun', n2(t.vIBSMun ?? 0))}</gIBSMun>${tag('vIBS', n2(t.vIBS))}${tag('vCredPres', '0.00')}${tag('vCredPresCondSus', '0.00')}</gIBS><gCBS>${tag('vDif', '0.00')}${tag('vDevTrib', '0.00')}${tag('vCBS', n2(t.vCBS ?? 0))}${tag('vCredPres', '0.00')}${tag('vCredPresCondSus', '0.00')}</gCBS></IBSCBSTot>` : ''
    const tr = r.transp.transportadora
    const docT = so(tr?.documento)
    const transporta = tr && (tr.nome || docT) ? `<transporta>${docT.length === 14 ? tag('CNPJ', docT) : docT.length === 11 ? tag('CPF', docT) : ''}${tag('xNome', tr.nome)}${tag('IE', so(tr.ie))}${tag('xEnder', tr.endereco)}${tag('xMun', tr.municipio)}${tag('UF', (tr.uf ?? '').toUpperCase())}</transporta>` : ''
    const vo = r.transp.volumes
    const vol = vo && (vo.quantidade || vo.pesoLiquido || vo.pesoBruto) ? `<vol>${vo.quantidade ? tag('qVol', vo.quantidade) : ''}${vo.pesoLiquido ? tag('pesoL', vo.pesoLiquido.toFixed(3)) : ''}${vo.pesoBruto ? tag('pesoB', vo.pesoBruto.toFixed(3)) : ''}</vol>` : ''
    const transp = `<transp>${tag('modFrete', r.transp.modFrete)}${transporta}${vol}</transp>`
    const cobr = r.cobr ? `<cobr><fat>${tag('nFat', r.cobr.nFat)}${tag('vOrig', n2(r.cobr.vOrig))}${tag('vDesc', n2(r.cobr.vDesc))}${tag('vLiq', n2(r.cobr.vLiq))}</fat>${r.cobr.dup.map((x) => `<dup>${tag('nDup', x.nDup)}${tag('dVenc', x.dVenc)}${tag('vDup', n2(x.vDup))}</dup>`).join('')}</cobr>` : ''
    const pag = `<pag>${r.pag.detPag.map((x) => `<detPag>${tag('indPag', x.indPag)}${tag('tPag', x.tPag)}${tag('xPag', x.xPag)}${tag('vPag', n2(x.vPag))}</detPag>`).join('')}</pag>`
    const infAdic = r.infCpl ? `<infAdic>${tag('infCpl', r.infCpl)}</infAdic>` : ''
    const xml = `<?xml version="1.0" encoding="UTF-8"?><NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00" Id="NFe${chave}"><ide>${ide}</ide>${emit}${dest}${det}<total>${icmsTot}${ibsTot}</total>${transp}${cobr}${pag}${infAdic}</infNFe></NFe>`
    return { ok: true, xml, chave }
}
