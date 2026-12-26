/**
 * O RELATÓRIO NA TELA (dono do produto, 26/12/2026): "Os relatórios abrem como se já fossem um arquivo numa folha, quando deveriam abrir no
 * DISPLAY, na tela. Se a pessoa quiser, clica em GERAR PDF." E: "o arquivo gerado em PDF deve seguir a mesma configuração apresentada no display."
 *
 * A tela desenha os MESMOS blocos que o gerador `jsPDF` desenha (`documentoDo…`): o teste confere que cada tabela, cada total e cada aviso da
 * tela é o do documento, e que o PDF de antes diz os mesmos totais — a mesma função de montagem, sem segunda cópia. E o "Gerar PDF" imprime ESTA
 * tela (só ela, A4 paisagem, no tema escuro, com o cabeçalho das tabelas repetido e os recolhidos abertos).
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { RelatorioDeMateriais } from '@/lib/atendimentos-ia/relatorio-de-materiais'
import {
    documentoDasBarrasDoPedido, documentoDoOrientativoDeMontagem, documentoDoRelatorioDeCorte, documentoDoRelatorioDeMateriais, pdfDasBarrasDoPedido,
    pdfDoRelatorioDeMateriais, textoDoTotal, type BlocoDoRelatorio, type DocumentoDoRelatorio,
} from '@/lib/atendimentos-ia/relatorios-em-pdf'
import { montarBarrasDoPedido, type PecaDoPedido } from '@/lib/atendimentos-ia/barras-do-pedido'
import { CLASSE_DA_IMPRESSAO, REGRA_DE_IMPRESSAO_DO_RELATORIO, ROTULO_GERAR_PDF, RelatorioNaTela } from '@/page-parts/atendimentos-ia/relatorio-na-tela.component'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: false, media: query, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})

const WIN_ANSI: Record<string, string> = { '\x97': '—', '\x95': '•', '\xb7': '·' }
const textoDoPdf = (pdf: Uint8Array) => [...Buffer.from(pdf).toString('latin1').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)]
    .map((m) => m[1].replace(/\\([()\\])/g, '$1').replace(/[\x97\x95]/g, (c) => WIN_ANSI[c] ?? c)).join(' ')
const cab = { numero: 8, cliente: 'Cristiano Fernandes', geradoEm: new Date('2026-11-17T15:30:00Z') }

const materiais: RelatorioDeMateriais & { itensSemCalculo: number[] } = {
    categorias: [
        { chave: 'PERFIL', rotulo: 'Perfil', materiais: [{ referencia: 'SF92', codigo: '9681', descricao: 'MARCO 60', unidade: 'm' as const, quantidade: 12.5, custo_bruto: 1234.5, custo_liquido: 1000 }],
          total: { custo_bruto: 1234.5, custo_liquido: 1000, codigosSemCusto: [] as string[] } },
        { chave: 'REFORCO', rotulo: 'Reforço metálico', materiais: [{ referencia: 'RF60', codigo: '8523', descricao: 'REFORÇO GALV.', unidade: 'm' as const, quantidade: 3, custo_bruto: null, custo_liquido: null }],
          total: { custo_bruto: null, custo_liquido: null, codigosSemCusto: ['8523'] } },
    ],
    semCategoria: [], ambiguos: [], itensSemCalculo: [3],
    totalGeral: { custo_bruto: null, custo_liquido: null, codigosSemCusto: ['8523'] },
}
const peca = (o: Partial<PecaDoPedido> & { comprimento_mm: number }): PecaDoPedido => ({
    codigo: '1023', perfil: '1023/WOLFF', descricao: 'CLICK GUIA', quantidade: 1, corte: '90/90', posicao: 'Largura',
    comprimento_barra_mm: 6000, serra_mm: 5, item: 6, tipologia: 'DP-72', cor: 'Branco', ...o,
})
const barras = { ...montarBarrasDoPedido([peca({ comprimento_mm: 4646 }), peca({ comprimento_mm: 1495, quantidade: 4, item: 3, tipologia: 'DP-07' })], new Map([['1023', 0.101]])), itensSemCalculo: [] as number[], itensSemPecas: [] as number[] }

const montadas: Array<{ root: ReturnType<typeof createRoot>; host: HTMLElement }> = []
afterEach(() => { while (montadas.length) { const m = montadas.pop()!; act(() => m.root.unmount()); m.host.remove() } })
async function montar(documento: DocumentoDoRelatorio, nome = 'Relatorio_de_materiais_8_-_Cristiano.pdf') {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    montadas.push({ root, host })
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(<RelatorioNaTela documento={documento} cabecalho="Orçamento 8 — Cristiano Fernandes" nomeDoArquivo={nome} />) })
    return host
}
/** Os blocos, achatados na ordem (o grupo traz o título e os dele). */
const achatar = (bs: readonly BlocoDoRelatorio[]): BlocoDoRelatorio[] => bs.flatMap((b) => (b.tipo === 'grupo' ? [b, ...achatar(b.blocos)] : [b]))
const celulas = (t: HTMLTableElement) => Array.from(t.querySelectorAll('tbody tr')).map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent))

describe('a tela desenha os MESMOS blocos do documento — a mesma função que o PDF desenha', () => {
    it('MATERIAIS: cada tabela, título e parágrafo da tela é o do documento, na ordem; os totais por categoria e o geral, com o texto do total', async () => {
        const doc = documentoDoRelatorioDeMateriais(materiais, false)
        const host = await montar(doc)
        const tabelas = Array.from(host.querySelectorAll('[data-tabela-na-tela]')) as HTMLTableElement[]
        const doDoc = doc.blocos.filter((b): b is Extract<BlocoDoRelatorio, { tipo: 'tabela' }> => b.tipo === 'tabela')
        expect(tabelas.map(celulas)).toEqual(doDoc.map((b) => b.linhas))
        expect(tabelas.map((t) => Array.from(t.querySelectorAll('thead th')).map((th) => th.textContent))).toEqual(doDoc.map((b) => b.colunas.map((c) => c.titulo)))
        expect(Array.from(host.querySelectorAll('[data-titulo-na-tela]')).map((h) => h.textContent)).toEqual(doc.blocos.filter((b) => b.tipo === 'titulo').map((b) => (b as { texto: string }).texto))
        const paragrafos = Array.from(host.querySelectorAll('[data-paragrafo-na-tela]')).map((p) => [p.getAttribute('data-paragrafo-na-tela'), p.textContent])
        expect(paragrafos).toEqual(doc.blocos.filter((b) => b.tipo === 'paragrafo').map((b) => [(b as { tom: string }).tom, (b as { texto: string }).texto]))
        // os totais: os da tela são os do montador, e o PDF de antes diz os mesmos
        const totais = [textoDoTotal('Total de Perfil', materiais.categorias[0].total), textoDoTotal('Total de Reforço metálico', materiais.categorias[1].total), textoDoTotal('Total geral do pedido', materiais.totalGeral)]
        for (const t of totais) expect(paragrafos.map((p) => p[1])).toContain(t)
        expect(totais[0].replace(/\s/g, ' ')).toBe('Total de Perfil: custo bruto R$ 1.234,50 · custo líquido R$ 1.000,00')
        const pdf = textoDoPdf(pdfDoRelatorioDeMateriais(materiais, cab))
        for (const t of totais.slice(0, 1)) expect(pdf).toContain(t)
        expect(pdf).toContain('Total geral do pedido')
        expect(host.querySelector('[data-paragrafo-na-tela="aviso"]')?.textContent).toBe('O item 3 sem cálculo: os materiais não estão neste relatório.')
    })
    it('BARRAS: o resumo por perfil e cor (barras, peso, uso) e o total na tela; cada perfil num grupo RECOLHIDO, que abre com as barras e a sobra', async () => {
        const doc = documentoDasBarrasDoPedido(barras, false)
        const host = await montar(doc, 'Relatorio_de_barras_do_pedido_8_-_Cristiano.pdf')
        const [resumo] = Array.from(host.querySelectorAll('[data-tabela-na-tela]')) as HTMLTableElement[]
        expect(Array.from(resumo.querySelectorAll('thead th')).map((t) => t.textContent)).toEqual(['Perfil', 'Cor', 'Barras', 'Peso bruto', 'Peso líquido', 'Uso'])
        const linhas = celulas(resumo)
        expect(linhas.at(-1)?.[0]).toBe('Total')
        expect(linhas.at(-1)?.[2]).toBe(String(barras.total.n_barras))
        // o mesmo número que o PDF imprime
        const pdf = textoDoPdf(pdfDasBarrasDoPedido(barras, cab))
        for (const c of linhas.flat().filter((x) => x)) expect(pdf).toContain(c as string)
        const grupo = host.querySelector('[data-grupo-na-tela]') as HTMLElement
        expect(grupo.getAttribute('data-grupo-na-tela')).toBe('1023 — CLICK GUIA (1023/WOLFF) · Branco')
        expect(grupo.querySelector('[data-conteudo-do-grupo]')?.getAttribute('data-conteudo-do-grupo')).toBe('fechado')
        expect((grupo.querySelector('[data-conteudo-do-grupo]') as HTMLElement).className).toBe('rnt-recolhido')
        await act(async () => { (grupo.querySelector('[data-abrir-grupo]') as HTMLElement).click() })
        expect(grupo.querySelector('[data-conteudo-do-grupo]')?.getAttribute('data-conteudo-do-grupo')).toBe('aberto')
        const fracoes = celulas(grupo.querySelector('[data-tabela-na-tela]') as HTMLTableElement)
        const doGrupo = achatar(doc.blocos).find((b) => b.tipo === 'tabela' && b.colunas[0].titulo === 'Barra') as Extract<BlocoDoRelatorio, { tipo: 'tabela' }>
        expect(fracoes).toEqual(doGrupo.linhas)
        expect(fracoes[0][1]).toContain('4.646 mm 90/90 (Item 6 DP-72)')
    })
    it('CORTE: o bloco de cada código pede 20 mm livres antes, no PDF (como antes do montador), e a tela mostra o código com as peças', async () => {
        const doc = documentoDoRelatorioDeCorte({ categorias: [{ chave: 'PERFIL', rotulo: 'Perfil', codigos: [
            { codigo: '9681', perfil: 'MARCO', descricao: 'MARCO 60', linhas: [{ comprimento_mm: 2000, corte: '45S/45S', posicao: 'Superior', quantidade: 2 }], plano: { semPlano: 'sem barra.' } },
        ] }], semCategoria: [], ambiguos: [], itensSemCalculo: [], itensSemPecas: [] }, false)
        expect(doc.blocos[1]).toEqual({ tipo: 'paragrafo', texto: '9681 — MARCO 60 (MARCO)', tom: 'normal', cabe: 20 })
        const host = await montar(doc)
        expect(celulas(host.querySelector('[data-tabela-na-tela]') as HTMLTableElement)).toEqual([['2.000 mm', '45S/45S', 'Superior', '2']])
    })
    it('CORTE e ORIENTATIVO vazios: a frase do montador aparece na tela, sem tabela inventada', async () => {
        let host = await montar(documentoDoRelatorioDeCorte({ categorias: [], semCategoria: [], ambiguos: [], itensSemCalculo: [], itensSemPecas: [] }, false))
        expect(host.querySelector('[data-paragrafo-na-tela]')?.textContent).toBe('Nenhuma peça de corte neste orçamento.')
        expect(host.querySelector('[data-tabela-na-tela]')).toBeNull()
        host = await montar(documentoDoOrientativoDeMontagem({ esquadrias: [], itensSemCalculo: [], avisosDoRodape: [] }, true))
        expect(Array.from(host.querySelectorAll('[data-paragrafo-na-tela]')).map((p) => p.textContent)).toEqual([
            'Relatório de compra e produção: soma os itens dos orçamentos escolhidos, por código e cor. Não altera custo, preço nem nada gravado nos orçamentos: cada item segue com o consumo dele.',
            'Nenhum item calculado neste orçamento.',
        ])
    })
})

describe('"Gerar PDF": a impressão DESTA tela, no tema do display', () => {
    it('marca o relatório, põe o nome do arquivo no título da página, chama a impressão e desfaz depois', async () => {
        const host = await montar(documentoDoRelatorioDeMateriais(materiais, false))
        document.title = 'Relatórios'
        const visto: Array<[boolean, boolean, string]> = []
        ;(window as unknown as { print: () => void }).print = () => {
            const rel = host.querySelector('.relatorio-na-tela') as HTMLElement
            visto.push([document.body.classList.contains(CLASSE_DA_IMPRESSAO), rel.hasAttribute('data-imprimindo'), document.title])
        }
        const botao = host.querySelector('[data-gerar-pdf]') as HTMLElement
        expect(botao.textContent).toBe(ROTULO_GERAR_PDF)
        expect(botao.classList.contains('rnt-nao-imprime')).toBe(true)
        await act(async () => { botao.click() })
        expect(visto).toEqual([[true, true, 'Relatorio_de_materiais_8_-_Cristiano']])
        await act(async () => { await new Promise((r) => setTimeout(r, 5)) })
        expect(document.body.classList.contains(CLASSE_DA_IMPRESSAO)).toBe(false)
        expect(host.querySelector('[data-imprimindo]')).toBeNull()
        expect(document.title).toBe('Relatórios')
    })
    it('a regra: A4 paisagem, só o relatório marcado, a FOLHA BRANCA com texto escuro, o cabeçalho das tabelas repetido, os recolhidos abertos', async () => {
        const host = await montar(documentoDoRelatorioDeMateriais(materiais, false))
        const regra = host.querySelector('.relatorio-na-tela style')?.textContent ?? ''
        expect(regra).toBe(REGRA_DE_IMPRESSAO_DO_RELATORIO)
        expect(regra).toContain('@page { size: A4 landscape; margin: 8mm; }')
        // a FOLHA BRANCA (26/12/2026): fundo branco, texto escuro, bordas cinza; a tela continua escura
        expect(regra).toContain(`body.${CLASSE_DA_IMPRESSAO} { background: #fff !important; }`)
        expect(regra).toContain('.relatorio-na-tela, .relatorio-na-tela * { background: #fff !important; color: #111827 !important; border-color: #d1d5db !important; }')
        expect(regra).toContain('.relatorio-na-tela th { background: #f3f4f6 !important; color: #374151 !important; }')
        expect(regra).not.toContain('#0a1628')
        expect(regra).toContain(`body.${CLASSE_DA_IMPRESSAO} .relatorio-na-tela[data-imprimindo], body.${CLASSE_DA_IMPRESSAO} .relatorio-na-tela[data-imprimindo] * { visibility: visible !important; }`)
        expect(regra).toContain(`body.${CLASSE_DA_IMPRESSAO} .pcp-folha { display: none !important; }`)
        expect(regra).toContain('.relatorio-na-tela thead { display: table-header-group; }')
        expect(regra).toContain('.relatorio-na-tela .rnt-recolhido { display: block !important; }')
    })
})
