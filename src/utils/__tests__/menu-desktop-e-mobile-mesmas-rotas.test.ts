import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * PARIDADE — o menu mora em dois arquivos (desktop: nav.component; mobile: mobile-more-drawer + mobile-bottom-nav).
 * Toda rota VISÍVEL no desktop precisa estar no mobile. Uma rota nova só no desktop deixa o vendedor sem a tela no celular.
 * Rotas `hidden: true` no desktop (ex.: Produção) não entram na conta.
 */
const lerLayout = (arquivo: string) => readFileSync(join(process.cwd(), 'src/components/layout', arquivo), 'utf8')
const rotas = (texto: string, semOcultas: boolean) =>
    new Set(texto.split('\n').filter((l) => !(semOcultas && /hidden:\s*true/.test(l))).flatMap((l): string[] => l.match(/ROUTES\.[A-Z_]+/g) ?? []))

describe('menu: desktop e mobile oferecem as mesmas rotas', () => {
    const desktop = rotas(lerLayout('nav.component.tsx'), true)
    const mobile = rotas(`${lerLayout('mobile-more-drawer.component.tsx')}\n${lerLayout('mobile-bottom-nav.component.tsx')}`, false)

    it('o desktop tem rotas visíveis (o leitor enxerga o arquivo)', () => {
        expect(desktop.size).toBeGreaterThan(20)
        expect(desktop.has('ROUTES.CASH_FLOW')).toBe(true)
    })
    it('toda rota visível do desktop está no mobile', () => {
        const faltam = [...desktop].filter((r) => !mobile.has(r))
        expect(faltam).toEqual([])
    })
    it('a rota oculta do desktop (Produção) não conta como falta', () => {
        expect(rotas(lerLayout('nav.component.tsx'), true).has('ROUTES.PRODUCTION')).toBe(false)
    })
})
