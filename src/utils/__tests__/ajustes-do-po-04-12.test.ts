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
    // 29/12/2026 (dono do produto): a nota de saída da demonstração deu lugar à tela de emissão real (`notas-de-saida.component.tsx`); a
    // decisão de 04/12/2026 continua: IBS e CBS são impostos diferentes, cada um na sua coluna, com o valor de cada um
    it('a tela de emissão da NF-e tem uma coluna para o IBS e outra para a CBS, com o valor de cada um', () => {
        const fonte = ler('src/page-parts/fiscal/notas-de-saida.component.tsx')
        // 29/12/2026 (a edição manual por tributo): uma coluna por tributo editável, e a do IBS lê o vIBS, a da CBS o vCBS
        expect(fonte).toContain("...TRIBUTOS_EDITAVEIS.map((t) => ({")
        expect(fonte).toContain("if (t === 'IBS') return i.ibscbs ? { base: i.ibscbs.vBC, p: i.ibscbs.pIBSUF, v: i.ibscbs.vIBS } : null")
        expect(fonte).toContain("return i.ibscbs ? { base: i.ibscbs.vBC, p: i.ibscbs.pCBS, v: i.ibscbs.vCBS } : null")
        expect(fonte).not.toContain('`${brl(i.ibscbs.vCBS)} · ${brl(i.ibscbs.vIBS)}`')
    })
})
