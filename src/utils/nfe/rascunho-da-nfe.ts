/**
 * O RASCUNHO DA NF-e DE SAÍDA (dono do produto, 29/12/2026). A empresa vai contratar uma API de emissão (assina com o A1, transmite à SEFAZ e
 * devolve o XML autorizado e o DANFE); antes disso, a TELA de emissão mora no sistema. Este módulo é PURO: recebe o que o servidor leu e monta
 * o rascunho, com as pendências nomeadas.
 *
 * As regras, e de onde cada uma vem:
 *  - A NOTA NÃO MOVE O ESTOQUE (dono do produto, 31/12/2026, #649). Nada aqui lê ou escreve estoque: a única baixa é a finalização da
 *    produção em Pedidos.
 *  - OS IMPOSTOS SÃO LIDOS DA VENDA, NUNCA RECALCULADOS (`fato-vs-referencia.md`). Base, alíquota e valor de cada tributo vêm de
 *    `sale_items.tax_breakdown` (o que a formação de preço gravou), ao centavo. Quais tributos EXISTEM é a matriz regime × segmento
 *    (`colocacaoVigente`, a mesma da construção: `regime-e-segmento-determinam-a-construcao.md`); tributo que existe e que a venda não gravou
 *    é PENDÊNCIA nomeada, nunca zero (`faltou-dado-recusa-nomeada.md`, `ausente-vs-falso.md`).
 *  - A CLASSIFICAÇÃO (NCM, CST, CSOSN, origem, cClassTrib, enquadramento do IPI) vem do cadastro do produto, CONGELADA no rascunho quando ele
 *    é criado; reler o cadastro é ação explícita da tela.
 *  - CFOP: 5101/6101 para produção própria (produto PRODUZIDO), 5102/6102 para revenda (REVENDA); 5 quando a UF do destinatário é a do
 *    emitente, 6 quando é outra.
 *  - O emitente vem das mesmas fontes que o SPED lê (`coletarDados`): `tenants` (razão social, CNPJ, endereço), `tenant_settings` (regime e IE)
 *    e `sped_configuracao.cod_mun` (IBGE). Série e próximo número: `fiscal_nfe_configuracao`, sem padrão (o número definitivo é da API).
 *
 * Conferido no ORIGINAL em 29/12/2026 (NT 2025.002 v1.62, `NT_2025.002_v1.62_RTC_NF-e_IBS_CBS_IS_261223_1900.pdf`, sha256 31e2a73c…; MOC 7.0
 * Anexo I, sha256 5eb4cf20…; XSD do PL 010i v1.02):
 *  - CRT (leiaute, C21): 1 Simples, 2 Simples com excesso de sublimite, 3 Regime Normal, 4 MEI. SIMPLES_NACIONAL → 1, MEI → 4, Lucro
 *    Real/Presumido/RET → 3. O CRT 2 continua NÃO representável (o regime gravado não o distingue); SIMPLES_HIBRIDO é pendência.
 *  - IBS: UB18-10 e UB37-10 — em 2025 e 2026, pIBSUF 0,1% e pIBSMun 0% (LC 214/2025, art. 343). O IBS único da venda vai inteiro ao `gIBSUF`
 *    e o `gIBSMun` sai 0. De 2027 em diante (0,05% + 0,05%, art. 344) é pendência: o valor gravado não diz quanto é de cada ente.
 *  - vNF: W16-10 soma vProd − vDesc + vST + vFrete + vSeg + vOutro + vII + vIPI…, SEM IBS/CBS. O total "por fora" é o `vNFTot` (W60, 0-1),
 *    obrigatório com o IBSCBSTot só a partir de 29/03/2027 em homologação (W60-05); em 2025 e 2026 o vItem não soma vIBS/vCBS (VB01-10).
 *    O rascunho não preenche o vNFTot (opcional até lá).
 *  - Simples (CRT 1, 2 e 4): "as orientações … serão publicadas em NT futura" (a tributação começa em 2027, art. 348): IBS/CBS gravado na
 *    venda de um emitente do Simples é pendência.
 */
import { colocacaoVigente, type TributoFiscal } from '@/utils/matriz-fiscal'
import { resolveSegmentoDaConstrucao } from '@/utils/despesas-do-segmento'
import type { CalcType } from '@/utils/pricing-engine'
import type { TaxRegime } from '@/types/mrm'
import { CODIGO_DA_UF, crtDoEmitente, faltasDoCliente, faltasDoEmitente, type Crt } from '@/utils/fiscal/emitente-e-destinatario'
import { cfopPorRegra } from '@/utils/fiscal/cfop'
export { CODIGO_DA_UF }
import {
    prepararItem, SEM_OUTRAS_NOTAS, TRIBUTOS_EDITAVEIS,
    type ContextoDaVenda, type EscolhaDoItem, type ItemPreparado, type LinhaDoFaturamento,
} from './faturamento-da-nota'

// ── o que o servidor lê ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type EmitenteLido = {
    razaoSocial: string | null; cnpj: string | null; ie: string | null; regime: string | null; segmento: string | null
    logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; municipio: string | null
    codigoMunicipio: string | null; uf: string | null; cep: string | null; fone: string | null
    /** A resposta explícita do CRT do SIMPLES_HIBRIDO (1 ou 2), `tenant_settings.crt_do_simples_hibrido`. Ausente nos rascunhos anteriores. */
    crtDoSimplesHibrido?: number | null
    /** Inscrição municipal e CNAE (`sped_configuracao.inscricao_municipal`, `tenant_settings.cnae_code`): a nota leva os dois só com a IM. */
    inscricaoMunicipal?: string | null
    cnae?: string | null
}

export type DestinatarioLido = {
    clienteId: string; nome: string | null; documento: string | null; ehPj: boolean | null; ie: string | null
    /** `customers.ind_ie_dest` (1, 2 ou 9); nulo = não informado. */
    indIEDest: number | null; contribuinteIcms: boolean | null; email: string | null
    logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; municipio: string | null
    codigoMunicipio: string | null; uf: string | null; cep: string | null
}

/** Uma linha de tributo como a venda a gravou (`TaxLine`): `rate_pct` é FRAÇÃO (0,085 = 8,5%). */
export type TributoGravado = { type: string; base: number; rate_pct: number; amount: number }

export type ProdutoFiscal = {
    codigo: string | null; nome: string; ncm: string | null; unidade: string | null; tipo: string | null
    origem: number | null; cstIcms: string | null; cstPisCofins: string | null; cstIpi: string | null; ipiEnquadramento: string | null
    cstIbsCbs: string | null; cclassTrib: string | null; cest: string | null; gtin: string | null
    /** De onde veio cada campo da classificação (o produto ou a categoria); ausente nos rascunhos anteriores. */
    origemDosCampos?: Record<string, 'PRODUTO' | 'CATEGORIA' | null>
    /** O nome da categoria (seção) do produto, quando há. */
    categoria?: string | null
}

export type ItemLido = {
    saleItemId: string; productId: string | null; serviceId: string | null; descricaoManual: string | null
    produto: ProdutoFiscal | null
    quantidade: number; valorUnitario: number
    /** `sale_items.discount`, em R$ (a lista de itens da venda subtrai `unit_price × quantity − discount`). */
    desconto: number | null
    /** `sale_items.freight_allocated_value` (a parcela do frete congelada no rateio, R21). */
    frete: number | null
    /** `sale_items.accessories_allocated_value`: seguro e despesas acessórias rateados, que vão a vOutro. */
    outras: number | null
    /** O regime com que a formação de preço montou este item (`tax_breakdown.regime`). */
    regimeDaFormacao: string | null
    /** `tax_breakdown.taxes_inside` + `taxes_outside`; nulo quando o item não tem `tax_breakdown`. */
    tributos: TributoGravado[] | null
    /** O pedido (a venda) de onde o item veio, para o xPed/nItemPed da nota (a nota por cliente junta itens de mais de um pedido). */
    pedido?: { saleId: string; codigo: string | null; nItemPed: number } | null
}

export type ParcelaLida = { vencimento: string; valor: number }

export type VendaLida = {
    id: string; codigo: string | null; data: string | null; situacao: string | null; valorFinal: number | null
    formaPagamento: string | null; modoFrete: string | null; itens: ItemLido[]; parcelas: ParcelaLida[]
    /** O que a leitura da venda avisa (a linha da precificação que não se desdobrou, `itens-do-orcamento-ia.ts`); não bloqueia. */
    avisos?: string[]
}

export type NumeracaoLida = { serie: number | null; proximoNumero: number | null }

/**
 * De onde a nota saiu: `VENDA` (a venda inteira, o "Emitir NF-e" de antes), `SELECAO` (os itens escolhidos por cliente e família, de um ou mais
 * pedidos do mesmo cliente — a emissão por cliente) ou `MANUAL` (a nota construída do zero). Ausente nos rascunhos anteriores = VENDA.
 */
export type OrigemDaNota = 'VENDA' | 'SELECAO' | 'MANUAL'

/** Os dados congelados quando o rascunho é criado (e relidos só por ação explícita). */
export type DadosDoRascunho = { emitente: EmitenteLido; destinatario: DestinatarioLido | null; venda: VendaLida; numeracao: NumeracaoLida; origem?: OrigemDaNota }

/** O que a pessoa escolhe na tela. Tudo opcional: o ausente é pendência quando o campo é obrigatório. */
export type EscolhasDoRascunho = {
    naturezaOperacao?: string | null
    indPres?: 0 | 1 | 2 | 3 | 4 | 5 | 9 | null
    modFrete?: 0 | 1 | 2 | 3 | 4 | 9 | null
    transportadora?: { nome?: string | null; documento?: string | null; ie?: string | null; endereco?: string | null; municipio?: string | null; uf?: string | null } | null
    volumes?: { quantidade?: number | null; pesoLiquido?: number | null; pesoBruto?: number | null } | null
    informacoesComplementares?: string | null
    destinatario?: { codigoMunicipio?: string | null; indIEDest?: 1 | 2 | 9 | null; ie?: string | null; email?: string | null } | null
    /** O faturamento parcial e a edição manual, por item da venda (`saleItemId`): quantidade, exclusão e os ajustes com motivo (`faturamento-da-nota.ts`). */
    itens?: Record<string, EscolhaDoItem> | null
    /** O CFOP escolhido na nota, por item (`saleItemId` → CFOP), sobrescrevendo a regra. */
    cfopPorItem?: Record<string, string> | null
    /** A forma de pagamento da nota quando ela não vem de uma venda só (a nota por cliente com pedidos de formas diferentes, a manual). */
    formaPagamento?: string | null
}

// ── o rascunho ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SecaoDaNota = 'Identificação' | 'Emitente' | 'Destinatário' | 'Itens' | 'Impostos' | 'Totais' | 'Transporte' | 'Pagamento'
export type Pendencia = { secao: SecaoDaNota; campo: string; oQue: string; onde: string }
/** O que a tela mostra e NÃO bloqueia (a edição manual que diverge da venda, a nota parcial sem duplicatas). */
export type Aviso = { secao: SecaoDaNota; campo: string; oQue: string }

export type IcmsDoItem =
    | { grupo: 'ICMS00'; orig: number; cst: '00'; vBC: number; pICMS: number; vICMS: number }
    | { grupo: 'ICMS40'; orig: number; cst: '40' | '41' | '50' }
    | { grupo: 'ICMSSN102'; orig: number; csosn: '102' | '103' | '300' | '400' }
export type PisCofinsDoItem =
    | { grupo: 'Aliq'; cst: '01' | '02'; vBC: number; p: number; v: number }
    | { grupo: 'NT'; cst: '04' | '05' | '06' | '07' | '08' | '09' }
    | { grupo: 'Outr'; cst: string; vBC: number; p: number; v: number }
export type IpiDoItem = { cEnq: string; grupo: 'IPITrib'; cst: '50' | '99'; vBC: number; pIPI: number; vIPI: number } | { cEnq: string; grupo: 'IPINT'; cst: string }
export type IbsCbsDoItem = { cst: string; cClassTrib: string; vBC: number; pIBSUF: number; vIBSUF: number; pIBSMun: number; vIBSMun: number; vIBS: number; pCBS: number; vCBS: number }

export type ItemDoRascunho = {
    nItem: number; saleItemId: string; cProd: string; xProd: string; ncm: string | null; cest: string | null; cfop: string | null; uCom: string | null
    /** De onde veio o CFOP: a regra (com a descrição dela) ou a escolha na nota. */
    cfopOrigem: { tipo: 'REGRA'; descricao: string } | { tipo: 'ESCOLHA'; regra: string | null } | null
    qCom: number; vUnCom: number; vProd: number; vDesc: number; vFrete: number; vOutro: number
    /** O pedido de onde o item veio (I60 xPed, até 15 caracteres; I61 nItemPed, até 6 dígitos): por ITEM, então uma nota leva itens de mais de um pedido. */
    xPed?: string | null; nItemPed?: string | null
    icms: IcmsDoItem | null; ipi: IpiDoItem | null; pis: PisCofinsDoItem | null; cofins: PisCofinsDoItem | null; ibscbs: IbsCbsDoItem | null
    /** O que veio da venda (proporcional à quantidade da nota) e o que foi trocado à mão (com o motivo), para a tela comparar. */
    daVenda?: ItemPreparado['daVenda']; manual?: ItemPreparado['manual']
}

export type TotaisDoRascunho = {
    vBC: number; vICMS: number; vProd: number; vFrete: number; vDesc: number; vOutro: number; vIPI: number; vPIS: number; vCOFINS: number; vNF: number
    vBCIBSCBS: number | null; vIBSUF: number | null; vIBSMun: number | null; vIBS: number | null; vCBS: number | null
}

export type RascunhoDaNfe = {
    ide: { natOp: string | null; serie: number | null; nNF: number | null; tpNF: 1; finNFe: 1; idDest: 1 | 2 | null; indFinal: 0 | 1 | null; indPres: number | null; cUF: string | null }
    emit: EmitenteLido & { crt: Crt | null }
    dest: (DestinatarioLido & { indIEDestFinal: 1 | 2 | 9 | null }) | null
    itens: ItemDoRascunho[]
    total: TotaisDoRascunho
    transp: { modFrete: number | null; transportadora: EscolhasDoRascunho['transportadora']; volumes: EscolhasDoRascunho['volumes'] }
    cobr: { nFat: string; vOrig: number; vDesc: number; vLiq: number; dup: Array<{ nDup: string; dVenc: string; vDup: number }> } | null
    pag: { detPag: Array<{ indPag: 0 | 1; tPag: string | null; xPag: string | null; vPag: number }> }
    infCpl: string | null
    venda: { id: string; codigo: string | null; data: string | null }
    /** Vendido / já em outras notas / nesta nota / saldo, por item de produto da venda (inclusive os excluídos desta nota). */
    faturamento: LinhaDoFaturamento[]
    /** A nota não leva a venda inteira (quantidade parcial, item excluído ou outra nota da mesma venda). */
    parcial: boolean
}

export type ResultadoDoRascunho = { rascunho: RascunhoDaNfe; pendencias: Pendencia[]; avisos: Aviso[] }

// ── tabelas pequenas ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────


/** A forma de pagamento da venda → tPag do detPag (MOC 7.0, tabela de meios de pagamento). Fora da lista: pendência. */
export const T_PAG_DA_FORMA: Readonly<Record<string, { tPag: string; xPag: string | null }>> = {
    DINHEIRO: { tPag: '01', xPag: null }, CHEQUE: { tPag: '02', xPag: null }, CHEQUE_PRE_DATADO: { tPag: '02', xPag: null },
    CARTAO_CREDITO: { tPag: '03', xPag: null }, CARTAO_DEBITO: { tPag: '04', xPag: null }, BOLETO: { tPag: '15', xPag: null },
    PIX: { tPag: '17', xPag: null }, TRANSFERENCIA: { tPag: '18', xPag: null },
    // "Lançamentos a receber" não é um meio de pagamento da tabela: 99 (Outros) com a descrição, que o leiaute exige quando tPag = 99
    LANCAMENTOS_A_RECEBER: { tPag: '99', xPag: 'Lançamentos a receber' },
}

export const ONDE = {
    empresa: 'Fiscal › Configuração fiscal › Empresa emitente (razão social, CNPJ e endereço)',
    regime: 'Fiscal › Configuração fiscal › Empresa emitente (regime, CRT e inscrição estadual)',
    ibgeEmitente: 'Fiscal › Configuração fiscal › Empresa emitente (CEP e código IBGE do município)',
    numeracao: 'Fiscal › Notas fiscais › Numeração da NF-e',
    cliente: 'Clientes › ficha do cliente',
    destinoNoRascunho: 'esta tela, seção Destinatário',
    produto: 'Fiscal › Configuração fiscal › Produtos (ou a categoria do produto)',
    venda: 'Comercial › Vendas (a formação de preço da venda)',
    tela: 'esta tela',
} as const

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
const r4 = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000
const so = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')

/** CRT pelo regime gravado (a regra mora em `emitente-e-destinatario.ts`); o SIMPLES_HIBRIDO só com a resposta explícita. */
export function crtDoRegime(regime: string | null, crtDoSimplesHibrido: number | null = null): Crt | null {
    return crtDoEmitente(regime, crtDoSimplesHibrido)
}

/** O indicador de IE do destinatário: a escolha da tela vence; depois o cadastro (`ind_ie_dest`); contribuinte marcado → 1; senão nulo. */
export function indicadorDeIe(d: DestinatarioLido, escolha?: 1 | 2 | 9 | null): 1 | 2 | 9 | null {
    if (escolha === 1 || escolha === 2 || escolha === 9) return escolha
    if (d.indIEDest === 1 || d.indIEDest === 2 || d.indIEDest === 9) return d.indIEDest
    if (d.contribuinteIcms === true) return 1
    return null
}

/** CFOP de saída pela tabela de regras (`src/utils/fiscal/cfop.ts`), sem o destinatário: o contribuinte (6101/6102 na interestadual). */
export function cfopDeSaida(tipoProduto: string | null, ufEmitente: string | null, ufDestino: string | null, indIEDest: 1 | 2 | 9 | null = 1): string | null {
    return cfopPorRegra({ tipoProduto, ufEmitente, ufDestino, indIEDest }).cfop
}

const NATUREZA_DO_CFOP: Readonly<Record<string, string>> = {
    '101': 'Venda de produção do estabelecimento', '102': 'Venda de mercadoria adquirida de terceiros',
    '107': 'Venda de produção do estabelecimento a não contribuinte', '108': 'Venda de mercadoria adquirida de terceiros a não contribuinte',
}

/** A linha de um tributo na venda; mais de uma do mesmo tipo é recusa (não se soma por conta própria). */
function linhaDe(tributos: TributoGravado[] | null, tipo: string): TributoGravado | 'duplicada' | null {
    const l = (tributos ?? []).filter((t) => t.type === tipo)
    if (l.length > 1) return 'duplicada'
    return l[0] ?? null
}

/** A alíquota em percentual com 4 casas, e se base × alíquota fecha com o valor gravado (a SEFAZ confere com tolerância de 0,01). */
function aliquotaDe(t: TributoGravado): { p: number; fecha: boolean; calculado: number } {
    const p = r4(t.rate_pct * 100)
    const calculado = r2(r2(t.base) * p / 100)
    // a diferença em centavos inteiros (a comparação em ponto flutuante erra na borda de 0,01)
    return { p, calculado, fecha: Math.abs(Math.round(calculado * 100) - Math.round(r2(t.amount) * 100)) <= 1 }
}

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// ── a montagem ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * `contexto`: as outras notas não descartadas da mesma venda (o saldo a faturar e o resíduo do arredondamento); sem ele, a nota está sozinha.
 * É REFERÊNCIA VIVA (as outras notas mudam), por isso não fica congelado nos `dados`: o servidor o relê a cada montagem.
 */
export function montarRascunho(dados: DadosDoRascunho, escolhas: EscolhasDoRascunho, hoje: string, contexto: ContextoDaVenda = SEM_OUTRAS_NOTAS): ResultadoDoRascunho {
    const p: Pendencia[] = []
    const add = (secao: SecaoDaNota, campo: string, oQue: string, onde: string) => p.push({ secao, campo, oQue, onde })
    const avisos: Aviso[] = []
    const avisar = (secao: SecaoDaNota, campo: string, oQue: string) => avisos.push({ secao, campo, oQue })
    for (const x of dados.venda.avisos ?? []) avisar('Itens', 'precificação', x)
    const { emitente: e, venda: v, numeracao: n } = dados

    // ── emitente (a regra é a mesma do painel "Pronto para emitir": `faltasDoEmitente`)
    const crt = crtDoRegime(e.regime, e.crtDoSimplesHibrido ?? null)
    for (const f of faltasDoEmitente(e)) add('Emitente', f.campo, f.oQue, f.campo === 'IE' || f.campo === 'CRT' ? ONDE.regime : f.campo === 'cMun' ? ONDE.ibgeEmitente : ONDE.empresa)
    // a IM (com o CNAE) é opcional na nota; quando vai, o leiaute aceita até 15 caracteres (C19)
    if ((e.inscricaoMunicipal ?? '').trim().length > 15) add('Emitente', 'IM', `a inscrição municipal ${e.inscricaoMunicipal} tem mais de 15 caracteres, o limite do leiaute`, ONDE.empresa)
    if ((e.cnae ?? '').trim() && (e.cnae ?? '').replace(/\D/g, '').length !== 7) add('Emitente', 'CNAE', `o CNAE ${e.cnae} não tem 7 dígitos`, ONDE.empresa)
    const ufE = (e.uf ?? '').trim().toUpperCase()

    // ── numeração (sem padrão: a API confirma o número definitivo)
    if (n.serie === null) add('Identificação', 'serie', 'falta a série da NF-e da empresa', ONDE.numeracao)
    if (n.proximoNumero === null) add('Identificação', 'nNF', 'falta o próximo número da NF-e da empresa', ONDE.numeracao)

    // ── a venda
    const origem: OrigemDaNota = dados.origem ?? 'VENDA'
    if (origem !== 'MANUAL' && v.situacao !== 'COMPLETED') add('Identificação', 'venda', `a venda ${v.codigo ?? v.id} está ${v.situacao ?? 'sem situação'}: só venda efetivada (COMPLETED) emite nota`, ONDE.venda)

    // ── destinatário
    const d = dados.destinatario
    const ed = escolhas.destinatario ?? {}
    let indIE: 1 | 2 | 9 | null = null
    let destino: RascunhoDaNfe['dest'] = null
    if (!d) add('Destinatário', 'dest', 'a venda não tem cliente: a NF-e de venda a pessoa identificada exige o destinatário', ONDE.venda)
    else {
        indIE = indicadorDeIe(d, ed.indIEDest ?? null)
        const ie = (ed.ie ?? d.ie ?? '').trim()
        const cMun = (ed.codigoMunicipio ?? d.codigoMunicipio ?? '').trim()
        const email = (ed.email ?? d.email ?? '').trim()
        // a regra é a mesma da ficha do cliente e do painel (`faltasDoCliente`); o que a tela da nota edita aponta para ela
        const naNota = new Set(['indIEDest', 'IE', 'cMun', 'email'])
        for (const f of faltasDoCliente({ ...d, ie: ie || null, indIEDest: indIE, codigoMunicipio: cMun || null, email: email || null })) {
            add('Destinatário', f.campo, f.oQue, naNota.has(f.campo) ? ONDE.destinoNoRascunho : ONDE.cliente)
        }
        destino = { ...d, ie: ie || null, email: email || null, codigoMunicipio: cMun || null, indIEDestFinal: indIE }
    }
    const ufD = (d?.uf ?? '').trim().toUpperCase()
    const idDest: 1 | 2 | null = ufE && ufD ? (ufE === ufD ? 1 : 2) : null
    const indFinal: 0 | 1 | null = indIE === null ? null : indIE === 9 ? 1 : 0
    if (idDest === 2 && indIE === 9) add('Impostos', 'ICMSUFDest', 'venda interestadual a não contribuinte: o DIFAL (grupo ICMSUFDest) vai por item, e a venda não o gravou por item — este rascunho não o monta', ONDE.venda)

    // ── itens e impostos
    const regime = e.regime as TaxRegime | null
    const itens: ItemDoRascunho[] = []
    const faturamento: LinhaDoFaturamento[] = []
    let manualNaNota = false
    let nItem = 0
    for (const lido of v.itens) {
        if (lido.serviceId) { add('Itens', 'det', `o item "${lido.descricaoManual ?? 'serviço'}" é serviço: não entra na NF-e (vai à NFS-e)`, ONDE.venda); continue }
        // a quantidade desta nota, os valores proporcionais e os ajustes manuais (`faturamento-da-nota.ts`)
        const prep = prepararItem(lido, (escolhas.itens ?? {})[lido.saleItemId], contexto)
        faturamento.push(prep.linha)
        if (prep.excluido) continue
        const it = prep.item
        nItem++
        const rot = `Item ${nItem}`
        for (const x of prep.pendencias) add('Itens', `${rot} · ${x.campo}`, x.oQue, ONDE.tela)
        for (const x of prep.avisos) avisar((TRIBUTOS_EDITAVEIS as readonly string[]).includes(x.campo) ? 'Impostos' : 'Itens', `${rot} · ${x.campo}`, x.oQue)
        const manuais = new Set<string>(prep.manual.tributos)
        if (prep.manual.vUnCom || manuais.size) manualNaNota = true
        const pr = it.produto
        if (!pr) add('Itens', `${rot} · cadastro`, `"${it.descricaoManual ?? 'item manual'}" não tem produto cadastrado: NCM, CFOP e CST não são determináveis`, ONDE.venda)
        const ncm = so(pr?.ncm)
        if (pr && ncm.length !== 8) add('Itens', `${rot} · NCM`, pr.ncm ? `o NCM "${pr.ncm}" de ${pr.nome} não tem 8 dígitos` : `falta o NCM de ${pr.nome}`, ONDE.produto)
        const unidade = (pr?.unidade ?? '').trim().toUpperCase() || null
        if (pr && !unidade) add('Itens', `${rot} · uCom`, `falta a unidade de ${pr.nome}`, ONDE.produto)
        // CFOP: a escolha na nota vence a regra; a regra é a tabela de `cfop.ts` (natureza × destino × tipo × destinatário)
        const escolhido = (escolhas.cfopPorItem ?? {})[it.saleItemId] ?? null
        const pelaRegra = pr ? cfopPorRegra({ tipoProduto: pr.tipo, ufEmitente: e.uf, ufDestino: d?.uf ?? null, indIEDest: indIE }) : null
        let cfop: string | null = null
        let cfopOrigem: ItemDoRascunho['cfopOrigem'] = null
        if (escolhido) {
            cfop = escolhido
            cfopOrigem = { tipo: 'ESCOLHA', regra: pelaRegra?.cfop ?? null }
            if (idDest && escolhido[0] !== (idDest === 1 ? '5' : '6')) add('Itens', `${rot} · CFOP`, `o CFOP escolhido ${escolhido} é de operação ${escolhido[0] === '5' ? 'interna' : 'interestadual'}, e a nota é ${idDest === 1 ? 'interna' : 'interestadual'}`, ONDE.tela)
        } else if (pelaRegra && 'regra' in pelaRegra) {
            cfop = pelaRegra.cfop
            cfopOrigem = { tipo: 'REGRA', descricao: pelaRegra.regra.descricao }
        } else if (pr && pelaRegra && 'motivo' in pelaRegra) {
            add('Itens', `${rot} · CFOP`, pelaRegra.motivo, !pr.tipo ? ONDE.produto : /indicador/.test(pelaRegra.motivo) || /isento/.test(pelaRegra.motivo) ? ONDE.destinoNoRascunho : ONDE.empresa)
        }
        const vProd = prep.vProd
        const vDesc = r2(it.desconto ?? 0)
        const vFrete = r2(it.frete ?? 0)
        const vOutro = r2(it.outras ?? 0)
        if (vDesc < 0 || vFrete < 0 || vOutro < 0) add('Itens', `${rot} · valores`, 'desconto, frete ou outras despesas negativos na venda', ONDE.venda)
        const orig = pr?.origem ?? null
        if (pr && orig === null) add('Impostos', `${rot} · orig`, `falta a origem da mercadoria de ${pr.nome}`, ONDE.produto)

        // o segmento da construção do item (o mesmo critério da formação de preço) e a matriz
        const segmento: CalcType = resolveSegmentoDaConstrucao({ isService: false, productType: pr?.tipo ?? null, tenantCalcType: e.segmento, isProduct: true }) 
        const existe = (t: TributoFiscal) => (regime ? colocacaoVigente(regime, segmento, t) !== 'INEXISTENTE' : false)
        if (it.tributos === null) add('Impostos', `${rot} · tributos`, 'a venda não gravou a formação de preço deste item (tax_breakdown vazio): nenhum imposto a ler', ONDE.venda)
        if (it.regimeDaFormacao && e.regime && it.regimeDaFormacao !== e.regime) add('Impostos', `${rot} · regime`, `a venda foi formada em ${it.regimeDaFormacao} e a empresa hoje está em ${e.regime}`, ONDE.regime)

        const ler = (tipo: string, rotulo: string): TributoGravado | null => {
            const l = linhaDe(it.tributos, tipo)
            if (l === 'duplicada') { add('Impostos', `${rot} · ${rotulo}`, `a venda gravou mais de uma linha de ${rotulo} neste item`, ONDE.venda); return null }
            return l
        }
        const conferir = (t: TributoGravado, rotulo: string) => {
            const a = aliquotaDe(t)
            // o tributo trocado à mão já foi conferido como AVISO (`prepararItem`); o que veio da venda continua pendência
            if (!a.fecha && !manuais.has(rotulo)) add('Impostos', `${rot} · ${rotulo}`, `base ${reais(r2(t.base))} × alíquota ${a.p.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}% = ${reais(a.calculado)}, e a venda gravou ${reais(r2(t.amount))}: a SEFAZ rejeita a diferença`, ONDE.venda)
            return a.p
        }

        // ICMS
        let icms: IcmsDoItem | null = null
        const cstIcms = (pr?.cstIcms ?? '').trim()
        if (crt === 1 || crt === 4) {
            if (!cstIcms) add('Impostos', `${rot} · CSOSN`, `falta o CSOSN de ${pr?.nome ?? 'item'}`, ONDE.produto)
            else if (['102', '103', '300', '400'].includes(cstIcms)) icms = { grupo: 'ICMSSN102', orig: orig ?? 0, csosn: cstIcms as '102' }
            else add('Impostos', `${rot} · CSOSN`, `o CSOSN ${cstIcms} pede crédito ou ST (101, 201, 202, 500, 900) que a venda não gravou: o rascunho monta só 102, 103, 300 e 400`, ONDE.produto)
        } else if (crt === 2 || crt === 3) {
            // CRT 2 (Simples com excesso de sublimite) informa o ICMS pelo CST do regime normal, como o CRT 3
            const linha = ler('ICMS', 'ICMS')
            if (!cstIcms) add('Impostos', `${rot} · CST ICMS`, `falta o CST do ICMS de ${pr?.nome ?? 'item'}`, ONDE.produto)
            else if (cstIcms === '00') {
                if (!linha) { if (it.tributos !== null) add('Impostos', `${rot} · ICMS`, `o CST 00 tributa o ICMS e a venda não gravou o ICMS deste item${existe('ICMS') ? '' : ` (e a matriz ${regime} × ${segmento} diz que ele não existe)`}`, ONDE.venda) }
                else { const pI = conferir(linha, 'ICMS'); icms = { grupo: 'ICMS00', orig: orig ?? 0, cst: '00', vBC: r2(linha.base), pICMS: pI, vICMS: r2(linha.amount) } }
            } else if (['40', '41', '50'].includes(cstIcms)) {
                if (linha && r2(linha.amount) !== 0) add('Impostos', `${rot} · ICMS`, `o CST ${cstIcms} não tributa e a venda gravou ICMS de ${reais(r2(linha.amount))}`, ONDE.produto)
                icms = { grupo: 'ICMS40', orig: orig ?? 0, cst: cstIcms as '40' }
            } else add('Impostos', `${rot} · CST ICMS`, `o CST ${cstIcms} (redução, ST, diferimento) pede dados que a venda não gravou: o rascunho monta só 00, 40, 41 e 50`, ONDE.produto)
        }

        // PIS e COFINS (o grupo é obrigatório no leiaute)
        const cstPC = (pr?.cstPisCofins ?? '').trim()
        const pisCofins = (tipo: 'PIS' | 'COFINS'): PisCofinsDoItem | null => {
            if (!cstPC) return null
            if (['04', '05', '06', '07', '08', '09'].includes(cstPC)) return { grupo: 'NT', cst: cstPC as '04' }
            const linha = ler(tipo, tipo)
            if (cstPC === '01' || cstPC === '02') {
                if (!linha) { if (it.tributos !== null) add('Impostos', `${rot} · ${tipo}`, `o CST ${cstPC} tributa o ${tipo} e a venda não gravou o ${tipo} deste item`, ONDE.venda); return null }
                const pp = conferir(linha, tipo)
                return { grupo: 'Aliq', cst: cstPC, vBC: r2(linha.base), p: pp, v: r2(linha.amount) }
            }
            if (cstPC === '49' || cstPC === '99') {
                if (linha) { const pp = conferir(linha, tipo); return { grupo: 'Outr', cst: cstPC, vBC: r2(linha.base), p: pp, v: r2(linha.amount) } }
                // sem linha: só é legítimo quando a matriz diz que o PIS/COFINS não existe à parte (Simples e MEI: está na guia única)
                if (existe('PIS_COFINS')) { if (it.tributos !== null) add('Impostos', `${rot} · ${tipo}`, `a matriz ${regime} × ${segmento} diz que o PIS/COFINS existe e a venda não gravou o ${tipo} deste item`, ONDE.venda); return null }
                return { grupo: 'Outr', cst: cstPC, vBC: 0, p: 0, v: 0 }
            }
            add('Impostos', `${rot} · CST ${tipo}`, `o CST ${cstPC} do ${tipo} não é montado pelo rascunho (01, 02, 04 a 09, 49 e 99)`, ONDE.produto)
            return null
        }
        if (!cstPC) add('Impostos', `${rot} · CST PIS/COFINS`, `falta o CST do PIS/COFINS de ${pr?.nome ?? 'item'}`, ONDE.produto)
        const pis = pisCofins('PIS')
        const cofins = pisCofins('COFINS')

        // IPI: só onde a matriz diz que existe (industrialização no regime normal)
        let ipi: IpiDoItem | null = null
        const linhaIpi = ler('IPI', 'IPI')
        if (existe('IPI') || linhaIpi) {
            const cstIpi = (pr?.cstIpi ?? '').trim()
            const cEnq = (pr?.ipiEnquadramento ?? '').trim()
            if (!cEnq) add('Impostos', `${rot} · cEnq`, `falta o código de enquadramento do IPI de ${pr?.nome ?? 'item'}`, ONDE.produto)
            if (!cstIpi) add('Impostos', `${rot} · CST IPI`, `falta o CST do IPI de ${pr?.nome ?? 'item'}`, ONDE.produto)
            else if (['51', '52', '53', '54', '55'].includes(cstIpi)) { if (cEnq) ipi = { cEnq, grupo: 'IPINT', cst: cstIpi } }
            else if (cstIpi === '50' || cstIpi === '99') {
                if (!linhaIpi) { if (it.tributos !== null) add('Impostos', `${rot} · IPI`, `a matriz ${regime} × ${segmento} diz que o IPI existe (CST ${cstIpi}) e a venda não gravou o IPI deste item`, ONDE.venda) }
                else { const pp = conferir(linhaIpi, 'IPI'); if (cEnq) ipi = { cEnq, grupo: 'IPITrib', cst: cstIpi, vBC: r2(linhaIpi.base), pIPI: pp, vIPI: r2(linhaIpi.amount) } }
            } else add('Impostos', `${rot} · CST IPI`, `o CST ${cstIpi} do IPI não é de saída`, ONDE.produto)
        }

        // IBS e CBS (NT 2025.002): onde a matriz diz que existem por fora
        let ibscbs: IbsCbsDoItem | null = null
        const linhaIbs = ler('IBS', 'IBS')
        const linhaCbs = ler('CBS', 'CBS')
        const exigeIbsCbs = (regime ? colocacaoVigente(regime, segmento, 'IBS') === 'POR_FORA' || colocacaoVigente(regime, segmento, 'CBS') === 'POR_FORA' : false)
        if ((crt === 1 || crt === 2 || crt === 4) && (linhaIbs || linhaCbs)) {
            // NT 2025.002 v1.62, cronograma: as orientações do IBS/CBS para CRT 1, 2 e 4 "serão publicadas em NT futura" (a tributação deles começa
            // em 2027, LC 214/2025, art. 348). O rascunho não monta o grupo para o Simples nem descarta o valor gravado: recusa nomeada.
            add('Impostos', `${rot} · IBS/CBS`, `a venda gravou IBS/CBS num emitente do Simples (CRT ${crt}); a NT 2025.002 deixa o IBS/CBS do Simples para NT futura (a partir de 2027): o rascunho não monta o grupo`, ONDE.venda)
        } else if (crt !== 1 && crt !== 2 && crt !== 4 && (exigeIbsCbs || linhaIbs || linhaCbs)) {
            // (o CRT 1, 2 e 4 sem IBS/CBS gravado não leva o grupo: a NT 2025.002 deixa o deles para NT futura; o Simples híbrido, cuja matriz
            // põe o IBS/CBS por fora, fica igual ao Simples na nota até lá)
            if (!linhaIbs && it.tributos !== null) add('Impostos', `${rot} · IBS`, `a matriz ${regime} × ${segmento} diz que o IBS existe por fora e a venda não gravou o IBS deste item`, ONDE.venda)
            if (!linhaCbs && it.tributos !== null) add('Impostos', `${rot} · CBS`, `a matriz ${regime} × ${segmento} diz que a CBS existe por fora e a venda não gravou a CBS deste item`, ONDE.venda)
            const cst = (pr?.cstIbsCbs ?? '').trim()
            const cct = (pr?.cclassTrib ?? '').trim()
            if (!cst) add('Impostos', `${rot} · CST IBS/CBS`, `falta o CST do IBS/CBS de ${pr?.nome ?? 'item'}`, ONDE.produto)
            if (!cct) add('Impostos', `${rot} · cClassTrib`, `falta o cClassTrib de ${pr?.nome ?? 'item'}`, ONDE.produto)
            // os CST que ligam o grupo gRed (tabela de CST do IBS/CBS, coluna ind_gRed: 011, 200 e 515) pedem pRedAliq, que a venda não gravou
            if (['011', '200', '515'].includes(cst)) add('Impostos', `${rot} · CST IBS/CBS`, `o CST ${cst} do IBS/CBS pede o grupo de redução (gRed), que o rascunho não monta`, ONDE.produto)
            if (Number(hoje.slice(0, 4)) >= 2027) add('Impostos', `${rot} · IBS`, 'a partir de 2027 o IBS se divide entre UF e Município (LC 214/2025, art. 344), e a venda grava um IBS só', ONDE.venda)
            if (linhaIbs && linhaCbs && r2(linhaIbs.base) !== r2(linhaCbs.base)) add('Impostos', `${rot} · IBS/CBS`, `a venda gravou bases diferentes para o IBS (${reais(r2(linhaIbs.base))}) e a CBS (${reais(r2(linhaCbs.base))}); a NF-e tem uma base só`, ONDE.venda)
            // NT 2025.002 v1.62, UB18-10 e UB56-10: em 2025 e 2026 o pIBSUF é 0,1% e o pCBS é 0,9% (LC 214/2025, arts. 343 e 346); alíquota reduzida
            // pede o grupo gRed (pRedAliq, pAliqEfet), que o rascunho não monta. Outra alíquota gravada na venda é pendência, nunca troca silenciosa.
            const ano = Number(hoje.slice(0, 4))
            const porcento = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`
            if (ano <= 2026 && linhaIbs && r4(linhaIbs.rate_pct * 100) !== 0.1) add('Impostos', `${rot} · pIBSUF`, `a venda gravou o IBS a ${porcento(r4(linhaIbs.rate_pct * 100))}, e em 2026 a NF-e aceita só 0,1% (NT 2025.002, regra UB18-10; redução de alíquota pede o grupo gRed, que o rascunho não monta)`, ONDE.venda)
            if (ano <= 2026 && linhaCbs && r4(linhaCbs.rate_pct * 100) !== 0.9) add('Impostos', `${rot} · pCBS`, `a venda gravou a CBS a ${porcento(r4(linhaCbs.rate_pct * 100))}, e em 2026 a NF-e aceita só 0,9% (NT 2025.002, regra UB56-10; redução de alíquota pede o grupo gRed, que o rascunho não monta)`, ONDE.venda)
            if (linhaIbs && linhaCbs && cst && cct) {
                const pI = conferir(linhaIbs, 'IBS')
                const pC = conferir(linhaCbs, 'CBS')
                ibscbs = { cst, cClassTrib: cct, vBC: r2(linhaIbs.base), pIBSUF: pI, vIBSUF: r2(linhaIbs.amount), pIBSMun: 0, vIBSMun: 0, vIBS: r2(linhaIbs.amount), pCBS: pC, vCBS: r2(linhaCbs.amount) }
            }
        }

        // tributos que a venda gravou e que a nota não tem onde pôr (ST, FCP, complemento): recusa nomeada, nunca descartar em silêncio
        for (const t of it.tributos ?? []) {
            if (['ICMS_ST', 'FCP', 'ICMS_COMPL', 'DIFAL', 'IS', 'ISS', 'ISS_RETIDO'].includes(t.type) && r2(t.amount) !== 0) add('Impostos', `${rot} · ${t.type}`, `a venda gravou ${t.type} de ${reais(r2(t.amount))} neste item e o rascunho não monta esse grupo`, ONDE.venda)
        }

        itens.push({
            nItem, saleItemId: it.saleItemId, cProd: pr?.codigo?.trim() || it.productId || it.saleItemId, xProd: pr?.nome ?? it.descricaoManual ?? '—',
            ncm: ncm.length === 8 ? ncm : null, cest: so(pr?.cest) || null, cfop, cfopOrigem, uCom: unidade, qCom: it.quantidade, vUnCom: it.valorUnitario, vProd, vDesc, vFrete, vOutro,
            ...(it.pedido ? { xPed: (it.pedido.codigo ?? '').slice(0, 15) || null, nItemPed: it.pedido.nItemPed >= 1 && it.pedido.nItemPed <= 999999 ? String(it.pedido.nItemPed) : null } : {}),
            icms, ipi, pis, cofins, ibscbs, daVenda: prep.daVenda, manual: prep.manual,
        })
    }
    if (itens.length === 0) add('Itens', 'det', 'a nota não tem item de produto', ONDE.venda)

    // ── totais (soma dos itens, em centavos)
    const soma = (f: (i: ItemDoRascunho) => number) => r2(itens.reduce((a, i) => a + Math.round(f(i) * 100), 0) / 100)
    const vBC = soma((i) => (i.icms?.grupo === 'ICMS00' ? i.icms.vBC : 0))
    const vICMS = soma((i) => (i.icms?.grupo === 'ICMS00' ? i.icms.vICMS : 0))
    const vProd = soma((i) => i.vProd)
    const vFrete = soma((i) => i.vFrete)
    const vDesc = soma((i) => i.vDesc)
    const vOutro = soma((i) => i.vOutro)
    const vIPI = soma((i) => (i.ipi?.grupo === 'IPITrib' ? i.ipi.vIPI : 0))
    const vPIS = soma((i) => (i.pis && i.pis.grupo !== 'NT' ? i.pis.v : 0))
    const vCOFINS = soma((i) => (i.cofins && i.cofins.grupo !== 'NT' ? i.cofins.v : 0))
    const vNF = r2(vProd - vDesc + vFrete + vOutro + vIPI)
    const comIbs = itens.filter((i) => i.ibscbs)
    const total: TotaisDoRascunho = {
        vBC, vICMS, vProd, vFrete, vDesc, vOutro, vIPI, vPIS, vCOFINS, vNF,
        vBCIBSCBS: comIbs.length ? soma((i) => i.ibscbs?.vBC ?? 0) : null,
        vIBSUF: comIbs.length ? soma((i) => i.ibscbs?.vIBSUF ?? 0) : null,
        vIBSMun: comIbs.length ? soma((i) => i.ibscbs?.vIBSMun ?? 0) : null,
        vIBS: comIbs.length ? soma((i) => i.ibscbs?.vIBS ?? 0) : null,
        vCBS: comIbs.length ? soma((i) => i.ibscbs?.vCBS ?? 0) : null,
    }
    // a nota parcial (fração, item excluído ou outra nota da mesma venda) não se compara com o total da venda; a inteira com edição manual avisa
    const parcial = faturamento.some((l) => l.excluido || Math.round(l.nestaNota * 10000) !== Math.round(l.vendido * 10000)) || contexto.outras.some((o) => Object.values(o.quantidades).some((x) => x > 0))
    // o preço da Precificação CONTÉM o IBS/CBS por fora, e a NF-e de 2026 não o soma no vNF (VB01-10; o vNFTot é opcional até 2027): a venda que
    // fecha com vNF + IBS + CBS fecha — avisado, não pendência
    const ibsCbsPorFora = r2((total.vIBS ?? 0) + (total.vCBS ?? 0))
    const fechaComIbsCbs = v.valorFinal !== null && ibsCbsPorFora > 0 && r2(v.valorFinal) === r2(vNF + ibsCbsPorFora)
    if (fechaComIbsCbs && itens.length && !parcial) avisar('Totais', 'vNF', `o total da venda (${reais(r2(v.valorFinal as number))}) inclui ${reais(ibsCbsPorFora)} de IBS/CBS por fora, que a NF-e de 2026 não soma no vNF (NT 2025.002, VB01-10): o vNF é ${reais(vNF)}`)
    if (v.valorFinal !== null && itens.length && !parcial && r2(v.valorFinal) !== vNF && !fechaComIbsCbs) {
        const frase = `o total da nota (${reais(vNF)}) difere do total da venda (${reais(r2(v.valorFinal))}) em ${reais(r2(vNF - v.valorFinal))}`
        if (manualNaNota) avisar('Totais', 'vNF', `${frase}, pela edição manual; a venda não muda`)
        else add('Totais', 'vNF', frase, ONDE.venda)
    }
    // a soma das notas de um item diverge da venda por edição manual (esta nota e as outras)
    for (const l of faturamento) {
        const outras = contexto.outras.map((o) => o.diferencas?.[l.saleItemId] ?? { valor: 0, impostos: 0 })
        const dv = r2(l.diferencaValor + outras.reduce((a, x) => a + x.valor, 0))
        const di = r2(l.diferencaImpostos + outras.reduce((a, x) => a + x.impostos, 0))
        if ((dv || di) && outras.some((x) => x.valor || x.impostos)) {
            avisar('Itens', l.descricao, `a soma das notas deste item difere da venda${dv ? ` em ${reais(dv)} no valor` : ''}${dv && di ? ' e' : ''}${di ? ` em ${reais(di)} nos impostos` : ''}, por edição manual`)
        }
    }

    // ── transporte
    const modFreteDaVenda = v.modoFrete === 'CIF' ? 0 : v.modoFrete === 'FOB' ? 1 : null
    const modFrete = escolhas.modFrete ?? modFreteDaVenda
    if (modFrete === null) add('Transporte', 'modFrete', 'falta a modalidade do frete', ONDE.tela)

    // ── cobrança e pagamento (as parcelas da venda)
    // a nota por cliente (pedidos com formas diferentes) e a manual escolhem a forma na tela; a da venda vence quando é uma só
    const formaDaNota = (escolhas.formaPagamento ?? '').trim() || v.formaPagamento
    const forma = formaDaNota ? T_PAG_DA_FORMA[formaDaNota] ?? null : null
    if (!formaDaNota) add('Pagamento', 'tPag', origem === 'VENDA' ? 'a venda não tem forma de pagamento' : 'falta a forma de pagamento da nota', origem === 'VENDA' ? ONDE.venda : ONDE.tela)
    else if (!forma) add('Pagamento', 'tPag', `a forma de pagamento "${formaDaNota}" não tem meio correspondente na NF-e`, origem === 'VENDA' ? ONDE.venda : ONDE.tela)
    const parcelas = [...v.parcelas].sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    const somaParcelas = r2(parcelas.reduce((a, x) => a + Math.round(x.valor * 100), 0) / 100)
    // a nota por cliente e a manual não levam as parcelas de uma venda (sai sem fatura e duplicatas; o detPag leva o total da nota)
    if (parcelas.length === 0 && origem === 'VENDA') add('Pagamento', 'dup', 'a venda não tem parcelas lançadas (entradas do caixa ou lançamentos a receber)', ONDE.venda)
    else if (parcelas.length && itens.length && !parcial && somaParcelas !== vNF && !(ibsCbsPorFora > 0 && somaParcelas === r2(vNF + ibsCbsPorFora))) {
        const frase = `a soma das parcelas (${reais(somaParcelas)}) difere do total da nota (${reais(vNF)})`
        if (manualNaNota) avisar('Pagamento', 'dup', `${frase}, pela edição manual`)
        else add('Pagamento', 'dup', frase, ONDE.venda)
    }
    // as parcelas são da venda inteira: a nota parcial não as reparte (sai sem fatura e duplicatas; o detPag leva o total da nota)
    if (parcial && parcelas.length) avisar('Pagamento', 'dup', 'nota parcial: as parcelas da venda não se repartem por nota; a cobrança sai sem fatura e duplicatas, e o pagamento (detPag) leva o total desta nota')
    const dataVenda = (v.data ?? '').slice(0, 10)
    const aPrazo = parcelas.length > 1 || parcelas.some((x) => x.vencimento > dataVenda)
    const cobr = parcelas.length && !parcial
        ? { nFat: v.codigo ?? v.id.slice(0, 8), vOrig: somaParcelas, vDesc: 0, vLiq: somaParcelas, dup: parcelas.map((x, i) => ({ nDup: String(i + 1).padStart(3, '0'), dVenc: x.vencimento, vDup: r2(x.valor) })) }
        : null

    // ── identificação
    const cfops = [...new Set(itens.map((i) => i.cfop).filter((c): c is string => !!c))]
    const natSugerida = cfops.length === 1 ? NATUREZA_DO_CFOP[cfops[0].slice(1)] ?? null : cfops.length > 1 ? 'Venda de produção e de mercadoria' : null
    const natOp = (escolhas.naturezaOperacao ?? '').trim() || natSugerida
    if (!natOp) add('Identificação', 'natOp', 'falta a natureza da operação', ONDE.tela)
    const indPres = escolhas.indPres ?? null
    if (indPres === null) add('Identificação', 'indPres', 'falta o indicador de presença do comprador', ONDE.tela)
    const cUF = ufE && CODIGO_DA_UF[ufE] ? CODIGO_DA_UF[ufE] : null

    const rascunho: RascunhoDaNfe = {
        ide: { natOp, serie: n.serie, nNF: n.proximoNumero, tpNF: 1, finNFe: 1, idDest, indFinal, indPres, cUF },
        emit: { ...e, crt },
        dest: destino,
        itens, total,
        transp: { modFrete, transportadora: escolhas.transportadora ?? null, volumes: escolhas.volumes ?? null },
        cobr,
        pag: { detPag: [{ indPag: aPrazo ? 1 : 0, tPag: forma?.tPag ?? null, xPag: forma?.xPag ?? null, vPag: vNF }] },
        infCpl: (escolhas.informacoesComplementares ?? '').trim() || (crt === 1 ? 'Documento emitido por ME ou EPP optante pelo Simples Nacional. Não gera direito a crédito fiscal de IPI.' : null),
        venda: { id: v.id, codigo: v.codigo, data: v.data },
        faturamento, parcial,
    }
    // a nota manual não tem venda: o que a "venda não gravou" se informa nesta tela, à mão (com motivo)
    const pendencias = origem === 'MANUAL' ? p.map((x) => (x.onde === ONDE.venda ? { ...x, oQue: x.oQue.replace(/a venda não gravou/g, 'a nota manual não tem'), onde: `${ONDE.tela} (informe à mão, com motivo)` } : x)) : p
    return { rascunho, pendencias, avisos }
}

/** A situação do rascunho: PRONTA só sem pendência (a migração tem a mesma regra numa CHECK). */
export const situacaoDoRascunho = (pendencias: readonly Pendencia[]): 'RASCUNHO' | 'PRONTA' => (pendencias.length === 0 ? 'PRONTA' : 'RASCUNHO')
