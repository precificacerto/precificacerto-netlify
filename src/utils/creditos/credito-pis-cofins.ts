/**
 * O CRÉDITO DE PIS E DE COFINS DO COMPRADOR — a fonte única, para a nota de material (o estoque) e para a seção Créditos das despesas
 * (dono do produto, 30/12/2026: "O livro dos créditos das compras do PIS e COFINS deve existir da mesma forma que o ICMS. Ele gera um crédito
 * por dentro. Lembrando que o cálculo de identificação do PIS e COFINS é diferente do ICMS."). Puro.
 *
 * >>> O QUE ERA, E POR QUE ESTAVA ERRADO <<<
 *
 * O livro (`credito_lancamento`, pela soma de `estoque_lote.credito_pis/credito_cofins`) e a sugestão da despesa lida do XML COPIAVAM o
 * vPIS/vCOFINS destacado pelo FORNECEDOR (`custo-da-entrada.ts` e `documento-do-xml.ts`, até 30/12/2026). Esse número é o DÉBITO dele, pela
 * alíquota DELE: o fornecedor do Lucro Presumido destaca 0,65% + 3%, o do Simples destaca zero (ou nada, CST 49/99) e o crédito sumia. No
 * regime não cumulativo o crédito é do COMPRADOR, calculado por ele:
 *
 *   crédito de PIS    = base × 1,65%     (Lei 10.637/2002 art. 3º §1º e art. 2º; IN RFB 2.121/2022 art. 169, I)
 *   crédito de COFINS = base × 7,6%      (Lei 10.833/2003 art. 3º §1º e art. 2º; IN RFB 2.121/2022 art. 169, II)
 *
 *   base = valor da mercadoria − desconto + frete + seguro + outras despesas acessórias (quando suportados pelo comprador) − ICMS destacado
 *
 *   - o ICMS que incidiu na aquisição NÃO dá direito a crédito: Lei 10.637 e Lei 10.833, art. 3º §2º III (incluídos pela Lei 14.592/2023);
 *   - o IPI incidente na venda pelo fornecedor NÃO dá direito a crédito, recuperável ou não: IN RFB 2.121/2022 art. 171 parágrafo único III
 *     (redação da IN 2.152/2023) e STJ, Tema 1.373 (o IPI não recuperável fica fora a partir de 20/12/2022) — PGFN, "Créditos de PIS/COFINS
 *     regime não-cumulativo", gov.br/pgfn. O comando de 30/12/2026 dizia "− IPI quando recuperável"; a fonte oficial manda tirar o IPI sempre,
 *     e é ela que vale (o PR registra a diferença);
 *   - o ICMS-ST e o FCP-ST também ficam fora: STJ, Tema 1.231 (o ICMS-ST não gera crédito de PIS/COFINS ao substituído);
 *   - frete e seguro pagos na aquisição integram o valor: IN RFB 2.121/2022 art. 173 §2º;
 *   - a compra de fornecedor do SIMPLES dá crédito (ADI RFB 15/2007; Solução de Consulta Cosit 58/2016): o CST 49/99 do XML dele não veda;
 *   - não dá crédito a aquisição não sujeita ao pagamento (alíquota zero, isenção, suspensão, não incidência) nem a revenda de monofásico ou em
 *     substituição tributária: Lei 10.833 art. 3º I "b" e §2º II; IN RFB 2.121/2022 art. 160. É o CST de saída do fornecedor que diz isso
 *     (02 a 09), e aqui ele veda, com o motivo.
 *
 * QUEM CREDITA é a matriz (`resolverFlagsDoItem`: regime × destinação × segmento) — só o não cumulativo (Lucro Real). Presumido (cumulativo),
 * Simples, MEI e Híbrido não creditam PIS/COFINS. A ALÍQUOTA vem do regime (`ALIQUOTAS_DO_CREDITO_PIS_COFINS`), sem default: um regime que a
 * matriz deixa creditar e que não tem alíquota declarada aqui é RECUSA nomeada (`faltou-dado-recusa-nomeada.md`), nunca 9,25% presumido.
 *
 * O PIS e a COFINS são DOIS créditos, cada um com o seu CST e a sua alíquota, e entram no livro em duas linhas (PIS e COFINS), na DATA DE
 * ENTRADA, como o ICMS — o grupo "por dentro" da DRE e do Hub (`creditos-do-livro-na-dre.ts`).
 */

/** As alíquotas do crédito, em PERCENTUAL, por regime — só o que a lei declara. Fora daqui o regime não tem alíquota de crédito. */
export const ALIQUOTAS_DO_CREDITO_PIS_COFINS: Readonly<Record<string, { pis: number; cofins: number; fonte: string }>> = {
    LUCRO_REAL: { pis: 1.65, cofins: 7.6, fonte: 'Lei 10.637/2002 e Lei 10.833/2003, art. 2º e art. 3º §1º; IN RFB 2.121/2022 art. 169' },
}

export type AliquotasPisCofins = { pis: number | null; cofins: number | null }

/** As alíquotas do crédito do regime; nulas quando o regime não tem alíquota de crédito declarada (nunca um default). */
export function aliquotasDoCreditoPisCofins(regime: string | null | undefined): AliquotasPisCofins {
    const a = ALIQUOTAS_DO_CREDITO_PIS_COFINS[(regime ?? '').trim().toUpperCase()]
    return a ? { pis: a.pis, cofins: a.cofins } : { pis: null, cofins: null }
}

export type AquisicaoPisCofins = {
    /** vProd: o valor da mercadoria, SEM IPI e SEM ST. */
    valorDaMercadoria: number
    desconto: number | null
    frete: number | null
    seguro: number | null
    outras: number | null
    /** O ICMS próprio destacado na aquisição (vICMS). Nulo = não destacado (o fornecedor do Simples, CSOSN). */
    icmsDestacado: number | null
}

const n = (v: number | null | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const centavos = (v: number) => Math.round(v * 100) / 100

/** A BASE do crédito: o valor da aquisição menos o ICMS destacado. O IPI e o ICMS-ST não entram (ver o cabeçalho). Nunca negativa. */
export function basePisCofinsDaAquisicao(a: AquisicaoPisCofins): number {
    return Math.max(0, n(a.valorDaMercadoria) - n(a.desconto) + n(a.frete) + n(a.seguro) + n(a.outras) - n(a.icmsDestacado))
}

/**
 * O CST DE SAÍDA DO FORNECEDOR que veda o crédito do comprador: a aquisição não sujeita ao pagamento (02 a 09) — com o motivo. Os de
 * operação tributável (01), de "outras operações" (49, 99, o que o fornecedor do Simples usa) e o ausente NÃO vedam.
 */
const VEDA_PELO_CST: Readonly<Record<string, { motivo: string; cstEntrada: string }>> = {
    '02': { motivo: 'alíquota diferenciada — carga concentrada no fabricante (STJ, Tema 1.093)', cstEntrada: '70' },
    '03': { motivo: 'alíquota por unidade — carga concentrada no fabricante (STJ, Tema 1.093)', cstEntrada: '70' },
    '04': { motivo: 'operação monofásica, revenda a alíquota zero', cstEntrada: '73' },
    '05': { motivo: 'substituição tributária de PIS/COFINS', cstEntrada: '75' },
    '06': { motivo: 'alíquota zero', cstEntrada: '73' },
    '07': { motivo: 'operação isenta da contribuição', cstEntrada: '71' },
    '08': { motivo: 'operação sem incidência da contribuição', cstEntrada: '74' },
    '09': { motivo: 'operação com suspensão da contribuição', cstEntrada: '72' },
}
const normCst = (cst: string | null | undefined): string | null => {
    const s = String(cst ?? '').trim()
    return s ? s.padStart(2, '0') : null
}

/** O motivo do CST do fornecedor que veda o crédito; nulo quando não veda. */
export function cstDoFornecedorVedaPisCofins(cst: string | null | undefined): string | null {
    const c = normCst(cst)
    return c && VEDA_PELO_CST[c] ? `CST ${c} do fornecedor — ${VEDA_PELO_CST[c].motivo}: a aquisição não dá crédito de PIS/COFINS` : null
}

/**
 * Um tributo (PIS ou COFINS): o valor do crédito em centavos, a base, a alíquota usada, o CST DE ENTRADA coerente (EFD-Contribuições, tabela
 * 4.3.3: 50 = com direito a crédito; 70 a 75 = sem direito, pela natureza da aquisição; nulo quando o regime não é não cumulativo e o CST de
 * entrada de crédito não se aplica) e o motivo de não creditar.
 */
export type CreditoDeUmTributo = { valor: number; base: number; aliquota: number | null; cstEntrada: string | null; motivo: string | null }
export type CreditoPisCofins = { ok: true; pis: CreditoDeUmTributo; cofins: CreditoDeUmTributo } | { ok: false; recusa: string }

export type PedidoDeCreditoPisCofins = {
    /** A matriz deixa creditar PIS/COFINS neste regime × destinação (`resolverFlagsDoItem(...).PIS_COFINS.ativo`). */
    credita: boolean
    /** Por que a matriz não deixa (o motivo da bandeira), quando não deixa. */
    motivoDaMatriz: string | null
    /** O regime é o não cumulativo (o CST de entrada de crédito se aplica). Lido da tabela de alíquotas, não de um `if` por nome. */
    regime: string | null
    base: number
    cstPis: string | null
    cstCofins: string | null
    /** Para a recusa: "item 3", "a conta de energia". */
    onde: string
}

/** O crédito de PIS e de COFINS do comprador. Recusa nomeada quando a matriz credita e falta a alíquota do regime. */
export function creditoPisCofinsDoComprador(p: PedidoDeCreditoPisCofins, aliquotas: AliquotasPisCofins = aliquotasDoCreditoPisCofins(p.regime)): CreditoPisCofins {
    const base = centavos(Math.max(0, n(p.base)))
    const naoCumulativo = !!ALIQUOTAS_DO_CREDITO_PIS_COFINS[(p.regime ?? '').trim().toUpperCase()]
    const um = (nome: 'PIS' | 'COFINS', cst: string | null, aliquota: number | null): CreditoDeUmTributo | { recusa: string } => {
        if (!p.credita) {
            return { valor: 0, base, aliquota: null, cstEntrada: naoCumulativo ? '70' : null, motivo: p.motivoDaMatriz ?? 'não credita pelo padrão da destinação (matriz regime × segmento)' }
        }
        const c = normCst(cst)
        const veda = c ? VEDA_PELO_CST[c] : undefined
        if (veda) return { valor: 0, base, aliquota: null, cstEntrada: veda.cstEntrada, motivo: cstDoFornecedorVedaPisCofins(c) }
        if (aliquota === null || !Number.isFinite(aliquota) || aliquota < 0) {
            return { recusa: `${p.onde}: o regime ${(p.regime ?? '').trim().toUpperCase() || '(sem regime)'} credita ${nome}, mas não tem a alíquota do crédito de ${nome} declarada: o crédito não se calcula` }
        }
        return { valor: centavos(base * aliquota / 100), base, aliquota, cstEntrada: '50', motivo: null }
    }
    const pis = um('PIS', p.cstPis, aliquotas.pis)
    if ('recusa' in pis) return { ok: false, recusa: pis.recusa }
    const cofins = um('COFINS', p.cstCofins, aliquotas.cofins)
    if ('recusa' in cofins) return { ok: false, recusa: cofins.recusa }
    return { ok: true, pis, cofins }
}
