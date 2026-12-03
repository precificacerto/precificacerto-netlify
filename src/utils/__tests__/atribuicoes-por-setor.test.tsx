/**
 * Atribuições por setor na aba "Conexão do orquestrador" (dono do produto, 03/12/2026): habilitar o setor e quem fala com o agente dele.
 * Demonstração: nada vai ao banco.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import {
    AtribuicoesPorSetor, atribuirPessoa, habilitarSetor, podeFalarComOSetor, type Atribuicoes, type PessoaDaLista,
} from '@/page-parts/conectividade/atribuicoes-por-setor.component'
import { SETORES_DOS_AGENTES } from '@/page-parts/fluxo-da-venda/demonstracao.component'

const FISCAL = 'Fiscal — Notas e obrigações'
const ANA: PessoaDaLista = { employee_id: 'e1', nome: 'Ana', cargo: 'Vendas', liberadaNoOrquestrador: true }
const BIA: PessoaDaLista = { employee_id: 'e2', nome: 'Bia', cargo: 'Fiscal', liberadaNoOrquestrador: false }

describe('as regras da atribuição', () => {
    it('fala com o setor só com as três: liberada no orquestrador, setor habilitado e atribuída', () => {
        let a: Atribuicoes = {}
        a = atribuirPessoa(a, FISCAL, 'e1', true)
        expect(podeFalarComOSetor(a, FISCAL, ANA)).toBe(false)
        a = habilitarSetor(a, FISCAL, true)
        expect(podeFalarComOSetor(a, FISCAL, ANA)).toBe(true)
        const b = atribuirPessoa(a, FISCAL, 'e2', true)
        expect(podeFalarComOSetor(b, FISCAL, BIA)).toBe(false)
    })
    it('desligar o setor não apaga as pessoas; religar devolve a mesma lista', () => {
        let a = habilitarSetor(atribuirPessoa({}, FISCAL, 'e1', true), FISCAL, true)
        a = habilitarSetor(a, FISCAL, false)
        expect(podeFalarComOSetor(a, FISCAL, ANA)).toBe(false)
        expect(a[FISCAL].pessoas).toEqual(['e1'])
        expect(podeFalarComOSetor(habilitarSetor(a, FISCAL, true), FISCAL, ANA)).toBe(true)
    })
    it('tirar a pessoa a remove sem duplicar ao religar', () => {
        let a = atribuirPessoa(atribuirPessoa({}, FISCAL, 'e1', true), FISCAL, 'e1', true)
        expect(a[FISCAL].pessoas).toEqual(['e1'])
        a = atribuirPessoa(a, FISCAL, 'e1', false)
        expect(a[FISCAL].pessoas).toEqual([])
    })
    it('um setor não contamina outro', () => {
        const a = habilitarSetor(atribuirPessoa({}, FISCAL, 'e1', true), FISCAL, true)
        expect(podeFalarComOSetor(a, SETORES_DOS_AGENTES[0].setor, ANA)).toBe(false)
    })
})

describe('a tela', () => {
    beforeAll(() => {
        ;(globalThis as { fetch: unknown }).fetch = jest.fn(async () => ({
            ok: true, status: 200,
            json: async () => ({ linhas: [{ employee_id: 'e1', nome: 'Ana', cargo: 'Vendas', autorizacao: { ativo: true } }, { employee_id: 'e2', nome: 'Bia', cargo: 'Fiscal', autorizacao: null }] }),
        }))
    })
    it('um cartão por setor dos agentes, com a chave de habilitar e as pessoas; quem não está liberado no orquestrador fica inoperante', async () => {
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
        await act(async () => { root.render(<AtribuicoesPorSetor />) })
        // eslint-disable-next-line testing-library/no-unnecessary-act -- deixa o fetch falso assentar
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        const cartoes = Array.from(host.querySelectorAll('[data-setor]')).map((c) => c.getAttribute('data-setor'))
        expect(cartoes).toEqual(SETORES_DOS_AGENTES.map((s) => s.setor))
        const fiscal = host.querySelector(`[data-setor="${FISCAL}"]`) as Element
        expect(fiscal.querySelector(`[aria-label="Habilitar acesso ao setor ${FISCAL}"]`)).not.toBeNull()
        const chaveDaBia = fiscal.querySelector('[data-pessoa="e2"] button') as HTMLButtonElement
        expect(chaveDaBia.disabled).toBe(true)
        expect(fiscal.querySelector('[data-pessoa="e2"]')?.textContent).toContain('não liberada no orquestrador')
        // setor desligado: a chave da Ana também fica inoperante; ligado, ela passa a valer
        const chaveDaAna = () => fiscal.querySelector('[data-pessoa="e1"] button') as HTMLButtonElement
        expect(chaveDaAna().disabled).toBe(true)
        await act(async () => { (fiscal.querySelector(`[aria-label="Habilitar acesso ao setor ${FISCAL}"]`) as HTMLButtonElement).click() })
        expect(chaveDaAna().disabled).toBe(false)
        await act(async () => { chaveDaAna().click() })
        expect(fiscal.querySelector('[data-com-acesso]')?.getAttribute('data-com-acesso')).toBe('1')
        act(() => { root.unmount() })
        host.remove()
    })
})
