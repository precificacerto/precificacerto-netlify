/**
 * @jest-environment node
 */
/**
 * O QUADRO DE ESQUADRIAS (dono do produto, 30/12/2026: "O agente continua sem respeitar nossas diretrizes. [...] No arquivo enviado estava descrito
 * que era PORTA INTERNA, e nós temos essa seção de portas internas. De resto, a ficha explica qual é o material, qual é a família, qual é a medida —
 * e o agente não consegue compreender."). A ficha (as linhas técnicas, sem dado pessoal):
 *
 *   P2 | PORTA INTERNA MADEIRA GIRO | 0.70X2.10
 *   P3 | PORTA JANELA ALUMÍNIO E VIDRO CORRER | 3.00X2.65
 *   J1 | JANELA ALUMÍNIO E VIDRO CORRER | 1.60x0.90/1.20
 *   J2 | JANELA ALUMÍNIO E VIDRO MAXIM-AR / FIXO | 0.60x1.70/0.40
 *
 * e a resposta do agente perguntava, para P2, entre portas de giro de ALUMÍNIO com lambri; para P3, entre dez nomes (dois repetidos), da porta interna
 * de correr ao PVC; para J2, entre maxim-ar com bandeira fixa e com bandeira maxim-ar. E o J1 saía DP-02, uma janela de PVC.
 *
 * As candidatas são as da conta, lidas de produção em 30/12/2026 (`lerFamiliasDaEmpresa`, só leitura): ALUMINIO (VEZA), PVC (Wolff) e as duas
 * famílias de porta interna (MJ e NV). O decisor recebe os trechos como a conversa os lê (`filtrarPeloAcumulado` da ficha) e a ficha como pedido.
 *
 * "Remova o bloqueio, mantenha o que já deu certo" (dono do produto, 30/12/2026): o que ainda sobra em dúvida depois dos filtros não trava o
 * levantamento — o agente assume a principal e diz qual assumiu, pelo código da ficha (`tipologiaAssumida`, `fraseDaTipologiaAssumida`).
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
import {
    codigoDaFicha, familiasDitas, fraseDaTipologiaAssumida, fraseDoPadraoQueFalta, modulosHorizontaisDaDescricao, padraoDaEsquadria, tipoDaBandeira, tipologiaAssumida, travessaDasCandidatas, type DecisaoDoPadrao,
} from '@/lib/atendimentos-ia/tipologia-padrao'
import { filtrarPeloAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { itemVazio } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import type { CandidatoDeTipologia } from '@/lib/atendimentos-ia/levantamento-da-conversa'
import daConta from './fixtures/quadro-de-esquadrias/candidatos-da-conta.json'

const candidatos = daConta as unknown as CandidatoDeTipologia[]
const P2 = 'P2 | PORTA INTERNA MADEIRA GIRO | 0.70X2.10'
const P3 = 'P3 | PORTA JANELA ALUMÍNIO E VIDRO CORRER | 3.00X2.65'
const J1 = 'J1 | JANELA ALUMÍNIO E VIDRO CORRER | 1.60x0.90/1.20'
const J2 = 'J2 | JANELA ALUMÍNIO E VIDRO MAXIM-AR / FIXO | 0.60x1.70/0.40'
const FICHA = [P2, P3, J1, J2].join('\n')

const familiaDe = (codigo: string) => [...new Set(candidatos.filter((c) => c.tipologia === codigo).map((c) => c.familia))]
const decide = (ordem: number, l: number, a: number, ficha = FICHA, cs: readonly CandidatoDeTipologia[] = candidatos) =>
    padraoDaEsquadria({ ...itemVazio(ordem), largura_mm: l, altura_mm: a }, null, filtrarPeloAcumulado(cs, [ficha]).lidos, cs, undefined, '', [ficha])
const tipologiaDe = (d: DecisaoDoPadrao) => ('tipologia' in d ? d.tipologia : null)
const codigosEmJogo = (d: DecisaoDoPadrao) => ('tipologia' in d ? [d.tipologia] : 'candidatas' in d ? d.candidatas : [])

describe('a família dita na linha da ficha (material ou categoria) restringe as candidatas', () => {
    it('"PORTA INTERNA" (e "MADEIRA") é a categoria de portas internas: nenhuma candidata de alumínio ou de PVC', () => {
        const r = decide(1, 700, 2100)
        const codigos = codigosEmJogo(r.decisao)
        expect(codigos.length).toBeGreaterThan(0)
        for (const c of codigos) expect(familiaDe(c).every((f) => f.startsWith('PORTA_INTERNA'))).toBe(true)
    })
    it('P2: a porta interna de giro, sem pergunta (o código é o mesmo nas duas famílias de porta interna)', () => {
        expect(tipologiaDe(decide(1, 700, 2100).decisao)).toBe('PI-GIRO')
    })
    it('J1 ("JANELA ALUMÍNIO E VIDRO CORRER"): nunca a DP-02 do PVC — só janelas de correr do alumínio, e a linha padrão do alumínio é a falta nomeada', () => {
        const d = decide(3, 1600, 900).decisao
        const codigos = codigosEmJogo(d)
        expect(codigos).not.toContain('DP-02')
        expect(codigos.length).toBeGreaterThan(0)
        for (const c of codigos) expect(familiaDe(c)).toEqual(['ALUMINIO'])
        // a linha da casa no alumínio não está na base de conhecimento: o motivo LINHA de sempre (11/11/2026), não uma escolha
        expect('motivo' in d && d.motivo).toBe('LINHA')
    })
    it('P3: nenhuma candidata fora do alumínio (nem a porta interna de correr, nem a de PVC), nem nos códigos nem no que se diz ao vendedor', () => {
        const r = decide(2, 3000, 2650)
        for (const c of codigosEmJogo(r.decisao)) expect(familiaDe(c)).toEqual(['ALUMINIO'])
        // os nomes que a resposta de 30/12/2026 disse: "Porta interna de correr instalada…" (PI-CORRER) e "Porta de correr 02 folhas móveis" (DP-39, PVC)
        expect(r.impedimento ?? '').not.toMatch(/porta interna de correr/i)
        expect(r.impedimento ?? '').not.toMatch(/02 folhas m[oó]veis/i)
    })
    it('familiasDitas: a categoria vence o material; "trilho de alumínio" não é o material; nada dito, null', () => {
        expect([...(familiasDitas('PORTA INTERNA MADEIRA GIRO', candidatos) ?? [])].sort()).toEqual(['PORTA_INTERNA_MJ', 'PORTA_INTERNA_NV'])
        expect([...(familiasDitas('porta de correr pvc com trilho de alumínio', candidatos) ?? [])]).toEqual(['PVC'])
        expect([...(familiasDitas('janela alumínio e vidro correr', candidatos) ?? [])]).toEqual(['ALUMINIO'])
        expect(familiasDitas('janela de correr 1,50 x 1,20', candidatos)).toBeNull()
        // o material que a conta não tem não restringe nada (a regra de antes)
        expect(familiasDitas('porta de aço', candidatos)).toBeNull()
        // dois materiais na mesma linha se contradizem: nada se restringe
        expect(familiasDitas('janela de correr alumínio ou pvc', candidatos)).toBeNull()
        // o material dito que a conta não tem (sem PVC) não restringe nada
        expect(familiasDitas('janela de correr pvc', candidatos.filter((c) => c.familia !== 'PVC'))).toBeNull()
    })
    it('a falta nomeada diz o catálogo da família dita', () => {
        const ficha = 'J9 | JANELA ALUMÍNIO MAXIM-AR COM PERSIANA | 0.60x0.60'
        const r = decide(9, 600, 600, ficha)
        expect(r.impedimento ?? '').toContain('no catálogo de alumínio')
    })
})

describe('a bandeira dita (fixa) e a quantidade natural (um módulo) escolhem o maxim-ar', () => {
    it('J2 ("MAXIM-AR / FIXO"): o fixo é a bandeira FIXA — nunca a de bandeira maxim-ar', () => {
        const codigos = codigosEmJogo(decide(4, 600, 1700).decisao)
        expect(codigos.length).toBeGreaterThan(0)
        for (const c of codigos) expect(candidatos.find((x) => x.tipologia === c)?.descricao).not.toMatch(/BANDEIRA MAXIM/i)
    })
    it('J2: o maxim-ar de um módulo com bandeira fixa da Linha 30, que comporta 600 x 1.700', () => {
        expect(tipologiaDe(decide(4, 600, 1700).decisao)).toBe('MAXL-30-200')
    })
    it('a bandeira que a descrição não diz de que tipo é fica (só sai a que contradiz)', () => {
        expect(tipoDaBandeira('MAXIM-AR 01 MÓDULO COM BANDEIRA - LINHA X')).toBeNull()
        // a do motor sem o tipo da bandeira, no lugar da MAXL-30-200: ela é a de um módulo, e fica
        const semTipo = { ...candidatos.find((c) => c.tipologia === 'MAXL-30-200')!, tipologia: 'MAXL-X', descricao: 'MAXIM-AR 01 MÓDULO COM BANDEIRA - LINHA 30' }
        const cs = [...candidatos.filter((c) => c.tipologia !== 'MAXL-30-200'), semTipo]
        expect(tipologiaDe(decide(4, 600, 1700, FICHA, cs).decisao)).toBe('MAXL-X')
    })
    it('um módulo é o natural: sem limite que desempate, a de "01 módulo" vence as de "N" módulos', () => {
        expect(modulosHorizontaisDaDescricao('MAXIM-AR "N" MÓDULOS COM BANDEIRA FIXA - LINHA ROMANA')).toBe('variavel')
        expect(modulosHorizontaisDaDescricao('MAXIM-AR 01 MÓDULO COM BANDEIRA FIXA - LINHA 30')).toBe(1)
        expect(modulosHorizontaisDaDescricao('FIXO 01 MÓDULO NA HORIZONTAL 03 NA VERTICAL')).toBe(1)
        const semLimite = candidatos.map((c) => (c.tipologia === 'MAXL-30-200' ? { ...c, larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null } : c))
        expect(tipologiaDe(decide(4, 600, 1700, FICHA, semLimite).decisao)).toBe('MAXL-30-200')
    })
})

describe('a medida e o par sem/com travessa escolhem a porta de correr de 3,00 x 2,65', () => {
    it('P3: só ficam as que comportam a medida; entre PC200 e PC200CT (a mesma descrição), a sem travessa', () => {
        expect(tipologiaDe(decide(2, 3000, 2650).decisao)).toBe('PC200')
    })
    it('"E VIDRO" na porta de correr não escolhe a da Linha 30 só porque o nome dela diz "para vidro": entre as que comportam 1,80 x 2,10, a dúvida fica', () => {
        const ficha = 'P8 | PORTA ALUMÍNIO E VIDRO CORRER | 1.80X2.10'
        const d = decide(8, 1800, 2100, ficha).decisao
        expect(codigosEmJogo(d)).toContain('L-30-PCVI2F')
        expect(codigosEmJogo(d)).toContain('RO80-PC201')
    })
        it('o par sem o ST (PC200 e PC200CT) é o par sem/com travessa; o código cru fica como está', () => {
        expect(travessaDasCandidatas(['PC200', 'PC200CT'], candidatos)).toEqual({ st: 'PC200', ct: ['PC200CT'] })
        // descrições diferentes não são par
        expect(travessaDasCandidatas(['PC200', 'PC200VZ'], candidatos)).toBeNull()
    })
})

describe('a pergunta que ainda sobrar nomeia só as candidatas que sobraram, uma vez cada', () => {
    it('a porta de giro de alumínio sem fechamento dito: as descrições da frase são as das candidatas (nada a mais)', () => {
        const ficha = 'P5 | PORTA ALUMÍNIO GIRO | 0.80X2.10'
        const r = decide(5, 800, 2100, ficha)
        if (!('motivo' in r.decisao) || r.decisao.motivo !== 'SEM_NATURAL') throw new Error(`era SEM_NATURAL: ${JSON.stringify(r.decisao)}`)
        expect(r.decisao.descricoes).toHaveLength(r.decisao.candidatas.length)
        expect(fraseDoPadraoQueFalta(r.decisao)).not.toContain('para vidro e lambri')
    })
    it('o mesmo nome sai uma vez só na frase (a resposta de 30/12/2026 dizia "LINHA 45 (EURODOOR)" e "kit de guarnição" duas vezes)', () => {
        const nome = 'Porta 02 folhas de correr — LINHA 45 (EURODOOR)'
        const frase = fraseDoPadraoQueFalta({ motivo: 'SEM_NATURAL', atributos: ['descrição'], candidatas: ['PC200', 'PC200CT'], descricoes: [nome, nome] }) as string
        expect(frase.split(`“${nome}”`)).toHaveLength(2)
    })
})

describe('a dúvida que sobra não trava: a principal é assumida e dita pelo código da ficha', () => {
    const sobra: DecisaoDoPadrao = { motivo: 'SEM_NATURAL', atributos: ['descrição'], candidatas: ['L30-PG104CL', 'L30-PG102CL', 'L30-PG103CL'], descricoes: [] }
    it('a principal: a que comporta a medida, a linha mais baixa, menos qualificadores, o menor código', () => {
        expect(tipologiaAssumida(sobra, candidatos, { largura_mm: 800, altura_mm: 2100 })?.tipologia).toBe('L30-PG102CL')
    })
    it('as duas comportam: a linha de menor número (a Romana é a Linha 32, a Eurodoor a 45), mesmo com o código maior', () => {
        const d: DecisaoDoPadrao = { motivo: 'SEM_NATURAL', atributos: ['descrição'], candidatas: ['PC200', 'RO80-PC201'], descricoes: [] }
        expect(tipologiaAssumida(d, candidatos, { largura_mm: 1800, altura_mm: 2100 })?.tipologia).toBe('RO80-PC201')
    })
        it('a que não comporta a medida não é a principal quando outra comporta', () => {
        const d: DecisaoDoPadrao = { motivo: 'SEM_NATURAL', atributos: ['folhas'], candidatas: ['L-30-PCVI', 'PC200'], descricoes: [] }
        expect(tipologiaAssumida(d, candidatos, { largura_mm: 3000, altura_mm: 2650 })?.tipologia).toBe('PC200')
    })
    it('outro motivo não é assumido (a linha da base de conhecimento, a série, o limite continuam como eram)', () => {
        expect(tipologiaAssumida({ motivo: 'LINHA', candidatas: ['PC200', 'RO60-PC201'], linhas: ['a', 'b'] }, candidatos, { largura_mm: 1000, altura_mm: 2000 })).toBeNull()
        expect(tipologiaAssumida({ motivo: 'LIMITES' }, candidatos, { largura_mm: 1000, altura_mm: 2000 })).toBeNull()
    })
    it('a frase diz o código da ficha e o nome, sem listar o catálogo', () => {
        expect(codigoDaFicha(P3)).toBe('P3')
        expect(codigoDaFicha('Janela de correr 1,50 x 1,20')).toBeNull()
        expect(fraseDaTipologiaAssumida('P3', 'Porta 02 folhas de correr')).toBe('P3: assumi “Porta 02 folhas de correr”; se for outra, me diga.')
    })
})
