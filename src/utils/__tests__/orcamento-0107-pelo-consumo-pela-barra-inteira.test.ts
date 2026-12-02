/**
 * @jest-environment node
 *
 * 0107 (02/12/2026) — os dois nomes do modo de custo do perfil, PELO CONSUMO (padrão) e PELA BARRA INTEIRA, com a linha explicativa do dono do
 * produto; a TRAVA (pela barra inteira nunca abaixo do consumo do mesmo perfil); o que o vendedor diz; e o ACEITE nos números (o 36-ALU fica no
 * teste do 0106: 1.699,16 pelo consumo e 4.167,97 em 24 barras pela barra inteira).
 */
import fs from 'fs'
import path from 'path'
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
import { EXPLICACAO_DO_MODO, PELA_BARRA_INTEIRA, PELO_CONSUMO, modoDoOrcamento } from '@/lib/atendimentos-ia/modo-do-custo'
import { pediuAproveitamento, pediuPedidoTotal } from '@/lib/atendimentos-ia/conversa-da-ia'
import { fraseDoAproveitamento, fraseDoPedidoTotal } from '@/lib/atendimentos-ia/travessia-do-levantamento'
import { custoDoOrcamento, fraseDaTravaDaBarraInteira, type MaterialDaTabela } from '@/lib/atendimentos-ia/custo-do-orcamento'
import { AVISO_DAS_BARRAS_DO_PEDIDO } from '@/lib/atendimentos-ia/relatorios-em-pdf'

describe('os dois nomes e a linha explicativa', () => {
    it('só os dois, com a linha do dono do produto', () => {
        expect([PELO_CONSUMO, PELA_BARRA_INTEIRA]).toEqual(['Pelo consumo', 'Pela barra inteira'])
        expect(EXPLICACAO_DO_MODO).toEqual({
            'Pelo consumo': 'Cobra só o perfil consumido nas peças. A sobra volta ao estoque.',
            'Pela barra inteira': 'Cobra todas as barras compradas para o pedido, com a sobra.',
        })
        expect([modoDoOrcamento('pedido_total'), modoDoOrcamento('consumo_do_item'), modoDoOrcamento(null)]).toEqual(['Pela barra inteira', 'Pelo consumo', 'Pelo consumo'])
    })
    it('as frases ao vendedor usam os nomes novos — nenhum "aproveitamento", nenhum "pedido total"', () => {
        expect(fraseDoPedidoTotal('36-ALU')).toBe('O orçamento 36-ALU foi calculado PELA BARRA INTEIRA: cobra todas as barras compradas para o pedido, com a sobra.')
        expect(fraseDoAproveitamento('36-ALU')).toBe('O orçamento 36-ALU foi calculado PELO CONSUMO: cobra só o perfil consumido nas peças. A sobra volta ao estoque.')
        for (const f of [fraseDoPedidoTotal('1'), fraseDoAproveitamento('1'), AVISO_DAS_BARRAS_DO_PEDIDO]) expect([f, /aproveitamento|pedido total/i.test(f)]).toEqual([f, false])
    })
})

describe('o que o vendedor diz', () => {
    it('PELO CONSUMO: "pelo consumo", "por aproveitamento", "só o que usa"', () => {
        for (const t of ['calcula pelo consumo', 'faz por aproveitamento', 'cobra só o que usa', 'so o que consome']) expect([t, pediuAproveitamento(t), pediuPedidoTotal(t)]).toEqual([t, true, false])
    })
    it('PELA BARRA INTEIRA: "pela barra", "barra inteira", "por barra"', () => {
        for (const t of ['faz pela barra', 'quero barra inteira', 'esse é por barra']) expect([t, pediuPedidoTotal(t), pediuAproveitamento(t)]).toEqual([t, true, false])
    })
    it('"pelo consumo, não pela barra": vence o consumo (o padrão), nunca os dois', () => {
        expect([pediuAproveitamento('pelo consumo, não pela barra'), pediuPedidoTotal('pelo consumo, não pela barra')]).toEqual([true, false])
    })
})

describe('a TRAVA: pela barra inteira, cada perfil custa pelo menos o consumo dele', () => {
    const material = (codigo: string): MaterialDaTabela => ({
        caminho: 'perfil', codigo, codigo_na_tabela: codigo, resolucao: 'referencia', descricao: codigo, unidade: 'MT', medida_barra_m: 6,
        valor_barra_interno: 60, custo: 60, vendido_por: 'barra', bloco: { cred_icms_pct: 0, cred_pis_cofins_pct: 0, cred_ipi_pct: 0, nc_ipi_pct: null, cred_ibs_pct: null, cred_cbs_pct: null },
    } as unknown as MaterialDaTabela)
    // 10 peças de 1.500 mm = 15 m consumidos = R$ 150 pelo consumo; 3 barras (18 m) = R$ 180
    const entrada = (barras: number) => ({
        itens: [{ referencia: 'T', minutos: 0, revenda: false, pecas: [{ codigo: 'P1', comprimento_mm: 1500, quantidade: 10 }], insumos: [] as never[], vidros: [] as never[] }],
        barras_por_codigo: { P1: barras }, materiais: { 'perfil:P1': material('P1') }, valor_minuto: 1, aproveitamento: 'pedido_total' as const,
    })
    it('barras que cobrem o consumo: passa, e a barra inteira custa mais (R$ 180 contra R$ 150)', () => {
        const r = custoDoOrcamento(entrada(3))
        expect('itens' in r && r.itens[0].custo_bruto_materiais).toBe(180)
        const c = custoDoOrcamento({ ...entrada(3), aproveitamento: 'consumo' })
        expect('itens' in c && c.itens[0].custo_bruto_materiais).toBeCloseTo(150, 6)
    })
    it('barras que NÃO cobrem o consumo (2 barras = R$ 120 < R$ 150): erro nomeado, nunca um preço abaixo do consumo', () => {
        expect(custoDoOrcamento(entrada(2))).toEqual({ ok: false, recusas: [fraseDaTravaDaBarraInteira('P1', 120, 150)] })
        expect(fraseDaTravaDaBarraInteira('P1', 120, 150)).toBe('erro no cálculo pela barra inteira: o perfil P1 custou R$ 120,00, menos que pelo consumo (R$ 150,00); o encaixe das barras não cobre o perfil consumido')
    })
    it('IGUAL ao consumo (2,5 barras de conta exata não existe; 15 m em barras de 5 m): passa', () => {
        const e = entrada(3); (e.materiais['perfil:P1'] as unknown as { medida_barra_m: number }).medida_barra_m = 5
        expect('itens' in custoDoOrcamento(e)).toBe(true)
    })
})

describe('nenhum rótulo antigo nos textos visíveis do modo', () => {
    it('os arquivos do modo não têm "com/sem aproveitamento", "Barra inteira" sozinho nem "por aproveitamento" em literal', () => {
        const raiz = path.join(__dirname, '../../')
        for (const f of ['pages/atendimentos-ia/orcamentos-ia/[id].tsx', 'page-parts/atendimentos-ia/relatorio-de-materiais.component.tsx', 'page-parts/atendimentos-ia/barras-do-pedido.component.tsx',
            'lib/atendimentos-ia/relatorios-em-pdf.ts', 'lib/atendimentos-ia/travessia-do-levantamento.ts', 'lib/atendimentos-ia/separar-item-do-orcamento.ts', 'lib/atendimentos-ia/separacao-na-conversa.ts']) {
            const s = fs.readFileSync(path.join(raiz, f), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')
            const literais = s.match(/'[^'\n]*'|`[^`]*`|"[^"\n]*"|>[^<>{}\n]+</g) ?? []
            const ruins = literais.filter((l) => /(com|sem) aproveitamento|por aproveitamento|pedido total|'Barra inteira'|'Aproveitamento'|Aproveitamento do|Calcular por /i.test(l))
            expect([f, ruins]).toEqual([f, []])
        }
    })
})
