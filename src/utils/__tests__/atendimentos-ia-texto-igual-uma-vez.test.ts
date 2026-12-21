/**
 * O TEXTO IGUAL VAI UMA VEZ (dono do produto, 21/12/2026: "otimizar os prompts [...] diminuindo o ruído de referência"): a descrição da etapa, igual
 * em toda família que a usa, ia três vezes no prompt medido. Agora vai uma vez, com as famílias juntas.
 */
import { blocoDasDescricoesDasEtapas, CABECALHO_DA_DESCRICAO_DA_ETAPA, juntarAsIguais } from '@/lib/atendimentos-ia/motor-da-familia'

const d = (familia: string, texto = 'Não é desta etapa: preço.', numero = 1, rotulo = 'Apanhado') => ({ numero, rotulo, texto, familia })

describe('a descrição igual da etapa vai uma vez', () => {
    it('a mesma etapa e o mesmo texto juntam as famílias, na ordem em que apareceram', () => {
        expect(blocoDasDescricoesDasEtapas([d('Alumínio VEZA'), d('Porta Interna MJ'), d('PVC Wolff')], true)).toEqual([
            CABECALHO_DA_DESCRICAO_DA_ETAPA, '[Etapa 1 — Apanhado — famílias Alumínio VEZA, Porta Interna MJ, PVC Wolff]', 'Não é desta etapa: preço.',
        ])
    })
    it('texto, número ou rótulo diferentes ficam separados; a mesma família repetida conta uma vez; uma família só diz "família"', () => {
        expect(juntarAsIguais([d('A'), d('B', 'outro texto'), d('C', undefined, 2), d('D', undefined, 1, 'Outro'), d('A')]).map((x) => x.familias)).toEqual([['A'], ['B'], ['C'], ['D']])
        expect(blocoDasDescricoesDasEtapas([d('PVC Wolff')], true)[1]).toBe('[Etapa 1 — Apanhado — família PVC Wolff]')
        expect(blocoDasDescricoesDasEtapas([d('PVC Wolff'), d('X')], false)[1]).toBe('[Etapa 1 — Apanhado]')
        expect(blocoDasDescricoesDasEtapas([], true)).toEqual([])
    })
})
