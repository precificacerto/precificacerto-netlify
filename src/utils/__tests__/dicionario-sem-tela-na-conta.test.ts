import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * O Dicionário não tem tela na conta da empresa (dono do produto, 07/12/2026): nem em Configurações, nem na Conectividade I.A. O agente
 * continua lendo o dicionário (`lerDicionarioDaConta`); o geral segue sendo cuidado no Super Admin › Catálogo.
 */
const ler = (arquivo: string) => readFileSync(join(process.cwd(), arquivo), 'utf8')

describe('o Dicionário não tem tela na conta da empresa', () => {
    it.each(['src/pages/configuracoes/index.tsx', 'src/pages/conectividade-ia.tsx'])('%s não tem aba nem componente do Dicionário', (arquivo) => {
        const t = ler(arquivo)
        expect(t).not.toContain('DicionarioDoAgente')
        expect(t).not.toMatch(/key:\s*'dicionario'/)
    })
    it('o Super Admin continua com o Dicionário geral, e o agente continua lendo o da conta', () => {
        expect(ler('src/pages/super-admin/atendimentos-ia/catalogo/[nichoId].tsx')).toContain('<DicionarioDoAgente escopo="geral" />')
        expect(ler('src/lib/atendimentos-ia/conversa-da-ia.ts')).toContain('lerDicionarioDaConta(c.tenantId)')
    })
})
