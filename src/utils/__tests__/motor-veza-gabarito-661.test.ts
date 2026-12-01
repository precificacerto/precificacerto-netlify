/**
 * @jest-environment node
 */
/**
 * PORTÃO — o Motor Alumínio VEZA v1 contra o WVetro, orçamento 661 (Flávia), 6 itens (pedido 0094, 01/12/2026).
 * O payload vem da MIGRAÇÃO (a fonte do banco), o cálculo é o avaliador de produção, o gabarito é o do RESUMO/PERFIS/VIDROS do WVetro.
 *   - PEÇAS DE PERFIL: 376 de 376 (soma das quantidades; perfil × corte × medida), e NENHUMA a mais. Trava.
 *   - VIDROS: 6 de 6 itens iguais (largura × altura × quantidade; item sem vidro no WVetro não pode ter vidro no motor). Trava.
 *   - ACESSÓRIOS: só relatório, não trava (decisão do PO). Diferenças conhecidas: NYL-190, CAL-14498, CON-298, PAR4832, FIT-410. Medido na entrega: 61 de 73
 *     iguais; fora da lista conhecida, PAR4216 (item 5, 35 × 36) e PAR4225C (item 7, 50 × 51) — vão para o PO.
 */
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import gabarito from './fixtures/motor-veza/gabarito-661.json'
import { lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

const payload = lerPayloadDaMigracao()
const soma = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n)
const esc = gabarito.escolhas as Record<string, Record<string, number>>

function calcular(item: (typeof gabarito.itens)[number]) {
    const r = avaliarTipologia({
        tipologia: tipologiaDoPayload(payload, item.tipologia), L_mm: item.L, H_mm: item.H, espessura_vidro_mm: 8,
        escolhas: { ...gabarito.folgas, ...(esc[String(item.item)] ?? {}) },
    })
    if (!('pecas' in r)) throw new Error(`item ${item.item} ${item.tipologia} recusado: ${r.recusas.map((x) => x.mensagem).join(' | ')}`)
    return r
}

describe('gabarito 661 — motor VEZA × WVetro', () => {
    const calculados = gabarito.itens.map((it) => ({ it, r: calcular(it) }))

    it('PEÇAS DE PERFIL: 376 de 376, nenhuma a mais, nenhuma a menos', () => {
        let esperadas = 0
        let iguais = 0
        let sobras = 0
        const diferencas: string[] = []
        for (const { it, r } of calculados) {
            const motor = new Map<string, number>()
            for (const p of r.pecas) soma(motor, `${p.codigo.replace('/VEZA', '')}|${p.corte}|${p.comprimento_mm}`, p.quantidade * it.qtde)
            const wv = new Map<string, number>()
            for (const x of gabarito.perfis.filter((x) => x.item === it.item)) soma(wv, `${x.perfil}|${x.corte}|${x.medida}`, x.qtde)
            for (const [k, n] of wv) {
                esperadas += n
                const m = motor.get(k) ?? 0
                iguais += Math.min(n, m)
                if (m !== n) diferencas.push(`item ${it.item} ${k}: WVetro ${n}, motor ${m}`)
            }
            for (const [k, n] of motor) if (!wv.has(k)) { sobras += n; diferencas.push(`item ${it.item} ${k}: só no motor (${n})`) }
        }
        expect(esperadas).toBe(376)
        expect({ iguais, sobras, diferencas }).toEqual({ iguais: 376, sobras: 0, diferencas: [] })
    })

    it('VIDROS: 6 de 6 itens iguais', () => {
        const falhas: string[] = []
        let iguais = 0
        for (const { it, r } of calculados) {
            const motor = new Map<string, number>()
            for (const v of r.vidros) soma(motor, `${v.largura_mm}x${v.altura_mm}`, v.quantidade * it.qtde)
            const wv = new Map<string, number>()
            for (const x of gabarito.vidros.filter((x) => x.item === it.item)) soma(wv, `${x.largura}x${x.altura}`, x.qtde)
            const igual = motor.size === wv.size && [...wv].every(([k, n]) => motor.get(k) === n)
            if (igual) iguais++
            else falhas.push(`item ${it.item}: WVetro ${JSON.stringify([...wv])}, motor ${JSON.stringify([...motor])}`)
        }
        expect(gabarito.itens).toHaveLength(6)
        expect({ iguais, falhas }).toEqual({ iguais: 6, falhas: [] })
    })

    it('ACESSÓRIOS: só relatório, não trava', () => {
        const conhecidas = ['NYL-190', 'CAL-14498', 'CON-298', 'PAR4832', 'FIT-410']
        const diferentes: string[] = []
        let total = 0
        for (const { it, r } of calculados) {
            const motor = new Map<string, number>()
            for (const i of r.insumos) soma(motor, i.codigo.replace('/VEZA', ''), i.quantidade * it.qtde)
            for (const x of gabarito.acessorios.filter((x) => x.item === it.item)) {
                total++
                const m = motor.get(x.insumo) ?? 0
                if (Math.abs(m - x.qtde_wvetro) > 0.01) diferentes.push(`item ${it.item} ${x.insumo}: WVetro ${x.qtde_wvetro}, motor ${+m.toFixed(3)}`)
            }
        }
        // eslint-disable-next-line no-console
        console.info(`acessórios iguais ${total - diferentes.length} de ${total}; diferenças: ${diferentes.join(' ; ') || 'nenhuma'}`)
        const fora = diferentes.filter((d) => !conhecidas.some((c) => d.includes(` ${c}:`)))
        // eslint-disable-next-line no-console
        if (fora.length > 0) console.info(`acessórios FORA das diferenças conhecidas (não trava): ${fora.join(' ; ')}`)
        expect(total).toBe(73) // o relatório cobre os 73 acessórios do WVetro; a igualdade deles NÃO é portão (decisão do PO, pedido 0094)
    })
})
