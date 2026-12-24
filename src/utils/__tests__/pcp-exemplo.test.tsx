/**
 * O MODO EXEMPLO (dono do produto, 25/12/2026: "clientes fake, só para fazer o teste se está funcionando"). A fixture passa pelo MESMO motor
 * (montador, cronograma, cores, transição) e o botão só existe fora da produção. Nada é gravado: as ações no exemplo não chamam a API.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { agirNoExemplo, exemploDisponivel, idDoExemplo, obrasDoExemplo, pedidosDoExemplo, quadroDoExemplo, registrosDoExemplo } from '@/utils/pcp/pcp-exemplo'
import { diasAntes, diasAte } from '@/utils/pcp/datas-do-pcp'
import { estadoNoPcp, faixasDaObra, linhaDoTempo, pedidosPorVenda } from '@/utils/pcp/pedidos-de-compra'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: /min-width/.test(query), media: query,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
})

jest.mock('next/router', () => ({ useRouter: () => ({ replace: () => Promise.resolve(true), push: () => Promise.resolve(true), query: {} }) }))
jest.mock('@/components/layout/layout.component', () => ({ Layout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
jest.mock('@/hooks/use-permissions.hook', () => ({
    ...jest.requireActual('@/hooks/use-permissions.hook'),
    usePermissions: () => ({ canView: () => true, canEdit: () => true }),
}))
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Pedidos = require('@/pages/producao/pedidos').default as React.ComponentType
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Pcp = require('@/pages/producao/pcp').default as React.ComponentType

const HOJE = '2026-12-25'

describe('a fixture: as datas relativas a hoje, os estados e as cores pelo mesmo motor', () => {
    it('10 vendas nomeadas como exemplo, entregas de hoje+10 a hoje+120, uma em março, uma em abril; 3 a 15 dias de instalação; 5 categorias por venda', () => {
        const obras = obrasDoExemplo(HOJE)
        expect(obras).toHaveLength(10)
        expect(obras.every((o) => /^Cliente Exemplo \d+ – Obra Teste$/.test(o.cliente ?? ''))).toBe(true)
        expect(obras.map((o) => diasAte(o.entrega, HOJE))).toEqual([10, 20, 30, 55, 70, 95, 120, 40, 80, 107])
        expect(obras.some((o) => o.entrega.slice(5, 7) === '03')).toBe(true)
        expect(obras.find((o) => o.codigoDaVenda === 'EX-10')?.entrega).toBe('2027-04-11')
        expect(obras.map((o) => o.diasInstalacao)).toEqual([5, 8, 3, 12, 10, 6, 15, 7, 4, 9])
        // ids válidos (uuid) também para a venda 10
        expect(obras.every((o) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(o.vendaId))).toBe(true)
        expect(pedidosDoExemplo(HOJE)).toHaveLength(50)
        // em outro dia, as mesmas distâncias: o exemplo nunca envelhece
        expect(obrasDoExemplo('2027-06-01').map((o) => diasAte(o.entrega, '2027-06-01'))).toEqual([10, 20, 30, 55, 70, 95, 120, 40, 80, 107])
    })
    it('os estados do PCP: a venda 1 toda verde; recebimento vencido (2/perfil); compra vencida (3/perfil); comprado; recebido; não comprado', () => {
        const p = pedidosDoExemplo(HOJE)
        const estado = (n: number, cat: string) => estadoNoPcp(p.find((x) => x.chave === `e0000000-0000-4000-8000-00000000000${n}/${cat}`)!, HOJE)
        expect(pedidosPorVenda(p)[0].situacao).toBe('COMPLETO')
        expect(estado(2, 'PERFIL')).toBe('VENCIDO')
        expect(p.find((x) => x.chave.endsWith('2/PERFIL'))!.status).toBe('COMPRADO')
        expect(estado(3, 'PERFIL')).toBe('VENCIDO')
        expect(p.find((x) => x.chave.endsWith('3/PERFIL'))!.status).toBe('ABERTO')
        expect(estado(4, 'PERFIL')).toBe('COMPRADO')
        expect(estado(2, 'VIDRO')).toBe('RECEBIDO')
        expect(estado(5, 'VIDRO')).toBe('NAO_COMPRADO')
        const contagem = p.reduce<Record<string, number>>((a, x) => ({ ...a, [estadoNoPcp(x, HOJE)]: (a[estadoNoPcp(x, HOJE)] ?? 0) + 1 }), {})
        expect(Object.keys(contagem).sort()).toEqual(['COMPRADO', 'NAO_COMPRADO', 'RECEBIDO', 'VENCIDO'])
    })
    it('o cronograma pelo mesmo motor: perfil da venda 7 (entrega +120) — cotação +80, compra +85, recebimento +95, entrega +120', () => {
        const t = linhaDoTempo(pedidosDoExemplo(HOJE), HOJE)
        // a ordem é a da entrega: a venda 7 (+120) é a última
        expect(t.map((x) => diasAte(x.venda.entrega, HOJE))).toEqual([10, 20, 30, 40, 55, 70, 80, 95, 107, 120])
        const perfil7 = t[9].sublinhas.find((s) => s.pedido.categoria === 'PERFIL')!
        expect(perfil7.bandeiras.map((b) => [b.tipo, diasAte(b.data, HOJE)])).toEqual([['COTACAO', 80], ['COMPRA', 85], ['RECEBIMENTO', 95], ['ENTREGA', 120]])
    })
    // 25/12/2026: "a obra que será entregue em abril deverá constar na coluna do dia 2 de março" — a venda 10 prova o caso pelo mesmo motor
    it('a venda 10 (entrega em ABRIL, 11/04): a negociação do Perfil começa em 02/03 e vai até 07/03, em cinza, na linha da obra', () => {
        const t = linhaDoTempo(pedidosDoExemplo(HOJE), HOJE)
        const obra10 = t.find((x) => x.venda.codigoDaVenda === 'EX-10')!
        expect(obra10.venda.entrega).toBe('2027-04-11')
        const perfil = faixasDaObra(obra10.sublinhas, HOJE).faixas.flat().find((b) => b.categoria === 'PERFIL' && b.fase === 'COMPRA')!
        expect([perfil.inicio, perfil.fim, perfil.cor, perfil.desde]).toEqual(['2027-03-02', '2027-03-07', 'NAO_COMPRADO', null])
    })
    // 25/12/2026: "5 dias para negociar [o perfil], então vai de 25/12 até 30/12" — a venda 8 prova o caso pelo mesmo motor
    it('a venda 8: o Perfil começa a negociação HOJE e vai 5 dias até o limite de compra, em cinza, na linha da obra', () => {
        const t = linhaDoTempo(pedidosDoExemplo(HOJE), HOJE)
        const obra8 = t.find((x) => x.venda.codigoDaVenda === 'EX-8')!
        const perfil = faixasDaObra(obra8.sublinhas, HOJE).faixas.flat().find((b) => b.categoria === 'PERFIL' && b.fase === 'COMPRA')!
        expect([perfil.inicio, perfil.fim, perfil.cor, perfil.desde]).toEqual([HOJE, '2026-12-30', 'NAO_COMPRADO', null])
        expect(diasAte(perfil.fim, perfil.inicio)).toBe(5)
    })
    it('a ação no exemplo usa a MESMA transição da rota: comprar, receber antes da compra recusa, reabrir', () => {
        const reg = registrosDoExemplo(HOJE)
        const venda5 = 'e0000000-0000-4000-8000-000000000005'
        const c = agirNoExemplo(reg, { vendaId: venda5, categoria: 'VIDRO', acao: 'COMPRAR', data: HOJE })
        expect(c.ok).toBe(true)
        const q = quadroDoExemplo(HOJE, c.registros)
        expect(q.pedidos.find((x) => x.chave === `${venda5}/VIDRO`)).toMatchObject({ status: 'COMPRADO', compradoEm: HOJE })
        expect(agirNoExemplo(c.registros!, { vendaId: venda5, categoria: 'VIDRO', acao: 'RECEBER', data: '2026-12-01' })).toEqual({ ok: false, erro: 'O recebimento não pode ser antes da compra.' })
        const r = agirNoExemplo(c.registros!, { vendaId: venda5, categoria: 'VIDRO', acao: 'REABRIR', data: null })
        expect(quadroDoExemplo(HOJE, r.registros).pedidos.find((x) => x.chave === `${venda5}/VIDRO`)!.status).toBe('ABERTO')
        // a lista original não muda (imutável)
        expect(reg.find((x) => x.vendaId === venda5)).toBeUndefined()
    })
    it('exemploDisponivel: fora da produção sim; em produção não', () => {
        expect(exemploDisponivel('production')).toBe(false)
        expect(exemploDisponivel('preview')).toBe(true)
        expect(exemploDisponivel('development')).toBe(true)
        expect(exemploDisponivel('')).toBe(true)
        expect(exemploDisponivel(undefined)).toBe(true)
    })
})

describe('o botão na tela', () => {
    const montadas: Array<{ root: ReturnType<typeof createRoot>; host: HTMLElement }> = []
    const AMBIENTE = process.env.NEXT_PUBLIC_VERCEL_ENV
    afterEach(() => {
        while (montadas.length) { const m = montadas.pop()!; act(() => m.root.unmount()); m.host.remove() }
        window.sessionStorage.clear()
        if (AMBIENTE === undefined) delete process.env.NEXT_PUBLIC_VERCEL_ENV; else process.env.NEXT_PUBLIC_VERCEL_ENV = AMBIENTE
    })
    async function montarPedidos(ambiente: string, Pagina: React.ComponentType = Pedidos) {
        process.env.NEXT_PUBLIC_VERCEL_ENV = ambiente
        const chamadas: string[] = []
        ;(global as unknown as { fetch: unknown }).fetch = async (url: string, init?: { method?: string }) => {
            chamadas.push(`${init?.method ?? 'GET'} ${url}`)
            return { ok: true, status: 200, json: async () => ({ hoje: HOJE, estrutura: { previsao: true, prazos: true, cotacao: true, pedidos: true }, podeEditar: true, categorias: [] as unknown[], pedidos: [] as unknown[], avisos: [] as string[] }) }
        }
        const host = document.createElement('div')
        document.body.appendChild(host)
        const root = createRoot(host)
        montadas.push({ root, host })
        // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
        await act(async () => { root.render(<Pagina />) })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        return { host, chamadas }
    }
    it('em produção o botão não existe', async () => {
        const { host } = await montarPedidos('production')
        expect(host.querySelector('[data-alternar-exemplo]')).toBeNull()
    })
    it('no preview: o botão liga o exemplo, a faixa avisa, e Comprado muda a tela sem chamar a API', async () => {
        const { host, chamadas } = await montarPedidos('preview')
        const botao = host.querySelector('[data-alternar-exemplo]') as HTMLElement
        expect(botao.textContent).toBe('Ver com dados de exemplo')
        await act(async () => { botao.click() })
        expect(host.querySelector('[data-faixa-do-exemplo]')?.textContent).toContain('Dados de exemplo — nada é gravado')
        expect(host.querySelectorAll('[data-pedido-da-venda]')).toHaveLength(10)
        // os DOIS EIXOS (25/12/2026): a linha da obra 10 é a do dia da entrega dela (hoje + 107), e o Perfil dela está na coluna de hoje + 67
        // (no fim de dezembro, 02/03 — "deverá constar na coluna do dia 2 de março"); o Perfil da obra 8 está na coluna de HOJE
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
        const linha10 = host.querySelector(`tr[data-linha-da-obra="${idDoExemplo(10)}"]`) as HTMLElement
        expect(linha10.getAttribute('data-linha-do-dia')).toBe(diasAntes(hoje, -107))
        expect(linha10.querySelector('[data-instalacao]')?.textContent).toBe('9 d')
        const perfil10 = linha10.querySelector(`[data-dia="${diasAntes(hoje, -67)}"] [data-barra="${idDoExemplo(10)}/PERFIL"]`)
        expect(perfil10?.getAttribute('data-fase')).toBe('COMPRA')
        expect(perfil10?.querySelector('[data-rotulo-da-barra]')?.textContent).toBe('Perfil')
        expect(host.querySelector(`tr[data-linha-da-obra="${idDoExemplo(8)}"] [data-dia="${hoje}"] [data-barra="${idDoExemplo(8)}/PERFIL"]`)?.getAttribute('data-fase')).toBe('COMPRA')
        const chave = 'e0000000-0000-4000-8000-000000000005/VIDRO'
        const fases = () => Array.from(host.querySelectorAll(`[data-barra="${chave}"]`)).map((b) => b.getAttribute('data-fase'))
        expect(new Set(fases())).toEqual(new Set(['COMPRA', 'RECEBIMENTO_PREVISTO']))
        await act(async () => { (host.querySelector(`[data-barra="${chave}"]`) as HTMLElement).click() })
        await act(async () => { (document.querySelector(`[data-painel-da-categoria="${chave}"] [data-acao="COMPRAR"]`) as HTMLElement).click() })
        // comprado: a barra vira o recebimento, azul
        expect(new Set(fases())).toEqual(new Set(['RECEBIMENTO']))
        expect(host.querySelector(`[data-barra="${chave}"]`)?.getAttribute('data-cor')).toBe('#2563eb')
        expect(chamadas.filter((c) => c.startsWith('PUT'))).toEqual([])
        // o estado do exemplo fica na aba, para o PCP refletir
        const guardado = JSON.parse(window.sessionStorage.getItem('pc.pcp.exemplo') ?? '{}') as { registros: Array<{ vendaId: string; categoria: string; status: string }> }
        expect(guardado.registros.find((r) => r.vendaId === 'e0000000-0000-4000-8000-000000000005' && r.categoria === 'VIDRO')?.status).toBe('COMPRADO')
    })
    it('o PCP lê o estado do exemplo que os Pedidos deixaram nesta aba: a célula marcada como comprada fica azul', async () => {
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
        const venda5 = 'e0000000-0000-4000-8000-000000000005'
        const c = agirNoExemplo(registrosDoExemplo(hoje), { vendaId: venda5, categoria: 'VIDRO', acao: 'COMPRAR', data: hoje })
        window.sessionStorage.setItem('pc.pcp.exemplo', JSON.stringify({ ativo: true, hoje, registros: c.registros }))
        const { host, chamadas } = await montarPedidos('preview', Pcp)
        expect(host.querySelector('[data-faixa-do-exemplo]')).not.toBeNull()
        const celula = host.querySelector(`[data-celula-do-pcp="${venda5}/VIDRO"]`) as HTMLElement
        expect(celula.getAttribute('data-estado')).toBe('COMPRADO')
        expect(celula.getAttribute('data-cor')).toBe('#2563eb')
        expect(host.querySelector('[data-linha-completa="sim"] [data-venda-no-pcp="e0000000-0000-4000-8000-000000000001"]')).not.toBeNull()
        expect(chamadas.filter((x) => x.startsWith('PUT'))).toEqual([])
    })
})
