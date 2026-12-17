/**
 * AS ETAPAS DO LEVANTAMENTO DA FICHA, LIDAS DAS SAÍDAS GRAVADAS (dono do produto, 17/12/2026, o caso Anderson):
 * "Primeiro é fazer o apanhado, agrupamento das informações e gerar o levantamento. Se corrige o levantamento, se gera um novo arquivo. Caso tenha
 * alteração, gera mais um levantamento. Somente depois da confirmação que é o levantamento 100% certo, que o motor vai aplicar as restrições de
 * medida mínima ou máxima. E aí, então, confirmado, se precifica."
 *
 * Antes, a etapa era deduzida da ÚLTIMA saída só ("termina com Confere?"): qualquer resposta no meio (um "não consegui aplicar", uma segunda
 * resposta a dois áudios seguidos) apagava a etapa, e a conversa caía nas perguntas e nos limites da montagem comum — com o levantamento ainda sem
 * o "sim". Agora a etapa é a MARCA mais recente entre as saídas (da mais nova para a mais velha), e a saída sem marca não muda nada:
 *   - o ARQUIVO do levantamento ("Confere? Responda sim…") → a etapa 1 aguarda o sim: toda mensagem que não é o sim é correção, e o arquivo volta;
 *   - a PERGUNTA DA ETAPA 1 (a série, "como ele é na obra?") → a etapa 1, respondendo a ela;
 *   - a pergunta dos LIMITES (depois do sim) → a etapa 2: o sim autoriza; outra coisa é correção, e volta à etapa 1;
 *   - o PREÇO (o orçamento formal) → fim: nada daqui vale.
 */
import { CONFERE_O_LEVANTAMENTO } from '@/lib/atendimentos-ia/leitura-da-ficha'
import { ehPerguntaDaEtapaUm, PERGUNTA_DO_LIMITE } from '@/lib/atendimentos-ia/tipologia-padrao'
import { temDinheiro } from '@/lib/atendimentos-ia/contexto-do-atendimento'

export type MarcaDaSaida = 'arquivo' | 'pergunta-da-etapa-um' | 'limites' | 'preco'

/** A marca de uma saída gravada, ou null (a saída que não muda a etapa: um aviso, um "não consegui", uma pergunta de campo). */
export function marcaDaSaida(texto: string): MarcaDaSaida | null {
    const t = texto.trim()
    if (temDinheiro(t)) return 'preco'
    if (t.endsWith(CONFERE_O_LEVANTAMENTO)) return 'arquivo'
    if (ehPerguntaDaEtapaUm(t)) return 'pergunta-da-etapa-um'
    if (/Confirma (?:todos )?assim mesmo\?$/.test(t) || t.includes(PERGUNTA_DO_LIMITE)) return 'limites'
    return null
}

export type EtapaDoLevantamento =
    | { etapa: 'aguarda-o-sim'; saida: string }
    | { etapa: 'responde-a-etapa-um'; saida: string }
    | { etapa: 'limites'; saida: string }
    | null

/**
 * A etapa pelas saídas, da mais NOVA para a mais velha. Só vale depois de um ARQUIVO (a etapa 2 sem arquivo antes é a montagem comum, por texto):
 * a primeira marca decide, e a pergunta dos limites só é etapa 2 se o arquivo vier antes dela, sem preço no meio.
 */
export function etapaDasSaidas(saidas: readonly string[]): EtapaDoLevantamento {
    let limites: string | null = null
    for (const s of saidas) {
        const m = marcaDaSaida(s)
        if (m === null) continue
        if (m === 'preco') return null
        if (m === 'limites') { if (limites === null) limites = s; continue }
        if (m === 'pergunta-da-etapa-um') return limites === null ? { etapa: 'responde-a-etapa-um', saida: s } : { etapa: 'limites', saida: limites }
        return limites === null ? { etapa: 'aguarda-o-sim', saida: s } : { etapa: 'limites', saida: limites }
    }
    return null
}
