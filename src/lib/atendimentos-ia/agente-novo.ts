/**
 * O ESFORÇO DO RACIOCÍNIO do agente orçamentista (dono do produto, 09/12/2026: "ligue e deixe somente o novo [...] o outro pode ser desligado,
 * pode ser até excluído"). Desde então só existe um agente: o que raciocina, consulta o catálogo e confere antes de gravar
 * (`ciclo-de-consulta.ts`). O interruptor do agente de antes e a marca por empresa saíram; a medição que sustentou a troca está em
 * `docs/agente/avaliacao/2026-12-09-compreensao-r2.md` e o mapa em `docs/agente/agente-novo.md`.
 *
 * No `claude-sonnet-5-5` o raciocínio é adaptativo e sai do mesmo `max_tokens`; o `effort` é o único controle (o `budget_tokens` é recusado).
 */
/**
 * Sem anexo o esforço é `low` desde 21/12/2026: a mensagem de texto vai ao Haiku 5.5 (`modeloDaPrimeiraChamada`), e nele o `high` passou do prazo de 45 s
 * em 4 chamadas da avaliação (a tabela de 13 itens não respondeu) e perdeu esquadrias (lista por grupos: 39,4); o `low` deu 97 e 100.
 */
export const ESFORCO_SEM_ANEXO = 'low' as const

/**
 * Com FOTO ou PDF, o esforço é `low` (09/12/2026, `docs/agente/avaliacao/2026-12-09-compreensao-r1.md`): em `high` a planta completa passou do
 * prazo de 45 s (o vendedor receberia "demorou demais") e a leitura não melhorou — o texto do agente CROQUI é o que a resolve. As ferramentas valem igual.
 */
export const ESFORCO_COM_ANEXO = 'low' as const

/** O esforço da 1ª chamada da conversa, pelo anexo. */
export const esforcoDaPrimeiraChamada = (comAnexo: boolean): 'low' => (comAnexo ? ESFORCO_COM_ANEXO : ESFORCO_SEM_ANEXO)
