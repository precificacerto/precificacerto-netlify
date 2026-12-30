import React, { useState, useEffect, useRef, useMemo } from 'react'
import {
    App as AntdApp,
    Alert, Button, Checkbox, Drawer, Dropdown, Form, Input, InputNumber, Space, Table, Tag,
    message, DatePicker, Steps, Popconfirm, Divider, Empty, Modal, Upload, Radio, Segmented, Tooltip, Row, Col, Collapse,
} from 'antd'
import { Select } from '@/components/ui/app-select.component'
import type { ColumnsType } from 'antd/es/table'
import { usePreSelecaoDeCliente, type ClientePreSelecionado } from '@/hooks/use-pre-selecao-de-cliente.hook'
import { SeletorDePrecificacoes, valorParaGerar } from '@/page-parts/orcamentos/seletor-de-precificacoes.component'
import { Layout } from '@/components/layout/layout.component'
import { PAGE_TITLES } from '@/constants/page-titles'
import { ROUTES } from '@/constants/routes'
import { CardKPI } from '@/components/ui/card-kpi.component'
import { supabase } from '@/supabase/client'
import type { BudgetStatus } from '@/supabase/types'
import { getCurrentUserId } from '@/utils/get-tenant-id'
import { readSnapshotColumn } from '@/utils/destination-snapshot'
import { useAuth } from '@/hooks/use-auth.hook'
import { useBudgets, useCustomers, useProducts, useEmployees, useServices } from '@/hooks/use-data.hooks'
import {
    FileTextOutlined, ClockCircleOutlined, CheckCircleOutlined,
    DollarOutlined, SearchOutlined, PlusOutlined, DeleteOutlined,
    WhatsAppOutlined, SendOutlined, EditOutlined,
    PaperClipOutlined, UploadOutlined, ShoppingCartOutlined, ToolOutlined,
    UnorderedListOutlined, FilePdfOutlined, MoreOutlined, InfoCircleOutlined,
} from '@ant-design/icons'
import { useDevice } from '@/contexts/device.context'
import { MAX_PHONE_MASKED_LENGTH, phoneMask, phoneRules } from '@/utils/phone-br'
import { BlocoFiscalDoCliente } from '@/page-parts/clientes/bloco-fiscal-do-cliente.component'
import { colunasFiscaisDoCliente, errosDoClienteFiscal } from '@/utils/fiscal/cliente-para-gravar'
// Onda 3 / CRÍT-perf: exportTableToPdf (jsPDF ~100KB) via dynamic import no callback.
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { CurrencyInput } from '@/components/currency-input.component'
import { discountModeToAbsorptionPolicy, type DiscountMode } from '@/utils/calculate-discount'
import {
    PaymentWithInstallments,
    buildInstallmentsByPreset,
    INSTALLMENT_PRESETS,
    type InstallmentPresetValue,
    type InstallmentRow,
} from '@/components/payment-with-installments.component'
import dayjs, { type Dayjs } from 'dayjs'
import { AVISO_ENTRADA_SEM_ESTRUTURA, AVISO_INSTALACAO_NAO_GRAVADA, AVISO_PREVISAO_SEM_ESTRUTURA, CAMPO_DA_ENTRADA, CAMPO_DA_INSTALACAO, DIAS_DE_INSTALACAO_MAX, DIAS_DE_INSTALACAO_MIN, diasDeInstalacaoParaGravar, gravarComPrevisao, previsaoParaGravar } from '@/utils/pcp/previsao-de-entrega'
import { ParcelamentoDoOrcamento, linhasGeradas, linhasParaParcelas } from '@/components/parcelamento-do-orcamento.component'
import { QUANTIDADE_MAXIMA, efetivacaoDasParcelas, modoDoFormato, parcelamentoParaGravar } from '@/utils/parcelamento-do-orcamento'
import { formatBRL } from '@/utils/formatters'
import { avisosDaDecupagem, clienteDasPrecificacoes, ehPrecificacaoIA, FRASE_TABELA_DE_OUTRO_VENDEDOR, lucroPrecificadoDoProduto, opcoesDasPrecificacoes, precificacoesSemProdutoEmDia, secoesComAsTabelas, tabelasQueOUsuarioVe, type ItemParaOAviso, type OpcaoDePrecificacao, type PrecificacaoDisponivel, type PrecificacaoListada, type ProdutoParaOOrcamento } from '@/utils/precificacoes-ia-no-orcamento'
import { syncCustomerRecurrenceOnSale } from '@/lib/customer-recurrence'
import { distributeDiscountToItems } from '@/utils/distribute-discount'
import { gravarItensReprecificados } from '@/utils/nfe/gravar-itens-reprecificados'
import { resolveItemRtPctDecimal, type RtCatalogEntry } from '@/utils/balcao-rt'
import { mapBudgetItemsToSaleItems } from '@/utils/budget-item-to-sale-item'
import {
    mapBudgetItemsToOrderItems,
    BUDGET_ITEM_SELECT_FOR_ORDER,
    type BudgetItemForOrder,
} from '@/utils/budget-item-to-order-item'
import { useTenantTaxContext } from '@/hooks/use-tenant-tax-context'
import { MRM_ERROR_RRO_NON_POSITIVE, MRM_ENGINE_VERSION } from '@/types/mrm'
import { PAGE_SIZE } from '@/constants/pagination'
import { STATUS_DO_ORCAMENTO as statusConfig } from '@/constants/status-do-orcamento'
import { ListaDeOrcamentos } from '@/page-parts/shared/lista-de-orcamentos.component'
import type { TenantSnapshotContext } from '@/lib/items-snapshot'
import { calculateMotorV17ForPage, calculateMotorV17ForPageFull } from '@/utils/mrm-engine-v17/legacy-adapter'
import {
    AVISO_DE_SAVE_BLOQUEADO,
    bloqueiaOSave,
    descontoMaximoFracao,
    estadoDoDesconto,
    payloadDoRastroDaAutorizacao,
} from '@/utils/limite-de-desconto'
import {
    AutorizacaoDoDesconto,
    useAutorizacaoDoDesconto,
    type ModoDeAbsorcao,
} from '@/page-parts/shared/autorizacao-do-desconto.component'
import { consolidateStDifalFromItems, computeTotalACobrar } from '@/utils/icms-st-difal'
import { useResidualDistribution } from '@/hooks/use-residual-distribution'
import { type ResidualItemInput, validateResidualVsCascade } from '@/utils/residual-distribution'
import { ResidualDistributionBlock } from '@/page-parts/shared/residual-distribution-block.component'
import { NOTA_DA_DECOMPOSICAO, applyDecompositionToResidual } from '@/utils/residual-from-decomposition'
import { buildDecomposition } from '@/utils/decomposition-dre'
import { buildBudgetDecompositionInput } from '@/utils/budget-decomposition-input'
import { resolveSegmentoDaConstrucao } from '@/utils/despesas-do-segmento'
import { pisCofinsNominalFromEffective } from '@/utils/sale-context'
import { PRODUCT_TAX_SELECT, SERVICE_TAX_SELECT } from '@/utils/item-tax-columns'
import { pctToFraction, pisCofinsFractionFromItem } from '@/utils/rate-scale'
import {
    allocateAccessories,
    buildDocumentAccessoriesPayload,
    inheritDocumentAccessories,
    type DocumentAccessoryHeader,
    resolveAccessoriesSource,
    resolveItemFicha,
    roundAllocationsToCents,
    DEFAULT_ALLOCATION_CRITERIA,
    type AllocationCriteria,
    type AllocationTarget,
} from '@/utils/budget-accessories'
import {
  buildItemTaxRatesFromProduct,
  mergeItemAndTenantRates,
  resolveItemCsllPct,
  resolveItemIrpjPct,
  resolveProductCostAndLabor,
  resolveProductFinancialExpense,
  resolveProductExpenseBreakdown,
  type ItemTaxRates,
} from '@/utils/item-tax-rates'
import { computeConsolidatedDRE, type DREItemInput } from '@/utils/consolidated-dre'
import { ConsolidatedDREBlock } from '@/page-parts/shared/consolidated-dre-block.component'
import { extractEpicV5DisplayData } from '@/utils/mrm-display-extractor'
import { enrichItemsForMotor } from '@/utils/motor-item-enrichment'
import { filterDeletedDocuments } from '@/utils/document-deleted'
import { useDeletedDocuments } from '@/hooks/use-deleted-documents.hook'
import { hydrateDocumentSnapshots } from '@/lib/document-snapshot'
import { coerceLegacyDiscountMode } from '@/config/feature-flags'
import { decideMrmAction } from '@/utils/mrm-policies'
import { aggregateMotorResults } from '@/utils/mrm-aggregate'
import { RROWarningModal } from '@/components/mrm/RROWarningModal'
import { RequiresReviewBadge } from '@/components/mrm/RequiresReviewBadge'

const formatCurrency = formatBRL

/**
 * Total a cobrar de um orçamento SALVO (Relatório 20/06/2026, Item 3): reconstrói o valor
 * que o cliente efetivamente paga = total_value + tributos por fora persistidos
 * (ICMS-ST / DIFAL / FCP / ICMS Compl.). Usado para que a soma das parcelas (boleto/cartão)
 * feche EXATAMENTE com o "Total a cobrar" pós-desconto, em vez do total_value (que exclui
 * os tributos por fora). NÃO altera total_value/final_value da venda (base econômica do RRO).
 */
function getBudgetTotalACobrar(budget: any): number {
    if (!budget) return 0
    return computeTotalACobrar({
        total_value: Number(budget.total_value) || 0,
        icms_st_value: Number(budget.icms_st_value) || 0,
        difal_value: Number(budget.difal_value) || 0,
        fcp_value: Number(budget.fcp_value) || 0,
        icms_compl_value: Number(budget.icms_compl_value) || 0,
    })
}



const PAYMENT_METHODS = [
    { value: 'PIX', label: '⚡ PIX' },
    { value: 'DINHEIRO', label: '💵 Dinheiro' },
    { value: 'CARTAO_CREDITO', label: '💳 Cartão de Crédito' },
    { value: 'CARTAO_DEBITO', label: '💳 Cartão de Débito' },
    { value: 'BOLETO', label: '📄 Boleto' },
    { value: 'TRANSFERENCIA', label: '🏦 Transferência' },
    { value: 'CHEQUE', label: '🧾 Cheque' },
    { value: 'CHEQUE_PRE_DATADO', label: '🗓️ Cheque Pré-datado' },
    { value: 'LANCAMENTOS_A_RECEBER', label: '📋 Lançamentos a Receber' },
]

interface BudgetItemRow {
    key: string
    /** D-A: o destino do cadastro congelado na inserção (`readSnapshotColumn`). */
    destination_snapshot?: ReturnType<typeof readSnapshotColumn>
    product_id: string | null
    service_id?: string | null
    product_name: string
    quantity: number
    unit_price: number
    total: number
    commission_table_id?: string | null
    commission_percent?: number
    profit_percent?: number
    /** EPIC-RT v8: RT (Comissão Reserva Técnica) do produto/serviço — % base-100. */
    rt_reserve_percent?: number
    /** Custo unitário do produto/serviço — alimenta CP do motor RR (Sprint S8). */
    cost_total?: number
    /** V8.1 (2026-05-24): Parcela de MO produtiva inclusa em cost_total (R$ unitário).
     *  Permite separar "Custo do produto" (material) de "MOD" (mão de obra) na DRE. */
    productive_labor_unit?: number
    /** V13 (2026-05-25): Despesa Financeira POR UNIDADE do produto (R$).
     *  Origem: pricing_calculations.val_financial_expense / yield_quantity.
     *  Quando presente, motor usa snapshot (× qty) em vez de tenant.financial_pct × RV. */
    financial_expense_unit?: number | null
    /** V14 (2026-05-25): snapshot COMPLETO dos 4 buckets de despesa do produto.
     *  Origem: pricing_calculations.val_* + pct_*. Quando presente, motor usa
     *  TODOS os 4 buckets do snapshot × qty (ignora tenant.expense_breakdown). */
    expense_breakdown_unit?: import('@/utils/item-tax-rates').ProductExpenseBreakdown | null
    /** Alíquotas tributárias específicas do item (Sprint S11). NULL = fallback tenant. */
    item_tax_rates?: ItemTaxRates | null
    isManual?: boolean
    isService?: boolean
}

/** Relatório 21/07/2026 (item 6): dados de uma opção (produto ou serviço) no seletor do orçamento. */
interface CodeNameOptionData {
    value: string
    label: string
    code: string
    name: string
}

/** Renderiza a opção do dropdown (produto/serviço) em 2 colunas: código (à esquerda) | nome completo. */
function renderCodeNameOption(data: CodeNameOptionData) {
    return (
        <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', width: '100%' }}>
            {data.code ? (
                <span
                    style={{
                        color: '#94a3b8',
                        minWidth: 72,
                        flexShrink: 0,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                    }}
                >
                    {data.code}
                </span>
            ) : null}
            <span style={{ flex: 1, whiteSpace: 'normal', wordBreak: 'break-word' }}>{data.name}</span>
        </div>
    )
}

/**
 * Os dados fiscais do cliente do cadastro rápido (opcionais): conferidos e mapeados pela MESMA função da ficha do cliente
 * (`colunasFiscaisDoCliente`). O que vier torto é recusa nomeada antes de gravar; o que não vier fica nulo (pendência na nota).
 */
function colunasDoClienteRapido(fiscal: unknown): Record<string, unknown> {
    if (!fiscal || typeof fiscal !== 'object') return {}
    const v = Object.fromEntries(Object.entries(fiscal as Record<string, unknown>).filter(([, x]) => x !== undefined && x !== null && x !== ''))
    const erros = errosDoClienteFiscal(v)
    if (erros.length) throw new Error(`Dados fiscais do cliente: ${erros.join('; ')}`)
    return colunasFiscaisDoCliente(v)
}

function Budgets() {
    const { modal: modalApi } = AntdApp.useApp()
    const { data: budgets = [], isLoading, mutate: reloadBudgets } = useBudgets()
    const { data: customers = [] } = useCustomers()
    const { data: products = [], mutate: recarregarProdutos } = useProducts()
    const { data: employees = [] } = useEmployees()
    const { data: services = [] } = useServices()
    const { currentUser, tenantId } = useAuth()
    const { isMobile } = useDevice()
    const mrmConfig = useTenantTaxContext()
    const [drawerOpen, setDrawerOpen] = useState(false)
    const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null)
    // Filtro "mostrar excluídos": OCULTOS por padrão. Cancelados seguem como sempre.
    const [mostrarExcluidos, setMostrarExcluidos] = useState(false)
    const [detailDrawerOpen, setDetailDrawerOpen] = useState(false)
    const [paymentModalOpen, setPaymentModalOpen] = useState(false)
    const [selectedBudget, setSelectedBudget] = useState<any>(null)
    const [budgetItems, setBudgetItems] = useState<BudgetItemRow[]>([])
    /** Todas as precificações da conta que este usuário vê (23/12/2026), lidas ao escolher o vendedor. */
    const [precificacoesDaConta, setPrecificacoesDaConta] = useState<PrecificacaoListada[]>([])
    // 23/12/2026: o servidor grava o produto das precificações sem produto em dia (o lote ao abrir; uma ao escolher). Enquanto grava, o seletor diz
    // que está atualizando; o que o gravador RECUSA fica aqui, por orçamento, com a frase — é o único bloqueio (`opcoesDasPrecificacoes`)
    const [gravacaoDosProdutos, setGravacaoDosProdutos] = useState<{ atualizando: boolean; recusas: Map<string, string> }>({ atualizando: false, recusas: new Map() })
    // a tabela de produtos do vendedor escolhido aqui: a RESERVA do gravador para a precificação sem vendedor/tabela própria (23/12/2026). Lida na hora
    // da chamada (a lista e as tabelas chegam em paralelo)
    const tabelaReservaRef = useRef<string | null>(null)
    // Doc 29/07 (item 1.1.6): o menu ⋮ deve fechar automaticamente ao rolar a lista.
    const [openKebabId, setOpenKebabId] = useState<string | null>(null)
    const [detailItems, setDetailItems] = useState<any[]>([])
    const [searchText, setSearchText] = useState('')
    // FEAT-ORCAMENTO-FILTRO-UNIFICADO-001: intervalo de data (padrão Vendas).
    const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null]>([null, null])
    const [saving, setSaving] = useState(false)
    const [waConnected, setWaConnected] = useState(false)
    const [waWebhookUrl, setWaWebhookUrl] = useState<string | null>(null)
    const [sendingWaId, setSendingWaId] = useState<string | null>(null)
    const [waThrottleSecondsLeft, setWaThrottleSecondsLeft] = useState(0)
    const [budgetMessageTemplate, setBudgetMessageTemplate] = useState<string | null>(null)
    const [form] = Form.useForm()
    const [paymentForm] = Form.useForm()
    const [customInstallments, setCustomInstallments] = useState<InstallmentRow[]>([{ date: null, amount: 0 }])
    const [installmentPreset, setInstallmentPreset] = useState<InstallmentPresetValue>('customizado')
    // Informative installments in the budget create/edit form (not saved to DB)
    // 24/12/2026 (dono do produto): o parcelamento é "com entrada ou sem entrada, e depois em quantidade de vezes" — `parcelamento-do-orcamento.ts`.
    const [budgetFormQuantidade, setBudgetFormQuantidade] = useState(1)
    const [budgetFormCustomInstallments, setBudgetFormCustomInstallments] = useState<InstallmentRow[]>([{ date: null, amount: 0 }])
    const [budgetFormWithEntry, setBudgetFormWithEntry] = useState(false)
    const [attachFile, setAttachFile] = useState<File | null>(null)
    const [attachDesc, setAttachDesc] = useState('')
    const [customerMode, setCustomerMode] = useState<'existing' | 'manual'>('existing')
    const [messageApi, contextHolder] = message.useMessage()
    const [empProductTables, setEmpProductTables] = useState<{id: string; name: string; type: string; commission_percent?: number}[]>([])
    const [empServiceTables, setEmpServiceTables] = useState<{id: string; name: string; type: string; commission_percent?: number}[]>([])
    const [tableSections, setTableSections] = useState<{key: string; tableId: string | null}[]>([{key: 'ts-0', tableId: null}])
    const [globalDiscountPercent, setGlobalDiscountPercent] = useState(0)
    /**
     * ESPEC VII.2 — a AUTORIZAÇÃO do desconto acima do limite.
     *
     * `false` é o estado inicial e o correto: o checkbox tem de ser CLICADO a cada vez. Ele
     * reseta quando o desconto muda, porque autorizar 40% não é autorizar 60% — a mensagem
     * nomeia o percentual, e a autorização vale para o que foi lido.
     */
    const { autorizado: descontoAutorizadoVII, setAutorizado: setDescontoAutorizadoVII } =
        useAutorizacaoDoDesconto(globalDiscountPercent)

    // ── R10 · R11 · R12 — ACRÉSCIMOS DO DOCUMENTO ──
    // "Um frete atende vários produtos" (R11). Os três valores são COTADOS AQUI, e a NF-e já
    // obriga o rateio por item (`vFrete` existe no nível do item). `null` é NÃO COTADO, e é o
    // estado de todo orçamento existente: nele o cadastro do produto continua prevalecendo,
    // exatamente como hoje, sem migração retroativa.
    const [docFreightValue, setDocFreightValue] = useState<number | null>(null)
    const [docInsuranceValue, setDocInsuranceValue] = useState<number | null>(null)
    const [docAccessoryValue, setDocAccessoryValue] = useState<number | null>(null)
    const [docAllocationCriteria, setDocAllocationCriteria] = useState<AllocationCriteria>(DEFAULT_ALLOCATION_CRITERIA)
    const [discountInputMode, setDiscountInputMode] = useState<'PERCENT' | 'AMOUNT'>('PERCENT')
    const [discountMode, setDiscountMode] = useState<DiscountMode>('PROPORTIONAL')
    const skipTableAutoSelectRef = useRef(false)

    // ── Products-in-budgets drawer state ──
    const [prodBudgetDrawerOpen, setProdBudgetDrawerOpen] = useState(false)
    const [prodBudgetLoading, setProdBudgetLoading] = useState(false)
    const [commissionTables, setCommissionTables] = useState<{id: string; name: string}[]>([])
    const [prodBudgetRows, setProdBudgetRows] = useState<{
        budgetId: string
        budgetNum: string
        customerName: string
        employeeName: string
        customerId: string | null
        employeeId: string | null
        items: {productId: string | null; productName: string; commissionTableId: string | null; quantity: number; unitPrice: number}[]
        matchItems?: {productId: string | null; productName: string; quantity: number; unitPrice: number}[]
    }[]>([])
    const [pbFilterTable, setPbFilterTable] = useState<string | undefined>()
    const [pbFilterProduct, setPbFilterProduct] = useState<string | undefined>()
    const [pbFilterCustomer, setPbFilterCustomer] = useState<string | undefined>()
    const [pbFilterEmployee, setPbFilterEmployee] = useState<string | undefined>()
    const [pbTableProducts, setPbTableProducts] = useState<{id: string; name: string}[]>([])

    // MRM S2.3: estado do modal de aviso RRO ≤ 0 para budgets.
    // `pendingMrmSave` armazena a continuação (resolve/reject) do save bloqueado
    // aguardando confirmação do usuário no modal.
    const [mrmWarnOpen, setMrmWarnOpen] = useState(false)
    const [mrmWarnMessage, setMrmWarnMessage] = useState('')
    const pendingMrmConfirmRef = useRef<((confirmed: boolean) => void) | null>(null)
    const askMrmConfirmation = (message: string): Promise<boolean> => {
        return new Promise<boolean>((resolve) => {
            setMrmWarnMessage(message)
            setMrmWarnOpen(true)
            pendingMrmConfirmRef.current = (confirmed: boolean) => {
                setMrmWarnOpen(false)
                pendingMrmConfirmRef.current = null
                resolve(confirmed)
            }
        })
    }

    useEffect(() => {
        async function fetchSettings() {
            const { data: settings } = await supabase
                .from('tenant_settings')
                .select('whatsapp_connected, n8n_webhook_url, whatsapp_budget_message')
                .limit(1)
                .single()
            const fromTenant = settings?.whatsapp_connected ?? false
            setWaWebhookUrl(settings?.n8n_webhook_url ?? null)
            setBudgetMessageTemplate(settings?.whatsapp_budget_message ?? null)
            try {
                const statusRes = await fetch('/api/whatsapp/status')
                const status = await statusRes.json().catch(() => ({}))
                setWaConnected(fromTenant || (status?.canSend === true))
            } catch {
                setWaConnected(fromTenant)
            }
        }
        fetchSettings()
    }, [])

    useEffect(() => {
        if (waThrottleSecondsLeft <= 0) return
        const t = setInterval(() => setWaThrottleSecondsLeft((s) => (s <= 1 ? 0 : s - 1)), 1000)
        return () => clearInterval(t)
    }, [waThrottleSecondsLeft])

    // Doc 29/07 (item 1.1.6): fecha o ⋮ aberto ao rolar qualquer container (fase de captura
    // pega o scroll da lista mobile, que tem overflow próprio e não borbulha).
    useEffect(() => {
        if (openKebabId == null) return
        const close = () => setOpenKebabId(null)
        window.addEventListener('scroll', close, true)
        return () => window.removeEventListener('scroll', close, true)
    }, [openKebabId])

    // Filtro "mostrar excluídos" — OCULTOS por padrão. Consulta separada, porque `useBudgets`
    // carrega com `.eq('is_active', true)` e é hook compartilhado: alargá-lo faria os
    // excluídos vazarem para toda tela que o consome. Ver `use-deleted-documents.hook.ts`.
    const { deleted: orcamentosExcluidos } = useDeletedDocuments<Record<string, unknown>>(
        'budgets',
        'id, status, total_value, created_at, customer_id, employee_id, source_order_id',
        mostrarExcluidos,
    )
    const budgetsComExcluidos = useMemo(
        () => (mostrarExcluidos
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            ? [...(budgets as any[]), ...(orcamentosExcluidos as any[]).filter(
                (e) => !(budgets as { id: string }[]).some((b) => b.id === e.id))]
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            : (budgets as any[])),
        [budgets, orcamentosExcluidos, mostrarExcluidos],
    )

    const filteredData = useMemo(() => {
        // T12: ocultar pagos — lista mostra apenas Rascunho e Aguardando pagamento (+ SENT/APPROVED em transição)
        // Doc 29/07 (itens 1.2.8 / 2.1.3): ocultar orçamentos-espelho (source_order_id != null) — são
        // registros-ponte de pedidos enviados para aprovação, não orçamentos criados manualmente.
        let visible = filterDeletedDocuments(budgetsComExcluidos, mostrarExcluidos)
            .filter(b => b.status !== 'PAID' && !(b as any).source_order_id)
        // FEAT-ORCAMENTO-FILTRO-UNIFICADO-001: intervalo de data (padrão Vendas).
        const [start, end] = dateRange
        if (start && end) {
            visible = visible.filter(b => {
                if (!b.created_at) return true
                const d = dayjs(b.created_at)
                return !d.isBefore(start, 'day') && !d.isAfter(end, 'day')
            })
        }
        if (!searchText) return visible
        // FEAT-ORCAMENTO-FILTRO-UNIFICADO-001: busca única por produto, cliente, vendedor (ou nº).
        const q = searchText.toLowerCase()
        return visible.filter(b => {
            const cust = (b.customer?.name || '').toLowerCase()
            const emp = (b.employee?.name || '').toLowerCase()
            const num = `orc-${b.id.substring(0, 4)}`.toLowerCase()
            const prods = (b.budget_items || [])
                .map((i: any) => i.products?.name || i.services?.name || '')
                .join(' ')
                .toLowerCase()
            return cust.includes(q) || emp.includes(q) || num.includes(q) || b.id.toLowerCase().includes(q) || prods.includes(q)
        })
    }, [budgetsComExcluidos, mostrarExcluidos, searchText, dateRange])

    // ── Fetch data for "Ver produtos em orçamentos" drawer ──
    const openProdBudgetDrawer = async () => {
        setProdBudgetDrawerOpen(true)
        setProdBudgetLoading(true)
        try {
            const [tablesRes, budgetsRes] = await Promise.all([
                (supabase as any).from('commission_tables').select('id, name').order('name'),
                (supabase as any)
                    .from('budgets')
                    .select('id, customer:customers(id, name), employee:employees(id, name), budget_items(product_id, quantity, unit_price, products(id, name, commission_table_id))')
                    .in('status', ['DRAFT', 'SENT', 'APPROVED', 'AWAITING_PAYMENT', 'SENT_TO_ORDER'])
                    .eq('is_active', true)
                    .order('created_at', { ascending: false }),
            ])
            setCommissionTables((tablesRes.data || []) as {id: string; name: string}[])
            const rows = (budgetsRes.data || []).map((b: any) => ({
                budgetId: b.id,
                budgetNum: `ORC-${b.id.substring(0, 4).toUpperCase()}`,
                customerName: b.customer?.name || '—',
                employeeName: b.employee?.name || '—',
                customerId: b.customer?.id || null,
                employeeId: b.employee?.id || null,
                items: (b.budget_items || []).map((i: any) => ({
                    productId: i.product_id || null,
                    productName: i.products?.name || 'Item manual',
                    commissionTableId: i.products?.commission_table_id || null,
                    quantity: Number(i.quantity) || 0,
                    unitPrice: Number(i.unit_price) || 0,
                })),
            }))
            setProdBudgetRows(rows)
        } finally {
            setProdBudgetLoading(false)
        }
    }

    // Update product list when table filter changes
    const handlePbTableChange = (tableId: string | undefined) => {
        setPbFilterTable(tableId)
        setPbFilterProduct(undefined)
        if (!tableId) {
            setPbTableProducts([])
            return
        }
        // Collect unique products from that table across all budget rows
        const seen = new Set<string>()
        const prods: {id: string; name: string}[] = []
        for (const row of prodBudgetRows) {
            for (const item of row.items) {
                if (item.commissionTableId === tableId && item.productId && !seen.has(item.productId)) {
                    seen.add(item.productId)
                    prods.push({ id: item.productId, name: item.productName })
                }
            }
        }
        prods.sort((a, b) => a.name.localeCompare(b.name))
        setPbTableProducts(prods)
    }

    // Compute filtered rows for the drawer
    const pbFilteredRows = useMemo(() => {
        return prodBudgetRows.filter(row => {
            if (pbFilterCustomer && row.customerId !== pbFilterCustomer) return false
            if (pbFilterEmployee && row.employeeId !== pbFilterEmployee) return false
            const matchItems = row.items.filter(item => {
                if (pbFilterTable && item.commissionTableId !== pbFilterTable) return false
                if (pbFilterProduct && item.productId !== pbFilterProduct) return false
                return true
            })
            return matchItems.length > 0
        }).map(row => ({
            ...row,
            matchItems: row.items.filter(item => {
                if (pbFilterTable && item.commissionTableId !== pbFilterTable) return false
                if (pbFilterProduct && item.productId !== pbFilterProduct) return false
                return true
            }),
        }))
    }, [prodBudgetRows, pbFilterTable, pbFilterProduct, pbFilterCustomer, pbFilterEmployee])

    const pbTotalQty = useMemo(() =>
        pbFilteredRows.reduce((s, r) => s + r.matchItems.reduce((ss, i) => ss + i.quantity, 0), 0),
    [pbFilteredRows])

    const { canView, canEdit, isAdmin } = usePermissions()
    if (!canView(MODULES.BUDGETS)) {
        return <Layout title={PAGE_TITLES.BUDGETS}><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    }

    // ORC-006/007 (Relatório 24/07): os indicadores do topo refletem o MÊS filtrado
    // (não o total histórico). Filtro próprio, independente da busca da listagem abaixo.
    const [indicatorMonth, setIndicatorMonth] = useState<Dayjs>(dayjs())
    const budgetsForMonth = budgets.filter(b => b.created_at && dayjs(b.created_at).isSame(indicatorMonth, 'month'))

    // KPIs (sobre o mês filtrado)
    const totalBudgets = budgetsForMonth.length
    const pendingBudgets = budgetsForMonth.filter(b => ['SENT', 'APPROVED', 'AWAITING_PAYMENT'].includes(b.status)).length
    const paidBudgets = budgetsForMonth.filter(b => ['PAID', 'SENT_TO_ORDER'].includes(b.status)).length
    const totalValue = budgetsForMonth.filter(b => !['REJECTED', 'EXPIRED'].includes(b.status)).reduce((s, b) => s + Number(b.total_value || 0), 0)

    // ── Adicionar item ao orçamento ──
    const handleAddProduct = (tableId: string) => {
        setBudgetItems(prev => [...prev, {
            key: Date.now().toString(),
            product_id: '',
            product_name: '',
            quantity: 1,
            unit_price: 0,
            total: 0,
            isManual: false,
            commission_table_id: tableId,
        }])
    }

    const handleAddManualItem = () => {
        setBudgetItems(prev => [...prev, {
            key: Date.now().toString(),
            product_id: null,
            product_name: '',
            quantity: 1,
            unit_price: 0,
            total: 0,
            isManual: true,
        }])
    }

    const handleAddService = (tableId: string) => {
        setBudgetItems(prev => [...prev, {
            key: Date.now().toString(),
            product_id: null,
            service_id: '',
            product_name: '',
            quantity: 1,
            unit_price: 0,
            total: 0,
            isService: true,
            commission_table_id: tableId,
        }])
    }

    const handleServiceSelect = (key: string, serviceId: string) => {
        const svc = services.find((s: any) => s.id === serviceId)
        const allTables = [...empProductTables, ...empServiceTables]
        setBudgetItems(prev => prev.map(item => {
            if (item.key !== key) return item
            const commTable = allTables.find(t => t.id === item.commission_table_id)
            const commissionPercent = (svc?.commission_percent != null && Number(svc.commission_percent) > 0)
                ? Number(svc.commission_percent)
                : Number(commTable?.commission_percent || 0)
            const basePrice = Number(svc?.base_price || 0)
            // V7+ (2026-05-24): fallback robusto para serviços com cost_total=0
            // V8.6: passa tenant context para cálculo runtime de MO produtiva
            const laborTenantCtxSvc = {
                production_labor_cost: mrmConfig.production_labor_cost,
                monthly_workload_minutes: mrmConfig.monthly_workload_minutes,
                productive_value_per_minute: mrmConfig.productive_value_per_minute,
            }
            // V16.2 (Founder 2026-05-27): semântica V9-I5 — cost_total = só material,
            // productive_labor_unit = MO separada. Motor soma. Evita dupla contagem.
            const { costTotal, productiveLaborUnit } = resolveProductCostAndLabor(svc, laborTenantCtxSvc)
            // V13 (2026-05-25): snapshot Despesa Financeira do produto
            const financialExpenseUnit = resolveProductFinancialExpense(svc)
            // V14 (2026-05-25): snapshot completo dos 4 buckets de despesa
            const expenseBreakdownUnit = resolveProductExpenseBreakdown(svc)
            const profitPercent = (svc?.profit_percent != null && Number(svc.profit_percent) > 0)
                ? Number(svc.profit_percent)
                : (basePrice > 0 && costTotal > 0 ? Math.max(0, ((basePrice - costTotal) / basePrice) * 100) : 0)
            // V7+ (2026-05-24): usa helper centralizado que também lê pis_cofins_pct agregado
            const svcTaxRates: ItemTaxRates = buildItemTaxRatesFromProduct(svc)
            return {
                ...item,
                service_id: serviceId,
                product_name: svc?.name || '',
                unit_price: basePrice,
                commission_percent: commissionPercent,
                profit_percent: profitPercent,
                cost_total: costTotal,
                productive_labor_unit: productiveLaborUnit,
                financial_expense_unit: financialExpenseUnit,
                expense_breakdown_unit: expenseBreakdownUnit,
                item_tax_rates: svcTaxRates,
                // D-A: cópia do destino do cadastro NO MOMENTO DA INSERÇÃO. Daqui em diante
                // o item do orçamento responde por ele; reprecificar o serviço depois não
                // altera este orçamento.
                destination_snapshot: readSnapshotColumn(svc),
                total: basePrice * item.quantity,
                isService: true,
            }
        }))
    }

    /**
     * O item preenchido com o produto — UM caminho só, para o "Adicionar Produto" (uma linha) e para as precificações I.A. escolhidas de uma vez
     * (23/12/2026). Duas cópias deste preenchimento seriam `copia-divergente.md`: o congelamento novo entraria só numa delas.
     */
    const itemComProduto = (item: BudgetItemRow, productId: string, lista: typeof products = products): BudgetItemRow => {
            // `lista`: os produtos RELIDOS depois de o servidor gravar o da precificação (23/12/2026) — os do SWR desta renderização ainda não o têm
            const prod = lista.find((p: any) => p.id === productId)
            const allTables = [...empProductTables, ...empServiceTables]
            const commTable = allTables.find(t => t.id === item.commission_table_id)
            const commissionPercent = (prod?.commission_percent != null && Number(prod.commission_percent) > 0)
                ? Number(prod.commission_percent)
                : Number(commTable?.commission_percent || 0)
            const salePrice = Number(prod?.sale_price || 0)
            // V7+ (2026-05-24): fallback robusto para produtos com cost_total=0
            // V8.6: passa tenant context para cálculo runtime de MO produtiva
            const laborTenantCtx = {
                production_labor_cost: mrmConfig.production_labor_cost,
                monthly_workload_minutes: mrmConfig.monthly_workload_minutes,
                productive_value_per_minute: mrmConfig.productive_value_per_minute,
            }
            // V16.2 (Founder 2026-05-27): semântica V9-I5 — cost_total = só material,
            // productive_labor_unit = MO separada. Motor soma. Evita dupla contagem.
            const { costTotal, productiveLaborUnit } = resolveProductCostAndLabor(prod, laborTenantCtx)
            // V13 (2026-05-25): snapshot Despesa Financeira do produto
            const financialExpenseUnit = resolveProductFinancialExpense(prod)
            // V14 (2026-05-25): snapshot completo dos 4 buckets de despesa
            const expenseBreakdownUnit = resolveProductExpenseBreakdown(prod)
            const profitPercent = (prod?.profit_percent != null && Number(prod.profit_percent) > 0)
                ? Number(prod.profit_percent)
                : (salePrice > 0 && costTotal > 0 ? Math.max(0, ((salePrice - costTotal) / salePrice) * 100) : 0)
            // V7+ (2026-05-24): usa helper centralizado que também lê pis_cofins_pct agregado
            const prodTaxRates: ItemTaxRates = buildItemTaxRatesFromProduct(prod)
            return {
                ...item,
                product_id: productId,
                product_name: prod?.name || '',
                unit_price: salePrice,
                commission_percent: commissionPercent,
                profit_percent: profitPercent,
                cost_total: costTotal,
                productive_labor_unit: productiveLaborUnit,
                financial_expense_unit: financialExpenseUnit,
                expense_breakdown_unit: expenseBreakdownUnit,
                item_tax_rates: prodTaxRates,
                // D-A: idem — o destino do cadastro é congelado na inserção.
                destination_snapshot: readSnapshotColumn(prod),
                total: salePrice * item.quantity,
                isManual: false,
            }
    }

    const handleProductSelect = (key: string, productId: string) => {
        setBudgetItems(prev => prev.map(item => (item.key !== key ? item : itemComProduto(item, productId))))
    }

    /**
     * As precificações I.A. escolhidas entram de uma vez: uma linha por precificação, quantidade 1, na seção da tabela dela (23/12/2026). Depois
     * a rota diz o NÚMERO EXIBIDO (43-ALU) e o cliente de cada uma: o item passa a se chamar "<número> — <cliente>", e o orçamento sem cliente
     * carrega o delas (`clienteDasPrecificacoes`). A rota falhando, os itens ficam como entraram e o aviso diz por quê.
     */
    const handleAddPrecificacoes = async (escolhidas: PrecificacaoDisponivel[], lista: typeof products = products) => {
        if (escolhidas.length === 0) return
        const agora = Date.now()
        const chaves = escolhidas.map((_, i) => `${agora}-ia-${i}`)
        setTableSections(prev => secoesComAsTabelas(prev, [...new Set(escolhidas.map(e => e.tabelaId))], (i) => `ts-${agora}-${i}`))
        setBudgetItems(prev => [...prev, ...escolhidas.map((e, i) => itemComProduto({
            key: chaves[i], product_id: '', product_name: '', quantity: 1, unit_price: 0, total: 0, isManual: false, commission_table_id: e.tabelaId,
        }, e.id, lista))])
        const codigoDe = new Map(escolhidas.map(e => [e.id, String((lista as unknown as ProdutoParaOOrcamento[]).find(p => p.id === e.id)?.code ?? '')]))
        try {
            const r = await fetch(`/api/orcamentos/precificacoes-ia?codigos=${encodeURIComponent([...codigoDe.values()].filter(Boolean).join(','))}`)
            const corpo = await r.json().catch(() => ({})) as { precificacoes?: Array<{ codigo: string; numeroExibido: string; cliente: { nome: string; telefone: string | null } }>; error?: string }
            if (!r.ok || !corpo.precificacoes) { messageApi.warning(`As precificações entraram, mas o cliente e o número não foram lidos: ${corpo.error ?? `falha ${r.status}`}`); return }
            const porCodigo = new Map(corpo.precificacoes.map(p => [p.codigo, p]))
            setBudgetItems(prev => prev.map(item => {
                const i = chaves.indexOf(item.key)
                const lida = i >= 0 ? porCodigo.get(codigoDe.get(escolhidas[i].id) ?? '') : undefined
                return lida ? { ...item, product_name: `${lida.numeroExibido} — ${lida.cliente.nome.trim()}` } : item
            }))
            const decisao = clienteDasPrecificacoes(corpo.precificacoes.map(p => p.cliente), customers as { id: string; name?: string | null }[],
                Boolean(form.getFieldValue('customer_id')) || Boolean(String(form.getFieldValue('manual_customer_name') ?? '').trim()))
            if (decisao.tipo === 'cadastrado') { setCustomerMode('existing'); form.setFieldsValue({ customer_id: decisao.customerId }) }
            else if (decisao.tipo === 'novo') { setCustomerMode('manual'); form.setFieldsValue({ customer_id: undefined, manual_customer_name: decisao.nome, ...(decisao.telefone ? { manual_customer_phone: decisao.telefone } : {}) }) }
            else if (decisao.aviso) messageApi.warning(decisao.aviso)
        } catch {
            messageApi.warning('As precificações entraram, mas o cliente e o número não foram lidos.')
        }
    }

    const handleManualDescriptionChange = (key: string, description: string) => {
        setBudgetItems(prev => prev.map(item =>
            item.key === key ? { ...item, product_name: description } : item
        ))
    }

    const handleItemChange = (key: string, field: string, value: number) => {
        setBudgetItems(prev => prev.map(item => {
            if (item.key !== key) return item
            const updated = { ...item, [field]: value }
            updated.total = updated.unit_price * updated.quantity
            return updated
        }))
    }

    const handleRemoveItem = (key: string) => {
        setBudgetItems(prev => prev.filter(i => i.key !== key))
    }

    const selectedEmployeeId = Form.useWatch('employee_id', form)
    // ICMS Complementar — hierarquia de ativação (documento oficial 2026-06-10): destinatário
    // (contribuinte?) + frete (CIF/FOB) + bloqueio ST/DIFAL + override. A decisão roda no motor
    // (Etapa 17); aqui só consolidamos os parâmetros da operação.
    /**
     * Abre o formulário de orçamento NOVO.
     *
     * Era um `onClick` inline de uma linha só no botão "Novo Orçamento". Virou função
     * nomeada porque passou a ter DOIS chamadores — o botão e o pré-preenchimento por
     * `?cliente=`. Duplicar as onze chamadas de reset seria `copia-divergente.md`, e a
     * décima-segunda entraria só numa das cópias.
     */
    function abrirNovoOrcamento() {
        form.resetFields()
        form.setFieldsValue({ employee_id: currentUser?.employee_id ?? undefined })
        setBudgetItems([])
        setGlobalDiscountPercent(0)
        setDiscountMode('PROPORTIONAL')
        setEditingBudgetId(null)
        setBudgetFormQuantidade(1)
        setBudgetFormCustomInstallments([{ date: null, amount: 0 }])
        setBudgetFormWithEntry(false)
        setDrawerOpen(true)
    }

    /**
     * `?cliente=<id>` — ver `use-pre-selecao-de-cliente.hook.ts`, que guarda a regra inteira:
     * a guarda de `router.isReady`, a limpeza do parâmetro e o id que não resolve.
     *
     * Esta é a ÚNICA leitura de query desta tela.
     */
    const [clienteForaDaLista, setClienteForaDaLista] = useState<ClientePreSelecionado | null>(null)
    usePreSelecaoDeCliente({
        aoAbrir: abrirNovoOrcamento,
        aoResolverCliente: (cliente) => {
            setCustomerMode('existing')
            form.setFieldsValue({ customer_id: cliente.id })
            // O inativo não vem em `useCustomers`. Sem opção no `<Select>`, o campo ficaria
            // VAZIO com um valor dentro — pior que não preencher.
            if (!(customers as { id: string }[]).some((c) => c.id === cliente.id)) {
                setClienteForaDaLista(cliente)
            }
        },
    })

    const selectedCustomerId = Form.useWatch('customer_id', form)
    const selectedCustomer = (customers as any[]).find((c) => c.id === selectedCustomerId)
    // Padrão nativo FOB (item 5.1a): sem valor explícito, frete fica fora da base.
    const freightMode: 'CIF' | 'FOB' = (Form.useWatch('freight_mode', form) as 'CIF' | 'FOB') ?? 'FOB'
    // Override no form é 'AUTO' | 'FORCE_OFF' (UI); o motor/DB só conhece 'FORCE_OFF' | null.
    const icmsComplOverride: 'FORCE_OFF' | null =
        Form.useWatch('icms_compl_override', form) === 'FORCE_OFF' ? 'FORCE_OFF' : null
    // Só true/false explícito dirige a hierarquia; cliente ausente ou flag nula → não cobra (legado).
    const isContributor: boolean | null =
        selectedCustomer == null
            ? null
            : selectedCustomer.is_icms_contributor === true
                ? true
                : selectedCustomer.is_icms_contributor === false
                    ? false
                    : null
    const icmsComplApplies = selectedCustomer?.is_icms_contributor === false // legado (display)
    const latestEmployeeIdRef = useRef<string | undefined>(undefined)
    const selectedEmployee = employees.find((e: any) => e.id === selectedEmployeeId) as any
    const sellerCommissionPct = (selectedEmployee?.commission_percent != null && Number(selectedEmployee.commission_percent) > 0)
        ? Number(selectedEmployee.commission_percent) / 100
        : 0

    useEffect(() => {
        if (!selectedEmployeeId) {
            setEmpProductTables([])
            setEmpServiceTables([])
            setTableSections([{key: 'ts-0', tableId: null}])
            setBudgetItems([])
            return
        }
        latestEmployeeIdRef.current = selectedEmployeeId
        // as precificações da conta (23/12/2026): a lista do seletor; falhando, a lista fica vazia e o aviso diz por quê
        fetch('/api/orcamentos/precificacoes-ia').then(async (r) => {
            const corpo = await r.json().catch(() => ({})) as { precificacoes?: PrecificacaoListada[]; error?: string }
            if (!r.ok || !corpo.precificacoes) { setPrecificacoesDaConta([]); messageApi.warning(`As precificações não foram lidas: ${corpo.error ?? `falha ${r.status}`}`); return }
            setPrecificacoesDaConta(corpo.precificacoes)
            void atualizarProdutosDasPrecificacoes(corpo.precificacoes)
        }).catch(() => { setPrecificacoesDaConta([]); messageApi.warning('As precificações não foram lidas.') })
        if (skipTableAutoSelectRef.current) {
            skipTableAutoSelectRef.current = false
            return
        }
        const empIdAtFetch = selectedEmployeeId
        ;(async () => {
            const { data } = await (supabase as any)
                .from('employee_commission_tables')
                .select('commission_tables(id, name, type, commission_percent)')
                .eq('employee_id', empIdAtFetch)
            if (empIdAtFetch !== latestEmployeeIdRef.current) return
            const tables = (data || []).map((r: any) => r.commission_tables).filter(Boolean)
            const productTables = tables.filter((t: any) => t.type === 'PRODUCT')
            const serviceTables = tables.filter((t: any) => t.type === 'SERVICE')
            setEmpProductTables(productTables)
            setEmpServiceTables(serviceTables)
            // 23/12/2026: começa pela tabela de produtos que tem precificação I.A. (a do vendedor), depois a primeira de produtos
            const comPrecificacaoIA = productTables.find((t: { id: string }) => (products as unknown as ProdutoParaOOrcamento[]).some((p) => ehPrecificacaoIA(p) && p.commission_table_id === t.id))
            const firstTable = comPrecificacaoIA || productTables[0] || serviceTables[0]
            setTableSections([{key: 'ts-0', tableId: firstTable?.id || null}])
            setBudgetItems([])
        })()
    // `products` fica FORA de propósito (23/12/2026): ele só escolhe a tabela inicial quando o vendedor muda; rodar de novo a cada atualização dos
    // produtos apagaria os itens do orçamento (o efeito zera `budgetItems`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedEmployeeId])

    const allEmpTables = useMemo(() => [...empProductTables, ...empServiceTables], [empProductTables, empServiceTables])
    // AS OPÇÕES DO SELETOR (23/12/2026): todas as precificações da conta (a rota já entrega ao vendedor só as dele), cada uma pelo produto dela
    // numa tabela do vendedor do orçamento — e, para o vendedor, só quando o orçamento é dele (`tabelasQueOUsuarioVe`). Ver `opcoesDasPrecificacoes`.
    const tabelasVistasPeloUsuario = tabelasQueOUsuarioVe(empProductTables.map((t: { id: string }) => t.id), selectedEmployeeId, {
        administrador: isAdmin || currentUser?.is_super_admin === true, vendedorId: currentUser?.employee_id ?? null,
    })
    tabelaReservaRef.current = tabelasVistasPeloUsuario[0] ?? null
    const opcoesDePrecificacao = opcoesDasPrecificacoes(precificacoesDaConta, products as unknown as ProdutoParaOOrcamento[], tabelasVistasPeloUsuario, gravacaoDosProdutos)
    const produtosDasPrecificacoes = new Set(opcoesDePrecificacao.map(o => o.produtoId).filter((x): x is string => x !== null))
    const precificacoesNasLinhas = [...new Set(budgetItems.map(i => i.product_id).filter((x): x is string => !!x && produtosDasPrecificacoes.has(x)))]
    /**
     * O LOTE AO ABRIR A LISTA (dono do produto, 23/12/2026: "dentro dessa tabela deve estar todos os produtos precificados [...] A tabela é só uma"): as
     * precificações sem produto, ou com o produto desatualizado, viram produto de uma vez no servidor (até 50 por chamada, pelo gravador único), e os
     * produtos são relidos — assim elas aparecem também no "+ Adicionar Produto" da tabela do vendedor. A recusa de cada uma fica com a frase dela.
     */
    async function atualizarProdutosDasPrecificacoes(lista: PrecificacaoListada[]) {
        const atuais = ((await recarregarProdutos()) ?? products) as unknown as ProdutoParaOOrcamento[]
        // o lote passa por TODAS (23/12/2026: "em dia" é qualquer campo que o gravador grava — o tributo em uso, o nome —, e só o servidor sabe; o
        // produto que já é o mesmo não é escrito). Só as visivelmente desatualizadas (sem produto, outro preço, outro nome) esperam o lote
        const todas = lista.map((p) => p.orcamentoId)
        const pendentes = precificacoesSemProdutoEmDia(lista, atuais)
        if (todas.length === 0) { setGravacaoDosProdutos({ atualizando: false, recusas: new Map() }); return }
        setGravacaoDosProdutos({ atualizando: pendentes.length > 0, recusas: new Map() })
        const recusas = new Map<string, string>()
        try {
            for (let i = 0; i < todas.length; i += 50) {
                const r = await fetch('/api/orcamentos/precificacoes-ia/produtos', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orcamentoIds: todas.slice(i, i + 50), tabelaId: tabelaReservaRef.current }),
                })
                const corpo = await r.json().catch(() => ({})) as { resultados?: Array<{ orcamentoId: string; recusa?: string }>; error?: string }
                if (!r.ok || !corpo.resultados) { messageApi.warning(`As precificações não foram atualizadas na tabela: ${corpo.error ?? `falha ${r.status}`}`); continue }
                for (const x of corpo.resultados) if (x.recusa) recusas.set(x.orcamentoId, x.recusa)
            }
            await recarregarProdutos()
        } catch {
            messageApi.warning('As precificações não foram atualizadas na tabela.')
        } finally {
            setGravacaoDosProdutos({ atualizando: false, recusas })
        }
    }
    /**
     * A seleção nova: as escolhíveis que entraram viram linhas (`handleAddPrecificacoes`); as que saíram tiram as linhas delas. A escolhida SEM produto
     * em dia (`gerar:<orçamento>`) manda o servidor gravar o produto, relê os produtos e entra com o produto gravado; a recusa fica na opção, com a frase.
     */
    const trocarPrecificacoes = async (ids: string[]) => {
        const entram = opcoesDePrecificacao.filter(o => o.bloqueio === null && !o.gerar && o.produtoId && ids.includes(o.produtoId) && !precificacoesNasLinhas.includes(o.produtoId))
        const saem = precificacoesNasLinhas.filter(id => !ids.includes(id))
        if (saem.length) setBudgetItems(prev => prev.filter(i => !(i.product_id && saem.includes(i.product_id))))
        if (entram.length) void handleAddPrecificacoes(entram.map(o => ({ id: o.produtoId as string, rotulo: o.rotulo, valor: o.valorVenda, tabelaId: o.tabelaId as string })))
        const aGerar = opcoesDePrecificacao.filter(o => o.gerar && o.bloqueio === null && ids.includes(valorParaGerar(o.orcamentoId)))
        if (aGerar.length === 0) return
        setGravacaoDosProdutos(g => ({ ...g, atualizando: true }))
        const gravados: Array<{ opcao: OpcaoDePrecificacao; produtoId: string; tabelaId: string }> = []
        const recusas = new Map(gravacaoDosProdutos.recusas)
        for (const o of aGerar) {
            try {
                const r = await fetch('/api/orcamentos/precificacoes-ia/produto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orcamentoId: o.orcamentoId, tabelaId: tabelaReservaRef.current }) })
                const corpo = await r.json().catch(() => ({})) as { produto?: { id: string; commission_table_id: string }; error?: string }
                if (r.ok && corpo.produto) gravados.push({ opcao: o, produtoId: corpo.produto.id, tabelaId: corpo.produto.commission_table_id })
                else recusas.set(o.orcamentoId, corpo.error ?? `falha ${r.status}`)
            } catch {
                recusas.set(o.orcamentoId, 'o servidor não respondeu')
            }
        }
        const relidos = (await recarregarProdutos()) ?? products
        setGravacaoDosProdutos({ atualizando: false, recusas })
        for (const [id, frase] of recusas) if (!gravacaoDosProdutos.recusas.has(id)) {
            const o = aGerar.find(x => x.orcamentoId === id)
            if (o) messageApi.warning(`${o.rotulo} não entrou: ${frase}.`)
        }
        const vistas = new Set(tabelasVistasPeloUsuario)
        const naTabela = gravados.filter(g => vistas.has(g.tabelaId))
        for (const g of gravados.filter(x => !vistas.has(x.tabelaId))) messageApi.warning(`${g.opcao.rotulo} não entrou: ${FRASE_TABELA_DE_OUTRO_VENDEDOR}.`)
        if (naTabela.length) void handleAddPrecificacoes(naTabela.map(g => ({ id: g.produtoId, rotulo: g.opcao.rotulo, valor: g.opcao.valorVenda, tabelaId: g.tabelaId })), relidos)
    }
    const usedTableIds = tableSections.map(s => s.tableId).filter(Boolean) as string[]
    const employeeHasNoTables = !!selectedEmployeeId && empProductTables.length === 0 && empServiceTables.length === 0
    const getItemTotalWithCommission = (item: BudgetItemRow) => item.unit_price * item.quantity
    const budgetTotal = budgetItems.reduce((s, i) => s + getItemTotalWithCommission(i), 0)

    // Teto do desconto: pool varia conforme discount_mode (Epic MRM-V6 / ADR-009).
    //   - PROPORTIONAL: pool = comissão + lucro (somam-se ambas)
    //   - SELLER_REDUCTION: pool = apenas comissão (vendedor absorve)
    //   - PROFIT_REDUCTION: pool = apenas lucro (empresa absorve)
    // ESPEC PARTE VII — `maxDiscountPercent` SAIU, com a busca binária que o refinava.
    //
    // Ele era o pool `comissão + lucro` ponderado, e alimentava o `max=` do campo: o valor
    // digitado era reduzido por `Math.min` sem recusa visível. Formulação do dono do produto
    // sobre por que o limite da VII.3 é MAIOR, e por que isso é o ponto:
    //
    //   > O clamp trata custo e despesa como percentual e eles são valor fixo. No MEI eram
    //   > 23 pontos de desconto proibidos que ainda deixavam margem.
    //
    // O limite agora é `limitePctVII`, do consolidado do motor.

    const budgetTotalWithDiscount = budgetTotal * (1 - globalDiscountPercent / 100)

    // ── Comissão e Lucro via Motor de Reapuração (RR) v2.1.0 ──
    // Desconto reduz a receita operacional (RB→RV); NUNCA reduz alíquotas.
    // RRO = RV - IMP - CP - MOD - DOP; rateio proporcional de comissão + lucro
    // + CSLL + IRPJ sobre RRO.
    //
    // Sprint S8 (EPIC-RR-DISPLAY, 20/05/2026): CP/MOD/DOP populados de verdade.
    //   CP_item  = item.cost_total × quantity  (custo do produto/serviço)
    //   MOD_item = itemBase × mod_pct          (production_labor_percent)
    //   DOP_item = itemBase × dop_pct          (fixed + variable + financial + indirect_labor)
    // A "Opção A" anterior (CP=MOD=DOP=0) tornava RRO ≈ RV, violando Etapa 7.
    const totalCommissionPct = budgetTotal > 0
        ? budgetItems.reduce((s, i) => s + i.unit_price * i.quantity * (i.commission_percent || 0) / 100, 0) / budgetTotal * 100
        : 0
    const totalProfitPct = budgetTotal > 0
        ? budgetItems.reduce((s, i) => s + i.unit_price * i.quantity * (i.profit_percent || 0) / 100, 0) / budgetTotal * 100
        : 0
    // P0 — Loading guard (Aria §7 + Quinn §4): bloqueia operações quando o
    // contexto fiscal ainda não carregou. Com rates=[] o motor calcula IMP=0
    // e infla a comissão a ~100% da receita — risco de persistir valor absurdo.
    const motorReady = !mrmConfig.enabled || (!mrmConfig.loading && mrmConfig.rates.length > 0)
    const reapurationEffectiveDate = new Date().toISOString().slice(0, 10)

    // V17 Cutover (2026-05-28): motor roda UMA VEZ sobre todos os items (consolida
    // cross-produto antes de aplicar desconto, conforme PDF Etapas 1-9).
    //
    // O enriquecimento com o cadastro vivo saiu daqui para `motor-item-enrichment.ts`. Havia
    // QUATRO cópias deste bloco — uma aqui e três em `vendas/index.tsx` — e elas já tinham
    // divergido: as de venda não recompunham custo/MO/despesa, não marcavam `is_manual_cost`
    // e duas nem resolviam o RT. Com um construtor só, acrescentar um campo vale para as
    // quatro rotas. Ver `docs/regras/copia-divergente.md`.
    //
    // >>> E ELE É A ENTRADA DOS DOIS CONSUMIDORES, NÃO SÓ DO MOTOR <<<
    // A decomposição lia `budgetItems` CRU. O custo de um item não está gravado — não existe
    // coluna `budget_items.cost_total` — então ele é RESOLVIDO do cadastro vivo, e a MO
    // produtiva do ATeste1509 só sai do fallback runtime `product_workload ×
    // (production_labor_cost ÷ monthly_workload_minutes)`, que precisa do contexto do tenant.
    // Congelado na linha, ele vale o que valia no instante em que a linha foi montada;
    // resolvido aqui, vale o que vale agora. Memoizado porque a decomposição depende dele.
    const enrichedItems = useMemo(() => enrichItemsForMotor(budgetItems, { products, services }, {
        production_labor_cost: mrmConfig.production_labor_cost,
        monthly_workload_minutes: mrmConfig.monthly_workload_minutes,
        productive_value_per_minute: mrmConfig.productive_value_per_minute,
    }), [budgetItems, products, services, mrmConfig.production_labor_cost, mrmConfig.monthly_workload_minutes, mrmConfig.productive_value_per_minute])
    // Parâmetros de operação para a hierarquia do ICMS Complementar (Etapa 17). ST/DIFAL é
    // por-produto; consolidamos como "algum item ativo" (bloqueio no nível da operação). Frete
    // e seguro separados das demais despesas acessórias (FOB exclui frete; CIF contribuinte usa
    // frete+seguro; não-contribuinte usa o total).
    const findProd = (id?: string | null) => (products as any[]).find((x) => x.id === id)
    const icmsComplParams = {
        is_contributor: isContributor,
        freight_mode: freightMode,
        st_active: budgetItems.some((i) => !!findProd(i.product_id)?.icms_st_active),
        difal_active: budgetItems.some((i) => !!findProd(i.product_id)?.difal_active),
        freight: budgetItems.reduce((s, i) => {
            const p = findProd(i.product_id)
            return s + ((Number(p?.freight_value) || 0) + (Number(p?.insurance_value) || 0)) * (Number(i.quantity) || 0)
        }, 0),
        accessory: budgetItems.reduce((s, i) => {
            const p = findProd(i.product_id)
            return s + (Number(p?.accessory_expenses_value) || 0) * (Number(i.quantity) || 0)
        }, 0),
        override: icmsComplOverride,
    }
    // Contexto do tenant para o motor V17 — UMA instância, lida pelo runtime desta tela E
    // pelo gravador do snapshot. Enquanto eram dois objetos montados em lugares diferentes, a
    // gravação podia derivar de um contexto que a tela não usava.
    // Objeto simples, não `useMemo`: este componente já tem retorno condicional antes daqui,
    // então um hook a mais violaria a ordem das hooks.
    const motorTenantCtxV17 = {
        regime: mrmConfig.regime,
        rates: mrmConfig.rates,
        mod_pct: mrmConfig.mod_pct,
        dop_pct: mrmConfig.dop_pct,
        csll_pct: mrmConfig.csll_pct,
        irpj_pct: mrmConfig.irpj_pct,
        useSnapshotRates: mrmConfig.useSnapshotRates,
        expense_breakdown: mrmConfig.expense_breakdown,
        // Etapa 5: só para a exceção do produto de revenda em tenant SERVIÇO.
        calc_type: mrmConfig.calc_type,
        mo_produtiva_pct: mrmConfig.mo_produtiva_pct,
        absorption_policy: discountModeToAbsorptionPolicy(discountMode), // Item 2: modo do dropdown
    }

    // Adendo Seção 31-A (item 5): fatorado para reuso na busca binária do teto de desconto.
    // Mesma entrada do motor, variando apenas o desconto candidato.
    const runMotorAtDiscount = (discountPct: number) => calculateMotorV17ForPage({
        items: enrichedItems,
        tenantCtx: motorTenantCtxV17,
        globalDiscountPercent: discountPct,
        effectiveDate: reapurationEffectiveDate,
        icmsComplApplies,
        icmsCompl: icmsComplParams,
    })
    const v17Results = runMotorAtDiscount(globalDiscountPercent)

    /*
      ═══ ESPEC PARTE VII — O LIMITE VEM DO MOTOR, E O CLAMP SAIU ═════════════════════════

      O consolidado é a ÚNICA fonte do limite: `limite_minimo` é a fórmula da VII.3, com o
      denominador lido da matriz e o RT% dentro (ver `motor-rro.ts`). A busca binária que
      morava aqui — 24 execuções do motor para achar onde a parcela protegida zerava — saiu
      junto com o clamp: ela existia só para alimentar o `max=` do campo.

      `ForPageFull` recomputa o consolidado e por isso era caro demais dentro da busca. Sem a
      busca, é UMA chamada.
    */
    const v17Full = motorReady && enrichedItems.length > 0
        ? calculateMotorV17ForPageFull({
            items: enrichedItems,
            tenantCtx: motorTenantCtxV17,
            globalDiscountPercent,
            effectiveDate: reapurationEffectiveDate,
            icmsComplApplies,
            icmsCompl: icmsComplParams,
        })
        : null
    /** O `d_máximo` da VII.3, em PERCENTUAL para a tela. `null` quando não é calculável. */
    const limitePctVII = (() => {
        const m = v17Full?.consolidated.motor
        if (!m) return null
        // A âncora do documento SEM desconto é a base do `d_máximo`: com desconto aplicado a
        // âncora já encolheu, e dividir por ela daria um limite que sobe conforme o usuário
        // desconta — exatamente o contrário do que o limite significa.
        const opDentro = globalDiscountPercent > 0
            ? m.ancora / (1 - globalDiscountPercent / 100)
            : m.ancora
        const f = descontoMaximoFracao({ limiteMinimo: m.limite_minimo, opDentro })
        return f == null ? null : f * 100
    })()
    /** Os tributos que a matriz manda somar e o motor não tem alíquota. Vazio é o normal. */
    const limiteIncompletoVII: readonly string[] = v17Full?.consolidated.motor.limite_incompleto ?? []
    const estadoDoDescontoVII = estadoDoDesconto({
        descontoFracao: globalDiscountPercent / 100,
        descontoMaximoFracao: limitePctVII == null ? null : limitePctVII / 100,
        autorizado: descontoAutorizadoVII,
    })

    // Preserva guard V16 — items sem componente distribuível retornam null
    const motorResultsByItem = budgetItems.map((i, idx) => {
        const itemBase = i.unit_price * i.quantity
        if (itemBase <= 0) return null
        const commPctDecimal = (i.commission_percent ?? 0) / 100
        const profPctDecimal = (i.profit_percent ?? 0) / 100
        const itemCsll = resolveItemCsllPct(i.item_tax_rates ?? null, mrmConfig.csll_pct)
        const itemIrpj = resolveItemIrpjPct(i.item_tax_rates ?? null, mrmConfig.irpj_pct)
        const totalPctDistribuivel = commPctDecimal + profPctDecimal + (Number(itemCsll) || 0) + (Number(itemIrpj) || 0)
        if (totalPctDistribuivel === 0) return null
        return v17Results[idx]
    })
    const profitAmount = motorResultsByItem.reduce((s, r) => s + (r?.new_profit ?? 0), 0)
    const commissionAmount = motorResultsByItem.reduce((s, r) => s + (r?.new_commission ?? 0), 0)
    // EPIC-RT v8 (3.9): RT consolidado CONGELADO = alíquota efetiva × total pós-desconto.
    // Persistido em budgets.rt_amount (espelha commission_amount); lido pelos relatórios RT.
    const rtAmount = (() => {
        const w = budgetItems.reduce((s, i) => {
            const prod = i.product_id ? (products as any[]).find(p => p.id === i.product_id) : null
            const svc = i.service_id ? (services as any[]).find(sv => sv.id === i.service_id) : null
            const rtPct = Number((i as any).rt_reserve_percent ?? prod?.rt_reserve_percent ?? svc?.rt_reserve_percent) || 0
            return s + i.unit_price * i.quantity * rtPct / 100
        }, 0)
        const t = budgetItems.reduce((s, i) => s + i.unit_price * i.quantity, 0)
        return t > 0 ? (w / t) * budgetTotalWithDiscount : 0
    })()
    // ICMS Complementar consolidado (Etapa 17), somado dos itens (Adendo 25-A: base = IPI somado
    // + Desp. Acessórias). NOTA (QA Quinn 23/06/2026): o motor V17 deriva os tributos por fora da
    // âncora PÓS-desconto, logo este valor já reflete o desconto da operação; a multiplicação extra
    // por `discountFactor` abaixo é um ponto a revisar separadamente (risco pré-existente de duplo
    // desconto, fora do escopo do Adendo 25-A — comportamento idêntico em single/multi-produto).
    const icmsComplFull = motorResultsByItem.reduce(
        (s, r) => s + (r?.taxes_outside?.find((t) => t.type === 'ICMS_COMPL')?.amount ?? 0),
        0,
    )

    // Desconto incide sobre o TOTAL A COBRAR (decisão 16/06/2026): os tributos por fora também
    // reduzem por (1−d). ST/DIFAL/FCP já escalam (recalculados sobre a base pós-desconto, lineares);
    // o ICMS Complementar precisa receber o fator explicitamente. Não afeta RRO/comissão/lucro — a
    // margem da empresa só reduz sobre a base; o imposto de repasse é reduzido por opção do usuário.
    const discountFactor = 1 - (globalDiscountPercent || 0) / 100
    const icmsComplAmount = icmsComplFull * discountFactor

    // EPIC-POR-FORA-V2 (S4a): ICMS-ST / DIFAL / FCP laterais — por produto. NÃO integram o RRO;
    // consolidados e persistidos à parte. Fonte única: icms-st-difal.ts.
    // CHEIO (pré-desconto, d=0) → exibição ACIMA do campo de desconto.
    const stDifalFull = consolidateStDifalFromItems(budgetItems, products as any[], 0)
    const totalPorForaExtraFull = stDifalFull.st + stDifalFull.difal + stDifalFull.fcp + icmsComplFull
    // ══════════════════════════════════════════════════════════════════════════
    // R10 · R11 · R12 · R13 — ACRÉSCIMOS DO DOCUMENTO, RATEADOS POR ITEM
    // ══════════════════════════════════════════════════════════════════════════
    //
    // A precedência é explícita e não adivinha (`resolveAccessoriesSource`):
    //   documento cotou algum acréscimo → o rateio manda, o cadastro do produto é ignorado;
    //   documento não cotou nada        → o cadastro do produto prevalece, como hoje.
    //
    // Todo orçamento existente está no segundo caso, e continua com o preço que tinha —
    // é a R11 dizendo "sem migração retroativa" em código, não em comentário.
    //
    // A base do rateio é o MONTANTE A CARREGAR (R10): produtos precificados MAIS itens
    // manuais. Ela é fixada ANTES do gross-up, e é isso que evita a circularidade.
    const accessoriesSource = resolveAccessoriesSource({
        freightValue: docFreightValue,
        insuranceValue: docInsuranceValue,
        accessoryExpensesValue: docAccessoryValue,
        criteria: docAllocationCriteria,
    })

    const accessoriesAllocation = useMemo(() => {
        if (accessoriesSource.source !== 'DOCUMENTO') return null

        const targets: AllocationTarget[] = budgetItems.map((item, idx) => {
            const totalValue = getItemTotalWithCommission(item)
            if (item.isManual) {
                return { id: item.key, totalValue, isManual: true }
            }
            // R12 — a parcela HERDA as alíquotas do item que a recebeu. A ficha sai de
            // `resolveItemFicha`, que lê a MESMA matriz da construção: não se inventa
            // alíquota para o frete, e não se redescobre a que o produto usou.
            const rates = item.item_tax_rates
            const ficha = resolveItemFicha({
                // A SEGUNDA CÓPIA do segmento de dois valores, corrigida junto com a da
                // decomposição em 17/09/2026. Elas liam a MESMA matriz e a inferiam do
                // mesmo jeito errado — um produto de REVENDA entrava como industrialização,
                // onde o IPI é POR FORA. Uma fonte só, em `despesas-do-segmento.ts`.
                segment: resolveSegmentoDaConstrucao({
                    isService: item.isService,
                    productType: (products as any[]).find((p) => p.id === item.product_id)?.product_type ?? null,
                    tenantCalcType: mrmConfig.calc_type,
                }),
                // MESMA travessia de escala da decomposição (`rate-scale.ts`). Aqui as
                // alíquotas eram passadas CRUAS — `icms_pct = 17` chegava como 1700% —, e o
                // rateio e a decomposição liam a mesma fonte em escalas diferentes. Duas
                // leituras divergentes do mesmo campo é `copia-divergente.md`, e o campo em
                // divergência era uma alíquota.
                rates: {
                    icmsPct: item.isService ? null : pctToFraction(rates?.icms_pct),
                    issPct: item.isService ? pctToFraction(rates?.iss_pct) : null,
                    // O cadastro guarda o PIS/COFINS já com a exclusão do ICMS aplicada; o
                    // motor pede a nominal. A reconstituição é exata em `c = 0` — ver
                    // `pisCofinsNominalFromEffective`.
                    pisCofinsPct: pisCofinsNominalFromEffective(
                        pisCofinsFractionFromItem(rates?.pis_pct, rates?.cofins_pct),
                        item.isService ? 0 : pctToFraction(rates?.icms_pct),
                        item.isService ? pctToFraction(rates?.iss_pct) : 0,
                    ),
                    ipiPct: item.isService ? null : pctToFraction(rates?.ipi_pct),
                    isPct: item.isService ? null : pctToFraction(rates?.is_pct),
                    ibsPct: pctToFraction(rates?.ibs_pct),
                    cbsPct: pctToFraction(rates?.cbs_pct),
                },
            })
            const prod = item.product_id ? (products as any[]).find((p) => p.id === item.product_id) : null
            return {
                id: item.key,
                totalValue,
                isManual: false,
                resolved: ficha.ficha,
                // Grandezas dos critérios PESO e VOLUME, quando o cadastro as tem.
                weight: prod ? Number(prod.weight) || 0 : 0,
                volume: prod ? Number(prod.volume) || 0 : 0,
                manualWeight: totalValue,
            }
        })

        const r = allocateAccessories({
            freightValue: accessoriesSource.document.freightValue,
            insuranceValue: accessoriesSource.document.insuranceValue,
            accessoryExpensesValue: accessoriesSource.document.accessoryExpensesValue,
            criteria: accessoriesSource.document.criteria,
            targets,
        })
        if (r.errors.length > 0) return r

        // Arredonda para centavos SEM perder nem inventar dinheiro: é o que vai para o
        // `freight_allocated_value` de cada item, e a soma tem de fechar com o cotado.
        const cents = roundAllocationsToCents(r.perTarget.map((t) => t.allocated), r.totalOriginal)
        const fretes = roundAllocationsToCents(
            r.perTarget.map((t) => t.allocatedFreight),
            accessoriesSource.document.freightValue,
        )
        const acess = roundAllocationsToCents(
            r.perTarget.map((t) => t.allocatedAccessories),
            accessoriesSource.document.insuranceValue + accessoriesSource.document.accessoryExpensesValue,
        )
        return {
            ...r,
            perTarget: r.perTarget.map((t, i) => ({
                ...t, allocated: cents[i], allocatedFreight: fretes[i], allocatedAccessories: acess[i],
            })),
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accessoriesSource.source, docFreightValue, docInsuranceValue, docAccessoryValue, docAllocationCriteria, budgetItems, products])

    /**
     * A parcela de cada item, por chave, já em centavos fechados. `null` quando o documento
     * não cotou nada — e `null` significa NÃO RATEADO, que é diferente de rateado em zero.
     */
    const allocatedByKey = useMemo(() => {
        if (!accessoriesAllocation || accessoriesAllocation.errors.length > 0) return null
        const m = new Map<string, {
            freight: number; accessories: number
            /** R13 — o tributo por dentro sobre o acréscimo, como a CONSTRUÇÃO o apurou. */
            fiscais: { base: number; icms: number; iss: number; pisCofins: number } | null
        }>()
        for (const t of accessoriesAllocation.perTarget) {
            m.set(t.id, {
                freight: t.allocatedFreight,
                accessories: t.allocatedAccessories,
                fiscais: t.taxesInside ? { base: t.price, ...t.taxesInside } : null,
            })
        }
        return m
    }, [accessoriesAllocation])

    /** R13 — o total dos acréscimos COM tributo. Zero quando o documento não cotou nada. */
    const accessoriesTotalComTributos = accessoriesAllocation && accessoriesAllocation.errors.length === 0
        ? accessoriesAllocation.totalComTributos
        : 0

    const totalACobrarFull = budgetTotal + totalPorForaExtraFull + accessoriesTotalComTributos
    // COM desconto (base pós-desconto) → exibição ABAIXO do desconto e persistência.
    const stDifalConsolidated = consolidateStDifalFromItems(budgetItems, products as any[], globalDiscountPercent)
    // R1 (doc v4 Tab. 30/36): total a cobrar do cliente inclui os tributos por fora destacados.
    // Derivado — não contamina total_value/RRO. Só difere do total quando há ST/DIFAL/FCP/Compl > 0.
    const totalPorForaExtra = stDifalConsolidated.st + stDifalConsolidated.difal + stDifalConsolidated.fcp + icmsComplAmount
    const budgetTotalACobrar = computeTotalACobrar({
        total_value: budgetTotalWithDiscount,
        icms_st_value: stDifalConsolidated.st,
        difal_value: stDifalConsolidated.difal,
        fcp_value: stDifalConsolidated.fcp,
        icms_compl_value: icmsComplAmount,
    })

    /** O parcelamento do formulário, conferido contra o total a cobrar (a soma que não fecha recusa o salvar) — `parcelamento-do-orcamento.ts`. */
    const conferirOParcelamentoDoFormulario = () => parcelamentoParaGravar({
        formato: form.getFieldValue('payment_method'),
        comEntrada: budgetFormWithEntry,
        quantidade: budgetFormQuantidade,
        parcelas: linhasParaParcelas(budgetFormCustomInstallments),
        total: budgetTotalACobrar,
    })

    // Spec Felipe 31/07 (DISPLAY): a dedução da Etapa 11 da Memória Cascata deve virar DUAS
    // linhas SEPARADAS — "Produtos inseridos manualmente" e "Despesas acessórias" — em vez de
    // uma linha agregada. Ambos são valores congelados (imunes ao desconto). Somamos aqui os
    // dois componentes na mesma base do motor:
    //   - manualTotal        = Σ (unit_price × quantity) dos itens manuais (repasse puro, is_manual_cost)
    //   - despAcessoriasTotal = Σ terceirizadas (frete + seguro + despesas acessórias) × quantity
    //     dos produtos cadastrados — mesmo cálculo que alimenta `desp_acessorias` no legacy-adapter.
    // Os TRIBUTOS POR FORA (IBS/CBS/IS/IPI) NÃO entram nessas linhas (pertencem às Etapas 13/17).
    const manualTotal = budgetItems.reduce(
        (s, i) => (i.isManual ? s + (Number(i.unit_price) || 0) * (Number(i.quantity) || 0) : s),
        0,
    )
    // R11 — o cadastro do produto só alimenta esta linha quando o DOCUMENTO não cotou nada.
    // Com acréscimo cotado no orçamento, o rateio manda e somar o do cadastro por cima seria
    // cobrar o mesmo frete duas vezes.
    const despAcessoriasTotal = accessoriesSource.source === 'DOCUMENTO'
        ? (accessoriesAllocation && accessoriesAllocation.errors.length === 0 ? accessoriesAllocation.totalAllocated : 0)
        : budgetItems.reduce((s, i) => {
            const p = findProd(i.product_id)
            if (!p) return s
            const terceirizadasUnit =
                (Number(p.freight_value) || 0) +
                (Number(p.insurance_value) || 0) +
                (Number(p.accessory_expenses_value) || 0)
            return s + terceirizadasUnit * (Number(i.quantity) || 0)
        }, 0)

    // ── EPIC-RR-DISPLAY: distribuição semântica (PDF GPT + DOCX Claude, 20/05/2026) ──
    // Aria S2 review: memoizar array de items antes de passar ao hook (evita
    // recálculo a cada render). budgetItems é stable enquanto não há edição.
    const residualItems: ResidualItemInput[] = useMemo(
        () => budgetItems.map((item, idx) => {
            const motor = motorResultsByItem[idx]
            return {
                unit_price: item.unit_price,
                quantity: item.quantity,
                commission_percent: item.commission_percent,
                profit_percent: item.profit_percent,
                tax_breakdown: null as null,  // edição em memória — só motor runtime
                motor_new_commission: motor?.new_commission,
                motor_new_profit: motor?.new_profit,
                motor_new_csll: motor?.new_csll,
                motor_new_irpj: motor?.new_irpj,
            }
        }),
        [budgetItems, motorResultsByItem],
    )
    const tenantTaxRates = useMemo(
        () => ({ irpj: mrmConfig.irpj_pct || 0, csll: mrmConfig.csll_pct || 0 }),
        [mrmConfig.irpj_pct, mrmConfig.csll_pct],
    )
    // Dossiê Julho 2026 (Correção 5): Âncora Gerencial (Op. Interna pós-desconto) = Σ âncoras
    // por item do motor V17 — denominador CORRETO das alíquotas efetivas dos cards (isola a
    // Op. Externa). Derivada do motor, NÃO recomputada de unit_price (que embute Op. Externa).
    const ancoraGerencial = motorResultsByItem.reduce(
        (s, r) => s + (Number((r as { ancora_interna?: number } | null)?.ancora_interna) || 0),
        0,
    )

    // ── Correção Card Percentual (Ago/2026): baseline pré-desconto para o "% original" ──
    // O card exibe "X% original → Y% sobre a operação interna". O X% (original) deve vir do
    // MOTOR rodado com desconto=0 (par fechado pré/pré: linha 16 ÷ âncora baseline), NÃO da
    // alíquota de cadastro. Antes, dar desconto fazia a "margem de lucro" APARENTAR subir
    // (lia % do cadastro contra R$ pós-desconto). Rodamos o motor uma 2ª vez em desconto=0.
    // O valor é invariante ao desconto digitado (runMotorAtDiscount(0) ignora
    // globalDiscountPercent), logo o pctOriginal fica IMÓVEL ao digitar desconto (invariante I3).
    const baselineResults = runMotorAtDiscount(0)
    const motorResultsByItemBaseline = budgetItems.map((i, idx) => {
        const itemBase = i.unit_price * i.quantity
        if (itemBase <= 0) return null
        const commPctDecimal = (i.commission_percent ?? 0) / 100
        const profPctDecimal = (i.profit_percent ?? 0) / 100
        const itemCsll = resolveItemCsllPct(i.item_tax_rates ?? null, mrmConfig.csll_pct)
        const itemIrpj = resolveItemIrpjPct(i.item_tax_rates ?? null, mrmConfig.irpj_pct)
        const totalPctDistribuivel = commPctDecimal + profPctDecimal + (Number(itemCsll) || 0) + (Number(itemIrpj) || 0)
        if (totalPctDistribuivel === 0) return null
        return baselineResults[idx]
    })
    const ancoraGerencialBaseline = motorResultsByItemBaseline.reduce(
        (s, r) => s + (Number((r as { ancora_interna?: number } | null)?.ancora_interna) || 0),
        0,
    )
    const residualItemsBaseline: ResidualItemInput[] = useMemo(
        () => budgetItems.map((item, idx) => {
            const motor = motorResultsByItemBaseline[idx]
            return {
                unit_price: item.unit_price,
                quantity: item.quantity,
                commission_percent: item.commission_percent,
                profit_percent: item.profit_percent,
                tax_breakdown: null as null,
                motor_new_commission: motor?.new_commission,
                motor_new_profit: motor?.new_profit,
                motor_new_csll: motor?.new_csll,
                motor_new_irpj: motor?.new_irpj,
            }
        }),
        [budgetItems, motorResultsByItemBaseline],
    )
    const residualBaseline = useMemo(
        () => ({ items: residualItemsBaseline, ancoraGerencial: ancoraGerencialBaseline, totalGross: budgetTotal }),
        [residualItemsBaseline, ancoraGerencialBaseline, budgetTotal],
    )

    // Epic MRM-V7 / ADR-010: passa discountPct + discountMode para usar caminho display-first
    const residualDistribution = useResidualDistribution(
        residualItems,
        budgetTotal,
        budgetTotalWithDiscount,
        mrmConfig.regime ?? null,
        tenantTaxRates,
        globalDiscountPercent,
        discountMode,
        ancoraGerencial,
        residualBaseline,
    )
    // Ajuste 2A (Relatório v1.0, 24/06/2026): o aviso "Cadastre o custo dos produtos…"
    // (detectConfigWarning) foi REMOVIDO da tela de Editar Orçamento — pertence ao
    // cadastro de produtos, não ao orçamento, e gerava confusão. Não passamos mais
    // configWarning ao ResidualDistributionBlock aqui.

    // BUG-CARDS-RRO-001 (item 5.2): validação de integridade card vs Etapa 16 da cascata.
    // Por construção os cards leem a Etapa 16 (motor) — esta verificação é uma rede de
    // segurança não-bloqueante: registra alerta em dev se houver divergência > R$ 0,01.
    useEffect(() => {
        if (process.env.NODE_ENV === 'production') return
        if (!residualDistribution.hasDiscount) return
        const issues = validateResidualVsCascade(
            residualDistribution,
            { commission: commissionAmount, profit: profitAmount },
        )
        if (issues) {
            console.warn('[BUG-CARDS-RRO-001] Divergência card vs cascata (Etapa 16):', issues)
        }
    }, [residualDistribution, commissionAmount, profitAmount])

    // S14 — DRE Consolidada (princípio: consolida RRs individuais, não recalcula)
    const consolidatedDRE = useMemo(() => {
        const dreItems: DREItemInput[] = budgetItems.map((item, idx) => {
            const motor = motorResultsByItem[idx]
            // V17 (2026-05-28): inclui motor_cp_total e motor_expense_breakdown
            // para DRE consumir valores calculados pelo motor V17 (reverse markup CMV
            // + despesas sobre Op Interna) em vez de recalcular sobre Receita Líquida.
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const motorV17 = motor as any
            // V17: terceirizadas (frete + seguros + acessórias) do cadastro do produto
            const prod = item.product_id ? (products as any[]).find(p => p.id === item.product_id) : null
            return {
                unit_price: item.unit_price,
                quantity: item.quantity,
                cost_total: item.cost_total,
                productive_labor_unit: item.productive_labor_unit, // V8.1
                commission_percent: item.commission_percent,
                profit_percent: item.profit_percent,
                tax_breakdown: null as null,
                motor_new_commission: motor?.new_commission,
                motor_new_profit: motor?.new_profit,
                motor_new_csll: motor?.new_csll,
                motor_new_irpj: motor?.new_irpj,
                motor_cp_total: motor?.cp,
                motor_expense_breakdown: motorV17?.expense_breakdown_v17 ?? null,
                // R11 — com acréscimo cotado no documento, o item recebe a PARCELA RATEADA
                // (já por unidade) e o cadastro do produto é ignorado. Sem cotação, segue o
                // cadastro, como sempre foi.
                ...(allocatedByKey
                    ? {
                        freight_unit: (allocatedByKey.get(item.key)?.freight ?? 0) / Math.max(1, Number(item.quantity) || 1),
                        insurance_unit: 0,
                        accessory_unit: (allocatedByKey.get(item.key)?.accessories ?? 0) / Math.max(1, Number(item.quantity) || 1),
                    }
                    : {
                        freight_unit: prod ? Number(prod.freight_value) || 0 : 0,
                        insurance_unit: prod ? Number(prod.insurance_value) || 0 : 0,
                        accessory_unit: prod ? Number(prod.accessory_expenses_value) || 0 : 0,
                    }),
            }
        })
        // Para DRE: os snapshots de taxes_inside/outside precisam vir do motor
        // calculado em runtime — anexamos como tax_breakdown sintético com apenas
        // os campos relevantes (taxes_inside + taxes_outside). Aria S14 review:
        // motor já é compatível com TaxBreakdown (mesma shape), spread direto OK.
        dreItems.forEach((di, idx) => {
            const motor = motorResultsByItem[idx]
            if (motor) {
                di.tax_breakdown = motor
            }
        })
        return computeConsolidatedDRE({
            items: dreItems,
            totalGross: budgetTotal,
            totalNet: budgetTotalWithDiscount,
            regime: mrmConfig.regime ?? null,
            expenseStructure: {
                fixed_pct: Number(mrmConfig.expense_breakdown.fixed_pct) || 0,
                variable_pct: Number(mrmConfig.expense_breakdown.variable_pct) || 0,
                financial_pct: Number(mrmConfig.expense_breakdown.financial_pct) || 0,
                administrative_pct: Number(mrmConfig.expense_breakdown.administrative_pct) || 0,
                mod_pct: Number(mrmConfig.mod_pct) || 0,
            },
            tenantTaxRates,
        })
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [budgetItems, motorResultsByItem, budgetTotal, budgetTotalWithDiscount, mrmConfig.regime, mrmConfig.mod_pct, mrmConfig.expense_breakdown, tenantTaxRates])

    // EPIC-MRM-V5 (Story 005): extrai cascade_trace, peso/âncora, regime guard dos
    // motor results para alimentar ConsolidatedDREBlock + ResidualDistributionBlock.
    // motorResultsByItem é ARRAY paralelo a budgetItems (mesmo index).
    const epicV5DisplayData = useMemo(() => {
        const itemsForDisplay = budgetItems.map((_, idx) => ({
            tax_breakdown: motorResultsByItem[idx] ?? null,
        }))
        return extractEpicV5DisplayData(itemsForDisplay, {
            regime: mrmConfig.regime,
            csll_pct: mrmConfig.csll_pct,
            irpj_pct: mrmConfig.irpj_pct,
        })
    }, [budgetItems, motorResultsByItem, mrmConfig.regime, mrmConfig.csll_pct, mrmConfig.irpj_pct])

    /**
     * A DECOMPOSIÇÃO — R15 a R20, com COLUNA POR PRODUTO.
     *
     * Substitui a Memória Cascata de 17 etapas neste ponto da tela. A antiga divergia da
     * regra em três lugares, e a nova já nasceu certa nos três (medido em
     * `decomposicao-ligada-na-tela.test.ts`):
     *
     *   - na distribuição do RRO a base é o RRO e o percentual é o PESO (R17/R20), não a
     *     alíquota "efetivada" — efetivada é da CONSTRUÇÃO;
     *   - a base do ICMS é a RECEITA DE PRODUTOS (planilha, linha 72), não a âncora interna;
     *   - IBS/CBS/IS/IPI vêm logo depois dos repasses e ANTES da operação por dentro (R19),
     *     porque o RRO tem de ser a última sobra da conta.
     *
     * A ficha de cada item sai de `resolveItemFicha`, a MESMA do rateio: a decomposição LÊ o
     * que a construção usou, nunca redescobre.
     */
    const decomposition = useMemo(() => {
        const argumentosDaDecupagem: Parameters<typeof buildBudgetDecompositionInput>[0] = {
            // `enrichedItems`, NUNCA `budgetItems`: o custo e a MO produtiva são RESOLVIDOS do
            // cadastro vivo mais o contexto de mão de obra do tenant, e é isso que o motor
            // consome. Ler a linha crua aqui fazia da decomposição a SEGUNDA fonte do custo —
            // e ela exibia R$ 7.985,99 (só `product_items.item_cost_net`) onde a construção
            // exibe R$ 10.562,57, faltando exatamente a MO de R$ 2.576,58.
            items: enrichedItems.map((item) => ({
                key: item.key,
                label: item.product_name || 'Item',
                isManual: item.isManual,
                isService: item.isService,
                // O SEGMENTO é lido, não inferido: produto de REVENDA é REVENDA em
                // qualquer tenant, e lá o IPI é INEXISTENTE. Ver `despesas-do-segmento.ts`.
                productType: item.product_id
                    ? ((products as any[]).find((p) => p.id === item.product_id)?.product_type ?? null)
                    : null,
                quantity: Number(item.quantity) || 0,
                unitPrice: Number(item.unit_price) || 0,
                costUnit: Number(item.cost_total) || 0,
                // A outra metade do CMV: `resolveProductCostAndLabor` separa material de MO
                // produtiva, e só a soma é o "Custo produto" que a construção exibe.
                productiveLaborUnit: Number(item.productive_labor_unit) || 0,
                commissionPct: Number(item.commission_percent) || 0,
                profitPct: Number(item.profit_percent) || 0,
                rtPct: Number(item.rt_reserve_percent) || 0,
                rates: item.item_tax_rates ?? null,
                // R13 — a parcela RATEADA quando o documento cotou; o cadastro quando não.
                // R13 — o tributo do acréscimo, LIDO da construção. `null` quando o
                // documento não cotou: ele é EXIBIÇÃO FISCAL e não entra no DRE.
                acrescimosFiscais: allocatedByKey?.get(item.key)?.fiscais ?? null,
                acrescimos: allocatedByKey
                    ? (allocatedByKey.get(item.key)?.freight ?? 0) + (allocatedByKey.get(item.key)?.accessories ?? 0)
                    : (() => {
                        const prod = item.product_id ? (products as any[]).find((p) => p.id === item.product_id) : null
                        if (!prod) return 0
                        return ((Number(prod.freight_value) || 0) + (Number(prod.insurance_value) || 0)
                            + (Number(prod.accessory_expenses_value) || 0)) * (Number(item.quantity) || 0)
                    })(),
            })),
            discountPct: (Number(globalDiscountPercent) || 0) / 100,
            despesas: {
                fixa: Number(mrmConfig.expense_breakdown?.fixed_pct) || 0,
                // COMPROMISSOS FINANCEIROS — §0 de 02/10/2026. Saiu da `fixa` e volta na MESMA soma:
                // sem ele aqui a decomposição veria menos despesa do que a construção usou.
                compromisso: Number(mrmConfig.expense_breakdown?.financial_commitments_pct) || 0,
                variavel: Number(mrmConfig.expense_breakdown?.variable_pct) || 0,
                financeira: Number(mrmConfig.expense_breakdown?.financial_pct) || 0,
                indireta: Number(mrmConfig.expense_breakdown?.administrative_pct) || 0,
                // Só entra em segmentação REVENDA, agrupada com a indireta — ver
                // `indirect-labor-grouping.ts`. Fora dela a soma a ignora.
                moProdutiva: Number(mrmConfig.mo_produtiva_pct) || 0,
            },
            tenantCalcType: mrmConfig.calc_type,
            // Guia única (Simples/MEI) é LIDA do regime. Enquanto carrega: null = comportamento de antes.
            regime: mrmConfig.loading ? null : mrmConfig.regime,
            // Simples Híbrido: a dedução da base de IBS/CBS, do anexo e da faixa do tenant.
            // Ausente fora do híbrido, e é o que a decomposição usa como fallback quando o
            // item não carrega a sua. Ver `budget-decomposition-input.ts`.
            deducaoBaseIbsCbsPct: mrmConfig.components?.deducaoBaseIbsCbsPct,
            // ETAPA 13C — a presunção do Lucro Presumido, do MESMO lugar que a construção
            // leu (`tax-sync.ts` → `presuncao-do-presumido.ts`). Ausente fora do Presumido, e
            // ausência não é zero: sem ela a decomposição ACUSA em vez de deduzir menos.
            // ESPEC VII.2 — O PISO DA AUTORIZAÇÃO. A decomposição é quem o aplica (decisão de
            // 13/10/2026), então ela precisa do estado; o DESCOBERTO vem do motor, que é quem
            // conhece o modo de absorção (VII.5). Ausente quando não houve autorização.
            ...(estadoDoDescontoVII === 'VERMELHO_AUTORIZADO'
              ? { autorizacaoDoDesconto: { acimaDoLimite: true as const } }
              : {}),
            presuncao: mrmConfig.components?.irpjPresuncao != null
              ? {
                irpjPct: mrmConfig.components.irpjPresuncao,
                csllPct: Number(mrmConfig.components.csllPresuncao) || 0,
                adicionalPct: Number(mrmConfig.components.irpjAdicional) || 0,
              }
              : undefined,
            irpjAliquota: Number(mrmConfig.irpj_pct) || 0,
            csllAliquota: Number(mrmConfig.csll_pct) || 0,
        }
        const params = buildBudgetDecompositionInput(argumentosDaDecupagem)
        if (params.isEmpty) return null
        // O AVISO DA DECUPAGEM (23/12/2026): o produto da precificação I.A. cujo lucro, SEM desconto, não é o que a precificação formou — a despesa é a de
        // hoje, e a precificação não guardou a dela. A mesma montagem, com o desconto em zero (uma leitura, não outra conta)
        const produtosDaDecupagem = enrichedItems.filter((item) => !item.isManual)
        const doItem = (item: typeof enrichedItems[number]) => (item.product_id ? (products as unknown as Array<ProdutoParaOOrcamento & { profit_percent?: unknown }>).find((p) => p.id === item.product_id) ?? null : null)
        const itensParaOAviso: ItemParaOAviso[] = produtosDaDecupagem.map((item) => {
            const prod = doItem(item)
            return { rotulo: item.product_name || 'Item', ehPrecificacao: !!prod && ehPrecificacaoIA(prod), lucroPrecificado: lucroPrecificadoDoProduto(prod, Number(item.quantity) || 0) }
        })
        const avisos = itensParaOAviso.some((x) => x.ehPrecificacao)
            ? avisosDaDecupagem(itensParaOAviso, buildDecomposition(buildBudgetDecompositionInput({ ...argumentosDaDecupagem, discountPct: 0 }).input).rows.find((r) => r.key === 'lucro')?.perItem ?? [])
            : []
        return { result: buildDecomposition(params.input), labels: params.itemLabels, avisos }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enrichedItems, allocatedByKey, products, globalDiscountPercent, mrmConfig.dop_pct, mrmConfig.irpj_pct, mrmConfig.csll_pct, mrmConfig.regime, mrmConfig.loading])

    /**
     * OS CARDS LEEM A DECOMPOSIÇÃO — e deixam de ser a segunda fonte.
     *
     * Medido na tela: cards Comissão R$ 2.117,59 (6,188%) e Lucro R$ 4.235,18 (12,377%),
     * contra R$ 1.837,88 e R$ 3.675,77 na construção, com 5,00% e 10,00% cadastrados —
     * R$ 279,71 de divergência. Os cards leem a Etapa 16 do motor, e a Etapa 16 é apurada
     * com a receita líquida da cascata ANTIGA: sem a ordem das deduções da R19, sem o CMV
     * do item e com o PIS/COFINS fora de escala. A decomposição corrige os três.
     *
     * O BUG-CARDS-RRO-001 continua valendo: o card NÃO calcula. O que muda é a fonte de onde
     * ele lê — ver `residual-from-decomposition.ts`, que registra por que a regra da época
     * estava certa e o que mudou desde então.
     */
    const residualExibido = useMemo(
        () => applyDecompositionToResidual(residualDistribution, decomposition?.result ?? null),
        [residualDistribution, decomposition],
    )

    // ── Salvar orçamento ──
    const handleSave = async () => {
        try {
            await form.validateFields()
            const parcelamentoConferido = conferirOParcelamentoDoFormulario()
            if (!parcelamentoConferido.ok) { messageApi.error(parcelamentoConferido.erro); return }
            /*
              ESPEC VII.2 — O ESTADO AMARELO NÃO AVANÇA SEM O CLIQUE.
              É o único bloqueio que sobrou, e ele é de AUTORIZAÇÃO, não de valor: o campo
              aceita o desconto, e quem decide é o dono. O clamp que reduzia o número
              silenciosamente saiu.
            */
            if (bloqueiaOSave(estadoDoDescontoVII)) {
                messageApi.warning(AVISO_DE_SAVE_BLOQUEADO)
                return
            }
            const validItems = budgetItems.filter(i => i.product_id || i.service_id || (i.isManual && i.product_name?.trim()))
            if (validItems.length === 0) {
                messageApi.warning('Adicione pelo menos um produto, serviço ou item manual com descrição.')
                return
            }
            // P0 — Loading guard: rates ainda carregando ou ausentes inflam comissão.
            if (mrmConfig.enabled && !motorReady) {
                messageApi.error('Carregando contexto fiscal. Aguarde alguns segundos e tente novamente.')
                return
            }

            // S19 (EPIC-RR-V4): bloquear save quando algum item tem RRO ≤ 0
            // (motor RR não consegue redistribuir comissão/lucro com residual negativo).
            if (mrmConfig.enabled) {
                const itemsWithBadRRO = motorResultsByItem
                    .map((motor, idx) => motor && motor.rro <= 0 ? { idx, motor } : null)
                    .filter((x): x is { idx: number; motor: NonNullable<typeof motorResultsByItem[number]> } => x != null)
                if (itemsWithBadRRO.length > 0) {
                    const first = itemsWithBadRRO[0]
                    const itemName = budgetItems[first.idx]?.product_name || `Item ${first.idx + 1}`
                    messageApi.error(`Não é possível salvar: o item "${itemName}" está com Resultado Residual Operacional ≤ R$ 0. Reduza o desconto ou revise os custos.`)
                    return
                }
            }

            setSaving(true)

            const values = form.getFieldsValue()
            const tenant_id = tenantId ?? currentUser?.tenant_id
            if (!tenant_id) { messageApi.error('Sessão expirada.'); return }

            const createdBy = currentUser?.uid ?? (await getCurrentUserId())
            if (!createdBy) { messageApi.error('Sessão inválida. Faça login novamente.'); setSaving(false); return }

            let customerId: string | null = values.customer_id || null
            if (!customerId && customerMode === 'manual') {
                const manualName = (values.manual_customer_name || '').trim()
                const manualPhone = (values.manual_customer_phone || '').trim()
                if (!manualName || !manualPhone) {
                    messageApi.error('Informe nome e telefone do cliente ou selecione um cliente cadastrado.')
                    setSaving(false)
                    return
                }
                // COLUNA CANÔNICA É `whatsapp_phone`, não `phone` — decisão de 08/09/2026.
                // Este caminho gravava em `phone`, e a tela de Clientes LÊ `whatsapp_phone`: por
                // isso o cliente criado aqui aparecia com o telefone EM BRANCO no cadastro.
                // `whatsapp_phone` é a canônica por ser a que a tela já lê e por ter o dado mais
                // limpo (zero não-dígitos, 9 a 11 caracteres, contra 63 de 79 inválidos em `phone`).
                // Os 89 registros com telefone espalhado nas duas colunas FICAM COMO ESTÃO: a
                // migração de dados é rodada própria. Daqui pra frente grava certo.
                const { data: newCustomer, error: custErr } = await supabase.from('customers').insert({
                    tenant_id,
                    name: manualName,
                    whatsapp_phone: manualPhone,
                    customer_type: 'PF',
                    status: 'ACTIVE',
                    ...colunasDoClienteRapido(values.manual_customer_fiscal),
                } as never).select('id').single()
                if (custErr) throw custErr
                customerId = newCustomer.id
            }

            // Epic MRM-V6 (ADR-009): reverte R2 — 3 modos disponíveis em todos os contextos.
            // Persistimos o modo escolhido pelo usuário sem coerção.
            const persistedDiscountModeInsert = discountMode

            // MRM-V3 S1+S2+S3: snapshot context completo via useTenantTaxContext.
            // - regime: tenants.tax_regime real
            // - rates: tax_rates_periods vigentes (effective_date = hoje)
            // - csll_pct/irpj_pct: sincronizados com Formação de Preço via tax-sync.ts (Seção 7 PDF)
            const snapshotCtx: TenantSnapshotContext = {
                regime: mrmConfig.regime,
                rates: mrmConfig.rates,
                csll_pct: mrmConfig.csll_pct,
                irpj_pct: mrmConfig.irpj_pct,
                use_snapshot_rates: mrmConfig.useSnapshotRates,
            }
            // P0 — captura imutável do desconto no momento do save (elimina race entre UI
            // render e submit).
            const discountPctSnapshot = globalDiscountPercent
            // O gravador roda o motor V17 UMA VEZ sobre `enrichedItems` — exatamente o mesmo
            // array e o mesmo `tenantCtx` que o runtime desta tela usa. Antes ele rodava o V16
            // por item, e daí saíam duas verdades para o mesmo documento: o cabeçalho (V17)
            // dizia 150,94 e os itens (V16) diziam 134,21. O invariante do espelho decidiu:
            // com desconto zero a Etapa 6 fecha com a Etapa 16 sob V17 e é inexprimível sob
            // V16 — o número certo é o do cabeçalho, e agora há UMA rota só.
            const documentSnapshots = hydrateDocumentSnapshots(
                {
                    items: enrichedItems.map((motorItem, idx) => ({
                        motorItem,
                        commission_pct: (budgetItems[idx].commission_percent ?? 0) / 100,
                        profit_pct: (budgetItems[idx].profit_percent ?? 0) / 100,
                    })),
                    tenantCtx: motorTenantCtxV17,
                    globalDiscountPercent: discountPctSnapshot,
                    discountMode,
                    effectiveDate: reapurationEffectiveDate,
                    icmsComplApplies,
                    icmsCompl: icmsComplParams,
                },
                snapshotCtx,
            )
            // O filtro de itens válidos é aplicado DEPOIS do motor, e não antes: consolidar
            // sobre um subconjunto diferente do que a tela consolida produziria números
            // diferentes dos exibidos, que é o defeito que este PR fecha.
            const hydratedItems = budgetItems
                .map((src, idx) => ({ src, snap: documentSnapshots[idx] }))
                .filter(({ src }) => src.product_id || src.service_id || (src.isManual && src.product_name?.trim()))

            // MRM S2.3 / V3-S5 — Camada de policy aplica regras de bloqueio/aviso (ADR-004).
            // Só consulta quando o motor V2 está ativo (mrmConfig.enabled) — fora disso,
            // mantém comportamento legado (não temos sinal MRM confiável).
            let requiresReview = false
            if (mrmConfig.enabled) {
                const aggregate = aggregateMotorResults(hydratedItems.map(h => h.snap.tax_breakdown))
                const decision = decideMrmAction({
                    motorResult: aggregate,
                    documentType: 'budget',
                    tenantSettings: mrmConfig.rro_policy ? { rro_policy: mrmConfig.rro_policy } : undefined,
                })
                if (decision.action === 'block_save') {
                    messageApi.error(decision.message)
                    setSaving(false)
                    return
                }
                if (decision.action === 'warn') {
                    const confirmed = await askMrmConfirmation(decision.message)
                    if (!confirmed) {
                        setSaving(false)
                        return
                    }
                    requiresReview = true
                }
            }

            // 24/12/2026: a previsão de entrega vai junto; sem a coluna (migração pendente), o orçamento grava sem ela e a tela avisa
            const { data: budget, error, semEstrutura: previsaoSemEstrutura, semColunas } = await gravarComPrevisao({
                tenant_id,
                created_by: createdBy,
                customer_id: customerId,
                employee_id: values.employee_id || null,
                status: 'DRAFT',
                total_value: budgetTotalWithDiscount,
                global_discount_percent: globalDiscountPercent,
                discount_mode: persistedDiscountModeInsert,
                commission_amount: commissionAmount,
                profit_amount: profitAmount,
                rt_amount: rtAmount,
                icms_compl_value: icmsComplAmount,
                icms_st_value: stDifalConsolidated.st,
                difal_value: stDifalConsolidated.difal,
                fcp_value: stDifalConsolidated.fcp,
                // ICMS Complementar — parâmetros de operação da hierarquia (Etapa 17).
                freight_mode: freightMode,
                icms_compl_override: icmsComplOverride,
                // R11/R21 — acréscimos COTADOS NO DOCUMENTO, mais o MONTANTE A CARREGAR que o
                // rateio usou. Só vão quando o usuário de fato cotou: sem isso, todo orçamento
                // gravaria `0`, e `0` afirma "cotei e não há frete", que é diferente de "não
                // cotei" (`docs/regras/ausente-vs-falso.md`). A base é o que torna o rateio
                // VERIFICÁVEL na travessia — sem ela o pedido nasce `INDETERMINADO`.
                ...buildDocumentAccessoriesPayload(accessoriesSource, accessoriesAllocation),
                // ESPEC VII.2 — O RASTRO DA AUTORIZAÇÃO. Vai só quando houve autorização;
                // documento verde não grava nada e não apaga rastro anterior. A coluna não
                // existe — ver `payloadDoRastroDaAutorizacao` para o que falta.
                ...payloadDoRastroDaAutorizacao({
                    estado: estadoDoDescontoVII,
                    autorizadoPor: createdBy ?? null,
                    descontoPct: globalDiscountPercent,
                    limitePct: limitePctVII,
                    descoberto: v17Full?.consolidated.distribution.descoberto_autorizado ?? 0,
                    limiteIncompleto: limiteIncompletoVII,
                }),
                engine_version: mrmConfig.enabled ? MRM_ENGINE_VERSION : 'legacy',
                delivery_forecast: previsaoParaGravar(values.delivery_forecast),
                dias_instalacao: diasDeInstalacaoParaGravar(values.dias_instalacao),
                notes: values.notes || null,
                payment_method: values.payment_method || null,
                // 24/12/2026: o parcelamento (formato → com/sem entrada → quantidade → tabela), conferido antes de gravar
                ...parcelamentoConferido.colunas,
                // MRM S2.3: flag persiste para listing badge "Requer revisão"
                requires_review: requiresReview,
            }, (p) => (supabase as any).from('budgets').insert(p).select().single())

            if (error) throw error
            if (previsaoSemEstrutura) messageApi.warning(AVISO_PREVISAO_SEM_ESTRUTURA)
            if (semColunas.includes(CAMPO_DA_ENTRADA)) messageApi.warning(AVISO_ENTRADA_SEM_ESTRUTURA)
            if (semColunas.includes(CAMPO_DA_INSTALACAO)) messageApi.warning(AVISO_INSTALACAO_NAO_GRAVADA)

            const items = hydratedItems.map(({ src: i, snap }) => ({
                budget_id: budget.id,
                product_id: i.product_id || null,
                service_id: i.service_id || null,
                manual_description: (i.isManual || i.isService) ? (i.product_name?.trim() || null) : null,
                quantity: i.quantity,
                unit_price: i.unit_price,
                discount_percent: 0,
                discount: 0,
                commission_pct: snap.commission_pct,
                profit_pct: snap.profit_pct,
                // D8: congela o RT do item, espelhando commission_pct/profit_pct.
                rt_pct: resolveItemRtPctDecimal(i, products as RtCatalogEntry[], services as RtCatalogEntry[]),
                tax_breakdown: snap.tax_breakdown,
                // D-A: o item carrega o seu próprio destino — do cadastro se acabou de ser
                // inserido, o preservado se já estava no orçamento. `null` = item manual ou
                // legado, e nunca destino FORA.
                destination_snapshot: readSnapshotColumn(i),
                // R12/R18 — a parcela de acréscimo deste item, CONGELADA em R$. Só vai quando
                // o documento cotou: ausente é "não rateado", nunca zero rateado.
                ...(allocatedByKey ? {
                    freight_allocated_value: allocatedByKey.get(i.key)?.freight ?? null,
                    accessories_allocated_value: allocatedByKey.get(i.key)?.accessories ?? null,
                } : {}),
            }))

            if (items.length > 0) {
                const { error: itemsErr } = await supabase.from('budget_items').insert(items)
                if (itemsErr) throw itemsErr
            }

            // As parcelas (a tabela do parcelamento, já conferida): a mesma `budget_installment_rows` que a efetivação da venda lê
            if (parcelamentoConferido.linhas.length > 0) {
                const { error: errMudo55 } = await (supabase as any).from('budget_installment_rows').insert(
                    parcelamentoConferido.linhas.map((r, i) => ({ budget_id: budget.id, due_date: r.data, amount: r.valor, sort_order: i }))
                )
                if (errMudo55) throw errMudo55
            }

            messageApi.success('Orçamento criado!')
            await reloadBudgets()
            setDrawerOpen(false)
            form.resetFields()
            setBudgetItems([])
            setGlobalDiscountPercent(0)
            setEditingBudgetId(null)
        } catch (error: any) {
            messageApi.error('Erro: ' + (error.message || 'Preencha os campos.'))
        } finally {
            setSaving(false)
        }
    }

    // ── Atualizar orçamento (edição) ──
    const handleUpdate = async () => {
        if (!editingBudgetId) return
        try {
            await form.validateFields()
            const parcelamentoConferido = conferirOParcelamentoDoFormulario()
            if (!parcelamentoConferido.ok) { messageApi.error(parcelamentoConferido.erro); return }
            const validItems = budgetItems.filter(i => i.product_id || i.service_id || (i.isManual && i.product_name?.trim()))
            if (validItems.length === 0) {
                messageApi.warning('Adicione pelo menos um produto, serviço ou item manual com descrição.')
                return
            }
            // P0 — Loading guard: idem ao handleSave.
            if (mrmConfig.enabled && !motorReady) {
                messageApi.error('Carregando contexto fiscal. Aguarde alguns segundos e tente novamente.')
                return
            }
            // S19 (EPIC-RR-V4): bloquear update quando algum item tem RRO ≤ 0
            if (mrmConfig.enabled) {
                const itemsWithBadRRO = motorResultsByItem
                    .map((motor, idx) => motor && motor.rro <= 0 ? { idx, motor } : null)
                    .filter((x): x is { idx: number; motor: NonNullable<typeof motorResultsByItem[number]> } => x != null)
                if (itemsWithBadRRO.length > 0) {
                    const first = itemsWithBadRRO[0]
                    const itemName = budgetItems[first.idx]?.product_name || `Item ${first.idx + 1}`
                    messageApi.error(`Não é possível salvar: o item "${itemName}" está com Resultado Residual Operacional ≤ R$ 0. Reduza o desconto ou revise os custos.`)
                    return
                }
            }
            setSaving(true)
            const values = form.getFieldsValue()
            let customerId: string | null = values.customer_id || null
            if (!customerId && customerMode === 'manual' && values.manual_customer_name && values.manual_customer_phone) {
                const manualName = (values.manual_customer_name || '').trim()
                const manualPhone = (values.manual_customer_phone || '').trim()
                if (manualName && manualPhone && tenantId) {
                    // COLUNA CANÔNICA É `whatsapp_phone`, não `phone` — decisão de 08/09/2026.
                    // Este caminho gravava em `phone`, e a tela de Clientes LÊ `whatsapp_phone`: por
                    // isso o cliente criado aqui aparecia com o telefone EM BRANCO no cadastro.
                    // `whatsapp_phone` é a canônica por ser a que a tela já lê e por ter o dado mais
                    // limpo (zero não-dígitos, 9 a 11 caracteres, contra 63 de 79 inválidos em `phone`).
                    // Os 89 registros com telefone espalhado nas duas colunas FICAM COMO ESTÃO: a
                    // migração de dados é rodada própria. Daqui pra frente grava certo.
                    const { data: newCustomer, error: custErr } = await supabase.from('customers').insert({
                        tenant_id: tenantId,
                        name: manualName,
                        whatsapp_phone: manualPhone,
                        customer_type: 'PF',
                        status: 'ACTIVE',
                        ...colunasDoClienteRapido(values.manual_customer_fiscal),
                    } as never).select('id').single()
                    if (custErr) throw custErr
                    customerId = newCustomer.id
                }
            }

            // Epic MRM-V6 (ADR-009): persistimos o modo escolhido pelo usuário sem coerção.
            const persistedDiscountModeUpdate = discountMode

            // MRM-V3 S1+S2+S3: snapshot context na edição com regime/rates/csll/irpj reais.
            const snapshotCtxEdit: TenantSnapshotContext = {
                regime: mrmConfig.regime,
                rates: mrmConfig.rates,
                csll_pct: mrmConfig.csll_pct,
                irpj_pct: mrmConfig.irpj_pct,
                use_snapshot_rates: mrmConfig.useSnapshotRates,
            }
            // P0 — captura imutável do desconto (mesmo padrão do insert).
            const discountPctSnapshotEdit = globalDiscountPercent
            // Mesma rota do insert: motor V17 UMA VEZ sobre `enrichedItems`, o array que o
            // runtime desta tela também consome.
            const documentSnapshotsEdit = hydrateDocumentSnapshots(
                {
                    items: enrichedItems.map((motorItem, idx) => ({
                        motorItem,
                        commission_pct: (budgetItems[idx].commission_percent ?? 0) / 100,
                        profit_pct: (budgetItems[idx].profit_percent ?? 0) / 100,
                    })),
                    tenantCtx: motorTenantCtxV17,
                    globalDiscountPercent: discountPctSnapshotEdit,
                    discountMode,
                    effectiveDate: reapurationEffectiveDate,
                    icmsComplApplies,
                    icmsCompl: icmsComplParams,
                },
                snapshotCtxEdit,
            )
            const hydratedItemsEdit = budgetItems
                .map((src, idx) => ({ src, snap: documentSnapshotsEdit[idx] }))
                .filter(({ src }) => src.product_id || src.service_id || (src.isManual && src.product_name?.trim()))

            // MRM S2.3 — policy gate (ADR-004).
            let requiresReviewUpd = false
            if (mrmConfig.enabled) {
                const aggregateUpd = aggregateMotorResults(hydratedItemsEdit.map(h => h.snap.tax_breakdown))
                const decisionUpd = decideMrmAction({
                    motorResult: aggregateUpd,
                    documentType: 'budget',
                    tenantSettings: mrmConfig.rro_policy ? { rro_policy: mrmConfig.rro_policy } : undefined,
                })
                if (decisionUpd.action === 'block_save') {
                    messageApi.error(decisionUpd.message)
                    setSaving(false)
                    return
                }
                if (decisionUpd.action === 'warn') {
                    const confirmed = await askMrmConfirmation(decisionUpd.message)
                    if (!confirmed) {
                        setSaving(false)
                        return
                    }
                    requiresReviewUpd = true
                }
            }

            const { error, semEstrutura: previsaoSemEstruturaUpd, semColunas: semColunasUpd } = await gravarComPrevisao({
                customer_id: customerId,
                employee_id: values.employee_id || null,
                total_value: budgetTotalWithDiscount,
                global_discount_percent: globalDiscountPercent,
                discount_mode: persistedDiscountModeUpdate,
                commission_amount: commissionAmount,
                profit_amount: profitAmount,
                rt_amount: rtAmount,
                icms_compl_value: icmsComplAmount,
                icms_st_value: stDifalConsolidated.st,
                difal_value: stDifalConsolidated.difal,
                fcp_value: stDifalConsolidated.fcp,
                // ICMS Complementar — parâmetros de operação da hierarquia (Etapa 17).
                freight_mode: freightMode,
                icms_compl_override: icmsComplOverride,
                // R11/R21 — acréscimos COTADOS NO DOCUMENTO, mais o MONTANTE A CARREGAR que o
                // rateio usou. Só vão quando o usuário de fato cotou: sem isso, todo orçamento
                // gravaria `0`, e `0` afirma "cotei e não há frete", que é diferente de "não
                // cotei" (`docs/regras/ausente-vs-falso.md`). A base é o que torna o rateio
                // VERIFICÁVEL na travessia — sem ela o pedido nasce `INDETERMINADO`.
                ...buildDocumentAccessoriesPayload(accessoriesSource, accessoriesAllocation),
                // ESPEC VII.2 — O RASTRO DA AUTORIZAÇÃO. Vai só quando houve autorização;
                // documento verde não grava nada e não apaga rastro anterior. A coluna não
                // existe — ver `payloadDoRastroDaAutorizacao` para o que falta.
                ...payloadDoRastroDaAutorizacao({
                    estado: estadoDoDescontoVII,
                    autorizadoPor: currentUser?.uid ?? (await getCurrentUserId()) ?? null,
                    descontoPct: globalDiscountPercent,
                    limitePct: limitePctVII,
                    descoberto: v17Full?.consolidated.distribution.descoberto_autorizado ?? 0,
                    limiteIncompleto: limiteIncompletoVII,
                }),
                engine_version: mrmConfig.enabled ? MRM_ENGINE_VERSION : 'legacy',
                delivery_forecast: previsaoParaGravar(values.delivery_forecast),
                dias_instalacao: diasDeInstalacaoParaGravar(values.dias_instalacao),
                notes: values.notes || null,
                payment_method: values.payment_method || null,
                // 24/12/2026: o parcelamento (formato → com/sem entrada → quantidade → tabela), conferido antes de gravar
                ...parcelamentoConferido.colunas,
                updated_at: new Date().toISOString(),
                // MRM S2.3: atualiza flag a cada edição (pode ter saído ou entrado em RRO<=0).
                requires_review: requiresReviewUpd,
            }, (p) => (supabase as any).from('budgets').update(p).eq('id', editingBudgetId))
            if (error) throw error
            if (previsaoSemEstruturaUpd) messageApi.warning(AVISO_PREVISAO_SEM_ESTRUTURA)
            if (semColunasUpd.includes(CAMPO_DA_ENTRADA)) messageApi.warning(AVISO_ENTRADA_SEM_ESTRUTURA)
            if (semColunasUpd.includes(CAMPO_DA_INSTALACAO)) messageApi.warning(AVISO_INSTALACAO_NAO_GRAVADA)
            const { error: errMudo54 } = await supabase.from('budget_items').delete().eq('budget_id', editingBudgetId)
            if (errMudo54) throw errMudo54
            const items = hydratedItemsEdit.map(({ src: i, snap }) => ({
                budget_id: editingBudgetId,
                product_id: i.product_id || null,
                service_id: i.service_id || null,
                manual_description: (i.isManual || i.isService) ? (i.product_name?.trim() || null) : null,
                quantity: i.quantity,
                unit_price: i.unit_price,
                discount_percent: 0,
                discount: 0,
                commission_pct: snap.commission_pct,
                profit_pct: snap.profit_pct,
                // D8: congela o RT do item, espelhando commission_pct/profit_pct.
                rt_pct: resolveItemRtPctDecimal(i, products as RtCatalogEntry[], services as RtCatalogEntry[]),
                tax_breakdown: snap.tax_breakdown,
                // D-A: o item carrega o seu próprio destino — do cadastro se acabou de ser
                // inserido, o preservado se já estava no orçamento. `null` = item manual ou
                // legado, e nunca destino FORA.
                destination_snapshot: readSnapshotColumn(i),
                // R12/R18 — a parcela de acréscimo deste item, CONGELADA em R$. Só vai quando
                // o documento cotou: ausente é "não rateado", nunca zero rateado.
                ...(allocatedByKey ? {
                    freight_allocated_value: allocatedByKey.get(i.key)?.freight ?? null,
                    accessories_allocated_value: allocatedByKey.get(i.key)?.accessories ?? null,
                } : {}),
            }))
            if (items.length > 0) {
                const { error: itemsErr } = await supabase.from('budget_items').insert(items)
                if (itemsErr) throw itemsErr
            }

            // Atualizar parcelas: apaga e regrava a tabela inteira (as três colunas que ela tem saem do parcelamento conferido)
            const { error: errMudo53 } = await (supabase as any).from('budget_installment_rows').delete().eq('budget_id', editingBudgetId)
            if (errMudo53) throw errMudo53
            if (parcelamentoConferido.linhas.length > 0) {
                const { error: errMudo52 } = await (supabase as any).from('budget_installment_rows').insert(
                    parcelamentoConferido.linhas.map((r, i) => ({ budget_id: editingBudgetId, due_date: r.data, amount: r.valor, sort_order: i }))
                )
                if (errMudo52) throw errMudo52
            }

            messageApi.success('Orçamento atualizado!')
            await reloadBudgets()
            setDrawerOpen(false)
            form.resetFields()
            setBudgetItems([])
            setGlobalDiscountPercent(0)
            setEditingBudgetId(null)
        } catch (error: any) {
            messageApi.error('Erro: ' + (error.message || 'Preencha os campos.'))
        } finally {
            setSaving(false)
        }
    }

    // ── Abrir para edição ──
    const handleEdit = async (record: any) => {
        setEditingBudgetId(record.id)
        setCustomerMode(record.customer_id ? 'existing' : 'manual')

        const [itemsResult, tablesResult] = await Promise.all([
            supabase.from('budget_items').select(`*, products(id, name, code, max_discount_percent, commission_table_id, commission_percent, profit_percent, sale_price, cost_total, yield_quantity, product_items(item_id, item_cost_net, item_cost_gross, quantity_needed, items(item_type)), labor_costs(*), pricing_calculations(*), ${PRODUCT_TAX_SELECT}, product_type, yield_quantity), services(id, name, commission_table_id, commission_percent, profit_percent, base_price, cost_total, ${SERVICE_TAX_SELECT}), manual_description`).eq('budget_id', record.id),
            record.employee_id
                ? (supabase as any).from('employee_commission_tables').select('commission_tables(id, name, type, commission_percent)').eq('employee_id', record.employee_id)
                : Promise.resolve({ data: [] }),
        ])

        const tables = (tablesResult.data || []).map((r: any) => r.commission_tables).filter(Boolean)
        const productTables = tables.filter((t: any) => t.type === 'PRODUCT')
        const serviceTables = tables.filter((t: any) => t.type === 'SERVICE')
        setEmpProductTables(productTables)
        setEmpServiceTables(serviceTables)

        const usedProductTableIds = new Set<string>()
        const usedServiceTableIds = new Set<string>()
        for (const it of (itemsResult.data || [])) {
            if (it.product_id && it.products?.commission_table_id) {
                usedProductTableIds.add(it.products.commission_table_id)
            }
            if (it.service_id && it.services?.commission_table_id) {
                usedServiceTableIds.add(it.services.commission_table_id)
            }
        }
        // Build table sections from tables actually used by items
        const allUsedTableIds = new Set([...usedProductTableIds, ...usedServiceTableIds])
        const usedTables = tables.filter((t: any) => allUsedTableIds.has(t.id))
        const sectionsFromEdit = usedTables.length > 0
            ? usedTables.map((t: any, i: number) => ({key: `ts-edit-${i}`, tableId: t.id}))
            : [{key: 'ts-0', tableId: tables[0]?.id || null}]
        setTableSections(sectionsFromEdit)

        skipTableAutoSelectRef.current = true
        setGlobalDiscountPercent(Number(record.global_discount_percent || 0))
        // R11 — os acréscimos COTADOS neste documento. `null` (ou coluna ausente, enquanto a
        // migração não estiver aplicada) é NÃO COTADO: o orçamento reabre no caminho do
        // cadastro do produto, com o preço que tinha.
        const recAcc = record as unknown as Record<string, unknown>
        setDocFreightValue(recAcc.freight_value != null ? Number(recAcc.freight_value) : null)
        setDocInsuranceValue(recAcc.insurance_value != null ? Number(recAcc.insurance_value) : null)
        setDocAccessoryValue(recAcc.accessory_expenses_value != null ? Number(recAcc.accessory_expenses_value) : null)
        setDocAllocationCriteria(
            (recAcc.freight_allocation_criteria as AllocationCriteria | null) ?? DEFAULT_ALLOCATION_CRITERIA,
        )
        // MRM D1: ao abrir registro legado com motor ativo, força PROPORTIONAL
        // Epic MRM-V6 (ADR-009): 3 modos disponíveis. Snapshots V5 legacy com
        // discount_mode='MRM' são lidos como PROPORTIONAL (sem recálculo do snapshot).
        const persistedMode = ((record as any).discount_mode as DiscountMode) || 'PROPORTIONAL'
        const normalizedMode: DiscountMode = persistedMode === 'MRM' ? 'PROPORTIONAL' : persistedMode
        setDiscountMode(normalizedMode)

        const allLoadedTables = [...(tablesResult.data || []).map((r: any) => r.commission_tables).filter(Boolean)]
        const rows: BudgetItemRow[] = (itemsResult.data || []).map((it: any, idx: number) => {
            const unitPrice = Number(it.unit_price ?? 0)
            const qty = it.quantity ?? 1
            const isService = !!it.service_id
            const commissionTableId = it.products?.commission_table_id ?? it.services?.commission_table_id ?? null
            const commTable = allLoadedTables.find((t: any) => t.id === commissionTableId)
            const storedCommission = isService ? it.services?.commission_percent : it.products?.commission_percent
            const commissionPercent = (storedCommission != null && Number(storedCommission) > 0)
                ? Number(storedCommission)
                : Number(commTable?.commission_percent || 0)
            // Lê profit_percent do produto/serviço vinculado; fallback para cálculo por custo
            let profitPercent = 0
            if (isService) {
                const stored = it.services?.profit_percent
                if (stored != null && Number(stored) > 0) {
                    profitPercent = Number(stored)
                } else {
                    const basePrice = Number(it.services?.base_price || unitPrice)
                    const costTotal = Number(it.services?.cost_total || 0)
                    profitPercent = basePrice > 0 && costTotal > 0 ? Math.max(0, ((basePrice - costTotal) / basePrice) * 100) : 0
                }
            } else if (it.product_id) {
                const stored = it.products?.profit_percent
                if (stored != null && Number(stored) > 0) {
                    profitPercent = Number(stored)
                } else {
                    const salePrice = Number(it.products?.sale_price || unitPrice)
                    const costTotal = Number(it.products?.cost_total || 0)
                    profitPercent = salePrice > 0 && costTotal > 0 ? Math.max(0, ((salePrice - costTotal) / salePrice) * 100) : 0
                }
            }
            // S8: cost_total alimenta CP do motor RR (RRO = RV − IMP − CP − MOD − DOP)
            //
            // >>> O MESMO RESOLVEDOR DA INSERÇÃO, e é por isso que ele está aqui <<<
            // Esta rota lia `products.cost_total` CRU, e a de inserção
            // (`handleProductSelect`) usa `resolveProductCostAndLabor`, que resolve o CMV
            // VIVO de `product_items` quando a coluna está zerada — que é o caso real do
            // ATeste1509: coluna 0, `item_cost_net` 7.985,99. Duas rotas montando o MESMO
            // `BudgetItemRow`, uma com o resolvedor e outra sem, é `copia-divergente.md`, e o
            // campo em divergência era o CUSTO: o orçamento reaberto decompunha com custo
            // ZERO e jogava o CMV inteiro no RRO.
            //
            // A MO produtiva vem junto: `resolveProductCostAndLabor` devolve
            // `costTotal = CMV − MO`, e só a soma é o "Custo produto" da construção.
            const laborCtxEdit = {
                mod_pct: mrmConfig.mod_pct,
                production_labor_cost: mrmConfig.production_labor_cost,
                monthly_workload_minutes: mrmConfig.monthly_workload_minutes,
                productive_value_per_minute: mrmConfig.productive_value_per_minute,
            }
            const custoResolvido = resolveProductCostAndLabor(isService ? it.services : it.products, laborCtxEdit)
            const itemCostTotal = custoResolvido.costTotal
            // S11: alíquotas tributárias específicas do item (NULL → fallback tenant).
            // EPIC-POR-FORA-V3/S2: usar o helper único (em vez de montar inline) garante a
            // neutralização condicional de ICMS-ST/DIFAL/FCP também no caminho de EDIÇÃO
            // (defesa-em-profundidade — QA/Arquiteto 09/06).
            const source = isService ? it.services : it.products
            const itemTaxRates: ItemTaxRates | null = source ? buildItemTaxRatesFromProduct(source) : null
            return {
                key: `edit-${record.id}-${idx}`,
                product_id: it.product_id ?? null,
                service_id: it.service_id ?? null,
                product_name: it.products?.name ?? it.services?.name ?? it.manual_description ?? '',
                quantity: qty,
                unit_price: unitPrice,
                total: unitPrice * qty,
                isManual: !!(it.manual_description && !it.service_id),
                isService,
                commission_table_id: commissionTableId,
                commission_percent: commissionPercent,
                profit_percent: profitPercent,
                cost_total: itemCostTotal,
                productive_labor_unit: custoResolvido.productiveLaborUnit,
                item_tax_rates: itemTaxRates,
                // D-A: o destino congelado DESTE item, não o do cadastro de hoje. É o que
                // faz reabrir e salvar um orçamento antigo não reprecificar o destino; item
                // acrescentado nesta edição entra por `handleProductSelect`/`handleServiceSelect`
                // e recebe o do cadastro, porque é inserção nova.
                destination_snapshot: it.destination_snapshot ?? null,
            }
        })
        setBudgetItems(rows)
        form.setFieldsValue({
            customer_id: record.customer_id || undefined,
            employee_id: record.employee_id || undefined,
            delivery_forecast: record.delivery_forecast ? dayjs(record.delivery_forecast) : undefined,
            // nulo (ou orçamento de antes) = campo vazio, nunca um default
            dias_instalacao: (record as unknown as { dias_instalacao?: number | null }).dias_instalacao ?? undefined,
            notes: record.notes || undefined,
            payment_method: (record as any).payment_method || undefined,
            // ICMS Complementar — parâmetros de operação da hierarquia (Etapa 17).
            freight_mode: (record as any).freight_mode || 'CIF',
            icms_compl_override: (record as any).icms_compl_override === 'FORCE_OFF' ? 'FORCE_OFF' : 'AUTO',
        })
        // o parcelamento gravado: a entrada (nula = não se aplica ou orçamento de antes → sem entrada) e a quantidade (as linhas, quando há tabela;
        // senão `installments`, que o cartão de crédito usa)
        const parcelamentoGravado = record as unknown as { parcelamento_com_entrada?: boolean | null; installments?: number | null }
        setBudgetFormWithEntry(parcelamentoGravado.parcelamento_com_entrada === true)
        setBudgetFormQuantidade(Math.min(QUANTIDADE_MAXIMA, Math.max(1, Number(parcelamentoGravado.installments) || 1)))

        // Carregar parcelas salvas
        const { data: savedInstRows } = await (supabase as any)
            .from('budget_installment_rows')
            .select('due_date, amount, sort_order')
            .eq('budget_id', record.id)
            .order('sort_order')
        if (savedInstRows && savedInstRows.length > 0) {
            setBudgetFormCustomInstallments(savedInstRows.map((r: any) => ({ date: dayjs(r.due_date), amount: Number(r.amount) || 0 })))
            setBudgetFormQuantidade(Math.min(QUANTIDADE_MAXIMA, savedInstRows.length))
        } else {
            setBudgetFormCustomInstallments([{ date: null, amount: 0 }])
        }

        setDrawerOpen(true)
    }

    // ── Ver detalhes ──
    const handleViewDetail = async (record: any) => {
        setSelectedBudget(record)
        const { data: items } = await supabase
            .from('budget_items')
            .select('*, products(name, code), manual_description')
            .eq('budget_id', record.id)
        setDetailItems(items || [])
        setDetailDrawerOpen(true)
    }

    // ── Avançar status ──
    // ── Enviar para vendas (rascunho → aguardando pagamento, sem enviar ao cliente) ──
    const handleSendToSales = async (budget: any) => {
        // Doc 29/07 (item 2.1.1 — caso ORC-617A): ao (re)enviar para Vendas, zera sale_id.
        // Sem isso, um orçamento cujo sale_id ficou órfão (venda cancelada) fica "Aguardando
        // pagamento" em Orçamentos mas NÃO aparece na fila de Vendas (que filtra sale_id IS NULL).
        const { error } = await supabase.from('budgets')
            .update({ status: 'AWAITING_PAYMENT', sale_id: null, updated_at: new Date().toISOString() })
            .eq('id', budget.id)
        if (error) {
            messageApi.error('Erro ao enviar para vendas.')
            return
        }
        messageApi.success('Orçamento enviado para vendas. Status: Aguardando pagamento.')
        await reloadBudgets()
        setDetailDrawerOpen(false)
    }

    // ── Enviar para Pedido (cria order com todo histórico) ──
    const handleSendToOrder = async (budget: any) => {
        if (!tenantId) return
        // MESMO PADRÃO de `handleSave` (linha ~1497), literal: `currentUser` pode ainda não
        // estar hidratado, e `getCurrentUserId()` lê a sessão. Sem o fallback, `created_by`
        // chegava `null` — e o `with_check` de `orders_insert` exige `created_by = auth.uid()`
        // assim que `orders_tenant_insert` sair, o que faria o INSERT ser RECUSADO.
        const createdBy = currentUser?.uid ?? (await getCurrentUserId())
        if (!createdBy) { messageApi.error('Sessão inválida. Faça login novamente.'); return }
        try {
            // Busca fresca do orçamento para garantir dados atualizados (evita cache SWR desatualizado)
            const { data: freshBudget, error: freshErr } = await (supabase as any)
                .from('budgets')
                .select('*')
                .eq('id', budget.id)
                .single()
            if (freshErr) throw freshErr
            const b = freshBudget || budget

            // Pré-buscar parcelas para obter contagem correta de installments
            const { data: budgetInstRows } = await (supabase as any)
                .from('budget_installment_rows')
                .select('due_date, amount, sort_order')
                .eq('budget_id', b.id)
                .order('sort_order')

            const installmentsCount = (budgetInstRows && budgetInstRows.length > 0)
                ? budgetInstRows.length
                : (b.installments || 1)

            // criar pedido (order_code gerado após insert)
            const { data: order, error: orderErr } = await (supabase as any).from('orders').insert({
                tenant_id: tenantId,
                order_code: `PED-TEMP-${Date.now()}`, // será atualizado logo abaixo
                customer_id: b.customer_id,
                employee_id: b.employee_id || null,
                budget_id: b.id,
                original_budget_id: b.id,
                status: 'DRAFT',
                total_value: b.total_value || 0,
                // D5: consolidados de comissão, lucro e RT espelham o orçamento de origem.
                // Sem isto o pedido nasce zerado e o orçamento-espelho criado no envio para
                // Vendas propaga o zero até `sales.commission_amount`.
                commission_amount: b.commission_amount || 0,
                profit_amount: b.profit_amount || 0,
                rt_amount: b.rt_amount || 0,
                // ICMS Complementar — espelha o valor consolidado do orçamento de origem.
                icms_compl_value: (b as any).icms_compl_value || 0,
                // ICMS Complementar — parâmetros de operação da hierarquia (linhagem orçamento→pedido).
                freight_mode: (b as any).freight_mode || 'CIF',
                icms_compl_override: (b as any).icms_compl_override ?? null,
                // EPIC-POR-FORA-V2: ICMS-ST / DIFAL / FCP — espelham o orçamento de origem.
                icms_st_value: (b as any).icms_st_value || 0,
                difal_value: (b as any).difal_value || 0,
                fcp_value: (b as any).fcp_value || 0,
                // R21: o cabeçalho de acréscimos atravessa por CÓPIA LITERAL. O valor cotado é
                // fato histórico externo — veio de uma transportadora, não de uma fórmula.
                // Origem sem cotação devolve `{}` e as colunas ficam NULL: gravar zeros
                // afirmaria "cotei e não houve frete" num documento em que ninguém cotou.
                ...inheritDocumentAccessories(b as DocumentAccessoryHeader),
                // MRM-V2-S2.1: coage modos legacy do budget pai → PROPORTIONAL ao copiar para o pedido.
                discount_mode: coerceLegacyDiscountMode(b.discount_mode || null, { tenant_id: tenantId, document_id: b.id, surface: 'order' }),
                discount_value: b.discount_value || null,
                discount_percent: b.discount_percent || b.global_discount_percent || null,
                payment_method: b.payment_method || null,
                installments: installmentsCount,
                notes: b.notes || null,
                created_by: createdBy,
            }).select('id').single()

            if (orderErr) throw orderErr

            if (order?.id) {
                const orderCode = `PED-${order.id.slice(0, 6).toUpperCase()}`
                const { error: errMudo51 } = await (supabase as any).from('orders').update({ order_code: orderCode }).eq('id', order.id)
                if (errMudo51) throw errMudo51

                // copiar budget_items → order_items
                // A lista de colunas e o mapeamento vivem juntos em
                // `budget-item-to-order-item.ts`, com teste amarrando um ao outro. Esta lista
                // era escrita à mão aqui e não pedia `destination_snapshot`: o mapeamento
                // tinha a linha, a coluna nunca vinha, e o `?? null` gravava NULL em 6 de 6
                // itens medidos. Mesma assinatura da 5ª aparição de `fato-vs-referencia.md`.
                const { data: budgetItems } = await (supabase as any)
                    .from('budget_items')
                    .select(BUDGET_ITEM_SELECT_FOR_ORDER)
                    .eq('budget_id', b.id)

                if (budgetItems && budgetItems.length > 0) {
                    const toInsert = mapBudgetItemsToOrderItems(
                        budgetItems as BudgetItemForOrder[],
                        order.id,
                        {
                            products: products as RtCatalogEntry[],
                            services: services as RtCatalogEntry[],
                        },
                    )
                    const { error: errMudo50 } = await (supabase as any).from('order_items').insert(toInsert)
                    if (errMudo50) throw errMudo50
                }

                // Copiar parcelas do orçamento para o pedido (reutiliza busca acima)
                if (budgetInstRows && budgetInstRows.length > 0) {
                    const { error: errMudo49 } = await (supabase as any).from('order_installment_rows').insert(
                        budgetInstRows.map((r: any) => ({
                            order_id: order.id,
                            due_date: r.due_date,
                            amount: r.amount,
                            sort_order: r.sort_order,
                        }))
                    )
                    if (errMudo49) throw errMudo49
                }

                const { error: errMudo48 } = await supabase.from('budgets')
                    .update({ status: 'SENT_TO_ORDER', updated_at: new Date().toISOString() })
                    .eq('id', b.id)
                if (errMudo48) throw errMudo48
            }

            messageApi.success('Orçamento enviado para Pedido com sucesso!')
            await reloadBudgets()
            setDetailDrawerOpen(false)
        } catch (err: any) {
            console.error(err)
            messageApi.error('Erro ao enviar para pedido: ' + (err?.message || 'desconhecido'))
        }
    }

    // ── Abrir modal de pagamento (só se orçamento ainda não foi pago por outra pessoa) ──
    const handleOpenPayment = async (budget: any) => {
        const { data: fresh } = await supabase
            .from('budgets')
            .select('id, status, total_value, customer_id, employee_id, commission_amount, profit_amount, payment_method, installments, installment_preset, global_discount_percent, customer:customers(name)')
            .eq('id', budget.id)
            .single()
        if (fresh?.status === 'PAID') {
            messageApi.info('Este orçamento já foi finalizado e o pagamento lançado.')
            await reloadBudgets()
            return
        }
        const budgetData = fresh || budget
        setSelectedBudget(budgetData)
        paymentForm.resetFields()
        paymentForm.setFieldsValue({
            installments: (budgetData as any).installments || 1,
            payment_method: (budgetData as any).payment_method || undefined,
        })
        setAttachFile(null)
        setAttachDesc('')

        // Pré-popular parcelas salvas no orçamento
        const { data: instRows } = await (supabase as any)
            .from('budget_installment_rows')
            .select('due_date, amount, sort_order')
            .eq('budget_id', budgetData.id)
            .order('sort_order')
        if (instRows && instRows.length > 0) {
            setCustomInstallments(instRows.map((r: any) => ({ date: dayjs(r.due_date), amount: r.amount })))
            setInstallmentPreset((budgetData as any).installment_preset || 'customizado')
        } else {
            setCustomInstallments([{ date: null, amount: 0 }])
            setInstallmentPreset('customizado')
        }

        setPaymentModalOpen(true)
    }

    // ── Finalizar pagamento (Orçamento → Venda) — apenas uma vez; quem finalizar primeiro vence ──
    const handleFinalizeBudget = async () => {
        try {
            // >>> O QUE NÃO ABORTOU MAS FALHOU ENTRA AQUI <<<
            // Tabela ACESSÓRIA (anexo, histórico) não derruba uma venda que deu certo — mas
            // também não fica muda. Sem este array, um anexo perdido ficaria invisível sob o
            // "com sucesso!".
            const avisos: string[] = []
            const values = await paymentForm.validateFields()
            const tenant_id = tenantId ?? currentUser?.tenant_id
            if (!tenant_id || !selectedBudget) return
            const createdBy = currentUser?.uid ?? await getCurrentUserId()
            if (!createdBy) {
                messageApi.error('Sessão inválida. Faça login novamente.')
                return
            }

            if (values.payment_method === 'LANCAMENTOS_A_RECEBER' && !selectedBudget.customer_id) {
                messageApi.error('O método "Lançamentos a Receber" exige um cliente vinculado ao orçamento.')
                return
            }

            const { data: budgetCheck } = await supabase.from('budgets').select('id, status').eq('id', selectedBudget.id).single()
            if (budgetCheck?.status === 'PAID') {
                messageApi.warning('Este orçamento já foi finalizado por outra pessoa. Atualize a lista.')
                setPaymentModalOpen(false)
                await reloadBudgets()
                return
            }

            // 1) Criar venda
            const { data: sale, error: saleErr } = await (supabase as any).from('sales').insert({
                tenant_id,
                created_by: createdBy,
                product_id: null,
                budget_id: selectedBudget.id,
                customer_id: selectedBudget.customer_id || null,
                employee_id: selectedBudget.employee_id || null,
                quantity: 1,
                unit_price: Number(selectedBudget.total_value),
                final_value: Number(selectedBudget.total_value),
                payment_method: values.payment_method,
                installments: values.installments || 1,
                description: `Venda via orçamento ORC-${selectedBudget.id.substring(0, 4).toUpperCase()}`,
                sale_date: new Date().toISOString(),
                sale_type: 'FROM_BUDGET',
                status: 'COMPLETED',
                commission_amount: Number(selectedBudget.commission_amount || 0),
                profit_amount: Number(selectedBudget.profit_amount || 0),
                // ICMS Complementar — parâmetros de operação da hierarquia (linhagem orçamento→venda).
                freight_mode: (selectedBudget as any).freight_mode || 'CIF',
                icms_compl_override: (selectedBudget as any).icms_compl_override ?? null,
                // R21: o cabeçalho de acréscimos atravessa por cópia literal — ver a travessia
                // para o pedido, acima. É a MESMA função nas três rotas, de propósito: um
                // literal por rota seria a `copia-divergente` esperando a terceira.
                ...inheritDocumentAccessories(selectedBudget as DocumentAccessoryHeader),
            }).select().single()

            if (saleErr) throw saleErr

            // Vincular pedido (se houver) à venda recém-criada — necessário para a RPC
            // cancel_sale_cascade conseguir reabrir o pedido em caso de cancelamento.
            const { error: errMudo47 } = await (supabase as any)
                .from('orders')
                .update({ status: 'PAID', sale_id: sale.id, updated_at: new Date().toISOString() })
                .eq('budget_id', selectedBudget.id)
                .eq('tenant_id', tenant_id)
                .neq('status', 'PAID')
            if (errMudo47) throw errMudo47

            // 2) Copiar itens do orçamento para sale_items
            const { data: bItems } = await supabase
                .from('budget_items')
                .select('*')
                .eq('budget_id', selectedBudget.id)

            if (bItems && bItems.length > 0) {
                // Paridade com a rota irmã (`vendas/index.tsx`), que já copiava tudo: esta
                // aqui levava só product_id/quantity/unit_price/discount. Item de SERVIÇO
                // chegava sem `service_id` — linha sem produto e sem serviço —, e a herança
                // fiscal (comissão, lucro, snapshot) e a descrição do item manual se perdiam.
                // O mapeamento agora vive em um módulo só, para as duas rotas não voltarem
                // a divergir por omissão.
                const rawSaleItems = mapBudgetItemsToSaleItems(bItems, {
                    saleId: sale.id,
                    snapshotCtx: {
                        regime: mrmConfig.regime,
                        rates: mrmConfig.rates,
                        csll_pct: mrmConfig.csll_pct,
                        irpj_pct: mrmConfig.irpj_pct,
                        use_snapshot_rates: mrmConfig.useSnapshotRates,
                    },
                    products: products as RtCatalogEntry[],
                    services: services as RtCatalogEntry[],
                })
                // Distribui o desconto global do orçamento proporcionalmente entre os itens
                const saleItems = distributeDiscountToItems(rawSaleItems, Number(selectedBudget.total_value))
                const { error: errMudo46 } = await supabase.from('sale_items').insert(saleItems)
                if (errMudo46) throw errMudo46

                // 3) Descontar estoque dos produtos vendidos
                for (const bi of bItems) {
                    const { data: ps } = await supabase
                        .from('stock')
                        .select('id, quantity_current')
                        .eq('product_id', bi.product_id)
                        .eq('stock_type', 'PRODUCT')
                        .single()

                    if (ps) {
                        const newQty = Math.max(0, (ps.quantity_current || 0) - bi.quantity)
                        const { error: errMudo45 } = await supabase.from('stock')
                            .update({ quantity_current: newQty, updated_at: new Date().toISOString() })
                            .eq('id', ps.id)
                        if (errMudo45) throw errMudo45
                        const { error: errMudo44 } = await supabase.from('stock_movements').insert({
                            stock_id: ps.id,
                            delta_quantity: -bi.quantity,
                            reason: `Venda via orçamento ORC-${selectedBudget.id.substring(0, 4).toUpperCase()}`,
                            created_by: createdBy,
                        })
                        if (errMudo44) throw errMudo44
                    }
                }
            }

            // 4) Lançar no fluxo de caixa — cartão: receita nunca no mês atual (parcelas ou 1x no próximo mês)
            const numInstallments = values.installments || 1
            const now = new Date()
            const curYear = now.getFullYear()
            const curMonth = now.getMonth()
            if (values.payment_method === 'LANCAMENTOS_A_RECEBER') {
                // Lançamentos a Receber: não vai para o caixa — registra em pending_receivables
                const { error: errMudo43 } = await (supabase as any).from('pending_receivables').insert({
                    tenant_id,
                    customer_id: selectedBudget.customer_id,
                    employee_id: selectedBudget.employee_id || null,
                    sale_id: sale.id,
                    budget_id: selectedBudget.id,
                    // Item 3 (Relatório 20/06): recebível fecha com o Total a cobrar (inclui tributos por fora).
                    amount: getBudgetTotalACobrar(selectedBudget),
                    description: `Venda via orçamento ORC-${selectedBudget.id.substring(0, 4).toUpperCase()}`,
                    launch_date: dayjs().format('YYYY-MM-DD'),
                    origin_type: 'BUDGET',
                    status: 'PENDING',
                    created_by: createdBy,
                })
                if (errMudo43) throw errMudo43
            } else if (efetivacaoDasParcelas(values.payment_method, customInstallments.filter(r => r.date && r.amount > 0).length) !== 'NAO') {
                // 24/12/2026: as parcelas do orçamento (boleto e cheque pré-datado, como antes; e Pix, dinheiro, transferência e cheque em 2+ vezes)
                const validInstallments = customInstallments.filter(r => r.date && r.amount > 0)
                if (validInstallments.length === 0) {
                    messageApi.error('Informe ao menos uma data e valor de recebimento.')
                    setSaving(false)
                    return
                }
                const payLabelOrc = PAYMENT_METHODS.find(p => p.value === values.payment_method)?.label || values.payment_method
                const boletoEntries = validInstallments.map((inst, idx) => ({
                    tenant_id,
                    type: 'INCOME',
                    amount: inst.amount,
                    due_date: inst.date.format('YYYY-MM-DD'),
                    description: validInstallments.length > 1
                        ? `Venda: ORC-${selectedBudget.id.substring(0, 4).toUpperCase()} — ${payLabelOrc} (${idx + 1}/${validInstallments.length})`
                        : `Venda: ORC-${selectedBudget.id.substring(0, 4).toUpperCase()} — ${payLabelOrc}`,
                    payment_method: values.payment_method,
                    origin_type: 'SALE',
                    origin_id: sale.id,
                    created_by: createdBy,
                }))
                const { error: errMudo42 } = await (supabase as any).from('cash_entries').insert(boletoEntries)
                if (errMudo42) throw errMudo42
            } else if (values.payment_method === 'CARTAO_CREDITO') {
                // Item 3 (Relatório 20/06): cartão fecha com o Total a cobrar (inclui tributos por fora).
                const totalValue = getBudgetTotalACobrar(selectedBudget)
                const amountPerInstallment = totalValue / numInstallments
                const installmentEntries = []
                for (let i = 1; i <= numInstallments; i++) {
                    const dueDate = new Date(curYear, curMonth + i, 1)
                    installmentEntries.push({
                        tenant_id,
                        type: 'INCOME',
                        amount: amountPerInstallment,
                        due_date: dayjs(dueDate).format('YYYY-MM-DD'),
                        description: numInstallments > 1
                            ? `Venda: ORC-${selectedBudget.id.substring(0, 4).toUpperCase()} — ${values.payment_method} (${i}/${numInstallments})`
                            : `Venda: ORC-${selectedBudget.id.substring(0, 4).toUpperCase()} — ${values.payment_method}`,
                        payment_method: values.payment_method,
                        origin_type: 'SALE',
                        origin_id: sale.id,
                        ...(numInstallments > 1 ? { installment_number: i, installment_total: numInstallments } : {}),
                        created_by: createdBy,
                    })
                }
                const { error: errMudo41 } = await supabase.from('cash_entries').insert(installmentEntries)
                if (errMudo41) throw errMudo41
            } else {
                const { error: errMudo40 } = await supabase.from('cash_entries').insert({
                    tenant_id,
                    type: 'INCOME',
                    amount: Number(selectedBudget.total_value),
                    due_date: dayjs().format('YYYY-MM-DD'),
                    paid_date: dayjs().format('YYYY-MM-DD'),
                    description: `Venda: ORC-${selectedBudget.id.substring(0, 4).toUpperCase()} — ${values.payment_method}${numInstallments > 1 ? ` (${numInstallments}x)` : ''}`,
                    payment_method: values.payment_method,
                    created_by: createdBy,
                })
                if (errMudo40) throw errMudo40
            }

            // 5) Atualizar orçamento como PAID (só se ainda não foi pago — evita duplo lançamento)
            const { data: updatedBudget, error: errMudo39 } = await supabase.from('budgets').update({
                status: 'PAID',
                payment_method: values.payment_method,
                installments: values.installments || 1,
                paid_date: dayjs().format('YYYY-MM-DD'),
                sale_id: sale.id,
                updated_at: new Date().toISOString(),
            }).eq('id', selectedBudget.id).neq('status', 'PAID').select('id').single()
            if (errMudo39) throw errMudo39
            if (!updatedBudget) {
                const { error: errMudo38 } = await supabase.from('cash_entries').update({ is_active: false }).eq('origin_type', 'SALE').eq('origin_id', sale.id)
                if (errMudo38) throw errMudo38
                if (bItems?.length) {
                    for (const bi of bItems) {
                        const { data: ps } = await supabase.from('stock').select('id, quantity_current').eq('product_id', bi.product_id).eq('stock_type', 'PRODUCT').single()
                        if (ps) {
                            const { error: errMudo37 } = await supabase.from('stock').update({ quantity_current: (ps.quantity_current || 0) + bi.quantity, updated_at: new Date().toISOString() }).eq('id', ps.id)
                            if (errMudo37) throw errMudo37
                            const { error: errMudo36 } = await supabase.from('stock_movements').insert({ stock_id: ps.id, delta_quantity: bi.quantity, reason: 'Rollback: orçamento já finalizado por outra pessoa', created_by: createdBy })
                            if (errMudo36) throw errMudo36
                        }
                    }
                }
                const { error: errMudo35 } = await supabase.from('sale_items').delete().eq('sale_id', sale.id)
                if (errMudo35) throw errMudo35
                const { error: errMudo34 } = await supabase.from('sales').update({ is_active: false }).eq('id', sale.id)
                if (errMudo34) throw errMudo34
                messageApi.warning('Este orçamento já foi finalizado por outra pessoa. Nenhuma alteração foi mantida.')
                setPaymentModalOpen(false)
                await reloadBudgets()
                return
            }

            if (attachFile && selectedBudget.customer_id) {
                const ext = attachFile.name.split('.').pop() || 'bin'
                const filePath = `${tenant_id}/customers/${selectedBudget.customer_id}/${crypto.randomUUID()}.${ext}`
                const { error: uploadErr } = await supabase.storage.from('comprovantes').upload(filePath, attachFile)
                if (!uploadErr) {
                    const { error: errMudo33 } = await supabase.from('customer_attachments').insert({
                        tenant_id,
                        customer_id: selectedBudget.customer_id,
                        origin_type: 'BUDGET',
                        origin_id: selectedBudget.id,
                        file_path: filePath,
                        file_name: attachFile.name,
                        file_size: attachFile.size,
                        mime_type: attachFile.type,
                        description: attachDesc || null,
                        created_by: createdBy,
                    })
                    if (errMudo33) avisos.push('O anexo não foi salvo.')
                }
            }

            if (selectedBudget.customer_id) {
                const { error: errMudo32 } = await supabase.from('customer_service_history').insert({
                    tenant_id,
                    customer_id: selectedBudget.customer_id,
                    budget_id: selectedBudget.id,
                    history_type: 'BUDGET_SENT',
                    service_observation: `Orçamento ORC-${selectedBudget.id.substring(0, 4).toUpperCase()} finalizado — ${formatCurrency(Number(selectedBudget.total_value))}`,
                    created_by: createdBy,
                })
                if (errMudo32) avisos.push('O histórico do cliente não foi atualizado.')
            }

            // Customer-level recurrence — any sale resets/creates a dispatch based on customer.recurrence_days
            if (selectedBudget.customer_id) {
                await syncCustomerRecurrenceOnSale({
                    supabase,
                    tenantId: tenant_id,
                    customerId: selectedBudget.customer_id,
                    saleId: sale.id,
                    saleDate: dayjs().format('YYYY-MM-DD'),
                    userId: createdBy,
                })
            }

            // o 2º degrau da cascata do desconto: os itens reprecificados da venda (fato histórico, para a NF-e); a falha vira aviso
            const avisoDosItens = await gravarItensReprecificados(sale.id)
            if (avisoDosItens) avisos.push(avisoDosItens)
            if (avisos.length) messageApi.warning(avisos.join(' '))
            messageApi.success('🎉 Orçamento finalizado! Venda registrada, estoque atualizado e lançamento no caixa criado.')
            setPaymentModalOpen(false)
            setDetailDrawerOpen(false)
            await reloadBudgets()
        } catch (error: any) {
            messageApi.error('Erro ao finalizar: ' + (error.message || 'Preencha os campos.'))
        }
    }

    // ── Enviar orçamento via WhatsApp (PDF em anexo) ──
    const handleSendWhatsApp = async (budget: any) => {
        try {
            setSendingWaId(budget.id)

            const customerPhone = budget.customer?.whatsapp_phone || budget.customer?.phone
            if (!customerPhone) {
                setSendingWaId(null)
                messageApi.warning('Cliente sem número de telefone cadastrado.')
                return
            }

            const res = await fetch(`/api/orcamentos/${budget.id}/send-whatsapp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
            })

            if (res.ok) {
                messageApi.success('📲 Orçamento enviado (PDF + mensagem)!')
                await reloadBudgets()
                setSendingWaId(null)
                return
            }

            const err = await res.json().catch(() => ({}))
            if (res.status === 429) {
                const sec = typeof (err as any).retry_after_seconds === 'number' ? (err as any).retry_after_seconds : 60
                setWaThrottleSecondsLeft(sec)
                messageApi.warning((err as any).error || `Aguarde ${sec}s entre envios.`)
                setSendingWaId(null)
                return
            }
            if (res.status === 409 || res.status === 400) {
                const phone = customerPhone.replace(/\D/g, '')
                const waNum = (phone.length <= 11 ? '55' + phone : phone).replace(/\D/g, '')
                const waUrl = `https://api.whatsapp.com/send?phone=${waNum}&text=${encodeURIComponent('Segue em anexo seu orçamento. (Envie pelo app para enviar o PDF.)')}`
                window.open(waUrl, '_blank')
                messageApi.info('WhatsApp não conectado. Abrindo WhatsApp Web para você enviar manualmente.')
                setSendingWaId(null)
                return
            }

            const budgetCode = budget?.id ? `ORC-${String(budget.id).substring(0, 4).toUpperCase()}` : ''
            messageApi.error(budgetCode ? `[${budgetCode}] ${(err as any).error || 'Falha ao enviar orçamento.'}` : (err as any).error || 'Falha ao enviar orçamento.')
        } catch (error: any) {
            const budgetCode = budget?.id ? `ORC-${String(budget.id).substring(0, 4).toUpperCase()}` : ''
            messageApi.error(budgetCode ? `[${budgetCode}] Erro ao enviar: ${error.message || 'Tente novamente.'}` : 'Erro ao enviar: ' + (error.message || 'Tente novamente.'))
        } finally {
            setSendingWaId(null)
        }
    }

    // ── Delete ──
    const handleDelete = async (id: string) => {
        try {
            const res = await fetch('/api/delete/budgets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id }),
            })
            const result = await res.json()
            if (res.status === 409) {
                modalApi.warning({
                    title: 'Não é possível excluir',
                    content: result.error || 'Esta venda já recebeu pagamento.',
                })
                return
            }
            if (!res.ok) throw new Error(result.error || 'Erro ao excluir')
            const aff = result.affected || {}
            const orders = aff.orders_cascaded || 0
            const directSale = aff.direct_sale_cancelled
            const parts = ['Orçamento excluído.']
            if (orders > 0) parts.push(`${orders} pedido(s) cancelado(s).`)
            if (directSale) parts.push('Venda vinculada cancelada.')
            messageApi.success(parts.join(' '))
            await reloadBudgets()
        } catch (error: any) {
            messageApi.error(error.message || 'Erro ao excluir orçamento')
        }
    }

    // Pré-busca vínculos e abre modal contextual antes de excluir
    const confirmDeleteBudget = async (record: any) => {
        console.log('[Excluir orçamento] click', record?.id)
        try {
            const [ordersRes, directSaleRes] = await Promise.all([
                (supabase as any)
                    .from('orders')
                    .select('id, order_code, status, sale_id')
                    .eq('original_budget_id', record.id)
                    .eq('is_active', true),
                (supabase as any)
                    .from('sales')
                    .select('id, sale_code, final_value, status')
                    .eq('budget_id', record.id)
                    .eq('is_active', true),
            ])
            const linkedOrders = (ordersRes.data || []) as Array<any>
            const linkedSales = (directSaleRes.data || []) as Array<any>
            const orderHasSale = linkedOrders.some((o) => !!o.sale_id)
            const cascadeMsg: string[] = []
            if (linkedOrders.length > 0) {
                cascadeMsg.push(`${linkedOrders.length} pedido(s) vinculado(s) será(ão) cancelado(s).`)
            }
            if (orderHasSale) {
                cascadeMsg.push('A venda do pedido também será cancelada (estoque/caixa serão estornados).')
            }
            const directSalesNotInOrders = linkedSales.filter(
                (s: any) => !linkedOrders.some((o) => o.sale_id === s.id),
            )
            if (directSalesNotInOrders.length > 0) {
                cascadeMsg.push(`${directSalesNotInOrders.length} venda(s) direta(s) será(ão) cancelada(s).`)
            }
            const isCascade = cascadeMsg.length > 0
            modalApi.confirm({
                title: isCascade ? 'Excluir orçamento (cascata)' : 'Excluir orçamento?',
                content: isCascade ? (
                    <div>
                        <p style={{ marginBottom: 8 }}>Esta ação afeta outros registros:</p>
                        <ul style={{ paddingLeft: 20 }}>
                            {cascadeMsg.map((m, i) => <li key={i}>{m}</li>)}
                        </ul>
                        <p style={{ marginTop: 12, color: '#dc2626', fontWeight: 500 }}>
                            Esta ação não pode ser desfeita.
                        </p>
                    </div>
                ) : 'Esta ação não pode ser desfeita.',
                okText: 'Sim, excluir',
                cancelText: 'Cancelar',
                okButtonProps: { danger: true },
                width: isCascade ? 480 : undefined,
                onOk: () => handleDelete(record.id),
            })
        } catch (e: any) {
            messageApi.error('Erro ao verificar vínculos: ' + (e?.message || ''))
        }
    }

    // ── Search ──
    const handleSearch = (value: string) => {
        setSearchText(value)
    }

    // ── Colunas dos itens no orçamento ──
    const itemColumns: ColumnsType<BudgetItemRow> = [
        {
            title: 'Produto / Serviço / Descrição',
            key: 'product',
            render: (_, record) => {
                const rowProds = record.commission_table_id
                    ? (products as any[]).filter((p: any) => p.commission_table_id === record.commission_table_id)
                    : (products as any[])
                const rowSvcs = record.commission_table_id
                    ? (services as any[]).filter((s: any) => s.commission_table_id === record.commission_table_id)
                    : (services as any[])
                return record.isManual ? (
                    <Input
                        placeholder="Descreva o item manualmente"
                        value={record.product_name}
                        onChange={(e) => handleManualDescriptionChange(record.key, e.target.value)}
                        style={{ width: '100%' }}
                    />
                ) : record.isService ? (
                    <Select
                        placeholder="Selecione o serviço"
                        showSearch
                        optionFilterProp="label"
                        style={{ width: '100%' }}
                        value={record.service_id || undefined}
                        onChange={(v) => handleServiceSelect(record.key, v)}
                        options={rowSvcs.map((s: any) => ({
                            value: s.id,
                            label: s.code ? `${s.code} ${s.name}` : s.name,
                            code: s.code || '',
                            name: s.name,
                        }))}
                        optionRender={(opt) => renderCodeNameOption(opt.data as CodeNameOptionData)}
                    />
                ) : (
                    <Select
                        placeholder="Selecione o produto"
                        showSearch
                        // Relatório 21/07/2026 (item 6): busca por código OU nome (label = "código nome"),
                        // dropdown em 2 colunas (código | nome) e display do selecionado com código primeiro.
                        optionFilterProp="label"
                        style={{ width: '100%' }}
                        value={record.product_id || undefined}
                        onChange={(v) => handleProductSelect(record.key, v)}
                        options={rowProds.map((p: any) => ({
                            value: p.id,
                            label: p.code ? `${p.code} ${p.name}` : p.name,
                            code: p.code || '',
                            name: p.name,
                        }))}
                        optionRender={(opt) => renderCodeNameOption(opt.data as CodeNameOptionData)}
                    />
                )
            },
        },
        {
            title: 'Qtd',
            key: 'qty',
            // PC-UI-ORCAMENTOS-COLUNAS-ITENS-001: Qtd enxuta libera espaço p/ a coluna
            // Produto/Serviço/Descrição (flex), sem apertar o InputNumber (setas + até 3 dígitos).
            width: 72,
            render: (_, record) => (
                <InputNumber min={1} value={record.quantity} onChange={(v) => handleItemChange(record.key, 'quantity', v || 1)} style={{ width: '100%' }} />
            ),
        },
        {
            title: 'Preço un.',
            key: 'price',
            width: 150,
            // BUG-UI-ORCAMENTO-PRECOUNIT-LAYOUT-001: "R$" como prefixo DENTRO do input
            // (não em caixa separada), liberando espaço e evitando truncar o valor.
            // Relatório 21/07/2026 (item 1): para linhas vindas do cadastro (Produto/Serviço),
            // o Preço un. é REFERÊNCIA à precificação final do produto e não pode ser sobrescrito
            // — fica read-only; só o campo Qtd é editável. A edição livre do valor permanece
            // exclusiva dos itens "Adicionar item manual" (record.isManual).
            render: (_, record) => (
                <CurrencyInput
                    min={0}
                    value={record.unit_price}
                    onChange={(v) => handleItemChange(record.key, 'unit_price', v)}
                    prefix="R$"
                    showR$={false}
                    disabled={!record.isManual}
                    style={{ width: '100%' }}
                />
            ),
        },
        {
            title: 'Total',
            key: 'total',
            width: 120,
            render: (_, record) => <strong>{formatCurrency(getItemTotalWithCommission(record))}</strong>,
        },
        {
            title: '',
            key: 'delete',
            width: 40,
            render: (_, record) => (
                <Button type="text" danger icon={<DeleteOutlined />} onClick={() => handleRemoveItem(record.key)} size="small" />
            ),
        },
    ]

    // ── DM2: cartão de edição de item (mobile ≤639) — reusa os mesmos inputs/handlers das itemColumns ──
    const renderMobileItemCard = (record: BudgetItemRow) => {
        const rowProds = record.commission_table_id
            ? (products as any[]).filter((p: any) => p.commission_table_id === record.commission_table_id)
            : (products as any[])
        const rowSvcs = record.commission_table_id
            ? (services as any[]).filter((s: any) => s.commission_table_id === record.commission_table_id)
            : (services as any[])
        const labelStyle: React.CSSProperties = { fontSize: 11, color: '#94a3b8', marginBottom: 2, display: 'block' }
        return (
            <div
                key={record.key}
                style={{
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 8,
                    padding: 12,
                    marginBottom: 8,
                    background: 'rgba(255,255,255,0.02)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                }}
            >
                {/* Linha 1: seletor Produto/Serviço/Descrição (full width) */}
                <div>
                    {record.isManual ? (
                        <Input
                            placeholder="Descreva o item manualmente"
                            value={record.product_name}
                            onChange={(e) => handleManualDescriptionChange(record.key, e.target.value)}
                            style={{ width: '100%' }}
                        />
                    ) : record.isService ? (
                        <Select
                            placeholder="Selecione o serviço"
                            showSearch
                            optionFilterProp="label"
                            style={{ width: '100%' }}
                            value={record.service_id || undefined}
                            onChange={(v) => handleServiceSelect(record.key, v)}
                            options={rowSvcs.map((s: any) => ({
                                value: s.id,
                                label: s.code ? `${s.code} ${s.name}` : s.name,
                                code: s.code || '',
                                name: s.name,
                            }))}
                            optionRender={(opt) => renderCodeNameOption(opt.data as CodeNameOptionData)}
                        />
                    ) : (
                        <Select
                            placeholder="Selecione o produto"
                            showSearch
                            optionFilterProp="label"
                            style={{ width: '100%' }}
                            value={record.product_id || undefined}
                            onChange={(v) => handleProductSelect(record.key, v)}
                            options={rowProds.map((p: any) => ({
                                value: p.id,
                                label: p.code ? `${p.code} ${p.name}` : p.name,
                                code: p.code || '',
                                name: p.name,
                            }))}
                            optionRender={(opt) => renderCodeNameOption(opt.data as CodeNameOptionData)}
                        />
                    )}
                </div>

                {/* Linha 2: Quantidade e Preço unitário lado a lado */}
                <div style={{ display: 'flex', gap: 10 }}>
                    <div style={{ flex: 1 }}>
                        <span style={labelStyle}>Quantidade</span>
                        <InputNumber
                            min={1}
                            value={record.quantity}
                            onChange={(v) => handleItemChange(record.key, 'quantity', v || 1)}
                            style={{ width: '100%' }}
                        />
                    </div>
                    <div style={{ flex: 1 }}>
                        <span style={labelStyle}>Preço unitário</span>
                        <CurrencyInput
                            min={0}
                            value={record.unit_price}
                            onChange={(v) => handleItemChange(record.key, 'unit_price', v)}
                            prefix="R$"
                            showR$={false}
                            disabled={!record.isManual}
                            style={{ width: '100%' }}
                        />
                    </div>
                </div>

                {/* Linha 3 (Doc 28/07 — pendência 22/07): "Excluir produto" (vermelho) à ESQUERDA
                    e valor Total (verde/bold) à DIREITA. */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={() => handleRemoveItem(record.key)}
                        size="small"
                    >
                        Excluir produto
                    </Button>
                    <div style={{ textAlign: 'right' }}>
                        <span style={labelStyle}>Total</span>
                        <strong style={{ color: '#12B76A', fontSize: 16 }}>
                            {formatCurrency(getItemTotalWithCommission(record))}
                        </strong>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <Layout title={PAGE_TITLES.BUDGETS} subtitle="Pipeline comercial — do orçamento à venda">
            {contextHolder}
            {/* 23/12/2026 — o bloco de demonstração "Chegaram da Precificação I.A." saiu (dono do produto): as precificações se escolhem DENTRO
                do Novo Orçamento, depois do vendedor (`SeletorDePrecificacoes`). */}
            {/* MRM S2.3 — modal de aviso RRO ≤ 0 (warn flow). */}
            <RROWarningModal
                open={mrmWarnOpen}
                message={mrmWarnMessage}
                loading={saving}
                onContinue={() => pendingMrmConfirmRef.current?.(true)}
                onCancel={() => pendingMrmConfirmRef.current?.(false)}
            />

            {/* ORC-007 (Relatório 24/07): filtro rápido de mês para a seção de indicadores,
                permitindo consultar o pipeline de meses anteriores. A listagem detalhada
                abaixo mantém o filtro próprio e independente. */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                <DatePicker
                    picker="month"
                    value={indicatorMonth}
                    onChange={(d) => d && setIndicatorMonth(d)}
                    allowClear={false}
                    format="MMMM/YYYY"
                    style={{ minWidth: 160 }}
                />
            </div>

            <div className="kpi-grid">
                <CardKPI title="Total Orçamentos" value={totalBudgets} icon={<FileTextOutlined />} variant="blue" />
                <CardKPI title="Pendentes" value={pendingBudgets} icon={<ClockCircleOutlined />} variant="orange" />
                <CardKPI title="Finalizados" value={paidBudgets} icon={<CheckCircleOutlined />} variant="green" />
                <CardKPI title="Valor Pipeline" value={formatCurrency(totalValue)} icon={<DollarOutlined />} variant="green" />
            </div>

            {/* ORC-004 (Relatório 24/07): bloco de indicadores de status (Rascunho/Enviado/
                Aguardando pagamento/Pago) ocultado em mobile e desktop — redundante com os
                cards de topo e os filtros. Também revoga o item 5 (Parte A). */}

            {/* Tabela */}
            <div className="pc-card--table">
                <div className="filter-bar">
                    <Input
                        placeholder="Buscar por produto, cliente, vendedor..."
                        prefix={<SearchOutlined />}
                        value={searchText}
                        onChange={(e) => handleSearch(e.target.value)}
                        style={{ maxWidth: 320 }}
                        allowClear
                    />
                    {/* Doc 28/07: no mobile o RangePicker (2 painéis) fica cortado e não é clicável.
                        Substituído por dois seletores de data independentes (fluxo de dois passos:
                        escolhe Data início, depois Data fim). Desktop mantém o RangePicker. */}
                    {isMobile ? (
                        <div style={{ display: 'flex', gap: 8, width: '100%' }}>
                            <DatePicker
                                format="DD/MM/YYYY"
                                placeholder="Data início"
                                value={dateRange[0]}
                                onChange={(v) => setDateRange([v, dateRange[1]])}
                                allowClear
                                inputReadOnly
                                style={{ flex: 1 }}
                            />
                            <DatePicker
                                format="DD/MM/YYYY"
                                placeholder="Data fim"
                                value={dateRange[1]}
                                onChange={(v) => setDateRange([dateRange[0], v])}
                                allowClear
                                inputReadOnly
                                style={{ flex: 1 }}
                            />
                        </div>
                    ) : (
                        <DatePicker.RangePicker
                            format="DD/MM/YYYY"
                            placeholder={['Data início', 'Data fim']}
                            value={dateRange}
                            onChange={(vals) => setDateRange(vals ? [vals[0], vals[1]] : [null, null])}
                            allowClear
                            style={{ minWidth: 240 }}
                        />
                    )}
                    <div style={{ flex: 1 }} />
                    <Checkbox
                        checked={mostrarExcluidos}
                        onChange={(e) => setMostrarExcluidos(e.target.checked)}
                    >
                        Mostrar excluídos
                    </Checkbox>
                    <Button icon={<UnorderedListOutlined />} onClick={openProdBudgetDrawer}>
                        Ver produtos em orçamentos
                    </Button>
                    {canEdit(MODULES.BUDGETS) && (
                        <Button type="primary" icon={<PlusOutlined />} onClick={() => abrirNovoOrcamento()}>
                            Novo Orçamento
                        </Button>
                    )}
                </div>
                {/* A lista — os DOIS ramos, desktop e mobile, vivem no componente. A página
                    segue dona do pipeline de filtros: `filteredData` entra pronto. */}
                <ListaDeOrcamentos
                    rows={filteredData}
                    estado={{
                        carregando: isLoading,
                        enviandoWhatsAppId: sendingWaId,
                        segundosDeEsperaWhatsApp: waThrottleSecondsLeft,
                    }}
                    actions={{
                        onVer: handleViewDetail,
                        onEditar: handleEdit,
                        onEnviarWhatsApp: handleSendWhatsApp,
                        onEnviarParaVenda: handleSendToSales,
                        onEnviarParaPedido: handleSendToOrder,
                        onFinalizar: handleOpenPayment,
                        onExcluir: confirmDeleteBudget,
                    }}
                />
            </div>

            {/* ── Drawer: Criar / Editar Orçamento ── */}
            <Drawer
                title={editingBudgetId ? 'Editar Orçamento' : 'Novo Orçamento'}
                // Relatório 21/07/2026 (item 6): amplia o modal p/ ~75% da tela, dando espaço às
                // colunas de produtos/serviços (qtd, preço un. e total sem truncar).
                width="75vw"
                open={drawerOpen}
                onClose={() => { setDrawerOpen(false); setEditingBudgetId(null); form.resetFields(); setBudgetItems([]); setGlobalDiscountPercent(0); setDiscountMode('PROPORTIONAL'); setTableSections([{key: 'ts-0', tableId: null}]); setEmpProductTables([]); setEmpServiceTables([]); setBudgetFormQuantidade(1); setBudgetFormCustomInstallments([{ date: null, amount: 0 }]); setBudgetFormWithEntry(false) }}
                extra={
                    <Space>
                        <Button onClick={() => { setDrawerOpen(false); setEditingBudgetId(null); form.resetFields(); setBudgetItems([]); setGlobalDiscountPercent(0); setDiscountMode('PROPORTIONAL'); setTableSections([{key: 'ts-0', tableId: null}]); setEmpProductTables([]); setEmpServiceTables([]); setBudgetFormQuantidade(1); setBudgetFormCustomInstallments([{ date: null, amount: 0 }]); setBudgetFormWithEntry(false) }}>Cancelar</Button>
                        <Button
                            onClick={editingBudgetId ? handleUpdate : handleSave}
                            type="primary"
                            loading={saving || (mrmConfig.enabled && !motorReady)}
                            disabled={mrmConfig.enabled && !motorReady}
                            title={mrmConfig.enabled && !motorReady ? 'Carregando contexto fiscal...' : ''}
                        >
                            {editingBudgetId ? 'Salvar alterações' : 'Criar Orçamento'}
                        </Button>
                    </Space>
                }
            >
                <Form form={form} layout="vertical">
                    {/* ORC-EDIT-016 (Relatório 24/07): rótulo direto "Vendedor" (com asterisco de
                        obrigatório), sem o Divider redundante nem o texto "Funcionário responsável". */}
                    <Form.Item name="employee_id" label="Vendedor" rules={[{ required: true, message: 'Selecione o vendedor' }]}>
                        <Select placeholder="Selecione o funcionário" showSearch optionFilterProp="children">
                            {employees.map((emp: any) => (<Select.Option key={emp.id} value={emp.id}>{emp.name}</Select.Option>))}
                        </Select>
                    </Form.Item>

                    {selectedEmployeeId && employeeHasNoTables && (
                        <div style={{ background: 'rgba(249,115,22,0.1)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#fdba74' }}>
                            Este funcionário não possui tabelas de comissão vinculadas. Apenas lançamento manual está disponível.
                        </div>
                    )}
                    {/* ICMS Complementar — hierarquia de ativação (documento oficial 2026-06-10).
                        Parâmetros de OPERAÇÃO: o motor decide sozinho na Etapa 17 (destinatário
                        contribuinte? · frete CIF/FOB · ST/DIFAL ativos). Avançado/raro → recolhido. */}
                    <details style={{ marginTop: 4, marginBottom: 12, padding: '10px 14px', background: 'rgba(148, 163, 184, 0.06)', border: '1px solid rgba(148, 163, 184, 0.18)', borderRadius: 8 }}>
                        <summary style={{ cursor: 'pointer', fontWeight: 600, color: '#cbd5e1', fontSize: 13 }}>
                            🧾 Alíquotas tributárias adicionais (avançado)
                        </summary>
                        <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8, marginBottom: 12 }}>
                            <strong>Padrão nativo:</strong> frete <strong>FOB</strong> (fora da base — não entra no cálculo)
                            e ICMS Complementar <strong>isento</strong> (não cobrado). Para incluir o frete na base
                            (CIF) ou deixar o sistema avaliar automaticamente a hierarquia do ICMS Complementar
                            (LC 87/96, art. 13, §1º, II — destinatário contribuinte? · frete CIF/FOB · ST/DIFAL
                            ativos), ative manualmente as opções abaixo.
                        </div>
                        <Form.Item name="freight_mode" label="Modalidade de frete" initialValue="FOB" style={{ marginBottom: 12 }}>
                            <Segmented
                                options={[
                                    { label: 'CIF (frete na base)', value: 'CIF' },
                                    { label: 'FOB (frete fora)', value: 'FOB' },
                                ]}
                            />
                        </Form.Item>
                        <Form.Item name="icms_compl_override" label="ICMS Complementar" initialValue="FORCE_OFF" style={{ marginBottom: 0 }}>
                            <Segmented
                                options={[
                                    { label: 'Automático (hierarquia decide)', value: 'AUTO' },
                                    { label: 'Forçar isenção (não cobrar)', value: 'FORCE_OFF' },
                                ]}
                            />
                        </Form.Item>
                    </details>

                    <Divider orientation="left" style={{ fontSize: 12, color: '#94a3b8' }}>Produtos e Serviços</Divider>


                    {selectedEmployeeId && allEmpTables.length > 0 && (
                        <div style={{ marginBottom: 8 }}>
                            {tableSections.map((section, idx) => {
                                const table = allEmpTables.find(t => t.id === section.tableId)
                                const isProduct = (table as any)?.type === 'PRODUCT'
                                const isService = (table as any)?.type === 'SERVICE'
                                const availableForSection = allEmpTables.filter(t =>
                                    t.id === section.tableId || !usedTableIds.includes(t.id)
                                )
                                const sectionItems = budgetItems.filter(i => i.commission_table_id === section.tableId)
                                return (
                                    <div key={section.key} style={{ marginBottom: 12, padding: '10px 12px', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8 }}>
                                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: section.tableId ? 8 : 0 }}>
                                            <Select
                                                style={{ flex: 1 }}
                                                placeholder="Selecionar tabela..."
                                                value={section.tableId || undefined}
                                                onChange={(val) => {
                                                    setBudgetItems(prev => prev.filter(i => i.commission_table_id !== section.tableId))
                                                    setTableSections(prev => prev.map(s => s.key === section.key ? { ...s, tableId: val } : s))
                                                }}
                                                options={availableForSection.map((t: any) => ({
                                                    value: t.id,
                                                    label: `${t.name} — ${t.type === 'PRODUCT' ? 'Produto' : 'Serviço'}`,
                                                }))}
                                            />
                                            {idx > 0 && (
                                                <Button size="small" danger icon={<DeleteOutlined />}
                                                    onClick={() => {
                                                        setBudgetItems(prev => prev.filter(i => i.commission_table_id !== section.tableId))
                                                        setTableSections(prev => prev.filter(s => s.key !== section.key))
                                                    }}
                                                />
                                            )}
                                        </div>
                                        {section.tableId && (
                                            <>
                                                {/* 23/12/2026 — as PRECIFICAÇÕES I.A. desta tabela: busca com lista e "Selecionar todas"; cada escolhida é UMA LINHA
                                                    da tabela de itens, e tirar da seleção tira a linha. O resto (desconto, decomposição) segue igual. */}
                                                {isProduct && tableSections.find(sec => (allEmpTables.find(t => t.id === sec.tableId) as { type?: string } | undefined)?.type === 'PRODUCT')?.key === section.key && (
                                                    <SeletorDePrecificacoes
                                                        opcoes={opcoesDePrecificacao}
                                                        selecionadas={precificacoesNasLinhas}
                                                        onTrocar={(ids) => { void trocarPrecificacoes(ids) }}
                                                        atualizando={gravacaoDosProdutos.atualizando}
                                                        urlDaPrecificacao={(id) => `${ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}/${id}/precificacao`}
                                                    />
                                                )}
                                                {isMobile ? (
                                                    <div style={{ marginBottom: 8 }}>
                                                        {sectionItems.length === 0 ? (
                                                            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum item adicionado desta tabela" />
                                                        ) : (
                                                            sectionItems.map((item) => renderMobileItemCard(item))
                                                        )}
                                                    </div>
                                                ) : (
                                                    <Table columns={itemColumns} dataSource={sectionItems} rowKey="key" pagination={false} size="small"
                                                        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum item adicionado desta tabela" /> }}
                                                        style={{ marginBottom: 8 }}
                                                    />
                                                )}
                                                {/* Item 3 (Relatório 24/07): botão verde (área comercial) e
                                                    largura total do popup; rótulo alterna Produto/Serviço. */}
                                                <div style={{ marginTop: 4 }}>
                                                    {isProduct && (
                                                        <Button block type="primary" icon={<PlusOutlined />} onClick={() => handleAddProduct(section.tableId!)} style={{ background: '#16a34a', borderColor: '#16a34a' }}>
                                                            Adicionar Produto
                                                        </Button>
                                                    )}
                                                    {isService && (
                                                        <Button block type="primary" icon={<ToolOutlined />} onClick={() => handleAddService(section.tableId!)} style={{ background: '#16a34a', borderColor: '#16a34a' }}>
                                                            Adicionar Serviço
                                                        </Button>
                                                    )}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )
                            })}
                            {usedTableIds.filter(Boolean).length < allEmpTables.length && (
                                <Button type="dashed" icon={<PlusOutlined />} style={{ width: '100%', marginBottom: 8 }}
                                    onClick={() => setTableSections(prev => [...prev, {key: `ts-${Date.now()}`, tableId: null}])}>
                                    + Adicionar outra tabela
                                </Button>
                            )}
                        </div>
                    )}

                    {budgetItems.filter(i => i.isManual).length > 0 && (
                        <div style={{ marginBottom: 8 }}>
                            {isMobile ? (
                                budgetItems.filter(i => i.isManual).map((item) => renderMobileItemCard(item))
                            ) : (
                                <Table columns={itemColumns} dataSource={budgetItems.filter(i => i.isManual)} rowKey="key" pagination={false} size="small"
                                    locale={{ emptyText: null }}
                                />
                            )}
                        </div>
                    )}

                    <Space.Compact block style={{ marginTop: 4, display: 'flex', gap: 8 }}>
                        <Button type="dashed" onClick={handleAddManualItem} icon={<PlusOutlined />} style={{ flex: 1 }}
                            disabled={!selectedEmployeeId}>
                            Inserir produtos manuais / Repasse
                        </Button>
                    </Space.Compact>

                    {/* ══════════════════════════════════════════════════════════════════
                        R10 — SEÇÃO 3: FRETE, SEGURO E DESPESAS ACESSÓRIAS
                        A ORDEM É FUNCIONAL, NÃO ESTÉTICA. Esta seção vem DEPOIS dos produtos
                        e dos itens manuais, e ANTES do total geral: se o bloco de acréscimos
                        aparecesse antes da operação interna, o usuário entenderia — com razão —
                        que despesa fixa e financeira incidem sobre o frete. Não incidem.
                        ══════════════════════════════════════════════════════════════════ */}
                    <div style={{
                        marginTop: 16, padding: '12px 16px', background: 'rgba(148, 163, 184, 0.06)',
                        border: '1px solid rgba(148, 163, 184, 0.18)', borderRadius: 8,
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, color: '#cbd5e1', marginBottom: 4 }}>
                            <strong>Montante a carregar</strong>
                            <strong>{formatCurrency(budgetTotal)}</strong>
                        </div>
                        <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 12 }}>
                            Produtos precificados + itens manuais. É a base da cotação do frete, e ela é
                            fixada <strong>antes</strong> do gross-up — o frete não entra na própria base.
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: 12, color: '#94a3b8' }}>Frete</label>
                                <CurrencyInput min={0} value={docFreightValue ?? 0} onChange={(v) => setDocFreightValue(v ?? 0)} style={{ width: '100%' }} />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: 12, color: '#94a3b8' }}>Seguro</label>
                                <CurrencyInput min={0} value={docInsuranceValue ?? 0} onChange={(v) => setDocInsuranceValue(v ?? 0)} style={{ width: '100%' }} />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: 12, color: '#94a3b8' }}>Outras despesas acessórias</label>
                                <CurrencyInput min={0} value={docAccessoryValue ?? 0} onChange={(v) => setDocAccessoryValue(v ?? 0)} style={{ width: '100%' }} />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: 12, color: '#94a3b8' }}>
                                    Critério de rateio&nbsp;
                                    <Tooltip title="Como o valor cotado é repartido entre os itens. A parcela de cada item herda as alíquotas DELE — não se inventa alíquota para o frete. A parcela que cai em item manual é repasse puro, sem gross-up.">
                                        <InfoCircleOutlined style={{ color: '#64748b' }} />
                                    </Tooltip>
                                </label>
                                <Select
                                    value={docAllocationCriteria}
                                    onChange={(v) => setDocAllocationCriteria(v as AllocationCriteria)}
                                    style={{ width: '100%' }}
                                    options={[
                                        { value: 'VALOR', label: 'Por valor (padrão)' },
                                        { value: 'PESO', label: 'Por peso' },
                                        { value: 'VOLUME', label: 'Por volume' },
                                        { value: 'MANUAL', label: 'Manual' },
                                    ]}
                                />
                            </div>
                        </div>

                        {accessoriesAllocation && accessoriesAllocation.errors.length > 0 && (
                            <div style={{ marginTop: 10, fontSize: 12, color: '#fca5a5' }}>
                                {accessoriesAllocation.errors.map((e, i) => <div key={i}>⚠ {e}</div>)}
                            </div>
                        )}

                        {accessoriesAllocation && accessoriesAllocation.errors.length === 0 && accessoriesAllocation.totalOriginal > 0 && (
                            <div style={{ marginTop: 12, borderTop: '1px solid rgba(148, 163, 184, 0.18)', paddingTop: 10 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#94a3b8' }}>
                                    <span>Parcela rateada (congelada — não encolhe com desconto)</span>
                                    <span>{formatCurrency(accessoriesAllocation.totalAllocated)}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#cbd5e1', marginTop: 6 }}>
                                    <strong>Total dos acréscimos (com tributos)</strong>
                                    <strong>{formatCurrency(accessoriesAllocation.totalComTributos)}</strong>
                                </div>
                                <div style={{ fontSize: 11, color: '#64748b', marginTop: 6 }}>
                                    A parcela que cai em item manual é repasse puro: entra e sai pelo mesmo valor.
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Resumo do orçamento (ACIMA do campo de desconto): base, tributos por fora e total a cobrar.
                        Sem desconto: total a cobrar = base + tributos. Com desconto: ver bloco abaixo do campo. */}
                    {/* ORC-EDIT-013 (Relatório 24/07): código de cores cronológico do fluxo —
                        Total do Orçamento (valor bruto/1ª etapa) = AZUL. */}
                    <div style={{
                        marginTop: 16, padding: '12px 16px', background: 'rgba(59, 130, 246, 0.12)', border: '1px solid rgba(59, 130, 246, 0.3)', borderRadius: 8,
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 16, color: '#f1f5f9' }}>
                            <strong>Total do Orçamento:</strong>
                            <strong style={{ color: '#3b82f6', fontSize: 20 }}>{formatCurrency(budgetTotal)}</strong>
                        </div>
                        {totalPorForaExtraFull > 0 && (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
                                    <span>+ Tributos por fora (ICMS-ST / DIFAL / FCP / ICMS Compl.)</span>
                                    <span>{formatCurrency(totalPorForaExtraFull)}</span>
                                </div>
                                <div style={{ borderTop: '1px solid rgba(34, 197, 94, 0.25)', marginTop: 8, paddingTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <strong style={{ color: '#f1f5f9', fontSize: 14 }}>Total a cobrar:</strong>
                                    <strong style={{ color: '#4ade80', fontSize: 20 }}>{formatCurrency(totalACobrarFull)}</strong>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Desconto Global — ORC-EDIT-013: card "Modo" (define o desconto) = VERMELHO (redução). */}
                    <div style={{ marginTop: 8, padding: '12px 16px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span style={{ fontSize: 14, color: '#94a3b8', whiteSpace: 'nowrap' }}>Modo</span>
                                <Select
                                    value={discountMode}
                                    onChange={(v) => setDiscountMode(v as DiscountMode)}
                                    // PC-UI-ORCAMENTOS-DROPDOWN-MODO-002: largura suficiente para exibir a
                                    // opção completa (ex.: "Proporcional (Comissão + Lucro)") sem truncar.
                                    style={{ width: 300 }}
                                    options={[
                                        { value: 'PROPORTIONAL', label: 'Proporcional (Comissão + Lucro)' },
                                        { value: 'SELLER_REDUCTION', label: 'Congela Lucro (Vendedor absorve)' },
                                        { value: 'PROFIT_REDUCTION', label: 'Congela Comissão (Empresa absorve)' },
                                    ]}
                                />
                                <span style={{ fontSize: 14, color: '#94a3b8', whiteSpace: 'nowrap' }}>Desconto</span>
                                {/* Doc 28/07 (pendência 22/07): o campo de digitação do desconto fica SEMPRE
                                    ao lado do seletor %/R$ na mesma linha (nowrap evita a quebra no mobile). */}
                                {/* Doc 29/07 (item 1.3.1): o campo de digitação ocupa no máx. ~55% da linha
                                    (flex-basis + maxWidth), dando espaço ao seletor %/R$ para aparecer por completo. */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap', width: '100%' }}>
                                <Segmented
                                    size="small"
                                    value={discountInputMode}
                                    onChange={(v) => setDiscountInputMode(v as 'PERCENT' | 'AMOUNT')}
                                    style={{ flex: '0 0 auto' }}
                                    options={[
                                        { label: '%', value: 'PERCENT' },
                                        { label: 'R$', value: 'AMOUNT' },
                                    ]}
                                />
                                {discountInputMode === 'PERCENT' ? (
                                    <InputNumber
                                        min={0}
                                        /* ESPEC VII.2 — o campo ACEITA o valor digitado. O clamp
                                           (`max` + `Math.min`) saiu: cruzar o limite dispara a
                                           mensagem e o checkbox, não uma redução silenciosa. */
                                        max={100}
                                        step={0.5}
                                        precision={5}
                                        value={globalDiscountPercent}
                                        onChange={(v) => {
                                            setGlobalDiscountPercent(Math.max(0, Math.min(100, v ?? 0)))
                                        }}
                                        formatter={(v) => v != null ? String(v).replace('.', ',') : ''}
                                        parser={(v) => Number((v || '0').replace(',', '.'))}
                                        addonAfter="%"
                                        style={{ flex: '1 1 55%', width: '100%', maxWidth: 160, minWidth: 0 }}
                                    />
                                ) : (
                                    <CurrencyInput
                                        min={0}
                                        /* ESPEC VII.2 — aceita até o total; o limite não clampa. */
                                        max={totalACobrarFull > 0 ? totalACobrarFull : 0}
                                        value={totalACobrarFull * (globalDiscountPercent / 100)}
                                        onChange={(v) => {
                                            const amount = v || 0
                                            if (totalACobrarFull <= 0) { setGlobalDiscountPercent(0); return }
                                            const pct = (amount / totalACobrarFull) * 100
                                            setGlobalDiscountPercent(Math.max(0, Math.min(100, pct)))
                                        }}
                                        style={{ flex: '1 1 55%', width: '100%', maxWidth: 180, minWidth: 0 }}
                                    />
                                )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ═══ ESPEC PARTE VII.2 — OS TRÊS ESTADOS ═══════════════════════════════
                        O bloco é UM componente para as três telas: ele nasceu copiado três
                        vezes e a terceira cópia já saiu sem o parágrafo do modo da VII.5
                        (`copia-divergente.md`). Ver `autorizacao-do-desconto.component.tsx`. */}
                    <AutorizacaoDoDesconto
                        estado={estadoDoDescontoVII}
                        descontoFracao={globalDiscountPercent / 100}
                        limiteFracao={limitePctVII == null ? null : limitePctVII / 100}
                        limiteIncompleto={limiteIncompletoVII}
                        /*
                          >>> O DESCOBERTO VEM DA DECOMPOSIÇÃO, NÃO DO MOTOR <<<
                          Decisão do dono do produto, 13/10/2026: UM NÚMERO SÓ NA TELA.

                          Antes, o aviso lia `descoberto_autorizado` do motor e o card lia a
                          decomposição — R$ 1.093,16 contra R$ 618,13 no mesmo documento. A
                          decomposição é a fonte única do card desde o `1934dbb`, é a única
                          que FECHA o próprio DRE, e é ela que corrige o que a etapa 16 não
                          corrige: a ordem das deduções da R19, o CMV do item e a escala do
                          PIS/COFINS.

                          Ausente a decomposição, cai em 0 — e aí o bloco do descoberto não
                          aparece, porque a condição é `> 0,005`.
                        */
                        descoberto={decomposition?.result?.descobertoAutorizado ?? 0}
                        modo={discountMode as ModoDeAbsorcao}
                        nomeDoDocumento="esta venda"
                        autorizado={descontoAutorizadoVII}
                        onAutorizadoChange={setDescontoAutorizadoVII}
                    />

                    {/* ABAIXO do campo de desconto: resultado com desconto. Se houver tributos por fora,
                        mostra o total a cobrar já com o desconto aplicado.
                        EPIC-POR-FORA-V2 R1: total a cobrar inclui tributos por fora (doc v4 Tab. 30/36). */}
                    {globalDiscountPercent > 0 && (
                        /* ORC-EDIT-013: "Total a cobrar" (valor final pós-desconto) = VERDE. */
                        <div style={{ marginTop: 8, padding: '12px 16px', background: 'rgba(34, 197, 94, 0.12)', border: '1px solid rgba(34, 197, 94, 0.3)', borderRadius: 8 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <strong style={{ color: '#f1f5f9', fontSize: 14 }}>Total a cobrar:</strong>
                                <strong style={{ color: '#4ade80', fontSize: 20 }}>{formatCurrency(budgetTotalACobrar)}</strong>
                            </div>
                        </div>
                    )}

                    {/* MRM R5: aviso orientativo quando margem residual zera/negativa */}
                    {mrmConfig.enabled && globalDiscountPercent > 0 && (commissionAmount + profitAmount) <= 0 && (
                        <div style={{ marginTop: 8, padding: '12px 16px', background: 'rgba(234, 179, 8, 0.10)', border: '1px solid rgba(234, 179, 8, 0.35)', borderRadius: 8 }}>
                            <div style={{ color: '#facc15', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>⚠ Margem residual não-positiva</div>
                            <div style={{ color: '#fde68a', fontSize: 12 }}>{MRM_ERROR_RRO_NON_POSITIVE}</div>
                        </div>
                    )}

                    {/* Distribuição do resultado — semântica oficial RR (PDF GPT + DOCX Claude, 20/05/2026)
                        Bloco aparece também SEM desconto (Q7): exibe apenas % original.
                        Em MEI/SN, hidesProfitTaxes oculta IRPJ/CSLL automaticamente.
                        S9: configWarning alerta quando CP+DOP+MOD = 0 (RRO degradado). */}
                    {/* A TABELA POR PRODUTO NÃO FICA NA TELA — ela é o formato do PDF.
                        A tela mantém a decomposição em ETAPAS, no mesmo lugar e com o mesmo
                        acionamento de sempre; o `decomposition` montado acima viaja no
                        `pdfMeta` e é o que o botão imprime. São duas LEITURAS do mesmo
                        cálculo, e não duas contas — que é o que `copia-divergente.md` proíbe. */}

                    {budgetTotal > 0 && (
                        <ResidualDistributionBlock
                            distribution={residualExibido}
                            regimeGuardActive={epicV5DisplayData.regimeGuardActive}
                            discountMode={discountMode}
                            footerNote={decomposition?.result ? NOTA_DA_DECOMPOSICAO : undefined}
                        />
                    )}

                    {/* S14 — DRE Consolidada (R3=B: adicional, R7=B: universal) */}
                    {budgetTotal > 0 && (decomposition?.avisos ?? []).map((aviso) => (
                        <Alert key={aviso} type="warning" showIcon style={{ marginBottom: 8 }} data-aviso-da-decupagem="" message={aviso} />
                    ))}
                    {budgetTotal > 0 && (
                        <ConsolidatedDREBlock
                            /* R19 — a cascata expande da etapa 12 em diante com as linhas da
                               decomposição: uma por dedução, e a MESMA que o PDF imprime. */
                            decomposition={decomposition?.result ?? null}
                            itemLabels={decomposition?.labels ?? []}
                            dre={consolidatedDRE}
                            cascadeTrace={epicV5DisplayData.cascadeTrace}
                            pesoOpInterna={epicV5DisplayData.pesoOpInterna}
                            ancoraInterna={epicV5DisplayData.ancoraInterna}
                            /* Doc PO 31/07 (item 15): a hierarquia da Etapa 11 (abater produto manual →
                               despesas acessórias → Restante distribuível) vale SEMPRE, com ou sem desconto. */
                            totalACobrarComDesconto={budgetTotalACobrar > 0 ? budgetTotalACobrar : null}
                            manualTotal={manualTotal}
                            despAcessoriasTotal={despAcessoriasTotal}
                            pdfMeta={{
                                budgetId: editingBudgetId,
                                customerName: selectedCustomer?.name ?? null,
                                // O TOTAL GERAL vem da DECOMPOSIÇÃO quando ela existe (R10:
                                // produtos + manuais + acréscimos). `budgetTotal` soma
                                // `unit_price × quantity` e IGNORA os acréscimos, que vivem
                                // no documento e são rateados — medido no ORC-5487:
                                // R$ 44.134,58 no cabeçalho contra R$ 45.434,58 na tabela,
                                // os R$ 1.300,00 de frete e seguro. Duas contas para o mesmo
                                // número é `copia-divergente.md`; sem decomposição não há
                                // tabela com que divergir, e `budgetTotal` é o único número.
                                totalValue: decomposition ? decomposition.result.totalGeral : budgetTotal,
                                totalACobrar: globalDiscountPercent > 0 ? budgetTotalACobrar : budgetTotal,
                                discountPercent: globalDiscountPercent,
                                discountMode,
                                // A MESMA decomposição que a tela exibe acima — nos dois
                                // lugares, de uma fonte só.
                                decomposition: decomposition
                                    ? { decomposition: decomposition.result, itemLabels: decomposition.labels }
                                    : null,
                            }}
                        />
                    )}

                    {/* 23/12/2026 (dono do produto): o CLIENTE vem logo ACIMA das formas de pagamento. A tela começa pelo vendedor, que puxa a tabela e as
                        precificações dele; o cliente é o último dado antes de fechar o pagamento (e já vem carregado das precificações escolhidas). */}
                    {/* ORC-EDIT-017 (Relatório 24/07): mesma simplificação da seção Vendedor —
                        rótulo "Cliente" direto no seletor de origem, sem Divider redundante. */}
                    {/* 23/12/2026 (dono do produto): "um respiro confortável de margem entre essa decupagem e o nome do cliente" — o espaço antes do Cliente.
                        24/12/2026 (dono do produto): "o cliente cadastrado e o nome, eles fiquem ao lado do cliente cadastrado" — a origem e o nome numa linha. */}
                    <Row gutter={16} align="top" data-linha-do-cliente="" style={{ marginTop: 32 }}>
                    <Col xs={24} md={8}>
                    <Form.Item label="Cliente" style={{ marginBottom: 8 }}>
                        <Select
                            value={customerMode}
                            onChange={(v: 'existing' | 'manual') => {
                                setCustomerMode(v)
                                if (v === 'existing') {
                                    form.setFieldsValue({ manual_customer_name: undefined, manual_customer_phone: undefined })
                                } else {
                                    form.setFieldsValue({ customer_id: undefined })
                                }
                            }}
                            style={{ width: '100%' }}
                        >
                            <Select.Option value="existing">Cliente cadastrado</Select.Option>
                            <Select.Option value="manual">Preencher manualmente</Select.Option>
                        </Select>
                    </Form.Item>
                    </Col>

                    {customerMode === 'existing' && (
                        <Col xs={24} md={16}>
                        <Form.Item
                            name="customer_id"
                            label="Cliente (cadastrado)"
                            rules={[{ required: true, message: 'Selecione o cliente' }]}
                        >
                            <Select placeholder="Selecione o cliente" showSearch optionFilterProp="children" allowClear>
                                {customers.map(c => (<Select.Option key={c.id} value={c.id}>{c.name}</Select.Option>))}
                                {/* O cliente vindo por `?cliente=` que não está na lista ativa.
                                    Sem esta opção o campo ficaria VAZIO com um valor dentro. */}
                                {clienteForaDaLista && (
                                    <Select.Option key={clienteForaDaLista.id} value={clienteForaDaLista.id}>
                                        {clienteForaDaLista.name}
                                    </Select.Option>
                                )}
                            </Select>
                        </Form.Item>
                        </Col>
                    )}

                    {customerMode === 'manual' && (
                        <>
                            <Col xs={24} md={10}>
                            <Form.Item
                                name="manual_customer_name"
                                label="Nome do cliente (manual)"
                                rules={[{ required: true, message: 'Informe o nome do cliente' }]}
                            >
                                <Input placeholder="Digite o nome do cliente, caso não esteja cadastrado" />
                            </Form.Item>
                            </Col>

                            <Col xs={24} md={6}>
                            <Form.Item
                                name="manual_customer_phone"
                                label="Telefone do cliente (manual)"
                                rules={phoneRules('Informe o telefone do cliente')}
                            >
                                <Input
                                    placeholder="(00) 00000-0000"
                                    maxLength={MAX_PHONE_MASKED_LENGTH}
                                    onChange={(e) => form.setFieldsValue({ manual_customer_phone: phoneMask(e.target.value) })}
                                />
                            </Form.Item>
                            </Col>
                        </>
                    )}
                    </Row>
                    {/* cadastro fiscal para emitir (29/12/2026): o mesmo bloco da ficha do cliente, opcional aqui (o que faltar é pendência na nota) */}
                    {customerMode === 'manual' && (
                        <Collapse size="small" style={{ marginBottom: 12 }} items={[{ key: 'fiscal', label: 'Dados para a nota fiscal (opcional): CPF/CNPJ, indicador de IE, endereço com IBGE', forceRender: true,
                            children: <BlocoFiscalDoCliente prefixo={['manual_customer_fiscal']} campoDoNome="manual_customer_name" comDocumento /> }]} />
                    )}

                    {/* 24/12/2026 (dono do produto): "o método de pagamento e o orçamento válido também devem ficar na mesma linha. O orçamento válido à
                        borda direita." E no mesmo dia, depois: "Dentro de orçamentos, nós temos orçamento válido. Nós vamos remover ele e vamos colocar
                        naquele local o previsão de entrega." O "válido até" saiu da tela (a coluna `expiration_date` fica no banco, sem gravação nova:
                        o PDF e a mensagem do WhatsApp continuam lendo a dos orçamentos de antes); a previsão de entrega, obrigatória, ocupa o lugar dele. */}
                    <Row gutter={16} justify="space-between" align="top" data-linha-do-pagamento="" style={{ marginTop: 16 }}>
                    <Col xs={24} md={12}>
                    {/* "fazer a definição primeiro do formato de pagamento, se é dinheiro, se é cartão, se é boleto, e depois [...] parcelamento" */}
                    <Form.Item name="payment_method" label="Formato de pagamento">
                        <Select
                            allowClear
                            placeholder="Selecione (opcional)"
                            options={PAYMENT_METHODS}
                            onChange={(formato?: string) => {
                                setBudgetFormWithEntry(false)
                                setBudgetFormQuantidade(1)
                                setBudgetFormCustomInstallments(modoDoFormato(formato) === 'PARCELAS' ? linhasGeradas(budgetTotalACobrar, 1, false) : [{ date: null, amount: 0 }])
                            }}
                        />
                    </Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                    {/* "abaixo deles, acima da observação, nós vamos ter ali mais uma forma de previsão de entrega, que também deve ter o asterisco de
                        obrigatório preencher. Essa data ela vai ser inserida posteriormente numa seção chamada PCP". */}
                    <Form.Item name="delivery_forecast" label="Previsão de entrega" rules={[{ required: true, message: 'Informe a previsão de entrega' }]}>
                        <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
                    </Form.Item>
                    </Col>
                    <Col xs={24} md={5}>
                    {/* 25/12/2026 (dono do produto): "a coluna da INSTALAÇÃO: a quantidade de dias que levará para finalizar aquela obra". Opcional:
                        vazio grava nulo (não informado), e a coluna Instalação dos Pedidos fica vazia. */}
                    <Form.Item name="dias_instalacao" label="Instalação (dias)" data-campo-instalacao="">
                        <InputNumber style={{ width: '100%' }} min={DIAS_DE_INSTALACAO_MIN} max={DIAS_DE_INSTALACAO_MAX} precision={0} placeholder="opcional" />
                    </Form.Item>
                    </Col>
                    </Row>

                    <Form.Item noStyle shouldUpdate={(prev, curr) => prev.payment_method !== curr.payment_method}>
                        {({ getFieldValue }) => (
                            <ParcelamentoDoOrcamento
                                formato={getFieldValue('payment_method')}
                                comEntrada={budgetFormWithEntry}
                                onComEntradaChange={setBudgetFormWithEntry}
                                quantidade={budgetFormQuantidade}
                                onQuantidadeChange={setBudgetFormQuantidade}
                                rows={budgetFormCustomInstallments}
                                onRowsChange={setBudgetFormCustomInstallments}
                                total={budgetTotalACobrar}
                            />
                        )}
                    </Form.Item>

                    <Form.Item name="notes" label="Observação">
                        <Input.TextArea rows={3} placeholder="Condições, prazos de entrega..." />
                    </Form.Item>

                    {/* Doc 28/07: botão "Enviar para Vendas" ao FINAL do formulário (após Observação),
                        permitindo pular etapas e enviar direto para a confirmação de Vendas. Os botões
                        "Salvar alterações"/"Cancelar" do topo permanecem como estão. O registro cai na
                        seção de confirmação de Vendas (status "Aguardando pagamento") — só vira venda de
                        fato após a efetivação do recebimento pelo Financeiro. */}
                    {editingBudgetId && (
                        <Popconfirm
                            title="Enviar para Vendas?"
                            description="O orçamento vai direto para a confirmação de Vendas (Aguardando pagamento), pendente da efetivação do recebimento pelo Financeiro."
                            okText="Enviar"
                            cancelText="Cancelar"
                            onConfirm={async () => {
                                await handleSendToSales({ id: editingBudgetId })
                                setDrawerOpen(false); setEditingBudgetId(null); form.resetFields(); setBudgetItems([])
                            }}
                        >
                            <Button block type="primary" icon={<ShoppingCartOutlined />} style={{ background: '#12B76A', borderColor: '#12B76A', marginTop: 8 }}>
                                Enviar para Vendas
                            </Button>
                        </Popconfirm>
                    )}
                </Form>
            </Drawer>

            {/* ── Drawer: Detalhes do Orçamento ── */}
            <Drawer
                title={`Orçamento ORC-${selectedBudget?.id?.substring(0, 4).toUpperCase() || ''}`}
                width={500}
                open={detailDrawerOpen}
                onClose={() => setDetailDrawerOpen(false)}
            >
                {selectedBudget && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div style={{ padding: 16, background: 'var(--color-neutral-50)', borderRadius: 8 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Dados do orçamento</div>
                            <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
                                <div><span style={{ color: 'var(--color-neutral-500)' }}>Cliente:</span> <strong>{selectedBudget.customer?.name || 'Sem cliente'}</strong></div>
                                {selectedBudget.employee && <div><span style={{ color: 'var(--color-neutral-500)' }}>Funcionário:</span> {selectedBudget.employee.name}</div>}
                                <div><span style={{ color: 'var(--color-neutral-500)' }}>Data:</span> {new Date(selectedBudget.created_at).toLocaleDateString('pt-BR')}</div>
                                {/* 24/12/2026: a previsão de entrega no lugar do "válido até"; a validade só aparece nos orçamentos de antes, que a têm */}
                                {selectedBudget.delivery_forecast && <div><span style={{ color: 'var(--color-neutral-500)' }}>Previsão de entrega:</span> {dayjs(selectedBudget.delivery_forecast).format('DD/MM/YYYY')}</div>}
                                {selectedBudget.expiration_date && <div><span style={{ color: 'var(--color-neutral-500)' }}>Validade:</span> {new Date(selectedBudget.expiration_date).toLocaleDateString('pt-BR')}</div>}
                                {/* EPIC-POR-FORA-V2 R1: quando há tributos por fora (ICMS-ST/DIFAL/FCP/ICMS Compl.),
                                    exibe "Total do orçamento" (base = total_value), os tributos por fora e, ao final,
                                    o "Total a cobrar" (base + tributos). Doutrina: icms-st-difal.ts computeTotalACobrar.
                                    Valores DERIVADOS já persistidos (não contaminam total_value/RRO). Sem tributos por
                                    fora, exibe só o "Valor" como antes. */}
                                {(() => {
                                    const sb = selectedBudget as any
                                    const baseValue = Number(selectedBudget.total_value || 0)
                                    const trforaTotal =
                                        (Number(sb.icms_st_value) || 0) +
                                        (Number(sb.difal_value) || 0) +
                                        (Number(sb.fcp_value) || 0) +
                                        (Number(sb.icms_compl_value) || 0)
                                    if (trforaTotal <= 0) {
                                        return (
                                            <div><span style={{ color: 'var(--color-neutral-500)' }}>Valor:</span> <strong style={{ fontSize: 18, color: '#12B76A' }}>{formatCurrency(baseValue)}</strong></div>
                                        )
                                    }
                                    const totalACobrar = computeTotalACobrar({
                                        total_value: baseValue,
                                        icms_st_value: Number(sb.icms_st_value) || 0,
                                        difal_value: Number(sb.difal_value) || 0,
                                        fcp_value: Number(sb.fcp_value) || 0,
                                        icms_compl_value: Number(sb.icms_compl_value) || 0,
                                    })
                                    return (
                                        <div style={{ padding: '10px 12px', background: 'rgba(34, 197, 94, 0.08)', border: '1px solid rgba(34, 197, 94, 0.25)', borderRadius: 8 }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <strong style={{ fontSize: 14 }}>Total do orçamento:</strong>
                                                <strong style={{ fontSize: 18, color: '#12B76A' }}>{formatCurrency(baseValue)}</strong>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: 'var(--color-neutral-500)', marginTop: 6 }}>
                                                <span>+ Tributos por fora (ICMS-ST / DIFAL / FCP / ICMS Compl.)</span>
                                                <span>{formatCurrency(trforaTotal)}</span>
                                            </div>
                                            <div style={{ borderTop: '1px solid rgba(34, 197, 94, 0.25)', marginTop: 8, paddingTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <strong style={{ fontSize: 14 }}>Total a cobrar:</strong>
                                                <strong style={{ fontSize: 18, color: '#12B76A' }}>{formatCurrency(totalACobrar)}</strong>
                                            </div>
                                        </div>
                                    )
                                })()}
                                {selectedBudget.payment_method && (
                                    <div><span style={{ color: 'var(--color-neutral-500)' }}>Pagamento:</span> <Tag color="green">{PAYMENT_METHODS.find(p => p.value === selectedBudget.payment_method)?.label || selectedBudget.payment_method}</Tag>
                                        {selectedBudget.installments > 1 && <Tag>{selectedBudget.installments}x</Tag>}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Itens do orçamento */}
                        <div style={{ padding: 16, background: 'var(--color-neutral-50)', borderRadius: 8 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Produtos</div>
                            {detailItems.length > 0 ? detailItems.map((item: any, idx: number) => (
                                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 13 }}>
                                    <span>{item.products?.name || item.manual_description || 'Item'} × {item.quantity}</span>
                                    <strong>{formatCurrency(item.unit_price * item.quantity - (item.discount || 0))}</strong>
                                </div>
                            )) : <span style={{ fontSize: 13, color: '#64748b' }}>Nenhum item no orçamento</span>}
                        </div>

                        {/* Indicador do status */}
                        <div style={{ padding: 16, background: 'var(--color-neutral-50)', borderRadius: 8 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Status</div>
                            <Steps
                                direction="vertical"
                                size="small"
                                current={Math.max(0, statusConfig[selectedBudget.status]?.stage ?? 0)}
                                items={[
                                    { title: 'Rascunho', description: 'Orçamento criado' },
                                    { title: 'Enviado', description: 'Enviado ao cliente' },
                                    // Doc 29/07 (item 1.2.6): "Pago" → "Lançado" (registro apenas lançado, aguardando recebimento).
                                    { title: 'Lançado', description: 'Lançado em Vendas' },
                                ]}
                            />
                        </div>

                        {/* Botão WhatsApp */}
                        {waConnected && selectedBudget.customer && (selectedBudget.customer.whatsapp_phone || selectedBudget.customer.phone) && (
                            <Button
                                type="primary"
                                icon={<WhatsAppOutlined />}
                                loading={sendingWaId === selectedBudget?.id}
                                disabled={waThrottleSecondsLeft > 0}
                                onClick={() => handleSendWhatsApp(selectedBudget)}
                                style={{ background: '#25D366', borderColor: '#25D366', width: '100%', marginBottom: 8, height: 40, fontWeight: 600 }}
                            >
                                {waThrottleSecondsLeft > 0 ? `⏱ Aguarde ${waThrottleSecondsLeft}s para enviar` : '📲 Enviar Orçamento via WhatsApp'}
                            </Button>
                        )}

                        {!waConnected && selectedBudget.customer && (
                            <div style={{ padding: '8px 12px', background: '#FFF7E6', border: '1px solid #FFD591', borderRadius: 8, fontSize: 12, color: '#AD6800', marginBottom: 8 }}>
                                ⚠️ WhatsApp não conectado. Vá em <strong>Conectividade</strong> para conectar via QR Code.
                            </div>
                        )}

                        {waConnected && selectedBudget.customer && !selectedBudget.customer.whatsapp_phone && !selectedBudget.customer.phone && (
                            <div style={{ padding: '8px 12px', background: '#FFF7E6', border: '1px solid #FFD591', borderRadius: 8, fontSize: 12, color: '#AD6800', marginBottom: 8 }}>
                                ⚠️ Cliente sem número de telefone cadastrado. Edite o cliente para adicionar.
                            </div>
                        )}

                        {/* Doc 28/07: este popup de detalhe serve APENAS para visualizar o
                            orçamento e enviá-lo (ex.: WhatsApp, botão acima). Removidos os botões
                            "Finalizar Pagamento" (recebimento é responsabilidade de Vendas) e
                            "Recusar" (o X no topo já permite sair da tela), além de "Enviar para
                            vendas"/"Avançar Etapa" — o avanço de etapa acontece pelos botões do
                            card e pelo formulário de Editar Orçamento. */}
                    </div>
                )}
            </Drawer>

            {/* ── Modal: Finalizar Pagamento ── */}
            <Modal
                title="💳 Finalizar Pagamento"
                open={paymentModalOpen}
                onCancel={() => { setPaymentModalOpen(false); setAttachFile(null); setAttachDesc(''); setCustomInstallments([{ date: null, amount: 0 }]); setInstallmentPreset('customizado') }}
                onOk={handleFinalizeBudget}
                okText="Confirmar Pagamento"
                width={420}
            >
                <Form form={paymentForm} layout="vertical">
                    <div style={{ padding: '12px 16px', background: '#0a1628', borderRadius: 8, marginBottom: 16, textAlign: 'center' }}>
                        <div style={{ fontSize: 13, color: '#94a3b8' }}>Valor total</div>
                        <div style={{ fontSize: 24, fontWeight: 700, color: '#12B76A' }}>{formatCurrency(Number(selectedBudget?.total_value || 0))}</div>
                    </div>

                    <Form.Item name="payment_method" label="Forma de pagamento" rules={[{ required: true, message: 'Selecione' }]}>
                        <Select placeholder="Como foi pago?">
                            {PAYMENT_METHODS.map(p => (<Select.Option key={p.value} value={p.value}>{p.label}</Select.Option>))}
                        </Select>
                    </Form.Item>

                    <Form.Item
                        noStyle
                        shouldUpdate={(prev, curr) => prev.payment_method !== curr.payment_method}
                    >
                        {({ getFieldValue }) =>
                            getFieldValue('payment_method') === 'CARTAO_CREDITO' ? (
                                <Form.Item name="installments" label="Parcelas" initialValue={1}>
                                    <Select>
                                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => (
                                            <Select.Option key={n} value={n}>
                                                {n}x de {formatCurrency(getBudgetTotalACobrar(selectedBudget) / n)}
                                            </Select.Option>
                                        ))}
                                    </Select>
                                </Form.Item>
                            ) : null
                        }
                    </Form.Item>

                    <Form.Item noStyle shouldUpdate={(prev, curr) => prev.payment_method !== curr.payment_method}>
                        {({ getFieldValue }) => {
                            const pm = getFieldValue('payment_method')
                            // as parcelas do orçamento aparecem para editar quando a efetivação vai lançá-las (`efetivacaoDasParcelas`)
                            if (efetivacaoDasParcelas(pm, customInstallments.filter(r => r.date && r.amount > 0).length) === 'NAO') return null
                            return (
                                <PaymentWithInstallments
                                    preset={installmentPreset}
                                    onPresetChange={setInstallmentPreset}
                                    rows={customInstallments}
                                    onRowsChange={setCustomInstallments}
                                    total={getBudgetTotalACobrar(selectedBudget)}
                                    paymentMethod={pm}
                                />
                            )
                        }}
                    </Form.Item>

                    <div style={{ padding: 12, background: '#0a1628', borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)', marginBottom: 16 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                            <PaperClipOutlined style={{ marginRight: 4 }} /> Anexar comprovante (opcional)
                        </div>
                        <Upload
                            beforeUpload={(file: File) => {
                                if (file.size > 10 * 1024 * 1024) {
                                    message.error('Arquivo excede 10 MB')
                                    return Upload.LIST_IGNORE
                                }
                                setAttachFile(file)
                                return false
                            }}
                            onRemove={() => { setAttachFile(null); setAttachDesc('') }}
                            accept=".pdf,.jpg,.jpeg,.png"
                            maxCount={1}
                            fileList={attachFile ? [{ uid: '-1', name: attachFile.name, status: 'done' as const }] : []}
                        >
                            <Button icon={<UploadOutlined />} size="small">Selecionar arquivo</Button>
                        </Upload>
                        {attachFile && (
                            <Input
                                placeholder="Descrição do anexo (obrigatório)"
                                value={attachDesc}
                                onChange={(e) => setAttachDesc(e.target.value)}
                                style={{ marginTop: 8 }}
                            />
                        )}
                    </div>

                    <div style={{
                        background: 'rgba(34, 197, 94, 0.1)', border: '1px solid #86efac', borderRadius: 8,
                        padding: '10px 14px', fontSize: 12, color: '#e2e8f0',
                    }}>
                        <CheckCircleOutlined style={{ color: '#22C55E', marginRight: 6 }} />
                        <strong>Ao confirmar:</strong>
                        <ul style={{ margin: '6px 0 0 16px', paddingLeft: 0 }}>
                            <li>✅ Orçamento marcado como PAGO</li>
                            <li>📋 Venda criada automaticamente</li>
                            <li>📤 Produtos descontados do estoque</li>
                            <li>💰 Receita lançada no fluxo de caixa</li>
                        </ul>
                    </div>
                </Form>
            </Modal>
            {/* ── Drawer: Ver produtos em orçamentos ── */}
            <Drawer
                title="Produtos em Orçamentos"
                width={800}
                open={prodBudgetDrawerOpen}
                onClose={() => { setProdBudgetDrawerOpen(false); setPbFilterTable(undefined); setPbFilterProduct(undefined); setPbFilterCustomer(undefined); setPbFilterEmployee(undefined); setPbTableProducts([]) }}
                extra={
                    <Button
                        icon={<FilePdfOutlined />}
                        onClick={async () => {
                            try {
                                const headers = ['Orçamento', 'Cliente', 'Funcionário', 'Produtos', 'Qtd. Total']
                                const totalQty = pbFilteredRows.reduce((s, r) => s + r.matchItems.reduce((q, i) => q + i.quantity, 0), 0)
                                const rows: (string | number)[][] = pbFilteredRows.map(r => [
                                    r.budgetNum,
                                    r.customerName,
                                    r.employeeName,
                                    r.matchItems.map(i => `${i.productName} (${i.quantity}x)`).join('; '),
                                    r.matchItems.reduce((s, i) => s + i.quantity, 0),
                                ])
                                rows.push(['', '', '', 'TOTAL', totalQty])
                                const { exportTableToPdf } = await import('@/utils/export-generic-pdf')
                                exportTableToPdf({
                                    title: 'Produtos em Orçamentos',
                                    subtitle: `Total de itens: ${pbTotalQty}`,
                                    headers,
                                    rows,
                                    filename: 'produtos-em-orcamentos.pdf',
                                    orientation: 'landscape',
                                    kpis: [
                                        { label: 'Orçamentos', value: String(pbFilteredRows.length) },
                                        { label: 'Quantidade Total', value: String(totalQty) },
                                    ],
                                    highlightLastRow: true,
                                })
                            } catch (err: any) {
                                console.error('Erro ao exportar PDF Orçamentos', err)
                                messageApi.error('Erro ao exportar PDF: ' + (err?.message || 'Erro desconhecido'))
                            }
                        }}
                    >
                        Exportar PDF
                    </Button>
                }
            >
                {/* Filters */}
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
                    <Select
                        allowClear
                        placeholder="Tabela"
                        style={{ minWidth: 180 }}
                        value={pbFilterTable}
                        onChange={handlePbTableChange}
                        options={commissionTables.map(t => ({ value: t.id, label: t.name }))}
                    />
                    <Select
                        allowClear
                        placeholder="Produto"
                        style={{ minWidth: 200 }}
                        value={pbFilterProduct}
                        onChange={v => setPbFilterProduct(v)}
                        disabled={!pbFilterTable}
                        options={pbTableProducts.map(p => ({ value: p.id, label: p.name }))}
                        showSearch
                        filterOption={(input, opt) => (opt?.label as string || '').toLowerCase().includes(input.toLowerCase())}
                    />
                    <Select
                        allowClear
                        placeholder="Cliente"
                        style={{ minWidth: 180 }}
                        value={pbFilterCustomer}
                        onChange={v => setPbFilterCustomer(v)}
                        options={customers.map((c: any) => ({ value: c.id, label: c.name }))}
                        showSearch
                        filterOption={(input, opt) => (opt?.label as string || '').toLowerCase().includes(input.toLowerCase())}
                    />
                    <Select
                        allowClear
                        placeholder="Funcionário"
                        style={{ minWidth: 180 }}
                        value={pbFilterEmployee}
                        onChange={v => setPbFilterEmployee(v)}
                        options={employees.map((e: any) => ({ value: e.id, label: e.name }))}
                        showSearch
                        filterOption={(input, opt) => (opt?.label as string || '').toLowerCase().includes(input.toLowerCase())}
                    />
                </div>

                {/* Counter */}
                {pbFilterProduct && (
                    <div style={{ marginBottom: 16, padding: '10px 16px', background: 'rgba(124, 58, 237, 0.1)', border: '1px solid rgba(124,58,237,0.3)', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ShoppingCartOutlined style={{ color: '#7c3aed' }} />
                        <span style={{ fontWeight: 600 }}>
                            Total do produto selecionado: {pbTotalQty} unidade{pbTotalQty !== 1 ? 's' : ''}
                        </span>
                    </div>
                )}

                {/* Table */}
                <Table
                    loading={prodBudgetLoading}
                    dataSource={pbFilteredRows}
                    rowKey="budgetId"
                    size="small"
                    pagination={{ pageSize: PAGE_SIZE, showTotal: (t) => `${t} orçamentos` }}
                    columns={[
                        {
                            title: 'Orçamento',
                            dataIndex: 'budgetNum',
                            width: 110,
                            render: (v: string) => <Tag>{v}</Tag>,
                        },
                        {
                            title: 'Cliente',
                            dataIndex: 'customerName',
                            width: 160,
                        },
                        {
                            title: 'Funcionário',
                            dataIndex: 'employeeName',
                            width: 160,
                        },
                        {
                            title: 'Produtos / Quantidades',
                            render: (_: any, row: any) => (
                                <div>
                                    {row.matchItems.map((item: any, idx: number) => (
                                        <div key={idx} style={{ fontSize: 12, lineHeight: '20px' }}>
                                            <span style={{ color: '#94a3b8', marginRight: 4 }}>{item.quantity}×</span>
                                            {item.productName}
                                        </div>
                                    ))}
                                </div>
                            ),
                        },
                        {
                            title: 'Qtd.',
                            width: 70,
                            align: 'right' as const,
                            render: (_: any, row: any) => row.matchItems.reduce((s: number, i: any) => s + i.quantity, 0),
                        },
                    ]}
                    summary={() => (
                        <Table.Summary.Row>
                            <Table.Summary.Cell index={0} colSpan={4} align="right">
                                <strong>Total geral</strong>
                            </Table.Summary.Cell>
                            <Table.Summary.Cell index={4} align="right">
                                <strong>{pbTotalQty}</strong>
                            </Table.Summary.Cell>
                        </Table.Summary.Row>
                    )}
                />
            </Drawer>
        </Layout>
    )
}

export default Budgets
