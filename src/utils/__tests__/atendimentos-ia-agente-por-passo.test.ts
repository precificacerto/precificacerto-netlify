/**
 * @jest-environment node
 *
 * 0140 (dono do produto, 05/12/2026; migração 20261205000300): o texto dos agentes BASE e LEVANTAMENTO (ANTES) segue os PASSOS do atendimento, os
 * mesmos das skills em `docs/agente/`, e a regra 9 deixa de contradizer a 5 (o vendedor lê o número EXIBIDO do orçamento, nunca o interno).
 * Cada asserção falha sem a correção: o texto da semente (20261204001300) não tem os títulos de passo, e a regra 9 dela proíbe "orçamento 13-PVC".
 */
import { LEVANTAMENTO_ANTES, PROMPT_BASE } from '@/utils/__tests__/fixtures/agentes-do-catalogo'

const PASSOS_DO_BASE = [
    'NÚCLEO — VALE EM TODO PASSO',
    'AS DUAS ETAPAS',
    'PASSO 2 · IDENTIFICAÇÃO — REGRAS INVIOLÁVEIS',
    'PASSO 3 · ANOTAÇÃO DOS ITENS',
    'PASSO 4 · TIPOLOGIA — O QUE JÁ ESTÁ DEFINIDO',
    'PASSO 5 · COR, VIDRO E OPÇÕES',
    'PASSO 6 · O QUE PERGUNTAR E COMO',
    'PASSO 7 · ALTERAÇÃO DE LEVANTAMENTO',
    'PASSOS 8 E 9 · CONFERÊNCIA, ORÇAMENTO E CABEÇALHO DA RESPOSTA',
]
const PASSOS_DO_LEVANTAMENTO = [
    'PASSO 2 · IDENTIFICAÇÃO — CAMPOS DA FERRAMENTA',
    'PASSO 3 · ANOTAÇÃO DOS ITENS',
    'PASSO 4 · TIPOLOGIA',
    'PASSO 5 · COR, VIDRO E OPÇÕES',
    'PASSO 6 · O QUE PERGUNTAR',
    'PASSO 7 · ALTERAÇÃO',
]
const linhas = (t: string) => t.split('\n')
const posicoes = (t: string, titulos: string[]) => titulos.map((x) => linhas(t).indexOf(x))

describe('0140 — o texto do agente segue os passos do atendimento', () => {
    it('o BASE tem cada passo como linha própria, na ordem do atendimento', () => {
        const p = posicoes(PROMPT_BASE, PASSOS_DO_BASE)
        expect(p.every((i) => i >= 0)).toBe(true)
        expect([...p].sort((a, b) => a - b)).toEqual(p)
    })

    it('o LEVANTAMENTO (antes da lista de tipologias) tem cada passo como linha própria, na ordem', () => {
        const p = posicoes(LEVANTAMENTO_ANTES, PASSOS_DO_LEVANTAMENTO)
        expect(p.every((i) => i >= 0)).toBe(true)
        expect([...p].sort((a, b) => a - b)).toEqual(p)
    })

    it('o cabeçalho diz a ordem dos passos, e o núcleo diz que as regras 1 a 10 valem em todo passo', () => {
        expect(linhas(PROMPT_BASE)[2]).toMatch(/^O texto segue os passos do atendimento: núcleo; 2 identificação; .*8 e 9 conferência, orçamento e resposta\.$/)
        expect(linhas(PROMPT_BASE)).toContain('As regras numeradas de 1 a 10 são invioláveis, em qualquer passo.')
    })

    it('a regra 9 não contradiz a 5: o vendedor lê o número exibido ("Orçamento 13-PVC"), nunca o interno', () => {
        const regra9 = linhas(PROMPT_BASE).find((l) => l.startsWith('9. '))
        const regra5 = linhas(PROMPT_BASE).find((l) => l.startsWith('5. '))
        expect(regra9).toBe('9. O vendedor nunca lê o número interno do orçamento; ele lê o número exibido ("Orçamento 13-PVC"). O resumo não traz quantidade de itens nem cor.')
        expect(regra5).toContain('"Orçamento N-PVC (Cliente) — completo."')
    })

    it('cada regra numerada aparece uma vez só, no passo dela', () => {
        for (const n of ['1', '2', '3', '4', '5', '5b', '6', '7', '8', '9', '10']) {
            // "AS DUAS ETAPAS" tem a sua lista 1 e 2 (LEVANTAMENTO, PERFIS E MATERIAIS): não são regras
            expect(linhas(PROMPT_BASE).filter((l) => l.startsWith(`${n}. `) && !/^[12]\. (LEVANTAMENTO|PERFIS E MATERIAIS):/.test(l))).toHaveLength(1)
        }
        const passoDe = (n: string) => {
            const i = linhas(PROMPT_BASE).findIndex((l) => l.startsWith(`${n}. `) && !/^[12]\. (LEVANTAMENTO|PERFIS E MATERIAIS):/.test(l))
            return [...PASSOS_DO_BASE].reverse().find((t) => linhas(PROMPT_BASE).indexOf(t) < i)
        }
        expect(passoDe('1')).toBe('PASSO 2 · IDENTIFICAÇÃO — REGRAS INVIOLÁVEIS')
        expect(passoDe('7')).toBe('NÚCLEO — VALE EM TODO PASSO')
        expect(passoDe('8')).toBe('PASSO 5 · COR, VIDRO E OPÇÕES')
        expect(passoDe('10')).toBe('PASSO 7 · ALTERAÇÃO DE LEVANTAMENTO')
        expect(passoDe('9')).toBe('PASSOS 8 E 9 · CONFERÊNCIA, ORÇAMENTO E CABEÇALHO DA RESPOSTA')
    })
})
