/**
 * A TELA DE MOVIMENTAÇÕES (dono do produto, 28/12/2026): o período (o mês, ou datas livres) pedido à rota; o PANORAMA com o saldo inicial, as
 * entradas, as saídas e o final (quantidade e R$), o total do estoque, e o saldo NEGATIVO em vermelho com "sem custo"; a FICHA do item com os
 * lotes consumidos; os botões (Importar XML, Entrada manual, Ajuste, Pendências) e a aba Componentes lendo o saldo do código ligado.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MovimentacoesDoEstoque, TabelaDasPrevias, periodoDoMes } from '@/page-parts/estoque/movimentacoes.component'
import type { PreviaDaNota } from '@/utils/estoque/previa-da-nota'
import { SaldoDoComponente } from '@/page-parts/estoque/catalogo-da-conta.component'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

const chamadas: string[] = []
const MOV: unknown = {
    de: '2026-12-01', ate: '2026-12-31', itens: [] as unknown[],
    total: { inicial: 1000, entradas: 1100, saidas: 1220, final: 880 },
    panorama: [
        { itemId: 'I1', descricao: 'PERFIL FICTICIO', unidade: 'BR', codigoLigado: '9641', inicial: { quantidade: 10, valor: 1000 }, entradas: { quantidade: 10, valor: 1100 }, saidas: { quantidade: 12, valor: 1220 }, final: { quantidade: 8, valor: 880 }, semCusto: 0 },
        { itemId: 'I2', descricao: 'CALCO FICTICIO', unidade: 'UN', codigoLigado: null, inicial: { quantidade: 0, valor: 0 }, entradas: { quantidade: 0, valor: 0 }, saidas: { quantidade: 3, valor: 0 }, final: { quantidade: -3, valor: 0 }, semCusto: 3 },
    ],
    fichas: {
        I1: { inicial: { quantidade: 10, valor: 1000 }, linhas: [
            { id: 'm1', data: '2026-12-02', tipo: 'ENTRADA', origem: 'XML', motivo: null as string | null, nota: { numero: '124', serie: '1', fornecedor: 'Perfis Ficticios', cnpj: '1' }, venda: null as string | null,
              quantidade: 10, valor: 1100, custoUnitario: 110, consumos: [] as unknown[], semCusto: 0, cobriu: [] as unknown[], saldoQuantidade: 20, saldoValor: 2100 },
            { id: 'm2', data: '2026-12-10', tipo: 'BAIXA', origem: 'PRODUCAO', motivo: null as string | null, nota: null as unknown, venda: 'VD-11',
              quantidade: -12, valor: -1220, custoUnitario: 101.666667, consumos: [{ loteId: 'L1', rotulo: 'NF 123-1 de 01/11/2026', quantidade: 10, custoUnitario: 100, valor: 1000, em: '2026-12-10' }, { loteId: 'L2', rotulo: 'NF 124-1 de 02/12/2026', quantidade: 2, custoUnitario: 110, valor: 220, em: '2026-12-10' }],
              semCusto: 0, cobriu: [] as unknown[], saldoQuantidade: 8, saldoValor: 880 },
            // a NF-e de saída da mercadoria (31/12/2026) e o estorno dela (a nota cancelada)
            { id: 'm3', data: '2026-12-15', tipo: 'SAIDA_NFE', origem: 'NFE_SAIDA', motivo: null as string | null, nota: null as unknown, venda: null as string | null,
              saida: { numero: '502', serie: '1', chave: '35261111222333000181550010000005021000005020', item: 2, codigo: 'MERC-9' },
              quantidade: -3, valor: -330, custoUnitario: 110, consumos: [{ loteId: 'L2', rotulo: 'NF 124-1 de 02/12/2026', quantidade: 3, custoUnitario: 110, valor: 330, em: '2026-12-15' }],
              semCusto: 0, cobriu: [] as unknown[], saldoQuantidade: 5, saldoValor: 550 },
            { id: 'm4', data: '2026-12-16', tipo: 'ESTORNO', origem: 'NFE_SAIDA', motivo: 'nota cancelada' as string | null, nota: null as unknown, venda: null as string | null,
              saida: { numero: '502', serie: '1', chave: '35261111222333000181550010000005021000005020', item: 2, codigo: 'MERC-9' },
              quantidade: 3, valor: 330, custoUnitario: 110, consumos: [{ loteId: 'L2', rotulo: 'NF 124-1 de 02/12/2026', quantidade: 3, custoUnitario: 110, valor: 330, em: '2026-12-16' }],
              semCusto: 0, cobriu: [] as unknown[], saldoQuantidade: 8, saldoValor: 880 },
        ] },
        I2: { inicial: { quantidade: 0, valor: 0 }, linhas: [] as unknown[] },
    },
}

let host: HTMLElement
async function montar(podeEditar = true) {
    ;(global as unknown as { fetch: unknown }).fetch = async (url: string) => {
        chamadas.push(url)
        if (url.startsWith('/api/estoque/movimentacoes')) return { ok: true, status: 200, json: async () => MOV }
        if (url.startsWith('/api/estoque/pendencias')) return { ok: true, status: 200, json: async () => ({ pendencias: [{ id: 'p', codigo: '8432' }] }) }
        return { ok: true, status: 200, json: async () => ({ itens: [] as unknown[] }) }
    }
    host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(<MovimentacoesDoEstoque podeEditar={podeEditar} />) })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    return root
}
beforeEach(() => { chamadas.length = 0; document.body.innerHTML = '' })

describe('Movimentações', () => {
    it('o período do mês vai à rota (o primeiro e o último dia; fevereiro de 2028 tem 29)', async () => {
        expect(periodoDoMes('2028-02')).toEqual({ de: '2028-02-01', ate: '2028-02-29' })
        await montar()
        const mes = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7)
        const p = periodoDoMes(mes)
        expect(chamadas[0]).toBe(`/api/estoque/movimentacoes?de=${p.de}&ate=${p.ate}`)
    })
    it('o PANORAMA: uma linha por item com inicial, entradas, saídas e final (quantidade e R$); o total; o saldo negativo em vermelho com o "sem custo"', async () => {
        await montar()
        const linhas = host.querySelectorAll('[data-linha-do-panorama]')
        expect(linhas.length).toBe(2)
        const texto = (linhas[0] as HTMLElement).textContent!.replace(/\s/g, ' ')
        expect(texto).toContain('PERFIL FICTICIO · 9641')
        expect(texto).toMatch(/10R\$ 1\.000,00.*10R\$ 1\.100,00.*12R\$ 1\.220,00.*8R\$ 880,00/)
        const negativo = host.querySelector('[data-saldo-final="I2"] [data-negativo]') as HTMLElement
        expect(negativo.textContent).toContain('-3')
        expect(negativo.style.color).toBe('rgb(255, 120, 117)')
        expect(host.querySelector('[data-saldo-final="I2"]')!.textContent).toContain('3 sem custo')
        expect(host.querySelector('[data-saldo-final="I1"] [data-negativo]')).toBeNull()
        expect(host.querySelector('[data-total-do-estoque]')!.textContent!.replace(/\s/g, ' ')).toContain('Total do estoque')
        expect(host.querySelector('[data-total-do-estoque]')!.textContent!.replace(/\u00a0/g, ' ')).toContain('R$ 880,00')
    })
    it('a FICHA do item: a nota e o fornecedor, a venda da baixa, a quantidade com sinal, o custo e os LOTES consumidos, e o saldo depois', async () => {
        await montar()
        await act(async () => { (host.querySelector('[data-linha-do-panorama="I1"]') as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        const ficha = document.querySelector('[data-ficha="I1"]') as HTMLElement
        const t = ficha.textContent!.replace(/\u00a0/g, ' ')
        expect(t).toContain('Entrada por nota')
        expect(t).toContain('NF 124-1 · Perfis Ficticios')
        expect(t).toContain('Baixa da produção')
        expect(t).toContain('Venda VD-11')
        expect(t).toContain('10 × R$ 100,00 · NF 123-1 de 01/11/2026')
        expect(t).toContain('2 × R$ 110,00 · NF 124-1 de 02/12/2026')
        expect(t).toContain('-12')
        // a NF-e de saída: o tipo, o número, o item e o código; o estorno dela não é o "Estorno da baixa"
        expect(t).toContain('NF-e de saída')
        expect(t).toContain('NF-e de saída 502-1, item 2 (código MERC-9)')
        expect(t).toContain('Estorno da NF-e de saída')
        expect(t).not.toContain('Estorno da baixa')
        expect(t).toContain('nota cancelada')
        expect(ficha.querySelector('[data-nfe-de-saida="35261111222333000181550010000005021000005020"]')).not.toBeNull()
    })
    it('os botões: quem edita vê Importar XML, Entrada manual, Ajuste e Pendências (com a contagem); quem só vê, só as Pendências e o PDF', async () => {
        await montar(true)
        for (const b of ['data-importar-xml', 'data-entrada-manual', 'data-ajuste', 'data-pendencias', 'data-gerar-pdf']) expect(host.querySelector(`[${b}]`)).not.toBeNull()
        expect(host.querySelector('.ant-badge')!.textContent).toContain('1')
        document.body.innerHTML = ''
        await montar(false)
        expect(host.querySelector('[data-importar-xml]')).toBeNull()
        expect(host.querySelector('[data-ajuste]')).toBeNull()
        expect(host.querySelector('[data-pendencias]')).not.toBeNull()
    })
    it('a impressão é a folha branca A4 paisagem', async () => {
        await montar()
        const regra = host.querySelector('.estoque-folha style')!.textContent!
        expect(regra).toContain('@page { size: A4 landscape; margin: 8mm; }')
        expect(regra).toContain('html, body { background: #fff !important; }')
    })
})

describe('Componentes: a coluna Quantidade lê o saldo do código ligado', () => {
    it('sem ligação, "—"; com ligação, o saldo e a unidade; negativo em vermelho', async () => {
        const h = document.createElement('div'); document.body.appendChild(h)
        const root = createRoot(h)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
        await act(async () => { root.render(<div><span data-a=""><SaldoDoComponente saldo={undefined} /></span><span data-b=""><SaldoDoComponente saldo={{ quantidade: 8.5, unidade: 'BR' }} /></span><span data-c=""><SaldoDoComponente saldo={{ quantidade: -3, unidade: 'UN' }} /></span></div>) })
        expect(h.querySelector('[data-a]')!.textContent).toBe('—')
        expect(h.querySelector('[data-b]')!.textContent).toBe('8,5 BR')
        expect((h.querySelector('[data-c] [data-saldo-do-componente]') as HTMLElement).style.color).toBe('rgb(255, 120, 117)')
    })
})

describe('a prévia do lote de XMLs', () => {
    it('cada nota com o status e o motivo (pronta, itens a ligar, duplicada, inválida)', async () => {
        const p = (arquivo: string, status: PreviaDaNota['status'], motivo: string | null): PreviaDaNota => ({ arquivo, status, motivo, sha256: 'x', nota: null, itens: [], aLigar: [], avisos: [] })
        const h = document.createElement('div'); document.body.appendChild(h)
        const root = createRoot(h)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
        await act(async () => { root.render(<TabelaDasPrevias previas={[p('a.xml', 'PRONTA', null), p('b.xml', 'ITENS_A_LIGAR', '1 item(ns) novo(s) a ligar'), p('c.xml', 'DUPLICADA', 'a chave 1 já foi importada'), p('d.xml', 'INVALIDA', 'não é uma NF-e')]} />) })
        expect(Array.from(h.querySelectorAll('[data-status-da-nota]')).map((e) => [e.getAttribute('data-status-da-nota'), e.textContent])).toEqual([
            ['PRONTA', 'Pronta'], ['ITENS_A_LIGAR', 'Itens a ligar1 item(ns) novo(s) a ligar'], ['DUPLICADA', 'Duplicadaa chave 1 já foi importada'], ['INVALIDA', 'Inválidanão é uma NF-e']])
    })
})
