/**
 * @jest-environment node
 */
/**
 * PORTÃO — o Motor Alumínio VEZA v2 contra o WVetro, orçamento 661 (Flávia), 6 itens (pedido 0099, 02/12/2026). O payload vem das MIGRAÇÕES da v2 (a fonte do banco),
 * o cálculo é o avaliador de produção, o agrupador de barras é o de produção, o gabarito é o do RESUMO/PERFIS/VIDROS/BARRAS do WVetro.
 *   - PEÇAS DE PERFIL: 376 de 376 (perfil × corte × medida), e NENHUMA a mais. Trava.
 *   - VIDROS: 6 de 6 itens iguais (item sem vidro no WVetro não pode ter vidro no motor). Trava.
 *   - BARRAS (perfil × tratamento, FFD, serra 5): 41 de 42; a que falta é o TG-072, coluna que o WVetro recebeu À MÃO (observação do item 7), fora da tipologia. Trava.
 *   - REFILO: 45 mm por ponta só na PINTURA MADEIRA; 0 nas demais (PRETO FOSCO, NATURAL, BRANCO). Trava.
 *   - ACESSÓRIOS: só relatório, não trava (decisão do PO).
 */
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { agruparEmBarras } from '@/lib/atendimentos-ia/agrupador-de-barras'
import { refiloDaCor } from '@/lib/atendimentos-ia/regra-das-barras'
import gabarito from './fixtures/motor-veza/gabarito-661-v2.json'
import { lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

const payload = lerPayloadDaMigracao('v2')
const soma = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n)
const esc = gabarito.escolhas as Record<string, Record<string, number>>

function calcular(item: (typeof gabarito.itens)[number]) {
    const r = avaliarTipologia({ tipologia: tipologiaDoPayload(payload, item.tipologia), L_mm: item.L, H_mm: item.H, espessura_vidro_mm: 8, escolhas: esc[String(item.item)] ?? {} })
    if (!('pecas' in r)) throw new Error(`item ${item.item} ${item.tipologia} recusado: ${r.recusas.map((x) => x.mensagem).join(' | ')}`)
    return r
}

describe('gabarito 661 — motor VEZA v2 × WVetro', () => {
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
            if (motor.size === wv.size && [...wv].every(([k, n]) => motor.get(k) === n)) iguais++
            else falhas.push(`item ${it.item}: WVetro ${JSON.stringify([...wv])}, motor ${JSON.stringify([...motor])}`)
        }
        expect(gabarito.itens).toHaveLength(6)
        expect({ iguais, falhas }).toEqual({ iguais: 6, falhas: [] })
    })

    describe('BARRAS (perfil × tratamento)', () => {
        const MADEIRA = 'PINTURA MADEIRA CEREJEIRA REAL'
        const PRETO = 'PINTURA PRETO FOSCO'
        const tratamentosDo = (perfil: string) => gabarito.barras.filter((b) => b.perfil === perfil).map((b) => b.tratamento)
        // o tratamento da peça: o do perfil, quando o WVetro lista um só; com dois, MADEIRA no item do ripado/lambri e PRETO nos demais
        const tratamento = (item: number, perfil: string) => {
            const ts = tratamentosDo(perfil)
            return ts.length === 1 ? ts[0] : item === gabarito.item_madeira ? MADEIRA : PRETO
        }
        const grupos = new Map<string, Map<string, number>>()
        for (const { it, r } of calculados) {
            for (const p of r.pecas) {
                const perfil = p.codigo.replace('/VEZA', '')
                const chave = `${perfil}|${tratamento(it.item, perfil)}`
                const g = grupos.get(chave) ?? new Map<string, number>()
                soma(g, String(p.comprimento_mm), p.quantidade * it.qtde)
                grupos.set(chave, g)
            }
        }
        const barrasDoMotor = (b: (typeof gabarito.barras)[number]) => {
            const g = grupos.get(`${b.perfil}|${b.tratamento}`)
            if (!g) return 0
            const r = agruparEmBarras({
                pecas: [...g].map(([c, n]) => ({ codigo: b.perfil, comprimento_mm: Number(c), quantidade: n })),
                barras: { [b.perfil]: { comprimento_mm: b.barra_mm } }, serra_mm: 5, cor: b.tratamento,
            })
            if (!('por_codigo' in r)) throw new Error(`${b.perfil} ${b.tratamento}: ${r.recusas.map((x) => x.mensagem).join(' | ')}`)
            return r.total.n_barras
        }

        it('41 de 42 barras iguais; a diferente é o TG-072, incluído à mão no WVetro', () => {
            const diferentes = gabarito.barras.filter((b) => barrasDoMotor(b) !== b.barras_wvetro).map((b) => `${b.perfil} ${b.tratamento}: WVetro ${b.barras_wvetro}, motor ${barrasDoMotor(b)}`)
            expect(gabarito.barras).toHaveLength(42)
            expect(diferentes).toEqual(['TG-072 PINTURA PRETO FOSCO: WVetro 6, motor 0'])
        })
        it('as peças por perfil × tratamento fecham com a coluna "Peças" do WVetro (exceto o TG-072)', () => {
            for (const b of gabarito.barras) {
                if (b.perfil === 'TG-072') continue
                const g = grupos.get(`${b.perfil}|${b.tratamento}`)
                expect({ perfil: b.perfil, t: b.tratamento, pecas: g ? [...g.values()].reduce((a, n) => a + n, 0) : 0 }).toEqual({ perfil: b.perfil, t: b.tratamento, pecas: b.pecas })
            }
        })
        it('o refilo: 45 mm por ponta só na PINTURA MADEIRA; 0 em PRETO FOSCO, NATURAL e BRANCO', () => {
            expect(refiloDaCor(MADEIRA)).toBe(45)
            expect(refiloDaCor(PRETO)).toBe(0)
            expect(refiloDaCor('NATURAL')).toBe(0)
            expect(refiloDaCor('BRANCO')).toBe(0)
            for (const b of gabarito.barras) expect({ p: b.perfil, t: b.tratamento, refilo: refiloDaCor(b.tratamento) }).toEqual({ p: b.perfil, t: b.tratamento, refilo: b.refilo_mm })
        })
    })

    it('ACESSÓRIOS: só relatório, não trava', () => {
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
        expect(total).toBe(73)
    })
})
