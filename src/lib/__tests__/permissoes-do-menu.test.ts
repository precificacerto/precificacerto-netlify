import {
    CHAVES_DE_ITEM, ITENS_DA_PERMISSAO, SECOES_DA_PERMISSAO, chaveDoItem, comItensHerdados, comModulosDerivados, podeVerOItem,
    type Permissoes,
} from '@/constants/permissoes-do-menu'
import { MODULOS_CONCEDIVEIS } from '@/hooks/use-permissions.hook'
import { rotuloDoModulo } from '@/constants/module-labels'
import { ROUTES } from '@/constants/routes'

// 07/12/2026 (dono do produto): Permissões de Acesso mostram o menu, seção e itens, cada item com Não ver / Visualizar / Editar.
describe('as chaves', () => {
    it('item único do módulo usa a chave do módulo; item que divide o módulo ganha menu:<item>', () => {
        expect(chaveDoItem('budgets')).toBe('budgets')
        expect(chaveDoItem('cashier')).toBe('cashier')
        expect(chaveDoItem('levantamentos-ia')).toBe('menu:levantamentos-ia')
        expect(chaveDoItem('fiscal-sped')).toBe('menu:fiscal-sped')
        expect(chaveDoItem('cashflow')).toBe('menu:cashflow')
        expect(chaveDoItem('nao-existe')).toBeUndefined()
    })
    it('24/12/2026: o PCP é item da seção Produção com módulo PRÓPRIO (a chave é a do módulo), concedível e rotulado', () => {
        const producao = SECOES_DA_PERMISSAO.find((s) => s.titulo === 'Produção')!
        expect(producao.itens.find((i) => i.item === 'pcp')).toEqual({ item: 'pcp', rotulo: 'PCP', modulo: 'pcp', chave: 'pcp' })
        expect(MODULOS_CONCEDIVEIS).toContain('pcp')
        expect(rotuloDoModulo('pcp')).toBe('PCP')
        expect(ROUTES.PCP).toBe('/producao/pcp')
    })
    it('nenhuma chave repetida; nenhuma chave de item coincide com um módulo', () => {
        const chaves = ITENS_DA_PERMISSAO.map((i) => i.chave)
        expect(new Set(chaves).size).toBe(chaves.length)
        for (const c of CHAVES_DE_ITEM) expect(c.startsWith('menu:')).toBe(true)
    })
    it('as seções na ordem do menu', () => {
        expect(SECOES_DA_PERMISSAO.map((s) => s.titulo)).toEqual(['Geral', 'Clientes', 'Comercial', 'Compras', 'Financeiro', 'Fiscal', 'Operacional', 'Produção'])
    })
})

describe('ler: o item sem linha herda o módulo', () => {
    it('quem tinha o módulo continua vendo cada item dele; o que tem linha própria fica com a sua', () => {
        const lidas: Permissoes = { fiscal: { can_view: true, can_edit: true }, 'menu:fiscal-sped': { can_view: true, can_edit: false } }
        const fora = comItensHerdados(lidas)
        expect(fora['menu:fiscal-notas']).toEqual({ can_view: true, can_edit: true })
        expect(fora['menu:fiscal-sped']).toEqual({ can_view: true, can_edit: false })
        expect(fora['menu:levantamentos-ia']).toEqual({ can_view: false, can_edit: false })
        expect(fora.budgets).toBeUndefined()
    })
    it('não divide objeto com a linha do módulo', () => {
        const lidas: Permissoes = { cash_flow: { can_view: true, can_edit: false } }
        const fora = comItensHerdados(lidas)
        fora['menu:cashflow'].can_edit = true
        expect(lidas.cash_flow.can_edit).toBe(false)
    })
})

describe('gravar: o módulo dividido vem dos itens', () => {
    it('vê se algum item vê, edita se algum edita; os outros módulos ficam como estão', () => {
        const fora = comModulosDerivados({
            'menu:levantamentos-ia': { can_view: true, can_edit: false },
            'menu:orcamentos-ia': { can_view: false, can_edit: false },
            'menu:fiscal-notas': { can_view: true, can_edit: true },
            budgets: { can_view: true, can_edit: true },
            agenda: { can_view: true, can_edit: false },
        })
        expect(fora.orcamentista).toEqual({ can_view: true, can_edit: false })
        expect(fora.fiscal).toEqual({ can_view: true, can_edit: true })
        expect(fora.cash_flow).toEqual({ can_view: false, can_edit: false })
        expect(fora.budgets).toEqual({ can_view: true, can_edit: true })
        expect(fora.agenda).toEqual({ can_view: true, can_edit: false })
    })
})

describe('o menu: o módulo manda primeiro, o item escolhe', () => {
    it('sem o módulo, nenhum item dele aparece, mesmo com linha de item ligada', () => {
        expect(podeVerOItem({ 'menu:levantamentos-ia': { can_view: true, can_edit: true } }, 'levantamentos-ia', 'orcamentista')).toBe(false)
        expect(podeVerOItem(undefined, 'budgets', 'budgets')).toBe(false)
    })
    it('com o módulo: o item com linha própria vale pela linha; sem linha, vale o módulo', () => {
        const p: Permissoes = { orcamentista: { can_view: true, can_edit: false }, 'menu:orcamentos-ia': { can_view: false, can_edit: false } }
        expect(podeVerOItem(p, 'orcamentos-ia', 'orcamentista')).toBe(false)
        expect(podeVerOItem(p, 'levantamentos-ia', 'orcamentista')).toBe(true)
        expect(podeVerOItem({ budgets: { can_view: true, can_edit: false } }, 'budgets', 'budgets')).toBe(true)
    })
})
