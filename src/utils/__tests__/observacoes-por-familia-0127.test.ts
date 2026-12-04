import { linhasDasObservacoes, linhasDosPrazosDaFamilia, MARCA_DOS_PRAZOS, type CamposDasObservacoes } from '@/lib/atendimentos-ia/campos-das-observacoes'

const campos: CamposDasObservacoes = {
    prazosAbertura: 'abertura antiga', validadeDias: 7, exclusoes: ['exclusão antiga'], pagamento: [],
    prazos: [
        { grupo: 'PVC', acabamento: 'Branco', dias: 45 }, { grupo: 'PVC', acabamento: 'Laminado total (interno e externo)', dias: 60 },
        { grupo: 'Alumínio', acabamento: 'Cores padrão', dias: 45 }, { grupo: 'Alumínio', acabamento: 'Cores especiais', dias: 90 },
    ],
}
const texto = ['**PRAZO DE ENTREGA**', MARCA_DOS_PRAZOS, '**VALIDADE**', 'Proposta válida por 7 dias.'].join('\n')

describe('0127 — prazos só da família do orçamento', () => {
    it('PVC mostra só os prazos do PVC, em lista', () => {
        expect(linhasDosPrazosDaFamilia(campos, ['PVC'])).toEqual(['**PVC**', '- Branco: 45 dias', '- Laminado total (interno e externo): 60 dias'])
    })
    it('ALUMINIO (sem acento, caixa alta) casa o grupo "Alumínio"', () => {
        expect(linhasDosPrazosDaFamilia(campos, ['ALUMINIO'])).toEqual(['**Alumínio**', '- Cores padrão: 45 dias', '- Cores especiais: 90 dias'])
    })
    it('o texto com a marca vale como o bloco inteiro, na ordem, sem os campos antigos', () => {
        const l = linhasDasObservacoes(campos, { textoLivre: texto, familias: ['PVC'] })
        expect(l).toEqual(['**PRAZO DE ENTREGA**', '**PVC**', '- Branco: 45 dias', '- Laminado total (interno e externo): 60 dias', '**VALIDADE**', 'Proposta válida por 7 dias.'])
        expect(l.join('\n')).not.toContain('Alumínio')
        expect(l.join('\n')).not.toContain('exclusão antiga')
    })
    it('sem a marca, o comportamento de antes (todos os prazos)', () => {
        expect(linhasDasObservacoes(campos, { textoLivre: null, familias: ['PVC'] }).join('\n')).toContain('Alumínio')
    })
})
