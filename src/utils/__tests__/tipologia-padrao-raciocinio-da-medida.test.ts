/**
 * O RACIOCÍNIO DE QUEM MONTA O LEVANTAMENTO (dono do produto, 16/12/2026, o caso Anderson Mateus Fuhr): "É persiana. Qual é a largura? [...] 1 ou 2
 * panos. [...] a altura, ela ultrapassa o padrão, que é até 1,93? Sim, então ela se torna uma porta-janela [...] Se o agente tem alguma dúvida
 * referente à série desses itens, ele pergunta antes de gerar o levantamento [...] Eu vou considerar a linha 40 para tudo, mas menos tal e tal item."
 *
 * Os candidatos são os do motor VEZA (o payload v2 da migração, com os limites do arquivo) e o caminho do organograma de produção.
 */
import { lerPayloadDaMigracao } from './fixtures/motor-veza/payload-da-migracao'
import { linhaDizOTipo, trechosDoAcumulado, vocabularioDaObra } from '@/lib/atendimentos-ia/tipologias-candidatas'
import {
    atributosDitos, ehPerguntaDaEtapaUm, falaDeSerie, itensDaPergunta, opcoesDoItem, opcoesEmUmaFrase, seriesDasCandidatas, travessaDasCandidatas, FECHAMENTO_DITO, numeroDaLinhaDoCaminho, numeroDaLinhaDita, fraseDaEtapaUm, fraseDosLimitesDeTodos, fraseDaSerie, vidroDaMaioria, linhaParaOVendedor, menorQueComporta, padraoDaEsquadria, seriesDaPergunta, seriesDaResposta,
    seriesEmDuvida, trocarParaSeries, trocarSerie, type DecisaoDoPadrao, type SeriesDitas,
} from '@/lib/atendimentos-ia/tipologia-padrao'
import { itemVazio } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { filtrarPeloAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'

const caminho = (codigo: string): string => {
    if (codigo === 'FIXO L-25 (25-001)') return 'LINHA 25 (BELÍSSIMA) › FIXO'
    if (/^BELMAX/.test(codigo)) return 'LINHA 25 (BELÍSSIMA) › MAXIM-AR'
    const bl = /^BL(40|58|65|80)-/.exec(codigo)
    if (bl) return `LINHA 25 (BELÍSSIMA) › ${bl[1]}`
    const ro = /^RO(60|80|125)-/.exec(codigo)
    if (ro) return `LINHA 32 (ROMANA) › ${ro[1]}`
    return 'INDEPENDENTES › A DEFINIR'
}
const p = lerPayloadDaMigracao('v2')
const candidatos = p.detalhes.map((d) => ({
    tipologia: d.tipologia as string, descricao: d.descricao as string, tipo: d.tipo as string | null, familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA',
    linha: d.linha as string | null, larg_min_mm: d.larg_min_mm ?? null, larg_max_mm: d.larg_max_mm ?? null, alt_min_mm: d.alt_min_mm ?? null,
    alt_max_mm: d.alt_max_mm ?? null, caminho: caminho(d.tipologia as string),
}))
const tipos = [...new Set(candidatos.map((c) => c.tipo).filter((t): t is string => typeof t === 'string'))]

// a ficha do caso, como os pedidos gravados a escrevem (`linhaDoPedido`): número, quantidade, medida e o que a linha disse
const FICHA = [
    '1) 2 | 1500 x 1350 mm | Dormi | Persiana + vidros de correr | Linha 25 | 6T',
    '3) 1 | 1500 x 2350 mm | Suíte | Persiana + vidros de correr | Linha 25 | 6T',
    '5) 1 | 2000 x 2750 mm | Estar | Vidros correr | Belíssima 65 | 6T',
    '6) 1 | 1500 x 1450 mm | Jantar | Vidros correr | 6T',
    '10) 1 | 1250 x 2050 mm | WC Social | Vidros correr | Belíssima 65 | 6T',
].join('\n')
const decide = (ordem: number, l: number, a: number, series?: SeriesDitas, ficha = FICHA) =>
    padraoDaEsquadria({ ...itemVazio(ordem), largura_mm: l, altura_mm: a }, null, trechosDoAcumulado([ficha], tipos), candidatos, undefined, '', [ficha], series)
const tipologiaDe = (d: DecisaoDoPadrao) => ('tipologia' in d ? d.tipologia : null)
const motivoDe = (d: DecisaoDoPadrao) => ('motivo' in d ? d.motivo : null)

describe('a medida escolhe a tipologia: a menor que comporta', () => {
    const c = (tipologia: string, larg_max_mm: number | null, alt_max_mm: number | null, linha = 'L') =>
        ({ tipologia, linha, larg_min_mm: null as number | null, larg_max_mm, alt_min_mm: null as number | null, alt_max_mm })
    const simples = c('S', 1600, 1930)
    const dupla = c('D', 2200, 1930)
    it('as duas cabem: a de menor capacidade; só uma cabe: ela', () => {
        expect(menorQueComporta([dupla, simples], { largura_mm: 1500, altura_mm: 1350 })).toBe(simples)
        expect(menorQueComporta([simples, dupla], { largura_mm: 1800, altura_mm: 1350 })).toBe(dupla)
    })
    it('nada se decide: nenhuma cabe, linhas diferentes, nenhuma com limite, ou a menor não é menor nas duas medidas', () => {
        expect(menorQueComporta([simples, dupla], { largura_mm: 2500, altura_mm: 1350 })).toBeNull()
        expect(menorQueComporta([simples, c('D', 2200, 1930, 'outra')], { largura_mm: 1500, altura_mm: 1350 })).toBeNull()
        expect(menorQueComporta([c('A', null, null), c('B', null, null)], { largura_mm: 1500, altura_mm: 1350 })).toBeNull()
        expect(menorQueComporta([c('A', 1600, 2400), c('B', 2200, 1930)], { largura_mm: 1500, altura_mm: 1350 })).toBeNull()
    })
    it('só a sem limite no arquivo cabe: ela (ausente não é zero)', () => {
        const semLimite = c('B', null, null)
        expect(menorQueComporta([c('A', 1000, 1000), semLimite], { largura_mm: 1500, altura_mm: 1350 })).toBe(semLimite)
    })
})

describe('a série em dúvida se pergunta antes do levantamento', () => {
    it('"Persiana + vidros de correr | Linha 25" sem série: pergunta 40 ou 65 — a "Belíssima 65" da linha de OUTRO item não vale para este', () => {
        const d = decide(1, 1500, 1350).decisao
        expect(d).toMatchObject({ motivo: 'SERIE', linha: 'LINHA 25 (BELÍSSIMA)', series: ['40', '65'] })
        expect(motivoDe(decide(6, 1500, 1450).decisao)).toBe('SERIE')
    })
    it('a série dita numa linha GERAL do pedido (sem medida e sem número de item) vale para todos', () => {
        const comGeral = `${FICHA}\nem alumínio Belíssima 65 preto`
        expect(tipologiaDe(decide(1, 1500, 1350, undefined, comGeral).decisao)).toBe('BL65-JCI200')
        expect(tipologiaDe(decide(6, 1500, 1450, undefined, comGeral).decisao)).toBe('BL65-JC200')
    })
    it('a série dita no próprio item decide sem pergunta', () => {
        expect(tipologiaDe(decide(10, 1250, 2050).decisao)).toBe('BL65-PC201')
    })
    it('seriesEmDuvida: duas séries que cabem na mesma linha; uma série só, ou linhas diferentes, não é dúvida', () => {
        const de = (tipologia: string, cam: string) => ({ tipologia, caminho: cam, larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: null as number | null })
        expect(seriesEmDuvida([de('A', 'L › 40'), de('B', 'L › 65')], { largura_mm: 1, altura_mm: 1 })).toEqual({ linha: 'L', series: ['40', '65'], candidatas: ['A', 'B'] })
        expect(seriesEmDuvida([de('A', 'L › 65'), de('B', 'L › 65')], { largura_mm: 1, altura_mm: 1 })).toBeNull()
        expect(seriesEmDuvida([de('A', 'L › 40'), de('B', 'M › 65')], { largura_mm: 1, altura_mm: 1 })).toBeNull()
        expect(seriesEmDuvida([de('A', 'L › FIXO'), de('B', 'L › 65')], { largura_mm: 1, altura_mm: 1 })).toBeNull()
        // nenhuma cabendo na medida, a série se pergunta do mesmo jeito (o limite fica para depois do "sim")
        const pequena = (tipologia: string, cam: string) => ({ ...de(tipologia, cam), larg_max_mm: 100 })
        expect(seriesEmDuvida([pequena('A', 'L › 40'), pequena('B', 'L › 65')], { largura_mm: 1500, altura_mm: 1 })).toMatchObject({ series: ['40', '65'] })
    })
})

describe('com a série respondida, cada item vai direto na tipologia', () => {
    it('"65 para tudo": a largura escolhe a integrada simples; a altura acima da janela faz a porta integrada', () => {
        const s: SeriesDitas = { doItem: null, geral: '65' }
        expect(tipologiaDe(decide(1, 1500, 1350, s).decisao)).toBe('BL65-JCI200')
        expect(tipologiaDe(decide(3, 1500, 2350, s).decisao)).toBe('BL65-PCI200')
        expect(tipologiaDe(decide(6, 1500, 1450, s).decisao)).toBe('BL65-JC200')
    })
    it('"40 para tudo": a 40 onde o tipo existe; a porta integrada, que só existe na 65, fica na 65', () => {
        const s: SeriesDitas = { doItem: null, geral: '40' }
        expect(tipologiaDe(decide(1, 1500, 1350, s).decisao)).toBe('BL40-JCI200')
        expect(tipologiaDe(decide(6, 1500, 1450, s).decisao)).toBe('BL40-JC200')
        expect(tipologiaDe(decide(3, 1500, 2350, s).decisao)).toBe('BL65-PCI200')
    })
    it('"40 para tudo" e a janela com bandeira fixa, que só existe na 65: fica a da 65', () => {
        const ficha = `${FICHA}\n7) 1 | 1500 x 2000 mm | Lavanderia | janela de correr com bandeira fixa | 6T`
        expect(tipologiaDe(decide(7, 1500, 2000, { doItem: null, geral: '40' }, ficha).decisao)).toBe('BL65-JC220')
    })
    it('a série dita PARA O ITEM vence a de todos', () => {
        expect(tipologiaDe(decide(6, 1500, 1450, { doItem: '65', geral: '40' }).decisao)).toBe('BL65-JC200')
    })
    it('nem janela nem porta cabem (2000 x 2750): a altura passa da janela, então é a porta, e o limite se pede para ela', () => {
        const r = decide(5, 2000, 2750, { doItem: null, geral: '65' })
        expect(motivoDe(r.decisao)).toBe('LIMITES')
        expect(r.paraAutorizar?.tipologia).toBe('BL65-PC201')
    })
})

describe('a pergunta e a resposta da série, lidas pelo código', () => {
    it('a pergunta: uma linha por linha de produto, o nome como o vendedor fala, e o fim fixo', () => {
        const f = fraseDaSerie([{ linha: 'LINHA 25 (BELÍSSIMA)', series: ['65', '40'] }, { linha: 'LINHA 25 (BELÍSSIMA)', series: ['40'] }])
        expect(f).toBe('Na linha Belíssima, considero a série 40 ou 65?')
        expect(seriesDaPergunta(`Olá\n\n${f}`)).toEqual(['40', '65'])
        expect(linhaParaOVendedor('LINHA 30')).toBe('Linha 30')
    })
    it('"40 para tudo, menos o 5 e o 10": a de todos e a outra para os citados', () => {
        const r = seriesDaResposta('40 para tudo, menos o 5 e o 10', ['40', '65'])
        expect(r.geral).toBe('40')
        expect([...r.porItem]).toEqual([[5, '65'], [10, '65']])
    })
    it('a série dita junto dos itens vale para eles; sem série nenhuma, nada', () => {
        const r = seriesDaResposta('pode ser 65. Os itens 1 e 2 são 40', ['40', '65'])
        expect(r.geral).toBe('65')
        expect([...r.porItem]).toEqual([[1, '40'], [2, '40']])
        expect(seriesDaResposta('ok', ['40', '65'])).toEqual({ geral: null, porItem: new Map(), semSerie: new Set() })
    })
})

describe('o extra negado não é dito', () => {
    it('"nenhuma coluna" e "sem coluna" não pedem coluna; "com coluna" pede', () => {
        expect(atributosDitos('Hall | nenhuma coluna | puxador').extras.has('coluna')).toBe(false)
        expect(atributosDitos('janela sem coluna').extras.has('coluna')).toBe(false)
        expect(atributosDitos('janela com coluna').extras.has('coluna')).toBe(true)
    })
})

describe('a etapa 1 nunca entrega item sem tipologia: UMA pergunta, informal, antes do arquivo', () => {
    it('a linha, o vidro da maioria e a série numa frase; os itens sem tipo numa frase só; o fim fixo que mantém o turno seguinte na etapa 1', () => {
        const f = fraseDaEtapaUm([{ linha: 'LINHA 25 (BELÍSSIMA)', series: ['65', '40'] }, { linha: 'LINHA 25 (BELÍSSIMA)', series: ['40'] }],
            [{ ordem: 11, largura_mm: 1000, altura_mm: 2300 }], 'vidro temperado incolor 6 mm')
        expect(f.split('\n')).toEqual([
            'Vou montar na linha Belíssima, com vidro temperado incolor 6 mm. Considero a série 40 ou 65?',
            'E o item 11 (1.000 x 2.300): como ele é na obra?',
        ])
        expect(seriesDaPergunta(f)).toEqual(['40', '65'])
    })
    it('sem dúvida de série, só os itens, numa frase; sem medida, só o número', () => {
        expect(fraseDaEtapaUm([], [{ ordem: 2, largura_mm: 1500, altura_mm: 1550 }, { ordem: 14, largura_mm: null, altura_mm: null }]))
            .toBe('Os itens 2 (1.500 x 1.550) e 14: como eles são na obra?')
        expect(fraseDaEtapaUm([], [{ ordem: 4, largura_mm: 750, altura_mm: 2350 }])).toBe('O item 4 (750 x 2.350): como ele é na obra?')
    })
    it('a pergunta é reconhecida por ela mesma, sem frase de fecho (17/12/2026); a fala da abertura na frente não atrapalha; outra pergunta não', () => {
        expect(ehPerguntaDaEtapaUm(fraseDaEtapaUm([{ linha: 'LINHA 25 (BELÍSSIMA)', series: ['40', '65'] }], []))).toBe(true)
        expect(ehPerguntaDaEtapaUm(`Certo.\n\n${fraseDaEtapaUm([], [{ ordem: 4, largura_mm: 750, altura_mm: 2350 }])}`)).toBe(true)
        expect(ehPerguntaDaEtapaUm(fraseDaEtapaUm([], [{ ordem: 2, largura_mm: 1, altura_mm: 1 }, { ordem: 3, largura_mm: 1, altura_mm: 1 }]))).toBe(true)
        expect(ehPerguntaDaEtapaUm('Item 4 (750 x 2.350): qual é a cor?')).toBe(false)
        expect(ehPerguntaDaEtapaUm('Levantamento 43: o arquivo está acima. Confere?')).toBe(false)
        // a pergunta da série que não é a última coisa da mensagem não é a pergunta da etapa 1
        expect(ehPerguntaDaEtapaUm('Considero a série 40 ou 65? Levantamento 43: o arquivo está acima. Confere?')).toBe(false)
        // a pergunta enviada antes da troca (com o fecho antigo) continua reconhecida
        expect(ehPerguntaDaEtapaUm('Item 2: como é este item na obra?\nCom a sua resposta, eu fecho o levantamento.')).toBe(true)
    })
    it('vidroDaMaioria: mais da metade dos que têm vidro; empate ou minoria, nada', () => {
        expect(vidroDaMaioria(['VIDRO TEMPERADO INCOLOR 06MM', 'VIDRO TEMPERADO INCOLOR 06MM', 'VIDRO MINI BOREAL 04MM', null])).toBe('vidro temperado incolor 6 mm')
        expect(vidroDaMaioria(['VIDRO TEMPERADO INCOLOR 06MM', 'VIDRO MINI BOREAL 04MM'])).toBeNull()
        expect(vidroDaMaioria([null, null])).toBeNull()
        expect(vidroDaMaioria(['INCOLOR 8MM', 'INCOLOR 8MM'])).toBe('vidro incolor 8 mm')
    })
})

describe('a linha da ficha que não diz o tipo não se presume; a sigla FE é fixo embaixo', () => {
    it('linhaDizOTipo: "Suíte | Linha 25 | 6T" não diz; a coluna marcada, a persiana, o FE ou porta/janela dizem', () => {
        expect(linhaDizOTipo('Suíte | Linha 25 | 6T', tipos)).toBe(false)
        expect(linhaDizOTipo('Hall | Cerejeira Real + puxador 1000 mm | 6T', tipos)).toBe(false)
        expect(linhaDizOTipo('Suíte | Persiana + vidros de correr | Linha 25 | 6T', tipos)).toBe(true)
        expect(linhaDizOTipo('Jantar | Vidros correr | 6T', tipos)).toBe(true)
        expect(linhaDizOTipo('Telhado fundos | Fixo | 6T', tipos)).toBe(true)
        expect(linhaDizOTipo('Suíte | porta | 6T', tipos)).toBe(true)
        // pelo vocabulário da obra: só "Persiana" é a de correr com persiana; só a seta FE é o fixo embaixo
        expect(linhaDizOTipo('Dormi | Persiana | 6T', tipos)).toBe(true)
        expect(linhaDizOTipo('Estar | seta FE | 6T', tipos)).toBe(true)
    })
    it('"Maxim ar, seta FE": o maxim-ar sobre o fixo (com peitoril fixo); "fe" minúsculo e a linha que já diz fixo não mudam', () => {
        expect(vocabularioDaObra('Estar | Maxim ar, seta FE | 6T', tipos)).toBe('Estar | Maxim ar, seta FE | 6T [fixo embaixo]')
        expect(vocabularioDaObra('tenho fe nisso', tipos)).toBe('tenho fe nisso')
        expect(vocabularioDaObra('Maxim ar FE fixo inferior', tipos)).toBe('Maxim ar FE fixo inferior')
        const ficha = '4) 2 | 750 x 2350 mm | Estar | Maxim ar, seta FE | 6T\nem alumínio Belíssima 65 preto'
        const r = padraoDaEsquadria({ ...itemVazio(4), largura_mm: 750, altura_mm: 2350 }, null, trechosDoAcumulado([ficha], tipos), candidatos, undefined, '', [ficha])
        const escolhida = 'tipologia' in r.decisao ? r.decisao.tipologia : r.paraAutorizar?.tipologia
        expect(escolhida).toBe('BELMAX-100')
    })
})

describe('a troca de série é do código: cada item vai para a irmã da série dita, ou para a mais parecida', () => {
    // a BL40-PC201 existe no motor de produção (16/12/2026) e não no payload v2 da fixture: entra aqui como a da 65, na série 40
    const pc65 = candidatos.find((c) => c.tipologia === 'BL65-PC201')!
    const comPc40 = [...candidatos, { ...pc65, tipologia: 'BL40-PC201', descricao: 'PORTA 02 FOLHAS DE CORRER - BELÍSSIMA 40', caminho: 'LINHA 25 (BELÍSSIMA) › 40' }]
    const itens = [
        { ordem: 1, tipologia: 'BL65-JCI200', largura_mm: 1500, altura_mm: 1350 },
        { ordem: 3, tipologia: 'BL65-PCI200', largura_mm: 1500, altura_mm: 2350 },
        { ordem: 6, tipologia: 'BL65-JC200', largura_mm: 1500, altura_mm: 1450 },
        { ordem: 10, tipologia: 'BL65-PC201', largura_mm: 1250, altura_mm: 2050 },
        { ordem: 12, tipologia: 'FIXO L-25 (25-001)', largura_mm: 750, altura_mm: 1500 },
        { ordem: 2, tipologia: null, largura_mm: 1500, altura_mm: 1550 },
    ]
    it('"mudar a série de 65 para 40": janelas e portas vão para a 40; o fixo (série FIXO) fica; o item sem tipologia fica', () => {
        const t = trocarSerie(itens, comPc40, 'quero mudar a série de 65 para 40')!
        expect(t.trocados).toEqual([
            { ordem: 1, de: 'BL65-JCI200', para: 'BL40-JCI200', serie: '40' },
            { ordem: 6, de: 'BL65-JC200', para: 'BL40-JC200', serie: '40' },
            { ordem: 10, de: 'BL65-PC201', para: 'BL40-PC201', serie: '40' },
        ])
        // a porta integrada não existe na 40: a mais parecida, da mesma abertura e do mesmo tipo
        expect(t.aproximados.map((x) => [x.ordem, x.para])).toEqual([[3, 'BL40-PC201']])
        expect(t.semIrma).toEqual([])
    })
    it('por extenso, como a transcrição do áudio escreve; com a exceção por item', () => {
        expect(trocarSerie(itens, comPc40, 'troca tudo da série sessenta e cinco para quarenta')!.trocados.map((x) => x.ordem)).toEqual([1, 6, 10])
        const t = trocarSerie(itens, comPc40, 'série 40 em tudo, menos o 6')!
        expect(t.trocados.map((x) => x.ordem)).toEqual([1, 10])
    })
    it('sem a palavra série, nada: número solto não é série', () => {
        expect(trocarSerie(itens, comPc40, 'muda a largura de 1500 para 1400')).toBeNull()
        expect(trocarSerie(itens, comPc40, 'série 65')).toBeNull()
        // "40" é uma série conhecida, mas sem a palavra "série" é medida: nada muda
        expect(trocarSerie(itens, comPc40, 'aumenta 40 no item 3')).toBeNull()
    })
})

describe('17/12/2026: a frase única dos limites e a mais parecida pela abertura', () => {
    it('os limites de todos os itens numa frase, depois do "sim"', () => {
        expect(fraseDosLimitesDeTodos([5, 4])).toBe('Os itens 4 e 5 passam da medida mínima ou máxima da tipologia. Confirma todos assim mesmo?')
        expect(fraseDosLimitesDeTodos([4])).toBe('O item 4 passa da medida mínima ou máxima da tipologia. Confirma assim mesmo?')
    })
    it('sem nenhuma do mesmo tipo do motor na série, a da mesma abertura (porta continua porta), nunca nada', () => {
        const pci = { ...candidatos.find((c) => c.tipologia === 'BL65-PCI200')!, tipo: 'Porta de correr integrada' }
        const pc40 = { ...candidatos.find((c) => c.tipologia === 'BL65-PC201')!, tipologia: 'BL40-PC201', descricao: 'PORTA 02 FOLHAS DE CORRER - BELÍSSIMA 40', caminho: 'LINHA 25 (BELÍSSIMA) › 40', tipo: 'Porta de correr' }
        const jci40 = candidatos.find((c) => c.tipologia === 'BL40-JCI200')!
        const t = trocarSerie([{ ordem: 3, tipologia: 'BL65-PCI200', largura_mm: 1500, altura_mm: 2350 }], [pci, pc40, jci40], 'itens 2 e 3 na série 40')!
        expect(t.aproximados.map((x) => [x.ordem, x.para])).toEqual([[3, 'BL40-PC201']])
        expect(t.semIrma).toEqual([])
    })
})

describe('17/12/2026: a resposta da série por áudio vale para TODOS os itens com série, também os que já têm tipologia', () => {
    it('seriesDaResposta lê por extenso, como a transcrição escreve ("quarenta, exceto o cinco e o dez")', () => {
        const r = seriesDaResposta('Quarenta, exceto o cinco e o dez, que são sessenta e cinco', ['40', '65'])
        expect(r.geral).toBe('40')
        expect([...r.porItem]).toEqual([[5, '65'], [10, '65']])
    })
    it('trocarParaSeries: os itens que já estavam na 65 passam para a 40; a exceção dita fica na 65; sem série dita, nada', () => {
        const pc65 = candidatos.find((c) => c.tipologia === 'BL65-PC201')!
        const comPc40 = [...candidatos, { ...pc65, tipologia: 'BL40-PC201', descricao: 'PORTA 02 FOLHAS DE CORRER - BELÍSSIMA 40', caminho: 'LINHA 25 (BELÍSSIMA) › 40' }]
        const itens = [
            { ordem: 1, tipologia: 'BL65-JCI200' }, { ordem: 5, tipologia: 'BL65-PC201' }, { ordem: 6, tipologia: 'BL65-JC200' },
        ]
        const t = trocarParaSeries(itens, comPc40, seriesDaResposta('quarenta, exceto o cinco que é sessenta e cinco', ['40', '65']))!
        expect(t.trocados.map((x) => [x.ordem, x.para])).toEqual([[1, 'BL40-JCI200'], [6, 'BL40-JC200']])
        expect(trocarParaSeries(itens, comPc40, seriesDaResposta('ok', ['40', '65']))).toBeNull()
    })
    it('O FUNCIONAMENTO É A PRIORIDADE (21/12/2026, o levantamento 43): a porta de GIRO da Linha 25 com "série 40" não vira porta de CORRER — fica, e é dita', () => {
        const giro = candidatos.find((c) => c.tipologia === 'L-25-PG104CLB-036')!
        expect(giro.caminho).toBe('INDEPENDENTES › A DEFINIR')
        // como em produção: a Linha 25 é a série 58 do caminho da Belíssima
        // e com uma porta de CORRER na 40 — a que a regra de antes escolhia ("Porta 03 folhas de correr" em produção)
        const pc65 = candidatos.find((c) => c.tipologia === 'BL65-PC201')!
        const comGiroNaBelissima = [...candidatos.map((c) => (c.tipologia === 'L-25-PG104CLB-036' ? { ...c, caminho: 'LINHA 25 (BELÍSSIMA) › 58' } : c)),
            { ...pc65, tipologia: 'BL40-PC300', descricao: 'PORTA 03 FOLHAS DE CORRER COM TRAVESSA - BELÍSSIMA 40', caminho: 'LINHA 25 (BELÍSSIMA) › 40' }]
        const t = trocarParaSeries([{ ordem: 11, tipologia: 'L-25-PG104CLB-036', largura_mm: 1000, altura_mm: 2300 }], comGiroNaBelissima, seriesDaResposta('40', ['40', '58', '65']))!
        expect(t.aproximados).toEqual([])
        expect(t.semIrma).toEqual([{ ordem: 11, tipologia: 'L-25-PG104CLB-036', serie: '40' }])
    })
    it('a mais parecida continua valendo DENTRO do mesmo funcionamento: a porta de correr da 65 sem irmã exata vai para uma porta de correr da 40', () => {
        const pc65 = candidatos.find((c) => c.tipologia === 'BL65-PC201')!
        const comPc40 = [...candidatos, { ...pc65, tipologia: 'BL40-PC201', descricao: 'PORTA 02 FOLHAS DE CORRER - BELÍSSIMA 40', caminho: 'LINHA 25 (BELÍSSIMA) › 40' }]
        const t = trocarParaSeries([{ ordem: 5, tipologia: 'BL65-PC409', largura_mm: 3000, altura_mm: 2200 }], comPc40, seriesDaResposta('40', ['40', '65']))!
        expect(t.aproximados.map((x) => [x.ordem, x.para])).toEqual([[5, 'BL40-PC201']])
    })
})

/**
 * A SÉRIE NA CORREÇÃO DEPOIS DO ARQUIVO (dono do produto, 17/12/2026, o caso Anderson: "Item 5 é belissima 65 / item 10 é belissima 65" não trocava
 * nada, e "o 5 e o 10 são 65, o 11 é porta pivotante" levava o 11 junto).
 */
describe('17/12/2026: a série dita na correção, por item, sem levar o item citado por outra razão', () => {
    it('"Item 5 é belissima 65 / item 10 é belissima 65": o 5 e o 10 na 65, nada geral', () => {
        const r = seriesDaResposta('Item 5 é belissima 65\nitem 10 é belissima 65', ['40', '58', '65', '80'])
        expect(r.geral).toBeNull()
        expect([...r.porItem]).toEqual([[5, '65'], [10, '65']])
    })
    it('"item 5 e 10 são 65, item 11 é porta pivotante": o 11 não ganha a 65 e fica fora da série geral', () => {
        const r = seriesDaResposta('item 5 e 10 são 65, item 11 é porta pivotante', ['40', '65'])
        expect([...r.porItem]).toEqual([[5, '65'], [10, '65']])
        expect(r.semSerie.has(11)).toBe(true)
    })
    it('"40 em tudo, o 11 é porta pivotante": o 11, citado sem ser exceção, não vira 65 (a outra série)', () => {
        const r = seriesDaResposta('40 em tudo. O 11 é porta pivotante', ['40', '65'])
        expect(r.geral).toBe('40')
        expect(r.porItem.has(11)).toBe(false)
        expect(r.semSerie.has(11)).toBe(true)
    })
    it('falaDeSerie: a palavra série, ou o nome da linha com séries (Belíssima) junto de um número; outra coisa não', () => {
        expect(falaDeSerie('Item 5 é belissima 65', candidatos)).toBe(true)
        expect(falaDeSerie('o item 5 vai na série 65', candidatos)).toBe(true)
        expect(falaDeSerie('o item 2 tem 800 de largura', candidatos)).toBe(false)
        expect(falaDeSerie('é Belíssima', candidatos)).toBe(false)
    })
    it('trocarParaSeries: o item que mudou de tipologia no turno não é levado pela série geral, só pela dita para ele', () => {
        const pc65 = candidatos.find((c) => c.tipologia === 'BL65-PC201')!
        const comPc40 = [...candidatos, { ...pc65, tipologia: 'BL40-PC201', descricao: 'PORTA 02 FOLHAS DE CORRER - BELÍSSIMA 40', caminho: 'LINHA 25 (BELÍSSIMA) › 40' }]
        const itens = [{ ordem: 1, tipologia: 'BL65-JCI200' }, { ordem: 11, tipologia: 'BL65-PC201' }]
        const t = trocarParaSeries(itens, comPc40, seriesDaResposta('40 em tudo', ['40', '65']), new Set([11]))!
        expect(t.trocados.map((x) => x.ordem)).toEqual([1])
        const dito = trocarParaSeries(itens, comPc40, seriesDaResposta('item 11 é 40', ['40', '65']), new Set([11]))!
        expect(dito.trocados.map((x) => [x.ordem, x.para])).toEqual([[11, 'BL40-PC201']])
    })
})

/**
 * O CASO ANDERSON, DEPOIS DA BL40 PORTA INTEGRADA (dono do produto, 17/12/2026): a irmã da descrição cortada, e a janela alta que não é a oferecida.
 */
describe('17/12/2026: a BL40 porta integrada no lugar da 65', () => {
    const pci = (tipologia: string, descricao: string, serie: string, larg: number | null, alt: number | null) => ({
        tipologia, descricao, tipo: 'Porta', familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA', linha: `VEZA | BELÍSSIMA ${serie}`,
        larg_min_mm: null as number | null, larg_max_mm: larg, alt_min_mm: null as number | null, alt_max_mm: alt, caminho: `LINHA 25 (BELÍSSIMA) › ${serie}`,
    })
    const bl40 = [
        pci('BL40-PCI200', 'PORTA INTEGRADA SIMPLES 02 FOLHAS DE CORRER - BELÍSSIMA 40', '40', 1200, 2320),
        pci('BL40-PCI201', 'PORTA INTEGRADA DUPLA 02 FOLHAS DE CORRER - BELÍSSIMA 40', '40', 1200, 2320),
        pci('BL40-PCI202', 'PORTA INTEGRADA SIMPLES 03 FOLHAS DE CORRER, 01 PARA TELA - BELÍSSIMA 40', '40', 1200, 2320),
    ]
    // como está no motor em produção (medido em 17/12/2026): a descrição cortada em 60 caracteres
    const pci202de65 = { ...pci('BL65-PCI202', 'PORTA INTEGRADA SIMPLES 03 FOLHAS DE CORRER, 01 PARA TELA - ', '65', null, null), tipo: 'Porta de correr' }
    const comBl40 = [...candidatos.filter((c) => c.tipologia !== 'BL65-PCI202'), pci202de65, ...bl40]
    it('a descrição CORTADA no motor ("… 01 PARA TELA - ") acha a irmã inteira na outra série: troca exata, não a mais parecida', () => {
        const t = trocarParaSeries([{ ordem: 3, tipologia: 'BL65-PCI202' }], comBl40, seriesDaResposta('40 em tudo', ['40', '65']))!
        expect(t.trocados.map((x) => [x.ordem, x.para])).toEqual([[3, 'BL40-PCI202']])
        expect(t.aproximados).toEqual([])
    })
    it('a porta de 2.350 de altura na Belíssima 40: nenhuma porta cabe, e mesmo assim a janela integrada NÃO é a oferecida', () => {
        const item = { ...itemVazio(3), largura_mm: 1500, altura_mm: 2350, quantidade: 1 }
        const linha = '3) 1 | 1500 x 2350 mm | Suíte | Persiana + vidros de correr | Linha 25 | 6T'
        // como em produção: a Belíssima 40 com as janelas integradas e as portas integradas (e nenhuma porta que caiba em 2.350)
        const daLinha = [...candidatos.filter((c) => /^BL40-JCI20[01]$/.test(c.tipologia)), ...bl40]
        expect(daLinha.map((c) => c.tipologia)).toEqual(['BL40-JCI200', 'BL40-JCI201', 'BL40-PCI200', 'BL40-PCI201', 'BL40-PCI202'])
        const d = padraoDaEsquadria(item, null, filtrarPeloAcumulado(daLinha, [linha]).lidos, daLinha, undefined, '', [linha], { doItem: null, geral: '40' })
        expect(String(d.paraAutorizar?.tipologia ?? '')).not.toMatch(/^BL40-J/)
        expect(String('tipologia' in d.decisao ? d.decisao.tipologia : '')).not.toMatch(/^BL40-J/)
        // nem a pergunta entre janelas ("simples ou dupla?" de janela integrada): o que se decide é entre as portas
        expect('candidatas' in d.decisao ? d.decisao.candidatas : []).not.toContain('BL40-JCI200')
    })
})

/**
 * O ITEM 11 DO CASO ANDERSON (dono do produto, 18/12/2026): a porta de giro do hall, com o rodapé "ALUMÍNIO BRANCO LINHA 25" na ficha. A Linha 25 só tem
 * porta de giro com veneziana ou lambri; a de vidro está na Linha 30. A linha geral é preferência, e a pergunta diz entre quais.
 */
describe('18/12/2026: a linha geral é preferência, e a pergunta da etapa 1 diz as opções', () => {
    const c = (tipologia: string, descricao: string, caminho: string) => ({
        tipologia, descricao, tipo: 'Porta de giro', familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA', linha: null as string | null,
        larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: 2500 as number | null, caminho,
    })
    const giros = [
        c('L-25-PG102CTVZ', 'PORTA DE GIRO COM VENEZIANA - LINHA 25', 'LINHA 25 (BELÍSSIMA) › 58'),
        c('L-25-PG104CLB-036', 'PORTA DE GIRO COM LAMBRI LB-036 - LINHA 25', 'LINHA 25 (BELÍSSIMA) › 58'),
        c('L30-PG100ST', 'PORTA DE GIRO PARA VIDRO - L-30', 'LINHA 30 › 100'),
        c('L30-PG101CT', 'PORTA DE GIRO PARA VIDRO - L-30', 'LINHA 30 › 100'),
    ]
    const item = { ...itemVazio(11), largura_mm: 1000, altura_mm: 2300, quantidade: 1 }
    const decide = (textos: string[]) => padraoDaEsquadria(item, null, filtrarPeloAcumulado(giros, textos).lidos, giros, undefined, '', textos).decisao
    const LINHA = '11) 1 | 1000 x 2300 mm | Hall | nenhuma coluna | Cerejeira Real, + puxador 1000 mm | 6T | porta de giro'
    it('com o rodapé "Linha 25", a porta de giro de vidro sai da Linha 30, sem travessa (com travessa, só dita), nunca a lacuna', () => {
        // a 30 tem duas, iguais na descrição, que só a travessa separa: a padrão é sem travessa (dono do produto, 18/12/2026)
        expect(decide([LINHA, 'ALUMINIO BRANCO LINHA 25'])).toEqual({ tipologia: 'L30-PG100ST' })
        expect(decide([LINHA, 'ALUMINIO BRANCO LINHA 25', 'com travessa'])).toEqual({ tipologia: 'L30-PG101CT' })
    })
    it('a resposta "Giro" só resolve dentro da linha do item; solta, ela é linha geral e cai na nova tentativa', () => {
        const SEM = '11) 1 | 1000 x 2300 mm | Hall | nenhuma coluna | 6T'
        expect(decide([`${SEM} | Giro`, 'ALUMINIO BRANCO LINHA 25'])).toEqual({ tipologia: 'L30-PG100ST' })
        expect(decide([SEM, 'ALUMINIO BRANCO LINHA 25', 'Giro'])).toEqual({ motivo: 'SEM_CANDIDATA' })
    })
    it('a linha dita NA LINHA DO ITEM não se troca: ali, a lacuna continua', () => {
        const d = decide([`${LINHA} | Linha 25`])
        expect('motivo' in d && d.motivo).toBe('LACUNA')
    })
    it('"Item 11 é porta de giro" é do item, não é linha geral', () => {
        const d = decide(['11) 1 | 1000 x 2300 mm | Hall | nenhuma coluna | 6T', 'ALUMINIO BRANCO LINHA 25', 'Item 11 é porta de giro'])
        expect(JSON.stringify(d)).not.toMatch(/L-25-PG/)
    })
    it('as opções do item: o nome que se repete ganha a travessa (ST/CT) ou o código; mais de quatro ou uma só, nenhuma', () => {
        const d = { motivo: 'SEM_NATURAL' as const, atributos: [] as string[], candidatas: ['L30-PG100ST', 'L30-PG101CT'], descricoes: [] as string[] }
        // ST e CT: a palavra, nunca o código
        expect(opcoesDoItem(d, giros)).toEqual(['porta de giro para vidro - l-30 — LINHA 30 (sem travessa)', 'porta de giro para vidro - l-30 — LINHA 30 (com travessa)'])
        // o fim do código sem ST/CT: o código
        const outras = [c('PGX-A', 'PORTA X', 'LINHA 30 › 100'), c('PGX-B', 'PORTA X', 'LINHA 30 › 100')]
        expect(opcoesDoItem({ ...d, candidatas: ['PGX-A', 'PGX-B'] }, outras)).toEqual(['porta x — LINHA 30 (PGX-A)', 'porta x — LINHA 30 (PGX-B)'])
        expect(opcoesDoItem({ motivo: 'LACUNA', esquadria: 'x', extrasDitos: [], existentes: [] }, giros)).toEqual([])
        // mais de quatro: a pergunta aberta (a lista longa não é pergunta curta)
        const cinco = [...giros, c('L30-PG102RP', 'PORTA DE GIRO COM RIPADO', 'LINHA 30 › 100')]
        expect(opcoesDoItem({ motivo: 'SEM_NATURAL', atributos: [], candidatas: cinco.map((x) => x.tipologia), descricoes: [] }, cinco)).toEqual([])
        expect(opcoesDoItem({ motivo: 'SEM_NATURAL', atributos: [], candidatas: giros.map((x) => x.tipologia), descricoes: [] }, giros)).toHaveLength(4)
    })
    it('o mesmo código em dois motores (PI-MARCO-LIVRE na MJ e na NV, 22/12/2026): uma opção só, e então nenhuma — nunca "X ou X"', () => {
        const d = { motivo: 'SEM_NATURAL' as const, atributos: [] as string[], candidatas: ['PI-MARCO-LIVRE', 'PI-MARCO-LIVRE'], descricoes: [] as string[] }
        const dois = [c('PI-MARCO-LIVRE', 'MARCO LIVRE INSTALADO, COM KIT DE GUARNIÇÃO 2 LADOS', null as unknown as string), c('PI-MARCO-LIVRE', 'MARCO LIVRE INSTALADO, COM KIT DE GUARNIÇÃO 2 LADOS', null as unknown as string)]
        expect(opcoesDoItem(d, dois)).toEqual([])
    })
    // a Linha 42 também tem a giro de vidro: a ordem é pelo número, e a mais baixa acima da dita vence (dono do produto, 18/12/2026)
    const comA42 = [...giros, c('L42-PG201ST', 'PORTA DE GIRO PARA VIDRO SEM TRAVESSA - LINHA 42', 'LINHA 42 › 100'), c('L42-PG200CT', 'PORTA DE GIRO PARA VIDRO COM TRAVESSA - LINHA 42', 'LINHA 42 › 100')]
    const decide42 = (textos: string[]) => padraoDaEsquadria(item, null, filtrarPeloAcumulado(comA42, textos).lidos, comA42, undefined, '', textos).decisao
    const tipos = (d: ReturnType<typeof decide42>) => ('candidatas' in d ? [...d.candidatas].sort() : 'tipologia' in d ? [d.tipologia] : d)
    it('a Linha 25 não tem: vai para a próxima linha ACIMA que tem (a 30), nunca uma pergunta entre a 30 e a 42 (e lá, sem travessa)', () => {
        expect(tipos(decide42([LINHA, 'ALUMINIO BRANCO LINHA 25']))).toEqual(['L30-PG100ST'])
    })
    it('a próxima linha ACIMA da dita, mesmo quando abaixo dela também há o item', () => {
        const mesmas = [
            c('V25', 'PORTA DE GIRO PARA VIDRO - LINHA 25', 'LINHA 25 (BELÍSSIMA) › 58'),
            c('V30', 'PORTA DE GIRO PARA VIDRO - LINHA 30', 'LINHA 30 › 100'),
            c('V42', 'PORTA DE GIRO PARA VIDRO - LINHA 42', 'LINHA 42 › 100'),
            c('VZ30', 'PORTA DE GIRO COM VENEZIANA - LINHA 30', 'LINHA 30 › 100'),
        ]
        const d = (textos: string[]) => tipos(padraoDaEsquadria(item, null, filtrarPeloAcumulado(mesmas, textos).lidos, mesmas, undefined, '', textos).decisao)
        const VIDRO = '11) 1 | 1000 x 2300 mm | Hall | porta de giro para vidro'
        // a 25 não tem para vidro... aqui tem: com a 25 dita, fica nela; com a 30 dita, a 30
        expect(d([VIDRO, 'ALUMINIO BRANCO LINHA 25'])).toEqual(['V25'])
        expect(d([VIDRO, 'ALUMINIO BRANCO LINHA 30'])).toEqual(['V30'])
        // a 30 só tem a de veneziana: da 30 não se desce para a 25, sobe-se para a 42
        const semV30 = mesmas.filter((x) => x.tipologia !== 'V30')
        const d2 = (textos: string[]) => tipos(padraoDaEsquadria(item, null, filtrarPeloAcumulado(semV30, textos).lidos, semV30, undefined, '', textos).decisao)
        expect(d2([VIDRO, 'ALUMINIO BRANCO LINHA 30'])).toEqual(['V42'])
        // a 25 só tem a de veneziana, e a 30 e a 42 têm a de vidro: a mais baixa acima da dita, a 30
        const semV25 = [...mesmas.filter((x) => x.tipologia !== 'V25'), c('VZ25', 'PORTA DE GIRO COM VENEZIANA - LINHA 25', 'LINHA 25 (BELÍSSIMA) › 58')]
        expect(tipos(padraoDaEsquadria(item, null, filtrarPeloAcumulado(semV25, [VIDRO, 'ALUMINIO BRANCO LINHA 25']).lidos, semV25, undefined, '', [VIDRO, 'ALUMINIO BRANCO LINHA 25']).decisao)).toEqual(['V30'])
        // sem linha dita, as duas ficam (a pergunta, ou "a mais baixa"/"a mais alta")
        expect(d2([VIDRO])).toEqual(['V25', 'V42'])
    })
    it('"a linha mais alta" e "a mais baixa": a de maior e a de menor número entre as candidatas', () => {
        const SEM = '11) 1 | 1000 x 2300 mm | Hall | nenhuma coluna | 6T | porta de giro'
        const alta = tipos(decide42([SEM, 'a linha mais alta']))
        expect(Array.isArray(alta) && alta.length > 0 && alta.every((t) => t.startsWith('L42-'))).toBe(true)
        expect(tipos(decide42([SEM, 'é a mais baixa']))).toEqual(['L30-PG100ST'])
    })
    it('a travessa só separa duas, de descrição igual, ST e CT', () => {
        const st = c('X-ST', 'PORTA DE GIRO PARA VIDRO', 'LINHA 30 › 100')
        const ct = c('X-CT', 'porta de giro  para vidro', 'LINHA 30 › 100')
        expect(travessaDasCandidatas(['X-CT', 'X-ST'], [st, ct])).toEqual({ st: 'X-ST', ct: ['X-CT'] })
        // um código sem ST/CT entre elas: não é a travessa que decide
        expect(travessaDasCandidatas(['X-CT', 'X-ST', 'X-RP'], [st, ct, c('X-RP', 'PORTA DE GIRO PARA VIDRO', 'LINHA 30 › 100')])).toBeNull()
        // 21/12/2026: uma ST e duas CT, com a linha escrita de dois jeitos ("- L-30" e "- LINHA 30"): a ST decide
        const ct2 = c('Y-CT', 'PORTA DE GIRO PARA VIDRO - LINHA 30', 'LINHA 30 › 100')
        expect(travessaDasCandidatas(['X-ST', 'X-CT', 'Y-CT'], [{ ...st, descricao: 'PORTA DE GIRO PARA VIDRO - L-30' }, { ...ct, descricao: 'PORTA DE GIRO PARA VIDRO - L-30' }, ct2])).toEqual({ st: 'X-ST', ct: ['X-CT', 'Y-CT'] })
        // duas ST: não decide
        expect(travessaDasCandidatas(['X-ST', 'Z-ST', 'X-CT'], [st, { ...st, tipologia: 'Z-ST' }, ct])).toBeNull()
        // descrições diferentes: a pergunta continua
        expect(travessaDasCandidatas(['X-CT', 'X-ST'], [st, { ...ct, descricao: 'PORTA DE GIRO COM LAMBRI' }])).toBeNull()
        // sem ST/CT no fim do código
        expect(travessaDasCandidatas(['X-A', 'X-B'], [{ ...st, tipologia: 'X-A' }, { ...ct, tipologia: 'X-B' }])).toBeNull()
    })
    it('a porta de giro sem o material dito: lambri, a partir da Linha 30; o dito prevalece', () => {
        const todas = [
            ...comA42,
            c('L30-PG102CL', 'PORTA DE GIRO COM LAMBRI LB-010 - L-30', 'LINHA 30 › 100'),
            c('L30-PG103CL', 'PORTA DE GIRO COM LAMBRI LB-020 - L-30', 'LINHA 30 › 100'),
            c('L42-PG104CL', 'PORTA DE GIRO COM LAMBRI LB-030- LINHA 42', 'LINHA 42 › 100'),
        ]
        const d = (textos: string[]) => tipos(padraoDaEsquadria(item, null, filtrarPeloAcumulado(todas, textos).lidos, todas, undefined, '', textos).decisao)
        const SO_GIRO = '11) 1 | 1000 x 2300 mm | Hall | porta de giro'
        // nada dito: o lambri da 30 (nunca o liso da 25, nunca a 42)
        expect(d([SO_GIRO])).toEqual(['L30-PG102CL', 'L30-PG103CL'])
        expect(d([SO_GIRO, 'ALUMINIO BRANCO LINHA 25'])).toEqual(['L30-PG102CL', 'L30-PG103CL'])
        // o vidro dito (pela espessura, "6T"): a de vidro, sem travessa
        expect(d([`${SO_GIRO} | 6T`, 'ALUMINIO BRANCO LINHA 25'])).toEqual(['L30-PG100ST'])
        // a veneziana dita: a da 25
        expect(d([`${SO_GIRO} com veneziana`, 'ALUMINIO BRANCO LINHA 25'])).toEqual(['L-25-PG102CTVZ'])
        // sem "giro" na linha do item, a regra não entra
        expect(d(['11) 1 | 1000 x 2300 mm | Hall | porta', 'ALUMINIO BRANCO LINHA 25'])).not.toEqual(['L30-PG102CL', 'L30-PG103CL'])
    })
    it('a porta PIVOTANTE sem o material dito também é lambri, da Linha 30 (dono do produto, 22/12/2026: "Sim, lambri"); "sem vidro" não é vidro dito', () => {
        const piv = (t: string, d: string, cam: string) => ({ ...c(t, d, cam), tipo: 'Porta pivotante' })
        const todas = [
            piv('L30-PPIVVID', 'PORTA PIVOTANTE PARA VIDRO - LINHA 30', 'LINHA 30 › 100'),
            piv('L30-PPILB-020', 'PORTA PIVOTANTE COM LAMBRI LB-020 - LINHA 30', 'LINHA 30 › 100'),
            piv('L30-PPILB-075', 'PORTA PIVOTANTE COM LAMBRI RIPADO - LINHA 30', 'LINHA 30 › 100'),
            piv('L42-PPVLB-020', 'PORTA PIVOTANTE COM LB-020 - LINHA 42', 'LINHA 42 › 100'),
        ]
        const d = (textos: string[]) => tipos(padraoDaEsquadria(item, null, filtrarPeloAcumulado(todas, textos).lidos, todas, undefined, '', textos).decisao)
        const PIV = '11) 1 | 1000 x 2300 mm | Hall | Porta externa | CEREJEIRA REAL | + puxador 1000 mm'
        expect(d([`${PIV} | Item 11 é pivotante com puxador de 1000 mm`])).toEqual(['L30-PPILB-020'])
        expect(d([`${PIV} | sem vidro dito | Item 11 é pivotante`])).toEqual(['L30-PPILB-020'])
        // o vidro dito continua valendo
        expect(d([`${PIV} | 6T | Item 11 é pivotante`])).toEqual(['L30-PPIVVID'])
    })
    it('o fechamento dito: o material, a espessura; a medida não conta', () => {
        for (const t of ['vidro', 'veneziana', 'lambri', 'ripado', 'temperado', 'laminado', 'incolor', 'fume', 'miv', '6t', '6 t', '8 mm']) expect(FECHAMENTO_DITO.test(t)).toBe(true)
        expect(FECHAMENTO_DITO.test('porta de giro hall')).toBe(false)
    })
    it('o tamanho do lambri: a pergunta pelos tamanhos, informal; a resposta "155" ou "210 mm" escolhe; o vidro dito pela espessura tira o ripado', () => {
        const comPerfil = (t: string, d: string, p: string) => ({ ...c(t, d, 'LINHA 30 › 100'), perfilCitado: p })
        const lambris = [
            c('L-25-PG104CLB-036', 'PORTA DE GIRO COM LAMBRI LB-036 - LINHA 25', 'LINHA 25 (BELÍSSIMA) › 58'),
            comPerfil('L30-PG102CL', 'PORTA DE GIRO COM LAMBRI LB-010 - L-30', 'LAMBRI DUPLO 100 MM'),
            comPerfil('L30-PG103CL', 'PORTA DE GIRO COM LAMBRI LB-020 - L-30', 'LAMBRI DUPLO 155 MM'),
            comPerfil('L30-PG104CL', 'PORTA DE GIRO COM LAMBRI LB-030 - LINHA 30', 'LAMBRI DUPLO 210 MM'),
            comPerfil('L30-PGVLB-10', 'PORTA DE GIRO PARA VIDRO E LAMBRI LB-010 - L-30', 'LAMBRI DUPLO 100 MM'),
            c('L30-PG100ST', 'PORTA DE GIRO PARA VIDRO - L-30', 'LINHA 30 › 100'), c('L30-PG101CT', 'PORTA DE GIRO PARA VIDRO - L-30', 'LINHA 30 › 100'),
            c('L30-PG102RP', 'PORTA DE GIRO COM RIPADO', 'LINHA 30 › 100'),
        ]
        const dec = (textos: string[]) => padraoDaEsquadria(item, null, filtrarPeloAcumulado(lambris, textos).lidos, lambris, undefined, '', textos).decisao
        const SO_GIRO = '11) 1 | 1000 x 2300 mm | Hall | porta de giro'
        const d = dec([SO_GIRO])
        // a de "vidro e lambri" sai (vidro não foi dito); as três réguas ficam
        expect(tipos(d)).toEqual(['L30-PG102CL', 'L30-PG103CL', 'L30-PG104CL'])
        expect(opcoesDoItem(d, lambris)).toEqual(['lambri duplo 100 mm', 'lambri duplo 155 mm', 'lambri duplo 210 mm'])
        expect(fraseDaEtapaUm([], [{ ordem: 11, largura_mm: 1000, altura_mm: 2300, opcoes: opcoesDoItem(d, lambris) }])).toBe('Item 11 (1.000 x 2.300): é lambri duplo 100, 155 ou 210 mm?')
        expect(dec([`${SO_GIRO} | 155`])).toEqual({ tipologia: 'L30-PG103CL' })
        expect(dec([`${SO_GIRO} | 210 mm`])).toEqual({ tipologia: 'L30-PG104CL' })
        // "porta de abrir" é a de giro (20/12/2026): sem material, o mesmo padrão do lambri
        expect(tipos(dec(['11) 1 | 1000 x 2300 mm | Hall | porta de abrir']))).toEqual(['L30-PG102CL', 'L30-PG103CL', 'L30-PG104CL'])
        // "6T": o vidro, sem travessa — nem o ripado, nem a de travessa
        expect(dec([`${SO_GIRO} | 6T`])).toEqual({ tipologia: 'L30-PG100ST' })
        // O ITEM 11 DO LEVANTAMENTO 43 (21/12/2026): a ficha diz "6T" para a ficha toda, a IA pergunta o tamanho do lambri, e o vendedor responde
        // "155" — o tamanho do lambri é lambri dito, e o "6T" geral não traz de volta a porta de vidro (o item vale mais que a ficha)
        const decR = (textos: string[], resposta: string) => padraoDaEsquadria(item, null, filtrarPeloAcumulado(lambris, textos).lidos, lambris, undefined, resposta, textos).decisao
        expect(decR([`${SO_GIRO} | 6T | 155`], '155')).toEqual({ tipologia: 'L30-PG103CL' })
        expect(decR([`${SO_GIRO} | 6T | 210 mm`], '210 mm')).toEqual({ tipologia: 'L30-PG104CL' })
        // o número que não é tamanho de lambri nenhum não é lambri dito: o "6T" segue valendo
        expect(decR([`${SO_GIRO} | 6T | 2`], '2')).toEqual({ tipologia: 'L30-PG100ST' })
        // o tamanho com o vidro dito na resposta não é lambri dito; e o número só vale quando é o tamanho de um perfil de LAMBRI
        expect(decR([`${SO_GIRO} | 6T | 155 com vidro`], '155 com vidro')).toEqual({ tipologia: 'L30-PG100ST' })
        const semLambri = lambris.map((x) => (x.tipologia === 'L30-PG100ST' ? { ...x, perfilCitado: 'MONTANTE 120 MM' } : x))
        expect(padraoDaEsquadria(item, null, filtrarPeloAcumulado(semLambri, [`${SO_GIRO} | 6T | 120`]).lidos, semLambri, undefined, '120', [`${SO_GIRO} | 6T | 120`]).decisao)
            .toEqual({ tipologia: 'L30-PG100ST' })
        // só o lambri dito: a giro só com lambri (dono do produto, 21/12/2026: "Porta de giro não possui vidro, somente lambri") — a de vidro e lambri e a
        // de lambri e ripado só ficam quando ditas. Até 21/12 a de vidro ficava entre as candidatas, e o "155" escolhia a de vidro e lambri
        const portas = [c('PV', 'PORTA DE GIRO PARA VIDRO E LAMBRI', 'LINHA 30 › 100'), c('PL', 'PORTA DE GIRO COM LAMBRI', 'LINHA 30 › 100'), c('PR', 'PORTA DE GIRO COM LAMBRI E RIPADO', 'LINHA 30 › 100')]
        const P = ['11) 1 | 1000 x 2300 mm | Hall | porta de giro | lambri']
        expect(padraoDaEsquadria(item, null, filtrarPeloAcumulado(portas, P).lidos, portas, undefined, '', P).decisao).toEqual({ tipologia: 'PL' })
        const PV = ['11) 1 | 1000 x 2300 mm | Hall | porta de giro | vidro e lambri']
        expect(padraoDaEsquadria(item, null, filtrarPeloAcumulado(portas, PV).lidos, portas, undefined, '', PV).decisao).toEqual({ tipologia: 'PV' })
    })
    it('a folha: não dita, uma; "2 folhas" dita, a de duas (dono do produto, 18/12/2026)', () => {
        const comPerfil = (t: string, d: string, p: string) => ({ ...c(t, d, 'LINHA 30 › 100'), perfilCitado: p })
        // as descrições como ficam com a migração 20261218000200 (a PG203CL passa a dizer "02 FOLHAS")
        const xs = [
            comPerfil('L30-PG102CL', 'PORTA DE GIRO COM LAMBRI LB-010 - L-30', 'LAMBRI DUPLO 100 MM'),
            comPerfil('L30-PG103CL', 'PORTA DE GIRO COM LAMBRI LB-020 - L-30', 'LAMBRI DUPLO 155 MM'),
            comPerfil('L30-PG203CL', 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30', 'LAMBRI DUPLO 155 MM'),
        ]
        const dec = (textos: string[]) => padraoDaEsquadria(item, null, filtrarPeloAcumulado(xs, textos).lidos, xs, undefined, '', textos).decisao
        const SO_GIRO = '11) 1 | 1000 x 2300 mm | Hall | porta de giro'
        expect(dec([`${SO_GIRO} | 155`])).toEqual({ tipologia: 'L30-PG103CL' })
        expect(tipos(dec([SO_GIRO]))).toEqual(['L30-PG102CL', 'L30-PG103CL'])
        expect(dec([`${SO_GIRO} 2 folhas | 155`])).toEqual({ tipologia: 'L30-PG203CL' })
    })
    it('as opções numa frase: o comum uma vez; sem comum, a lista', () => {
        expect(opcoesEmUmaFrase(['lambri duplo 100 mm', 'lambri duplo 155 mm'])).toBe('lambri duplo 100 ou 155 mm')
        expect(opcoesEmUmaFrase(['janela', 'porta'])).toBe('janela ou porta')
        expect(opcoesEmUmaFrase(['porta (sem travessa)', 'porta (com travessa)'])).toBe('porta sem ou com travessa')
        // a escolha PRIMEIRO, e o que as opções têm em comum entre parênteses (22/12/2026, o item 3 do Felipe: "é porta integrada simples ou dupla 02
        // folhas…?" foi lido como "é porta integrada?", e o vendedor respondeu "Sim" e depois "integrada")
        expect(opcoesEmUmaFrase(['porta integrada simples 02 folhas de correr - belíssima 40', 'porta integrada dupla 02 folhas de correr - belíssima 40']))
            .toBe('simples ou dupla (porta integrada 02 folhas de correr - belíssima 40)')
    })
    it('a pergunta informal é da etapa 1, e diz o item', () => {
        expect(ehPerguntaDaEtapaUm('Item 11 (1.000 x 2.300): é lambri duplo 100, 155 ou 210 mm?')).toBe(true)
        expect(itensDaPergunta('Item 11 (1.000 x 2.300): é lambri duplo 100, 155 ou 210 mm?')).toEqual([11])
        expect(ehPerguntaDaEtapaUm('Item 11: é isso mesmo.')).toBe(false)
    })
    it('a dúvida de linha que é só de série (20/12/2026): a mesma linha do organograma, duas séries; senão nada', () => {
        const cs = [c('A40', 'X', 'LINHA 25 (BELÍSSIMA) › 40'), c('A65', 'X', 'LINHA 25 (BELÍSSIMA) › 65'), c('B30', 'X', 'LINHA 30 › 100'), { ...c('SEM', 'X', ''), caminho: null }]
        expect(seriesDasCandidatas(['A65', 'A40'], cs)).toEqual({ linha: 'LINHA 25 (BELÍSSIMA)', series: ['40', '65'] })
        expect(seriesDasCandidatas(['A40', 'B30'], cs)).toBeNull()
        expect(seriesDasCandidatas(['A40', 'SEM'], cs)).toBeNull()
        expect(seriesDasCandidatas(['A40'], cs)).toBeNull()
    })
    it('O ITEM 11 DO LEVANTAMENTO 43 (20/12/2026): a "Linha 25" dos OUTROS itens é preferência — a porta de giro de vidro, que a 25 não tem, sai da 30', () => {
        const j = (t: string, se: string) => ({ ...c(t, `JANELA DE CORRER 02 FOLHAS - BELÍSSIMA ${se}`, `LINHA 25 (BELÍSSIMA) › ${se}`), tipo: 'Janela de correr', alt_max_mm: null as number | null })
        const xs = [
            ...giros, c('L30-PG102RP', 'PORTA DE GIRO COM RIPADO', 'LINHA 30 › 100'),
            c('L42-PG101ST', 'PORTA DE GIRO SEM TRAVESSA - LINHA 42', 'LINHA 42 › 100'), j('BL40-JC200', '40'), j('BL65-JC200', '65'),
        ]
        // as linhas dos pedidos gravados, como o turno da resposta as tem (o rodapé não está mais)
        const PEDIDOS = [
            '1) 2 | 1500 x 1350 mm | Quarto | Vidros correr (Alumínio) | Linha 25 | 6T',
            '2) 1 | 1500 x 1550 mm | Suíte | Vidros correr | Linha 25 | 6T',
            '6) 1 | 1500 x 1450 mm | Jantar | Vidros correr | 6T',
            '11) 1 | 1000 x 2300 mm | Hall | Porta externa giro | Cerejeira Real, + puxador 1000 mm | 6T',
        ].join('\n')
        const dec = (it_: typeof item, textos: string[]) => padraoDaEsquadria(it_, null, filtrarPeloAcumulado(xs, textos).lidos, xs, undefined, '', textos).decisao
        expect(dec(item, [PEDIDOS])).toEqual({ tipologia: 'L30-PG100ST' })
        expect(dec(item, [PEDIDOS, 'Giro'])).toEqual({ tipologia: 'L30-PG100ST' })
        // com o rodapé da ficha (a linha GERAL "Alumínio preto Linha 25") também: ele não prende o item de novo
        expect(dec(item, [`${PEDIDOS}\nALUMÍNIO PRETO LINHA 25`])).toEqual({ tipologia: 'L30-PG100ST' })
        // o item 6 continua herdando a Belíssima dos outros: a dúvida é a série
        const jantar = { ...itemVazio(6), largura_mm: 1500, altura_mm: 1450, quantidade: 1 }
        expect(dec(jantar, [PEDIDOS])).toMatchObject({ motivo: 'SERIE', linha: 'LINHA 25 (BELÍSSIMA)' })
    })
    it('os números: da linha no caminho e da linha dita', () => {
        expect(numeroDaLinhaDoCaminho('LINHA 25 (BELÍSSIMA) › 58')).toBe(25)
        expect(numeroDaLinhaDoCaminho('INDEPENDENTES › A DEFINIR')).toBeNull()
        expect(numeroDaLinhaDita('ALUMÍNIO BRANCO LINHA 25')).toBe(25)
        expect(numeroDaLinhaDita('alumínio branco')).toBeNull()
    })
    it('a pergunta com as opções continua sendo da etapa 1, e diz o item', () => {
        const f = fraseDaEtapaUm([], [{ ordem: 11, largura_mm: 1000, altura_mm: 2300, opcoes: ['porta de giro para vidro (L30-PG100ST)', 'porta de giro para vidro (L30-PG101CT)'] }])
        expect(f).toBe('Item 11 (1.000 x 2.300): é porta de giro para vidro L30-PG100ST ou L30-PG101CT?')
        expect(ehPerguntaDaEtapaUm(f)).toBe(true)
        expect(itensDaPergunta(f)).toEqual([11])
        expect(itensDaPergunta('Os itens 3 (1.500 x 2.350) e 11 (1.000 x 2.300): como eles são na obra?')).toEqual([3, 11])
    })
})

/**
 * O ITEM 11 DO LEVANTAMENTO 43 (dono do produto, 21/12/2026): "Sem travessa com lambri", "lambri sem travessa" — a porta de giro com lambri, na Linha 30.
 * O lambri não é o tipo "Revestimento lambri"; o "6T" da ficha não traz a de vidro de volta; e a giro com lambri da Linha 25 (até 800 x 2.100), que
 * a Belíssima das outras linhas prefere, não cabe na porta de 1.000 x 2.300 — a linha sobe, nunca a autorização para ela.
 */
describe('a porta de giro com lambri do item 11 (21/12/2026)', () => {
    // a descrição da L30-PG203CL como está em produção desde a 20261218000200 (o "02 FOLHAS" que o payload v2 não tem)
    const naLinha = candidatos.map((c) => ({
        ...c,
        descricao: c.tipologia === 'L30-PG203CL' ? 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30' : c.descricao,
        caminho: /^L30-/.test(c.tipologia) ? 'LINHA 30 › 100' : /^L42-/.test(c.tipologia) ? 'LINHA 42 › 100' : /^L-25-/.test(c.tipologia) ? 'LINHA 25 (BELÍSSIMA) › 58' : c.caminho,
    }))
    const tiposDaLinha = [...new Set(naLinha.map((c) => c.tipo).filter((t): t is string => typeof t === 'string'))]
    const daPorta = (resposta: string) => {
        const ficha = `${FICHA}\n11) 1 | 1000 x 2300 mm | Hall | Porta externa giro | Cerejeira Real, + puxador 1000 mm | 6T | ${resposta}`
        return padraoDaEsquadria({ ...itemVazio(11), largura_mm: 1000, altura_mm: 2300 }, null, trechosDoAcumulado([ficha], tiposDaLinha), naLinha, undefined, resposta, [ficha])
    }
    it('o motor tem o que o caso precisa (a de lambri da 25, as da 30 e o revestimento)', () => {
        expect(naLinha.map((c) => c.tipologia)).toEqual(expect.arrayContaining(['L-25-PG104CLB-036', 'L30-PG102CL', 'L30-PG103CL', 'L30-PG104CL']))
        expect(tiposDaLinha).toContain('Revestimento lambri')
    })
    it.each(['lambri sem travessa', 'Sem travessa com lambri', 'Porta de abrir, com labri sem travessa'])('"%s": as de lambri da Linha 30, nenhuma de vidro, nenhuma da 25', (resposta) => {
        const r = daPorta(resposta)
        expect(r.paraAutorizar).toBeNull()
        expect('candidatas' in r.decisao ? [...r.decisao.candidatas].sort() : r.decisao).toEqual(['L30-PG102CL', 'L30-PG103CL', 'L30-PG104CL'])
    })
    it('"155" à pergunta do tamanho, com o lambri dito antes: a giro COM lambri LB-020, nunca a "para vidro e lambri" (o "6T" da ficha não a traz)', () => {
        const comPerfil = naLinha.map((c) => {
            const lb = /LB-0(1|2|3)0/.exec(c.descricao ?? '')
            return lb ? { ...c, perfilCitado: `LAMBRI DUPLO ${({ 1: 100, 2: 155, 3: 210 } as Record<string, number>)[lb[1]]} MM` } : c
        })
        const ficha = `${FICHA}\n11) 1 | 1000 x 2300 mm | Hall | Porta externa giro | Cerejeira Real, + puxador 1000 mm | 6T | 155`
        const r = padraoDaEsquadria({ ...itemVazio(11), largura_mm: 1000, altura_mm: 2300 }, null, trechosDoAcumulado(['item 11 é porta de giro com lambri sem travessa', ficha], tiposDaLinha), comPerfil,
            undefined, '155', ['item 11 é porta de giro com lambri sem travessa', ficha])
        expect(tipologiaDe(r.decisao)).toBe('L30-PG103CL')
    })
    it('"vidro e lambri" dito: a para vidro e lambri fica', () => {
        const r = daPorta('vidro e lambri sem travessa')
        expect('candidatas' in r.decisao ? r.decisao.candidatas : [tipologiaDe(r.decisao)]).toEqual(expect.arrayContaining([expect.stringMatching(/^L30-PGVLB/)]))
    })
    it('sem o lambri dito, a de vidro sem travessa (o "6T" da ficha)', () => {
        expect(tipologiaDe(daPorta('Porta de giro').decisao)).toBe('L30-PG100ST')
    })
})

/**
 * A RESPOSTA ESCOLHE ENTRE AS QUE SÓ A DESCRIÇÃO SEPARA (22/12/2026, o item 3 do Felipe): a pergunta foi "é simples ou dupla (porta integrada 02 folhas…)?",
 * o vendedor respondeu "simples" duas vezes, e o decisor devolvia SEM_NATURAL — a resposta só era lida quando a diferença era a linha.
 */
describe('22/12/2026: a resposta do vendedor escolhe a candidata pela palavra que só ela tem', () => {
    const c = (tipologia: string, descricao: string) => ({
        tipologia, descricao, tipo: 'Porta de correr', familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA', linha: null as string | null,
        larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: null as number | null, caminho: 'LINHA 25 (BELÍSSIMA) › 40',
    })
    const integradas = [c('BL40-PCI200', 'PORTA INTEGRADA SIMPLES 02 FOLHAS DE CORRER - BELÍSSIMA 40'), c('BL40-PCI201', 'PORTA INTEGRADA DUPLA 02 FOLHAS DE CORRER - BELÍSSIMA 40')]
    const item = { ...itemVazio(3), largura_mm: 1500, altura_mm: 2350, quantidade: 1 }
    const LINHA = '3) 1 | 1500 x 2350 mm | Suíte | Persiana + vidros de correr | LINHA 25 | 6T'
    const decide = (resposta: string) => padraoDaEsquadria(item, null, filtrarPeloAcumulado(integradas, [LINHA]).lidos, integradas, undefined, resposta, [LINHA]).decisao
    it('sem resposta, as duas ficam em aberto (SEM_NATURAL)', () => {
        expect('motivo' in decide('') && decide('').motivo).toBe('SEM_NATURAL')
    })
    it('"simples" escolhe a simples, "dupla" a dupla', () => {
        expect('tipologia' in decide('simples') && decide('simples')).toMatchObject({ tipologia: 'BL40-PCI200' })
        expect('tipologia' in decide('Dupla') && decide('Dupla')).toMatchObject({ tipologia: 'BL40-PCI201' })
        // a palavra que nenhuma descrição tem ("sim", "é") não atrapalha
        expect('tipologia' in decide('sim, é simples') && decide('sim, é simples')).toMatchObject({ tipologia: 'BL40-PCI200' })
    })
    it('a palavra que as duas têm ("integrada", "sim") não escolhe', () => {
        expect('motivo' in decide('integrada') && decide('integrada').motivo).toBe('SEM_NATURAL')
        expect('motivo' in decide('Sim') && decide('Sim').motivo).toBe('SEM_NATURAL')
        // a palavra que NENHUMA descrição tem ("mesmo") não atrapalha
        expect('tipologia' in decide('simples mesmo') && decide('simples mesmo')).toMatchObject({ tipologia: 'BL40-PCI200' })
        // a palavra negada não escolhe: "não é dupla" não escolhe a dupla
        expect('motivo' in decide('não é dupla') && decide('não é dupla').motivo).toBe('SEM_NATURAL')
    })
})

describe('22/12/2026: com três candidatas, a resposta escolhe a que tem TODAS as palavras que separam', () => {
    const c = (tipologia: string, descricao: string) => ({
        tipologia, descricao, tipo: 'Porta de correr', familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA', linha: null as string | null,
        larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: null as number | null, caminho: 'LINHA 25 (BELÍSSIMA) › 40',
    })
    const tres = [c('PX-200', 'PORTA INTEGRADA SIMPLES 02 FOLHAS DE CORRER - BELÍSSIMA 40'), c('PX-201', 'PORTA INTEGRADA DUPLA 02 FOLHAS DE CORRER - BELÍSSIMA 40'),
        c('PX-202', 'PORTA INTEGRADA SIMPLES REFORÇADA PARA VENTO 02 FOLHAS DE CORRER - BELÍSSIMA 40')]
    const item = { ...itemVazio(3), largura_mm: 1500, altura_mm: 2350, quantidade: 1 }
    const LINHA = '3) 1 | 1500 x 2350 mm | Suíte | Persiana + vidros de correr | LINHA 25 | 6T'
    const decide = (resposta: string) => padraoDaEsquadria(item, null, filtrarPeloAcumulado(tres, [LINHA]).lidos, tres, undefined, resposta, [LINHA]).decisao
    it('"simples reforçada": a única com as duas', () => {
        expect('tipologia' in decide('simples reforçada') && decide('simples reforçada')).toMatchObject({ tipologia: 'PX-202' })
    })
    it('"simples" sozinha fica entre duas; "para" não é palavra que separa', () => {
        expect('motivo' in decide('simples') && decide('simples').motivo).toBe('SEM_NATURAL')
        expect('motivo' in decide('para simples') && decide('para simples').motivo).toBe('SEM_NATURAL')
    })
})
