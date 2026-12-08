/**
 * @jest-environment node
 *
 * PORTÃO — o leitor do catálogo de agentes (0135, 04/12/2026), a parte PURA: a ordem de leitura da instrução (empresa só se alterou → catálogo → nada),
 * a montagem dos textos dos agentes e a FALTA DE CONFIGURAÇÃO nomeada (nunca um prompt pela metade, nunca texto de reserva no código).
 */
import {
    FaltaDeConfiguracao, SLOTS_LIDOS, SLOT_DA_LEITURA_DO_CROQUI, fraseDaEtapaSemInstrucao, fraseDoAgenteSemTexto, instrucaoEfetiva, juntarSecoes, montarTextosDosAgentes,
} from '@/lib/atendimentos-ia/catalogo-de-agentes'
import type { AgenteDoCatalogo, SecaoDoAgente } from '@/utils/atendimentos-ia-agentes'

describe('instrucaoEfetiva — a ORDEM DE LEITURA: empresa (só se alterou) → catálogo → nada', () => {
    it('a empresa que ALTEROU e escreveu: a versão dela vale, aparada, mesmo com catálogo', () => {
        expect(instrucaoEfetiva({ instrucao: '  a da empresa  ', origem: 'EMPRESA' }, 'a do catálogo')).toEqual({ texto: 'a da empresa', fonte: 'EMPRESA' })
    })
    it('a empresa que NÃO alterou (cópia marcada CATALOGO): vale o catálogo, ainda que a cópia dela tenha texto velho — mudar o catálogo vale na hora', () => {
        expect(instrucaoEfetiva({ instrucao: 'cópia velha', origem: 'CATALOGO' }, 'a do catálogo novo')).toEqual({ texto: 'a do catálogo novo', fonte: 'CATALOGO' })
    })
    it('a empresa marcada EMPRESA mas com texto vazio não "alterou" nada: cai para o catálogo', () => {
        expect(instrucaoEfetiva({ instrucao: '   ', origem: 'EMPRESA' }, 'a do catálogo')).toEqual({ texto: 'a do catálogo', fonte: 'CATALOGO' })
    })
    it('nem a empresa nem o catálogo: NENHUMA — a falta é de quem chama, nunca um texto inventado', () => {
        expect(instrucaoEfetiva({ instrucao: '', origem: 'CATALOGO' }, null)).toEqual({ texto: '', fonte: 'NENHUMA' })
        expect(instrucaoEfetiva({ instrucao: 'cópia', origem: 'CATALOGO' }, '  ')).toEqual({ texto: '', fonte: 'NENHUMA' })
    })
})

const AGENTES: AgenteDoCatalogo[] = [
    { chave: 'BASE', nome: 'Prompt base', descricao: '', ordem: 1 },
    { chave: 'LEVANTAMENTO', nome: 'Agente de levantamento', descricao: '', ordem: 2 },
    { chave: 'REDACAO', nome: 'Redação da resposta', descricao: '', ordem: 3 },
    { chave: 'REFERENCIA', nome: 'Resolvedor de referência', descricao: '', ordem: 4 },
]
let seq = 0
const secao = (agente: string, slot: string, ordem: number, texto: string, emBrancoAntes = false): SecaoDoAgente => ({
    id: `s${++seq}`, agente, slot, ordem, tipo: 'REGRAS', titulo: 't', emBrancoAntes, texto, versao: 1, atualizadoEm: '2026-12-04T00:00:00Z',
})
const TODAS = (): SecaoDoAgente[] => [
    secao('BASE', 'UNICO', 1, 'base-a'), secao('BASE', 'UNICO', 2, 'base-b', true),
    secao('LEVANTAMENTO', 'ANTES', 1, 'antes'), secao('LEVANTAMENTO', 'DEPOIS', 1, 'depois'),
    secao('REDACAO', 'UNICO', 1, 'redacao'), secao('REFERENCIA', 'UNICO', 1, 'referencia'),
]

describe('montarTextosDosAgentes — o texto sai das seções, na ordem; sem texto, falta nomeada', () => {
    it('junta as seções do slot na ordem (não na ordem em que chegam), com a linha em branco quando a seção a pede', () => {
        const embaralhadas = [...TODAS()].reverse()
        const t = montarTextosDosAgentes(AGENTES, embaralhadas)
        expect(t).toEqual({ base: 'base-a\n\nbase-b', levantamentoAntes: 'antes', levantamentoDepois: 'depois', redacao: 'redacao', referencia: 'referencia', leituraDoCroqui: null })
    })
    it('o agente CROQUI é OPCIONAL: com seção, o texto (juntado na ordem); sem seção ou só com espaço, nulo — nunca falta de configuração', () => {
        expect(montarTextosDosAgentes(AGENTES, [...TODAS(), secao('CROQUI', 'UNICO', 2, 'croqui-b', true), secao('CROQUI', 'UNICO', 1, 'croqui-a')]).leituraDoCroqui).toBe('croqui-a\n\ncroqui-b')
        expect(montarTextosDosAgentes(AGENTES, TODAS()).leituraDoCroqui).toBeNull()
        expect(montarTextosDosAgentes(AGENTES, [...TODAS(), secao('CROQUI', 'UNICO', 1, '   ')]).leituraDoCroqui).toBeNull()
        // outro slot do CROQUI não é o que o código lê
        expect(montarTextosDosAgentes(AGENTES, [...TODAS(), secao('CROQUI', 'OUTRO', 1, 'x')]).leituraDoCroqui).toBeNull()
        expect(SLOT_DA_LEITURA_DO_CROQUI).toEqual({ agente: 'CROQUI', slot: 'UNICO' })
    })
    it('cada slot que o código lê tem um (agente, slot) — a lista é do código, o texto é do catálogo', () => {
        expect(SLOTS_LIDOS.map((s) => `${s.agente}/${s.slot}`)).toEqual(['BASE/UNICO', 'LEVANTAMENTO/ANTES', 'LEVANTAMENTO/DEPOIS', 'REDACAO/UNICO', 'REFERENCIA/UNICO'])
    })
    it.each(SLOTS_LIDOS.map((s) => [s.agente, s.slot] as const))('sem nenhuma seção em %s/%s: FaltaDeConfiguracao nomeando o agente e a parte', (agente, slot) => {
        const sem = TODAS().filter((x) => !(x.agente === agente && x.slot === slot))
        const nome = AGENTES.find((a) => a.chave === agente)!.nome
        let erro: unknown
        try { montarTextosDosAgentes(AGENTES, sem) } catch (e) { erro = e }
        expect(erro).toBeInstanceOf(FaltaDeConfiguracao)
        expect((erro as FaltaDeConfiguracao).frase).toBe(fraseDoAgenteSemTexto(nome, slot))
        expect((erro as FaltaDeConfiguracao).frase).toContain('verifique o catálogo em Agentes')
    })
    it('seção só com espaços é a mesma falta (texto em branco não é texto)', () => {
        const brancas = TODAS().map((x) => (x.agente === 'REDACAO' ? { ...x, texto: '   ' } : x))
        expect(() => montarTextosDosAgentes(AGENTES, brancas)).toThrow(FaltaDeConfiguracao)
    })
})

describe('as frases de falta e a junção', () => {
    it('a etapa sem instrução diz o número, o rótulo e a família, e manda ver o catálogo em Agentes', () => {
        expect(fraseDaEtapaSemInstrucao(1, 'Apanhado e levantamento de esquadrias', 'PVC'))
            .toBe('Falta de configuração — a etapa 1 ("Apanhado e levantamento de esquadrias") da família PVC está sem instrução: verifique o catálogo em Agentes.')
    })
    it('juntarSecoes: a primeira não leva separador; quebra simples ou linha em branco conforme a seção pede', () => {
        expect(juntarSecoes([{ texto: 'a', emBrancoAntes: true }, { texto: 'b', emBrancoAntes: false }, { texto: 'c', emBrancoAntes: true }])).toBe('a\nb\n\nc')
    })
})
