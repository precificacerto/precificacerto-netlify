/**
 * O FATURAMENTO PARCIAL E A EDIÇÃO MANUAL DA NF-e (dono do produto, 29/12/2026): "Os valores de venda, dos itens e os impostos vêm dos itens
 * mensurados naquele pedido, mas o que foi produzido pode ir em mais de uma nota. Tem que ter a opção de alterar as quantidades, excluir itens
 * e, no display do sistema, alterar manualmente o valor de cada item e os valores dos impostos, se precisar. Ex.: 43 PVC — vou levar o PVC ou
 * uma fração, menciono as quantidades e posso alterar os valores dos impostos." PURO; a montagem do rascunho (`rascunho-da-nfe.ts`) o usa.
 *
 * As regras:
 *  - A NOTA É A ÚLTIMA INSTÂNCIA (ajuste do dono do produto, 29/12/2026: "não necessariamente precisa ter várias notas; isso é definido na
 *    confecção da nota. Pode ser tudo, ou só PVC, só alumínio, só portas internas"). A nota nova abre com TODOS os itens da venda e as
 *    quantidades cheias; quem a confecciona exclui itens, muda quantidades (fração aceita, até 4 casas, a precisão do qCom) e valores. Mais de
 *    uma nota por venda é POSSÍVEL, não o fluxo principal, e não há corte por família.
 *  - O SALDO A FATURAR é INFORMATIVO: vendido − soma das OUTRAS notas não descartadas (rascunho, pronta e emitida); descartar devolve o saldo.
 *    Levar mais que o saldo é AVISO (não pendência, não bloqueia emitir). Excluir o item = o item não vai nesta nota.
 *  - O VALOR DO ITEM É O VALOR UNITÁRIO EFETIVADO × A QUANTIDADE DA NOTA (dono do produto, 29/12/2026: "cada item carrega o seu valor de venda
 *    efetivado, e ESSE valor é o que vai para a nota"): vProd = round(vUnCom × qCom), o que a SEFAZ confere. Os OUTROS totais gravados na venda
 *    (o desconto, o frete, as outras despesas e, por tributo, a base e o valor) entram como round(total × fração) ao centavo, fração = quantidade
 *    da nota ÷ quantidade da venda. O ARREDONDAMENTO DESSES FECHA: a nota que zera o saldo do item — e, havendo várias, a criada por último — leva o RESÍDUO (o total da venda menos a
 *    soma das partes das outras), de modo que a soma das notas do item bate ao centavo com o que a venda gravou. A alíquota não se reparte.
 *  - A EDIÇÃO MANUAL. Na tela, o valor unitário do item e, por tributo (ICMS, IPI, PIS, COFINS, IBS e CBS), a base, a alíquota e o valor podem
 *    ser trocados; cada troca exige MOTIVO e entra no histórico da nota (quem, quando, de, para, motivo — gravado pelo servidor). Base ou
 *    alíquota trocadas recalculam o valor (base × alíquota), que também pode ser escrito à mão; a divergência base × alíquota ≠ valor acima de
 *    1 centavo é AVISO, não bloqueio. O que veio da venda (proporcional) fica ao lado, para comparar. O CST/CSOSN NÃO se edita na nota: ele
 *    decide o grupo do XML e é do cadastro do produto (muda lá, e "Reler cadastros").
 *  - A NOTA NÃO ALTERA A VENDA. Nada aqui grava a venda, o Fluxo de Caixa ou a DRE: a venda continua sendo o fato comercial. Quando a nota (ou a
 *    soma das notas de um item) difere da venda por edição manual, a tela avisa.
 *  - Nada de estoque (#649).
 */
import type { ItemLido, TributoGravado } from './rascunho-da-nfe'

export const TRIBUTOS_EDITAVEIS = ['ICMS', 'IPI', 'PIS', 'COFINS', 'IBS', 'CBS'] as const
export type TributoEditavel = (typeof TRIBUTOS_EDITAVEIS)[number]

/** O valor unitário escrito à mão, com o motivo. */
export type AjusteDeValor = { valor: number; motivo: string }
/** O tributo trocado à mão: `aliquota` em PERCENTUAL (17 = 17%); o ausente vem da venda (proporcional). */
export type AjusteDeTributo = { base?: number | null; aliquota?: number | null; valor?: number | null; motivo: string }
/** A escolha da nota para um item da venda. `quantidade` ausente = a quantidade inteira da venda (o rascunho anterior ao faturamento parcial). */
export type EscolhaDoItem = {
    quantidade?: number | null
    excluido?: boolean | null
    valorUnitario?: AjusteDeValor | null
    tributos?: Partial<Record<TributoEditavel, AjusteDeTributo>> | null
}

/** Uma outra nota (não descartada) da mesma venda: as quantidades por item e, quando medidas, as diferenças da edição manual dela. */
export type OutraNota = {
    id: string; criadoEm: string
    quantidades: Record<string, number>
    diferencas?: Record<string, { valor: number; impostos: number }>
}
/** As outras notas da venda, e quem esta nota é na ordem de criação (a última a zerar o saldo leva o resíduo). */
export type ContextoDaVenda = { esta: { id: string; criadoEm: string }; outras: OutraNota[] }

export const SEM_OUTRAS_NOTAS: ContextoDaVenda = { esta: { id: '', criadoEm: '' }, outras: [] }

/** A linha do "vendido / já em notas / nesta nota / saldo" de um item de produto da venda. */
export type LinhaDoFaturamento = {
    saleItemId: string; descricao: string; unidade: string | null
    vendido: number; jaEmOutras: number; nestaNota: number; saldoDepois: number; excluido: boolean
    /** O que a edição manual desta nota afasta do proporcional da venda: no valor do item (vProd) e na soma dos impostos. */
    diferencaValor: number; diferencaImpostos: number
}

const q4 = (v: number) => Math.round((v + Number.EPSILON) * 10000)
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
const r4 = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000
const centavos = (v: number) => Math.round((v + Number.EPSILON) * 100)
/** quantidade × unitário ao centavo, sem o erro binário do produto (12,5 × 37,37 = 467,125 → 467,13, não 467,12). */
const produtoAoCentavo = (unitario: number, quantidade: number) => Math.round(Number((unitario * quantidade * 100).toPrecision(15))) / 100

/** As quantidades que uma nota leva, por item de produto (o excluído leva 0; o ausente, a quantidade da venda). */
export function quantidadesDaNota(itens: readonly ItemLido[], escolhas: Readonly<Record<string, EscolhaDoItem>> | null | undefined): Record<string, number> {
    const out: Record<string, number> = {}
    for (const it of itens) {
        if (it.serviceId) continue
        const e = escolhas?.[it.saleItemId]
        out[it.saleItemId] = e?.excluido ? 0 : typeof e?.quantidade === 'number' ? e.quantidade : it.quantidade
    }
    return out
}

/** A ordem de criação: a nota mais nova vem depois (empate pelo id). */
const depois = (a: { criadoEm: string; id: string }, b: { criadoEm: string; id: string }) => (a.criadoEm === b.criadoEm ? a.id > b.id : a.criadoEm > b.criadoEm)

/**
 * A parte de um total gravado na venda que cabe a uma nota. `outras` são as quantidades (> 0) das outras notas do item; `fecha` diz se esta
 * nota é a que zera o saldo (e leva o resíduo). Em centavos inteiros: round(total × q ÷ Q), ou total − Σ round(total × qᵢ ÷ Q) para a que fecha.
 */
export function parteDoTotal(total: number, vendido: number, q: number, outras: readonly number[], fecha: boolean): number {
    const c = centavos(total)
    const Q = q4(vendido)
    if (Q <= 0) return 0
    if (fecha) return (c - outras.reduce((a, qi) => a + Math.round(c * q4(qi) / Q), 0)) / 100
    return Math.round(c * q4(q) / Q) / 100
}

export type ItemPreparado = {
    /** O item como a nota o leva: a quantidade da nota, o valor unitário final, e desconto, frete, outras e tributos proporcionais com os ajustes. */
    item: ItemLido
    excluido: boolean
    /** vProd final: quantidade da nota × o valor unitário (o efetivado da venda, ou o escrito à mão). */
    vProd: number
    /** O que veio da venda, proporcional, para a tela comparar. */
    daVenda: { vUnCom: number; vProd: number; tributos: Partial<Record<TributoEditavel, { base: number; p: number; v: number }>> }
    /** O que foi trocado à mão nesta nota. */
    manual: { vUnCom: string | null; tributos: TributoEditavel[] }
    linha: LinhaDoFaturamento
    /** Problemas para a pendência (o rótulo do item é posto por quem monta). */
    pendencias: Array<{ campo: string; oQue: string }>
    /** Avisos: não bloqueiam. */
    avisos: Array<{ campo: string; oQue: string }>
}

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const qtd = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
const porcento = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`

/** Prepara um item de PRODUTO da venda para esta nota: quantidade, proporção, resíduo e ajustes manuais. */
export function prepararItem(it: ItemLido, escolha: EscolhaDoItem | null | undefined, contexto: ContextoDaVenda): ItemPreparado {
    const pend: ItemPreparado['pendencias'] = []
    const avisos: ItemPreparado['avisos'] = []
    const Q = it.quantidade
    const excluido = escolha?.excluido === true
    const q = excluido ? 0 : typeof escolha?.quantidade === 'number' ? escolha.quantidade : Q
    const participantes = contexto.outras
        .map((o) => ({ id: o.id, criadoEm: o.criadoEm, q: o.quantidades[it.saleItemId] ?? 0 }))
        .filter((o) => q4(o.q) > 0)
    const jaEmOutras = participantes.reduce((a, o) => a + q4(o.q), 0) / 10000
    const saldoAntes = (q4(Q) - q4(jaEmOutras)) / 10000
    const saldoDepois = (q4(saldoAntes) - q4(q)) / 10000
    // a que fecha: a soma das notas dá a quantidade da venda e esta é a criada por último entre as que levam o item
    const fecha = !excluido && q4(q) > 0 && q4(jaEmOutras) + q4(q) === q4(Q) && participantes.every((o) => depois(contexto.esta, o))
    const outrasQ = participantes.map((o) => o.q)
    const parte = (total: number) => parteDoTotal(total, Q, q, outrasQ, fecha)

    if (!excluido) {
        if (q4(q) <= 0) pend.push({ campo: 'quantidade', oQue: 'a quantidade da nota tem de ser maior que zero (para não levar o item, exclua-o desta nota)' })
        // o saldo é informativo (a nota é a última instância): passar dele avisa, não bloqueia
        else if (q4(q) > q4(saldoAntes)) avisos.push({ campo: 'quantidade', oQue: `a nota leva ${qtd(q)} e o saldo a faturar é ${qtd(Math.max(saldoAntes, 0))} (vendido ${qtd(Q)}, já em outras notas ${qtd(jaEmOutras)})` })
        if (Math.abs(q * 10000 - q4(q)) > 1e-6) pend.push({ campo: 'quantidade', oQue: `a quantidade ${q} tem mais de 4 casas decimais (o leiaute do qCom aceita 4)` })
    }

    // o valor do item: o unitário efetivado da venda (ou o escrito à mão, com motivo) × a quantidade da nota
    const vProdDaVenda = produtoAoCentavo(it.valorUnitario, q)
    const ajV = escolha?.valorUnitario ?? null
    let vUnCom = it.valorUnitario
    let vProd = vProdDaVenda
    let manualV: string | null = null
    if (ajV) {
        if (!(ajV.motivo ?? '').trim()) pend.push({ campo: 'valor unitário', oQue: 'o valor unitário foi trocado à mão sem motivo: o ajuste não vale até ter um' })
        else { vUnCom = ajV.valor; vProd = produtoAoCentavo(ajV.valor, q); manualV = ajV.motivo.trim() }
    }

    // os tributos: cada linha proporcional; os editáveis com o ajuste por cima
    const tributos: TributoGravado[] = []
    const daVendaTrib: ItemPreparado['daVenda']['tributos'] = {}
    const manuaisT: TributoEditavel[] = []
    let difImpostos = 0
    const ajustes = escolha?.tributos ?? {}
    const linhas = it.tributos
    for (const l of linhas ?? []) {
        const prop: TributoGravado = { type: l.type, base: parte(l.base), rate_pct: l.rate_pct, amount: parte(l.amount) }
        if ((TRIBUTOS_EDITAVEIS as readonly string[]).includes(l.type)) daVendaTrib[l.type as TributoEditavel] = { base: prop.base, p: r4(l.rate_pct * 100), v: prop.amount }
        tributos.push(prop)
    }
    for (const tipo of TRIBUTOS_EDITAVEIS) {
        const aj = ajustes[tipo]
        if (!aj) continue
        if (!(aj.motivo ?? '').trim()) { pend.push({ campo: tipo, oQue: `o ${tipo} foi trocado à mão sem motivo: o ajuste não vale até ter um` }); continue }
        const doTipo = tributos.filter((t) => t.type === tipo)
        if (doTipo.length > 1) { pend.push({ campo: tipo, oQue: `a venda gravou mais de uma linha de ${tipo} neste item: o ajuste manual não sabe qual trocar` }); continue }
        const atual = doTipo[0] ?? null
        const base = typeof aj.base === 'number' ? r2(aj.base) : atual?.base ?? null
        const p = typeof aj.aliquota === 'number' ? r4(aj.aliquota) : atual ? r4(atual.rate_pct * 100) : null
        if (base === null || p === null) { pend.push({ campo: tipo, oQue: `a venda não gravou o ${tipo} deste item, e o ajuste manual não trouxe a base e a alíquota` }); continue }
        const calculado = r2(r2(base) * p / 100)
        const tocouBaseOuAliquota = typeof aj.base === 'number' || typeof aj.aliquota === 'number'
        const valor = typeof aj.valor === 'number' ? r2(aj.valor) : tocouBaseOuAliquota || !atual ? calculado : atual.amount
        const novo: TributoGravado = { type: tipo, base, rate_pct: p / 100, amount: valor }
        if (atual) tributos[tributos.indexOf(atual)] = novo
        else tributos.push(novo)
        manuaisT.push(tipo)
        if (Math.abs(centavos(calculado) - centavos(valor)) > 1) {
            avisos.push({ campo: tipo, oQue: `base ${reais(base)} × alíquota ${porcento(p)} = ${reais(calculado)}, e o valor escrito é ${reais(valor)} (diferença acima de 1 centavo: a SEFAZ pode rejeitar)` })
        }
        difImpostos += valor - (atual ? (daVendaTrib[tipo]?.v ?? atual.amount) : 0)
    }

    const item: ItemLido = {
        ...it, quantidade: q, valorUnitario: vUnCom,
        desconto: it.desconto === null ? null : parte(it.desconto), frete: it.frete === null ? null : parte(it.frete), outras: it.outras === null ? null : parte(it.outras),
        tributos: linhas === null && tributos.length === 0 ? null : tributos,
    }
    const diferencaValor = r2(vProd - vProdDaVenda)
    if (!excluido && (manualV || manuaisT.length)) {
        const partes = [diferencaValor ? `o valor do item difere do da venda em ${reais(diferencaValor)}` : '', r2(difImpostos) ? `os impostos, em ${reais(r2(difImpostos))}` : ''].filter(Boolean)
        if (partes.length) avisos.push({ campo: 'edição manual', oQue: `${partes.join(' e ')}; a venda, o Fluxo de Caixa e a DRE NÃO mudam (a venda é o fato comercial)` })
    }
    return {
        item, excluido, vProd,
        daVenda: { vUnCom: it.valorUnitario, vProd: vProdDaVenda, tributos: daVendaTrib },
        manual: { vUnCom: manualV, tributos: manuaisT },
        linha: {
            saleItemId: it.saleItemId, descricao: it.produto?.nome ?? it.descricaoManual ?? '—', unidade: (it.produto?.unidade ?? '').trim().toUpperCase() || null,
            vendido: Q, jaEmOutras, nestaNota: q, saldoDepois, excluido, diferencaValor: excluido ? 0 : diferencaValor, diferencaImpostos: excluido ? 0 : r2(difImpostos),
        },
        pendencias: excluido ? [] : pend, avisos: excluido ? [] : avisos,
    }
}

/** A escolha inicial de uma nota nova da venda: TODOS os itens de produto, com a quantidade cheia da venda (a confecção da nota ajusta). */
export function escolhaInicialDosItens(itens: readonly ItemLido[]): Record<string, EscolhaDoItem> {
    const out: Record<string, EscolhaDoItem> = {}
    for (const it of itens) if (!it.serviceId) out[it.saleItemId] = { quantidade: it.quantidade }
    return out
}

// ── o histórico (auditoria) ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type EntradaDoHistorico = {
    em: string; por: string | null; porNome: string | null
    /** ITENS_ENVIADOS: itens da emissão por cliente e família entraram na nota; ITEM_ACRESCENTADO: um item do cadastro na nota manual. */
    tipo: 'CRIADA' | 'AJUSTE' | 'AJUSTE_DESFEITO' | 'DESCARTADA' | 'ITENS_ENVIADOS' | 'ITEM_ACRESCENTADO'
    saleItemId?: string | null; item?: string | null; campo?: string | null
    /** de/para: o valor escrito à mão; nulo = o que vem da venda (proporcional). */
    de?: number | null; para?: number | null; motivo?: string | null
}
export type MudancaManual = Omit<EntradaDoHistorico, 'em' | 'por' | 'porNome'>

const ROTULO_DO_CAMPO = { base: 'base', aliquota: 'alíquota (%)', valor: 'valor' } as const

/** O que a edição manual mudou entre duas versões das escolhas: uma entrada por campo trocado (com o motivo), ou desfeito (volta ao da venda). */
export function mudancasManuais(antes: Readonly<Record<string, EscolhaDoItem>> | null | undefined, depois: Readonly<Record<string, EscolhaDoItem>> | null | undefined, nomes: Readonly<Record<string, string>>): MudancaManual[] {
    const out: MudancaManual[] = []
    const ids = [...new Set([...Object.keys(antes ?? {}), ...Object.keys(depois ?? {})])].sort()
    for (const id of ids) {
        const a = antes?.[id] ?? {}
        const d = depois?.[id] ?? {}
        const item = nomes[id] ?? id
        const va = a.valorUnitario ?? null
        const vd = d.valorUnitario ?? null
        if (vd && (!va || va.valor !== vd.valor || va.motivo !== vd.motivo)) out.push({ tipo: 'AJUSTE', saleItemId: id, item, campo: 'valor unitário', de: va?.valor ?? null, para: vd.valor, motivo: vd.motivo })
        else if (va && !vd) out.push({ tipo: 'AJUSTE_DESFEITO', saleItemId: id, item, campo: 'valor unitário', de: va.valor, para: null, motivo: null })
        for (const t of TRIBUTOS_EDITAVEIS) {
            const ta = a.tributos?.[t] ?? null
            const td = d.tributos?.[t] ?? null
            for (const k of ['base', 'aliquota', 'valor'] as const) {
                const xa = typeof ta?.[k] === 'number' ? (ta[k] as number) : null
                const xd = typeof td?.[k] === 'number' ? (td[k] as number) : null
                const campo = `${t} · ${ROTULO_DO_CAMPO[k]}`
                if (xd !== null && (xa !== xd || ta?.motivo !== td?.motivo)) out.push({ tipo: 'AJUSTE', saleItemId: id, item, campo, de: xa, para: xd, motivo: td?.motivo ?? null })
                else if (xa !== null && xd === null) out.push({ tipo: 'AJUSTE_DESFEITO', saleItemId: id, item, campo, de: xa, para: null, motivo: null })
            }
        }
    }
    return out
}
