import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * O Dicionário é contexto do agente, não configuração da empresa (dono do produto, 07/12/2026): a aba mora na Conectividade I.A.
 * (`?aba=dicionario`) e não existe em Configurações. O geral segue no Super Admin › Catálogo.
 */
const ler = (arquivo: string) => readFileSync(join(process.cwd(), arquivo), 'utf8')
const chavesDeAba = (texto: string) => Array.from(texto.matchAll(/key:\s*'([a-z]+)'/g)).map((m) => m[1])

describe('o Dicionário mora na Conectividade I.A., não em Configurações', () => {
    const configuracoes = ler('src/pages/configuracoes/index.tsx')
    const conectividade = ler('src/pages/conectividade-ia.tsx')
    it('Configurações não tem aba Dicionário nem o componente', () => {
        expect(chavesDeAba(configuracoes)).not.toContain('dicionario')
        expect(configuracoes).not.toContain('DicionarioDoAgente')
    })
    it('a Conectividade I.A. tem a aba Dicionário, no escopo da empresa, e ela abre por ?aba=dicionario', () => {
        expect(chavesDeAba(conectividade)).toEqual(expect.arrayContaining(['conexao', 'agentes', 'dicionario']))
        expect(conectividade).toContain('<DicionarioDoAgente escopo="empresa" />')
        expect(conectividade).toContain("router.query.aba === 'dicionario'")
    })
    it('o Super Admin continua com o Dicionário geral', () => {
        expect(ler('src/pages/super-admin/atendimentos-ia/catalogo/[nichoId].tsx')).toContain('<DicionarioDoAgente escopo="geral" />')
    })
})
