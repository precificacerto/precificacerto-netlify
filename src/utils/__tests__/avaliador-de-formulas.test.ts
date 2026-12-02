/**
 * PORTÃO — o AVALIADOR DE FÓRMULAS (`src/lib/atendimentos-ia/avaliador-de-formulas.ts`), começando
 * SÓ pela DP-02: dadas a tipologia, L e H em mm e as escolhas das variáveis, a lista de PEÇAS que o
 * agrupador de barras recebe.
 *
 * O FIXTURE (`src/lib/atendimentos-ia/abas-do-motor-wolff-DP-02.json`) foi extraído pelo dono do produto do
 * Motor_Wolf_PVC.xlsx em 24/10/2026 e copiado aqui como veio, aba por aba — MENOS a aba
 * 'Fórmulas da família (EUROPA 42)' (68 linhas), que o avaliador não lê. As linhas da família que
 * este portão compara estão citadas no bloco (9), com a fonte.
 *
 * ═════ O ORÁCULO É A CONTA DA DP-02, FEITA À MÃO — NÃO A COLUNA "Em L/H" DA FAMÍLIA ═════
 * O pedido mandava conferir cada comprimento contra "Em L/H" da família. Medido no próprio fixture:
 * a família mostra a fórmula MAIS COMUM entre 109 tipologias ("% padrão"), com as variáveis da
 * família (NF = 4, NP = 3), e a DP-02 tem fórmula PRÓPRIA na aba 'Fórmulas' — HFOL = HMC−88.4
 * (família 87,8), LFOL com 66·QMA (família 92), HREFF = HFOL−80−80 (família 106), LTRI = LMC−104.2
 * (família 104), NF = 2. Conferir contra a família faria o portão exigir números que a DP-02 nunca
 * produz. A divergência está medida, variável a variável, no bloco (9).
 *
 * AS CONTAS À MÃO, L = 1200, H = 1000, X = Y = 0 (WOLFIL/WOLFIH), SPVCAL = WOLSPVC = 6, NF = 2,
 * NP = 2, QMA = NF−1 = 1, &ARI = 33 (ARI = 1: "[33,00]"), &MAE = 50 (MAE = 2: "[50,00]"):
 *   LMC  = L−X = 1200                    HMC  = H−Y = 1000
 *   LARI = (L−X)+(&ARI·2) = 1266         HARI = (H−Y)+(&ARI·2) = 1066
 *   LARE = L+&MAE = 1250                 HARE = H+&MAE = 1050
 *   LFOL = (LMC−86.4+66·QMA)/NF = 1179.6/2 = 589.8
 *   HFOL = HMC−88.4 = 911.6
 *   LREFF = LFOL−160 = 429.8             HREFF = HFOL−160 = 751.6
 *   LREFM = LMC−164 = 1036               HREFM = HMC−164 = 836
 *   LTRI = LMC−104.2 = 1095.8
 *   LBAG = LFOL−100 = 489.8              HBAG = HFOL−100 = 811.6
 *   Qtd do BZ0012 = ⌈(1200/450+1)·2⌉ + ⌈(1000/450+1)·2⌉ = ⌈7,333…⌉ + ⌈6,444…⌉ = 8 + 7 = 15
 *
 * A OPÇÃO SEM COLCHETE. Até 25/10/2026, `&MAE` sem colchete era ERRO, e os padrões da DP-02 (ARE 1,
 * MAE 1 = "MEDIDA DO VÃO (CORTE 45/45)") não fechavam. Desde a decisão do dono do produto daquela data,
 * a opção sem colchete e sem acréscimo no nome vale 0 mm, e a que anuncia acréscimo ("+50") sem o
 * colchete continua recusa. É o caso (5). MAE = 2 ("[50,00]") é o caso (4); ARE = 2, o caso (6).
 *
 * Cada caso fica VERMELHO sem a sua regra: a bateria está em `scripts/harness/avaliador-de-formulas/`.
 */

/* eslint-disable @typescript-eslint/no-require-imports */
// Lido DENTRO dos casos: no commit do portão o módulo ainda não existe, e cada caso tem de ficar
// vermelho por conta própria.
type Avaliador = typeof import('@/lib/atendimentos-ia/avaliador-de-formulas')
const A = () => require('@/lib/atendimentos-ia/avaliador-de-formulas') as Avaliador
type Agrupador = typeof import('@/lib/atendimentos-ia/agrupador-de-barras')
const G = () => require('@/lib/atendimentos-ia/agrupador-de-barras') as Agrupador
const FIXTURE = require('@/lib/atendimentos-ia/abas-do-motor-wolff-DP-02.json')
/* eslint-enable @typescript-eslint/no-require-imports */
// O estreitamento é por `'recusas' in r` / `'recusa' in r`: com `strictNullChecks: false`, o tsc não
// estreita a união pelo booleano `ok`.

// Este arquivo é MÓDULO (o `export {}` no fim): sem import nem export, o tsc o trataria como script
// de escopo GLOBAL, e `Agrupador`, `ok` e `avaliar` colidiriam com os de agrupador-de-barras.test.ts —
// medido: 40 erros novos de tsc, com o jest verde.
type Linha = Record<string, unknown>

function dp02() {
    const r = A().lerTipologia(FIXTURE, 'DP-02')
    if ('recusas' in r) throw new Error('fixture recusado: ' + r.recusas.map((x) => x.mensagem).join(' | '))
    return r.tipologia
}
type Entrada = { L_mm: number; H_mm: number; escolhas?: Record<string, number>; espessura_vidro_mm?: number | null }
function avaliar(e: Entrada, tipologia = dp02()) {
    return A().avaliarTipologia({ tipologia, ...e })
}
function ok(e: Entrada, tipologia = dp02()) {
    const r = avaliar(e, tipologia)
    if ('recusas' in r) throw new Error('recusado: ' + r.recusas.map((x) => x.mensagem).join(' | '))
    return r
}
function texto(t: string, valores: Record<string, number> = {}) {
    return A().avaliarTexto(t, valores)
}
function valor(t: string, valores: Record<string, number> = {}) {
    const r = texto(t, valores)
    if ('recusa' in r) throw new Error('recusado: ' + r.recusa.mensagem)
    return r.valor
}
function recusa(t: string, valores: Record<string, number> = {}) {
    const r = texto(t, valores)
    if (!('recusa' in r)) throw new Error('esperava recusa, veio ' + JSON.stringify(r.valor))
    return r.recusa
}
/** A peça como o portão a compara: os seis campos, nesta ordem. */
const p = (codigo: string, descricao: string, comprimento_mm: number, quantidade: number, corte: string, posicao: string) =>
    ({ codigo, descricao, comprimento_mm, quantidade, corte, posicao })

/** Uma tipologia sintética, para os casos que a DP-02 não exercita (ciclo, quantidade, nome solto). */
function sintetica(o: { formulas?: Array<[string, string]>; perfis?: Linha[]; variaveis?: Linha[] }) {
    return {
        codigo: 'SINT',
        detalhe: { larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: null as number | null },
        variaveis: (o.variaveis ?? []) as never,
        formulas: (o.formulas ?? []).map(([variavel, formula]) => ({ variavel, formula })),
        perfis: (o.perfis ?? []).map((x) => ({ perfil: 'P/SINT', descricao: 'PEÇA', corte: '90/90', qtd: '1', medida: '100', posicao: 'Largura', esp_vidro: null as string | null, condicao: 'sempre', ...x })) as never,
        validacoes: [] as Array<{ condicao: string; mensagem: string }>,
    }
}

// ═══════════════════════════════════════════════════════════════════════════════════════
describe('(1) o PARSER — aritmética exata, precedência, funções, e nada de eval', () => {
    it('precedência e associatividade: 2+3*4 = 14, (2+3)*4 = 20, 10-4-3 = 3, 12/4/3 = 1', () => {
        expect(valor('2+3*4')).toBe(14)
        expect(valor('(2+3)*4')).toBe(20)
        expect(valor('10-4-3')).toBe(3)
        expect(valor('12/4/3')).toBe(1)
    })

    it('a conta é EXATA: (0.1+0.2)=0.3 é verdadeiro, e ARREDMAIOR((0.1+0.2)*10) é 3 — em ponto flutuante daria 4', () => {
        // medido: em JavaScript, (0.1+0.2)*10 = 3.0000000000000004, e Math.ceil dá 4
        expect((0.1 + 0.2) * 10).not.toBe(3)
        expect(valor('(0.1+0.2)=0.3')).toBe(true)
        expect(valor('ARREDMAIOR((0.1+0.2)*10)')).toBe(3)
    })

    it('0101: o MENOS UNÁRIO — "(-0.5*L+3.5*H+6080)" da CAL-14498, "/-16395.25", "-(2+3)" e "2*-3"', () => {
        expect(valor('-5')).toBe(-5)
        expect(valor('-2*3')).toBe(-6)
        expect(valor('2*-3')).toBe(-6)
        expect(valor('10/-4')).toBe(-2.5)
        expect(valor('-(2+3)')).toBe(-5)
        expect(valor('ROUND((-0.5*1500+3.5*1200+6080)/1000)')).toBe(10)
        expect(valor('ROUND(((1500-0)-260162.4)/-16395.25)')).toBe(16)
        expect(valor('--2')).toBe(2)
        expect(valor('+3')).toBe(3)
        // a subtração de sempre continua: 10-4-3 = 3, e o sinal não vira operador binário escondido
        expect(valor('10-4-3')).toBe(3)
    })

    it('ARREDMAIOR é o teto: 2.1 → 3, 2 → 2, e (900/450+1)*2 = 6 fica 6', () => {
        expect(valor('ARREDMAIOR(2.1)')).toBe(3)
        expect(valor('ARREDMAIOR(2)')).toBe(2)
        expect(valor('ARREDMAIOR(((900/450)+1)*2)')).toBe(6)
    })

    it('comparações e lógica: =, >, <, >=, <=, and, or', () => {
        expect(valor('(1=1) and (2>3)')).toBe(false)
        expect(valor('(1=1) or (2>3)')).toBe(true)
        expect(valor('(2>=2) and (2<=2) and (1<2)')).toBe(true)
        expect(valor('A=3', { A: 3 })).toBe(true)
    })

    it('IIF escolhe o ramo E SÓ AVALIA O RAMO ESCOLHIDO: IIF(1<3,5,1/0) = 5', () => {
        expect(valor('IIF(1<3,5,6)')).toBe(5)
        expect(valor('IIF(4<3,5,6)')).toBe(6)
        expect(valor('IIF(1<3,5,1/0)')).toBe(5)
    })

    it('and e or também só avaliam o lado que decide: (1=2) and (1/0=1) é falso, (1=1) or (1/0=1) é verdadeiro', () => {
        // DECISÃO, não medição: nenhuma condição da DP-02 depende disto. É a mesma regra do IIF — o lado
        // que não decide não é avaliado —, escrita aqui para que a afirmação do cabeçalho tenha portão.
        expect(valor('(1=2) and (1/0=1)')).toBe(false)
        expect(valor('(1=1) or (1/0=1)')).toBe(true)
    })

    it('nomes vêm dos valores dados', () => {
        expect(valor('(L-X)+(33*2)', { L: 1200, X: 0 })).toBe(1266)
    })

    it('RECUSAS NOMEADAS: função desconhecida, IIF com 4 argumentos, parênteses abertos, caractere estranho, divisão por zero, tipo errado, nome sem valor', () => {
        expect(recusa('SOMA(1,2)')).toEqual(expect.objectContaining({ motivo: 'FUNCAO_DESCONHECIDA', formula: 'SOMA(1,2)' }))
        expect(recusa('IIF(M=1,80,64,8)', { M: 1 })).toEqual(expect.objectContaining({ motivo: 'ARGUMENTOS_DA_FUNCAO' }))
        expect(recusa('(1+2')).toEqual(expect.objectContaining({ motivo: 'NAO_PARSEIA', formula: '(1+2' }))
        expect(recusa('1 $ 2')).toEqual(expect.objectContaining({ motivo: 'NAO_PARSEIA' }))
        expect(recusa('1/0')).toEqual(expect.objectContaining({ motivo: 'DIVISAO_POR_ZERO' }))
        expect(recusa('1+(2>1)')).toEqual(expect.objectContaining({ motivo: 'TIPO_ERRADO' }))
        expect(recusa('ZZZ+1')).toEqual(expect.objectContaining({ motivo: 'VARIAVEL_SEM_VALOR', variavel: 'ZZZ' }))
    })

    it('a vírgula decimal da família ("87,8") NÃO é número: é separador de argumento, e fora de função não parseia', () => {
        expect(recusa('(HMC-87,8)', { HMC: 1000 })).toEqual(expect.objectContaining({ motivo: 'NAO_PARSEIA' }))
    })

    it('o módulo não usa eval nem new Function', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fonte = require('fs').readFileSync(require('path').join(__dirname, '../../lib/atendimentos-ia/avaliador-de-formulas.ts'), 'utf8') as string
        const semComentario = fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
        expect(semComentario).not.toMatch(/\beval\s*\(/)
        expect(semComentario).not.toMatch(/new\s+Function\b/)
    })
})

describe('(2) a TIPOLOGIA é lida pelo NOME da coluna, nunca pela posição', () => {
    it('a DP-02: 19 variáveis, 21 fórmulas, 34 perfis, 1 validação, e os limites do detalhe', () => {
        const t = dp02()
        expect(t.variaveis).toHaveLength(19)
        expect(t.formulas).toHaveLength(21)
        expect(t.perfis).toHaveLength(34)
        expect(t.validacoes).toHaveLength(1)
        expect(t.detalhe).toEqual({ larg_min_mm: null, larg_max_mm: null, alt_min_mm: 388, alt_max_mm: 2439 })
    })

    it('com as colunas da aba Perfis em OUTRA ORDEM no cabeçalho, a tipologia lida é a mesma', () => {
        const abas = JSON.parse(JSON.stringify(FIXTURE))
        abas['Perfis'].cabecalho = [...abas['Perfis'].cabecalho].reverse()
        const r = A().lerTipologia(abas, 'DP-02')
        if ('recusas' in r) throw new Error('recusado')
        expect(r.tipologia).toEqual(dp02())
    })

    it('coluna que falta no cabeçalho é RECUSA nomeando a aba e a coluna', () => {
        const abas = JSON.parse(JSON.stringify(FIXTURE))
        abas['Perfis'].cabecalho = abas['Perfis'].cabecalho.filter((c: string) => c !== 'Medida')
        const r = A().lerTipologia(abas, 'DP-02')
        expect('recusas' in r && r.recusas).toEqual([expect.objectContaining({ motivo: 'CABECALHO_AUSENTE', aba: 'Perfis', coluna: 'Medida' })])
    })

    it('tipologia que não está no detalhe é recusada', () => {
        const r = A().lerTipologia(FIXTURE, 'DP-99')
        expect('recusas' in r && r.recusas.map((x) => x.motivo)).toEqual(['TIPOLOGIA_AUSENTE'])
    })
})

describe('(3) as VARIÁVEIS, as CONSTANTES do Leia-me e o &X', () => {
    it('as constantes do Leia-me: WOLFIL = 0, WOLFIH = 0, WOLSPVC = 6', () => {
        expect(A().CONSTANTES_DO_LEIA_ME).toEqual({ WOLFIL: 0, WOLFIH: 0, WOLSPVC: 6 })
    })

    it('X e Y saem do Padrão (WOLFIL/WOLFIH) e SPVCAL da fórmula (WOLSPVC): 0, 0 e 6', () => {
        const e = { tipologia: dp02(), L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 }
        expect(A().valorDaVariavel(e, 'X')).toBe(0)
        expect(A().valorDaVariavel(e, 'Y')).toBe(0)
        expect(A().valorDaVariavel(e, 'SPVCAL')).toBe(6)
    })

    it('a ESCOLHA vale sobre o Padrão: INT = 2 → IL42 e KT42 no lugar do IL36', () => {
        const r = ok({ L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2, INT: 2 }, espessura_vidro_mm: 6 })
        const codigos = r.pecas.map((x) => x.codigo)
        expect(codigos).toContain('IL42/WOLFF')
        expect(codigos).toContain('KT42/WOLFF')
        expect(codigos).not.toContain('IL36/WOLFF')
    })

    it('&ARI = 33: o número entre colchetes da opção ESCOLHIDA, com vírgula decimal', () => {
        const e = { tipologia: dp02(), L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 }
        expect(A().valorDaVariavel(e, 'LARI')).toBe(1266)
        expect(A().valorDaVariavel(e, 'HARI')).toBe(1066)
        expect(A().valorDaVariavel({ ...e, escolhas: { MAE: 3 } }, 'LARE')).toBe(1300)
    })

    it('escolha de variável que não existe é recusada; escolha fora das opções também', () => {
        const r1 = avaliar({ L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2, ZZZ: 1 }, espessura_vidro_mm: 6 })
        expect('recusas' in r1 && r1.recusas).toEqual([expect.objectContaining({ motivo: 'ESCOLHA_DESCONHECIDA', variavel: 'ZZZ' })])
        const r2 = avaliar({ L_mm: 1200, H_mm: 1000, escolhas: { MAE: 9 }, espessura_vidro_mm: 6 })
        expect('recusas' in r2 && r2.recusas).toEqual([expect.objectContaining({ motivo: 'ESCOLHA_FORA_DAS_OPCOES', variavel: 'MAE' })])
    })

    it('L e H têm de ser medidas positivas', () => {
        const r = avaliar({ L_mm: 0, H_mm: -5, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 })
        expect('recusas' in r && r.recusas.map((x) => x.motivo)).toEqual(['MEDIDA_INVALIDA', 'MEDIDA_INVALIDA'])
    })
})

describe('(4) A DP-02, L = 1200, H = 1000, MAE = 2, vidro 6 mm — peça a peça, conferida à mão', () => {
    const ENTRADA: Entrada = { L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 }

    // R5 (dono do produto, 17/11/2026): o corte sai como o WVetro o imprime, com o DECIMAL CORTADO (953,6 → 953). A conta do cabeçalho
    // continua exata (LTRI = 1095,8); a peça é 1095.
    it('as 17 peças, na ordem da aba, com o comprimento de cada uma conferido contra a conta do cabeçalho', () => {
        expect(ok(ENTRADA).pecas.map((x) => { const { linha, obs, ...resto } = x; void linha; void obs; return resto })).toEqual([
            p('BZ0006/WOLFF', 'GUARNIÇÃO', 1266, 2, '45/45', 'Largura'),                                              // linha 1: LARI
            p('BZ0006/WOLFF', 'GUARNIÇÃO', 1066, 2, '45/45', 'Altura'),                                               // linha 2: HARI
            p('BZ0012/WOLFF', 'BASE DE GUARNIÇAO', 10, 15, '90/90', 'Largura'),                                       // linha 3: Medida 10, Qtd 8+7
            p('BZ0010/WOLFF', 'APLIQUE - ARREMATE', 1250, 2, '90/90', 'Largura'),                                     // linha 12: LARE
            p('BZ0010/WOLFF', 'APLIQUE - ARREMATE', 1050, 2, '90/90', 'Altura'),                                      // linha 13: HARE
            p('HF88/WOLFF', 'MARCO DE CORRER - 2 TRILHOS', 1206, 2, '45S/45S', 'Largura'),                            // linha 19: LMC+6
            p('HF88/WOLFF', 'MARCO DE CORRER - 2 TRILHOS', 1006, 2, '45S/45S', 'Altura'),                             // linha 20: HMC+6
            p('1023/WOLFF', 'CLICK GUIA DE ALUMÍNIO PARA TRILHO DE PVC', 1095, 2, '90/90', 'Largura'),              // linha 21: LTRI, Qtd NP — R5: decimal cortado
            p('8432/WOLFF', 'REFORÇO EM AÇO GALVANIZADO  PARA HF112 OU HF 88S (17 X 29 X 17)', 1036, 2, '90/90', 'Largura'), // linha 22: LREFM
            p('8432/WOLFF', 'REFORÇO EM AÇO GALVANIZADO  PARA HF112 OU HF 88S (17 X 29 X 17)', 836, 2, '90/90', 'Altura'),   // linha 23: HREFM
            p('SF66/WOLFF', 'FOLHA PARA JANELA', 595, 4, '45S/45S', 'Largura'),                                     // linha 24: LFOL+6, Qtd NF*2 — R5: decimal cortado
            p('SF66/WOLFF', 'FOLHA PARA JANELA', 917, 4, '45S/45S', 'Altura'),                                      // linha 25: HFOL+6 — R5: decimal cortado
            p('8433/WOLFF', 'REFORÇO EM AÇO GALVANIZADO PARA SF66  (42 X 66)', 429, 4, '90/90', 'Largura'),         // linha 26: LREFF — R5: decimal cortado
            p('8433/WOLFF', 'REFORÇO EM AÇO GALVANIZADO PARA SF66  (42 X 66)', 751, 4, '90/90', 'Altura'),          // linha 27: HREFF — R5: decimal cortado
            p('IL36/WOLFF', 'INTERLOCK / MÃO DE AMIGO', 911, 2, '90/90', 'Altura'),                                 // linha 28: HFOL, Qtd QMA*2 — R5: decimal cortado
            p('GB25/WOLFF', 'BAGUETE DE 25MM', 489, 4, '45/45', 'Largura'),                                         // linha 31: LBAG — R5: decimal cortado
            p('GB25/WOLFF', 'BAGUETE DE 25MM', 811, 4, '45/45', 'Altura'),                                          // linha 32: HBAG — R5: decimal cortado
        ])
    })

    it('cada peça diz de qual LINHA do motor saiu e traz a Obs. dela (o orientativo de montagem, 22/11/2026) — só informa, a peça é a mesma', () => {
        const pecas = ok(ENTRADA).pecas
        expect(pecas.map((x) => x.linha)).toEqual([1, 2, 3, 12, 13, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32])
        // a Obs. é a da LINHA do motor (a coluna 'Obs.' da aba Perfis), lida pelo `lerTipologia`
        expect(pecas.slice(0, 2).map((x) => x.obs)).toEqual(['ARREMATE - ARREMATE INTERNO 65MM', 'ARREMATE - ARREMATE INTERNO 65MM'])
        expect(pecas.every((x) => x.obs === null || typeof x.obs === 'string')).toBe(true)
    })
    it('as 34 linhas da aba: quais entraram, e por que cada uma das outras ficou de fora', () => {
        const linhas = ok(ENTRADA).linhas
        expect(linhas).toHaveLength(34)
        expect(linhas.filter((l) => l.entrou).map((l) => l.linha)).toEqual([1, 2, 3, 12, 13, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32])
        expect(linhas.filter((l) => l.motivo === 'ESPESSURA_NAO_ATENDIDA').map((l) => l.linha)).toEqual([33, 34])
        expect(linhas.filter((l) => l.motivo === 'CONDICAO_FALSA').map((l) => l.linha))
            .toEqual([4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 29, 30])
    })

    it('a cadeia HBAG → HFOL → HMC → (H−Y) resolve por dependência: 811.6, 911.6, 1000', () => {
        const e = { tipologia: dp02(), ...ENTRADA }
        expect(A().valorDaVariavel(e, 'HBAG')).toBe(811.6)
        expect(A().valorDaVariavel(e, 'HFOL')).toBe(911.6)
        expect(A().valorDaVariavel(e, 'HMC')).toBe(1000)
    })

    it('dentro dos limites: nenhum aviso', () => {
        expect(ok(ENTRADA).avisos).toEqual([])
    })

    it('as peças são a entrada do agrupador de barras: ele as aceita e agrupa', () => {
        const r = ok(ENTRADA)
        const barras = Object.fromEntries([...new Set(r.pecas.map((x) => x.codigo))].map((c) => [c, { comprimento_mm: 6000 }]))
        const g = G().agruparEmBarras({ pecas: r.pecas, barras, serra_mm: 5, cor: 'BRANCO' })
        if ('recusas' in g) throw new Error('o agrupador recusou: ' + g.recusas.map((x) => x.mensagem).join(' | '))
        expect(g.por_codigo.reduce((s, c) => s + c.n_pecas, 0)).toBe(r.pecas.reduce((s, x) => s + x.quantidade, 0))
    })
})

describe('(5) A OPÇÃO SEM COLCHETE: vale 0 se o nome não anuncia acréscimo — decisão do dono do produto, 25/10/2026', () => {
    // Do Leia-me do motor: "&MAE, &ARI, &FV, &FF etc. são o valor (mm) da opção escolhida". Em MAE, as
    // opções 2 e 3 são "VÃO+50MM [50,00]" e "VÃO+100MM [100,00]": o colchete é o "+50"/"+100" do nome.
    // "MEDIDA DO VÃO" é o arremate igual ao vão — soma zero. Regra geral, não exceção da DP-02.
    it('com ARE = 1 e MAE no padrão (1 = "MEDIDA DO VÃO"), &MAE = 0: LARE = L e HARE = H', () => {
        const e = { tipologia: dp02(), L_mm: 1200, H_mm: 1000, escolhas: {}, espessura_vidro_mm: 6 }
        expect(A().valorDaVariavel(e, 'LARE')).toBe(1200)
        expect(A().valorDaVariavel(e, 'HARE')).toBe(1000)
    })

    it('o contraste: MAE = 2 ("VÃO+50MM [50,00]") soma os 50 do colchete', () => {
        const e = { tipologia: dp02(), L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 }
        expect(A().valorDaVariavel(e, 'LARE')).toBe(1250)
    })

    it('os padrões da DP-02 FECHAM: nenhuma recusa, e o BZ0010 entra com L e H', () => {
        const r = ok({ L_mm: 1200, H_mm: 1000, espessura_vidro_mm: 6 })
        expect(r.pecas.filter((x) => x.codigo === 'BZ0010/WOLFF').map((x) => x.comprimento_mm).sort()).toEqual([1000, 1200])
    })

    it('com ARI = 3 e MAI no padrão ("MEDIDA DO VÃO"), &MAI = 0 também — a regra é geral', () => {
        const r = avaliar({ L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2, ARI: 3 }, espessura_vidro_mm: 6 })
        expect('recusas' in r).toBe(false)
    })

    it('a opção que ANUNCIA acréscimo ("+50") e não traz o colchete é recusa nomeada — o número do nome não é lido', () => {
        const t = dp02()
        const mae = t.variaveis.find((v) => v.variavel === 'MAE')
        if (!mae) throw new Error('fixture sem MAE')
        const semColchete = { ...t, variaveis: t.variaveis.map((v) => (v.variavel === 'MAE' ? { ...mae, opcoes: '1 = MEDIDA DO VÃO (CORTE 45/45); 2 = VÃO+50MM (CORTE 90/90) - PARA AJUSTE EM OBRA' } : v)) }
        const r = A().avaliarTipologia({ tipologia: semColchete, L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 })
        expect('recusas' in r && r.recusas.map((x) => [x.motivo, x.variavel])).toEqual([['MEDIDA_DA_OPCAO_AUSENTE', 'MAE'], ['MEDIDA_DA_OPCAO_AUSENTE', 'MAE']])
        expect('recusas' in r && r.recusas[0].mensagem).toContain('VÃO+50MM')
    })
})

describe('(6) ARE = 2 (sem arremate externo) também fecha — e LARE nem é calculada', () => {
    it('as 15 peças: as 17 do caso (4) menos as duas do arremate externo', () => {
        const r = ok({ L_mm: 1200, H_mm: 1000, escolhas: { ARE: 2 }, espessura_vidro_mm: 6 })
        expect(r.pecas).toHaveLength(15)
        expect(r.pecas.filter((x) => x.codigo === 'BZ0010/WOLFF')).toEqual([])
    })
})

describe('(7) os LIMITES não travam: calcula e devolve AVISO com o valor e o limite', () => {
    it('H = 380: HFOL = 291.6 fora de (299, 2351) e H abaixo de 388 — dois avisos, e as peças saem', () => {
        const r = ok({ L_mm: 1200, H_mm: 380, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 })
        expect(r.pecas.length).toBeGreaterThan(0)
        expect(r.avisos).toEqual([
            expect.objectContaining({ origem: 'VALIDACAO', condicao: '(HFOL>299) and (HFOL<2351)', valores: { HFOL: 291.6 } }),
            expect.objectContaining({ origem: 'LIMITE', medida: 'H', limite: 'MIN', valor_mm: 380, limite_mm: 388, excesso_mm: 8 }),
        ])
        expect((r.avisos[0] as Linha).mensagem).toContain('MAIOR QUE 390MM')
        expect((r.avisos[1] as Linha).excesso_pct).toBeCloseTo((8 / 388) * 100, 6)
    })

    it('H = 2500: acima dos dois limites — HFOL = 2411.6 e H 61 mm acima de 2439', () => {
        const r = ok({ L_mm: 1200, H_mm: 2500, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 })
        expect(r.avisos).toEqual([
            expect.objectContaining({ origem: 'VALIDACAO', valores: { HFOL: 2411.6 } }),
            expect.objectContaining({ origem: 'LIMITE', medida: 'H', limite: 'MAX', valor_mm: 2500, limite_mm: 2439, excesso_mm: 61 }),
        ])
        expect((r.avisos[1] as Linha).excesso_pct).toBeCloseTo((61 / 2439) * 100, 6)
    })

    it('largura sem limite no detalhe (null) não gera aviso nenhum — ausente não é zero', () => {
        expect(ok({ L_mm: 50000, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 }).avisos).toEqual([])
    })
})

describe('(8) o BAGUETE é escolhido pela espessura do vidro (Leia-me)', () => {
    it('vidro de 20 mm: entra o GB8, sai o GB25', () => {
        const codigos = ok({ L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 20 }).pecas.map((x) => x.codigo)
        expect(codigos.filter((c) => c.startsWith('GB'))).toEqual(['GB8/WOLFF', 'GB8/WOLFF'])
    })

    it('sem a espessura, as linhas de baguete são recusadas, uma a uma — nenhuma é suposta', () => {
        const r = avaliar({ L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 } })
        expect('recusas' in r && r.recusas.map((x) => [x.linha, x.motivo, x.perfil])).toEqual([
            [31, 'ESPESSURA_DO_VIDRO_AUSENTE', 'GB25/WOLFF'], [32, 'ESPESSURA_DO_VIDRO_AUSENTE', 'GB25/WOLFF'],
            [33, 'ESPESSURA_DO_VIDRO_AUSENTE', 'GB8/WOLFF'], [34, 'ESPESSURA_DO_VIDRO_AUSENTE', 'GB8/WOLFF'],
        ])
    })

    it('espessura que nenhum baguete atende (10 mm) é recusa — o vidro ficaria sem baguete em silêncio', () => {
        const r = avaliar({ L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 10 })
        expect('recusas' in r && r.recusas).toEqual([expect.objectContaining({ motivo: 'NENHUM_BAGUETE_PARA_A_ESPESSURA', espessura_vidro_mm: 10 })])
    })
})

describe('(9) A FAMÍLIA NÃO É O ORÁCULO DA DP-02 — a divergência, medida', () => {
    // "Em L/H" da aba 'Fórmulas da família (EUROPA 42)' do fixture do dono do produto, com
    // L = 1200 e H = 1000, e a conta da DP-02 pelo avaliador. Linha a linha da família:
    //   LMC "L"; HMC "H"; LARI "L + 66"; HARI "H + 33"; HFOL "H − 87,8"; HREFF "H − 299,8";
    //   HREFM "H − 164"; LREFM "L − 164"; LFOL "1/2·L + 2,8"; LBAG "1/4·L − 130,1";
    //   LREFF "1/4·L − 190,1"; LTRI "L − 104"; QMA "1"; SPVCAL "6"; NF "4"; NP "3".
    const FAMILIA: Record<string, number> = {
        LMC: 1200, HMC: 1000, LARI: 1266, HARI: 1033, HFOL: 912.2, HREFF: 700.2, HREFM: 836, LREFM: 1036,
        LFOL: 602.8, LBAG: 169.9, LREFF: 109.9, LTRI: 1096, QMA: 1, SPVCAL: 6, NF: 4, NP: 3,
    }

    it('coincidem SÓ LMC, HMC, LARI, HREFM, LREFM, QMA e SPVCAL; as outras nove divergem', () => {
        const e = { tipologia: dp02(), L_mm: 1200, H_mm: 1000, escolhas: { MAE: 2 }, espessura_vidro_mm: 6 }
        const iguais = Object.keys(FAMILIA).filter((v) => A().valorDaVariavel(e, v) === FAMILIA[v]).sort()
        expect(iguais).toEqual(['HMC', 'HREFM', 'LARI', 'LMC', 'LREFM', 'QMA', 'SPVCAL'])
    })
})

describe('(10) RECUSAS NOMEADAS da avaliação — ciclo, nome solto, quantidade, comprimento', () => {
    it('CICLO: A depende de B e B de A — recusa com a cadeia, em vez de estourar a pilha', () => {
        const t = sintetica({ formulas: [['A', '(B+1)'], ['B', '(A+1)']], perfis: [{ medida: 'A' }] })
        const r = avaliar({ L_mm: 1000, H_mm: 1000 }, t as never)
        expect('recusas' in r && r.recusas).toEqual([expect.objectContaining({ motivo: 'CICLO', linha: 1, perfil: 'P/SINT', campo: 'Medida', cadeia: ['A', 'B', 'A'] })])
    })

    it('variável sem valor nem padrão: recusa com o perfil, a linha, o campo e a variável', () => {
        const t = sintetica({ perfis: [{ medida: 'ZZZ+1' }] })
        const r = avaliar({ L_mm: 1000, H_mm: 1000 }, t as never)
        expect('recusas' in r && r.recusas).toEqual([expect.objectContaining({ motivo: 'VARIAVEL_SEM_VALOR', linha: 1, perfil: 'P/SINT', campo: 'Medida', variavel: 'ZZZ', formula: 'ZZZ+1' })])
    })

    it('condição que não parseia: recusa no campo Condição', () => {
        const t = sintetica({ perfis: [{ condicao: '(L>1000' }] })
        const r = avaliar({ L_mm: 1000, H_mm: 1000 }, t as never)
        expect('recusas' in r && r.recusas).toEqual([expect.objectContaining({ motivo: 'NAO_PARSEIA', campo: 'Condição', formula: '(L>1000' })])
    })

    it('Qtd fracionária é recusa; Qtd negativa é recusa; Qtd zero tira a linha, registrando por quê', () => {
        const t = sintetica({ perfis: [{ qtd: '3/2' }, { qtd: '0-1' }, { qtd: '0' }] })
        const r = avaliar({ L_mm: 1000, H_mm: 1000 }, t as never)
        expect('recusas' in r && r.recusas.map((x) => [x.linha, x.motivo])).toEqual([[1, 'QUANTIDADE_NAO_INTEIRA'], [2, 'QUANTIDADE_NEGATIVA']])
        const t2 = sintetica({ perfis: [{ qtd: '0' }] })
        const r2 = ok({ L_mm: 1000, H_mm: 1000 }, t2 as never)
        expect(r2.pecas).toEqual([])
        expect(r2.linhas).toEqual([expect.objectContaining({ linha: 1, entrou: false, motivo: 'QUANTIDADE_ZERO' })])
    })

    it('comprimento zero ou negativo é recusa — uma peça de −40 mm não vai para o agrupador', () => {
        const t = sintetica({ perfis: [{ medida: 'L-1040' }] })
        const r = avaliar({ L_mm: 1000, H_mm: 1000 }, t as never)
        expect('recusas' in r && r.recusas).toEqual([expect.objectContaining({ motivo: 'COMPRIMENTO_NAO_POSITIVO', linha: 1, comprimento_mm: -40 })])
    })

    it('todas as recusas saem, na ordem das linhas — uma não esconde as outras', () => {
        const t = sintetica({ perfis: [{ medida: 'AAA' }, { medida: 'BBB' }] })
        const r = avaliar({ L_mm: 1000, H_mm: 1000 }, t as never)
        expect('recusas' in r && r.recusas.map((x) => [x.linha, x.variavel])).toEqual([[1, 'AAA'], [2, 'BBB']])
    })
})

// ═══════════════════════════════════════════════════════════════════════════════════════
// Tarefa 0006 do ciclo (14/11/2026): o levantamento "Jeferson Barros" não fechava — "Item 5 (DP-07): Linha 44 da aba
// Perfis (1318.1/WOLFF), Qtd: A fórmula ROUND(QTPAL-(ROUND(QTPAL*0.8)))*2 usa a função ROUND, que não existe aqui".
// MEDIDO em produção (14/11/2026, só leitura), nas colunas que o avaliador lê (Perfis qtd/medida/condição, Fórmulas,
// Insumos, Vidros, Validações): as funções são IIF, ARREDMAIOR e ROUND, e os operadores `and`/`or`, SEMPRE em minúscula e
// infixos — `(X=1) and (Y=2)`, nenhum `AND(`/`OR(` e nenhum maiúsculo. ROUND aparece só na coluna qtd do Perfil, em 8
// formas, TODAS com UM argumento (2.130 linhas, 25 tipologias, 5 motores). As 8 estão abaixo, como estão no banco.
describe('(11) ROUND, and e or — as funções que os dados do motor usam (tarefa 0006)', () => {
    const FORMAS_DO_BANCO: Array<[string, number]> = [
        // QTPAL = 24 (DP-07, H = 1000: ARREDMAIOR((1000-0-130)/37) = ⌈23,51⌉ = 24); QTPAL*0.8 = 19,2 → 19
        ['ROUND(QTPAL*0.8)', 19],
        ['ROUND(QTPAL*0.8)*2', 38],
        ['ROUND(QTPAL-(ROUND(QTPAL*0.8)))', 5],
        ['ROUND(QTPAL-(ROUND(QTPAL*0.8)))*2', 10],
        // PLHT = 7: PLHT*0.8 = 5,6 → 6
        ['ROUND(PLHT*0.8)', 6],
        ['ROUND(PLHT*0.8)*2', 12],
        ['ROUND(PLHT-(ROUND(PLHT*0.8)))', 1],
        ['ROUND(PLHT-(ROUND(PLHT*0.8)))*2', 2],
    ]
    it.each(FORMAS_DO_BANCO)('a forma real %s avalia certo, com ROUND aninhado', (formula, esperado) => {
        expect(valor(formula, { QTPAL: 24, PLHT: 7 })).toBe(esperado)
    })

    it('ROUND é o da planilha: o mais próximo, e a meia unidade vai para LONGE do zero (0,5 → 1; −0,5 → −1)', () => {
        expect(valor('ROUND(0.5)')).toBe(1)
        expect(valor('ROUND(0-0.5)')).toBe(-1)
        expect(valor('ROUND(2.5)')).toBe(3)
        expect(valor('ROUND(0-2.5)')).toBe(-3)
        expect(valor('ROUND(1.5)')).toBe(2)
        expect(valor('ROUND(2.4999)')).toBe(2)
        expect(valor('ROUND(2.5001)')).toBe(3)
        expect(valor('ROUND(0-2.4)')).toBe(-2)
        expect(valor('ROUND(0-2.6)')).toBe(-3)
        expect(valor('ROUND(7)')).toBe(7)
        expect(valor('ROUND(0)')).toBe(0)
    })

    it('ROUND é EXATO: ROUND(1.005*100) é 101 — em ponto flutuante 1.005*100 = 100,49999… e daria 100', () => {
        // medido em JavaScript: 1.005*100 = 100.49999999999999, e Math.round dá 100
        expect(Math.round(1.005 * 100)).toBe(100)
        expect(valor('ROUND(1.005*100)')).toBe(101)
    })

    it('ROUND não é ARREDMAIOR: 2,1 arredonda para 2 e sobe para 3 — um não substitui o outro', () => {
        expect(valor('ROUND(2.1)')).toBe(2)
        expect(valor('ARREDMAIOR(2.1)')).toBe(3)
        expect(valor('ROUND(2.9)')).toBe(3)
        expect(valor('ARREDMAIOR(2.9)')).toBe(3)
    })

    it('ROUND com dois argumentos é recusa nomeada: os dados não usam a casa decimal (medido: 0 de 3.195), e não se adivinha', () => {
        expect(recusa('ROUND(2.55,1)')).toEqual(expect.objectContaining({ motivo: 'ARGUMENTOS_DA_FUNCAO', formula: 'ROUND(2.55,1)' }))
        expect(recusa('ROUND(2.55,1)').mensagem).toContain('ROUND recebe 1')
    })

    it('ROUND de uma condição é recusa de tipo, não um número', () => {
        expect(recusa('ROUND(1=1)')).toEqual(expect.objectContaining({ motivo: 'TIPO_ERRADO' }))
    })

    it('função realmente desconhecida continua falta nomeada, COM o nome dela — e a lista diz as quatro que existem', () => {
        const r = recusa('FLOOR(QTPAL*0.8)', { QTPAL: 24 })
        expect(r).toEqual(expect.objectContaining({ motivo: 'FUNCAO_DESCONHECIDA', formula: 'FLOOR(QTPAL*0.8)' }))
        expect(r.mensagem).toContain('"FLOOR"')
        expect(r.mensagem).toContain('IIF, ARREDMAIOR, ROUND e TRUNC')
    })

    it('a função desconhecida no ramo do IIF que NÃO roda também é recusada (conferida na leitura) — ROUND no ramo morto passa', () => {
        expect(recusa('IIF(1=1,2,FLOOR(3))')).toEqual(expect.objectContaining({ motivo: 'FUNCAO_DESCONHECIDA' }))
        expect(valor('IIF(1=1,2,ROUND(3.6))')).toBe(2)
        expect(valor('IIF(1=2,2,ROUND(3.6))')).toBe(4)
    })

    it('and e or, nas formas REAIS do banco (minúscula, infixo, aninhado)', () => {
        expect(valor('(TF=3) or (TF=4)', { TF: 4 })).toBe(true)
        expect(valor('(TF=3) or (TF=4)', { TF: 2 })).toBe(false)
        expect(valor('(MD=1) and (PP=37)', { MD: 1, PP: 37 })).toBe(true)
        expect(valor('(MD=1) and (PP=37)', { MD: 1, PP: 38 })).toBe(false)
        expect(valor('(MFX=1) and (M=2) and (N>1)', { MFX: 1, M: 2, N: 2 })).toBe(true)
        expect(valor('(MFX=1) and (M=2) and (N>1)', { MFX: 1, M: 2, N: 1 })).toBe(false)
        expect(valor('(ARRP=1) and ((ARI=1) or (ARI=2))', { ARRP: 1, ARI: 2 })).toBe(true)
        expect(valor('(ARRP=1) and ((ARI=1) or (ARI=2))', { ARRP: 1, ARI: 3 })).toBe(false)
        expect(valor('(ARRP=1) and ((ARI=1) or (ARI=2))', { ARRP: 2, ARI: 1 })).toBe(false)
    })

    it('AND maiúsculo não existe nos dados (medido: 0) e não é aceito por adivinhação: é recusa nomeada', () => {
        expect(recusa('(1=1) AND (2=2)')).toEqual(expect.objectContaining({ motivo: 'NAO_PARSEIA' }))
    })

    it('A LINHA DO DEFEITO, de ponta a ponta: DP-07 com as fórmulas do banco, H = 1000, PP = 37, MD = 1 → 1318 com 38 e 1318.1 com 10', () => {
        const t = sintetica({
            formulas: [['Y', '0'], ['PP', '37'], ['MD', '1'], ['LEST', '500'], ['QTPAL', '(ARREDMAIOR((H-Y-130)/PP))']],
            perfis: [
                { perfil: '1318/WOLFF', qtd: 'ROUND(QTPAL*0.8)*2', medida: 'LEST', condicao: '(MD=1) and (PP=37)' },
                { perfil: '1318.1/WOLFF', qtd: 'ROUND(QTPAL-(ROUND(QTPAL*0.8)))*2', medida: 'LEST', condicao: '(MD=1) and (PP=37)' },
                { perfil: '1318.2/WOLFF', qtd: 'ROUND(QTPAL*0.8)', medida: 'LEST', condicao: '(MD=2) or (PP=40)' },
            ],
        })
        const r = ok({ L_mm: 1200, H_mm: 1000 }, t as never)
        expect(r.pecas.map((x) => [x.codigo, x.quantidade])).toEqual([['1318/WOLFF', 38], ['1318.1/WOLFF', 10]])
    })
})

export {}

/**
 * O `<>` É "DIFERENTE" (16/11/2026) — entrou porque as condições dos DESENHOS das tipologias o usam (107 das 771
 * condições por variável, medido em produção), e sem ele toda essa fatia recusava com NAO_PARSEIA: a esquadria saía
 * sem figura sem ninguém saber por quê.
 *
 * MEDIDO NO MESMO DIA, e é o que torna a mudança segura: `<>` não aparece em NENHUMA das 231.700 condições e
 * fórmulas do motor (regras, insumos, vidros e variáveis). Nada que hoje calcula muda — o operador só deixa de recusar.
 */
describe('(<>) o diferente', () => {
    const v = (texto: string, valores: Record<string, number> = {}) => A().avaliarTexto(texto, valores)
    const valor = (texto: string, valores: Record<string, number> = {}) => { const r = v(texto, valores); return 'recusa' in r ? r.recusa.motivo : r.valor }

    it('a condição real da DP-39 em produção: "(HI<>1)" é verdadeira com HI=2 e falsa com HI=1', () => {
        expect(valor('(HI<>1)', { HI: 2 })).toBe(true)
        expect(valor('(HI<>1)', { HI: 1 })).toBe(false)
    })
    it('vale com espaço, fora de parênteses, e combinado com and/or', () => {
        expect(valor('HI <> 1', { HI: 3 })).toBe(true)
        expect(valor('(HI<>1) and (UT=2)', { HI: 2, UT: 2 })).toBe(true)
        expect(valor('(HI<>1) and (UT=2)', { HI: 1, UT: 2 })).toBe(false)
        expect(valor('(HI<>1) or (UT=2)', { HI: 1, UT: 2 })).toBe(true)
    })
    it('é o oposto exato do "=", inclusive com conta dos dois lados', () => {
        // o unário "-3" não parseia neste avaliador, de antes e de propósito: aqui se compara só o que ele lê
        for (const [a, b] of [[1, 1], [1, 2], [0, 0], [7, 3]]) {
            expect(valor(`${a}<>${b}`)).toBe(!(valor(`${a}=${b}`) as boolean))
        }
        expect(valor('(2*3)<>(5+1)')).toBe(false)
        expect(valor('(2*3)<>(5+2)')).toBe(true)
    })
    it('a variável sem valor continua sendo recusa nomeada, não "diferente"', () => {
        expect(valor('(HI<>1)')).toBe('VARIAVEL_SEM_VALOR')
    })
    it('o `<` e o `<=` continuam como eram: o lexer lê o `<>` inteiro, sem comer os vizinhos', () => {
        expect(valor('1<2')).toBe(true)
        expect(valor('2<=2')).toBe(true)
        expect(valor('2<=1')).toBe(false)
        expect(valor('1<>2')).toBe(true)
    })
})

// ═══ Motor VEZA Alumínio (01/12/2026): TRUNC e nome com letra acentuada ═══
describe('(12) TRUNC e nome acentuado — o dialeto do motor VEZA', () => {
    it('TRUNC corta para o zero, nos dois sinais', () => {
        expect(valor('TRUNC(7/2)')).toBe(3)
        expect(valor('TRUNC(0-7/2)')).toBe(-3)
        expect(valor('TRUNC(((H-22)-30)/159)', { H: 2090 })).toBe(12)
    })
    it('nome com Ç é lido como nome; sem valor em aba nenhuma, vira recusa nomeada e nunca zero', () => {
        expect(recusa('TRUNC((L+62)/(43+ESPAÇOENTRERIPADO))', { L: 1000 })).toEqual(expect.objectContaining({ motivo: 'VARIAVEL_SEM_VALOR' }))
        expect(valor('TRUNC((L+62)/(43+ESPAÇOENTRERIPADO))', { L: 1000, ESPAÇOENTRERIPADO: 50 })).toBe(11)
    })
})
