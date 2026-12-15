/**
 * @jest-environment node
 */
/**
 * PORTÃO — a roldana pelo peso da folha (dono do produto, 14/12/2026; `roldana-pelo-peso.ts`): o peso da folha = (vidros: área × espessura × 2,5 +
 * perfis: comprimento × kg/m) ÷ folhas (roldanas ÷ 2); a variável de roldana com kg em todas as opções vai à mais leve que aguenta; a dita pelo
 * vendedor e a roldana fixa só são conferidas; acima da maior capacidade, falta nomeada. Uma tipologia sintética de 2 folhas: perfil P1 (4 × H,
 * 1 kg/m), vidro 2 panos (L/2 × H), roldanas 4 (2 por folha), R = 200 kg ou 350 kg.
 */
import { levantarBarras } from '@/lib/atendimentos-ia/levantamento-de-barras'
import type { Tipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { kgDoTexto, opcaoPeloPeso, pesoDaFolha, variavelDaRoldana } from '@/lib/atendimentos-ia/roldana-pelo-peso'

const R_200_350 = { variavel: 'R', descricao: 'ROLDANA 200 KG OU 350 KG POR FOLHA', padrao: '1', condicao: 'sempre', opcoes: '1 = ROLDANA 200 KG POR FOLHA [1]; 2 = ROLDANA 350 KG POR FOLHA [2]', condicao_opcoes: null as string | null }
function tipologia(o: { comVariavel?: boolean; semKg?: boolean } = {}): Tipologia {
    const comVariavel = o.comVariavel ?? true
    return {
        codigo: 'T2F', detalhe: { larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null },
        variaveis: comVariavel ? [R_200_350] : [],
        formulas: [], validacoes: [],
        perfis: [{ perfil: 'P1/VEZA', descricao: 'MONTANTE DA FOLHA', corte: '90/90', qtd: '4', medida: 'H', posicao: 'Altura', esp_vidro: null, condicao: 'sempre', obs: null }],
        insumos: comVariavel
            ? [{ insumo: 'ROL-A', descricao: 'ROLDANA DUPLA ATÉ 200 KG POR FOLHA', qtd: '4', condicao: '(R=1)', esp_vidro: null, obs: null },
                { insumo: 'ROL-B', descricao: 'ROLDANA DUPLA ATÉ 350 KG POR FOLHA', qtd: '4', condicao: '(R=2)', esp_vidro: null, obs: null }]
            : [{ insumo: 'ROL-A', descricao: o.semKg ? 'ROLDANA DUPLA COM REGULAGEM' : 'ROLDANA DUPLA ATÉ 200 KG POR FOLHA', qtd: '4', condicao: 'sempre', esp_vidro: null, obs: null }],
        vidros: [{ vidro: 'V', largura: 'L/2', altura: 'H', qtd: '2', fixacao: null, condicao: 'sempre', esp_vidro: null }],
    } as unknown as Tipologia
}
const ITENS = [{ codigo: 'P1 BRANCO', referencia_perfil: 'P1', cor: 'BRANCO', descricao: 'MONTANTE DA FOLHA', medida_barra_m: 6, valor_barra_interno: 60, valor_metro_interno: 10, peso: 1 }]
function levantar(o: { L: number; H: number; esp: number | null; escolhas?: Record<string, number>; porPadrao?: string[]; t?: Tipologia; itens?: typeof ITENS }) {
    const r = levantarBarras({
        cor: 'BRANCO', coresFixas: {}, tipologias: { T2F: o.t ?? tipologia() }, regras: [], itens: (o.itens ?? ITENS) as never, serra_mm: 5, cores: [],
        esquadrias: [{ tipologia: 'T2F', L_mm: o.L, H_mm: o.H, quantidade: 1, escolhas: o.escolhas, espessura_vidro_mm: o.esp, ...(o.porPadrao ? { escolhasPorPadrao: o.porPadrao } : {}) }],
    })
    if (!('esquadrias' in r)) throw new Error(JSON.stringify(r))
    const e = r.esquadrias[0]
    return { roldanas: e.insumos.filter((i) => /ROLDANA/.test(i.descricao ?? '')).map((i) => `${i.codigo}×${i.quantidade}`), faltas: e.faltasDoAvaliador.map((f) => f.mensagem) }
}

describe('as funções puras', () => {
    it('os kg do texto, e a variável de roldana só quando TODAS as opções dizem os kg', () => {
        expect([kgDoTexto('ROLDANA DUPLA (2 UNI) 80KG P/FOLHA'), kgDoTexto('ROLDANA 350 KG POR FOLHA'), kgDoTexto('ROLDANA DUPLA COM REGULAGEM')]).toEqual([80, 350, null])
        expect(variavelDaRoldana(tipologia())).toEqual({ variavel: 'R', opcoes: [{ valor: 1, kg: 200, rotulo: 'ROLDANA 200 KG POR FOLHA' }, { valor: 2, kg: 350, rotulo: 'ROLDANA 350 KG POR FOLHA' }] })
        expect(variavelDaRoldana({ variaveis: [{ ...R_200_350, opcoes: '1 = ROLDANA DUPLA COM REGULAGEM [1]; 2 = ROLDANA(150 KG POR FOLHA) [2]' }] } as never)).toBeNull()
        expect(opcaoPeloPeso(variavelDaRoldana(tipologia())!, 200)!.kg).toBe(200)
        expect(opcaoPeloPeso(variavelDaRoldana(tipologia())!, 200.01)!.kg).toBe(350)
        expect(opcaoPeloPeso(variavelDaRoldana(tipologia())!, 351)).toBeNull()
    })
    it('o peso da folha: vidro (área × espessura × 2,5) + perfis (m × kg/m), ÷ folhas pelo código com mais roldanas', () => {
        const r = { pecas: [{ codigo: 'P1/VEZA', comprimento_mm: 2500, quantidade: 4 }], vidros: [{ vidro: 'V', largura_mm: 1000, altura_mm: 2500, quantidade: 2, fixacao: null as string | null }],
            insumos: [{ codigo: 'ROL-A', descricao: 'ROLDANA DUPLA', quantidade: 4 }, { codigo: 'ROL-S', descricao: 'ROLDANA SIMPLES', quantidade: 4 }, { codigo: 'FEC', descricao: 'FECHO', quantidade: 9 }, { codigo: 'ROLETE-1710', descricao: 'FECHADURA ROLETE 1710', quantidade: 9 }] }
        // o ROLETE da pivotante ("FECHADURA ROLETE") não é roldana: não conta as folhas
        // 5 m² × 10 mm × 2,5 = 125 kg; 4 × 2,5 m × 1 kg/m = 10 kg; 135 ÷ 2 folhas (4 roldanas do código maior, não 8)
        expect(pesoDaFolha(r, 10, ITENS)).toEqual({ ok: true, kg_por_folha: 67.5, folhas: 2, kg_vidro: 125, kg_perfis: 10 })
        expect(pesoDaFolha(r, null, ITENS)).toEqual({ ok: false, motivo: 'ESPESSURA_DO_VIDRO_AUSENTE' })
        expect(pesoDaFolha(r, 10, [{ ...ITENS[0], peso: null }])).toEqual({ ok: false, motivo: 'PESO_DO_PERFIL_AUSENTE', codigos: ['P1/VEZA'] })
        expect(pesoDaFolha({ ...r, insumos: [] }, 10, ITENS)).toEqual({ ok: false, motivo: 'SEM_ROLDANA' })
    })
})

describe('a roldana no cálculo (levantarBarras)', () => {
    // L 4000 × H 3000: vidro 2 panos 2 × 3 = 12 m²; perfis 4 × 3 m × 1 kg/m = 12 kg
    it('folha leve: a roldana de 200 kg (a mais leve que aguenta), sem falta', () => {
        expect(levantar({ L: 4000, H: 3000, esp: 12, escolhas: { R: 1 }, porPadrao: ['R'] })).toEqual({ roldanas: ['ROL-A×4'], faltas: [] }) // (360 + 12) ÷ 2 = 186 kg
    })
    it('folha pesada: o cálculo troca para a de 350 kg sozinho, mesmo com o padrão 200 na escolha', () => {
        expect(levantar({ L: 4000, H: 3000, esp: 20, escolhas: { R: 1 }, porPadrao: ['R'] })).toEqual({ roldanas: ['ROL-B×4'], faltas: [] }) // (600 + 12) ÷ 2 = 306 kg
        expect(levantar({ L: 4000, H: 3000, esp: 20 })).toEqual({ roldanas: ['ROL-B×4'], faltas: [] }) // sem escolha: o padrão do motor também cede
    })
    it('acima da maior roldana: a de 350 kg e a falta nomeada com o peso', () => {
        const r = levantar({ L: 4000, H: 3000, esp: 30, escolhas: { R: 1 }, porPadrao: ['R'] }) // (900 + 12) ÷ 2 = 456 kg
        expect(r.roldanas).toEqual(['ROL-B×4'])
        expect(r.faltas).toEqual(['a folha pesa 456,0 kg (vidro + perfis, por folha) e a maior roldana desta tipologia aguenta 350,0 kg (ROLDANA 350 KG POR FOLHA): confira a medida, o vidro ou a tipologia'])
    })
    it('a roldana que o VENDEDOR disse fica, e só é conferida', () => {
        expect(levantar({ L: 4000, H: 3000, esp: 20, escolhas: { R: 1 } })).toEqual({ roldanas: ['ROL-A×4'],
            faltas: ['a folha pesa 306,0 kg (vidro + perfis, por folha) e a maior roldana desta tipologia aguenta 200,0 kg (ROLDANA 200 KG POR FOLHA): confira a medida, o vidro ou a tipologia'] })
        expect(levantar({ L: 4000, H: 3000, esp: 12, escolhas: { R: 2 } })).toEqual({ roldanas: ['ROL-B×4'], faltas: [] })
    })
    it('a roldana FIXA (sem variável) é conferida pela capacidade da descrição; sem kg escrito, nada muda', () => {
        expect(levantar({ L: 4000, H: 3000, esp: 12, t: tipologia({ comVariavel: false }) })).toEqual({ roldanas: ['ROL-A×4'], faltas: [] })
        expect(levantar({ L: 4000, H: 3000, esp: 20, t: tipologia({ comVariavel: false }) }).faltas).toHaveLength(1)
        expect(levantar({ L: 4000, H: 3000, esp: 30, t: tipologia({ comVariavel: false, semKg: true }) })).toEqual({ roldanas: ['ROL-A×4'], faltas: [] })
        // sem capacidade escrita, nem a falta de dado vira falta: não há o que conferir
        expect(levantar({ L: 4000, H: 3000, esp: null, t: tipologia({ comVariavel: false, semKg: true }) })).toEqual({ roldanas: ['ROL-A×4'], faltas: [] })
    })
    it('faltou dado: o peso do perfil ou a espessura do vidro — falta nomeada, a roldana do padrão fica', () => {
        expect(levantar({ L: 4000, H: 3000, esp: 12, itens: [{ ...ITENS[0], peso: null as never }] }).faltas)
            .toEqual(['o peso da folha não sai, e a roldana não é conferida: falta o peso por metro do perfil P1/VEZA na tabela'])
        expect(levantar({ L: 4000, H: 3000, esp: null }).faltas).toContain('o peso da folha não sai, e a roldana não é conferida: falta a espessura do vidro')
    })
})

describe('a ROL-20089 até 200 kg e a ROL-19808 até 350 kg nas 16 tipologias (dono do produto, 14/12/2026; migrações 20261214000700 e 000800)', () => {
    // as opções lidas da PRÓPRIA migração de correção (a 000800 troca o texto que a 000700 gravou): o que o banco tem
    const sql = require('fs').readFileSync(require('path').join(__dirname, '../../../supabase/migrations/20261214000800_roldana_20089_200_kg.sql'), 'utf8') as string
    const opcoes = /SET opcoes = '([^']*)'/.exec(sql)![1]
    const v = variavelDaRoldana({ variaveis: [{ ...R_200_350, opcoes }] } as never)!
    it('a ROL-20089 até 200 kg; acima, a ROL-19808 até 350 kg; acima de 350, nenhuma (falta nomeada no cálculo)', () => {
        expect(v.opcoes.map((o) => [o.valor, o.kg])).toEqual([[1, 200], [2, 350]])
        expect([opcaoPeloPeso(v, 150.01)!.valor, opcaoPeloPeso(v, 200)!.valor, opcaoPeloPeso(v, 200.01)!.valor, opcaoPeloPeso(v, 350)!.valor, opcaoPeloPeso(v, 350.01)]).toEqual([1, 1, 2, 2, null])
    })
})
