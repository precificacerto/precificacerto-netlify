/**
 * @jest-environment node
 */
/** 0113 (03/12/2026) — correr: folhas × trilhos sempre definidos; independentes fora do catálogo se montam por ACOPLE, nunca recusa nem troca de material. */
import { PROMPT_BASE } from '@/utils/__tests__/fixtures/agentes-do-catalogo'

describe('0113 — o prompt base de correr', () => {
    it('manda perguntar folhas × trilhos com o exemplo do PO, e não pergunta com "independentes"', () => {
        expect(PROMPT_BASE).toContain('4 folhas em 4 trilhos (independentes) ou em 2 trilhos (fechamento central)?')
        expect(PROMPT_BASE).toMatch(/Número par de folhas sem a palavra "independentes"/)
        expect(PROMPT_BASE).toMatch(/2 folhas não ditas = 2 trilhos/)
    })
    it('proíbe recusar e trocar de material nas independentes fora do catálogo, e manda acoplar com o último marco refilado', () => {
        expect(PROMPT_BASE).toMatch(/NUNCA recuse, NUNCA diga "só tem 4, 6 ou 8" e NUNCA ofereça outro material/)
        expect(PROMPT_BASE).toMatch(/ACOPLE de marcos da MESMA linha, com o último marco refilado/)
        expect(PROMPT_BASE).toContain('5 folhas independentes = 5 trilhos, montagem por acople')
    })
})
