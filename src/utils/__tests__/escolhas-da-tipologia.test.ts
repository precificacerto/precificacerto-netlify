/**
 * PORTÃO — as ESCOLHAS DA TIPOLOGIA que a conversa captura (`src/lib/atendimentos-ia/escolhas-da-
 * tipologia.ts`): quais perguntar, em que ordem, como perguntar, e o que aceitar como resposta.
 *
 * AS REGRAS (dono do produto, 25/10/2026):
 *   - a IA recebe, da aba Variáveis da tipologia, as perguntas com as opções por extenso, e pergunta
 *     uma de cada vez, só as que faltam;
 *   - ela NUNCA escolhe sozinha quando a opção muda o preço; o Padrão vale só para o que não é
 *     perguntado;
 *   - começa por ARI, ARE e MAE — as três que impedem a DP-02 de fechar. O resto fica no Padrão.
 *
 * QUANDO uma variável é perguntada é a coluna Condição da aba Variáveis, avaliada com as escolhas já
 * feitas: verdadeira, pergunta; falsa, não pergunta (a variável não é usada); quando não dá para
 * avaliar — um nome que nenhuma aba define, como o ARR de "(ARR=1)" —, PERGUNTA: deixar de perguntar
 * por não saber seria escolher sozinho.
 *
 * Os dados são as abas da DP-02 (`abas-do-motor-wolff-DP-02.json`).
 */
export {}

/* eslint-disable @typescript-eslint/no-require-imports */
type Modulo = typeof import('@/lib/atendimentos-ia/escolhas-da-tipologia')
const E = () => require('@/lib/atendimentos-ia/escolhas-da-tipologia') as Modulo
type Avaliador = typeof import('@/lib/atendimentos-ia/avaliador-de-formulas')
const A = () => require('@/lib/atendimentos-ia/avaliador-de-formulas') as Avaliador
const ABAS = require('@/lib/atendimentos-ia/abas-do-motor-wolff-DP-02.json')
/* eslint-enable @typescript-eslint/no-require-imports */

function dp02() {
    const r = A().lerTipologia(ABAS, 'DP-02')
    if ('recusas' in r) throw new Error('abas recusadas: ' + r.recusas.map((x) => x.mensagem).join(' | '))
    return r.tipologia
}
const pendentes = (escolhas: Record<string, number>) => E().escolhasPendentes(dp02(), escolhas).map((p) => p.variavel)

describe('(1) quais perguntar', () => {
    it('captura ARI, ARE e MAE e, desde o pedido 0041, o desnível (ID) e o tipo de abertura (TA) — o vendedor escolhe, o agente pergunta', () => {
        expect([...E().ESCOLHAS_CAPTURADAS]).toEqual(['ARI', 'ARE', 'MAE', 'ID', 'TA'])
    })
    it('a altura da travessa (AT) é perguntada mesmo com o padrão 1050 do motor (pedido 0041); outra medida com padrão não é', () => {
        const v = (variavel: string, padrao: string) => ({ variavel, descricao: `ALTURA ${variavel}`, padrao, condicao: 'sempre', opcoes: null as string | null, condicao_opcoes: null as string | null })
        const t = { variaveis: [v('AT', '1050'), v('AX', '900')] } as unknown as Parameters<Modulo['variaveisAPerguntar']>[0]
        expect(E().variaveisAPerguntar(t, {}).map((x) => x.variavel)).toEqual(['AT'])
        expect(E().variaveisAPerguntar(t, { AT: 1180 })).toEqual([])
        expect(E().validarValorDaVariavel(t, { variavel: 'AT', opcao: 1180 })).toEqual({ variavel: 'AT', valor: 1180 })
        expect(E().validarValorDaVariavel(t, { variavel: 'AX', opcao: 800 })).toBeNull()
    })

    it('sem nenhuma escolha: as três, na ordem da aba — MAE também, porque ainda não se sabe o ARE', () => {
        expect(pendentes({})).toEqual(['ARI', 'ARE', 'MAE'])
    })

    it('a Condição decide: com ARE = 2 (sem arremate externo), MAE NÃO é perguntada', () => {
        expect(pendentes({ ARI: 4, ARE: 2 })).toEqual([])
    })

    it('o contraste: com ARE = 1, MAE É perguntada', () => {
        expect(pendentes({ ARI: 4, ARE: 1 })).toEqual(['MAE'])
    })

    it('só as que FALTAM: o que já foi escolhido não volta', () => {
        expect(pendentes({ ARI: 4 })).toEqual(['ARE', 'MAE'])
    })

    it('Condição que não dá para avaliar ("(ARR=1)", ARR não existe em aba nenhuma) → PERGUNTA', () => {
        const ari = dp02().variaveis.find((v) => v.variavel === 'ARI')
        expect(ari?.condicao).toBe('(ARR=1)')
        expect(pendentes({})[0]).toBe('ARI')
    })

    it('uma variável que NÃO é capturada não é perguntada, mesmo aplicável: MAI com ARI = 3 fica no Padrão', () => {
        const mai = dp02().variaveis.find((v) => v.variavel === 'MAI')
        expect(mai?.condicao).toBe('(ARI=3)')
        expect(pendentes({ ARI: 3, ARE: 2 })).toEqual([])
    })

    it('a pendente traz a descrição e as opções por extenso, sem o valor entre colchetes', () => {
        const [ari] = E().escolhasPendentes(dp02(), {})
        expect(ari).toEqual({
            variavel: 'ARI',
            descricao: 'ARREMATE INTERNO',
            opcoes: [
                { valor: 1, rotulo: 'BZ0006 - ARREMATE 65MM' },
                { valor: 2, rotulo: 'BZ1770 - ARREMATE 70MM' },
                { valor: 3, rotulo: 'BZ0010 - ARREMATE 20MM' },
                { valor: 4, rotulo: 'SEM ARREMATE INTERNO' },
            ],
        })
    })
})

describe('(2) como perguntar — por extenso, em português, SEM código e SEM número (dono do produto, 25/10/2026)', () => {
    it('a pergunta da ARI, inteira', () => {
        const [ari] = E().escolhasPendentes(dp02(), {})
        expect(E().perguntaDaEscolha(ari)).toBe('Para arremate interno, as opções são: arremate de 65 mm; arremate de 70 mm; arremate de 20 mm; sem arremate interno. Qual você quer?')
    })

    it('a pergunta da MAE, inteira', () => {
        const [mae] = E().escolhasPendentes(dp02(), { ARI: 4, ARE: 1 })
        expect(E().perguntaDaEscolha(mae)).toBe('Para medida do arremate externo, as opções são: medida do vão (corte 45/45); vão + 50 mm (corte 90/90) - para ajuste em obra; vão + 100 mm (corte 90/90) - para ajuste em obra. Qual você quer?')
    })

    // Dono do produto, 26/10/2026: o que chega ao vendedor vai por extenso, sem código de fornecedor e sem número de opção.
    // Os rótulos são TODOS os distintos das opções de ARI, ARE e MAE das 161 tipologias da Wolff em produção (26/10/2026).
    it.each([
        ['BZ0006 - ARREMATE 65MM [33,00]', 'arremate de 65 mm'],
        ['BZ1770 - ARREMATE 70MM [50,00]', 'arremate de 70 mm'],
        ['BZ0010 - ARREMATE 20MM', 'arremate de 20 mm'],
        ['SEM ARREMATE INTERNO', 'sem arremate interno'],
        ['SEM ARREMATE EXTERNO', 'sem arremate externo'],
        ['MEDIDA DO VÃO (CORTE 45/45)', 'medida do vão (corte 45/45)'],
        ['MEDIDA DO VÃO (CORTE 45)', 'medida do vão (corte 45)'],
        ['VÃO+50MM (CORTE 90/90) - PARA AJUSTE EM OBRA [50,00]', 'vão + 50 mm (corte 90/90) - para ajuste em obra'],
        ['VÃO+100MM (CORTE 90/90) - PARA AJUSTE EM OBRA [100,00]', 'vão + 100 mm (corte 90/90) - para ajuste em obra'],
    ])('opcaoParaOVendedor: %s → %s', (rotulo, esperado) => {
        expect(E().opcaoParaOVendedor(rotulo)).toBe(esperado)
        expect(E().opcaoParaOVendedor(rotulo)).not.toMatch(/\b[A-Z]{1,5}\d{2,}\b|\[|\b\d+ = /)
    })

    it('escolhaPedida: a variável capturada da tipologia, pronta para perguntar; a que não é capturada, null', () => {
        expect(E().escolhaPedida(dp02(), 'ARE')).toEqual({ variavel: 'ARE', descricao: 'ARREMATE EXTERNO', opcoes: [{ valor: 1, rotulo: 'BZ0010 - ARREMATE 20MM' }, { valor: 2, rotulo: 'SEM ARREMATE EXTERNO' }] })
        expect(E().escolhaPedida(dp02(), 'MTE')).toBeNull()
        expect(E().escolhaPedida(dp02(), 'XYZ')).toBeNull()
    })

    it('para o PROMPT (uso interno), o código e os números — é o que a LLM precisa para registrar a escolha', () => {
        expect(E().escolhasParaOPrompt(dp02())).toEqual([
            'ARI = ARREMATE INTERNO: 1 = BZ0006 - ARREMATE 65MM; 2 = BZ1770 - ARREMATE 70MM; 3 = BZ0010 - ARREMATE 20MM; 4 = SEM ARREMATE INTERNO',
            'ARE = ARREMATE EXTERNO: 1 = BZ0010 - ARREMATE 20MM; 2 = SEM ARREMATE EXTERNO',
            'MAE = MEDIDA ARREMATE EXTERNO: 1 = MEDIDA DO VÃO (CORTE 45/45); 2 = VÃO+50MM (CORTE 90/90) - PARA AJUSTE EM OBRA; 3 = VÃO+100MM (CORTE 90/90) - PARA AJUSTE EM OBRA',
            // o fechamento (22/11/2026): vai ao prompt para o vendedor poder dizer "com chave"; nunca se pergunta
            'MFI = MODO DE FECHAMENTO DA FOLHA INTERNA: 1 = CREMONA COM MAÇANETA; 2 = CREMONA COM FECHO ALAVANCA; 3 = CREMONA OCULTA; 4 = CREMONA COM CONCHA PRÁTIKA',
            'MFE = MODO DE FECHAMENTO DA FOLHA EXTERNA: 1 = CREMONA COM MAÇANETA; 2 = CREMONA COM FECHO ALAVANCA; 3 = CREMONA OCULTA; 4 = CREMONA COM CONCHA PRÁTIKA',
        ])
    })
})

describe('(2b) MFV, MF e TD — as escolhas do item do gabarito WVetro 1207 (0045-1 (a), 27/11/2026)', () => {
    const v = (variavel: string) => ({ variavel, descricao: `DESC ${variavel}`, padrao: null as string | null, condicao: 'sempre', opcoes: '1 = UM; 2 = DOIS; 5 = CINCO', condicao_opcoes: null as string | null })
    const t = { variaveis: [v('MFV'), v('MF'), v('TD'), v('XX')] } as unknown as Parameters<Modulo['escolhaPedida']>[0]
    it('entram entre as escolhas do item (nunca perguntadas) e vão ao prompt', () => {
        expect([...E().ESCOLHAS_DO_ITEM]).toEqual(expect.arrayContaining(['MFV', 'MF', 'TD']))
        expect(E().escolhasParaOPrompt(t).map((x) => x.split(' ')[0])).toEqual(['MFV', 'MF', 'TD'])
        expect(E().escolhasPendentes(t, {})).toEqual([])
    })
    it('o jsonb gravado é lido: o valor positivo vale; zero, texto e variável fora da lista não', () => {
        expect(E().lerEscolhasGravadas({ MFV: 5, MF: 2, TD: 2, XX: 2 })).toEqual({ MFV: 5, MF: 2, TD: 2 })
        expect(E().lerEscolhasGravadas({ MFV: 0, MF: '2' })).toEqual({})
    })
    it('o agente grava a que o vendedor disse, se a opção existe; opção que a aba não tem é descartada', () => {
        expect(E().validarEscolha(t, {}, { variavel: 'MFV', opcao: 5 })).toEqual({ gravar: { MFV: 5 }, propostos: 1, descartados: 0 })
        expect(E().validarEscolha(t, {}, { variavel: 'MFV', opcao: 9 })).toEqual({ gravar: null, propostos: 1, descartados: 1 })
        expect(E().validarEscolha(t, {}, { variavel: 'XX', opcao: 1 })).toEqual({ gravar: null, propostos: 1, descartados: 1 })
    })
})

describe('(3) o que aceitar como resposta — a LLM propõe, o código valida', () => {
    const validar = (escolhas: Record<string, number>, proposta: unknown) => E().validarEscolha(dp02(), escolhas, proposta)

    it('uma opção válida de uma pendente é gravada, junto das que já havia', () => {
        expect(validar({ ARI: 4 }, { variavel: 'ARE', opcao: 1 })).toEqual({ gravar: { ARI: 4, ARE: 1 }, propostos: 1, descartados: 0 })
    })

    it.each([
        ['opção que não existe', { ARI: 4 }, { variavel: 'ARE', opcao: 9 }],
        ['opção como texto', { ARI: 4 }, { variavel: 'ARE', opcao: '1' }],
        ['opção fracionária', { ARI: 4 }, { variavel: 'ARE', opcao: 1.5 }],
        ['variável que não é capturada (MTE)', { ARI: 4 }, { variavel: 'MTE', opcao: 1 }],
        ['variável que não existe', { ARI: 4 }, { variavel: 'XYZ', opcao: 1 }],
        ['a DESCRIÇÃO no lugar do código (o que a LLM propunha sem o código no prompt — o defeito 1)', { ARI: 4 }, { variavel: 'ARREMATE INTERNO', opcao: 4 }],
    ])('%s → descartada', (_nome, escolhas, proposta) => {
        expect(validar(escolhas, proposta)).toEqual({ gravar: null, propostos: 1, descartados: 1 })
    })

    it('a escolha já feita é SOBRESCRITA (decisão 3: o vendedor troca o arremate depois)', () => {
        expect(validar({ ARI: 4 }, { variavel: 'ARI', opcao: 1 })).toEqual({ gravar: { ARI: 1 }, propostos: 1, descartados: 0 })
    })

    it('sem proposta: nada proposto, nada descartado', () => {
        expect(validar({}, undefined)).toEqual({ gravar: null, propostos: 0, descartados: 0 })
        expect(validar({}, null)).toEqual({ gravar: null, propostos: 0, descartados: 0 })
    })
})

describe('(4) o que está gravado e como se descreve', () => {
    it('lê do jsonb só as capturadas, e só número inteiro — o resto não vira escolha', () => {
        expect(E().lerEscolhasGravadas({ ARI: 4, ARE: '1', MAE: 2.5, XX: 3 })).toEqual({ ARI: 4 })
        expect(E().lerEscolhasGravadas(null)).toEqual({})
        expect(E().lerEscolhasGravadas([4, 1])).toEqual({})
    })

    it('o item preserva o null de uma capturada (o vendedor pediu as opções); o resto como em lerEscolhasGravadas', () => {
        expect(E().lerEscolhasDoItem({ ARI: null, ARE: 1, MAE: '2', XX: null })).toEqual({ ARI: null, ARE: 1 })
        expect(E().lerEscolhasGravadas({ ARI: null, ARE: 1 })).toEqual({ ARE: 1 })
    })

    it('o arremate SEM escolha nenhuma: o PADRÃO da aba, por extenso, dito como padrão', () => {
        expect(E().descreverArremate(dp02(), {})).toBe('arremate interno: BZ0006 - ARREMATE 65MM (padrão); arremate externo: BZ0010 - ARREMATE 20MM (padrão); '
            + 'medida arremate externo: MEDIDA DO VÃO (CORTE 45/45) (padrão)')
    })

    it('o que o vendedor pediu sai como pedido, o resto como padrão', () => {
        expect(E().descreverArremate(dp02(), { ARI: 4, MAE: 2 })).toBe('arremate interno: SEM ARREMATE INTERNO (como você pediu); arremate externo: BZ0010 - ARREMATE 20MM (padrão); '
            + 'medida arremate externo: VÃO+50MM (CORTE 90/90) - PARA AJUSTE EM OBRA (como você pediu)')
    })

    it('a que não se aplica não aparece: sem arremate externo, a medida dele sai da linha', () => {
        expect(E().descreverArremate(dp02(), { ARE: 2 })).toBe('arremate interno: BZ0006 - ARREMATE 65MM (padrão); arremate externo: SEM ARREMATE EXTERNO (como você pediu)')
    })

    it('a frase de confirmação muda quando o vendedor escolheu alguma', () => {
        expect(E().temEscolhaDoVendedor({})).toBe(false)
        expect(E().temEscolhaDoVendedor({ ARE: 2 })).toBe(true)
    })

    it('o vocabulário interno sai do texto ao vendedor: &MAE e MAE viram a descrição', () => {
        const recusa = 'Linha 10 da aba Perfis (BZ0010/WOLFF), Medida: &MAE: a opção 1 da variável MAE ("MEDIDA DO VÃO (CORTE 45/45)") não tem medida entre colchetes. &MAE não tem valor, e nenhum é suposto.'
        const traduzida = E().traduzirVocabulario(recusa, dp02())
        expect(traduzida).toBe('Linha 10 da aba Perfis (BZ0010/WOLFF), Medida: “MEDIDA ARREMATE EXTERNO”: a opção 1 da variável “MEDIDA ARREMATE EXTERNO” ("MEDIDA DO VÃO (CORTE 45/45)") não tem medida entre colchetes. “MEDIDA ARREMATE EXTERNO” não tem valor, e nenhum é suposto.')
        expect(traduzida).not.toMatch(/\b(ARI|ARE|MAE|MAI)\b/)
    })
})

// ═══════════════════════════════════════════════════════════════════════════════════════════
describe('as opções de arremate no PROMPT, uma vez só (dono do produto, 26/10/2026)', () => {
    // Medido em 26/10/2026: 62.298 dos 83.840 caracteres do pedido (74%) eram as mesmas opções repetidas para 161
    // tipologias. "Mande as opções UMA VEZ, como um dicionário, e cada tipologia referencia a variação que usa. Nada
    // muda no comportamento: a IA continua vendo as mesmas opções para cada tipologia."
    const ARI = 'ARI = ARREMATE INTERNO: 1 = BZ0006 - ARREMATE 65MM; 2 = BZ1770 - ARREMATE 70MM; 3 = BZ0010 - ARREMATE 20MM; 4 = SEM ARREMATE INTERNO'
    const ARE = 'ARE = ARREMATE EXTERNO: 1 = BZ0010 - ARREMATE 20MM; 2 = SEM ARREMATE EXTERNO'
    const MAE_45_45 = 'MAE = MEDIDA ARREMATE EXTERNO: 1 = MEDIDA DO VÃO (CORTE 45/45); 2 = VÃO+50MM (CORTE 90/90) - PARA AJUSTE EM OBRA'
    const MAE_45 = 'MAE = MEDIDA ARREMATE EXTERNO: 1 = MEDIDA DO VÃO (CORTE 45); 2 = VÃO+50MM (CORTE 90/90) - PARA AJUSTE EM OBRA'
    const ENTRADA = [
        { tipologia: 'DP-01', linhas: [ARI, ARE, MAE_45] },
        { tipologia: 'DP-02', linhas: [ARI, ARE, MAE_45_45] },
        { tipologia: 'DP-03', linhas: [ARI, ARE, MAE_45_45] },
        { tipologia: 'DP-113', linhas: [ARE] },
    ]

    /** Relê o bloco como a IA o lê: o dicionário, e a referência de cada tipologia. */
    function reler(bloco: string[]): Record<string, string[]> {
        const dicionario = new Map<string, string>()
        const porTipologia: Record<string, string[]> = {}
        for (const l of bloco) {
            const opcao = /^\[(O\d+)\] (.*)$/.exec(l)
            if (opcao) { dicionario.set(opcao[1], opcao[2]); continue }
            const ref = /^(O\d+(?:, O\d+)*): (.*)$/.exec(l)
            if (ref) for (const t of ref[2].split(', ')) porTipologia[t] = ref[1].split(', ').map((id) => dicionario.get(id) as string)
        }
        return porTipologia
    }

    it('NADA MUDA: cada tipologia, relida do bloco, vê exatamente as mesmas linhas, na mesma ordem', () => {
        const relido = reler(E().opcoesDeArremateNoPrompt(ENTRADA))
        expect(relido).toEqual(Object.fromEntries(ENTRADA.map((e) => [e.tipologia, e.linhas])))
    })

    it('cada linha de opções aparece UMA vez, por mais tipologias que a usem', () => {
        const bloco = E().opcoesDeArremateNoPrompt(ENTRADA)
        for (const linha of [ARI, ARE, MAE_45, MAE_45_45]) expect(bloco.filter((l) => l.includes(linha))).toHaveLength(1)
        // as tipologias com as mesmas opções ficam numa linha só de referência
        expect(bloco.filter((l) => l.includes('DP-02'))).toEqual([expect.stringContaining('DP-02, DP-03')])
    })

    it('sem tipologia com escolhas: o bloco diz "(nenhuma)", como antes', () => {
        expect(E().opcoesDeArremateNoPrompt([])).toEqual(['(nenhuma)'])
    })
})

describe('(V) as variáveis SEM PADRÃO (dono do produto, 06/11/2026): lidas da aba, por tipologia — nada fixo no código', () => {
    type Var = ReturnType<typeof dp02>['variaveis'][number]
    const base = (): Var => ({ ...(dp02().variaveis[0] as Var) })
    /** A DP-02 com variáveis a mais: AF sem padrão (sempre), AQ com padrão 2, AA sem padrão só quando AQ=2, AB sem padrão só quando AQ=3, OP sem padrão e COM opções. */
    function comBandeira(extra: Partial<Var>[] = []) {
        const t = dp02()
        const mais: Partial<Var>[] = [
            { variavel: 'AF', descricao: 'ALTURA DA BANDEIRA', padrao: null, condicao: 'sempre', opcoes: null },
            { variavel: 'AQ', descricao: 'QUANTIDADE DE QUADROS', padrao: '2', condicao: 'sempre', opcoes: null },
            { variavel: 'AA', descricao: 'ALTURA QUADRO 1', padrao: '', condicao: '(AQ=2)', opcoes: null },
            { variavel: 'AB', descricao: 'ALTURA QUADRO 2', padrao: '  ', condicao: '(AQ=3)', opcoes: null },
            { variavel: 'OP', descricao: 'OPÇÃO SEM PADRÃO', padrao: null, condicao: 'sempre', opcoes: '1 = UM; 2 = DOIS' },
            ...extra,
        ]
        return { ...t, variaveis: [...t.variaveis, ...mais.map((m) => ({ ...base(), ...m }))] }
    }
    const nomes = (vs: Array<{ variavel: string }>) => vs.map((v) => v.variavel)

    it('a DP-02 não tem nenhuma: todas as variáveis dela têm Padrão', () => {
        expect(E().variaveisSemPadrao(dp02())).toEqual([])
        expect(E().variaveisAPerguntar(dp02(), {})).toEqual([])
        expect(E().variaveisSemPadraoParaOPrompt(dp02())).toEqual([])
    })

    it('sem padrão = Padrão vazio, nulo ou só espaço, e SEM opções (a com opções é escolha, não valor)', () => {
        expect(nomes(E().variaveisSemPadrao(comBandeira()))).toEqual(['AF', 'AA', 'AB'])
    })

    it('a perguntar: a Condição avaliada com o que foi DADO — o Padrão do motor não entra na etapa 1 (20/11/2026)', () => {
        // AQ (sem opções) não foi dada: o agente não sabe quantos quadros — AA e AB não são perguntadas agora (o motor recusa se precisar)
        expect(nomes(E().variaveisAPerguntar(comBandeira(), {}))).toEqual(['AF'])
        // o vendedor disse 3 quadros: AB entra; 2: AA
        expect(nomes(E().variaveisAPerguntar(comBandeira(), { AQ: 3 }))).toEqual(['AF', 'AB'])
        expect(nomes(E().variaveisAPerguntar(comBandeira(), { AQ: 2 }))).toEqual(['AF', 'AA'])
        // a dada não é perguntada de novo
        expect(nomes(E().variaveisAPerguntar(comBandeira(), { AF: 400, AQ: 2 }))).toEqual(['AA'])
        // a Condição sobre uma variável COM opções que ninguém deu: pergunta-se só se vale com TODAS as opções
        const comOpcao = comBandeira([{ variavel: 'AX', descricao: 'ALTURA X', padrao: null, condicao: '(OP=1) or (OP=2)', opcoes: null },
            { variavel: 'AY', descricao: 'ALTURA Y', padrao: null, condicao: '(OP=2)', opcoes: null }])
        expect(nomes(E().variaveisAPerguntar(comOpcao, { AF: 1 }))).toEqual(['AX'])
        expect(nomes(E().variaveisAPerguntar(comOpcao, { AF: 1, OP: 2 }))).toEqual(['AX', 'AY'])
    })
    it('a aba do AGENTE não tem o Padrão: `paraOAgente` apaga o valor e guarda só se havia (a variável "sem padrão" continua reconhecida)', () => {
        const t = E().paraOAgente(comBandeira())
        expect(t.variaveis.every((v) => v.padrao === null)).toBe(true)
        expect(nomes(E().variaveisSemPadrao(t))).toEqual(['AF', 'AA', 'AB'])
        expect(nomes(E().variaveisAPerguntar(t, {}))).toEqual(['AF'])
        // e o padrão do arremate não existe para o agente
        expect(E().padraoDoArremate(t, 'ARI')).toBeNull()
    })

    it('a Condição que não dá para avaliar (um nome que nenhuma aba define) PERGUNTA', () => {
        const t = comBandeira([{ variavel: 'AC', descricao: 'ALTURA QUADRO 3', padrao: null, condicao: '(ZZZ=1)', opcoes: null }])
        expect(nomes(E().variaveisAPerguntar(t, { AF: 1, AA: 1 }))).toEqual(['AC'])
    })

    it('o nome ao vendedor é a descrição, em minúscula, com "(em mm)" quando é medida — nunca o código', () => {
        expect(E().nomeDaVariavelSemPadrao({ descricao: 'ALTURA DA BANDEIRA' })).toBe('altura da bandeira (em mm)')
        expect(E().nomeDaVariavelSemPadrao({ descricao: 'Largura do módulo' })).toBe('largura do módulo (em mm)')
        expect(E().nomeDaVariavelSemPadrao({ descricao: 'QUANTIDADE DE MÓDULOS' })).toBe('quantidade de módulos')
    })

    it('o valor dito vale só para variável sem padrão DESTA tipologia, e só inteiro maior que zero', () => {
        const t = comBandeira()
        expect(E().validarValorDaVariavel(t, { variavel: 'AF', opcao: 400 })).toEqual({ variavel: 'AF', valor: 400 })
        for (const opcao of [0, -1, 2.5, '400', null]) expect(E().validarValorDaVariavel(t, { variavel: 'AF', opcao })).toBeNull()
        // a de outra tipologia, a capturada e a que tem padrão não são "valor"
        expect(E().validarValorDaVariavel(dp02(), { variavel: 'AF', opcao: 400 })).toBeNull()
        expect(E().validarValorDaVariavel(t, { variavel: 'ARI', opcao: 4 })).toBeNull()
        expect(E().validarValorDaVariavel(t, { variavel: 'AQ', opcao: 3 })).toBeNull()
        expect(E().validarValorDaVariavel(t, { variavel: 'OP', opcao: 1 })).toBeNull()
        expect(E().validarValorDaVariavel(t, null)).toBeNull()
    })

    it('a leitura do gravado: com a tipologia, o valor positivo da sem padrão entra; sem ela, só as capturadas', () => {
        const gravado = { ARI: 4, AF: 400, AA: 0, AQ: 3, XX: 7 }
        expect(E().lerEscolhasGravadas(gravado, comBandeira())).toEqual({ ARI: 4, AF: 400 })
        expect(E().lerEscolhasGravadas(gravado)).toEqual({ ARI: 4 })
        // o item relido guarda o inteiro positivo de qualquer variável: só a tipologia diz se vale
        expect(E().lerEscolhasDoItem({ ARI: null, AF: 400, AA: 0, AB: -1, AC: 2.5, AD: '3' })).toEqual({ ARI: null, AF: 400 })
    })

    it('no prompt: cada linha UMA vez, com as tipologias que a usam; a condição entra; sem nenhuma, nenhuma linha', () => {
        const linhas = E().variaveisSemPadraoParaOPrompt(comBandeira())
        expect(linhas).toEqual(['AF = ALTURA DA BANDEIRA', 'AA = ALTURA QUADRO 1 (só quando (AQ=2))', 'AB = ALTURA QUADRO 2 (só quando (AQ=3))'])
        const bloco = E().variaveisSemPadraoNoPrompt([{ tipologia: 'DP-04', linhas }, { tipologia: 'DP-05', linhas: [linhas[0]] }])
        expect(bloco[0]).toBe('')
        expect(bloco[1]).toMatch(/^Variáveis SEM PADRÃO /)
        expect(bloco.slice(2)).toEqual(['AF = ALTURA DA BANDEIRA: DP-04, DP-05', 'AA = ALTURA QUADRO 1 (só quando (AQ=2)): DP-04', 'AB = ALTURA QUADRO 2 (só quando (AQ=3)): DP-04'])
        expect(E().variaveisSemPadraoNoPrompt([])).toEqual([])
        expect(E().variaveisSemPadraoNoPrompt([{ tipologia: 'DP-02', linhas: [] }])).toEqual([])
    })
})

describe('0082 — a escolha do item vale pela CHAVE da opção (PP: 37, 57, 45), não por 1..n', () => {
    const pp = { variavel: 'PP', descricao: 'MODELO DA PALHETA', padrao: '37', condicao: 'sempre', opcoes: '37 = PVC 37MM; 57 = PVC 57MM; 45 = ALUMINIO 45MM', condicao_opcoes: null as string | null }
    const t = { variaveis: [pp] } as unknown as Parameters<Modulo['escolhaPedida']>[0]
    it('PP = 57 (chave de opção) é lida; 99 (sem opção com essa chave), 0 e texto não', () => {
        expect(E().lerEscolhasGravadas({ PP: 57 }, t)).toEqual({ PP: 57 })
        expect(E().lerEscolhasGravadas({ PP: 45 }, t)).toEqual({ PP: 45 })
        expect(E().lerEscolhasGravadas({ PP: 99 }, t)).toEqual({})
        expect(E().lerEscolhasGravadas({ PP: 0 }, t)).toEqual({})
        // sem a tipologia, nada é lido por chave (a regra das capturadas continua a de sempre)
        expect(E().lerEscolhasGravadas({ PP: 57 })).toEqual({})
    })
})

describe('(5) o tamanho do puxador escrito vira a escolha TPX (21/12/2026, o item 11 do caso 07)', () => {
    const { puxadorDito } = jest.requireActual('@/lib/atendimentos-ia/escolhas-da-tipologia') as typeof import('@/lib/atendimentos-ia/escolhas-da-tipologia')
    const PIV = { variaveis: [{ variavel: 'TPX', descricao: 'TAMANHO DO PUXADOR', padrao: null, opcoes: '300 = 300 MM [300]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]' }] } as never
    it('"puxador de 1000 mm" e "+ puxador 1000 mm" dão TPX = 1000', () => {
        expect(puxadorDito('Item 11 é pivotante com puxador de 1000 mm', PIV)).toEqual({ TPX: 1000 })
        expect(puxadorDito('Hall | Porta externa | + puxador 1000 mm', PIV)).toEqual({ TPX: 1000 })
    })
    it('o tamanho que não é opção do motor não vale', () => {
        expect(puxadorDito('puxador de 900 mm', PIV)).toEqual({})
    })
    it('sem puxador escrito, ou sem TPX na tipologia, nada', () => {
        expect(puxadorDito('1000 x 2300 mm', PIV)).toEqual({})
        expect(puxadorDito('puxador de 1000 mm', { variaveis: [] } as never)).toEqual({})
    })
})
