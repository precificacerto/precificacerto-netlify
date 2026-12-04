/**
 * 0120 (03/12/2026) — a figura por SEMÂNTICA serve a qualquer família e fornecedor, incluindo a TELA: a descrição que diz a mesma coisa leva a mesma figura.
 */
import { escolherDesenho, vidrosETelasDaDescricao, type DesenhoDoCatalogo } from '@/lib/atendimentos-ia/desenho-do-catalogo'

const L = (codigo: string, descricao: string, caminho: string, grupo: string): DesenhoDoCatalogo =>
    ({ fonte: 'principal', grupo, codigo, descricao, condicao: null, caminho_no_storage: caminho })
// as descrições como estão no catálogo de produção (lidas em 03/12/2026)
const CAT = [
    L('DP-12', 'JANELA DE CORRER 03 FOLHAS MÓVEIS | 02 VIDROS - 01 TELA | EUROPA 42', 'dp-12.png', 'PVC'),
    L('DP-17', 'JANELA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | 02 VIDROS - 01 TELA | EUROPA 42', 'dp-17.png', 'PVC'),
    L('DP-018', 'JANELA DE CORRER 03 FOLHAS MÓVEIS | 02 VIDROS - 01 TELA | PEITORIL FIXO | EUROPA 42', 'dp-018.png', 'PVC'),
    L('DP-28', 'JANELA DE CORRER 04 FOLHAS MÓVEIS | 03 VIDROS - 01 TELA | EUROPA 42', 'dp-28.png', 'PVC'),
    L('DP-32', 'JANELA DE CORRER 06 FOLHAS MÓVEIS | 04 VIDROS - 02 TELAS | EUROPA 42', 'dp-32.png', 'PVC'),
    L('DP-88', 'PORTA DE CORRER 04 FOLHAS MÓVEIS | 03 VIDROS - 01 TELA | EUROPA 42', 'dp-88.png', 'PVC'),
    L('DP-60', 'PORTA DE CORRER 03 FOLHAS MÓVEIS |  02 VIDROS - 01 TELA | EUROPA 42', 'dp-60.png', 'PVC'),
    L('RO80-JCT202', 'JANELA 02 FOLHAS DE CORRER + 01 DE CORRER PARA TELA - ROMANA 80', 'ro80-jct202.png', 'Alumínio'),
    L('BL65-PCTS304', 'PORTA 03 FOLHAS DE CORRER SEM TRAVESSA, + 01 PARA TELA - BELÍSSIMA 65', 'bl65-pcts304.png', 'Alumínio'),
]
const item = (tipologia: string, descricao: string, familia: string | null = null) => ({ tipologia, descricao, familia, valores: {} })

describe('1b. vidros + telas: as duas escritas da mesma forma', () => {
    it('"02 FOLHAS DE CORRER + 01 PARA TELA" = "03 FOLHAS MÓVEIS | 02 VIDROS - 01 TELA" = 2 vidros + 1 tela; "06 FOLHAS | 04 VIDROS - 02 TELAS" = 4 + 2', () => {
        expect(vidrosETelasDaDescricao('JANELA 02 FOLHAS DE CORRER + 01 DE CORRER PARA TELA - ROMANA 80')).toEqual({ vidros: 2, telas: 1 })
        expect(vidrosETelasDaDescricao('JANELA DE CORRER 03 FOLHAS MÓVEIS | 02 VIDROS - 01 TELA | EUROPA 42')).toEqual({ vidros: 2, telas: 1 })
        expect(vidrosETelasDaDescricao('PORTA 03 FOLHAS DE CORRER + 01 PARA TELA')).toEqual({ vidros: 3, telas: 1 })
        expect(vidrosETelasDaDescricao('JANELA DE CORRER 06 FOLHAS MÓVEIS | 04 VIDROS - 02 TELAS | EUROPA 42')).toEqual({ vidros: 4, telas: 2 })
        expect(vidrosETelasDaDescricao('JANELA 02 FOLHAS DE CORRER - LINHA X')).toEqual({ vidros: 2, telas: 0 })
    })
})

describe('2. a figura por semântica, de fornecedor novo', () => {
    it('(i) "JANELA 02 FOLHAS DE CORRER + 01 DE CORRER PARA TELA - FORNECEDOR NOVO" = 2 vidros + tela (a do DP-12 no PVC, a da RO80-JCT202 no alumínio)', () => {
        const d = 'JANELA 02 FOLHAS DE CORRER + 01 DE CORRER PARA TELA - FORNECEDOR NOVO'
        expect(escolherDesenho(item('NOVO-1', d, 'PVC'), CAT)).toMatchObject({ degrau: 'aproximado_pvc', codigo: 'DP-12', caminho: 'dp-12.png' })
        expect(escolherDesenho(item('NOVO-1', d, 'ALUMINIO'), CAT)).toMatchObject({ degrau: 'aproximado_pvc', codigo: 'RO80-JCT202', caminho: 'ro80-jct202.png' })
    })
    it('(ii) a mesma descrição COM PERSIANA pega a do DP-17', () => {
        expect(escolherDesenho(item('NOVO-2', 'JANELA 02 FOLHAS DE CORRER + 01 DE CORRER PARA TELA COM PERSIANA - FORNECEDOR NOVO', 'ALUMINIO'), CAT)).toMatchObject({ codigo: 'DP-17' })
    })
    it('(iii) "PORTA 03 FOLHAS DE CORRER + 01 PARA TELA" pega a de 3 vidros + tela (DP-88 no PVC, BL65-PCTS304 no alumínio)', () => {
        const d = 'PORTA 03 FOLHAS DE CORRER + 01 PARA TELA - FORNECEDOR NOVO'
        expect(escolherDesenho(item('NOVO-3', d, 'PVC'), CAT)).toMatchObject({ codigo: 'DP-88' })
        expect(escolherDesenho(item('NOVO-3', d, 'ALUMINIO'), CAT)).toMatchObject({ codigo: 'BL65-PCTS304' })
    })
    it('(iv) a janela de correr de 2 folhas SEM tela nunca pega figura com tela; a figura sem tela, quando existe, é a dela', () => {
        const d = 'JANELA 02 FOLHAS DE CORRER - FORNECEDOR NOVO'
        expect(escolherDesenho(item('NOVO-4', d, 'ALUMINIO'), CAT)).toMatchObject({ motivo: 'SEM_CANDIDATA' })
        const semTela = L('DP-02', 'JANELA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 42', 'dp-02.png', 'PVC')
        expect(escolherDesenho(item('NOVO-4', d, 'ALUMINIO'), [...CAT, semTela])).toMatchObject({ codigo: 'DP-02' })
        // e o inverso: com tela não pega a figura sem tela
        expect(escolherDesenho(item('NOVO-5', 'JANELA 02 FOLHAS DE CORRER + 01 PARA TELA', 'PVC'), [semTela])).toMatchObject({ motivo: 'SEM_CANDIDATA' })
    })
    it('(v) as escolhas por código e por variável não mudam', () => {
        const porCodigo = escolherDesenho(item('RO80-JCT202', 'JANELA 02 FOLHAS DE CORRER + 01 DE CORRER PARA TELA - ROMANA 80', 'ALUMINIO'), CAT)
        expect(porCodigo).toEqual({ caminho: 'ro80-jct202.png', degrau: 'principal', condicao: null })
        const porVariavel: DesenhoDoCatalogo = { fonte: 'por_variavel', grupo: 'PVC', codigo: 'DP-12', descricao: null, condicao: '(HI=1)', caminho_no_storage: 'dp-12-hi1.png' }
        expect(escolherDesenho({ tipologia: 'DP-12', descricao: 'x', familia: 'PVC', valores: { HI: 1 } }, [...CAT, porVariavel])).toEqual({ caminho: 'dp-12-hi1.png', degrau: 'por_variavel', condicao: '(HI=1)' })
    })
})
