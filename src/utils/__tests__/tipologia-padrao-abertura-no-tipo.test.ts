/**
 * @jest-environment node
 */
/**
 * A ABERTURA NÃO É TIPO (dono do produto, 15/12/2026) — o caso Anderson Mateus Fuhr, segunda rodada (De Paula, 15/12/2026 20:51 a 21:04 UTC). Os itens 3
 * (1500 x 2350, persiana) e 4 (2000 x 2750) receberam três vezes "Para este item foram ditas duas aberturas, de correr, porta, fixa ou de giro: qual
 * delas é?", e os áudios do vendedor não resolveram. Duas causas, medidas no motor VEZA v2 (o payload real):
 *   1. a coluna do tipo traz a abertura ("Porta", "Porta de correr", "Janela de correr"): "porta de correr" dizia três tipos;
 *   2. a resposta do vendedor nunca era lida pela pergunta dos tipos — só a decisão final a lia —, então a pergunta se repetia para sempre.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
import { alternativasQueCabem, atributosDaDescricao, escolhaDoPedido, fraseDoPadraoQueFalta, fraseDoPedidoDeAutorizacao, RESPONDA_O_NUMERO_DA_OPCAO, fraseDosTiposDitos, padraoDaEsquadria, persianaContrariada, tipoCurto, type DecisaoDoPadrao } from '@/lib/atendimentos-ia/tipologia-padrao'
import { cabeNosLimites, itemCitado, palavrasDoTipo, serveAoTrecho, tiposDitos, trechosDoAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { itemVazio } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { lerPayloadDaMigracao } from './fixtures/motor-veza/payload-da-migracao'

const p = lerPayloadDaMigracao('v2')
/** Os limites destas tipologias como estão em produção (lidos em 16/12/2026): no payload v2 elas vêm sem limite. */
const LIMITES_DE_PRODUCAO: Record<string, { larg_max_mm: number; alt_max_mm: number }> = {
    'BL65-JCI200': { larg_max_mm: 1600, alt_max_mm: 1930 }, 'BL65-JCI201': { larg_max_mm: 2200, alt_max_mm: 1930 }, 'BL65-PCI200': { larg_max_mm: 1500, alt_max_mm: 2450 },
}
const candidatos = p.detalhes.map((d) => ({
    tipologia: d.tipologia as string, descricao: d.descricao as string, tipo: d.tipo as string | null, familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA', linha: d.linha as string | null,
    larg_min_mm: d.larg_min_mm ?? null, larg_max_mm: d.larg_max_mm ?? null, alt_min_mm: d.alt_min_mm ?? null, alt_max_mm: d.alt_max_mm ?? null,
    caminho: /^BL65-/.test(d.tipologia as string) ? 'LINHA 25 (BELÍSSIMA) › 65' : /^BL(40|80)-/.test(d.tipologia as string) ? `LINHA 25 (BELÍSSIMA) › ${(d.tipologia as string).slice(2, 4)}`
        : d.tipologia === 'FIXO L-25 (25-001)' ? 'LINHA 25 (BELÍSSIMA) › FIXO' : /^BELMAX-/.test(d.tipologia as string) ? 'LINHA 25 (BELÍSSIMA) › MAXIM-AR' : 'INDEPENDENTES › A DEFINIR',
})).concat([
    // a porta com bandeira fixa da Belíssima 65 entrou depois do payload v2 (lote WVetro de 12/12/2026); a linha como está em produção, lida em 15/12/2026
    { tipologia: 'BL65-PCBF200', descricao: 'PORTA 02 FOLHAS DE CORRER COM BANDEIRA FIXA - BELÍSSIMA 65', tipo: 'Porta de correr', familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA',
        linha: 'VEZA | BL65', larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null, caminho: 'LINHA 25 (BELÍSSIMA) › 65' },
]).map((c) => ({ ...c, ...(LIMITES_DE_PRODUCAO[c.tipologia] ?? {}) }))
const tipos = [...new Set(candidatos.map((c) => c.tipo).filter((t): t is string => typeof t === 'string'))]
const PEDIDO = '[imagem] Segue dados clientes no cabeçalho, em aluminio belissima 65 preto, alguns itens em cerejeira'
const decide = (texto: string, l: number, a: number, resposta = '') =>
    padraoDaEsquadria({ ...itemVazio(4), largura_mm: l, altura_mm: a }, null, trechosDoAcumulado([texto], tipos), candidatos, undefined, resposta, [PEDIDO]).decisao
const motivo = (d: DecisaoDoPadrao) => ('motivo' in d ? d.motivo : null)

describe('o motor VEZA escreve a abertura na coluna do tipo', () => {
    it('medido no payload: há tipos que são só a abertura', () => {
        expect(tipos).toEqual(expect.arrayContaining(['Porta', 'Porta de correr', 'Janela de correr']))
    })
    it('"porta" e "janela" não são palavra de tipo; o tipo "Porta" não diz como abre', () => {
        expect(palavrasDoTipo('Porta de correr')).toEqual(['correr'])
        expect(palavrasDoTipo('Porta')).toEqual([])
        expect(tipoCurto('Porta')).toBeNull()
        expect(tipoCurto('Janela')).toBeNull()
        expect(tipoCurto('Porta de correr')).toBe('correr')
        expect([...tiposDitos('porta de correr 2000x2750', tipos)].sort()).toEqual(['Janela de correr', 'Porta de correr'])
    })
    it('a tipologia de tipo "Porta" tira o tipo da descrição, e serve ao trecho de correr', () => {
        const pc201 = candidatos.find((c) => c.tipologia === 'BL65-PC201')!
        expect(pc201.tipo).toBe('Porta')
        expect(atributosDaDescricao(pc201).tipo).toBe('correr')
        const [trecho] = trechosDoAcumulado(['porta de correr 2000x2750'], tipos)
        expect(serveAoTrecho(pc201, trecho)).toBe(true)
    })
})

describe('a porta de correr da Belíssima 65 não cai mais na pergunta dos tipos', () => {
    it('"porta de correr 2 folhas 2000 x 2200" decide, sem TIPOS_DITOS', () => {
        const d = decide('porta de correr 2 folhas 2000x2200', 2000, 2200)
        expect(motivo(d)).not.toBe('TIPOS_DITOS')
    })
    it('a frase com mais de dois tipos não diz "duas"', () => {
        expect(fraseDosTiposDitos(['Porta de correr', 'Fixo', 'Giro / Abrir'])).toBe('Para este item foram ditas aberturas diferentes, de correr, fixa ou de giro: qual delas é?')
        expect(fraseDosTiposDitos(['Porta de correr', 'Fixo'])).toBe('Para este item foram ditas duas aberturas, de correr ou fixa: qual delas é?')
    })
})

describe('a resposta do vendedor resolve a pergunta dos tipos', () => {
    const DOIS = 'porta de correr e de giro 2000x2750'
    it('sem resposta: pergunta', () => {
        expect(motivo(decide(DOIS, 2000, 2750))).toBe('TIPOS_DITOS')
    })
    it('"é de correr": o item segue como de correr (não pergunta de novo)', () => {
        expect(motivo(decide(DOIS, 2000, 2750, 'é de correr'))).not.toBe('TIPOS_DITOS')
    })
    it('a resposta que diz as duas, ou nenhuma, mantém a pergunta', () => {
        expect(motivo(decide(DOIS, 2000, 2750, 'correr e giro'))).toBe('TIPOS_DITOS')
        expect(motivo(decide(DOIS, 2000, 2750, 'preto'))).toBe('TIPOS_DITOS')
    })
    it('a resposta que diz um tipo fora dos perguntados não escolhe', () => {
        expect(motivo(decide(DOIS, 2000, 2750, 'é maxim-ar'))).toBe('TIPOS_DITOS')
    })
})

/**
 * FIXO É BANDEIRA FIXA (dono do produto, 15/12/2026): "Se tiver alguém que falar porta-janela, caracteriza uma unidade só, que é uma porta de correr. [...]
 * Se não for informado que terá bandeira fixa, não deve ser considerado. fixo ou bandeira fixa é a mesma coisa."
 */
describe('porta-janela é porta de correr; fixo junto de outro tipo é a bandeira fixa', () => {
    const tipologiaDe = (d: DecisaoDoPadrao) => ('tipologia' in d ? d.tipologia : null)
    const candidatasDe = (d: DecisaoDoPadrao) => ('candidatas' in d ? d.candidatas : tipologiaDe(d) ? [tipologiaDe(d)] : [])
    it('"porta de correr 2 folhas com fixo" sai a porta com bandeira fixa da Belíssima 65', () => {
        expect(tipologiaDe(decide('porta de correr 2 folhas com fixo 2000x2750', 2000, 2750))).toBe('BL65-PCBF200')
    })
    it('"com bandeira fixa" dá a mesma', () => {
        expect(tipologiaDe(decide('porta de correr 2 folhas com bandeira fixa 2000x2750', 2000, 2750))).toBe('BL65-PCBF200')
    })
    it('"porta-janela de correr 2 folhas" é porta de correr, sem bandeira', () => {
        const d = decide('porta-janela de correr 2 folhas 1200x2200', 1200, 2200)
        expect(motivo(d)).not.toBe('TIPOS_DITOS')
        expect(motivo(d)).not.toBe('SEM_ABERTURA')
        const cs = candidatasDe(d) as string[]
        expect(cs.length).toBeGreaterThan(0)
        expect(cs.every((c) => /^BL65-PC/.test(c))).toBe(true)
        expect(cs).not.toContain('BL65-PCBF200')
    })
    it('o fixo sozinho continua sendo o tipo Fixo', () => {
        expect(tipologiaDe(decide('fixo 1000x500', 1000, 500))).toBe('FIXO L-25 (25-001)')
    })
})

/**
 * A LINHA QUE CITA O ITEM PELO NÚMERO (dono do produto, 16/12/2026) — o caso Anderson, terceira rodada (12:00 UTC): à pergunta dos itens 3 e 4 o vendedor
 * respondeu "3 - Porta de correr 2 folhas" / "4 - Maxim ar com fixo inferior (Maxim-ar sobreposta ao fixo)". Sem medida, nenhuma das linhas se ligava a
 * item, e o item 4 recebeu a pergunta das portas de correr de 2 folhas. E "fixo inferior" é o PEITORIL, não a bandeira.
 */
describe('a resposta que cita os itens pelo número', () => {
    const RESPOSTA = '3 - Porta de correr 2 folhas\n4 - Maxim ar com fixo inferior (Maxim-ar sobreposta ao fixo)'
    const decideItem = (ordem: number, l: number, a: number, abertura: 'porta' | 'janela' | null = null) =>
        padraoDaEsquadria({ ...itemVazio(ordem), largura_mm: l, altura_mm: a }, abertura, trechosDoAcumulado([RESPOSTA], tipos), candidatos, undefined, RESPOSTA, [PEDIDO])
    it('cada linha sabe o item que cita; "2 folhas" não cita item', () => {
        expect(trechosDoAcumulado([RESPOSTA], tipos).map((t) => t.item)).toEqual([3, 4])
        expect(itemCitado('item 4: maxim-ar')).toBe(4)
        expect(itemCitado('4) fixo')).toBe(4)
        expect(itemCitado('2 folhas de correr')).toBeNull()
        expect(trechosDoAcumulado(['3 - porta de correr 1500x2350'], tipos)[0].item).toBeUndefined()
    })
    it('o item 4 é o maxim-ar com PEITORIL fixo da Belíssima (o limite de largura é do motor), nunca a pergunta das portas', () => {
        const r = decideItem(4, 750, 2350, 'porta')
        expect(fraseDoPadraoQueFalta(r.decisao) ?? '').not.toMatch(/Porta 02 folhas/i)
        expect(r.paraAutorizar?.tipologia).toBe('BELMAX-100')
    })
    it('o item 3 lê só a linha dele: porta de correr', () => {
        const r = decideItem(3, 1200, 2200)
        expect(fraseDoPadraoQueFalta(r.decisao) ?? '').not.toMatch(/maxim/i)
        const cs = 'candidatas' in r.decisao ? r.decisao.candidatas : 'tipologia' in r.decisao ? [r.decisao.tipologia] : []
        expect(cs.length).toBeGreaterThan(0)
        expect(cs.every((c) => /^BL65-PC/.test(c))).toBe(true)
    })
    it('o item que nenhuma linha cita não pega a linha citada de outro', () => {
        const r = padraoDaEsquadria({ ...itemVazio(5), largura_mm: 1000, altura_mm: 1000 }, null, trechosDoAcumulado(['3 - Porta de correr 2 folhas'], tipos), candidatos, undefined, '', [PEDIDO])
        expect('motivo' in r.decisao && r.decisao.motivo).toBe('SEM_ABERTURA')
    })
    it('"fixo em cima" continua sendo a bandeira', () => {
        const r = padraoDaEsquadria({ ...itemVazio(1), largura_mm: 2000, altura_mm: 2750 }, null, trechosDoAcumulado(['porta de correr 2 folhas com fixo em cima 2000x2750'], tipos), candidatos, undefined, '', [PEDIDO])
        expect('tipologia' in r.decisao && r.decisao.tipologia).toBe('BL65-PCBF200')
    })
})

/**
 * A FICHA DE MEDIÇÃO DO ANDERSON (dono do produto, 16/12/2026): "Como que o agente vai gravar a janela de correr sem persiana se foi marcado como
 * persiana, vidros de correr? E a largura e a altura vai definir se ela vai se tornar uma janela ou uma porta-janela." Na VEZA, a esquadria com
 * persiana é a INTEGRADA (BL65-JCI200, BL65-PCI200).
 */
describe('a linha da ficha: "persiana + vidros de correr" e a medida que decide janela ou porta', () => {
    const decideLinha = (texto: string, l: number, a: number) =>
        padraoDaEsquadria({ ...itemVazio(1), largura_mm: l, altura_mm: a }, null, trechosDoAcumulado([texto], tipos), candidatos, undefined, '', [PEDIDO]).decisao
    const opcoes = (d: DecisaoDoPadrao) => ('candidatas' in d ? d.candidatas : 'tipologia' in d ? [d.tipologia] : [])
    it('1500 x 1350 com persiana: as janelas INTEGRADAS da Belíssima 65, nunca a de correr sem persiana', () => {
        const cs = opcoes(decideLinha('1) 2 | 150 x 135 (1500 x 1350 mm) | Quarto | Persiana + vidros de correr | Linha 25 | 6T', 1500, 1350))
        expect(cs.length).toBeGreaterThan(0)
        expect(cs.every((c) => /^BL65-JCI/.test(c))).toBe(true)
    })
    it('1500 x 2350 com persiana: nenhuma janela integrada chega a essa altura, e a porta integrada cabe — é porta', () => {
        const cs = opcoes(decideLinha('3) 1 | 150 x 235 (1500 x 2350 mm) | Suíte | Persiana + vidros de correr | Linha 25 | 6T', 1500, 2350))
        expect(cs.length).toBeGreaterThan(0)
        expect(cs.every((c) => /^BL65-PCI/.test(c))).toBe(true)
    })
    it('se nem a porta cabe, fica a leitura de janela (a porta não é chute)', () => {
        const d = decideLinha('9) 1 | 300 x 300 (3000 x 3000 mm) | Sala | Persiana + vidros de correr', 3000, 3000)
        const texto = JSON.stringify(d)
        expect(texto).not.toMatch(/PCI/)
        expect(texto).toMatch(/JCI/)
    })
    it('a palavra dita continua decidindo: "janela" alta não vira porta', () => {
        const d = decideLinha('janela de correr com persiana 1500 x 2350', 1500, 2350)
        expect(opcoes(d).some((c) => /-PC/.test(c))).toBe(false)
    })
})

/** O FIXO É FIXO (dono do produto, 16/12/2026): o item 13 da ficha, "Superior à porta | Fixo", virou "Não encontrei porta fixa de 1 folha". */
describe('o fixo "superior à porta" é fixo', () => {
    it('a palavra "porta" do ambiente não tira o fixo', () => {
        const r = padraoDaEsquadria({ ...itemVazio(13), largura_mm: 1000, altura_mm: 1500 }, null,
            trechosDoAcumulado(['13) 1 | 100 x 150 (1000 x 1500 mm) | Superior à porta | Fixo | 6T'], tipos), candidatos, undefined, '', [PEDIDO])
        expect('tipologia' in r.decisao && r.decisao.tipologia).toBe('FIXO L-25 (25-001)')
    })
    it('a porta de correr continua não sendo fixo', () => {
        const r = padraoDaEsquadria({ ...itemVazio(1), largura_mm: 1200, altura_mm: 2200 }, null,
            trechosDoAcumulado(['porta de correr 2 folhas 1200 x 2200'], tipos), candidatos, undefined, '', [PEDIDO])
        expect(JSON.stringify(r.decisao)).not.toMatch(/FIXO/)
    })
})

/** A TIPOLOGIA DO MODELO QUE CONTRADIZ A PERSIANA DA LINHA (16/12/2026): o item 3 saiu "Porta 02 folhas de correr", sem persiana, escolhida pelo modelo. */
describe('persianaContrariada', () => {
    const de = (codigo: string) => candidatos.find((c) => c.tipologia === codigo)!
    const LINHA = ['3) 1 | 150 x 235 (1500 x 2350 mm) | Suíte | Persiana + vidros de correr | Linha 25 | 6T']
    it('a porta sem persiana contradiz a linha com persiana; a integrada não', () => {
        expect(persianaContrariada(de('BL65-PC201'), LINHA)).toBe(true)
        expect(persianaContrariada(de('BL65-PCI200'), LINHA)).toBe(false)
    })
    it('sem persiana na linha, ou com "sem persiana", nada contradiz', () => {
        expect(persianaContrariada(de('BL65-PC201'), ['porta de correr 1200 x 2200'])).toBe(false)
        expect(persianaContrariada(de('BL65-PC201'), ['porta de correr sem persiana 1200 x 2200'])).toBe(false)
    })
})

/**
 * A FICHA EM CENTÍMETROS (16/12/2026, o caso Anderson): o modelo copiou "150 x 135" da ficha, sem a medida em mm; o item gravado é 1.500 x 1.350 mm.
 * Sem a ligação ×10, nenhuma linha era do item, a ficha inteira (com porta e janela) falava por ele, e 13 itens caíram na pergunta genérica.
 */
describe('a linha da ficha em centímetros liga ao item em milímetros', () => {
    const FICHA = ['1) 2 | 150 x 135 | Quarto | Persiana + vidros de correr | Linha 25 | 6T', '11) 1 | 100 x 230 | Hall | porta pivotante | Cerejeira Real | 6T', '13) 1 | 100 x 150 | Superior à porta | Fixo | 6T']
    const decideFicha = (ordem: number, l: number, a: number) => padraoDaEsquadria({ ...itemVazio(ordem), largura_mm: l, altura_mm: a }, null, trechosDoAcumulado(FICHA, tipos), candidatos, undefined, '', [PEDIDO]).decisao
    it('o item 1 (1.500 x 1.350 mm) lê a linha "150 x 135": as janelas integradas da Belíssima 65', () => {
        const d = decideFicha(1, 1500, 1350)
        const cs = 'candidatas' in d ? d.candidatas : 'tipologia' in d ? [d.tipologia] : []
        expect(cs.length).toBeGreaterThan(0)
        expect(cs.every((c) => /^BL65-JCI/.test(c))).toBe(true)
    })
    it('o item 13 (1.000 x 1.500 mm) lê a linha "100 x 150": o fixo', () => {
        expect(tipologiaDe13(decideFicha(13, 1000, 1500))).toBe('FIXO L-25 (25-001)')
    })
})
const tipologiaDe13 = (d: DecisaoDoPadrao) => ('tipologia' in d ? d.tipologia : null)

/**
 * A FICHA EM POUCAS LINHAS (16/12/2026, o caso Anderson depois do #562: `trechos=3`, e 11 itens com "foram ditas duas aberturas, maxim-ar ou de
 * correr"): o texto da foto não veio uma linha por item. Duas formas: as linhas numeradas coladas numa só, e o cabeçalho das colunas (que nomeia
 * todos os tipos e não tem medida) lido como se fosse do item.
 */
describe('a ficha em poucas linhas', () => {
    const LINHAS = ['1) 2 | 150 x 135 | Quarto | Persiana + vidros de correr | Linha 25 | 6T', '4) 2 | 75 x 235 | Estar | Maxim ar | 6T', '13) 1 | 100 x 150 | Superior à porta | Fixo | 6T']
    const decideCom = (textos: string[], ordem: number, l: number, a: number) => padraoDaEsquadria({ ...itemVazio(ordem), largura_mm: l, altura_mm: a }, null, trechosDoAcumulado(textos, tipos), candidatos, undefined, '', [PEDIDO]).decisao
    const candidatasDe = (d: DecisaoDoPadrao) => ('candidatas' in d ? d.candidatas : 'tipologia' in d ? [d.tipologia] : [])
    it('as linhas numeradas coladas numa só viram um trecho por item', () => {
        expect(trechosDoAcumulado([LINHAS.join(' ')], tipos).length).toBe(3)
        const d = decideCom([LINHAS.join(' ')], 1, 1500, 1350)
        expect(motivo(d)).not.toBe('TIPOS_DITOS')
        expect(candidatasDe(d).every((c) => /^BL65-JCI/.test(c))).toBe(true)
        expect(tipologiaDe13(decideCom([LINHAS.join(' ')], 13, 1000, 1500))).toBe('FIXO L-25 (25-001)')
    })
    it('o cabeçalho das colunas (os tipos sem medida) não fala pelo item', () => {
        const comCabecalho = ['Qtd | Largura | Altura | Ambiente | Persiana + vidros de correr | Vidros correr | Maxim ar | Fixo | Pivotante | Porta externa giro', ...LINHAS]
        const d = decideCom(comCabecalho, 1, 1500, 1350)
        expect(motivo(d)).not.toBe('TIPOS_DITOS')
        expect(candidatasDe(d).every((c) => /^BL65-JCI/.test(c))).toBe(true)
        expect(tipologiaDe13(decideCom(comCabecalho, 13, 1000, 1500))).toBe('FIXO L-25 (25-001)')
    })
    it('a linha com dois tipos e sem medida continua valendo ("maxim ar com fixo")', () => {
        expect(trechosDoAcumulado(['4 - maxim ar com fixo inferior'], tipos).length).toBe(1)
    })
})

/** A ETAPA 2 COM OPÇÕES NUMERADAS (dono do produto, 16/12/2026), no motor VEZA v2. */
describe('as opções que cabem e a escolha pelo número', () => {
    const de = (codigo: string) => candidatos.find((c) => c.tipologia === codigo)!
    it('a maxim-ar com peitoril de 750 x 2.350: só a maxim-ar com peitoril que cabe — nunca a sem peitoril', () => {
        const alts = alternativasQueCabem(candidatos, { largura_mm: 750, altura_mm: 2350 }, de('BELMAX-100')).map((c) => c.tipologia)
        expect(alts).toContain('MAXL-30-100')
        expect(alts).not.toContain('BELMAX-001')
        expect(alts).not.toContain('BELMAX-100')
    })
    it('nunca mais de 3, todas cabem, do mesmo tipo e extras; sem medida, nenhuma', () => {
        const pedida = de('BL65-PC201')
        const alts = alternativasQueCabem(candidatos, { largura_mm: 1500, altura_mm: 2350 }, pedida)
        expect(alts.length).toBeLessThanOrEqual(3)
        for (const c of alts) {
            expect(cabeNosLimites(c, { largura_mm: 1500, altura_mm: 2350 })).toBe(true)
            expect(atributosDaDescricao(c).tipo).toBe('correr')
            expect([...atributosDaDescricao(c).extras]).toEqual([...atributosDaDescricao(pedida).extras])
        }
        expect(alternativasQueCabem(candidatos, { largura_mm: null, altura_mm: 2350 }, pedida)).toEqual([])
    })
    it('a frase numera as opções e põe a autorização por último; sem opção, a frase de antes', () => {
        const pedida = de('BELMAX-100')
        const alts = alternativasQueCabem(candidatos, { largura_mm: 750, altura_mm: 2350 }, pedida)
        const f = fraseDoPedidoDeAutorizacao({ largura_mm: 750, altura_mm: 2350 }, [pedida], pedida, alts)
        expect(f).toContain('Escolha uma opção:\n1. ')
        expect(f).toContain(`${alts.length + 1}. Fabricar como “`)
        expect(f).toContain(RESPONDA_O_NUMERO_DA_OPCAO)
        expect(fraseDoPedidoDeAutorizacao({ largura_mm: 750, altura_mm: 2350 }, [pedida], pedida)).toContain('Autoriza fabricar assim, fora do limite?')
    })
    it('escolhaDoPedido: "item 5: 1", "5 - 2", "5) 1"; com um pedido só, "1" e "opção 2"; medida não é opção', () => {
        expect([...escolhaDoPedido('item 5: 1', [3, 5])]).toEqual([[5, 1]])
        expect([...escolhaDoPedido('3 - 2\n5) 1', [3, 5])]).toEqual([[3, 2], [5, 1]])
        expect([...escolhaDoPedido('1', [4])]).toEqual([[4, 1]])
        expect([...escolhaDoPedido('opção 2', [4])]).toEqual([[4, 2]])
        expect([...escolhaDoPedido('o 4 é 1500 x 2000', [4])]).toEqual([])
        expect([...escolhaDoPedido('1', [3, 5])]).toEqual([])
        expect([...escolhaDoPedido('sim', [4])]).toEqual([])
    })
})
