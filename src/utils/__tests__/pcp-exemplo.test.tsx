/**
 * O MODO EXEMPLO (dono do produto, 25/12/2026: "clientes fake, só para fazer o teste se está funcionando"). A fixture passa pelo MESMO motor
 * (montador, cronograma, cores, transição) e o botão só existe fora da produção. Nada é gravado: as ações no exemplo não chamam a API.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { agirNoExemplo, exemploDisponivel, fimManualNoExemplo, finsDoExemplo, idDoExemplo, materiaisDoExemplo, obrasDoExemplo, pedidosDoExemplo, quadroDoExemplo, registrosDoExemplo } from '@/utils/pcp/pcp-exemplo'
import { dataBR, diasAntes, diasAte } from '@/utils/pcp/datas-do-pcp'
import { agendaDoComprador, estadoNoPcp, pedidosPorVenda } from '@/utils/pcp/pedidos-de-compra'
import { consolidarParaCompra } from '@/page-parts/pcp/relatorio-da-categoria.component'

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
// 26/12/2026: os nomes trocaram — a agenda é o PCP (/producao/pcp) e o quadro são os Pedidos (/producao/pedidos)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Pedidos = require('@/pages/producao/pcp').default as React.ComponentType
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Pcp = require('@/pages/producao/pedidos').default as React.ComponentType

const HOJE = '2026-12-25'

describe('a fixture: as datas relativas a hoje, os estados e as cores pelo mesmo motor', () => {
    it('10 vendas nomeadas como exemplo, entregas de hoje+10 a hoje+120, uma em março, a de 15/04; 3 a 15 dias de instalação; o catálogo inteiro (11) por venda', () => {
        const obras = obrasDoExemplo(HOJE)
        expect(obras).toHaveLength(10)
        expect(obras.every((o) => /^Cliente Exemplo \d+$/.test(o.cliente ?? ''))).toBe(true)
        expect(obras.map((o) => diasAte(o.entrega, HOJE))).toEqual([10, 20, 30, 55, 70, 95, 120, 61, 70, 111])
        expect(obras.some((o) => o.entrega.slice(5, 7) === '03')).toBe(true)
        expect(obras.find((o) => o.codigoDaVenda === 'EX-10')?.entrega).toBe('2027-04-15')
        expect(obras.map((o) => o.diasInstalacao)).toEqual([5, 8, 3, 12, 10, 6, 15, 7, 4, 5])
        // ids válidos (uuid) também para a venda 10
        expect(obras.every((o) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(o.vendaId))).toBe(true)
        expect(pedidosDoExemplo(HOJE)).toHaveLength(110)
        // a obra 10 tem a lista de materiais (PVC e alumínio): as categorias fora dela não se aplicam
        const obra10 = pedidosDoExemplo(HOJE).filter((p) => p.codigoDaVenda === 'EX-10')
        expect(obra10.filter((p) => !p.seAplica).map((p) => p.categoria)).toEqual(['ACESSORIOS_VEDACAO', 'INSTALACAO', 'PORTA', 'MARCO', 'ADICIONAL'])
        expect(materiaisDoExemplo(idDoExemplo(10), 'PERFIL').materiais.map((m) => m.familia)).toEqual(['PVC', 'PVC', 'ALUMINIO', 'ALUMINIO', 'PVC', 'PVC'])
        // 26/12/2026: o pedido 10 agrupa três precificações (IA-901 e IA-903 de PVC, IA-902 de alumínio); o laminado 8 mm está nas três e soma na compra;
        // o marco SF92 da sala e da cozinha soma; o SF90 (outro código) não; e o item manual fica nomeado
        expect(consolidarParaCompra(materiaisDoExemplo(idDoExemplo(10), 'VIDRO').materiais).map((l) => [l.codigo, l.quantidade, l.parcelas.map((p) => p.origem)])).toEqual([
            ['VD-LAM8', 11.8, ['IA-901', 'IA-902', 'IA-903']], ['VD-TEMP10', 5.1, ['IA-902']],
        ])
        expect(consolidarParaCompra(materiaisDoExemplo(idDoExemplo(10), 'PERFIL').materiais).map((l) => [l.codigo, l.quantidade])).toEqual([
            ['SF92/WOLFF', 36.9], ['SF93/WOLFF', 31.2], ['VZ101/VEZA', 18.4], ['VZ205/VEZA', 9.6], ['SF90/WOLFF', 8.4],
        ])
        expect(materiaisDoExemplo(idDoExemplo(10), 'VIDRO').itensSemCalculo).toEqual(['Instalação e arremates (produto manual)'])
        // em outro dia, as mesmas distâncias: o exemplo nunca envelhece
        expect(obrasDoExemplo('2027-06-01').map((o) => diasAte(o.entrega, '2027-06-01'))).toEqual([10, 20, 30, 55, 70, 95, 120, 61, 70, 111])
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
        expect(estado(5, 'VIDRO')).toBe('AGUARDANDO')
        expect(estado(8, 'PERFIL')).toBe('EPOCA_DE_COMPRAR')
        const contagem = p.reduce<Record<string, number>>((a, x) => ({ ...a, [estadoNoPcp(x, HOJE)]: (a[estadoNoPcp(x, HOJE)] ?? 0) + 1 }), {})
        // os CINCO estados aparecem no exemplo (26/12/2026)
        expect(Object.keys(contagem).sort()).toEqual(['AGUARDANDO', 'COMPRADO', 'EPOCA_DE_COMPRAR', 'RECEBIDO', 'VENCIDO'])
    })
    // 25/12/2026: "15/04 eu entrego o cliente Joãozinho. Em 15/02 vai estar mencionado que deve ser feito o orçamento daquele material" — a venda
    // 10 prova o caso pelo mesmo motor: 5 dias de instalação (10 a 14/04), a produção em 09/04, e os prazos do Perfil contando de 09/04
    it('a venda 10 (entrega 15/04): instalação 10–14/04, produção 09/04, "Orçar Perfil · p/ 15/04" em 15/02 até 20/02, comprar 20/02, receber 05/03', () => {
        const a = agendaDoComprador(pedidosDoExemplo(HOJE), HOJE)
        const dia = (d: string) => a.dias.find((x) => x.dia === d)!
        expect(dia('2027-04-15').entregas.map((v) => v.codigoDaVenda)).toEqual(['EX-10'])
        expect(['2027-04-10', '2027-04-11', '2027-04-12', '2027-04-13', '2027-04-14'].map((d) => dia(d).instalacao.filter((m) => m.venda.codigoDaVenda === 'EX-10').map((m) => [m.venda.codigoDaVenda, m.n]))).toEqual(
            [[['EX-10', 1]], [['EX-10', 2]], [['EX-10', 3]], [['EX-10', 4]], [['EX-10', 5]]],
        )
        expect(dia('2027-04-09').producao.map((m) => m.venda.codigoDaVenda)).toEqual(['EX-10'])
        const perfil = (d: string, tipo: 'ORCAR' | 'COMPRAR' | 'RECEBER') => dia(d).tarefas[tipo].filter((t) => t.pedido.codigoDaVenda === 'EX-10' && t.pedido.categoria === 'PERFIL')
        expect(perfil('2027-02-15', 'ORCAR').map((t) => [t.ate, t.cor])).toEqual([['2027-02-20', 'AGUARDANDO']])
        expect(perfil('2027-02-20', 'COMPRAR')).toHaveLength(1)
        expect(perfil('2027-03-05', 'RECEBER')).toHaveLength(1)
        expect(a.codigos.has(idDoExemplo(10))).toBe(false)
    })
    // 25/12/2026: "5 dias para negociar [o perfil], então vai de 25/12 até 30/12" — a venda 8 prova o caso pelo mesmo motor
    it('a venda 8: o Perfil começa a orçar HOJE e vai até o limite de compra, 5 dias depois; a 5 e a 9 entregam no mesmo dia e levam o código', () => {
        const a = agendaDoComprador(pedidosDoExemplo(HOJE), HOJE)
        const orcar = a.dias.find((x) => x.dia === HOJE)!.tarefas.ORCAR.find((t) => t.pedido.codigoDaVenda === 'EX-8' && t.pedido.categoria === 'PERFIL')!
        expect([orcar.dia, orcar.ate, orcar.desde, orcar.cor]).toEqual([HOJE, '2026-12-30', null, 'EPOCA_DE_COMPRAR'])
        expect([...a.codigos.values()].sort()).toEqual(['EX-5', 'EX-9'])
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
    // 26/12/2026: o fim da produção manual também vive só na tela do exemplo, com a MESMA recusa da rota
    it('o fim manual no exemplo: a obra 7 começa manual (hoje + 100, calculado hoje + 104); depois da entrega recusa; nulo volta à calculada', () => {
        const fins = finsDoExemplo(HOJE)
        const v7 = (q: ReturnType<typeof quadroDoExemplo>) => pedidosPorVenda(q.pedidos).find((v) => v.vendaId === idDoExemplo(7))!
        expect(v7(quadroDoExemplo(HOJE))).toMatchObject({ fimProducao: diasAntes(HOJE, -100), fimProducaoCalculado: diasAntes(HOJE, -104), fimProducaoManual: true })
        const entrega10 = diasAntes(HOJE, -111)
        expect(fimManualNoExemplo(HOJE, fins, idDoExemplo(10), diasAntes(HOJE, -112))).toEqual({ ok: false, erro: `O fim da produção (${dataBR(diasAntes(HOJE, -112))}) não pode cair depois do término da instalação, a entrega da obra (${dataBR(entrega10)}).` })
        const g = fimManualNoExemplo(HOJE, fins, idDoExemplo(10), diasAntes(HOJE, -90))
        expect(g.ok).toBe(true)
        const p10 = pedidosPorVenda(quadroDoExemplo(HOJE, registrosDoExemplo(HOJE), g.fins).pedidos).find((v) => v.vendaId === idDoExemplo(10))!
        expect([p10.fimProducao, p10.fimProducaoManual]).toEqual([diasAntes(HOJE, -90), true])
        const volta = fimManualNoExemplo(HOJE, g.fins!, idDoExemplo(7), null)
        expect(v7(quadroDoExemplo(HOJE, registrosDoExemplo(HOJE), volta.fins))).toMatchObject({ fimProducao: diasAntes(HOJE, -104), fimProducaoManual: false })
        expect(fimManualNoExemplo(HOJE, fins, 'outra', null)).toEqual({ ok: false, erro: 'A venda não é uma obra do exemplo.' })
        // imutável
        expect(fins).toEqual({ [idDoExemplo(7)]: diasAntes(HOJE, -100) })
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
        expect(host.querySelectorAll('[data-entrega-da-venda]')).toHaveLength(10)
        // a AGENDA (25/12/2026): a obra 10 só tem o nome na entrega (hoje + 111), na instalação e na produção; o Perfil dela, sem nome, cai em
        // hoje + 52 (15/02 quando hoje é 25/12); o Perfil da obra 8 começa a orçar HOJE
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
        const celula = (d: string, c: string) => host.querySelector(`tr[data-dia-da-agenda="${d}"] [data-celula="${c}"]`) as HTMLElement
        expect(celula(diasAntes(hoje, -111), 'entrega').querySelector(`[data-entrega-da-venda="${idDoExemplo(10)}"]`)?.textContent).toContain('Cliente Exemplo 10')
        expect(celula(diasAntes(hoje, -111), 'entrega').textContent).toContain('Instalação: 5 d')
        const marco = (d: string, c: string) => celula(d, c).querySelector(`[data-venda="${idDoExemplo(10)}"]`)?.textContent
        expect(marco(diasAntes(hoje, -106), 'instalacao')).toBe('Cliente Exemplo 10 · 1/5')
        expect(marco(diasAntes(hoje, -110), 'instalacao')).toBe('Cliente Exemplo 10 · 5/5')
        expect(marco(diasAntes(hoje, -105), 'producao')).toBe('Cliente Exemplo 10 · fim')
        const orcar10 = celula(diasAntes(hoje, -52), 'ORCAR').querySelector(`[data-tarefa="${idDoExemplo(10)}/PERFIL/ORCAR"]`) as HTMLElement
        const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
        expect(orcar10.textContent).toBe(`Orçar Perfil · p/ ${ddmm(diasAntes(hoje, -111))} · até ${ddmm(diasAntes(hoje, -57))}`)
        expect(celula(hoje, 'ORCAR').querySelector(`[data-tarefa="${idDoExemplo(8)}/PERFIL/ORCAR"]`)).not.toBeNull()
        const chave = 'e0000000-0000-4000-8000-000000000005/VIDRO'
        const cores = () => Array.from(host.querySelectorAll(`[data-tarefa^="${chave}/"]`)).map((b) => [b.getAttribute('data-tipo'), b.getAttribute('data-cor')])
        expect(cores()).toEqual([['ORCAR', 'transparent'], ['COMPRAR', 'transparent'], ['RECEBER', 'transparent']])
        await act(async () => { (host.querySelector(`[data-tarefa="${chave}/COMPRAR"]`) as HTMLElement).click() })
        await act(async () => { (document.querySelector(`[data-painel-da-categoria="${chave}"] [data-acao="COMPRAR"]`) as HTMLElement).click() })
        // comprado: as tarefas do vidro ficam azuis, cada uma no seu dia (a de receber aguarda)
        expect(cores()).toEqual([['ORCAR', '#2563eb'], ['COMPRAR', '#2563eb'], ['RECEBER', '#2563eb']])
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
    it('nos Pedidos do exemplo, o fim manual e o Comprado do pop-up mudam só esta aba, sem chamar a API', async () => {
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
        window.sessionStorage.setItem('pc.pcp.exemplo', JSON.stringify({ ativo: true, hoje, registros: registrosDoExemplo(hoje) }))
        const { host, chamadas } = await montarPedidos('preview', Pcp)
        const v7 = idDoExemplo(7)
        const fim7 = () => host.querySelector(`[data-venda-no-pcp="${v7}"]`)!.closest('tr')!.querySelector('[data-fim-da-producao]') as HTMLElement
        expect([fim7().getAttribute('data-fim-da-producao'), fim7().getAttribute('data-fim-manual')]).toEqual([diasAntes(hoje, -100), 'sim'])
        await act(async () => { (host.querySelector(`[data-editar-fim="${v7}"]`) as HTMLElement).click() })
        await act(async () => { (document.querySelector(`[data-editar-fim-da-obra="${v7}"] [data-voltar-calculada]`) as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect([fim7().getAttribute('data-fim-da-producao'), fim7().getAttribute('data-fim-manual')]).toEqual([diasAntes(hoje, -104), 'nao'])
        const chave = `${idDoExemplo(5)}/VIDRO`
        await act(async () => { (host.querySelector(`[data-celula-do-pcp="${chave}"]`) as HTMLElement).click() })
        await act(async () => { (document.querySelector(`[data-popup-da-celula="${chave}"] [data-acao="COMPRAR"]`) as HTMLElement).click() })
        expect(host.querySelector(`[data-celula-do-pcp="${chave}"]`)?.getAttribute('data-estado')).toBe('COMPRADO')
        expect(chamadas.filter((x) => x.startsWith('PUT'))).toEqual([])
        const guardado = JSON.parse(window.sessionStorage.getItem('pc.pcp.exemplo') ?? '{}') as { fins: Record<string, string> }
        expect(guardado.fins).toEqual({})
    })
})
