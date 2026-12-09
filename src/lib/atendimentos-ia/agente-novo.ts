/**
 * O INTERRUPTOR DO AGENTE NOVO (plano do agente orçamentista medido contra a linha de base, 08/12/2026).
 *
 * As etapas 1 a 3 do plano (raciocínio maior, ciclo com ferramentas, foto/PDF no ciclo) mudam o pedido ao modelo. Até a etapa 4 (liberação
 * por empresa) entrar, o comportamento de produção NÃO muda: o interruptor nasce DESLIGADO e só o executor da avaliação
 * (`scripts/avaliacao-do-agente/`) o liga, na memória do processo dele. Não há variável de ambiente que o ligue: uma variável esquecida na
 * Vercel ligaria o modo novo para todas as empresas de uma vez.
 */
const estado = { ligado: false }
// ETAPA 4 (09/12/2026): o modo novo também liga POR EMPRESA, por `orcamentista_config.agente_novo` (`agente-novo-servidor.ts`); o interruptor de
// cima continua sendo o da avaliação, que liga o modo novo para o processo inteiro sem tocar no banco

/** Só o executor da avaliação chama. Vale para o processo inteiro (e para o registro de módulos em que foi importado). */
export function ligarAgenteNovoNaAvaliacao(): void { estado.ligado = true }

/** Só os testes chamam: devolve o interruptor ao estado de produção. */
export function desligarAgenteNovo(): void { estado.ligado = false }

/** O modo novo vale nesta chamada? Desligado por padrão. */
export function agenteNovoLigado(): boolean { return estado.ligado }

/**
 * ETAPA 1 — o ESFORÇO do raciocínio no modo novo. O modo atual usa `low` (05/11/2026, a latência do WhatsApp). No `claude-sonnet-5-5` o
 * raciocínio é adaptativo e sai do mesmo `max_tokens`; o `effort` é o único controle (o `budget_tokens` é recusado). `high` é o padrão do modelo.
 */
export const ESFORCO_DO_AGENTE_NOVO = 'high' as const
export const ESFORCO_DO_AGENTE_ATUAL = 'low' as const

/**
 * O esforço da 1ª chamada da conversa, pelo interruptor e pelo ANEXO (09/12/2026, medido em `docs/agente/avaliacao/2026-12-09-compreensao-r1.md`):
 * com foto ou PDF o modo novo em `high` passou do prazo de 45 s na planta completa (o vendedor receberia "demorou demais") e não melhorou a
 * leitura — o modo atual, com o texto do CROQUI, já fazia 100 nas duas plantas. Com anexo, o esforço é o de hoje; as ferramentas continuam.
 */
export const esforcoDaPrimeiraChamada = (modoNovo: boolean, comAnexo: boolean): 'high' | 'low' => (modoNovo && !comAnexo ? ESFORCO_DO_AGENTE_NOVO : ESFORCO_DO_AGENTE_ATUAL)
