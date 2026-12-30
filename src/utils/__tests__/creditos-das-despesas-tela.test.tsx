/**
 * A SEÇÃO "CRÉDITOS" E A TELA "CRÉDITOS DE IMPOSTOS" NA TELA (dono do produto, 28/12/2026): sem documento, o aviso aparece e as linhas de crédito
 * ficam desabilitadas; com documento, a linha que a matriz veda (o Simples) fica desabilitada com o motivo, e o CBS/IBS mostram a fatia de cada
 * parcela e a marca do ano de teste; o aviso de duplicidade mostra "Possível duplicidade com …" e as três saídas; o quadro marca 2026 e, ao
 * clicar num valor, mostra a origem; a lista "sem documento" leva a "Vincular documento". Dados fictícios.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { FormularioDoDocumento, type MatrizPorDestinacao } from '@/components/creditos/secao-creditos.component'
import { AvisoDeDuplicidade, type EscolhaDaDuplicidade } from '@/components/creditos/aviso-de-duplicidade.component'
import { ListaSemDocumento, QuadroDosCreditos } from '@/page-parts/creditos/creditos-de-impostos.component'
import { AVISO_SEM_DOCUMENTO, matrizDaDespesa } from '@/utils/creditos/credito-da-despesa'
import { SEM_DOCUMENTO, documentoManualVazio, type DocumentoDaSecao } from '@/utils/creditos/documento-da-secao'
import { montarQuadro, type LinhaComOrigem } from '@/utils/creditos/quadro-de-creditos'
import type { PossivelDuplicidade } from '@/utils/creditos/duplicidade'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })
// a seção pede a lista das notas de material quando o modo é "nota já importada"; aqui ninguém escolhe esse modo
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
const campos = () => Array.from(document.querySelectorAll('input[aria-label^="Crédito de"]')) as HTMLInputElement[]
beforeEach(() => { document.body.innerHTML = '' })

const matriz = (regime: string): MatrizPorDestinacao => ({ regime, matriz: { USO_CONSUMO: matrizDaDespesa(regime, 'REVENDA', 'USO_CONSUMO') } })

describe('a seção "Créditos" da despesa', () => {
    it('SEM documento: o aviso aparece, as linhas digitáveis ficam desabilitadas e PIS e COFINS não têm campo (são calculados)', async () => {
        await montar(<FormularioDoDocumento valor={SEM_DOCUMENTO} onChange={() => undefined} parcelas={[150, 150]} matriz={matriz('LUCRO_REAL')} />)
        expect(textoDe(document.querySelector('[data-testid="aviso-sem-documento"]'))).toContain(AVISO_SEM_DOCUMENTO)
        expect(campos().map((c) => c.getAttribute('aria-label'))).toEqual(['Crédito de ICMS', 'Crédito de CBS', 'Crédito de IBS'])
        expect(campos().every((c) => c.disabled)).toBe(true)
        expect(textoDe(document.querySelector('[data-testid="credito-calculado-PIS"]'))).toBe('—')
    })

    it('>>> a conta de ENERGIA (NF3e) no Lucro Real: PIS e COFINS CALCULADOS sobre o total menos o ICMS destacado, nunca digitados <<<', async () => {
        const doc = { ...(documentoManualVazio('2026-12-05') as Extract<DocumentoDaSecao, { modo: 'MANUAL' }>), valorTotal: 530, icmsDestacado: 30 }
        await montar(<FormularioDoDocumento valor={doc} onChange={() => undefined} parcelas={[530]} matriz={{ ...matriz('LUCRO_REAL'), segmento: 'REVENDA' }} />)
        expect(textoDe(document.querySelector('[data-testid="credito-calculado-PIS"]'))).toBe('R$ 8,25')
        expect(textoDe(document.querySelector('[data-testid="credito-calculado-COFINS"]'))).toBe('R$ 38,00')
        expect(textoDe(document.querySelector('[data-testid="secao-creditos"]'))).toContain('Calculado: base R$ 500,00 (o total menos o ICMS destacado) × 1,65%.')
    })

    it('a conta de energia sem o ICMS destacado: a prévia diz o que falta, e não inventa base', async () => {
        const doc = { ...(documentoManualVazio('2026-12-05') as Extract<DocumentoDaSecao, { modo: 'MANUAL' }>), valorTotal: 530 }
        await montar(<FormularioDoDocumento valor={doc} onChange={() => undefined} parcelas={[530]} matriz={{ ...matriz('LUCRO_REAL'), segmento: 'REVENDA' }} />)
        expect(textoDe(document.querySelector('[data-testid="credito-calculado-PIS"]'))).toBe('—')
        expect(textoDe(document.querySelector('[data-testid="secao-creditos"]'))).toContain('Informe o ICMS destacado no documento (zero, se não houver)')
    })

    it('COM documento no Lucro Real: as linhas abrem; o CBS mostra a fatia de cada parcela e o ano de teste (emissão em 2026)', async () => {
        const doc = { ...(documentoManualVazio('2026-12-05') as Extract<DocumentoDaSecao, { modo: 'MANUAL' }>), creditos: { CBS: 10, IBS: 20.01 } }
        await montar(<FormularioDoDocumento valor={doc} onChange={() => undefined} parcelas={[150, 150]} matriz={matriz('LUCRO_REAL')} />)
        expect(document.querySelector('[data-testid="aviso-sem-documento"]')).toBeNull()
        expect(campos().every((c) => !c.disabled)).toBe(true)
        const secao = textoDe(document.querySelector('[data-testid="secao-creditos"]'))
        expect(secao).toContain('Por parcela: R$ 5,00 + R$ 5,00')
        expect(secao).toContain('Por parcela: R$ 10,01 + R$ 10,00')
        expect(secao).toContain('teste até 28/02/2027, sem efeito')
        expect(secao).toContain('O IS (Imposto Seletivo) não gera crédito')
    })

    it('COM documento no Simples: as linhas ficam desabilitadas, com o motivo da matriz', async () => {
        // emissão em 05/03/2027, depois do teste (até 30/12/2026 era 05/01/2027, fora do teste de então): a marca não aparece
        await montar(<FormularioDoDocumento valor={documentoManualVazio('2027-03-05')} onChange={() => undefined} parcelas={[100]} matriz={matriz('SIMPLES_NACIONAL')} />)
        expect(campos().every((c) => c.disabled)).toBe(true)
        expect(textoDe(document.querySelector('[data-testid="secao-creditos"]'))).toContain('No Simples Nacional e no MEI o imposto da compra não gera crédito')
        expect(textoDe(document.querySelector('[data-testid="secao-creditos"]'))).not.toContain('teste até')
    })

    it('a FATURA de consumo: número e CNPJ opcionais, a explicação do comprovante, e as linhas de crédito abertas', async () => {
        const doc = { ...(documentoManualVazio('2026-12-05') as Extract<DocumentoDaSecao, { modo: 'MANUAL' }>), tipo: 'FATURA' as const }
        await montar(<FormularioDoDocumento valor={doc} onChange={() => undefined} parcelas={[180]} matriz={matriz('LUCRO_REAL')} />)
        const placeholders = Array.from(document.querySelectorAll('input[placeholder]')).map((i) => i.getAttribute('placeholder'))
        expect(placeholders).toEqual(expect.arrayContaining(['Número (opcional)', 'CNPJ do emitente (opcional)']))
        expect(textoDe(document.querySelector('[data-testid="comprovante-sem-nota"]'))).toContain('Conta de consumo / fatura: não precisa ser nota fiscal')
        expect(textoDe(document.querySelector('[data-testid="secao-creditos"]'))).toContain('Conta de consumo / fatura')
        expect(campos().every((c) => !c.disabled)).toBe(true)
    })

    it('a NF3e: número e CNPJ sem "(opcional)" e sem a explicação do comprovante', async () => {
        await montar(<FormularioDoDocumento valor={documentoManualVazio('2026-12-05')} onChange={() => undefined} parcelas={[180]} matriz={matriz('LUCRO_REAL')} />)
        const placeholders = Array.from(document.querySelectorAll('input[placeholder]')).map((i) => i.getAttribute('placeholder'))
        expect(placeholders).toEqual(expect.arrayContaining(['Número', 'CNPJ do emitente']))
        expect(document.querySelector('[data-testid="comprovante-sem-nota"]')).toBeNull()
    })

    it('a conta com nota de compra antiga: a seção inteira dá o motivo e não mostra linha', async () => {
        await montar(<FormularioDoDocumento valor={SEM_DOCUMENTO} onChange={() => undefined} parcelas={[100]} matriz={matriz('LUCRO_REAL')} bloqueio="Os créditos desta despesa ficam na nota de compra do bloco fiscal acima." />)
        expect(campos()).toHaveLength(0)
        expect(textoDe(document.body)).toContain('ficam na nota de compra do bloco fiscal acima')
    })
})

describe('o aviso de duplicidade', () => {
    const p: PossivelDuplicidade = { id: 'c1', valor: 1240, vencimento: '2026-12-31', pagoEm: null, descricao: 'NF 123-1 · Dup 001 (1/3)', categoria: null, pontos: 14, parcela: 1,
        motivos: ['o mesmo CNPJ do emitente'], referencia: { tipo: 'NOTA_DE_MATERIAL', numero: '123', serie: '1', emitente: 'Perfis Ficticios Ltda', cnpj: '11111111000191' } }
    it('mostra "Possível duplicidade com …" e as três saídas; "Vincular a este" leva o id e diz que o lançamento já tem documento', async () => {
        const escolhas: EscolhaDaDuplicidade[] = []
        await montar(<AvisoDeDuplicidade possiveis={[p]} temDocumento onEscolher={(e) => escolhas.push(e)} />)
        expect(textoDe(document.querySelector('[data-testid="duplicidade"]'))).toBe('Possível duplicidade com "NF 123-1 · Dup 001 (1/3)" (parcela da NF 123 · Perfis Ficticios Ltda), R$ 1.240,00 em 31/12/2026 — o mesmo CNPJ do emitente.')
        const botoes = Array.from(document.querySelectorAll('.ant-modal-footer button')).map((b) => textoDe(b))
        expect(botoes).toEqual(['Cancelar', 'Lançar mesmo assim', 'Vincular a este'])
        await act(async () => { (Array.from(document.querySelectorAll('.ant-modal-footer button'))[2] as HTMLButtonElement).click() })
        expect(escolhas).toEqual([{ tipo: 'VINCULAR', id: 'c1', jaTemDocumento: true }])
        await act(async () => { (Array.from(document.querySelectorAll('.ant-modal-footer button'))[1] as HTMLButtonElement).click() })
        expect(escolhas[1]).toEqual({ tipo: 'LANCAR' })
    })
})

describe('a tela "Créditos de impostos"', () => {
    const L = (id: string, tributo: LinhaComOrigem['tributo'], valor: number, momento: LinhaComOrigem['momento'], status: LinhaComOrigem['status'], competencia: string | null, anoTeste = false): LinhaComOrigem =>
        ({ id, tributo, valor, momento, status, competencia, anoTeste, origem: {
            conta: { id: `c-${id}`, descricao: 'Energia — conta de dezembro', vencimento: '2027-01-10', valor: 150, pagoEm: '2027-01-09', parcela: 1, de: 2 },
            documento: { tipo: 'NF3E', numero: '778899', serie: '1', chave: null, emitenteCnpj: '44444444000191', emitenteNome: 'Energia Ficticia SA' }, notaAntiga: null } })
    const linhas = [L('icms', 'ICMS', 30, 'ENTRADA', 'APROPRIADO', '2026-12-06'), L('cbs', 'CBS', 5, 'LIQUIDACAO', 'APROPRIADO', '2026-12-20', true), L('ibs', 'IBS', 10, 'LIQUIDACAO', 'A_APROPRIAR', null, true)]

    it('marca 2026 como teste e, ao clicar no valor, mostra a conta, a parcela, o documento e o fornecedor', async () => {
        await montar(<QuadroDosCreditos quadro={montarQuadro(linhas, '2026-12-01', '2026-12-31')} linhas={linhas} titulo="Créditos de impostos · dez/2026" />)
        expect(textoDe(document.querySelector('[data-ano-de-teste]'))).toContain('O CBS e o IBS estão em teste até 28/02/2027')
        const botao = document.querySelector('[data-valor-do-quadro]') as HTMLButtonElement
        expect(textoDe(botao)).toBe('R$ 30,00')
        await act(async () => { botao.click() })
        const modal = textoDe(document.querySelector('.ant-modal-body'))
        expect(modal).toContain('Energia — conta de dezembro (parcela 1/2)')
        expect(modal).toContain('NF3e (energia) 778899-1 · Energia Ficticia SA')
        expect(document.querySelector('[data-nota-antiga]')).toBeNull()
        expect(document.querySelector('[data-aviso-nota-antiga]')).toBeNull()
        expect(Array.from(document.querySelectorAll('style')).some((s) => (s.textContent ?? '').includes('@page { size: A4 landscape'))).toBe(true)
    })

    it('cada tributo do livro diz o seu grupo: ICMS por dentro; CBS e IBS por fora (dono do produto, 28/12/2026)', async () => {
        await montar(<QuadroDosCreditos quadro={montarQuadro(linhas, '2026-12-01', '2026-12-31')} linhas={linhas} titulo="Créditos de impostos · dez/2026" />)
        expect(textoDe(document.querySelector('[data-grupo-do-credito="ICMS"]'))).toBe('Por dentro (operação interna)')
        expect(textoDe(document.querySelector('[data-grupo-do-credito="CBS"]'))).toBe('Por fora')
    })

    it('a linha de NOTA ANTIGA entra no quadro com o aviso e, ao clicar, aparece marcada "Nota antiga" com o número e o fornecedor da nota de compra', async () => {
        const antiga: LinhaComOrigem = { id: 'nota-antiga:a1:ICMS', tributo: 'ICMS', valor: 120, momento: 'ENTRADA', status: 'APROPRIADO', competencia: '2026-12-10', anoTeste: false,
            origem: { conta: { id: 'a1', descricao: 'Perfis — compra antiga', vencimento: '2026-12-10', valor: 1000, pagoEm: '2026-12-10', parcela: null, de: null }, documento: null,
                notaAntiga: { numero: '4512', fornecedor: 'Perfis Ficticios Ltda', cnpj: '11111111000191' } } }
        const todas = [antiga, ...linhas]
        await montar(<QuadroDosCreditos quadro={montarQuadro(todas, '2026-12-01', '2026-12-31')} linhas={todas} titulo="Créditos de impostos · dez/2026" />)
        expect(textoDe(document.querySelector('[data-aviso-nota-antiga]'))).toContain('Inclui os créditos das notas antigas (1 lançamento(s) de crédito')
        const botao = document.querySelector('[data-valor-do-quadro]') as HTMLButtonElement
        expect(textoDe(botao)).toBe('R$ 150,00')
        await act(async () => { botao.click() })
        const modal = textoDe(document.querySelector('.ant-modal-body'))
        expect(modal).toContain('Nota antiga nº 4512 · Perfis Ficticios Ltda')
        expect(document.querySelectorAll('.ant-modal-body [data-nota-antiga]')).toHaveLength(1)
    })

    it('a lista "sem documento" mostra a despesa e "Vincular documento" a entrega', async () => {
        const vinculadas: string[] = []
        await montar(<ListaSemDocumento despesas={[{ id: 'd1', descricao: 'Marketing — anúncio', valor: 99.9, vencimento: '2026-12-15', pagoEm: '2026-12-15', categoria: 'Marketing', parcela: null, de: null }]}
            podeEditar onVincular={(d) => vinculadas.push(d.id)} />)
        expect(textoDe(document.body)).toContain('Marketing — anúncio')
        expect(textoDe(document.body)).toContain(AVISO_SEM_DOCUMENTO)
        const b = Array.from(document.querySelectorAll('button')).find((x) => textoDe(x) === 'Vincular documento') as HTMLButtonElement
        await act(async () => { b.click() })
        expect(vinculadas).toEqual(['d1'])
    })
})
