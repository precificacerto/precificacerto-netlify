/**
 * A TRADUÇÃO DO VIDRO (dono do produto, 12/11/2026, 3.4): o texto do vendedor vira o item da tabela de vidro só quando o que foi dito fecha num
 * item ÚNICO. Os itens abaixo são as descrições da tabela de vidro da Estrela como estão no banco (lidas em 12/11/2026); os textos, os doze que
 * os levantamentos gravaram. O que cada um deve dar é a regra do dono do produto, escrita no comando.
 */
import { candidatosDoVidro, desempatarPeloPadrao, traduzirVidro, vidroDito, vidroDoItem } from '@/lib/atendimentos-ia/vidro-da-tabela'

const TABELA = [
    ['DPVBO3,4/6,5/VTIN05', 'MINI BOREAL 3,4/6,5/TEMPERADO INCOLOR 05'], ['DPVTIN06/6,5/VTAC08', 'TEMPERADO INCOLOR 06/6,5/TEMPERADO ACIDATO 08 DP'],
    ['DPVTIN06/8,5/VTIN06', 'TEMPERADO INCOLOR 06/8,5/TEMPERADO INCOLOR 06 DP'], ['DPVTIN06/9,5/VTIN06', 'TEMPERADO INCOLOR 06/9,5/TEMPERADO INCOLOR 06 DP'],
    ['LAMVBO3,4+VIN04', 'MINI BOREAL 3,4 + INCOLOR 04 LM'], ['VBO3,4', 'VIDRO MINI BOREAL 3,4MM'], ['VBO7,5', 'VIDRO COMUM MINI BOREAL 7,5MM'],
    ['VIN04', 'VIDRO COMUM INCOLOR 04MM'], ['VIN05', 'VIDRO COMUM INCOLOR 05MM'], ['VIN06', 'VIDRO COMUM INCOLOR 06MM'],
    ['VLAMIN3+3', 'VIDRO LAMINADO INCOLOR 3+3MM'], ['VLAMIN4+4', 'VIDRO LAMINADO INCOLOR 4+4MM'], ['VTAC08', 'VIDRO TEMPERADO ACIDATO 08MM'],
    ['VTBO7,5', 'VIDRO TEMPERADO MINI BOREAL 7,5MM'], ['VTCZ06', 'VIDRO TEMPERADO FUME 06MM'], ['VTCZ08', 'VIDRO TEMPERADO FUME 08MM'],
    ['VTIN06', 'VIDRO TEMPERADO INCOLOR 06MM'], ['VTIN08', 'VIDRO TEMPERADO INCOLOR 08MM'], ['VTIN10', 'VIDRO TEMPERADO INCOLOR 10MM'],
    ['VTRG06', 'VIDRO TEMP. REFLECT GUARDIAN 06MM'], ['VTSGN1406', 'VIDRO TEMPERADO SG NEUTRAL 14 06MM'],
// a REFERÊNCIA (codigo_wvetro, 24/11/2026) é OUTRA coisa que o código do fornecedor: aqui, de propósito, com outra escrita
].map(([codigo, descricao]) => ({ codigo, descricao, codigo_wvetro: `REF-${codigo}` }))
const codigo = (texto: string) => { const r = traduzirVidro(texto, null, TABELA); return 'item' in r ? r.item.codigo : r.motivo }

describe('a tradução do vidro, nos doze textos gravados', () => {
    it.each([
        ['comum 6 mm incolor', 'VIN06'], ['vidro comum 6 mm incolor', 'VIN06'],
        ['incolor 4 mm comum', 'VIN04'], ['4 mm incolor', 'VIN04'], ['incolor 4', 'VIN04'], ['Vidro comum 4 mm', 'VIN04'],
        ['temperado incolor 6 mm', 'VTIN06'], ['temperado incolor 8mm', 'VTIN08'], ['5mm', 'VIN05'],
    ])('casa: “%s” → %s', (texto, esperado) => expect(codigo(texto)).toBe(esperado))

    it('AMBÍGUO: “mini boreal” bate com os QUATRO — o 3,4, o 7,5 (o temperado de 7,5 sai: sem o tipo dito é o Float, 0059) e os dois compostos —, e nenhum é escolhido', () => {
        const r = traduzirVidro('mini boreal', null, TABELA)
        expect('candidatos' in r && r.motivo).toBe('VIDRO_AMBIGUO')
        expect('candidatos' in r ? r.candidatos.map((c) => c.codigo).sort() : []).toEqual(['DPVBO3,4/6,5/VTIN05', 'LAMVBO3,4+VIN04', 'VBO3,4', 'VBO7,5'])
        expect('frase' in r ? r.frase : '').toContain('nenhum é escolhido')
    })

    it.each([['temperado 5mm'], ['Vidro comum 8 mm incolor']])('NÃO EXISTE: “%s” é falta de cadastro, nomeada', (texto) => {
        expect(codigo(texto)).toBe('VIDRO_SEM_CADASTRO')
        const r = traduzirVidro(texto, null, TABELA)
        expect('frase' in r ? r.frase : '').toContain('falta de cadastro')
    })

    it('a referência escolhida vence o texto; a que a tabela não tem é falta, e o vazio é "não dito"', () => {
        expect(traduzirVidro('qualquer coisa', 'REF-VTIN10', TABELA)).toEqual({ item: TABELA[18], como: 'codigo' })
        // NUNCA pelo código do fornecedor: o VTIN10 é o código do item, não a referência dele
        expect(traduzirVidro('qualquer coisa', 'VTIN10', TABELA)).toEqual({ motivo: 'VIDRO_CODIGO_FORA_DA_TABELA', candidatos: [],
            frase: 'o vidro VTIN10 não existe na tabela de vidro do fornecedor principal (a referência é a coluna codigo_wvetro)' })
        // nem pelo parecido: a caixa e o espaço fazem outra referência
        for (const quase of ['ref-vtin10', 'REF-VTIN10 ', 'REF-VTIN1']) expect('motivo' in traduzirVidro('x', quase, TABELA)).toBe(true)
        // a tabela SEM referência em nenhum item (a Estrela de hoje): a frase diz que é a tabela que não a traz
        const semReferencia = TABELA.map(({ codigo, descricao }) => ({ codigo, descricao }))
        expect(traduzirVidro('x', 'VTIN10', semReferencia)).toEqual({ motivo: 'VIDRO_CODIGO_FORA_DA_TABELA', candidatos: [],
            frase: 'o vidro VTIN10 não tem como ser achado: a tabela de vidro do fornecedor principal não traz a referência (codigo_wvetro) em nenhum item' })
        // a mesma referência em DOIS itens (duas tabelas do principal): nenhum é escolhido, e os dois são nomeados
        const dois = [{ codigo: 'A', codigo_wvetro: 'VFIN05' }, { codigo: 'B', codigo_wvetro: 'VFIN05' }]
        expect(traduzirVidro('x', 'VFIN05', dois)).toEqual({ motivo: 'VIDRO_CODIGO_FORA_DA_TABELA', candidatos: dois,
            frase: 'o vidro VFIN05 aparece em 2 itens da tabela de vidro do fornecedor principal, e nenhum é escolhido' })
        expect(codigo('')).toBe('VIDRO_NAO_DITO')
        expect('motivo' in traduzirVidro('x', 'NAO-EXISTE', TABELA) && (traduzirVidro('x', 'NAO-EXISTE', TABELA) as { motivo: string }).motivo).toBe('VIDRO_CODIGO_FORA_DA_TABELA')
        expect(codigo('bonito')).toBe('VIDRO_NAO_TRADUZIDO')
    })
})

describe('as peças da tradução', () => {
    it('o que o texto diz: o número solto é espessura, "04" é 4, "7,5" é 7.5, e "3+3" é laminado', () => {
        expect(vidroDito('incolor 4')).toEqual({ tipo: null, espessura: '4', familia: 'INCOLOR' })
        expect(vidroDito('laminado 3+3')).toEqual({ tipo: 'LAMINADO', espessura: '3+3', familia: null })
        expect(vidroDito('3+3 incolor')).toEqual({ tipo: 'LAMINADO', espessura: '3+3', familia: 'INCOLOR' })
        expect(vidroDito('fumê 8mm temp.')).toEqual({ tipo: 'TEMPERADO', espessura: '8', familia: 'FUME' })
    })
    it('com o TIPO dito (e sem espessura), o composto não entra: "temperado incolor" são os três temperados incolores, nenhum duplo', () => {
        const r = traduzirVidro('temperado incolor', null, TABELA)
        expect('candidatos' in r ? r.candidatos.map((c) => c.codigo) : []).toEqual(['VTIN06', 'VTIN08', 'VTIN10'])
    })
    it('o item composto não tem uma espessura nem um tipo: só é candidato sem espessura e sem tipo ditos', () => {
        expect(vidroDoItem('MINI BOREAL 3,4/6,5/TEMPERADO INCOLOR 05')).toMatchObject({ composto: true, espessura: null })
        expect(candidatosDoVidro({ tipo: null, espessura: '5', familia: null }, TABELA).map((c) => c.codigo)).toEqual(['VIN05'])
        expect(vidroDoItem('VIDRO TEMPERADO SG NEUTRAL 14 06MM')).toMatchObject({ espessura: '6', familias: ['SG NEUTRAL'] })
    })
})

/**
 * O PADRÃO DA EMPRESA DESEMPATA (dono do produto, 15/11/2026): o caso real do ORC-5, em que "mini boreal" — a família, sem a espessura —
 * deixou o orçamento PARCIAL. O padrão só decide entre os candidatos que o TEXTO elegeu: não completa o que não foi dito, não cadastra o que
 * falta e não escolhe o mais barato.
 */
describe('o vidro nomeado sem espessura e o padrão da empresa', () => {
    const achar = (texto: string, padrao: string[]) => traduzirVidro(texto, null, TABELA, padrao)

    it('“mini boreal” com UM dos cinco candidatos cadastrado como padrão resolve nele, e diz que foi pelo padrão', () => {
        const r = achar('mini boreal', ['REF-VBO3,4'])
        expect('item' in r ? [r.item.codigo, r.como] : r.motivo).toEqual(['VBO3,4', 'padrao'])
        // o padrão é a REFERÊNCIA: o código do fornecedor no lugar dela não desempata
        expect('motivo' in achar('mini boreal', ['VBO3,4']) && (achar('mini boreal', ['VBO3,4']) as { motivo: string }).motivo).toBe('VIDRO_AMBIGUO')
    })

    it('DOIS candidatos cadastrados como padrão não desempatam: continua AMBÍGUO, com os quatro candidatos (0059: o temperado de 7,5 sai, sem o tipo dito)', () => {
        const r = achar('mini boreal', ['REF-VBO3,4', 'REF-VBO7,5'])
        expect('candidatos' in r && r.motivo).toBe('VIDRO_AMBIGUO')
        expect('candidatos' in r ? r.candidatos.length : 0).toBe(4)
    })

    it('o padrão que não está entre os candidatos não desempata, e a lista vazia deixa tudo como era', () => {
        expect('motivo' in achar('mini boreal', ['REF-VIN05']) && (achar('mini boreal', ['REF-VIN05']) as { motivo: string }).motivo).toBe('VIDRO_AMBIGUO')
        expect('motivo' in achar('mini boreal', []) && (achar('mini boreal', []) as { motivo: string }).motivo).toBe('VIDRO_AMBIGUO')
    })

    it('o padrão NÃO vence o texto que já fecha sozinho, nem o código escolhido', () => {
        const um = achar('5mm', ['REF-VBO3,4'])
        expect('item' in um ? [um.item.codigo, um.como] : um.motivo).toEqual(['VIN05', 'texto'])
        expect(traduzirVidro('mini boreal', 'REF-VBO7,5', TABELA, ['REF-VBO3,4'])).toEqual({ item: TABELA[6], como: 'codigo' })
    })

    it('o padrão não cadastra o que falta: “temperado 5mm” continua falta de cadastro', () => {
        expect('motivo' in achar('temperado 5mm', ['REF-VBO3,4']) && (achar('temperado 5mm', ['REF-VBO3,4']) as { motivo: string }).motivo).toBe('VIDRO_SEM_CADASTRO')
    })

    it('o desempate compara a REFERÊNCIA, igual (a referência é identidade: sem aparar e sem trocar a caixa), e o padrão em branco não conta', () => {
        expect(desempatarPeloPadrao(TABELA, ['REF-VBO3,4'])?.codigo).toBe('VBO3,4')
        expect(desempatarPeloPadrao(TABELA, [' REF-VBO3,4 '])).toBeNull()
        expect(desempatarPeloPadrao(TABELA, ['ref-vbo3,4'])).toBeNull()
        // o item sem referência nunca é o do padrão — nem com o padrão em branco, nem pelo código do fornecedor
        expect(desempatarPeloPadrao([{ codigo: 'VBO3,4', descricao: 'VIDRO MINI BOREAL 3,4MM' }], ['VBO3,4'])).toBeNull()
        expect(desempatarPeloPadrao([{ codigo: 'VBO3,4', codigo_wvetro: null }, { codigo: 'X', codigo_wvetro: '' }], ['', 'VBO3,4'])).toBeNull()
        expect(desempatarPeloPadrao(TABELA, ['  ', ''])).toBeNull()
        expect(desempatarPeloPadrao([], ['REF-VBO3,4'])).toBeNull()
    })
})

describe('o VIDRO DUPLO dito pela composição "6/9/6" (dono do produto, 07/12/2026): incolor e comum quando não ditos, e a composição inteira decide', () => {
    const DUPLOS = [
        ['DPVIN06/9/VIN06', 'INCOLOR 06/9/INCOLOR 06 DP'], ['DPVTIN06/9/VTIN06', 'TEMPERADO INCOLOR 06/9/TEMPERADO INCOLOR 06 DP'],
        ['DPVCZ06/9/VCZ06', 'FUME 06/9/FUME 06 DP'], ['DPVIN06/9/VTIN06', 'INCOLOR 06/9/TEMPERADO INCOLOR 06 DP'], ['DPVIN06/9/VCZ06', 'INCOLOR 06/9/FUME 06 DP'], ['DUP-ESP09', 'DUPLAGEM - ESPAÇADOR NATURAL 5,5 / 6,5 / 7,5 / 8,5 / 9,5MM'],
    ].map(([codigo, descricao]) => ({ codigo, descricao, codigo_wvetro: `REF-${codigo}` }))
    const comDuplos = [...TABELA, ...DUPLOS]
    const de = (texto: string, itens = comDuplos) => { const r = traduzirVidro(texto, null, itens); return 'item' in r ? r.item.codigo : r.motivo }

    it('"6/9/6" é o duplo COMUM INCOLOR de 6 + câmara 9 + 6 — nunca o simples de 6 mm, nunca o temperado, nunca o fumê', () => {
        expect(de('6/9/6')).toBe('DPVIN06/9/VIN06')
        expect(de('vidro duplo 6/9/6 incolor')).toBe('DPVIN06/9/VIN06')
    })

    it('o tipo e a cor DITOS são do SEGUNDO vidro; o primeiro é sempre incolor comum (nunca os dois temperados, nunca os dois fumê)', () => {
        // "6/9/6 temperado" = incolor comum float 6 mm / câmara 9 / incolor temperado 6 mm
        expect(de('6/9/6 temperado')).toBe('DPVIN06/9/VTIN06')
        // "6/9/6 fumê" = incolor comum float 6 mm / câmara 9 / fumê comum float 6 mm
        expect(de('6/9/6 fumê')).toBe('DPVIN06/9/VCZ06')
        // sem o item de lâminas mistas, o de duas temperadas / duas fumê NÃO serve
        const semMistos = comDuplos.filter((i) => !['DPVIN06/9/VTIN06', 'DPVIN06/9/VCZ06'].includes(i.codigo))
        expect(de('6/9/6 temperado', semMistos)).toBe('VIDRO_SEM_CADASTRO')
        expect(de('6/9/6 fumê', semMistos)).toBe('VIDRO_SEM_CADASTRO')
    })

    it('a câmara é exata: "6/9/6" na tabela da Estrela (só câmaras 6,5, 8,5 e 9,5, e temperadas) é falta de cadastro nomeada, nunca o parecido', () => {
        const r = traduzirVidro('6/9/6', null, TABELA)
        expect('motivo' in r && r.motivo).toBe('VIDRO_SEM_CADASTRO')
        expect('frase' in r ? r.frase : '').toContain('6/9/6')
        // os da Estrela têm as DUAS lâminas temperadas: nenhum é "6/9,5/6 temperado" (a primeira é comum)
        expect(de('6/9,5/6 temperado', TABELA)).toBe('VIDRO_SEM_CADASTRO')
        expect(de('6/9,5/6', TABELA)).toBe('VIDRO_SEM_CADASTRO')
    })

    it('a cor sem família na tabela ("verde") não vira incolor: falta de cadastro', () => {
        expect(de('6/9/6 verde')).toBe('VIDRO_SEM_CADASTRO')
    })

    it('o espaçador de duplagem (cinco medidas separadas por "/") nunca é um duplo', () => {
        expect(de('5,5/6,5/7,5')).toBe('VIDRO_SEM_CADASTRO')
    })
})
