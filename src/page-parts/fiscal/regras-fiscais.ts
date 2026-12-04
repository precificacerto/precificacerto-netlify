/**
 * Regras fiscais puras da DEMONSTRAÇÃO do Fiscal (03/12/2026). Nada grava. Testadas em `fiscal-demonstracao.test.ts`.
 *
 * O formato de saída é o LEIAUTE OFICIAL da NF-e (as tags do Manual de Orientação do Contribuinte: ide, emit, dest, entrega, det/prod/imposto,
 * total, transp, cobr, pag, infAdic, autXML, infRespTec). O provedor de emissão (Focus NFe, NFE.io, PlugNotas…) recebe isso por um adaptador
 * — trocar de provedor é trocar o adaptador, não o sistema (`ESPEC_Menu_Fiscal_Demonstracao.md`).
 */

const r2 = (v: number) => Math.round(v * 100) / 100

// ── Operações ────────────────────────────────────────────────────────────────────────────

export type ChaveDaOperacao = 'venda_producao' | 'revenda' | 'entrega_futura_faturamento' | 'entrega_futura_remessa' | 'devolucao_compra' | 'complementar'
export type Operacao = { chave: ChaveDaOperacao; rotulo: string; natOp: string; cfopInterno: string; cfopInterestadual: string; finNFe: 1 | 2 | 3 | 4; exigeReferencia: boolean; movimentaEstoque: boolean; geraFinanceiro: boolean }

/** finNFe: 1 normal, 2 complementar, 3 ajuste, 4 devolução. */
export const OPERACOES: Operacao[] = [
    { chave: 'venda_producao', rotulo: 'Venda de produção do estabelecimento', natOp: 'VENDA DE PRODUCAO DO ESTABELECIMENTO', cfopInterno: '5101', cfopInterestadual: '6101', finNFe: 1, exigeReferencia: false, movimentaEstoque: true, geraFinanceiro: true },
    { chave: 'revenda', rotulo: 'Revenda de mercadoria de terceiros', natOp: 'VENDA DE MERCADORIA ADQUIRIDA DE TERCEIROS', cfopInterno: '5102', cfopInterestadual: '6102', finNFe: 1, exigeReferencia: false, movimentaEstoque: true, geraFinanceiro: true },
    { chave: 'entrega_futura_faturamento', rotulo: 'Entrega futura — faturamento antecipado', natOp: 'SIMPLES FATURAMENTO DECORRENTE DE VENDA PARA ENTREGA FUTURA', cfopInterno: '5922', cfopInterestadual: '6922', finNFe: 1, exigeReferencia: false, movimentaEstoque: false, geraFinanceiro: true },
    { chave: 'entrega_futura_remessa', rotulo: 'Entrega futura — remessa da mercadoria', natOp: 'VENDA DE PRODUCAO ORIGINADA DE ENCOMENDA PARA ENTREGA FUTURA', cfopInterno: '5116', cfopInterestadual: '6116', finNFe: 1, exigeReferencia: true, movimentaEstoque: true, geraFinanceiro: false },
    { chave: 'devolucao_compra', rotulo: 'Devolução de compra para industrialização', natOp: 'DEVOLUCAO DE COMPRA PARA INDUSTRIALIZACAO', cfopInterno: '5201', cfopInterestadual: '6201', finNFe: 4, exigeReferencia: true, movimentaEstoque: true, geraFinanceiro: false },
    { chave: 'complementar', rotulo: 'Nota complementar (valor ou imposto)', natOp: 'NOTA FISCAL COMPLEMENTAR', cfopInterno: '5101', cfopInterestadual: '6101', finNFe: 2, exigeReferencia: true, movimentaEstoque: false, geraFinanceiro: true },
]

/** CFOP pela operação e pelas UFs: mesma UF → interno (5xxx); outra → interestadual (6xxx). Sem UF do destinatário → nulo (pendência). */
export function cfopDaOperacao(op: Operacao, ufEmitente: string, ufDestino: string | null | undefined): string | null {
    if (!ufDestino) return null
    return ufEmitente.toUpperCase() === ufDestino.toUpperCase() ? op.cfopInterno : op.cfopInterestadual
}

/** idDest: 1 interna, 2 interestadual, 3 exterior. */
export const idDest = (ufEmitente: string, ufDestino: string) => (ufDestino === 'EX' ? 3 : ufEmitente === ufDestino ? 1 : 2)

// ── Impostos ─────────────────────────────────────────────────────────────────────────────

/** Uma linha das regras tributárias: NCM × UF de destino × tipo de cliente × operação → impostos. Editável na Configuração fiscal. */
export type RegraTributaria = {
    id: string; ncm: string; ufDestino: string; tipoCliente: 'contribuinte' | 'nao_contribuinte' | 'qualquer'; operacao: ChaveDaOperacao | 'qualquer'
    cstIcms: string; icmsPct: number; reducaoBasePct: number; mvaPct: number; fcpPct: number; icmsInternoDestinoPct: number
    cstIpi: string; ipiPct: number; cstPisCofins: string; pisPct: number; cofinsPct: number
    cstIbsCbs: string; cClassTrib: string; cbsPct: number; ibsUfPct: number; ibsMunPct: number; cBenef: string
}

/** O ponto de partida das regras (lido do WVetro em 02/12/2026 + as notas reais da Kumer): o contador revisa e a empresa edita. */
export const REGRAS_INICIAIS: RegraTributaria[] = [
    { id: 'pvc-rs', ncm: '39252000', ufDestino: 'RS', tipoCliente: 'qualquer', operacao: 'qualquer', cstIcms: '00', icmsPct: 17, reducaoBasePct: 0, mvaPct: 0, fcpPct: 0, icmsInternoDestinoPct: 17, cstIpi: '53', ipiPct: 0, cstPisCofins: '01', pisPct: 1.65, cofinsPct: 7.6, cstIbsCbs: '000', cClassTrib: '', cbsPct: 0.9, ibsUfPct: 0.1, ibsMunPct: 0, cBenef: '' },
    { id: 'pvc-sc-nc', ncm: '39252000', ufDestino: 'SC', tipoCliente: 'nao_contribuinte', operacao: 'qualquer', cstIcms: '00', icmsPct: 12, reducaoBasePct: 0, mvaPct: 0, fcpPct: 0, icmsInternoDestinoPct: 17, cstIpi: '53', ipiPct: 0, cstPisCofins: '01', pisPct: 1.65, cofinsPct: 7.6, cstIbsCbs: '000', cClassTrib: '', cbsPct: 0.9, ibsUfPct: 0.1, ibsMunPct: 0, cBenef: '' },
    { id: 'alu-rs', ncm: '76101000', ufDestino: 'RS', tipoCliente: 'qualquer', operacao: 'qualquer', cstIcms: '00', icmsPct: 17, reducaoBasePct: 0, mvaPct: 0, fcpPct: 0, icmsInternoDestinoPct: 17, cstIpi: '53', ipiPct: 0, cstPisCofins: '01', pisPct: 1.65, cofinsPct: 7.6, cstIbsCbs: '000', cClassTrib: '', cbsPct: 0.9, ibsUfPct: 0.1, ibsMunPct: 0, cBenef: '' },
]

/** A regra que vale: a mais específica (NCM e UF iguais; tipo de cliente e operação exatos vencem o "qualquer"). Nula → pendência nomeada. */
export function regraDaLinha(regras: RegraTributaria[], ncm: string | null, ufDestino: string | null, tipoCliente: 'contribuinte' | 'nao_contribuinte', op: ChaveDaOperacao): RegraTributaria | null {
    if (!ncm || !ufDestino) return null
    const candidatas = regras.filter((r) => r.ncm === ncm && r.ufDestino === ufDestino && (r.tipoCliente === 'qualquer' || r.tipoCliente === tipoCliente) && (r.operacao === 'qualquer' || r.operacao === op))
    const peso = (r: RegraTributaria) => (r.tipoCliente === 'qualquer' ? 0 : 2) + (r.operacao === 'qualquer' ? 0 : 1)
    return candidatas.sort((a, b) => peso(b) - peso(a))[0] ?? null
}

export type ImpostosCalculados = {
    vBC: number; vICMS: number; vFCP: number; vICMSUFDest: number; vIPI: number; vBCPisCofins: number; vPIS: number; vCOFINS: number
    vBCIbsCbs: number; vCBS: number; vIBSUF: number; vIBSMun: number
}

/**
 * Os impostos de uma linha pela regra (regime normal). ICMS com redução de base; DIFAL (vICMSUFDest) só para não contribuinte em outra UF:
 * (interna do destino − interestadual) × base. PIS/COFINS e IBS/CBS sobre (valor − ICMS): o IBS/CBS conferido nas notas reais; a exclusão
 * do ICMS da base do PIS/COFINS fica A CONFIRMAR com o contador. Simples Nacional: sem destaque (zeros). Pura; testada.
 */
export function calcularImpostos(valor: number, regra: RegraTributaria, opts: { simples: boolean; interestadualNaoContribuinte: boolean }): ImpostosCalculados {
    const zero: ImpostosCalculados = { vBC: 0, vICMS: 0, vFCP: 0, vICMSUFDest: 0, vIPI: 0, vBCPisCofins: 0, vPIS: 0, vCOFINS: 0, vBCIbsCbs: 0, vCBS: 0, vIBSUF: 0, vIBSMun: 0 }
    if (opts.simples) return zero
    const vBC = r2(valor * (1 - regra.reducaoBasePct / 100))
    const vICMS = r2(vBC * regra.icmsPct / 100)
    const vFCP = r2(vBC * regra.fcpPct / 100)
    const vICMSUFDest = opts.interestadualNaoContribuinte ? r2(vBC * Math.max(0, regra.icmsInternoDestinoPct - regra.icmsPct) / 100) : 0
    const vIPI = r2(valor * regra.ipiPct / 100)
    const vBCPisCofins = r2(valor - vICMS)
    const vBCIbsCbs = r2(valor - vICMS)
    return {
        vBC, vICMS, vFCP, vICMSUFDest, vIPI, vBCPisCofins,
        vPIS: r2(vBCPisCofins * regra.pisPct / 100), vCOFINS: r2(vBCPisCofins * regra.cofinsPct / 100),
        vBCIbsCbs, vCBS: r2(vBCIbsCbs * regra.cbsPct / 100), vIBSUF: r2(vBCIbsCbs * regra.ibsUfPct / 100), vIBSMun: r2(vBCIbsCbs * regra.ibsMunPct / 100),
    }
}

// ── Pagamento ────────────────────────────────────────────────────────────────────────────

/** tPag do leiaute. */
export const FORMAS_DE_PAGAMENTO = [
    { tPag: '01', rotulo: 'Dinheiro' }, { tPag: '03', rotulo: 'Cartão de crédito' }, { tPag: '04', rotulo: 'Cartão de débito' },
    { tPag: '15', rotulo: 'Boleto bancário' }, { tPag: '16', rotulo: 'Depósito bancário' }, { tPag: '17', rotulo: 'PIX' }, { tPag: '90', rotulo: 'Sem pagamento' }, { tPag: '99', rotulo: 'Outros' },
]

export type Duplicata = { nDup: string; dVenc: string; vDup: number }
/** Parcelas iguais a cada 30 dias a partir do primeiro vencimento; os centavos que sobram vão na última (a soma fecha com o total). Pura; testada. */
export function gerarDuplicatas(total: number, parcelas: number, primeiroVencimento: string): Duplicata[] {
    if (parcelas < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(primeiroVencimento)) return []
    const base = Math.floor((total / parcelas) * 100) / 100
    const d0 = new Date(`${primeiroVencimento}T12:00:00Z`)
    return Array.from({ length: parcelas }, (_, i) => {
        const d = new Date(d0); d.setUTCDate(d.getUTCDate() + 30 * i)
        const v = i === parcelas - 1 ? r2(total - base * (parcelas - 1)) : base
        return { nDup: String(i + 1).padStart(3, '0'), dVenc: d.toISOString().slice(0, 10), vDup: v }
    })
}

// ── A nota no leiaute ────────────────────────────────────────────────────────────────────

export type EmitenteDaNota = { cnpj: string; nome: string; ie: string; crt: 1 | 2 | 3 | 4; uf: string; serie: number }
export type DestinatarioDaNota = {
    cpfCnpj: string; nome: string; indIEDest: 1 | 2 | 9; ie: string | null; email: string | null
    xLgr: string; nro: string; xBairro: string; cMun: string | null; xMun: string; uf: string; cep: string
}
export type ItemDaNota = { cProd: string; xProd: string; ncm: string | null; cest: string | null; cfop: string; qCom: number; vUnCom: number; vProd: number; orig: number; regra: RegraTributaria | null; impostos: ImpostosCalculados }
export type ResponsavelTecnico = { cnpj: string; xContato: string; email: string; fone: string }

/** Monta a NF-e no leiaute (objeto com as tags oficiais). Só monta: quem valida as pendências é `pendenciasDaNota`. Pura; testada. */
export function montarNfe(args: {
    emitente: EmitenteDaNota; destinatario: DestinatarioDaNota; operacao: Operacao; consumidorFinal: boolean; indPres: number
    itens: ItemDaNota[]; entrega: { xLgr: string; xMun: string; uf: string } | null; modFrete: 0 | 1 | 9; veiculo: { placa: string; uf: string } | null
    volumes: { qVol: number; pesoB: number; pesoL: number } | null; tPag: string; duplicatas: Duplicata[]; infCpl: string[]
    refNFe: string | null; autXML: string[]; respTec: ResponsavelTecnico | null; simples: boolean; csosn?: string
}) {
    const a = args
    const soma = (f: (i: ItemDaNota) => number) => r2(a.itens.reduce((s, i) => s + f(i), 0))
    const vProd = soma((i) => i.vProd)
    const vIPI = soma((i) => i.impostos.vIPI)
    const vNF = r2(vProd + vIPI)
    return {
        ide: {
            natOp: a.operacao.natOp, mod: 55, serie: a.emitente.serie, tpNF: 1, idDest: idDest(a.emitente.uf, a.destinatario.uf), finNFe: a.operacao.finNFe,
            indFinal: a.consumidorFinal ? 1 : 0, indPres: a.indPres, ...(a.refNFe ? { NFref: [{ refNFe: a.refNFe }] } : {}),
        },
        emit: { CNPJ: a.emitente.cnpj.replace(/\D/g, ''), xNome: a.emitente.nome, IE: a.emitente.ie, CRT: a.emitente.crt },
        dest: {
            [a.destinatario.cpfCnpj.replace(/\D/g, '').length === 14 ? 'CNPJ' : 'CPF']: a.destinatario.cpfCnpj.replace(/\D/g, ''), xNome: a.destinatario.nome,
            indIEDest: a.destinatario.indIEDest, ...(a.destinatario.indIEDest === 1 && a.destinatario.ie ? { IE: a.destinatario.ie } : {}),
            enderDest: { xLgr: a.destinatario.xLgr, nro: a.destinatario.nro, xBairro: a.destinatario.xBairro, cMun: a.destinatario.cMun, xMun: a.destinatario.xMun, UF: a.destinatario.uf, CEP: a.destinatario.cep.replace(/\D/g, ''), cPais: 1058 },
            ...(a.destinatario.email ? { email: a.destinatario.email } : {}),
        },
        ...(a.entrega ? { entrega: a.entrega } : {}),
        ...(a.autXML.length ? { autXML: a.autXML.map((d) => ({ [d.replace(/\D/g, '').length === 14 ? 'CNPJ' : 'CPF']: d.replace(/\D/g, '') })) } : {}),
        det: a.itens.map((i, n) => ({
            nItem: n + 1,
            prod: { cProd: i.cProd, cEAN: 'SEM GTIN', xProd: i.xProd, NCM: i.ncm, ...(i.cest ? { CEST: i.cest } : {}), CFOP: i.cfop, uCom: 'UN', qCom: i.qCom, vUnCom: i.vUnCom, vProd: i.vProd, cEANTrib: 'SEM GTIN', uTrib: 'UN', qTrib: i.qCom, vUnTrib: i.vUnCom, indTot: 1 },
            imposto: a.simples
                ? { ICMSSN: { orig: i.orig, CSOSN: a.csosn ?? null }, PIS: { CST: '49' }, COFINS: { CST: '49' } }
                : {
                    ICMS: { orig: i.orig, CST: i.regra?.cstIcms ?? null, modBC: 3, vBC: i.impostos.vBC, pICMS: i.regra?.icmsPct ?? null, vICMS: i.impostos.vICMS, ...(i.impostos.vFCP ? { vFCP: i.impostos.vFCP } : {}) },
                    ...(i.impostos.vICMSUFDest ? { ICMSUFDest: { vBCUFDest: i.impostos.vBC, pICMSUFDest: i.regra?.icmsInternoDestinoPct, pICMSInter: i.regra?.icmsPct, vICMSUFDest: i.impostos.vICMSUFDest } } : {}),
                    IPI: { CST: i.regra?.cstIpi ?? null, vIPI: i.impostos.vIPI },
                    PIS: { CST: i.regra?.cstPisCofins ?? null, vBC: i.impostos.vBCPisCofins, pPIS: i.regra?.pisPct ?? null, vPIS: i.impostos.vPIS },
                    COFINS: { CST: i.regra?.cstPisCofins ?? null, vBC: i.impostos.vBCPisCofins, pCOFINS: i.regra?.cofinsPct ?? null, vCOFINS: i.impostos.vCOFINS },
                    IBSCBS: { CST: i.regra?.cstIbsCbs ?? null, cClassTrib: i.regra?.cClassTrib || null, vBC: i.impostos.vBCIbsCbs, vIBSUF: i.impostos.vIBSUF, vIBSMun: i.impostos.vIBSMun, vCBS: i.impostos.vCBS },
                },
            ...(i.regra?.cBenef ? { cBenef: i.regra.cBenef } : {}),
        })),
        total: { ICMSTot: { vBC: soma((i) => i.impostos.vBC), vICMS: soma((i) => i.impostos.vICMS), vICMSUFDest: soma((i) => i.impostos.vICMSUFDest), vFCP: soma((i) => i.impostos.vFCP), vProd, vIPI, vPIS: soma((i) => i.impostos.vPIS), vCOFINS: soma((i) => i.impostos.vCOFINS), vNF }, IBSCBSTot: { vBCIBSCBS: soma((i) => i.impostos.vBCIbsCbs), vCBS: soma((i) => i.impostos.vCBS), vIBS: soma((i) => i.impostos.vIBSUF + i.impostos.vIBSMun) } },
        transp: { modFrete: a.modFrete, ...(a.veiculo?.placa ? { veicTransp: { placa: a.veiculo.placa.toUpperCase(), UF: a.veiculo.uf } } : {}), ...(a.volumes ? { vol: [{ qVol: a.volumes.qVol, pesoL: a.volumes.pesoL, pesoB: a.volumes.pesoB }] } : {}) },
        ...(a.duplicatas.length ? { cobr: { fat: { nFat: '1', vOrig: vNF, vLiq: vNF }, dup: a.duplicatas } } : {}),
        pag: { detPag: [{ tPag: a.tPag, vPag: a.tPag === '90' ? 0 : vNF }] },
        ...(a.infCpl.length ? { infAdic: { infCpl: a.infCpl.join(' ') } } : {}),
        ...(a.respTec ? { infRespTec: { CNPJ: a.respTec.cnpj.replace(/\D/g, ''), xContato: a.respTec.xContato, email: a.respTec.email, fone: a.respTec.fone.replace(/\D/g, '') } } : {}),
    }
}

/** O que impede a transmissão, nomeado (o agente pergunta; nunca supõe). Pura; testada. */
export function pendenciasDaNota(args: { destinatario: DestinatarioDaNota | null; itens: ItemDaNota[]; operacao: Operacao; refNFe: string | null; respTec: ResponsavelTecnico | null; simples: boolean }): string[] {
    const p: string[] = []
    if (!args.destinatario) p.push('destinatário (cliente fiscal) não escolhido')
    else {
        if (!args.destinatario.cMun) p.push('código IBGE do município do destinatário')
        if (args.destinatario.indIEDest === 1 && !args.destinatario.ie) p.push('IE do destinatário contribuinte')
    }
    args.itens.forEach((i, n) => {
        if (!i.ncm) p.push(`item ${n + 1}: NCM`)
        if (!args.simples && !i.regra) p.push(`item ${n + 1}: regra tributária para NCM ${i.ncm ?? '?'} e a UF de destino`)
        if (!args.simples && i.regra && !i.regra.cClassTrib) p.push(`item ${n + 1}: cClassTrib do IBS/CBS`)
        if (!(i.vProd > 0)) p.push(`item ${n + 1}: valor`)
    })
    if (args.operacao.exigeReferencia && !/^\d{44}$/.test(args.refNFe ?? '')) p.push('chave da nota referenciada (44 dígitos)')
    if (!args.respTec?.cnpj) p.push('responsável técnico (CNPJ da software house)')
    return [...new Set(p)]
}

// ── CT-e de frete (entrada) ──────────────────────────────────────────────────────────────

export type CteLido = { chave: string | null; numero: string; emitente: { cnpj: string; nome: string }; valorPrestacao: number; vICMS: number; cfop: string; remetente: string; destinatario: string }
/** Lê o XML do CT-e (cteProc ou CTe) no navegador. Nulo quando não é CT-e. Pura; testada. */
export function lerXmlDoCte(texto: string): CteLido | null {
    let doc: Document
    try { doc = new DOMParser().parseFromString(texto, 'application/xml') } catch { return null }
    const inf = doc.getElementsByTagName('infCte')[0]
    if (!inf) return null
    const t = (pai: Element | undefined, tag: string) => pai?.getElementsByTagName(tag)[0]?.textContent?.trim() ?? ''
    const id = inf.getAttribute('Id') ?? ''
    const ide = inf.getElementsByTagName('ide')[0]
    const emit = inf.getElementsByTagName('emit')[0]
    const imp = inf.getElementsByTagName('imp')[0]
    return {
        chave: /^CTe\d{44}$/.test(id) ? id.slice(3) : null, numero: t(ide, 'nCT'), cfop: t(ide, 'CFOP'),
        emitente: { cnpj: t(emit, 'CNPJ'), nome: t(emit, 'xNome') },
        valorPrestacao: Number(t(inf.getElementsByTagName('vPrest')[0], 'vTPrest')) || 0, vICMS: Number(t(imp, 'vICMS')) || 0,
        remetente: t(inf.getElementsByTagName('rem')[0], 'xNome'), destinatario: t(inf.getElementsByTagName('dest')[0], 'xNome'),
    }
}

// ── SPED ─────────────────────────────────────────────────────────────────────────────────

/** Os registros da EFD ICMS/IPI e de onde cada um sai no sistema (a geração do TXT lê só a base de documentos fiscais). */
export const REGISTROS_DO_SPED: Array<{ registro: string; o_que: string; origem: string }> = [
    { registro: '0000 / 0005 / 0100', o_que: 'abertura, dados da empresa e do contador', origem: 'Configuração fiscal › Empresas e Contador' },
    { registro: '0150', o_que: 'participantes (clientes e fornecedores)', origem: 'Clientes fiscais e fornecedores das notas de entrada' },
    { registro: '0190 / 0200', o_que: 'unidades e itens (tipologias e componentes, com NCM e tipo de item)', origem: 'Estoque › Produtos (tipologias, tipo 04) e Componentes (tipo 01)' },
    { registro: 'C100 / C170 / C190', o_que: 'notas de entrada e de saída, itens e resumo por CST/CFOP/alíquota', origem: 'Notas fiscais (emitidas e recebidas, finalizadas)' },
    { registro: 'D100 / D190', o_que: 'CT-e de frete', origem: 'Notas fiscais › Entrada › CT-e' },
    { registro: 'E110 / E116', o_que: 'apuração do ICMS e obrigações a recolher', origem: 'Créditos e débitos do período (hoje com a contabilidade)' },
    { registro: 'H005 / H010', o_que: 'inventário', origem: 'Estoque › Componentes (saldo e custo médio na data)' },
    { registro: 'K200 / K230 / K235', o_que: 'estoque escriturado, produção da esquadria e consumo dos insumos', origem: 'Estoque › Movimentações + ficha técnica (relação de barras) da tipologia' },
    { registro: '9900 / 9999', o_que: 'totalizadores e encerramento', origem: 'automático' },
]
