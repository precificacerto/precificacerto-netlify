/**
 * A PRECIFICAÇÃO FINAL DO ORÇAMENTO I.A. — o modo "orçamento" da tela de Produtos (o 1b, decisão 2 do dono do produto, 09/11/2026):
 * "um modo 'orçamento' no componente, sem segunda cópia da precificação". O cálculo é o MESMO de Produtos (`doProductCalc` →
 * `calculatePricing`, e o `ProductPrice` intocado); este módulo só decide DE ONDE vem a entrada, e o que falta para o preço sair.
 *
 * Puro e sem banco: a tela e a rota leem as MESMAS regras (`copia-divergente.md`).
 *
 *   - A ENTRADA DO MOTOR (`entradaDoMotor`) é o único ponto em que os dois modos divergem no cálculo. No modo "produto" ela devolve o que a
 *     tela de Produtos sempre usou (a soma dos itens e os minutos digitados); no modo "orçamento", a forma da D2: o LÍQUIDO DOS MATERIAIS e os
 *     MINUTOS somados dos itens calculados — nunca a fabricação no custo (ela entra pelos minutos, ou entraria duas vezes).
 *   - A RECONCILIAÇÃO DA D2 NA TELA (`reconciliacaoNaTela`): o custo do produto que o motor da tela formou tem de ser a soma das linhas do
 *     orçamento (líquido + fabricação), ao centavo. Diferente é FALTA, e o preço não se grava: a configuração de mão de obra mudou depois do
 *     cálculo, ou o cálculo e a tela leram outra coisa — número que não fecha não vira preço.
 *   - O ESTADO DO CÁLCULO (`estadoDoCalculo`): "cálculo incompleto — recalcule" quando algum item aponta um cálculo e o orçamento está sem os
 *     totais (o passo zero de `calcularOrcamento` os anulou e a escrita parou no meio), ou quando parte dos itens não tem cálculo.
 *   - OS IMPOSTOS SÃO OS DA EMPRESA (dono do produto, 11/11/2026: "A empresa é a fonte única"): ICMS, PIS, COFINS, IBS e CBS do orçamento
 *     vêm SEMPRE das credenciais gravadas no onboarding (`tenant_settings` e `tenants`) — nunca do produto, do NCM ou de digitação na tela.
 *     ICMS = a alíquota interna da UF da empresa (`brazilian_states`); PIS/COFINS = pelo regime (Lucro Real 9,25% não cumulativo, sobre a base
 *     sem o ICMS); IBS e CBS = `ibs_reference_pct` e `cbs_reference_pct`, e NULO não é zero: não entra, e não impede o preço. A única falta é a
 *     da UF ou do ICMS interno dela (`FALTA_DA_REFERENCIA_DO_TENANT`) — nunca um zero inventado.
 *   - O FISCAL É AUTOMÁTICO E INVISÍVEL (`PRESET_DA_COMERCIALIZACAO`, 11/11/2026): INTRAESTADUAL, CONSUMIDOR_FINAL, sem UF de destino e sem
 *     NCM; a tela não o pergunta nem o mostra, e o servidor grava sempre o preset (`validarGravacao`). Venda interestadual e comprador
 *     contribuinte voltam num PR próprio — hoje não há caminho manual, de propósito. `faltasDoFiscal` continua conferindo a forma (a CHECK
 *     `orcamentista_orcamento_uf_destino_do_escopo` e a do NCM), e o preset passa nela.
 */
import type { TributosManuais } from './tributos-manuais'

/** O item do orçamento como a precificação o lê: os valores que `calcularOrcamento` gravou (nulos antes do cálculo). */
export type ItemNaPrecificacao = {
    id: string
    ordem: number
    tipologia: string | null
    largura_mm: number | null
    altura_mm: number | null
    quantidade: number
    calculo_id: string | null
    calculado_em: string | null
    atualizado_em: string | null
    custo_bruto_materiais: number | null
    custo_liquido_materiais: number | null
    tempo_fabricacao_min: number | null
    valor_minuto: number | null
    custo_fabricacao: number | null
    custo_liquido_total: number | null
    /**
     * A família do item tem MÃO DE OBRA PRODUTIVA de uma vertente (dono do produto, 08/12/2026), lida da base de conhecimento na hora de
     * precificar: a fabricação dele foi calculada pelo valor do minuto da vertente e entra no motor em R$, não pelos minutos da principal.
     * Ausente = a principal.
     */
    mao_de_obra_da_vertente?: boolean
}
export type EscopoDaVenda = 'INTRAESTADUAL' | 'INTERESTADUAL'
export type TipoDeComprador = 'CONSUMIDOR_FINAL' | 'CONTRIBUINTE_PJ'
export type OrcamentoNaPrecificacao = {
    id: string
    numero: number
    /** O NÚMERO EXIBIDO (23/11/2026), só para a tela: `<levantamento>-<SIGLA>`; ausente, vale o número próprio. */
    numero_exibido?: string
    nome: string
    comissao_percentual: number | null
    reserva_tecnica_percentual: number | null
    lucro_projetado_percentual: number | null
    valor_total_bruto: number | null
    valor_total_liquido: number | null
    valor_venda: number | null
    /** a operação interna gravada com a venda (20261110000001); nula enquanto não há preço */
    valor_operacao_interna: number | null
    ncm_code: string | null
    sale_scope: EscopoDaVenda | null
    buyer_type: TipoDeComprador | null
    uf_destino: string | null
    itens: ItemNaPrecificacao[]
    /** Tributos editados a mão (0044, 20261127000001); nulo = nada editado ou coluna ainda não aplicada. */
    tributos_manuais?: TributosManuais | null
    /**
     * O CNPJ da família (07/12/2026): o regime e o DAS do CNPJ a que as famílias do orçamento estão vinculadas, só para a tela. Ausente/nulo = sem vínculo: vale o
     * regime da empresa. `cnpj_da_familia_recusa`: as famílias estão em CNPJs diferentes (o orçamento tem um regime só).
     */
    cnpj_da_familia?: { regime: 'LUCRO_REAL' | 'SIMPLES_NACIONAL'; das_pct: number | null } | null
    cnpj_da_familia_recusa?: string | null
    /**
     * O FORMATO do orçamento (dono do produto, 23/11/2026): o das famílias dos itens — REVENDA espelha o produto de revenda da tela de produto
     * (sem mão de obra de produção, com a margem de contribuição); FABRICACAO é o de sempre. Sem formato que valha, a recusa nomeada.
     */
    formato: FormatoDoOrcamento
}

/** O formato que vale, ou a razão de não haver um. Para separar as duas formas, use `'recusa' in f`. */
export type FormatoDoOrcamento = { formato: 'FABRICACAO' | 'REVENDA' } | { recusa: string }
export const FRASE_ITEM_SEM_FAMILIA = (ordens: readonly number[]) =>
    `${ordens.length > 1 ? `os itens ${ordens.join(', ')} não têm` : `o item ${ordens[0]} não tem`} família gravada: recalcule o orçamento`
export const fraseDaFamiliaSemFormato = (familias: readonly string[]) =>
    `o formato (fabricação ou revenda) da família ${familias.join(', ')}: escolha-o na base de conhecimento da empresa`
export const fraseDosFormatosMisturados = (fabricacao: readonly string[], revenda: readonly string[]) =>
    `o orçamento junta família de fabricação (${fabricacao.join(', ')}) e de revenda (${revenda.join(', ')}): cada uma é precificada no seu orçamento`
export const FRASE_ORCAMENTO_SEM_ITEM_PARA_O_FORMATO = 'o formato do orçamento: ele não tem item'

/**
 * O FORMATO do orçamento pelas famílias dos itens. `formatos` é o da família na conta (`orcamentista_materia_prima.formato`): ausente no mapa,
 * ou null, é "não escolhido" — recusa, nunca a fabricação por omissão. Duas instâncias da mesma família com formatos diferentes já vêm como
 * recusa da leitura. Fabricação e revenda no mesmo orçamento é recusa: o preço é formado uma vez por orçamento, com um tipo de produto só.
 */
export function formatoDoOrcamento(
    itens: ReadonlyArray<{ ordem: number; familia: string | null }>,
    formatos: ReadonlyMap<string, 'FABRICACAO' | 'REVENDA' | null>,
): FormatoDoOrcamento {
    if (itens.length === 0) return { recusa: FRASE_ORCAMENTO_SEM_ITEM_PARA_O_FORMATO }
    const semFamilia = itens.filter((i) => i.familia === null || i.familia === '').map((i) => i.ordem)
    if (semFamilia.length) return { recusa: FRASE_ITEM_SEM_FAMILIA(semFamilia) }
    const familias = [...new Set(itens.map((i) => i.familia as string))].sort()
    const semFormato = familias.filter((f) => (formatos.get(f) ?? null) === null)
    if (semFormato.length) return { recusa: fraseDaFamiliaSemFormato(semFormato) }
    const de = (x: 'FABRICACAO' | 'REVENDA') => familias.filter((f) => formatos.get(f) === x)
    if (de('FABRICACAO').length && de('REVENDA').length) return { recusa: fraseDosFormatosMisturados(de('FABRICACAO'), de('REVENDA')) }
    return { formato: de('REVENDA').length ? 'REVENDA' : 'FABRICACAO' }
}
/** O tipo do produto que a precificação usa: o da tela de produto — Revenda (produto acabado) na família de revenda, Produzido no resto. */
export const tipoDoProdutoDoOrcamento = (o: Pick<OrcamentoNaPrecificacao, 'formato'>): 'PRODUZIDO' | 'REVENDA' =>
    ('formato' in o.formato && o.formato.formato === 'REVENDA' ? 'REVENDA' : 'PRODUZIDO')

/** O cabeçalho fixo do orçamento na tela (decisão 1): só leitura, e nunca gravado em `products`. */
export const CABECALHO_FIXO = { tipo: 'Produzido', unidade: 'UN', secao: 'Precificação' } as const

export const FRASE_CALCULO_INCOMPLETO = 'Cálculo incompleto — recalcule.'
export const FRASE_SEM_CALCULO = 'O orçamento ainda não foi calculado: calcule antes de precificar.'
export const FRASE_CALCULO_DESATUALIZADO = 'Itens alterados depois do cálculo — recalcule.'
export const FALTA_DA_REFERENCIA_DO_TENANT = 'as credenciais fiscais da empresa: o ICMS e o PIS/COFINS do orçamento saem do regime e da UF da '
    + 'empresa, e a UF dela ou o ICMS interno dessa UF não estão cadastrados — complete o cadastro da empresa'
export const faltaDoNcmFora = (ncm: string) => `o NCM inteiro, de oito dígitos (0000.00.00): "${ncm}" é um nível da hierarquia e não resolve alíquota`
export const faltaDaAliquotaDoNcm = (ncm: string) => `a alíquota de PIS/COFINS do NCM ${ncm}: a tabela de NCM não a trouxe`
export const FALTA_DO_ESCOPO = 'o escopo da venda (dentro ou fora do estado)'
export const FALTA_DO_COMPRADOR = 'o tipo de comprador'
export const FALTA_DA_UF = 'a UF de destino: a venda é interestadual'
export const SOBRA_DA_UF = 'a UF de destino só existe na venda interestadual: tire a UF ou mude o escopo'
export const faltaDaReconciliacao = (somaDasLinhas: number, custoDoMotor: number) =>
    `o custo do produto (R$ ${custoDoMotor.toFixed(2)}) igual à soma das linhas do orçamento (R$ ${somaDasLinhas.toFixed(2)}): ` +
    'a mão de obra ou o material mudou depois do cálculo — recalcule'

/** A forma da folha do NCM, a mesma da CHECK `orcamentista_orcamento_ncm_forma` (a da tabela `ncm_codes`). */
export const FORMA_DO_NCM = /^[0-9]{4}\.[0-9]{2}\.[0-9]{2}$/
/** A UF como `brazilian_states.code` a guarda: duas letras maiúsculas. Quem confere que existe é a FK. */
export const FORMA_DA_UF = /^[A-Z]{2}$/

export type EstadoDoCalculo = 'sem_itens' | 'sem_calculo' | 'incompleto' | 'desatualizado' | 'completo'

/**
 * O estado do cálculo gravado. "Incompleto" é o caso que o passo zero produz quando a escrita para no meio: itens apontando um cálculo e o
 * orçamento sem os totais — ou parte dos itens calculada e parte não. "Desatualizado": um item foi alterado à mão depois do cálculo.
 */
export function estadoDoCalculo(orc: Pick<OrcamentoNaPrecificacao, 'valor_total_bruto' | 'valor_total_liquido' | 'itens'>): EstadoDoCalculo {
    if (orc.itens.length === 0) return 'sem_itens'
    const calculados = orc.itens.filter((i) => i.calculo_id !== null)
    const semTotais = orc.valor_total_bruto === null || orc.valor_total_liquido === null
    if (calculados.length === 0) return 'sem_calculo'
    if (semTotais || calculados.length < orc.itens.length) return 'incompleto'
    // o item de REVENDA não fabrica: tempo, valor do minuto e custo de fabricação são nulos JUNTOS (a CHECK do banco liga os três) — nulo ali não é falta.
    // Fabricação pela metade (custo sem tempo, ou tempo sem custo) é incompleto
    const fabricacaoPelaMetade = (i: ItemNaPrecificacao) => (i.tempo_fabricacao_min === null) !== (i.custo_fabricacao === null)
    if (orc.itens.some((i) => i.custo_liquido_materiais === null || i.custo_liquido_total === null || fabricacaoPelaMetade(i))) return 'incompleto'
    if (orc.itens.some((i) => i.calculado_em !== null && i.atualizado_em !== null && Date.parse(i.atualizado_em) > Date.parse(i.calculado_em))) return 'desatualizado'
    return 'completo'
}
export const FRASE_DO_ESTADO: Record<Exclude<EstadoDoCalculo, 'completo'>, string> = {
    sem_itens: 'O orçamento não tem nenhum item.',
    sem_calculo: FRASE_SEM_CALCULO,
    incompleto: FRASE_CALCULO_INCOMPLETO,
    desatualizado: FRASE_CALCULO_DESATUALIZADO,
}

/** O modo da tela. Sem orçamento é o modo "produto" — o de sempre, e o default. */
export type ModoDaPrecificacao = { tipo: 'produto' } | { tipo: 'orcamento'; itens: readonly ItemNaPrecificacao[] }
export const MODO_PRODUTO: ModoDaPrecificacao = { tipo: 'produto' }

/**
 * A ENTRADA DO MOTOR. No modo "produto", o que a tela de Produtos sempre passou ao `calculatePricing` (a soma dos itens e os minutos
 * digitados). No modo "orçamento", a forma da D2 (`entradaDaPrecificacao` do 1a): Σ líquido dos materiais e Σ minutos dos itens.
 */
export function entradaDoMotor(
    modo: ModoDaPrecificacao,
    produto: { itemsPriceSum: number; workloadMinutes: number },
): { totalItemsCost: number; productWorkloadMinutes: number; maoDeObraDasVertentes: number } {
    if (modo.tipo === 'orcamento') {
        // a PRINCIPAL entra pelos minutos (o valor do minuto da empresa); a VERTENTE, pela fabricação que o cálculo gravou com o valor do
        // minuto dela — nunca pelos dois, ou a fabricação entraria duas vezes (dono do produto, 08/12/2026)
        const daPrincipal = modo.itens.filter((i) => !i.mao_de_obra_da_vertente)
        const daVertente = modo.itens.filter((i) => i.mao_de_obra_da_vertente)
        return {
            totalItemsCost: modo.itens.reduce((t, i) => t + (i.custo_liquido_materiais ?? 0), 0),
            productWorkloadMinutes: daPrincipal.reduce((t, i) => t + (i.tempo_fabricacao_min ?? 0), 0),
            maoDeObraDasVertentes: daVertente.reduce((t, i) => t + (i.custo_fabricacao ?? 0), 0),
        }
    }
    return { totalItemsCost: produto.itemsPriceSum, productWorkloadMinutes: produto.workloadMinutes, maoDeObraDasVertentes: 0 }
}

/** A soma das linhas do orçamento como a borda direita as mostra: o líquido dos materiais mais a fabricação. */
export const somaDasLinhas = (itens: readonly ItemNaPrecificacao[]) =>
    itens.reduce((t, i) => t + (i.custo_liquido_materiais ?? 0) + (i.custo_fabricacao ?? 0), 0)

/**
 * A MÃO DE OBRA PRODUTIVA do produto que o orçamento vira na tabela do vendedor (16/11/2026): a soma da FABRICAÇÃO das esquadrias, ao centavo.
 * Vai a `products.productive_labor_total`, a fonte canônica que o orçamento comercial lê primeiro (`resolveProductLaborTotal`); com o
 * `cost_total` (materiais + fabricação, o custo que a tela formou), a decomposição separa materiais e mão de obra sem inferir nada.
 */
export const fabricacaoDoOrcamento = (itens: readonly ItemNaPrecificacao[]) =>
    Math.round(itens.reduce((t, i) => t + (i.custo_fabricacao ?? 0), 0) * 100) / 100

/**
 * A RECONCILIAÇÃO DA D2, sobre o número que a TELA formou: o custo do produto do motor (`productCost`, o CMV) contra a soma das linhas. O
 * motor arredonda o custo dos itens e a mão de obra ao centavo (`pricing-engine.ts`, passos 1 e 2); as linhas, não: a diferença cabe num
 * centavo — o mesmo limite do teste da D2 no servidor.
 */
export function reconciliacaoNaTela(itens: readonly ItemNaPrecificacao[], custoDoMotor: number) {
    const soma = somaDasLinhas(itens)
    const diferenca = custoDoMotor - soma
    return { fecha: Math.abs(diferenca) <= 0.01, somaDasLinhas: soma, custoDoMotor, diferenca }
}

export type FiscalDaTela = {
    ncm_code: string | null
    sale_scope: EscopoDaVenda | null
    buyer_type: TipoDeComprador | null
    uf_destino: string | null
}

/**
 * O PRESET da comercialização do orçamento I.A. (dono do produto, 11/11/2026), gravado na criação e em toda precificação: dentro do estado,
 * para consumidor final, sem UF de destino (a CHECK `orcamentista_orcamento_uf_destino_do_escopo` a obriga nula fora do INTERESTADUAL) e sem NCM.
 */
export const PRESET_DA_COMERCIALIZACAO = { sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null as null, ncm_code: null as null } as const

/**
 * O MODELO decide de onde vêm os tributos (dono do produto, 11/11/2026): na FABRICAÇÃO/INDUSTRIALIZAÇÃO, NCM, ICMS, PIS, COFINS, IBS e CBS vêm
 * do onboarding da empresa; na REVENDA, NCM e ICMS vêm de CADA PRODUTO — outro contexto, que não entra agora. O orçamento I.A. é de esquadrias:
 * industrialização (o cabeçalho fixo, `CABECALHO_FIXO.tipo` = Produzido). A amarração "imposto da empresa" pertence a ESTE caminho, e não ao
 * motor nem ao caminho compartilhado: a revenda não a herda por acidente.
 */
export type ModeloDoOrcamento = 'PRODUZIDO' | 'REVENDA'
export const MODELO_DO_ORCAMENTO_IA: ModeloDoOrcamento = 'PRODUZIDO'
export const FRASE_FISCAL_DA_REVENDA = 'o fiscal do orçamento de revenda (o NCM e o ICMS de cada produto) ainda não existe: só o orçamento de '
    + 'industrialização é precificado'
/** O fiscal que se GRAVA no orçamento do modelo: o preset na industrialização; na revenda, recusa nomeada (ainda não existe). */
export function fiscalDoOrcamento(modelo: ModeloDoOrcamento): { fiscal: FiscalDaTela } | { recusa: string } {
    if (modelo === 'PRODUZIDO') return { fiscal: { ...PRESET_DA_COMERCIALIZACAO } }
    return { recusa: FRASE_FISCAL_DA_REVENDA }
}

/**
 * O FISCAL GRAVADO QUE DIVERGE DO PRESET (dono do produto, 11/11/2026: "aviso, não recusa"). Sem seletor na tela, um valor fora do preset só
 * chega por fora do código (SQL); o GET o compara, a tela avisa o que está gravado e que o salvar volta ao preset, e o salvar REGISTRA no
 * rastro o que sobrescreveu. O ausente (NULO, o orçamento nascido antes do preset) NÃO é divergência: preenchê-lo não sobrescreve nada.
 */
export type CampoDivergente = { campo: keyof FiscalDaTela; gravado: string; preset: string | null }
const CAMPOS_DO_FISCAL = ['sale_scope', 'buyer_type', 'uf_destino', 'ncm_code'] as const
const ROTULO_DO_CAMPO_FISCAL: Record<keyof FiscalDaTela, string> = {
    sale_scope: 'o escopo da venda', buyer_type: 'o tipo de comprador', uf_destino: 'a UF de destino', ncm_code: 'o NCM',
}
export function fiscalDivergente(o: FiscalDaTela): CampoDivergente[] {
    const preset: FiscalDaTela = PRESET_DA_COMERCIALIZACAO
    return CAMPOS_DO_FISCAL.flatMap((campo) => {
        const gravado = o[campo]
        return gravado !== null && gravado !== undefined && gravado !== preset[campo] ? [{ campo, gravado: String(gravado), preset: preset[campo] }] : []
    })
}
export const fraseDoFiscalDivergente = (d: readonly CampoDivergente[]) =>
    `Este orçamento tem gravado ${d.map((x) => `${ROTULO_DO_CAMPO_FISCAL[x.campo]} ${x.gravado}`).join(', ')}. Ao salvar, o fiscal volta ao padrão `
    + '(dentro do estado, consumidor final, sem UF de destino e sem NCM), e o que for sobrescrito fica registrado.'
/** A parte do rastro: `campo:gravado->preset`, separados por `;`. */
export const rastroDoFiscalSobrescrito = (d: readonly CampoDivergente[]) => d.map((x) => `${x.campo}:${x.gravado}->${x.preset ?? 'null'}`).join(';')

/** As faltas do bloco fiscal, cada uma nomeada. A tela e a rota recusam pelas mesmas. O NCM ausente NÃO é falta (11/11/2026). */
export function faltasDoFiscal(f: FiscalDaTela): string[] {
    const faltas: string[] = []
    const ncm = f.ncm_code?.trim() ?? ''
    if (ncm !== '' && !FORMA_DO_NCM.test(ncm)) faltas.push(faltaDoNcmFora(ncm))
    if (f.sale_scope === null) faltas.push(FALTA_DO_ESCOPO)
    if (f.buyer_type === null) faltas.push(FALTA_DO_COMPRADOR)
    const uf = f.uf_destino?.trim() ?? ''
    if (f.sale_scope === 'INTERESTADUAL' && uf === '') faltas.push(FALTA_DA_UF)
    if (f.sale_scope !== 'INTERESTADUAL' && uf !== '') faltas.push(SOBRA_DA_UF)
    return faltas
}

/**
 * TODAS as faltas da precificação do orçamento, na ordem em que o vendedor as resolve: o cálculo, o fiscal, a alíquota do NCM e a
 * reconciliação. Vazia = o preço pode ser gravado.
 */
/** A família é do Simples Nacional e o DAS não existe: nulo não é zero, e o preço não se forma (`ausente-vs-falso`). Também é dita pelo servidor (`preco-do-orcamento.ts`). */
export const FALTA_DA_ALIQUOTA_DO_DAS = 'a alíquota do DAS do CNPJ do Simples Nacional desta família (informe no onboarding): sem ela o preço não se forma'

export function faltasDaPrecificacao(args: {
    orcamento: OrcamentoNaPrecificacao
    fiscal: FiscalDaTela
    /** `null`: o regime não apura PIS/COFINS pelo NCM; `true`/`false`: a tabela trouxe a alíquota do NCM ou não. */
    aliquotaDoNcm: boolean | null
    /**
     * A referência fiscal da empresa (sem NCM, que é sempre o caso do orçamento): `null` = o regime não apura ICMS e PIS/COFINS por ela;
     * `true`/`false` = a UF e o ICMS interno dela estão cadastrados ou não. Obrigatório: ausente não é "tem" (`construtor-empobrecido.md`).
     */
    referenciaDoTenant: boolean | null
    custoDoMotor: number
    /** A alíquota do DAS que a tela usa (a calculada, ou a que o usuário trocou). SÓ no orçamento de família do Simples; ausente = não é do Simples. */
    dasDaTela?: number | null
    /** As famílias do orçamento em CNPJs diferentes: a recusa do servidor, dita na tela. */
    recusaDoCnpjDaFamilia?: string | null
}): string[] {
    const faltas: string[] = []
    const estado = estadoDoCalculo(args.orcamento)
    if (estado !== 'completo') faltas.push(FRASE_DO_ESTADO[estado])
    // o formato que não vale (23/11/2026): a falta nomeada; o orçamento sem item já tem a dele
    if ('recusa' in args.orcamento.formato && estado !== 'sem_itens') faltas.push(args.orcamento.formato.recusa)
    if (args.recusaDoCnpjDaFamilia) faltas.push(args.recusaDoCnpjDaFamilia)
    if ('dasDaTela' in args && !(typeof args.dasDaTela === 'number' && Number.isFinite(args.dasDaTela) && args.dasDaTela > 0 && args.dasDaTela < 100)) faltas.push(FALTA_DA_ALIQUOTA_DO_DAS)
    faltas.push(...faltasDoFiscal(args.fiscal))
    const ncm = args.fiscal.ncm_code?.trim() ?? ''
    if (args.aliquotaDoNcm === false && FORMA_DO_NCM.test(ncm)) faltas.push(faltaDaAliquotaDoNcm(ncm))
    if (ncm === '' && args.referenciaDoTenant === false) faltas.push(FALTA_DA_REFERENCIA_DO_TENANT)
    if (estado === 'completo') {
        const r = reconciliacaoNaTela(args.orcamento.itens, args.custoDoMotor)
        if (!r.fecha) faltas.push(faltaDaReconciliacao(r.somaDasLinhas, r.custoDoMotor))
    }
    return faltas
}

/** O rótulo de cada esquadria na lista de itens da tela. */
export const rotuloDoItem = (i: Pick<ItemNaPrecificacao, 'ordem' | 'tipologia' | 'largura_mm' | 'altura_mm'>) =>
    `Item ${i.ordem}${i.tipologia ? ` — ${i.tipologia}` : ''}${i.largura_mm && i.altura_mm ? ` ${i.largura_mm} x ${i.altura_mm} mm` : ''}`

/** O que a tela grava no orçamento ao salvar a precificação — e nada em `products`. */
export type GravacaoDaPrecificacao = FiscalDaTela & {
    valor_venda: number
    /** A "Total Operação Interna" que a tela mostrou, em CENTAVOS exatos (20261110000001): é ela que o arquivo reparte pelos itens. */
    valor_operacao_interna: number
    /** 0071: IBS, CBS, IS e IPI em R$ como a tela os formou; só alimenta o detalhe do snapshot por item (ausente = o detalhe fica ausente). */
    por_fora?: { ibs: number; cbs: number; is: number; ipi: number }
    comissao_percentual: number
    reserva_tecnica_percentual: number
    lucro_projetado_percentual: number
    /** Só quando a tela falou nos tributos manuais: o objeto validado, ou null para limpar. Ausente = a gravação não os toca. */
    tributos_manuais?: TributosManuais | null
}

/**
 * Para onde o orçamento salvo vai como produto: a tabela do vendedor da conversa, ou o aviso nomeado de por que não vai (16/11/2026). Desde 23/12/2026
 * o servidor JÁ GRAVOU o produto quando responde: `produto` é o que ele gravou (nulo quando não gravou, e então `aviso` diz por quê).
 */
export type DestinoDoProdutoDoOrcamento = {
    tabela: { id: string; nome: string } | null
    aviso: string | null
    produto?: { id: string; code: string; sale_price: number; commission_table_id: string } | null
}

// ── A OPERAÇÃO INTERNA (20261110000001, dono do produto, 10/11/2026) ─────────────────────────────────────────────────────────────
const emCentavos = (v: number) => Math.round(v * 100)
const reaisBR = (c: number) => `R$ ${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const faltaDaInternaDivergente = (interna: number, precificado: number) =>
    `a operação interna (${reaisBR(emCentavos(interna))}) diverge do valor do produto precificado (${reaisBR(emCentavos(precificado))}) em mais de um centavo: `
    + 'a matriz não governou o preço, e nenhum dos dois serve para o arquivo — confira os acréscimos da precificação'
export const FALTA_DA_INTERNA = 'a operação interna: a precificação não a formou'

/**
 * A interna que se GRAVA: a "Total Operação Interna" da tela, arredondada ao centavo (a CHECK `operacao_interna_ao_centavo`). Ela e o "Valor do
 * produto precificado" são o mesmo número quando a matriz governa o preço; divergindo em MAIS DE UM CENTAVO, o salvar RECUSA nomeando (decisão do
 * dono do produto, 10/11/2026: "nenhum dos dois serve"). Um centavo é a tolerância do arredondamento dos dois lados.
 */
export function internaParaGravar(operacaoInterna: number, valorPrecificado: number): { interna: number } | { falta: string } {
    const i = emCentavos(operacaoInterna)
    if (!Number.isFinite(operacaoInterna) || i <= 0) return { falta: FALTA_DA_INTERNA }
    if (Math.abs(emCentavos(valorPrecificado) - i) > 1) return { falta: faltaDaInternaDivergente(operacaoInterna, valorPrecificado) }
    return { interna: i / 100 }
}
