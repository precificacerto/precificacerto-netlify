/**
 * PORTÃO — O CNPJ DA EMPRESA E O CNPJ DA FAMÍLIA (dono do produto, 06/12/2026; migrações 20261206000300 e 20261206000400):
 *   (1) o corpo do PUT /cnpj-da-empresa: CNPJ com 14 dígitos (a máscara sai), regime LUCRO_REAL ou SIMPLES_NACIONAL, DAS em % (aceita vírgula),
 *       vazio = não informado (nulo, nunca zero), zero/100/texto recusados, DAS só no Simples, `por` e campo desconhecido recusados;
 *   (2) o corpo do PUT /cnpj-da-materia-prima: uuid e `cnpj_id` uuid ou null (desvincula); ausente é recusa;
 *   (3) a tela: escolher o regime seleciona o CNPJ sozinho quando só há um daquele regime; com mais de um, pede a escolha; sem nenhum, avisa;
 *       o DAS não informado é dito; travado com pendência.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { lerCorpoDoCnpjDaEmpresa, lerCorpoDoCnpjDaMateriaPrima } from '@/lib/atendimentos-ia/base-de-conhecimento'
import {
    CnpjDaFamilia, FRASE_DO_CNPJ_COM_MAIS_DE_UM, FRASE_DO_DAS_NAO_INFORMADO, FRASE_SEM_CNPJ_NO_REGIME, cnpjAutomatico, mascaraDoCnpj,
} from '@/page-parts/atendimentos-ia/base-de-conhecimento/cnpjs-da-empresa.component'
import type { CnpjDaEmpresa } from '@/page-parts/atendimentos-ia/base-de-conhecimento/arvore'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({
        matches: false, media: q, onchange: null as ((e: unknown) => void) | null,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

const MP = '79d764fe-4acd-43e2-bed9-38e20667ca3d'
const REAL: CnpjDaEmpresa = { id: 'c-real', cnpj: '94328960000129', nome: 'Esquadrias', regime_tributario: 'LUCRO_REAL', das_aliquota_pct: null }
const SIMPLES: CnpjDaEmpresa = { id: 'c-simples', cnpj: '53854800000136', nome: 'Comércio', regime_tributario: 'SIMPLES_NACIONAL', das_aliquota_pct: null }
const OUTRO_SIMPLES: CnpjDaEmpresa = { id: 'c-simples-2', cnpj: '11222333000181', nome: null, regime_tributario: 'SIMPLES_NACIONAL', das_aliquota_pct: 6.5 }

describe('(1) o corpo do CNPJ da empresa', () => {
    it('a máscara sai, o DAS aceita vírgula e o regime é normalizado', () => {
        const r = lerCorpoDoCnpjDaEmpresa({ cnpj: '53.854.800/0001-36', nome: ' Comércio ', regime: 'simples_nacional', das: '6,5' })
        expect(r).toEqual({ cnpj: '53854800000136', nome: 'Comércio', regime: 'SIMPLES_NACIONAL', das: 6.5, erros: [] })
    })
    it('DAS vazio, nulo ou ausente é NÃO INFORMADO (nulo), nunca zero', () => {
        for (const das of ['', '  ', null, undefined]) expect(lerCorpoDoCnpjDaEmpresa({ cnpj: '53854800000136', regime: 'SIMPLES_NACIONAL', das })).toMatchObject({ das: null, erros: [] })
    })
    it('zero, 100, negativo, texto e NaN são recusa nomeada', () => {
        for (const das of [0, '0', 100, '100', -1, 'abc', NaN, '5%']) {
            expect(lerCorpoDoCnpjDaEmpresa({ cnpj: '53854800000136', regime: 'SIMPLES_NACIONAL', das }).erros.map((e) => e.campo)).toEqual(['das'])
        }
    })
    it('DAS no Lucro Real é recusa (a alíquota é só do Simples)', () => {
        expect(lerCorpoDoCnpjDaEmpresa({ cnpj: '94328960000129', regime: 'LUCRO_REAL', das: 6 }).erros).toEqual([expect.objectContaining({ campo: 'das' })])
    })
    it('CNPJ curto, regime inválido, `por` e campo desconhecido são recusados', () => {
        const campos = lerCorpoDoCnpjDaEmpresa({ cnpj: '123', regime: 'PRESUMIDO', por: 'x', foo: 1 }).erros.map((e) => e.campo).sort()
        expect(campos).toEqual(['cnpj', 'foo', 'por', 'regime'])
        expect(lerCorpoDoCnpjDaEmpresa(null).erros).toHaveLength(1)
    })
    it('nome com mais de 120 caracteres é recusado', () => {
        expect(lerCorpoDoCnpjDaEmpresa({ cnpj: '53854800000136', regime: 'LUCRO_REAL', nome: 'x'.repeat(121) }).erros.map((e) => e.campo)).toEqual(['nome'])
    })
})

describe('(2) o corpo do CNPJ da família', () => {
    it('uuid e uuid; null desvincula', () => {
        expect(lerCorpoDoCnpjDaMateriaPrima({ materia_prima: MP, cnpj_id: MP })).toEqual({ materia_prima: MP, cnpj_id: MP, erros: [] })
        expect(lerCorpoDoCnpjDaMateriaPrima({ materia_prima: MP, cnpj_id: null })).toEqual({ materia_prima: MP, cnpj_id: null, erros: [] })
    })
    it('cnpj_id ausente, texto que não é uuid, `por` e campo desconhecido são recusados', () => {
        expect(lerCorpoDoCnpjDaMateriaPrima({ materia_prima: MP }).erros.map((e) => e.campo)).toEqual(['cnpj_id'])
        expect(lerCorpoDoCnpjDaMateriaPrima({ materia_prima: MP, cnpj_id: 'abc' }).erros.map((e) => e.campo)).toEqual(['cnpj_id'])
        expect(lerCorpoDoCnpjDaMateriaPrima({ materia_prima: 'x', cnpj_id: null, por: 'y', z: 1 }).erros.map((e) => e.campo).sort()).toEqual(['materia_prima', 'por', 'z'])
    })
})

describe('(3) a tela da família', () => {
    it('o único CNPJ do regime é selecionado sozinho; com dois, não', () => {
        expect(cnpjAutomatico([REAL, SIMPLES], 'SIMPLES_NACIONAL')).toBe(SIMPLES)
        expect(cnpjAutomatico([REAL, SIMPLES, OUTRO_SIMPLES], 'SIMPLES_NACIONAL')).toBeNull()
        expect(cnpjAutomatico([REAL], 'SIMPLES_NACIONAL')).toBeNull()
        expect(mascaraDoCnpj('53854800000136')).toBe('53.854.800/0001-36')
    })

    async function montar(props: Partial<React.ComponentProps<typeof CnpjDaFamilia>>) {
        const aoVincular = jest.fn(async (_id: string | null): Promise<void> => undefined)
        const el = document.createElement('div'); document.body.appendChild(el)
        const raiz = createRoot(el)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
        await act(async () => { raiz.render(<CnpjDaFamilia cnpjs={[REAL, SIMPLES]} cnpjId={null} travado={false} aoVincular={aoVincular} {...props} />) })
        return { el, aoVincular, fim: () => act(async () => raiz.unmount()) }
    }
    const clicar = async (el: HTMLElement, rotulo: string) => {
        const alvo = [...el.querySelectorAll('label')].find((l) => l.textContent === rotulo) as HTMLElement
        // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
        await act(async () => { alvo.querySelector('input')?.click() })
    }

    it('escolher Simples Nacional com um só CNPJ vincula o CNPJ do Simples, sem perguntar', async () => {
        const { el, aoVincular, fim } = await montar({})
        await clicar(el, 'Simples Nacional')
        expect(aoVincular).toHaveBeenCalledWith('c-simples')
        await fim()
    })
    it('com dois CNPJs no regime pede a escolha e não vincula sozinho', async () => {
        const { el, aoVincular, fim } = await montar({ cnpjs: [REAL, SIMPLES, OUTRO_SIMPLES] })
        await clicar(el, 'Simples Nacional')
        expect(aoVincular).not.toHaveBeenCalled()
        expect(el.textContent).toContain(FRASE_DO_CNPJ_COM_MAIS_DE_UM)
        await fim()
    })
    it('regime sem CNPJ cadastrado: avisa e não vincula', async () => {
        const { el, aoVincular, fim } = await montar({ cnpjs: [REAL] })
        await clicar(el, 'Simples Nacional')
        expect(aoVincular).not.toHaveBeenCalled()
        expect(el.textContent).toContain(FRASE_SEM_CNPJ_NO_REGIME)
        await fim()
    })
    it('família no Simples com DAS não informado: a frase é dita; com DAS, não', async () => {
        const a = await montar({ cnpjId: 'c-simples' })
        expect(a.el.textContent).toContain(FRASE_DO_DAS_NAO_INFORMADO)
        await a.fim()
        const b = await montar({ cnpjs: [REAL, { ...SIMPLES, das_aliquota_pct: '6.5' }], cnpjId: 'c-simples' })
        expect(b.el.textContent).not.toContain(FRASE_DO_DAS_NAO_INFORMADO)
        await b.fim()
    })
    it('travado com alteração pendente: o regime não troca', async () => {
        const { el, aoVincular, fim } = await montar({ travado: true })
        await clicar(el, 'Simples Nacional')
        expect(aoVincular).not.toHaveBeenCalled()
        await fim()
    })
})
