/**
 * 0071 item 4 — o snapshot por item: Σ valor_por_dentro = a interna; Σ valor_por_fora = IBS + CBS + IS + IPI; os componentes de cada item somam o por fora dele.
 * O caso é o do 31-PVC dos prints do dono do produto: 98.543,35 + IBS 440,80 + CBS 4.848,80 = 103.832,95.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: jest.fn() } }))
import { ratearOperacaoInterna, ratearPrecoFinal } from '@/lib/atendimentos-ia/rateio-do-orcamento'
import { snapshotDosItens } from '@/lib/atendimentos-ia/snapshot-por-item'
import { validarGravacao } from '@/lib/atendimentos-ia/orcamento-precificado'

const itens = [{ ordem: 1, quantidade: 2, peso: 40000.01 }, { ordem: 2, quantidade: 3, peso: 30000.02 }, { ordem: 3, quantidade: 1, peso: 28543.32 }]
const dentro = ratearOperacaoInterna(98543.35, itens)
if ('recusa' in dentro) throw new Error(dentro.recusa)
const final = ratearPrecoFinal(103832.95, dentro.itens)
if ('recusa' in final) throw new Error(final.recusa)
const c = (v: number) => Math.round(v * 100)
const P = { comissao: 5, reserva_tecnica: 3, lucro: 10 }

describe('0071 item 4 — o snapshot por item', () => {
    it('Σ por dentro = a interna; Σ por fora = IBS + CBS; cada item: dentro + fora = total', () => {
        const s = snapshotDosItens(final.itens, { ibs: 440.8, cbs: 4848.8, is: 0, ipi: 0 }, P)
        expect(s.reduce((t, i) => t + c(i.valor_por_dentro), 0)).toBe(9854335)
        expect(s.reduce((t, i) => t + c(i.valor_por_fora), 0)).toBe(c(440.8) + c(4848.8))
        s.forEach((i, k) => expect(c(i.valor_por_dentro) + c(i.valor_por_fora)).toBe(final.itens[k].total))
    })
    it('os componentes por fora de cada item somam o por fora dele; e Σ por tributo = o da tela (até 2 centavos de arredondamento)', () => {
        const s = snapshotDosItens(final.itens, { ibs: 440.8, cbs: 4848.8, is: 0, ipi: 0 }, P)
        for (const i of s) {
            const pf = (i.componentes as { por_fora: Record<string, number> }).por_fora
            expect(Object.keys(pf)).toEqual(['ibs', 'cbs', 'is', 'ipi'])
            expect(['ibs', 'cbs', 'is', 'ipi'].reduce((t, k) => t + c(pf[k]), 0)).toBe(c(i.valor_por_fora))
        }
        const soma = (k: string) => s.reduce((t, i) => t + c((i.componentes as { por_fora: Record<string, number> }).por_fora[k]), 0)
        expect(Math.abs(soma('ibs') - c(440.8))).toBeLessThanOrEqual(2)
        expect(Math.abs(soma('cbs') - c(4848.8))).toBeLessThanOrEqual(2)
        expect(soma('is')).toBe(0); expect(soma('ipi')).toBe(0)
        expect((s[0].componentes as { percentuais: unknown }).percentuais).toEqual(P)
    })
    it('sem os tributos da tela, ou com eles fora da conta, o detalhe fica AUSENTE (nunca zero); os dois valores ficam', () => {
        for (const t of [null, { ibs: 1, cbs: 1, is: 0, ipi: 0 }]) {
            const s = snapshotDosItens(final.itens, t, P)
            expect(s.every((i) => !('por_fora' in i.componentes))).toBe(true)
            expect(s.reduce((x, i) => x + c(i.valor_por_fora), 0)).toBe(c(440.8) + c(4848.8))
        }
    })
    it('sem por fora (final = interna): por fora zero em todo item, nada muda no por dentro', () => {
        const f0 = ratearPrecoFinal(98543.35, dentro.itens)
        if ('recusa' in f0) throw new Error(f0.recusa)
        const s = snapshotDosItens(f0.itens, { ibs: 0, cbs: 0, is: 0, ipi: 0 }, P)
        expect(s.every((i) => i.valor_por_fora === 0)).toBe(true)
        expect(s.reduce((t, i) => t + c(i.valor_por_dentro), 0)).toBe(9854335)
    })
    it('o corpo do salvar: por_fora válido entra; inválido é ignorado sem recusar o preço', () => {
        const base = { valor_venda: 103832.95, valor_operacao_interna: 98543.35, comissao_percentual: 5, reserva_tecnica_percentual: 3, lucro_projetado_percentual: 10 }
        expect(validarGravacao({ ...base, por_fora: { ibs: 440.8, cbs: 4848.8, is: 0, ipi: 0 } }).por_fora).toEqual({ ibs: 440.8, cbs: 4848.8, is: 0, ipi: 0 })
        expect(validarGravacao({ ...base, por_fora: { ibs: -1, cbs: 'x' } }).por_fora).toBeUndefined()
        expect(validarGravacao(base).por_fora).toBeUndefined()
    })
})
