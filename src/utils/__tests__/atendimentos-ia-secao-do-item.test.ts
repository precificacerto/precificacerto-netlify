/**
 * A SEÇÃO DO ITEM (dono do produto, 21/12/2026): na foto e no PDF, a linha fixa que a leitura escreve por item é a seção; o código a lê coluna
 * por coluna e traduz a coluna marcada pelo dicionário. Nada de padrão: ausente fica ausente.
 */
import { DICIONARIO_GERAL, linhasDoMotor, secaoDaLinha, secoesComFuncionamento, secoesDaFicha, linhaComOEscritoPrevalecendo, textoComOEscritoPrevalecendo, traduzirColuna } from '@/lib/atendimentos-ia/secao-do-item'

// o organograma do motor da Veza, como os caminhos das tipologias o escrevem
const LINHAS = linhasDoMotor(['LINHA 25 (BELÍSSIMA) › 40', 'LINHA 25 (BELÍSSIMA) › 65', 'LINHA 30 › 100', null, 'LINHA 30 › 100'])

describe('a seção da linha fixa da ficha', () => {
    it('a persiana com vidros de correr: correr com persiana, a medida em mm, a linha escrita, o vidro dos adicionais', () => {
        expect(secaoDaLinha('1) 2 | 150 x 135 (1500 x 1350 mm) | Quarto | Persiana + vidros de correr | Linha 25 | 6T (vidro temperado 6 mm)', LINHAS)).toEqual({
            ordem: 1, quantidade: 2, largura_mm: 1500, altura_mm: 1350, ambiente: 'Quarto', coluna: 'Persiana + vidros de correr', familia: null,
            foraDoOrcamento: false, funcionamento: 'correr', abertura: null, linha: 'LINHA 25 (BELÍSSIMA)', serie: null, extras: ['persiana'], variaveis: [], vidro: '6T', resto: 'Linha 25',
        })
    })
    it('a linha escrita pelo nome dá a linha e a série ("Belíssima 65")', () => {
        expect(secaoDaLinha('5) 1 | 200 x 275 (2000 x 2750 mm) | Estar | Vidros correr | Belíssima 65 | 6T', LINHAS)).toMatchObject({ funcionamento: 'correr', linha: 'LINHA 25 (BELÍSSIMA)', serie: '65', extras: [] })
    })
    it('a porta externa giro: giro, porta, e o puxador escrito vira variável; sem vidro nos adicionais, sem vidro', () => {
        expect(secaoDaLinha('11) 1 | 100 x 230 (1000 x 2300 mm) | Hall | Porta externa giro | Cerejeira Real, "+ puxador 1000 mm" | sem vidro', LINHAS)).toMatchObject({
            funcionamento: 'giro', abertura: 'porta', variaveis: [{ nome: 'puxador', valor: '1000 mm' }], vidro: null, linha: null,
        })
    })
    it('o maxim-ar com a seta para "FE" é o peitoril; o fixo; a pivotante é porta', () => {
        expect(secaoDaLinha('4) 2 | 75 x 235 (750 x 2350 mm) | Estar | Maxim ar | seta para "FE" | 6T')).toMatchObject({ funcionamento: 'maxim-ar', extras: ['peitoril'] })
        expect(secaoDaLinha('12) 1 | 75 x 150 (750 x 1500 mm) | Telhado fundos | Fixo | Cerejeira Real | 6T')).toMatchObject({ funcionamento: 'fixo', extras: [], abertura: null })
        expect(secaoDaLinha('3) 1 | 100 x 230 (1000 x 2300 mm) | Hall | Pivotante | — | —')).toMatchObject({ funcionamento: 'pivotante', abertura: 'porta', resto: null, vidro: null })
    })
    it('a palavra escrita vence a do dicionário; "porta janela" é porta; o lambri, a travessa e a família', () => {
        expect(secaoDaLinha('2) 1 | 1500 x 2100 mm | Sala | Vidros correr | porta janela | 8T')).toMatchObject({ funcionamento: 'correr', abertura: 'porta' })
        expect(secaoDaLinha('2) 1 | 1500 x 1200 mm | Sala | Vidros correr (Alumínio) | janela | 8T')).toMatchObject({ abertura: 'janela', familia: 'ALUMINIO' })
        expect(secaoDaLinha('7) 1 | 900 x 2100 mm | Hall | Porta de abrir | lambri 155, com travessa | —')).toMatchObject({
            funcionamento: 'giro', variaveis: [{ nome: 'lambri', valor: '155' }, { nome: 'travessa', valor: 'com' }],
        })
    })
    it('a bandeira escrita; o lambri sem tamanho; a quantidade que não é número fica ausente', () => {
        expect(secaoDaLinha('6) 1 | 1000 x 2400 mm | Sala | Porta de abrir | com bandeira, lambri | —')).toMatchObject({ extras: ['bandeira'], variaveis: [{ nome: 'lambri', valor: 'sim' }] })
        expect(secaoDaLinha('6) duas | 1000 x 2400 mm | Sala | Porta de abrir | — | —')?.quantidade).toBeNull()
    })
    it('sem coluna marcada, sem funcionamento; a linha que não é de item não é seção', () => {
        expect(secaoDaLinha('9) 1 | 75 x 85 (750 x 850 mm) | WC | nenhuma coluna marcada | — | MIV')).toMatchObject({ coluna: null, funcionamento: null, vidro: 'MIV' })
        expect(secaoDaLinha('ALUMÍNIO BRANCO LINHA 25')).toBeNull()
    })
    it('as linhas coladas viram uma seção cada; a contagem das que têm funcionamento', () => {
        const ss = secoesDaFicha('1) 1 | 1000 x 1000 mm | Sala | Maxim ar | — | 6T 2) 1 | 1000 x 1000 mm | Sala | nenhuma coluna marcada | — | 6T\nrodapé', LINHAS)
        expect(ss.map((s) => s.ordem)).toEqual([1, 2])
        expect(secoesComFuncionamento(ss)).toBe(1)
        expect(secoesDaFicha(null)).toEqual([])
    })
    it('o organograma do motor: os apelidos de cada linha e as séries; a série que não é da linha não vale; "Linha N" fora do motor fica como escrito', () => {
        expect(LINHAS).toEqual([
            { nome: 'LINHA 25 (BELÍSSIMA)', apelidos: ['LINHA 25 (BELÍSSIMA)', 'LINHA 25', 'BELÍSSIMA'], series: ['40', '65'] },
            { nome: 'LINHA 30', apelidos: ['LINHA 30'], series: ['100'] },
        ])
        expect(secaoDaLinha('1) 1 | 1000 x 1000 mm | Sala | Vidros correr | Belíssima 50 | 6T', LINHAS)).toMatchObject({ linha: 'LINHA 25 (BELÍSSIMA)', serie: null })
        expect(secaoDaLinha('1) 1 | 1000 x 2100 mm | Sala | Porta externa giro | linha 30 | —', LINHAS)).toMatchObject({ linha: 'LINHA 30' })
        expect(secaoDaLinha('1) 1 | 1000 x 2100 mm | Sala | Porta externa giro | linha 42 | —', LINHAS)).toMatchObject({ linha: 'Linha 42' })
        // o apelido mais longo casa primeiro ("Suprema Plus" não é a "Suprema"); apelido curto (menos de 3 letras) não vale; linha sem série
        const outras = linhasDoMotor(['SUPREMA › 30', 'SUPREMA PLUS › 40', 'LX (AB) › 1', 'LINHA 50'])
        expect(secaoDaLinha('1) 1 | 1000 x 1000 mm | Sala | Vidros correr | Suprema Plus 40 | —', outras)).toMatchObject({ linha: 'SUPREMA PLUS', serie: '40' })
        expect(outras.find((l) => l.nome === 'LX (AB)')?.apelidos).toEqual(['LX (AB)'])
        expect(outras.find((l) => l.nome === 'LINHA 50')?.series).toEqual([])
        // "linha 250" não é a "linha 25": o apelido casa inteiro
        expect(secaoDaLinha('1) 1 | 1000 x 1000 mm | Sala | Vidros correr | linha 250 | —', LINHAS)).toMatchObject({ linha: 'Linha 250' })
    })
    it('as respostas do dono do produto (21/12/2026): porta externa é giro; portinhola é giro; portão contrapeso e marco livre fora; Pet é a Porta Interna MJ', () => {
        expect(traduzirColuna('Porta externa')).toMatchObject({ funcionamento: 'giro', abertura: 'porta' })
        expect(traduzirColuna('Portinhola')).toMatchObject({ funcionamento: 'giro' })
        expect(secaoDaLinha('8) 1 | 3000 x 2400 mm | Garagem | Portão Contrapeso | — | —')).toMatchObject({ foraDoOrcamento: true, funcionamento: null })
        expect(secaoDaLinha('8) 1 | 900 x 2100 mm | Quarto | Pet - Marco Livre | — | —')).toMatchObject({ foraDoOrcamento: true, familia: 'PORTA_INTERNA_MJ' })
        expect(secaoDaLinha('8) 1 | 800 x 2100 mm | Quarto | Pet - Porta interna giro | — | —')).toMatchObject({ foraDoOrcamento: false, funcionamento: 'giro', familia: 'PORTA_INTERNA_MJ' })
        expect(secaoDaLinha('8) 1 | 800 x 2100 mm | Hall | PVC - Porta externa | — | —')).toMatchObject({ funcionamento: 'giro', abertura: 'porta', familia: 'PVC' })
    })
    it('o dicionário: a mais específica antes (a persiana antes do correr; a porta de correr é porta)', () => {
        expect(traduzirColuna('Persiana + vidros de correr')?.extras).toEqual(['persiana'])
        expect(traduzirColuna('Porta interna correr')).toMatchObject({ funcionamento: 'correr', abertura: 'porta' })
        expect(DICIONARIO_GERAL.findIndex((e) => e.extras?.includes('persiana'))).toBeLessThan(DICIONARIO_GERAL.findIndex((e) => e.funcionamento === 'correr' && !e.extras && !e.abertura))
    })
})

describe('o escrito à mão prevalece sobre a coluna marcada (dono do produto, 21/12/2026: "esses 5 deveriam trazer a observação manual")', () => {
    // as linhas como o agente as leu na ficha do levantamento 43 (caso 07)
    const L4 = '4) 2 | 75 x 235 (750 x 2350 mm) | Estar | Alumínio Maxim ar | seta apontando para quadro com M (em cima) e F (embaixo) | 6T'
    const L11 = '11) 1 | 100 x 230 (1000 x 2300 mm) | Hall | asterisco na coluna Porta externa giro (circulado) | CEREJEIRA REAL | + puxador 1000 mm | sem vidro dito'
    const L12 = '12) 1 | 75 x 150 (750 x 1500 mm) | Telhado Fundos | Alumínio Vidros Correr | FIXO | 6T | circulado cerejeira real'
    const L6 = '6) 1 | 150 x 145 (1500 x 1450 mm) | Jantar | Alumínio Vidros Correr | — | 6T'

    it('"FIXO" escrito tira o correr da coluna: a seção é fixa e a linha não diz mais correr', () => {
        expect(secaoDaLinha(L12)!.funcionamento).toBe('fixo')
        const nova = linhaComOEscritoPrevalecendo(L12)
        expect(nova).not.toMatch(/correr/i)
        expect(nova).toMatch(/\bFIXO\b/)
        expect(nova).toMatch(/Alumínio/)
    })
    it('o "F (embaixo)" escrito é o peitoril fixo, e a linha passa a dizê-lo', () => {
        expect(secaoDaLinha(L4)!.extras).toContain('peitoril')
        expect(secaoDaLinha(L4)!.funcionamento).toBe('maxim-ar')
        expect(linhaComOEscritoPrevalecendo(L4)).toMatch(/peitoril fixo/)
    })
    it('"asterisco na coluna" é a marca, não o extra coluna: sai da linha, e o giro fica', () => {
        const nova = linhaComOEscritoPrevalecendo(L11)
        expect(nova).not.toMatch(/\bcoluna\b/i)
        expect(nova).not.toMatch(/asterisco|circulado/i)
        expect(nova).toMatch(/Porta externa giro/)
        expect(secaoDaLinha(L11)!.funcionamento).toBe('giro')
    })
    it('sem escrito que mude, a linha volta igual', () => {
        expect(linhaComOEscritoPrevalecendo(L6)).toBe(L6)
        expect(linhaComOEscritoPrevalecendo('texto sem item')).toBe('texto sem item')
    })
    it('o texto inteiro: cada linha de item passa pela regra, as outras ficam', () => {
        const t = `Cliente: X\n${L12}\n${L6}`
        const nova = textoComOEscritoPrevalecendo(t).split('\n')
        expect(nova[0]).toBe('Cliente: X')
        expect(nova[1]).not.toMatch(/correr/i)
        expect(nova[2]).toBe(L6)
    })
})

describe('a resposta do vendedor sobre o item prevalece sobre a coluna e o escrito', () => {
    const L11 = '11) 1 | 1000 x 2300 mm | Hall | asterisco na coluna Porta externa giro (circulado) | CEREJEIRA REAL | + puxador 1000 mm'
    it('"Item 11 é pivotante" tira o giro da coluna', () => {
        const nova = linhaComOEscritoPrevalecendo(`${L11} | Item 11 é pivotante com puxador de 1000 mm`)
        expect(nova).not.toMatch(/giro/i)
        expect(nova).toMatch(/pivotante/)
        expect(nova).toMatch(/Porta externa/)
    })
})

describe('a marca da coluna, como o modelo a escreve em outra leitura (22/12/2026)', () => {
    it('"asterisco coluna pivotante" (sem o "na") também perde a marca: "coluna" não é o extra', () => {
        const nova = linhaComOEscritoPrevalecendo('11) 1 | 1000 x 2300 mm | Hall | asterisco coluna pivotante | + puxador 1000 mm | circulado CEREJEIRA REAL')
        expect(nova).not.toMatch(/\bcoluna\b/i)
        expect(nova).not.toMatch(/asterisco/i)
        expect(nova).toMatch(/pivotante/)
    })
    it('"marcado (X)" e "X na coluna Fixo" também', () => {
        expect(linhaComOEscritoPrevalecendo('12) 1 | 750 x 1500 mm | Fundos | X na coluna Fixo | — | 6T')).not.toMatch(/\bcoluna\b/i)
    })
})

describe('a coluna marcada em LISTA FECHADA (22/12/2026: a mesma linha da ficha saiu de três jeitos em três leituras)', () => {
    const { colunasDaFicha, padronizarColunas } = jest.requireActual('@/lib/atendimentos-ia/secao-do-item') as typeof import('@/lib/atendimentos-ia/secao-do-item')
    const CAB = 'COLUNAS: Persiana + vidros de correr (Alumínio); Vidros correr (Alumínio); Maxim ar (Alumínio); Fixo (Alumínio); Porta externa giro (PVC); Pivotante (PVC)'
    it('lê os cabeçalhos com o grupo', () => {
        expect(colunasDaFicha(CAB)).toEqual([
            { nome: 'Persiana + vidros de correr', grupo: 'Alumínio' }, { nome: 'Vidros correr', grupo: 'Alumínio' }, { nome: 'Maxim ar', grupo: 'Alumínio' },
            { nome: 'Fixo', grupo: 'Alumínio' }, { nome: 'Porta externa giro', grupo: 'PVC' }, { nome: 'Pivotante', grupo: 'PVC' },
        ])
        expect(colunasDaFicha('sem cabeçalho')).toEqual([])
    })
    it('a célula com o sinal e o ruído em volta de UM nome vira o nome da lista', () => {
        const t = `${CAB}\n11) 1 | 1000 x 2300 mm | Hall | asterisco na coluna Porta externa giro (circulado) | CEREJEIRA REAL\n4) 2 | 750 x 2350 mm | Estar | Alumínio Maxim ar (X) | seta, M/F | 6T`
        const r = padronizarColunas(t)
        expect(r.texto.split('\n')[1]).toBe('11) 1 | 1000 x 2300 mm | Hall | PVC Porta externa giro | CEREJEIRA REAL')
        expect(r.texto.split('\n')[2]).toBe('4) 2 | 750 x 2350 mm | Estar | Alumínio Maxim ar | seta, M/F | 6T')
        expect(r).toEqual(expect.objectContaining({ conferidas: 2, itens: 2 }))
    })
    it('a célula com DOIS funcionamentos ("pivotante/giro") não é escolhida: fica como veio, e não conta como conferida', () => {
        const linha = '11) 1 | 1000 x 2300 mm | Hall | * pivotante/giro + puxador 1000 mm | CEREJEIRA REAL | 6T'
        const r = padronizarColunas(`${CAB}\n${linha}`)
        expect(r.texto.split('\n')[1]).toBe(linha)
        expect(r).toEqual(expect.objectContaining({ conferidas: 0, itens: 1 }))
    })
    it('a célula que já é um nome da lista fica (com o grupo); "nenhuma coluna marcada" fica', () => {
        const r = padronizarColunas(`${CAB}\n6) 1 | 1500 x 1450 mm | Jantar | Vidros correr (Alumínio) | 6T\n9) 1 | 750 x 850 mm | WC | nenhuma coluna marcada | MIN`)
        expect(r.texto.split('\n')[1]).toBe('6) 1 | 1500 x 1450 mm | Jantar | Alumínio Vidros correr | 6T')
        expect(r.texto.split('\n')[2]).toBe('9) 1 | 750 x 850 mm | WC | nenhuma coluna marcada | MIN')
    })
    it('sem a linha COLUNAS, o texto volta igual', () => {
        const t = '11) 1 | 1000 x 2300 mm | Hall | asterisco coluna pivotante | x'
        expect(padronizarColunas(t)).toEqual({ texto: t, conferidas: 0, itens: 1, comCabecalho: false })
    })
})

describe('o mesmo nome de coluna em dois grupos (22/12/2026, a leitura real: "Vidros Correr" no PVC e no Alumínio)', () => {
    const { padronizarColunas } = jest.requireActual('@/lib/atendimentos-ia/secao-do-item') as typeof import('@/lib/atendimentos-ia/secao-do-item')
    const CAB = 'COLUNAS: Vidros Correr (PVC); Fixo (PVC); Vidros Correr (Alumínio); Pivotante (Alumínio)'
    it('sem grupo na célula: o nome é conferido, sem grupo (a família sai do resto da ficha)', () => {
        const r = padronizarColunas(`${CAB}\n12) 1 | 750 x 1500 mm | Fundos | Vidros Correr | FIXO | 6T`)
        expect(r.texto.split('\n')[1]).toBe('12) 1 | 750 x 1500 mm | Fundos | Vidros Correr | FIXO | 6T')
        expect(r.conferidas).toBe(1)
    })
    it('com o grupo na célula: o grupo dela vale', () => {
        const r = padronizarColunas(`${CAB}\n6) 1 | 1500 x 1450 mm | Jantar | Alumínio Vidros Correr (X) | 6T`)
        expect(r.texto.split('\n')[1]).toBe('6) 1 | 1500 x 1450 mm | Jantar | Alumínio Vidros Correr | 6T')
    })
})

describe('os funcionamentos que a linha do item diz (22/12/2026, o item 11: a pergunta nomeia a dúvida, não "como ele é na obra?")', () => {
    const { funcionamentosDaLinha } = jest.requireActual('@/lib/atendimentos-ia/secao-do-item') as typeof import('@/lib/atendimentos-ia/secao-do-item')
    it('giro e pivotante na mesma linha: as duas, na ordem', () => {
        expect(funcionamentosDaLinha('11) 1 | 1000 x 2300 mm | Sala | Porta externa giro | pivotante')).toEqual(['de giro', 'pivotante'])
    })
    it('um só: nenhuma dúvida a nomear', () => {
        expect(funcionamentosDaLinha('4) 1 | 600 x 600 mm | Banho | Maxim ar | 4mm')).toEqual(['maxim-ar'])
    })
    it('o mesmo dito duas vezes conta uma', () => {
        expect(funcionamentosDaLinha('9) 1 | 800 x 2100 | giro | porta de giro')).toEqual(['de giro'])
    })
})

describe('dois nomes DIFERENTES da lista na célula (22/12/2026): nenhum é escolhido', () => {
    const { padronizarColunas } = jest.requireActual('@/lib/atendimentos-ia/secao-do-item') as typeof import('@/lib/atendimentos-ia/secao-do-item')
    it('"Porta interna" e "Persiana" juntas: a linha fica como veio', () => {
        const t = 'COLUNAS: Porta interna (PVC); Persiana (Alumínio)\n3) 1 | 800 x 2100 mm | Quarto | Porta interna Persiana | 6T'
        const r = padronizarColunas(t)
        expect(r.texto).toBe(t)
        expect(r.conferidas).toBe(0)
    })
})
