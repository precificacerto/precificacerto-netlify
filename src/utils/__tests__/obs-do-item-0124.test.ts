import { frasesDasVariaveis, ladoVistoDeDentro, textoDaObs, KIT_A_DEFINIR } from '@/lib/atendimentos-ia/obs-do-item'

// como estão no motor da Wolff (aba Variáveis)
const DP169 = [
    { variavel: 'LF', descricao: 'LADO DA FECHADURA', opcoes: '1 = VISTO DE DENTRO: LADO ESQUERDO; 2 = VISTO DE DENTRO: LADO DIREITO' },
    { variavel: 'MF', descricao: 'MODO DE FECHAMENTO', opcoes: '1 = FECHADURA MONOPONTO; 2 = FECHADURA MULTIPONTO; 3 = SEM FECHADURA' },
]
const PERSIANA = [
    { variavel: 'AE', descricao: 'ACIONAMENTO DA ESTEIRA', padrao: '1', opcoes: '1 = RECOLHEDOR EMBUTIDO; 2 = RECOLHEDOR DE SOBREPOR; 3 = MOTOR 110V - CONTROLE REMOTO; 4 = MOTOR 220V - CONTROLE REMOTO' },
    { variavel: 'LA', descricao: 'TIPO DE ACIONAMENTO', padrao: '2', opcoes: '2 = ACIONAMENTO ÚNICO; 3 = ACIONAMENTO AMBOS OS LADOS' },
    { variavel: 'LR', descricao: 'LADO DO RECOLHEDOR', padrao: '1', opcoes: '1 = LADO ESQUERDO; 2 = LADO DIREITO' },
    { variavel: 'LT', descricao: 'LADO DA TELA', padrao: '1', opcoes: '1 = VISTA EXTERNA: À ESQUERDA; 2 = VISTA EXTERNA: À DIREITA' },
    { variavel: 'MFV', descricao: 'MODO DE FECHAMENTO FOLHA DE TELA', padrao: '1', opcoes: '1 = CREMONA COM MAÇANETA SEM CHAVE' },
]

describe('linha OBS do item (0124): só o específico, de dentro para fora', () => {
    it('DP-169: lado de abertura "(vista interna)"; o fecho (MF) é padrão e nunca entra', () => {
        const t = textoDaObs(frasesDasVariaveis({ LF: 1, MF: 2 }, DP169), null)
        expect(t).toBe('abre à esquerda (vista interna)')
        expect(t).not.toMatch(/multiponto|fechadura/i)
    })
    it('pivotante sem o kit dito: "a definir"; com o kit dito na observação, o que ele disse', () => {
        expect(textoDaObs(frasesDasVariaveis({ LF: 2 }, DP169), null, true)).toBe(`abre à direita · ${KIT_A_DEFINIR} (vista interna)`)
        expect(textoDaObs(frasesDasVariaveis({ LF: 2 }, DP169), 'PIVO 01 Hall; puxador com rolete, 40 cm, cromado', true)).toBe('puxador com rolete, 40 cm, cromado · abre à direita (vista interna)')
    })
    it('persiana manual: o lado do recolhedor, de dentro; a tela vista de fora é espelhada para dentro', () => {
        expect(textoDaObs(frasesDasVariaveis({ AE: 1, LA: 2, LR: 2, LT: 1 }, PERSIANA), null)).toBe('persiana manual, recolhedor à direita · tela à direita (vista interna)')
    })
    it('0125: persiana larga — divisão ao centro, 2 recolhedores (um de cada lado); motorizada, acionamento dos dois lados', () => {
        expect(textoDaObs(frasesDasVariaveis({ AE: 1, LA: 3, MD: 1 }, PERSIANA), null)).toBe('persiana manual, divisão ao centro, 2 recolhedores embutidos')
        expect(textoDaObs(frasesDasVariaveis({ AE: 4, LA: 3, MD: 1 }, PERSIANA), null)).toBe('persiana motorizada, acionamento dos dois lados')
    })
    it('persiana motorizada: o motor e o lado', () => {
        expect(textoDaObs(frasesDasVariaveis({ AE: 4, LA: 2, LR: 1 }, PERSIANA), null)).toBe('persiana motorizada, motor à esquerda (vista interna)')
    })
    it('o padrão nunca entra (cremona/maçaneta): sem escolha individual, "—"; o nome do ambiente do texto livre também não', () => {
        expect(textoDaObs(frasesDasVariaveis({ MFV: 1 }, PERSIANA.slice(4)), 'FIXO 01 Lareira')).toBe('—')
        expect(textoDaObs(frasesDasVariaveis(null, null), null)).toBe('—')
    })
    it('dúvida do item: "a definir: …" na observação do próprio item aparece', () => {
        expect(textoDaObs([], 'a definir: lado da persiana')).toBe('a definir: lado da persiana')
    })
    it('o lado visto de fora é o espelho do de dentro; "a definir" fica a definir', () => {
        expect(ladoVistoDeDentro('VISTA EXTERNA: À ESQUERDA')).toBe('direita')
        expect(ladoVistoDeDentro('VISTO DE DENTRO: LADO ESQUERDO')).toBe('esquerda')
        expect(ladoVistoDeDentro('A DEFINIR')).toBe('a_definir')
    })
})

describe('0125: ID e HI nunca aparecem no PDF', () => {
    it('escolhasDescritas não traz a instalação com desnível (ID) nem o "ciente" (HI)', () => {
        const { escolhasDescritas, VARIAVEIS_FORA_DO_PDF } = jest.requireActual('@/lib/atendimentos-ia/escolhas-da-tipologia') as typeof import('@/lib/atendimentos-ia/escolhas-da-tipologia')
        const def = { variaveis: [
            { variavel: 'ID', descricao: 'A INSTALAÇÃO SERÁ REALIZADA COM DESNÍVEL?', padrao: '1', opcoes: '1 = SIM; 2 = NÃO', condicao: null },
            { variavel: 'ARI', descricao: 'ARREMATE INTERNO', padrao: '1', opcoes: '1 = BZ0006 - ARREMATE 65MM; 2 = SEM ARREMATE INTERNO', condicao: null },
        ] } as unknown as Parameters<typeof escolhasDescritas>[0]
        expect(VARIAVEIS_FORA_DO_PDF).toEqual(expect.arrayContaining(['ID', 'HI']))
        const v = escolhasDescritas(def, { ID: 1, ARI: 1 }).map((e) => e.variavel)
        expect(v).toContain('ARI')
        expect(v).not.toContain('ID')
    })
})

describe('0126: os modelos exatos, um trecho por assunto, "(vista interna)" uma vez no fim', () => {
    it('persiana larga manual + tela', () => {
        expect(textoDaObs(frasesDasVariaveis({ AE: 1, LA: 3, MD: 1, LT: 1 }, PERSIANA), null)).toBe('persiana manual, divisão ao centro, 2 recolhedores embutidos · tela à direita (vista interna)')
    })
    it('persiana motorizada com o lado do motor + abertura', () => {
        expect(textoDaObs(frasesDasVariaveis({ AE: 4, LA: 2, LR: 1, LF: 2 }, [...PERSIANA, ...DP169.slice(0, 1)]), null)).toBe('persiana motorizada, motor à esquerda · abre à direita (vista interna)')
    })
    it('persiana manual de um pano: o recolhedor e o lado', () => {
        expect(textoDaObs(frasesDasVariaveis({ AE: 1, LA: 2, LR: 1 }, PERSIANA), null)).toBe('persiana manual, recolhedor à esquerda (vista interna)')
    })
    it('pivotante: o kit e a abertura; nunca o rótulo de variável nem a frase repetida', () => {
        const t = textoDaObs(frasesDasVariaveis({ LF: 1 }, DP169), 'puxador com rolete', true)
        expect(t).toBe('puxador com rolete · abre à esquerda (vista interna)')
        expect(t).not.toMatch(/acionamento da persiana:|lado do recolhedor:/i)
        expect(textoDaObs(['persiana manual', 'persiana manual'], null)).toBe('persiana manual')
    })
})

describe('09/12/2026: o puxador é variável do item da pivotante — a linha OBS diz o puxador escolhido, com rolete, ou o que falta', () => {
    const PIV = [
        { variavel: 'FPP', descricao: 'FECHAMENTO DA PORTA PIVOTANTE', opcoes: '1 = ROLETE + PUXADOR; 2 = FECHADURA COM MAÇANETA', padrao: '1' },
        { variavel: 'TPX', descricao: 'TAMANHO DO PUXADOR', opcoes: '400 = 400 MM; 600 = 600 MM; 800 = 800 MM; 1000 = 1000 MM; 1200 = 1200 MM' },
        { variavel: 'APX', descricao: 'ACABAMENTO DO PUXADOR', opcoes: '1 = POLIDO; 2 = CROMADO; 3 = CROMO ACETINADO; 4 = PRETO; 5 = BRANCO' },
    ]
    it('tamanho e acabamento escolhidos: "puxador 1000 mm cromado com rolete", sem o "a definir" do kit', () => {
        expect(textoDaObs(frasesDasVariaveis({ TPX: 1000, APX: 2 }, PIV), null, true)).toBe('puxador 1000 mm cromado com rolete')
    })
    it('só o tamanho: o acabamento fica "a definir"', () => {
        expect(textoDaObs(frasesDasVariaveis({ TPX: 1200 }, PIV), null, true)).toBe('puxador 1200 mm com rolete · a definir: acabamento do puxador')
    })
    it('nada escolhido: os dois "a definir", e nunca o kit antigo', () => {
        const t = textoDaObs(frasesDasVariaveis({}, PIV), null, true)
        expect(t).toBe('puxador com rolete · a definir: tamanho do puxador · a definir: acabamento do puxador')
        expect(t).not.toContain(KIT_A_DEFINIR)
    })
    it('fechadura com maçaneta: nada de puxador', () => {
        expect(textoDaObs(frasesDasVariaveis({ FPP: 2 }, PIV), null, true)).toBe('fechadura com maçaneta')
    })
    it('a pivotante sem as variáveis e sem nada dito: o "a definir" do puxador (tamanho e acabamento)', () => {
        expect(KIT_A_DEFINIR).toBe('a definir: puxador (tamanho e acabamento)')
        expect(textoDaObs([], null, true)).toBe(KIT_A_DEFINIR)
    })
})
