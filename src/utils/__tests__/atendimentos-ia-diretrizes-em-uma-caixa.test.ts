import { montarCaixaUnica, separarCaixaUnica } from '@/utils/atendimentos-ia-diretrizes-em-uma-caixa'
import type { SecaoDoAgente } from '@/utils/atendimentos-ia-agentes'

const s = (id: string, ordem: number, titulo: string, texto: string): SecaoDoAgente => ({
    id, agente: 'BASE', slot: 'UNICO', ordem, tipo: 'REGRAS', titulo, emBrancoAntes: true, texto, versao: 1, atualizadoEm: '2026-12-06T00:00:00Z',
})
const secoes = [s('a', 2, 'Passo 2', 'texto dois\nlinha b'), s('b', 1, 'Papel', 'texto um'), s('c', 3, 'Passo 3', 'texto três')]

describe('diretrizes em uma caixa', () => {
    it('monta uma marca por etapa, na ordem do catálogo', () => {
        expect(montarCaixaUnica(secoes)).toBe('=== Etapa 1 · Papel ===\ntexto um\n\n=== Etapa 2 · Passo 2 ===\ntexto dois\nlinha b\n\n=== Etapa 3 · Passo 3 ===\ntexto três')
    })
    it('sem edição, nada muda', () => {
        expect(separarCaixaUnica(montarCaixaUnica(secoes), secoes)).toEqual({ ok: true, mudadas: [] })
    })
    it('devolve só a seção editada', () => {
        const caixa = montarCaixaUnica(secoes).replace('texto três', 'texto três novo')
        expect(separarCaixaUnica(caixa, secoes)).toEqual({ ok: true, mudadas: [{ id: 'c', texto: 'texto três novo' }] })
    })
    it('recusa marca apagada, duplicada, etapa vazia e texto solto', () => {
        const caixa = montarCaixaUnica(secoes)
        expect(separarCaixaUnica(caixa.replace('=== Etapa 2 · Passo 2 ===\n', ''), secoes)).toMatchObject({ ok: false, recusa: expect.stringContaining('Falta a marca da etapa 2') })
        expect(separarCaixaUnica(caixa + '\n=== Etapa 3 · Passo 3 ===\nx', secoes)).toMatchObject({ ok: false, recusa: expect.stringContaining('duas vezes') })
        expect(separarCaixaUnica(caixa.replace('texto um', ''), secoes)).toMatchObject({ ok: false, recusa: expect.stringContaining('etapa 1 ficou sem texto') })
        expect(separarCaixaUnica('solto\n' + caixa, secoes)).toMatchObject({ ok: false, recusa: expect.stringContaining('antes da marca') })
    })
})
