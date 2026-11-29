import { ChangeEvent, FC, ReactNode, useEffect } from 'react'
import { Button, Card, Divider, Tag, Tooltip } from 'antd'
import { CalculatorOutlined, InfoCircleOutlined } from '@ant-design/icons'
import { PercentInput } from '@/components/percent-input.component'
import { getMonetaryValue } from '@/utils/get-monetary-value'
import { resolveIvaDualEffectiveRate } from '@/utils/item-tax-rates'
import { externalOpsCoefficientToFreeze } from '@/utils/product-price-construction'
import { formarPrecoDoProduto } from '@/utils/preco-do-produto'
// `apenasTributosQueExistem` SAIU deste import em 11/10/2026: os dois blocos por fora passaram
// a usar `apenasTributosPorFora`, que já compõe os dois eixos. `tributoExisteNoSegmento` fica —
// a linha do ICMS (`:337`) continua lendo só o eixo do segmento, porque o ICMS é POR DENTRO e
// não participa desta rodada.
// O segundo eixo da matriz — REGIME × tributo. `apenasTributosPorFora` é a conjunção dos dois
// eixos, e é ela que decide os dois blocos por fora. Ver `por-fora-por-regime.ts`.
import { apenasTributosPorFora, tributosPorForaDoRegime } from '@/utils/por-fora-por-regime'
import { LABEL_DO_BLOCO } from '@/utils/compromissos-financeiros'
import { computeAdvancedOutsideTaxes, type AdvancedOutsideParams } from '@/utils/icms-st-difal'
import { TaxDecompositionPanel } from './tax-decomposition-panel.component'
import { ProductPriceInfoType } from './content.component'
import { CalcBaseType } from '@/types/calc-base.type'
import { LoggedUser } from '@/types/logged-user.type'
import { FormInstance } from 'antd/lib/form/Form'
import { useDevice } from '@/contexts/device.context'
import { faltasDosTributosPorDentro } from '@/utils/tributo-por-dentro-informado'
import { ROTULO_DO_TRIBUTO_MANUAL, type ChaveDoTributoManual, type OrigemDoTributo, type SugeridosDasCredenciais } from '@/lib/atendimentos-ia/tributos-manuais'

/**
 * Tributos editáveis à mão no orçamento I.A. (pedido 0044, 27/11/2026). A decisão de 11/11/2026 fica: o valor SUGERIDO vem das credenciais
 * da empresa; o usuário pode trocá-lo, o editado fica marcado "manual" e há um botão para voltar ao valor das credenciais. Sem esta prop
 * (Produtos, e o orçamento sem edição liberada), nada muda na tela.
 */
export type TributosManuaisDaTela = {
  origem: Record<ChaveDoTributoManual, OrigemDoTributo>
  sugeridos: SugeridosDasCredenciais
  /** O PIS/Cofins NOMINAL em uso (o manual, ou o da empresa): o campo editável; o efetivo sai dele × (1 − ICMS). */
  pisCofinsNominal: number | null
  onEditar: (chave: ChaveDoTributoManual, pct: number) => void
  onVoltar: (chave: ChaveDoTributoManual) => void
}
/** Percentual com vírgula e ao menos duas casas (pedido 0044). */
const pctBR = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`

/**
 * O que a tela de preço emite a cada preço formado, POR UNIDADE — UM tipo só, para os quatro pontos que o declaravam à mão (`copia-divergente.md`).
 * `operacaoInterna` é a "Total Operação Interna" (`baseForSalePrice`); `valorPrecificado` é o "Valor do produto precificado" (`linhas.opInterna`).
 * O orçamento I.A. grava a interna e RECUSA salvar quando os dois divergem em mais de um centavo (dono do produto, 10/11/2026).
 */
export type PrecoEmitido = { finalPrice: number; basePrice: number; externalOpsCoefficient: number | null; operacaoInterna: number; valorPrecificado: number }

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 }).format(v)
}

/* EPIC-POR-FORA-V3: parâmetros ICMS-ST/DIFAL/FCP avançados (base 100) — usados só para somar
   (exibição) ao preço final ao cliente. Reutilizado pelos subcomponentes de precificação. */
export type AdvancedTaxParams = AdvancedOutsideParams

interface Props {
  calcBase: CalcBaseType
  productPriceInfo: ProductPriceInfoType
  handleChangePrecificationInputs: (event: ChangeEvent<HTMLInputElement>) => void
  currentUser: LoggedUser
  productForm: FormInstance
  customTaxPercent?: number | null
  onCustomTaxPercentChange?: (value: number) => void
  additionalIrpjPercent?: number
  onAdditionalIrpjChange?: (value: number) => void
  /** `null` = NÃO INFORMADO: no Lucro Real e no Presumido o preço não se forma (`tributo-por-dentro-informado.ts`); nunca vira 0. */
  icmsPct?: number | null
  onIcmsPctChange?: (value: number | null) => void
  pisCofinsLRPct?: number | null
  onPisCofinsLRPctChange?: (value: number | null) => void
  freightValue?: number
  insuranceValue?: number
  accessoryExpensesValue?: number
  /** `null` = a alíquota não existe para a empresa (`ausente-vs-falso.md`): a linha não aparece e o tributo NÃO entra, nem como zero. */
  ibsPct?: number | null
  onIbsPctChange?: (value: number) => void
  cbsPct?: number | null
  onCbsPctChange?: (value: number) => void
  /**
   * Orçamento I.A. (dono do produto, 11/11/2026): ICMS, PIS/COFINS, IBS e CBS vêm SEMPRE das credenciais da empresa — nunca do produto, do
   * NCM ou de digitação na tela do orçamento. Com `true`, as quatro linhas são só leitura.
   */
  impostosDaEmpresa?: boolean
  /** 0044: libera a edição manual dos tributos no orçamento, com a marca e o botão de voltar às credenciais. */
  manuais?: TributosManuaisDaTela
  /* PC-BUG-FATOR-REDUCAO-002 Ponto 1: a redução do IVA Dual é aplicada SOBRE a alíquota
     bruta no cadastro (efetiva = bruta × (1 − redução)). Só IBS/CBS a sofrem.

     SÃO DUAS PROPS e não uma desde 16/09/2026: a redução DECORRE do cClassTrib, e a
     tabela oficial separa `pRedIBS` de `pRedCBS` — o código `200025` (ProUni) tem 60 no
     IBS e 100 na CBS. Percentual inteiro em [0, 100], como a tela usa. */
  ivaReductionIbsPct?: number | null
  ivaReductionCbsPct?: number | null
  isPct?: number
  onIsPctChange?: (value: number) => void
  ipiPct?: number
  onIpiPctChange?: (value: number) => void
  /* R3 — código de base por tributo por fora, gravado no produto. `undefined`/`null` NÃO é o
     código 1: é não classificado, e cai no padrão (IPI e IS no 1, IBS e CBS no 4). */
  ibsBaseCode?: number | null
  cbsBaseCode?: number | null
  isBaseCode?: number | null
  ipiBaseCode?: number | null
  /**
   * R3 — o `c` vai JUNTO do preço, no mesmo evento, de propósito: os dois saem do mesmo
   * cálculo, e separá-los abriria a porta para gravar um coeficiente que não é o desta
   * construção. `null` = a matriz não governou, e não há `c` apurado a congelar.
   */
  onFinalPriceWithTaxesChange?: (data: PrecoEmitido) => void
  /**
   * O preço DEIXOU de se formar (a margem acabou): `onFinalPriceWithTaxesChange` só emite preço positivo, e quem guarda o último emitido
   * ficaria com o de antes. Opcional e só usado pelo modo "orçamento" (o 1b, 09/11/2026); sem ele, nada muda.
   */
  onPrecoNaoFormado?: () => void
  /** As faltas dos tributos por dentro (ICMS, PIS/COFINS não informados), para quem salva recusar pelas MESMAS. */
  onFaltasDosTributosChange?: (faltas: string[]) => void
  /* EPIC-POR-FORA-V3: seção "Alíquotas tributárias adicionais (avançado)" renderizada ACIMA do card de resultado. */
  advancedTaxesSection?: ReactNode
  /* EPIC-POR-FORA-V3: parâmetros ICMS-ST/DIFAL/FCP para somar (apenas EXIBIÇÃO) ao preço final ao cliente. */
  advancedTaxParams?: AdvancedTaxParams
  /* ITEM 1.5: quando TRUE (produto PRODUZIDO/receita), o "Preço de Venda por Unidade", o
     lucro líquido e o valor gravado como sale_price são FRACIONADOS pela Quantidade de
     produção (ex.: R$ 150,00 ÷ 2,5 = R$ 60,00/kg). Para produtos de REVENDA (onde a
     quantidade é estoque, não rendimento) fica FALSE — o valor não é dividido. */
  fractionByYield?: boolean
  /* Produto de REVENDA. Em tenant de segmentação REVENDA (core business), MO Produtiva e MO
     Indireta são MC agrupadas numa linha só — ver `indirect-labor-grouping.ts`. Renderizado
     por `content-resale.tsx`; `content-industrialization.tsx` não passa. */
  isResaleProduct?: boolean
}

/** O imposto do orçamento I.A. é o das credenciais da empresa, e não se edita ali (dono do produto, 11/11/2026). */
export const TOOLTIP_DO_IMPOSTO_DA_EMPRESA = 'Das credenciais da empresa (regime e UF, gravados no cadastro): no orçamento não se edita.'

export const ProductPrice: FC<Props> = ({
  calcBase,
  productPriceInfo,
  handleChangePrecificationInputs,
  currentUser,
  productForm,
  customTaxPercent,
  onCustomTaxPercentChange,
  additionalIrpjPercent,
  onAdditionalIrpjChange,
  icmsPct: icmsPctInformado = 0,
  onIcmsPctChange,
  pisCofinsLRPct: pisCofinsInformado = 0,
  onPisCofinsLRPctChange,
  freightValue = 0,
  insuranceValue = 0,
  accessoryExpensesValue = 0,
  ibsPct = 0,
  onIbsPctChange,
  cbsPct = 0,
  onCbsPctChange,
  impostosDaEmpresa = false,
  manuais,
  isPct = 0,
  onIsPctChange,
  ipiPct = 0,
  onIpiPctChange,
  ibsBaseCode,
  cbsBaseCode,
  isBaseCode,
  ipiBaseCode,
  onFinalPriceWithTaxesChange,
  onPrecoNaoFormado,
  onFaltasDosTributosChange,
  advancedTaxesSection,
  advancedTaxParams,
  ivaReductionIbsPct = null,
  ivaReductionCbsPct = null,
  fractionByYield = false,
  isResaleProduct = false,
}: Props) => {
  const { isMobile } = useDevice()
  // A conta usa número; a FALTA é decidida pelo valor informado (abaixo, `faltasDosTributos`). Com falta, nenhum preço sai desta tela.
  const icmsPct = icmsPctInformado ?? 0
  const pisCofinsLRPct = pisCofinsInformado ?? 0
  // A FORMAÇÃO DO PREÇO mora em `formarPrecoDoProduto` (`src/utils/preco-do-produto.ts`), e em lugar nenhum mais: este componente chama e
  // desestrutura, não recalcula (`copia-divergente.md`). Os comentários de cada regra foram junto com ela para o módulo.
  const {
    isCalcTypeService, isMei, isLucroReal, isLucroPresumed, isLpRet, isSimplesHibrido, showIrpjCsll, totalPrice, taxLabel, profitPct, costTotal, terceirizadasTotal, _segmento, _matriz, linhas, linhaPor, mcPct, valorPrecificado, displayBase, commissionValDisplay, profitValDisplay, irpjValDisplay, csllValDisplay, adicionalIrpjValDisplay, taxesTotal, expensesTotalDisplay, baseForSalePrice, finalSalePrice, taxIsValue, taxIbsValue, taxCbsValue, taxIpiValue, totalInlineTax, finalPriceWithTaxes, formado,
  } = formarPrecoDoProduto({
    currentUser, calcBase, productPriceInfo, customTaxPercent, additionalIrpjPercent, icmsPct, pisCofinsLRPct, freightValue, insuranceValue,
    accessoryExpensesValue, ibsPct, cbsPct, isPct, ipiPct, ibsBaseCode, cbsBaseCode, isBaseCode, ipiBaseCode, ivaReductionIbsPct,
    ivaReductionCbsPct, isResaleProduct,
  })

  const yieldQty = Number(productForm.getFieldValue('quantity')) || 1
  const unit = productForm.getFieldValue('unitType')
  // ITEM 1.5: divisor de fracionamento pela Quantidade de produção. Só quando o produto é
  // PRODUZIDO (fractionByYield). Se quantidade = 1 (ou revenda), divisor = 1 (1:1).
  const yieldDivisor = fractionByYield && yieldQty > 0 ? yieldQty : 1
  const priceRecipeTotal = totalPrice * yieldQty

  // NULO NÃO É ZERO (dono do produto, 10/11/2026): no Lucro Real e no Presumido, ICMS ou PIS/COFINS não informados são FALTA nomeada, e a
  // tela não forma preço com eles — nem o exibe, nem o emite para gravar. A condição é a das linhas 'icms' e 'pisCofins' de
  // `formarPrecoDoProduto`, e o segmento é o MESMO que ele resolveu (`_segmento`, desestruturado acima).
  const faltasDosTributos = faltasDosTributosPorDentro({
    taxableRegime: currentUser?.taxableRegime,
    segmento: _segmento,
    icmsPct: icmsPctInformado,
    pisCofinsPct: pisCofinsInformado,
  })
  const semPreco = faltasDosTributos.length > 0
  const chaveDasFaltas = faltasDosTributos.join('|')
  useEffect(() => {
    onFaltasDosTributosChange?.(chaveDasFaltas ? chaveDasFaltas.split('|') : [])
  }, [chaveDasFaltas, onFaltasDosTributosChange])

  /**
   * >>> A INVARIANTE QUE FALTAVA: O PREÇO FINAL NUNCA FICA ABAIXO DA OPERAÇÃO INTERNA <<<
   *
   * Criada em 11/10/2026, ANTES do passo XI-3 e de propósito. Irmã da conferência de
   * `Math.abs(linhas.residual) >= 0.01` logo abaixo da tabela, e com a mesma forma: quando
   * quebra, a tela diz que os números não podem ser usados.
   *
   * O preço final é, por definição, a operação interna MAIS os tributos por fora
   * (`P ÷ (1 − c)`, R8). Logo `final >= interna` é identidade, não preferência: um final
   * menor significa que as duas linhas do resumo estão lendo PREÇOS DIFERENTES, e aí nenhuma
   * das duas serve.
   *
   * >>> POR QUE ELA NASCE AGORA, E POR QUE ISSO É O PONTO <<<
   *
   * O defeito que ela barra foi encontrado MEDINDO A TELA à mão, no §0 do XI-3 — e isso não é
   * rede: a próxima pessoa não mede. `portao-que-nao-alcanca.md` pergunta *"o que faz este
   * portão ficar vermelho?"*, e para esta identidade a resposta era **nada**: nenhum caso e
   * nenhum alerta a vigiavam, enquanto a invariante da soma das linhas (ao lado) tem as duas
   * coisas.
   *
   * A tolerância é a MESMA de lá — um centavo —, porque as duas comparam reais formatados com
   * duas casas e um centavo de arredondamento não é divergência.
   */
  const INVARIANTE_TOLERANCIA = 0.01
  const precoFinalAbaixoDaInterna = finalPriceWithTaxes + INVARIANTE_TOLERANCIA < baseForSalePrice
  // 11/10/2026 — o resumo deixa de nomear regime e passa a ler a MESMA tabela da rodada do
  // bloco POR FORA (`por-fora-por-regime.ts`). Era
  // `(isLucroReal || isLucroPresumed || isSimplesHibrido)`, e o RET ficava de fora: o dono
  // digitava IBS e CBS, `computeIvaDualOutside` calculava os valores — ele é cego a regime —
  // e o resumo com o preço final não aparecia. Imposto que entra na conta e não aparece no
  // preço final some sem dizer para onde foi.
  //
  // >>> O `totalInlineTax > 0` FICA, E ISSO É PENDÊNCIA REGISTRADA, NÃO DESCUIDO <<<
  // O comando pedia que o resumo aparecesse no RET mesmo com alíquota ZERO. Medido em
  // 11/10/2026: com alíquota zero o resumo NÃO aparece em regime nenhum — **nem no Lucro
  // Real**, que é o modelo de referência e que o mesmo comando manda não alterar. Tirar o
  // `> 0` faria o resumo nascer para TODO tenant de Lucro Real de hoje (`ibs_active` e
  // `cbs_active` são `false` em 100% dos cálculos), e isso é mudança no modelo, não nesta
  // correção.
  //
  // Decidido pelo PO em 11/10/2026: o resumo do por fora não aparece com
  // `totalInlineTax = 0`. Razão: com alíquota zero nada entra na conta, logo nada precisa
  // aparecer ("se entra na conta, aparece; se não aparece, não entra"). A estrutura exigida
  // "desde já, com alíquota zero" é a do BLOCO DE INPUTS, não a do resumo.
  const hasInlineTaxes = tributosPorForaDoRegime(currentUser?.taxableRegime).length > 0
    && totalInlineTax > 0

  // EPIC-POR-FORA-V3: ICMS-ST/DIFAL/FCP "por fora" — APENAS EXIBIÇÃO (preço final ao cliente).
  // Não altera finalPriceWithTaxes/sale_price (motor/RRO seguem sobre a base). FONTE ÚNICA
  // (computeAdvancedOutsideTaxes) — mesma base/fórmula do save: opInterna = baseForSalePrice,
  // despAcessorias = terceirizadasTotal, ipiValue = taxIpiValue.
  const _adv = computeAdvancedOutsideTaxes(baseForSalePrice, terceirizadasTotal, taxIpiValue, advancedTaxParams)
  const advancedOutsideTotal = _adv.total
  const finalPriceToCustomer = finalPriceWithTaxes + advancedOutsideTotal

  // ITEM 1.5: valores FRACIONADOS pela Quantidade de produção (÷ yieldDivisor). São o que a
  // tela exibe como "Preço de Venda por Unidade" e o que é emitido para gravar em sale_price.
  const finalPriceWithTaxesPerUnit = finalPriceWithTaxes / yieldDivisor
  const finalSalePricePerUnit = finalSalePrice / yieldDivisor
  const finalPriceToCustomerPerUnit = finalPriceToCustomer / yieldDivisor
  const advancedOutsidePerUnit = advancedOutsideTotal / yieldDivisor
  const profitValPerUnit = profitValDisplay / yieldDivisor
  const unitSuffix = unit ? `/${unit}` : ''

  useEffect(() => {
    // Emite os valores JÁ fracionados por unidade: sale_price e as bases dos snapshots
    // (IBS/CBS/IS/IPI) no content.component derivam desses valores por unidade.
    if (!semPreco && finalPriceWithTaxesPerUnit > 0) onFinalPriceWithTaxesChange?.({
      finalPrice: finalPriceWithTaxesPerUnit,
      basePrice: finalSalePricePerUnit,
      operacaoInterna: baseForSalePrice / yieldDivisor,
      valorPrecificado: valorPrecificado / yieldDivisor,
      // O `c` NÃO é por unidade: é um coeficiente, não um valor.
      externalOpsCoefficient: externalOpsCoefficientToFreeze(_matriz),
    })
    // Não formado (`formado`, de `formarPrecoDoProduto`), ou com ICMS/PIS-COFINS não informados (`semPreco`, 10/11/2026): só avisa quem pediu
    // (o modo "orçamento"); Produtos não passa a prop.
    if (!formado || semPreco) onPrecoNaoFormado?.()
  }, [finalPriceWithTaxesPerUnit, finalSalePricePerUnit, onFinalPriceWithTaxesChange, onPrecoNaoFormado, _matriz, formado, valorPrecificado, baseForSalePrice, yieldDivisor, semPreco])

  const fireChange = (name: string, value: number) => {
    handleChangePrecificationInputs({
      preventDefault: () => {},
      target: { name, value: String(value) },
    } as any)
  }

  const sugeridoDaChave = (k: ChaveDoTributoManual): number | null => {
    const g = manuais?.sugeridos
    if (!g) return null
    return { icms: g.icms, pis_cofins: g.pisCofinsNominal, ibs: g.ibs, cbs: g.cbs, is: g.is, ipi: g.ipi, reducao_ibs: g.reducaoIbs, reducao_cbs: g.reducaoCbs }[k]
  }
  /** A marca "manual" e o botão de voltar ao valor das credenciais (só quando o valor foi editado à mão). */
  const marcaManual = (k: ChaveDoTributoManual): ReactNode => {
    if (!manuais || manuais.origem[k] !== 'manual') return null
    const sug = sugeridoDaChave(k)
    return (
      <span style={{ marginLeft: 6, whiteSpace: 'nowrap' }}>
        <Tag color="orange" style={{ margin: 0 }}>manual</Tag>
        <Button
          size="small" type="link" style={{ padding: '0 4px', fontSize: 11 }}
          aria-label={`Voltar ${ROTULO_DO_TRIBUTO_MANUAL[k]} ao valor das credenciais`}
          onClick={() => manuais.onVoltar(k)}
        >
          {sug !== null ? `voltar ao valor das credenciais (${pctBR(sug)})` : 'voltar ao valor das credenciais'}
        </Button>
      </span>
    )
  }

  /**
   * Uma linha da precificação. Recebe a CHAVE, não os números: a % original, a % efetiva e o
   * R$ saem todos de `linhas`, que é a única fonte — passar os três à mão foi o que permitiu
   * que o R$ viesse da original enquanto o preço vinha da efetivada.
   */
  function pricingRow(
    label: string,
    key: string,
    editable?: 'salesCommissionPercent' | 'productProfitPercent' | 'rtReservePercent' | 'customTaxPercent' | 'additionalIrpj' | 'icms' | 'pisCofins',
    tooltipText?: string,
  ) {
    const linha = linhaPor(key)
    const pct = linha?.originalPct ?? 0
    const effPct = linha?.effectivePct ?? 0
    const val = linha?.value ?? 0
    // Diverge só quando `c > 0`. A comparação é sobre o número EXIBIDO (3 casas), para não
    // marcar como diferente o que o usuário lê igual.
    const divergem = Math.abs(effPct - pct) >= 0.0005
    const handleEditableChange = (v: number | null) => {
      if (editable === 'customTaxPercent' && onCustomTaxPercentChange) {
        onCustomTaxPercentChange(v ?? 0)
      } else if (editable === 'additionalIrpj' && onAdditionalIrpjChange) {
        onAdditionalIrpjChange(v ?? 0)
      } else if (editable === 'icms' && onIcmsPctChange) {
        onIcmsPctChange(v)
      } else if (editable === 'pisCofins' && onPisCofinsLRPctChange) {
        onPisCofinsLRPctChange(v)
      } else if (editable) {
        fireChange(editable, v ?? 0)
      }
    }

    return (
      <tr key={label}>
        <td style={{ width: isMobile ? 92 : 140, padding: '6px 0' }}>
          {editable ? (
            // Doc 28/07 (item 42): campos manuais (RT, Comissão, Lucro…) sem o ícone "%"
            // (o cabeçalho da coluna já indica "Alíquotas") e na mesma fonte menor dos demais.
            <PercentInput
              size="small" min={0} max={100}
              showPercent={false}
              value={(editable === 'icms' && icmsPctInformado === null) || (editable === 'pisCofins' && pisCofinsInformado === null) ? null : pct}
              onChange={(v) => handleEditableChange(v)}
              style={{ width: isMobile ? 88 : 110, fontSize: isMobile ? 12 : 13 }}
            />
          ) : (
            <Tooltip title={tooltipText || 'Calculado automaticamente a partir do fluxo de caixa. Altere em Configurações > Custos.'}>
              {/* Relatório mobile #4 + ITEM 2.5: padronização de fonte/tamanho/alinhamento dos
                  campos de %. O span read-only usa a MESMA largura e fonte do PercentInput
                  editável (88px mobile / 110px desktop, fonte 12/13) E o MESMO alinhamento à
                  ESQUERDA (borda esquerda) — os PercentInput são left-aligned por padrão — para
                  que TODAS as alíquotas (MO admin, despesas, RT, comissão, lucro, IRPJ, CSLL,
                  adicional, ICMS, PIS/Cofins) fiquem visualmente idênticas. Até 3 casas decimais. */}
              <span style={{
                display: 'inline-block', boxSizing: 'border-box',
                padding: isMobile ? '4px 6px' : '4px 12px', background: 'rgba(255,255,255,0.04)',
                borderRadius: 4, fontSize: isMobile ? 12 : 13,
                width: isMobile ? 88 : 110, textAlign: 'left',
                cursor: 'help',
              }}>
                {pct.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%
                {!isMobile && <InfoCircleOutlined style={{ marginLeft: 4, fontSize: 10, color: '#64748b' }} />}
              </span>
            </Tooltip>
          )}
        </td>
        <td style={{ padding: isMobile ? '6px 6px' : '6px 12px', fontSize: isMobile ? 12 : 13 }}>
          {tooltipText ? (
            <Tooltip title={tooltipText}>
              <span style={{ cursor: 'help' }}>{label}</span>
            </Tooltip>
          ) : (
            label
          )}
          {key === 'icms' && marcaManual('icms')}
          {/* 0066: UMA linha de PIS/Cofins. O texto explica de onde vem o % da linha (nominal × (1 − ICMS)), com os números do caso; a edição manual
              (0044, marca "manual") fica aqui, no campo do nominal. Sem a palavra "efetivo": a coluna "% efetivo" é outra coisa (os tributos por fora). */}
          {key === 'pisCofins' && manuais && manuais.pisCofinsNominal !== null && !isCalcTypeService && (
            <>
              {marcaManual('pis_cofins')}
              <div style={{ fontSize: 11, color: '#94a3b8' }} data-pis-cofins-explicacao="">
                {`${pctBR(pisCofinsInformado ?? 0)} = nominal ${pctBR(manuais.pisCofinsNominal)} × (1 − ICMS ${pctBR(icmsPctInformado ?? 0)}); o ICMS fica fora da base`}
              </div>
              <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#94a3b8' }}>
                <span>nominal (%)</span>
                <PercentInput
                  size="small" min={0} max={100} showPercent={false}
                  value={manuais.pisCofinsNominal}
                  onChange={(v) => { if (v === null) manuais.onVoltar('pis_cofins'); else manuais.onEditar('pis_cofins', v) }}
                  style={{ width: isMobile ? 88 : 110, fontSize: isMobile ? 12 : 13 }}
                />
              </div>
            </>
          )}
        </td>
        {/* % EFETIVO — R5. Calculada, nunca editável: é a original convertida pelo `c`, e
            no PIS/COFINS é a exceção 2 lida do que o motor resolveu. Sem ela, a soma das
            linhas não fecha com o preço e ninguém tem como ver por quê. */}
        <td style={{ padding: isMobile ? '6px 6px' : '6px 12px', textAlign: 'right', fontSize: isMobile ? 12 : 13, whiteSpace: 'nowrap', color: divergem ? '#F79009' : '#64748b' }}>
          <Tooltip title={divergem
            ? `% Efetivada (R5): a original ${pct.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}% convertida pelo coeficiente da operação por fora. É ela que forma o preço e gera o valor em R$.`
            : 'Sem tributo por fora o coeficiente é zero, e a % efetivada é igual à original.'}>
            <span style={{ cursor: 'help' }}>
              {semPreco ? '—' : `${effPct.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%`}
            </span>
          </Tooltip>
        </td>
        <td style={{ padding: '6px 0', textAlign: 'right', fontSize: isMobile ? 12 : 13, fontWeight: 500, whiteSpace: 'nowrap' }}>
          {semPreco ? '—' : `R$ ${getMonetaryValue(val)}`}
        </td>
      </tr>
    )
  }

  return (
    <Card size="small" className="mt-5">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
          <CalculatorOutlined style={{ marginRight: 6, color: '#F79009' }} />
          Precificação final do produto
        </h3>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>Custo produto</div>
          <div style={{ fontWeight: 700, fontSize: 15, color: '#B42318' }}>{fmt(costTotal)}</div>
        </div>
      </div>

      {semPreco && (
        <div data-preco-nao-formado="" style={{
          background: '#FEF2F2', border: '1px solid #FDA29B', borderRadius: 8,
          padding: '8px 14px', fontSize: 12, color: '#7A271A', marginBottom: 12,
        }}>
          <strong>O preço não se forma.</strong> Falta {faltasDosTributos.join('; e ')}. Informe o valor — zero, se for zero — para o preço sair.
        </div>
      )}

      {isMei && (
        <div style={{
          background: '#FFFBE6', border: '1px solid #FFE58F', borderRadius: 8,
          padding: '8px 14px', fontSize: 12, color: '#614700', marginBottom: 12,
        }}>
          <strong>MEI:</strong> Impostos não são calculados por produto. O DAS mensal é fixo e independente do faturamento por item.
        </div>
      )}

      {/* CUSTO ZERO — a tabela inteira sai R$ 0,00 e, até 17/09/2026, ela não dizia por quê.
          Foi assim que a tela foi lida como "coluna de valor vazia": o número está lá e não
          significa nada. `ausente-vs-falso.md` na forma mais direta — `R$ 0,00` em TODA linha
          afirma que a categoria não custa nada, quando o que houve foi não haver custo a
          ratear. O aviso não bloqueia: o produto pode ser salvo e completado depois.

          Vale para os DOIS tipos: REVENDA sem item na composição e PRODUZIDO sem receita
          caem no mesmo estado, pelo mesmo motivo. */}
      {costTotal <= 0 && (
        <div
          data-testid="custo-zero"
          style={{
            background: '#2b1d05', border: '1px solid #FA8C16', borderRadius: 8,
            padding: '12px 14px', fontSize: 12, color: '#ffd591', marginBottom: 12,
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            <InfoCircleOutlined style={{ marginRight: 6 }} />
            Sem custo, não há preço a formar — os valores abaixo são zero por isso
          </div>
          <div style={{ color: '#d9b382' }}>
            O produto ainda não tem itens na composição, então o CMV é R$ 0,00 e todas as
            categorias saem zeradas. As alíquotas <strong>cadastradas</strong> continuam
            válidas — o que falta é a base. <strong>IRPJ e CSLL aparecem em 0,000% por outro
            motivo</strong>: eles são derivados do preço, e sem custo não há preço.
            Adicione o item na composição acima para a precificação sair.
          </div>
        </div>
      )}

      <div style={{ background: '#0a1628', borderRadius: 8, padding: 16, border: '1px solid rgba(255,255,255,0.06)' }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '0 2px' }}>
          <thead>
            <tr style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase' as const }}>
              <th style={{ textAlign: 'left', padding: '0 0 8px', width: isMobile ? 92 : 140 }}>{isMobile ? '% Original' : '% Original'}</th>
              <th style={{ textAlign: 'left', padding: isMobile ? '0 6px 8px' : '0 12px 8px' }}>{isMobile ? 'Tipo despesa' : 'Despesa'}</th>
              <th style={{ textAlign: 'right', padding: isMobile ? '0 6px 8px' : '0 12px 8px', whiteSpace: 'nowrap' }}>% Efetivo</th>
              <th style={{ textAlign: 'right', padding: '0 0 8px', whiteSpace: 'nowrap' }}>Valor (R$)</th>
            </tr>
          </thead>
          <tbody>
            {!isCalcTypeService && pricingRow('Mão de obra administrativa', 'labor', undefined, 'Despesas de mão de obra administrativa (pró-labore, salários comerciais e administrativos) calculadas a partir do fluxo de caixa. Configure em Configurações > Equipe e Custos.')}
            {!isCalcTypeService && pricingRow('Despesas fixas', 'fixed')}
            {pricingRow('Despesas variáveis', 'variable')}
            {pricingRow('Despesas financeiras', 'financial')}
            {/* COMPROMISSOS FINANCEIROS — ADENDO 2 §1. Parcela de financiamento, empréstimo,
                consórcio, amortização de principal e aporte programado: vencem MESMO SEM VENDA,
                e por isso o preço tem de cobri-las. Saiu de "Despesas fixas" sem mudar a soma.

                A POSIÇÃO é a regra, não estética: a linha vem DEPOIS de "Despesas financeiras"
                e ANTES de "RT". As duas vizinhas de cima têm "financeir-" no nome e tratam de
                coisa diferente — "Despesas financeiras" é o CUSTO do dinheiro (taxa de cartão,
                juros, tarifa), que varia com a receita; "Compromissos Financeiros" é o
                PRINCIPAL que vence com venda ou sem ela. Separá-las por uma linha de imposto
                faria o leitor perder o contraste.

                O rótulo sai de `LABEL_DO_BLOCO`: o nome é UM SÓ em todo o sistema, e escrevê-lo
                literal aqui seria a segunda declaração dele (`copia-divergente.md`). */}
            {pricingRow(
              LABEL_DO_BLOCO,
              'compromissosFinanceiros',
              undefined,
              'Parcela de financiamento, empréstimo, consórcio, amortização de principal e aporte programado. Vencem mesmo sem venda, então o preço precisa cobri-las. Vem do fluxo de caixa, do bloco Compromissos Financeiros — até 02/10/2026 este valor estava somado dentro de "Despesas fixas", e a soma das duas linhas continua a mesma.',
            )}
            {/* Em MEI a linha aparece zerada e NÃO é editável: o DAS é fixo mensal e não
                incide por item, então não há alíquota a ajustar — coerente com o alerta
                que esta mesma tela exibe logo acima. Nos demais regimes segue editável. */}
            {!showIrpjCsll && !isLpRet && !isSimplesHibrido && pricingRow(
              taxLabel,
              'tax',
              isMei ? undefined : 'customTaxPercent',
              isMei
                ? 'MEI: o DAS é fixo mensal e não incide por item, então o imposto não entra na formação do preço.'
                : 'Alíquota efetiva herdada do regime tributário. Edite para ajustar apenas neste produto/serviço.',
            )}
            {pricingRow('RT — Comissão Reserva Técnica', 'rt', 'rtReservePercent', 'Reserva Técnica: dedução gerencial paralela à comissão e ao lucro, inserida manualmente por produto. A alíquota efetiva fica congelada na cascata (não varia com o desconto do orçamento) e não entra na base de IRPJ/CSLL. Deixe 0% se não aplicável.')}
            {pricingRow(
              'Comissão total do vendedor',
              'commission',
              'salesCommissionPercent',
              'Se deixar 0%, a comissão cadastrada no funcionário será aplicada automaticamente.'
            )}
            {pricingRow('Lucro', 'profit', 'productProfitPercent')}
            {isLpRet && pricingRow('RET – Tributação unificada', 'taxUnificado', 'customTaxPercent', 'Alíquota RET consolidada (IRPJ 1,71% + CSLL 0,51% + PIS 0,37% + COFINS 1,41%). Puxada das configurações, editável por produto.')}
            {isSimplesHibrido && pricingRow('Simples Híbrido (%)', 'taxUnificado', 'customTaxPercent', 'Alíquota total consolidada do Simples Híbrido (ICMS + PIS + COFINS + ISS + IRPJ + CSLL). Puxada das configurações, editável por produto.')}
            {showIrpjCsll && pricingRow('IRPJ (15% sobre lucro)', 'irpj', undefined, 'Imposto de Renda Pessoa Jurídica — calculado automaticamente como 15% sobre o valor do lucro. A porcentagem exibida representa quanto esse imposto ocupa no preço de venda.')}
            {showIrpjCsll && pricingRow('CSLL (9% sobre lucro)', 'csll', undefined, 'Contribuição Social sobre o Lucro Líquido — calculada automaticamente como 9% sobre o valor do lucro. A porcentagem exibida representa quanto esse imposto ocupa no preço de venda.')}
            {(isLucroReal || isLucroPresumed) && pricingRow('Alíq. adicional IRPJ', 'adicionalIrpj', 'additionalIrpj', 'Alíquota da parcela adicional do IRPJ. Calculada automaticamente com base no faturamento anual estimado.')}
            {(isLucroReal || isLucroPresumed) && !isCalcTypeService && pricingRow('ICMS (%)', 'icms', impostosDaEmpresa && !manuais ? undefined : 'icms', impostosDaEmpresa && !manuais
              ? TOOLTIP_DO_IMPOSTO_DA_EMPRESA
              : 'ICMS sobre venda — informe manualmente conforme alíquota do seu produto.')}
            {(isLucroReal || isLucroPresumed) && pricingRow(
              isCalcTypeService
                ? 'PIS/Cofins (%)'
                : isLucroPresumed ? 'PIS/Cofins Cum. (%)' : impostosDaEmpresa ? 'PIS/Cofins (%)' : 'PIS/Cofins (% NCM)',
              'pisCofins',
              impostosDaEmpresa ? undefined : 'pisCofins',
              impostosDaEmpresa ? TOOLTIP_DO_IMPOSTO_DA_EMPRESA : isCalcTypeService
                ? 'PIS + COFINS — informe manualmente para serviços.'
                : isLucroPresumed
                  ? 'PIS + COFINS cumulativo (3,65%) — calculado com base no ICMS (exclusão por dentro, STF RE 574.706). Editável.'
                  : 'PIS + COFINS não cumulativo — preenchido automaticamente a partir do NCM cadastrado (editável).',
            )}
          </tbody>
        </table>

        <Divider style={{ margin: '12px 0' }} />

        {/* Relatório mobile #5: rótulo + % na MESMA linha (% à borda direita); linha seguinte
            "Valor do produto precificado" com valor à borda direita; e abaixo a nota entre
            parênteses "(operação por dentro, com ICMS, PIS e Cofins)". */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 13 }}>
          <Tooltip title="100% menos a soma das % EFETIVADAS — é esta a margem que dividiu o custo e produziu o preço. Antes a tela mostrava a soma das % originais, e por isso ela prometia um preço diferente do exibido.">
            <span style={{ color: '#94a3b8', cursor: 'help' }}>Margem de contribuição aplicada</span>
          </Tooltip>
          <span style={{ fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }}>{semPreco ? '—' : `${mcPct.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%`}</span>
        </div>

        {/* O `c` AGIA E NÃO APARECIA. Ele encolhe a margem e levanta o preço inteiro (R9), e
            sem exibi-lo o usuário não tem como explicar por que a MC caiu. Só é exibido
            quando a matriz governou: fora dela não há `c` apurado, e um "0,000%" afirmaria
            que foi apurado e deu zero — `docs/regras/ausente-vs-falso.md`. */}
        {linhas.externalOpsCoefficientPct != null && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 13 }}>
            <Tooltip title="Coeficiente da operação por fora (R3): quanto IBS, CBS, IS e IPI ocupam do total geral. É ele que converte cada % Original em % Efetivada e que faz o total geral ser P ÷ (1 − c).">
              <span style={{ color: '#94a3b8', cursor: 'help' }}>Coeficiente da operação por fora (c)</span>
            </Tooltip>
            <span style={{ fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap', color: linhas.externalOpsCoefficientPct > 0 ? '#F79009' : '#e2e8f0' }}>
              {linhas.externalOpsCoefficientPct.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}%
            </span>
          </div>
        )}

        {/* A CONFERÊNCIA, na própria tela: Σ linhas + custo = P (Parte 5, teste 2). Com as
            efetivas certas o residual é zero por construção — o motor define
            `P = CMV ÷ (1 − Σ efetivas)`. Diferente de zero é DEFEITO, e aparece como alerta
            em vez de um número discreto ao lado dos outros. */}
        {Math.abs(linhas.residual) >= 0.01 && (
          <div style={{
            marginTop: 8, padding: '8px 12px', borderRadius: 6, fontSize: 12,
            background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#fca5a5',
          }}>
            ⚠ A soma das linhas mais o custo não fecha com o preço: sobram {fmt(Math.abs(linhas.residual))}.
            Os números desta precificação não podem ser usados.
          </div>
        )}

        {!semPreco && (isLucroReal || isLucroPresumed) && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 13, marginTop: 4 }}>
              <span style={{ color: '#94a3b8' }}>Valor do produto precificado</span>
              <span style={{ fontWeight: 600, color: '#e2e8f0', textAlign: 'right', whiteSpace: 'nowrap' }}>{fmt(valorPrecificado)}</span>
            </div>
            <div style={{ fontSize: 11, color: '#64748b', padding: '0 0 4px' }}>
              (operação por dentro, com ICMS, PIS e Cofins)
            </div>
          </>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            R11 — OS ACRÉSCIMOS SAÍRAM DAQUI. Frete, seguro e despesas acessórias
            pertencem ao DOCUMENTO, não ao cadastro: "Acréscimos pertencem ao
            orçamento, não ao produto", com rateio por item (R12). Um frete atende
            vários produtos, e cobrá-lo no cadastro o replica em cada um deles.

            SEM MIGRAÇÃO RETROATIVA: as colunas continuam no banco, continuam sendo
            LIDAS (a precedência documento × cadastro de `resolveAccessoriesSource`
            depende delas), e os produtos que já têm valor seguem exatamente como
            estavam. O que saiu foi a ENTRADA e a GRAVAÇÃO.

            A nota abaixo existe porque o valor legado AINDA compõe o preço deste
            produto: escondê-lo por completo deixaria um número no preço final sem
            origem visível — `docs/regras/ausente-vs-falso.md` ao contrário, um
            valor apurado exibido como se não existisse.
            ══════════════════════════════════════════════════════════════════ */}
        {(isLucroReal || isLucroPresumed || isSimplesHibrido) && terceirizadasTotal > 0 && (
          <div style={{
            marginTop: 14, background: 'rgba(234, 179, 8, 0.08)', borderRadius: 8,
            padding: '10px 14px', border: '1px solid rgba(234, 179, 8, 0.28)', fontSize: 12, color: '#fde68a',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontWeight: 700 }}>Acréscimos legados no cadastro</span>
              <span style={{ fontWeight: 700 }}>{fmt(terceirizadasTotal)}</span>
            </div>
            Frete, seguro e despesas acessórias passaram a ser lançados no ORÇAMENTO, com rateio
            entre os itens. Este produto tem valores gravados de antes, que continuam compondo o
            preço dele e não foram alterados. Novos acréscimos devem ser lançados no documento.
          </div>
        )}

        {/* A MATRIZ NÃO GOVERNOU ESTE PREÇO — e o motivo SOBE, em vez de ser descartado.
            17/09/2026, decisão do dono do produto: "Salvar continua permitido; fingir que
            a conta saiu, não." Até aqui o componente lia `_matriz.applied` e jogava fora
            `reason` e `errors` — medido: ZERO ocorrências de `_matriz.reason` fora do
            módulo. O preço caía em `computeIvaDualOutside`, que soma os tributos POR CIMA
            do preço formado sem eles, e nada na tela dizia isso.
            As DUAS portas de `buildProductConstruction` avisam aqui. */}
        {(isLucroReal || isLucroPresumed) && !_matriz.applied && (
          <div
            data-testid="matriz-nao-aplicada"
            style={{
              marginTop: 14, background: '#2b1d05', border: '1px solid #FA8C16',
              borderRadius: 8, padding: '12px 14px', fontSize: 12, color: '#ffd591',
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 6 }}>
              <InfoCircleOutlined style={{ marginRight: 6 }} />
              Preço formado SEM a matriz — os tributos por fora estão somados por cima
            </div>
            <div style={{ marginBottom: 6 }}>
              Motivo: <strong>{_matriz.reason}</strong>
            </div>
            {_matriz.errors.length > 0 && (
              <ul style={{ margin: '0 0 6px 16px', padding: 0 }}>
                {_matriz.errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
            <div style={{ color: '#d9b382' }}>
              A margem de contribuição exibida não encolheu pela operação por fora
              (<code>c = 0</code>), então o preço está abaixo do que a cascata do Lucro Real
              produziria. Salvar é permitido; o coeficiente será gravado como{' '}
              <strong>não apurado</strong>.
            </div>
          </div>
        )}

        {/* IBS / CBS — QUEM DECIDE É A MATRIZ, NOS DOIS EIXOS.
            Até 11/10/2026 a condição era `isLucroReal || isLucroPresumed || isSimplesHibrido`:
            três regimes nomeados no JSX, e o RET de fora. Agora ela lê REGIME (tabela nova) E
            SEGMENTO (a que já existia), igual ao bloco IS/IPI logo abaixo — a simetria é
            decisão do dono do produto. Mudar a lei passa a mudar a TABELA, não este arquivo. */}
        {(() => {
          const ibsCbsRows = apenasTributosPorFora(currentUser?.taxableRegime, _segmento, [
            { tributo: 'IBS' as const, label: 'IBS — Imposto sobre Bens e Serv. (%)', value: ibsPct, onChange: onIbsPctChange, taxValue: taxIbsValue, reductionPct: ivaReductionIbsPct },
            { tributo: 'CBS' as const, label: 'CBS — Contrib. sobre Bens e Serv. (%)', value: cbsPct, onChange: onCbsPctChange, taxValue: taxCbsValue, reductionPct: ivaReductionCbsPct },
          ] as { tributo: 'IBS' | 'CBS'; label: string; value: number | null; onChange?: (v: number) => void; taxValue: number; reductionPct: number | null }[])
            // a alíquota NULA não existe para a empresa: a linha não aparece (zero afirmaria "apurou e deu nada" — 11/11/2026)
            .filter((r): r is typeof r & { value: number } => r.value !== null)
          // O bloco inteiro some quando sobra zero — a mesma guarda do IS/IPI. Um título
          // "Impostos (IBS / CBS)" sem linha embaixo afirmaria que existe operação por fora
          // naquele regime e que ela está zerada (`ausente-vs-falso.md`).
          if (ibsCbsRows.length === 0) return null
          // PC-UI-IBSCBS-ALIQEFETIVA-005 (PO Cristiano, 2026-06-30): exibe a alíquota EFETIVA
          // (pós-fator de redução do IVA Dual) na própria linha do imposto, ao lado do R$ já
          // calculado com o fator — eliminando a ambiguidade de ver só a alíquota cheia.
          // Reusa a MESMA lógica do cálculo (resolveIvaDualEffectiveRate), sem nova regra.
          const fmtPct = (n: number) =>
            n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + '%'
          // A redução é POR LINHA: o IBS pode ter uma e a CBS outra. Uma variável única
          // aqui reintroduziria a junta na TELA — os dois números certos no cálculo e um
          // rótulo só, dizendo o do primeiro.
          return (
            <div style={{ marginTop: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 14px', border: '1px solid rgba(255,255,255,0.07)' }}>
              {/* O título sai da LISTA FILTRADA, como já fazia o bloco IS/IPI. Era o literal
                  'Impostos (IBS / CBS)'; com o filtro por regime, um literal passaria a poder
                  prometer uma linha que não está embaixo dele. Medido: nos seis regimes de
                  hoje o texto renderizado é BYTE A BYTE o mesmo, porque IBS e CBS andam
                  sempre juntos em todo regime que os tem. */}
              <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' as const, letterSpacing: 0.6, marginBottom: 10 }}>
                {`Impostos (${ibsCbsRows.map((r) => r.tributo).join(' / ')})`}
              </div>
              {/* Relatório mobile #6: cada imposto em 2 LINHAS.
                  L1 = campo de % (esq.) + fator (centro) + alíquota efetiva (borda direita);
                  L2 = valor em R$ resultante. Campo de % com largura IGUAL a IBS/CBS/IS/IPI
                  (88px mobile / 110px desktop) e fração monetária com o MESMO tamanho de fonte. */}
              {ibsCbsRows.map(({ tributo, label, value, onChange, taxValue, reductionPct }) => {
                const chaveDoTributo: ChaveDoTributoManual = tributo === 'IBS' ? 'ibs' : 'cbs'
                const chaveDaReducao: ChaveDoTributoManual = tributo === 'IBS' ? 'reducao_ibs' : 'reducao_cbs'
                const hasReduction = reductionPct != null && Number(reductionPct) > 0
                const effective = hasReduction && value > 0
                  ? (resolveIvaDualEffectiveRate(value, reductionPct) || 0)
                  : null
                return (
                  <div key={label} style={{ padding: '6px 0', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ fontSize: 13, color: '#cbd5e1', marginBottom: 4 }}>{label}{marcaManual(chaveDoTributo)}</div>
                    {/* L1: % (esq.) · fator (centro) · efetiva (dir.) */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <PercentInput
                        size="small" min={0} max={100}
                        showPercent={false}
                        value={value}
                        disabled={impostosDaEmpresa && !manuais}
                        onChange={(v) => { if (manuais && v === null) manuais.onVoltar(chaveDoTributo); else onChange?.(v ?? 0) }}
                        style={{ width: isMobile ? 88 : 110, fontSize: isMobile ? 12 : 13, flex: '0 0 auto' }}
                      />
                      {effective != null && (
                        <>
                          <span style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center' as const, flex: '1 1 auto' }}>
                            redução {Number(reductionPct)}%
                          </span>
                          <span style={{ fontSize: 11, color: '#4ade80', fontWeight: 600, textAlign: 'right' as const, whiteSpace: 'nowrap', flex: '0 0 auto' }}>
                            efetiva {fmtPct(effective)}
                          </span>
                        </>
                      )}
                    </div>
                    {/* 0044: o fator de redução SEMPRE visível ao lado, editável, com a efetiva = alíquota × (1 − redução) */}
                    {manuais && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' as const }}>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>Fator de redução</span>
                        <PercentInput
                          size="small" min={0} max={100} showPercent={false}
                          value={reductionPct != null ? Number(reductionPct) : 0}
                          onChange={(v) => { if (v === null) manuais.onVoltar(chaveDaReducao); else manuais.onEditar(chaveDaReducao, v) }}
                          style={{ width: isMobile ? 88 : 110, fontSize: isMobile ? 12 : 13 }}
                        />
                        {marcaManual(chaveDaReducao)}
                        <span style={{ fontSize: 11, color: '#4ade80', fontWeight: 600 }}>
                          {`efetiva ${pctBR(value * (1 - (reductionPct != null ? Number(reductionPct) : 0) / 100))} = ${pctBR(value)} × (1 − ${pctBR(reductionPct != null ? Number(reductionPct) : 0)})`}
                        </span>
                      </div>
                    )}
                    {/* L2: valor R$ resultante (borda direita) */}
                    <div style={{ textAlign: 'right' as const, fontSize: 12, fontWeight: 600, color: taxValue > 0 ? '#4ade80' : '#64748b', marginTop: 4 }}>
                      {fmt(taxValue)}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })()}

        {/* IS / IPI — SÓ os que a matriz diz existir, agora nos DOIS eixos.
            17/09/2026: o campo SOME onde a matriz diz INEXISTENTE (IPI em revenda é o
            caso que a originou). Nenhum tributo é nomeado na condição — quem decide é
            `placementOf`, para que mudar a matriz mude a tela. Ver
            `.claude/rules/cascata-lucro-real.md`, Parte 0, e `campos-do-segmento.ts`.
            11/10/2026: `(isLucroReal || isLucroPresumed)` saiu da frente. O eixo de REGIME
            entrou na mesma função, e é ele que mantém o IS fora do RET (imóvel não está na
            lista do Seletivo) e o IPI fora do Híbrido. Nenhum regime nomeado aqui. */}
        {(() => {
          const isIpiRows = apenasTributosPorFora(currentUser?.taxableRegime, _segmento, [
            { tributo: 'IS' as const, label: 'IS — Imposto Seletivo (%)', value: isPct, onChange: onIsPctChange, taxValue: taxIsValue },
            { tributo: 'IPI' as const, label: 'IPI (%)', value: ipiPct, onChange: onIpiPctChange, taxValue: taxIpiValue },
          ] as { tributo: 'IS' | 'IPI'; label: string; value: number; onChange?: (v: number) => void; taxValue: number }[])
          if (isIpiRows.length === 0) return null
          return (
            <div style={{ marginTop: 8, background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '12px 14px', border: '1px solid rgba(255,255,255,0.07)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' as const, letterSpacing: 0.6, marginBottom: 10 }}>
                {`Impostos (${isIpiRows.map((r) => r.tributo).join(' / ')})`}
              </div>
              {/* Doc 28/07 (item 43): mesmo layout de 3 linhas (L1 título, L2 alíquota menor sem "%",
                  L3 valor R$). IS/IPI não sofrem fator de redução, então sem linha cheia→efetiva. */}
              {isIpiRows.map(({ tributo, label, value, onChange, taxValue }) => (
                <div key={label} style={{ padding: '6px 0', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: 13, color: '#cbd5e1', marginBottom: 4 }}>{label}{marcaManual(tributo === 'IS' ? 'is' : 'ipi')}</div>
                  <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: 8 }}>
                    <PercentInput
                      size="small" min={0} max={100}
                      showPercent={false}
                      value={value}
                      onChange={(v) => { if (manuais && v === null) manuais.onVoltar(tributo === 'IS' ? 'is' : 'ipi'); else onChange?.(v ?? 0) }}
                      style={{ width: isMobile ? 88 : 110, fontSize: isMobile ? 12 : 13 }}
                    />
                  </div>
                  <div style={{ textAlign: 'right' as const, fontSize: 12, fontWeight: 600, color: taxValue > 0 ? '#4ade80' : '#64748b', marginTop: 4 }}>
                    {fmt(taxValue)}
                  </div>
                </div>
              ))}
            </div>
          )
        })()}

        {/* Breakdown total de impostos — apenas quando há valores */}
        {!semPreco && hasInlineTaxes && (
          <div style={{ background: '#1a1a2e', padding: 12, borderRadius: 8, fontSize: 12, marginTop: 10 }}>
            {/* Doc 28/07 (item 44): resumo desmembrado — Operação Interna → valor com Despesas
                Acessórias → cada tributo individualmente → Preço Final com Impostos. */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: '#94a3b8' }}>Total Operação Interna</span>
              <span>{fmt(baseForSalePrice)}</span>
            </div>
            {terceirizadasTotal > 0 && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: '#94a3b8' }}>+ Despesas Acessórias</span>
                  <span>{fmt(terceirizadasTotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontWeight: 600 }}>
                  <span style={{ color: '#cbd5e1' }}>Valor com Despesas Acessórias</span>
                  <span>{fmt(finalSalePrice)}</span>
                </div>
              </>
            )}
            {taxIsValue > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: '#94a3b8' }}>+ IS</span>
                <span>{fmt(taxIsValue)}</span>
              </div>
            )}
            {taxIbsValue > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: '#94a3b8' }}>+ IBS</span>
                <span>{fmt(taxIbsValue)}</span>
              </div>
            )}
            {taxCbsValue > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: '#94a3b8' }}>+ CBS</span>
                <span>{fmt(taxCbsValue)}</span>
              </div>
            )}
            {taxIpiValue > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: '#94a3b8' }}>+ IPI</span>
                <span>{fmt(taxIpiValue)}</span>
              </div>
            )}
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 6, marginTop: 4, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
              <span style={{ color: precoFinalAbaixoDaInterna ? '#fca5a5' : '#4ade80' }}>Preço Final com Impostos</span>
              <span style={{ color: precoFinalAbaixoDaInterna ? '#fca5a5' : '#4ade80' }}>{fmt(finalPriceWithTaxes)}</span>
            </div>

            {/* A INVARIANTE, visível. Mesma forma da conferência da soma das linhas: alerta
                explícito, não um número discreto ao lado dos outros. Um final abaixo da
                interna só acontece quando as duas linhas leem preços diferentes — e aí
                nenhuma das duas serve. Ver o cabeçalho de `precoFinalAbaixoDaInterna`. */}
            {precoFinalAbaixoDaInterna && (
              <div style={{
                marginTop: 8, padding: '8px 12px', borderRadius: 6, fontSize: 12,
                background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#fca5a5',
              }}>
                ⚠ O preço final com impostos ({fmt(finalPriceWithTaxes)}) ficou ABAIXO da
                operação interna ({fmt(baseForSalePrice)}). O final é a interna mais os
                tributos por fora, então isto não pode acontecer: as duas linhas estão lendo
                preços diferentes. Os números desta precificação não podem ser usados.
              </div>
            )}
          </div>
        )}

        {/* EPIC-POR-FORA-V3: "Alíquotas tributárias adicionais (avançado)" renderizada ACIMA do card de resultado */}
        {advancedTaxesSection}

        {/* EPIC-POR-FORA-V3: painéis de decomposição (Auditoria ICMS-ST / Resumo DIFAL) — componente dedicado */}
        {advancedTaxParams && <TaxDecompositionPanel result={_adv} params={advancedTaxParams} />}

        {/* Result box */}
        {!semPreco && (<div style={{
          padding: '16px 20px', borderRadius: 8, marginTop: 12,
          background: finalPriceWithTaxes > 0 ? '#ECFDF5' : '#FEF2F2',
          border: `1px solid ${finalPriceWithTaxes > 0 ? '#6CE9A6' : '#FDA29B'}`,
        }}>
          <div style={{ display: 'flex', justifyContent: isMobile ? 'center' : 'space-between', alignItems: 'center' }}>
            {/* Doc 28/07 (item 45): no mobile, oculta "Lucro líquido" e a margem %, deixando em
                destaque apenas o "Preço de venda por unidade". */}
            {!isMobile && (
              <div>
                {/* ITEM 1.5: lucro líquido reflete o valor JÁ dividido por unidade de produção. */}
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Lucro líquido{yieldDivisor > 1 ? ` (por ${unit || 'un'})` : ''}</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: profitValPerUnit >= 0 ? '#027A48' : '#B42318' }}>
                  {fmt(profitValPerUnit)}
                </div>
                {finalSalePrice > 0 && (
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>
                    Margem: {profitPct.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%
                  </div>
                )}
              </div>
            )}
            <div style={{ textAlign: isMobile ? 'center' : 'right' }}>
              <Tooltip title="Valor do produto precificado (com ICMS/PIS/COFINS) + Atividades Terceirizadas + Impostos IBS/CBS + Impostos IS/IPI, dividido pela Quantidade de produção.">
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 2, textTransform: 'uppercase' as const, letterSpacing: 0.5, cursor: 'help' }}>
                  Preço de Venda por Unidade
                </div>
              </Tooltip>
              {/* ITEM 1.5: valor fracionado pela Quantidade de produção, com sufixo da Unidade de Medida (ex.: R$ 60,00/kg). */}
              <div style={{ fontSize: 28, fontWeight: 800, color: finalPriceWithTaxesPerUnit > 0 ? '#027A48' : '#B42318' }}>
                {fmt(finalPriceWithTaxesPerUnit)}{unitSuffix}
              </div>
              {/* EPIC-POR-FORA-V3: ICMS-ST/DIFAL/FCP somados ao preço final ao cliente (exibição) */}
              {advancedOutsideTotal > 0 && (
                <div style={{ marginTop: 4, paddingTop: 4, borderTop: '1px dashed #6CE9A6' }}>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>
                    + Tributos adicionais (ICMS-ST/DIFAL/FCP): {fmt(advancedOutsidePerUnit)}{unitSuffix}
                  </div>
                  <Tooltip title="Tributos 'por fora' (ICMS-ST/DIFAL/FCP) somados ao preço de venda. Não alteram o cálculo de lucro/desconto/comissão — são cobrados adicionalmente do cliente.">
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#027A48', cursor: 'help' }}>
                      Preço final ao cliente: {fmt(finalPriceToCustomerPerUnit)}{unitSuffix}
                    </div>
                  </Tooltip>
                </div>
              )}
              {(isLucroReal || isLucroPresumed || isSimplesHibrido) && (terceirizadasTotal > 0 || totalInlineTax > 0) && (
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                  Base: {fmt(baseForSalePrice)}{terceirizadasTotal > 0 ? ` + Terc.: ${fmt(terceirizadasTotal)}` : ''}{totalInlineTax > 0 ? ` + Imp.: ${fmt(totalInlineTax)}` : ''}
                </div>
              )}
              {yieldQty > 1 && (
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                  {/* ITEM 1.5: total da produção = preço por unidade × quantidade de produção. */}
                  Total receita ({yieldQty} {unit || 'UN'}): {fmt(finalPriceWithTaxesPerUnit * yieldQty)}
                </div>
              )}
            </div>
          </div>
        </div>)}

        {/* Composition bar */}
        {!semPreco && totalPrice > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Composição do preço</div>
            <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden' }}>
              <Tooltip title={`Custo: ${fmt(costTotal)}`}>
                <div style={{ width: `${(costTotal / totalPrice) * 100}%`, background: '#F04438' }} />
              </Tooltip>
              <Tooltip title={`Despesas: ${fmt(expensesTotalDisplay)}`}>
                <div style={{ width: `${(expensesTotalDisplay / displayBase) * 100}%`, background: '#F79009' }} />
              </Tooltip>
              <Tooltip title={`Impostos: ${fmt(showIrpjCsll ? irpjValDisplay + csllValDisplay + adicionalIrpjValDisplay : taxesTotal)}`}>
                <div style={{ width: `${((showIrpjCsll ? irpjValDisplay + csllValDisplay + adicionalIrpjValDisplay : taxesTotal) / totalPrice) * 100}%`, background: '#667085' }} />
              </Tooltip>
              <Tooltip title={`Comissão: ${fmt(commissionValDisplay)}`}>
                <div style={{ width: `${(commissionValDisplay / totalPrice) * 100}%`, background: '#7A5AF8' }} />
              </Tooltip>
              <Tooltip title={`Lucro: ${fmt(profitValDisplay)}`}>
                <div style={{ width: `${(profitValDisplay / totalPrice) * 100}%`, background: '#12B76A' }} />
              </Tooltip>
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 10, color: '#94a3b8', flexWrap: 'wrap' }}>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: '#F04438', marginRight: 3 }} />Custo</span>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: '#F79009', marginRight: 3 }} />Despesas</span>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: '#667085', marginRight: 3 }} />Impostos</span>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: '#7A5AF8', marginRight: 3 }} />Comissão</span>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: '#12B76A', marginRight: 3 }} />Lucro</span>
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}
