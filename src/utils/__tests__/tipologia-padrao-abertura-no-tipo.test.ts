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
import { atributosDaDescricao, fraseDosTiposDitos, padraoDaEsquadria, tipoCurto, type DecisaoDoPadrao } from '@/lib/atendimentos-ia/tipologia-padrao'
import { palavrasDoTipo, serveAoTrecho, tiposDitos, trechosDoAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { itemVazio } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { lerPayloadDaMigracao } from './fixtures/motor-veza/payload-da-migracao'

const p = lerPayloadDaMigracao('v2')
const candidatos = p.detalhes.map((d) => ({
    tipologia: d.tipologia as string, descricao: d.descricao as string, tipo: d.tipo as string | null, familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA', linha: d.linha as string | null,
    larg_min_mm: d.larg_min_mm ?? null, larg_max_mm: d.larg_max_mm ?? null, alt_min_mm: d.alt_min_mm ?? null, alt_max_mm: d.alt_max_mm ?? null,
    caminho: /^BL65-/.test(d.tipologia as string) ? 'LINHA 25 (BELÍSSIMA) › 65' : /^BL(40|80)-/.test(d.tipologia as string) ? `LINHA 25 (BELÍSSIMA) › ${(d.tipologia as string).slice(2, 4)}` : 'INDEPENDENTES › A DEFINIR',
}))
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
    const DOIS = 'porta de correr e fixo 2000x2750'
    it('sem resposta: pergunta', () => {
        expect(motivo(decide(DOIS, 2000, 2750))).toBe('TIPOS_DITOS')
    })
    it('"é de correr": o item segue como de correr (não pergunta de novo)', () => {
        expect(motivo(decide(DOIS, 2000, 2750, 'é de correr'))).not.toBe('TIPOS_DITOS')
    })
    it('a resposta que diz as duas, ou nenhuma, mantém a pergunta', () => {
        expect(motivo(decide(DOIS, 2000, 2750, 'correr e fixo'))).toBe('TIPOS_DITOS')
        expect(motivo(decide(DOIS, 2000, 2750, 'preto'))).toBe('TIPOS_DITOS')
    })
    it('a resposta que diz um tipo fora dos perguntados não escolhe', () => {
        expect(motivo(decide(DOIS, 2000, 2750, 'é maxim-ar'))).toBe('TIPOS_DITOS')
    })
})
