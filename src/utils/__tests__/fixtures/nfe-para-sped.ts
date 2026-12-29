/**
 * NF-e FICTÍCIAS COMPLETAS para o Bloco C do SPED (nenhum dado de cliente: CNPJs de exemplo com dígito válido, nomes e códigos inventados): o
 * emitente com IE e endereço (o 0150), a origem e o CST de cada item, a modalidade do frete e o pagamento. A chave tem o dígito certo.
 */
import { digitoDaChave } from '@/utils/estoque/nfe'

export type ItemDaNotaFicticia = {
    codigo: string; descricao: string; unidade: string; quantidade: number; valorProduto: number; cfop: string; desconto?: number; frete?: number
    icms: { orig: string; cst: string; bc?: number; aliq?: number; valor?: number } | { orig: string; csosn: string }
    ipi?: { cst: string; valor: number }
    st?: number
}

export function chaveDaNota(cnpj: string, numero: number, serie = 1, uf = '35', aamm = '2611'): string {
    const sem = `${uf}${aamm}${cnpj}55${String(serie).padStart(3, '0')}${String(numero).padStart(9, '0')}1${String(numero).padStart(8, '0')}`
    return sem + digitoDaChave(sem)
}

export function notaParaSped(o: { cnpj: string; nome: string; ie: string; uf: string; cMun: string; numero: number; data: string; modFrete: string; aPrazo: boolean; itens: ItemDaNotaFicticia[]; vNF: number }): string {
    const chave = chaveDaNota(o.cnpj, o.numero, 1, o.uf === 'SP' ? '35' : '41')
    const f = (v: number) => v.toFixed(2)
    const det = o.itens.map((it, i) => {
        const icms = 'csosn' in it.icms
            ? `<ICMSSN${it.icms.csosn}><orig>${it.icms.orig}</orig><CSOSN>${it.icms.csosn}</CSOSN></ICMSSN${it.icms.csosn}>`
            : `<ICMS${it.icms.cst}><orig>${it.icms.orig}</orig><CST>${it.icms.cst}</CST>${it.icms.bc !== undefined ? `<modBC>3</modBC><vBC>${f(it.icms.bc)}</vBC><pICMS>${f(it.icms.aliq as number)}</pICMS><vICMS>${f(it.icms.valor as number)}</vICMS>` : ''}${it.st !== undefined ? `<vBCST>1.00</vBCST><vICMSST>${f(it.st)}</vICMSST>` : ''}</ICMS${it.icms.cst}>`
        const ipi = it.ipi ? `<IPI><cEnq>999</cEnq><IPITrib><CST>${it.ipi.cst}</CST><vBC>${f(it.valorProduto)}</vBC><pIPI>5.00</pIPI><vIPI>${f(it.ipi.valor)}</vIPI></IPITrib></IPI>` : ''
        return `<det nItem="${i + 1}"><prod><cProd>${it.codigo}</cProd><cEAN>SEM GTIN</cEAN><xProd>${it.descricao}</xProd><NCM>76042990</NCM><CFOP>${it.cfop}</CFOP><uCom>${it.unidade}</uCom>`
            + `<qCom>${it.quantidade.toFixed(4)}</qCom><vUnCom>${(it.valorProduto / it.quantidade).toFixed(10)}</vUnCom><vProd>${f(it.valorProduto)}</vProd>`
            + `${it.frete !== undefined ? `<vFrete>${f(it.frete)}</vFrete>` : ''}${it.desconto !== undefined ? `<vDesc>${f(it.desconto)}</vDesc>` : ''}</prod>`
            + `<imposto><ICMS>${icms}</ICMS>${ipi}</imposto></det>`
    }).join('')
    const pag = o.aPrazo ? `<cobr><dup><nDup>001</nDup><dVenc>2026-12-20</dVenc><vDup>${f(o.vNF)}</vDup></dup></cobr><pag><detPag><indPag>1</indPag><tPag>15</tPag><vPag>${f(o.vNF)}</vPag></detPag></pag>`
        : `<pag><detPag><indPag>0</indPag><tPag>17</tPag><vPag>${f(o.vNF)}</vPag></detPag></pag>`
    const nfe = `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00" Id="NFe${chave}"><ide><cUF>35</cUF><mod>55</mod><serie>1</serie><nNF>${o.numero}</nNF>`
        + `<dhEmi>${o.data}T10:00:00-03:00</dhEmi></ide><emit><CNPJ>${o.cnpj}</CNPJ><xNome>${o.nome}</xNome><enderEmit><xLgr>Rua Ficticia</xLgr><nro>100</nro><xBairro>Distrito Industrial</xBairro>`
        + `<cMun>${o.cMun}</cMun><UF>${o.uf}</UF></enderEmit><IE>${o.ie}</IE></emit><dest><CNPJ>11222333000181</CNPJ></dest>${det}`
        + `<total><ICMSTot><vNF>${f(o.vNF)}</vNF></ICMSTot></total><transp><modFrete>${o.modFrete}</modFrete></transp>${pag}</infNFe></NFe>`
    return `<?xml version="1.0" encoding="UTF-8"?><nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">${nfe}<protNFe><infProt><chNFe>${chave}</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>`
}

/**
 * A NF-e de SAÍDA fictícia emitida pela empresa (o XML que o outro emissor guarda depois da SEFAZ): tpNF 1, o destinatário com o endereço e a
 * IE, cada item com o ICMS e o IPI. `emitente` muda o CNPJ do emitente (o caso da nota de outro emitente).
 */
export function notaDeSaidaXml(o: {
    emitente?: string; numero: number; data: string; saida?: string; destCnpj: string; destNome: string; destIe: string; destUf: string; destMun: string; modFrete: string; aPrazo: boolean
    /** `codigo` (cProd) e `unidade` (uCom): sem eles, J-<n> e UN. */
    itens: Array<{ descricao: string; cfop: string; quantidade: number; valorProduto: number; cst: string; bc: number; aliq: number; icms: number; ipi?: { cst: string; bc: number; valor: number }; st?: number; codigo?: string; unidade?: string }>
    vNF: number; tpNF?: string; finNFe?: string; difal?: number; autorizada?: boolean
}): string {
    const cnpj = o.emitente ?? '11222333000181'
    const chave = chaveDaNota(cnpj, o.numero, 1, '35', `${o.data.slice(2, 4)}${o.data.slice(5, 7)}`)
    const f = (v: number) => v.toFixed(2)
    const det = o.itens.map((it, i) => `<det nItem="${i + 1}"><prod><cProd>${it.codigo ?? `J-${i + 1}`}</cProd><cEAN>SEM GTIN</cEAN><xProd>${it.descricao}</xProd><NCM>76101000</NCM><CFOP>${it.cfop}</CFOP>`
        + `<uCom>${it.unidade ?? 'UN'}</uCom><qCom>${it.quantidade.toFixed(4)}</qCom><vUnCom>${(it.valorProduto / it.quantidade).toFixed(10)}</vUnCom><vProd>${f(it.valorProduto)}</vProd></prod>`
        + `<imposto><ICMS><ICMS${it.cst}><orig>0</orig><CST>${it.cst}</CST><modBC>3</modBC><vBC>${f(it.bc)}</vBC><pICMS>${f(it.aliq)}</pICMS><vICMS>${f(it.icms)}</vICMS>`
        + `${it.st !== undefined ? `<vBCST>${f(it.bc)}</vBCST><vICMSST>${f(it.st)}</vICMSST>` : ''}</ICMS${it.cst}></ICMS>`
        + `${it.ipi ? `<IPI><cEnq>999</cEnq><IPITrib><CST>${it.ipi.cst}</CST><vBC>${f(it.ipi.bc)}</vBC><pIPI>5.00</pIPI><vIPI>${f(it.ipi.valor)}</vIPI></IPITrib></IPI>` : ''}</imposto></det>`).join('')
    const pag = o.aPrazo ? `<cobr><dup><nDup>001</nDup><dVenc>2026-12-20</dVenc><vDup>${f(o.vNF)}</vDup></dup></cobr><pag><detPag><indPag>1</indPag><tPag>15</tPag><vPag>${f(o.vNF)}</vPag></detPag></pag>`
        : `<pag><detPag><indPag>0</indPag><tPag>17</tPag><vPag>${f(o.vNF)}</vPag></detPag></pag>`
    const vProd = o.itens.reduce((s, i) => s + i.valorProduto, 0)
    const nfe = `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00" Id="NFe${chave}"><ide><cUF>35</cUF><natOp>VENDA</natOp><mod>55</mod><serie>1</serie><nNF>${o.numero}</nNF>`
        + `<dhEmi>${o.data}T10:00:00-03:00</dhEmi>${o.saida ? `<dhSaiEnt>${o.saida}T10:00:00-03:00</dhSaiEnt>` : ''}<tpNF>${o.tpNF ?? '1'}</tpNF><finNFe>${o.finNFe ?? '1'}</finNFe></ide>`
        + `<emit><CNPJ>${cnpj}</CNPJ><xNome>ESQUADRIAS FICTICIAS LTDA</xNome><enderEmit><xLgr>Avenida Exemplo</xLgr><nro>1000</nro><xBairro>Centro</xBairro><cMun>3550308</cMun><UF>SP</UF></enderEmit><IE>110042490114</IE></emit>`
        + `<dest><CNPJ>${o.destCnpj}</CNPJ><xNome>${o.destNome}</xNome><enderDest><xLgr>Rua do Cliente</xLgr><nro>50</nro><xBairro>Centro</xBairro><cMun>${o.destMun}</cMun><UF>${o.destUf}</UF><cPais>1058</cPais></enderDest><indIEDest>1</indIEDest><IE>${o.destIe}</IE></dest>`
        + `${det}<total><ICMSTot><vProd>${f(vProd)}</vProd><vNF>${f(o.vNF)}</vNF>${o.difal ? `<vICMSUFDest>${f(o.difal)}</vICMSUFDest>` : ''}</ICMSTot></total><transp><modFrete>${o.modFrete}</modFrete></transp>${pag}</infNFe></NFe>`
    const prot = o.autorizada === false ? '' : `<protNFe><infProt><chNFe>${chave}</chNFe><cStat>100</cStat></infProt></protNFe>`
    return `<?xml version="1.0" encoding="UTF-8"?><nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">${nfe}${prot}</nfeProc>`
}
