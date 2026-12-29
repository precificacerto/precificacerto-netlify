/**
 * A TELA DO PCP (dono do produto, 24/12/2026): o CALENDÁRIO com os dias em linha e o cliente ao lado do dia, uma coluna por categoria com as
 * datas limite de compra e de recebimento e o destaque de vencido/hoje/próximo; a aba PRAZOS POR CATEGORIA, editável; "prazo não configurado"
 * no lugar do vazio (nunca 0); o aviso da estrutura ausente; e a página que não mostra nada sem o módulo `pcp`.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: /min-width/.test(query), media: query,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

let PODE_VER = true
jest.mock('next/router', () => ({ useRouter: () => ({ replace: () => Promise.resolve(true), push: () => Promise.resolve(true), query: {} }) }))
jest.mock('@/components/layout/layout.component', () => ({ Layout: ({ children, title }: { children: React.ReactNode; title?: string }) => <div data-titulo-da-pagina={title}>{children}</div> }))
jest.mock('@/hooks/use-permissions.hook', () => ({
    ...jest.requireActual('@/hooks/use-permissions.hook'),
    usePermissions: () => ({ canView: (m: string) => m === 'orders' && PODE_VER, canEdit: () => PODE_VER }),
}))

import { categoriasQueFaltam, fraseDasQueFaltam, montarPedidos, separarFinalizadas, type PedidoDeCompra } from '@/utils/pcp/pedidos-de-compra'
import type { ItemAdicional, ObraDoPcp } from '@/utils/pcp/datas-do-pcp'
import { ALTURA_DA_LINHA_DO_QUADRO, LARGURA_DA_CAIXA_DE_FINALIZAR, LARGURA_DA_DIREITA, LARGURA_UTIL_DO_A4_PAISAGEM, larguraDaCategoria, tamanhoDoEstado } from '@/page-parts/pcp/pcp.component'
import { consolidarParaCompra, porPrecificacao } from '@/page-parts/pcp/relatorio-da-categoria.component'
import { FRASE_DO_PDF_NO_EXEMPLO, NOTA_DA_COMPRA_DE_PERFIS, NOTA_DA_COMPRA_DE_VIDROS, RECUSA_DO_PDF_DO_ADICIONAL, ROTULO_DO_BOTAO_DO_PDF, botoesPorFamilia, botoesPorPrecificacao, notaDaCompraDeComponentes, pdfDaCategoria } from '@/utils/pcp/pdf-da-categoria'

/* eslint-disable @typescript-eslint/no-require-imports */
// 26/12/2026: o quadro se chama Pedidos e mora em /producao/pedidos
const Pcp = require('@/pages/producao/pedidos').default as React.ComponentType
const { abreviarCategoria, rotuloDaTela } = require('@/page-parts/pcp/pcp.component') as { abreviarCategoria: (r: string) => string; rotuloDaTela: (r: string) => string }
/* eslint-enable @typescript-eslint/no-require-imports */

const DADOS = {
    hoje: '2026-12-24',
    estrutura: { previsao: true, prazos: true, cotacao: true, pedidos: true, fimManual: true },
    podeEditar: true,
    categorias: [
        { chave: 'PERFIL', rotulo: 'Perfil', ordem: 1, usada: true },
        { chave: 'FERRAGENS', rotulo: 'Ferragens', ordem: 4, usada: false },
        { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true },
    ],
    colunas: ['PERFIL', 'VIDRO', 'FERRAGENS'],
    prazos: [{ categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }, { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null, diasCotacao: null }],
    obras: [
        { vendaId: 'v2', codigoDaVenda: 'VD-2', cliente: 'Zeca', entrega: '2027-02-10', diasInstalacao: null as number | null, categoriasComMaterial: null as string[] | null, portasSemTipo: [] as string[], fimProducaoManual: null as string | null, adicional: null as ItemAdicional | null, itens: [] },
        { vendaId: 'v1', codigoDaVenda: 'VD-1', cliente: 'Ana', entrega: '2027-02-10', diasInstalacao: null as number | null, categoriasComMaterial: null as string[] | null, portasSemTipo: [] as string[], fimProducaoManual: null as string | null, adicional: null as ItemAdicional | null, itens: [{ descricao: '43-ALU — Ana', quantidade: 1, familia: 'ALUMINIO' }] },
        { vendaId: 'v3', codigoDaVenda: 'VD-3', cliente: 'Bia', entrega: '2027-01-18', diasInstalacao: null as number | null, categoriasComMaterial: null as string[] | null, portasSemTipo: [] as string[], fimProducaoManual: null as string | null, adicional: null as ItemAdicional | null, itens: [] },
    ],
    avisos: [] as string[],
    pedidos: [] as PedidoDeCompra[],
}
// as células (venda × categoria) pelo MESMO montador do servidor, com o estado que os Pedidos gravaram
DADOS.pedidos = montarPedidos(DADOS.obras, DADOS.colunas, DADOS.prazos, [
    { vendaId: 'v3', categoria: 'PERFIL', status: 'RECEBIDO', compradoEm: '2026-11-20', recebidoEm: '2026-12-01' },
    { vendaId: 'v3', categoria: 'VIDRO', status: 'RECEBIDO', compradoEm: '2026-12-10', recebidoEm: '2026-12-20' },
    { vendaId: 'v3', categoria: 'FERRAGENS', status: 'RECEBIDO', compradoEm: '2026-12-10', recebidoEm: '2026-12-21' },
    { vendaId: 'v1', categoria: 'PERFIL', status: 'COMPRADO', compradoEm: '2026-12-20', recebidoEm: null },
], '2026-12-24')

const chamadas: Array<{ url: string; init?: { method?: string; body?: string } }> = []
const mat = (codigo: string, familia: string | null, origem: string) => ({ referencia: codigo.split('/')[0], codigo, descricao: `peça ${codigo}`, unidade: 'm', quantidade: 2.5, custo_bruto: null as number | null, custo_liquido: null as number | null, origem, familia })
let respostaDosMateriais: unknown = { materiais: [], itensSemCalculo: [], semCategoria: [], familias: [] }
let resposta: { status: number; corpo: unknown } = { status: 200, corpo: DADOS }
let respostaDoPut: { status: number; corpo: unknown } = { status: 200, corpo: { prazos: [] } }
let respostaDaBaixa: unknown = null
const montadas: Array<{ root: ReturnType<typeof createRoot>; host: HTMLElement }> = []
afterEach(() => { while (montadas.length) { const m = montadas.pop()!; act(() => m.root.unmount()); m.host.remove() } })
beforeEach(() => { PODE_VER = true; chamadas.length = 0; resposta = { status: 200, corpo: DADOS }; respostaDoPut = { status: 200, corpo: { prazos: [] } }; respostaDaBaixa = null })

async function montar() {
    ;(global as unknown as { fetch: unknown }).fetch = async (url: string, init?: { method?: string; body?: string }) => {
        chamadas.push({ url, init })
        if (url.startsWith('/api/compras/pedidos/materiais')) return { ok: true, status: 200, json: async () => respostaDosMateriais }
        if (url.startsWith('/api/producao/pcp/baixa-previa')) return { ok: respostaDaBaixa !== null, status: respostaDaBaixa ? 200 : 500, json: async () => respostaDaBaixa }
        // as rotas dos Relatórios I.A. (o relatório que o "Ver relatório" abre na tela): o relatório vazio, na forma delas
        if (url.startsWith('/api/atendimentos-ia/')) return { ok: true, status: 200, json: async () => ({ relatorio: { categorias: [] as unknown[], semCategoria: [] as unknown[], ambiguos: [] as unknown[], itensSemCalculo: [] as number[], itensSemPecas: [] as number[], perfis: [] as unknown[], semPlano: [] as unknown[], esquadrias: [] as unknown[], avisosDoRodape: [] as string[] } }) }
        const r = init?.method === 'PUT' ? respostaDoPut : resposta
        return { ok: r.status < 400, status: r.status, json: async () => r.corpo }
    }
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montadas.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(<Pcp />) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return host
}
/** "Ver consolidado" (26/12/2026): o relatório da tela abre por este botão secundário do pop-up, não mais direto. */
async function verConsolidado(chave: string) {
    const botoes = document.querySelectorAll(`[data-pdfs-da-categoria="${chave}"] [data-ver-consolidado]`)
    await act(async () => { (botoes[botoes.length - 1] as HTMLElement).click() })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
}
const linhas = (host: HTMLElement) => Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-tbody tr.ant-table-row'))

// 25/12/2026 (dono do produto): "Dentro do PCP, nós temos a seção aba, PCP e calendário. As duas têm que se unificar e elas têm que caber numa
// folha A4 em paisagem [...] a data, o dia da semana, o cliente e as colunas" — e as cores: "verde recebido, azul comprado, cinza não comprado,
// vermelho prazo vencido".
describe('o quadro dos Pedidos: categorias … | FIM DA PRODUÇÃO | CLIENTE | TÉRMINO DA INSTALAÇÃO (na borda direita), que cabe na folha A4', () => {
    const celula = (host: HTMLElement, chave: string) => host.querySelector(`.ant-tabs-tabpane-active [data-celula-do-pcp="${chave}"]`) as HTMLElement
    it('chama a rota; o calendário não é mais aba (PCP e Prazos); as colunas na ordem pedida; as linhas pelo fim da produção', async () => {
        const host = await montar()
        expect(chamadas[0].url).toBe('/api/producao/pcp')
        expect(Array.from(host.querySelectorAll('.ant-tabs-tab')).map((t) => t.textContent)).toEqual(['Quadro', 'Finalizados', 'Prazos por categoria'])
        const titulos = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')).map((th) => th.querySelector('.pcp-rotulo-cheio')?.textContent ?? th.textContent)
        // 26/12/2026 (dono do produto): "Vamos trazer o nome, coluna nome, para a borda esquerda. Aí começa com os perfis. Aí aparece finalização da
        // produção e finalização da obra"
        // 26/12/2026: "Vamos remover a coluna finalização de obra"; 27/12/2026: a última, estreita, é a caixa de finalizar (✓ no cabeçalho)
        expect(titulos).toEqual(['Cliente', 'Perfil', 'Vidro', 'Ferragens', 'Finalização da produção', '✓'])
        expect(host.querySelector('[data-dia-da-semana]')).toBeNull()
        // o Cliente fixo à esquerda; as duas datas fixas à direita (a rolagem passa por baixo delas)
        const ths = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')) as HTMLElement[]
        expect(ths.map((th) => (th.classList.contains('ant-table-cell-fix-left') ? 'E' : th.classList.contains('ant-table-cell-fix-right') ? 'D' : '-'))).toEqual(['E', '-', '-', '-', 'D', 'D'])
        // os cabeçalhos todos centrados
        expect(ths.map((th) => th.style.textAlign)).toEqual(Array(6).fill('center'))
        // as linhas pelo fim da produção (sem dias nem manual: o padrão de 5 dias úteis); o cliente é a primeira célula, as duas datas as últimas
        expect(linhas(host).map((l) => l.querySelector('[data-venda-no-pcp]')?.getAttribute('data-venda-no-pcp'))).toEqual(['v3', 'v1', 'v2'])
        const celulas = Array.from(linhas(host)[0].children)
        expect(celulas[0].querySelector('[data-venda-no-pcp]')?.getAttribute('data-venda-no-pcp')).toBe('v3')
        // a penúltima: a última é a caixa de finalizar (27/12/2026)
        const fim = celulas[celulas.length - 2]
        expect(fim.querySelector('[data-fim-da-producao]')?.getAttribute('data-fim-da-producao')).toBe('2027-01-11')
        expect(fim.querySelector('[data-fim-da-producao]')?.getAttribute('data-fim-manual')).toBe('nao')
        // a produção só com dia/mês, centrada; a data da obra saiu do quadro (fica no pop-up e no PCP)
        const dataDoFim = fim.querySelector('[data-data-do-fim]') as HTMLElement
        expect(dataDoFim.textContent).toBe('11/01')
        expect([dataDoFim.style.fontSize, dataDoFim.style.fontWeight]).toEqual(['12px', '700'])
        expect((fim as HTMLElement).style.textAlign).toBe('center')
        expect(host.querySelector('.ant-tabs-tabpane-active [data-entrega-da-venda]')).toBeNull()
        // sem dias de instalação no orçamento: o "padrão 5 d" sob a data
        expect(fim.querySelector('[data-instalacao-padrao]')?.textContent).toBe('padrão 5 d')
    })
    it('as cores definidas e o texto compacto da célula', async () => {
        const host = await montar()
        expect(celula(host, 'v3/VIDRO').getAttribute('data-estado')).toBe('RECEBIDO')
        expect(celula(host, 'v3/VIDRO').getAttribute('data-cor')).toBe('#16a34a')
        expect(celula(host, 'v3/VIDRO').textContent).toBe('✓ 20/12')
        expect(celula(host, 'v1/PERFIL').getAttribute('data-estado')).toBe('COMPRADO')
        expect(celula(host, 'v1/PERFIL').getAttribute('data-cor')).toBe('#2563eb')
        expect(celula(host, 'v1/PERFIL').textContent).toBe('rec. até 04/01')
        expect(celula(host, 'v1/VIDRO').getAttribute('data-estado')).toBe('AGUARDANDO')
        expect(celula(host, 'v1/VIDRO').getAttribute('data-cor')).toBe('transparent')
        expect(celula(host, 'v1/VIDRO').style.background).toBe('transparent')
        // o estilo inteiro vem da função única: o texto e a borda (transparente nos cheios, para o tamanho não mudar)
        expect([celula(host, 'v3/VIDRO').style.color, celula(host, 'v3/VIDRO').style.border]).toEqual(['rgb(255, 255, 255)', '1px solid transparent'])
        // 26/12/2026: a legenda com os CINCO estados, cada um com o estilo da mesma função dos Pedidos
        const legenda = Array.from(host.querySelectorAll('[data-legenda-do-pcp] [data-legenda-do-estado]')) as HTMLElement[]
        expect(legenda.map((e) => [e.getAttribute('data-estado'), e.textContent])).toEqual([
            ['RECEBIDO', 'Na empresa'], ['COMPRADO', 'Comprado'], ['EPOCA_DE_COMPRAR', 'Época de comprar'], ['VENCIDO', 'Prazo vencido'], ['AGUARDANDO', 'Aguardando prazo'],
        ])
        expect(legenda.map((e) => e.style.background)).toEqual(['rgb(22, 163, 74)', 'rgb(37, 99, 235)', 'rgb(234, 179, 8)', 'rgb(220, 38, 38)', 'transparent'])
        expect(celula(host, 'v1/VIDRO').textContent).toBe('comprar até 09/01')
        expect(celula(host, 'v1/FERRAGENS').textContent).toBe('sem prazo')
        // Zeca: perfil com o limite de compra em 15/12 (vencido) e não comprado
        expect(celula(host, 'v2/PERFIL').getAttribute('data-estado')).toBe('VENCIDO')
        expect(celula(host, 'v2/PERFIL').getAttribute('data-cor')).toBe('#dc2626')
        expect(celula(host, 'v2/PERFIL').textContent).toBe('comprar até 15/12')
    })
    it('a linha fica toda verde quando todas as categorias estão na empresa; as outras dizem quantas estão', async () => {
        const host = await montar()
        const [bia, ana] = linhas(host)
        expect(bia.getAttribute('data-linha-completa')).toBe('sim')
        expect(bia.querySelector('[data-progresso]')?.textContent).toBe('Tudo na empresa')
        expect(ana.getAttribute('data-linha-completa')).toBe('nao')
        expect(ana.querySelector('[data-progresso]')?.textContent).toBe('0 de 3 na empresa')
    })
    it('o PDF (a IMPRESSÃO da tela): A4 paisagem, só a folha, sem scroll, fonte compacta, categoria abreviada, NO TEMA DA TELA; o botão "Gerar PDF" chama a impressão', async () => {
        const host = await montar()
        const regra = host.querySelector('.pcp-folha style')?.textContent ?? ''
        expect(regra).toContain('@media print')
        expect(regra).toContain('@page { size: A4 landscape; margin: 8mm; }')
        expect(regra).toContain('body * { visibility: hidden !important; }')
        expect(regra).toContain('.pcp-folha .ant-table-content, .pcp-folha .ant-table-body, .pcp-folha .pcp-rolagem { overflow: visible !important; max-height: none !important; }')
        expect(regra).toContain('font-size: 8px !important')
        expect(regra).toContain('.pcp-folha .pcp-rotulo-curto { display: inline !important; }')
        // a linha de medida do antd (a rolagem com colunas fixas) repete os títulos, oculta; na impressão ela sai
        expect(regra).toContain('.pcp-folha .ant-table-measure-row { display: none !important; }')
        // 26/12/2026: a folha começa no canto da página (nenhum ancestral posicionado a desloca para a direita)
        expect(regra).toContain('body *:has(.pcp-folha) { position: static !important; transform: none !important; overflow: visible !important; }')
        // 26/12/2026 (dono do produto): "o arquivo gerado em PDF deve seguir a mesma configuração apresentada no display" e, na correção do mesmo
        // dia, "No PDF, o fundo tem que ser BRANCO, como se fosse uma folha A4": a folha branca, o texto escuro, as bordas cinza, a zebra cinza bem
        // claro; só os chips de estado guardam a cor; o cabeçalho das colunas se repete em cada página
        expect(regra).toContain('html, body { background: #fff !important; }')
        expect(regra).toContain('.pcp-folha .ant-table, .pcp-folha .ant-table-thead > tr > th, .pcp-folha .ant-table-tbody > tr > td { background: #fff !important; color: #111827 !important; border-color: #d1d5db !important; }')
        expect(regra).toContain('.pcp-folha .ant-table-tbody > tr.pcp-linha-ofuscada > td { background: #f6f7f9 !important; }')
        expect(regra).toContain('.pcp-folha [data-estado], .pcp-folha [data-estado] * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }')
        expect(regra).toContain('.pcp-folha [data-estado="AGUARDANDO"] { color: #374151 !important; border-color: #374151 !important; }')
        expect(regra).toContain('.pcp-folha thead { display: table-header-group !important; }')
        expect(regra).toContain('.pcp-folha tr { break-inside: avoid; }')
        expect(regra).not.toContain('#0a1628')
        expect(regra).not.toContain('background: var(--bg-page) !important; -webkit-print')
        expect(host.querySelector('[data-imprimir-pcp]')?.textContent).toBe('Gerar PDF')
        const curtos = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead .pcp-rotulo-curto')).map((e) => e.textContent)
        expect(curtos).toEqual(['Perfil', 'Vidro', 'Ferr.', 'Fim prod.'])
        // durante a impressão a tabela não vira os cartões do celular (no-mobile-stack), e volta depois
        const classes: Array<string | null> = []
        const imprimir = jest.fn(() => { classes.push(host.querySelector('.ant-tabs-tabpane-active .ant-table-wrapper')?.className ?? null) })
        ;(window as unknown as { print: () => void }).print = imprimir
        expect(host.querySelector('.ant-tabs-tabpane-active .ant-table-wrapper')?.classList.contains('no-mobile-stack')).toBe(false)
        await act(async () => { (host.querySelector('[data-imprimir-pcp]') as HTMLElement).click() })
        expect(imprimir).toHaveBeenCalledTimes(1)
        expect(classes[0]).toContain('no-mobile-stack')
        expect(host.querySelector('.ant-tabs-tabpane-active .ant-table-wrapper')?.classList.contains('no-mobile-stack')).toBe(false)
        expect(host.querySelector('[data-imprimir-pcp]')?.classList.contains('pcp-nao-imprime')).toBe(true)
    })
    it('no quadro, os botões são Gerar PDF e o ✎ (alterar) do fim de cada obra; as ações de pedido moram no pop-up da célula', async () => {
        const host = await montar()
        expect(host.querySelector('.ant-tabs-tabpane-active [data-acao]')).toBeNull()
        // 29/12/2026: e o "NF-e" de cada pedido (a confecção da nota daquela venda, `nfe-pedidos.test.tsx`)
        expect(Array.from(host.querySelectorAll('.ant-tabs-tabpane-active button')).map((b) => b.textContent)).toEqual(['Gerar PDF', 'NF-e', '✎', 'NF-e', '✎', 'NF-e', '✎'])
        expect(Array.from(host.querySelectorAll('.ant-tabs-tabpane-active [data-editar-fim]')).map((b) => b.getAttribute('aria-label'))).toEqual(Array(3).fill('alterar o fim da produção'))
        // sem editar, ou sem a tabela do fim manual, o "alterar" não aparece
        resposta = { status: 200, corpo: { ...DADOS, estrutura: { ...DADOS.estrutura, fimManual: false } } }
        let h = await montar()
        expect(h.querySelector('[data-editar-fim]')).toBeNull()
        resposta = { status: 200, corpo: { ...DADOS, podeEditar: false } }
        h = await montar()
        expect(h.querySelector('[data-editar-fim]')).toBeNull()
    })
    it('sem obra e sem a estrutura: a folha existe, vazia, com o aviso do servidor; a falha da rota aparece com a frase dela', async () => {
        resposta = { status: 200, corpo: { ...DADOS, obras: [], pedidos: [], estrutura: { previsao: false, prazos: false, cotacao: false, pedidos: true }, avisos: ['A estrutura do PCP ainda não foi aplicada no banco'] } }
        let host = await montar()
        expect(host.querySelector('[data-folha-do-pcp]')).not.toBeNull()
        expect(host.textContent).toContain('Nenhuma venda efetivada com previsão de entrega ainda.')
        expect(host.querySelector('[data-aviso-do-pcp]')?.textContent).toContain('A estrutura do PCP ainda não foi aplicada no banco')
        resposta = { status: 403, corpo: { error: 'Sem permissão para ver o PCP.' } }
        host = await montar()
        expect(host.textContent).toContain('Sem permissão para ver o PCP.')
    })
    it('rotuloDaTela: a palavra de mais de 10 letras vira as 6 primeiras e um ponto; as outras ficam inteiras', () => {
        expect(['Acabamentos', 'Persianas', 'Reforço metálico', 'Portão de garagem', 'Acessórios', 'Ferragens'].map(rotuloDaTela))
            .toEqual(['Acabam.', 'Persianas', 'Reforço metálico', 'Portão de garagem', 'Acessórios', 'Ferragens'])
    })
    it('abreviarCategoria: até 6 letras fica; senão as 4 primeiras da primeira palavra', () => {
        expect(['Perfil', 'Vidro', 'Persianas', 'Reforço metálico', 'Acessórios', 'Acabamentos', 'Vedação', 'Porta', 'Marco', 'Adicional', 'Ferragens'].map(abreviarCategoria))
            .toEqual(['Perfil', 'Vidro', 'Pers.', 'Refo.', 'Aces.', 'Acab.', 'Veda.', 'Porta', 'Marco', 'Adic.', 'Ferr.'])
    })
})

describe('a página sem o módulo', () => {
    // 26/12/2026 (dono do produto): "aonde está hoje PCP, nós vamos trocar para pedidos" — o quadro se chama Pedidos, com o módulo orders
    it('o quadro se chama Pedidos; a primeira aba é o Quadro, e a legenda diz Pedidos', async () => {
        const host = await montar()
        expect(host.querySelector('[data-titulo-da-pagina]')?.getAttribute('data-titulo-da-pagina')).toBe('Pedidos')
        expect(host.querySelector('[data-legenda-do-pcp] strong')?.textContent).toMatch(/^Pedidos — /)
    })
    it('sem ver os pedidos (módulo orders), a página não chama a rota e diz que não há acesso', async () => {
        PODE_VER = false
        const host = await montar()
        expect(host.textContent).toContain('Você não tem acesso a este módulo.')
        expect(chamadas).toEqual([])
    })
})

describe('os prazos por categoria', () => {
    async function abrirPrazos() {
        const host = await montar()
        const aba = Array.from(host.querySelectorAll('.ant-tabs-tab')).find((t) => t.textContent === 'Prazos por categoria') as HTMLElement
        await act(async () => { aba.querySelector('.ant-tabs-tab-btn')!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
        return host
    }
    const entrada = (host: HTMLElement, campo: string) => host.querySelector(`[data-campo="${campo}"] input, input[data-campo="${campo}"]`) as HTMLInputElement
    it('as categorias do catálogo com os dias gravados; vazio é "prazo não configurado"', async () => {
        const host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').value).toBe('25')
        expect(entrada(host, 'VIDRO.diasPreparo').value).toBe('5')
        expect(entrada(host, 'PERFIL.diasPreparo').value).toBe('')
        expect(entrada(host, 'FERRAGENS.diasCompra').getAttribute('placeholder')).toBe('prazo não configurado')
        // sem mudança, o salvar fica desligado
        expect((host.querySelector('[data-gravar-prazos]') as HTMLButtonElement).disabled).toBe(true)
    })
    // 24/12/2026: "A primeira coluna deve ser preparo [...] Depois vai vir o recebimento. E por último, a compra"
    it('as colunas na linha construtiva: Preparo, Recebimento, Compra — e os campos de cada linha na mesma ordem', async () => {
        const host = await abrirPrazos()
        const titulos = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')).map((th) => th.textContent)
        expect(titulos).toEqual(['Categoria (coluna do calendário)', 'Preparo (dias antes do fim da produção, opcional)', 'Recebimento (dias antes do fim da produção)', 'Compra (dias antes do fim da produção)', 'Cotação (dias antes do limite de compra)'])
        const vidro = Array.from(host.querySelectorAll('[data-campo^="VIDRO."]')).map((e) => e.getAttribute('data-campo'))
        expect(vidro.filter((v, i, a) => a.indexOf(v) === i)).toEqual(['VIDRO.diasPreparo', 'VIDRO.diasRecebimento', 'VIDRO.diasCompra', 'VIDRO.diasCotacao'])
        expect(entrada(host, 'VIDRO.diasCotacao').value).toBe('5')
    })
    it('mudar um campo e salvar manda SÓ a categoria mudada, com os três campos; a recusa do servidor aparece', async () => {
        const host = await abrirPrazos()
        const inp = entrada(host, 'FERRAGENS.diasCompra')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
        await act(async () => { setter.call(inp, '20'); inp.dispatchEvent(new Event('input', { bubbles: true })) })
        await act(async () => { inp.dispatchEvent(new Event('blur', { bubbles: true })) })
        respostaDoPut = { status: 400, corpo: { error: 'FERRAGENS: recusado pelo servidor' } }
        const botao = host.querySelector('[data-gravar-prazos]') as HTMLButtonElement
        expect(botao.disabled).toBe(false)
        await act(async () => { botao.click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        const put = chamadas.find((c) => c.init?.method === 'PUT')!
        expect(put.url).toBe('/api/producao/pcp/prazos')
        expect(JSON.parse(put.init!.body!)).toEqual({ prazos: [{ categoria: 'FERRAGENS', diasCompra: 20, diasRecebimento: null, diasPreparo: null, diasCotacao: null }] })
        expect(host.querySelector('[data-erro-dos-prazos]')?.textContent).toContain('FERRAGENS: recusado pelo servidor')
    })
    it('sem a estrutura, ou sem editar, os campos e o salvar ficam travados', async () => {
        resposta = { status: 200, corpo: { ...DADOS, estrutura: { previsao: true, prazos: false, cotacao: false, pedidos: true } } }
        let host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').disabled).toBe(true)
        // sem só a coluna da cotação: os outros campos editam, a cotação não
        resposta = { status: 200, corpo: { ...DADOS, estrutura: { previsao: true, prazos: true, cotacao: false, pedidos: true } } }
        host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').disabled).toBe(false)
        expect(entrada(host, 'VIDRO.diasCotacao').disabled).toBe(true)
        resposta = { status: 200, corpo: { ...DADOS, podeEditar: false } }
        host = await abrirPrazos()
        expect(entrada(host, 'VIDRO.diasCompra').disabled).toBe(true)
        expect(host.textContent).toContain('Você pode ver os prazos, mas não editá-los')
    })
})

// 26/12/2026 (dono do produto): "Uma obra pode conter PVC e alumínio ao mesmo tempo. Clicando na célula de Perfis daquele cliente, abre um pop-up
// com as opções 'Perfis de PVC' e 'Perfis de alumínio' [...] Deve apresentar como um relatório de cada categoria"
describe('o relatório da categoria, por família, a partir da célula', () => {
    const COM_LISTA = (() => {
        const obras = [{ vendaId: 'v4', codigoDaVenda: 'VD-4', cliente: 'Joãozinho', entrega: '2027-04-15', diasInstalacao: 5 as number | null, categoriasComMaterial: ['PERFIL'] as string[] | null, portasSemTipo: [] as string[], fimProducaoManual: null as string | null, adicional: null as ItemAdicional | null, itens: [] as ObraDoPcp['itens'] }]
        return { ...DADOS, obras, pedidos: montarPedidos(obras, DADOS.colunas, DADOS.prazos, [], '2026-12-24') }
    })()
    beforeEach(() => {
        resposta = { status: 200, corpo: COM_LISTA }
        respostaDosMateriais = {
            materiais: [mat('SF92/WOLFF', 'PVC', 'IA-1'), mat('SF93/WOLFF', 'PVC', 'IA-1'), mat('VZ101/VEZA', 'ALUMINIO', 'IA-2'), mat('X9', null, 'IA-3')],
            itensSemCalculo: [], semCategoria: [], familias: [{ chave: 'PVC', rotulo: 'PVC Wolff' }, { chave: 'ALUMINIO', rotulo: 'Alumínio VEZA' }],
        }
    })
    const celula = (host: HTMLElement, chave: string) => host.querySelector(`.ant-tabs-tabpane-active [data-celula-do-pcp="${chave}"]`) as HTMLElement
    it('a categoria que a obra não usa é "—", sem cor e sem clique; a que usa tem a cor do estado', async () => {
        const host = await montar()
        for (const cat of ['VIDRO', 'FERRAGENS']) {
            expect(celula(host, `v4/${cat}`).textContent).toBe('—')
            expect(celula(host, `v4/${cat}`).hasAttribute('data-nao-se-aplica')).toBe(true)
            expect(celula(host, `v4/${cat}`).getAttribute('data-estado')).toBeNull()
        }
        expect(celula(host, 'v4/PERFIL').getAttribute('data-estado')).toBe('AGUARDANDO')
        // fora da conta: 0 de 1 na empresa (só o perfil se aplica)
        expect(host.querySelector('[data-venda-no-pcp="v4"] [data-progresso]')?.textContent).toBe('0 de 1 na empresa')
    })
    it('clicar no Perfil abre o pop-up: as famílias com a contagem ("Sem família" nomeada, por último) e "Todas as famílias"; cada uma, o seu relatório', async () => {
        const host = await montar()
        await act(async () => { celula(host, 'v4/PERFIL').click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(chamadas.some((c) => c.url === '/api/compras/pedidos/materiais?venda=v4&categoria=PERFIL')).toBe(true)
        // o pop-up abre ENXUTO: sem a tabela; o relatório da tela vem pelo "Ver consolidado"
        expect(document.querySelector('[data-relatorio-da-categoria="v4/PERFIL"]')).toBeNull()
        await verConsolidado('v4/PERFIL')
        const rel = document.querySelector('[data-relatorio-da-categoria="v4/PERFIL"]') as HTMLElement
        expect(rel.querySelector('[data-titulo-do-relatorio]')?.textContent).toBe('Perfil — Joãozinho · VD-4 · finalização da obra 15/04/2027')
        expect(Array.from(rel.querySelectorAll('[data-familia-da-categoria]')).map((b) => [b.getAttribute('data-familia-da-categoria'), b.textContent])).toEqual([
            ['PVC', 'Perfil de PVC Wolff (2)'], ['ALUMINIO', 'Perfil de Alumínio VEZA (1)'], ['SEM_FAMILIA', 'Perfil sem família (1)'], ['TODAS', 'Todas as famílias (4)'],
        ])
        // com mais de uma família, a pessoa escolhe
        expect(rel.querySelector('[data-escolha-a-familia]')).not.toBeNull()
        expect(rel.querySelector('[data-tabela-do-relatorio]')).toBeNull()
        await act(async () => { (rel.querySelector('[data-familia-da-categoria="PVC"]') as HTMLElement).click() })
        expect(Array.from(rel.querySelectorAll('[data-material-do-relatorio]')).map((t) => t.getAttribute('data-material-do-relatorio'))).toEqual(['SF92/WOLFF', 'SF93/WOLFF'])
        expect((rel.querySelector('[data-material-do-relatorio="SF92/WOLFF"]') as HTMLElement).textContent).toBe('SF92SF92/WOLFFpeça SF92/WOLFF2,5mPVC WolffIA-1')
        await act(async () => { (rel.querySelector('[data-familia-da-categoria="ALUMINIO"]') as HTMLElement).click() })
        expect(Array.from(rel.querySelectorAll('[data-material-do-relatorio]')).map((t) => t.getAttribute('data-material-do-relatorio'))).toEqual(['VZ101/VEZA'])
        await act(async () => { (rel.querySelector('[data-familia-da-categoria="TODAS"]') as HTMLElement).click() })
        expect(Array.from(rel.querySelectorAll('[data-material-do-relatorio]')).map((t) => t.getAttribute('data-material-do-relatorio'))).toEqual(['SF92/WOLFF', 'SF93/WOLFF', 'VZ101/VEZA', 'X9'])
        // 26/12/2026: o "Imprimir" saiu — o arquivo é o PDF dos Relatórios I.A. ("Acessar PDF"); o consolidado é só da tela
        expect(rel.querySelector('[data-imprimir-relatorio]')).toBeNull()
        expect(rel.textContent).not.toContain('Imprimir')
    })
    it('com UMA família só, o relatório já abre nela', async () => {
        respostaDosMateriais = { materiais: [mat('SF92/WOLFF', 'PVC', 'IA-1')], itensSemCalculo: [], semCategoria: [], familias: [{ chave: 'PVC', rotulo: 'PVC Wolff' }] }
        const host = await montar()
        await act(async () => { celula(host, 'v4/PERFIL').click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        await verConsolidado('v4/PERFIL')
        const rel = document.querySelector('[data-relatorio-da-categoria="v4/PERFIL"]') as HTMLElement
        expect(rel.querySelector('[data-familia-da-categoria="TODAS"]')).toBeNull()
        expect(Array.from(rel.querySelectorAll('[data-material-do-relatorio]')).map((t) => t.getAttribute('data-material-do-relatorio'))).toEqual(['SF92/WOLFF'])
    })
})

const digitar = async (inp: HTMLInputElement, valor: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => { setter.call(inp, valor); inp.dispatchEvent(new Event('input', { bubbles: true })) })
}
const esperar = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
const comFim = (fins: Record<string, string>) => {
    const obras = DADOS.obras.map((o) => ({ ...o, fimProducaoManual: fins[o.vendaId] ?? null }))
    return { ...DADOS, obras, pedidos: montarPedidos(obras, DADOS.colunas, DADOS.prazos, [], '2026-12-24') }
}

// 26/12/2026 (dono do produto): "a última linha vai informar a data de entrega da produção. E essa data pode ser alterada manualmente."
// 26/12/2026 (dono do produto): "todas as colunas de categoria com a mesma largura [...] os botões de estado com o mesmo tamanho [...] ao
// imprimir, a tabela inteira cabe numa folha A4 paisagem"
describe('as larguras: categorias iguais, o botão de estado de tamanho fixo, e a soma cabe no A4 paisagem', () => {
    it('a largura da categoria divide a sobra da folha igual; a soma nunca passa de 1.062 px, com 3, 11 ou 20 categorias', () => {
        // 26/12/2026: sem a coluna Finalização da obra, fora das categorias ficam o Cliente (150) e a Finalização da produção (64)
        const direita = LARGURA_DA_DIREITA.fim + LARGURA_DA_DIREITA.cliente
        expect([LARGURA_UTIL_DO_A4_PAISAGEM, direita]).toEqual([1062, 214])
        // 12 = o catálogo (11) com a Porta em três e o Marco dentro de Portas internas: 70 px cada
        expect([3, 11, 12, 20].map(larguraDaCategoria)).toEqual([282, 77, 70, 42])
        for (const n of [3, 11, 12, 13, 20]) {
            expect(n * larguraDaCategoria(n) + direita).toBeLessThanOrEqual(1062)
            expect((n * (larguraDaCategoria(n) + 1)) + direita).toBeGreaterThan(1062)
        }
    })
    it('na tela: as colunas de categoria têm a mesma largura; todo botão de estado tem a mesma largura e altura, centrado', async () => {
        const host = await montar()
        const cols = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-content colgroup col, .ant-tabs-tabpane-active .ant-table-header colgroup col')) as HTMLElement[]
        const larguras = cols.map((c) => c.style.width).filter(Boolean)
        // o Cliente (150 px, à esquerda), 3 categorias (282 px cada) e a Finalização da produção (64 px)
        expect(larguras.slice(0, 5)).toEqual(['150px', '282px', '282px', '282px', '64px'])
        const botoes = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active [data-celula-do-pcp][data-estado]')) as HTMLElement[]
        expect(botoes.length).toBe(9)
        expect(new Set(botoes.map((b) => `${b.style.width}×${b.style.height}`))).toEqual(new Set(['276px×26px']))
        expect(new Set(botoes.map((b) => [b.style.textAlign, b.style.alignItems, b.style.overflow, b.style.textOverflow, b.style.fontSize].join(' ')))).toEqual(new Set(['center center hidden ellipsis 10px']))
        expect(tamanhoDoEstado(12)).toMatchObject({ width: 64, height: 26 })
    })
})

describe('o fim da produção manual no quadro', () => {
    it('o fim manual marca "manual", muda os limites da obra e a ordem das linhas (pelo fim da produção)', async () => {
        // Zeca (v2) entrega 10/02 como Ana, mas com o fim manual em 05/01 passa para a primeira linha; o perfil compra 50 dias antes de 05/01
        resposta = { status: 200, corpo: comFim({ v2: '2027-01-05' }) }
        const host = await montar()
        expect(linhas(host).map((l) => l.querySelector('[data-venda-no-pcp]')?.getAttribute('data-venda-no-pcp'))).toEqual(['v2', 'v3', 'v1'])
        const fim = host.querySelector('[data-venda-no-pcp="v2"]')!.closest('tr')!.querySelector('[data-fim-da-producao]') as HTMLElement
        expect([fim.getAttribute('data-fim-da-producao'), fim.getAttribute('data-fim-manual'), fim.querySelector('[data-marca-manual]')?.textContent]).toEqual(['2027-01-05', 'sim', 'manual'])
        expect(fim.getAttribute('title')).toBe('Manual (o calculado é 03/02/2027)')
        expect((host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v2/PERFIL"]') as HTMLElement).textContent).toBe('comprar até 16/11')
        // o resumo das compras (o calendário) e o pop-up da célula contam do mesmo fim manual
        const resumoManual = host.querySelector('[data-resumo-do-pcp]')?.textContent
        await act(async () => { (host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v2/PERFIL"]') as HTMLElement).click() })
        await esperar()
        expect(document.querySelector('[data-popup-da-celula="v2/PERFIL"]')?.textContent).toContain('Comprar até 16/11/2026 · Receber até 06/12/2026 · Fim da produção 05/01/2027 (manual) · Finalização da obra 10/02/2027')
        // sem o manual, a mesma obra compra até 15/12 (50 dias antes de 03/02)
        resposta = { status: 200, corpo: DADOS }
        const h = await montar()
        expect((h.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v2/PERFIL"]') as HTMLElement).textContent).toBe('comprar até 15/12')
        expect(h.querySelector('[data-venda-no-pcp="v2"]')!.closest('tr')!.querySelector('[data-marca-manual]')).toBeNull()
        // com o fim manual de Zeca em 05/01, o recebimento do perfil (06/12) também venceu: 5 compras e 2 recebimentos vencidos, contra 4 e 1
        expect([resumoManual, h.querySelector('[data-resumo-do-pcp]')?.textContent]).toEqual([
            '· compras vencidas 5, hoje 0, próximos 7 dias 0 · recebimentos vencidos 2', '· compras vencidas 4, hoje 0, próximos 7 dias 0 · recebimentos vencidos 1',
        ])
    })
    it('"alterar" abre o pop-up com o calculado; gravar manda { vendaId, data } à rota e relê; a recusa do servidor aparece nomeada', async () => {
        const host = await montar()
        await act(async () => { (host.querySelector('[data-editar-fim="v1"]') as HTMLElement).click() })
        const pop = document.querySelector('[data-editar-fim-da-obra="v1"]') as HTMLElement
        expect(pop.textContent).toContain('Calculado: 03/02/2027 (finalização da obra 10/02/2027 − 5 dias úteis de instalação, o padrão: o orçamento não os informa)')
        expect(pop.querySelector('[data-voltar-calculada]')).toBeNull()
        const inp = pop.querySelector('input[data-campo-fim]') as HTMLInputElement
        expect(inp.value).toBe('2027-02-03')
        // a recusa (depois do término da instalação) vem do servidor e fica no pop-up
        respostaDoPut = { status: 400, corpo: { error: 'O fim da produção (11/02/2027) não pode cair depois da finalização da obra (10/02/2027).' } }
        await digitar(inp, '2027-02-11')
        await act(async () => { (pop.querySelector('[data-gravar-fim]') as HTMLElement).click() })
        await esperar()
        let put = chamadas.filter((c) => c.init?.method === 'PUT').at(-1)!
        expect([put.url, JSON.parse(put.init!.body!)]).toEqual(['/api/producao/pcp/fim-da-producao', { vendaId: 'v1', data: '2027-02-11' }])
        expect(pop.querySelector('[data-erro-do-fim]')?.textContent).toBe('O fim da produção (11/02/2027) não pode cair depois da finalização da obra (10/02/2027).')
        // a gravação aceita: relê a rota e fecha o pop-up
        respostaDoPut = { status: 200, corpo: { vendaId: 'v1', fimProducaoManual: '2027-01-30' } }
        resposta = { status: 200, corpo: comFim({ v1: '2027-01-30' }) }
        await digitar(inp, '2027-01-30')
        const leiturasAntes = chamadas.filter((c) => c.url === '/api/producao/pcp').length
        await act(async () => { (pop.querySelector('[data-gravar-fim]') as HTMLElement).click() })
        await esperar()
        put = chamadas.filter((c) => c.init?.method === 'PUT').at(-1)!
        expect(JSON.parse(put.init!.body!)).toEqual({ vendaId: 'v1', data: '2027-01-30' })
        expect(chamadas.filter((c) => c.url === '/api/producao/pcp').length).toBe(leiturasAntes + 1)
        expect(document.querySelector('[data-editar-fim-da-obra="v1"]')).toBeNull()
        expect(host.querySelector('[data-venda-no-pcp="v1"]')!.closest('tr')!.querySelector('[data-fim-manual]')?.getAttribute('data-fim-manual')).toBe('sim')
    })
    it('a obra com o fim manual oferece a VOLTA À CALCULADA, que manda data nula', async () => {
        resposta = { status: 200, corpo: comFim({ v1: '2027-01-30' }) }
        const host = await montar()
        await act(async () => { (host.querySelector('[data-editar-fim="v1"]') as HTMLElement).click() })
        const pop = document.querySelector('[data-editar-fim-da-obra="v1"]') as HTMLElement
        expect(pop.textContent).toContain('Agora vale: 30/01/2027 (manual)')
        const voltar = pop.querySelector('[data-voltar-calculada]') as HTMLElement
        expect(voltar.textContent).toBe('Voltar à calculada (03/02/2027)')
        respostaDoPut = { status: 200, corpo: { vendaId: 'v1', fimProducaoManual: null } }
        resposta = { status: 200, corpo: DADOS }
        await act(async () => { voltar.click() })
        await esperar()
        const put = chamadas.filter((c) => c.init?.method === 'PUT').at(-1)!
        expect([put.url, JSON.parse(put.init!.body!)]).toEqual(['/api/producao/pcp/fim-da-producao', { vendaId: 'v1', data: null }])
        expect(host.querySelector('[data-venda-no-pcp="v1"]')!.closest('tr')!.querySelector('[data-fim-manual]')?.getAttribute('data-fim-manual')).toBe('nao')
    })
})

// 26/12/2026 (dono do produto): "nesses botões ali que aparece o agendado para comprar, comprado ou atrasado, se eu clicar neles, vai abrir o
// pop-up com as opções [...] de qual família" — e as ações Comprado/Recebido ficam dentro do pop-up
describe('a célula de estado é um botão: o pop-up com as ações e as famílias', () => {
    it('a célula é role=button; o pop-up traz o estado, as datas, o Comprado (grava pela rota dos pedidos e relê) e o relatório da categoria', async () => {
        const host = await montar()
        const cel = host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/VIDRO"]') as HTMLElement
        expect([cel.getAttribute('role'), cel.getAttribute('tabindex')]).toEqual(['button', '0'])
        await act(async () => { cel.click() })
        await esperar()
        const pop = document.querySelector('[data-popup-da-celula="v1/VIDRO"]') as HTMLElement
        expect(pop.querySelector('[data-painel-da-categoria="v1/VIDRO"] [data-status]')?.textContent).toBe('Não comprado')
        expect(pop.textContent).toContain('Comprar até 09/01/2027 · Receber até 24/01/2027 · Fim da produção 03/02/2027 · Finalização da obra 10/02/2027')
        // ENXUTO (26/12/2026): o estado, as datas e as ações; os PDFs e o "Ver consolidado" abaixo; a tabela não abre direto
        expect(pop.querySelector('[data-relatorio-da-categoria]')).toBeNull()
        expect(pop.querySelector('[data-pdfs-da-categoria="v1/VIDRO"] [data-ver-consolidado]')).not.toBeNull()
        expect(pop.querySelector('[data-abrir-materiais]')).toBeNull()
        expect(Array.from(pop.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['COMPRAR'])
        respostaDoPut = { status: 200, corpo: { estado: { status: 'COMPRADO', compradoEm: '2026-12-24', recebidoEm: null } } }
        resposta = { status: 200, corpo: { ...DADOS, pedidos: montarPedidos(DADOS.obras, DADOS.colunas, DADOS.prazos, [
            { vendaId: 'v1', categoria: 'VIDRO', status: 'COMPRADO', compradoEm: '2026-12-24', recebidoEm: null },
        ], '2026-12-24') } }
        await act(async () => { (pop.querySelector('[data-acao="COMPRAR"]') as HTMLElement).click() })
        await esperar()
        const put = chamadas.filter((c) => c.init?.method === 'PUT').at(-1)!
        expect(put.url).toBe('/api/compras/pedidos')
        expect(JSON.parse(put.init!.body!)).toMatchObject({ vendaId: 'v1', categoria: 'VIDRO', acao: 'COMPRAR' })
        // relido: o pop-up mostra o estado novo e oferece Recebido e Reabrir; a célula ficou azul
        const pop2 = document.querySelector('[data-popup-da-celula="v1/VIDRO"]') as HTMLElement
        expect(pop2.querySelector('[data-status]')?.textContent).toBe('Comprado em 24/12/2026')
        expect(Array.from(pop2.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['RECEBER', 'REABRIR'])
        expect(host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/VIDRO"]')?.getAttribute('data-estado')).toBe('COMPRADO')
    })
    it('a recusa da ação aparece no pop-up; sem editar, o pop-up abre só com o estado e o relatório', async () => {
        const host = await montar()
        await act(async () => { (host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/VIDRO"]') as HTMLElement).click() })
        await esperar()
        respostaDoPut = { status: 403, corpo: { error: 'Sem permissão para marcar o material (editar o PCP ou os Pedidos).' } }
        await act(async () => { (document.querySelector('[data-popup-da-celula="v1/VIDRO"] [data-acao="COMPRAR"]') as HTMLElement).click() })
        await esperar()
        expect(document.querySelector('[data-popup-da-celula="v1/VIDRO"] [data-erro-da-acao]')?.textContent).toBe('Sem permissão para marcar o material (editar o PCP ou os Pedidos).')
        resposta = { status: 200, corpo: { ...DADOS, podeEditar: false } }
        const h = await montar()
        await act(async () => { (h.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/PERFIL"]') as HTMLElement).click() })
        await esperar()
        const pops = document.querySelectorAll('[data-popup-da-celula="v1/PERFIL"]')
        const pop = pops[pops.length - 1] as HTMLElement
        expect(pop.querySelector('[data-acao]')).toBeNull()
        expect(pop.querySelector('[data-pdfs-da-categoria="v1/PERFIL"]')).not.toBeNull()
    })
})

// 26/12/2026 (dono do produto): "clico na coluna do Vidro do cliente 1 e tenho acesso a TODOS os relatórios de vidro desse pedido. O cliente é o
// pedido, que é o agrupamento dos orçamentos [...] de vários levantamentos e precificações"
describe('o pedido agrupa as precificações: consolidado para compra e por precificação', () => {
    const m = (codigo: string, quantidade: number, origem: string, familia: string | null = 'PVC', unidade: 'm' | 'un' | 'm²' = 'm', produto: string | null = null) =>
        ({ referencia: null as string | null, codigo, descricao: `d ${codigo}`, unidade, quantidade, custo_bruto: null as number | null, custo_liquido: null as number | null, origem, familia, produto })
    it('o MESMO código cru na mesma unidade soma entre as precificações, com a parcela de cada uma; a mesma precificação repetida soma na parcela', () => {
        const c = consolidarParaCompra([m('VD-LAM8', 7.8, 'IA-1', 'PVC', 'm²'), m('VD-LAM8', 2.4, 'IA-2', 'ALUMINIO', 'm²'), m('VD-LAM8', 1.6, 'IA-3', 'PVC', 'm²'), m('VD-LAM8', 0.1, 'IA-1', 'PVC', 'm²')])
        expect(c).toEqual([{
            codigo: 'VD-LAM8', referencia: null, descricao: 'd VD-LAM8', unidade: 'm²', quantidade: 11.9, parte: null, familias: ['PVC', 'ALUMINIO'],
            parcelas: [{ origem: 'IA-1', quantidade: 7.9 }, { origem: 'IA-2', quantidade: 2.4 }, { origem: 'IA-3', quantidade: 1.6 }],
        }])
    })
    it('códigos diferentes NÃO se juntam — nem o zero à esquerda, nem a caixa, nem o espaço, nem a mesma descrição; a unidade diferente também separa', () => {
        const c = consolidarParaCompra([
            m('DP-017', 1, 'IA-1'), m('DP-17', 2, 'IA-2'), m('SF92/WOLFF', 3, 'IA-1'), m('sf92/wolff', 4, 'IA-2'), m('SF92/WOLFF ', 5, 'IA-2'),
            m('FC10', 6, 'IA-1', 'PVC', 'un'), m('FC10', 7, 'IA-2', 'PVC', 'm'),
        ])
        expect(c.map((x) => [x.codigo, x.unidade, x.quantidade, x.parcelas.length])).toEqual([
            ['DP-017', 'm', 1, 1], ['DP-17', 'm', 2, 1], ['SF92/WOLFF', 'm', 3, 1], ['sf92/wolff', 'm', 4, 1], ['SF92/WOLFF ', 'm', 5, 1], ['FC10', 'un', 6, 1], ['FC10', 'm', 7, 1],
        ])
    })
    it('por precificação: um bloco por origem, pelo número, com o produto da venda', () => {
        const b = porPrecificacao([m('A', 1, 'IA-10', 'PVC', 'm', '44-PVC'), m('B', 1, 'IA-9', 'ALUMINIO', 'm', '43-ALU'), m('C', 1, 'IA-10', 'PVC', 'm', '44-PVC'), m('D', 1, 'manual')])
        // pelo número (IA-9 antes de IA-10, não pela ordem do texto); a origem fora da forma por último
        expect(b.map((x) => [x.origem, x.produto, x.materiais.map((y) => y.codigo)])).toEqual([['IA-9', '43-ALU', ['B']], ['IA-10', '44-PVC', ['A', 'C']], ['manual', null, ['D']]])
    })
    it('na tela: o Vidro de um pedido com três precificações — consolidado soma o laminado (11,8 m²), por precificação mostra os blocos; o item manual à parte', async () => {
        const vidro = [
            m('VD-LAM8', 7.8, 'IA-901', 'PVC', 'm²', '41-PVC — sala'), m('VD-TEMP10', 5.1, 'IA-902', 'ALUMINIO', 'm²', '43-ALU — fachada'),
            m('VD-LAM8', 2.4, 'IA-902', 'ALUMINIO', 'm²', '43-ALU — fachada'), m('VD-LAM8', 1.6, 'IA-903', 'PVC', 'm²', '44-PVC — cozinha'),
        ]
        respostaDosMateriais = { materiais: vidro, itensSemCalculo: ['Instalação e arremates (produto manual)'], semCategoria: [], familias: [{ chave: 'PVC', rotulo: 'PVC Wolff' }, { chave: 'ALUMINIO', rotulo: 'Alumínio VEZA' }] }
        const host = await montar()
        await act(async () => { (host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/VIDRO"]') as HTMLElement).click() })
        await esperar()
        await verConsolidado('v1/VIDRO')
        const rel = document.querySelector('[data-relatorio-da-categoria="v1/VIDRO"]') as HTMLElement
        expect(Array.from(rel.querySelectorAll('[data-familia-da-categoria]')).map((b) => b.textContent)).toEqual(['Vidro de PVC Wolff (2)', 'Vidro de Alumínio VEZA (2)', 'Todas as famílias (4)'])
        await act(async () => { (rel.querySelector('[data-familia-da-categoria="TODAS"]') as HTMLElement).click() })
        // CONSOLIDADO (o padrão): o laminado somado nas três, com as parcelas (pelo número da precificação); o temperado sozinho
        expect(rel.querySelector('[data-tabela-do-relatorio]')?.getAttribute('data-visao')).toBe('CONSOLIDADO')
        const linhas = Array.from(rel.querySelectorAll('[data-material-do-relatorio]')) as HTMLElement[]
        expect(linhas.map((l) => [l.getAttribute('data-material-do-relatorio'), l.querySelector('[data-quantidade-consolidada]')?.textContent, l.querySelector('[data-parcelas]')?.textContent])).toEqual([
            ['VD-LAM8', '11,8', 'IA-901 (7,8) + IA-902 (2,4) + IA-903 (1,6)'], ['VD-TEMP10', '5,1', 'IA-902'],
        ])
        expect(linhas[0].textContent).toContain('PVC Wolff, Alumínio VEZA')
        // no PVC só: o laminado da sala e da cozinha (9,4)
        await act(async () => { (rel.querySelector('[data-familia-da-categoria="PVC"]') as HTMLElement).click() })
        expect(Array.from(rel.querySelectorAll('[data-quantidade-consolidada]')).map((e) => e.textContent)).toEqual(['9,4'])
        // POR PRECIFICAÇÃO: um bloco por IA, com o produto e a contagem
        await act(async () => { (rel.querySelector('[data-familia-da-categoria="TODAS"]') as HTMLElement).click() })
        await act(async () => { (rel.querySelector('[data-visao-do-relatorio="POR_PRECIFICACAO"]') as HTMLElement).click() })
        expect(Array.from(rel.querySelectorAll('[data-bloco-da-precificacao]')).map((b) => [b.querySelector('[data-cabeca-do-bloco]')?.textContent, Array.from(b.querySelectorAll('[data-material-do-relatorio]')).map((x) => x.getAttribute('data-material-do-relatorio'))])).toEqual([
            ['IA-901 · 41-PVC — sala — 1 material(is)', ['VD-LAM8']],
            ['IA-902 · 43-ALU — fachada — 2 material(is)', ['VD-TEMP10', 'VD-LAM8']],
            ['IA-903 · 44-PVC — cozinha — 1 material(is)', ['VD-LAM8']],
        ])
        expect(rel.querySelector('[data-itens-sem-calculo]')?.textContent).toBe('Itens da venda sem lista de materiais (produto manual, não é precificação I.A.), fora deste relatório: Instalação e arremates (produto manual).')
    })
})

// 26/12/2026 (dono do produto): "que exista um espaçamento de linha confortável entre cada cliente [...] uma linha permanece na mesma tonalidade
// e a outra fica um pouquinho mais ofuscada [...] a gente consegue bater o olho e correr horizontalmente"
describe('as linhas: altura confortável e igual, a zebra pelo tema, e a data no centro', () => {
    it('a zebra alterna as classes das linhas; na tela, a cor do tema (var(--bg-page)); no PDF, um cinza bem claro na folha branca; a altura é a mesma', async () => {
        const host = await montar()
        expect(linhas(host).map((l) => l.className.split(' ').find((c) => c.startsWith('pcp-linha-')))).toEqual(['pcp-linha-clara', 'pcp-linha-ofuscada', 'pcp-linha-clara'])
        const regra = host.querySelector('.pcp-folha style')?.textContent ?? ''
        // a zebra escura só na TELA: fora do @media screen ela venceria a da folha branca (mesma especificidade, depois na folha de estilo)
        expect(regra).toContain('@media screen {\n  /* a ZEBRA')
        expect(regra.match(/tr\.pcp-linha-ofuscada > td \{ background:[^}]*\}/g)).toEqual(['tr.pcp-linha-ofuscada > td { background: #f6f7f9 !important; }', 'tr.pcp-linha-ofuscada > td { background: var(--bg-page) !important; }'])
        expect(regra).toContain(`.pcp-folha .ant-table-tbody > tr > td { height: ${ALTURA_DA_LINHA_DO_QUADRO}px; }`)
        expect(ALTURA_DA_LINHA_DO_QUADRO).toBe(48)
        // 26/12/2026: nenhuma palavra do cabeçalho quebra no meio — sem caixa alta forçada nem espaçamento, e a quebra só entre palavras
        expect(regra).toContain('.pcp-folha .ant-table-thead > tr > th { font-size: 10px; line-height: 12px; text-align: center !important; text-transform: none !important;')
        expect(regra).toContain('letter-spacing: 0 !important; word-break: normal !important; overflow-wrap: normal !important; hyphens: none !important; }')
        const palavras = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead [data-palavra-do-cabecalho]')) as HTMLElement[]
        expect(palavras.filter((p) => !p.closest('.pcp-rotulo-curto')).map((p) => p.textContent)).toEqual(['Cliente', 'Perfil', 'Vidro', 'Ferragens', 'Finalização', 'da', 'produção'])
        expect(palavras.every((p) => p.style.whiteSpace === 'nowrap')).toBe(true)
        // a Finalização da produção é a penúltima (27/12/2026: a última, estreita, é a caixa de finalizar)
        const ths = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th'))
        expect(ths.at(-2)?.querySelector('span[title]')?.getAttribute('title')).toBe('Finalização da produção')
        // na coluna estreita da tela, o rótulo curto (inteiro): a regra de contêiner troca o cheio pelo curto abaixo de 66 px
        expect(regra).toContain('@container (max-width: 66px) { .pcp-folha .pcp-rotulo-cheio { display: none; } .pcp-folha .pcp-rotulo-curto { display: inline; } }')
    })
    it('o ✎ e a marca "manual" ficam por cima, nos cantos (posição absoluta): a data continua no centro da célula', async () => {
        resposta = { status: 200, corpo: comFim({ v2: '2027-01-05' }) }
        const host = await montar()
        const fim = host.querySelector('[data-venda-no-pcp="v2"]')!.closest('tr')!.querySelector('[data-fim-da-producao]') as HTMLElement
        expect((fim.querySelector('[data-editar-fim]') as HTMLElement).style.position).toBe('absolute')
        expect((fim.querySelector('[data-marca-manual]') as HTMLElement).style.position).toBe('absolute')
        expect((fim.parentElement as HTMLElement).style.position).toBe('relative')
        expect(fim.querySelector('[data-data-do-fim]')?.textContent).toBe('05/01')
        // na impressão, as marcas voltam ao fluxo (a célula impressa não é posicionada)
        expect(host.querySelector('.pcp-folha style')?.textContent).toContain('.pcp-folha [data-marca-manual], .pcp-folha [data-instalacao-padrao] { position: static !important; display: block; }')
    })
    it('a porta sem tipo na célula: a recusa nomeada, tracejada, sem estado nem clique', async () => {
        const obras = DADOS.obras.map((o) => (o.vendaId === 'v1' ? { ...o, categoriasComMaterial: ['VIDRO'], portasSemTipo: ['ACM_FACHADA'] } : o))
        const colunas = [...DADOS.colunas, 'PORTA_ACM']
        resposta = { status: 200, corpo: { ...DADOS, categorias: [...DADOS.categorias, { chave: 'PORTA_ACM', rotulo: 'Portas em ACM', ordem: 9, usada: true }], colunas, obras, pedidos: montarPedidos(obras, colunas, DADOS.prazos, [], '2026-12-24') } }
        const host = await montar()
        const c = host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/PORTA_ACM"]') as HTMLElement
        expect([c.textContent, c.hasAttribute('data-recusa'), c.getAttribute('data-estado'), c.getAttribute('role')]).toEqual(['Porta sem tipo: ACM_FACHADA', true, null, null])
        expect(host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v2/PORTA_ACM"]')?.getAttribute('data-estado')).toBe('AGUARDANDO')
        expect(host.querySelector('[data-venda-no-pcp="v1"] [data-progresso]')?.textContent).toBe('0 de 1 na empresa')
        // o rótulo curto da folha impressa da coluna de porta é o dela ("P. ACM"), não a abreviação comum ("Port.")
        expect(Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead .pcp-rotulo-curto')).map((e) => e.textContent)).toEqual(['Perfil', 'Vidro', 'Ferr.', 'P. ACM', 'Fim prod.'])
    })
})

// 26/12/2026 (dono do produto): o ADICIONAL "não é observações [...] é interessante para que eu consiga escrever alguma coisa importante que eu sei
// que aquele pedido tem. E aí a gente consegue mensurar com a data. E aí ele ativa, no mesmo formato dos outros"
describe('o ADICIONAL no quadro: "—" e "+" sem item; com item, o botão de estado como as outras', () => {
    const comAdicional = (itens: Record<string, ItemAdicional>) => {
        const obras = DADOS.obras.map((o) => ({ ...o, adicional: itens[o.vendaId] ?? null }))
        const colunas = [...DADOS.colunas, 'ADICIONAL']
        return { ...DADOS, categorias: [...DADOS.categorias, { chave: 'ADICIONAL', rotulo: 'Adicional', ordem: 11, usada: true }], colunas, obras, pedidos: montarPedidos(obras, colunas, DADOS.prazos, [], '2026-12-24') }
    }
    const celulaAd = (host: HTMLElement, v: string) => host.querySelector(`.ant-tabs-tabpane-active [data-celula-do-pcp="${v}/ADICIONAL"]`) as HTMLElement
    it('sem item: "—" e o "+"; o "+" abre o formulário, que grava { vendaId, descricao, limiteCompra, limiteRecebimento } e relê; a recusa aparece', async () => {
        resposta = { status: 200, corpo: comAdicional({}) }
        const host = await montar()
        expect([celulaAd(host, 'v1').textContent, celulaAd(host, 'v1').hasAttribute('data-nao-se-aplica'), celulaAd(host, 'v1').getAttribute('data-estado')]).toEqual(['—+', true, null])
        await act(async () => { (host.querySelector('[data-adicionar-adicional="v1"]') as HTMLElement).click() })
        const form = document.querySelector('[data-editar-adicional="v1"]') as HTMLElement
        respostaDoPut = { status: 400, corpo: { error: 'Escreva o item adicional: o que precisa ser comprado para este pedido.' } }
        await act(async () => { (form.querySelector('[data-gravar-adicional]') as HTMLElement).click() })
        await esperar()
        expect(form.querySelector('[data-erro-do-adicional]')?.textContent).toBe('Escreva o item adicional: o que precisa ser comprado para este pedido.')
        const area = form.querySelector('textarea[data-campo-adicional]') as HTMLTextAreaElement
        const setterArea = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
        await act(async () => { setterArea.call(area, 'Fechadura eletrônica'); area.dispatchEvent(new Event('input', { bubbles: true })) })
        await digitar(form.querySelector('input[data-limite-compra]') as HTMLInputElement, '2027-01-10')
        respostaDoPut = { status: 200, corpo: {} }
        resposta = { status: 200, corpo: comAdicional({ v1: { descricao: 'Fechadura eletrônica', limiteCompra: '2027-01-10', limiteRecebimento: null } }) }
        await act(async () => { (form.querySelector('[data-gravar-adicional]') as HTMLElement).click() })
        await esperar()
        const put = chamadas.filter((c) => c.init?.method === 'PUT').at(-1)!
        expect([put.url, JSON.parse(put.init!.body!)]).toEqual(['/api/compras/pedidos/adicional', { vendaId: 'v1', descricao: 'Fechadura eletrônica', limiteCompra: '2027-01-10', limiteRecebimento: null }])
        expect(document.querySelector('[data-editar-adicional="v1"]')).toBeNull()
        // relido: a célula ativa, com o estado pela data e a descrição no título
        expect([celulaAd(host, 'v1').getAttribute('data-estado'), celulaAd(host, 'v1').textContent, celulaAd(host, 'v1').getAttribute('title')]).toEqual(['AGUARDANDO', 'comprar até 10/01', 'Fechadura eletrônica — Aguardando prazo'])
    })
    it('com item: a célula abre o pop-up com o item, as ações (Comprado) e a correção; sem editar, nem "+" nem correção', async () => {
        resposta = { status: 200, corpo: comAdicional({ v2: { descricao: 'Puxador inox 60 cm', limiteCompra: '2026-12-20', limiteRecebimento: '2026-12-28' } }) }
        const host = await montar()
        expect(celulaAd(host, 'v2').getAttribute('data-estado')).toBe('VENCIDO')
        await act(async () => { celulaAd(host, 'v2').click() })
        await esperar()
        const pop = document.querySelector('[data-popup-da-celula="v2/ADICIONAL"]') as HTMLElement
        expect(pop.querySelector('[data-item-adicional]')?.textContent).toBe('Puxador inox 60 cm')
        expect(Array.from(pop.querySelectorAll('[data-acao]')).map((b) => b.getAttribute('data-acao'))).toEqual(['COMPRAR'])
        expect((pop.querySelector('textarea[data-campo-adicional]') as HTMLTextAreaElement).value).toBe('Puxador inox 60 cm')
        expect((pop.querySelector('input[data-limite-recebimento]') as HTMLInputElement).value).toBe('2026-12-28')
        // o adicional não tem relatório de materiais
        expect(pop.querySelector('[data-relatorio-da-categoria]')).toBeNull()
        // o Adicional não vem de precificação: o PDF é recusado, nomeado, sem gerar nada (e sem ler os materiais)
        expect(pop.querySelector('[data-recusa-do-pdf]')?.textContent).toBe(RECUSA_DO_PDF_DO_ADICIONAL)
        expect(pop.querySelector('[data-acessar-pdf]')).toBeNull()
        expect(chamadas.some((c) => c.url.includes('categoria=ADICIONAL'))).toBe(false)
        resposta = { status: 200, corpo: { ...comAdicional({ v2: { descricao: 'Puxador inox 60 cm', limiteCompra: '2026-12-20', limiteRecebimento: null } }), podeEditar: false } }
        const h = await montar()
        expect(h.querySelector('[data-adicionar-adicional]')).toBeNull()
        await act(async () => { celulaAd(h, 'v2').click() })
        await esperar()
        const pops = document.querySelectorAll('[data-popup-da-celula="v2/ADICIONAL"]')
        expect(pops[pops.length - 1].querySelector('[data-editar-adicional]')).toBeNull()
    })
})

// 26/12/2026: o relatório de Portas internas traz a porta e o marco, cada linha com a parte
describe('o relatório das colunas de porta identifica a parte (Porta ou Marco)', () => {
    it('a coluna "Parte" aparece quando o relatório tem parte; nas outras categorias, não', async () => {
        respostaDosMateriais = {
            materiais: [{ ...mat('PI-80/MJ', 'PORTA_INTERNA_MJ', 'IA-4'), parte: 'Porta' }, { ...mat('MC-80/MJ', 'PORTA_INTERNA_MJ', 'IA-4'), parte: 'Marco' }],
            itensSemCalculo: [], semCategoria: [], familias: [{ chave: 'PORTA_INTERNA_MJ', rotulo: 'Porta Interna MJ' }],
        }
        const host = await montar()
        await act(async () => { (host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/VIDRO"]') as HTMLElement).click() })
        await esperar()
        await verConsolidado('v1/VIDRO')
        const rel = document.querySelector('[data-relatorio-da-categoria="v1/VIDRO"]') as HTMLElement
        expect(Array.from(rel.querySelectorAll('thead th')).map((t) => t.textContent)).toEqual(['Parte', 'Referência', 'Código', 'Descrição', 'Quantidade', 'Unidade', 'Família', 'Precificações'])
        expect(Array.from(rel.querySelectorAll('[data-parte-do-material]')).map((t) => t.textContent)).toEqual(['Porta', 'Marco'])
        respostaDosMateriais = { materiais: [mat('SF92/WOLFF', 'PVC', 'IA-1')], itensSemCalculo: [], semCategoria: [], familias: [{ chave: 'PVC', rotulo: 'PVC Wolff' }] }
        const h = await montar()
        await act(async () => { (h.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/VIDRO"]') as HTMLElement).click() })
        await esperar()
        await verConsolidado('v1/VIDRO')
        const rels = document.querySelectorAll('[data-relatorio-da-categoria="v1/VIDRO"]')
        const r2 = rels[rels.length - 1]
        expect(r2.querySelector('[data-parte-do-material]')).toBeNull()
        expect(Array.from(r2.querySelectorAll('thead th')).map((t) => t.textContent)[0]).toBe('Referência')
    })
})

// 26/12/2026 (dono do produto): "Clicando na coluna Perfil do cliente, abre o pop-up com a data, se foi comprado ou não, e eu clico para informar.
// O relatório dos perfis eu acesso clicando num botão. O botão 'Imprimir' deve ser 'Acessar PDF', e é o MESMO relatório gerado na produção." E a
// correção do mesmo dia: "É o relatório de COMPRA de perfil e o de COMPRA de componentes: total de componentes daquele pedido da família do PVC,
// total de componentes da família do alumínio, total de perfis de PVC. Fazendo o montante: esse pedido vai consumir tudo isso aqui."
describe('"Ver relatório" (era "Acessar PDF"): o pop-up enxuto e a COMPRA da família (total do pedido), o relatório dos Relatórios I.A. na tela', () => {
    const prec = (orcamentoId: string, origem: string, familia: string | null, numero = origem.slice(3), cliente: string | null = 'Ana') => ({ orcamentoId, origem, numero, cliente, familia })
    const FAMILIAS = [{ chave: 'PVC', rotulo: 'PVC Wolff' }, { chave: 'ALUMINIO', rotulo: 'Alumínio VEZA' }]
    const ID1 = '11111111-1111-4111-8111-111111111111'
    const ID2 = '22222222-2222-4222-8222-222222222222'
    const ID3 = '33333333-3333-4333-8333-333333333333'
    const ROTULOS = new Map(FAMILIAS.map((f) => [f.chave, f.rotulo]))
    type Pdf = Exclude<ReturnType<typeof pdfDaCategoria>, { recusa: string }>
    it('a coluna → o relatório de compra que já existe: Perfil, as BARRAS do pedido; Vidro, materiais dizendo; componentes, materiais; Adicional, recusa', () => {
        expect(pdfDaCategoria('PERFIL', 'Perfil')).toEqual({ tipo: 'barras', titulo: 'Compra de perfis', nota: NOTA_DA_COMPRA_DE_PERFIS })
        expect(pdfDaCategoria('VIDRO', 'Vidro')).toEqual({ tipo: 'materiais', titulo: 'Compra de vidros', nota: NOTA_DA_COMPRA_DE_VIDROS })
        for (const [c, r] of [['FERRAGENS', 'Ferragens'], ['ACESSORIOS_VEDACAO', 'Acessórios'], ['VEDACAO', 'Vedação'], ['REFORCO', 'Reforço metálico'], ['PERSIANAS', 'Persianas'], ['INSTALACAO', 'Acabamentos'], ['PORTA_INTERNA', 'Portas internas'], ['PORTA_ACM', 'Portas em ACM'], ['PORTAO_GARAGEM', 'Portão de garagem']]) {
            expect(pdfDaCategoria(c, r)).toEqual({ tipo: 'materiais', titulo: 'Compra de componentes', nota: notaDaCompraDeComponentes(r) })
        }
        expect(pdfDaCategoria('ADICIONAL', 'Adicional')).toEqual({ recusa: RECUSA_DO_PDF_DO_ADICIONAL })
    })
    it('por família: com 2+ precificações, a rota AGRUPADA (os ids na ordem); com 1, o INDIVIDUAL dela (o agrupado recusa um id só); sem família, uma a uma', () => {
        const pdf = pdfDaCategoria('PERFIL', 'Perfil') as Pdf
        const b = botoesPorFamilia(pdf, [prec(ID1, 'IA-901', 'PVC', '41-PVC'), prec(ID2, 'IA-902', 'ALUMINIO', '43-ALU', null), prec(ID3, 'IA-903', 'PVC'), prec('x', 'IA-905', null)], ROTULOS, 'Cliente da obra')
        expect(b.map((x) => [x.chave, x.rotulo, x.orcamentoId, x.numero, x.cliente, x.agrupado])).toEqual([
            ['familia:PVC', 'PVC Wolff — Compra de perfis (total do pedido)', ID1, '', '', { ids: [ID1, ID3] }],
            ['familia:ALUMINIO', 'Alumínio VEZA — Compra de perfis (total do pedido)', ID2, '43-ALU', 'Cliente da obra', null],
            ['familia:sem:x', 'IA-905 · sem família — Compra de perfis', 'x', '905', 'Ana', null],
        ])
        // a família fora do catálogo aparece pela chave
        expect(botoesPorFamilia(pdf, [prec(ID1, 'IA-1', 'NOVA')], new Map(), null)[0].rotulo).toBe('NOVA — Compra de perfis (total do pedido)')
    })
    it('por precificação (o recolhível): uma por precificação, o individual dela, com o número e a família', () => {
        const pdf = pdfDaCategoria('FERRAGENS', 'Ferragens') as Pdf
        expect(botoesPorPrecificacao(pdf, [prec(ID1, 'IA-901', 'PVC'), prec(ID2, 'IA-902', null, '902', null)], ROTULOS, 'Obra').map((x) => [x.chave, x.rotulo, x.cliente, x.agrupado])).toEqual([
            [`precificacao:${ID1}`, 'IA-901 · PVC Wolff — Compra de componentes', 'Ana', null],
            [`precificacao:${ID2}`, 'IA-902 · sem família — Compra de componentes', 'Obra', null],
        ])
    })
    it('na tela, o Perfil: o pop-up sem a tabela; a compra de perfis por família abre as BARRAS DO PEDIDO — agrupada (PVC, 2) e individual (Alumínio, 1)', async () => {
        resposta = { status: 200, corpo: DADOS }
        respostaDosMateriais = {
            materiais: [mat('SF92/WOLFF', 'PVC', 'IA-901'), mat('VZ101/VEZA', 'ALUMINIO', 'IA-902'), mat('SF90/WOLFF', 'PVC', 'IA-903')], itensSemCalculo: [], semCategoria: [], familias: FAMILIAS,
            precificacoes: [prec(ID1, 'IA-901', 'PVC'), prec(ID2, 'IA-902', 'ALUMINIO', '43-ALU'), prec(ID3, 'IA-903', 'PVC')],
        }
        const host = await montar()
        await act(async () => { (host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/PERFIL"]') as HTMLElement).click() })
        await esperar()
        const pop = document.querySelector('[data-popup-da-celula="v1/PERFIL"]') as HTMLElement
        expect(pop.querySelector('[data-painel-da-categoria="v1/PERFIL"]')).not.toBeNull()
        expect(pop.querySelector('[data-relatorio-da-categoria]')).toBeNull()
        expect(pop.querySelector('table')).toBeNull()
        expect(Array.from(pop.querySelectorAll('[data-pdf-da-familia]')).map((l) => [l.getAttribute('data-pdf-da-familia'), l.getAttribute('data-rota-do-pdf'), l.querySelector('[data-rotulo-do-pdf]')?.textContent, l.querySelector('[data-acessar-pdf]')?.textContent])).toEqual([
            ['familia:PVC', 'agrupada', 'PVC Wolff — Compra de perfis (total do pedido)', ROTULO_DO_BOTAO_DO_PDF],
            ['familia:ALUMINIO', 'individual', 'Alumínio VEZA — Compra de perfis (total do pedido)', ROTULO_DO_BOTAO_DO_PDF],
        ])
        expect(pop.querySelector('[data-nota-do-pdf]')?.textContent).toBe(NOTA_DA_COMPRA_DE_PERFIS)
        let antes = chamadas.length
        await act(async () => { (pop.querySelector('[data-acessar-pdf="familia:PVC"]') as HTMLElement).click() })
        await esperar()
        // a MESMA rota agrupada dos Relatórios I.A., e o MESMO componente (o atributo que ele mesmo põe)
        expect(chamadas.slice(antes).map((c) => c.url)).toEqual([`/api/atendimentos-ia/relatorios-agrupados?aba=barras&ids=${encodeURIComponent(`${ID1},${ID3}`)}`])
        expect(document.querySelector('[data-folha-do-pdf="familia:PVC"] [data-barras-do-pedido]')).not.toBeNull()
        // 26/12/2026: o relatório abre NA TELA (não num visor de PDF), com "Gerar PDF" dentro
        const naTela = document.querySelector('[data-folha-do-pdf="familia:PVC"] [data-relatorio-na-tela]') as HTMLElement
        expect(naTela.getAttribute('data-relatorio-na-tela')).toBe('Barras do pedido')
        expect(naTela.querySelector('iframe')).toBeNull()
        expect(naTela.querySelector('[data-gerar-pdf]')?.textContent).toBe('Gerar PDF')
        expect(ROTULO_DO_BOTAO_DO_PDF).toBe('Ver relatório')
        antes = chamadas.length
        await act(async () => { (pop.querySelector('[data-acessar-pdf="familia:ALUMINIO"]') as HTMLElement).click() })
        await esperar()
        expect(chamadas.slice(antes).map((c) => c.url)).toEqual([`/api/atendimentos-ia/orcamentos/${ID2}/barras-do-pedido`])
    })
    it('o recolhível "Por precificação" começa fechado e, aberto, traz uma por precificação, cada uma com a rota individual', async () => {
        resposta = { status: 200, corpo: DADOS }
        respostaDosMateriais = {
            materiais: [mat('VD-LAM8', 'PVC', 'IA-901'), mat('VD-LAM8', 'PVC', 'IA-903')], itensSemCalculo: [], semCategoria: [], familias: FAMILIAS,
            precificacoes: [prec(ID1, 'IA-901', 'PVC'), prec(ID3, 'IA-903', 'PVC')],
        }
        const host = await montar()
        await act(async () => { (host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/VIDRO"]') as HTMLElement).click() })
        await esperar()
        const pop = document.querySelector('[data-popup-da-celula="v1/VIDRO"]') as HTMLElement
        expect(pop.querySelector('[data-recolhivel-por-precificacao]')?.getAttribute('data-recolhivel-por-precificacao')).toBe('fechado')
        expect(Array.from(pop.querySelectorAll('[data-acessar-pdf]')).map((b) => [b.getAttribute('data-acessar-pdf'), b.getAttribute('data-tipo-do-pdf')])).toEqual([['familia:PVC', 'materiais']])
        expect(pop.querySelector('[data-nota-do-pdf]')?.textContent).toBe(NOTA_DA_COMPRA_DE_VIDROS)
        expect(pop.querySelector('[data-abrir-por-precificacao]')?.textContent).toBe('▸ Por precificação (2)')
        await act(async () => { (pop.querySelector('[data-abrir-por-precificacao]') as HTMLElement).click() })
        expect(Array.from(pop.querySelectorAll('[data-pdf-da-familia]')).map((l) => [l.getAttribute('data-pdf-da-familia'), l.getAttribute('data-rota-do-pdf')])).toEqual([
            ['familia:PVC', 'agrupada'], [`precificacao:${ID1}`, 'individual'], [`precificacao:${ID3}`, 'individual'],
        ])
        const antes = chamadas.length
        await act(async () => { (pop.querySelector(`[data-acessar-pdf="precificacao:${ID3}"]`) as HTMLElement).click() })
        await esperar()
        expect(chamadas.slice(antes).map((c) => c.url)).toEqual([`/api/atendimentos-ia/orcamentos/${ID3}/relatorio-de-materiais`])
        expect(document.querySelector(`[data-folha-do-pdf="precificacao:${ID3}"] [data-relatorio-de-materiais]`)).not.toBeNull()
    })
    it('sem precificação com a categoria: a frase, nenhum botão, sem o recolhível; "Ver consolidado" desligado sem material', async () => {
        resposta = { status: 200, corpo: DADOS }
        respostaDosMateriais = { materiais: [], itensSemCalculo: ['Instalação'], semCategoria: [], familias: [], precificacoes: [] }
        const host = await montar()
        await act(async () => { (host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/VIDRO"]') as HTMLElement).click() })
        await esperar()
        const pop = document.querySelector('[data-popup-da-celula="v1/VIDRO"]') as HTMLElement
        expect(pop.querySelector('[data-sem-precificacao]')).not.toBeNull()
        expect(pop.querySelector('[data-acessar-pdf]')).toBeNull()
        expect(pop.querySelector('[data-recolhivel-por-precificacao]')).toBeNull()
        expect((pop.querySelector('[data-ver-consolidado]') as HTMLButtonElement).disabled).toBe(true)
    })
    it('no MODO EXEMPLO os botões aparecem, desligados, com "Relatório disponível nos dados reais"; nada é lido das rotas dos relatórios', async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { PainelDoPcp } = require('@/page-parts/pcp/pcp.component') as { PainelDoPcp: React.ComponentType<Record<string, unknown>> }
        const lidos: string[] = []
        ;(global as unknown as { fetch: unknown }).fetch = async (url: string) => { lidos.push(url); return { ok: true, status: 200, json: async () => ({}) } }
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        montadas.push({ root, host })
        const lerMateriais = async () => ({ materiais: [mat('SF92/WOLFF', 'PVC', 'IA-901')], itensSemCalculo: [] as string[], semCategoria: [] as string[], familias: FAMILIAS, precificacoes: [prec('exemplo-IA-901', 'IA-901', 'PVC')] })
        const nada = async (): Promise<null> => null
        // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
        await act(async () => { root.render(<PainelDoPcp dados={DADOS} aoGravarPrazos={nada} lerMateriais={lerMateriais} aoAgir={nada} aoGravarFim={nada} aoGravarAdicional={nada} pdfReal={false} />) })
        await act(async () => { (host.querySelector('.ant-tabs-tabpane-active [data-celula-do-pcp="v1/PERFIL"]') as HTMLElement).click() })
        await esperar()
        const pop = document.querySelector('[data-popup-da-celula="v1/PERFIL"]') as HTMLElement
        const botao = pop.querySelector('[data-acessar-pdf="familia:PVC"]') as HTMLButtonElement
        expect([botao.textContent, botao.disabled, botao.getAttribute('title')]).toEqual([ROTULO_DO_BOTAO_DO_PDF, true, FRASE_DO_PDF_NO_EXEMPLO])
        expect(pop.querySelector('[data-pdf-no-exemplo]')?.textContent).toBe('Relatório disponível nos dados reais')
        await act(async () => { botao.click() })
        await esperar()
        expect(document.querySelector('[data-folha-do-pdf]')).toBeNull()
        expect(lidos.filter((u) => u.startsWith('/api/atendimentos-ia/'))).toEqual([])
    })
})

// 27/12/2026 (dono do produto): "um botão de finalizar produção, mas bem pequeno, só como um check [...] ao final [...] quando finaliza aqui no
// quadro [...] ele vai lá para os finalizados"
describe('FINALIZAR PRODUÇÃO: a caixa na última coluna, a confirmação com o que falta, e a aba Finalizados com o Reabrir', () => {
    const FINALIZADOS = (() => {
        const obras = DADOS.obras.map((o) => (o.vendaId === 'v3' ? { ...o, producaoFinalizada: { em: '2026-12-26T20:00:00.000Z', por: 'Ana' } } : o))
        const sep = separarFinalizadas(obras)
        return { ...DADOS, estrutura: { ...DADOS.estrutura, finalizacao: true }, obras: sep.noQuadro, finalizadas: sep.finalizadas,
            pedidos: montarPedidos(sep.noQuadro, DADOS.colunas, DADOS.prazos, [{ vendaId: 'v1', categoria: 'PERFIL', status: 'RECEBIDO', compradoEm: '2026-12-01', recebidoEm: '2026-12-10' }], '2026-12-24') }
    })()
    it('puro: separa as finalizadas (a mais recente primeiro, com o fim previsto pelo motor); o que falta é o que se aplica e não foi recebido', () => {
        const o = (vendaId: string, em: string | null) => ({ ...DADOS.obras[0], vendaId, producaoFinalizada: em ? { em, por: null as string | null } : null })
        const s = separarFinalizadas([o('a', null), o('b', '2026-12-20T10:00:00Z'), o('c', '2026-12-26T10:00:00Z')])
        expect(s.noQuadro.map((x) => x.vendaId)).toEqual(['a'])
        expect(s.finalizadas.map((x) => [x.vendaId, x.fimProducao])).toEqual([['c', '2027-02-03'], ['b', '2027-02-03']])
        const celulas = [{ categoria: 'PERFIL', seAplica: true, status: 'RECEBIDO' as const }, { categoria: 'VIDRO', seAplica: true, status: 'COMPRADO' as const },
            { categoria: 'FERRAGENS', seAplica: true, status: 'ABERTO' as const }, { categoria: 'PORTA_ACM', seAplica: false, status: 'ABERTO' as const }]
        const faltam = categoriasQueFaltam(celulas, (c) => ({ VIDRO: 'Vidro', FERRAGENS: 'Ferragens' } as Record<string, string>)[c] ?? c)
        expect(faltam).toEqual(['Vidro', 'Ferragens'])
        expect(fraseDasQueFaltam(faltam)).toBe('Faltam: Vidro, Ferragens.')
        expect(fraseDasQueFaltam([])).toBe('Todas as categorias estão na empresa.')
    })
    // 27/12/2026 (dono do produto): "essa última coluna é bem pequena [...] um quadradinho aberto, e se a gente apertar no quadradinho, ele dá o
    // check [...] abre um pop-up perguntando se finaliza a obra [...] e aí vai para finalizados"
    const caixa = (host: HTMLElement, v: string) => { const e = host.querySelector(`.ant-tabs-tabpane-active [data-caixa-finalizar="${v}"]`) as HTMLElement; return (e.tagName === 'INPUT' ? e : e.querySelector('input')) as HTMLInputElement }
    it('a ÚLTIMA coluna, estreita, com a caixa vazia em cada linha e o ✓ no cabeçalho, com o tooltip; o ✓ saiu da célula do fim', async () => {
        resposta = { status: 200, corpo: FINALIZADOS }
        const host = await montar()
        // o v3 finalizado saiu do quadro
        expect(linhas(host).map((l) => l.querySelector('[data-venda-no-pcp]')?.getAttribute('data-venda-no-pcp'))).toEqual(['v1', 'v2'])
        const ths = Array.from(host.querySelectorAll('.ant-tabs-tabpane-active .ant-table-thead th')) as HTMLElement[]
        expect(ths.at(-1)?.querySelector('[data-cabecalho-finalizar]')?.textContent).toBe('✓')
        expect(ths.at(-1)?.querySelector('[data-cabecalho-finalizar]')?.getAttribute('aria-label')).toBe('Finalizar produção')
        expect(ths.at(-1)?.classList.contains('pcp-coluna-finalizar')).toBe(true)
        expect(LARGURA_DA_CAIXA_DE_FINALIZAR).toBe(30)
        for (const l of linhas(host)) {
            const tds = Array.from(l.querySelectorAll('td'))
            expect(tds.at(-1)?.classList.contains('pcp-coluna-finalizar')).toBe(true)
            expect(tds.at(-2)?.querySelector('[data-fim-da-producao]')).not.toBeNull()
        }
        expect(caixa(host, 'v1').checked).toBe(false)
        // o QUADRADINHO (27/12/2026): quadrado, 16 px, borda clara visível; marcada, verde com o ✓ branco; hover visível — só nesta coluna
        const regra = host.querySelector('.pcp-folha style')?.textContent ?? ''
        expect(regra).toContain('.pcp-folha .pcp-coluna-finalizar .ant-checkbox-inner { width: 16px !important; height: 16px !important; border-radius: 3px !important;\n  border: 2px solid #cbd5e1 !important; background: transparent !important; }')
        expect(regra).toContain('.pcp-folha .pcp-coluna-finalizar .ant-checkbox-checked .ant-checkbox-inner { background: #16a34a !important; border-color: #16a34a !important; }')
        expect(regra).toContain('.pcp-folha .pcp-coluna-finalizar .ant-checkbox-checked .ant-checkbox-inner::after { border-color: #fff !important; }')
        expect(regra).toContain('.pcp-folha .pcp-coluna-finalizar .ant-checkbox-wrapper:hover .ant-checkbox-inner')
        // local: todo seletor de checkbox da regra vem preso à coluna
        expect(regra.split('\n').filter((l) => l.includes('.ant-checkbox')).every((l) => l.split(',').every((sel) => !sel.includes('.ant-checkbox') || sel.trim().startsWith('.pcp-folha .pcp-coluna-finalizar')))).toBe(true)
        expect(host.querySelector('[data-finalizar-producao]')).toBeNull()
        expect(host.querySelector('[data-fim-da-producao] [data-caixa-finalizar]')).toBeNull()
    })
    it('marcar abre a confirmação (a obra pelo cliente e o que falta); CONFIRMAR grava pela rota e relê, e a caixa fica marcada', async () => {
        resposta = { status: 200, corpo: FINALIZADOS }
        const host = await montar()
        expect(document.querySelector('[data-confirmar-finalizar="v1"]')).toBeNull()
        await act(async () => { caixa(host, 'v1').click() })
        await esperar()
        expect(caixa(host, 'v1').checked).toBe(true)
        const confirma = document.querySelector('[data-confirmar-finalizar="v1"]') as HTMLElement
        expect(confirma.querySelector('[data-faltam]')?.textContent).toBe('Faltam: Vidro, Ferragens.')
        expect(document.body.textContent).toContain('Finalizar a produção da obra de Ana?')
        respostaDoPut = { status: 200, corpo: { vendaId: 'v1' } }
        await act(async () => { (document.querySelector('[data-confirma-finalizar="v1"]') as HTMLElement).click() })
        await esperar()
        const put = chamadas.filter((c) => c.init?.method === 'PUT').at(-1)!
        // a DATA da finalização (28/12/2026): o padrão é hoje, e vai no corpo (é o dia da baixa do estoque)
        const hojeSP = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
        expect([put.url, JSON.parse(put.init!.body!)]).toEqual(['/api/producao/pcp/finalizar-producao', { vendaId: 'v1', finalizada: true, data: hojeSP }])
        expect(chamadas.filter((c) => c.url === '/api/producao/pcp' && !c.init?.method).length).toBeGreaterThan(1)
    })
    it('a confirmação mostra a BAIXA do estoque ("N materiais sem cadastro: códigos…") e a data é editável para o passado; o futuro é recusado sem gravar', async () => {
        resposta = { status: 200, corpo: FINALIZADOS }
        respostaDaBaixa = { estrutura: true, frase: '2 materiais sem cadastro no estoque: 8432, 9681. A obra finaliza assim mesmo; eles viram pendência em Movimentações, para ligar depois.',
            itens: [{ itemId: 'i', codigo: '9641', quantidade: 6, descricao: 'PERFIL', unidade: 'BR' }], itensSemCalculo: [] }
        const host = await montar()
        await act(async () => { caixa(host, 'v1').click() })
        await esperar()
        expect(chamadas.some((c) => c.url === '/api/producao/pcp/baixa-previa?vendaId=v1')).toBe(true)
        const confirma = document.querySelector('[data-confirmar-finalizar="v1"]') as HTMLElement
        expect(confirma.querySelector('[data-materiais-sem-cadastro]')?.textContent).toBe('2 materiais sem cadastro no estoque: 8432, 9681. A obra finaliza assim mesmo; eles viram pendência em Movimentações, para ligar depois.')
        expect(confirma.querySelector('[data-baixa-prevista]')?.textContent).toContain('Baixa do estoque: 1 item(ns).')
        const campo = confirma.querySelector('[data-data-da-finalizacao]') as HTMLInputElement
        const mudar = async (v: string) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(campo, v); campo.dispatchEvent(new Event('input', { bubbles: true })) }) }
        await mudar('2999-01-01')
        respostaDoPut = { status: 200, corpo: { vendaId: 'v1' } }
        await act(async () => { (document.querySelector('[data-confirma-finalizar="v1"]') as HTMLElement).click() })
        await esperar()
        expect(confirma.querySelector('[data-erro-de-finalizar]')?.textContent).toBe('A data da finalização não pode estar no futuro.')
        expect(chamadas.filter((c) => c.init?.method === 'PUT')).toEqual([])
        await mudar('2026-12-10')
        await act(async () => { (document.querySelector('[data-confirma-finalizar="v1"]') as HTMLElement).click() })
        await esperar()
        expect(JSON.parse(chamadas.filter((c) => c.init?.method === 'PUT').at(-1)!.init!.body!)).toEqual({ vendaId: 'v1', finalizada: true, data: '2026-12-10' })
    })
    it('CANCELAR desmarca a caixa e não grava; a recusa da rota aparece no pop-up, e fechá-lo desmarca', async () => {
        resposta = { status: 200, corpo: FINALIZADOS }
        const host = await montar()
        await act(async () => { caixa(host, 'v2').click() })
        await esperar()
        await act(async () => { (document.querySelector('[data-cancela-finalizar="v2"]') as HTMLElement).click() })
        await esperar()
        expect(caixa(host, 'v2').checked).toBe(false)
        expect(chamadas.filter((c) => c.init?.method === 'PUT')).toEqual([])
        respostaDoPut = { status: 409, corpo: { error: 'A tabela nova (pcp_obra) ainda não foi aplicada.' } }
        await act(async () => { caixa(host, 'v2').click() })
        await esperar()
        await act(async () => { (document.querySelector('[data-confirma-finalizar="v2"]') as HTMLElement).click() })
        await esperar()
        expect(document.querySelector('[data-confirmar-finalizar="v2"] [data-erro-de-finalizar]')?.textContent).toBe('A tabela nova (pcp_obra) ainda não foi aplicada.')
        const cancelas = document.querySelectorAll('[data-cancela-finalizar="v2"]')
        await act(async () => { (cancelas[cancelas.length - 1] as HTMLElement).click() })
        await esperar()
        expect(caixa(host, 'v2').checked).toBe(false)
    })
    it('a coluna NÃO sai na impressão: o "Gerar PDF" a tira antes de imprimir (e a devolve depois), e a regra a esconde no Ctrl+P', async () => {
        resposta = { status: 200, corpo: FINALIZADOS }
        const host = await montar()
        const durante: number[] = []
        ;(window as unknown as { print: () => void }).print = () => { durante.push(host.querySelectorAll('.ant-tabs-tabpane-active .pcp-coluna-finalizar').length) }
        await act(async () => { (host.querySelector('[data-imprimir-pcp]') as HTMLElement).click() })
        expect(durante).toEqual([0])
        expect(host.querySelectorAll('.ant-tabs-tabpane-active .pcp-coluna-finalizar').length).toBeGreaterThan(0)
        expect(host.querySelector('.pcp-folha style')?.textContent).toContain('.pcp-folha .pcp-coluna-finalizar { display: none !important; }')
        // e a largura dela sai da conta (a tabela continua cabendo no A4: medido 1.059 px em 1.062 úteis), só quando a coluna está lá
        expect(host.querySelector('.pcp-folha style')?.textContent).toContain('.pcp-folha table:has(th.pcp-coluna-finalizar) colgroup col:last-child { width: 0 !important; }')
    })
    it('a aba FINALIZADOS: o cliente, o fim previsto, quando e quem; "Reabrir" grava finalizada falso e relê', async () => {
        resposta = { status: 200, corpo: FINALIZADOS }
        const host = await montar()
        const abas = Array.from(host.querySelectorAll('.ant-tabs-tab')) as HTMLElement[]
        expect(abas.map((t) => t.textContent)).toEqual(['Quadro', 'Finalizados (1)', 'Prazos por categoria'])
        await act(async () => { (abas[1].querySelector('.ant-tabs-tab-btn') as HTMLElement).click() })
        const linha = host.querySelector('[data-finalizado="v3"]') as HTMLElement
        expect(linha.textContent).toContain('Bia · VD-3')
        expect(linha.querySelector('[data-fim-previsto]')?.textContent).toBe('11/01/2027')
        expect(linha.querySelector('[data-finalizada-em]')?.textContent).toBe('26/12/2026, 17:00')
        expect(linha.querySelector('[data-finalizada-por]')?.textContent).toBe('Ana')
        respostaDoPut = { status: 200, corpo: { vendaId: 'v3' } }
        await act(async () => { (linha.querySelector('[data-reabrir-producao="v3"]') as HTMLElement).click() })
        await esperar()
        const put = chamadas.filter((c) => c.init?.method === 'PUT').at(-1)!
        expect([put.url, JSON.parse(put.init!.body!)]).toEqual(['/api/producao/pcp/finalizar-producao', { vendaId: 'v3', finalizada: false }])
    })
    it('sem editar, ou sem a estrutura (a migração pendente), a coluna fica vazia: sem caixa', async () => {
        resposta = { status: 200, corpo: { ...FINALIZADOS, podeEditar: false } }
        let host = await montar()
        expect(host.querySelector('[data-caixa-finalizar]')).toBeNull()
        expect(host.querySelector('[data-reabrir-producao]')).toBeNull()
        resposta = { status: 200, corpo: { ...FINALIZADOS, estrutura: { ...FINALIZADOS.estrutura, finalizacao: false } } }
        host = await montar()
        expect(host.querySelector('.ant-tabs-tabpane-active [data-caixa-finalizar]')).toBeNull()
    })
})
