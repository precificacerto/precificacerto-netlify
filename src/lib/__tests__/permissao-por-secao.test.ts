import { comEstado, estadoDaSecao, estadoDoModulo, type Permissoes } from '@/lib/permissao-por-secao'

// 07/12/2026 (dono do produto): a permissão é por seção do menu; escolher no rótulo pré-aciona todos os itens dela.
describe('permissão por seção', () => {
    const perms: Permissoes = {
        cash_flow: { can_view: true, can_edit: true },
        cashier: { can_view: true, can_edit: false },
        dfc: { can_view: false, can_edit: false },
    }

    it('o estado de cada item: editar, visualizar, não ver; ausente é não ver', () => {
        expect(estadoDoModulo(perms, 'cash_flow')).toBe('edit')
        expect(estadoDoModulo(perms, 'cashier')).toBe('view')
        expect(estadoDoModulo(perms, 'dfc')).toBe('none')
        expect(estadoDoModulo(perms, 'fiscal')).toBe('none')
    })

    it('a seção marca o estado comum; itens diferentes deixam a seção sem marca', () => {
        expect(estadoDaSecao(perms, ['cash_flow', 'cashier'])).toBeNull()
        expect(estadoDaSecao(perms, ['cashier'])).toBe('view')
        expect(estadoDaSecao(perms, ['dfc', 'fiscal'])).toBe('none')
        expect(estadoDaSecao(perms, [])).toBeNull()
    })

    it('escolher na seção aplica a todos os itens dela, e só a eles', () => {
        const editar = comEstado(perms, ['cashier', 'dfc'], 'edit')
        expect(editar.cashier).toEqual({ can_view: true, can_edit: true })
        expect(editar.dfc).toEqual({ can_view: true, can_edit: true })
        expect(editar.cash_flow).toBe(perms.cash_flow)
        expect(estadoDaSecao(editar, ['cashier', 'dfc'])).toBe('edit')
        expect(comEstado(perms, ['cash_flow', 'cashier'], 'view').cash_flow).toEqual({ can_view: true, can_edit: false })
        expect(comEstado(perms, ['cash_flow'], 'none').cash_flow).toEqual({ can_view: false, can_edit: false })
        expect(perms.cashier).toEqual({ can_view: true, can_edit: false })
    })
})
