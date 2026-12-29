/**
 * O LEIAUTE DA EFD ICMS/IPI que este gerador escreve (dono do produto, 29/12/2026: "a prioridade é o SPED e os blocos que a contabilidade
 * costuma usar"). Fontes oficiais lidas em 29/12/2026:
 *  - Guia Prático da EFD ICMS/IPI, versão 3.2.5 (atualização de 09/10/2026, publicado em gov.br/sped em 11/12/2026);
 *  - Nota Técnica 2025.001 v1.0 (leiaute 020, válido de 01/01/2026 a 31/12/2026, Ato COTEPE 79/2025) e Nota Técnica 2026.001 v1.0 (leiaute
 *    021, válido a partir de 01/01/2027): a Tabela Versão do Leiaute (item 3.1.1) e as características do arquivo (item 2.1.1: texto ISO-8859-1,
 *    pipe no início e no fim de cada campo, CR LF ao fim de cada linha).
 * Os registros abaixo têm os mesmos campos no 020 e no 021 (o 021 muda o C197 e o C597, que este gerador não escreve).
 *
 * A versão do leiaute é validada pela DATA FINAL do arquivo (Guia, 0000, campo 02): fora das duas versões conferidas, o gerador recusa com o
 * nome, em vez de escrever um código que não foi lido.
 */

export type DefinicaoDoRegistro = {
    /** Os campos na ordem do leiaute, com o REG no primeiro. */
    campos: readonly string[]
    /** Nível hierárquico do Guia (0 a 5). */
    nivel: number
    /** O registro pai (o do nível acima), ou null nos de nível 0 e 1. */
    pai: string | null
}

const d = (nivel: number, pai: string | null, campos: string): DefinicaoDoRegistro => ({ nivel, pai, campos: campos.split(' ') })

/** Os registros que o gerador escreve e os que o validador confere (C100/C170/C190/0150, para o Bloco C de entrada, que vem a seguir). */
export const REGISTROS: Record<string, DefinicaoDoRegistro> = {
    '0000': d(0, null, 'REG COD_VER COD_FIN DT_INI DT_FIN NOME CNPJ CPF UF IE COD_MUN IM SUFRAMA IND_PERFIL IND_ATIV'),
    '0001': d(1, null, 'REG IND_MOV'),
    '0002': d(2, '0001', 'REG CLAS_ESTAB_IND'),
    '0005': d(2, '0001', 'REG FANTASIA CEP END NUM COMPL BAIRRO FONE FAX EMAIL'),
    '0100': d(2, '0001', 'REG NOME CPF CRC CNPJ CEP END NUM COMPL BAIRRO FONE FAX EMAIL COD_MUN'),
    '0150': d(2, '0001', 'REG COD_PART NOME COD_PAIS CNPJ CPF IE COD_MUN SUFRAMA END NUM COMPL BAIRRO'),
    '0190': d(2, '0001', 'REG UNID DESCR'),
    '0200': d(2, '0001', 'REG COD_ITEM DESCR_ITEM COD_BARRA COD_ANT_ITEM UNID_INV TIPO_ITEM COD_NCM EX_IPI COD_GEN COD_LST ALIQ_ICMS CEST'),
    '0220': d(3, '0200', 'REG UNID_CONV FAT_CONV COD_BARRA'),
    '0990': d(1, null, 'REG QTD_LIN_0'),
    'B001': d(1, null, 'REG IND_DAD'),
    'B990': d(1, null, 'REG QTD_LIN_B'),
    'C001': d(1, null, 'REG IND_MOV'),
    'C100': d(2, 'C001', 'REG IND_OPER IND_EMIT COD_PART COD_MOD COD_SIT SER NUM_DOC CHV_NFE DT_DOC DT_E_S VL_DOC IND_PGTO VL_DESC VL_ABAT_NT VL_MERC IND_FRT VL_FRT VL_SEG VL_OUT_DA VL_BC_ICMS VL_ICMS VL_BC_ICMS_ST VL_ICMS_ST VL_IPI VL_PIS VL_COFINS VL_PIS_ST VL_COFINS_ST'),
    'C170': d(3, 'C100', 'REG NUM_ITEM COD_ITEM DESCR_COMPL QTD UNID VL_ITEM VL_DESC IND_MOV CST_ICMS CFOP COD_NAT VL_BC_ICMS ALIQ_ICMS VL_ICMS VL_BC_ICMS_ST ALIQ_ST VL_ICMS_ST IND_APUR CST_IPI COD_ENQ VL_BC_IPI ALIQ_IPI VL_IPI CST_PIS VL_BC_PIS ALIQ_PIS_PERC QUANT_BC_PIS ALIQ_PIS_REAIS VL_PIS CST_COFINS VL_BC_COFINS ALIQ_COFINS_PERC QUANT_BC_COFINS ALIQ_COFINS_REAIS VL_COFINS COD_CTA VL_ABAT_NT'),
    'C190': d(3, 'C100', 'REG CST_ICMS CFOP ALIQ_ICMS VL_OPR VL_BC_ICMS VL_ICMS VL_BC_ICMS_ST VL_ICMS_ST VL_RED_BC VL_IPI COD_OBS'),
    'C990': d(1, null, 'REG QTD_LIN_C'),
    'D001': d(1, null, 'REG IND_MOV'),
    'D990': d(1, null, 'REG QTD_LIN_D'),
    'E001': d(1, null, 'REG IND_MOV'),
    'E990': d(1, null, 'REG QTD_LIN_E'),
    'G001': d(1, null, 'REG IND_MOV'),
    'G990': d(1, null, 'REG QTD_LIN_G'),
    'H001': d(1, null, 'REG IND_MOV'),
    'H005': d(2, 'H001', 'REG DT_INV VL_INV MOT_INV'),
    'H010': d(3, 'H005', 'REG COD_ITEM UNID QTD VL_UNIT VL_ITEM IND_PROP COD_PART TXT_COMPL COD_CTA VL_ITEM_IR'),
    'H990': d(1, null, 'REG QTD_LIN_H'),
    'K001': d(1, null, 'REG IND_MOV'),
    'K010': d(2, 'K001', 'REG IND_TP_LEIAUTE'),
    'K100': d(2, 'K001', 'REG DT_INI DT_FIN'),
    'K200': d(3, 'K100', 'REG DT_EST COD_ITEM QTD IND_EST COD_PART'),
    'K230': d(3, 'K100', 'REG DT_INI_OP DT_FIN_OP COD_DOC_OP COD_ITEM QTD_ENC'),
    'K235': d(4, 'K230', 'REG DT_SAIDA COD_ITEM QTD COD_INS_SUBST'),
    'K990': d(1, null, 'REG QTD_LIN_K'),
    '1001': d(1, null, 'REG IND_MOV'),
    '1990': d(1, null, 'REG QTD_LIN_1'),
    '9001': d(1, null, 'REG IND_MOV'),
    '9900': d(2, '9001', 'REG REG_BLC QTD_REG_BLC'),
    '9990': d(1, null, 'REG QTD_LIN_9'),
    '9999': d(0, null, 'REG QTD_LIN'),
}

/** A ordem obrigatória dos blocos (Guia, Capítulo II, "Tabela Blocos"). */
export const ORDEM_DOS_BLOCOS = ['0', 'B', 'C', 'D', 'E', 'G', 'H', 'K', '1', '9'] as const

export const blocoDe = (reg: string) => reg.charAt(0)

/**
 * A Tabela Versão do Leiaute (NT 2025.001 e NT 2026.001, item 3.1.1), só nas versões conferidas: 020 (01/01/2026 a 31/12/2026) e 021
 * (a partir de 01/01/2027). `dataFinal` em AAAA-MM-DD.
 */
export function codigoDaVersao(dataFinal: string): { ok: true; codVer: '020' | '021' } | { ok: false; motivo: string } {
    const ano = Number(dataFinal.slice(0, 4))
    if (ano === 2026) return { ok: true, codVer: '020' }
    if (ano === 2027) return { ok: true, codVer: '021' }
    return { ok: false, motivo: `o leiaute da EFD ICMS/IPI para ${ano} não foi conferido neste gerador (conferidos: 020 para 2026, NT 2025.001; 021 para 2027, NT 2026.001)` }
}

/** O código IBGE de cada UF (os dois primeiros dígitos do código de município; também o cUF da chave da NF-e). */
export const CODIGO_IBGE_DA_UF: Record<string, string> = {
    RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17', MA: '21', PI: '22', CE: '23', RN: '24', PB: '25', PE: '26', AL: '27',
    SE: '28', BA: '29', MG: '31', ES: '32', RJ: '33', SP: '35', PR: '41', SC: '42', RS: '43', MS: '50', MT: '51', GO: '52', DF: '53',
}

/** TIPO_ITEM do 0200 (Guia 3.2.5, campo 07). */
export const TIPOS_DE_ITEM: Record<string, string> = {
    '00': 'Mercadoria para revenda', '01': 'Matéria-prima', '02': 'Embalagem', '03': 'Produto em processo', '04': 'Produto acabado', '05': 'Subproduto',
    '06': 'Produto intermediário', '07': 'Material de uso e consumo', '08': 'Ativo imobilizado', '09': 'Serviços', '10': 'Outros insumos', '99': 'Outras',
}
/** Os tipos que entram no K200 (Guia, K200 campo 03) e, sem o 06, no K235 (campo 03, validação d). */
export const TIPOS_DO_K200 = ['00', '01', '02', '03', '04', '05', '06', '10']
export const TIPOS_DO_K235 = ['00', '01', '02', '03', '04', '05', '10']
/** Os tipos dispensados do NCM no 0200 quando IND_ATIV = 0 (Guia, 0200 campo 08). */
export const TIPOS_SEM_NCM = ['07', '08', '09', '10', '99']

/**
 * Tabela 4.5.5 — Classificação de Contribuintes do IPI (0002). Tabela EXTERNA da RFB: o portal sped.rfb.gov.br não abriu nesta sessão; os
 * códigos foram transcritos de uma reprodução (vriconsulting.com.br, "Tabela 4.5.5 da EFD-ICMS/IPI"). Conferir no PVA antes de tratar como
 * definitiva.
 */
export const CLASSIFICACAO_DO_IPI: Record<string, string> = {
    '00': 'Industrial - Transformação', '01': 'Industrial - Beneficiamento', '02': 'Industrial - Montagem', '03': 'Industrial - Acondicionamento ou Reacondicionamento',
    '04': 'Industrial - Renovação ou Recondicionamento', '05': 'Equiparado a industrial - Por opção', '06': 'Equiparado a industrial - Importação Direta',
    '07': 'Equiparado a industrial - Por lei específica', '08': 'Equiparado a industrial - Não enquadrado nos códigos 05, 06 ou 07', '09': 'Outros',
}

/** H005, MOT_INV (Guia 3.2.5). Só o 01 é escrito: 02 a 05 pedem o H020 (CST e base por item) e 06 pede o H030, que o sistema não tem. */
export const MOTIVOS_DO_INVENTARIO: Record<string, string> = {
    '01': 'No final do período', '02': 'Na mudança de forma de tributação da mercadoria (ICMS)', '03': 'Na solicitação da baixa cadastral, paralisação temporária e outras situações',
    '04': 'Na alteração de regime de pagamento – condição do contribuinte', '05': 'Por determinação dos fiscos',
    '06': 'Para controle das mercadorias sujeitas ao regime de substituição tributária',
}

/** K010, IND_TP_LEIAUTE (Guia 3.2.5) e a opção de não apresentar o Bloco K. */
export const LEIAUTES_DO_BLOCO_K: Record<string, string> = {
    '0': 'Simplificado (K200 e K230, sem o K235)', '1': 'Completo (K200, K230 e K235)', '2': 'Restrito aos saldos de estoque (só o K200)',
    SEM_BLOCO_K: 'Sem Bloco K (estabelecimento dispensado: K001 sem dados)',
}

/** A descrição das unidades do estoque e dos produtos (0190, DESCR). Unidade fora daqui é descrita pelo próprio código. */
export const DESCRICAO_DA_UNIDADE: Record<string, string> = {
    UN: 'Unidade', PC: 'Peça', PAR: 'Par', M: 'Metro', M2: 'Metro quadrado', M3: 'Metro cúbico', BR: 'Barra', KG: 'Quilograma', G: 'Grama', CX: 'Caixa',
    RL: 'Rolo', L: 'Litro', ML: 'Mililitro', JG: 'Jogo', CM: 'Centímetro', MM: 'Milímetro', KM: 'Quilômetro',
}
