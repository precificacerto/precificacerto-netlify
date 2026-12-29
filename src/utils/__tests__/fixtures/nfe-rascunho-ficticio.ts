/**
 * Os dados FICTÍCIOS do rascunho da NF-e (dono do produto, 29/12/2026): uma empresa em Lucro Real, industrialização, no RS (CNPJ
 * 11.222.333/0001-81, dígitos válidos), um cliente contribuinte em São Paulo (CNPJ 11.444.777/0001-61) e uma venda de dois produtos — uma
 * esquadria de produção própria e uma porta de revenda —, com os impostos que a formação de preço gravou (`tax_breakdown`, a alíquota em
 * fração) e duas parcelas no caixa. Os números fecham base × alíquota ao centavo; o ICMS do primeiro item vem com o ruído de ponto flutuante
 * que o motor grava (510,0000000004).
 */
import type { DadosDoRascunho, DestinatarioLido, EmitenteLido, ItemLido, VendaLida } from '@/utils/nfe/rascunho-da-nfe'

export const EMITENTE: EmitenteLido = {
    razaoSocial: 'Esquadrias Ficticias Ltda', cnpj: '11.222.333/0001-81', ie: '0961234567', regime: 'LUCRO_REAL', segmento: 'INDUSTRIALIZACAO',
    logradouro: 'Rua das Esquadrias', numero: '100', complemento: null, bairro: 'Centro', municipio: 'Porto Alegre', codigoMunicipio: '4314902', uf: 'RS',
    cep: '90010-000', fone: '(51) 3333-0000',
}

export const CLIENTE_SP: DestinatarioLido = {
    clienteId: 'c1', nome: 'Construtora Ficticia S.A.', documento: '11.444.777/0001-61', ehPj: true, ie: '110042490114', indIEDest: 1, contribuinteIcms: true,
    email: 'fiscal@construtora-ficticia.com.br', logradouro: 'Avenida Paulista', numero: '1000', complemento: 'sala 1', bairro: 'Bela Vista', municipio: 'São Paulo',
    codigoMunicipio: '3550308', uf: 'SP', cep: '01310-100',
}

export const CLIENTE_RS_PESSOA: DestinatarioLido = {
    clienteId: 'c2', nome: 'Maria Ficticia', documento: '529.982.247-25', ehPj: false, ie: null, indIEDest: null, contribuinteIcms: false,
    email: 'maria@exemplo.com', logradouro: 'Rua Um', numero: '10', complemento: null, bairro: 'Moinhos', municipio: 'Porto Alegre', codigoMunicipio: '4314902', uf: 'RS', cep: '90570-000',
}

const ESQUADRIA: ItemLido = {
    saleItemId: 'si-1', productId: 'p-1', serviceId: null, descricaoManual: null,
    produto: {
        codigo: 'JAN-120', nome: 'Janela de correr 1200 x 1000 PVC branco', ncm: '3925.20.00', unidade: 'UN', tipo: 'PRODUZIDO', origem: 0,
        cstIcms: '00', cstPisCofins: '01', cstIpi: '50', ipiEnquadramento: '999', cstIbsCbs: '000', cclassTrib: '000001', cest: null, gtin: null,
    },
    quantidade: 2, valorUnitario: 1500, desconto: 0, frete: 0, outras: 0, regimeDaFormacao: 'LUCRO_REAL',
    tributos: [
        { type: 'ICMS', base: 3000, rate_pct: 0.17, amount: 510.0000000004 },
        { type: 'PIS', base: 2000, rate_pct: 0.0165, amount: 33 },
        { type: 'COFINS', base: 2000, rate_pct: 0.076, amount: 152 },
        { type: 'IPI', base: 3000, rate_pct: 0.05, amount: 150 },
        { type: 'IBS', base: 2000, rate_pct: 0.001, amount: 2 },
        { type: 'CBS', base: 2000, rate_pct: 0.009, amount: 18 },
    ],
}

const PORTA: ItemLido = {
    saleItemId: 'si-2', productId: 'p-2', serviceId: null, descricaoManual: null,
    produto: {
        codigo: 'PORTA-80', nome: 'Porta de giro 800 x 2100 revenda', ncm: '44182100', unidade: 'UN', tipo: 'REVENDA', origem: 0,
        cstIcms: '00', cstPisCofins: '01', cstIpi: null, ipiEnquadramento: null, cstIbsCbs: '000', cclassTrib: '000001', cest: null, gtin: null,
    },
    quantidade: 1, valorUnitario: 1000.55, desconto: 0, frete: 0, outras: 0, regimeDaFormacao: 'LUCRO_REAL',
    tributos: [
        { type: 'ICMS', base: 1000.55, rate_pct: 0.17, amount: 170.0935 },
        { type: 'PIS', base: 830.46, rate_pct: 0.0165, amount: 13.7026 },
        { type: 'COFINS', base: 830.46, rate_pct: 0.076, amount: 63.11496 },
        { type: 'IBS', base: 830.46, rate_pct: 0.001, amount: 0.83 },
        { type: 'CBS', base: 830.46, rate_pct: 0.009, amount: 7.47 },
    ],
}

export const VENDA: VendaLida = {
    id: '11111111-1111-4111-8111-111111111111', codigo: 'VEN-0042', data: '2026-12-20', situacao: 'COMPLETED', valorFinal: 4150.55,
    formaPagamento: 'BOLETO', modoFrete: 'CIF', itens: [ESQUADRIA, PORTA],
    parcelas: [{ vencimento: '2027-01-20', valor: 2075.27 }, { vencimento: '2027-02-20', valor: 2075.28 }],
}

export function dados(m?: { emitente?: Partial<EmitenteLido>; destinatario?: DestinatarioLido | null; venda?: Partial<VendaLida>; serie?: number | null; numero?: number | null }): DadosDoRascunho {
    return {
        emitente: { ...EMITENTE, ...(m?.emitente ?? {}) },
        destinatario: m && 'destinatario' in m ? m.destinatario : CLIENTE_SP,
        venda: { ...VENDA, ...(m?.venda ?? {}) },
        numeracao: { serie: m && 'serie' in m ? m.serie : 1, proximoNumero: m && 'numero' in m ? m.numero : 501 },
    }
}

export const ESCOLHAS_COMPLETAS = { indPres: 9 as const }
export const ITEM_ESQUADRIA = ESQUADRIA
export const ITEM_PORTA = PORTA

/**
 * O FATURAMENTO PARCIAL (dono do produto, 29/12/2026: "43 PVC — vou levar o PVC ou uma fração"): uma venda de 43 m de perfil de PVC, com
 * desconto, e impostos escolhidos para que o arredondamento por nota NÃO feche sozinho em três notas (20 + 13 + 10): o ICMS de R$ 271,02 em
 * partes arredondadas dá 126,06 + 81,94 + 63,03 = 271,03. É o resíduo na última nota que fecha a soma.
 */
export const ITEM_PVC: ItemLido = {
    saleItemId: 'si-pvc', productId: 'p-pvc', serviceId: null, descricaoManual: null,
    produto: {
        codigo: 'PVC-60', nome: 'Perfil de PVC branco 60 mm', ncm: '3916.20.00', unidade: 'M', tipo: 'PRODUZIDO', origem: 0,
        cstIcms: '00', cstPisCofins: '01', cstIpi: '50', ipiEnquadramento: '999', cstIbsCbs: '000', cclassTrib: '000001', cest: null, gtin: null,
    },
    quantidade: 43, valorUnitario: 37.37, desconto: 12.35, frete: 0, outras: 0, regimeDaFormacao: 'LUCRO_REAL',
    tributos: [
        { type: 'ICMS', base: 1594.24, rate_pct: 0.17, amount: 271.02 },
        { type: 'PIS', base: 1594.56, rate_pct: 0.0165, amount: 26.31 },
        { type: 'COFINS', base: 1594.56, rate_pct: 0.076, amount: 121.19 },
        { type: 'IPI', base: 1594.56, rate_pct: 0.05, amount: 79.73 },
        { type: 'IBS', base: 1594.56, rate_pct: 0.001, amount: 1.59 },
        { type: 'CBS', base: 1594.56, rate_pct: 0.009, amount: 14.35 },
    ],
}

/** A venda dos 43 PVC: 1.606,91 − 12,35 de desconto + 79,73 de IPI = 1.674,29, em duas parcelas. */
export function dadosDoPvc(itens: ItemLido[] = [ITEM_PVC], valorFinal = 1674.29) {
    const c = Math.round(valorFinal * 100)
    const primeira = Math.floor(c / 2)
    return dados({ venda: { itens, valorFinal, parcelas: [{ vencimento: '2027-01-20', valor: primeira / 100 }, { vencimento: '2027-02-20', valor: (c - primeira) / 100 }] } })
}
