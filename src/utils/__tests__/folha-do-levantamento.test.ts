/**
 * @jest-environment node
 *
 * A FOLHA DO LEVANTAMENTO (`folha-do-levantamento.ts`) — o arquivo A4 que o agente envia. Isolado do WhatsApp: os dados entram prontos, o PDF sai.
 * Especificação normativa do dono do produto, 06/11/2026 (no cabeçalho do módulo); o desenho, decidido em 06/11/2026: "Contorno + folhas da descrição",
 * os módulos "N"/"V" pelas variáveis respondidas, a bandeira e o peitoril na altura dita, e nada inventado.
 *
 * O exemplo renderizado mora em `docs/levantamento/` e é conferido aqui byte a byte. Para regravá-lo depois de uma mudança de propósito:
 *   ATUALIZAR_EXEMPLO_DA_FOLHA=1 npx jest src/utils/__tests__/folha-do-levantamento.test.ts
 */
import { readFileSync, writeFileSync } from 'fs'
import { jsPDF } from 'jspdf'
import { join } from 'path'
import {
    ALTURA_DA_FAIXA, ALTURA_DA_LINHA_DO_ITEM, COLUNAS, PX_DO_MOCKUP, FOLHA, caixaDaFigura, caixaDaImagem, ESCALA_DA_FIGURA, conferirFolha, linhasDoNome, nomeDaTipologiaNaFaixa, dataCurta, desenhoDaTipologia, gerarFolhaDoLevantamento, linhaDasVariaveis, linhaDosAmbientes,
    linhaDeIdentificacao, nomeDoArquivo, paginar, percentual, planoDaFolha, tracosDoDesenho, variavelNaFolha, ROTULO_DO_CONSIDERADO,
    type AlturasDaFolha, type DadosDaFolha, type ItemDaFolha, type VariavelDita, linhasDoItem, ROTULO_DA_LINHA_E_SERIE, ROTULO_DOS_AMBIENTES,
} from '@/lib/atendimentos-ia/folha-do-levantamento'
import { FOLHA_DE_EXEMPLO, ITENS_DE_EXEMPLO } from './fixtures/folha-de-exemplo'
import { descricaoParaOVendedor } from '@/lib/atendimentos-ia/descricao-para-o-vendedor'
import { linhaESerieNaFolha } from '@/lib/atendimentos-ia/arquivo-do-levantamento'
import DESCRICOES from './fixtures/descricoes-do-motor-wolff.json'

const EXEMPLO = join(process.cwd(), 'docs/levantamento/exemplo-levantamento.pdf')
const BANDEIRA = 'ALTURA DA BANDEIRA'
const PEITORIL = 'ALTURA DO PEITORIL'
const dita = (variavel: string, descricao: string, valor: number, semPadrao = true): VariavelDita => ({ variavel, descricao, valor, semPadrao })
const descricaoDe = (t: string) => (DESCRICOES as Array<[string, string]>).find(([c]) => c === t)![1]
const item = (o: Partial<ItemDaFolha> = {}): ItemDaFolha => ({
    ordem: 1, tipologia: 'DP-02', descricao: descricaoDe('DP-02'), nome: 'Janela de correr 02 folhas móveis', linha: 'PVC WOLFF EUROPA 42', quantidade: 1, largura_mm: 1500, altura_mm: 1200,
    variaveis: [], considerado: null, perfilEAcessorio: 'Branco / padrão', vidro: '4 mm', ambientes: null, obs: null, figura: null, semFigura: null, ...o,
})
const dados = (o: Partial<DadosDaFolha> = {}): DadosDaFolha => ({ ...FOLHA_DE_EXEMPLO, ...o })
/** O texto do PDF (jsPDF sem compressão escreve o texto em Latin-1 nos fluxos de conteúdo). */
const textoDoPdf = (pdf: Uint8Array) => Buffer.from(pdf).toString('latin1')

describe('(I) o desenho da tipologia — contorno + folhas da descrição, módulos e faixas pelas variáveis respondidas, nada inventado', () => {
    it('DP-02 (02 folhas, n_vidros = 1 no motor): duas colunas, sem faixa — as folhas vêm da descrição, nunca do n_vidros', () => {
        expect(desenhoDaTipologia(item())).toEqual({ largura_mm: 1500, altura_mm: 1200, colunas: 2, linhas: null, bandeira_mm: null, peitoril_mm: null })
    })

    it('DP-04 com a AF respondida: a faixa da bandeira na altura dita; sem a AF, nenhuma faixa (a descrição diz QUE existe, a variável diz QUANTO)', () => {
        const dp04 = { descricao: descricaoDe('DP-04'), largura_mm: 2000, altura_mm: 1600 }
        expect(desenhoDaTipologia({ ...dp04, variaveis: [dita('AF', BANDEIRA, 400)] })).toMatchObject({ colunas: 2, bandeira_mm: 400, peitoril_mm: null })
        expect(desenhoDaTipologia({ ...dp04, variaveis: [] })).toMatchObject({ colunas: 2, bandeira_mm: null, peitoril_mm: null })
    })

    it('DP-129 ("N" módulos) com N respondida: N colunas e a bandeira; sem N, só o contorno e a bandeira — nunca um número chutado', () => {
        const dp129 = { descricao: descricaoDe('DP-129'), largura_mm: 1800, altura_mm: 900 }
        expect(desenhoDaTipologia({ ...dp129, variaveis: [dita('N', 'QUANTIDADE DE MÓDULOS HORIZONTAIS', 3, false), dita('AF', BANDEIRA, 300)] }))
            .toEqual({ largura_mm: 1800, altura_mm: 900, colunas: 3, linhas: null, bandeira_mm: 300, peitoril_mm: null })
        expect(desenhoDaTipologia({ ...dp129, variaveis: [dita('AF', BANDEIRA, 300)] })).toMatchObject({ colunas: null, linhas: null, bandeira_mm: 300 })
        // zero não é resposta: só o contorno
        expect(desenhoDaTipologia({ ...dp129, variaveis: [dita('N', 'QUANTIDADE DE MÓDULOS HORIZONTAIS', 0, false), dita('AF', BANDEIRA, 300)] })).toMatchObject({ colunas: null })
    })

    it('o número fixo da descrição vale como está; a letra entre aspas é o código da variável ("V" → V)', () => {
        const dp133 = { descricao: descricaoDe('DP-133'), largura_mm: 900, altura_mm: 1800 }
        expect(desenhoDaTipologia({ ...dp133, variaveis: [dita('V', 'QUANTIDADE DE MÓDULOS VERTICAIS', 3, false)] })).toMatchObject({ colunas: 1, linhas: 3 })
        expect(desenhoDaTipologia({ ...dp133, variaveis: [dita('N', 'QUANTIDADE DE MÓDULOS HORIZONTAIS', 3, false)] })).toMatchObject({ colunas: 1, linhas: null })
        const dp138 = { descricao: descricaoDe('DP-138'), largura_mm: 1800, altura_mm: 1800 }
        expect(desenhoDaTipologia({ ...dp138, variaveis: [] })).toMatchObject({ colunas: null, linhas: 3 })
        const dp146 = { descricao: descricaoDe('DP-146'), largura_mm: 1800, altura_mm: 1800 }
        expect(desenhoDaTipologia({ ...dp146, variaveis: [dita('N', 'QUANTIDADE DE MÓDULOS HZ', 2, false)] })).toMatchObject({ colunas: 2, linhas: 2 })
    })

    it('uma descrição sem folhas nem módulos, e sem variável que os dê: só o contorno proporcional, nenhuma divisão', () => {
        const d = desenhoDaTipologia({ descricao: 'VITRÔ BASCULANTE | LINHA X', largura_mm: 600, altura_mm: 400, variaveis: [dita('N', 'QUANTIDADE', 3, false)] })
        expect(d).toEqual({ largura_mm: 600, altura_mm: 400, colunas: null, linhas: null, bandeira_mm: null, peitoril_mm: null })
        expect(tracosDoDesenho(d, { x: 0, y: 0, w: 28, h: 24 }).divisoes).toEqual([])
    })

    it('a mesma sigla muda de sentido: a AF "altura do peitoril" da DP-05 é peitoril, e a variável de bandeira sem BANDEIRA na descrição não desenha', () => {
        expect(desenhoDaTipologia({ descricao: descricaoDe('DP-05'), largura_mm: 1200, altura_mm: 1500, variaveis: [dita('AF', PEITORIL, 500)] }))
            .toMatchObject({ bandeira_mm: null, peitoril_mm: 500 })
        expect(desenhoDaTipologia({ descricao: descricaoDe('DP-02'), largura_mm: 1200, altura_mm: 1500, variaveis: [dita('AF', BANDEIRA, 500)] }))
            .toMatchObject({ bandeira_mm: null, peitoril_mm: null })
        expect(desenhoDaTipologia({ descricao: descricaoDe('DP-06'), largura_mm: 1200, altura_mm: 2000, variaveis: [dita('B', BANDEIRA, 300), dita('P', PEITORIL, 600)] }))
            .toMatchObject({ bandeira_mm: 300, peitoril_mm: 600 })
    })

    it('a medição do dono do produto sobre as 164 descrições do motor: 141 com folhas, 26 com BANDEIRA, 19 com PEITORIL, 15 com número de módulos e 8 só com "N"/"V"', () => {
        const ds = (DESCRICOES as Array<[string, string]>).map(([, d]) => d)
        expect(ds).toHaveLength(164)
        const comFolhas = ds.filter((d) => desenhoDaTipologia({ descricao: d, largura_mm: 1000, altura_mm: 1000, variaveis: [] }).colunas !== null && /FOLHA/.test(d))
        expect(comFolhas).toHaveLength(141)
        expect(ds.filter((d) => /\bBANDEIRA\b/.test(d))).toHaveLength(26)
        expect(ds.filter((d) => /\bPEITORIL\b/.test(d))).toHaveLength(19)
        const modulos = ds.filter((d) => !/FOLHA/.test(d))
        const fixo = (d: string) => { const x = desenhoDaTipologia({ descricao: d, largura_mm: 1000, altura_mm: 1000, variaveis: [] }); return x.colunas !== null || x.linhas !== null }
        expect(modulos.filter(fixo)).toHaveLength(15)
        expect(modulos.filter((d) => !fixo(d))).toHaveLength(8)
        // as 8: nenhuma divisão sem a variável respondida, e todas as divisões com N e V respondidos
        const nv = [dita('N', 'N', 2, false), dita('V', 'V', 2, false)]
        for (const d of modulos.filter((x) => !fixo(x))) {
            const x = desenhoDaTipologia({ descricao: d, largura_mm: 1000, altura_mm: 1000, variaveis: nv })
            expect(x.colunas === 2 || x.linhas === 2).toBe(true)
        }
    })

    it('a proporção é a real: a porta é estreita e alta, o maxim-ar é deitado, e a faixa da bandeira fica na altura proporcional à dita', () => {
        const caixa = { x: 10, y: 20, w: 28, h: 24 }
        const porta = tracosDoDesenho(desenhoDaTipologia({ descricao: descricaoDe('DP-165'), largura_mm: 900, altura_mm: 2100, variaveis: [] }), caixa)
        expect(porta.contorno.w / porta.contorno.h).toBeCloseTo(900 / 2100, 6)
        expect(porta.contorno.h).toBeCloseTo(24, 6)
        const maxim = tracosDoDesenho(desenhoDaTipologia({ descricao: descricaoDe('DP-129'), largura_mm: 1800, altura_mm: 900, variaveis: [dita('N', 'N', 3, false), dita('AF', BANDEIRA, 300)] }), caixa)
        expect(maxim.contorno.w / maxim.contorno.h).toBeCloseTo(2, 6)
        expect(maxim.contorno.w).toBeCloseTo(28, 6)
        const [bandeira, ...verticais] = maxim.divisoes
        expect(bandeira[1] - maxim.contorno.y).toBeCloseTo(maxim.contorno.h * (300 / 900), 6)
        expect(verticais).toHaveLength(2)
        // as folhas dividem só o que fica abaixo da bandeira
        for (const [x1, y1, x2, y2] of verticais) { expect(x1).toBeCloseTo(x2, 6); expect(y1).toBeCloseTo(bandeira[1], 6); expect(y2).toBeCloseTo(maxim.contorno.y + maxim.contorno.h, 6) }
        expect(verticais.map(([x]) => x - maxim.contorno.x)).toEqual([maxim.contorno.w / 3, (2 * maxim.contorno.w) / 3].map((v) => expect.closeTo(v, 6)))
    })
})

describe('(II) a conferência antes de produzir — recusa nomeada, nunca uma folha aproximada', () => {
    it('o exemplo passa sem recusa', () => {
        expect(conferirFolha(FOLHA_DE_EXEMPLO)).toEqual([])
    })

    it('a soma dos ambientes não fecha com a quantidade do item: recusa nomeando o item, os ambientes, a soma e a quantidade', () => {
        const d = dados({ itens: [item({ quantidade: 4, ambientes: [{ ambiente: 'Cozinha', quantidade: 1 }, { ambiente: 'Sala', quantidade: 2 }] })] })
        expect(conferirFolha(d)).toEqual(['Item 1: a soma dos ambientes (Cozinha 1 · Sala 2 = 3) não fecha com a quantidade do item (4). Corrija os ambientes ou a quantidade.'])
        const r = gerarFolhaDoLevantamento(d)
        expect(r.ok).toBe(false)
        const fecha = dados({ itens: [item({ quantidade: 3, ambientes: [{ ambiente: 'Cozinha', quantidade: 1 }, { ambiente: 'Sala', quantidade: 2 }] })] })
        expect(conferirFolha(fecha)).toEqual([])
    })

    /** A ETAPA 1 (dono do produto, 16/12/2026): o arquivo para conferir antes do "sim" não sofre critério — só quantidade e medidas. */
    it('paraConferir: sem tipologia, sem vendedor, sem condições e com a soma dos ambientes errada, a folha SAI; sem medida, não', () => {
        const d = dados({ itens: [item({ tipologia: '', quantidade: 4, ambientes: [{ ambiente: 'Sala', quantidade: 1 }] })] })
        const semCondicoes: typeof d = { ...d, condicoes: { ...d.condicoes, vendedor: null as string | null, comissaoPercentual: null as number | null, comissaoModo: null, rtPercentual: null as number | null, lucroPercentual: null as number | null } }
        expect(conferirFolha(semCondicoes).length).toBeGreaterThan(0)
        expect(conferirFolha(semCondicoes, true)).toEqual([])
        expect(gerarFolhaDoLevantamento(semCondicoes, true).ok).toBe(true)
        expect(conferirFolha(dados({ itens: [item({ tipologia: '', largura_mm: 0 })] }), true)).toEqual(['Item 1: falta a largura.'])
    })

    it('ambientes não informados não são recusa: a linha sai em branco (nunca um ambiente padrão)', () => {
        expect(conferirFolha(dados({ itens: [item({ ambientes: null })] }))).toEqual([])
        expect(linhaDosAmbientes(item({ ambientes: null }))).toBe('')
        expect(conferirFolha(dados({ itens: [item({ quantidade: 2, ambientes: [{ ambiente: 'Sala', quantidade: 0 }, { ambiente: 'Sala 2', quantidade: 2 }] })] })))
            .toEqual(['Item 1: todo ambiente precisa de nome e de quantidade inteira maior que zero.'])
    })

    it('os percentuais e o modo faltando são recusa que os nomeia; o responsável pela RT em branco NÃO é recusa', () => {
        const d = dados({ condicoes: { vendedor: 'V', comissaoPercentual: null, comissaoModo: null, rtResponsavel: null, rtPercentual: null, lucroPercentual: null } })
        expect(conferirFolha(d)).toEqual(['Faltam, nas condições comerciais: a comissão (%), o modo da comissão, a reserva técnica (%), o lucro projetado (%).'])
        expect(conferirFolha(dados({ condicoes: { ...FOLHA_DE_EXEMPLO.condicoes, rtResponsavel: null } }))).toEqual([])
        expect(conferirFolha(dados({ condicoes: { ...FOLHA_DE_EXEMPLO.condicoes, comissaoPercentual: 0, rtPercentual: 0, lucroPercentual: 0 } }))).toEqual([])
        expect(conferirFolha(dados({ condicoes: { ...FOLHA_DE_EXEMPLO.condicoes, lucroPercentual: 100.5 } }))).toEqual(['Faltam, nas condições comerciais: o lucro projetado (%).'])
        expect(conferirFolha(dados({ condicoes: { ...FOLHA_DE_EXEMPLO.condicoes, rtPercentual: -1 } }))).toEqual(['Faltam, nas condições comerciais: a reserva técnica (%).'])
        expect(conferirFolha(dados({ condicoes: { ...FOLHA_DE_EXEMPLO.condicoes, comissaoPercentual: 100 } }))).toEqual([])
        expect(conferirFolha(dados({ condicoes: { ...FOLHA_DE_EXEMPLO.condicoes, vendedor: null } }))).toEqual(['Falta o vendedor do levantamento.'])
    })

    it('valor em reais nunca entra: o símbolo em qualquer texto é recusa nomeando onde; "Av. Real" e "mil" não são dinheiro', () => {
        expect(conferirFolha(dados({ itens: [item({ obs: 'cliente pagou R$ 500 de sinal' })] })))
            .toEqual(['Item 1, a obs traz valor em dinheiro ("cliente pagou R$ 500 de sinal"), e o levantamento nunca traz valor em reais.'])
        expect(conferirFolha(dados({ cliente: { ...FOLHA_DE_EXEMPLO.cliente, endereco: 'Av. Real, mil e cem' } }))).toEqual([])
        expect(conferirFolha(dados({ preDefinicoes: [{ rotulo: 'Vedação', valor: 'r$ 10' }] }))).toHaveLength(1)
    })

    it('a bandeira e o peitoril que não cabem na altura do item são recusa (o desenho nunca sai errado)', () => {
        const d = dados({ itens: [item({ tipologia: 'DP-06', descricao: descricaoDe('DP-06'), altura_mm: 900, variaveis: [dita('B', BANDEIRA, 400), dita('P', PEITORIL, 500)] })] })
        expect(conferirFolha(d)).toEqual(['Item 1: a bandeira (400 mm) e o peitoril (500 mm) não cabem na altura do item (900 mm).'])
        const so = dados({ itens: [item({ tipologia: 'DP-04', descricao: descricaoDe('DP-04'), altura_mm: 400, variaveis: [dita('AF', BANDEIRA, 400)] })] })
        expect(conferirFolha(so)).toEqual(['Item 1: a bandeira (400 mm) não cabe na altura do item (400 mm).'])
    })

    it('o item sem medida, sem quantidade ou sem tipologia, e o levantamento sem item, são recusas', () => {
        expect(conferirFolha(dados({ itens: [item({ largura_mm: 0, quantidade: 1.5 })] }))).toEqual(['Item 1: falta a quantidade, a largura.'])
        expect(conferirFolha(dados({ itens: [] }))).toEqual(['O levantamento não tem nenhum item.'])
        expect(conferirFolha(dados({ numero: 0 }))).toEqual(['Falta o número do levantamento.'])
        expect(conferirFolha(dados({ cliente: { ...FOLHA_DE_EXEMPLO.cliente, dataEntrega: '2027-02-31' } }))).toEqual(['A data de entrega "2027-02-31" não é uma data.'])
    })
})

describe('(III) a paginação — a folha enche antes de virar, o item não se parte, o rodapé sai inteiro na última', () => {
    const base: AlturasDaFolha = { util: 100, cliente: 20, cabecalhoDasColunas: 5, itens: [], rodape: 30, linhaDeIdentificacao: 0 }

    it('enche antes de virar: em cada virada, o próximo item não cabia no que sobrava', () => {
        const a = { ...base, itens: [30, 30, 30, 30, 30, 30] }
        const r = paginar(a)
        if ('recusa' in r) throw new Error(r.recusa)
        expect(r.paginas.map((p) => p.itens)).toEqual([[0, 1], [2, 3, 4], [5]])
        // a sobra da 1ª era 100 − 20 − 5 − 60 = 15 < 30; a da 2ª, 100 − 5 − 90 = 5 < 30
        let livre = a.util - a.cliente
        for (const p of r.paginas) {
            const usado = p.itens.reduce((s, i) => s + a.itens[i], 0) + (p.itens.length ? a.cabecalhoDasColunas : 0)
            livre -= usado
            const proximo = p.itens.length ? p.itens[p.itens.length - 1] + 1 : null
            if (proximo !== null && proximo < a.itens.length && p !== r.paginas[r.paginas.length - 1]) expect(livre).toBeLessThan(a.itens[proximo])
            livre = a.util
        }
    })

    it('um item nunca começa numa folha e termina na outra: cada item numa folha só, na ordem', () => {
        const r = paginar({ ...base, itens: [40, 55, 10, 70, 25, 25, 25] })
        if ('recusa' in r) throw new Error(r.recusa)
        const todos = r.paginas.flatMap((p) => p.itens)
        expect(todos).toEqual([0, 1, 2, 3, 4, 5, 6])
    })

    it('o rodapé sai inteiro na ÚLTIMA folha: na corrente se cabe; senão, numa folha só dele — e uma vez só', () => {
        const cabe = paginar({ ...base, itens: [20], rodape: 30 })
        if ('recusa' in cabe) throw new Error(cabe.recusa)
        expect(cabe.paginas).toEqual([{ cliente: true, itens: [0], rodape: true }])
        const naoCabe = paginar({ ...base, itens: [20, 20], rodape: 31 })
        if ('recusa' in naoCabe) throw new Error(naoCabe.recusa)
        // 100 − 20 − 5 − 40 = 35 ≥ 31 → cabe; com rodapé 36 não cabe
        expect(naoCabe.paginas.map((p) => p.rodape)).toEqual([true])
        const vira = paginar({ ...base, itens: [20, 20], rodape: 36 })
        if ('recusa' in vira) throw new Error(vira.recusa)
        expect(vira.paginas).toEqual([{ cliente: true, itens: [0, 1], rodape: false }, { cliente: false, itens: [], rodape: true }])
    })

    it('o cliente só na primeira folha; o cabeçalho das colunas conta em toda folha que tem item', () => {
        const r = paginar({ ...base, itens: [70, 70], rodape: 10 })
        if ('recusa' in r) throw new Error(r.recusa)
        // 1ª: 100 − 20 = 80 ≥ 70 + 5; 2ª: o segundo item; sobra 100 − 75 = 25 ≥ 10
        expect(r.paginas).toEqual([{ cliente: true, itens: [0], rodape: false }, { cliente: false, itens: [1], rodape: true }])
        // sem contar o cabeçalho, 76 caberia em 80; com ele (81), não
        const justo = paginar({ ...base, itens: [76], rodape: 10 })
        if ('recusa' in justo) throw new Error(justo.recusa)
        expect(justo.paginas[0].itens).toEqual([])
        expect(justo.paginas[1].itens).toEqual([0])
    })

    it('A LINHA DE IDENTIFICAÇÃO vai com o rodapé, só na ÚLTIMA folha: entra na conta dela, e as outras não a reservam', () => {
        // 100 − 20 − 5 − 40 = 35: o rodapé de 30 cabe sozinho, mas com o pé de 10 (40) vai para uma folha só dele
        const r = paginar({ ...base, itens: [20, 20], rodape: 30, linhaDeIdentificacao: 10 })
        if ('recusa' in r) throw new Error(r.recusa)
        expect(r.paginas).toEqual([{ cliente: true, itens: [0, 1], rodape: false }, { cliente: false, itens: [], rodape: true }])
        // e uma folha que não é a última usa o espaço todo, sem reservar o pé: 75 de itens cabem nos 75 livres
        const cheia = paginar({ ...base, itens: [75, 10], rodape: 30, linhaDeIdentificacao: 10 })
        if ('recusa' in cheia) throw new Error(cheia.recusa)
        expect(cheia.paginas[0].itens).toEqual([0])
        expect(paginar({ ...base, itens: [10], rodape: 95, linhaDeIdentificacao: 10 })).toEqual({ recusa: 'O rodapé não cabe numa folha inteira.' })
    })

    it('o que não cabe numa folha inteira é recusa, nunca partido', () => {
        expect(paginar({ ...base, itens: [96] })).toEqual({ recusa: 'O item 1 não cabe numa folha inteira.' })
        expect(paginar({ ...base, itens: [10], rodape: 101 })).toEqual({ recusa: 'O rodapé não cabe numa folha inteira.' })
    })

    it('com as medidas reais do desenho: 40 itens dão várias folhas, o rodapé só na última, e nenhuma folha passa do espaço útil', () => {
        const muitos = Array.from({ length: 40 }, (_, k) => ({ ...ITENS_DE_EXEMPLO[k % ITENS_DE_EXEMPLO.length], ordem: k + 1 }))
        const p = planoDaFolha(dados({ itens: muitos }))
        if ('recusa' in p) throw new Error(p.recusa)
        expect(p.paginas.length).toBeGreaterThan(3)
        expect(p.paginas.filter((x) => x.rodape)).toHaveLength(1)
        expect(p.paginas[p.paginas.length - 1].rodape).toBe(true)
        expect(p.paginas.filter((x) => x.cliente)).toHaveLength(1)
        for (const [k, pg] of p.paginas.entries()) {
            const usado = (pg.cliente ? p.alturas.cliente : 0) + (pg.itens.length ? p.alturas.cabecalhoDasColunas : 0)
                + pg.itens.reduce((s, i) => s + p.alturas.itens[i], 0) + (pg.rodape ? p.alturas.rodape + p.alturas.linhaDeIdentificacao : 0)
            expect(usado).toBeLessThanOrEqual(p.alturas.util + 1e-9)
            // enche antes de virar: o primeiro item da folha seguinte não cabia nesta
            const seguinte = p.paginas[k + 1]
            if (seguinte && seguinte.itens.length) expect(usado + p.alturas.itens[seguinte.itens[0]] + (pg.itens.length ? 0 : p.alturas.cabecalhoDasColunas)).toBeGreaterThan(p.alturas.util)
        }
        // toda faixa de item tem a mesma altura, qualquer que seja a tipologia: a diferença entre os itens é só das linhas de baixo
        expect(Object.values(COLUNAS).reduce((s, w) => s + w, 0)).toBeCloseTo(FOLHA.largura - 2 * FOLHA.margem, 9)
    })
})

describe('(III-b) A DENSIDADE DO MOCKUP (dono do produto, 07/11/2026): 794 px = 210 mm', () => {
    // cada item é uma CÉLULA fechada, com 2,5 mm de respiro até a próxima (dono do produto, 07/11/2026)
    const ESPACO_ENTRE_ITENS = 2.5
    const plano = (itens: ItemDaFolha[]) => {
        const p = planoDaFolha(dados({ itens }))
        if ('recusa' in p) throw new Error(p.recusa)
        return p
    }
    const sem = item({ variaveis: [], ambientes: null, obs: null })
    const com = item({ variaveis: [dita('AF', BANDEIRA, 400)], ambientes: null, obs: null })

    it('A CONTA DA FOLHA (07/11/2026): corpo de 263 mm, cliente 27,4 + 4 de respiro, títulos da tabela 4,5, pé de 10 só na última', () => {
        const p = plano([sem])
        expect(p.alturas.util).toBeCloseTo(297 - 10 - 10 - 14, 9)
        expect(p.alturas.cliente).toBeCloseTo(27.4 + 4, 9)
        expect(p.alturas.cabecalhoDasColunas).toBe(4.5)
        expect(p.alturas.linhaDeIdentificacao).toBe(10)
    })

    it('o valor do cliente que não cabe na linha cresce, nunca é cortado: o endereço longo inteiro no PDF', () => {
        const endereco = 'Estrada Municipal da Linha Brasil, sem número, lote 14 da gleba norte, entrada pelo portão azul depois da ponte de ferro e do galpão da cooperativa, segunda casa à esquerda, Bairro Industrial, Montenegro/RS'
        const curto = plano([sem]).alturas.cliente
        const d = dados({ itens: [sem], cliente: { ...FOLHA_DE_EXEMPLO.cliente, endereco } })
        const p = planoDaFolha(d)
        if ('recusa' in p) throw new Error(p.recusa)
        expect(p.alturas.cliente).toBeGreaterThan(curto + 3)
        const r = gerarFolhaDoLevantamento(d)
        if ('recusas' in r) throw new Error(r.recusas.join(' '))
        const desenhado = [...textoDoPdf(r.pdf).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1]).join(' ')
        for (const palavra of ['Estrada', 'gleba', 'ponte', 'Industrial,', 'Montenegro/RS']) expect(desenhado).toContain(palavra)
    })

    it('A CAPACIDADE com o respiro de volta: 8 itens sem VARIÁVEIS na folha 1 e 9 nas seguintes; com VARIÁVEIS, 7 e 8', () => {
        const contar = (base: ItemDaFolha) => plano(Array.from({ length: 40 }, (_, k) => ({ ...base, ordem: k + 1 }))).paginas.map((pg) => pg.itens.length)
        const semVar = contar(sem)
        expect(semVar.slice(0, 3)).toEqual([8, 9, 9])
        const comVar = contar(com)
        expect(comVar.slice(0, 3)).toEqual([7, 8, 8])
    })

    it('A CÉLULA DO ITEM, lida no PDF: borda externa preta de 0,5 pt contornando o item inteiro, uma por item; as internas cinza claro de 0,25 pt; nenhum fundo no item', () => {
        const d = dados({ itens: ITENS_DE_EXEMPLO })
        const r = gerarFolhaDoLevantamento(d)
        if ('recusas' in r) throw new Error(r.recusas.join(' '))
        const p = plano(ITENS_DE_EXEMPLO)
        // percorre o fluxo guardando a cor (G) e a espessura (w) do traço em vigor a cada retângulo traçado
        const fluxo = textoDoPdf(r.pdf)
        let cor = '', largura = ''
        const retangulos: Array<{ cor: string; largura: string; w: number; h: number }> = []
        for (const m of fluxo.matchAll(/([\d.]+) G\n|([\d.]+) w\n|([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) re\nS\n/g)) {
            if (m[1] !== undefined) cor = m[1]
            else if (m[2] !== undefined) largura = m[2]
            else retangulos.push({ cor, largura, w: Number(m[5]), h: Math.abs(Number(m[6])) })
        }
        const mmEmPt = 72 / 25.4
        const externas = retangulos.filter((x) => x.cor === '0.' && x.largura === '0.5')
        expect(externas).toHaveLength(ITENS_DE_EXEMPLO.length)
        // cada uma contorna o item INTEIRO: a largura do conteúdo e a altura do item (a faixa e as linhas auxiliares, sem o respiro)
        externas.forEach((x, k) => {
            expect(x.w / mmEmPt).toBeCloseTo(FOLHA.largura - 2 * FOLHA.margem, 3)
            expect(x.h / mmEmPt).toBeCloseTo(p.alturas.itens[k] - ESPACO_ENTRE_ITENS, 3)
        })
        // as internas: cinza claro (200/255) e 0,25 pt — e nenhum outro traço de célula dentro do item
        const internas = retangulos.filter((x) => x.cor === '0.78' && x.largura === '0.25')
        // por item: Fig. + 4 colunas da faixa + PERFIL + VIDRO + AMBIENTES + OBS, a CONSIDERADO quando há tipologia (11/11/2026), e VARIÁVEIS quando há
        // (16/12/2026: a linha dos AMBIENTES virou duas células, LINHA: | AMBIENTES:)
        const esperadas = ITENS_DE_EXEMPLO.reduce((s, i) => s + 10 + (i.considerado ? 1 : 0) + (i.variaveis.some((v) => v.semPadrao) ? 1 : 0), 0)
        expect(internas).toHaveLength(esperadas)
        // sem fundo nas células: o único preenchimento é o da faixa de títulos da tabela, um por folha com itens
        expect(fluxo.match(/ re\nf\n/g)?.length).toBe(p.paginas.filter((pg) => pg.itens.length).length)
    })

    describe('O RODAPÉ ANCORADO NO PÉ da última folha (dono do produto, 07/11/2026): desenhado de baixo para cima, o espaço livre ENTRE o último item e ele', () => {
        const mmEmPt = 72 / 25.4
        const PE = FOLHA.altura - FOLHA.margem - 10 // onde o rodapé termina: a linha de identificação ocupa os 10 mm de baixo
        const gerar = (d: DadosDaFolha) => {
            const r = gerarFolhaDoLevantamento(d)
            if ('recusas' in r) throw new Error(r.recusas.join(' '))
            return textoDoPdf(r.pdf)
        }
        /** A base do rodapé, em mm do topo da folha: a do retângulo "conferido e confirmado por", o último que o rodapé desenha. */
        const baseDoRodape = (fluxo: string) => {
            const antes = fluxo.slice(0, fluxo.indexOf('(CONFERIDO E CONFIRMADO POR)'))
            const m = [...antes.matchAll(/([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) re\nS\n/g)].pop()!
            return FOLHA.altura - (Number(m[2]) + Number(m[4])) / mmEmPt
        }
        /** A linha de base de um texto desenhado, em mm do topo da folha. */
        const linhaDoTexto = (fluxo: string, texto: string) => {
            const antes = fluxo.slice(0, fluxo.indexOf(`(${texto}) Tj`))
            const m = [...antes.matchAll(/([\d.-]+) ([\d.-]+) Td\n/g)].pop()!
            return FOLHA.altura - Number(m[2]) / mmEmPt
        }
        /** A base das bordas externas dos itens (preta, 0,5 pt), em mm do topo, na ordem do fluxo. */
        const basesDosItens = (fluxo: string) => {
            let cor = '', largura = ''
            const bases: number[] = []
            for (const m of fluxo.matchAll(/([\d.]+) G\n|([\d.]+) w\n|([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+) re\nS\n/g)) {
                if (m[1] !== undefined) cor = m[1]
                else if (m[2] !== undefined) largura = m[2]
                else if (cor === '0.' && largura === '0.5') bases.push(FOLHA.altura - (Number(m[4]) + Number(m[6])) / mmEmPt)
            }
            return bases
        }

        it('com um item na mesma folha: o rodapé termina no pé (a 10 mm da margem, onde começa a linha de identificação), o item fica no topo, o branco no meio', () => {
            const d = dados({ itens: [sem] })
            const p = plano([sem])
            expect(p.paginas).toEqual([{ cliente: true, itens: [0], rodape: true }])
            const fluxo = gerar(d)
            expect(baseDoRodape(fluxo)).toBeCloseTo(PE, 3)
            // o rodapé começa onde a altura dele, medida pela paginação, manda: de baixo para cima
            expect(linhaDoTexto(fluxo, 'PRÉ-DEFINIÇÕES CONSIDERADAS')).toBeCloseTo(PE - p.alturas.rodape + 3 + 2, 3)
            // o item continua no topo: logo depois do cliente e dos títulos da tabela
            const [fimDoItem] = basesDosItens(fluxo)
            expect(fimDoItem).toBeCloseTo(FOLHA.margem + 14 + p.alturas.cliente + p.alturas.cabecalhoDasColunas + p.alturas.itens[0] - ESPACO_ENTRE_ITENS, 3)
            // e o espaço livre fica ENTRE o item e o rodapé — tudo o que sobra da folha
            const livre = p.alturas.util - p.alturas.cliente - p.alturas.cabecalhoDasColunas - p.alturas.itens[0] - p.alturas.rodape - p.alturas.linhaDeIdentificacao
            expect(livre).toBeGreaterThan(100)
            expect((PE - p.alturas.rodape) - (fimDoItem + ESPACO_ENTRE_ITENS)).toBeCloseTo(livre, 3)
        })

        it('o rodapé termina no mesmo ponto com 1 ou 3 itens: não sobe atrás do último item', () => {
            const um = gerar(dados({ itens: [sem] }))
            const tres = gerar(dados({ itens: [1, 2, 3].map((ordem) => ({ ...sem, ordem })) }))
            expect(baseDoRodape(tres)).toBeCloseTo(baseDoRodape(um), 3)
            expect(linhaDoTexto(tres, 'CONDIÇÕES COMERCIAIS')).toBeCloseTo(linhaDoTexto(um, 'CONDIÇÕES COMERCIAIS'), 3)
            expect(basesDosItens(tres)).toHaveLength(3)
        })

        it('no exemplo, o rodapé no pé da folha 2, não no topo dela — com a linha CONSIDERADO (11/11/2026) o sétimo item desce para a folha 2', () => {
            const p = plano(ITENS_DE_EXEMPLO)
            expect(p.paginas.map((pg) => [pg.itens.length, pg.rodape])).toEqual([[6, false], [1, true]])
            const fluxo = gerar(dados({ itens: ITENS_DE_EXEMPLO }))
            expect(baseDoRodape(fluxo)).toBeCloseTo(PE, 3)
            expect(linhaDoTexto(fluxo, 'PRÉ-DEFINIÇÕES CONSIDERADAS')).toBeGreaterThan(FOLHA.altura / 2)
            // a linha de identificação abaixo do rodapé, sem encostar nele
            expect(linhaDoTexto(fluxo, linhaDeIdentificacao(dados({ itens: ITENS_DE_EXEMPLO })))).toBeGreaterThan(PE)
        })
    })

    it('O PADRÃO APARECE NA FOLHA (dono do produto, 11/11/2026): a linha CONSIDERADO diz o que a esquadria é, antes de PERFIL / ACESSÓRIO — e sem tipologia ela não existe', () => {
        const comPadrao = item({ considerado: 'correr, 2 folhas' })
        const desenhado = (i: ItemDaFolha) => {
            const r = gerarFolhaDoLevantamento(dados({ itens: [i] }))
            if (!('pdf' in r)) throw new Error('recusou')
            return [...textoDoPdf(r.pdf).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1])
        }
        const textos = desenhado(comPadrao)
        expect(textos).toContain(ROTULO_DO_CONSIDERADO)
        expect(textos.join(' ')).toContain('correr, 2 folhas')
        // ausência não se escreve (dono do produto, 25/11/2026, pedido 0025): o que a esquadria não tem não aparece na folha
        expect(textos.join(' ')).not.toMatch(/sem (persiana|bandeira|peitoril)/)
        // a primeira linha auxiliar: desenhada antes de PERFIL / ACESSÓRIO
        expect(textos.indexOf(ROTULO_DO_CONSIDERADO)).toBeLessThan(textos.indexOf('PERFIL / ACESSÓRIO:'))
        // sem tipologia (considerado nulo), a linha não é desenhada, e o item cresce exatamente uma linha com ela
        expect(desenhado(item())).not.toContain(ROTULO_DO_CONSIDERADO)
        expect(plano([comPadrao]).alturas.itens[0] - plano([item()]).alturas.itens[0]).toBeCloseTo(ALTURA_DA_LINHA_DO_ITEM, 3)
        // no exemplo, cada item com a sua
        for (const i of ITENS_DE_EXEMPLO) expect(i.considerado).not.toBeNull()
        expect(ITENS_DE_EXEMPLO.find((i) => i.tipologia === 'DP-04')?.considerado).toBe('correr, 2 folhas · com bandeira')
    })

    it('as medidas: Fig. 15,3 mm (58 px), faixa 12,2 mm (46 px), linha auxiliar 4,2 mm (16 px)', () => {
        expect(COLUNAS.fig).toBeCloseTo(15.34, 2)
        expect(ALTURA_DA_FAIXA).toBeCloseTo(12.17, 2)
        expect(ALTURA_DA_LINHA_DO_ITEM).toBeCloseTo(4.23, 2)
    })

    it('o item completo: 24,9 mm sem VARIÁVEIS e 29,1 mm com — faixa + uma linha de 4,2 mm por linha auxiliar —, mais o espaço até o próximo', () => {
        const p = plano([sem, com])
        // 94 px e 110 px do mockup
        expect(p.alturas.itens[0] - ESPACO_ENTRE_ITENS).toBeCloseTo(94 * PX_DO_MOCKUP, 9)
        expect(p.alturas.itens[1] - ESPACO_ENTRE_ITENS).toBeCloseTo(110 * PX_DO_MOCKUP, 9)
        expect(p.alturas.itens[0] - ESPACO_ENTRE_ITENS).toBeCloseTo(24.9, 1)
        expect(p.alturas.itens[1] - ESPACO_ENTRE_ITENS).toBeCloseTo(29.1, 1)
    })

    it('o texto do VENDEDOR nunca é cortado: a OBS de várias linhas faz a linha crescer 4,2 mm por linha, só naquele item', () => {
        const obs = 'a definir: conferir o prumo da parede, o nível do piso acabado, a posição da tomada ao lado do vão e o recorte do rodapé antes da medição final, o cliente pediu soleira de granito.'
        const p = plano([sem, item({ variaveis: [], ambientes: null, obs })])
        const extra = p.alturas.itens[1] - p.alturas.itens[0]
        expect(extra).toBeGreaterThan(ALTURA_DA_LINHA_DO_ITEM - 1e-9)
        // múltiplo exato de 4,2 mm: a linha cresce de linha em linha, nunca pela metade
        expect(Math.abs(extra / ALTURA_DA_LINHA_DO_ITEM - Math.round(extra / ALTURA_DA_LINHA_DO_ITEM))).toBeLessThan(1e-9)
        // e o PDF traz a OBS inteira, palavra por palavra
        const r = gerarFolhaDoLevantamento(dados({ itens: [item({ obs })] }))
        if ('recusas' in r) throw new Error(r.recusas.join(' '))
        const desenhado = [...textoDoPdf(r.pdf).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1]).join(' ')
        for (const palavra of ['prumo', 'piso', 'tomada', 'rodapé', 'granito.']) expect(desenhado).toContain(palavra)
    })

    it('A PAGINAÇÃO CONTA O CRESCIMENTO ANTES: o último item que cabia na folha 1, com uma OBS longa, vai inteiro para a folha 2 — nunca partido', () => {
        const itens = Array.from({ length: 12 }, (_, k) => ({ ...sem, ordem: k + 1 }))
        const antes = plano(itens)
        const k = antes.paginas[0].itens.length
        expect(k).toBeGreaterThan(1)
        const longa = Array.from({ length: 12 }, (_, n) => `a definir: observação da obra número ${n + 1} que o vendedor ditou`).join('; ')
        itens[k - 1] = { ...itens[k - 1], obs: longa }
        const depois = plano(itens)
        expect(depois.paginas[0].itens).toEqual(antes.paginas[0].itens.slice(0, k - 1))
        expect(depois.paginas[1].itens[0]).toBe(k - 1)
        for (const pg of depois.paginas) {
            const usado = (pg.cliente ? depois.alturas.cliente : 0) + (pg.itens.length ? depois.alturas.cabecalhoDasColunas : 0)
                + pg.itens.reduce((s, i) => s + depois.alturas.itens[i], 0) + (pg.rodape ? depois.alturas.rodape + depois.alturas.linhaDeIdentificacao : 0)
            expect(usado).toBeLessThanOrEqual(depois.alturas.util + 1e-9)
        }
    })

    it('a coluna Fig. é UMA célula da altura do item inteiro, e o desenho cresce até caber nela, centrado, na proporção real, com 1 mm de folga', () => {
        const H = 24.87
        const caixa = caixaDaFigura(10, 50, H)
        expect(caixa).toEqual({ x: 11, y: 51, w: COLUNAS.fig - 2, h: H - 2 })
        for (const i of [item({ largura_mm: 1500, altura_mm: 1200 }), item({ largura_mm: 900, altura_mm: 2100 })]) {
            const t = tracosDoDesenho(desenhoDaTipologia(i), caixa)
            // encosta na folga em um dos eixos (cresce até caber), e fica centrado nos dois
            expect(Math.min(caixa.w - t.contorno.w, caixa.h - t.contorno.h)).toBeCloseTo(0, 9)
            expect(t.contorno.x + t.contorno.w / 2).toBeCloseTo(caixa.x + caixa.w / 2, 9)
            expect(t.contorno.y + t.contorno.h / 2).toBeCloseTo(50 + H / 2, 9)
            expect(t.contorno.w / t.contorno.h).toBeCloseTo(i.largura_mm / i.altura_mm, 9)
        }
    })
})

describe('A FIGURA DO CATÁLOGO NA PROPORÇÃO DA IMAGEM, E MENOR (dono do produto, 16/11/2026)', () => {
    const caixa = { x: 10, y: 50, w: 30, h: 40 }
    it.each([[800, 600], [600, 800], [1000, 1000], [3000, 200], [200, 3000]])('imagem %ix%i: mesma proporção, centrada, %s da caixa no eixo que encosta', (lw, lh) => {
        const c = caixaDaImagem(caixa, lw, lh)!
        expect(c.w / c.h).toBeCloseTo(lw / lh, 9)
        expect(c.x + c.w / 2).toBeCloseTo(caixa.x + caixa.w / 2, 9)
        expect(c.y + c.h / 2).toBeCloseTo(caixa.y + caixa.h / 2, 9)
        expect(Math.max(c.w / caixa.w, c.h / caixa.h)).toBeCloseTo(ESCALA_DA_FIGURA, 9)
    })
    it('a escala é menor que a caixa (reduzida), e não é esticada até ela', () => {
        expect(ESCALA_DA_FIGURA).toBeLessThan(1)
        const c = caixaDaImagem(caixa, 800, 600)!
        expect([c.w, c.h]).not.toEqual([caixa.w, caixa.h])
    })
    it.each([[0, 600], [800, 0], [-1, 600], [NaN, 600], [800, Infinity]])('sem dimensões da imagem (%s x %s): nulo, nunca esticada', (lw, lh) => {
        expect(caixaDaImagem(caixa, lw, lh)).toBeNull()
    })
})

describe('(III-c) O NOME DA TIPOLOGIA NA FAIXA: primeira maiúscula por trecho, o cinza da ÚLTIMA barra, até 2 linhas com reticências', () => {
    const casos: Array<[string, string, string, string]> = [
        // um módulo: só o nome, nada cinza
        ['um módulo', 'Maxim-ar', 'Maxim-ar', ''],
        ['o que a esquadria tem', 'Janela de correr 02 folhas móveis | Bandeira fixa', 'Janela de correr 02 folhas móveis ', '| Bandeira fixa'],
        // dois trechos depois do nome: o cinza começa na PRIMEIRA barra
        ['dois trechos', 'Porta de correr 02 folhas móveis | Veneziana | Trilho pvc embutido', 'Porta de correr 02 folhas móveis ', '| Veneziana | Trilho pvc embutido'],
        // a barra sem espaço depois: o cinza começa nela, e nada é acrescentado nem normalizado; o trecho que começa com número: a primeira LETRA dele
        ['sem espaço', 'JANELA DE CORRER 03 FOLHAS MÓVEIS |01 VENEZIANA CEGA - 01 VIDRO', 'Janela de correr 03 folhas móveis ', '|01 Veneziana cega - 01 vidro'],
        ['sem barra', 'JANELA FIXA RETANGULAR', 'Janela fixa retangular', ''],
        // o título de hoje, sem barra (pedido 0037): o cinza começa na PRIMEIRA vírgula
        ['sem barra, com vírgula', 'Porta de correr 06 folhas móveis em 3 trilhos, fechamento central', 'Porta de correr 06 folhas móveis em 3 trilhos', ', fechamento central'],
    ]
    it.each(casos)('%s', (_n, descricao, principal, cinza) => {
        expect(nomeDaTipologiaNaFaixa(descricao)).toEqual({ principal, cinza })
        // nada cortado nem acrescentado: só a caixa muda
        expect((principal + cinza).toLocaleLowerCase('pt-BR')).toBe(descricao.toLocaleLowerCase('pt-BR'))
    })

    const doc = () => new jsPDF({ unit: 'mm', format: 'a4' })
    const textoDe = (linhas: ReturnType<typeof linhasDoNome>) => linhas.map((l) => l.map((t) => t.texto).join(''))
    it('cabe numa linha: o nome em preto e o que a esquadria tem, a partir da primeira barra, em cinza, sem reticências', () => {
        expect(linhasDoNome(doc(), 'Janela de correr 02 folhas móveis | Bandeira fixa', COLUNAS.item - 3)).toEqual([[
            { texto: 'Janela de correr 02 folhas móveis ', cinza: false }, { texto: '| Bandeira fixa', cinza: true },
        ]])
    })
    it('não cabe em duas: corta a segunda com "…", e o que sobra é um começo do nome', () => {
        const d = doc()
        const descricao = 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS E "V" MÓDULOS VERTICAIS | ALT IGUAIS | PERFIL COLUNA |EUROPA 60'
        const linhas = linhasDoNome(d, descricao, 45)
        expect(linhas).toHaveLength(2)
        const textos = textoDe(linhas)
        expect(textos[1].endsWith('…')).toBe(true)
        const completo = Object.values(nomeDaTipologiaNaFaixa(descricao)).join('')
        expect(completo.startsWith(`${textos[0]} `)).toBe(true)
        expect(completo).toContain(textos[1].slice(0, -1).trimEnd())
        // cada linha cabe na largura, com as reticências
        d.setFont('helvetica', 'normal'); d.setFontSize(7)
        for (const t of textos) expect(d.getTextWidth(t)).toBeLessThanOrEqual(45 + 1e-9)
    })
    it('as 164 descrições do motor, como o vendedor as lê: sem linha, sem modulação e sem aspas, e nunca mais de 2 linhas na largura da faixa', () => {
        const d = doc()
        // o nome de cada uma como o vendedor o lê, com a quantidade de módulos mais longa de escrever (dois dígitos nos dois sentidos)
        for (const [, descricao] of DESCRICOES as unknown as string[][]) {
            const nome = descricaoParaOVendedor(descricao, { N: 10, V: 10 })!
            expect(nome).not.toMatch(/europa|design|modula[çc][ãa]o|"/i)
            expect([nome, linhasDoNome(d, nome, COLUNAS.item - 3).length <= 2]).toEqual([nome, true])
        }
    })
})

describe('(IV) o que a folha escreve', () => {
    it('a linha VARIÁVEIS: só as sem padrão respondidas, "descrição + valor" separados por " · ", "mm" só na medida; sem nenhuma, a linha não existe', () => {
        expect(linhaDasVariaveis({ variaveis: [dita('AF', BANDEIRA, 400), dita('MB', 'MÓDULOS DA BANDEIRA', 1), dita('N', 'QUANTIDADE DE MÓDULOS HORIZONTAIS', 3, false)] }))
            .toBe('Altura da bandeira 400 mm · Módulos da bandeira 1')
        expect(linhaDasVariaveis({ variaveis: [dita('N', 'QUANTIDADE DE MÓDULOS HORIZONTAIS', 3, false)] })).toBeNull()
        expect(linhaDasVariaveis({ variaveis: [] })).toBeNull()
        expect(variavelNaFolha({ descricao: 'ALTURA DO PEITORIL', valor: 1200 })).toBe('Altura do peitoril 1.200 mm')
    })

    it('a linha de identificação, no pé de toda folha: "Levantamento N · X itens · Y peças · gerado em dd/mm/aaaa às hh:mm", no fuso de São Paulo, com singular', () => {
        expect(linhaDeIdentificacao(FOLHA_DE_EXEMPLO)).toBe('Levantamento 6 · 7 itens · 10 peças · gerado em 06/11/2026 às 14:30')
        expect(linhaDeIdentificacao({ numero: 1, itens: [item()], geradoEm: new Date(Date.UTC(2026, 0, 1, 2, 5)) })).toBe('Levantamento 1 · 1 item · 1 peça · gerado em 31/12/2025 às 23:05')
    })

    it('a data de entrega dd/mm/aa, o percentual com vírgula, o nome do arquivo sem caractere proibido', () => {
        expect(dataCurta('2026-11-27')).toBe('27/11/26')
        expect(dataCurta('2027-02-04')).toBe('04/02/27')
        expect(dataCurta('27/11/26')).toBeNull()
        expect(percentual(5)).toBe('5%')
        expect(percentual(1.5)).toBe('1,5%')
        expect(nomeDoArquivo({ numero: 6, cliente: { ...FOLHA_DE_EXEMPLO.cliente, nome: 'Ana / Obra: "Centro"' } })).toBe('Levantamento 6 - Ana Obra Centro.pdf')
    })

    it('o PDF: A4 retrato, as folhas do plano, o cabeçalho com "Página X de Y" e o número em toda folha, o cliente e o rodapé uma vez', () => {
        const muitos = Array.from({ length: 12 }, (_, k) => ({ ...ITENS_DE_EXEMPLO[k % ITENS_DE_EXEMPLO.length], ordem: k + 1 }))
        const d = dados({ itens: muitos })
        const r = gerarFolhaDoLevantamento(d)
        if ('recusas' in r) throw new Error(r.recusas.join(' | '))
        const plano = planoDaFolha(d)
        if ('recusa' in plano) throw new Error(plano.recusa)
        expect(r.paginas).toBe(plano.paginas.length)
        expect(r.paginas).toBeGreaterThan(1)
        const t = textoDoPdf(r.pdf)
        expect(t.match(/\/MediaBox \[0 0 595\.2799\d* 841\.8899\d*\]/g)?.length).toBe(r.paginas)
        for (let k = 1; k <= r.paginas; k++) expect(t).toContain(`(Página ${k} de ${r.paginas})`)
        expect(t.match(/\(Nº 6\)/g)?.length).toBe(r.paginas)
        expect(t.match(/\(Esquadrias Exemplo Ltda\)/g)?.length).toBe(r.paginas)
        expect(t.match(/\(CLIENTE\)/g)?.length).toBe(1)
        expect(t.match(/\(CONDIÇÕES COMERCIAIS\)/g)?.length).toBe(1)
        // a linha de identificação no pé: só na ÚLTIMA folha (nas outras, o número e a página já estão no topo)
        expect(t.match(/\(Levantamento 6 · 12 itens · 18 peças · gerado em 06\/11\/2026 às 14:30\)/g)?.length).toBe(1)
        expect(r.nomeDoArquivo).toBe('Levantamento 6 - Ana Exemplo.pdf')
    })

    it('o "mm" vai no rótulo da coluna, nunca ao lado do valor; nenhum valor em reais; as linhas do item na ordem da especificação', () => {
        const r = gerarFolhaDoLevantamento(FOLHA_DE_EXEMPLO)
        if ('recusas' in r) throw new Error(r.recusas.join(' | '))
        const t = textoDoPdf(r.pdf)
        expect(t).toContain('( mm)')
        expect(t).toContain('(1.500)')
        expect(t).not.toMatch(/\(1\.500 ?mm\)/)
        expect(t).not.toMatch(/R\$/)
        expect(t).toContain('(Altura da bandeira 400 mm)')
        expect(t).toContain('(5%)')
        expect(t).toContain('(Modo: proporcional)')
        expect(t).toContain('(Arq. Paula Exemplo)')
        expect(t).toContain('(27/11/26)')
        // as linhas do item 2: VARIÁVEIS → PERFIL / ACESSÓRIO: | VIDRO: → LINHA: | AMBIENTES: (16/12/2026) → OBS
        const i2 = t.indexOf('(Item 2)')
        const ordem = ['(VARIÁVEIS)', '(PERFIL / ACESSÓRIO:)', '(VIDRO:)', '(LINHA:)', '(AMBIENTES:)', '(OBS)'].map((r2) => t.indexOf(r2, i2))
        expect(t).toContain('(Branco / padrão)')
        expect(t).not.toContain('Arremate e guarnição: padrão)')
        expect(ordem.every((p) => p > i2)).toBe(true)
        expect([...ordem].sort((a, b) => a - b)).toEqual(ordem)
        // o item 1 (DP-02) não tem variável sem padrão: entre ele e o item 2 não há VARIÁVEIS
        const i1 = t.indexOf('(Item 1)')
        expect(t.slice(i1, i2)).not.toContain('(VARIÁVEIS)')
    })

    it('os itens saem na ordem do levantamento, qualquer que seja a ordem em que chegam; os ambientes com a quantidade de cada um', () => {
        const [a, b] = ITENS_DE_EXEMPLO
        const r = gerarFolhaDoLevantamento(dados({ itens: [b, a] }))
        if ('recusas' in r) throw new Error(r.recusas.join(' | '))
        const t = textoDoPdf(r.pdf)
        expect(t.indexOf('(Item 1)')).toBeGreaterThan(-1)
        expect(t.indexOf('(Item 1)')).toBeLessThan(t.indexOf('(Item 2)'))
        expect(linhaDosAmbientes(a)).toBe('Quarto 1 (1) · Quarto 2 (1) · Escritório (1)')
    })

    it('a mesma folha gerada duas vezes dá os mesmos bytes', () => {
        const a = gerarFolhaDoLevantamento(FOLHA_DE_EXEMPLO)
        const b = gerarFolhaDoLevantamento(FOLHA_DE_EXEMPLO)
        if ('recusas' in a || 'recusas' in b) throw new Error('recusou')
        expect(Buffer.from(a.pdf).equals(Buffer.from(b.pdf))).toBe(true)
    })

    // ══ O DESENHO IMPORTADO (dono do produto, 11/11/2026; na folha em 16/11/2026) ══
    it('a FIGURA do catálogo entra na célula Fig. como imagem; e sem nenhuma figura a folha não tem imagem', () => {
        const PNG1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='
        const comFigura = gerarFolhaDoLevantamento(dados({ itens: [{ ...ITENS_DE_EXEMPLO[0], figura: { dados: PNG1x1, formato: 'PNG' } }] }))
        if ('recusas' in comFigura) throw new Error(comFigura.recusas.join(' | '))
        expect(textoDoPdf(comFigura.pdf)).toMatch(/\/Subtype \/Image/)
        // 0,35 mm (0.992… pt) é a espessura do CONTORNO do esquema de traços, e só dele: com figura, o esquema NÃO sai
        expect(textoDoPdf(comFigura.pdf)).not.toMatch(/0\.9921259842519685 w/)
        const sem = gerarFolhaDoLevantamento(dados({ itens: [ITENS_DE_EXEMPLO[0]] }))
        if ('recusas' in sem) throw new Error(sem.recusas.join(' | '))
        expect(textoDoPdf(sem.pdf)).not.toMatch(/\/Subtype \/Image/)
        expect(textoDoPdf(sem.pdf)).toMatch(/0\.9921259842519685 w/)
    })
    it('a figura entra no PDF na PROPORÇÃO DA IMAGEM (2x1 sai com largura = 2 x altura), nunca esticada até a célula', () => {
        const PNG2x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAC0lEQVR4nGNgAAMAAAcAAbKGrPQAAAAASUVORK5CYII='
        const r = gerarFolhaDoLevantamento(dados({ itens: [{ ...ITENS_DE_EXEMPLO[0], figura: { dados: PNG2x1, formato: 'PNG' } }] }))
        if ('recusas' in r) throw new Error(r.recusas.join(' | '))
        // o jsPDF põe a imagem com a matriz "w 0 0 h x y cm" seguida de "/I.. Do"
        const m = textoDoPdf(r.pdf).match(/([\d.]+) 0 0 ([\d.]+) [\d.-]+ [\d.-]+ cm\s*\/I\d+ Do/)
        expect(m).not.toBeNull()
        expect(Number(m![1]) / Number(m![2])).toBeCloseTo(2, 6)
    })
    it('o item que NÃO resolveu a figura sai com a linha SEM FIGURA, dizendo por quê — e a célula Fig. fica vazia', () => {
        const falta = 'o desenho da tipologia DP-02 não está no catálogo de desenhos: o item sai sem figura'
        const r = gerarFolhaDoLevantamento(dados({ itens: [{ ...ITENS_DE_EXEMPLO[0], semFigura: falta }] }))
        if ('recusas' in r) throw new Error(r.recusas.join(' | '))
        const escrito = [...textoDoPdf(r.pdf).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1])
        expect(escrito).toContain('SEM FIGURA')
        expect(escrito.join(' ')).toContain('não está no catálogo de desenhos')
        expect(textoDoPdf(r.pdf)).not.toMatch(/\/Subtype \/Image/)
        expect(textoDoPdf(r.pdf)).not.toMatch(/0\.9921259842519685 w/)
    })

    it('o exemplo em docs/levantamento/ é o que o gerador produz hoje (regravar: ATUALIZAR_EXEMPLO_DA_FOLHA=1)', () => {
        const r = gerarFolhaDoLevantamento(FOLHA_DE_EXEMPLO)
        if ('recusas' in r) throw new Error(r.recusas.join(' | '))
        if (process.env.ATUALIZAR_EXEMPLO_DA_FOLHA === '1') writeFileSync(EXEMPLO, Buffer.from(r.pdf))
        expect(Buffer.from(r.pdf).equals(readFileSync(EXEMPLO))).toBe(true)
    })
})

/** A LINHA E A SÉRIE (dono do produto, 16/12/2026: "uma linha que caibam as duas, que fique aparente"). */
describe('(LS) a linha e a série no arquivo', () => {
    it('linhaESerieNaFolha: "LINHA 25 (BELÍSSIMA) › 65" vira "25 (BELÍSSIMA) · SÉRIE: 65" (a célula diz "LINHA:"); só a linha fica; sem caminho, nada', () => {
        expect(linhaESerieNaFolha('LINHA 25 (BELÍSSIMA) › 65')).toBe('25 (BELÍSSIMA) · SÉRIE: 65')
        expect(linhaESerieNaFolha('LINHA 25 (BELÍSSIMA) › SÉRIE 40')).toBe('25 (BELÍSSIMA) · SÉRIE: 40')
        expect(linhaESerieNaFolha('EUROPA 42')).toBe('EUROPA 42')
        expect(linhaESerieNaFolha(null)).toBeNull()
        expect(linhaESerieNaFolha('  ')).toBeNull()
    })
    it('abaixo de PERFIL / ACESSÓRIO | VIDRO, a linha dividida: LINHA / SÉRIE à esquerda e AMBIENTES à direita; sem linha, a metade fica em branco', () => {
        const com = linhasDoItem(item({ linhaESerie: '25 (BELÍSSIMA) · SÉRIE: 65', ambientes: [{ ambiente: 'Sala', quantidade: 1 }] }))
        const k = com.findIndex((l) => l.tipo === 'duas' && l.esquerda[0] === 'PERFIL / ACESSÓRIO:')
        expect(com[k + 1]).toEqual({ tipo: 'duas', esquerda: [ROTULO_DA_LINHA_E_SERIE, '25 (BELÍSSIMA) · SÉRIE: 65'], direita: [ROTULO_DOS_AMBIENTES, 'Sala (1)'] })
        // a linha inteira dos ambientes saiu
        expect(com.some((l) => l.tipo === 'uma' && /AMBIENTES/.test(l.rotulo))).toBe(false)
        const sem = linhasDoItem(item({ ambientes: null }))
        expect(sem.find((l) => l.tipo === 'duas' && l.esquerda[0] === ROTULO_DA_LINHA_E_SERIE)).toEqual({ tipo: 'duas', esquerda: [ROTULO_DA_LINHA_E_SERIE, ''], direita: [ROTULO_DOS_AMBIENTES, ''] })
        expect(gerarFolhaDoLevantamento(dados({ itens: [item({ linhaESerie: 'LINHA 25 (BELÍSSIMA) · SÉRIE 65' })] })).ok).toBe(true)
    })
})
