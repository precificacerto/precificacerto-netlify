/**
 * NF-e FICTÍCIAS para os testes do estoque (nenhum dado de cliente: CNPJs, nomes e códigos inventados; a chave tem o dígito verificador certo
 * para passar a conferência da leitura).
 */
import { digitoDaChave } from '@/utils/estoque/nfe'

export type ItemFicticio = {
    codigo: string; descricao?: string; unidade?: string; quantidade: number; valorProduto: number; ncm?: string
    frete?: number; desconto?: number; outras?: number; seguro?: number
    icms?: { cst?: string; csosn?: string; valor?: number; credSn?: number; st?: number }
    ipi?: { cst: string; valor?: number }
    pis?: { cst: string; valor?: number }
    cofins?: { cst: string; valor?: number }
    /** O IBS e o CBS destacados (grupo IBSCBS/gIBSCBS; o vCBS dentro de gCBS). */
    ibscbs?: { ibs: number; cbs: number }
    /** O Imposto Seletivo (grupo IS/vIS). */
    impostoSeletivo?: number
}

export function chaveFicticia(cnpj: string, numero: number, serie = 1): string {
    const sem = `3526 12${cnpj}55${String(serie).padStart(3, '0')}${String(numero).padStart(9, '0')}1${String(numero).padStart(8, '0')}`.replace(/\s/g, '')
    return sem + digitoDaChave(sem)
}

/** O pagamento fictício: `pag` (detPag) e `cobr` (fat e dup); omitido = a nota não traz o grupo. `leiaute310`: `pag` repetido, sem `detPag`. */
export type PagamentoFicticio = {
    pag?: Array<{ tPag: string; vPag?: number; indPag?: string }>
    fatura?: { nFat?: string; vOrig?: number; vDesc?: number; vLiq?: number }
    duplicatas?: Array<{ nDup?: string; dVenc: string; vDup: number }>
    leiaute310?: boolean
}

function grupoDoPagamento(p: PagamentoFicticio | undefined): { cobr: string; pag: string } {
    if (!p) return { cobr: '', pag: '' }
    const n = (tag: string, v?: number) => (v !== undefined ? `<${tag}>${v.toFixed(2)}</${tag}>` : '')
    const t = (tag: string, v?: string) => (v !== undefined ? `<${tag}>${v}</${tag}>` : '')
    const fat = p.fatura ? `<fat>${t('nFat', p.fatura.nFat)}${n('vOrig', p.fatura.vOrig)}${n('vDesc', p.fatura.vDesc)}${n('vLiq', p.fatura.vLiq)}</fat>` : ''
    const dups = (p.duplicatas ?? []).map((d) => `<dup>${t('nDup', d.nDup)}<dVenc>${d.dVenc}</dVenc><vDup>${d.vDup.toFixed(2)}</vDup></dup>`).join('')
    const cobr = fat || dups ? `<cobr>${fat}${dups}</cobr>` : ''
    const det = (x: { tPag: string; vPag?: number; indPag?: string }) => `${t('indPag', x.indPag)}<tPag>${x.tPag}</tPag>${n('vPag', x.vPag)}`
    const pag = !p.pag ? '' : p.leiaute310 ? p.pag.map((x) => `<pag>${det(x)}</pag>`).join('') : `<pag>${p.pag.map((x) => `<detPag>${det(x)}</detPag>`).join('')}</pag>`
    return { cobr, pag }
}

export function nfeFicticia(o: { cnpj?: string; numero?: number; serie?: number; data?: string; destinatario?: string; modelo?: string; protocolo?: boolean; assinada?: boolean; itens: ItemFicticio[]; chave?: string; valorTotal?: number | null; pagamento?: PagamentoFicticio
    /** Os totais do ICMSTot além do vNF (vProd, vICMS, vPIS, vCOFINS, vIPI); omitido = a nota não os traz. */
    totais?: Partial<Record<'vProd' | 'vICMS' | 'vPIS' | 'vCOFINS' | 'vIPI', number>> }): string {
    const cnpj = o.cnpj ?? '11111111000191'
    const numero = o.numero ?? 123
    const chave = o.chave ?? chaveFicticia(cnpj, numero, o.serie ?? 1)
    const det = o.itens.map((it, i) => {
        const icms = it.icms ?? { cst: '00', valor: 0 }
        const grupoIcms = icms.csosn
            ? `<ICMSSN${icms.csosn}><orig>0</orig><CSOSN>${icms.csosn}</CSOSN>${icms.credSn !== undefined ? `<pCredSN>2.50</pCredSN><vCredICMSSN>${icms.credSn.toFixed(2)}</vCredICMSSN>` : ''}</ICMSSN${icms.csosn}>`
            : `<ICMS${icms.cst}><orig>0</orig><CST>${icms.cst}</CST>${icms.valor !== undefined ? `<vBC>${it.valorProduto.toFixed(2)}</vBC><pICMS>12.00</pICMS><vICMS>${icms.valor.toFixed(2)}</vICMS>` : ''}${icms.st !== undefined ? `<vBCST>1.00</vBCST><vICMSST>${icms.st.toFixed(2)}</vICMSST>` : ''}</ICMS${icms.cst}>`
        const ipi = it.ipi ? `<IPI><cEnq>999</cEnq><IPITrib><CST>${it.ipi.cst}</CST>${it.ipi.valor !== undefined ? `<vBC>${it.valorProduto.toFixed(2)}</vBC><pIPI>5.00</pIPI><vIPI>${it.ipi.valor.toFixed(2)}</vIPI>` : ''}</IPITrib></IPI>` : ''
        const pis = it.pis ? `<PIS><PISAliq><CST>${it.pis.cst}</CST>${it.pis.valor !== undefined ? `<vBC>1</vBC><pPIS>1.65</pPIS><vPIS>${it.pis.valor.toFixed(2)}</vPIS>` : ''}</PISAliq></PIS>` : ''
        const cofins = it.cofins ? `<COFINS><COFINSAliq><CST>${it.cofins.cst}</CST>${it.cofins.valor !== undefined ? `<vBC>1</vBC><pCOFINS>7.60</pCOFINS><vCOFINS>${it.cofins.valor.toFixed(2)}</vCOFINS>` : ''}</COFINSAliq></COFINS>` : ''
        const opc = (tag: string, v?: number) => (v !== undefined ? `<${tag}>${v.toFixed(2)}</${tag}>` : '')
        return `<det nItem="${i + 1}"><prod><cProd>${it.codigo}</cProd><cEAN>SEM GTIN</cEAN><xProd>${it.descricao ?? `ITEM FICTICIO ${it.codigo}`}</xProd><NCM>${it.ncm ?? '76042990'}</NCM><CFOP>6101</CFOP>`
            + `<uCom>${it.unidade ?? 'BR'}</uCom><qCom>${it.quantidade.toFixed(4)}</qCom><vUnCom>${(it.valorProduto / it.quantidade).toFixed(10)}</vUnCom><vProd>${it.valorProduto.toFixed(2)}</vProd>`
            + `${opc('vFrete', it.frete)}${opc('vSeg', it.seguro)}${opc('vDesc', it.desconto)}${opc('vOutro', it.outras)}</prod>`
            + `<imposto><ICMS>${grupoIcms}</ICMS>${ipi}${pis}${cofins}`
            + `${it.impostoSeletivo !== undefined ? `<IS><CSTIS>000</CSTIS><vIS>${it.impostoSeletivo.toFixed(2)}</vIS></IS>` : ''}`
            + `${it.ibscbs ? `<IBSCBS><CST>000</CST><gIBSCBS><vBC>${it.valorProduto.toFixed(2)}</vBC><vIBS>${it.ibscbs.ibs.toFixed(2)}</vIBS><gCBS><pCBS>0.90</pCBS><vCBS>${it.ibscbs.cbs.toFixed(2)}</vCBS></gCBS></gIBSCBS></IBSCBS>` : ''}`
            + `</imposto></det>`
    }).join('')
    const nfe = `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00" Id="NFe${chave}"><ide><cUF>35</cUF><mod>${o.modelo ?? '55'}</mod><serie>${o.serie ?? 1}</serie><nNF>${numero}</nNF>`
        + `<dhEmi>${o.data ?? '2026-12-01'}T10:00:00-03:00</dhEmi></ide><emit><CNPJ>${cnpj}</CNPJ><xNome>FORNECEDOR FICTICIO &amp; FILHOS LTDA</xNome><enderEmit><UF>SP</UF></enderEmit></emit>`
        + `<dest><CNPJ>${o.destinatario ?? '99999999000191'}</CNPJ></dest>${det}<total><ICMSTot>${Object.entries(o.totais ?? {}).map(([k, v]) => `<${k}>${(v as number).toFixed(2)}</${k}>`).join('')}${o.valorTotal === null ? '' : `<vNF>${(o.valorTotal ?? 1).toFixed(2)}</vNF>`}</ICMSTot></total>`
        + `${grupoDoPagamento(o.pagamento).cobr}${grupoDoPagamento(o.pagamento).pag}</infNFe>`
        + `${o.assinada === false ? '' : '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo/></Signature>'}</NFe>`
    if (o.protocolo === false) return `<?xml version="1.0" encoding="UTF-8"?>${nfe}`
    return `<?xml version="1.0" encoding="UTF-8"?><nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">${nfe}<protNFe><infProt><chNFe>${chave}</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>`
}
