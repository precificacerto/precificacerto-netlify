/**
 * Ajustes do dono do produto em 04/12/2026: abas do Controle Financeiro, menu, Compras, Componentes, IBS/CBS e levantamento manual.
 */
import { readFileSync } from 'fs'
import { join } from 'path'

import { ABAS_DO_CONTROLE_FINANCEIRO } from '@/constants/abas-do-controle-financeiro'

const ler = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('Controle Financeiro: só Extrato, Despesas Recorrentes e Hub', () => {
    const pagina = ler('src/pages/controle-financeiro/index.tsx')
    it('as abas visíveis são exatamente essas três, nessa ordem', () => {
        expect(ABAS_DO_CONTROLE_FINANCEIRO).toEqual(['extrato', 'recorrentes', 'hub'])
    })
    it('a página filtra as abas pela lista; as ocultas continuam declaradas (não foram apagadas)', () => {
        expect(pagina).toMatch(/\]\.filter\(\(aba\) => ABAS_DO_CONTROLE_FINANCEIRO\.includes\(aba\.key\)\)\}/)
        for (const k of ['extrato', 'recorrentes', 'hub', 'graficos', 'salarios', 'antecipacao']) expect(pagina).toContain(`key: '${k}',`)
    })
})

describe('IBS e CBS cada um na sua linha', () => {
    it('a nota de saída da demonstração fiscal tem uma coluna para a CBS e outra para o IBS, com o valor de cada um', () => {
        const fonte = ler('src/page-parts/fiscal/demonstracao-fiscal.component.tsx')
        expect(fonte).toContain("{ title: 'CBS', width: 90, align: 'right', render: (_, i) => (n.simples || !i.regra ? '—' : brl(i.impostos.vCBS)) }")
        expect(fonte).toContain("{ title: 'IBS', width: 90, align: 'right', render: (_, i) => (n.simples || !i.regra ? '—' : brl(i.impostos.vIBSUF)) }")
        expect(fonte).not.toContain('`${brl(i.impostos.vCBS)} · ${brl(i.impostos.vIBSUF)}`')
    })
})
