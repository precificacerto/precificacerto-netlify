/**
 * PORTÃO — A TIPOLOGIA PADRÃO ATRIBUTO POR ATRIBUTO (dono do produto, 11/11/2026, fechando a classe do apanhado): "silêncio não é dúvida: é a
 * forma natural". Cada atributo tem o seu natural e só o perde quando ELE é dito — dizer persiana responde a persiana, e só ela.
 *
 * As descrições são as do motor em uso (022fc55e, lidas em 11/11/2026, só leitura): o catálogo da plataforma, não dado de cliente.
 */
import {
    atributosDaDescricao, atributosDitos, daLinhaDita, fraseDaJanelaSemTipo, fraseDosTiposDitos, fraseDoTipoForaDoMotor, fraseDosModulosDitos,
    fraseDaSemCandidata, fraseDoForaDoLimite, alternativasQueCabem, fraseDoPedidoDeAutorizacao, limiteNaFrase, FRASE_SEM_ABERTURA, FRASE_DITO_SEM_REPRESENTACAO,
    atributosNoLog, oQueAEsquadriaE, origemDaTipologiaProposta, padraoDaEsquadria, tipologiaPadrao, fraseDaLinhaSemPadrao, fraseDoPadraoQueFalta, naturalDaQuantidade, tipoCurto, tipologiaPrincipal,
} from '@/lib/atendimentos-ia/tipologia-padrao'
import { tiposDitos, trechosDoAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'
import type { CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'
import type { ItemDoLevantamento } from '@/lib/atendimentos-ia/levantamento-em-montagem'

const MOTOR: Array<[string, string, string]> = [
    ['DP-02', 'JANELA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 42', 'Correr'],
    ['DP-03', 'JANELA DE CORRER 02 FOLHAS MÓVEIS | VENEZIANA | EUROPA 42', 'Correr'],
    ['DP-04', 'JANELA DE CORRER 02 FOLHAS MÓVEIS | BANDEIRA FIXA | EUROPA 42', 'Correr'],
    ['DP-05', 'JANELA DE CORRER 02 FOLHAS MÓVEIS | PEITORIL FIXO | EUROPA 42', 'Correr'],
    ['DP-06', 'JANELA DE CORRER 02 FOLHAS MÓVEIS | BANDEIRA E PEITORIL FIXO | EUROPA 42', 'Correr'],
    ['DP-07', 'JANELA DE CORRER 02 FOLHAS MÓVEIS COM PERSIANA | EUROPA 42', 'Correr'],
    ['DP-08', 'JANELA DE CORRER 02 FOLHAS MÓVEIS COM PERSIANA | PEITORIL FIXO | EUROPA 42', 'Correr'],
    ['DP-09', 'JANELA DE CORRER 03 FOLHAS MÓVEIS | EUROPA 42', 'Correr'],
    ['DP-11', 'JANELA DE CORRER 03 FOLHAS MÓVEIS | 01 VENEZIANA VENTILADA - 01 VENEZIANA CEGA - 01 VIDRO |EUROPA 42', 'Correr'],
    ['DP-12', 'JANELA DE CORRER 03 FOLHAS MÓVEIS | 02 VIDROS - 01 TELA | EUROPA 42', 'Correr'],
    ['DP-16', 'JANELA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | EUROPA 42', 'Correr'],
    ['DP-17', 'JANELA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | 02 VIDROS - 01 TELA | EUROPA 42', 'Correr'],
    ['DP-22', 'JANELA DE CORRER 04 FOLHAS MÓVEIS | FECHAMENTO CENTRAL | EUROPA 42', 'Correr'],
    ['DP-39', 'PORTA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 42', 'Correr'],
    ['DP-40', 'PORTA DE CORRER 02 FOLHAS MÓVEIS | TRILHO PVC EMBUTIDO | EUROPA 42', 'Correr'],
    ['DP-41', 'PORTA DE CORRER 02 FOLHAS MÓVEIS | TRILHO ALUMÍNIO | EUROPA 42', 'Correr'],
    ['DP-45', 'PORTA DE CORRER 02 FOLHAS MÓVEIS | BANDEIRA FIXA | EUROPA 42', 'Correr'],
    ['DP-48', 'PORTA DE CORRER 02 FOLHAS MÓVEIS COM PERSIANA | EUROPA 42', 'Correr'],
    ['DP-49', 'PORTA DE CORRER 02 FOLHAS MÓVEIS COM PERSIANA | TRILHO PVC EMBUTIDO | EUROPA 42', 'Correr'],
    ['DP-50', 'PORTA DE CORRER 02 FOLHAS MÓVEIS COM PERSIANA | TRILHO ALUMÍNIO | EUROPA 42', 'Correr'],
    ['DP-65', 'PORTA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | EUROPA 42', 'Correr'],
    ['DP-113', 'JANELA DE GIRO 01 FOLHA | EUROPA 60', 'Giro / Abrir'],
    ['DP-116', 'JANELA DE GIRO 01 FOLHA COM PERSIANA | EUROPA 60', 'Giro / Abrir'],
    ['DP-119', 'JANELA DE GIRO 02 FOLHAS | EUROPA 60', 'Giro / Abrir'],
    ['DP-122', 'JANELA OSCILO BATENTE 01 FOLHA | EUROPA 60', 'Oscilo-batente'],
    ['DP-126', 'JANELA OSCILO BATENTE 02 FOLHAS | EUROPA 60', 'Oscilo-batente'],
    ['DP-134', 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS | BANDEIRA FIXA | MODULAÇÃO TRAVESSA | EUROPA 60', 'Maxim-ar'],
    ['DP-132', 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS E 01 MÓDULO VERTICAL | MODULAÇÃO TRAVESSA | EUROPA 60', 'Maxim-ar'],
    ['DP-144', 'FIXO COM 01 MÓDULO HORIZONTAL E "V" MÓDULOS VERTICAIS | MODULAÇÃO TRAVESSA | EUROPA 60', 'Fixo'],
    ['DP-145', 'FIXO COM "N" MÓDULOS HORIZONTAIS E 02 MÓDULOS VERTICAIS | PERFIL MODULAÇÃO | EUROPA 60', 'Fixo'],
    ['DP-152', 'PORTA DE GIRO 01 FOLHA | VENEZIANA | EUROPA 60', 'Giro / Abrir'],
    ['DP-153', 'PORTA DE GIRO 01 FOLHA | LAMBRI | EUROPA 60', 'Giro / Abrir'],
    ['DP-158', 'PORTA DE GIRO 01 FOLHA | VIDRO | BANDEIRA FIXA | EUROPA 60', 'Giro / Abrir'],
    ['DP-165', 'PORTA OSCILO BATENTE 01 FOLHA | EUROPA 60', 'Oscilo-batente'],
    ['DP-166', 'PORTA OSCILO BATENTE 02 FOLHAS | EUROPA 60', 'Oscilo-batente'],
    ['DP-167', 'PORTA OSCILO BATENTE + GIRO 02 FOLHAS | EUROPA 60', 'Oscilo-batente'],
    ['DP-128', 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS E 01 MÓDULO VERTICAL | PERFIL MODULAÇÃO | EUROPA 60', 'Maxim-ar'],
    ['DP-129', 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS | BANDEIRA FIXA | PERFIL MODULAÇÃO | EUROPA 60', 'Maxim-ar'],
    ['DP-133', 'MAXIM-AR COM 01 MÓDULO HORIZONTAL E "V" MÓDULOS VERTICAIS | MODULAÇÃO TRAVESSA | EUROPA 60', 'Maxim-ar'],
    ['DP-137', 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS E 02 MÓDULOS VERTICAIS | PERFIL MODULAÇÃO | EUROPA 60', 'Maxim-ar'],
    ['DP-143', 'FIXO COM "N" MÓDULOS HORIZONTAIS E 01 MÓDULO VERTICAL | MODULAÇÃO TRAVESSA | EUROPA 60', 'Fixo'],
    ['DP-159', 'PORTA DE GIRO 02 FOLHAS | VIDRO | EUROPA 60', 'Giro / Abrir'],
    ['DP-168', 'PORTA DE GIRO PIVOTANTE 01 FOLHA | VIDRO | EUROPA 60', 'Pivotante'],
    ['DP-169', 'PORTA DE GIRO PIVOTANTE 01 FOLHA | LAMBRI | EUROPA 60', 'Pivotante'],
    ['DP-01', 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS E 01 MÓDULO VERTICAL | DESIGN', 'Maxim-ar'],
]
const linhaDe = (d: string) => `PVC WOLFF ${d.split('|').pop()!.trim()}`
const CANDIDATOS: CandidatoDeTipologia[] = MOTOR.map(([tipologia, descricao, tipo]) => ({
    tipologia, descricao, tipo, familia: 'PVC', rotulo: 'PVC', fornecedor: 'Wolff', linha: linhaDe(descricao),
    larg_min_mm: null as number | null, larg_max_mm: null as number | null, alt_min_mm: null as number | null, alt_max_mm: null as number | null,
}))
const item = (largura = 1500, altura = 1200) => ({ ordem: 1, tipologia: null, largura_mm: largura, altura_mm: altura }) as unknown as ItemDoLevantamento
const tiposDoMotor = ['Correr', 'Giro / Abrir', 'Oscilo-batente', 'Maxim-ar', 'Fixo', 'Pivotante']
// os tipos do trecho pelo MESMO leitor da conversa (`tiposDitos`), não por uma cópia no teste
const trecho = (texto: string, abertura: 'porta' | 'janela') => ({ texto, abertura, tipos: tiposDitos(texto, tiposDoMotor) })
const padrao = (texto: string, abertura: 'porta' | 'janela', candidatos = CANDIDATOS, i = item()) => tipologiaPadrao(i, abertura, [trecho(texto, abertura)], candidatos)

describe('O DEFEITO CENTRAL: dizer persiana responde a PERSIANA, e o resto continua no natural', () => {
    it('"janela de correr com persiana": as folhas continuam no natural (2) — DP-07, não pergunta', () => {
        expect(padrao('janela de correr com persiana 1500 x 1200', 'janela')).toEqual({ tipologia: 'DP-07' })
    })
    it('"porta de correr com persiana": DP-48 — nem trilho embutido nem de alumínio, que não foram ditos', () => {
        expect(padrao('porta de correr com persiana', 'porta')).toEqual({ tipologia: 'DP-48' })
    })
    it('persiana E 3 folhas ditas: DP-16 (cada atributo dito responde só a si)', () => {
        expect(padrao('janela de correr 3 folhas com persiana', 'janela')).toEqual({ tipologia: 'DP-16' })
        expect(padrao('porta de correr 3 folhas com persiana', 'porta')).toEqual({ tipologia: 'DP-65' })
    })
    it('persiana e peitoril: DP-08; bandeira só: DP-04; bandeira e peitoril: DP-06; peitoril só: DP-05', () => {
        expect(padrao('janela de correr com persiana e peitoril fixo', 'janela')).toEqual({ tipologia: 'DP-08' })
        expect(padrao('janela de correr com bandeira', 'janela')).toEqual({ tipologia: 'DP-04' })
        expect(padrao('janela de correr com bandeira e peitoril', 'janela')).toEqual({ tipologia: 'DP-06' })
        expect(padrao('janela de correr com peitoril', 'janela')).toEqual({ tipologia: 'DP-05' })
    })
    it('o trilho dito: DP-40 (embutido) e DP-41 (alumínio); veneziana dita: DP-03 — nunca a veneziana mista (DP-11), que tem o que não foi dito', () => {
        expect(padrao('porta de correr trilho embutido', 'porta')).toEqual({ tipologia: 'DP-40' })
        expect(padrao('porta de correr com trilho de alumínio', 'porta')).toEqual({ tipologia: 'DP-41' })
        expect(padrao('janela de correr com veneziana', 'janela')).toEqual({ tipologia: 'DP-03' })
        expect(padrao('janela de correr 3 folhas com tela', 'janela')).toEqual({ tipologia: 'DP-12' })
    })
})

describe('O TIPO É SEMPRE DITO; o que vem depois é natural', () => {
    it('correr: 2 folhas (DP-02, DP-39); a porta sem tipo é de correr; 3 folhas ditas: DP-09', () => {
        expect(padrao('janela de correr', 'janela')).toEqual({ tipologia: 'DP-02' })
        expect(padrao('1 porta 2,50 x 2,20', 'porta', CANDIDATOS, item(2500, 2200))).toEqual({ tipologia: 'DP-39' })
        expect(padrao('janela de correr três folhas', 'janela')).toEqual({ tipologia: 'DP-09' })
        expect(padrao('janela de correr com 2 caixilhos', 'janela')).toEqual({ tipologia: 'DP-02' })
    })
    it('maxim-ar: UM módulo, sem extra — a DP-01 (DESIGN) tem a MESMA tipologia na EUROPA 60, a DP-128: pela linha padrão (19/11/2026), a DP-128', () => {
        expect(padrao('janela maxim ar 600 x 600', 'janela')).toEqual({ tipologia: 'DP-128' })
        expect(padrao('janela maxim-ar 1 módulo', 'janela')).toEqual({ tipologia: 'DP-128' })
        // sem a 60 no motor, a que existe, sem perguntar
        expect(padrao('janela maxim ar 600 x 600', 'janela', CANDIDATOS.filter((c) => !/EUROPA 60/.test(c.linha ?? '')))).toEqual({ tipologia: 'DP-01' })
    })
    it('maxim-ar: a candidata SEM extra que fixa outro número de módulos verticais (02, ou o "V" variável) não é o natural — sai, e a DP-01 fica sozinha (e vira a DP-128, a mesma na 60)', () => {
        // sintéticas (o motor 022fc55e não tem maxim-ar sem extra com 02 verticais): provam que o natural de UM módulo filtra, não só os extras
        const sinteticas = (descricao: string, linha: string): CandidatoDeTipologia => ({ ...CANDIDATOS.find((c) => c.tipologia === 'DP-01')!, tipologia: 'DP-X', descricao, linha })
        const com02 = [...CANDIDATOS, sinteticas('MAXIM-AR COM "N" MÓDULOS HORIZONTAIS E 02 MÓDULOS VERTICAIS | DESIGN', 'PVC WOLFF DESIGN')]
        const comV = [...CANDIDATOS, sinteticas('MAXIM-AR COM 01 MÓDULO HORIZONTAL E "V" MÓDULOS VERTICAIS | EUROPA 60', 'PVC WOLFF EUROPA 60')]
        expect(padrao('janela maxim ar 600 x 600', 'janela', com02)).toEqual({ tipologia: 'DP-128' })
        expect(padrao('janela maxim ar 600 x 600', 'janela', comV)).toEqual({ tipologia: 'DP-128' })
    })
    it('o último trecho da descrição é a LINHA, nunca atributo: uma linha cujo nome tem palavra de extra não tira a candidata do natural', () => {
        // sintética: a linha "TELA 60" leria "tela" como extra se o fim da descrição contasse
        const sint: CandidatoDeTipologia = { ...CANDIDATOS.find((c) => c.tipologia === 'DP-02')!, tipologia: 'DP-Y', descricao: 'JANELA DE CORRER 02 FOLHAS MÓVEIS | TELA 60', linha: 'PVC TELA 60' }
        expect(atributosDaDescricao(sint).extras.size).toBe(0)
        expect(padrao('janela de correr', 'janela', [sint])).toEqual({ tipologia: 'DP-Y' })
    })
    it('pivotante: o natural é sem extra — DP-168 (vidro), nunca o lambri', () => {
        expect(padrao('porta pivotante', 'porta')).toEqual({ tipologia: 'DP-168' })
        expect(padrao('porta pivotante com lambri', 'porta')).toEqual({ tipologia: 'DP-169' })
    })
})

describe('A REGRA GERAL DA QUANTIDADE (dono do produto, 11/11/2026): CORRER = 2 folhas; TODO O RESTO = 1; mais de um só quando dito', () => {
    it('a regra é geral, não lista de tipos: correr 2; os outros cinco tipos do motor 1 — e um tipo NOVO também 1', () => {
        expect(naturalDaQuantidade('correr')).toBe(2)
        for (const t of ['Giro / Abrir', 'Oscilo-batente', 'Pivotante', 'Maxim-ar', 'Fixo']) expect(naturalDaQuantidade(tipoCurto(t)!)).toBe(1)
        expect(naturalDaQuantidade('basculante')).toBe(1)
    })
    it('janela de abrir (giro): UMA folha — DP-113; 2 folhas ditas: DP-119; com persiana: DP-116 (a folha continua 1)', () => {
        expect(padrao('janela de abrir', 'janela')).toEqual({ tipologia: 'DP-113' })
        expect(padrao('janela de giro', 'janela')).toEqual({ tipologia: 'DP-113' })
        expect(padrao('janela de abrir 2 folhas', 'janela')).toEqual({ tipologia: 'DP-119' })
        expect(padrao('janela de abrir com persiana', 'janela')).toEqual({ tipologia: 'DP-116' })
    })
    it('oscilo-batente: UMA folha — janela DP-122, porta DP-165; 2 folhas ditas: DP-126 e DP-166 (nunca a "+ giro", que não foi dita)', () => {
        expect(padrao('janela oscilo batente', 'janela')).toEqual({ tipologia: 'DP-122' })
        expect(padrao('porta oscilo batente', 'porta')).toEqual({ tipologia: 'DP-165' })
        expect(padrao('janela oscilo batente 2 folhas', 'janela')).toEqual({ tipologia: 'DP-126' })
        expect(padrao('porta oscilo batente 2 folhas', 'porta')).toEqual({ tipologia: 'DP-166' })
    })
    it('PORTA DE GIRO: 1 FOLHA. O motor não tem porta de giro de 1 folha lisa → LACUNA DO MOTOR nomeada, com as que existem — nunca a de 2 folhas', () => {
        const d = padrao('porta de abrir', 'porta')
        expect(d).toEqual({ motivo: 'LACUNA', esquadria: 'porta de giro de 1 folha', extrasDitos: [], existentes: ['veneziana', 'lambri', 'bandeira'], familia: 'PVC' })
        expect(fraseDoPadraoQueFalta(d)).toBe('Não encontrei porta de giro de 1 folha lisa no catálogo de PVC: o que tenho é com veneziana; com lambri; com bandeira. Me diga qual é.')
        expect(fraseDoPadraoQueFalta(d)).not.toMatch(/motor|cadastrad/i)
        expect(fraseDoPadraoQueFalta(d)).not.toContain('DP-')
        expect(padrao('porta de giro', 'porta')).toEqual(d)
    })
    it('o extra informado não muda o natural das folhas: porta de giro com veneziana = DP-152 (1 folha); 2 folhas só quando ditas = DP-159', () => {
        expect(padrao('porta de abrir com veneziana', 'porta')).toEqual({ tipologia: 'DP-152' })
        expect(padrao('porta de giro com lambri', 'porta')).toEqual({ tipologia: 'DP-153' })
        expect(padrao('porta de abrir 2 folhas', 'porta')).toEqual({ tipologia: 'DP-159' })
    })
    it('MAXIM-AR COM BANDEIRA CONTINUA 1 MÓDULO: a bandeira é outro atributo e não apaga o natural do módulo', () => {
        // sintética, sem modulação: prova o módulo isolado da modulação (que, no motor real, não tem natural — ver abaixo)
        const comBandeira: CandidatoDeTipologia = { ...CANDIDATOS.find((c) => c.tipologia === 'DP-01')!, tipologia: 'DP-Z', descricao: 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS | BANDEIRA FIXA | DESIGN' }
        const com = [...CANDIDATOS, comBandeira]
        // a DP-Z (DESIGN) é a única com exatamente os extras ditos; pela ordem determinante (20/11/2026), a linha se deduz — a 60 ganha da DESIGN,
        // e na 60 a bandeira tem a DP-129 e a DP-134, empatadas: o menor código
        expect(padrao('janela maxim ar com bandeira', 'janela', com)).toEqual({ tipologia: 'DP-129' })
        expect(padrao('janela maxim ar com bandeira 1 módulo', 'janela', com)).toEqual({ tipologia: 'DP-129' })
        expect(padrao('janela maxim ar com bandeira 2 módulos', 'janela', com)).toEqual({ motivo: 'MODULOS_DITOS' })
        // e na folha: um módulo não se escreve (24/11/2026), com bandeira
        expect(oQueAEsquadriaE(CANDIDATOS.find((c) => c.tipologia === 'DP-129')!, 1)).toBe('maxim-ar · com bandeira')
        // o pano é da PERSIANA: a bandeira não ganha "(1 pano)"
        expect(oQueAEsquadriaE(CANDIDATOS.find((c) => c.tipologia === 'DP-129')!, 1, 1)).toBe('maxim-ar · com bandeira')
    })
    it('MODULAÇÃO COM BANDEIRA (3b): DP-129 (perfil) × DP-134 (travessa) — a divisão é atributo da bandeira e SE PERGUNTA; nunca uma das duas', () => {
        const d = padrao('janela maxim ar com bandeira', 'janela')
        expect(d).toEqual({ motivo: 'MODULACAO', candidatas: ['DP-134', 'DP-129'], opcoes: ['travessa', 'perfil de modulação'], esquadria: 'janela maxim-ar de 1 módulo', extras: ['bandeira'] })
        expect(fraseDoPadraoQueFalta(d)).toBe('A janela maxim-ar de 1 módulo com bandeira existe com divisão por travessa ou por perfil de modulação: qual é?')
        // dita a divisão, a candidata é a exata
        expect(padrao('janela maxim ar com bandeira e travessa', 'janela')).toEqual({ tipologia: 'DP-134' })
        expect(padrao('janela maxim ar com bandeira, perfil de modulação', 'janela')).toEqual({ tipologia: 'DP-129' })
    })
})

describe('os motivos nomeados — onde NÃO há natural, nunca se adivinha', () => {
    it('duas candidatas na MESMA linha que nada medido distingue: SEM_NATURAL nomeando "descrição" e as descrições — nunca LINHA, nunca a primeira', () => {
        const gemea: CandidatoDeTipologia = { ...CANDIDATOS.find((c) => c.tipologia === 'DP-113')!, tipologia: 'DP-113B' }
        const d = padrao('janela de abrir', 'janela', [...CANDIDATOS, gemea])
        expect(d).toEqual({ motivo: 'SEM_NATURAL', atributos: ['descrição'], candidatas: ['DP-113', 'DP-113B'], descricoes: ['Janela de giro 01 folha', 'Janela de giro 01 folha'] })
        expect(fraseDoPadraoQueFalta(d)).toContain('nada do que foi dito separa')
    })
    it('MODULAÇÃO SEM EXTRA COM UM MÓDULO SÓ (3c, dono do produto, 18/11/2026): as duas dão a MESMA lista de peças — resolve sozinho, nunca pergunta', () => {
        // medido no motor 259035a9: as peças da coluna/tala (DP-128) e da travessa (DP-132) têm quantidade (N-1), e o marco é 2 nas duas —
        // com N=1 a lista sai idêntica. A escolha é a PRIMEIRA em que a medida cabe — pela ORDEM DETERMINANTE (20/11/2026), o código, nunca a ordem
        // de entrada (esta fixture traz a DP-132 antes da DP-128; em produção a DP-128 é a ordem 124 e a DP-132 a 128)
        const semDP01 = CANDIDATOS.filter((c) => c.tipologia !== 'DP-01')
        expect(padrao('janela maxim ar', 'janela', semDP01)).toEqual({ tipologia: 'DP-128' })
        expect(padrao('janela maxim-ar 1 módulo', 'janela', semDP01)).toEqual({ tipologia: 'DP-128' })
        // a primeira que NÃO cabe sai da escolha: a altura de 1200 passa do limite da DP-132 (364 a 1164), e a DP-128, sem limite no arquivo, fica
        const comLimite = semDP01.map((c) => (c.tipologia === 'DP-132' ? { ...c, alt_min_mm: 364, alt_max_mm: 1164 } : c))
        expect(padrao('janela maxim ar', 'janela', comLimite, item(700, 1200))).toEqual({ tipologia: 'DP-128' })
        // nenhuma cabendo: LIMITES — nunca "a mais próxima"
        const nenhuma = comLimite.map((c) => (c.tipologia === 'DP-128' ? { ...c, alt_min_mm: 364, alt_max_mm: 1164 } : c))
        expect(padrao('janela maxim ar', 'janela', nenhuma, item(700, 1200))).toEqual({ motivo: 'LIMITES' })
        // e sem a DP-132, a DP-128 é a ÚNICA: a escolha, qualquer que seja o rótulo (3a)
        expect(padrao('janela maxim ar', 'janela', semDP01.filter((c) => c.tipologia !== 'DP-132'))).toEqual({ tipologia: 'DP-128' })
    })
    it('com DOIS módulos ditos a pergunta continua (dono do produto, 18/11/2026): coluna aparente contra travessa soldada são produtos diferentes', () => {
        const semDP01 = CANDIDATOS.filter((c) => c.tipologia !== 'DP-01')
        expect(padrao('janela maxim ar 2 módulos', 'janela', semDP01)).toEqual({ motivo: 'MODULOS_DITOS' })
    })
    it('a janela sem tipo É DE CORRER (20/11/2026: "O FORMATO padrão é DE CORRER"); dois tipos, um tipo que o motor não tem: sem padrão', () => {
        expect(padrao('janela 1200 x 1000', 'janela')).toEqual({ tipologia: 'DP-02' })
        expect(padrao('janela maxim ar de correr', 'janela')).toEqual({ motivo: 'TIPOS_DITOS' })
        expect(padrao('porta camarão', 'porta')).toEqual({ motivo: 'TIPO_FORA_DO_MOTOR' })
        expect(padrao('janela basculante', 'janela')).toEqual({ motivo: 'TIPO_FORA_DO_MOTOR' })
        // um tipo que existe, mas NÃO no motor desta empresa: a porta não vira de correr por isso
        const soCorrer = CANDIDATOS.filter((c) => c.tipo === 'Correr')
        const semGiro = (texto: string) => tipologiaPadrao(item(2500, 2200), 'porta', [{ texto, abertura: 'porta', tipos: new Set<string>() }], soCorrer)
        expect(semGiro('porta de abrir 2,50 x 2,20')).toEqual({ motivo: 'TIPO_FORA_DO_MOTOR' })
        expect(semGiro('porta pivotante')).toEqual({ motivo: 'TIPO_FORA_DO_MOTOR' })
        // sem tipo nenhum dito (e a bandeira fixa não é tipo), a porta é de correr
        expect(semGiro('porta com bandeira fixa 2,50 x 2,20')).toEqual({ tipologia: 'DP-45' })
    })
    it('o que é dito e não tem como entrar na tipologia (o motor da persiana, os panos): sem padrão, nunca em silêncio', () => {
        expect(padrao('janela de correr com persiana motorizada', 'janela')).toEqual({ motivo: 'DITO_SEM_REPRESENTACAO' })
        expect(padrao('porta de correr com persiana de 2 panos', 'porta')).toEqual({ motivo: 'DITO_SEM_REPRESENTACAO' })
    })
    it('maxim-ar: outro número de módulos dito, ou bandeira (só com modulação, que não tem natural) → sem padrão', () => {
        expect(padrao('janela maxim ar 2 módulos', 'janela')).toEqual({ motivo: 'MODULOS_DITOS' })
        expect(padrao('janela maxim ar 2 folhas', 'janela')).toEqual({ motivo: 'SEM_CANDIDATA' })
    })
    it('O FIXO (3a): 1 módulo e sem extra — a única candidata, a DP-143, é a escolha, qualquer que seja o rótulo da modulação (travessa)', () => {
        expect(padrao('janela de vidro fixo', 'janela')).toEqual({ tipologia: 'DP-143' })
    })
    it('"janela FIXA" (feminino) diz o tipo Fixo — defeito anterior ao #263: antes caía em JANELA_SEM_TIPO', () => {
        expect([...tiposDitos('janela fixa 1,00 x 1,00', tiposDoMotor)]).toEqual(['Fixo'])
        expect(padrao('janela fixa', 'janela')).toEqual({ tipologia: 'DP-143' })
        // e o feminino de "bandeira fixa" continua atributo, não tipo
        expect(padrao('janela de correr com bandeira fixa', 'janela')).toEqual({ tipologia: 'DP-04' })
    })
    it('"peitoril fixo" e "bandeira fixa" não são o tipo Fixo: o correr continua o tipo', () => {
        expect(padrao('janela de correr com bandeira fixa e peitoril fixo', 'janela')).toEqual({ tipologia: 'DP-06' })
        expect(padrao('janela de correr com bandeira e peitoril fixo', 'janela')).toEqual({ tipologia: 'DP-06' })
    })
    it('porta maxim-ar: a maxim-ar é o natural só da JANELA', () => {
        expect(padrao('porta maxim ar', 'porta')).toEqual({ motivo: 'SEM_CANDIDATA' })
    })
    it('a medida fora dos limites da única candidata: LIMITES, nunca a mais próxima', () => {
        const comLimite = CANDIDATOS.map((c) => (c.tipologia === 'DP-39' ? { ...c, alt_min_mm: 1736, alt_max_mm: 3036 } : c))
        expect(padrao('porta de correr', 'porta', comLimite, item(1500, 1500))).toEqual({ motivo: 'LIMITES' })
    })
    it('A LINHA NÃO SE PERGUNTA (20/11/2026): duas candidatas que só diferem pela linha — a ORDEM DAS LINHAS decide (42 > 60 > DESIGN); só a linha que a ordem não conhece fica como falta nomeada', () => {
        const naDesign = { ...CANDIDATOS.find((c) => c.tipologia === 'DP-02')!, tipologia: 'XX-02', descricao: 'JANELA DE CORRER 02 FOLHAS MÓVEIS | DESIGN', linha: 'PVC WOLFF DESIGN' }
        expect(padrao('janela de correr', 'janela', [...CANDIDATOS, naDesign])).toEqual({ tipologia: 'DP-02' })
        // a 42 antes da 60 (substitui a regra só-60 da #306 num empate 42 × 60; na maxim-ar, a 60 continua ganhando da DESIGN)
        const na60 = { ...naDesign, descricao: 'JANELA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 60', linha: 'PVC WOLFF EUROPA 60' }
        expect(padrao('janela de correr', 'janela', [...CANDIDATOS, na60])).toEqual({ tipologia: 'DP-02' })
        // a medida que não cabe na primeira da ordem: a que cabe, sem perguntar
        const a42Limitada = CANDIDATOS.map((c) => (c.tipologia === 'DP-02' ? { ...c, larg_max_mm: 1000 } : c))
        expect(padrao('janela de correr 1,50 x 1,20', 'janela', [...a42Limitada, na60], item(1500, 1200))).toEqual({ tipologia: 'XX-02' })
        // duas linhas que a ordem não conhece (o alumínio de amanhã, sem ordem decidida): a falta nomeada, com as linhas
        const alu = (t: string, l: string) => ({ ...naDesign, tipologia: t, descricao: `JANELA DE CORRER 02 FOLHAS MÓVEIS | ${l}`, linha: `ALU ${l}` })
        const soAlu = [...CANDIDATOS.filter((c) => c.tipologia !== 'DP-02'), alu('AL-1', 'SUPREMA'), alu('AL-2', 'GOLD')]
        expect(padrao('janela de correr', 'janela', soAlu)).toEqual({ motivo: 'LINHA', candidatas: ['AL-1', 'AL-2'], linhas: ['ALU SUPREMA', 'ALU GOLD'] })
        expect(fraseDaLinhaSemPadrao(['PVC WOLFF EUROPA 42', 'PVC WOLFF EUROPA 60'])).toBe('Falta de configuração — a linha de produto padrão da empresa: este item existe nas linhas PVC WOLFF EUROPA 42 e PVC WOLFF EUROPA 60, e a base de conhecimento ainda não diz qual é a da casa. Cadastre a linha padrão na base de conhecimento.')
    })
    it('tipologiaPrincipal: a DP-01 vira a DP-128; a principal não muda; a que não cabe não conta; a variação NÃO PEDIDA sai; a pedida fica', () => {
        expect(tipologiaPrincipal('DP-01', CANDIDATOS, item(800, 600))).toBe('DP-128')
        expect(tipologiaPrincipal('DP-128', CANDIDATOS, item(800, 600))).toBeNull()
        expect(tipologiaPrincipal('DP-02', CANDIDATOS, item(1500, 1200))).toBeNull()
        expect(tipologiaPrincipal('XX-99', CANDIDATOS, item(800, 600))).toBeNull()
        const semCaber = CANDIDATOS.map((c) => (/EUROPA 60/.test(c.linha ?? '') ? { ...c, larg_max_mm: 500 } : c))
        expect(tipologiaPrincipal('DP-01', semCaber, item(800, 600))).toBeNull()
        // a maxim-ar COM BANDEIRA que o modelo escolheu sem o vendedor pedir: a variação sai, e fica a principal (DP-128)
        const comBandeira: CandidatoDeTipologia = { ...CANDIDATOS.find((c) => c.tipologia === 'DP-01')!, tipologia: 'DP-Z', descricao: 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS | BANDEIRA FIXA | DESIGN' }
        expect(tipologiaPrincipal('DP-Z', [...CANDIDATOS, comBandeira], item(800, 600))).toBe('DP-128')
        // a bandeira PEDIDA: na 60, a DP-129 (perfil) e a DP-134 (travessa) têm dois qualificadores — o menor código decide (20/11/2026)
        expect(tipologiaPrincipal('DP-Z', [...CANDIDATOS, comBandeira], item(800, 600), 'maxim-ar com bandeira')).toBe('DP-129')
        // outra quantidade (02 verticais) não é a seção dela: sem a DP-128 e a DP-132, a DP-01 não vira a DP-137
        const semAsLisas = CANDIDATOS.filter((c) => !['DP-128', 'DP-132', ...['129', '130', '131', '134', '135', '136'].map((n) => `DP-${n}`)].includes(c.tipologia))
        expect(tipologiaPrincipal('DP-01', semAsLisas, item(800, 600))).toBeNull()
    })
    it('sem a abertura ou sem trecho dela: sem padrão', () => {
        // a abertura que TODOS os trechos dizem vale (uma só); porta numa linha e janela noutra, sem medida que ligue a esquadria, não decide
        expect(tipologiaPadrao(item(), null, [trecho('porta de correr', 'porta')], CANDIDATOS)).toEqual({ tipologia: 'DP-39' })
        expect(tipologiaPadrao(item(), null, [trecho('porta de correr', 'porta'), trecho('janela de correr', 'janela')], CANDIDATOS)).toEqual({ motivo: 'SEM_ABERTURA' })
        // nada dito: sem trecho, sem abertura
        expect(tipologiaPadrao(item(), null, [], CANDIDATOS)).toEqual({ motivo: 'SEM_ABERTURA' })
        expect(tipologiaPadrao(item(), 'porta', [trecho('janela de correr', 'janela')], CANDIDATOS)).toEqual({ motivo: 'SEM_TRECHO' })
    })
})

describe('os atributos lidos da descrição e do que foi dito, pelas mesmas palavras', () => {
    it('da descrição: tipo, abertura, folhas, módulos e extras — a linha do fim não é atributo', () => {
        const de = (t: string) => { const c = CANDIDATOS.find((x) => x.tipologia === t)!; const a = atributosDaDescricao(c); return { ...a, extras: [...a.extras].sort() } }
        expect(de('DP-08')).toEqual({ abertura: 'janela', tipo: 'correr', folhas: 2, modulos: null, extras: ['peitoril', 'persiana'] })
        expect(de('DP-11')).toEqual({ abertura: 'janela', tipo: 'correr', folhas: 3, modulos: null, extras: ['veneziana', 'veneziana cega', 'veneziana ventilada'] })
        expect(de('DP-01')).toEqual({ abertura: null, tipo: 'maxim-ar', folhas: null, modulos: 1, extras: [] })
        expect(de('DP-133')).toEqual({ abertura: null, tipo: 'maxim-ar', folhas: null, modulos: 'variavel', extras: ['modulação de travessa'] })
        expect(de('DP-137')).toEqual({ abertura: null, tipo: 'maxim-ar', folhas: null, modulos: 2, extras: ['perfil de modulação'] })
        expect(de('DP-41')).toEqual({ abertura: 'porta', tipo: 'correr', folhas: 2, modulos: null, extras: ['trilho de alumínio'] })
    })
    it('do dito: os extras, as folhas (ou caixilhos), os módulos e o que não tem representação', () => {
        const d = atributosDitos('Porta de correr, 3 caixilhos, com persiana e trilho embutido')
        expect({ ...d, extras: [...d.extras].sort() }).toEqual({ folhas: 3, modulos: null, extras: ['persiana', 'trilho embutido'], semRepresentacao: false, tipoForaDoMotor: false, panos: null })
        expect(atributosDitos('maxim-ar dois módulos').modulos).toBe(2)
        expect(atributosDitos('janela de correr branca, vidro comum 6 mm').extras.size).toBe(0)
    })
})

describe('O PADRÃO NA FOLHA: o que a esquadria é, escrito', () => {
    const de = (t: string, n: number | null = null) => oQueAEsquadriaE(CANDIDATOS.find((x) => x.tipologia === t)!, n)
    it('"correr, 2 folhas" e cada variação', () => {
        expect(de('DP-02')).toBe('correr, 2 folhas')
        expect(de('DP-07')).toBe('correr, 2 folhas · com persiana')
        expect(de('DP-06')).toBe('correr, 2 folhas · com bandeira · com peitoril')
        expect(de('DP-113')).toBe('abrir, 1 folha')
    })
    it('maxim-ar: o módulo pelo número que o cálculo usa (o "N" dito, ou o padrão da aba)', () => {
        // com um módulo não se escreve módulo (dono do produto, 24/11/2026, pedido 0023)
        expect(de('DP-01', 1)).toBe('maxim-ar')
        expect(de('DP-01', 2)).toBe('maxim-ar, 2 módulos')
        expect(de('DP-137', 1)).toBe('maxim-ar, 2 módulos')
        // o número de módulos que não se sabe não é escrito
        expect(de('DP-01', null)).toBe('maxim-ar')
        expect(de('DP-133', 1)).toBe('maxim-ar')
    })
    it('sem tipo no motor, nada é escrito', () => {
        expect(oQueAEsquadriaE({ descricao: 'ALGO', tipo: null, linha: null }, null)).toBeNull()
    })
})

describe('O RASTRO DOS ATRIBUTOS (dono do produto, 12/11/2026): cada atributo da escolhida, com o valor e a origem — a mesma decisão, nunca refeita', () => {
    const rastro = (texto: string, abertura: 'porta' | 'janela', candidatos = CANDIDATOS) =>
        padraoDaEsquadria(item(), abertura, [trecho(texto, abertura)], candidatos)
    const so = (texto: string, abertura: 'porta' | 'janela') => Object.fromEntries(rastro(texto, abertura).atributos.map((a) => [a.atributo, `${a.valor}/${a.origem}`]))
    it('a decisão é a de tipologiaPadrao, sempre', () => {
        for (const [texto, ab] of [['janela de correr com persiana', 'janela'], ['porta 2,50 x 2,20', 'porta'], ['janela maxim ar', 'janela'], ['janela', 'janela'], ['janela fixa', 'janela']] as const) {
            expect(rastro(texto, ab).decisao).toEqual(padrao(texto, ab))
        }
    })
    it('a persiana DITA é dita; as folhas e os outros extras são o natural', () => {
        expect(so('janela de correr com persiana', 'janela')).toEqual({
            abertura: 'janela/dito', tipo: 'correr/dito', folhas: '2/padrao_da_tipologia',
            persiana: 'com/dito', bandeira: 'sem/padrao_da_tipologia', peitoril: 'sem/padrao_da_tipologia',
        })
    })
    it('as folhas ditas são ditas (3 folhas com persiana: DP-16)', () => {
        expect(rastro('janela de correr 3 folhas com persiana', 'janela').decisao).toEqual({ tipologia: 'DP-16' })
        expect(so('janela de correr 3 folhas com persiana', 'janela').folhas).toBe('3/dito')
    })
    it('a porta sem tipo: o correr é do padrão, não dito', () => {
        expect(so('porta 2,50 x 2,20', 'porta').tipo).toBe('correr/padrao_da_tipologia')
    })
    it('maxim-ar: os MÓDULOS (não folhas) — 1 pelo natural; "1 módulo" dito é dito', () => {
        expect(so('janela maxim ar', 'janela')).toMatchObject({ tipo: 'maxim-ar/dito', modulos: '1/padrao_da_tipologia' })
        expect(so('janela maxim ar', 'janela').folhas).toBeUndefined()
        expect(so('janela maxim-ar 1 módulo', 'janela').modulos).toBe('1/dito')
    })
    it('o extra que a escolhida tem e não foi dito (a modulação do fixo, 3a) aparece como padrão da tipologia — nunca escondido', () => {
        expect(rastro('janela fixa', 'janela').decisao).toEqual({ tipologia: 'DP-143' })
        expect(so('janela fixa', 'janela')['modulação de travessa']).toBe('com/padrao_da_tipologia')
    })
    it('sem tipologia (um motivo), nenhum atributo: o rastro não afirma o que não foi decidido', () => {
        // e o que impede o item vem DITO (18/11/2026): o tipo que o motor não tem (a janela sem tipo não impede mais: é de correr, 20/11/2026)
        const fora = rastro('janela basculante', 'janela')
        expect([fora.decisao, fora.atributos, typeof fora.impedimento, fora.paraAutorizar]).toEqual([{ motivo: 'TIPO_FORA_DO_MOTOR' }, [], 'string', null])
        const lacuna = rastro('porta de giro', 'porta')
        expect(lacuna.decisao).toMatchObject({ motivo: 'LACUNA' })
        expect(lacuna.atributos).toEqual([])
    })
    it('a tipologia proposta: dita só com o código na mensagem, como está (sem caixa, nunca normalizado); fora disso, escolha_do_modelo', () => {
        expect(origemDaTipologiaProposta('DP-02', 'janela DP-02 1200 x 1000')).toBe('dito')
        expect(origemDaTipologiaProposta('DP-02', 'janela dp-02, 1200 x 1000')).toBe('dito')
        expect(origemDaTipologiaProposta('DP-02', 'DP-02')).toBe('dito')
        // o código do motor não se normaliza: DP-2 e DP-020 não são DP-02; DP-017 não é DP-17
        expect(origemDaTipologiaProposta('DP-02', 'janela DP-2 1200 x 1000')).toBe('escolha_do_modelo')
        expect(origemDaTipologiaProposta('DP-02', 'janela DP-020')).toBe('escolha_do_modelo')
        expect(origemDaTipologiaProposta('DP-17', 'janela DP-017')).toBe('escolha_do_modelo')
        // e a borda da frente: o código dentro de outro (XDP-02, 1-DP-02) não é o código dito
        expect(origemDaTipologiaProposta('DP-02', 'janela XDP-02')).toBe('escolha_do_modelo')
        expect(origemDaTipologiaProposta('DP-02', 'janela 1-DP-02')).toBe('escolha_do_modelo')
        expect(origemDaTipologiaProposta('DP-02', 'janela de correr 1200 x 1000')).toBe('escolha_do_modelo')
        // o código com caractere de expressão não quebra a busca
        expect(origemDaTipologiaProposta('DP-1(2)', 'janela DP-1(2)')).toBe('dito')
    })
    it('no log: por esquadria em ordem, o valor sem espaço/vírgula/igual/barra, e "-" quando nada foi assumido', () => {
        expect(atributosNoLog(new Map())).toBe('-')
        expect(atributosNoLog(new Map([[2, []]]))).toBe('-')
        expect(atributosNoLog(new Map([
            [2, [{ atributo: 'quantidade', valor: '1', origem: 'padrao_do_apanhado' as const }]],
            [1, [{ atributo: 'vidro', valor: ' incolor 8 mm, a=b/c; x ', origem: 'base_de_conhecimento' as const }, { atributo: 'cor', valor: 'Branco', origem: 'base_de_conhecimento' as const }]],
        ]))).toBe('e1:vidro=incolor_8_mm_a_b_c_x/base_de_conhecimento;cor=Branco/base_de_conhecimento,e2:quantidade=1/padrao_do_apanhado')
    })
})

describe('A LINHA DE PRODUTO DITA NO BLOCO DO ITEM (18/11/2026): só a linha dita, uma só; nenhuma ou duas, a lista fica como estava', () => {
    const L = (linha: string) => ({ linha })
    const LINHAS = [L('PVC WOLFF DESIGN'), L('PVC WOLFF EUROPA 60'), L('PVC WOLFF EUROPA 42')]
    const doBloco = (bloco: string) => [{ texto: '', abertura: 'janela' as const, tipos: new Set<string>(), bloco }]
    it('"Linha: Wolff PVC – Europa 60" deixa só a Europa 60', () => {
        expect(daLinhaDita(LINHAS, doBloco('- Linha: Wolff PVC – Europa 60.'))).toEqual([L('PVC WOLFF EUROPA 60')])
    })
    it('DUAS linhas ditas no mesmo bloco: não se escolhe nenhuma — a lista fica inteira', () => {
        expect(daLinhaDita(LINHAS, doBloco('Europa 60 ou Europa 42'))).toEqual(LINHAS)
    })
    it('nenhuma linha dita, ou fora de ficha (sem bloco): a lista fica inteira', () => {
        expect(daLinhaDita(LINHAS, doBloco('- Vidro: 600 mm'))).toEqual(LINHAS)
        expect(daLinhaDita(LINHAS, [{ texto: 'Europa 60', abertura: 'janela' as const, tipos: new Set<string>() }])).toEqual(LINHAS)
    })
})

describe('O QUE IMPEDE O ITEM, DITO (dono do produto, 18/11/2026, decisão 2): nenhum motivo do padrão fica sem frase', () => {
    const TIPOS = [...new Set(CANDIDATOS.map((c) => c.tipo as string))]
    const impede = (texto: string, abertura: 'porta' | 'janela' | null, candidatos = CANDIDATOS, i = item()) =>
        padraoDaEsquadria(i, abertura, abertura === null ? [] : [trecho(texto, abertura)], candidatos)
    it('dois tipos ditos: nomeia os dois e pergunta qual', () => {
        expect(impede('janela maxim ar de correr', 'janela')).toEqual({ decisao: { motivo: 'TIPOS_DITOS' }, atributos: [], impedimento: fraseDosTiposDitos(['Correr', 'Maxim-ar']), avisoTecnico: null, paraAutorizar: null })
        expect(fraseDosTiposDitos(['Correr', 'Maxim-ar'])).toBe('Para este item foram ditas duas aberturas, de correr ou maxim-ar: qual delas é?')
    })
    it('o tipo que o motor não tem: diz os tipos que ele tem', () => {
        expect(impede('janela basculante', 'janela')).toEqual({ decisao: { motivo: 'TIPO_FORA_DO_MOTOR' }, atributos: [], impedimento: fraseDoTipoForaDoMotor(TIPOS), avisoTecnico: null, paraAutorizar: null })
        expect(fraseDoTipoForaDoMotor(['Correr', 'Maxim-ar'])).toBe('O tipo de abertura dito para este item não existe no motor da empresa, que tem de correr ou maxim-ar: como ele abre?')
    })
    it('módulos ditos: as opções que existem no motor, pela descrição', () => {
        // como o vendedor lê (24/11/2026, pedido 0023): sem a linha, sem o tipo de modulação, e o sentido em aberto dito sem número
        const opcoes = ['Maxim-ar com módulos verticais', 'Maxim-ar com módulos horizontais e 02 módulos verticais']
        expect(impede('janela maxim ar 2 módulos', 'janela')).toEqual({ decisao: { motivo: 'MODULOS_DITOS' }, atributos: [], impedimento: fraseDosModulosDitos(2, opcoes), avisoTecnico: null, paraAutorizar: null })
        expect(fraseDosModulosDitos(2, ['A', 'B'])).toBe('Este item tem 2 módulos, e a divisão entre eles muda a peça: “A” ou “B”. Qual é?')
        expect(fraseDosModulosDitos(3, [])).toBe('Não encontrei esse modelo no catálogo: me descreva como ele abre e quantos módulos tem.')
    })
    it('nenhuma candidata no motor: "falta no motor", com o item e o que foi dito', () => {
        expect(impede('janela maxim ar com bandeira e veneziana', 'janela')).toEqual({ decisao: { motivo: 'SEM_CANDIDATA' }, atributos: [], impedimento: fraseDaSemCandidata('janela maxim-ar de 1 módulo', ['bandeira', 'veneziana'], 'PVC'), avisoTecnico: expect.stringContaining('sem_candidata'), paraAutorizar: null })
        expect(impede('porta de giro com persiana e veneziana', 'porta').impedimento).toBe(fraseDaSemCandidata('porta de giro de 1 folha', ['persiana', 'veneziana'], 'PVC'))
        expect(fraseDaSemCandidata('porta de giro de 1 folha', ['persiana', 'veneziana'], 'PVC')).toBe('Não encontrei porta de giro de 1 folha com persiana e veneziana no catálogo de PVC: me descreva como ele abre e quantas folhas tem.')
        expect(fraseDaSemCandidata('porta de giro de 1 folha')).toBe('Não encontrei porta de giro de 1 folha no catálogo: me descreva como ele abre e quantas folhas tem.')
        expect(fraseDaSemCandidata('porta de giro de 1 folha', [], 'alumínio')).toBe('Não encontrei porta de giro de 1 folha no catálogo de alumínio: me descreva como ele abre e quantas folhas tem.')
    })
    it('fora do limite: a medida e o limite por extenso; o lado que o arquivo não traz não é dito', () => {
        const comLimite = CANDIDATOS.filter((c) => c.tipologia !== 'DP-01' && c.tipologia !== 'DP-128').map((c) => (c.tipologia === 'DP-132' ? { ...c, alt_min_mm: 364, alt_max_mm: 1164 } : c))
        const dp132 = comLimite.filter((c) => c.tipologia === 'DP-132')
        expect(impede('janela maxim ar', 'janela', comLimite, item(700, 1200))).toEqual({ decisao: { motivo: 'LIMITES' }, atributos: [], impedimento: fraseDoForaDoLimite(item(700, 1200), dp132), avisoTecnico: null,
            paraAutorizar: { tipologia: 'DP-132', frase: fraseDoPedidoDeAutorizacao(item(700, 1200), dp132, dp132[0], alternativasQueCabem(comLimite, item(700, 1200), dp132[0])) } })
        expect(fraseDoPedidoDeAutorizacao(item(700, 1200), [{ descricao: 'X | EUROPA 60', larg_min_mm: null, larg_max_mm: null, alt_min_mm: 364, alt_max_mm: 1164 }], { descricao: 'X | EUROPA 60', larg_min_mm: null, larg_max_mm: null, alt_min_mm: 364, alt_max_mm: 1164 }))
            .toBe('A medida 700 x 1.200 mm passa do limite do motor para “X” (altura de 364 a 1.164 mm). Autoriza fabricar assim, fora do limite? Se a medida estiver errada, me mande a certa.')
        expect(fraseDoForaDoLimite(item(700, 1200), [{ descricao: 'X | EUROPA 60', larg_min_mm: null, larg_max_mm: null, alt_min_mm: 364, alt_max_mm: 1164 }])).toBe('A medida 700 x 1.200 mm passa do limite do motor para “X” (altura de 364 a 1.164 mm). Confirme a medida.')
        expect(limiteNaFrase({ larg_min_mm: 905, larg_max_mm: 1384, alt_min_mm: null, alt_max_mm: 2032 })).toBe('largura de 905 a 1.384 mm e altura máxima de 2.032 mm')
        expect(limiteNaFrase({ larg_min_mm: 500, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null })).toBe('largura mínima de 500 mm')
    })
    it('fora do limite com DUAS de um módulo (a DP-128 e a DP-132): nenhuma cabe, e a frase nomeia as duas com o limite de cada uma', () => {
        const limitadas = CANDIDATOS.filter((c) => c.tipologia !== 'DP-01').map((c) => (c.tipologia === 'DP-132' || c.tipologia === 'DP-128' ? { ...c, alt_min_mm: 364, alt_max_mm: 1164 } : c))
        const r = impede('janela maxim ar', 'janela', limitadas, item(700, 1200))
        expect(r.decisao).toEqual({ motivo: 'LIMITES' })
        expect(r.impedimento).toBe(fraseDoForaDoLimite(item(700, 1200), ['DP-132', 'DP-128'].map((t) => limitadas.find((c) => c.tipologia === t)!)))
        expect(r.impedimento?.split(' e para ')).toHaveLength(2)
        // a autorização é pedida para a PRIMEIRA do motor (a DP-132 vem antes da DP-128 na lista), e a frase nomeia a escolhida
        expect(r.paraAutorizar?.tipologia).toBe('DP-132')
        // REVISTO em 16/12/2026 (a etapa 2 com opções numeradas): a maxim-ar que cabe é a opção 1, e a autorização da escolhida é a última
        expect(r.paraAutorizar?.frase).toContain('Escolha uma opção:\n1. Maxim-ar\n2. Fabricar como “Maxim-ar (modulação travessa)”, fora do limite')
        // as duas são "Maxim-ar": o tipo de modulação só entra porque é ele que as separa; a linha de perfil e o código, nunca
        expect(r.paraAutorizar?.frase).toContain('para “Maxim-ar (modulação travessa)” (altura de 364 a 1.164 mm) e para “Maxim-ar (perfil modulação)”')
        expect(r.paraAutorizar?.frase).not.toMatch(/DP-1(28|32)|EUROPA|MÓDULO/i)
    })
    it('a falta de informação também se diz: sem abertura, a janela sem tipo, o dito sem representação', () => {
        expect(impede('1200 x 1000', null).impedimento).toBe(FRASE_SEM_ABERTURA)
        // a janela sem tipo não impede mais (20/11/2026: é de correr); a frase continua, para quando o motor não tiver o correr
        expect(impede('janela 1200 x 1000', 'janela').impedimento).toBeNull()
        expect(fraseDaJanelaSemTipo(['Correr', 'Fixo'])).toBe('Esta janela abre como: de correr ou fixa?')
        expect(impede('janela de correr motorizada', 'janela').impedimento).toBe(FRASE_DITO_SEM_REPRESENTACAO)
    })
    it('com tipologia escolhida, nenhum impedimento', () => {
        expect(impede('janela de correr', 'janela')).toMatchObject({ decisao: { tipologia: 'DP-02' }, impedimento: null })
    })
})

// ═══════════════════════════════════════════════════════════════════════════════════════════
/**
 * O TESTE REAL DO DIRCEU GONZALEZ (dono do produto, 19/11/2026): "Persiana - 1,80 x 1,40" gerou duas perguntas — "é janela ou porta?" e "como
 * abre?" — que as regras dispensam. As regras: a ALTURA É A SEGUNDA MEDIDA; a ALTURA DECIDE entre janela e porta-janela (>= 2,00 m é porta;
 * abaixo, janela) quando a descrição não diz qual é, e a palavra escrita vence; a PERSIANA É SEMPRE DE CORRER. As linhas pelo MESMO leitor da
 * conversa (`trechosDoAcumulado`), e a abertura do item NULA: é a linha que decide.
 */
describe('O CASO DO DIRCEU GONZALEZ (19/11/2026), com a PALAVRA que decide (20/11/2026: a altura de 2,00 m foi revogada) e a persiana de correr', () => {
    const lidos = (texto: string) => trechosDoAcumulado([texto], tiposDoMotor)
    const semAbertura = (texto: string, i: ItemDoLevantamento) => tipologiaPadrao(i, null, lidos(texto), CANDIDATOS)
    const FOTO = 'janela de correr 2 folhas - 1,50 x 1,20\njanela maxim ar - 0,80 x 0,60\nPOrta janela de correr - 2,20 x 2,40\nPersiana - 1,80 x 1,40\n\nDirceu Gonzalez\nGaivota - SC'

    it('"Persiana - 1,80 x 1,40": janela de correr com persiana (DP-07) — não pergunta janela ou porta, nem como abre', () => {
        expect(semAbertura('Persiana - 1,80 x 1,40', item(1800, 1400))).toEqual({ tipologia: 'DP-07' })
    })
    it('"Persiana - 2,20 x 2,40": JANELA de correr com persiana (DP-07) — sem a palavra "porta", janela, qualquer que seja a altura', () => {
        expect(semAbertura('Persiana - 2,20 x 2,40', item(2200, 2400))).toEqual({ tipologia: 'DP-07' })
        expect(semAbertura('Porta com persiana - 2,20 x 2,40', item(2200, 2400))).toEqual({ tipologia: 'DP-48' })
    })
    it('NÃO HÁ fronteira de altura: 2,00 e 1,99 sem palavra são janela', () => {
        expect(semAbertura('correr 1,50 x 2,00', item(1500, 2000))).toEqual({ tipologia: 'DP-02' })
        expect(semAbertura('correr 1,50 x 1,99', item(1500, 1990))).toEqual({ tipologia: 'DP-02' })
    })
    it('a PALAVRA vence a altura: "Porta de correr 1,80 x 1,40" é porta; "janela de correr 2,10 x 2,20" é janela', () => {
        expect(semAbertura('Porta de correr 1,80 x 1,40', item(1800, 1400))).toEqual({ tipologia: 'DP-39' })
        expect(semAbertura('janela de correr 2,10 x 2,20', item(2100, 2200))).toEqual({ tipologia: 'DP-02' })
    })
    it('a FOTO do Dirceu, linha a linha: cada item decide pela linha dele — nenhum pergunta abertura nem tipo', () => {
        const linhas = lidos(FOTO)
        expect(tipologiaPadrao(item(1500, 1200), null, linhas, CANDIDATOS)).toEqual({ tipologia: 'DP-02' })
        expect(tipologiaPadrao(item(2200, 2400), null, linhas, CANDIDATOS)).toEqual({ tipologia: 'DP-39' })
        expect(tipologiaPadrao(item(1800, 1400), null, linhas, CANDIDATOS)).toEqual({ tipologia: 'DP-07' })
    })
    it('sem palavra e SEM medida: janela, também (sem palavra, janela) — nenhuma pergunta de abertura', () => {
        expect(lidos('correr')).toEqual([expect.objectContaining({ abertura: 'janela' })])
        expect(semAbertura('correr', item(null as unknown as number, null as unknown as number))).toEqual({ tipologia: 'DP-02' })
    })
    it('a linha com DUAS medidas: janela, como toda linha sem palavra', () => {
        expect(lidos('correr 1,50 x 1,20 e 2,20 x 2,40')[0].abertura).toBe('janela')
    })
    it('"sem persiana" não é persiana: a linha não ganha o correr do apelido', () => {
        expect(lidos('janela sem persiana 1,50 x 1,20')[0].tipos.size).toBe(0)
    })
})
