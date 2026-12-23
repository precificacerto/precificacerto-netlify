/**
 * O SELETOR ABRE SEMPRE ABAIXO (dono do produto, 23/12/2026: "o drop-down deve abrir abaixo da linha que foi selecionada para pesquisar"). O jsdom não
 * mede espaço, então a virada do antd não acontece aqui de jeito nenhum: o que se afirma é que o Select RECEBE o alinhamento que desliga a virada
 * (`overflow.adjustY: false`), a colocação embaixo e a lista alta.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

const recebidas: Array<Record<string, unknown>> = []
jest.mock('@/components/ui/app-select.component', () => ({ Select: (props: Record<string, unknown>): null => { recebidas.push(props); return null } }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/* eslint-disable @typescript-eslint/no-require-imports */
const { SeletorDePrecificacoes, ALINHAMENTO_ABAIXO, alturaDaLista } = require('@/page-parts/orcamentos/seletor-de-precificacoes.component') as typeof import('@/page-parts/orcamentos/seletor-de-precificacoes.component')
/* eslint-enable @typescript-eslint/no-require-imports */

it('o Select recebe o alinhamento que nunca vira para cima, a colocação embaixo e a lista alta', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    const opcao = { orcamentoId: 'o1', codigo: 'IA-1', numeroExibido: '1', cliente: 'x', valorVenda: 1, rotulo: '1 — x', produtoId: 'p1', tabelaId: 'T', bloqueio: null as string | null, gerar: false }
    act(() => root.render(<SeletorDePrecificacoes opcoes={[opcao]} selecionadas={[]} onTrocar={() => {}} urlDaPrecificacao={() => ''} />))
    const p = recebidas[recebidas.length - 1]
    expect(p.dropdownAlign).toBe(ALINHAMENTO_ABAIXO)
    expect(ALINHAMENTO_ABAIXO).toEqual({ points: ['tl', 'bl'], offset: [0, 4], overflow: { adjustX: true, adjustY: false, shiftY: false } })
    expect(p.placement).toBe('bottomLeft')
    expect(p.listHeight).toBe(alturaDaLista(window.innerHeight))
    act(() => root.unmount())
})
