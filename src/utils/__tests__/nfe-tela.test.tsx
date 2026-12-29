/**
 * A TELA DA NF-e DE SAÍDA (dono do produto, 29/12/2026): o DANFE do rascunho tem a tarja "SEM VALOR FISCAL — RASCUNHO" e os números do
 * rascunho; a tela de emissão mostra as pendências na seção a que pertencem, com onde preencher, e trava o "Emitir" enquanto houver alguma;
 * na lista de vendas, o "Emitir NF-e" aparece só na venda efetivada, habilitado para quem edita o Fiscal e desabilitado (com a explicação)
 * para quem só tem `sales`. Dados fictícios.
 */
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { montarRascunho } from '@/utils/nfe/rascunho-da-nfe'
import { DanfeDoRascunho, TARJA_DO_RASCUNHO } from '@/page-parts/fiscal/danfe-rascunho.component'
import { TelaDeEmissao, type RascunhoAbertoNaTela } from '@/page-parts/fiscal/notas-de-saida.component'
import { ListaDeVendas, EXPLICACAO_SEM_FISCAL, type SaleRow } from '@/page-parts/shared/lista-de-vendas.component'
import { dados, dadosDoPvc, ESCOLHAS_COMPLETAS, CLIENTE_SP, ITEM_PVC } from './fixtures/nfe-rascunho-ficticio'

Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: /min-width/.test(query), media: query, onchange: null as ((e: unknown) => void) | null,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})
jest.mock('@/contexts/device.context', () => ({ useDevice: () => ({ isMobile: false, isTablet: false, isDesktop: true }) }))

function montar(no: React.ReactElement) {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot puro (sem Testing Library): o act é o que aplica a renderização
    act(() => { root.render(no) })
    return { host, texto: () => (host.textContent || '').replace(/\u00a0/g, ' '), desmontar: () => { act(() => { root.unmount() }); host.remove() } }
}

const pronto = montarRascunho(dados(), ESCOLHAS_COMPLETAS, '2026-12-29')
const comPendencia = montarRascunho(dados({ destinatario: { ...CLIENTE_SP, codigoMunicipio: null } }), ESCOLHAS_COMPLETAS, '2026-12-29')
const aberto = (r: typeof pronto, situacao: string): RascunhoAbertoNaTela => ({
    id: 'r1', saleId: 's1', vendaCodigo: 'VEN-0042', situacao, valorTotal: r.rascunho.total.vNF, destinatario: 'Construtora Ficticia S.A.', pendencias: r.pendencias.length,
    atualizadoEm: '2026-12-29', notaSaidaId: null, notaSituacao: null, rascunho: r.rascunho, lista: r.pendencias, escolhas: ESCOLHAS_COMPLETAS,
    xml: r.pendencias.length ? { ok: false, motivo: 'pendência' } : { ok: true, xml: '<NFe/>', chave: '43261211222333000181550010000005011234567890' },
})

describe('o DANFE do rascunho', () => {
    it('tem a tarja, o emitente, o destinatário, os itens e o total da nota do rascunho', () => {
        const t = montar(<DanfeDoRascunho r={pronto.rascunho} chave="43261211222333000181550010000005011234567890" />)
        expect(TARJA_DO_RASCUNHO).toBe('SEM VALOR FISCAL — RASCUNHO')
        expect(t.host.querySelector('[data-tarja]')?.textContent).toBe('SEM VALOR FISCAL — RASCUNHO')
        expect(t.texto()).toContain('DANFE')
        expect(t.texto()).toContain('Esquadrias Ficticias Ltda')
        expect(t.texto()).toContain('Construtora Ficticia S.A.')
        expect(t.texto()).toContain('11.444.777/0001-61')
        expect(t.texto()).toContain('Janela de correr 1200 x 1000 PVC branco')
        expect(t.texto()).toContain('4.150,55')
        expect(t.texto()).toContain('4326 1211 2223 3300 0181 5500 1000 0005 0112 3456 7890')
        // fundo branco, retrato A4
        const folha = t.host.querySelector('[data-danfe-rascunho]') as HTMLElement
        expect([folha.style.width, folha.style.background]).toEqual(['210mm', 'rgb(255, 255, 255)'])
        t.desmontar()
    })
})

describe('a tela de emissão', () => {
    it('a pendência aparece na seção dela, com onde preencher, e o "Emitir NF-e" fica travado', () => {
        const t = montar(<TelaDeEmissao aberto={aberto(comPendencia, 'RASCUNHO')} podeEditar aoMudar={() => {}} aoFechar={() => {}} />)
        const lista = t.host.querySelector('[data-pendencias="Destinatário"]')
        expect(lista?.textContent?.replace(/\u00a0/g, ' ')).toBe('cMun: falta o código IBGE do município do cliente (7 dígitos). Onde: esta tela, seção Destinatário')
        expect(t.host.querySelector('[data-pendencias="Emitente"]')).toBeNull()
        const emitir = [...t.host.querySelectorAll('button')].find((b) => b.textContent?.includes('Emitir NF-e')) as HTMLButtonElement
        expect(emitir.disabled).toBe(true)
        t.desmontar()
    })

    it('sem pendência: "Emitir NF-e" habilitado e o total da nota na seção de totais', () => {
        const t = montar(<TelaDeEmissao aberto={aberto(pronto, 'PRONTA')} podeEditar aoMudar={() => {}} aoFechar={() => {}} />)
        const emitir = [...t.host.querySelectorAll('button')].find((b) => b.textContent?.includes('Emitir NF-e')) as HTMLButtonElement
        expect(emitir.disabled).toBe(false)
        expect(t.host.querySelector('[data-total-da-nota]')?.textContent?.replace(/\u00a0/g, ' ')).toBe('R$ 4.150,55')
        t.desmontar()
    })

    it('quem só vê o Fiscal não tem Salvar nem Emitir', () => {
        const t = montar(<TelaDeEmissao aberto={aberto(pronto, 'PRONTA')} podeEditar={false} aoMudar={() => {}} aoFechar={() => {}} />)
        const rotulos = [...t.host.querySelectorAll('button')].map((b) => b.textContent)
        expect(rotulos.some((x) => x?.includes('Emitir NF-e'))).toBe(false)
        expect(rotulos.some((x) => x === 'Salvar')).toBe(false)
        t.desmontar()
    })
})

describe('"Emitir NF-e" na lista de vendas', () => {
    const VENDA: SaleRow = {
        id: 'v1', sale_code: 'VEN-0042', budget_id: null, productName: 'Janela', quantity: 1, unitPrice: 4150.55, finalValue: 4150.55, commissionAmount: 0,
        customerName: 'Construtora Ficticia', sellerName: 'Vendedor', description: '', saleDate: '2026-12-20', status: 'COMPLETED', paymentMethod: 'PIX',
        installments: 1, saleType: 'FROM_BUDGET', receiptUrl: null, requiresReview: false,
    }
    const acoes = { onVer: () => {}, onLancarPagamento: () => {}, onCancelar: () => {}, onExcluir: () => {} }
    const botao = (host: HTMLElement) => host.querySelector('[data-emitir-nfe]') as HTMLButtonElement | null

    it('com o Fiscal: habilitado, e o clique entrega a venda', () => {
        const chamadas: string[] = []
        const t = montar(<ListaDeVendas rows={[VENDA]} actions={acoes} emissao={{ podeEmitir: true, aoEmitir: (v) => chamadas.push(v.id) }} />)
        expect(botao(t.host)?.disabled).toBe(false)
        act(() => { botao(t.host)?.click() })
        expect(chamadas).toEqual(['v1'])
        t.desmontar()
    })

    it('só com vendas: desabilitado, com a explicação', () => {
        const t = montar(<ListaDeVendas rows={[VENDA]} actions={acoes} emissao={{ podeEmitir: false, aoEmitir: () => { throw new Error('não deveria') } }} />)
        expect(botao(t.host)?.disabled).toBe(true)
        expect(EXPLICACAO_SEM_FISCAL).toBe('Emitir NF-e exige permissão de edição no módulo Fiscal. Peça ao administrador.')
        t.desmontar()
    })

    it('a venda cancelada não emite nota; sem a prop (a ficha do cliente), não há botão', () => {
        const t = montar(<ListaDeVendas rows={[{ ...VENDA, status: 'CANCELLED' }]} actions={acoes} emissao={{ podeEmitir: true, aoEmitir: () => {} }} />)
        expect(botao(t.host)).toBeNull()
        t.desmontar()
        const t2 = montar(<ListaDeVendas rows={[VENDA]} actions={acoes} />)
        expect(botao(t2.host)).toBeNull()
        t2.desmontar()
    })
})

describe('a confecção da nota: itens, quantidades, saldo e edição manual', () => {
    const PVC = ITEM_PVC.saleItemId
    const escolhas = { ...ESCOLHAS_COMPLETAS, itens: { [PVC]: { quantidade: 23, valorUnitario: { valor: 40, motivo: 'preço combinado' } } } }
    const r = montarRascunho(dadosDoPvc(), escolhas, '2026-12-29', { esta: { id: 'n2', criadoEm: 't2' }, outras: [{ id: 'n1', criadoEm: 't1', quantidades: { [PVC]: 20 } }] })
    const historico = [
        { em: '2026-12-29T13:05:00Z', por: 'u1', porNome: 'Ana Ficticia', tipo: 'CRIADA' as const },
        { em: '2026-12-29T13:07:00Z', por: 'u1', porNome: 'Ana Ficticia', tipo: 'AJUSTE' as const, item: 'Perfil de PVC branco 60 mm', campo: 'valor unitário', de: null as number | null, para: 40, motivo: 'preço combinado' },
    ]
    const ab = (): RascunhoAbertoNaTela => ({ ...aberto(r, 'RASCUNHO'), escolhas, avisos: r.avisos, historico })
    const corpos: unknown[] = []
    beforeEach(() => {
        corpos.length = 0
        ;(global as unknown as { fetch: unknown }).fetch = async (_u: string, init?: { body?: string }) => { corpos.push(init?.body ? JSON.parse(init.body) : null); return { ok: true, json: async () => ab() } }
    })
    const botao = (host: HTMLElement, texto: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto) as HTMLButtonElement

    it('vendido / já em outras notas / nesta nota / saldo por item; o valor alterado tem a marca, o motivo e o da venda ao lado; o histórico mostra quem e o motivo', () => {
        const t = montar(<TelaDeEmissao aberto={ab()} podeEditar aoMudar={() => {}} aoFechar={() => {}} aoNovaDaVenda={() => {}} />)
        expect((t.host.querySelector(`input[data-quantidade="${PVC}"], [data-quantidade="${PVC}"] input`) as HTMLInputElement).value).toBe('23')
        expect(t.host.querySelector(`[data-saldo="${PVC}"]`)?.textContent).toBe('0')
        expect(t.texto()).toContain('Já em outras notas')
        expect(t.host.querySelector('[data-manual="valorUnitario"]')?.textContent).toBe('alterado manualmente')
        expect(t.texto()).toContain('da venda: R$ 37,37')
        expect(t.host.querySelector('[data-historico]')?.textContent?.replace(/\u00a0/g, ' ')).toContain('Ana Ficticia · alterou valor unitário em Perfil de PVC branco 60 mm: de o valor da venda para 40 — motivo: preço combinado')
        expect(t.host.querySelector('[data-avisos]')?.textContent).toContain('o valor do item difere do proporcional da venda')
        expect(t.host.querySelector('[data-nova-da-venda]')).not.toBeNull()
        t.desmontar()
    })

    it('"Excluir desta nota" e Salvar: o PUT leva o item excluído (a nota leva o que for colocado)', async () => {
        const t = montar(<TelaDeEmissao aberto={ab()} podeEditar aoMudar={() => {}} aoFechar={() => {}} />)
        act(() => { (t.host.querySelector(`[data-excluir="${PVC}"]`) as HTMLButtonElement).click() })
        await act(async () => { botao(t.host, 'Salvar').click() })
        expect(corpos).toEqual([{ escolhas: { ...escolhas, itens: { [PVC]: { ...escolhas.itens[PVC], excluido: true } } } }])
        t.desmontar()
    })

    it('alterar o ICMS: sem motivo o "Aplicar e salvar" fica travado; com o motivo, o PUT leva o ajuste e o motivo', async () => {
        const t = montar(<TelaDeEmissao aberto={ab()} podeEditar aoMudar={() => {}} aoFechar={() => {}} />)
        const celula = t.host.ownerDocument.querySelector(`[data-tributo="${PVC}:ICMS"]`) as HTMLElement
        act(() => { (celula.querySelector('button') as HTMLButtonElement).click() })
        const aplicar = () => document.querySelector('[data-aplicar-edicao]') as HTMLButtonElement
        expect(aplicar().disabled).toBe(true)
        const area = document.querySelector('[data-motivo]') as HTMLTextAreaElement
        const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
        act(() => { set.call(area, 'convênio do cliente'); area.dispatchEvent(new Event('input', { bubbles: true })) })
        expect(aplicar().disabled).toBe(false)
        await act(async () => { aplicar().click() })
        const enviado = corpos[0] as { escolhas: { itens: Record<string, { tributos?: Record<string, unknown> }> } }
        expect(enviado.escolhas.itens[PVC].tributos).toEqual({ ICMS: { base: 852.73, aliquota: 17, valor: null, motivo: 'convênio do cliente' } })
        t.desmontar()
    })
})

