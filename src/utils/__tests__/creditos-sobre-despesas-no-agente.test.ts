/**
 * @jest-environment node
 *
 * O agente orçamentista refaz as despesas do Hub antes de formar o preço (`lerEmpresaDoPreco` → `mergeExpenseConfig`). Desde 28/12/2026 o Hub
 * usa o custo líquido das despesas (o crédito do livro de créditos sai do percentual), e o livro é fechado ao navegador: no servidor, o
 * recálculo tem de ler o livro pelo leitor do servidor, no tenant da empresa. Sem isso, o leitor padrão (a rota) falharia no servidor e as
 * despesas não seriam refeitas.
 */
export {}
const T = '20e08592-0000-4000-8000-0000000000a1'
const chamadas = { merge: [] as unknown[][], livro: [] as unknown[][] }

jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: { from: () => { throw new Error('banco fingido: só o recálculo interessa aqui') } },
}))
jest.mock('@/utils/recalc-expense-config', () => ({
    mergeExpenseConfig: async (...args: unknown[]): Promise<null> => { chamadas.merge.push(args); return null },
}))
jest.mock('@/lib/creditos/creditos-servidor', () => ({
    lerLivroDoHubNoServidor: async (...args: unknown[]): Promise<object> => { chamadas.livro.push(args); return { porMes: {}, despesas: [] } },
}))

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { lerEmpresaDoPreco } = require('@/lib/atendimentos-ia/preco-do-orcamento-servidor') as typeof import('@/lib/atendimentos-ia/preco-do-orcamento-servidor')

it('o recálculo das despesas do agente lê o livro de créditos pelo leitor do servidor, na empresa do orçamento', async () => {
    await expect(lerEmpresaDoPreco(T)).rejects.toThrow('banco fingido')
    expect(chamadas.merge).toHaveLength(1)
    const [tenant, , lerLivro] = chamadas.merge[0] as [string, unknown, (ate: string) => Promise<unknown>]
    expect(tenant).toBe(T)
    expect(typeof lerLivro).toBe('function')
    expect(await lerLivro('2026-11-30')).toEqual({ porMes: {}, despesas: [] })
    expect(chamadas.livro).toEqual([[T, '2026-11-30']])
})
