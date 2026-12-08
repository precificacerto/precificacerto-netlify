/**
 * Estoque › Componentes (dono do produto, 04/12/2026): a família vem ACIMA das categorias, na ordem do catálogo; o crédito e o custo líquido
 * aparecem também quando a tabela só trouxe os percentuais (calculados pela mesma cascata do orçamento, marcados "calc."); o peso é o da BARRA;
 * IBS e CBS em linhas separadas.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

import { familiasDosComponentes, MateriaisDaContaTab } from '@/page-parts/estoque/catalogo-da-conta.component'
import { creditoDoComponente, pesoDaBarra } from '@/utils/credito-do-componente'
import type { MaterialDaConta, MateriaisDaConta } from '@/lib/atendimentos-ia/estoque-da-conta'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})
;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }

const CATALOGO = [{ chave: 'PVC', rotulo: 'PVC Wolf' }, { chave: 'ALUMINIO', rotulo: 'Alumínio VEZA' }, { chave: 'PORTA_INTERNA_MJ', rotulo: 'Porta MJ' }]
const base = (p: Partial<MaterialDaConta>): MaterialDaConta => ({
    id: 'x', referencia: 'R', codigoFornecedor: 'C', descricao: 'D', cor: 'BRANCO', fornecedorId: 'f', fornecedor: 'F', categoria: 'PERFIL',
    categoriaRotulo: 'Perfil', familia: 'PVC', tabelaId: 't', tabelaArquivo: 'a.xlsx', unidade: null, vendidoPor: 'barra', medidaBarraM: 6, pesoKgM: 1.2,
    custoBruto: 100, valorBarra: null, valorMetro: null, credIcmsPct: 12, credPisCofinsPct: 9.25, credIpiPct: 6.5, credIbsPct: null, credCbsPct: null,
    ncIpiPct: null, ncIcmsStPct: null, ncDifalPct: null, creditoPct: null, creditoValor: null, custoLiquido: null, ncm: null, ...p,
})

describe('a família acima das categorias', () => {
    it('as famílias com item, na ordem do catálogo; a sem item não vira aba; o item sem família não cria aba', () => {
        const r = familiasDosComponentes([{ familia: 'ALUMINIO' }, { familia: 'PVC' }, { familia: null }], CATALOGO)
        expect(r).toEqual([{ chave: 'PVC', rotulo: 'PVC Wolf' }, { chave: 'ALUMINIO', rotulo: 'Alumínio VEZA' }])
        expect(familiasDosComponentes([{ familia: null }], CATALOGO)).toBeNull()
    })

    it('na tela, as abas de família vêm ANTES das categorias, e as categorias contam só a família escolhida', async () => {
        const dados: MateriaisDaConta = {
            materiais: [
                base({ id: 'p1' }), base({ id: 'p2', categoria: 'VIDRO', categoriaRotulo: 'Vidro' }),
                base({ id: 'a1', familia: 'ALUMINIO' }), base({ id: 'q1', familia: null, categoria: 'FERRAGENS', categoriaRotulo: 'Ferragens' }),
            ],
            fornecedores: [], familias: CATALOGO, tabelasForaDeUso: 0,
            categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', itens: 0 }, { chave: 'VIDRO', rotulo: 'Vidro', itens: 0 }, { chave: 'FERRAGENS', rotulo: 'Ferragens', itens: 0 }],
        } as MateriaisDaConta
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
        await act(async () => { root.render(<MateriaisDaContaTab dados={dados} carregando={false} erro={null} />) })
        const abas = host.querySelector('[data-familias-dos-componentes]') as Element
        const radio = host.querySelector('.ant-radio-group') as Element
        expect(Array.from(abas.querySelectorAll('.ant-tabs-tab')).map((t) => t.textContent)).toEqual(['PVC Wolf (3)', 'Alumínio VEZA (2)'])
        expect(abas.compareDocumentPosition(radio) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        const rotulos = () => Array.from(host.querySelectorAll('.ant-radio-button-wrapper')).map((r) => r.textContent)
        expect(rotulos()).toEqual(['Perfil (1)', 'Vidro (1)', 'Ferragens (1)'])
        await act(async () => { (abas.querySelectorAll('.ant-tabs-tab')[1] as HTMLElement).click() })
        expect(rotulos()).toEqual(['Perfil (1)', 'Vidro (0)', 'Ferragens (1)'])
        act(() => { root.unmount() })
        host.remove()
    })
})

describe('o crédito e o custo líquido do componente', () => {
    it('a tabela só com os percentuais: a cascata do orçamento (ICMS 12 no bruto, PIS/COFINS 9,25 no saldo, IPI creditável 6,5 no bruto)', () => {
        const c = creditoDoComponente(base({}))
        // 100 − 12 − (88 × 9,25%) − 6,5 = 73,36
        expect(c).toEqual({ fonte: 'calculado', creditoPct: expect.closeTo(26.64, 6), custoLiquido: expect.closeTo(73.36, 6), naoApurado: null })
    })
    it('o que o arquivo trouxe vale como veio', () => {
        expect(creditoDoComponente(base({ custoLiquido: 79.86, creditoPct: 20.14 }))).toEqual({ fonte: 'arquivo', creditoPct: 20.14, custoLiquido: 79.86 })
    })
    it('sem ICMS ou sem bruto: sem valor, nunca o bruto como se fosse líquido', () => {
        expect(creditoDoComponente(base({ credIcmsPct: null })).fonte).toBe('sem_dado')
        expect(creditoDoComponente(base({ custoBruto: null })).fonte).toBe('sem_dado')
    })
    it('o IPI sem crédito compõe o custo e não conta como crédito', () => {
        const c = creditoDoComponente(base({ credIpiPct: null, ncIpiPct: 6.5 }))
        // 100 − 12 − 8,14 + 6,5 = 86,36; crédito 20,14
        expect(c).toEqual({ fonte: 'calculado', creditoPct: expect.closeTo(20.14, 6), custoLiquido: expect.closeTo(86.36, 6), naoApurado: null })
    })
})

it('o peso da barra é o kg/m × a medida da barra; falta um dos dois, nulo', () => {
    expect(pesoDaBarra(1.2, 6)).toBeCloseTo(7.2, 6)
    expect(pesoDaBarra(null, 6)).toBeNull()
    expect(pesoDaBarra(1.2, null)).toBeNull()
})

it('a ficha do componente: o peso da barra, o líquido calculado marcado, e IBS e CBS cada um na sua linha', async () => {
    const dados = { materiais: [base({ id: 'p1' })], fornecedores: [], familias: CATALOGO, tabelasForaDeUso: 0, categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', itens: 0 }] } as unknown as MateriaisDaConta
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot do React
    await act(async () => { root.render(<MateriaisDaContaTab dados={dados} carregando={false} erro={null} />) })
    expect(host.querySelector('tbody [data-calculado]')).not.toBeNull()
    await act(async () => { (host.querySelector('button[aria-label="Abrir o componente"]') as HTMLButtonElement).click() })
    const rotulos = Array.from(document.querySelectorAll('.ant-drawer .ant-descriptions-item-label')).map((l) => l.textContent)
    const valor = (r: string) => document.querySelectorAll('.ant-drawer .ant-descriptions-item-content')[rotulos.indexOf(r)]?.textContent
    expect(rotulos).toContain('Peso da barra (kg)')
    expect(rotulos).not.toContain('Peso (kg/m)')
    expect(valor('Peso da barra (kg)')).toBe('7,2')
    expect(rotulos).toEqual(expect.arrayContaining(['Crédito de IBS', 'Crédito de CBS']))
    expect(rotulos.some((r) => r?.includes('IBS / CBS'))).toBe(false)
    expect(valor('Custo líquido')).toContain('73,36')
    act(() => { root.unmount() })
    host.remove()
})
