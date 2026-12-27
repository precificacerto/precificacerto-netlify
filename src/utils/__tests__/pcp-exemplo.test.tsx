/**
 * O MODO EXEMPLO (dono do produto, 25/12/2026: "clientes fake, só para fazer o teste se está funcionando"). A fixture passa pelo MESMO motor
 * (montador, cronograma, cores, transição) e o botão só existe fora da produção. Nada é gravado: as ações no exemplo não chamam a API.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { adicionaisDoExemplo, adicionalNoExemplo, agirNoExemplo, finalizadasDoExemplo, finalizarNoExemplo, entregaDaObra8, exemploDisponivel, fimManualNoExemplo, finsDoExemplo, idDoExemplo, materiaisDoExemplo, obrasDoExemplo, pedidosDoExemplo, quadroDoExemplo, registrosDoExemplo } from '@/utils/pcp/pcp-exemplo'
import { cronogramaDaObra, dataBR, diasAntes, diasAte } from '@/utils/pcp/datas-do-pcp'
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
        // a 8 sai de `entregaDaObra8` (o dia da semana de hoje decide): conferida no caso da obra 8
        expect(obras.map((o) => diasAte(o.entrega, HOJE)).filter((_, i) => i !== 7)).toEqual([10, 20, 30, 55, 70, 95, 120, 70, 111])
        expect(obras.some((o) => o.entrega.slice(5, 7) === '03')).toBe(true)
        expect(obras.find((o) => o.codigoDaVenda === 'EX-10')?.entrega).toBe('2027-04-15')
        expect(obras.map((o) => o.diasInstalacao)).toEqual([5, 8, 3, 12, 10, null, 15, 7, 4, 5])
        // ids válidos (uuid) também para a venda 10
        expect(obras.every((o) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(o.vendaId))).toBe(true)
        // 12 colunas por obra: o catálogo (11) com a Porta em três (portas internas, em ACM, portão de garagem) e o Marco dentro de Portas internas
        expect(pedidosDoExemplo(HOJE)).toHaveLength(120)
        // a obra 10 tem a lista de materiais (PVC, alumínio e portas internas com o marco): as colunas fora dela não se aplicam; sem item, o Adicional é "—"
        const obra10 = pedidosDoExemplo(HOJE).filter((p) => p.codigoDaVenda === 'EX-10')
        expect(obra10.filter((p) => !p.seAplica).map((p) => p.categoria)).toEqual(['ACESSORIOS_VEDACAO', 'INSTALACAO', 'PORTA_ACM', 'PORTAO_GARAGEM', 'ADICIONAL'])
        // 26/12/2026: "Marco entra na mesma categoria das portas internas" — no relatório da coluna, a parte de cada linha
        expect(materiaisDoExemplo(idDoExemplo(10), 'PORTA_INTERNA').materiais.map((m) => [m.codigo, m.familia, m.parte])).toEqual([
            ['PI-80/MJ', 'PORTA_INTERNA_MJ', 'Porta'], ['BT-80/MJ', 'PORTA_INTERNA_MJ', 'Porta'], ['MC-80/MJ', 'PORTA_INTERNA_MJ', 'Marco'],
        ])
        // 26/12/2026: "quando aquele cliente não tiver aquela categoria [...] que fique um traço" — a maioria das células do exemplo é "—"
        const todas = pedidosDoExemplo(HOJE)
        expect(todas.filter((p) => !p.seAplica).length).toBeGreaterThan(todas.length / 2)
        expect(todas.filter((p) => p.codigoDaVenda === 'EX-4' && p.seAplica).map((p) => p.categoria)).toEqual(['PERFIL', 'REFORCO', 'VIDRO'])
        // a obra 3 tem um item ADICIONAL escrito (o exemplo do item livre)
        expect(todas.find((p) => p.codigoDaVenda === 'EX-3' && p.categoria === 'ADICIONAL')).toMatchObject({ seAplica: true, descricao: 'Fechadura eletrônica da porta da sala', limiteCompra: { data: diasAntes(HOJE, -3) }, limiteRecebimento: { data: diasAntes(HOJE, -10) } })
        expect(materiaisDoExemplo(idDoExemplo(10), 'PORTA_ACM').materiais).toEqual([])
        // 26/12/2026: as precificações com material na coluna (o botão "Acessar PDF" de cada uma, desligado no exemplo), pelo número
        expect(materiaisDoExemplo(idDoExemplo(10), 'PERFIL').precificacoes.map((p) => [p.origem, p.familia, p.numero])).toEqual([['IA-901', 'PVC', '901'], ['IA-902', 'ALUMINIO', '902'], ['IA-903', 'PVC', '903']])
        expect(materiaisDoExemplo(idDoExemplo(10), 'PORTA_INTERNA').precificacoes.map((p) => p.origem)).toEqual(['IA-904'])
        expect(materiaisDoExemplo(idDoExemplo(10), 'PORTA_ACM').precificacoes).toEqual([])
        expect(materiaisDoExemplo(idDoExemplo(2), 'PERFIL').precificacoes).toEqual([])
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
        expect(obrasDoExemplo('2027-06-01').map((o) => diasAte(o.entrega, '2027-06-01')).filter((_, i) => i !== 7)).toEqual([10, 20, 30, 55, 70, 95, 120, 70, 111])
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
    // 10 prova o caso pelo mesmo motor, agora em dias úteis (26/12/2026): 5 dias úteis de instalação (09, 12, 13, 14 e 15/04), a produção em 08/04,
    // e os prazos do Perfil contando de 08/04 em dias corridos
    it('a venda 10 (finalização qui 15/04): instalação em 09, 12–15/04, produção 08/04, "Orçar Perfil · p/ 15/04" em 14/02 até 19/02, comprar 19/02, receber 04/03', () => {
        const a = agendaDoComprador(pedidosDoExemplo(HOJE), HOJE)
        const dia = (d: string) => a.dias.find((x) => x.dia === d)!
        expect(dia('2027-04-15').entregas.map((v) => v.codigoDaVenda)).toEqual(['EX-10'])
        expect(['2027-04-09', '2027-04-10', '2027-04-11', '2027-04-12', '2027-04-13', '2027-04-14', '2027-04-15'].map((d) => dia(d).instalacao.filter((m) => m.venda.codigoDaVenda === 'EX-10').map((m) => [m.venda.codigoDaVenda, m.n]))).toEqual(
            [[['EX-10', 1]], [], [], [['EX-10', 2]], [['EX-10', 3]], [['EX-10', 4]], [['EX-10', 5]]],
        )
        expect(dia('2027-04-08').producao.map((m) => m.venda.codigoDaVenda)).toEqual(['EX-10'])
        const perfil = (d: string, tipo: 'ORCAR' | 'COMPRAR' | 'RECEBER') => dia(d).tarefas[tipo].filter((t) => t.pedido.codigoDaVenda === 'EX-10' && t.pedido.categoria === 'PERFIL')
        expect(perfil('2027-02-14', 'ORCAR').map((t) => [t.ate, t.cor])).toEqual([['2027-02-19', 'AGUARDANDO']])
        expect(perfil('2027-02-19', 'COMPRAR')).toHaveLength(1)
        expect(perfil('2027-03-04', 'RECEBER')).toHaveLength(1)
        expect(a.codigos.has(idDoExemplo(10))).toBe(false)
    })
    // 25/12/2026: "5 dias para negociar [o perfil], então vai de 25/12 até 30/12" — a venda 8 prova o caso pelo mesmo motor
    it('a venda 8: o Perfil começa a orçar HOJE e vai até o limite de compra, 5 dias depois; a 5 e a 9 entregam no mesmo dia e levam o código', () => {
        // hoje + 53 (ter 16/02/2027 quando hoje é 25/12) é dia útil: a produção finaliza nele, e a obra finaliza 7 dias úteis depois (qui 25/02)
        expect(cronogramaDaObra(entregaDaObra8(HOJE), 7, null).fimProducao).toBe(diasAntes(HOJE, -53))
        expect(entregaDaObra8(HOJE)).toBe('2027-02-25')
        const a = agendaDoComprador(pedidosDoExemplo(HOJE), HOJE)
        const orcar = a.dias.find((x) => x.dia === HOJE)!.tarefas.ORCAR.find((t) => t.pedido.codigoDaVenda === 'EX-8' && t.pedido.categoria === 'PERFIL')!
        expect([orcar.dia, orcar.ate, orcar.desde, orcar.cor]).toEqual([HOJE, '2026-12-30', null, 'EPOCA_DE_COMPRAR'])
        expect([...a.codigos.values()].sort()).toEqual(['EX-5', 'EX-9'])
        // quando hoje + 53 cai num sábado (hoje 22/12 → sáb 13/02), a produção finaliza na sexta antes (12/02)
        expect(cronogramaDaObra(entregaDaObra8('2026-12-22'), 7, null).fimProducao).toBe('2027-02-12')
    })
    it('a ação no exemplo usa a MESMA transição da rota: comprar, receber antes da compra recusa, reabrir', () => {
        const reg = registrosDoExemplo(HOJE)
        const venda5 = 'e0000000-0000-4000-8000-000000000005'
        const c = agirNoExemplo(reg, { vendaId: venda5, categoria: 'VIDRO', acao: 'COMPRAR', data: HOJE }, adicionaisDoExemplo(HOJE))
        expect(c.ok).toBe(true)
        const q = quadroDoExemplo(HOJE, c.registros)
        expect(q.pedidos.find((x) => x.chave === `${venda5}/VIDRO`)).toMatchObject({ status: 'COMPRADO', compradoEm: HOJE })
        expect(agirNoExemplo(c.registros!, { vendaId: venda5, categoria: 'VIDRO', acao: 'RECEBER', data: '2026-12-01' }, adicionaisDoExemplo(HOJE))).toEqual({ ok: false, erro: 'O recebimento não pode ser antes da compra.' })
        const r = agirNoExemplo(c.registros!, { vendaId: venda5, categoria: 'VIDRO', acao: 'REABRIR', data: null }, adicionaisDoExemplo(HOJE))
        expect(quadroDoExemplo(HOJE, r.registros).pedidos.find((x) => x.chave === `${venda5}/VIDRO`)!.status).toBe('ABERTO')
        // a lista original não muda (imutável)
        expect(reg.find((x) => x.vendaId === venda5)).toBeUndefined()
    })
    // 26/12/2026: o fim da produção manual também vive só na tela do exemplo, com a MESMA recusa da rota
    it('o fim manual no exemplo: a obra 7 começa manual (hoje + 100; o calculado sai do motor); depois da finalização da obra recusa; nulo volta à calculada', () => {
        const fins = finsDoExemplo(HOJE)
        const v7 = (q: ReturnType<typeof quadroDoExemplo>) => pedidosPorVenda(q.pedidos).find((v) => v.vendaId === idDoExemplo(7))!
        // a obra 7 finaliza em hoje + 120 (sex 23/04) com 15 dias úteis de instalação: a produção calculada finaliza em 02/04
        const calculado7 = cronogramaDaObra(diasAntes(HOJE, -120), 15, null).fimProducaoCalculado
        expect(calculado7).toBe('2027-04-02')
        expect(v7(quadroDoExemplo(HOJE))).toMatchObject({ fimProducao: diasAntes(HOJE, -100), fimProducaoCalculado: calculado7, fimProducaoManual: true })
        const entrega10 = diasAntes(HOJE, -111)
        expect(fimManualNoExemplo(HOJE, fins, idDoExemplo(10), diasAntes(HOJE, -112))).toEqual({ ok: false, erro: `O fim da produção (${dataBR(diasAntes(HOJE, -112))}) não pode cair depois da finalização da obra (${dataBR(entrega10)}).` })
        const g = fimManualNoExemplo(HOJE, fins, idDoExemplo(10), diasAntes(HOJE, -90))
        expect(g.ok).toBe(true)
        const p10 = pedidosPorVenda(quadroDoExemplo(HOJE, registrosDoExemplo(HOJE), g.fins).pedidos).find((v) => v.vendaId === idDoExemplo(10))!
        expect([p10.fimProducao, p10.fimProducaoManual]).toEqual([diasAntes(HOJE, -90), true])
        const volta = fimManualNoExemplo(HOJE, g.fins!, idDoExemplo(7), null)
        expect(v7(quadroDoExemplo(HOJE, registrosDoExemplo(HOJE), volta.fins))).toMatchObject({ fimProducao: calculado7, fimProducaoManual: false })
        expect(fimManualNoExemplo(HOJE, fins, 'outra', null)).toEqual({ ok: false, erro: 'A venda não é uma obra do exemplo.' })
        // imutável
        expect(fins).toEqual({ [idDoExemplo(7)]: diasAntes(HOJE, -100) })
    })
    // 26/12/2026: o item adicional também vive só nesta aba no exemplo, com a MESMA validação e a MESMA recusa da rota
    it('o adicional no exemplo: grava pela validação da rota; a compra sem item é recusada; com item, passa', () => {
        const ad = adicionaisDoExemplo(HOJE)
        const v5 = idDoExemplo(5)
        expect(agirNoExemplo([], { vendaId: v5, categoria: 'ADICIONAL', acao: 'COMPRAR', data: HOJE }, ad)).toEqual({ ok: false, erro: 'Escreva o item adicional (o que comprar e a data limite) antes de marcar a compra.' })
        expect(adicionalNoExemplo(ad, { vendaId: v5, descricao: ' ', limiteCompra: HOJE })).toEqual({ ok: false, erro: 'Escreva o item adicional: o que precisa ser comprado para este pedido.' })
        expect(adicionalNoExemplo(ad, { vendaId: 'e9999999-0000-4000-8000-000000000099', descricao: 'X', limiteCompra: HOJE })).toEqual({ ok: false, erro: 'A venda não é uma obra do exemplo.' })
        const g = adicionalNoExemplo(ad, { vendaId: v5, descricao: 'Kit de roldanas', limiteCompra: diasAntes(HOJE, -5), limiteRecebimento: null })
        expect(g.ok).toBe(true)
        expect(agirNoExemplo([], { vendaId: v5, categoria: 'ADICIONAL', acao: 'COMPRAR', data: HOJE }, g.adicionais!).ok).toBe(true)
        expect(quadroDoExemplo(HOJE, registrosDoExemplo(HOJE), finsDoExemplo(HOJE), g.adicionais).pedidos.find((p) => p.chave === `${v5}/ADICIONAL`)).toMatchObject({ seAplica: true, descricao: 'Kit de roldanas' })
        // imutável
        expect(Object.keys(ad)).toEqual([idDoExemplo(3)])
    })
    it('a PRODUÇÃO FINALIZADA no exemplo (27/12/2026): a obra 11 começa em Finalizados, fora do quadro; finalizar e reabrir mudam só o mapa local', () => {
        const q = quadroDoExemplo(HOJE)
        expect(q.finalizadas.map((f) => [f.vendaId, f.codigoDaVenda, f.finalizada.por])).toEqual([[idDoExemplo(11), 'EX-11', 'Usuário do exemplo']])
        expect(q.obras.map((o) => o.codigoDaVenda)).not.toContain('EX-11')
        expect(q.obras).toHaveLength(10)
        expect(q.estrutura.finalizacao).toBe(true)
        const f = finalizarNoExemplo(finalizadasDoExemplo(HOJE), idDoExemplo(1), true, new Date('2026-12-27T12:00:00Z'))
        if (!f.ok) throw new Error(f.erro)
        const q2 = quadroDoExemplo(HOJE, registrosDoExemplo(HOJE), finsDoExemplo(HOJE), adicionaisDoExemplo(HOJE), f.finalizadas)
        expect(q2.finalizadas.map((x) => x.codigoDaVenda)).toEqual(['EX-1', 'EX-11'])
        expect(q2.pedidos.some((p) => p.codigoDaVenda === 'EX-1')).toBe(false)
        const r = finalizarNoExemplo(f.finalizadas, idDoExemplo(11), false)
        if (!r.ok) throw new Error(r.erro)
        const q3 = quadroDoExemplo(HOJE, registrosDoExemplo(HOJE), finsDoExemplo(HOJE), adicionaisDoExemplo(HOJE), r.finalizadas)
        expect(q3.obras.map((o) => o.codigoDaVenda)).toContain('EX-11')
        expect(finalizarNoExemplo({}, 'e0000000-0000-4000-8000-000000000099', true)).toEqual({ ok: false, erro: 'A venda não é uma obra do exemplo.' })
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
        // a AGENDA (25/12/2026): a obra 10 só tem o nome na finalização da obra (hoje + 111), na instalação e na produção; o Perfil dela, sem nome,
        // cai 53 dias corridos antes da produção; o Perfil da obra 8 começa a orçar HOJE. Os dias úteis dependem do dia da semana de hoje: saem do motor
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
        const c10 = cronogramaDaObra(diasAntes(hoje, -111), 5, null)
        const celula = (d: string, c: string) => host.querySelector(`tr[data-dia-da-agenda="${d}"] [data-celula="${c}"]`) as HTMLElement
        expect(celula(diasAntes(hoje, -111), 'entrega').querySelector(`[data-entrega-da-venda="${idDoExemplo(10)}"]`)?.textContent).toContain('Cliente Exemplo 10')
        expect(celula(diasAntes(hoje, -111), 'entrega').textContent).toContain('Instalação: 5 d')
        const marco = (d: string, c: string) => celula(d, c).querySelector(`[data-venda="${idDoExemplo(10)}"]`)?.textContent
        expect(marco(c10.diasDaInstalacao[0], 'instalacao')).toBe('Cliente Exemplo 10 · 1/5')
        expect(marco(c10.diasDaInstalacao[4], 'instalacao')).toBe('Cliente Exemplo 10 · 5/5')
        expect(marco(c10.fimProducao, 'producao')).toBe('Cliente Exemplo 10 · fim')
        const orcar10 = celula(diasAntes(c10.fimProducao, 53), 'ORCAR').querySelector(`[data-tarefa="${idDoExemplo(10)}/PERFIL/ORCAR"]`) as HTMLElement
        const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
        expect(orcar10.textContent).toBe(`Orçar Perfil · p/ ${ddmm(diasAntes(hoje, -111))} · até ${ddmm(diasAntes(c10.fimProducao, 48))}`)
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
        const c = agirNoExemplo(registrosDoExemplo(hoje), { vendaId: venda5, categoria: 'VIDRO', acao: 'COMPRAR', data: hoje }, adicionaisDoExemplo(hoje))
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
        expect([fim7().getAttribute('data-fim-da-producao'), fim7().getAttribute('data-fim-manual')]).toEqual([cronogramaDaObra(diasAntes(hoje, -120), 15, null).fimProducao, 'nao'])
        const chave = `${idDoExemplo(5)}/VIDRO`
        await act(async () => { (host.querySelector(`[data-celula-do-pcp="${chave}"]`) as HTMLElement).click() })
        await act(async () => { (document.querySelector(`[data-popup-da-celula="${chave}"] [data-acao="COMPRAR"]`) as HTMLElement).click() })
        expect(host.querySelector(`[data-celula-do-pcp="${chave}"]`)?.getAttribute('data-estado')).toBe('COMPRADO')
        expect(chamadas.filter((x) => x.startsWith('PUT'))).toEqual([])
        const guardado = JSON.parse(window.sessionStorage.getItem('pc.pcp.exemplo') ?? '{}') as { fins: Record<string, string> }
        expect(guardado.fins).toEqual({})
    })
    it('nos Pedidos do exemplo, a caixa da última coluna finaliza a obra 1 (sai do quadro e entra em Finalizados) e o Reabrir a devolve — tudo sem chamar a API', async () => {
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
        window.sessionStorage.setItem('pc.pcp.exemplo', JSON.stringify({ ativo: true, hoje, registros: registrosDoExemplo(hoje) }))
        const { host, chamadas } = await montarPedidos('preview', Pcp)
        const v1 = idDoExemplo(1)
        const abaFinalizados = () => Array.from(host.querySelectorAll('.ant-tabs-tab')).find((t) => t.textContent?.startsWith('Finalizados')) as HTMLElement
        expect(abaFinalizados().textContent).toBe('Finalizados (1)')
        const el = host.querySelector(`[data-caixa-finalizar="${v1}"]`) as HTMLElement
        await act(async () => { ((el.tagName === 'INPUT' ? el : el.querySelector('input')) as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(document.querySelector(`[data-confirmar-finalizar="${v1}"] [data-faltam]`)?.textContent).toBe('Todas as categorias estão na empresa.')
        await act(async () => { (document.querySelector(`[data-confirma-finalizar="${v1}"]`) as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(host.querySelector(`.ant-tabs-tabpane-active [data-venda-no-pcp="${v1}"]`)).toBeNull()
        expect(abaFinalizados().textContent).toBe('Finalizados (2)')
        await act(async () => { (abaFinalizados().querySelector('.ant-tabs-tab-btn') as HTMLElement).click() })
        await act(async () => { (host.querySelector(`[data-reabrir-producao="${v1}"]`) as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        expect(abaFinalizados().textContent).toBe('Finalizados (1)')
        expect(host.querySelector(`[data-venda-no-pcp="${v1}"]`)).not.toBeNull()
        expect(chamadas.filter((x) => x.startsWith('PUT'))).toEqual([])
    })
    it('nos Pedidos do exemplo, o Perfil da obra 10: um "Ver relatório" por família, DESLIGADO, com "Relatório disponível nos dados reais"', async () => {
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
        window.sessionStorage.setItem('pc.pcp.exemplo', JSON.stringify({ ativo: true, hoje, registros: registrosDoExemplo(hoje) }))
        const { host, chamadas } = await montarPedidos('preview', Pcp)
        const chave = `${idDoExemplo(10)}/PERFIL`
        await act(async () => { (host.querySelector(`[data-celula-do-pcp="${chave}"]`) as HTMLElement).click() })
        await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
        const pop = document.querySelector(`[data-popup-da-celula="${chave}"]`) as HTMLElement
        const botoes = Array.from(pop.querySelectorAll('[data-acessar-pdf]')) as HTMLButtonElement[]
        expect(botoes.map((b) => [b.getAttribute('data-acessar-pdf'), b.disabled])).toEqual([
            ['familia:PVC', true], ['familia:ALUMINIO', true],
        ])
        // a compra de perfis por família (o total do pedido): PVC soma o IA-901 e o IA-903 (a rota agrupada); o alumínio é o IA-902 sozinho (a individual)
        expect(Array.from(pop.querySelectorAll('[data-pdf-da-familia]')).map((l) => [l.querySelector('[data-rotulo-do-pdf]')?.textContent, l.getAttribute('data-rota-do-pdf')])).toEqual([
            ['PVC Wolff — Compra de perfis (total do pedido)', 'agrupada'], ['Alumínio VEZA — Compra de perfis (total do pedido)', 'individual'],
        ])
        expect(pop.querySelector('[data-pdf-no-exemplo]')?.textContent).toBe('Relatório disponível nos dados reais')
        expect(chamadas.filter((x) => x.includes('/api/atendimentos-ia/'))).toEqual([])
    })
})
