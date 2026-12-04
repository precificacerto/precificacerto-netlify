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
