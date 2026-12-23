/**
 * O SELETOR DAS PRECIFICAÇÕES do Novo Orçamento (dono do produto, 23/12/2026): todas as precificações, cada uma com número exibido, cliente e
 * valor; a escolha é manual, uma a uma; a bloqueada aparece com o porquê e o atalho; a lista abre para baixo, alta. Sem "selecionar todas".
 */
import React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { alturaDaLista, SeletorDePrecificacoes, TEXTO_ATUALIZANDO, TEXTO_DO_SELETOR, valorParaGerar } from '@/page-parts/orcamentos/seletor-de-precificacoes.component'
import type { OpcaoDePrecificacao } from '@/utils/precificacoes-ia-no-orcamento'

beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })
})
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const op = (orcamentoId: string, rotulo: string, valorVenda: number, produtoId: string | null, bloqueio: string | null, gerar = false): OpcaoDePrecificacao =>
    ({ orcamentoId, codigo: `IA-${orcamentoId}`, numeroExibido: rotulo.split(' ')[0], cliente: 'x', valorVenda, rotulo, produtoId, tabelaId: produtoId ? 'T1' : null, bloqueio, gerar })
const RECUSA = 'o preço não se forma: falta a carga horária da equipe produtiva'
const OPCOES = [
    op('o24', '43-ALU — Anderson Mateus Fuhr', 41102.04, 'p24', null),
    op('o23', '43-POR — Anderson Mateus Fuhr', 17471.43, null, RECUSA),
    op('o22', '43-PVC — Anderson Mateus Fuhr', 48491.01, 'p22', null),
    // 23/12/2026: sem produto em dia, e sem recusa — escolhível; o valor dela pede ao servidor que grave o produto
    op('o21', '43-POR — Beltrana', 9000, null, null, true),
    // e com o produto DESATUALIZADO (existe, com outro preço): também pede a gravação — nunca entra o produto velho
    op('o14', '30-PVC — Marcelo', 103832.95, 'p14', null, true),
]
const url = (id: string) => `/atendimentos-ia/orcamentos-ia/${id}/precificacao`

let host: HTMLDivElement; let root: Root
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = '' })

const montar = (props: Partial<React.ComponentProps<typeof SeletorDePrecificacoes>> = {}) =>
    act(() => root.render(<SeletorDePrecificacoes opcoes={OPCOES} selecionadas={[]} onTrocar={jest.fn()} urlDaPrecificacao={url} {...props} />))
const opcoesNaTela = () => [...document.querySelectorAll('.ant-select-item-option')] as HTMLElement[]

describe('o seletor das precificações', () => {
    it('sem precificação, não aparece', () => {
        montar({ opcoes: [] })
        expect(host.querySelector('[data-precificacoes-ia]')).toBeNull()
    })

    it('aberto, mostra TODAS, com número exibido, cliente e valor', () => {
        montar({ open: true })
        expect(host.textContent).toContain(TEXTO_DO_SELETOR)
        const t = opcoesNaTela().map((o) => o.textContent ?? '')
        expect(t).toHaveLength(5)
        expect(t[0]).toContain('43-ALU — Anderson Mateus Fuhr')
        expect(t[0]).toContain('41.102,04')
        expect(t[1]).toContain('43-POR')
    })

    it('a bloqueada (a RECUSA do gravador) não se escolhe, diz a recusa e leva à precificação', () => {
        const onTrocar = jest.fn()
        montar({ open: true, onTrocar })
        const bloqueada = opcoesNaTela()[1]
        expect(bloqueada.className).toContain('ant-select-item-option-disabled')
        expect(bloqueada.textContent).toContain(`Não pode entrar: ${RECUSA}.`)
        expect(bloqueada.querySelector('a')?.getAttribute('href')).toBe('/atendimentos-ia/orcamentos-ia/o23/precificacao')
        act(() => { bloqueada.click() })
        expect(onTrocar).not.toHaveBeenCalled()
        // a escolhível não traz aviso
        expect(opcoesNaTela()[0].textContent).not.toContain('Não pode entrar')
    })

    it('escolher uma, manualmente, devolve a seleção com ela', () => {
        const onTrocar = jest.fn()
        montar({ open: true, selecionadas: ['p22'], onTrocar })
        act(() => { opcoesNaTela()[0].click() })
        expect(onTrocar).toHaveBeenCalledWith(['p22', 'p24'])
    })

    it('23/12/2026 — a SEM PRODUTO não é bloqueada: escolhê-la devolve o valor que pede ao servidor gravar o produto', () => {
        const onTrocar = jest.fn()
        montar({ open: true, selecionadas: ['p24'], onTrocar })
        const semProduto = opcoesNaTela()[3]
        expect(semProduto.className).not.toContain('ant-select-item-option-disabled')
        expect(semProduto.textContent).not.toContain('Não pode entrar')
        act(() => { semProduto.click() })
        expect(onTrocar).toHaveBeenCalledWith(['p24', valorParaGerar('o21')])
        expect(valorParaGerar('o21')).toBe('gerar:o21')
        // a desatualizada: o valor pede a gravação, e não é o id do produto velho
        act(() => { opcoesNaTela()[4].click() })
        expect(onTrocar).toHaveBeenLastCalledWith(['p24', valorParaGerar('o14')])
    })

    it('enquanto o lote grava os produtos, o campo diz que está atualizando', () => {
        montar({ atualizando: true })
        expect(host.querySelector('[data-atualizando-precificacoes]')?.textContent).toBe(TEXTO_ATUALIZANDO)
        montar({ atualizando: false })
        expect(host.querySelector('[data-atualizando-precificacoes]')).toBeNull()
    })

    it('a lista aberta não tem botão ("selecionar todas" não existe)', () => {
        montar({ open: true })
        expect(document.querySelectorAll('.ant-select-dropdown button')).toHaveLength(0)
    })

    it('as escolhidas aparecem no campo', () => {
        montar({ selecionadas: ['p24', 'p22'] })
        const marcadas = [...host.querySelectorAll('.ant-select-selection-item')].map((t) => t.textContent ?? '')
        expect(marcadas).toHaveLength(2)
        expect(marcadas.join(' | ')).toContain('43-PVC')
    })

    it('a lista ocupa o que sobra da tela, nunca menos que 320', () => {
        expect(alturaDaLista(1000)).toBe(780)
        expect(alturaDaLista(400)).toBe(320)
    })
})
