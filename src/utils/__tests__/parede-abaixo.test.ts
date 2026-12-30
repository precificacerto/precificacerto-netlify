/**
 * @jest-environment node
 */
/**
 * A TERCEIRA MEDIDA DA FICHA É A PAREDE ABAIXO DA JANELA (dono do produto, 30/12/2026): "A terceira medida representa o tamanho da parede que será
 * embaixo da janela." O quadro de esquadrias (as linhas técnicas, sem dado pessoal):
 *
 *   P2 | PORTA INTERNA MADEIRA GIRO | 0.70X2.10
 *   P3 | PORTA JANELA ALUMÍNIO E VIDRO CORRER | 3.00X2.65
 *   J1 | JANELA ALUMÍNIO E VIDRO CORRER | 1.60x0.90/1.20
 *   J2 | JANELA ALUMÍNIO E VIDRO MAXIM-AR / FIXO | 0.60x1.70/0.40
 *
 * Até aqui a leitura guardava só L x A e descartava a terceira. Agora a parede abaixo (a altura do peitoril de alvenaria) é lida pelo código da linha
 * do item, gravada no item, e aparece no arquivo do levantamento e na OBS do orçamento — sem ligar o extra "peitoril" (a peça de alumínio).
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
import { paredeAbaixoDaLinha, paredeAbaixoDoItem, fraseDaParedeAbaixo, ROTULO_DA_PAREDE_ABAIXO } from '@/lib/atendimentos-ia/parede-abaixo'
import { atributosDitos, padraoDaEsquadria } from '@/lib/atendimentos-ia/tipologia-padrao'
import { filtrarPeloAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { itemVazio } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { linhasDoItem, type ItemDaFolha } from '@/lib/atendimentos-ia/folha-do-levantamento'
import { obsPorOrdem, type ItemDoArquivo } from '@/lib/atendimentos-ia/arquivo-do-orcamento'
import type { CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'
import daConta from './fixtures/quadro-de-esquadrias/candidatos-da-conta.json'

const P2 = 'P2 | PORTA INTERNA MADEIRA GIRO | 0.70X2.10'
const P3 = 'P3 | PORTA JANELA ALUMÍNIO E VIDRO CORRER | 3.00X2.65'
const J1 = 'J1 | JANELA ALUMÍNIO E VIDRO CORRER | 1.60x0.90/1.20'
const J2 = 'J2 | JANELA ALUMÍNIO E VIDRO MAXIM-AR / FIXO | 0.60x1.70/0.40'
const FICHA = ['Levantamento novo para Carla Teste', '', P2, P3, J1, J2].join('\n')
const medida = (l: number, a: number) => ({ largura_mm: l, altura_mm: a })

describe('a terceira medida da ficha é a parede abaixo da janela (30/12/2026)', () => {
    it('a ficha com as quatro linhas: J1 guarda 1.200 mm e J2 400 mm; as portas, sem terceira medida, nada', () => {
        expect(paredeAbaixoDoItem([FICHA], medida(1600, 900))).toBe(1200)
        expect(paredeAbaixoDoItem([FICHA], medida(600, 1700))).toBe(400)
        expect(paredeAbaixoDoItem([FICHA], medida(700, 2100))).toBeNull()
        expect(paredeAbaixoDoItem([FICHA], medida(3000, 2650))).toBeNull()
    })
    it('"1.60x0.90" sem terceira medida: AUSENTE (null), nunca zero', () => {
        const semAParede = 'J1 | JANELA ALUMÍNIO E VIDRO CORRER | 1.60x0.90'
        expect(paredeAbaixoDaLinha(semAParede, medida(1600, 900))).toBeNull()
        expect(paredeAbaixoDoItem([semAParede], medida(1600, 900))).toBeNull()
    })
    it('a linha é a do item pelo par L x A: a parede da J2 não vai para a J1, e o item sem medida não lê nada', () => {
        expect(paredeAbaixoDaLinha(J2, medida(1600, 900))).toBeNull()
        expect(paredeAbaixoDaLinha(J1, medida(1600, 900))).toBe(1200)
        expect(paredeAbaixoDoItem([FICHA], { largura_mm: 1600, altura_mm: null })).toBeNull()
        // a mesma largura com outra altura não é o item: a linha casa pelo PAR
        expect(paredeAbaixoDaLinha(J1, medida(1600, 1200))).toBeNull()
        // o item sem altura não casa com a altura que não se lê como medida (0,05 m)
        expect(paredeAbaixoDaLinha('janela 1.60x0.05/1.20', { largura_mm: 1600, altura_mm: null })).toBeNull()
    })
    it('sem a BARRA não há terceira medida: o número solto depois do par não é a parede', () => {
        expect(paredeAbaixoDaLinha('janela 1.60x0.90 1.20', medida(1600, 900))).toBeNull()
    })
    it('as unidades pela grandeza (metros, centímetros, milímetros) e a ficha em centímetros (o par ×10)', () => {
        expect(paredeAbaixoDaLinha('janela 1,60 x 0,90 / 1,10', medida(1600, 900))).toBe(1100)
        expect(paredeAbaixoDaLinha('janela 1600 x 900 / 1100', medida(1600, 900))).toBe(1100)
        expect(paredeAbaixoDaLinha('janela 160 x 90 / 110', medida(1600, 900))).toBe(1100)
        // o ponto final da frase não é casa decimal
        expect(paredeAbaixoDaLinha('janela de correr 1.60x0.90/1.20.', medida(1600, 900))).toBe(1200)
    })
    it('a barra seguida de QUANTIDADE não é parede ("/ 2 unid", "/2 pçs", "/ 2 folhas")', () => {
        for (const l of ['janela 1,60 x 0,90 / 2 unid', 'janela 1,60 x 0,90/2 pçs', 'janela 1,60 x 0,90 / 2 folhas', 'janela 1,60 x 0,90 / 2 unidades']) {
            expect(paredeAbaixoDaLinha(l, medida(1600, 900))).toBeNull()
        }
    })
    it('duas linhas do mesmo item com paredes diferentes: nenhuma (nunca escolher uma); iguais, ela', () => {
        expect(paredeAbaixoDoItem(['J1 | 1.60x0.90/1.20\nJ9 | 1.60x0.90/1.10'], medida(1600, 900))).toBeNull()
        expect(paredeAbaixoDoItem(['J1 | 1.60x0.90/1.20', 'J1 | 1.60x0.90/1.20'], medida(1600, 900))).toBe(1200)
    })
})

describe('a terceira medida NÃO é o peitoril de alumínio (o extra da tipologia)', () => {
    const candidatos = daConta as unknown as CandidatoDeTipologia[]
    const decide = (ordem: number, l: number, a: number) =>
        padraoDaEsquadria({ ...itemVazio(ordem), largura_mm: l, altura_mm: a }, null, filtrarPeloAcumulado(candidatos, [FICHA]).lidos, candidatos, undefined, '', [FICHA])
    const codigos = (d: ReturnType<typeof decide>['decisao']) => ('tipologia' in d ? [d.tipologia] : 'candidatas' in d ? d.candidatas : [])
    const comPeitoril = (codigo: string) => candidatos.some((c) => c.tipologia === codigo && /peitoril/i.test(c.descricao ?? ''))
    it('as linhas J1 e J2 não dizem o extra "peitoril", e nenhuma candidata em jogo tem peitoril (a guarda; a parede é lida à parte)', () => {
        expect([...atributosDitos(J1).extras]).not.toContain('peitoril')
        expect([...atributosDitos(J2).extras]).not.toContain('peitoril')
        // as tipologias com peitoril existem nas candidatas da conta: é delas que a guarda fala
        expect(candidatos.some((c) => /peitoril/i.test(c.descricao ?? ''))).toBe(true)
        for (const c of [...codigos(decide(3, 1600, 900).decisao), ...codigos(decide(4, 600, 1700).decisao)]) expect(comPeitoril(c)).toBe(false)
    })
})

describe('a parede abaixo aparece no arquivo do levantamento e na OBS do orçamento, e só quando dita', () => {
    const daFolha = (parede: number | null | undefined): ItemDaFolha => ({
        ordem: 3, tipologia: 'BL40-JC200', descricao: 'JANELA 02 FOLHAS DE CORRER', nome: 'Janela 02 folhas de correr', linha: null, quantidade: 1, largura_mm: 1600,
        altura_mm: 900, variaveis: [], considerado: null, perfilEAcessorio: null, vidro: null, ambientes: null, obs: null, figura: null, semFigura: null,
        ...(parede === undefined ? {} : { paredeAbaixo_mm: parede }),
    } as ItemDaFolha)
    it('o arquivo do levantamento: a linha PAREDE ABAIXO DA JANELA com 1.200 mm; sem ela (nula ou ausente), a linha não sai', () => {
        const linha = linhasDoItem(daFolha(1200)).find((l) => l.tipo === 'uma' && l.rotulo === ROTULO_DA_PAREDE_ABAIXO)
        expect(linha).toBeDefined()
        expect(linha && 'texto' in linha ? linha.texto : '').toContain('1.200 mm')
        for (const sem of [null, undefined] as Array<number | null | undefined>) expect(linhasDoItem(daFolha(sem)).some((l) => l.tipo === 'uma' && l.rotulo === ROTULO_DA_PAREDE_ABAIXO)).toBe(false)
    })
    it('a OBS do item do orçamento traz a parede abaixo; o item sem ela, não', () => {
        const doArquivo = (parede: number | null): ItemDoArquivo => ({
            ordem: 1, quantidade: 1, largura_mm: 600, altura_mm: 1700, tipologia: 'MAXL-30-200', descricao: null, tipo: null, fornecedor: null, linha: null, ambientes: null,
            corPerfil: null, corAcessorio: null, vidro: null, variaveis: [], obs: null, paredeAbaixo_mm: parede, desenho: null, figura: null, semFigura: null, definicoes: [],
        })
        expect(obsPorOrdem([doArquivo(400)]).get(1)).toContain(fraseDaParedeAbaixo(400))
        expect(fraseDaParedeAbaixo(400)).toContain('400 mm')
        expect(obsPorOrdem([doArquivo(null)]).get(1)).not.toContain(fraseDaParedeAbaixo(400))
        expect(obsPorOrdem([doArquivo(null)]).get(1)).not.toContain('parede abaixo')
    })
})
