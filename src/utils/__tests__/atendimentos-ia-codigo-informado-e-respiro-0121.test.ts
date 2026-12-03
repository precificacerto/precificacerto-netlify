/**
 * 0121 (PO, 03/12/2026): o código da tipologia informado vale; os qualificadores (TELA, LAMBRI, TRILHO EMBUTIDO…) decidem a escolha pela descrição;
 * o respiro junta as mensagens em lote. Docs: docs/regras-do-agente/*.md. O texto abaixo é a mensagem real de 03/12 16:20:26 UTC.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: {} }))
import { filtrarPeloAcumulado, qualificadoresServem } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { origemDaTipologiaProposta } from '@/lib/atendimentos-ia/tipologia-padrao'
import { RAJADA } from '@/lib/atendimentos-ia/conversa-gravada'

const TABELA = [
    '1\tDP-69 porta de correr 3 folhas com persiana (2 vidros + 1 tela)\t2150\t2200\t1\tTemperado incolor 6 mm',
    '2\tDP-142 fixo, 1 módulo\t500\t2200\t2\tTemperado incolor 6 mm',
    '3\tDP-169 porta pivotante 1 folha, lambri\t1100\t2200\t1\t— (lambri)',
    '4\tDP-88 porta de correr 4 folhas (3 vidros + 1 tela)\t2400\t2200\t1\tTemperado incolor 8 mm',
    '5\tDP-88 porta de correr 4 folhas (3 vidros + 1 tela)\t2500\t2200\t1\tTemperado incolor 8 mm',
    '6\tDP-142 fixo, 1 módulo\t1700\t2200\t1\tTemperado incolor 8 mm',
    '7\tDP-12 janela de correr 3 folhas (2 vidros + 1 tela)\t2000\t1000\t1\tTemperado incolor 6 mm',
    '8\tDP-100 porta de correr 6 folhas (4 vidros + 2 telas, trilho embutido)\t5200\t2200\t1\tTemperado incolor 8 mm',
    '9\tDP-153 porta de giro 1 folha, lambri\t800\t2100\t1\t— (lambri)',
    '10\tDP-12 janela de correr 3 folhas (2 vidros + 1 tela)\t1500\t1000\t1\tTemperado incolor 6 mm',
    '11\tDP-12 janela de correr 3 folhas (2 vidros + 1 tela)\t1000\t1200\t2\tTemperado incolor 6 mm',
    '12\tDP-01 maxim-ar, 1 módulo\t600\t600\t2\tMini-boreal 4 mm comum',
    '13\tDP-17 janela de correr 3 folhas com persiana (2 vidros + 1 tela)\t1800\t1200\t2\tTemperado incolor 6 mm',
]
const MENSAGEM = ['Item\tTipologia\tLargura\tAltura\tQtd\tVidro', ...TABELA].join('\n')
const CODIGOS = ['DP-69', 'DP-142', 'DP-169', 'DP-88', 'DP-88', 'DP-142', 'DP-12', 'DP-100', 'DP-153', 'DP-12', 'DP-12', 'DP-01', 'DP-17']

/** As descrições do motor PVC (medidas em produção em 03/12/2026). */
const D: Array<{ tipologia: string; descricao: string; tipo: string }> = [
    ['DP-01', 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS E 01 MÓDULO VERTICAL | DESIGN', 'Maxim-ar'],
    ['DP-09', 'JANELA DE CORRER 03 FOLHAS MÓVEIS | EUROPA 42', 'Correr'],
    ['DP-100', 'PORTA DE CORRER 06 FOLHAS MÓVEIS | 04 VIDROS - 02 TELAS | TRILHO PVC EMBUTIDO | EUROPA 42', 'Correr'],
    ['DP-12', 'JANELA DE CORRER 03 FOLHAS MÓVEIS | 02 VIDROS - 01 TELA | EUROPA 42', 'Correr'],
    ['DP-128', 'MAXIM-AR COM "N" MÓDULOS HORIZONTAIS E 01 MÓDULO VERTICAL | PERFIL MODULAÇÃO | EUROPA 60', 'Maxim-ar'],
    ['DP-151', 'PORTA DE GIRO 01 FOLHA | VIDRO | EUROPA 60', 'Giro / Abrir'],
    ['DP-153', 'PORTA DE GIRO 01 FOLHA | LAMBRI | EUROPA 60', 'Giro / Abrir'],
    ['DP-16', 'JANELA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | EUROPA 42', 'Correr'],
    ['DP-168', 'PORTA DE GIRO PIVOTANTE 01 FOLHA | VIDRO | EUROPA 60', 'Pivotante'],
    ['DP-169', 'PORTA DE GIRO PIVOTANTE 01 FOLHA | LAMBRI | EUROPA 60', 'Pivotante'],
    ['DP-17', 'JANELA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | 02 VIDROS - 01 TELA | EUROPA 42', 'Correr'],
    ['DP-69', 'PORTA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | 02 VIDROS - 01 TELA | EUROPA 42', 'Correr'],
    ['DP-72', 'PORTA DE CORRER 04 FOLHAS MÓVEIS | EUROPA 42', 'Correr'],
    ['DP-88', 'PORTA DE CORRER 04 FOLHAS MÓVEIS | 03 VIDROS - 01 TELA | EUROPA 42', 'Correr'],
    ['DP-90', 'PORTA DE CORRER 06 FOLHAS MÓVEIS | FECHAMENTO CENTRAL | EUROPA 42', 'Correr'],
    ['DP-142', 'FIXO 01 MÓDULO | EUROPA 60', 'Fixo'],
].map(([tipologia, descricao, tipo]) => ({ tipologia, descricao, tipo }))

const quaisServem = (linha: string) => filtrarPeloAcumulado(D, [linha]).candidatos.map((c) => c.tipologia).sort()

describe('(0121) o código informado vale: a mensagem real de 16:20:26 tem 13 linhas, e todos os 13 códigos são DITOS', () => {
    it('as 13 linhas, os 13 códigos exatos, e cada um é "dito" — nunca escolha do modelo', () => {
        const linhas = MENSAGEM.split('\n').slice(1)
        expect(linhas).toHaveLength(13)
        expect(linhas.map((l) => /\bDP-\d+\b/.exec(l)?.[0])).toEqual(CODIGOS)
        for (const c of CODIGOS) expect(origemDaTipologiaProposta(c, MENSAGEM)).toBe('dito')
        // o par que o modelo trocou no 39 NÃO é dito: DP-168 não está escrito (DP-169 está) — "DP-16" não casa dentro de "DP-169"
        for (const trocado of ['DP-168', 'DP-72', 'DP-09', 'DP-90', 'DP-151', 'DP-128', 'DP-16']) expect(origemDaTipologiaProposta(trocado, MENSAGEM)).toBe('escolha_do_modelo')
    })
    it('cada linha da tabela, lida pela descrição, mantém o código informado entre as candidatas — e as trocadas do 39 saem', () => {
        TABELA.forEach((linha, k) => {
            const ficam = quaisServem(linha)
            expect(ficam).toContain(CODIGOS[k])
        })
        expect(quaisServem(TABELA[2])).not.toContain('DP-168')
        expect(quaisServem(TABELA[3])).not.toContain('DP-72')
        expect(quaisServem(TABELA[6])).not.toContain('DP-09')
        expect(quaisServem(TABELA[7])).not.toContain('DP-90')
        expect(quaisServem(TABELA[8])).not.toContain('DP-151')
        expect(quaisServem(TABELA[12])).not.toContain('DP-16')
    })
})

describe('(0121) os qualificadores decidem a escolha pela descrição', () => {
    it('"janela de correr 3 folhas (2 vidros + 1 tela)", sem código, vira DP-12 — nunca a de 3 vidros (DP-09) nem a com persiana', () => {
        expect(quaisServem('janela de correr 3 folhas (2 vidros + 1 tela) 2000 x 1000')).toEqual(['DP-12'])
    })
    it('"porta pivotante 1 folha, lambri", sem código, vira DP-169 (sem vidro) — nunca a de vidro (DP-168)', () => {
        expect(quaisServem('porta pivotante 1 folha, lambri 1100 x 2200')).toEqual(['DP-169'])
    })
    it('"porta de correr 4 folhas (3 vidros + 1 tela)" é a DP-88; "6 folhas (4 vidros + 2 telas, trilho embutido)" é a DP-100; "design" é a DP-01', () => {
        expect(quaisServem('porta de correr 4 folhas (3 vidros + 1 tela) 2400 x 2200')).toEqual(['DP-88'])
        expect(quaisServem('porta de correr 6 folhas (4 vidros + 2 telas, trilho embutido) 5200 x 2200')).toEqual(['DP-100'])
        expect(quaisServem('maxim-ar design 600 x 600')).toEqual(['DP-01'])
    })
    it('com persiana dita, a persiana vale: "janela de correr 3 folhas com persiana (2 vidros + 1 tela)" é a DP-17', () => {
        expect(quaisServem('janela de correr 3 folhas com persiana (2 vidros + 1 tela) 1800 x 1200')).toEqual(['DP-17'])
    })
    it('o qualificador que o vendedor não disse não exclui ninguém, "sem tela" não pede tela, e a descrição ausente não exclui', () => {
        expect(qualificadoresServem('JANELA DE CORRER 03 FOLHAS MÓVEIS | EUROPA 42', 'janela de correr 3 folhas')).toBe(true)
        expect(qualificadoresServem('JANELA DE CORRER 03 FOLHAS MÓVEIS | EUROPA 42', 'janela de correr 3 folhas sem tela')).toBe(true)
        expect(qualificadoresServem('JANELA DE CORRER 03 FOLHAS MÓVEIS | EUROPA 42', 'janela de correr com tela')).toBe(false)
        expect(qualificadoresServem(null, 'janela com tela e lambri')).toBe(true)
    })
})

describe('(0121) o respiro: 20 s sem mensagem nova do mesmo remetente fecham o lote; teto de 2 minutos', () => {
    it('os números da regra, para toda mensagem (texto, foto, PDF, áudio)', () => {
        expect(RAJADA.esperaMs).toBe(20_000)
        expect(RAJADA.gapMs).toBe(20_000)
        expect(RAJADA.tetoMs).toBe(120_000)
    })
})
