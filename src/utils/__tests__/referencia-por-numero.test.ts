import { fraseDoNumeroInexistente, fraseDoResumoCalculado, fraseDoResumoDoLevantamento, nomeDoOrcamento, referenciaPorNumero, numeroCitado, pedidoSemNumero } from '@/lib/atendimentos-ia/referencia-por-numero'

describe('0050 — reconhecer a referência por número', () => {
    it.each([
        ['levantamento 13', { tipo: 'levantamento', numero: 13 }],
        ['atualizar levantamento 13', { tipo: 'levantamento', numero: 13 }],
        ['Finalizar o levantamento nº 13 por favor', { tipo: 'levantamento', numero: 13 }],
        ['fechar levantamento 31', { tipo: 'levantamento', numero: 31 }],
        ['gerar orçamento do levantamento 31', { tipo: 'levantamento', numero: 31, calcular: true }],
        ['recalcular orçamento 14', { tipo: 'levantamento', numero: 14, calcular: true }],
        ['Orçamento 14', { tipo: 'levantamento', numero: 14, calcular: true }],
        ['abrir orçamento número 14', { tipo: 'levantamento', numero: 14, calcular: true }],
    ])('%s → referência', (texto, esperado) => {
        expect(referenciaPorNumero(texto)).toEqual(esperado)
    })

    it.each([
        ['levantamento 13: janela de correr 1200 x 1000'],
        ['levantamento 13 item 2 cor preto'],
        ['no levantamento 13 troca o vidro para 8 mm'],
        ['janela de correr 1500 x 1200'],
        ['quero um levantamento novo'],
        ['sim'],
        ['levantamento 13 e 14'],
        ['levantamento 13 troca a cor para preto'],
    ])('%s → não é referência pura', (texto) => {
        expect(referenciaPorNumero(texto)).toBeNull()
    })
})

describe('0050 — as frases', () => {
    it('inexistente: diz que não existe e lista os cinco últimos, com número e nome', () => {
        const ultimos = [31, 30, 29, 28, 27, 26].map((n) => ({ tipo: 'levantamento' as const, numero: n, nome: `Cliente ${n}` }))
        const f = fraseDoNumeroInexistente({ tipo: 'levantamento', numero: 99 }, ultimos)
        expect(f).toContain('Não existe o levantamento 99')
        expect(f.split('\n').filter((l) => l.startsWith('levantamento '))).toHaveLength(5)
        expect(f).toContain('levantamento 31 (Cliente 31)')
        expect(f).not.toContain('levantamento 26')
        expect(fraseDoNumeroInexistente({ tipo: 'orcamento', numero: 99 }, [])).toContain('ainda não tem orçamentos')
    })
    it('o resumo (0061): só o cabeçalho e o orçamento pelo NOME — sem quantidade de itens nem cor; completo ou PARCIAL com o que falta', () => {
        expect(fraseDoResumoDoLevantamento({ numero: 13, nome: 'Marinez Flores' })).toBe('Levantamento 13 (Marinez Flores):')
        expect(fraseDoResumoCalculado({ numero: 13, nome: 'Marinez Flores' }, 'orçamento 13-PVC', true, null)).toBe('Orçamento 13-PVC (Marinez Flores) — completo.')
        // o que falta não vai à conversa (dono do produto, 22/12/2026): fica em Conectividade › Atualizações
        expect(fraseDoResumoCalculado({ numero: 31, nome: 'Marcelo' }, 'orçamento 31-PVC', true, { total: 2, codigos: ['1023', '8432'] })).toBe('Orçamento 31-PVC (Marcelo) — PARCIAL: as pendências estão em Conectividade › Atualizações.')
        expect(fraseDoResumoCalculado({ numero: 31, nome: 'Marcelo' }, 'orçamento 31-PVC', false, null)).toBe('Orçamento 31-PVC (Marcelo) não saiu.')
        expect(fraseDoResumoCalculado({ numero: 13, nome: 'M' }, 'orçamento 13-PVC', true, null)).not.toMatch(/itens?|cor/i)
    })
    it('o orçamento, com o número exibido quando difere', () => {
        // 0058 (28/11/2026): o vendedor lê o NOME (31-PVC); o número interno (14) não aparece quando há o exibido
        expect(nomeDoOrcamento({ numero: 14, numeroExibido: '31-PVC' })).toBe('orçamento 31-PVC')
        expect(nomeDoOrcamento({ numero: 14, numeroExibido: '31-PVC' })).not.toContain('14')
        expect(nomeDoOrcamento({ numero: 14, numeroExibido: '14' })).toBe('orçamento 14')
        // 0061: sem a sigla o exibido é o número interno — com o levantamento conhecido, o vendedor lê o levantamento, nunca o interno
        expect(nomeDoOrcamento({ numero: 2, numeroExibido: '2', levantamentoNumero: 13 })).toBe('orçamento do levantamento 13')
        expect(nomeDoOrcamento({ numero: 2, levantamentoNumero: 13 })).toBe('orçamento do levantamento 13')
        expect(nomeDoOrcamento({ numero: 2, numeroExibido: '13-PVC', levantamentoNumero: 13 })).toBe('orçamento 13-PVC')
    })
})

describe('a identificação determinística por número (0062): qualquer posição, o eco do agente, a sigla, "lev"', () => {
    const ECO = 'Levantamento 13 (Marinez Flores): orçamento 13-PVC calculado com as regras e os preços de hoje — completo.'
    it.each([
        // as mensagens reais dos pedidos 0050, 0061 e 0062: "levantamento N" é o LEVANTAMENTO (0063: não calcula o orçamento)
        ['levantamento 13', 13], ['atualizar levantamento 13', 13], ['Atualizar levantamento 31', 31], ['quero atualizar levantamento 13', 13],
        [ECO, 13], // o eco do próprio agente, colado (0062): antes o agente perguntava "Qual o nome do cliente?"
        [`${ECO}\n\nquero atualizar`, 13], [`atualiza esse: ${ECO}`, 13],
        ['lev 13', 13], ['Lev. 13', 13],
    ])('“%s” é o levantamento %i, sem o modelo — e NÃO pede o orçamento', (texto, n) => {
        expect(referenciaPorNumero(texto)).toEqual({ tipo: 'levantamento', numero: n })
    })
    it.each([
        // o pedido EXPLÍCITO do orçamento calcula direto (0063, regra 3)
        ['orçamento 13-PVC', 13], ['recalcular orçamento 31-PVC', 31], ['13-PVC', 13], ['me manda o 31-PVC por favor', 31],
        ['gerar orçamento do levantamento 13', 13], ['calcular orçamento do levantamento 31', 31], ['quero o orçamento do levantamento 13', 13],
    ])('“%s” é o orçamento do levantamento %i: calcula direto', (texto, n) => {
        expect(referenciaPorNumero(texto)).toEqual({ tipo: 'levantamento', numero: n, calcular: true })
    })
    it('o número em qualquer posição, com conteúdo em volta, é CITADO (o levantamento é dele) mas não é referência pura', () => {
        const t = 'no levantamento 13 troca a janela do item 2 para 1500 x 1200'
        expect(numeroCitado(t)).toEqual({ tipo: 'levantamento', numero: 13 })
        expect(referenciaPorNumero(t)).toBeNull()
        expect(numeroCitado(`${ECO} e acrescenta uma porta 2500 x 2200`)).toEqual({ tipo: 'levantamento', numero: 13 })
        expect(referenciaPorNumero(`${ECO} e acrescenta uma porta 2500 x 2200`)).toEqual({ tipo: 'levantamento', numero: 13 })
    })
    it('o que NÃO é referência: data, medida, sigla em minúscula sem "orçamento", e o orçamento pelo número interno continua sendo orçamento', () => {
        expect(numeroCitado('entrega 28-nov, janela 1200 x 1000')).toBeNull()
        expect(numeroCitado('mini boreal 4 mm')).toBeNull()
        expect(numeroCitado('vidro 8mm')).toBeNull()
        expect(numeroCitado('orçamento 14')).toEqual({ tipo: 'levantamento', numero: 14, calcular: true })
        expect(referenciaPorNumero('orçamento 14')).toEqual({ tipo: 'levantamento', numero: 14, calcular: true })
    })
})

describe('0065: cabeçalho pelo assunto', () => {
    it('o orçamento: "Orçamento 31-PVC (Marcelo e Rita Preto Liso) — completo.", com as iniciais maiúsculas (menos e, de, da, do, dos, das)', () => {
        expect(fraseDoResumoCalculado({ numero: 31, nome: 'marcelo e rita preto liso' }, 'orçamento 31-PVC', true, null)).toBe('Orçamento 31-PVC (Marcelo e Rita Preto Liso) — completo.')
        expect(fraseDoResumoCalculado({ numero: 31, nome: 'casa DA maria' }, 'orçamento 31-PVC', true, { total: 1, codigos: ['1023'] })).toBe('Orçamento 31-PVC (Casa da Maria) — PARCIAL: as pendências estão em Conectividade › Atualizações.')
    })
    it('o levantamento: "Levantamento 31 (Marcelo e Rita Preto Liso):"', () => {
        expect(fraseDoResumoDoLevantamento({ numero: 31, nome: 'marcelo e rita preto liso' })).toBe('Levantamento 31 (Marcelo e Rita Preto Liso):')
    })
    it('o cabeçalho novo colado de volta é o levantamento daquele número, sem pedir o cálculo', () => {
        expect(numeroCitado('Orçamento 31-PVC (Marcelo e Rita Preto Liso) — completo.')).toEqual({ tipo: 'levantamento', numero: 31 })
        expect(referenciaPorNumero('Orçamento 31-PVC (Marcelo e Rita Preto Liso) — PARCIAL, faltam 2: 1023, 8432.')).toEqual({ tipo: 'levantamento', numero: 31 })
    })
})

describe('0078 — número sozinho com verbo de ação é o levantamento N (o caso do Felipe Klein, 30/11/2026)', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { referenciaPorNumero: ref, travaDeCoerencia: trava } = require('@/lib/atendimentos-ia/referencia-por-numero')
    it.each(['Atualizar 34', 'atualizar o 34', 'atualiza 34', '34 atualizar', 'recalcula 34', 'recalcular o 34 por favor', 'gerar 34', 'Atualizar 34!'])(
        '"%s" é o levantamento 34 e CALCULA a cadeia inteira (0077)', (t: string) => {
            expect(ref(t, { numeroNu: false })).toEqual({ tipo: 'levantamento', numero: 34, calcular: true })
        })
    it('"abrir 34" mostra o levantamento (não calcula)', () => {
        expect(ref('abrir 34', { numeroNu: false })).toEqual({ tipo: 'levantamento', numero: 34 })
    })
    it('"34" sozinho só vale sem pergunta em aberto — com ela é a resposta da pergunta', () => {
        expect(ref('34', { numeroNu: true })).toEqual({ tipo: 'levantamento', numero: 34 })
        expect(ref('34', { numeroNu: false })).toBeNull()
        expect(ref('34')).toBeNull()
    })
    it('"orçamento 34" e "34-PVC" seguem as regras de antes', () => {
        expect(ref('orçamento 34')).toEqual({ tipo: 'levantamento', numero: 34, calcular: true })
        expect(ref('34-PVC')).toEqual({ tipo: 'levantamento', numero: 34, calcular: true })
    })
    it('conteúdo de esquadria com número NÃO é referência: "atualizar 2 janelas", "quero 34", "janela 34"', () => {
        for (const t of ['atualizar 2 janelas', 'quero 34', 'janela 34', 'atualizar 34 e 35', 'atualizar a altura para 1200']) expect(ref(t, { numeroNu: true })).toBeNull()
    })
    it('a TRAVA: a resposta real do Felipe ("Levantamento 34 (Alexandre Ortigara): de qual cliente é esse? Me diga o nome para eu anotar…") perde a pergunta', () => {
        const real = 'Levantamento 34 (Alexandre Ortigara): de qual cliente é esse? Me diga o nome para eu anotar e sigo com o orçamento.'
        const r = trava(real)
        expect(r.descartou).toBe(true)
        expect(r.texto).not.toMatch(/qual cliente|Me diga o nome|anotar/i)
        expect(r.texto).toContain('Levantamento 34 (Alexandre Ortigara)')
        expect(trava('Orçamento 34-PVC (Alexandre Ortigara) — completo.\n\nQual levantamento você quer?').texto).toBe('Orçamento 34-PVC (Alexandre Ortigara) — completo.')
        // sem cabeçalho identificado, a pergunta legítima fica
        expect(trava('De qual cliente é esse?')).toEqual({ texto: 'De qual cliente é esse?', descartou: false })
        expect(trava('Orçamento 34-PVC (Alexandre Ortigara) — completo.')).toEqual({ texto: 'Orçamento 34-PVC (Alexandre Ortigara) — completo.', descartou: false })
    })
})

describe('0079 — identificação tolerante: erro de digitação e abreviação, sem lista de frases', () => {
    const { referenciaPorNumero: ref, corrigirAsPalavras, travaDeCoerencia: trava } = jest.requireActual('@/lib/atendimentos-ia/referencia-por-numero')
    it.each(['atualizar levamento 34', 'atualiza o lev 34', 'levantameto 34', 'levant 34', 'atualizar levnatamento 34', 'Levantamento 34'])('"%s" é o levantamento 34', (t: string) => {
        expect(ref(t, { numeroNu: false })).toEqual(expect.objectContaining({ tipo: 'levantamento', numero: 34 }))
    })
    it('"34 atualizar" calcula; "orcamento 34", "orç 34" e "orcameto 34" são o orçamento 34', () => {
        expect(ref('34 atualizar', { numeroNu: false })).toEqual({ tipo: 'levantamento', numero: 34, calcular: true })
        for (const t of ['orcamento 34', 'orç 34', 'orcameto 34', 'orçamento 34']) expect(ref(t, { numeroNu: false })).toEqual({ tipo: 'levantamento', numero: 34, calcular: true })
    })
    it('palavras comuns não viram levantamento/orçamento', () => {
        expect(corrigirAsPalavras('levar 3 janelas e orcar')).toBe('levar 3 janelas e orcar')
        expect(ref('levar 34 janelas', { numeroNu: true })).toBeNull()
    })
    it('a TRAVA é semântica: "Se for de um levantamento que você já fez, me diga de quem é." sai (o caso real das 15:08)', () => {
        const r = trava('Levantamento 34 (Alexandre Ortigara). Se for de um levantamento que você já fez, me diga de quem é.')
        expect(r.descartou).toBe(true)
        expect(r.texto).toBe('Levantamento 34 (Alexandre Ortigara).')
        for (const q of ['De quem é esse?', 'Qual o nome do cliente?', 'Me diga o cliente.', 'Qual levantamento você quer?', 'Pode me dizer o nome dele?'])
            expect(trava(`Orçamento 34-PVC (Alexandre Ortigara) — completo.\n\n${q}`).texto).toBe('Orçamento 34-PVC (Alexandre Ortigara) — completo.')
    })
})

describe('0080 — o número que o vendedor diz é SEMPRE o do levantamento (o número interno nunca entra em busca)', () => {
    it.each([['atualizar orçamento 34', 34], ['orçamento 31', 31], ['31-PVC', 31], ['orçamento 31-PVC', 31], ['atualizar orçamento 14', 14]])('"%s" é o orçamento do levantamento %i, e calcula', (t, n) => {
        expect(referenciaPorNumero(t)).toEqual({ tipo: 'levantamento', numero: n, calcular: true })
    })
})

describe('0134 — o complemento aponta o levantamento existente', () => {
    const { numeroDoComplemento } = jest.requireActual('@/lib/atendimentos-ia/referencia-por-numero') as typeof import('@/lib/atendimentos-ia/referencia-por-numero')
    const CASO = '4 portas internas com marco de normal, padrão, branca, e 2 portas padrão preto. Cliente Cassiano José steffen - complemento 39 - portas internas'
    it('o caso real: "complemento 39" é o levantamento 39', () => {
        expect(numeroDoComplemento(CASO)).toBe(39)
        expect(numeroCitado(CASO)).toEqual({ tipo: 'levantamento', numero: 39 })
    })
    it('as formas: complemento ao 39, complemento do levantamento 39, adicional ao 39, complemento nº 7', () => {
        for (const [t, n] of [['complemento ao 39', 39], ['Complemento do levantamento 39', 39], ['adicional ao 39: 2 portas', 39], ['complemento nº 7', 7], ['no levantamento 12, 2 portas', null]] as const) {
            expect(numeroDoComplemento(t)).toBe(n)
        }
        expect(numeroCitado('no levantamento 12, 2 portas')).toEqual({ tipo: 'levantamento', numero: 12 })
    })
    it('não é complemento: adicional da porta, complemento sem número, número solto', () => {
        for (const t of ['porta com adicional bicolor', 'adicional laca 2 unidades', 'complemento da obra', '2 portas 39 unidades']) expect(numeroDoComplemento(t)).toBeNull()
    })
})

describe('0137 — o número do levantamento em qualquer posição da frase, com verbo de ação (conversa real de 05/12/2026)', () => {
    it('"atualize as portas internas do 39" é o levantamento 39, da família porta interna, calculando', () => {
        expect(referenciaPorNumero('atualize as portas internas do 39', { numeroNu: false })).toEqual({ tipo: 'levantamento', numero: 39, calcular: true, familia: 'PORTA_INTERNA' })
    })
    it('"atualizar o 39" e "gera as portas do 39": levantamento 39 (a segunda, só a porta interna não — "portas" sozinho não restringe)', () => {
        expect(referenciaPorNumero('atualizar o 39', { numeroNu: false })).toEqual({ tipo: 'levantamento', numero: 39, calcular: true })
        expect(referenciaPorNumero('gera as portas do 39', { numeroNu: false })).toEqual({ tipo: 'levantamento', numero: 39, calcular: true })
    })
    it('quantidade NÃO é levantamento: "gera 4 portas", "gera duas portas de 800 por 2100", "atualizar 2 janelas"', () => {
        for (const t of ['gera 4 portas', 'gera duas portas de 800 por 2100', 'atualizar 2 janelas', 'gera 4 portas internas 800 por 2100']) expect(referenciaPorNumero(t, { numeroNu: false })).toBeNull()
    })
})

describe('0140 — o pedido SEM número (o levantamento é o do contexto)', () => {
    it('"então pode me atualizar o arquivo do levantamento?" e "manda o pdf do orçamento" valem; com número, esquadria ou sem verbo, não', () => {
        expect(pedidoSemNumero('então pode me atualizar o arquivo do levantamento?')).toEqual({ calcular: true })
        expect(pedidoSemNumero('manda o pdf do orçamento')).toEqual({ calcular: false })
        for (const t of ['atualizar o levantamento 39', 'atualiza as janelas do levantamento', 'o arquivo do levantamento', 'quero uma janela de correr']) expect(pedidoSemNumero(t)).toBeNull()
    })
})


describe('o RESUMO SIMPLES depois dos arquivos (dono do produto, 07/12/2026)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { fraseDoResumoSimples, avisoSemOsPercentuaisMantidos, numeroDoResumo } = require('@/lib/atendimentos-ia/referencia-por-numero') as typeof import('@/lib/atendimentos-ia/referencia-por-numero')
    it('dois orçamentos: o nome, uma linha por orçamento (número, família, valor), um respiro e o total dos dois', () => {
        expect(fraseDoResumoSimples('cassiano josé steffen', [
            { numeroExibido: '39-PVC', familias: ['PVC'], valor: 12345.67 },
            { numeroExibido: '39-PMJ', familias: ['Porta Interna MJ'], valor: 1234.56 },
        ])).toBe('Cassiano José Steffen\n\n39-PVC: R$ 12.345,67\n39-PMJ: R$ 1.234,56\n\nTotal: R$ 13.580,23')
    })
    it('um orçamento só: sem linha de total', () => {
        expect(fraseDoResumoSimples('Marinez Flores', [{ numeroExibido: '13-PVC', familias: ['PVC'], valor: 1154.51 }])).toBe('Marinez Flores\n\n13-PVC: R$ 1.154,51')
    })
    it('o total soma ao centavo (sem 0,1+0,2 = 0,30000000000000004)', () => {
        expect(fraseDoResumoSimples('A', [{ numeroExibido: '1-A', familias: ['A'], valor: 0.1 }, { numeroExibido: '1-B', familias: ['B'], valor: 0.2 }])).toContain('Total: R$ 0,30')
    })
    it('sem valor (zero, nulo, NaN) ou sem número que o vendedor leia: NULO — o resumo de sempre, nunca um valor inventado', () => {
        expect(fraseDoResumoSimples('A', [{ numeroExibido: '1-A', familias: ['A'], valor: 0 }])).toBeNull()
        expect(fraseDoResumoSimples('A', [{ numeroExibido: '1-A', familias: ['A'], valor: Number.NaN }])).toBeNull()
        expect(fraseDoResumoSimples('A', [{ numeroExibido: null, familias: ['A'], valor: 10 }])).toBeNull()
        expect(fraseDoResumoSimples('A', [])).toBeNull()
    })
    it('o número é o exibido; o orçamento de antes (exibido = interno) usa o do levantamento; sem nenhum, nulo', () => {
        expect(numeroDoResumo({ numero: 14, numeroExibido: '31-PVC', levantamentoNumero: 31 })).toBe('31-PVC')
        expect(numeroDoResumo({ numero: 2, numeroExibido: '2', levantamentoNumero: 13 })).toBe('13')
        expect(numeroDoResumo({ numero: 2, numeroExibido: '2', levantamentoNumero: null })).toBeNull()
    })
    it('o aviso perde só a frase dos percentuais mantidos; a edição manual substituída continua', () => {
        expect(avisoSemOsPercentuaisMantidos('O orçamento 39-PVC: percentuais mantidos (editados à mão em 04/12 15:36).')).toBeNull()
        expect(avisoSemOsPercentuaisMantidos('O orçamento 1 tinha edição manual, e ela foi substituída.\n\nO orçamento 39-PVC: percentuais mantidos (editados à mão em 04/12 15:36).')).toBe('O orçamento 1 tinha edição manual, e ela foi substituída.')
        expect(avisoSemOsPercentuaisMantidos(null)).toBeNull()
    })
})

describe('ponta a ponta (21/12/2026) — "autorizo" responde à pergunta dos limites', () => {
    const { ehConfirmacaoCurta } = jest.requireActual('@/lib/atendimentos-ia/referencia-por-numero') as typeof import('@/lib/atendimentos-ia/referencia-por-numero')
    it.each(['autorizo', 'Autorizo.', 'autorizado', 'pode fabricar', 'pode seguir', 'pode manter'])('"%s" é confirmação', (t) => {
        expect(ehConfirmacaoCurta(t)).toBe(true)
    })
    it.each(['autorizo o item 3', 'item 5 é belíssima 65', 'não autorizo'])('"%s" não é confirmação curta', (t) => {
        expect(ehConfirmacaoCurta(t)).toBe(false)
    })
})
