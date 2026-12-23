/**
 * PORTÃO — o BLOCO da precificação do orçamento I.A. (pedidos 0051 e 0052): o que ele passa à tela de Produtos no modo orçamento. Na página do orçamento
 * (`naPaginaDoOrcamento`) vai SEM o topo do cliente (a página já o mostra) e SEM a tabela de itens (são a seção de cima); no atalho `/precificacao`, com
 * os dois. O rodapé é só o link "Abrir proposta (PDF)"; e a configuração de despesas vem da ROTA, não do banco.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const capturado = { props: null as Record<string, unknown> | null }
jest.mock('@/page-parts/products/content.component', () => ({ Content: (p: Record<string, unknown>) => { capturado.props = p; return <div data-content-stub="">{p.rodapeDoOrcamento as React.ReactNode}</div> } }))
jest.mock('@/hooks/use-auth.hook', () => ({ useAuth: () => ({ currentUser: { tenant_id: 't' } }) }))
jest.mock('@/utils/get-tenant-id', () => ({ getTenantId: async () => 't' }))
jest.mock('@/utils/calc-tax-preview', () => ({ fetchTaxPreview: async (): Promise<null> => null }))
jest.mock('@/utils/recalc-expense-config', () => ({ mergeExpenseConfig: async (): Promise<void> => undefined }))
jest.mock('@/utils/build-calc-base', () => ({ buildCalcBase: (c: unknown) => ({ config: c }) }))
jest.mock('@/page-parts/atendimentos-ia/topo-do-orcamento.component', () => ({ TopoDoOrcamento: () => <div data-topo-stub="">topo</div>, AvisoDoFiscalDivergente: (): null => null }))
const chamadas: string[] = []
/** A leitura do orçamento gravado: a comissão que ele traz, e um portão para segurar a resposta (a releitura em curso depois do salvar). */
const gravado = { comissao: 5, segurar: null as Promise<void> | null }
beforeAll(() => {
    ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) => {
        chamadas.push(url)
        if (url === '/api/atendimentos-ia/config-de-despesas') return { ok: true, status: 200, json: async () => ({ config: { laborCost: 7 } }) }
        if (gravado.segurar) await gravado.segurar
        return { ok: true, status: 200, json: async () => ({ orcamento: { id: 'orc-14', numero: 14, itens: [] as unknown[], comissao_percentual: gravado.comissao }, cliente: { nome: 'X' }, fiscal_divergente: [] as unknown[], itens_do_arquivo: null as unknown, recusa_dos_itens: null as unknown }) }
    })
})
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PrecificacaoDoOrcamento } = require('@/page-parts/atendimentos-ia/precificacao-do-orcamento.component') as typeof import('@/page-parts/atendimentos-ia/precificacao-do-orcamento.component')

async function montar(no: React.ReactElement) {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act
    await act(async () => { root.render(no) })
    // eslint-disable-next-line testing-library/no-unnecessary-act
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}
beforeEach(() => { capturado.props = null; chamadas.length = 0; gravado.comissao = 5; gravado.segurar = null })

it('na página do orçamento: sem o topo do cliente e sem a tabela de itens; o rodapé é só o link "Abrir proposta (PDF)"', async () => {
    const host = await montar(<PrecificacaoDoOrcamento id="orc-14" comLinkDoArquivo naPaginaDoOrcamento />)
    expect(host.querySelector('[data-topo-stub]')).toBeNull()
    expect(capturado.props?.semTabelaDeItens).toBe(true)
    const link = host.querySelector('[data-abrir-arquivo]') as HTMLAnchorElement
    expect(link.textContent).toBe('Abrir proposta (PDF)')
    expect(link.getAttribute('href')).toMatch(/^\/api\/atendimentos-ia\/orcamentos\/orc-14\/arquivo\?v=\d+$/) // 0069: carimbo contra cache
})
it('no atalho /precificacao: com o topo e com a tabela de itens', async () => {
    const host = await montar(<PrecificacaoDoOrcamento id="orc-14" />)
    expect(host.querySelector('[data-topo-stub]')).not.toBeNull()
    expect(capturado.props?.semTabelaDeItens).toBe(false)
})
it('a configuração de despesas vem da ROTA do servidor (o calcBase leva o que ela devolveu)', async () => {
    await montar(<PrecificacaoDoOrcamento id="orc-14" />)
    expect(chamadas).toContain('/api/atendimentos-ia/config-de-despesas')
    expect(capturado.props?.calcBase).toEqual({ config: { laborCost: 7 } })
})

/**
 * 23/12/2026, o 43-ALU da De Paula: a comissão foi reduzida, Salvar gravou e regerou o PDF (os dois com o mesmo carimbo no banco), mas o clique em
 * "Abrir proposta (PDF)" logo em seguida dizia "Há alterações na tela que ainda não foram salvas". A tela relia o gravado em segundo plano e, até a
 * releitura terminar, comparava a comissão nova da tela com o orçamento de ANTES. Depois do salvar, a tela se atualiza: enquanto relê, o link não
 * fica à mão; relido, ele volta, e a tela já parte do orçamento salvo.
 */
it('depois do salvar, a tela se atualiza: enquanto relê o gravado o link do PDF sai, e volta com o orçamento salvo', async () => {
    const host = await montar(<PrecificacaoDoOrcamento id="orc-14" comLinkDoArquivo naPaginaDoOrcamento />)
    expect((capturado.props?.orcamento as { comissao_percentual: number }).comissao_percentual).toBe(5)
    // o salvar gravou a comissão nova; a releitura demora
    gravado.comissao = 3
    let soltar: () => void = () => undefined
    gravado.segurar = new Promise<void>((r) => { soltar = r })
    // eslint-disable-next-line testing-library/no-unnecessary-act
    await act(async () => { (capturado.props?.onOrcamentoSalvo as () => void)() })
    expect(host.querySelector('[data-abrir-arquivo]')).toBeNull()
    expect(host.querySelector('[data-pagina-da-precificacao]')?.getAttribute('data-estado')).toBe('carregando')
    // eslint-disable-next-line testing-library/no-unnecessary-act
    await act(async () => { soltar(); await new Promise((r) => setTimeout(r, 0)) })
    expect(host.querySelector('[data-abrir-arquivo]')).not.toBeNull()
    expect((capturado.props?.orcamento as { comissao_percentual: number }).comissao_percentual).toBe(3)
})
