/**
 * @jest-environment node
 *
 * PORTÃO — a LEITURA DO CROQUI (planta baixa) e o PADRÃO POR AMBIENTE (dono do produto, 08/12/2026): "Você vai receber uma planta baixa e tem que
 * sair dali o levantamento." A parte pura: a instrução da foto com o texto do agente CROQUI do catálogo, os padrões da empresa que vão ao prompt, e
 * os ambientes do item lidos do texto da planta (o nome do cômodo escrito nela; a quantidade contada, conferida pela soma).
 */
import { blocoDosPadroesDeAmbiente, CABECALHO_DOS_PADROES_DE_AMBIENTE, instrucaoComCroqui, padroesPreenchidos } from '@/lib/atendimentos-ia/leitura-de-croqui'
import { ambientesDitos, lerDadosDaMensagem } from '@/lib/atendimentos-ia/dados-do-levantamento'

describe('instrucaoComCroqui — a leitura de planta baixa vai no fim da instrução do anexo, e só quando o catálogo a tem', () => {
    it('com o texto do catálogo: a instrução, uma quebra, e o texto inteiro', () => {
        expect(instrucaoComCroqui('leia a foto', 'SE A IMAGEM FOR UMA PLANTA BAIXA')).toBe('leia a foto\nSE A IMAGEM FOR UMA PLANTA BAIXA')
    })
    it('sem o agente CROQUI (nulo): a instrução como sempre, sem nada a mais', () => {
        expect(instrucaoComCroqui('leia a foto', null)).toBe('leia a foto')
    })
})

describe('padroesPreenchidos e blocoDosPadroesDeAmbiente — o padrão por ambiente é ponto de partida, e só o preenchido vai ao prompt', () => {
    const linhas = [
        { ambiente: 'Sala', tipologia_usual: 'porta de correr', vidro_padrao: null },
        { ambiente: ' Banheiro ', tipologia_usual: '', vidro_padrao: 'mini boreal 4 mm' },
        { ambiente: 'Cozinha', tipologia_usual: '  ', vidro_padrao: null },
        { ambiente: '', tipologia_usual: 'maxim-ar', vidro_padrao: null },
        { ambiente: 'Quarto', tipologia_usual: 'janela com persiana', vidro_padrao: 'incolor 4 mm' },
    ]
    it('fica o ambiente com nome e com alguma coisa preenchida, aparado, em ordem de nome', () => {
        expect(padroesPreenchidos(linhas)).toEqual([
            { ambiente: 'Banheiro', tipologiaUsual: null, vidroPadrao: 'mini boreal 4 mm' },
            { ambiente: 'Quarto', tipologiaUsual: 'janela com persiana', vidroPadrao: 'incolor 4 mm' },
            { ambiente: 'Sala', tipologiaUsual: 'porta de correr', vidroPadrao: null },
        ])
    })
    it('o bloco: o cabeçalho e uma linha por ambiente, só com o que foi preenchido', () => {
        expect(blocoDosPadroesDeAmbiente(padroesPreenchidos(linhas))).toEqual([
            CABECALHO_DOS_PADROES_DE_AMBIENTE,
            '- Banheiro: vidro padrão mini boreal 4 mm',
            '- Quarto: tipologia usual janela com persiana; vidro padrão incolor 4 mm',
            '- Sala: tipologia usual porta de correr',
        ])
    })
    it('sem padrão preenchido, nenhuma linha (nem o cabeçalho)', () => {
        expect(blocoDosPadroesDeAmbiente([])).toEqual([])
        expect(blocoDosPadroesDeAmbiente(padroesPreenchidos([{ ambiente: 'Sala', tipologia_usual: null, vidro_padrao: '' }]))).toEqual([])
    })
    it('o cabeçalho diz que é ponto de partida e que o dito vence', () => {
        expect(CABECALHO_DOS_PADROES_DE_AMBIENTE).toContain('ponto de partida, NÃO regra')
        expect(CABECALHO_DOS_PADROES_DE_AMBIENTE).toContain('O que foi dito vence sempre')
    })
})

describe('ambientesDitos com o texto da planta — o cômodo escrito nela vale, e a quantidade contada é conferida pela soma', () => {
    const PLANTA = 'QUARTO 01\nSALA DE ESTAR\nJ1 1,50x1,20/1,00\nBANHO'
    it('o nome escrito só na planta vale, e a quantidade não precisa estar escrita', () => {
        expect(ambientesDitos([{ ambiente: 'QUARTO 01', quantidade: 2 }, { ambiente: 'SALA DE ESTAR', quantidade: 1 }], '[imagem]', PLANTA, 3))
            .toEqual([{ ambiente: 'QUARTO 01', quantidade: 2 }, { ambiente: 'SALA DE ESTAR', quantidade: 1 }])
    })
    it('sem o texto da planta, a regra de antes: o nome só na planta não vale', () => {
        expect(ambientesDitos([{ ambiente: 'QUARTO 01', quantidade: 1 }], '1 janela')).toBeNull()
    })
    it('o nome que não está nem na mensagem nem na planta cai', () => {
        expect(ambientesDitos([{ ambiente: 'Varanda', quantidade: 1 }], '[imagem]', PLANTA, 1)).toBeNull()
    })
    it('a soma dos ambientes diferente da quantidade do item: caem todos', () => {
        expect(ambientesDitos([{ ambiente: 'QUARTO 01', quantidade: 2 }, { ambiente: 'BANHO', quantidade: 1 }], '[imagem]', PLANTA, 2)).toBeNull()
    })
    it('sem a quantidade do item, a soma não é conferida', () => {
        expect(ambientesDitos([{ ambiente: 'BANHO', quantidade: 1 }], '[imagem]', PLANTA)).toEqual([{ ambiente: 'BANHO', quantidade: 1 }])
    })
    it('quantidade zero ou quebrada continua recusada com a planta', () => {
        expect(ambientesDitos([{ ambiente: 'BANHO', quantidade: 0 }], '[imagem]', PLANTA)).toBeNull()
        expect(ambientesDitos([{ ambiente: 'BANHO', quantidade: 1.5 }], '[imagem]', PLANTA)).toBeNull()
    })
    it('lerDadosDaMensagem leva o texto da imagem aos ambientes do item', () => {
        const proposta = { itens: [{ tipologia: 'DP-02', quantidade: 3, ambientes: [{ ambiente: 'QUARTO 01', quantidade: 2 }, { ambiente: 'SALA DE ESTAR', quantidade: 1 }] }] }
        const com = lerDadosDaMensagem(proposta, '[imagem]', PLANTA).proposta as { itens: Array<Record<string, unknown>> }
        expect(com.itens[0].ambientes).toEqual([{ ambiente: 'QUARTO 01', quantidade: 2 }, { ambiente: 'SALA DE ESTAR', quantidade: 1 }])
        const sem = lerDadosDaMensagem(proposta, '[imagem]').proposta as { itens: Array<Record<string, unknown>> }
        expect(sem.itens[0]).not.toHaveProperty('ambientes')
    })
})
