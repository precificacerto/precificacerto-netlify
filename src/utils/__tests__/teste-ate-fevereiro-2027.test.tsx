/**
 * O CBS E O IBS EM TESTE ATÉ 28/02/2027 (dono do produto, 30/12/2026: "Janeiro e fevereiro de 2027 permanecem em teste, assim como está sendo
 * 2026"; Nota Conjunta RFB/CGIBS de 23/12/2026, item 3.2: "O destaque da CBS e do IBS [...] continuará como teste até 28/02/2027").
 *
 * Até esta rodada o teste era "o ano de 2026": uma nota de 15/01/2027 tinha o CBS apropriado como crédito real. Aqui:
 *  - a regra do TS (`ehAnoDeTeste`, a seção Créditos, e as notas antigas) nas quatro datas da fronteira: 31/12/2026, 15/01/2027, 28/02/2027
 *    (teste) e 01/03/2027 (crédito real);
 *  - os textos da tela ("teste até 28/02/2027");
 *  - o TS e o SQL concordam: o arquivo da migração 20261231000600 traz as mesmas duas datas da constante, nas duas funções, e não traz mais a
 *    regra do ano (o harness `scripts/harness/teste-ate-fevereiro-2027/` roda as mesmas datas no banco).
 * Dados fictícios.
 */
import fs from 'fs'
import path from 'path'
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { FormularioDoDocumento, type MatrizPorDestinacao } from '@/components/creditos/secao-creditos.component'
import { QuadroDoResumo } from '@/components/cashflow/campo-da-multa.component'
import { QuadroDosCreditos } from '@/page-parts/creditos/creditos-de-impostos.component'
import { ROTULO_ANO_DE_TESTE, ehAnoDeTeste, matrizDaDespesa } from '@/utils/creditos/credito-da-despesa'
import { linhasDasNotasAntigas, type ContaDaNotaAntiga } from '@/utils/creditos/creditos-das-notas-antigas'
import { documentoManualVazio, type DocumentoDaSecao } from '@/utils/creditos/documento-da-secao'
import { montarQuadro, type LinhaComOrigem } from '@/utils/creditos/quadro-de-creditos'
import { FIM_DO_TESTE_DA_REFORMA, INICIO_DO_TESTE_DA_REFORMA, dentroDoTesteDaReforma } from '@/utils/creditos/teste-da-reforma'
import { AVISO_IBS_CBS } from '@/utils/estoque/previa-da-nota'
import { INICIO_DA_COBRANCA_DA_REFORMA } from '@/utils/matriz-fiscal'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })
;(globalThis as { fetch?: unknown }).fetch = jest.fn(async () => ({ ok: true, json: async (): Promise<{ notas: unknown[] }> => ({ notas: [] }) }))

async function montar(el: React.ReactElement) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(el) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return root
}
const textoDe = (el: Element | null) => (el?.textContent ?? '').replace(/\u00a0/g, ' ')
beforeEach(() => { document.body.innerHTML = '' })

describe('a fronteira do teste: 31/12/2026, 15/01/2027 e 28/02/2027 em teste; 01/03/2027 crédito real', () => {
    it('o fim do teste é a véspera do início da cobrança', () => {
        expect(INICIO_DA_COBRANCA_DA_REFORMA).toBe('2027-03-01')
        expect(FIM_DO_TESTE_DA_REFORMA).toBe('2027-02-28')
        expect(INICIO_DO_TESTE_DA_REFORMA).toBe('2026-01-01')
    })

    it.each([
        ['2025-12-31', false], ['2026-01-01', true], ['2026-12-31', true], ['2027-01-15', true], ['2027-02-28', true], ['2027-03-01', false], ['2028-01-10', false],
    ])('a emissão em %s: CBS e IBS em teste = %s; ICMS nunca', (data, teste) => {
        expect(ehAnoDeTeste('CBS', data)).toBe(teste)
        expect(ehAnoDeTeste('IBS', data)).toBe(teste)
        expect(ehAnoDeTeste('ICMS', data)).toBe(false)
        expect(dentroDoTesteDaReforma(data)).toBe(teste)
    })

    it('sem data, ou fora do formato, não é teste (como antes)', () => {
        expect(ehAnoDeTeste('CBS', null)).toBe(false)
        expect(dentroDoTesteDaReforma('')).toBe(false)
        expect(dentroDoTesteDaReforma('15/01/2027')).toBe(false)
        expect(dentroDoTesteDaReforma('2026-1-5')).toBe(false)
        expect(dentroDoTesteDaReforma('2027-02-28T23:00:00Z')).toBe(true)
    })

    it('as notas antigas: o CBS e o IBS de vencimento em jan e fev/2027 ficam no teste; em 01/03/2027, não', () => {
        const conta = (id: string, vencimento: string): ContaDaNotaAntiga => ({
            id, descricao: `Nota antiga ${id}`, valor: 1000, vencimento, pagoEm: vencimento, parcela: 1, de: 1, ativa: true, grupo: 'CUSTO_PRODUTOS',
            tributos: { icms: 120, pis: 0, cofins: 0, ipi: 0, cbs: 9, ibs: 1 }, nota: null,
        })
        const linhas = linhasDasNotasAntigas([conta('a', '2026-12-31'), conta('b', '2027-01-15'), conta('c', '2027-02-28'), conta('d', '2027-03-01')], 'LUCRO_REAL')
        const marca = (id: string, tributo: string) => linhas.find((l) => l.id === `nota-antiga:${id}:${tributo}`)?.anoTeste
        expect(['a', 'b', 'c', 'd'].map((id) => `${id}:${marca(id, 'CBS')}:${marca(id, 'IBS')}:${marca(id, 'ICMS')}`))
            .toEqual(['a:true:true:false', 'b:true:true:false', 'c:true:true:false', 'd:false:false:false'])
    })
})

describe('os textos da tela: "teste até 28/02/2027"', () => {
    const matriz: MatrizPorDestinacao = { regime: 'LUCRO_REAL', matriz: { USO_CONSUMO: matrizDaDespesa('LUCRO_REAL', 'REVENDA', 'USO_CONSUMO') } }
    const doc = (emissao: string) => ({ ...(documentoManualVazio(emissao) as Extract<DocumentoDaSecao, { modo: 'MANUAL' }>), creditos: { CBS: 10, IBS: 20.01 } })

    it('o rótulo e o aviso da nota dizem o fim do teste, e não "2026"', () => {
        expect(ROTULO_ANO_DE_TESTE).toBe('teste até 28/02/2027, sem efeito')
        expect(AVISO_IBS_CBS).toContain('até 28/02/2027, em teste, sem efeito')
        expect(AVISO_IBS_CBS).not.toContain('em 2026')
    })

    it('a seção Créditos com emissão em 15/01/2027 marca o CBS e o IBS como teste; em 01/03/2027, não', async () => {
        await montar(<FormularioDoDocumento valor={doc('2027-01-15')} onChange={() => undefined} parcelas={[150, 150]} matriz={matriz} />)
        const secao = textoDe(document.querySelector('[data-testid="secao-creditos"]'))
        expect(secao).toContain('teste até 28/02/2027, sem efeito')
        expect(secao).not.toContain('2026:')
        document.body.innerHTML = ''
        await montar(<FormularioDoDocumento valor={doc('2027-03-01')} onChange={() => undefined} parcelas={[150, 150]} matriz={matriz} />)
        expect(textoDe(document.querySelector('[data-testid="secao-creditos"]'))).not.toContain('teste até')
    })

    it('o quadro de janeiro/2027 traz o aviso do teste mesmo sem crédito marcado; o de março/2027, não', async () => {
        const icms: LinhaComOrigem = { id: 'i', tributo: 'ICMS', valor: 30, momento: 'ENTRADA', status: 'APROPRIADO', competencia: '2027-01-06', anoTeste: false, origem: {
            conta: { id: 'c-i', descricao: 'Energia — conta de janeiro', vencimento: '2027-01-10', valor: 150, pagoEm: '2027-01-09', parcela: 1, de: 1 },
            documento: { tipo: 'NF3E', numero: '1', serie: '1', chave: null, emitenteCnpj: '44444444000191', emitenteNome: 'Energia Ficticia SA' }, notaAntiga: null } }
        await montar(<QuadroDosCreditos quadro={montarQuadro([icms], '2027-01-01', '2027-01-31')} linhas={[icms]} titulo="jan/2027" />)
        const aviso = textoDe(document.querySelector('[data-ano-de-teste]'))
        expect(aviso).toContain('O CBS e o IBS estão em teste até 28/02/2027')
        expect(aviso).toContain('Nota Conjunta RFB/CGIBS de 23/12/2026')
        document.body.innerHTML = ''
        const marco = { ...icms, competencia: '2027-03-06' }
        await montar(<QuadroDosCreditos quadro={montarQuadro([marco], '2027-03-01', '2027-03-31')} linhas={[marco]} titulo="mar/2027" />)
        expect(document.querySelector('[data-ano-de-teste]')).toBeNull()
    })

    it('o resumo da parcela diz "em teste até 28/02/2027", e não "de 2026"', async () => {
        await montar(<QuadroDoResumo resumo={{ linhas: [], semDocumento: false, anoDeTeste: 5 }} />)
        const resumo = textoDe(document.querySelector('[data-testid="resumo-da-parcela"]'))
        expect(resumo).toContain('CBS/IBS em teste desta parcela: R$ 5,00 (teste até 28/02/2027, sem efeito no custo).')
        expect(resumo).not.toContain('2026')
    })
})

describe('o TS e o SQL concordam (a migração 20261231000600)', () => {
    const sql = fs.readFileSync(path.join(__dirname, '../../../supabase/migrations/20261231000600_teste_ate_fevereiro_2027.sql'), 'utf8')
    const corpos = sql.split(/^CREATE OR REPLACE FUNCTION /m).slice(1).map((c) => c.slice(0, c.indexOf('\n$fn$;')))

    it('as duas funções do livro, e só elas, são redefinidas', () => {
        expect(corpos.map((c) => c.slice(0, c.indexOf('(')))).toEqual(['public.estoque_registrar_nota_com_financeiro', 'public.credito_registrar_documento'])
    })

    it('cada v_teste é o intervalo [início do teste, início da cobrança), com as datas da constante; a regra do ano saiu', () => {
        const testes = corpos.flatMap((c) => c.split('\n').filter((l) => /v_teste/.test(l) && /date '/.test(l)))
        expect(testes).toHaveLength(3)
        for (const l of testes) {
            expect(Array.from(l.matchAll(/date '(\d{4}-\d{2}-\d{2})'/g), (m) => m[1]).sort()).toEqual([INICIO_DO_TESTE_DA_REFORMA, INICIO_DA_COBRANCA_DA_REFORMA].sort())
            expect(l).toMatch(/>= date '2026-01-01' AND .* < date '2027-03-01'/)
        }
        for (const c of corpos) expect(c).not.toMatch(/extract\s*\(\s*year/i)
    })
})
