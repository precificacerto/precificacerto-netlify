import { readFileSync } from 'fs'

const fonte = readFileSync('src/lib/atendimentos-ia/conversa-da-ia.ts', 'utf8')

describe('"Atualize o levantamento N" em montagem mostra o levantamento e NÃO calcula o orçamento (regra inviolável, PO, 06/12/2026)', () => {
    const iCompleta = fonte.indexOf('const completarEmMontagem = async () =>')
    const iHoist = fonte.indexOf("achado.achou === 'levantamento' && referencia.calcular !== true && lev.estado !== COMPLETO")
    const iMostra = fonte.indexOf("achado.achou === 'levantamento' && referencia.calcular !== true && lev.estado === COMPLETO")
    it('a completude (padrão da porta, pendências, promoção) roda ANTES do bloco que mostra o levantamento', () => {
        expect(iCompleta).toBeGreaterThan(0)
        expect(iHoist).toBeGreaterThan(iCompleta)
        expect(iMostra).toBeGreaterThan(iHoist)
    })
    it('depois de completar, o levantamento é tratado como COMPLETO (cai no bloco que pergunta "Confirma para gerar o orçamento?")', () => {
        const trecho = fonte.slice(iHoist, iMostra)
        expect(trecho).toContain('lev.estado = COMPLETO')
        expect(trecho).not.toContain('atravessarNoSim')
    })
    it('o ramo em montagem que calcula (o "sim" e o pedido explícito) continua usando a mesma completude', () => {
        expect(fonte.match(/await completarEmMontagem\(\)/g)?.length).toBe(2)
    })
})
