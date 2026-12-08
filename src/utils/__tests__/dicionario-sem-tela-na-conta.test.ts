import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

/**
 * O Dicionário deixou de existir para o agente (dono do produto, 07/12/2026): sem tela (Configurações, Conectividade I.A., Super Admin), sem rota
 * e sem o componente. A tabela `orcamentista_dicionario` fica até a etapa 2 (migração com `-- AUTORIZADO-PO`).
 */
const caminho = (arquivo: string) => join(process.cwd(), arquivo)
const ler = (arquivo: string) => readFileSync(caminho(arquivo), 'utf8')

describe('o Dicionário não tem tela, rota nem componente', () => {
    it.each(['src/pages/configuracoes/index.tsx', 'src/pages/conectividade-ia.tsx', 'src/pages/super-admin/atendimentos-ia/catalogo/[nichoId].tsx'])('%s não tem aba nem componente do Dicionário', (arquivo) => {
        const t = ler(arquivo)
        expect(t).not.toContain('DicionarioDoAgente')
        expect(t).not.toMatch(/key:\s*'dicionario'/)
    })
    it.each([
        'src/page-parts/atendimentos-ia/dicionario.component.tsx',
        'src/pages/api/atendimentos-ia/dicionario/index.ts',
        'src/pages/api/super-admin/atendimentos-ia/dicionario/index.ts',
    ])('%s não existe mais', (arquivo) => {
        expect(existsSync(caminho(arquivo))).toBe(false)
    })
})
