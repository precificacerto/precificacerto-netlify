// AS LISTAS DE GRUPO SAÍRAM DAQUI para `expense-groups.ts`, a fonte única. Eram CINCO cópias
// divergentes — o tipo, o seletor, os rótulos, o Hub e o `switch` do DFC —, e nenhuma batia com
// as outras. `docs/regras/copia-divergente.md`. As reexportações abaixo mantêm os imports
// existentes funcionando: quem já importava daqui continua importando daqui, e o VALOR passou a
// ter um dono só.
export type { ExpenseGroupKey, StandardExpenseGroupKey } from './expense-groups'
export {
  EXPENSE_GROUPS,
  EXPENSE_GROUP_OPTIONS,
  EXPENSE_GROUP_KEYS,
  EXPENSE_GROUP_META,
  HUB_GROUPS,
  DFC_GROUPS_QUE_SOMAM,
} from './expense-groups'

import {
  EXPENSE_GROUPS as GRUPOS,
  EXPENSE_TYPE_LABELS as ROTULOS_DE_GRUPO,
  GRUPOS_SO_DA_LEITURA,
  type ExpenseGroupKey,
  type StandardExpenseGroupKey,
} from './expense-groups'

export const CASHIER_CATEGORY = {
  INCOME: {
    CARTAO_CREDITO: { order: 0, key: 'CARTAO_CREDITO', value: 'Cartão Crédito' },
    CARTAO_DEBITO: { order: -1, key: 'CARTAO_DEBITO', value: 'Cartão Débito' },
    CHEQUES_A_VISTA: { order: -2, key: 'CHEQUES_A_VISTA', value: 'Cheques à vista' },
    CHEQUES_PRE_DATADOS: { order: -3, key: 'CHEQUES_PRE_DATADOS', value: 'Cheques pré datados' },
    DINHEIRO: { order: -4, key: 'DINHEIRO', value: 'Dinheiro' },
    PERMUTA: { order: -5, key: 'PERMUTA', value: 'Permuta' },
    PIX: { order: -6, key: 'PIX', value: 'PIX' },
    TRANSFERENCIA_BANCARIA: {
      order: -7,
      key: 'TRANSFERENCIA_BANCARIA',
      value: 'Transferência Bancária',
    },
    DEFICIT_FINANCEIRO: {
      order: -8,
      key: 'DEFICIT_FINANCEIRO',
      value: 'Déficit Financeiro',
    },
  },

  EXPENSE: {
    FORNECEDORES: { order: 8, key: 'FORNECEDORES', value: 'Fornecedores - Produtos para Revenda', group: 'CUSTO_PRODUTOS' satisfies ExpenseGroupKey },
    MATERIA_PRIMA_BASE_DOS_PROD_ROUPA_ALIMENTO_MADEIRA: {
      order: 9,
      key: 'MATERIA_PRIMA_BASE_DOS_PROD_ROUPA_ALIMENTO_MADEIRA',
      value: 'Matéria Prima - Base dos produtos',
      group: 'CUSTO_PRODUTOS' satisfies ExpenseGroupKey,
    },
    EMBALAGENS: { order: 10, key: 'EMBALAGENS', value: 'Embalagens Individuais', group: 'CUSTO_PRODUTOS' satisfies ExpenseGroupKey },
    FRETES_FOB: {
      order: 11,
      key: 'FRETES_FOB',
      value: 'Fretes FOB (Valores relacionados a compra de suprimentos)',
      group: 'CUSTO_PRODUTOS' satisfies ExpenseGroupKey,
    },
    SALARIOS_PRODUCAO: { order: 12, key: 'SALARIOS_PRODUCAO', value: 'Salários Produção', group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey },
    DECIMO_TERCEIRO_PRODUCAO: {
      order: 13,
      key: 'DECIMO_TERCEIRO_PRODUCAO',
      value: 'Décimo Terceiro (Setor Produtivo)',
      group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey,
    },
    FERIAS_COLABORADORES_PRODUCAO: {
      order: 14,
      key: 'FERIAS_COLABORADORES_PRODUCAO',
      value: 'Férias Colaboradores (Setor Produtivo)',
      group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey,
    },
    FGTS_PRODUCAO: { order: 15, key: 'FGTS_PRODUCAO', value: 'FGTS (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey },
    INSS_PRODUCAO: { order: 16, key: 'INSS_PRODUCAO', value: 'INSS (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey },
    PLANO_DE_SAUDE_PRODUCAO: {
      order: 17,
      key: 'PLANO_DE_SAUDE_PRODUCAO',
      value: 'Plano de Saúde (Setor Produtivo)',
      group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey,
    },
    VALE_ALIMENTACAO_PRODUCAO: {
      order: 18,
      key: 'VALE_ALIMENTACAO_PRODUCAO',
      value: 'Vale Alimentação (Setor Produtivo)',
      group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey,
    },
    VALE_TRANSPORTE_PRODUCAO: {
      order: 19,
      key: 'VALE_TRANSPORTE_PRODUCAO',
      value: 'Vale Transporte (Setor Produtivo)',
      group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey,
    },
    PRO_LABORE: { order: 20, key: 'PRO_LABORE', value: 'Pró Labore', group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey },
    SALARIOS_ADMINISTRATIVOS: {
      order: 21,
      key: 'SALARIOS_ADMINISTRATIVOS',
      value: 'Salários Administrativos',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    SALARIOS_COMERCIAIS: { order: 22, key: 'SALARIOS_COMERCIAIS', value: 'Salários Comerciais', group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey },
    DECIMO_TERCEIRO_PRO_LABORE_ADMIN_COMER: {
      order: 23,
      key: 'DECIMO_TERCEIRO_PRO_LABORE_ADMIN_COMER',
      value: 'Décimo Terceiro (Pró-Labo/ Admin/ Comer)',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    FERIAS_COLABORADORES_PRO_LABORE_ADMIN_COMER: {
      order: 24,
      key: 'FERIAS_COLABORADORES_PRO_LABORE_ADMIN_COMER',
      value: 'Férias Colaboradores (Pró-Labo/ Admin/ Comer)',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    FGTS_PRO_LABORE_ADMIN_COMER: {
      order: 25,
      key: 'FGTS_PRO_LABORE_ADMIN_COMER',
      value: 'FGTS (Pró-Labo/ Admin/ Comer)',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    INSS_PRO_LABORE_ADMIN_COMER: {
      order: 26,
      key: 'INSS_PRO_LABORE_ADMIN_COMER',
      value: 'INSS (Pró-Labo/ Admin/ Comer)',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    PLANO_DE_SAUDE_PRO_LABORE_ADMIN_COMER: {
      order: 27,
      key: 'PLANO_DE_SAUDE_PRO_LABORE_ADMIN_COMER',
      value: 'Plano de Saúde (Pró-Labo/ Admin/ Comer)',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    VALE_ALIMENTACAO_PRO_LABORE_ADMIN_COMER: {
      order: 28,
      key: 'VALE_ALIMENTACAO_PRO_LABORE_ADMIN_COMER',
      value: 'Vale Alimentação (Pró-Labo/ Admin/ Comer)',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    VALE_TRANSPORTE_PRO_LABORE_ADMIN_COMER: {
      order: 29,
      key: 'VALE_TRANSPORTE_PRO_LABORE_ADMIN_COMER',
      value: 'Vale Transporte (Pró-Labo/ Admin/ Comer)',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    AGUA: { order: 30, key: 'AGUA', value: 'Água / Esgoto', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    ALUGUEL: { order: 31, key: 'ALUGUEL', value: 'Aluguel', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    // ── O BLOCO COMPROMISSOS FINANCEIROS (21/09/2026) ──
    // As duas chaves abaixo eram cada uma DUAS naturezas num rótulo só. Elas FICAM, com o
    // rótulo antigo, porque o banco tem 26 lançamentos apontando para eles — 'Empréstimos' 10,
    // 'Aplicações / Consórcios' 13, 'Empréstimos / Financiamentos' 3, R$ 108.353,95. Renomear
    // aqui não renomeia o dado gravado, e apagaria a leitura do passado.
    //
    // ═══ O GRUPO DELAS É `COMPROMISSOS_FINANCEIROS` DESDE 02/10/2026 ═══
    //
    // >>> ESTA ERA A SEGUNDA DECLARAÇÃO DO MESMO GRUPO, E NINGUÉM AFIRMAVA QUE AS DUAS BATIAM <<<
    //
    // O grupo das cinco é declarado AQUI (lido por `getDefaultGroupForCategory`) e em
    // `CATEGORIAS_DO_BLOCO` (lido por `getGroupForCategoryByRegime`). Eram duas listas com o
    // mesmo papel, e mudar só uma deixaria o OUTRO caminho de gravação ainda escrevendo
    // `DESPESA_FIXA` — `copia-divergente.md` no ponto exato que decide o que vai para o banco.
    //
    // Há caso afirmando que as duas concordam, categoria a categoria. Sem ele, a próxima
    // mudança acertaria uma e esqueceria a outra, e o lançamento sairia com o grupo errado sem
    // nada falhar.
    APLICACOES_CONSORCIOS: {
      order: 32,
      key: 'APLICACOES_CONSORCIOS',
      value: 'Aplicações / Consórcios',
      group: 'COMPROMISSOS_FINANCEIROS' satisfies ExpenseGroupKey,
    },
    APLICACOES: { order: 32.2, key: 'APLICACOES', value: 'Aplicações', group: 'COMPROMISSOS_FINANCEIROS' satisfies ExpenseGroupKey },
    CONSORCIOS: { order: 32.3, key: 'CONSORCIOS', value: 'Consórcios', group: 'COMPROMISSOS_FINANCEIROS' satisfies ExpenseGroupKey },
    FINANCIAMENTOS: { order: 32.4, key: 'FINANCIAMENTOS', value: 'Financiamentos', group: 'COMPROMISSOS_FINANCEIROS' satisfies ExpenseGroupKey },
    CONSULTORIA: { order: 33, key: 'CONSULTORIA', value: 'Consultoria', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    CONTABILIDADE: { order: 34, key: 'CONTABILIDADE', value: 'Contabilidade', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    DEPRECIACAO: { order: 35, key: 'DEPRECIACAO', value: 'Depreciação', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    EMPRESTIMOS: { order: 36, key: 'EMPRESTIMOS', value: 'Empréstimos / Financiamentos', group: 'COMPROMISSOS_FINANCEIROS' satisfies ExpenseGroupKey },
    ENERGIA_ELETRICA: { order: 37, key: 'ENERGIA_ELETRICA', value: 'Energia Elétrica', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    IMPOSTOS_IPTU_IPVA: { order: 38, key: 'IMPOSTOS_IPTU_IPVA', value: 'Impostos IPTU / IPVA', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    INTERNET: { order: 39, key: 'INTERNET', value: 'Internet', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    SEGURANCA_MONITORAMENTO: {
      order: 40,
      key: 'SEGURANCA_MONITORAMENTO',
      value: 'Segurança / Monitoramento',
      group: 'DESPESA_FIXA' satisfies ExpenseGroupKey,
    },
    SEGUROS: { order: 41, key: 'SEGUROS', value: 'Seguros', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    SISTEMA_DE_GESTAO_SOFTWARES: {
      order: 42,
      key: 'SISTEMA_DE_GESTAO_SOFTWARES',
      value: 'Sistema de Gestão / Softwares',
      group: 'DESPESA_FIXA' satisfies ExpenseGroupKey,
    },
    TELEFONE: { order: 43, key: 'TELEFONE', value: 'Telefone', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    RESCISOES_INDENIZACOES: {
      order: 44,
      key: 'RESCISOES_INDENIZACOES',
      value: 'Recisões / Indenizações',
      group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey,
    },
    SAUDE_TRABALHISTA_OCUPACIONAL: {
      order: 45,
      key: 'SAUDE_TRABALHISTA_OCUPACIONAL',
      value: 'Saúde Trabalhista / Ocupacional',
      group: 'DESPESA_FIXA' satisfies ExpenseGroupKey,
    },
    MEI: { order: 46, key: 'MEI', value: 'MEI (Microempreendedor Individual)', group: 'DESPESA_FIXA' satisfies ExpenseGroupKey },
    COMISSOES_DE_VENDA: { order: 47, key: 'COMISSOES_DE_VENDA', value: 'Comissões de Venda', group: 'COMISSOES' satisfies ExpenseGroupKey },
    COMISSAO_RESERVA_TECNICA: { order: 47.5, key: 'COMISSAO_RESERVA_TECNICA', value: 'Comissão Reserva Técnica', group: 'RESERVA_TECNICA' satisfies ExpenseGroupKey },
    COMBUSTIVEIS: { order: 48, key: 'COMBUSTIVEIS', value: 'Combustíveis', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey },
    CORREIOS: { order: 49, key: 'CORREIOS', value: 'Correios', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey },
    DEPARTAMENTO_JURIDICO: {
      order: 50,
      key: 'DEPARTAMENTO_JURIDICO',
      value: 'Departamento Jurídico',
      group: 'DESPESA_FIXA' satisfies ExpenseGroupKey,
    },
    EMBALAGENS_DIVERSAS: { order: 51, key: 'EMBALAGENS_DIVERSAS', value: 'Embalagens Diversas', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey },
    FRETES_VALORES_RELACIONADOS_A_ENTREGA_DOS_PRODUTOS: {
      order: 52,
      key: 'FRETES_VALORES_RELACIONADOS_A_ENTREGA_DOS_PRODUTOS',
      value: 'Fretes (Valores relacionados a entrega dos produtos)',
      group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey,
    },
    HORAS_EXTRAS_SALARIOS: {
      order: 53,
      key: 'HORAS_EXTRAS_SALARIOS',
      value: 'Horas Extras - Salários',
      group: 'MAO_DE_OBRA' satisfies ExpenseGroupKey,
    },
    MANUTENCOES: { order: 54, key: 'MANUTENCOES', value: 'Manutenções', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey },
    MARKETING_PUBLICIDADES_E_RELACIONADOS: {
      order: 55,
      key: 'MARKETING_PUBLICIDADES_E_RELACIONADOS',
      value: 'Marketing (publicidades e relacionados)',
      group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey,
    },
    PEDAGIOS: { order: 56, key: 'PEDAGIOS', value: 'Pedágios e Estacionamentos', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey },
    MULTAS_TRANSITO: { order: 56.5, key: 'MULTAS_TRANSITO', value: 'Multas de Trânsito', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey },
    TERCERIZACOES: { order: 57, key: 'TERCERIZACOES', value: 'Terceirizações', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey },
    USO_E_CONSUMO: { order: 58, key: 'USO_E_CONSUMO', value: 'Uso e Consumo', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey },
    VALE_ALIMENTACAO_TERCERIZADOS: {
      order: 59,
      key: 'VALE_ALIMENTACAO_TERCERIZADOS',
      value: 'Vale Alimentação',
      group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey,
    },
    VIAGENS_HOTEIS_PASSAGENS_ALIMENTACAO_ETC: {
      order: 60,
      key: 'VIAGENS_HOTEIS_PASSAGENS_ALIMENTACAO_ETC',
      value: 'Viagens (hoteis / passagens / alimentação / ETC)',
      group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey,
    },
    JUROS: { order: 61, key: 'JUROS', value: 'Juros', group: 'DESPESA_FINANCEIRA' satisfies ExpenseGroupKey },
    // a multa moratória da conta paga com atraso (dono do produto, 29/12/2026): não é juros nem taxa; lançada pelo "Registrar pagamento"
    MULTA_POR_ATRASO: { order: 61.5, key: 'MULTA_POR_ATRASO', value: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' satisfies ExpenseGroupKey },
    TAXAS_CARTAO: { order: 62, key: 'TAXAS_CARTAO', value: 'Taxas Cartão', group: 'DESPESA_FINANCEIRA' satisfies ExpenseGroupKey },
    TAXAS_BANCARIAS: { order: 63, key: 'TAXAS_BANCARIAS', value: 'Taxas Bancárias', group: 'DESPESA_FINANCEIRA' satisfies ExpenseGroupKey },
    TROCA_CHEQUE: { order: 64, key: 'TROCA_CHEQUE', value: 'Troca Cheque', group: 'DESPESA_FINANCEIRA' satisfies ExpenseGroupKey },
    IMPOSTO_DARF: { order: 65, key: 'IMPOSTO_DARF', value: 'Imposto DARF', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_GA: { order: 66, key: 'IMPOSTO_GA', value: 'Imposto Guia Arrecadação (GA)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_GARE: { order: 67, key: 'IMPOSTO_GARE', value: 'Imposto GARE', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_GPS: { order: 68, key: 'IMPOSTO_GPS', value: 'Imposto GPS', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_IOF: { order: 69, key: 'IMPOSTO_IOF', value: 'IOF', group: 'DESPESA_FINANCEIRA' satisfies ExpenseGroupKey },
    IMPOSTO_ISS: { order: 70, key: 'IMPOSTO_ISS', value: 'Imposto ISS', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_OUTROS: { order: 71, key: 'IMPOSTO_OUTROS', value: 'Imposto Outros', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_DAS: { order: 72, key: 'IMPOSTO_DAS', value: 'Imposto DAS', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    INVESTIMENTOS_MAQUINAS_E_EQUIPAMENTOS: {
      order: 73,
      key: 'INVESTIMENTOS_MAQUINAS_E_EQUIPAMENTOS',
      value: 'Investimentos (máquinas, equipamentos, expansão e melhorias)',
      group: 'LUCRO' satisfies ExpenseGroupKey,
    },
    // ── INVESTIMENTO (21/09/2026) — grupo PRÓPRIO, depois do lucro, fora do rateio ──
    // A chave acima FICA em `LUCRO`: ela tem 10 lançamentos e R$ 47.023,17 gravados, e
    // reclassificar o passado é decisão do usuário, não da migração (`fato-vs-referencia.md`).
    INVESTIMENTO_MAQUINAS_EQUIPAMENTOS: { order: 73.1, key: 'INVESTIMENTO_MAQUINAS_EQUIPAMENTOS', value: 'Aquisição de máquinas e equipamentos', group: 'INVESTIMENTO' satisfies ExpenseGroupKey },
    INVESTIMENTO_OBRAS_BENFEITORIAS: { order: 73.2, key: 'INVESTIMENTO_OBRAS_BENFEITORIAS', value: 'Obras e benfeitorias', group: 'INVESTIMENTO' satisfies ExpenseGroupKey },
    INVESTIMENTO_SOFTWARE_TECNOLOGIA: { order: 73.3, key: 'INVESTIMENTO_SOFTWARE_TECNOLOGIA', value: 'Software e tecnologia', group: 'INVESTIMENTO' satisfies ExpenseGroupKey },
    INVESTIMENTO_PARTICIPACAO_SOCIETARIA: { order: 73.4, key: 'INVESTIMENTO_PARTICIPACAO_SOCIETARIA', value: 'Participação societária', group: 'INVESTIMENTO' satisfies ExpenseGroupKey },
    INVESTIMENTO_OUTROS: { order: 73.5, key: 'INVESTIMENTO_OUTROS', value: 'Outros investimentos', group: 'INVESTIMENTO' satisfies ExpenseGroupKey },
    DISTRIBUICAO_DE_LUCROS: {
      order: 74,
      key: 'DISTRIBUICAO_DE_LUCROS',
      value: 'Distribuição de Lucros',
      group: 'LUCRO' satisfies ExpenseGroupKey,
    },
    INSS_PATRONAL_PRODUCAO: {
      order: 75,
      key: 'INSS_PATRONAL_PRODUCAO',
      value: 'INSS Patronal (Setor Produtivo)',
      group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey,
    },
    RAT_FAP_PRODUCAO: {
      order: 76,
      key: 'RAT_FAP_PRODUCAO',
      value: 'RAT / FAP',
      group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey,
    },
    MAO_DE_OBRA_TERCEIRIZADA: {
      order: 77,
      key: 'MAO_DE_OBRA_TERCEIRIZADA',
      value: 'Mão de Obra Produtiva Terceirizada - Passível de crédito',
      group: 'MAO_DE_OBRA_PRODUTIVA' satisfies ExpenseGroupKey,
    },
    INSS_PATRONAL_ADMIN: {
      order: 78,
      key: 'INSS_PATRONAL_ADMIN',
      value: 'INSS Patronal (Pró-Labo/ Admin/ Comer)',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    RAT_FAP_ADMIN: {
      order: 79,
      key: 'RAT_FAP_ADMIN',
      value: 'RAT / FAP',
      group: 'MAO_DE_OBRA_ADMINISTRATIVA' satisfies ExpenseGroupKey,
    },
    SEGUROS_IMOVEIS_VEICULOS: {
      order: 80,
      key: 'SEGUROS_IMOVEIS_VEICULOS',
      value: 'Seguros (Imóveis / Veículos)',
      group: 'DESPESA_FIXA' satisfies ExpenseGroupKey,
    },
    TAXAS_LICENCIAMENTO: {
      order: 81,
      key: 'TAXAS_LICENCIAMENTO',
      value: 'Taxas de Licenças',
      group: 'DESPESA_FIXA' satisfies ExpenseGroupKey,
    },
    // Impostos regime Lucro Real / Lucro Presumido / Simples Híbrido / Presumido RET
    IMPOSTO_CBS: { order: 82, key: 'IMPOSTO_CBS', value: 'CBS (Contribuição sobre Bens e Serviços)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_IBS: { order: 83, key: 'IMPOSTO_IBS', value: 'IBS (Imposto sobre Bens e Serviços)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_ICMS: { order: 84, key: 'IMPOSTO_ICMS', value: 'ICMS', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_ICMS_DIFAL: { order: 85, key: 'IMPOSTO_ICMS_DIFAL', value: 'ICMS DIFAL', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_ICMS_ST: { order: 86, key: 'IMPOSTO_ICMS_ST', value: 'ICMS-ST (Substituição Tributária)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_IPI: { order: 87, key: 'IMPOSTO_IPI', value: 'IPI', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_IS: { order: 88, key: 'IMPOSTO_IS', value: 'IS (Imposto Seletivo)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_PIS_COFINS: { order: 89, key: 'IMPOSTO_PIS_COFINS', value: 'PIS / COFINS', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    // Impostos adicionais Lucro Real / Presumido
    IMPOSTO_FCP: { order: 91, key: 'IMPOSTO_FCP', value: 'FCP (Fundo de Combate à Pobreza)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_PIS_COFINS_MONOFASICO: { order: 92, key: 'IMPOSTO_PIS_COFINS_MONOFASICO', value: 'PIS/COFINS Monofásico', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_ISS_RETIDO: { order: 93, key: 'IMPOSTO_ISS_RETIDO', value: 'ISS Retido', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    // Impostos sobre o lucro (Lucro Real / Lucro Presumido) — grupo próprio
    IMPOSTO_IRPJ: { order: 94, key: 'IMPOSTO_IRPJ', value: 'IRPJ (Imposto de Renda de Pessoa Jurídica)', group: 'IMPOSTO_LUCRO' satisfies ExpenseGroupKey },
    IMPOSTO_CSLL: { order: 95, key: 'IMPOSTO_CSLL', value: 'CSLL (Contribuição Social sobre o Lucro Líquido)', group: 'IMPOSTO_LUCRO' satisfies ExpenseGroupKey },
    IMPOSTO_ALIQUOTA_ADICIONAL_IRPJ: { order: 96, key: 'IMPOSTO_ALIQUOTA_ADICIONAL_IRPJ', value: 'Alíquota Adicional da Parcela do IRPJ', group: 'IMPOSTO_LUCRO' satisfies ExpenseGroupKey },
    // Imposto regime Lucro Presumido RET
    IMPOSTO_RET: { order: 97, key: 'IMPOSTO_RET', value: 'RET (Regime Especial de Tributação — DARF 1068)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_RET_ISS: { order: 97.1, key: 'IMPOSTO_RET_ISS', value: 'ISS Municipal (LP RET)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    IMPOSTO_RET_INSS: { order: 97.2, key: 'IMPOSTO_RET_INSS', value: 'INSS Patronal (LP RET)', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    // LP RET — retenções na fonte (dedução de receita)
    // Os `as ExpenseGroupKey` saíram: `DEDUCAO_RECEITA` não pertencia à união, e o cast CALAVA O
    // COMPILADOR exatamente onde ele avisaria. Agora o grupo está na fonte e o tipo confere.
    INSS_RETIDO_FONTE: { order: 97.3, key: 'INSS_RETIDO_FONTE', value: 'INSS Retido na Fonte (11% — cessão de mão de obra)', group: 'DEDUCAO_RECEITA' satisfies ExpenseGroupKey },
    ISS_RETIDO_TOMADOR: { order: 97.4, key: 'ISS_RETIDO_TOMADOR', value: 'ISS Retido pelo Tomador', group: 'DEDUCAO_RECEITA' satisfies ExpenseGroupKey },
    // ── AS DUAS CATEGORIAS NOVAS (09/09/2026) ──
    // DEVOLUÇÕES é ESTORNO DE RECEITA, não despesa: reduz o faturamento. Usa o grupo
    // `DEDUCAO_RECEITA`, que JÁ EXISTIA e cujo próprio comentário no `hub-engine` diz
    // "devoluções, estornos, abatimentos". Nenhuma estrutura nova foi precisa.
    DEVOLUCOES: { order: 97.5, key: 'DEVOLUCOES', value: 'Devoluções', group: 'DEDUCAO_RECEITA' satisfies ExpenseGroupKey },
    // AMORTIZAÇÃO é o oposto: precisou de grupo PRÓPRIO. Pagamento de principal de dívida é
    // saída de caixa que NÃO é despesa operacional — entra DEPOIS do resultado operacional.
    // Não podia ser subitem de `LUCRO`: aquele grupo é DESCARTADO da demonstração, e a
    // amortização sumiria sem erro nenhum.
    // A amortização é UMA das cinco subcategorias do bloco, e não um grupo próprio — 02/10/2026.
    // A chave segue `AMORTIZACAO` porque é ela que o seletor e o dado gravado usam; o GRUPO é
    // que deixou de ser `AMORTIZACAO`.
    AMORTIZACAO: { order: 97.6, key: 'AMORTIZACAO', value: 'Amortização de Dívida (principal)', group: 'COMPROMISSOS_FINANCEIROS' satisfies ExpenseGroupKey },
    // REPASSE (17/09/2026) — valor que ATRAVESSA a empresa. Grupo próprio, ao lado de
    // `DEDUCAO_RECEITA` no mesmo bloco do DRE e NUNCA somado a ela: devolução é venda
    // desfeita, repasse é venda que aconteceu com valor de terceiro.
    //
    // O SELETOR VIVO é `expense-categories-by-regime.ts`, não este dicionário — a entrada
    // aqui serve aos consumidores por CHAVE (`get-category-name.util`, `hub-engine`,
    // `dre/[year]`). As duas metades precisam existir, e foi não existirem as duas que
    // deixou `DEVOLUCOES` e `AMORTIZACAO` órfãs desde 09/09/2026.
    REPASSE: { order: 97.7, key: 'REPASSE', value: 'Repasse de mercadorias', group: 'REPASSE' satisfies ExpenseGroupKey },
    // Atividades terceirizadas operacionais de entrega
    FRETES_LOGISTICA_ENTREGA_TERCEIRIZADOS: { order: 98, key: 'FRETES_LOGISTICA_ENTREGA_TERCEIRIZADOS', value: 'Fretes / Logísticas de entrega Terceirizados', group: 'ATIVIDADES_TERCEIRIZADAS' satisfies ExpenseGroupKey },
    SEGURO_TRANSPORTE_ENTREGA: { order: 99, key: 'SEGURO_TRANSPORTE_ENTREGA', value: 'Seguro de transporte entrega', group: 'ATIVIDADES_TERCEIRIZADAS' satisfies ExpenseGroupKey },
    DESPESAS_ACESSORIAS: { order: 100, key: 'DESPESAS_ACESSORIAS', value: 'Despesas Acessórias', group: 'ATIVIDADES_TERCEIRIZADAS' satisfies ExpenseGroupKey },
    GASTOS_LOGISTICAS_EXTERNAS: { order: 101, key: 'GASTOS_LOGISTICAS_EXTERNAS', value: 'Gastos com Logísticas Externas', group: 'ATIVIDADES_TERCEIRIZADAS' satisfies ExpenseGroupKey },
    // Regime tributário
    REGIME_TRIBUTARIO_SIMPLES: { order: 90, key: 'REGIME_TRIBUTARIO_SIMPLES', value: 'Simples Nacional', group: 'REGIME_TRIBUTARIO' satisfies ExpenseGroupKey },
    // Impostos sobre compras — Lucro Real
    IMPOSTO_IPI_CUSTO: { order: 102, key: 'IMPOSTO_IPI_CUSTO', value: 'IPI custo', group: 'IMPOSTO' satisfies ExpenseGroupKey },
    // Impostos sobre o faturamento (Por dentro) — Lucro Real
    ICMS_PROPRIO: { order: 103, key: 'ICMS_PROPRIO', value: 'ICMS Próprio', group: 'IMPOSTO_FATURAMENTO_DENTRO' satisfies ExpenseGroupKey },
    PIS_POR_DENTRO: { order: 104, key: 'PIS_POR_DENTRO', value: 'PIS', group: 'IMPOSTO_FATURAMENTO_DENTRO' satisfies ExpenseGroupKey },
    COFINS_POR_DENTRO: { order: 105, key: 'COFINS_POR_DENTRO', value: 'COFINS', group: 'IMPOSTO_FATURAMENTO_DENTRO' satisfies ExpenseGroupKey },
    DAS_FATURAMENTO_DENTRO: { order: 105.5, key: 'DAS_FATURAMENTO_DENTRO', value: 'DAS (imposto sobre vendas)', group: 'IMPOSTO_FATURAMENTO_DENTRO' satisfies ExpenseGroupKey },
  },
}

export const ALL_CASHIER_CATEGORIES = { ...CASHIER_CATEGORY.EXPENSE, ...CASHIER_CATEGORY.INCOME }

/** Grouped options for expense categories — organized by onboarding blocks */
import {
  BLOCK_CUSTO_PRODUTOS,
  BLOCK_MAO_DE_OBRA_PRODUTIVA,
  BLOCK_MAO_DE_OBRA_ADMINISTRATIVA,
  BLOCK_DESPESAS_FIXAS,
  BLOCK_DESPESAS_VARIAVEIS,
  BLOCK_ATIVIDADES_TERCEIRIZADAS,
  BLOCK_DESPESAS_FINANCEIRAS,
  BLOCK_COMISSOES,
  BLOCK_RESERVA_TECNICA,
  BLOCK_LUCRO,
  BLOCK_IMPOSTOS_SIMPLES,
  BLOCK_IMPOSTOS_LUCRO,
  BLOCK_IMPOSTOS_PRESUMIDO_RET,
  BLOCK_IMPOSTOS_SOBRE_LUCRO_LR,
  BLOCK_IMPOSTOS_FATURAMENTO_DENTRO_LR,
  BLOCK_IMPOSTOS_SOBRE_LUCRO_LP,
  BLOCK_IMPOSTOS_FATURAMENTO_DENTRO_LP,
} from '@/constants/expense-setup-blocks'

const BASE_EXPENSE_CATEGORY_OPTIONS = [
  {
    label: '── Custo dos Produtos ──',
    options: BLOCK_CUSTO_PRODUTOS.map(i => ({ label: i.label, value: i.key })),
  },
  {
    label: '── Mão de Obra Produtiva ──',
    options: BLOCK_MAO_DE_OBRA_PRODUTIVA.map(i => ({ label: i.label, value: i.key })),
  },
  {
    label: '── Mão de Obra Administrativa ──',
    options: BLOCK_MAO_DE_OBRA_ADMINISTRATIVA.map(i => ({ label: i.label, value: i.key })),
  },
  {
    label: '── Despesas Fixas ──',
    options: BLOCK_DESPESAS_FIXAS.map(i => ({ label: i.label, value: i.key })),
  },
  {
    label: '── Despesas Variáveis ──',
    options: BLOCK_DESPESAS_VARIAVEIS.map(i => ({ label: i.label, value: i.key })),
  },
  {
    label: '── Atividades Terceirizadas Operacionais ──',
    options: BLOCK_ATIVIDADES_TERCEIRIZADAS.map(i => ({ label: i.label, value: i.key })),
  },
  {
    label: '── Despesas Financeiras ──',
    options: BLOCK_DESPESAS_FINANCEIRAS.map(i => ({ label: i.label, value: i.key })),
  },
  {
    // v8 pendências item 3: RT dentro da seção Comissões, logo abaixo de "Comissões de Venda".
    label: '── Comissões ──',
    options: [...BLOCK_COMISSOES, ...BLOCK_RESERVA_TECNICA].map(i => ({ label: i.label, value: i.key })),
  },
  {
    label: '── Lucro ──',
    options: BLOCK_LUCRO.map(i => ({ label: i.label, value: i.key })),
  },
]

/** Full category options (used when regime is unknown) */
export const EXPENSE_CATEGORY_OPTIONS = [
  ...BASE_EXPENSE_CATEGORY_OPTIONS,
  {
    label: '── Impostos ──',
    options: [...BLOCK_IMPOSTOS_LUCRO, ...BLOCK_IMPOSTOS_PRESUMIDO_RET, ...BLOCK_IMPOSTOS_SIMPLES]
      .filter((v, i, arr) => arr.findIndex(x => x.key === v.key) === i)
      .map(i => ({ label: i.label, value: i.key })),
  },
]

// ── Categorias Simples Nacional ──
const SN_CATEGORY_GROUP_MAP: { category: string; group: string }[] = [
  { category: 'Fornecedores - Produtos para Revenda', group: 'CUSTO_PRODUTOS' },
  { category: 'Matéria Prima - Base dos produtos', group: 'CUSTO_PRODUTOS' },
  { category: 'Embalagens Individuais', group: 'CUSTO_PRODUTOS' },
  { category: 'Fretes FOB (Valores relacionados a compra de suprimentos)', group: 'CUSTO_PRODUTOS' },
  { category: 'Salários produção', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'Décimo terceiro (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'Férias colaboradores (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'FGTS (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'Horas extras — Salários', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'INSS (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'INSS patronal (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'Plano de saúde (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'RAT / FAP', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'Vale alimentação (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'Vale transporte (Setor Produtivo)', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'Mão de obra produtiva terceirizada — passível de crédito', group: 'MAO_DE_OBRA_PRODUTIVA' },
  { category: 'Pró-labore', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Salários administrativos', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Salários comerciais', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Décimo terceiro (Pró-Labo / Admin / Comer)', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Férias colaboradores (Pró-Labo / Admin / Comer)', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'FGTS (Pró-Labo / Admin / Comer)', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Horas extras — Salários', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'INSS (Pró-Labo / Admin / Comer)', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'INSS patronal (Pró-Labo / Admin / Comer)', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Plano de saúde (Pró-Labo / Admin / Comer)', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'RAT / FAP', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Vale alimentação (Pró-Labo / Admin / Comer)', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Vale transporte (Pró-Labo / Admin / Comer)', group: 'MAO_DE_OBRA_ADMINISTRATIVA' },
  { category: 'Água / Esgoto', group: 'DESPESA_FIXA' },
  { category: 'Aluguel', group: 'DESPESA_FIXA' },
  { category: 'Aplicações / Consórcios', group: 'COMPROMISSOS_FINANCEIROS' },
  { category: 'Consultoria', group: 'DESPESA_FIXA' },
  { category: 'Contabilidade', group: 'DESPESA_FIXA' },
  { category: 'Depreciação', group: 'DESPESA_FIXA' },
  { category: 'Empréstimos / Financiamentos', group: 'COMPROMISSOS_FINANCEIROS' },
  { category: 'Energia elétrica', group: 'DESPESA_FIXA' },
  { category: 'Internet', group: 'DESPESA_FIXA' },
  { category: 'Segurança / Monitoramento', group: 'DESPESA_FIXA' },
  { category: 'Seguros imóveis e veículos', group: 'DESPESA_FIXA' },
  { category: 'Sistema de gestão / Softwares', group: 'DESPESA_FIXA' },
  { category: 'Taxas de Licenças', group: 'DESPESA_FIXA' },
  { category: 'Telefone', group: 'DESPESA_FIXA' },
  { category: 'Saúde trabalhista / Ocupacional', group: 'DESPESA_FIXA' },
  { category: 'Investimentos (máquinas, equipamentos, expansão e melhorias)', group: 'LUCRO' },
  { category: 'Distribuição de lucros', group: 'LUCRO' },
  { category: 'Combustíveis', group: 'DESPESA_VARIAVEL' },
  { category: 'Comissões de venda', group: 'COMISSOES' },
  { category: 'RT - Comissão Reserva Técnica', group: 'RESERVA_TECNICA' },
  { category: 'Correios', group: 'DESPESA_VARIAVEL' },
  { category: 'Departamento jurídico', group: 'DESPESA_VARIAVEL' },
  { category: 'Embalagens diversas', group: 'DESPESA_VARIAVEL' },
  { category: 'Manutenções', group: 'DESPESA_VARIAVEL' },
  { category: 'Marketing (publicidades e relacionados)', group: 'DESPESA_VARIAVEL' },
  { category: 'Pedágios e Estacionamentos', group: 'DESPESA_VARIAVEL' },
  { category: 'Multas de Trânsito', group: 'DESPESA_VARIAVEL' },
  { category: 'Rescisões / Indenizações', group: 'DESPESA_VARIAVEL' },
  { category: 'Terceirizações (prestadores de serviços)', group: 'DESPESA_VARIAVEL' },
  { category: 'Uso e consumo', group: 'DESPESA_VARIAVEL' },
  { category: 'Vale alimentação', group: 'DESPESA_VARIAVEL' },
  { category: 'Viagens (hotéis / passagens / alimentação / etc)', group: 'DESPESA_VARIAVEL' },
  { category: 'Fretes / Logísticas de entrega terceirizados', group: 'ATIVIDADES_TERCEIRIZADAS' },
  { category: 'Seguro de transporte entrega', group: 'ATIVIDADES_TERCEIRIZADAS' },
  { category: 'Despesas acessórias', group: 'ATIVIDADES_TERCEIRIZADAS' },
  { category: 'Gastos com logísticas externas', group: 'ATIVIDADES_TERCEIRIZADAS' },
  { category: 'Juros', group: 'DESPESA_FINANCEIRA' },
  { category: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' },
  { category: 'Taxas cartão', group: 'DESPESA_FINANCEIRA' },
  { category: 'Taxas bancárias', group: 'DESPESA_FINANCEIRA' },
  { category: 'Troca cheque', group: 'DESPESA_FINANCEIRA' },
  { category: 'IOF', group: 'DESPESA_FINANCEIRA' },
  { category: 'Impostos IPTU / IPVA', group: 'DESPESA_FIXA' },
  { category: 'MEI (Microempreendedor Individual)', group: 'DESPESA_FIXA' },
  { category: 'DAS (Documento de Arrecadação do Simples Nacional)', group: 'REGIME_TRIBUTARIO' },
  { category: 'Simples Nacional', group: 'REGIME_TRIBUTARIO' },
  { category: 'DAS (imposto sobre vendas)', group: 'IMPOSTO_FATURAMENTO_DENTRO' },
]

// Maps SN-specific group names to ExpenseGroupKey values (stored in DB)
const SN_GROUP_TO_STANDARD: Record<string, ExpenseGroupKey> = {
  CUSTO_PRODUTOS: 'CUSTO_PRODUTOS',
  MAO_DE_OBRA_PRODUTIVA: 'MAO_DE_OBRA_PRODUTIVA',
  MAO_DE_OBRA_ADMINISTRATIVA: 'MAO_DE_OBRA_ADMINISTRATIVA',
  DESPESA_FIXA: 'DESPESA_FIXA',
  DESPESA_VARIAVEL: 'DESPESA_VARIAVEL',
  DESPESA_FINANCEIRA: 'DESPESA_FINANCEIRA',
  IMPOSTO: 'IMPOSTO',
  IMPOSTO_FATURAMENTO_DENTRO: 'IMPOSTO_FATURAMENTO_DENTRO',
  ATIVIDADES_TERCEIRIZADAS: 'ATIVIDADES_TERCEIRIZADAS',
  REGIME_TRIBUTARIO: 'REGIME_TRIBUTARIO',
  COMISSOES: 'COMISSOES',
  RESERVA_TECNICA: 'RESERVA_TECNICA',
  // Os dois rótulos legados do bloco resolvem para o grupo ÚNICO — 02/10/2026. Sem esta linha
  // `SN_GROUP_TO_STANDARD[...]` devolveria `undefined` e `getDefaultGroupForCategory` gravaria
  // `null` no grupo, que é pior que o grupo errado: o lançamento cai no balde do desconhecido.
  COMPROMISSOS_FINANCEIROS: 'COMPROMISSOS_FINANCEIROS',
  LUCRO: 'LUCRO',
}

const SN_EXPENSE_CATEGORY_OPTIONS = [
  { label: '── Custo dos Produtos ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'CUSTO_PRODUTOS').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Mão de Obra Produção ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'MAO_DE_OBRA_PRODUTIVA').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Mão de Obra Administrativa ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'MAO_DE_OBRA_ADMINISTRATIVA').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Despesas Fixas ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'DESPESA_FIXA').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Despesas Variáveis ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'DESPESA_VARIAVEL').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Despesas Financeiras ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'DESPESA_FINANCEIRA').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Atividades Terceirizadas Operacionais ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'ATIVIDADES_TERCEIRIZADAS').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Regime Tributário ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'REGIME_TRIBUTARIO').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Impostos sobre o Faturamento (Por dentro) ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'IMPOSTO_FATURAMENTO_DENTRO').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Comissões ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'COMISSOES' || c.group === 'RESERVA_TECNICA').map(c => ({ label: c.category, value: c.category })) },
  { label: '── Lucro ──', options: SN_CATEGORY_GROUP_MAP.filter(c => c.group === 'LUCRO').map(c => ({ label: c.category, value: c.category })) },
]

/** Category options filtered by tax regime */
export function getExpenseCategoryOptionsForRegime(regime: string | null | undefined) {
  if (regime === 'SIMPLES_NACIONAL') return SN_EXPENSE_CATEGORY_OPTIONS
  // Grafia única desde 11/10/2026 (XI-3.5 FASE C): era
  // `regime === 'LUCRO_PRESUMIDO_RET' || regime === 'PRESUMIDO_RET'`, e a segunda metade não
  // tem produtor. Medido por consulta à fonte primária: `tax_regime` é ENUM do Postgres nas
  // quatro colunas que o usam, nenhuma `text`, e o enum tem 6 rótulos sem `'PRESUMIDO_RET'`.
  // Enum não guarda valor fora da lista, logo nenhuma linha histórica a carrega.
  //
  // A metade morta sai porque aceitar DUAS grafias é o que impede a próxima pessoa de saber se
  // uma delas é defesa ou valor real — e foi isso que produziu os três defeitos desta rodada,
  // em `dfc/index.tsx:1050`, `dfc-regime-label.ts` e `expense-categories-by-regime.ts:410`.
  const impostoBlock = regime === 'LUCRO_PRESUMIDO_RET'
    ? BLOCK_IMPOSTOS_PRESUMIDO_RET
    : BLOCK_IMPOSTOS_LUCRO
  const base = [...BASE_EXPENSE_CATEGORY_OPTIONS]
  if (regime === 'LUCRO_REAL') {
    base.push(
      {
        label: '── Impostos sobre o Lucro ──',
        options: BLOCK_IMPOSTOS_SOBRE_LUCRO_LR.map(i => ({ label: i.label, value: i.key })),
      },
      {
        label: '── Impostos sobre o faturamento (Por dentro) ──',
        options: BLOCK_IMPOSTOS_FATURAMENTO_DENTRO_LR.map(i => ({ label: i.label, value: i.key })),
      },
    )
  }
  if (regime === 'LUCRO_PRESUMIDO') {
    base.push(
      {
        label: '── Impostos sobre o Lucro ──',
        options: BLOCK_IMPOSTOS_SOBRE_LUCRO_LP.map(i => ({ label: i.label, value: i.key })),
      },
      {
        label: '── Impostos sobre o faturamento (Por dentro) ──',
        options: BLOCK_IMPOSTOS_FATURAMENTO_DENTRO_LP.map(i => ({ label: i.label, value: i.key })),
      },
    )
  }
  base.push({
    label: '── Impostos sobre o faturamento (Por fora) ──',
    options: impostoBlock.map(i => ({ label: i.label, value: i.key })),
  })
  return base
}

export const YEARLY_AVERAGE_CATEGORIES = [
  CASHIER_CATEGORY.EXPENSE.DECIMO_TERCEIRO_PRODUCAO,
  CASHIER_CATEGORY.EXPENSE.FERIAS_COLABORADORES_PRODUCAO,
  CASHIER_CATEGORY.EXPENSE.DECIMO_TERCEIRO_PRO_LABORE_ADMIN_COMER,
  CASHIER_CATEGORY.EXPENSE.FERIAS_COLABORADORES_PRO_LABORE_ADMIN_COMER,
  CASHIER_CATEGORY.EXPENSE.IMPOSTOS_IPTU_IPVA,
  CASHIER_CATEGORY.EXPENSE.SEGUROS,
  CASHIER_CATEGORY.EXPENSE.RESCISOES_INDENIZACOES,
  CASHIER_CATEGORY.EXPENSE.DEPARTAMENTO_JURIDICO,
  CASHIER_CATEGORY.EXPENSE.MANUTENCOES,
  CASHIER_CATEGORY.EXPENSE.VIAGENS_HOTEIS_PASSAGENS_ALIMENTACAO_ETC
]

export type CASHIER_CATEGORY_EXPENSE_OBJECT = keyof typeof CASHIER_CATEGORY.EXPENSE
export type CASHIER_CATEGORY_INCOME_OBJECT = keyof typeof CASHIER_CATEGORY.INCOME

const PRODUTIVA_KEYS = new Set(BLOCK_MAO_DE_OBRA_PRODUTIVA.map(i => i.key))
const ADMINISTRATIVA_KEYS = new Set(BLOCK_MAO_DE_OBRA_ADMINISTRATIVA.map(i => i.key))

export function getDefaultGroupForCategory(categoryKey: string): string | null {
  // Retorna tipo específico: MAO_DE_OBRA_PRODUTIVA ou MAO_DE_OBRA_ADMINISTRATIVA
  if (PRODUTIVA_KEYS.has(categoryKey)) return 'MAO_DE_OBRA_PRODUTIVA'
  if (ADMINISTRATIVA_KEYS.has(categoryKey)) return 'MAO_DE_OBRA_ADMINISTRATIVA'
  const entry = CASHIER_CATEGORY.EXPENSE[categoryKey as CASHIER_CATEGORY_EXPENSE_OBJECT]
  if (entry && 'group' in entry) return entry.group
  // Handle SN string-based categories
  const snEntry = SN_CATEGORY_GROUP_MAP.find(c => c.category === categoryKey)
  if (snEntry) return SN_GROUP_TO_STANDARD[snEntry.group] ?? null
  return null
}

/** Rótulos detalhados de grupo. Deriva de `expense-groups.ts` — ver a nota no topo. */
const EXPENSE_TYPE_LABELS = ROTULOS_DE_GRUPO

export function getExpenseGroupLabel(groupKey: string): string {
  return GRUPOS[groupKey as StandardExpenseGroupKey]?.label
    ?? EXPENSE_TYPE_LABELS[groupKey]
    // os grupos que só a leitura produz ("Créditos sobre despesas"), fora da fonte de propósito — ver `GRUPOS_SO_DA_LEITURA`
    ?? GRUPOS_SO_DA_LEITURA[groupKey as keyof typeof GRUPOS_SO_DA_LEITURA]?.label
    ?? groupKey
}

export function getExpenseGroupColor(groupKey: string): string {
  return GRUPOS[groupKey as StandardExpenseGroupKey]?.color ?? '#6B7280'
}

/** Tax category keys available for Lucro Real, Lucro Presumido, Simples Híbrido */
export const TAX_CATEGORIES_LUCRO = [
  'IMPOSTO_CBS', 'IMPOSTO_IBS', 'IMPOSTO_ICMS', 'IMPOSTO_ICMS_DIFAL', 'IMPOSTO_ICMS_ST',
  'IMPOSTO_IPI', 'IMPOSTO_IS', 'IMPOSTO_PIS_COFINS', 'IMPOSTO_FCP',
  'IMPOSTO_PIS_COFINS_MONOFASICO', 'IMPOSTO_ISS_RETIDO',
  'IMPOSTO_IRPJ', 'IMPOSTO_CSLL', 'IMPOSTO_ALIQUOTA_ADICIONAL_IRPJ',
  'IMPOSTO_DARF', 'IMPOSTO_GA', 'IMPOSTO_GARE', 'IMPOSTO_GPS', 'IMPOSTO_IOF', 'IMPOSTO_ISS',
  'IMPOSTO_OUTROS', 'IMPOSTOS_IPTU_IPVA',
]

/** Tax category keys available for Lucro Presumido RET */
export const TAX_CATEGORIES_PRESUMIDO_RET = [
  'IMPOSTO_CBS', 'IMPOSTO_IBS', 'IMPOSTO_ICMS', 'IMPOSTO_ICMS_DIFAL', 'IMPOSTO_ICMS_ST',
  'IMPOSTO_IPI', 'IMPOSTO_IS', 'IMPOSTO_PIS_COFINS', 'IMPOSTO_FCP',
  'IMPOSTO_PIS_COFINS_MONOFASICO', 'IMPOSTO_ISS_RETIDO', 'IMPOSTO_RET',
  'IMPOSTO_DARF', 'IMPOSTO_GA', 'IMPOSTO_GARE', 'IMPOSTO_GPS', 'IMPOSTO_IOF', 'IMPOSTO_ISS',
  'IMPOSTO_OUTROS', 'IMPOSTOS_IPTU_IPVA',
]

/** Tax category keys available for Simples Nacional */
export const TAX_CATEGORIES_SIMPLES = [
  'REGIME_TRIBUTARIO_SIMPLES',
  'IMPOSTOS_IPTU_IPVA', 'MEI',
]

/** Returns tax category keys applicable for the given tax regime */
export function getTaxCategoriesForRegime(regime: string | null | undefined): string[] {
  if (!regime) return Object.keys(CASHIER_CATEGORY.EXPENSE)
  if (regime === 'SIMPLES_NACIONAL') return TAX_CATEGORIES_SIMPLES
  // Ver a razão em `getExpenseCategoryOptionsForRegime`, acima: a grafia curta não tem
  // produtor, e o enum do banco não a aceita.
  if (regime === 'LUCRO_PRESUMIDO_RET') return TAX_CATEGORIES_PRESUMIDO_RET
  return TAX_CATEGORIES_LUCRO
}
