/**
 * expense-groups.ts — a FONTE ÚNICA dos grupos de despesa.
 *
 * POR QUE ESTE ARQUIVO EXISTE
 * ----------------------------
 * A mesma lista estava escrita em CINCO lugares, e **nenhum batia com os outros**. Medido em
 * 09/09/2026:
 *
 *   lista                    DEDUCAO_RECEITA   OUTROS
 *   ExpenseGroupKey (tipo)         não           não
 *   EXPENSE_GROUP_OPTIONS          não           não
 *   EXPENSE_TYPE_LABELS            não           não
 *   HUB_GROUPS                     SIM           SIM
 *   o switch do DFC                SIM           não
 *
 * É `docs/regras/copia-divergente.md` com cinco cópias. Acrescentar um grupo exigia tocar as
 * cinco, e esquecer qualquer uma **falha em silêncio** — o valor some da tela, do rótulo ou da
 * demonstração, conforme a esquecida. Com uma fonte só, acrescentar vale para todas.
 *
 * O CAST QUE CALAVA O COMPILADOR
 * -------------------------------
 * `INSS_RETIDO_FONTE` e `ISS_RETIDO_TOMADOR` usavam `group: 'DEDUCAO_RECEITA' as ExpenseGroupKey`
 * — um cast sobre um valor que **não pertencia à união**. O cast calava o compilador
 * EXATAMENTE ONDE ELE AVISARIA. É o oposto do que o #47 fez: lá, tornar o campo obrigatório fez
 * o `tsc` apontar os três chamadores de uma vez.
 *
 * > Cast em ponto de extensão e default neutro em contrato de cálculo são o MESMO DEFEITO:
 * > os dois transformam erro em silêncio.
 *
 * Agora `DEDUCAO_RECEITA` está na união e os casts saíram.
 *
 * A ARMADILHA QUE ESTE MÓDULO **NÃO** FECHA SOZINHO
 * --------------------------------------------------
 * O `switch` do DFC termina em `default: break` — *"grupos desconhecidos são silenciosamente
 * ignorados"*. **Grupo novo sem tocar o switch faz o valor DESAPARECER da Análise Financeira,
 * sem erro nenhum.** Por isso `DFC_GROUPS_QUE_SOMAM` abaixo existe e é afirmado em teste: o
 * caso quebra se um grupo novo cair no `default`, e não se contenta com "a linha aparece".
 */

import { LABEL_DO_BLOCO } from '@/utils/compromissos-financeiros'

/**
 * Todos os grupos, na ordem em que o Hub e o Fluxo de Caixa os exibem.
 *
 * `as const` é o que torna esta lista a fonte: o tipo `ExpenseGroupKey` é DERIVADO dela, então
 * acrescentar uma chave aqui a torna válida em todo lugar, e usá-la sem tratar quebra o build
 * onde o tratamento é exaustivo.
 */
export const EXPENSE_GROUP_KEYS = [
    'CUSTO_PRODUTOS',
    'MAO_DE_OBRA_PRODUTIVA',
    'MAO_DE_OBRA_ADMINISTRATIVA',
    'MAO_DE_OBRA',
    'DESPESA_FIXA',
    'COMPROMISSOS_FINANCEIROS',
    'DESPESA_VARIAVEL',
    'ATIVIDADES_TERCEIRIZADAS',
    'DESPESA_FINANCEIRA',
    'COMISSOES',
    'RESERVA_TECNICA',
    'LUCRO',
    'AMORTIZACAO',
    'INVESTIMENTO',
    'REPASSE',
    'IMPOSTO_LUCRO',
    'IMPOSTO_FATURAMENTO_DENTRO',
    'IMPOSTO',
    'REGIME_TRIBUTARIO',
    'DEDUCAO_RECEITA',
    'OUTROS',
] as const

export type ExpenseGroupKey = (typeof EXPENSE_GROUP_KEYS)[number]

/** Os cinco grupos "padrão", os únicos com cor própria na tela de despesas. */
export type StandardExpenseGroupKey =
    | 'MAO_DE_OBRA'
    | 'DESPESA_FIXA'
    | 'DESPESA_FINANCEIRA'
    | 'DESPESA_VARIAVEL'
    | 'IMPOSTO'

export interface ExpenseGroupMeta {
    /** Rótulo curto — o do seletor de grupo. */
    label: string
    /** Rótulo do Hub, quando difere do curto. */
    labelHub?: string
    /** Rótulo detalhado, quando o curto é ambíguo fora de contexto. */
    labelDetalhado?: string
    /** Cor — só os cinco padrão têm. */
    color?: string
    /** `true` nos cinco padrão. */
    standard?: boolean
    /** `false` esconde do seletor: grupo derivado ou técnico, não escolhido à mão. */
    noSeletor?: boolean
}

export const EXPENSE_GROUP_META: Record<ExpenseGroupKey, ExpenseGroupMeta> = {
    CUSTO_PRODUTOS: { label: 'Custo dos Produtos' },
    MAO_DE_OBRA_PRODUTIVA: { label: 'Mão de Obra Produtiva', labelHub: 'MO Produtiva' },
    MAO_DE_OBRA_ADMINISTRATIVA: {
        label: 'Mão de Obra Administrativa',
        labelHub: 'MO Administrativa (Indireta)',
    },
    MAO_DE_OBRA: {
        label: 'Mão de Obra',
        labelDetalhado: 'Mão de Obra (Geral)',
        labelHub: 'MO (Legado)',
        color: '#7C3AED',
        standard: true,
    },
    DESPESA_FIXA: { label: 'Despesa Fixa', labelHub: 'Despesas Fixas', color: '#2563EB', standard: true },
    // COMPROMISSOS FINANCEIROS — §0 do comando de 02/10/2026, registrado como está:
    //
    //   "O compromisso já está dentro do preço hoje, dentro da despesa fixa. Ele sai de lá e
    //    vira categoria própria, COM O MESMO PERCENTUAL, NO MESMO DIVISOR. A soma do divisor
    //    não muda, então o preço não muda."
    //
    // >>> ESTE GRUPO NUNCA É GRAVADO, E É POR ISSO QUE ELE É `noSeletor` <<<
    //
    // O `cash_entries.expense_group` das cinco categorias do bloco continua sendo `DESPESA_FIXA`
    // ou `AMORTIZACAO`. Quem produz este grupo é a LEITURA —
    // `classificarLancamentoDeDespesa`, em `compromissos-financeiros.ts`. Oferecê-lo no seletor
    // criaria um sexto jeito de lançar a mesma coisa, que é exatamente o que o §2.4 proíbe:
    // "Empréstimos vai só num lugar, investimentos vai só num lugar."
    //
    // Ele ENTRA em `DFC_GROUPS_QUE_SOMAM` e tem `case` próprio no switch da Análise, mesmo não
    // sendo gravado: o portão daquele teste existe para pegar grupo que cai no `default`, e uma
    // exceção aqui abriria a porta para o próximo grupo esquecido.
    COMPROMISSOS_FINANCEIROS: {
        // O RÓTULO VEM DA FONTE ÚNICA, e não é escrito aqui. §A do adendo de 02/10/2026: o nome
        // é UM SÓ em todo o sistema. Dois literais com o mesmo texto são a cópia divergente em
        // forma de rótulo — no dia em que um mudasse, o outro ficaria para trás e nada falharia.
        label: LABEL_DO_BLOCO,
        labelHub: LABEL_DO_BLOCO,
        noSeletor: true,
    },
    DESPESA_VARIAVEL: {
        label: 'Despesa Variável',
        labelHub: 'Despesas Variáveis',
        color: '#059669',
        standard: true,
    },
    ATIVIDADES_TERCEIRIZADAS: {
        label: 'Atividades Terceirizadas Operacionais',
        labelHub: 'Atividades Terceirizadas',
    },
    DESPESA_FINANCEIRA: {
        label: 'Despesa Financeira',
        labelHub: 'Despesas Financeiras',
        color: '#D97706',
        standard: true,
    },
    COMISSOES: { label: 'Comissões' },
    RESERVA_TECNICA: { label: 'RT — Comissão Reserva Técnica' },
    LUCRO: { label: 'Lucro', labelHub: 'Lucro / Investimentos' },
    // AMORTIZAÇÃO — saída de caixa que NÃO é despesa operacional: pagamento de PRINCIPAL de
    // dívida. Entra DEPOIS do resultado operacional, e por isso NÃO pode ser subitem de Lucro:
    // o grupo `LUCRO` é descartado da demonstração (ver `DFC_GROUPS_QUE_SOMAM`).
    AMORTIZACAO: { label: 'Amortização de Dívida' },
    // INVESTIMENTO — saída de caixa que só acontece SE SOBRAR DINHEIRO, e por isso não entra
    // no preço. Formulação do dono do produto, 21/09/2026:
    //
    //   "Parcela de financiamento, empréstimo, consórcio e amortização de principal vencem
    //    mesmo sem venda: são compromisso assumido. Investimento não — ele só acontece se
    //    sobrar dinheiro, então sai do lucro e não entra no preço."
    //
    // É o OPOSTO de `AMORTIZACAO`, que acabou de ENTRAR no rateio pela mesma razão invertida.
    // As duas nasceram juntas de propósito: separá-las é a decisão, e tê-las lado a lado aqui
    // é o que torna a decisão legível.
    //
    // Até aqui, investimento era lançado em `LUCRO` — grupo que a Análise Financeira DESCARTA
    // da demonstração. Medido em 21/09/2026: 10 lançamentos, R$ 47.023,17, invisíveis.
    INVESTIMENTO: { label: 'Investimentos', labelHub: 'Investimentos (saem do lucro)' },
    // REPASSE — valor que ATRAVESSA a empresa sem gerar lucro e sem sofrer coeficiente.
    // Decisão do dono do produto, 17/09/2026, registrada como está:
    //
    //   "O repasse entra nas despesas, mensurando que o valor recebido teve destino."
    //
    // O dinheiro entra pela venda, como já entra hoje, e o lançamento de Repasse na despesa
    // registra que aquele valor SAIU. As duas se anulam na demonstração: entra +X na receita
    // bruta, sai −X na dedução logo abaixo.
    //
    // NÃO é subitem de `DEDUCAO_RECEITA`: devolução é ESTORNO de uma venda que se desfez;
    // repasse é uma venda que ACONTECEU e cujo valor pertence a terceiro. Somá-los apagaria a
    // distinção — o mesmo bloco, linhas separadas.
    //
    // A ASSIMETRIA está registrada em `docs/registros/o-repasse-entra-inteiro-pela-receita.md`:
    // o lado da SAÍDA é escolhido a mão aqui; o lado da ENTRADA continua chegando inteiro como
    // receita bruta, porque o `continue` do INCOME em `dfc/index.tsx` corta antes do `switch`.
    // O RÓTULO É "Repasse de mercadorias", decidido pelo dono do produto em 17/09/2026.
    // Vale no DRE e no fluxo de caixa. Nas TELAS DE DOCUMENTO o rótulo continua sendo
    // "Inserir produtos manuais / Repasse" — são contextos diferentes de propósito, e é por
    // isso que o rótulo do documento NÃO deriva daqui.
    REPASSE: { label: 'Repasse de mercadorias' },
    IMPOSTO_LUCRO: { label: 'Impostos sobre o Lucro' },
    IMPOSTO_FATURAMENTO_DENTRO: { label: 'Impostos sobre o Faturamento (Por dentro)' },
    IMPOSTO: {
        label: 'Imposto',
        labelHub: 'Impostos sobre o Faturamento (Por fora)',
        color: '#DC2626',
        standard: true,
    },
    REGIME_TRIBUTARIO: { label: 'Regime Tributário', labelHub: 'Tributos do Regime' },
    // DEDUÇÃO DA RECEITA — devoluções, estornos, abatimentos e retenções na fonte. Deduzem da
    // Receita Bruta para formar a Receita Líquida; NÃO são despesa operacional.
    DEDUCAO_RECEITA: { label: 'Deduções da Receita', noSeletor: true },
    OUTROS: { label: 'Outros', noSeletor: true },
}

/** Os cinco grupos com cor, na forma que a tela de despesas espera. */
export const EXPENSE_GROUPS: Record<
    StandardExpenseGroupKey,
    { key: StandardExpenseGroupKey; label: string; color: string }
> = Object.fromEntries(
    EXPENSE_GROUP_KEYS.filter((k) => EXPENSE_GROUP_META[k].standard).map((k) => [
        k,
        { key: k, label: EXPENSE_GROUP_META[k].label, color: EXPENSE_GROUP_META[k].color as string },
    ]),
) as Record<StandardExpenseGroupKey, { key: StandardExpenseGroupKey; label: string; color: string }>

/** O seletor de grupo. Deriva da fonte — acrescentar uma chave lá aparece aqui sozinho. */
export const EXPENSE_GROUP_OPTIONS: { value: string; label: string }[] = EXPENSE_GROUP_KEYS
    .filter((k) => !EXPENSE_GROUP_META[k].noSeletor)
    .map((k) => ({ value: k, label: EXPENSE_GROUP_META[k].label }))

/**
 * GRUPOS SÓ DA LEITURA — existem nas telas de resultado (Hub, DRE do ano), mas NUNCA são gravados numa conta, e por isso ficam FORA de
 * `EXPENSE_GROUP_KEYS`: lá, cada chave tem de estar na CHECK de `cash_entries.expense_group` (o caso 6 do repasse) e somar num `case` da
 * Análise Financeira, e acrescentar um grupo que ninguém grava exigiria uma migração que redefine a CHECK sem razão.
 *
 * `CREDITOS_SOBRE_DESPESAS` — dono do produto, 28/12/2026: o crédito de imposto de toda despesa que o gera (luz, água, serviço de terceiro),
 * agrupado numa seção, enquanto a linha da despesa fica com o custo líquido. Quem o produz é a leitura do livro de créditos
 * (`utils/creditos/creditos-sobre-despesas.ts`); nenhum percentual da precificação o lê.
 */
export const GRUPOS_SO_DA_LEITURA = {
    CREDITOS_SOBRE_DESPESAS: { label: 'Créditos sobre despesas', depoisDe: 'DESPESA_FINANCEIRA' as ExpenseGroupKey },
} as const

/** Rótulos detalhados, para exibir um grupo fora do contexto da tela dele. */
export const EXPENSE_TYPE_LABELS: Record<string, string> = Object.fromEntries(
    EXPENSE_GROUP_KEYS.map((k) => [k, EXPENSE_GROUP_META[k].labelDetalhado ?? EXPENSE_GROUP_META[k].label]),
)

/** Ordem e rótulos do Hub e do Fluxo de Caixa. */
export const HUB_GROUPS: { group: string; label: string }[] = EXPENSE_GROUP_KEYS.map((k) => ({
    group: k,
    label: EXPENSE_GROUP_META[k].labelHub ?? EXPENSE_GROUP_META[k].label,
}))

/**
 * Grupos que a Análise Financeira SOMA em alguma linha — o antídoto do `default` silencioso.
 *
 * Não é documentação: é o que o teste afirma. Um grupo acrescentado a `EXPENSE_GROUP_KEYS` e
 * esquecido no `switch` do DFC deixa este conjunto incompleto, e o caso fica VERMELHO em vez de
 * o valor sumir da demonstração sem aviso.
 *
 * `LUCRO` está de fora DE PROPÓSITO e é uma decisão de negócio, não esquecimento: distribuição
 * de lucros e investimentos não compõem a demonstração. Registrado e NÃO corrigido nesta
 * rodada: hoje isso descarta 15 lançamentos, R$ 125.318,22 confirmados (R$ 124.754,26 deles de
 * "INVESTIMENTOS"), e pode ser intencional ou defeito — é levantamento próprio.
 * `OUTROS` fica de fora pelo mesmo motivo do `default`: é o balde do desconhecido.
 */
export const DFC_GROUPS_QUE_SOMAM: readonly ExpenseGroupKey[] = EXPENSE_GROUP_KEYS.filter(
    (k) => k !== 'LUCRO' && k !== 'OUTROS',
)
