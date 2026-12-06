import { readFileSync } from 'fs'
import { medidaPadraoDoItemGravado } from '@/lib/atendimentos-ia/porta-interna-padrao'

const revenda = () => [{ familia: 'PORTA_INTERNA_MJ', formato: 'REVENDA' }]
const item = (o: Partial<{ tipologia: string | null; largura_mm: number | null; altura_mm: number | null; obs: string | null; familia: string | null }> = {}): { tipologia: string | null; largura_mm: number | null; altura_mm: number | null; obs: string | null; familia: string | null } =>
    ({ tipologia: 'PI-GIRO', largura_mm: null, altura_mm: null, obs: null, familia: 'PORTA_INTERNA_MJ', ...o })

describe('medida padrão da porta interna num item já gravado ("Atualize o levantamento N")', () => {
    it('sem medida nenhuma: 800 x 2100 com a obs', () => {
        expect(medidaPadraoDoItemGravado(item(), revenda)).toEqual({ largura_mm: 800, altura_mm: 2100, obs: 'medida padrão (confirmar na medição)', ladosPreenchidos: ['largura_mm', 'altura_mm'] })
    })
    it('o lado que o vendedor disse fica; só o outro recebe o padrão', () => {
        expect(medidaPadraoDoItemGravado(item({ largura_mm: 900 }), revenda)).toMatchObject({ largura_mm: 900, altura_mm: 2100, ladosPreenchidos: ['altura_mm'] })
    })
    it('a obs que já existe é mantida, sem duplicar o texto', () => {
        expect(medidaPadraoDoItemGravado(item({ obs: 'sala' }), revenda)?.obs).toBe('sala · medida padrão (confirmar na medição)')
        expect(medidaPadraoDoItemGravado(item({ obs: 'medida padrão (confirmar na medição)' }), revenda)?.obs).toBe('medida padrão (confirmar na medição)')
    })
    it('não mexe em item completo, em tipologia que não é PI- nem em formato produzido', () => {
        expect(medidaPadraoDoItemGravado(item({ largura_mm: 800, altura_mm: 2100 }), revenda)).toBeNull()
        expect(medidaPadraoDoItemGravado(item({ tipologia: 'JANELA-2F' }), revenda)).toBeNull()
        expect(medidaPadraoDoItemGravado(item(), () => [{ familia: 'PORTA_INTERNA_MJ', formato: 'PRODUZIDO' }])).toBeNull()
        expect(medidaPadraoDoItemGravado(item({ tipologia: null }), revenda)).toBeNull()
    })
    it('a conversa aplica o padrão ANTES de calcular as pendências no "Atualize" (o ponto que falhou no levantamento 39)', () => {
        const fonte = readFileSync('src/lib/atendimentos-ia/conversa-da-ia.ts', 'utf8')
        const a = fonte.indexOf('medidaPadraoDoItemGravado(it, doCodigo)')
        const b = fonte.indexOf('const faltam = pendenciasDoLevantamento(itens, definicao, doCodigo', a)
        expect(a).toBeGreaterThan(0)
        expect(b).toBeGreaterThan(a)
    })
})
