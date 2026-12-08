/**
 * @jest-environment node
 *
 * O DICIONARIO DO AGENTE (pedido 0060): a normalizacao (a MESMA do banco), a procura (empresa antes do geral, so as ativas, igual ou nada), o corpo
 * de criar.
 */
import { lerCorpoDoDicionario, normalizarExpressao, procurarNoDicionario, dicionarioTemLinhas, type LinhaDoDicionario } from '@/utils/atendimentos-ia-dicionario'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const linha = (o: Partial<LinhaDoDicionario> & { expressao: string; referencia: string }): LinhaDoDicionario => ({
    id: `l-${o.expressao}-${o.tenant_id ?? 'geral'}`, tenant_id: null, tipo: 'VIDRO', expressao_normalizada: normalizarExpressao(o.expressao), ativo: true, ...o,
})

describe('a normalizacao é a do banco (orcamentista_normalizar_expressao)', () => {
    it.each([
        ['  Incolor   6 MM ', 'incolor 6 mm'], ['Mini-Boreal Áéçãõ', 'mini-boreal aecao'], ['JANELA DE CORRER 2 FOLHAS Ç', 'janela de correr 2 folhas c'], ['Fumê 6', 'fume 6'], ['\tLaminado\n4+4', 'laminado 4+4'],
    ])('“%s” → “%s”', (entrada, esperado) => expect(normalizarExpressao(entrada)).toBe(esperado))
})

describe('procurarNoDicionario', () => {
    const linhas = [
        linha({ expressao: 'Incolor 6 mm', referencia: 'VFIN06' }),
        linha({ expressao: 'incolor 6 mm', referencia: 'VTIN06', tenant_id: A }),
        linha({ expressao: 'Mini boreal 4', referencia: 'VBO04' }),
        linha({ expressao: 'laminado 4+4', referencia: 'VLIN4+4', ativo: false }),
        linha({ expressao: 'branco', referencia: 'BRANCO', tipo: 'COR' }),
    ]
    it('acha sem olhar acento, caixa nem espaço de sobra, e diz de onde veio', () => {
        expect(procurarNoDicionario('VIDRO', '  MINI   BOREAL 4 ', linhas, B)).toEqual({ referencia: 'VBO04', escopo: 'geral', expressao: 'Mini boreal 4' })
    })
    it('a da EMPRESA vence a geral — e só para a empresa dela (a B vê o geral)', () => {
        expect(procurarNoDicionario('VIDRO', 'incolor 6 mm', linhas, A)).toMatchObject({ referencia: 'VTIN06', escopo: 'empresa' })
        expect(procurarNoDicionario('VIDRO', 'incolor 6 mm', linhas, B)).toMatchObject({ referencia: 'VFIN06', escopo: 'geral' })
        expect(procurarNoDicionario('VIDRO', 'incolor 6 mm', linhas, null)).toMatchObject({ referencia: 'VFIN06', escopo: 'geral' })
    })
    it('a desativada não vale; o tipo é o do pedido; igual ou nada (nunca o parecido)', () => {
        expect(procurarNoDicionario('VIDRO', 'laminado 4+4', linhas, A)).toBeNull()
        expect(procurarNoDicionario('VIDRO', 'branco', linhas, A)).toBeNull()
        expect(procurarNoDicionario('COR', 'branco', linhas, A)).toMatchObject({ referencia: 'BRANCO' })
        expect(procurarNoDicionario('VIDRO', 'mini boreal', linhas, A)).toBeNull()
        expect(procurarNoDicionario('VIDRO', 'vidro 4mm', linhas, A)).toBeNull()
        expect(procurarNoDicionario('VIDRO', '   ', linhas, A)).toBeNull()
        expect(procurarNoDicionario('VIDRO', undefined, linhas, A)).toBeNull()
    })
    it('"tem linhas" olha só o ativo do geral ou da própria empresa: sem dicionário o agente segue como antes', () => {
        expect(dicionarioTemLinhas('VIDRO', linhas, B)).toBe(true)
        expect(dicionarioTemLinhas('TIPOLOGIA', linhas, B)).toBe(false)
        expect(dicionarioTemLinhas('VIDRO', [linha({ expressao: 'x', referencia: 'y', tenant_id: A })], B)).toBe(false)
        expect(dicionarioTemLinhas('VIDRO', [], B)).toBe(false)
        expect(dicionarioTemLinhas('VIDRO', [linha({ expressao: 'x', referencia: 'y', ativo: false })], B)).toBe(false) // só desativada = sem dicionário
    })
})

describe('lerCorpoDoDicionario', () => {
    it('apara e colapsa; só tipo, expressão e referência (o tenant nunca vem do corpo)', () => {
        const r = lerCorpoDoDicionario({ tipo: 'VIDRO', expressao: '  incolor   6  ', referencia: ' VFIN06 ', tenant_id: 'outro' })
        expect(r).toEqual({ ok: true, corpo: { tipo: 'VIDRO', expressao: 'incolor 6', referencia: 'VFIN06' } })
    })
    it.each([[{ tipo: 'X', expressao: 'a', referencia: 'b' }], [{ tipo: 'VIDRO', expressao: ' ', referencia: 'b' }], [{ tipo: 'VIDRO', expressao: 'a', referencia: '' }], [{ tipo: 'VIDRO', expressao: 'a'.repeat(121), referencia: 'b' }], [null]])('recusa %j', (corpo) => {
        expect(lerCorpoDoDicionario(corpo).ok).toBe(false)
    })
})

// ── as rotas: o escopo é do chamador ──────────────────────────────────────────────────────────────────────────────────
const chamadas: Array<{ fn: string; args: unknown[] }> = []
let chamadorDoGeral: { user_id: string; tenant_id: string; role: string; is_super_admin: boolean } | null = { user_id: 'u-super', tenant_id: 'sem', role: 'super_admin', is_super_admin: true }
let chamadorDaEmpresa: { user_id: string; tenant_id: string; role: string; is_super_admin: boolean } | null = { user_id: 'u-admin', tenant_id: A, role: 'admin', is_super_admin: false }
