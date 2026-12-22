/**
 * A ABA ATUALIZAÇÕES (dono do produto, 22/12/2026): "lá dentro da conectividade, vai ter uma aba, depois de agentes e setores [...] Atualizações.
 * E ali vai ser uma caixinha onde todas as questões do agente deverão estar ali. Todas as dúvidas, todos os materiais que não tiver preço ou
 * qualquer dúvida deverão estar ali". O que entra: a falta de preço e o valor aproximado do CÁLCULO VIGENTE de cada item, por orçamento.
 */
import { montarAtualizacoes } from '@/lib/atendimentos-ia/atualizacoes'

const orcs = [
    { id: 'o1', nome: 'Anderson Mateus Fuhr', atualizado_em: '2026-12-22T19:30:00Z' },
    { id: 'o2', nome: 'Casa do João', atualizado_em: '2026-12-22T20:00:00Z' },
]
const itens = [
    { id: 'i1', orcamento_id: 'o1', ordem: 3, calculo_id: 'c-novo' },
    { id: 'i2', orcamento_id: 'o1', ordem: 5, calculo_id: 'c-novo' },
    { id: 'i3', orcamento_id: 'o2', ordem: 1, calculo_id: 'c2' },
]
const exibidos = new Map([['o1', '43-ALU'], ['o2', '31-PVC']])

describe('montarAtualizacoes', () => {
    it('o valor aproximado e a falta de preço do cálculo vigente, um por código e orçamento, com os itens', () => {
        const r = montarAtualizacoes(orcs, itens,
            [{ orcamento_item_id: 'i3', calculo_id: 'c2', codigo_do_motor: '1023/WOLFF', frase: '1023/WOLFF não está na tabela de preço.' }],
            [
                { orcamento_item_id: 'i1', calculo_id: 'c-novo', codigo_do_motor: 'TAM-007/VEZA', frase: 'VALOR APROXIMADO — usado: TAM007P R$ 7,20' },
                { orcamento_item_id: 'i2', calculo_id: 'c-novo', codigo_do_motor: 'TAM-007/VEZA', frase: 'VALOR APROXIMADO — usado: TAM007P R$ 7,20' },
            ], exibidos)
        // o mais recente primeiro
        expect(r).toEqual([
            { orcamentoId: 'o2', orcamento: '31-PVC', cliente: 'Casa do João', quando: '2026-12-22T20:00:00Z', tipo: 'falta', codigo: '1023/WOLFF', frase: '1023/WOLFF não está na tabela de preço.', itens: [1] },
            { orcamentoId: 'o1', orcamento: '43-ALU', cliente: 'Anderson Mateus Fuhr', quando: '2026-12-22T19:30:00Z', tipo: 'aproximado', codigo: 'TAM-007/VEZA', frase: 'VALOR APROXIMADO — usado: TAM007P R$ 7,20', itens: [3, 5] },
        ])
    })
    it('a falta de um cálculo ANTIGO do item (já refeito) não entra: só a do cálculo vigente', () => {
        const r = montarAtualizacoes(orcs, itens, [{ orcamento_item_id: 'i1', calculo_id: 'c-velho', codigo_do_motor: 'X', frase: 'x' }], [], exibidos)
        expect(r).toEqual([])
    })
    it('o orçamento sem número exibido mostra o nome (nunca o número interno)', () => {
        const r = montarAtualizacoes(orcs, itens, [{ orcamento_item_id: 'i3', calculo_id: 'c2', codigo_do_motor: 'X', frase: 'x' }], [], new Map())
        expect(r[0].orcamento).toBe('Casa do João')
    })
})
