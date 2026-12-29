import type { ExpenseGroupKey } from '@/constants/cashier-category'

export interface ExpenseSetupItem {
  key: string
  label: string
  expense_group: ExpenseGroupKey
}

/** Bloco 1: Mão de obra produtiva */
export const BLOCK_MAO_DE_OBRA_PRODUTIVA: ExpenseSetupItem[] = [
  { key: 'SALARIOS_PRODUCAO', label: 'Salários Produção', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'DECIMO_TERCEIRO_PRODUCAO', label: 'Décimo Terceiro (Setor Produtivo)', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'FERIAS_COLABORADORES_PRODUCAO', label: 'Férias Colaboradores (Setor Produtivo)', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'FGTS_PRODUCAO', label: 'FGTS (Setor Produtivo)', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'HORAS_EXTRAS_SALARIOS', label: 'Horas Extras - Salários', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'INSS_PRODUCAO', label: 'INSS (Setor Produtivo)', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'INSS_PATRONAL_PRODUCAO', label: 'INSS Patronal (Setor Produtivo)', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'PLANO_DE_SAUDE_PRODUCAO', label: 'Plano de Saúde (Setor Produtivo)', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'RAT_FAP_PRODUCAO', label: 'RAT / FAP', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'VALE_ALIMENTACAO_PRODUCAO', label: 'Vale Alimentação (Setor Produtivo)', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'VALE_TRANSPORTE_PRODUCAO', label: 'Vale Transporte (Setor Produtivo)', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
  { key: 'MAO_DE_OBRA_TERCEIRIZADA', label: 'Mão de Obra Produtiva Terceirizada - Passível de crédito', expense_group: 'MAO_DE_OBRA_PRODUTIVA' },
]

/** Bloco 2: Mão de obra administrativa */
export const BLOCK_MAO_DE_OBRA_ADMINISTRATIVA: ExpenseSetupItem[] = [
  { key: 'PRO_LABORE', label: 'Pró Labore', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'SALARIOS_ADMINISTRATIVOS', label: 'Salários Administrativos', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'SALARIOS_COMERCIAIS', label: 'Salários Comerciais', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'DECIMO_TERCEIRO_PRO_LABORE_ADMIN_COMER', label: 'Décimo Terceiro (Pró-Labo/ Admin/ Comer)', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'FERIAS_COLABORADORES_PRO_LABORE_ADMIN_COMER', label: 'Férias Colaboradores (Pró-Labo/ Admin/ Comer)', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'FGTS_PRO_LABORE_ADMIN_COMER', label: 'FGTS (Pró-Labo/ Admin/ Comer)', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'HORAS_EXTRAS_SALARIOS', label: 'Horas Extras - Salários', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'INSS_PRO_LABORE_ADMIN_COMER', label: 'INSS (Pró-Labo/ Admin/ Comer)', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'INSS_PATRONAL_ADMIN', label: 'INSS Patronal (Pró-Labo/ Admin/ Comer)', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'PLANO_DE_SAUDE_PRO_LABORE_ADMIN_COMER', label: 'Plano de Saúde (Pró-Labo/ Admin/ Comer)', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'RAT_FAP_ADMIN', label: 'RAT / FAP', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'VALE_ALIMENTACAO_PRO_LABORE_ADMIN_COMER', label: 'Vale Alimentação (Pró-Labo/ Admin/ Comer)', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { key: 'VALE_TRANSPORTE_PRO_LABORE_ADMIN_COMER', label: 'Vale Transporte (Pró-Labo/ Admin/ Comer)', expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
]

/** Bloco 3: Despesas fixas */
export const BLOCK_DESPESAS_FIXAS: ExpenseSetupItem[] = [
  { key: 'AGUA', label: 'Água / Esgoto', expense_group: 'DESPESA_FIXA' },
  { key: 'ALUGUEL', label: 'Aluguel', expense_group: 'DESPESA_FIXA' },
  { key: 'APLICACOES_CONSORCIOS', label: 'Aplicações / Consórcios', expense_group: 'DESPESA_FIXA' },
  { key: 'CONSULTORIA', label: 'Consultoria', expense_group: 'DESPESA_FIXA' },
  { key: 'CONTABILIDADE', label: 'Contabilidade', expense_group: 'DESPESA_FIXA' },
  { key: 'DEPRECIACAO', label: 'Depreciação', expense_group: 'DESPESA_FIXA' },
  { key: 'EMPRESTIMOS', label: 'Empréstimos / Financiamentos', expense_group: 'DESPESA_FIXA' },
  { key: 'ENERGIA_ELETRICA', label: 'Energia Elétrica', expense_group: 'DESPESA_FIXA' },
  { key: 'IMPOSTOS_IPTU_IPVA', label: 'Impostos IPTU / IPVA', expense_group: 'DESPESA_FIXA' },
  { key: 'INTERNET', label: 'Internet', expense_group: 'DESPESA_FIXA' },
  { key: 'SAUDE_TRABALHISTA_OCUPACIONAL', label: 'Saúde Trabalhista / Ocupacional', expense_group: 'DESPESA_FIXA' },
  { key: 'SEGURANCA_MONITORAMENTO', label: 'Segurança / Monitoramento', expense_group: 'DESPESA_FIXA' },
  { key: 'SEGUROS_IMOVEIS_VEICULOS', label: 'Seguros Imóveis e Veículos', expense_group: 'DESPESA_FIXA' },
  { key: 'SISTEMA_DE_GESTAO_SOFTWARES', label: 'Sistema de Gestão / Softwares', expense_group: 'DESPESA_FIXA' },
  { key: 'TAXAS_LICENCIAMENTO', label: 'Taxas de Licenças', expense_group: 'DESPESA_FIXA' },
  { key: 'TELEFONE', label: 'Telefone', expense_group: 'DESPESA_FIXA' },
]

/** Bloco 4: Despesas variáveis */
export const BLOCK_DESPESAS_VARIAVEIS: ExpenseSetupItem[] = [
  { key: 'COMBUSTIVEIS', label: 'Combustíveis', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'CORREIOS', label: 'Correios', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'DEPARTAMENTO_JURIDICO', label: 'Departamento Jurídico', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'EMBALAGENS_DIVERSAS', label: 'Embalagens Diversas', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'MANUTENCOES', label: 'Manutenções', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'MARKETING_PUBLICIDADES_E_RELACIONADOS', label: 'Marketing (publicidades e relacionados)', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'PEDAGIOS', label: 'Pedágios e Estacionamentos', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'MULTAS_TRANSITO', label: 'Multas de Trânsito', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'RESCISOES_INDENIZACOES', label: 'Recisões / Indenizações', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'TERCERIZACOES', label: 'Terceirizações (prestadores de serviços)', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'USO_E_CONSUMO', label: 'Uso e Consumo', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'VALE_ALIMENTACAO_TERCERIZADOS', label: 'Vale Alimentação', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'VIAGENS_HOTEIS_PASSAGENS_ALIMENTACAO_ETC', label: 'Viagens (hotéis / passagens / alimentação / ETC)', expense_group: 'DESPESA_VARIAVEL' },
]

/** Bloco 5: Atividades terceirizadas operacionais de entrega */
export const BLOCK_ATIVIDADES_TERCEIRIZADAS: ExpenseSetupItem[] = [
  { key: 'FRETES_LOGISTICA_ENTREGA_TERCEIRIZADOS', label: 'Fretes / Logísticas de entrega Terceirizados', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
  { key: 'SEGURO_TRANSPORTE_ENTREGA', label: 'Seguro de transporte entrega', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
  { key: 'DESPESAS_ACESSORIAS', label: 'Despesas Acessórias', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
  { key: 'GASTOS_LOGISTICAS_EXTERNAS', label: 'Gastos com logísticas externas', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
]

/** Bloco 6: Comissões */
export const BLOCK_COMISSOES: ExpenseSetupItem[] = [
  { key: 'COMISSOES_DE_VENDA', label: 'Comissões de Venda', expense_group: 'COMISSOES' },
]

/** Bloco 6.5 (EPIC-RT v8): RT — Comissão Reserva Técnica (não afeta a precificação) */
export const BLOCK_RESERVA_TECNICA: ExpenseSetupItem[] = [
  { key: 'COMISSAO_RESERVA_TECNICA', label: 'RT - Comissão Reserva Técnica', expense_group: 'RESERVA_TECNICA' },
]

/** Bloco 7: Lucro */
export const BLOCK_LUCRO: ExpenseSetupItem[] = [
  { key: 'INVESTIMENTOS_MAQUINAS_E_EQUIPAMENTOS', label: 'Investimentos (máquinas, equipamentos, expansão e melhorias)', expense_group: 'LUCRO' },
  { key: 'DISTRIBUICAO_DE_LUCROS', label: 'Distribuição de Lucros', expense_group: 'LUCRO' },
]

/** Bloco custo dos produtos — para todos os regimes */
export const BLOCK_CUSTO_PRODUTOS: ExpenseSetupItem[] = [
  { key: 'FORNECEDORES', label: 'Fornecedores - Produtos para Revenda', expense_group: 'CUSTO_PRODUTOS' },
  { key: 'MATERIA_PRIMA_BASE_DOS_PROD_ROUPA_ALIMENTO_MADEIRA', label: 'Matéria Prima - Base dos produtos', expense_group: 'CUSTO_PRODUTOS' },
  { key: 'EMBALAGENS', label: 'Embalagens Individuais', expense_group: 'CUSTO_PRODUTOS' },
  { key: 'FRETES_FOB', label: 'Fretes FOB (Valores relacionados a compra de suprimentos)', expense_group: 'CUSTO_PRODUTOS' },
]

/** Bloco Impostos — Simples Nacional (apenas para dropdown genérico) */
export const BLOCK_IMPOSTOS_SIMPLES: ExpenseSetupItem[] = [
  { key: 'REGIME_TRIBUTARIO_SIMPLES', label: 'Simples Nacional', expense_group: 'REGIME_TRIBUTARIO' },
  { key: 'IMPOSTO_DAS', label: 'DAS (Documento de Arrecadação do Simples Nacional)', expense_group: 'REGIME_TRIBUTARIO' },
  { key: 'IMPOSTOS_IPTU_IPVA', label: 'Impostos IPTU / IPVA', expense_group: 'DESPESA_FIXA' },
  { key: 'MEI', label: 'MEI (Microempreendedor Individual)', expense_group: 'DESPESA_FIXA' },
  { key: 'IMPOSTO_OUTROS', label: 'Imposto Outros', expense_group: 'IMPOSTO' },
]

/** Bloco Impostos sobre o faturamento (Por fora) — Lucro Real / Lucro Presumido */
export const BLOCK_IMPOSTOS_LUCRO: ExpenseSetupItem[] = [
  { key: 'IMPOSTO_CBS', label: 'CBS (Contribuição sobre Bens e Serviços)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IBS', label: 'IBS (Imposto sobre Bens e Serviços)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS', label: 'ICMS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS_DIFAL', label: 'ICMS DIFAL', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS_ST', label: 'ICMS-ST (Substituição Tributária)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IPI', label: 'IPI', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IS', label: 'IS (Imposto Seletivo)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ISS_RETIDO', label: 'ISS retido pelo cliente / devido na venda', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_PIS_COFINS', label: 'PIS / COFINS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_PIS_COFINS_MONOFASICO', label: 'PIS/COFINS Monofásico', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_FCP', label: 'FCP (Fundo de Combate à Pobreza)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_DARF', label: 'Imposto DARF', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_GA', label: 'Imposto Guia Arrecadação (GA)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_GARE', label: 'Imposto GARE', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_GPS', label: 'Imposto GPS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ISS', label: 'Imposto ISS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_OUTROS', label: 'Imposto Outros', expense_group: 'IMPOSTO' },
]

/** Bloco Impostos sobre o Lucro — Lucro Real */
export const BLOCK_IMPOSTOS_SOBRE_LUCRO_LR: ExpenseSetupItem[] = [
  { key: 'IMPOSTO_IRPJ', label: 'IRPJ (Imposto de Renda de Pessoa Jurídica)', expense_group: 'IMPOSTO_LUCRO' },
  { key: 'IMPOSTO_CSLL', label: 'CSLL (Contribuição Social sobre o Lucro Líquido)', expense_group: 'IMPOSTO_LUCRO' },
  { key: 'IMPOSTO_ALIQUOTA_ADICIONAL_IRPJ', label: 'Alíquota Adicional da parcela do IRPJ', expense_group: 'IMPOSTO_LUCRO' },
]

/** Bloco Impostos sobre o Faturamento (Por dentro) — Lucro Real */
export const BLOCK_IMPOSTOS_FATURAMENTO_DENTRO_LR: ExpenseSetupItem[] = [
  { key: 'ICMS_PROPRIO', label: 'ICMS Próprio', expense_group: 'IMPOSTO_FATURAMENTO_DENTRO' },
  { key: 'PIS_POR_DENTRO', label: 'PIS', expense_group: 'IMPOSTO_FATURAMENTO_DENTRO' },
  { key: 'COFINS_POR_DENTRO', label: 'COFINS', expense_group: 'IMPOSTO_FATURAMENTO_DENTRO' },
  { key: 'DAS_FATURAMENTO_DENTRO', label: 'DAS (imposto sobre vendas)', expense_group: 'IMPOSTO_FATURAMENTO_DENTRO' },
]

/** Bloco Impostos sobre faturamento — Lucro Presumido RET */
export const BLOCK_IMPOSTOS_PRESUMIDO_RET: ExpenseSetupItem[] = [
  { key: 'IMPOSTO_CBS', label: 'CBS (Contribuição sobre Bens e Serviços)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IBS', label: 'IBS (Imposto sobre Bens e Serviços)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS', label: 'ICMS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS_DIFAL', label: 'ICMS DIFAL', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS_ST', label: 'ICMS-ST (Substituição Tributária)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IPI', label: 'IPI', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IS', label: 'IS (Imposto Seletivo)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ISS_RETIDO', label: 'ISS retido pelo cliente / devido na venda', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_PIS_COFINS', label: 'PIS / COFINS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_PIS_COFINS_MONOFASICO', label: 'PIS/COFINS Monofásico', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_FCP', label: 'FCP (Fundo de Combate à Pobreza)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_RET', label: 'RET (Retenção na Fonte)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_DARF', label: 'Imposto DARF', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_GA', label: 'Imposto Guia Arrecadação (GA)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_GARE', label: 'Imposto GARE', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_GPS', label: 'Imposto GPS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ISS', label: 'Imposto ISS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_OUTROS', label: 'Imposto Outros', expense_group: 'IMPOSTO' },
]

/** Bloco completo de despesas LP RET — paridade com Simples Nacional (LP-RET-007/013) */
export const BLOCK_DESPESAS_LP_RET: ExpenseSetupItem[] = [
  // Impostos sobre faturamento (RET recolhido via DARF 1068 por obra)
  { key: 'IMPOSTO_RET', label: 'RET (IRPJ+CSLL+PIS+COFINS) — DARF 1068', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_RET_ISS', label: 'ISS Municipal (LP RET)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_RET_INSS', label: 'INSS Patronal (LP RET)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS', label: 'ICMS (materiais em obra)', expense_group: 'IMPOSTO' },
  // Retenções na fonte (dedução de receita)
  { key: 'INSS_RETIDO_FONTE', label: 'INSS Retido na Fonte (11% — cessão de mão de obra)', expense_group: 'DEDUCAO_RECEITA' },
  { key: 'ISS_RETIDO_TOMADOR', label: 'ISS Retido pelo Tomador', expense_group: 'DEDUCAO_RECEITA' },
  // Folha de pagamento
  { key: 'FOLHA_PAGAMENTO', label: 'Folha de Pagamento (CLT)', expense_group: 'MAO_DE_OBRA' },
  { key: 'ENCARGOS_FOLHA', label: 'Encargos Trabalhistas (FGTS, 13º, Férias)', expense_group: 'MAO_DE_OBRA' },
  // Custos diretos de obra
  { key: 'MATERIAIS_OBRA', label: 'Materiais de Obra', expense_group: 'CUSTO_PRODUTOS' },
  { key: 'SUBEMPREITADA', label: 'Subempreitada / Serviços Terceirizados', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
  { key: 'ALUGUEL_EQUIPAMENTOS', label: 'Aluguel de Equipamentos', expense_group: 'DESPESA_FIXA' },
  // Despesas administrativas
  { key: 'DESPESAS_ESCRITORIO', label: 'Despesas de Escritório e Administrativo', expense_group: 'DESPESA_FIXA' },
  { key: 'HONORARIOS_CONTABILIDADE', label: 'Honorários de Contabilidade', expense_group: 'DESPESA_FIXA' },
  { key: 'ALVARA_LICENCAS', label: 'Alvarás, Licenças e Taxas de Obra', expense_group: 'DESPESA_FIXA' },
  // Despesas financeiras
  { key: 'JUROS_ENCARGOS', label: 'Juros e Encargos Bancários', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'SEGUROS', label: 'Seguros (obra, equipamentos)', expense_group: 'DESPESA_FIXA' },
]

/** Bloco Impostos sobre compras — Lucro Presumido (CBS, IBS, ICMS, IPI) */
export const BLOCK_IMPOSTOS_COMPRAS_LP: ExpenseSetupItem[] = [
  { key: 'IMPOSTO_CBS', label: 'CBS (Contribuição sobre Bens e Serviços)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IBS', label: 'IBS (Imposto sobre Bens e Serviços)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS', label: 'ICMS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IPI', label: 'IPI', expense_group: 'IMPOSTO' },
]

/** Bloco Impostos sobre o Lucro — Lucro Presumido (igual ao LR) */
export const BLOCK_IMPOSTOS_SOBRE_LUCRO_LP: ExpenseSetupItem[] = [
  { key: 'IMPOSTO_IRPJ', label: 'IRPJ (Imposto de Renda de Pessoa Jurídica)', expense_group: 'IMPOSTO_LUCRO' },
  { key: 'IMPOSTO_CSLL', label: 'CSLL (Contribuição Social sobre o Lucro Líquido)', expense_group: 'IMPOSTO_LUCRO' },
  { key: 'IMPOSTO_ALIQUOTA_ADICIONAL_IRPJ', label: 'Alíquota Adicional da parcela do IRPJ', expense_group: 'IMPOSTO_LUCRO' },
]

/** Bloco Impostos sobre o Faturamento (Por dentro) — Lucro Presumido */
export const BLOCK_IMPOSTOS_FATURAMENTO_DENTRO_LP: ExpenseSetupItem[] = [
  { key: 'ICMS_PROPRIO', label: 'ICMS Próprio', expense_group: 'IMPOSTO_FATURAMENTO_DENTRO' },
  { key: 'PIS_POR_DENTRO', label: 'PIS (Cumulativo)', expense_group: 'IMPOSTO_FATURAMENTO_DENTRO' },
  { key: 'COFINS_POR_DENTRO', label: 'COFINS (Cumulativo)', expense_group: 'IMPOSTO_FATURAMENTO_DENTRO' },
  { key: 'DAS_FATURAMENTO_DENTRO', label: 'DAS (imposto sobre vendas)', expense_group: 'IMPOSTO_FATURAMENTO_DENTRO' },
]

/** Bloco Impostos sobre compras — Lucro Real */
export const BLOCK_IMPOSTOS_COMPRAS_LR: ExpenseSetupItem[] = [
  { key: 'IMPOSTO_IPI_CUSTO', label: 'IPI custo', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS_DIFAL', label: 'ICMS DIFAL', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_ICMS_ST', label: 'ICMS-ST (Substituição Tributária)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IS', label: 'IS (Imposto Seletivo)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_FCP', label: 'FCP (Fundo de Combate à Pobreza)', expense_group: 'IMPOSTO' },
]

/** Bloco Impostos Recuperáveis sobre compras — Lucro Real */
export const BLOCK_IMPOSTOS_RECUPERAVEIS_LR: ExpenseSetupItem[] = [
  { key: 'IMPOSTO_ICMS', label: 'ICMS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_PIS_COFINS', label: 'PIS/COFINS', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IPI', label: 'IPI', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_CBS', label: 'CBS (Contribuição sobre Bens e Serviços)', expense_group: 'IMPOSTO' },
  { key: 'IMPOSTO_IBS', label: 'IBS (Imposto sobre Bens e Serviços)', expense_group: 'IMPOSTO' },
]

/** Bloco Despesas financeiras */
export const BLOCK_DESPESAS_FINANCEIRAS: ExpenseSetupItem[] = [
  { key: 'JUROS', label: 'Juros', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'MULTA_POR_ATRASO', label: 'Multa por atraso', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'TAXAS_CARTAO', label: 'Taxas Cartão', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'TAXAS_BANCARIAS', label: 'Taxas Bancárias', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'TROCA_CHEQUE', label: 'Troca Cheque', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'IMPOSTO_IOF', label: 'IOF', expense_group: 'DESPESA_FINANCEIRA' },
]

/** Bloco SN: Custo dos produtos */
export const BLOCK_CUSTO_PRODUTOS_SN: ExpenseSetupItem[] = [
  { key: 'FORNECEDORES', label: 'Fornecedores - Produtos para Revenda', expense_group: 'CUSTO_PRODUTOS' },
  { key: 'MATERIA_PRIMA_BASE_DOS_PROD_ROUPA_ALIMENTO_MADEIRA', label: 'Matéria Prima - Base dos produtos', expense_group: 'CUSTO_PRODUTOS' },
  { key: 'EMBALAGENS', label: 'Embalagens Individuais', expense_group: 'CUSTO_PRODUTOS' },
  { key: 'FRETES_FOB', label: 'Fretes FOB (Valores relacionados a compra de suprimentos)', expense_group: 'CUSTO_PRODUTOS' },
]

/** Bloco SN: Despesas Fixas */
export const BLOCK_DESPESAS_FIXAS_SN: ExpenseSetupItem[] = [
  { key: 'AGUA', label: 'Água / Esgoto', expense_group: 'DESPESA_FIXA' },
  { key: 'ALUGUEL', label: 'Aluguel', expense_group: 'DESPESA_FIXA' },
  { key: 'APLICACOES_CONSORCIOS', label: 'Aplicações / Consórcios', expense_group: 'DESPESA_FIXA' },
  { key: 'CONSULTORIA', label: 'Consultoria', expense_group: 'DESPESA_FIXA' },
  { key: 'CONTABILIDADE', label: 'Contabilidade', expense_group: 'DESPESA_FIXA' },
  { key: 'DEPRECIACAO', label: 'Depreciação', expense_group: 'DESPESA_FIXA' },
  { key: 'EMPRESTIMOS', label: 'Empréstimos / Financiamentos', expense_group: 'DESPESA_FIXA' },
  { key: 'ENERGIA_ELETRICA', label: 'Energia Elétrica', expense_group: 'DESPESA_FIXA' },
  { key: 'IMPOSTOS_IPTU_IPVA', label: 'Impostos IPTU / IPVA', expense_group: 'DESPESA_FIXA' },
  { key: 'INTERNET', label: 'Internet', expense_group: 'DESPESA_FIXA' },
  { key: 'MEI', label: 'MEI (Microempreendedor Individual)', expense_group: 'DESPESA_FIXA' },
  { key: 'SAUDE_TRABALHISTA_OCUPACIONAL', label: 'Saúde Trabalhista / Ocupacional', expense_group: 'DESPESA_FIXA' },
  { key: 'SEGURANCA_MONITORAMENTO', label: 'Segurança / Monitoramento', expense_group: 'DESPESA_FIXA' },
  { key: 'SEGUROS_IMOVEIS_VEICULOS', label: 'Seguros Imóveis e Veículos', expense_group: 'DESPESA_FIXA' },
  { key: 'SISTEMA_DE_GESTAO_SOFTWARES', label: 'Sistema de Gestão / Softwares', expense_group: 'DESPESA_FIXA' },
  { key: 'TAXAS_LICENCIAMENTO', label: 'Taxas de Licenças', expense_group: 'DESPESA_FIXA' },
  { key: 'TELEFONE', label: 'Telefone', expense_group: 'DESPESA_FIXA' },
]

/** Bloco SN: Despesas Variáveis (sem atividades terceirizadas e sem comissões) */
export const BLOCK_DESPESAS_VARIAVEIS_SN: ExpenseSetupItem[] = [
  { key: 'COMBUSTIVEIS', label: 'Combustíveis', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'CORREIOS', label: 'Correios', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'DEPARTAMENTO_JURIDICO', label: 'Departamento jurídico', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'EMBALAGENS_DIVERSAS', label: 'Embalagens diversas', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'MANUTENCOES', label: 'Manutenções', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'MARKETING_PUBLICIDADES_E_RELACIONADOS', label: 'Marketing (publicidades e relacionados)', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'PEDAGIOS', label: 'Pedágios e Estacionamentos', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'MULTAS_TRANSITO', label: 'Multas de Trânsito', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'RESCISOES_INDENIZACOES', label: 'Rescisões / Indenizações', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'TERCERIZACOES', label: 'Terceirizações (prestadores de serviços)', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'USO_E_CONSUMO', label: 'Uso e consumo', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'VALE_ALIMENTACAO_TERCERIZADOS', label: 'Vale alimentação', expense_group: 'DESPESA_VARIAVEL' },
  { key: 'VIAGENS_HOTEIS_PASSAGENS_ALIMENTACAO_ETC', label: 'Viagens (hotéis / passagens / alimentação / etc)', expense_group: 'DESPESA_VARIAVEL' },
]

/** Bloco SN: Despesas Financeiras (sem Distribuição de lucros que vai para Lucro) */
export const BLOCK_DESPESAS_FINANCEIRAS_SN: ExpenseSetupItem[] = [
  { key: 'JUROS', label: 'Juros', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'MULTA_POR_ATRASO', label: 'Multa por atraso', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'TAXAS_CARTAO', label: 'Taxas cartão', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'TAXAS_BANCARIAS', label: 'Taxas bancárias', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'TROCA_CHEQUE', label: 'Troca cheque', expense_group: 'DESPESA_FINANCEIRA' },
  { key: 'IMPOSTO_IOF', label: 'IOF', expense_group: 'DESPESA_FINANCEIRA' },
]

/** Bloco SN: Atividades terceirizadas operacionais de entrega */
export const BLOCK_ATIVIDADES_TERCEIRIZADAS_SN: ExpenseSetupItem[] = [
  { key: 'FRETES_LOGISTICA_ENTREGA_TERCEIRIZADOS', label: 'Fretes / Logísticas de entrega terceirizados', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
  { key: 'SEGURO_TRANSPORTE_ENTREGA', label: 'Seguro de transporte entrega', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
  { key: 'DESPESAS_ACESSORIAS', label: 'Despesas acessórias', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
  { key: 'GASTOS_LOGISTICAS_EXTERNAS', label: 'Gastos com logísticas externas', expense_group: 'ATIVIDADES_TERCEIRIZADAS' },
]

/** Bloco SN: Regime tributário */
export const BLOCK_REGIME_TRIBUTARIO_SN: ExpenseSetupItem[] = [
  { key: 'REGIME_TRIBUTARIO_SIMPLES', label: 'Simples Nacional', expense_group: 'REGIME_TRIBUTARIO' },
  { key: 'IMPOSTO_DAS', label: 'DAS (Documento de Arrecadação do Simples Nacional)', expense_group: 'REGIME_TRIBUTARIO' },
]

/** Bloco SN: Comissões */
export const BLOCK_COMISSOES_SN: ExpenseSetupItem[] = [
  { key: 'COMISSOES_DE_VENDA', label: 'Comissões de venda', expense_group: 'COMISSOES' },
]

/** Bloco SN: Lucro */
export const BLOCK_LUCRO_SN: ExpenseSetupItem[] = [
  { key: 'INVESTIMENTOS_MAQUINAS_E_EQUIPAMENTOS', label: 'Investimentos (máquinas, equipamentos, expansão e melhorias)', expense_group: 'LUCRO' },
  { key: 'DISTRIBUICAO_DE_LUCROS', label: 'Distribuição de lucros', expense_group: 'LUCRO' },
]

export interface ExpenseSetupBlockDef {
  id: number
  title: string
  subtitle: string
  categoryLabel: string
  items: ExpenseSetupItem[]
  expense_group: ExpenseGroupKey
}

export const EXPENSE_SETUP_BLOCKS: ExpenseSetupBlockDef[] = [
  {
    id: 1,
    title: 'Custo dos produtos',
    subtitle: 'Preencha os custos de aquisição e insumos dos produtos que você revende ou fabrica.',
    categoryLabel: 'Custo dos Produtos',
    items: BLOCK_CUSTO_PRODUTOS,
    expense_group: 'CUSTO_PRODUTOS',
  },
  {
    id: 2,
    title: 'Mão de obra produtiva',
    subtitle: 'Preencha os valores que se aplicam à equipe produtiva. Não é obrigatório preencher todos.',
    categoryLabel: 'Mão de Obra Produtiva',
    items: BLOCK_MAO_DE_OBRA_PRODUTIVA,
    expense_group: 'MAO_DE_OBRA_PRODUTIVA',
  },
  {
    id: 3,
    title: 'Mão de obra administrativa',
    subtitle: 'Preencha os valores que se aplicam à equipe administrativa e comercial.',
    categoryLabel: 'Mão de Obra Administrativa',
    items: BLOCK_MAO_DE_OBRA_ADMINISTRATIVA,
    expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA',
  },
  {
    id: 4,
    title: 'Despesas fixas',
    subtitle: 'Preencha o valor nas linhas que se aplicam. Os valores serão distribuídos no cálculo de preço.',
    categoryLabel: 'Despesa Fixa',
    items: BLOCK_DESPESAS_FIXAS,
    expense_group: 'DESPESA_FIXA',
  },
  {
    id: 5,
    title: 'Despesas variáveis',
    subtitle: 'Despesas que variam conforme a produção ou as vendas.',
    categoryLabel: 'Despesa Variável',
    items: BLOCK_DESPESAS_VARIAVEIS,
    expense_group: 'DESPESA_VARIAVEL',
  },
  {
    id: 6,
    title: 'Atividades terceirizadas operacionais de entrega',
    subtitle: 'Custos com logística e entrega terceirizados.',
    categoryLabel: 'Atividades Terceirizadas',
    items: BLOCK_ATIVIDADES_TERCEIRIZADAS,
    expense_group: 'ATIVIDADES_TERCEIRIZADAS',
  },
  {
    id: 7,
    title: 'Despesas financeiras',
    subtitle: 'Taxas, juros e demais despesas financeiras.',
    categoryLabel: 'Despesa Financeira',
    items: BLOCK_DESPESAS_FINANCEIRAS,
    expense_group: 'DESPESA_FINANCEIRA',
  },
  {
    id: 8,
    title: 'Comissões',
    subtitle: 'Comissões de venda pagas à equipe comercial.',
    categoryLabel: 'Comissões',
    items: BLOCK_COMISSOES,
    expense_group: 'COMISSOES',
  },
  {
    id: 9,
    title: 'Lucro',
    subtitle: 'Investimentos e distribuição de lucros.',
    categoryLabel: 'Lucro',
    items: BLOCK_LUCRO,
    expense_group: 'LUCRO',
  },
]

/** 10 blocos para Simples Nacional / MEI */
export const EXPENSE_SETUP_BLOCKS_SN: ExpenseSetupBlockDef[] = [
  {
    id: 1,
    title: 'Custo dos produtos',
    subtitle: 'Preencha os custos de aquisição e insumos dos produtos que você revende ou fabrica.',
    categoryLabel: 'Custo dos Produtos',
    items: BLOCK_CUSTO_PRODUTOS_SN,
    expense_group: 'CUSTO_PRODUTOS',
  },
  {
    id: 2,
    title: 'Mão de obra produtiva',
    subtitle: 'Preencha os valores que se aplicam à equipe produtiva. Não é obrigatório preencher todos.',
    categoryLabel: 'Mão de Obra Produtiva',
    items: BLOCK_MAO_DE_OBRA_PRODUTIVA,
    expense_group: 'MAO_DE_OBRA_PRODUTIVA',
  },
  {
    id: 3,
    title: 'Mão de obra administrativa',
    subtitle: 'Preencha os valores que se aplicam à equipe administrativa e comercial.',
    categoryLabel: 'Mão de Obra Administrativa',
    items: BLOCK_MAO_DE_OBRA_ADMINISTRATIVA,
    expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA',
  },
  {
    id: 4,
    title: 'Despesas fixas',
    subtitle: 'Preencha o valor nas linhas que se aplicam. Os valores serão distribuídos no cálculo de preço.',
    categoryLabel: 'Despesa Fixa',
    items: BLOCK_DESPESAS_FIXAS_SN,
    expense_group: 'DESPESA_FIXA',
  },
  {
    id: 5,
    title: 'Despesas variáveis',
    subtitle: 'Despesas que variam conforme a produção ou as vendas.',
    categoryLabel: 'Despesa Variável',
    items: BLOCK_DESPESAS_VARIAVEIS_SN,
    expense_group: 'DESPESA_VARIAVEL',
  },
  {
    id: 6,
    title: 'Despesas financeiras',
    subtitle: 'Taxas, juros e demais despesas financeiras.',
    categoryLabel: 'Despesa Financeira',
    items: BLOCK_DESPESAS_FINANCEIRAS_SN,
    expense_group: 'DESPESA_FINANCEIRA',
  },
  {
    id: 7,
    title: 'Atividades terceirizadas operacionais de entrega',
    subtitle: 'Custos com logística e entrega terceirizados.',
    categoryLabel: 'Atividades Terceirizadas',
    items: BLOCK_ATIVIDADES_TERCEIRIZADAS_SN,
    expense_group: 'ATIVIDADES_TERCEIRIZADAS',
  },
  {
    id: 8,
    title: 'Regime tributário',
    subtitle: 'Impostos do regime Simples Nacional.',
    categoryLabel: 'Regime Tributário',
    items: BLOCK_REGIME_TRIBUTARIO_SN,
    expense_group: 'REGIME_TRIBUTARIO',
  },
  {
    id: 9,
    title: 'Comissões',
    subtitle: 'Comissões de venda pagas à equipe comercial.',
    categoryLabel: 'Comissões',
    items: BLOCK_COMISSOES_SN,
    expense_group: 'COMISSOES',
  },
  {
    id: 10,
    title: 'Lucro',
    subtitle: 'Investimentos e distribuição de lucros.',
    categoryLabel: 'Lucro',
    items: BLOCK_LUCRO_SN,
    expense_group: 'LUCRO',
  },
]

/** 10 blocos para Lucro Presumido (inclui Impostos sobre compras após Custo dos Produtos) */
export const EXPENSE_SETUP_BLOCKS_LP: ExpenseSetupBlockDef[] = [
  {
    id: 1,
    title: 'Custo dos produtos',
    subtitle: 'Preencha os custos de aquisição e insumos dos produtos que você revende ou fabrica.',
    categoryLabel: 'Custo dos Produtos',
    items: BLOCK_CUSTO_PRODUTOS,
    expense_group: 'CUSTO_PRODUTOS',
  },
  {
    id: 2,
    title: 'Impostos sobre compras',
    subtitle: 'Impostos incidentes sobre a aquisição de produtos e insumos (passíveis de crédito).',
    categoryLabel: 'Impostos sobre Compras',
    items: BLOCK_IMPOSTOS_COMPRAS_LP,
    expense_group: 'IMPOSTO',
  },
  {
    id: 3,
    title: 'Mão de obra produtiva',
    subtitle: 'Preencha os valores que se aplicam à equipe produtiva. Não é obrigatório preencher todos.',
    categoryLabel: 'Mão de Obra Produtiva',
    items: BLOCK_MAO_DE_OBRA_PRODUTIVA,
    expense_group: 'MAO_DE_OBRA_PRODUTIVA',
  },
  {
    id: 4,
    title: 'Mão de obra administrativa',
    subtitle: 'Preencha os valores que se aplicam à equipe administrativa e comercial.',
    categoryLabel: 'Mão de Obra Administrativa',
    items: BLOCK_MAO_DE_OBRA_ADMINISTRATIVA,
    expense_group: 'MAO_DE_OBRA_ADMINISTRATIVA',
  },
  {
    id: 5,
    title: 'Despesas fixas',
    subtitle: 'Preencha o valor nas linhas que se aplicam. Os valores serão distribuídos no cálculo de preço.',
    categoryLabel: 'Despesa Fixa',
    items: BLOCK_DESPESAS_FIXAS,
    expense_group: 'DESPESA_FIXA',
  },
  {
    id: 6,
    title: 'Despesas variáveis',
    subtitle: 'Despesas que variam conforme a produção ou as vendas.',
    categoryLabel: 'Despesa Variável',
    items: BLOCK_DESPESAS_VARIAVEIS,
    expense_group: 'DESPESA_VARIAVEL',
  },
  {
    id: 7,
    title: 'Atividades terceirizadas operacionais de entrega',
    subtitle: 'Custos com logística e entrega terceirizados.',
    categoryLabel: 'Atividades Terceirizadas',
    items: BLOCK_ATIVIDADES_TERCEIRIZADAS,
    expense_group: 'ATIVIDADES_TERCEIRIZADAS',
  },
  {
    id: 8,
    title: 'Despesas financeiras',
    subtitle: 'Taxas, juros e demais despesas financeiras.',
    categoryLabel: 'Despesa Financeira',
    items: BLOCK_DESPESAS_FINANCEIRAS,
    expense_group: 'DESPESA_FINANCEIRA',
  },
  {
    id: 9,
    title: 'Comissões',
    subtitle: 'Comissões de venda pagas à equipe comercial.',
    categoryLabel: 'Comissões',
    items: BLOCK_COMISSOES,
    expense_group: 'COMISSOES',
  },
  {
    id: 10,
    title: 'Lucro',
    subtitle: 'Investimentos e distribuição de lucros.',
    categoryLabel: 'Lucro',
    items: BLOCK_LUCRO,
    expense_group: 'LUCRO',
  },
  {
    id: 11,
    title: 'Impostos sobre o Lucro',
    subtitle: 'IRPJ, CSLL e alíquota adicional do IRPJ.',
    categoryLabel: 'Impostos sobre o Lucro',
    items: BLOCK_IMPOSTOS_SOBRE_LUCRO_LP,
    expense_group: 'IMPOSTO_LUCRO',
  },
  {
    id: 12,
    title: 'Impostos sobre o Faturamento (Por dentro)',
    subtitle: 'Impostos embutidos no preço de venda (ICMS próprio, PIS e COFINS cumulativos).',
    categoryLabel: 'Impostos sobre o Faturamento (Por dentro)',
    items: BLOCK_IMPOSTOS_FATURAMENTO_DENTRO_LP,
    expense_group: 'IMPOSTO_FATURAMENTO_DENTRO',
  },
]
