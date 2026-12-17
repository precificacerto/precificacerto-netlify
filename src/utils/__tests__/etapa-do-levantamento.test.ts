/**
 * @jest-environment node
 */
/**
 * AS ETAPAS DO LEVANTAMENTO DA FICHA, LIDAS DAS SAÍDAS GRAVADAS (dono do produto, 17/12/2026, o caso Anderson): a saída sem marca não apaga a etapa.
 */
import { etapaDasSaidas, marcaDaSaida } from '@/lib/atendimentos-ia/etapa-do-levantamento'
import { fraseDoLevantamentoEmArquivo } from '@/lib/atendimentos-ia/leitura-da-ficha'
import { fraseDaEtapaUm, fraseDosLimitesDeTodos, PERGUNTA_DO_LIMITE } from '@/lib/atendimentos-ia/tipologia-padrao'

const ARQUIVO = fraseDoLevantamentoEmArquivo(43, 'Anderson Mateus Fuhr')
const SERIE = fraseDaEtapaUm([{ linha: 'LINHA 25 (BELÍSSIMA)', series: ['40', '65'] }], [])
const LIMITES = fraseDosLimitesDeTodos([4, 5])
const UM_LIMITE = `Item 5: A medida 2.000 x 2.750 mm passa do limite. ${PERGUNTA_DO_LIMITE}`
const NEUTRA = 'Pode repetir o que muda no item 10 e no item 11?'
const PRECO = 'Orçamento 43-ALU (Anderson): total R$ 12.345,00'

describe('as marcas das saídas', () => {
    it('o arquivo, a pergunta da etapa 1, os limites (uma frase ou a de cada item) e o preço; o resto não marca', () => {
        expect([ARQUIVO, SERIE, LIMITES, UM_LIMITE, PRECO, NEUTRA].map(marcaDaSaida)).toEqual(['arquivo', 'pergunta-da-etapa-um', 'limites', 'limites', 'preco', null])
    })
})

describe('a etapa pela marca mais recente (as saídas da mais nova para a mais velha)', () => {
    it('o arquivo e, depois dele, respostas sem marca: a etapa 1 continua aguardando o sim', () => {
        expect(etapaDasSaidas([NEUTRA, NEUTRA, ARQUIVO, SERIE])).toEqual({ etapa: 'aguarda-o-sim', saida: ARQUIVO })
    })
    it('a pergunta da série é a mais recente: a etapa 1 respondendo a ela', () => {
        expect(etapaDasSaidas([NEUTRA, SERIE])).toEqual({ etapa: 'responde-a-etapa-um', saida: SERIE })
    })
    it('os limites depois do arquivo: a etapa 2', () => {
        expect(etapaDasSaidas([UM_LIMITE, NEUTRA, ARQUIVO])).toEqual({ etapa: 'limites', saida: UM_LIMITE })
    })
    it('os limites SEM arquivo antes (a montagem comum, por texto): nenhuma etapa da ficha', () => {
        expect(etapaDasSaidas([UM_LIMITE, NEUTRA])).toBeNull()
    })
    it('o preço depois do arquivo encerra: nenhuma etapa', () => {
        expect(etapaDasSaidas([NEUTRA, PRECO, LIMITES, ARQUIVO])).toBeNull()
    })
    it('sem saída nenhuma, ou só sem marca: nenhuma etapa', () => {
        expect(etapaDasSaidas([])).toBeNull()
        expect(etapaDasSaidas([NEUTRA])).toBeNull()
    })
})
