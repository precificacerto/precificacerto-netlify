/**
 * @jest-environment node
 */
/**
 * PORTÃO — as 4 PORTINHOLAS COM LAMBRI LB-036 da LINHA 25 no motor VEZA v2 (migração 20261209001000, dono do produto, 09/12/2026). O payload vem da
 * MIGRAÇÃO (a fonte do banco), o cálculo é o avaliador de produção. As regras conferidas são as que o arquivo do fornecedor afirma (aba Leia-me e Obs.):
 *   - lambri LB-036: quantidade por folha = TRUNC((H-FEH-88)/150+0,5), confirmada em H = 800, 1500, 1520 e 2100; medida = largura da folha − 98;
 *   - 02 LB: folha L = (L-FEL-95)/2, com FEL = 5 — EXATA em 1000 x 2100 (simulação WVetro 09/12/2026).
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { DIR_DAS_MIGRACOES, lerPayloadDaMigracao, tipologiaDoPayload, type Payload } from './fixtures/motor-veza/payload-da-migracao'

const MIG = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261209001000_linha_25_portinholas_com_lambri.sql'), 'utf8')
const NOVAS = ['L25-PORTINHOLA 01LBF', 'L25-PORTINHOLA 01 LB', 'L25-PORTINHOLA 02 LB', 'L25-PORTINHOLA 02LBF']

/** O payload da v2 com as listas desta migração somadas (o mesmo `-- @@LISTA` das cargas da v2). */
function payloadComALinha25(): Payload {
    const p = lerPayloadDaMigracao('v2')
    for (const parte of MIG.split('-- @@LISTA ').slice(1)) {
        const chave = parte.slice(0, parte.indexOf(' '))
        const a = parte.indexOf('$veza$') + '$veza$'.length
        p[chave] = [...(p[chave] ?? []), ...JSON.parse(parte.slice(a, parte.indexOf('$veza$::jsonb')))]
    }
    return p
}
const p = payloadComALinha25()
const calcular = (t: string, L: number, H: number) => {
    const r = avaliarTipologia({ tipologia: tipologiaDoPayload(p, t), L_mm: L, H_mm: H, espessura_vidro_mm: 6, escolhas: {} })
    if (!('pecas' in r)) throw new Error(`${t} ${L}x${H} recusado: ${r.recusas.map((x) => x.mensagem).join(' | ')}`)
    return r
}
const pecas = (r: ReturnType<typeof calcular>, codigo: string) => r.pecas.filter((x) => x.codigo === codigo).map((x) => [x.quantidade, x.comprimento_mm])

describe('LINHA 25 — as 4 portinholas com lambri no motor VEZA v2', () => {
    it('as 4 estão na migração com detalhe, e nenhuma estava na carga da v2', () => {
        const v2 = lerPayloadDaMigracao('v2')
        expect(NOVAS.filter((t) => v2.detalhes.some((d) => d.tipologia === t))).toEqual([])
        expect(NOVAS.map((t) => p.detalhes.find((d) => d.tipologia === t)?.linha)).toEqual(NOVAS.map(() => 'VEZA | LINHA 25'))
    })

    it.each(NOVAS)('%s calcula sem recusa em 800 x 800, 1000 x 1520 e 1000 x 2100, com o lambri LB-036', (t) => {
        for (const [L, H] of [[800, 800], [1000, 1520], [1000, 2100]]) expect(pecas(calcular(t, L, H), 'LB-036/VEZA').length).toBeGreaterThan(0)
    })

    it('o lambri por folha é TRUNC((H-FEH-88)/150+0,5): 5 em H = 800, 10 em 1520, 13 em 2100 (FEH = 4)', () => {
        expect(pecas(calcular('L25-PORTINHOLA 01LBF', 800, 800), 'LB-036/VEZA')).toEqual([[5, 800 - 5 - 184]])
        expect(pecas(calcular('L25-PORTINHOLA 01LBF', 800, 1520), 'LB-036/VEZA')[0][0]).toBe(10)
        expect(pecas(calcular('L25-PORTINHOLA 01LBF', 800, 2100), 'LB-036/VEZA')[0][0]).toBe(13)
    })

    it('02 LB em 1000 x 2100: a folha tem (L-FEL-95)/2 = 450, e o lambri, 2 folhas × 13 peças de 450 − 98 = 352', () => {
        const r = calcular('L25-PORTINHOLA 02 LB', 1000, 2100)
        expect(pecas(r, '25-542/VEZA')).toEqual([[4, 450], [4, 2047]])
        expect(pecas(r, 'LB-036/VEZA')).toEqual([[26, 352]])
    })
})
