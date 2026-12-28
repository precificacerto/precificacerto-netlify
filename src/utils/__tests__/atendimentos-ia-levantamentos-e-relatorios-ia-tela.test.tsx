/**
 * PORTÃO — as TELAS novas de Agentes I.A. (dono do produto, 11/11/2026): os Levantamentos I.A. (a lista com o arquivo de cada um) e os
 * Relatórios I.A. (por cliente orçado, as duas abas — materiais e corte; o de materiais com conteúdo desde 16/11/2026).
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (q: string) => ({ matches: false, media: q, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})
jest.mock('next/router', () => ({ useRouter: () => ({ pathname: '/', asPath: '/', query: {}, push: jest.fn(), replace: () => {}, events: { on: () => {}, off: () => {} } }) }))
// o download do PDF é do navegador: o teste só vê o NOME do arquivo pedido
jest.mock('@/lib/atendimentos-ia/relatorios-em-pdf', () => ({ ...jest.requireActual('@/lib/atendimentos-ia/relatorios-em-pdf'), baixarPdf: jest.fn() }))
jest.mock('@/components/layout/layout.component', () => ({ Layout: ({ children, title }: { children: React.ReactNode; title: string }) => <div data-titulo={title}>{children}</div> }))

const servidor = { status: 200, corpo: {} as Record<string, unknown>, chamadas: [] as string[] }
beforeAll(() => {
    ;(globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) => {
        servidor.chamadas.push(url)
        return { ok: servidor.status >= 200 && servidor.status < 300, status: servidor.status, json: async () => servidor.corpo }
    })
})

/* eslint-disable @typescript-eslint/no-require-imports */
const Levantamentos = require('@/pages/atendimentos-ia/levantamentos-ia/index').default as React.ComponentType
const { TEXTO_DA_LISTA_VAZIA, urlDoArquivo } = require('@/pages/atendimentos-ia/levantamentos-ia/index')
const Relatorios = require('@/pages/atendimentos-ia/relatorios-ia/index').default as React.ComponentType
const { ABAS_DOS_RELATORIOS, TEXTO_DA_ABA_SEM_CONTEUDO, TEXTO_SEM_ORCAMENTO } = require('@/pages/atendimentos-ia/relatorios-ia/index')
const { RelatorioDeMateriais } = require('@/page-parts/atendimentos-ia/relatorio-de-materiais.component')
const { RelatorioDeCorte } = require('@/page-parts/atendimentos-ia/relatorio-de-corte.component')
const { BarrasDoPedidoDoOrcamento } = require('@/page-parts/atendimentos-ia/barras-do-pedido.component')
const { OrientativoDeMontagem } = require('@/page-parts/atendimentos-ia/orientativo-de-montagem.component')
const { PAGE_TITLES } = require('@/constants/page-titles')
const { nomeDoRelatorio } = require('@/lib/atendimentos-ia/relatorios-em-pdf') as typeof import('@/lib/atendimentos-ia/relatorios-em-pdf')
/* eslint-enable @typescript-eslint/no-require-imports */

const montadas: Array<{ root: ReturnType<typeof createRoot>; host: HTMLElement }> = []
afterEach(() => {
    while (montadas.length) { const m = montadas.pop()!; act(() => { m.root.unmount() }); m.host.remove() }
    servidor.status = 200; servidor.corpo = {}; servidor.chamadas = []
})
async function montar(no: React.ReactElement) {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montadas.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- o efeito busca a lista
    await act(async () => { root.render(no) })
    // eslint-disable-next-line testing-library/no-unnecessary-act
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}

describe('os Levantamentos I.A.', () => {
    it('o título, uma linha por levantamento com o estado e o vendedor, e o arquivo de cada um numa aba nova', async () => {
        servidor.corpo = { levantamentos: [
            { id: 'l-2', numero: 2, nome: 'Geraldo Huck', estado: 'COMPLETO', vendedor_nome: 'Cristiano', criado_em: '2026-11-08T10:00:00Z' },
            { id: 'l-1', numero: 1, nome: 'Antonio Rock', estado: 'EM_MONTAGEM', vendedor_nome: null, criado_em: '2026-11-01T10:00:00Z' },
        ] }
        const host = await montar(<Levantamentos />)
        expect(host.querySelector('[data-titulo]')?.getAttribute('data-titulo')).toBe('Levantamentos')
        // 06/12/2026 (dono do produto): "remover o IA do levantamento e da precificação"; só a Conectividade I.A. leva I.A. (`decisao-sob-regra-da-epoca.md`)
        expect(PAGE_TITLES.LEVANTAMENTOS_IA).toBe('Levantamentos')
        expect(servidor.chamadas).toEqual(['/api/atendimentos-ia/levantamentos'])
        expect(Array.from(host.querySelectorAll('[data-estado-do-levantamento]')).map((e) => e.textContent)).toEqual(['Completo', 'Em montagem'])
        const links = Array.from(host.querySelectorAll('a[target="_blank"]'))
        expect(links.map((a) => a.getAttribute('href'))).toEqual([urlDoArquivo('l-2'), urlDoArquivo('l-1')])
        expect(urlDoArquivo('l-2')).toBe('/api/atendimentos-ia/levantamentos/l-2/arquivo')
        expect(host.textContent).toContain('Cristiano')
    })
    it('a lista vazia diz o que aparece ali; seção desligada e sem permissão têm a sua frase', async () => {
        servidor.corpo = { levantamentos: [] }
        expect((await montar(<Levantamentos />)).textContent).toContain(TEXTO_DA_LISTA_VAZIA)
        servidor.status = 404
        expect((await montar(<Levantamentos />)).querySelector('[data-estado="desligada"]')).not.toBeNull()
        servidor.status = 403
        expect((await montar(<Levantamentos />)).querySelector('[data-estado="sem-permissao"]')).not.toBeNull()
    })
})

describe('os Levantamentos I.A. — o manual e o "Calcular e precificar" (dono do produto, 04/12/2026)', () => {
    it('o botão do levantamento manual está na lista; só o COMPLETO tem "Calcular e precificar", e ele chama a travessia daquele levantamento', async () => {
        servidor.corpo = { levantamentos: [
            { id: 'l-2', numero: 2, nome: 'Geraldo Huck', estado: 'COMPLETO', vendedor_nome: 'Cristiano', criado_em: '2026-11-08T10:00:00Z' },
            { id: 'l-1', numero: 1, nome: 'Antonio Rock', estado: 'EM_MONTAGEM', vendedor_nome: null, criado_em: '2026-11-01T10:00:00Z' },
        ] }
        const host = await montar(<Levantamentos />)
        expect(host.querySelector('[data-novo-levantamento-manual]')).not.toBeNull()
        expect(Array.from(host.querySelectorAll('[data-precificar]')).map((b) => b.getAttribute('data-precificar'))).toEqual(['l-2'])
        const pedidos: Array<{ url: string; corpo: unknown }> = []
        ;(globalThis.fetch as jest.Mock).mockImplementationOnce(async (url: string, init?: { body?: string }) => {
            pedidos.push({ url, corpo: init?.body ? JSON.parse(init.body) : null })
            return { ok: true, status: 201, json: async () => ({ orcamentos: [{ orcamento: { numero_exibido: '2-PVC' } }] }) }
        })
        await act(async () => { (host.querySelector('[data-precificar="l-2"]') as HTMLButtonElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(pedidos).toEqual([{ url: '/api/atendimentos-ia/orcamentos/atravessar', corpo: { levantamento_id: 'l-2' } }])
        expect(host.querySelector('[data-aviso-dos-levantamentos]')?.textContent).toContain('2-PVC')
    })
})

describe('os Relatórios I.A.', () => {
    it('por cliente orçado: sem escolha, a tela pede o cliente e não mostra aba nenhuma', async () => {
        servidor.corpo = { orcamentos: [{ id: 'o-1', numero: 1, nome: 'Geraldo Huck', criado_em: '2026-11-17T12:00:00Z', itens: 3 }] }
        const host = await montar(<Relatorios />)
        expect(host.querySelector('[data-titulo]')?.getAttribute('data-titulo')).toBe('Relatórios')
        expect(servidor.chamadas).toEqual(['/api/atendimentos-ia/orcamentos'])
        expect(host.querySelector('[data-sem-orcamento]')?.textContent).toBe(TEXTO_SEM_ORCAMENTO)
        expect(host.querySelector('[data-aba-do-relatorio]')).toBeNull()
    })
    it('o NÚMERO EXIBIDO (23/11/2026): a lista e o cabeçalho do cliente aberto dizem <levantamento>-<SIGLA>', async () => {
        servidor.corpo = { orcamentos: [{ id: 'o-1', numero: 1, numero_exibido: '27-PVC', familia_rotulo: 'PVC Wolf', nome: 'Geraldo Huck', criado_em: '2026-11-16T12:00:00Z', itens: 3 }] }
        const host = await montar(<Relatorios />)
        const linha = host.querySelector('[data-cliente]') as HTMLElement
        expect(linha.querySelectorAll('td')[1]?.textContent).toBe('27-PVC')
        // a FAMÍLIA de cada orçamento, na sua coluna (os relatórios por família, PR4)
        const colunas = Array.from(host.querySelectorAll('thead th')).map((t) => (t.textContent ?? '').trim())
        expect(Array.from(linha.querySelectorAll('td')).map((t) => t.textContent)[colunas.indexOf('Família')]).toBe('PVC Wolf')
        servidor.corpo = { relatorio: { categorias: [], semCategoria: [], ambiguos: [], itensSemCalculo: [] } }
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { linha.click() })
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(host.querySelector('[data-cliente-aberto]')?.textContent).toBe('Orçamento 27-PVC — Geraldo Huck · PVC Wolf')
        // o nome do arquivo leva o número exibido (pelo botão que sobra quando o visor não aparece, mais abaixo)
        expect(nomeDoRelatorio('materiais', '27-PVC', 'Geraldo Huck')).toBe('Relatorio_de_materiais_27-PVC_-_Geraldo_Huck.pdf')
    })
    it('todos os clientes listados na página (número, cliente, data, itens); clicar num abre as abas dele, direto na tela', async () => {
        servidor.corpo = { orcamentos: [
            { id: 'o-2', numero: 2, nome: 'Maria Souza', criado_em: '2026-11-17T12:00:00Z', itens: 1 },
            { id: 'o-1', numero: 1, nome: 'Geraldo Huck', criado_em: '2026-11-16T12:00:00Z', itens: 3 },
        ] }
        const host = await montar(<Relatorios />)
        const linhas = Array.from(host.querySelectorAll('[data-cliente]'))
        expect(linhas.map((l) => l.getAttribute('data-cliente'))).toEqual(['o-2', 'o-1'])
        expect(linhas[1].textContent).toContain('Geraldo Huck')
        expect(linhas[1].textContent).toContain('16/11/2026')
        servidor.corpo = { relatorio: { categorias: [], semCategoria: [], ambiguos: [], itensSemCalculo: [] } }
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { (linhas[1] as HTMLElement).click() })
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(host.querySelector('[data-cliente-aberto]')?.textContent).toBe('Orçamento 1 — Geraldo Huck')
        expect(servidor.chamadas).toContain('/api/atendimentos-ia/orcamentos/o-1/relatorio-de-materiais')
        expect(host.querySelector('[data-baixar-pdf]')).toBeNull()
        // UM CLIENTE DE CADA VEZ (dono do produto, 22/11/2026): com o cliente aberto, a lista de todos SOME; "Voltar" a devolve
        expect(host.querySelector('[data-lista-de-clientes]')).toBeNull()
        expect(host.querySelectorAll('[data-cliente]')).toHaveLength(0)
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { (host.querySelector('[data-voltar-a-lista]') as HTMLElement).click() })
        expect(host.querySelector('[data-cliente-aberto]')).toBeNull()
        expect(host.querySelector('[data-aba-do-relatorio]')).toBeNull()
        expect(Array.from(host.querySelectorAll('[data-cliente]')).map((l) => l.getAttribute('data-cliente'))).toEqual(['o-2', 'o-1'])
    })
    it('as duas abas, nesta ordem, nascem com a estrutura e dizem que ainda não têm conteúdo', () => {
        expect(ABAS_DOS_RELATORIOS.map((a: { label: string }) => a.label)).toEqual(['Relatório de materiais', 'Relatório de corte', 'Barras do pedido', 'Orientativo de montagem'])
        expect(TEXTO_DA_ABA_SEM_CONTEUDO).toContain('ainda não foi construído')
    })
})

// 26/12/2026 (dono do produto): "Os relatórios abrem como se já fossem um arquivo numa folha, quando deveriam abrir no DISPLAY, na tela. Se a
// pessoa quiser, clica em GERAR PDF." O visor de PDF (a "folha", de 02/12/2026) saiu: o relatório abre NA TELA, e o "Gerar PDF" imprime a tela.
describe('NA TELA (dono do produto, 26/12/2026): o relatório abre no display, com "Gerar PDF"; o visor de PDF saiu', () => {
    const corpos: Record<string, Record<string, unknown>> = {
        materiais: { relatorio: { categorias: [], semCategoria: [], ambiguos: [], itensSemCalculo: [], totalGeral: { custo_bruto: 0, custo_liquido: 0, codigosSemCusto: [] as string[] } } },
        corte: { relatorio: { categorias: [], semCategoria: [], ambiguos: [], itensSemCalculo: [], itensSemPecas: [] } },
        barras: { relatorio: { perfis: [], semPlano: [], total: { n_barras: 0, peso_bruto_kg: null, peso_liquido_kg: null, aproveitamento_pct: null }, itensSemCalculo: [], itensSemPecas: [], codigosSemPeso: [] } },
        orientativo: { relatorio: { esquadrias: [], itensSemCalculo: [], avisosDoRodape: [] } },
    }
    const telas = (): Array<[string, React.ReactElement, string, string]> => [
        ['materiais', <RelatorioDeMateriais key="m" orcamentoId="o-1" numero={1} cliente="Geraldo Huck" />, 'relatorio-de-materiais', 'Não foi possível ler o relatório de materiais.'],
        ['corte', <RelatorioDeCorte key="c" orcamentoId="o-1" numero={1} cliente="Geraldo Huck" />, 'relatorio-de-corte', 'Não foi possível ler o relatório de corte.'],
        ['barras', <BarrasDoPedidoDoOrcamento key="b" orcamentoId="o-1" numero={1} cliente="Geraldo Huck" />, 'barras-do-pedido', 'Não foi possível ler as barras do pedido.'],
        ['orientativo', <OrientativoDeMontagem key="o" orcamentoId="o-1" numero={1} cliente="Geraldo Huck" />, 'orientativo-de-montagem', 'Não foi possível ler o orientativo de montagem.'],
    ]
    it('A: nas quatro abas, o relatório na tela, sem visor de PDF, sem seletor nem "Baixar PDF" — e UM botão, "Gerar PDF"', async () => {
        const titulos: Record<string, string> = { materiais: 'Relatório de materiais', corte: 'Relatório de corte', barras: 'Barras do pedido', orientativo: 'Orientativo de montagem' }
        for (const [k, el, rota] of telas()) {
            servidor.corpo = corpos[k]; servidor.chamadas = []
            const host = await montar(el)
            // eslint-disable-next-line testing-library/no-unnecessary-act -- o montador vem por import dinâmico
            await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
            expect(servidor.chamadas).toEqual([`/api/atendimentos-ia/orcamentos/o-1/${rota}`])
            expect(host.querySelector('[data-relatorio-na-tela]')?.getAttribute('data-relatorio-na-tela')).toBe(titulos[k])
            expect(host.querySelector('[data-folha-a4]')).toBeNull()
            expect(host.querySelector('iframe')).toBeNull()
            expect(host.querySelector('[data-cabecalho-na-tela]')?.textContent).toBe('Orçamento 1 — Geraldo Huck')
            expect(Array.from(host.querySelectorAll('button')).map((b) => b.textContent)).toEqual(['Gerar PDF'])
            expect(host.textContent).not.toMatch(/Folha A4|Baixar PDF|Exportar PDF/)
            // "Gerar PDF" imprime a tela com o nome de arquivo do TIPO (o de sempre)
            const impressos: string[] = []
            ;(window as unknown as { print: () => void }).print = () => { impressos.push(document.title) }
            // eslint-disable-next-line testing-library/no-unnecessary-act
            await act(async () => { (host.querySelector('[data-gerar-pdf]') as HTMLElement).click() })
            const tipo: Record<string, string> = { materiais: 'materiais', corte: 'corte', barras: 'barras_do_pedido', orientativo: 'orientativo_de_montagem' }
            expect(impressos).toEqual([`Relatorio_de_${tipo[k]}_1_-_Geraldo_Huck`])
        }
    })
    it('o AGRUPADO na tela: o cabeçalho do pedido agrupado, a nota do agrupado em primeiro, e o nome de arquivo do agrupado', async () => {
        servidor.corpo = {
            relatorio: { categorias: [], semCategoria: [], ambiguos: [], itensSemCalculo: [], totalGeral: { custo_bruto: 0, custo_liquido: 0, codigosSemCusto: [] as string[] } },
            agrupado: { familia: 'PVC', familia_rotulo: 'PVC Wolff', orcamentos: [{ numero_exibido: '41-PVC', cliente: 'Ana' }, { numero_exibido: '44-PVC', cliente: 'Ana' }] },
        }
        const host = await montar(<RelatorioDeMateriais orcamentoId="o-1" numero="" cliente="" agrupado={{ ids: ['o-1', 'o-2'] }} />)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- o montador vem por import dinâmico
        await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
        expect(host.querySelector('[data-cabecalho-na-tela]')?.textContent).toBe('Pedido agrupado — PVC Wolff — 2 orçamentos: 41-PVC/Ana, 44-PVC/Ana')
        expect(host.querySelector('[data-paragrafo-na-tela]')?.textContent).toContain('Relatório de compra e produção: soma os itens dos orçamentos escolhidos')
        const titulos: string[] = []
        ;(window as unknown as { print: () => void }).print = () => { titulos.push(document.title) }
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { (host.querySelector('[data-gerar-pdf]') as HTMLElement).click() })
        expect(titulos).toEqual(['Relatorio_de_materiais_agrupado_PVC_Wolff_2_orcamentos'])
    })
    it('a tela traz o conteúdo do relatório (o código, a quantidade e o total), e "Gerar PDF" imprime a tela com o nome do arquivo de sempre', async () => {
        servidor.corpo = { relatorio: {
            categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', materiais: [{ codigo: '9681', descricao: 'MARCO', unidade: 'm', quantidade: 2, custo_bruto: 1, custo_liquido: 1 }],
                total: { custo_bruto: 1, custo_liquido: 1, codigosSemCusto: [] as string[] } }],
            semCategoria: [], ambiguos: [], itensSemCalculo: [], totalGeral: { custo_bruto: 1, custo_liquido: 1, codigosSemCusto: [] as string[] },
        } }
        const host = await montar(<RelatorioDeMateriais orcamentoId="o-1" numero="27-PVC" cliente="Geraldo Huck" />)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- o montador vem por import dinâmico
        await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
        const linha = host.querySelector('[data-tabela-na-tela] tbody tr') as HTMLElement
        expect(Array.from(linha.querySelectorAll('td')).map((t) => t.textContent?.replace(/\s/g, ' '))).toEqual(['—', 'MARCO', '9681', '2,00 m', 'R$ 1,00', 'R$ 1,00'])
        expect(host.textContent?.replace(/\s/g, ' ')).toContain('Total geral do pedido: custo bruto R$ 1,00 · custo líquido R$ 1,00')
        const titulos: string[] = []
        ;(window as unknown as { print: () => void }).print = () => { titulos.push(document.title) }
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { (host.querySelector('[data-gerar-pdf]') as HTMLElement).click() })
        expect(titulos).toEqual(['Relatorio_de_materiais_27-PVC_-_Geraldo_Huck'])
    })
    it('a recusa da rota e a migração pendente (503) aparecem com a frase da rota, nas quatro abas', async () => {
        for (const [, el, , padrao] of telas()) {
            servidor.status = 500; servidor.corpo = { error: 'A rota recusou.' }
            expect((await montar(el)).querySelector('.ant-alert-error')?.textContent).toContain('A rota recusou.')
            servidor.status = 503; servidor.corpo = {}
            expect((await montar(el)).querySelector('.ant-alert-error')?.textContent).toContain(padrao)
            servidor.status = 200
        }
    })
})

describe('O RELATÓRIO AGRUPADO POR FAMÍLIA na tela (dono do produto, 02/12/2026, pedido 0111)', () => {
    const LISTA = { orcamentos: [
        { id: 'o-4', numero: 4, numero_exibido: '40-ALU', familia: 'ALUMINIO', familia_rotulo: 'Alumínio VEZA', nome: 'Flávia', criado_em: '2026-11-20T12:00:00Z', itens: 3 },
        { id: 'o-3', numero: 3, numero_exibido: '38-PVC', familia: 'PVC', familia_rotulo: 'PVC Wolf', nome: 'Carlos', criado_em: '2026-11-19T12:00:00Z', itens: 2 },
        { id: 'o-2', numero: 2, numero_exibido: '30-PVC', familia: 'PVC', familia_rotulo: 'PVC Wolf', nome: 'Maria', criado_em: '2026-11-18T12:00:00Z', itens: 1 },
        { id: 'o-1', numero: 1, nome: 'Antigo', criado_em: '2026-11-01T12:00:00Z', itens: 1 },
    ] }
    const caixa = (host: HTMLElement, id: string) => host.querySelector(`[data-caixa-de-agrupar="${id}"]`) as HTMLElement
    const marcar = async (host: HTMLElement, id: string) => {
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { (caixa(host, id).querySelector('input') as HTMLInputElement).click() })
    }
    it('uma coluna de caixas; a seção "Relatório agrupado" só aparece com 2 ou mais marcados, e clicar na linha continua abrindo o individual', async () => {
        servidor.corpo = LISTA
        const host = await montar(<Relatorios />)
        expect(host.querySelectorAll('[data-caixa-de-agrupar]')).toHaveLength(4)
        expect(host.querySelector('[data-relatorio-agrupado]')).toBeNull()
        await marcar(host, 'o-3')
        // marcar a caixa não abre o relatório individual (o clique não sobe para a linha)
        expect(host.querySelector('[data-cliente-aberto]')).toBeNull()
        expect(host.querySelector('[data-relatorio-agrupado]')).toBeNull()
        servidor.corpo = corpoVazioDeMateriais()
        await marcar(host, 'o-2')
        expect(host.querySelector('[data-relatorio-agrupado]')?.getAttribute('data-relatorio-agrupado')).toBe('PVC')
        // desmarcar um volta a 1: a seção some
        await marcar(host, 'o-2')
        expect(host.querySelector('[data-relatorio-agrupado]')).toBeNull()
        // a linha (fora da caixa) abre o individual como sempre
        servidor.corpo = corpoVazioDeMateriais()
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => { (host.querySelector('[data-cliente="o-3"]') as HTMLElement).click() })
        expect(host.querySelector('[data-cliente-aberto]')?.textContent).toBe('Orçamento 38-PVC — Carlos · PVC Wolf')
    })
    it('FAMÍLIA ÚNICA: marcado um PVC, a caixa do ALUMÍNIO e a do orçamento sem família ficam bloqueadas, com a frase; nunca se mistura', async () => {
        servidor.corpo = LISTA
        const host = await montar(<Relatorios />)
        // sem nenhuma marcada, só o sem família está bloqueado (agrupamento é por família)
        expect(caixa(host, 'o-1').getAttribute('data-motivo-do-bloqueio')).toBe('agrupamento é por família: este orçamento não tem família')
        expect(caixa(host, 'o-4').hasAttribute('data-bloqueada')).toBe(false)
        await marcar(host, 'o-3')
        expect(caixa(host, 'o-4').getAttribute('data-motivo-do-bloqueio')).toBe('agrupamento é por família: este orçamento é Alumínio VEZA')
        expect((caixa(host, 'o-4').querySelector('input') as HTMLInputElement).disabled).toBe(true)
        expect(caixa(host, 'o-2').hasAttribute('data-bloqueada')).toBe(false)
        // clicar na caixa bloqueada não marca nada
        await marcar(host, 'o-4')
        servidor.corpo = corpoVazioDeMateriais()
        await marcar(host, 'o-2')
        expect(host.querySelector('[data-relatorio-agrupado]')?.getAttribute('data-relatorio-agrupado')).toBe('PVC')
        expect(host.querySelector('[data-cabecalho-do-agrupado]')?.textContent).toBe('Pedido agrupado — PVC Wolf — 2 orçamentos: 30-PVC/Maria, 38-PVC/Carlos')
    })
    it('a seção agrupada tem as mesmas quatro abas e lê a rota agrupada com os ids marcados', async () => {
        servidor.corpo = LISTA
        const host = await montar(<Relatorios />)
        await marcar(host, 'o-3')
        servidor.corpo = corpoVazioDeMateriais()
        servidor.chamadas = []
        await marcar(host, 'o-2')
        expect(Array.from(host.querySelectorAll('[data-relatorio-agrupado] .ant-tabs-tab')).map((t) => t.textContent)).toEqual(['Relatório de materiais', 'Relatório de corte', 'Barras do pedido', 'Orientativo de montagem'])
        expect(servidor.chamadas).toEqual(['/api/atendimentos-ia/relatorios-agrupados?aba=materiais&ids=o-3%2Co-2'])
    })
})
function corpoVazioDeMateriais(): Record<string, unknown> {
    return { agrupado: { familia: 'PVC', familia_rotulo: 'PVC Wolf', orcamentos: [{ id: 'o-2', numero_exibido: '30-PVC', cliente: 'Maria' }, { id: 'o-3', numero_exibido: '38-PVC', cliente: 'Carlos' }] },
        relatorio: { categorias: [], semCategoria: [], ambiguos: [], itensSemCalculo: [], avisos: [], totalGeral: { custo_bruto: 0, custo_liquido: 0, codigosSemCusto: [] as string[] } } }
}
