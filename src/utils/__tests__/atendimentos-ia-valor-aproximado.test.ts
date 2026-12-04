import { escolherValorAproximado, fraseDoValorAproximado, tomDaCor, medidaDaDescricao, linhaDaDescricao } from '../../lib/atendimentos-ia/valor-aproximado'

const itens = [
    { codigo: 'BRA-202', descricao: 'BRAÇO MAXIM-AR 200 L-25 (PAR)', cor: null, referencia_perfil: 'BRA-202', custo: 30 },
    { codigo: 'BRA700C', descricao: 'BRAÇO MAXIM-AR 400 L-25 (PAR)', cor: 'PRETO', referencia_perfil: 'BRA-208', custo: 27.21 },
    { codigo: 'BRA700EBC', descricao: 'BRAÇO MAXIM-AR 400 L-25 (PAR)', cor: 'BRANCO', referencia_perfil: 'BRA-208', custo: 28.38 },
    { codigo: 'BRA-705', descricao: 'BRAÇO SUPREMA 700', cor: null, referencia_perfil: 'BRA-705', custo: 90 },
]
const peca = (codigoDoMotor: string, descricaoDoMotor: string, corPedida: string | null) => ({ codigoDoMotor, descricaoDoMotor, corPedida })

describe('valor aproximado (0116)', () => {
    it('BRA-211 (braço 600) usa o braço de medida mais próxima; com GRAFITE cai no tom escuro (PRETO)', () => {
        const r = escolherValorAproximado(peca('BRA-211', 'BRAÇO MAXIM-AR 600 L-25 (PAR)', 'GRAFITE PEROLIZADO'), itens)
        expect(r?.regra).toBe('mesmo_tipo')
        expect(r?.item.codigo).toBe('BRA700C')
        expect(r?.valor).toBe(27.21)
    })
    it('cor pedida PRETO escolhe o PRETO; BRANCO escolhe o BRANCO', () => {
        expect(escolherValorAproximado(peca('BRA-211', 'BRAÇO MAXIM-AR 600 L-25 (PAR)', 'PRETO'), itens)?.item.codigo).toBe('BRA700C')
        expect(escolherValorAproximado(peca('BRA-211', 'BRAÇO MAXIM-AR 600 L-25 (PAR)', 'BRANCO'), itens)?.item.codigo).toBe('BRA700EBC')
    })
    it('mesmo código em outra cor tem prioridade (regra a)', () => {
        const r = escolherValorAproximado(peca('BRA-208', 'BRAÇO MAXIM-AR 400 L-25 (PAR)', 'PRETO'), itens.filter((i) => i.codigo !== 'BRA700C'))
        expect(r?.regra).toBe('mesmo_codigo')
        expect(r?.item.codigo).toBe('BRA700EBC')
    })
    it('sem peça do mesmo tipo com preço: null (continua falta)', () => {
        expect(escolherValorAproximado(peca('CRE-100', 'CREMONA 1 PONTO', 'PRETO'), itens)).toBeNull()
        expect(escolherValorAproximado(peca('BRA-211', 'BRAÇO MAXIM-AR 600 L-25 (PAR)', 'PRETO'), itens.map((i) => ({ ...i, custo: 0 })))).toBeNull()
    })
    it('empate (mesma linha, medida e cor): fica o de MAIOR preço', () => {
        const dois = [
            { codigo: 'A1', descricao: 'BRAÇO MAXIM-AR 400 L-25 (PAR)', cor: 'PRETO', referencia_perfil: 'BRA-1', custo: 20 },
            { codigo: 'A2', descricao: 'BRAÇO MAXIM-AR 400 L-25 (PAR)', cor: 'PRETO', referencia_perfil: 'BRA-2', custo: 35 },
        ]
        expect(escolherValorAproximado(peca('BRA-9', 'BRAÇO MAXIM-AR 600 L-25 (PAR)', 'PRETO'), dois)?.item.codigo).toBe('A2')
    })
    it('frase, tom, medida e linha', () => {
        expect(fraseDoValorAproximado({ codigo: 'BRA700C', descricao: 'BRAÇO', valor: 27.21 })).toBe('VALOR APROXIMADO — usado: BRA700C BRAÇO R$ 27,21')
        expect(tomDaCor('GRAFITE PEROLIZADO')).toBe('escuro')
        expect(tomDaCor('BRANCO')).toBe('claro')
        expect(medidaDaDescricao('BRAÇO MAXIM-AR 400 L-25 (PAR)')).toBe(400)
        expect(linhaDaDescricao('BRAÇO MAXIM-AR 400 L-25 (PAR)')).toBe('L25')
    })
})
