/**
 * PORTA NÃO É JANELA, OS LIMITES DO MOTOR E O AGRUPAMENTO (dono do produto, 03/11/2026) — as funções puras, uma a uma.
 * `teste-que-nao-exercita`: cada asserção cai sem a função certa. Os números são os do motor da De Paula medidos em produção
 * (DP-02 altura 388 a 2.439, largura sem limite; DP-100 altura 1.736 a 3.036).
 */
import {
    PEDIDO_DE_CONFIRMAR_A_MEDIDA, ABERTURA_SEM_PALAVRA, giroDaObra, itensComTipoDito, linhasDoItem, tiposDitos, medidasNaOrdemEscrita, vocabularioDaObra, aberturaCompativel, blocosDaFicha, trechosDoAcumulado, aberturaDaDescricao, aberturaDita, aberturaDoItem, cabeNosLimites, filtrarPorAbertura,
    descricaoNoPrompt, fraseDaAberturaRecusada, fraseDeNenhumaTipologiaCabe, limitesNoPrompt, numeroOuNulo, palavrasDeAbertura, type CandidatoParaAProposta,
} from '@/lib/atendimentos-ia/tipologias-candidatas'
import { CRITERIOS_DO_AGRUPAMENTO, agruparIguais, itemCompleto, itemVazio, type ItemDoLevantamento } from '@/lib/atendimentos-ia/levantamento-em-montagem'

const DP02: CandidatoParaAProposta = { tipologia: 'DP-02', descricao: 'JANELA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 42', larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: 388, alt_max_mm: 2439 }
const DP100: CandidatoParaAProposta = { tipologia: 'DP-100', descricao: 'PORTA DE CORRER 06 FOLHAS MÓVEIS | EUROPA 42', larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: 1736, alt_max_mm: 3036 }
const DP01: CandidatoParaAProposta = { tipologia: 'DP-01', descricao: 'MAXIM-AR COM "N" MÓDULOS', larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: null as number | null }
const FIXO: CandidatoParaAProposta = { tipologia: 'DP-50', descricao: 'FIXO | EUROPA 42', larg_min_mm: 300, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: 2000 }

describe('a palavra do vendedor: porta, porta-janela, porta janela, janela', () => {
    it.each([
        ['Janela de correr 1,50x1,20', ['janela']],
        ['uma PORTA 2500 x 2400', ['porta']],
        ['Porta-janela 2,50x2,40', ['porta']],
        ['porta janela 2,50x2,40', ['porta']],
        ['PORTAS JANELAS da sala', ['porta']],
        ['Janela de correr 1,50x1,20 e porta janela 2,50x2,40', ['janela', 'porta']],
        ['janela e porta', ['janela', 'porta']],
        ['Esquadria de correr 1500 x 1200', []],
        ['portaria e janelão', []],
    ])('"%s" → %j', (texto, esperadas) => {
        expect([...palavrasDeAbertura(texto)].sort()).toEqual([...esperadas].sort())
    })

    it('a abertura DITA pela mensagem é a única palavra; as duas ou nenhuma é null', () => {
        expect(aberturaDita('Janela de correr 1500 x 1200')).toBe('janela')
        expect(aberturaDita('porta janela 2500 x 2400')).toBe('porta')
        expect(aberturaDita('Janela de correr 1,50x1,20 e porta janela 2,50x2,40')).toBeNull()
        expect(aberturaDita('Esquadria de correr')).toBeNull()
    })
})

describe('a abertura que a DESCRIÇÃO declara: a primeira palavra', () => {
    it.each([
        ['JANELA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 42', 'janela'],
        ['PORTA DE CORRER 06 FOLHAS MÓVEIS', 'porta'],
        ['  Porta de abrir', 'porta'],
        ['MAXIM-AR COM "N" MÓDULOS', null],
        ['FIXO | EUROPA 42', null],
        ['PORTAL DE ENTRADA', null],
        ['', null],
        [null, null],
    ])('%j → %j', (descricao, esperada) => {
        expect(aberturaDaDescricao(descricao)).toBe(esperada)
    })

    it('compatível: sem abertura dita tudo serve; a que não declara serve às duas; a declarada só à igual', () => {
        expect(aberturaCompativel(DP02.descricao, null)).toBe(true)
        expect(aberturaCompativel(DP01.descricao, 'porta')).toBe(true)
        expect(aberturaCompativel(FIXO.descricao, 'janela')).toBe(true)
        expect(aberturaCompativel(DP02.descricao, 'janela')).toBe(true)
        expect(aberturaCompativel(DP02.descricao, 'porta')).toBe(false)
        expect(aberturaCompativel(DP100.descricao, 'janela')).toBe(false)
    })

    it('a lista filtrada: "porta" tira a JANELA e deixa a porta, o maxim-ar e o fixo; null deixa todas', () => {
        const todas = [DP02, DP100, DP01, FIXO]
        expect(filtrarPorAbertura(todas, 'porta').map((c) => c.tipologia)).toEqual(['DP-100', 'DP-01', 'DP-50'])
        expect(filtrarPorAbertura(todas, 'janela').map((c) => c.tipologia)).toEqual(['DP-02', 'DP-01', 'DP-50'])
        expect(filtrarPorAbertura(todas, null)).toEqual(todas)
    })

    it('o campo `abertura` do item só vale se o vendedor escreveu a palavra; senão vale a da mensagem', () => {
        const ditas = new Set(['porta', 'janela'] as const)
        expect(aberturaDoItem('porta', ditas, null)).toBe('porta')
        expect(aberturaDoItem('janela', ditas, 'porta')).toBe('janela')
        expect(aberturaDoItem('porta', new Set(), null)).toBeNull()
        expect(aberturaDoItem('porta', new Set(['janela'] as const), 'janela')).toBe('janela')
        expect(aberturaDoItem('basculante', ditas, 'porta')).toBe('porta')
        expect(aberturaDoItem(undefined, ditas, null)).toBeNull()
    })
})

describe('os limites: NULL nunca descarta, e só a medida dita é conferida', () => {
    it.each([
        ['dentro', DP02, { largura_mm: 1500, altura_mm: 1200 }, true],
        ['altura acima do máximo', DP02, { largura_mm: 1500, altura_mm: 2500 }, false],
        ['altura abaixo do mínimo', DP02, { largura_mm: 1500, altura_mm: 300 }, false],
        ['exatamente no máximo', DP02, { largura_mm: 1500, altura_mm: 2439 }, true],
        ['exatamente no mínimo', DP02, { largura_mm: 1500, altura_mm: 388 }, true],
        ['largura sem limite no arquivo: 5.000 passa', DP02, { largura_mm: 5000, altura_mm: 1000 }, true],
        ['sem limite nenhum: tudo passa', DP01, { largura_mm: 1, altura_mm: 99999 }, true],
        ['a medida ainda não dita não é conferida', DP02, { largura_mm: null, altura_mm: null }, true],
        ['só o mínimo de largura: 200 cai', FIXO, { largura_mm: 200, altura_mm: null }, false],
        ['só o máximo de altura: 2.001 cai', FIXO, { largura_mm: 400, altura_mm: 2001 }, false],
    ])('%s', (_caso, limites, medidas, cabe) => {
        expect(cabeNosLimites(limites, medidas)).toBe(cabe)
    })

    it('numeroOuNulo: número finito fica; string, NaN, Infinity, null e undefined viram null — nunca zero', () => {
        expect(numeroOuNulo(388)).toBe(388)
        expect(numeroOuNulo(0)).toBe(0)
        for (const v of ['388', NaN, Infinity, null, undefined, {}]) expect(numeroOuNulo(v)).toBeNull()
    })

    it('os limites na linha do prompt, COMPACTOS (05/11/2026): a faixa, os unilaterais ≥/≤, e NADA quando o arquivo não traz — nunca zero', () => {
        expect(limitesNoPrompt(DP02)).toBe('A 388-2439')
        expect(limitesNoPrompt(DP01)).toBe('')
        expect(limitesNoPrompt(FIXO)).toBe('L ≥300 A ≤2000')
        expect(limitesNoPrompt(DP100)).toBe('A 1736-3036')
        expect(limitesNoPrompt({ larg_min_mm: 905, larg_max_mm: 1384, alt_min_mm: 464, alt_max_mm: 2054 })).toBe('L 905-1384 A 464-2054')
        expect(limitesNoPrompt({ larg_min_mm: null, larg_max_mm: 1384, alt_min_mm: 0, alt_max_mm: null })).toBe('L ≤1384 A ≥0')
    })

    it('a descrição no prompt perde o ÚLTIMO trecho só quando ele é a linha de produto da Detalhe; o resto fica como está', () => {
        expect(descricaoNoPrompt('JANELA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 42', 'PVC WOLFF EUROPA 42')).toBe('JANELA DE CORRER 02 FOLHAS MÓVEIS')
        expect(descricaoNoPrompt('MAXIM-AR COM "N" MÓDULOS | PERFIL MODULAÇÃO | EUROPA 60', 'PVC WOLFF EUROPA 60')).toBe('MAXIM-AR COM "N" MÓDULOS | PERFIL MODULAÇÃO')
        // sem acento e sem caixa: "Europa 42" casa com "EUROPA 42"
        expect(descricaoNoPrompt('JANELA | Europa 42', 'pvc wolff EUROPA 42')).toBe('JANELA')
        // o trecho que NÃO está na linha fica; sem linha na Detalhe nada sai; sem "|" nada sai; a descrição nula continua nula
        expect(descricaoNoPrompt('JANELA DE CORRER 02 FOLHAS | LINHA SUL', 'PVC WOLFF EUROPA 42')).toBe('JANELA DE CORRER 02 FOLHAS | LINHA SUL')
        expect(descricaoNoPrompt('JANELA DE CORRER 02 FOLHAS | LINHA SUL', null)).toBe('JANELA DE CORRER 02 FOLHAS | LINHA SUL')
        expect(descricaoNoPrompt('EUROPA 42', 'PVC WOLFF EUROPA 42')).toBe('EUROPA 42')
        expect(descricaoNoPrompt('JANELA |', 'PVC WOLFF EUROPA 42')).toBe('JANELA |')
        expect(descricaoNoPrompt(null, 'PVC WOLFF EUROPA 42')).toBeNull()
    })
})

describe('as frases: nunca "a mais próxima"', () => {
    it('nenhuma cabe: a medida do item e a faixa das que sobraram, por medida — a sem limite não conta, e isso é dito', () => {
        const frase = fraseDeNenhumaTipologiaCabe({ largura_mm: 2500, altura_mm: 2400 }, [DP02, DP01], 'porta')
        expect(frase).toBe(`Nenhuma tipologia de porta cabe em 2.500 x 2.400 mm: as alturas vão de 388 mm a 2.439 mm (a tipologia sem limite no arquivo não conta). ${PEDIDO_DE_CONFIRMAR_A_MEDIDA}`)
        expect(frase).not.toMatch(/pr[óo]xima/i)
    })

    it('a faixa junta todas as que sobraram: do menor mínimo ao maior máximo, e a largura entra quando alguma a limita', () => {
        expect(fraseDeNenhumaTipologiaCabe({ largura_mm: 100, altura_mm: 5000 }, [DP02, DP100, FIXO], null))
            .toBe(`Nenhuma tipologia do motor cabe em 100 x 5.000 mm: as larguras começam em 300 mm e as alturas vão de 388 mm a 3.036 mm (a tipologia sem limite no arquivo não conta). ${PEDIDO_DE_CONFIRMAR_A_MEDIDA}`)
    })

    it('só uma medida dita: a frase nomeia só ela; só a altura das que sobraram é citada', () => {
        expect(fraseDeNenhumaTipologiaCabe({ largura_mm: null, altura_mm: 3000 }, [DP02], 'janela'))
            .toBe(`Nenhuma tipologia de janela cabe em 3.000 mm de altura: as alturas vão de 388 mm a 2.439 mm (a tipologia sem limite no arquivo não conta). ${PEDIDO_DE_CONFIRMAR_A_MEDIDA}`)
    })

    it('nenhuma das que sobraram tem limite na medida dita: a frase diz isso em vez de inventar faixa', () => {
        expect(fraseDeNenhumaTipologiaCabe({ largura_mm: 2500, altura_mm: null }, [DP02, DP01], null))
            .toBe(`Nenhuma tipologia do motor cabe em 2.500 mm de largura: nenhuma delas tem limite no arquivo. ${PEDIDO_DE_CONFIRMAR_A_MEDIDA}`)
    })

    it('a abertura recusada: diz o que entendeu, que descartou, e pergunta em linguagem de obra — sem código', () => {
        expect(fraseDaAberturaRecusada('porta')).toMatch(/^Entendi que é uma PORTA, e a tipologia que coube era de janela: descartei\./)
        expect(fraseDaAberturaRecusada('janela')).toMatch(/^Entendi que é uma JANELA, e a tipologia que coube era de porta: descartei\./)
        for (const a of ['porta', 'janela'] as const) {
            expect(fraseDaAberturaRecusada(a)).not.toMatch(/DP-\d|tipologia qual|qual a tipologia/i)
            expect(fraseDaAberturaRecusada(a)).toMatch(/como el[ae] abre/)
        }
    })
})

describe('o agrupamento: tipologia + medidas + cor + vidro + família + motor + escolhas; só o item completo', () => {
    const completo = (ordem: number, extra: Partial<ItemDoLevantamento> = {}): ItemDoLevantamento => ({
        ...itemVazio(ordem), tipologia: 'DP-02', largura_mm: 1200, altura_mm: 1000, quantidade: 1, cor_perfil: 'BRANCO', vidro: 'Temperado 5mm', familia: 'PVC', motor_id: 'm1', ...extra,
    })

    it('os critérios são os sete ditos — o ambiente entra aqui quando existir, e hoje não existe', () => {
        expect([...CRITERIOS_DO_AGRUPAMENTO]).toEqual(['tipologia', 'largura_mm', 'altura_mm', 'cor_perfil', 'vidro', 'familia', 'motor_id'])
        expect(CRITERIOS_DO_AGRUPAMENTO).not.toContain('ambiente')
    })

    it('completo é tudo dito menos a quantidade, e com a família resolvida', () => {
        expect(itemCompleto(completo(1))).toBe(true)
        expect(itemCompleto(completo(1, { quantidade: null }))).toBe(true)
        expect(itemCompleto(completo(1, { vidro: null }))).toBe(false)
        expect(itemCompleto(completo(1, { familia: null }))).toBe(false)
        expect(itemCompleto(itemVazio(1))).toBe(false)
    })

    it('dois iguais viram um com 2 unidades; três iguais, 3; a quantidade não dita conta 1; a numeração volta a 1..N', () => {
        const r = agruparIguais([completo(1), completo(2, { quantidade: null }), completo(3, { vidro: 'Laminado 8mm' }), completo(4, { quantidade: 2 })])
        expect(r.fundidos).toBe(2)
        expect(r.itens.map((i) => [i.ordem, i.quantidade, i.vidro])).toEqual([[1, 4, 'Temperado 5mm'], [2, 1, 'Laminado 8mm']])
    })

    it.each([
        ['a cor', { cor_perfil: 'PRETO' }],
        ['o vidro', { vidro: 'Laminado 8mm' }],
        ['a largura', { largura_mm: 1201 }],
        ['a altura', { altura_mm: 999 }],
        ['a tipologia', { tipologia: 'DP-03' }],
        ['a família', { familia: 'ALUMINIO' }],
        ['o motor', { motor_id: 'm2' }],
        ['as escolhas', { escolhas: { ARI: 4 } }],
    ])('diferem só em %s: continuam dois', (_c, extra) => {
        const r = agruparIguais([completo(1), completo(2, extra)])
        expect(r.fundidos).toBe(0)
        expect(r.itens).toHaveLength(2)
    })

    describe('a esquadria da mensagem contra a GRAVADA (06/11/2026): a quantidade dita substitui, nunca soma; o log diz o caminho', () => {
        const G = (ordens: number[], padrao: number[] = []) => ({ gravadas: new Set(ordens), quantidadePadrao: new Set(padrao) })
        it('igual à gravada, com a mesma quantidade: IGNORADA_IGUAL — nada muda, nunca 2', () => {
            const r = agruparIguais([completo(1), completo(2)], G([1]))
            expect(r.itens.map((i) => [i.ordem, i.quantidade])).toEqual([[1, 1]])
            expect(r.caminhos).toEqual([{ ordem: 1, caminho: 'IGNORADA_IGUAL' }])
        })
        it('igual à gravada, com OUTRA quantidade dita: SUBSTITUIU_QUANTIDADE — a dita (2), nunca a soma (3)', () => {
            const r = agruparIguais([completo(1), completo(2, { quantidade: 2 })], G([1]))
            expect(r.itens.map((i) => [i.ordem, i.quantidade])).toEqual([[1, 2]])
            expect(r.caminhos).toEqual([{ ordem: 1, caminho: 'SUBSTITUIU_QUANTIDADE' }])
        })
        it('igual à gravada SEM quantidade dita (o 1 do padrão): a gravada fica como está — o padrão não substitui', () => {
            const r = agruparIguais([completo(1, { quantidade: 3 }), completo(2)], G([1], [2]))
            expect(r.itens.map((i) => i.quantidade)).toEqual([3])
            expect(r.caminhos).toEqual([{ ordem: 1, caminho: 'IGNORADA_IGUAL' }])
            // e a mesma quantidade 1 DITA substitui a gravada de 3: dita é dita
            expect(agruparIguais([completo(1, { quantidade: 3 }), completo(2)], G([1])).itens.map((i) => i.quantidade)).toEqual([1])
        })
        it('duas linhas iguais DA MESMA mensagem continuam somando (03/11/2026), e o total delas substitui a gravada', () => {
            const r = agruparIguais([completo(1, { quantidade: 5 }), completo(2), completo(3)], G([1], [2, 3]))
            expect(r.itens.map((i) => i.quantidade)).toEqual([2])
            expect(r.caminhos).toEqual([{ ordem: 1, caminho: 'SUBSTITUIU_QUANTIDADE' }, { ordem: 1, caminho: 'SOMADA_NA_MENSAGEM' }])
            // sem gravada nenhuma, é a regra de 03/11 inteira: somam, e a primeira é nova
            const sem = agruparIguais([completo(1), completo(2)])
            expect(sem.itens.map((i) => i.quantidade)).toEqual([2])
            expect(sem.caminhos).toEqual([{ ordem: 1, caminho: 'GRAVADA_NOVA' }, { ordem: 1, caminho: 'SOMADA_NA_MENSAGEM' }])
        })
        it('a diferente é GRAVADA_NOVA, na ordem final; a incompleta também é nova (não se funde); duas GRAVADAS iguais ainda somam', () => {
            const r = agruparIguais([completo(1), completo(2, { vidro: null }), completo(3, { largura_mm: 900 })], G([1]))
            expect(r.itens.map((i) => [i.ordem, i.largura_mm, i.vidro])).toEqual([[1, 1200, 'Temperado 5mm'], [2, 1200, null], [3, 900, 'Temperado 5mm']])
            expect(r.caminhos).toEqual([{ ordem: 2, caminho: 'GRAVADA_NOVA' }, { ordem: 3, caminho: 'GRAVADA_NOVA' }])
            const gravadas = agruparIguais([completo(1), completo(2)], G([1, 2]))
            expect(gravadas.itens.map((i) => i.quantidade)).toEqual([2])
            expect(gravadas.caminhos).toEqual([])
        })
        it('o reenvio idêntico N vezes dá o mesmo resultado que uma vez', () => {
            let atuais = agruparIguais([completo(1), completo(2, { tipologia: 'DP-03' })]).itens
            const uma = JSON.stringify(atuais)
            for (let n = 0; n < 5; n++) {
                const ordens = atuais.map((i) => i.ordem)
                atuais = agruparIguais([...atuais, completo(3), completo(4, { tipologia: 'DP-03' })], G(ordens)).itens
            }
            expect(JSON.stringify(atuais)).toBe(uma)
        })
        it('a entrada não muda', () => {
            const gravada = completo(1)
            agruparIguais([gravada, completo(2, { quantidade: 4 })], G([1]))
            expect(gravada.quantidade).toBe(1)
        })
    })

    it('as escolhas iguais em outra ordem são as mesmas escolhas', () => {
        const r = agruparIguais([completo(1, { escolhas: { ARI: 4, MAE: 2 } }), completo(2, { escolhas: { MAE: 2, ARI: 4 } })])
        expect(r.fundidos).toBe(1)
        expect(r.itens[0].quantidade).toBe(2)
    })

    it('o incompleto não se funde, nem com outro incompleto igual a ele', () => {
        const r = agruparIguais([completo(1, { vidro: null }), completo(2, { vidro: null })])
        expect(r.fundidos).toBe(0)
        expect(r.itens.map((i) => i.ordem)).toEqual([1, 2])
    })

    it('é uma cópia: os itens recebidos não mudam', () => {
        const itens = [completo(1), completo(2)]
        agruparIguais(itens)
        expect(itens.map((i) => [i.ordem, i.quantidade])).toEqual([[1, 1], [2, 1]])
    })
})

describe('A FICHA POR ITEM (o caso Daiane Pilger, 18/11/2026): a largura e a altura rotuladas do bloco ligam a linha ao item', () => {
    const FICHA = '1. Item 01 — Janela maxim-ar\n- Largura: 700 mm.\n- Altura: 1.200 mm.\n2. Item 02 — Janela maxim-ar\n- Largura: 800 mm.\n- Altura: 600 mm.'
    it('cada bloco começa no cabeçalho do item e leva a SUA medida', () => {
        expect(blocosDaFicha(FICHA).map((b) => b.medida)).toEqual([{ largura_mm: 700, altura_mm: 1200 }, { largura_mm: 800, altura_mm: 600 }])
        const trechos = trechosDoAcumulado([FICHA], ['Maxim-ar'])
        expect(trechos.map((t) => [t.texto, t.medidas])).toEqual([
            ['1. Item 01 — Janela maxim-ar', [{ largura_mm: 700, altura_mm: 1200 }]],
            ['2. Item 02 — Janela maxim-ar', [{ largura_mm: 800, altura_mm: 600 }]],
        ])
    })
    it('DUAS larguras no mesmo bloco não são de ninguém: o bloco fica sem medida, e nada se liga por ele', () => {
        const duas = '1. Item 01 — Janela maxim-ar\n- Largura: 700 mm.\n- Largura: 900 mm.\n- Altura: 600 mm.'
        expect(blocosDaFicha(duas).map((b) => b.medida)).toEqual([null])
        expect(trechosDoAcumulado([duas], ['Maxim-ar']).map((t) => t.medidas)).toEqual([[]])
    })
    it('a mensagem sem rótulo nenhum não muda: a linha "N x N" continua sendo a única medida', () => {
        expect(trechosDoAcumulado(['1 janela maxim ar 60 x 60'], ['Maxim-ar']).map((t) => t.medidas)).toEqual([[{ largura_mm: 600, altura_mm: 600 }]])
    })
})

describe('A PALAVRA DECIDE ENTRE JANELA E PORTA (dono do produto, 20/11/2026 — revoga a altura de 2,00 m de 19/11/2026); a ordem das medidas', () => {
    it('sem palavra, JANELA — a altura não decide: 2,20 de altura sem "porta" continua janela', () => {
        expect(ABERTURA_SEM_PALAVRA).toBe('janela')
        expect(trechosDoAcumulado(['1,50 x 1,20'], ['Correr'])[0].abertura).toBe('janela')
        expect(trechosDoAcumulado(['2,10 x 2,20'], ['Correr'])[0].abertura).toBe('janela')
        // com duas medidas, ou sem nenhuma (só o tipo), também janela
        expect(trechosDoAcumulado(['de correr 1,50 x 1,20 e 2,10 x 2,20'], ['Correr'])[0].abertura).toBe('janela')
        expect(trechosDoAcumulado(['de correr'], ['Correr'])[0].abertura).toBe('janela')
    })
    it('"porta" escrita é porta-janela, com qualquer altura; "janela" é janela', () => {
        expect(trechosDoAcumulado(['porta 1,80 x 1,40'], ['Correr'])[0].abertura).toBe('porta')
        expect(trechosDoAcumulado(['uma porta de 2,40 de largura por 2,20 de altura'], ['Correr'])[0].abertura).toBe('porta')
        expect(trechosDoAcumulado(['POrta janela de correr - 2,20 x 2,40'], ['Correr'])[0].abertura).toBe('porta')
        expect(trechosDoAcumulado(['janela 2,20 x 2,40'], ['Correr'])[0].abertura).toBe('janela')
    })
    it('a persiana sem palavra de abertura é JANELA de correr, qualquer que seja a altura; com "porta", porta', () => {
        expect(vocabularioDaObra('Persiana - 1,80 x 1,40', ['Correr'])).toBe('Persiana - 1,80 x 1,40 [janela de correr com persiana]')
        expect(vocabularioDaObra('Persiana - 2,20 x 2,40', ['Correr'])).toBe('Persiana - 2,20 x 2,40 [janela de correr com persiana]')
        expect(vocabularioDaObra('Porta com persiana - 2,20 x 2,40', ['Correr'])).toBe('Porta com persiana - 2,20 x 2,40 [de correr com persiana]')
        expect(vocabularioDaObra('Persiana', ['Correr'])).toBe('Persiana [janela de correr com persiana]')
    })
    it('A ALTURA É A SEGUNDA MEDIDA: a proposta trocada volta à ordem escrita; a que está na ordem, ou cujo par foi escrito, fica', () => {
        expect(medidasNaOrdemEscrita({ largura_mm: 1200, altura_mm: 1500 }, ['janela 1,50 x 1,20'])).toEqual({ largura_mm: 1500, altura_mm: 1200 })
        const naOrdem = { largura_mm: 1500, altura_mm: 1200 }
        expect(medidasNaOrdemEscrita(naOrdem, ['janela 1,50 x 1,20'])).toBe(naOrdem)
        const asDuas = { largura_mm: 1200, altura_mm: 1500 }
        expect(medidasNaOrdemEscrita(asDuas, ['1,50 x 1,20', '1,20 x 1,50'])).toBe(asDuas)
        const semLinha = { largura_mm: 1200, altura_mm: 1500 }
        expect(medidasNaOrdemEscrita(semLinha, ['sem medida'])).toBe(semLinha)
    })
})

describe('o giro como se fala na obra (dono do produto, 20/12/2026: "Porta de abrir, ou giro são a mesma")', () => {
    const tipos = ['Porta de giro', 'Portinhola de abrir', 'Janela de correr']
    it('"abrir" é giro, menos na portinhola; o giro sem porta nem janela é porta quando todo giro do motor é de porta', () => {
        expect(giroDaObra('porta de abrir', tipos)).toBe('porta de giro')
        expect(giroDaObra('Hall | abrir', tipos)).toBe('Hall | giro [porta]')
        // o "Abrir" solto (a resposta que fica no histórico) não diz mais a portinhola (21/12/2026)
        expect(giroDaObra('Abrir', tipos)).toBe('giro [porta]')
        expect([...tiposDitos(vocabularioDaObra('Abrir', tipos), tipos)]).toEqual(['Porta de giro'])
        expect(giroDaObra('item 11 é giro', tipos)).toBe('item 11 é giro [porta]')
        expect(giroDaObra('portinhola de abrir', tipos)).toBe('portinhola de abrir')
        expect(giroDaObra('janela de giro', tipos)).toBe('janela de giro')
        expect(giroDaObra('porta de correr', tipos)).toBe('porta de correr')
        // sem giro no motor, nada muda
        expect(giroDaObra('porta de abrir', ['Janela de correr'])).toBe('porta de abrir')
        // com janela de giro no motor, o giro solto não vira porta
        expect(giroDaObra('é giro', ['Porta de giro', 'Janela de giro'])).toBe('é giro')
    })
    it('o tipo dito: "porta de abrir" diz Porta de giro', () => {
        expect([...tiposDitos(vocabularioDaObra('porta de abrir', tipos), tipos)]).toContain('Porta de giro')
    })
})

describe('itensComTipoDito (21/12/2026, o levantamento 43)', () => {
    const tipos = ['Porta de giro', 'Janela de correr', 'Portinhola de abrir']
    it('o item citado com um tipo, ou com a abertura, na linha', () => {
        expect([...itensComTipoDito('item 11 é porta de giro sem travessa', tipos)]).toEqual([11])
        expect([...itensComTipoDito('11 - giro', tipos)]).toEqual([11])
        expect([...itensComTipoDito('item 3: porta\nitem 4 é janela de correr', tipos)]).toEqual([3, 4])
    })
    it('"abrir" é giro: a linha diz o tipo', () => {
        expect([...itensComTipoDito('item 2 é abrir', tipos)]).toEqual([2])
    })
    it('o fechamento, a linha, a série, a travessa e as folhas também redizem o produto', () => {
        for (const t of ['item 5 é lambri', 'item 5 é veneziana', 'item 5 linha 30', 'item 5 série 65', 'item 5 belíssima', 'item 5 com travessa', 'item 5 é 2 folhas']) {
            expect([...itensComTipoDito(t, tipos)]).toEqual([5])
        }
    })
    it('em rajada, a linha que é só o número do item vale para as outras linhas (21/12/2026)', () => {
        const rajada = 'Porta de giro não possui vidro, somente lambri\nitem 11'
        expect([...itensComTipoDito(rajada, tipos)]).toEqual([11])
        expect(linhasDoItem(rajada, 11)).toEqual(['Porta de giro não possui vidro, somente lambri'])
        expect([...itensComTipoDito('o 11\nlambri', tipos)]).toEqual([11])
        expect([...itensComTipoDito('item 11\nbranco', tipos)]).toEqual([])
        expect(linhasDoItem('item 3: porta de giro\nsem travessa', 3)).toEqual(['item 3: porta de giro'])
        // a linha de OUTRO item não entra no item sozinho
        expect(linhasDoItem('item 11\nlambri\nitem 3: porta de correr', 11)).toEqual(['lambri'])
    })
    it('a linha sem número, ou sem tipo nem abertura, não cita', () => {
        expect([...itensComTipoDito('porta de giro sem travessa', tipos)]).toEqual([])
        expect([...itensComTipoDito('item 2 é branco', tipos)]).toEqual([])
        expect([...itensComTipoDito('2 folhas', tipos)]).toEqual([])
    })
})

describe('o lambri é fechamento, não tipo (21/12/2026, o item 11 do levantamento 43)', () => {
    const tipos = ['Porta de giro', 'Revestimento lambri', 'Janela veneziana']
    it('"lambri" sozinho não diz o tipo Revestimento lambri; "revestimento" diz', () => {
        expect([...tiposDitos('lambri sem travessa', tipos)]).toEqual([])
        expect([...tiposDitos('porta de giro com lambri', tipos)]).toEqual(['Porta de giro'])
        expect([...tiposDitos('revestimento lambri', tipos)]).toEqual(['Revestimento lambri'])
        expect([...tiposDitos('revestimento', tipos)]).toEqual(['Revestimento lambri'])
    })
    it('o tipo que é SÓ "Lambri" continua dito pelo lambri', () => {
        expect([...tiposDitos('lambri', ['Lambri', 'Porta de giro'])]).toEqual(['Lambri'])
    })
    it('a regra é só do lambri: "veneziana" continua dizendo o tipo', () => {
        expect([...tiposDitos('veneziana', tipos)]).toEqual(['Janela veneziana'])
    })
})


describe('a correção numa linha só, frase a frase (21/12/2026, o item 11 do caso 07)', () => {
    const { itensComTipoDito: itens, linhasDoItem: doItem } = jest.requireActual('@/lib/atendimentos-ia/tipologias-candidatas') as typeof import('@/lib/atendimentos-ia/tipologias-candidatas')
    const R = 'Série 40, exceto item 5 e 10 que serão 65. Itens 1 a 3 com persiana integrada simples. Item 3 pode passar do limite, autorizo. Item 4 é maxim-ar com fixo inferior. Item 10 é janela. Item 11 é pivotante com puxador de 1000 mm.'
    const TIPOS = ['correr', 'abrir', 'pivotante', 'maxim-ar', 'fixo', 'oscilo-batente']
    it('o item 11 e o 4, ditos em frases da mesma linha, são reditos', () => {
        const r = itens(R, TIPOS)
        expect(r.has(11)).toBe(true)
        expect(r.has(4)).toBe(true)
        expect(r.has(10)).toBe(true)
    })
    it('a linha do item é só a frase dele', () => {
        expect(doItem(R, 11)).toEqual(['Item 11 é pivotante com puxador de 1000 mm.'])
        expect(doItem(R, 4)).toEqual(['Item 4 é maxim-ar com fixo inferior.'])
    })
})

describe('a leitura da ficha de 22/12/2026 (o levantamento 43 de novo): "M/F" é fixo embaixo; pivotante é porta', () => {
    const { vocabularioDaObra: voc, palavrasDeAbertura: pa } = jest.requireActual('@/lib/atendimentos-ia/tipologias-candidatas') as typeof import('@/lib/atendimentos-ia/tipologias-candidatas')
    const TIPOS = ['Janela de correr', 'Porta de giro', 'Porta pivotante', 'Maxim-ar', 'Fixo']
    it('"seta, M/F" ganha o fixo embaixo', () => {
        expect(voc('4) 2 | 750 x 2350 mm | Estar | Maxim ar (X) | seta, M/F | 6T', TIPOS)).toMatch(/fixo embaixo/)
    })
    it('"pivotante" sem porta nem janela é porta', () => {
        expect([...pa(voc('11) 1 | 1000 x 2300 mm | Hall | pivotante | + puxador 1000 mm', TIPOS))]).toEqual(['porta'])
    })
    it('o contraste: a janela dita não vira porta', () => {
        expect([...pa(voc('janela de correr 1500 x 1200', TIPOS))]).toEqual(['janela'])
        // a linha que já diz a abertura não ganha outra (a pivotante dita "janela" fica como foi dita, e a pergunta decide)
        expect([...pa(voc('janela pivotante 1000 x 1200', TIPOS))]).toEqual(['janela'])
    })
})
