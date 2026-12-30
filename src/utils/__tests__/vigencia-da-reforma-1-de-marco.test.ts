/**
 * A VIGÊNCIA DA REFORMA PASSOU DE 01/01/2027 PARA 01/03/2027, E O PIS/COFINS NÃO SAI POR DATA.
 *
 * Fonte oficial: Nota Conjunta RFB/CGIBS de 23/12/2026, "Comitê Gestor do IBS e Receita Federal
 * emitem comunicado conjunto sobre adiamento da reforma tributária" (gov.br/fazenda, notas
 * conjuntas), itens 1, 2 e 3.2:
 *   1. "O início definitivo e improrrogável da incidência e cobrança da CBS, do IBS e do Imposto
 *      Seletivo [...] será em 1º de março de 2027."
 *   3.2. "O destaque da CBS e do IBS nesses documentos continuará como teste até 28/02/2027, sem
 *      incidência ou recolhimento dos tributos até essa data."
 * E, sobre o IS: "a obrigatoriedade de destaque do imposto seletivo se inicia apenas em
 * 01/03/2027. Até lá, mantém-se [...] exclusivamente [o] IPI."
 * O acordo foi homologado no STF (21/12/2026) com eficácia imediata e está pendente de
 * referendo do Plenário.
 *
 * PIS/COFINS: decisão do dono do produto, 30/12/2026 — "Faça a correção e deixe o PIS e COFINS
 * dentro, e remova essa regra que excluía o PIS e COFINS." Eles não saem por data; saem quando o
 * dono decidir (e a alíquota, que é manual, pode ir a zero sem mudar a matriz).
 */
import { calculateMotorV17 } from '@/utils/mrm-engine-v17'
import type { EngineItemV17, MotorV17Input } from '@/types/mrm'
import {
    INICIO_DA_COBRANCA_DA_REFORMA, MATRIZ_FISCAL, SEGMENTOS, celulaDe, colocacaoNaData, colocacaoVigente,
} from '@/utils/matriz-fiscal'

describe('a matriz na data da operação (Lucro Real, industrialização)', () => {
    const naData = (tributo: 'PIS_COFINS' | 'IS' | 'CBS' | 'IBS', data: string) =>
        colocacaoNaData('LUCRO_REAL', 'INDUSTRIALIZACAO', tributo, data)

    it.each(['2027-01-01', '2027-01-15', '2027-02-27', '2027-02-28'])(
        'em %s: PIS/Cofins por dentro, IS ausente, CBS e IBS só destacados (teste)', (data) => {
            expect(naData('PIS_COFINS', data)).toBe('POR_DENTRO')
            expect(naData('IS', data)).toBe('INEXISTENTE')
            expect(naData('CBS', data)).toBe('SO_DESTAQUE')
            expect(naData('IBS', data)).toBe('SO_DESTAQUE')
        })

    it('em 01/03/2027: PIS/Cofins continuam por dentro (decisão do dono), IS por fora, CBS e IBS cobrados por fora', () => {
        expect(naData('PIS_COFINS', '2027-03-01')).toBe('POR_DENTRO')
        expect(naData('IS', '2027-03-01')).toBe('POR_FORA')
        expect(naData('CBS', '2027-03-01')).toBe('POR_FORA')
        expect(naData('IBS', '2027-03-01')).toBe('POR_FORA')
    })

    it('em 2028 o PIS/Cofins continua por dentro: nenhuma data o tira', () => {
        expect(naData('PIS_COFINS', '2028-06-30')).toBe('POR_DENTRO')
        for (const s of SEGMENTOS) {
            expect(celulaDe('LUCRO_REAL', s, 'PIS_COFINS')?.vigenciaFim).toBeNull()
            expect(celulaDe('LUCRO_PRESUMIDO', s, 'PIS_COFINS')?.vigenciaFim).toBeNull()
        }
    })

    it('em 31/12/2026 (ano de teste): PIS/Cofins por dentro, IS ausente, CBS e IBS só destacados', () => {
        expect(naData('PIS_COFINS', '2026-12-31')).toBe('POR_DENTRO')
        expect(naData('IS', '2026-12-31')).toBe('INEXISTENTE')
        expect(naData('CBS', '2026-12-31')).toBe('SO_DESTAQUE')
        expect(naData('IBS', '2026-12-31')).toBe('SO_DESTAQUE')
    })

    it('o fim da vigência corta no dia seguinte (ICMS até 31/12/2032)', () => {
        expect(colocacaoNaData('LUCRO_REAL', 'INDUSTRIALIZACAO', 'ICMS', '2032-12-31')).toBe('POR_DENTRO')
        expect(colocacaoNaData('LUCRO_REAL', 'INDUSTRIALIZACAO', 'ICMS', '2033-01-01')).toBe('INEXISTENTE')
    })

    it('a vigência começa no próprio dia (CBS em 01/01/2026)', () => {
        expect(naData('CBS', '2026-01-01')).toBe('SO_DESTAQUE')
    })

    it('antes de 2026 a CBS e o IBS não existem', () => {
        expect(naData('CBS', '2025-12-31')).toBe('INEXISTENTE')
        expect(naData('IBS', '2025-12-31')).toBe('INEXISTENTE')
    })

    it('as datas da célula são as da nota conjunta', () => {
        expect(INICIO_DA_COBRANCA_DA_REFORMA).toBe('2027-03-01')
        for (const s of SEGMENTOS) {
            expect(celulaDe('LUCRO_REAL', s, 'IS')?.vigenciaInicio).toBe('2027-03-01')
            expect(celulaDe('LUCRO_REAL', s, 'CBS')?.cobrancaInicio).toBe('2027-03-01')
            expect(celulaDe('LUCRO_REAL', s, 'IBS')?.cobrancaInicio).toBe('2027-03-01')
            expect(celulaDe('LUCRO_REAL', s, 'ICMS')?.cobrancaInicio).toBeNull()
            expect(celulaDe('LUCRO_REAL', s, 'PIS_COFINS')?.cobrancaInicio).toBeNull()
        }
    })

    it('a célula sem colocação continua sem colocação em qualquer data', () => {
        expect(colocacaoNaData('SIMPLES_NACIONAL', 'REVENDA', 'CBS', '2027-03-01')).toBe('INEXISTENTE')
        expect(colocacaoNaData('SIMPLES_NACIONAL', 'REVENDA', 'CBS', '2027-01-15')).toBe('INEXISTENTE')
        expect(colocacaoNaData('LUCRO_REAL', 'SERVICO', 'ICMS', '2027-01-15')).toBe('INEXISTENTE')
        expect(colocacaoNaData('LUCRO_REAL', 'REVENDA', 'IPI', '2027-01-15')).toBe('INEXISTENTE')
    })

    it('dentro da vigência e com cobrança desde o início, a colocação é a vigente', () => {
        for (const regime of Object.keys(MATRIZ_FISCAL) as (keyof typeof MATRIZ_FISCAL)[]) {
            for (const s of SEGMENTOS) {
                expect(colocacaoNaData(regime, s, 'ICMS', '2027-01-15')).toBe(colocacaoVigente(regime, s, 'ICMS'))
                expect(colocacaoNaData(regime, s, 'IRPJ', '2027-03-01')).toBe(colocacaoVigente(regime, s, 'IRPJ'))
                expect(colocacaoNaData(regime, s, 'PIS_COFINS', '2028-06-30')).toBe(colocacaoVigente(regime, s, 'PIS_COFINS'))
            }
        }
    })

    it('recusa data que não é AAAA-MM-DD, com nome', () => {
        expect(() => colocacaoNaData('LUCRO_REAL', 'INDUSTRIALIZACAO', 'CBS', '15/01/2027')).toThrow(/data da operação/)
        expect(() => colocacaoNaData('LUCRO_REAL', 'INDUSTRIALIZACAO', 'CBS', '')).toThrow(/data da operação/)
    })
})

describe('o IS na base do ICMS complementar segue a data do orçamento (motor V17)', () => {
    // Não contribuinte, sem ST/DIFAL, frete zero: a base do ICMS complementar é o IPI (+ o IS
    // quando vigente). IS de 10% e IPI de 5%.
    function icmsCompl(data: string): number {
        const item = {
            item_id: 'p1', rb: 10000, cp: 4000, mod_pct: 0, dop_pct: 0.1,
            commission_pct: 0, profit_pct: 0.1, csll_pct: 0, irpj_pct: 0, peso_op_interna: 1,
            taxes_inside_amounts: { icms: 1700, iss: 0, pis_cofins: 925 },
        } as unknown as EngineItemV17
        const r = calculateMotorV17({
            items: [item], discount: { pct: 0 }, policy: 'RRO_PROPORTIONAL', regime: 'LUCRO_REAL',
            rates: [
                { tax_type: 'ICMS', rate_pct: 0.17 }, { tax_type: 'PIS', rate_pct: 0.0925 },
                { tax_type: 'IPI', rate_pct: 0.05 }, { tax_type: 'IS', rate_pct: 0.1 },
            ] as never,
            effective_date: data, use_snapshot_rates: false,
            icms_compl: { is_contributor: false, freight_mode: 'CIF', st_active: false, difal_active: false, freight: 0, accessory: 0 },
        } as unknown as MotorV17Input)
        const linha = r.distribution.taxes_outside.find((l) => l.type === 'ICMS_COMPL')
        return linha ? linha.amount : 0
    }

    it('31/12/2026, 15/01/2027 e 28/02/2027 dão o mesmo ICMS complementar (IS fora da base)', () => {
        const ref = icmsCompl('2026-12-31')
        expect(ref).toBeGreaterThan(0)
        expect(icmsCompl('2027-01-15')).toBe(ref)
        expect(icmsCompl('2027-02-28')).toBe(ref)
    })

    it('01/03/2027: o IS entra na base, e o ICMS complementar cresce', () => {
        expect(icmsCompl('2027-03-01')).toBeGreaterThan(icmsCompl('2027-02-28'))
    })
})
