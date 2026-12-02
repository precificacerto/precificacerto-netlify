/**
 * @jest-environment node
 *
 * 0106 (02/12/2026) — o orçamento sai por APROVEITAMENTO (padrão) ou, marcado no orçamento inteiro, por BARRA INTEIRA; o item diferente é SEPARADO num
 * orçamento só dele, por barra inteira. Aqui: o reconhecimento do que o vendedor diz, a escolha do item, a migração da separação e o ACEITE do 36-ALU
 * (aproveitamento = o mesmo de hoje; barra inteira = 24 barras, R$ 4.167,97 bruto de perfis).
 */
import fs from 'fs'
import path from 'path'
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
import { pediuAproveitamento, pediuPedidoTotal } from '@/lib/atendimentos-ia/conversa-da-ia'
import { escolherItemParaSeparar, pedidoDeSeparacao, type ItemSeparavel } from '@/lib/atendimentos-ia/separacao-na-conversa'
import { fraseDaRecusaDaSeparacao, fraseDaSeparacao } from '@/lib/atendimentos-ia/separar-item-do-orcamento'
import { modoDoOrcamento } from '@/lib/atendimentos-ia/orcamentos-ia'
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { agruparEmBarras } from '@/lib/atendimentos-ia/agrupador-de-barras'
import { custoDoOrcamento, type MaterialDaTabela } from '@/lib/atendimentos-ia/custo-do-orcamento'
import { resolverPelaReferencia } from '@/lib/atendimentos-ia/resolucao-de-referencia'
import { DIR_DAS_MIGRACOES, lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

describe('o que o vendedor diz', () => {
    it('BARRA INTEIRA: "esse orçamento é por barra", "por barra inteira", "pelas barras", "pedido total"; nunca por acaso', () => {
        for (const t of ['esse orçamento é por barra', 'faz por barra inteira', 'quero pelas barras inteiras', 'calcula pelo pedido total', 'barras inteiras']) expect([t, pediuPedidoTotal(t)]).toEqual([t, true])
        for (const t of ['a barra do marco é preta', 'sim', 'por aproveitamento']) expect([t, pediuPedidoTotal(t)]).toEqual([t, false])
    })
    it('APROVEITAMENTO (a volta ao padrão): "por aproveitamento", "pelo consumo"', () => {
        expect(pediuAproveitamento('volta para por aproveitamento')).toBe(true)
        expect(pediuAproveitamento('calcula pelo consumo')).toBe(true)
        expect(pediuAproveitamento('o aproveitamento das barras')).toBe(false)
    })
    it('SEPARAR: o pedido com o destino num orçamento à parte; sem o destino não é separação', () => {
        expect(pedidoDeSeparacao('separa a porta marrom num orçamento próprio')).toEqual({ levantamento: null, item: null, termos: ['porta', 'marrom'] })
        expect(pedidoDeSeparacao('Separa o item 3 do levantamento 36 num orçamento só dele')).toEqual({ levantamento: 36, item: 3, termos: [] })
        expect(pedidoDeSeparacao('separa o ripado em outro orçamento')).toEqual({ levantamento: null, item: null, termos: ['ripado'] })
        expect(pedidoDeSeparacao('separa as cores no relatório')).toBeNull()
        expect(pedidoDeSeparacao('a porta marrom num orçamento próprio')).toBeNull()
    })
})

describe('a escolha do item', () => {
    const I = (ordem: number, descricao: string, cor: string, orcamento = 'o1'): ItemSeparavel => ({ id: `i${ordem}${orcamento}`, orcamento_id: orcamento, orcamento: `orçamento ${orcamento}`, ordem, tipologia: `T${ordem}`, descricao, cor_perfil: cor })
    const itens = [I(1, 'JANELA 02 FOLHAS DE CORRER', 'BRANCO'), I(2, 'PORTA DE GIRO PARA VIDRO', 'MARROM'), I(3, 'PORTA DE GIRO PARA VIDRO', 'BRANCO')]
    it('pelas palavras: o ÚNICO item que tem todas (porta + marrom)', () => {
        expect(escolherItemParaSeparar(itens, { levantamento: null, item: null, termos: ['porta', 'marrom'] })).toEqual({ item: itens[1] })
    })
    it('pelo número', () => {
        expect(escolherItemParaSeparar(itens, { levantamento: null, item: 3, termos: [] })).toEqual({ item: itens[2] })
    })
    it('mais de um, nenhum, ou nada dito: pergunta, listando — nunca o primeiro', () => {
        const dois = escolherItemParaSeparar(itens, { levantamento: null, item: null, termos: ['porta'] })
        expect('pergunta' in dois && dois.pergunta).toMatch(/^Mais de um item serve/)
        expect('pergunta' in dois && dois.pergunta).toContain('item 2: PORTA DE GIRO PARA VIDRO, MARROM')
        expect('pergunta' in dois && dois.pergunta).not.toContain('item 1:')
        const nenhum = escolherItemParaSeparar(itens, { levantamento: null, item: null, termos: ['ripado'] })
        expect('pergunta' in nenhum && nenhum.pergunta).toMatch(/^Nenhum item serve/)
        const nada = escolherItemParaSeparar(itens, { levantamento: null, item: null, termos: [] })
        expect('pergunta' in nada && nada.pergunta).toContain('item 1: JANELA 02 FOLHAS DE CORRER, BRANCO')
        expect('item' in nada).toBe(false)
    })
    it('o mesmo número em dois orçamentos (duas famílias): pergunta, com o orçamento de cada', () => {
        const r = escolherItemParaSeparar([I(1, 'PORTA', 'BRANCO', 'o1'), I(1, 'PORTA', 'PRETO', 'o2')], { levantamento: null, item: 1, termos: [] })
        expect('pergunta' in r && r.pergunta).toContain('orçamento o2, item 1')
    })
})

describe('as frases e o modo', () => {
    it('o rótulo do modo (0107): só pedido_total é Pela barra inteira; o resto, Pelo consumo', () => {
        expect([modoDoOrcamento('pedido_total'), modoDoOrcamento('consumo_do_item'), modoDoOrcamento('fallback_barra_inteira'), modoDoOrcamento(null)]).toEqual(['Pela barra inteira', 'Pelo consumo', 'Pelo consumo', 'Pelo consumo'])
    })
    it('a frase da separação diz os dois orçamentos e os dois recálculos; a recusa da função vira frase de obra', () => {
        const f = fraseDaSeparacao({ novo: { id: 'n', numero_exibido: '21' }, calculos: { original: { ok: true, parcial: false, faltas: 0 }, novo: { ok: true, parcial: true, faltas: 2 } } }, { ordem: 2, tipologia: 'L30-PG100ST' }, '36-ALU')
        expect(f).toBe('O item 2 (L30-PG100ST) saiu do orçamento 36-ALU e virou o orçamento 21, calculado PELA BARRA INTEIRA. o orçamento 36-ALU foi recalculado; o orçamento 21 foi recalculado (parcial: 2 faltas).')
        expect(fraseDaRecusaDaSeparacao('separar: o orcamento tem um item so, nao ha o que separar')).toBe('O item não foi separado: o orçamento tem um item so, nao ha o que separar.')
    })
})

describe('a migração 20261202000170', () => {
    const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261202000170_separar_item_do_orcamento_0106.sql'), 'utf8')
    const semComentario = sql.replace(/--.*$/gm, '').replace(/ON DELETE RESTRICT/g, '')
    it('nada apagado (a FK é ON DELETE RESTRICT): sem DROP, DELETE, TRUNCATE; guarda e verificação; a coluna, a FK e a CHECK (separado só com removido)', () => {
        expect(semComentario).not.toMatch(/\b(DROP|DELETE|TRUNCATE)\b/i)
        expect(sql).toMatch(/\$guarda\$/); expect(sql).toMatch(/\$verifica\$/)
        expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS separado_para_orcamento_id uuid/)
        expect(sql).toMatch(/CHECK \(separado_para_orcamento_id IS NULL OR removido_em IS NOT NULL\)/)
    })
    it('a função: o orçamento novo é MANUAL, já marcado barra inteira por quem separou; o item original fica REMOVIDO com a referência; recusa com um item só', () => {
        expect(sql).toMatch(/'manual', NULL, o\.nome/)
        expect(sql).toMatch(/'COM', 'pedido_total', '[^']+', p_por\)/)
        expect(sql).toMatch(/SET removido_em = now\(\), separado_para_orcamento_id = v_novo/)
        expect(sql).toMatch(/IF v_ativos < 2 THEN RAISE EXCEPTION 'separar: o orcamento tem um item so/)
        expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.orcamentista_separar_item\(uuid, uuid, uuid, uuid\) FROM PUBLIC, anon, authenticated/)
    })
})

describe('ACEITE — o 36-ALU (RO60-JC200 1500x1200, L30-PG100ST 900x2100, MAXL-30-001 600x400, PINTURA PRETO FOSCO)', () => {
    const itensDaTabela: Array<Record<string, any>> = [] // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const f of fs.readdirSync(DIR_DAS_MIGRACOES).filter((x) => /_veza_aluminio_(perfil_lote_\d|instalacao)\.sql$/.test(x))) {
        const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')
        itensDaTabela.push(...JSON.parse(sql.slice(sql.indexOf('$veza$') + 6, sql.indexOf('$veza$::jsonb'))))
    }
    const p = lerPayloadDaMigracao('v2')
    const COR = 'PINTURA PRETO FOSCO'
    const ITENS = [{ t: 'RO60-JC200', L: 1500, H: 1200 }, { t: 'L30-PG100ST', L: 900, H: 2100 }, { t: 'MAXL-30-001', L: 600, H: 400 }]
    const pecasPorItem = ITENS.map((it) => {
        const r = avaliarTipologia({ tipologia: tipologiaDoPayload(p, it.t), L_mm: it.L, H_mm: it.H, espessura_vidro_mm: 6, escolhas: {} })
        if (!('pecas' in r)) throw new Error(`${it.t} não calculou`)
        return r.pecas.map((pc) => {
            const x = resolverPelaReferencia({ codigoDoMotor: pc.codigo, descricaoDoMotor: null, corPedida: COR }, itensDaTabela as never)
            if (!x || !('item' in x)) throw new Error(`${pc.codigo} sem item`)
            return { codigo: (x.item as { codigo: string }).codigo, item: x.item as unknown as Record<string, number & string>, comprimento_mm: pc.comprimento_mm, quantidade: pc.quantidade }
        })
    })
    const todas = pecasPorItem.flat()
    const barras = Object.fromEntries(todas.map((x) => [x.codigo, { comprimento_mm: x.item.medida_barra_m * 1000, valor_barra_interno: x.item.custo, valor_metro_interno: x.item.custo / x.item.medida_barra_m }]))
    const encaixe = agruparEmBarras({ pecas: todas.map(({ codigo, comprimento_mm, quantidade }) => ({ codigo, comprimento_mm, quantidade })), barras, serra_mm: 5, cor: COR })
    if (!('total' in encaixe)) throw new Error('o encaixe recusou')
    const materiais: Record<string, MaterialDaTabela> = Object.fromEntries(todas.map((x) => [`perfil:${x.codigo}`, {
        caminho: 'perfil', codigo: x.codigo, codigo_na_tabela: x.codigo, resolucao: 'referencia', descricao: x.item.descricao, unidade: 'MT', medida_barra_m: x.item.medida_barra_m,
        valor_barra_interno: x.item.custo, custo: x.item.custo, vendido_por: 'barra', bloco: { cred_icms_pct: 12, cred_pis_cofins_pct: 9.25, cred_ipi_pct: 0, nc_ipi_pct: null, cred_ibs_pct: null, cred_cbs_pct: null },
    } as unknown as MaterialDaTabela]))
    const custo = (aproveitamento: 'consumo' | 'pedido_total') => custoDoOrcamento({
        itens: pecasPorItem.map((pecas, k) => ({ referencia: ITENS[k].t, minutos: 60, revenda: false, pecas: pecas.map(({ codigo, comprimento_mm, quantidade }) => ({ codigo, comprimento_mm, quantidade })), insumos: [] as never[], vidros: [] as never[] })),
        barras_por_codigo: encaixe.total.barras_por_codigo, materiais, valor_minuto: 1, aproveitamento,
    })
    const brutoDosPerfis = (c: ReturnType<typeof custo>) => ('itens' in c ? c.itens.reduce((t, i) => t + i.custo_bruto_materiais, 0) : NaN)
    it('o encaixe do relatório Barras do pedido: 24 barras (perfil + cor, FFD, serra 5, refilo)', () => {
        expect(encaixe.total.n_barras).toBe(24)
    })
    it('BARRA INTEIRA: perfis R$ 4.167,97 bruto (barras × preço da barra, rateado entre os itens: a soma fecha)', () => {
        expect(Math.round(brutoDosPerfis(custo('pedido_total')) * 100) / 100).toBe(4167.97)
        expect(Math.round((encaixe.total.total_por_barra_inteira as number) * 100) / 100).toBe(4167.97)
    })
    it('APROVEITAMENTO: o mesmo valor de hoje — o consumo de cada item (R$ 1.699,16 bruto de perfis), menor que a barra inteira', () => {
        expect(Math.round(brutoDosPerfis(custo('consumo')) * 100) / 100).toBe(1699.16)
    })
})
