/**
 * O CICLO DE CONSULTA (etapa 2 do plano do agente orçamentista, 08/12/2026): as ferramentas só de leitura, sobre o que o servidor leu da empresa.
 */
import { CONFERIR_PROPOSTA, CONFERIR_TIPOLOGIA, CONSULTAR_CORES, INSTRUCAO_DO_CICLO, CONSULTAR_TIPOLOGIAS, FERRAMENTAS_DE_CONSULTA, MAXIMO_POR_CONSULTA, executarConsulta, type DadosDaConsulta } from '@/lib/atendimentos-ia/ciclo-de-consulta'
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

/** A CONFERÊNCIA DO RASCUNHO (08/12/2026): o caso 05 da avaliação — a mesma medida em duas linhas de 1 — é o primeiro que ela tem de pegar. */
describe('conferir_proposta', () => {
    const conferir = (itens: unknown) => executarConsulta(CONFERIR_PROPOSTA, { itens }, dados)
    it('a mesma medida e o mesmo tipo em duas linhas: junte; com tipologia diferente dita, não acusa', () => {
        const t = conferir([{ largura_mm: 800, altura_mm: 800, quantidade: 1, abertura: 'janela' }, { largura_mm: 800, altura_mm: 800, quantidade: 1, abertura: 'janela' }]).texto
        expect(t).toContain('item 2: a mesma medida 800 x 800 do item 1 — junte numa linha só')
        expect(t).toContain('2 esquadrias, 2 unidades no total.')
        expect(conferir([{ largura_mm: 800, altura_mm: 800, tipologia: 'DP-02' }, { largura_mm: 800, altura_mm: 800, tipologia: 'DP-01' }]).texto).toMatch(/^Nenhum problema\./)
        // porta e janela da mesma medida são esquadrias diferentes
        expect(conferir([{ largura_mm: 800, altura_mm: 2100, abertura: 'porta' }, { largura_mm: 800, altura_mm: 2100, abertura: 'janela' }]).texto).toMatch(/^Nenhum problema\./)
    })
    it('a soma dos ambientes tem de bater com a quantidade', () => {
        expect(conferir([{ largura_mm: 800, altura_mm: 2100, quantidade: 4, ambientes: [{ ambiente: 'Dormitório', quantidade: 2 }, { ambiente: 'Banho', quantidade: 1 }] }]).texto)
            .toContain('item 1: a soma dos ambientes é 3 e a quantidade é 4')
        expect(conferir([{ largura_mm: 800, altura_mm: 2100, quantidade: 3, ambientes: [{ ambiente: 'Dormitório', quantidade: 2 }, { ambiente: 'Banho', quantidade: 1 }] }]).texto)
            .toBe('Nenhum problema. 1 esquadria, 3 unidades no total.')
    })
    it('a medida que falta é acusada, e não se estima', () => {
        expect(conferir([{ largura_mm: 800, quantidade: 1 }]).texto).toContain('item 1: falta a altura (não estime')
    })
    it('a tipologia: inexistente, contra porta/janela, e fora dos limites', () => {
        expect(conferir([{ largura_mm: 800, altura_mm: 800, tipologia: 'XX-9' }]).texto).toContain('a tipologia XX-9 não existe')
        expect(conferir([{ largura_mm: 900, altura_mm: 2100, tipologia: 'DP-02', abertura: 'porta' }]).texto).toContain('item 1: DP-02 é janela e foi dito porta')
        expect(conferir([{ largura_mm: 900, altura_mm: 3000, tipologia: 'DP-02' }]).texto).toContain('a medida não cabe nos limites da DP-02 (L sem limite no arquivo, A 388 a 2439)')
    })
    it('a cor fora da lista é acusada; a da lista, sem acento e sem caixa, não', () => {
        expect(conferir([{ largura_mm: 800, altura_mm: 800, cor_perfil: 'Roxo' }]).texto).toContain('a cor Roxo não está na lista da empresa (BRANCO, PRETO)')
        expect(conferir([{ largura_mm: 800, altura_mm: 800, cor_perfil: 'branco' }]).texto).toMatch(/^Nenhum problema\./)
    })
    it('o total soma as quantidades (a não dita é 1); rascunho vazio é erro de uso', () => {
        expect(conferir([{ largura_mm: 800, altura_mm: 2100, quantidade: 4 }, { largura_mm: 700, altura_mm: 2100 }]).texto).toBe('Nenhum problema. 2 esquadrias, 5 unidades no total.')
        expect(conferir([])).toEqual({ texto: 'Mande o rascunho em "itens": uma entrada por esquadria.', erro: true })
    })
    it('a ferramenta está no ciclo, e a instrução manda conferir antes de gravar', () => {
        expect(FERRAMENTAS_DE_CONSULTA.map((f) => f.name)).toContain(CONFERIR_PROPOSTA)
        expect(INSTRUCAO_DO_CICLO).toContain('chame conferir_proposta com o rascunho e corrija o que ela apontar')
        // 21/12/2026: o mais específico vale mais (o levantamento 43: a legenda dizia preto, o rodapé da ficha, à mão, dizia branco; a cerejeira circulada nos itens 11 a 14)
        expect(INSTRUCAO_DO_CICLO).toContain('O MAIS ESPECÍFICO VALE MAIS')
        // a cor, dita de forma direta: com só a ordem, a cor da legenda venceu o rodapé em 3 de 4 rodadas do caso 07 (21/12/2026)
        expect(INSTRUCAO_DO_CICLO).toContain('a cor da legenda da mensagem NÃO a substitui')
        expect(INSTRUCAO_DO_CICLO.indexOf('a observação escrita à mão para a ficha toda')).toBeLessThan(INSTRUCAO_DO_CICLO.indexOf('a legenda da mensagem'))
    })
})

/** O ESFORÇO pelo modo e pelo anexo (09/12/2026, `docs/agente/avaliacao/2026-12-09-compreensao-r1.md`: em `high`, a planta completa passou do prazo). */
describe('esforcoDaPrimeiraChamada', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { esforcoDaPrimeiraChamada } = require('@/lib/atendimentos-ia/agente-novo') as typeof import('@/lib/atendimentos-ia/agente-novo')
    it('21/12/2026: low nos dois — o texto vai ao Haiku, onde o high passou do prazo; com foto ou PDF, o Sonnet, low', () => {
        expect(esforcoDaPrimeiraChamada(false)).toBe('low')
        expect(esforcoDaPrimeiraChamada(true)).toBe('low')
    })
})
