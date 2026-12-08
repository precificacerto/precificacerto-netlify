/**
 * O CICLO DE CONSULTA (etapa 2 do plano do agente orçamentista, 08/12/2026): as ferramentas só de leitura, sobre o que o servidor leu da empresa.
 */
import { CONFERIR_TIPOLOGIA, CONSULTAR_CORES, CONSULTAR_TIPOLOGIAS, FERRAMENTAS_DE_CONSULTA, MAXIMO_POR_CONSULTA, executarConsulta, type DadosDaConsulta } from '@/lib/atendimentos-ia/ciclo-de-consulta'
import type { CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'

const cand = (tipologia: string, descricao: string, tipo: string, limites: Partial<CandidatoDeTipologia> = {}): CandidatoDeTipologia => ({
    tipologia, descricao, tipo, familia: 'PVC', rotulo: 'PVC Wolf', fornecedor: 'Wolf', linha: 'EUROPA 42',
    larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null, ...limites,
})
const dados: DadosDaConsulta = {
    candidatos: [
        cand('DP-02', 'JANELA DE CORRER 02 FOLHAS MÓVEIS', 'Correr', { alt_min_mm: 388, alt_max_mm: 2439 }),
        cand('DP-39', 'PORTA DE CORRER 02 FOLHAS MÓVEIS', 'Correr', { alt_min_mm: 1800, alt_max_mm: 3288 }),
        cand('DP-01', 'MAXIM-AR 01 MÓDULO', 'Maxim-ar'),
    ],
    cores: ['BRANCO', 'PRETO'],
}

describe('consultar_tipologias', () => {
    it('todas as palavras da busca, sem acento e sem caixa; a porta não traz JANELA, e o maxim-ar (que não declara) serve às duas', () => {
        const porta = executarConsulta(CONSULTAR_TIPOLOGIAS, { busca: 'Móveis', abertura: 'porta' }, dados).texto
        expect(porta).toContain('DP-39')
        expect(porta).not.toContain('DP-02')
        const janela = executarConsulta(CONSULTAR_TIPOLOGIAS, { busca: 'correr folhas', abertura: 'janela' }, dados).texto
        expect(janela).toContain('DP-02')
        expect(janela).not.toContain('DP-39')
        expect(executarConsulta(CONSULTAR_TIPOLOGIAS, { abertura: 'porta' }, dados).texto).toContain('DP-01')
    })

    it('com a medida: diz se cabe, e as que cabem vêm primeiro; o limite ausente nunca descarta', () => {
        // 2450 passa da DP-02 (até 2439) e cabe na DP-39: a DP-39 sobe, mesmo vindo depois no catálogo
        const t = executarConsulta(CONSULTAR_TIPOLOGIAS, { busca: 'correr', altura_mm: 2450 }, dados).texto.split('\n')
        expect(t[1]).toMatch(/^DP-39 .*a medida cabe$/)
        expect(t[2]).toMatch(/^DP-02 .*a medida NÃO cabe$/)
        expect(executarConsulta(CONSULTAR_TIPOLOGIAS, { busca: 'correr', altura_mm: 3000 }, dados).texto).toMatch(/DP-02 .*a medida NÃO cabe/)
        expect(executarConsulta(CONSULTAR_TIPOLOGIAS, { busca: 'maxim', altura_mm: 9000 }, dados).texto).toMatch(/DP-01 .*a medida cabe/)
    })

    it('nada achado é dito; a lista grande é cortada e o resto é contado, nunca escondido', () => {
        expect(executarConsulta(CONSULTAR_TIPOLOGIAS, { busca: 'basculante' }, dados).texto).toBe('Nenhuma tipologia do catálogo da empresa tem todas essas palavras com essa abertura.')
        const muitas: DadosDaConsulta = { candidatos: Array.from({ length: MAXIMO_POR_CONSULTA + 3 }, (_, k) => cand(`X-${k}`, 'JANELA DE CORRER', 'Correr')), cores: [] }
        const t = executarConsulta(CONSULTAR_TIPOLOGIAS, {}, muitas).texto.split('\n')
        expect(t).toHaveLength(MAXIMO_POR_CONSULTA + 2)
        expect(t.at(-1)).toBe('… e mais 3: refine a busca.')
    })
})

describe('conferir_tipologia', () => {
    it('o código cru é a identidade; o que não existe é dito; porta numa JANELA não serve', () => {
        expect(executarConsulta(CONFERIR_TIPOLOGIA, { codigo: 'dp-02' }, dados).texto).toBe('dp-02: não existe no catálogo da empresa.')
        expect(executarConsulta(CONFERIR_TIPOLOGIA, { codigo: 'DP-02', abertura: 'porta', altura_mm: 1200 }, dados).texto)
            .toMatch(/^DP-02 .*a medida cabe \| NÃO serve: a descrição é de janela e foi dito porta$/)
        expect(executarConsulta(CONFERIR_TIPOLOGIA, { codigo: 'DP-02', abertura: 'janela' }, dados).texto).not.toContain('NÃO serve')
        expect(executarConsulta(CONFERIR_TIPOLOGIA, {}, dados)).toEqual({ texto: 'Informe o código da tipologia em "codigo".', erro: true })
    })
})

describe('as outras', () => {
    it('as cores da empresa; a ferramenta que não existe é erro de uso, nunca exceção', () => {
        expect(executarConsulta(CONSULTAR_CORES, {}, dados).texto).toBe('Cores da empresa: BRANCO, PRETO')
        expect(executarConsulta(CONSULTAR_CORES, {}, { candidatos: [], cores: [] }).texto).toBe('A empresa não tem cores cadastradas.')
        expect(executarConsulta('apagar_tudo', {}, dados)).toEqual({ texto: 'A ferramenta apagar_tudo não existe.', erro: true })
    })

    it('nenhuma ferramenta recebe empresa: o tenant não é parâmetro, e nada além do declarado entra', () => {
        for (const f of FERRAMENTAS_DE_CONSULTA) {
            expect(Object.keys(f.input_schema.properties).filter((k) => /tenant|empresa|conta/i.test(k))).toEqual([])
            expect(f.input_schema.additionalProperties).toBe(false)
        }
    })
})
