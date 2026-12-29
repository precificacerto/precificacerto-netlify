/**
 * A CONFECÇÃO DA NF-e: ITENS, QUANTIDADES E EDIÇÃO MANUAL (dono do produto, 29/12/2026): "alterar as quantidades, excluir itens e alterar
 * manualmente o valor de cada item e os valores dos impostos. Ex.: 43 PVC"; e o ajuste: "não necessariamente precisa ter várias notas ... a nota
 * é a última instância; a venda não muda". Puro: a nota padrão leva TODOS os itens e as quantidades cheias; 43 PVC em duas notas (20 e 23) e em
 * três (20, 13 e 10) — valores e impostos proporcionais, e a soma das notas fecha ao centavo com a venda (o resíduo vai à última criada que zera
 * o saldo); passar do saldo é AVISO, não pendência; excluir item; fração; edição manual com motivo, que muda os totais e o XML, vira aviso
 * quando diverge, e não toca na venda. Dados fictícios.
 */
import { montarRascunho, type ItemLido } from '@/utils/nfe/rascunho-da-nfe'
import { gerarXmlDoRascunho } from '@/utils/nfe/xml-da-nfe'
import { escolhaInicialDosItens, mudancasManuais, parteDoTotal, prepararItem, quantidadesDaNota, type ContextoDaVenda, type EscolhaDoItem } from '@/utils/nfe/faturamento-da-nota'
import { RECUSA_AJUSTE_SEM_MOTIVO, validarEscolhas } from '@/utils/nfe/validacao-da-nfe'
import { dadosDoPvc, ESCOLHAS_COMPLETAS, ITEM_PORTA, ITEM_PVC } from './fixtures/nfe-rascunho-ficticio'

const HOJE = '2026-12-29'
const ID = '22222222-2222-4222-8222-222222222222'
const AGORA = '2026-12-29T10:00:00-03:00'
const PVC = ITEM_PVC.saleItemId
const R = (v: string) => v.replace(/R\$ /g, 'R$\u00a0')
const nota = (q: number, extra: EscolhaDoItem = {}) => ({ ...ESCOLHAS_COMPLETAS, itens: { [PVC]: { quantidade: q, ...extra } } })
/** O contexto da nota `id` (criada em `t`) com as outras notas da venda (id, criada em, quantidade de PVC). */
const ctx = (id: string, t: string, outras: Array<[string, string, number]>): ContextoDaVenda => ({
    esta: { id, criadoEm: t }, outras: outras.map(([i, c, q]) => ({ id: i, criadoEm: c, quantidades: { [PVC]: q } })),
})
type Num = Record<string, number>
/** Os números de uma nota que a soma tem de fechar: o valor do item, o desconto e, por tributo, a base e o valor. */
function numeros(r: ReturnType<typeof montarRascunho>): Num {
    const i = r.rascunho.itens[0]
    if (i.icms?.grupo !== 'ICMS00' || i.pis?.grupo !== 'Aliq' || i.cofins?.grupo !== 'Aliq' || i.ipi?.grupo !== 'IPITrib' || !i.ibscbs) throw new Error('grupos inesperados')
    return {
        vProd: i.vProd, vDesc: i.vDesc, icmsBase: i.icms.vBC, icms: i.icms.vICMS, pisBase: i.pis.vBC, pis: i.pis.v, cofins: i.cofins.v, ipiBase: i.ipi.vBC, ipi: i.ipi.vIPI,
        ibsBase: i.ibscbs.vBC, ibs: i.ibscbs.vIBS, cbs: i.ibscbs.vCBS, vNF: r.rascunho.total.vNF,
    }
}
const somar = (...ns: Num[]) => Object.fromEntries(Object.keys(ns[0]).map((k) => [k, Math.round(ns.reduce((a, n) => a + n[k] * 100, 0)) / 100]))
/** O que a venda gravou para o item (a soma das notas, quando o saldo zera, tem de bater com isto ao centavo). */
const DA_VENDA: Num = { vProd: 1606.91, vDesc: 12.35, icmsBase: 1594.24, icms: 271.02, pisBase: 1594.56, pis: 26.31, cofins: 121.19, ipiBase: 1594.56, ipi: 79.73, ibsBase: 1594.56, ibs: 1.59, cbs: 14.35, vNF: 1674.29 }

describe('o padrão: a nota leva todos os itens da venda, com as quantidades cheias', () => {
    it('a escolha inicial é a quantidade cheia de cada item de produto (o serviço não entra)', () => {
        const servico: ItemLido = { ...ITEM_PORTA, saleItemId: 'si-serv', serviceId: 'sv-1', produto: null }
        expect(escolhaInicialDosItens([ITEM_PVC, ITEM_PORTA, servico])).toEqual({ [PVC]: { quantidade: 43 }, [ITEM_PORTA.saleItemId]: { quantidade: 1 } })
    })

    it('com a escolha inicial, a nota é a venda inteira: os números da venda, sem pendência, não parcial, com as duplicatas', () => {
        const r = montarRascunho(dadosDoPvc([ITEM_PVC, ITEM_PORTA], 1674.29 + 1000.55), { ...ESCOLHAS_COMPLETAS, itens: escolhaInicialDosItens([ITEM_PVC, ITEM_PORTA]) }, HOJE, ctx('n1', 't1', []))
        expect([r.rascunho.itens.map((i) => [i.cProd, i.qCom, i.vProd]), r.rascunho.parcial, r.rascunho.cobr?.dup.length, r.avisos]).toEqual([[['PVC-60', 43, 1606.91], ['PORTA-80', 1, 1000.55]], false, 2, []])
        expect(r.pendencias).toEqual([])
        expect(numeros({ ...r, rascunho: { ...r.rascunho, itens: [r.rascunho.itens[0]], total: { ...r.rascunho.total, vNF: 1674.29 } } })).toEqual(DA_VENDA)
    })
})

describe('43 PVC em duas notas: 20 e 23', () => {
    const n1 = montarRascunho(dadosDoPvc(), nota(20), HOJE, ctx('n1', '2026-12-29T10:00:00Z', [['n2', '2026-12-29T11:00:00Z', 23]]))
    const n2 = montarRascunho(dadosDoPvc(), nota(23), HOJE, ctx('n2', '2026-12-29T11:00:00Z', [['n1', '2026-12-29T10:00:00Z', 20]]))

    it('a nota 1 leva 20/43 de cada valor e de cada imposto da venda (a alíquota não se reparte)', () => {
        expect(numeros(n1)).toEqual({ vProd: 747.4, vDesc: 5.74, icmsBase: 741.51, icms: 126.06, pisBase: 741.66, pis: 12.24, cofins: 56.37, ipiBase: 741.66, ipi: 37.08, ibsBase: 741.66, ibs: 0.74, cbs: 6.67, vNF: 778.74 })
        expect([n1.rascunho.itens[0].qCom, n1.rascunho.itens[0].vUnCom, (n1.rascunho.itens[0].icms as { pICMS: number }).pICMS]).toEqual([20, 37.37, 17])
    })

    it('a soma das duas notas bate ao centavo com o que a venda gravou, em cada número', () => {
        expect(somar(numeros(n1), numeros(n2))).toEqual(DA_VENDA)
    })

    it('as duas ficam sem pendência e o XML sai; a nota parcial não leva as duplicatas da venda (aviso), e o detPag leva o total dela', () => {
        expect([n1.pendencias, n2.pendencias]).toEqual([[], []])
        expect([n1.rascunho.parcial, n1.rascunho.cobr, n1.rascunho.pag.detPag[0].vPag]).toEqual([true, null, 778.74])
        expect(n1.avisos.map((a) => a.campo)).toEqual(['dup'])
        expect(gerarXmlDoRascunho(n1.rascunho, n1.pendencias, ID, AGORA).ok).toBe(true)
    })

    it('a tela recebe vendido / já em outras notas / nesta nota / saldo', () => {
        expect(n2.rascunho.faturamento.map((l) => [l.vendido, l.jaEmOutras, l.nestaNota, l.saldoDepois, l.excluido])).toEqual([[43, 20, 23, 0, false]])
    })
})

describe('o resíduo do arredondamento: três notas (20, 13, 10)', () => {
    const T = ['2026-12-29T10:00:00Z', '2026-12-29T11:00:00Z', '2026-12-29T12:00:00Z']
    const todas: Array<[string, string, number]> = [['a', T[0], 20], ['b', T[1], 13], ['c', T[2], 10]]
    const montar = (k: number) => montarRascunho(dadosDoPvc(), nota(todas[k][2]), HOJE, ctx(todas[k][0], todas[k][1], todas.filter((_, j) => j !== k)))
    const [a, b, c] = [montar(0), montar(1), montar(2)]

    it('arredondar cada parte não fecha (126,06 + 81,94 + 63,03 = 271,03); a última nota criada leva o resíduo e a soma volta a 271,02', () => {
        expect([parteDoTotal(271.02, 43, 20, [], false), parteDoTotal(271.02, 43, 13, [], false), parteDoTotal(271.02, 43, 10, [], false)]).toEqual([126.06, 81.94, 63.03])
        expect([numeros(a).icms, numeros(b).icms, numeros(c).icms]).toEqual([126.06, 81.94, 63.02])
        expect(somar(numeros(a), numeros(b), numeros(c))).toEqual(DA_VENDA)
    })

    it('a ordem de criação decide quem leva o resíduo, não a quantidade nem a ordem de leitura', () => {
        // a mesma nota de 10, mas criada PRIMEIRO: quem fecha é a de 13 (a mais nova)
        const primeiro = montarRascunho(dadosDoPvc(), nota(10), HOJE, ctx('c', '2026-12-29T09:00:00Z', [['a', T[0], 20], ['b', T[1], 13]]))
        expect(numeros(primeiro).icms).toBe(63.03)
    })
})

describe('o saldo a faturar é informativo', () => {
    it('uma nota com 44 de 43: AVISO com o saldo, não pendência (a nota é a última instância)', () => {
        const r = montarRascunho(dadosDoPvc(), nota(44), HOJE)
        expect(r.pendencias.filter((p) => p.secao === 'Itens')).toEqual([])
        expect(r.avisos.map((a) => [a.secao, a.campo, a.oQue])).toContainEqual(['Itens', 'Item 1 · quantidade', 'a nota leva 44 e o saldo a faturar é 43 (vendido 43, já em outras notas 0)'])
        expect(r.rascunho.faturamento[0].saldoDepois).toBe(-1)
    })

    it('a segunda nota com 24, depois de uma de 20: o aviso diz que o saldo é 23, e a nota não trava', () => {
        const r = montarRascunho(dadosDoPvc(), nota(24), HOJE, ctx('n2', 't2', [['n1', 't1', 20]]))
        expect([r.pendencias, r.avisos.map((a) => a.oQue)]).toEqual([[], ['a nota leva 24 e o saldo a faturar é 23 (vendido 43, já em outras notas 20)', expect.stringContaining('nota parcial')]])
    })

    it('a nota descartada não entra no contexto: o saldo volta e o aviso some', () => {
        expect(montarRascunho(dadosDoPvc(), nota(43), HOJE, ctx('n2', 't2', [])).avisos).toEqual([])
        expect(montarRascunho(dadosDoPvc(), nota(43), HOJE, ctx('n2', 't2', [['n1', 't1', 20]])).avisos.map((a) => a.campo)).toContain('Item 1 · quantidade')
    })

    it('as quantidades de uma nota: o excluído leva 0, o ausente a quantidade da venda', () => {
        expect(quantidadesDaNota([ITEM_PVC, ITEM_PORTA], { [ITEM_PORTA.saleItemId]: { excluido: true } })).toEqual({ [PVC]: 43, [ITEM_PORTA.saleItemId]: 0 })
    })
})

describe('excluir item e quantidade fracionária', () => {
    it('excluir a porta desta nota: ela não vai ao XML, o saldo dela continua 1, e o total é só do PVC', () => {
        const r = montarRascunho(dadosDoPvc([ITEM_PVC, ITEM_PORTA], 1674.29 + 1000.55), { ...ESCOLHAS_COMPLETAS, itens: { [ITEM_PORTA.saleItemId]: { excluido: true } } }, HOJE)
        expect(r.rascunho.itens.map((i) => i.cProd)).toEqual(['PVC-60'])
        expect(r.rascunho.faturamento.map((l) => [l.descricao, l.excluido, l.saldoDepois])).toEqual([['Perfil de PVC branco 60 mm', false, 0], ['Porta de giro 800 x 2100 revenda', true, 1]])
        expect([r.rascunho.total.vNF, r.pendencias]).toEqual([1674.29, []])
    })

    it('12,5 m de 43: qCom 12,5 e os valores na proporção; mais de 4 casas e quantidade zero são pendência (o XML não os aceita)', () => {
        const r = montarRascunho(dadosDoPvc(), nota(12.5), HOJE)
        expect([r.rascunho.itens[0].qCom, numeros(r).vProd, numeros(r).icms, r.pendencias]).toEqual([12.5, 467.13, 78.78, []])
        expect(montarRascunho(dadosDoPvc(), nota(1.23456), HOJE).pendencias.map((p) => p.oQue)).toContain('a quantidade 1.23456 tem mais de 4 casas decimais (o leiaute do qCom aceita 4)')
        expect(montarRascunho(dadosDoPvc(), nota(0), HOJE).pendencias.map((p) => p.campo)).toContain('Item 1 · quantidade')
    })
})

describe('a edição manual, com motivo', () => {
    const manual = nota(20, { valorUnitario: { valor: 40, motivo: 'preço combinado na entrega' }, tributos: { ICMS: { aliquota: 12, motivo: 'redução da base pelo convênio' } } })
    const r = montarRascunho(dadosDoPvc(), manual, HOJE, ctx('n1', 't1', []))

    it('o valor unitário e a alíquota do ICMS trocados: o item, o ICMS (base × nova alíquota), os totais e o XML refletem', () => {
        const i = r.rascunho.itens[0]
        expect([i.vUnCom, i.vProd, i.icms]).toEqual([40, 800, { grupo: 'ICMS00', orig: 0, cst: '00', vBC: 741.51, pICMS: 12, vICMS: 88.98 }])
        expect([r.rascunho.total.vProd, r.rascunho.total.vICMS, r.rascunho.total.vNF]).toEqual([800, 88.98, 831.34])
        const x = gerarXmlDoRascunho(r.rascunho, r.pendencias, ID, AGORA)
        if (!('xml' in x)) throw new Error(x.motivo)
        expect(x.xml).toContain('<vUnCom>40</vUnCom><vProd>800.00</vProd>')
        expect(x.xml).toContain('<vBC>741.51</vBC><pICMS>12.0000</pICMS><vICMS>88.98</vICMS>')
    })

    it('ao lado fica o que veio da venda (proporcional) e a marca do manual; a venda (os dados) não muda; o aviso diz a diferença', () => {
        const i = r.rascunho.itens[0]
        expect([i.daVenda?.vUnCom, i.daVenda?.vProd, i.daVenda?.tributos.ICMS, i.manual]).toEqual([37.37, 747.4, { base: 741.51, p: 17, v: 126.06 }, { vUnCom: 'preço combinado na entrega', tributos: ['ICMS'] }])
        expect([ITEM_PVC.valorUnitario, ITEM_PVC.tributos?.[0]]).toEqual([37.37, { type: 'ICMS', base: 1594.24, rate_pct: 0.17, amount: 271.02 }])
        expect(r.avisos.map((a) => a.oQue)).toContain(R('o valor do item difere do proporcional da venda em R$ 52,60 e os impostos, em -R$ 37,08; a venda, o Fluxo de Caixa e a DRE NÃO mudam (a venda é o fato comercial)'))
    })

    it('o ajuste sem motivo não vale (pendência) e a rota recusa', () => {
        const sem = montarRascunho(dadosDoPvc(), nota(20, { valorUnitario: { valor: 40, motivo: '  ' } }), HOJE)
        expect([sem.rascunho.itens[0].vUnCom, sem.pendencias.map((p) => p.campo)]).toEqual([37.37, ['Item 1 · valor unitário']])
        expect(validarEscolhas({ itens: { [PVC]: { quantidade: 20, tributos: { ICMS: { valor: 100 } } } } })).toEqual({ erro: `itens.${PVC}.tributos.ICMS.motivo: ${RECUSA_AJUSTE_SEM_MOTIVO}` })
    })

    it('valor escrito que não fecha com base × alíquota: AVISO (não pendência); o que veio da venda e não fecha continua pendência', () => {
        const d = montarRascunho(dadosDoPvc(), nota(20, { tributos: { ICMS: { valor: 130, motivo: 'valor do contador' } } }), HOJE, ctx('n1', 't1', []))
        expect(d.pendencias).toEqual([])
        expect(d.avisos.map((a) => a.campo)).toContain('Item 1 · ICMS')
        expect((d.rascunho.itens[0].icms as { vICMS: number }).vICMS).toBe(130)
        const ruim: ItemLido = { ...ITEM_PVC, tributos: ITEM_PVC.tributos!.map((t) => (t.type === 'ICMS' ? { ...t, amount: 300 } : t)) }
        expect(montarRascunho(dadosDoPvc([ruim]), nota(43), HOJE).pendencias.map((p) => p.campo)).toContain('Item 1 · ICMS')
    })

    it('a alíquota do IBS posta à mão fora de 0,1% em 2026 continua pendência (a NT 2025.002 manda)', () => {
        const ibs = montarRascunho(dadosDoPvc(), nota(20, { tributos: { IBS: { aliquota: 0.2, motivo: 'teste' } } }), HOJE, ctx('n1', 't1', []))
        expect(ibs.pendencias.map((p) => p.campo)).toEqual(['Item 1 · pIBSUF'])
    })

    it('o tributo que a venda não gravou entra à mão com base e alíquota (o valor sai da conta)', () => {
        const sem: ItemLido = { ...ITEM_PVC, tributos: ITEM_PVC.tributos!.filter((t) => t.type !== 'ICMS') }
        const r2 = montarRascunho(dadosDoPvc([sem]), nota(43, { tributos: { ICMS: { base: 1000, aliquota: 17, motivo: 'a venda não gravou' } } }), HOJE)
        expect([r2.rascunho.itens[0].icms, r2.pendencias.filter((p) => p.campo.includes('ICMS'))]).toEqual([{ grupo: 'ICMS00', orig: 0, cst: '00', vBC: 1000, pICMS: 17, vICMS: 170 }, []])
    })

    it('a soma das notas de um item diverge da venda por edição manual numa OUTRA nota: aviso nesta', () => {
        const c: ContextoDaVenda = { esta: { id: 'n2', criadoEm: 't2' }, outras: [{ id: 'n1', criadoEm: 't1', quantidades: { [PVC]: 20 }, diferencas: { [PVC]: { valor: 52.6, impostos: 0 } } }] }
        expect(montarRascunho(dadosDoPvc(), nota(23), HOJE, c).avisos.map((a) => a.oQue)).toContain(R('a soma das notas deste item difere da venda em R$ 52,60 no valor, por edição manual'))
    })

    it('a nota inteira com edição manual: o total diferente do da venda é aviso, não pendência', () => {
        const r2 = montarRascunho(dadosDoPvc(), nota(43, { valorUnitario: { valor: 38, motivo: 'reajuste combinado' } }), HOJE)
        expect([r2.rascunho.parcial, r2.pendencias, r2.avisos.map((a) => a.campo)]).toEqual([false, [], ['Item 1 · edição manual', 'vNF', 'dup']])
    })
})

describe('o histórico da edição manual (o servidor põe quem e quando)', () => {
    it('uma entrada por campo trocado, com o motivo; o ajuste removido vira "desfeito" (volta ao da venda); mudar só a quantidade não entra', () => {
        const antes = { [PVC]: { quantidade: 20, tributos: { ICMS: { aliquota: 12, motivo: 'convênio' } } } }
        const depois = { [PVC]: { quantidade: 20, valorUnitario: { valor: 40, motivo: 'preço combinado' } } }
        expect(mudancasManuais(antes, depois, { [PVC]: 'Perfil de PVC' })).toEqual([
            { tipo: 'AJUSTE', saleItemId: PVC, item: 'Perfil de PVC', campo: 'valor unitário', de: null, para: 40, motivo: 'preço combinado' },
            { tipo: 'AJUSTE_DESFEITO', saleItemId: PVC, item: 'Perfil de PVC', campo: 'ICMS · alíquota (%)', de: 12, para: null, motivo: null },
        ])
        expect(mudancasManuais(depois, { [PVC]: { quantidade: 10, valorUnitario: { valor: 40, motivo: 'preço combinado' } } }, {})).toEqual([])
        // o valor unitário que volta ao da venda também fica no histórico (a 1ª bateria de mutações achou o caso sem cobertura: F11)
        expect(mudancasManuais(depois, { [PVC]: { quantidade: 20 } }, { [PVC]: 'Perfil de PVC' })).toEqual([
            { tipo: 'AJUSTE_DESFEITO', saleItemId: PVC, item: 'Perfil de PVC', campo: 'valor unitário', de: 40, para: null, motivo: null },
        ])
    })
})

describe('a validação da entrada', () => {
    it('quantidade com 5 casas, zero ou tributo fora da lista: recusa nomeada; o válido passa inteiro', () => {
        expect(validarEscolhas({ itens: { [PVC]: { quantidade: 1.23456 } } })).toEqual({ erro: `itens.${PVC}.quantidade: número de 0 a 1000000000, até 4 casas` })
        expect(validarEscolhas({ itens: { [PVC]: { quantidade: 0 } } })).toEqual({ erro: `itens.${PVC}.quantidade: maior que zero (para não levar o item, exclua-o)` })
        expect(validarEscolhas({ itens: { [PVC]: { tributos: { ISS: { valor: 1, motivo: 'abc' } } } } })).toEqual({ erro: `itens.${PVC}.tributos: ISS fora da lista (ICMS, IPI, PIS, COFINS, IBS, CBS)` })
        const ok = validarEscolhas({ itens: { [PVC]: { quantidade: 12.5, valorUnitario: { valor: 40, motivo: 'combinado' }, tributos: { ICMS: { aliquota: 12, motivo: 'convênio' } } } } })
        expect('valor' in ok && ok.valor.itens).toEqual({ [PVC]: { quantidade: 12.5, valorUnitario: { valor: 40, motivo: 'combinado' }, tributos: { ICMS: { base: null, aliquota: 12, valor: null, motivo: 'convênio' } } } })
    })

    it('prepararItem: o item excluído não leva pendência nem aviso', () => {
        const p = prepararItem(ITEM_PVC, { excluido: true, quantidade: 99 }, ctx('n', 't', []))
        expect([p.excluido, p.pendencias, p.avisos, p.linha.nestaNota, p.linha.saldoDepois]).toEqual([true, [], [], 0, 43])
    })
})
