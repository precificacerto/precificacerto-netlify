import { frasesDasVariaveis, textoDaObs, OBS_VAZIA } from '@/lib/atendimentos-ia/obs-do-item'

// DP-169 (pivotante), como está no motor da Wolff
const DP169 = [
    { variavel: 'LF', descricao: 'LADO DA FECHADURA', opcoes: '1 = VISTO DE DENTRO: LADO ESQUERDO; 2 = VISTO DE DENTRO: LADO DIREITO' },
    { variavel: 'MF', descricao: 'MODO DE FECHAMENTO', opcoes: '1 = FECHADURA MONOPONTO; 2 = FECHADURA MULTIPONTO; 3 = SEM FECHADURA' },
]

describe('linha OBS do item (0124)', () => {
    it('DP-169 com LF=1 e MF=2 diz o lado de abertura e a fechadura multiponto, sem códigos', () => {
        const t = textoDaObs(frasesDasVariaveis({ LF: 1, MF: 2 }, DP169), null)
        expect(t).toBe('Abertura: lado esquerdo (visto de dentro); Fechadura multiponto')
        expect(t).not.toMatch(/\bLF\b|\bMF\b/)
    })
    it('o lado direito aparece como direito', () => {
        expect(textoDaObs(frasesDasVariaveis({ LF: 2 }, DP169), null)).toBe('Abertura: lado direito (visto de dentro)')
    })
    it('item sem variáveis e sem texto: "OBS" vazia é o travessão', () => {
        expect(textoDaObs(frasesDasVariaveis({}, DP169), null)).toBe(OBS_VAZIA)
        expect(textoDaObs(frasesDasVariaveis(null, null), '  ')).toBe('—')
    })
    it('o texto livre do item vem junto, depois das variáveis', () => {
        expect(textoDaObs(frasesDasVariaveis({ MF: 2 }, DP169), 'puxador cromado quadrado')).toBe('Fechadura multiponto; puxador cromado quadrado')
    })
    it('valor sem opção no dicionário não vira texto inventado', () => {
        expect(frasesDasVariaveis({ MF: 9 }, DP169)).toEqual([])
    })
})
