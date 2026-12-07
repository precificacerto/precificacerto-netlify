/**
 * O CNPJ DA FAMÍLIA NA TELA DE PRECIFICAÇÃO DO ORÇAMENTO (dono do produto, 07/12/2026): "a família das portas tem uma única categoria de imposto, que é o DAS
 * [...] no lugar dessas 5, fica uma só, que pode ser alterada manualmente". Quando a família do orçamento está vinculada a um CNPJ do Simples Nacional,
 * a tela deixa de mostrar IRPJ, CSLL, alíquota adicional do IRPJ, ICMS e PIS/COFINS (as cinco linhas do Lucro Real) e mostra UMA linha, o DAS, na
 * alíquota calculada do Anexo e do faturamento de 12 meses da conta (Configurações), editável à mão neste orçamento. É o MESMO desenho do servidor
 * (`formarPrecoDoOrcamento`): o regime do cálculo vira SIMPLES_NACIONAL e o DAS é o imposto único. Módulo puro.
 */
import type { CalcBaseType } from '@/types/calc-base.type'
import type { LoggedUser } from '@/types/logged-user.type'

export const ROTULO_DO_DAS = 'DAS (Simples Nacional)'
/** O que o servidor diz do CNPJ da família: o regime e a alíquota do DAS em % (nula = a conta ainda não informou o Anexo e o faturamento de 12 meses). */
export type CnpjDaFamiliaNaTela = { regime: 'LUCRO_REAL' | 'SIMPLES_NACIONAL'; das_pct: number | null }

export const dasValido = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 100
export const ehSimplesDaFamilia = (c: CnpjDaFamiliaNaTela | null | undefined): boolean => c?.regime === 'SIMPLES_NACIONAL'

/**
 * O usuário e a base de cálculo que a tela usa. Família sem CNPJ, ou no Lucro Real: os mesmos, sem tocar. No Simples: o regime vira SIMPLES_NACIONAL e o DAS
 * é o imposto da base (o valor inicial da linha única, que o usuário pode trocar). DAS nulo entra como 0: a linha aparece vazia e a falta nomeada
 * (`FALTA_DA_ALIQUOTA_DO_DAS`) impede o salvar — nunca um preço sem imposto.
 */
export function aplicarCnpjDaFamilia(usuario: LoggedUser, calcBase: CalcBaseType, cnpj: CnpjDaFamiliaNaTela | null | undefined): { usuario: LoggedUser; calcBase: CalcBaseType } {
    if (!ehSimplesDaFamilia(cnpj)) return { usuario, calcBase }
    const das = dasValido(cnpj?.das_pct) ? (cnpj?.das_pct as number) : 0
    return {
        usuario: { ...usuario, taxableRegime: 'SIMPLES_NACIONAL', taxableRegimeValue: das } as LoggedUser,
        calcBase: {
            ...calcBase, taxPct: das, taxesPercent: das, taxableRegimeAutoPercent: das, taxLabel: ROTULO_DO_DAS, regimeLabel: ROTULO_DO_DAS,
            taxBreakdown: undefined, deducaoBaseIbsCbsPct: undefined, isMei: false,
        } as CalcBaseType,
    }
}
