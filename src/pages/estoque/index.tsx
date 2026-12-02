import React, { useState, useEffect, useMemo } from 'react'
import { Button, Drawer, Dropdown, Form, Input, Space, Spin, Table, Tag, Tabs, message, InputNumber, Empty, Checkbox, Radio, Tooltip, Popconfirm } from 'antd'
import { Select } from '@/components/ui/app-select.component'
import type { ColumnsType } from 'antd/es/table'
import { Layout } from '@/components/layout/layout.component'
import { PAGE_TITLES } from '@/constants/page-titles'
import { CardKPI } from '@/components/ui/card-kpi.component'
import { supabase } from '@/supabase/client'
import { getCurrentUserId } from '@/utils/get-tenant-id'
import type { StockRecord } from '@/supabase/types'
import { useStock, useItems, useProducts } from '@/hooks/use-data.hooks'
import { useAuth } from '@/hooks/use-auth.hook'
import {
    DatabaseOutlined,
    WarningOutlined,
    DollarOutlined,
    SwapOutlined,
    SearchOutlined,
    InboxOutlined,
    ShoppingOutlined,
    CustomerServiceOutlined,
    DeleteOutlined,
    MoreOutlined,
    PlusOutlined,
    AppstoreOutlined,
    BuildOutlined,
} from '@ant-design/icons'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { useDevice } from '@/contexts/device.context'
import { formatBRL } from '@/utils/formatters'
import { PAGE_SIZE } from '@/constants/pagination'
import { ACTIVE_OR_NULL_FILTER } from '@/utils/active-record-filter'
/*
  §3 — O COMPONENTE É IMPORTADO DE `page-parts/items/`, E NÃO MOVIDO DE PASTA.

  O nome da pasta descreve de onde ele veio, não quem pode usá-lo. Movê-lo para
  `page-parts/estoque/` geraria um diff grande, quebraria o histórico do arquivo e não
  mudaria nada em execução.
*/
import { RenewQuantityForm, type ItemOption } from '@/page-parts/items/renew-quantity-form.component'
import { renovarQuantidade, linhasDoRelatorioDeQuantidades } from '@/utils/renovar-quantidade'
/*
  §2 — O MESMO formulário e a MESMA gravação da tela de Itens. Dois formulários para o mesmo
  cadastro divergiriam na primeira mudança fiscal, e aqui elas acontecem toda semana.
*/
import { NewItemForm } from '@/page-parts/items/new-item-form.component'
import { gravarItem } from '@/utils/gravar-item'
/*
  Materiais e Produtos (dono do produto, 02/12/2026): duas abas novas, só leitura nesta etapa. Ficam numa chave
  própria (`catalogo`) para não tocar nas contas das abas de estoque (KPIs, filtros e tabela por `activeTab`).
*/
import { MateriaisDaContaTab, ProdutosDaContaTab, useCatalogoDaConta } from '@/page-parts/estoque/catalogo-da-conta.component'

interface StockRow {
    id: string
    name: string
    code: string
    section_id: string | null
    type: 'ITEM' | 'PRODUCT'
    currentQty: number
    minQty: number
    unit: string
    costPrice: number
    /** Custo bruto e líquido do ITEM — do embed da mesma consulta que desenha a tabela. */
    costGross: number | null
    costNet: number | null
    profitPercent: number
    salePrice: number
    status: string
    raw: StockRecord
}

interface ServiceRow {
    id: string
    name: string
    description?: string
    duration: number
    cost: number
    price: number
    status: string
    quantity: number
    minQuantity: number
    stockStatus: string
    profitPercent: number
}


const formatCurrency = formatBRL

function deriveStatus(qty: number, minLimit: number): string {
    if (qty <= 0) return 'Crítico'
    if (minLimit > 0 && qty < minLimit) return 'Baixo'
    return 'Normal'
}

/** Quantidade de serviços que podem ser feitos com o estoque atual dos itens (espelha a lógica da aba Serviços). */
function calcServicesPossibleFromItems(svc: { service_items?: Array<{ item?: { quantity?: number | null }; quantity?: number }> }): number | null {
    const items = svc.service_items || []
    if (items.length === 0) return null
    let minServices: number | null = null
    for (const si of items) {
        const itemQty = Number(si.item?.quantity) ?? 0
        const neededPerService = Number(si.quantity) || 0
        if (neededPerService <= 0) continue
        const servicesFromThisItem = Math.floor(itemQty / neededPerService)
        if (minServices === null || servicesFromThisItem < minServices) minServices = servicesFromThisItem
    }
    return minServices
}

const statusColors: Record<string, string> = {
    Normal: 'success',
    Baixo: 'warning',
    Crítico: 'error',
}

/**
 * Lista compacta de estoque para mobile (DM2): cada registro vira uma linha
 * clicável que abre um Drawer de detalhes com todos os campos e ações.
 * Reutilizada pelas listagens de PRODUTOS e ITENS. Não altera lógica/queries —
 * apenas a renderização; os handlers são recebidos via props.
 */
function StockMobileList({
    rows,
    type,
    sections,
    canEditStock,
    loading,
    onDeleteQty,
    onSoftDelete,
    onAddQty,
}: {
    rows: StockRow[]
    type: 'ITEM' | 'PRODUCT'
    sections: { id: string; name: string }[]
    canEditStock: boolean
    loading: boolean
    onDeleteQty: (record: StockRow) => void
    onSoftDelete: (record: StockRow) => void
    onAddQty: (record: StockRow) => void
}) {
    const [detail, setDetail] = useState<StockRow | null>(null)

    const statusColor = (status: string) =>
        status === 'Crítico' ? 'var(--color-error)' : status === 'Baixo' ? '#f59e0b' : '#e2e8f0'

    const sectionName = (sectionId: string | null) =>
        sectionId ? (sections.find(s => s.id === sectionId)?.name ?? '—') : '—'

    if (loading) {
        return <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
    }
    if (rows.length === 0) {
        return (
            <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                    type === 'ITEM'
                        ? 'Nenhum item no estoque. Cadastre itens na aba "Custos Itens" para popular automaticamente.'
                        : 'Nenhum produto acabado no estoque. Registre uma produção para criar estoque de produtos.'
                }
            />
        )
    }

    return (
        <div className="estoque-mobile-list">
            {rows.map((r) => {
                const menuItems = canEditStock
                    ? [
                          { key: 'detail', label: 'Ver detalhes', onClick: () => setDetail(r) },
                          { key: 'del-qty', label: 'Excluir qtd', onClick: () => onDeleteQty(r) },
                          { key: 'del', label: 'Excluir', danger: true, onClick: () => onSoftDelete(r) },
                      ]
                    : [{ key: 'detail', label: 'Ver detalhes', onClick: () => setDetail(r) }]
                return (
                    <div key={r.id} className="pc-row-compact" onClick={() => setDetail(r)}>
                        <div className="pc-row-compact__main">
                            <span className="pc-row-compact__title">{r.name}</span>
                            <span className="pc-row-compact__sub">
                                {type === 'PRODUCT'
                                    ? `Código: ${r.code || '—'}`
                                    : (r.status === 'Baixo' || r.status === 'Crítico')
                                        ? 'Estoque abaixo do mínimo'
                                        : `Mín.: ${r.minQty} ${r.unit}`}
                            </span>
                        </div>
                        <span className="pc-row-compact__value" style={{ color: statusColor(r.status) }}>
                            {r.currentQty} {r.unit}
                        </span>
                        <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
                            <span className="pc-row-compact__kebab" onClick={(e) => e.stopPropagation()}><MoreOutlined /></span>
                        </Dropdown>
                    </div>
                )
            })}

            <Drawer
                title={detail?.name || 'Detalhes'}
                placement="bottom"
                height="auto"
                open={!!detail}
                onClose={() => setDetail(null)}
            >
                {detail && (
                    <div className="estoque-detail">
                        <DetailRow label="Código" value={type === 'PRODUCT' ? (detail.code || '—') : '—'} />
                        <DetailRow label="Nome" value={detail.name} />
                        {type === 'PRODUCT' && <DetailRow label="Seção" value={sectionName(detail.section_id)} />}
                        <DetailRow
                            label="Margem de lucro"
                            value={`${detail.profitPercent.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%`}
                        />
                        <DetailRow
                            label="Preço de venda"
                            value={<span style={{ color: '#4ade80', fontWeight: 600 }}>{formatCurrency(detail.salePrice)}</span>}
                        />
                        <DetailRow
                            label="Qtd em estoque"
                            value={<span style={{ color: statusColor(detail.status), fontWeight: 600 }}>{detail.currentQty} {detail.unit}</span>}
                        />
                        {canEditStock && (
                            /* Doc 28/07: rodapé do popup — "Excluir qtd" (esquerda, VERMELHO) e, no lugar
                               do antigo "Excluir", o botão "Adicionar quantidade" (direita, VERDE). A
                               exclusão do item permanece disponível no menu ⋮ da listagem. */
                            <div className="pc-row-compact__actions" style={{ marginTop: 16, borderRadius: 10, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                <Button
                                    danger
                                    onClick={() => { const r = detail; setDetail(null); onDeleteQty(r) }}
                                >
                                    Excluir qtd
                                </Button>
                                <Button
                                    type="primary"
                                    icon={<PlusOutlined />}
                                    style={{ background: '#12B76A', borderColor: '#12B76A' }}
                                    onClick={() => { const r = detail; setDetail(null); onAddQty(r) }}
                                >
                                    Adicionar quantidade
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </Drawer>
        </div>
    )
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div
            style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                padding: '8px 0',
                borderBottom: '1px solid rgba(255,255,255,0.06)',
            }}
        >
            <span style={{ color: '#94a3b8', fontSize: 13 }}>{label}</span>
            <span style={{ color: '#e2e8f0', textAlign: 'right' }}>{value}</span>
        </div>
    )
}

function Stock() {
    const { data: rawStock, isLoading, mutate: reloadStock } = useStock()
    const { data: rawProducts, mutate: reloadProducts } = useProducts()
    const { data: rawItems, mutate: reloadItems } = useItems()
    const { tenantId, currentUser } = useAuth()
    const { isMobile } = useDevice()
    const effectiveTenantId = tenantId ?? currentUser?.tenant_id
    const [movementDrawerOpen, setMovementDrawerOpen] = useState(false)
    const [editDrawerOpen, setEditDrawerOpen] = useState(false)
    const [editUnifiedDrawerOpen, setEditUnifiedDrawerOpen] = useState(false)
    const [deleteQtyDrawerOpen, setDeleteQtyDrawerOpen] = useState(false)
    const [selectedItem, setSelectedItem] = useState<StockRow | null>(null)
    const [deleteQtyForm] = Form.useForm()
    const [searchText, setSearchText] = useState('')
    const [stockFilter, setStockFilter] = useState<'all' | 'below'>('all')
    const [activeTab, setActiveTab] = useState<'ITEM' | 'PRODUCT' | 'SERVICE'>('PRODUCT')
    const [catalogo, setCatalogo] = useState<'MATERIAIS' | 'PRODUTOS' | null>(null)
    const catalogoDaConta = useCatalogoDaConta(catalogo !== null)
    /* §3 — "Renovar quantidade", que veio da tela de Itens em 26/09/2026. */
    const [renewDrawerOpen, setRenewDrawerOpen] = useState(false)
    const [savingRenew, setSavingRenew] = useState(false)
    const [renewMode, setRenewMode] = useState<'include' | 'partial_delete'>('include')
    const [renewForm] = Form.useForm()
    /* §2 — "+ Adicionar item", que abre o mesmo Drawer da tela de Itens. */
    const [novoItemOpen, setNovoItemOpen] = useState(false)
    const [salvandoItem, setSalvandoItem] = useState(false)
    const [itemForm] = Form.useForm()
    const [servicesList, setServicesList] = useState<ServiceRow[]>([])
    const [loadingServices, setLoadingServices] = useState(false)
    const [totalMovements, setTotalMovements] = useState(0)
    const [movementForm] = Form.useForm()
    const [editForm] = Form.useForm()
    const [messageApi, contextHolder] = message.useMessage()
    const [selectedSection, setSelectedSection] = useState<string | null>(null)
    const [sections, setSections] = useState<{ id: string; name: string }[]>([])


    useEffect(() => {
        async function fetchMovements() {
            const now = new Date()
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
            const { count } = await supabase
                .from('stock_movements')
                .select('*', { count: 'exact', head: true })
                .gte('created_at', startOfMonth)
            setTotalMovements(count ?? 0)
        }
        fetchMovements()
    }, [])

    useEffect(() => {
        if (!effectiveTenantId) return
        supabase
            .from('product_sections')
            .select('id, name')
            .eq('tenant_id', effectiveTenantId)
            .order('name')
            .then(({ data }) => setSections(data || []))
    }, [effectiveTenantId])

    // Garantir que todo produto cadastrado tenha registro em Produtos acabados (stock PRODUCT)
    //
    // A GUARDA ABAIXO É O QUE IMPEDE A RESSURREIÇÃO DA LINHA EXCLUÍDA. Este efeito roda
    // quando `rawStock` muda — e o `reloadStock()` da própria exclusão o dispara. `rawProducts`
    // vem do SWR com `revalidateOnFocus: false` e `dedupingInterval: 60_000`, então o cache
    // AINDA CONTÉM o produto recém-excluído, com `is_active: true` (o valor de antes). O
    // efeito via um produto sem estoque ativo e criava uma linha NOVA, ativa: medido na conta
    // Salão Eliane, as sete linhas órfãs nasceram de 0,53 s a 1,77 s depois da exclusão.
    //
    // Conferir `product.is_active` do cache NÃO resolveria — o cache está velho justamente
    // nesse campo. Por isso a verificação é no banco, uma consulta só para todos os ids.
    useEffect(() => {
        if (!effectiveTenantId || !rawStock || !rawProducts) return
        const productIdsWithStock = new Set(
            (rawStock as any[]).filter((s: any) => s.product_id).map((s: any) => s.product_id)
        )
        const productsWithoutStock = (rawProducts as any[]).filter((p: any) => !productIdsWithStock.has(p.id))
        if (productsWithoutStock.length === 0) return
        let created = false
        ;(async () => {
            const { data: stillActive } = await supabase
                .from('products')
                .select('id')
                .in('id', (productsWithoutStock as { id: string }[]).map((p) => p.id))
                .or(ACTIVE_OR_NULL_FILTER)
            // Consulta falhou (`stillActive` nulo) é AUSÊNCIA DE RESPOSTA, não licença para
            // criar: sem saber quais continuam ativos, não se cria nenhum.
            if (!stillActive) return
            const stillActiveIds = new Set((stillActive as { id: string }[]).map((p) => p.id))
            for (const product of productsWithoutStock) {
                if (!stillActiveIds.has(product.id)) continue
                let qty = Number(product.yield_quantity) || 0
                if (product.base_item_id) {
                    const { data: item } = await supabase
                        .from('items')
                        .select('quantity')
                        .eq('id', product.base_item_id)
                        .maybeSingle()
                    if (item) qty = Number(item.quantity) || 0
                }
                const { error } = await supabase.from('stock').insert({
                    tenant_id: effectiveTenantId,
                    product_id: product.id,
                    stock_type: 'PRODUCT',
                    quantity_current: qty,
                    min_limit: 0,
                    unit: product.unit || product.yield_unit || 'UN',
                })
                if (!error) created = true
            }
            if (created) reloadStock()
        })()
    }, [effectiveTenantId, rawStock, rawProducts, reloadStock])

    const reloadServices = React.useCallback(async () => {
        setLoadingServices(true)
        try {
            const svcRes: any = await (supabase as any)
                .from('services')
                .select('id, name, description, estimated_duration_minutes, cost_total, base_price, status, min_quantity, profit_percent, service_items(*, item:items(id, quantity))')
                .or(ACTIVE_OR_NULL_FILTER)
                .order('name')
            if (svcRes.error) return
            setServicesList((svcRes.data || []).map((s: any) => {
                const possible = calcServicesPossibleFromItems(s)
                const qty = possible != null ? possible : 0
                const minQty = Number(s.min_quantity) || 0
                const stockStatus = deriveStatus(qty, minQty)
                return {
                    id: s.id,
                    name: s.name,
                    description: s.description,
                    duration: Number(s.estimated_duration_minutes) || 0,
                    cost: Number(s.cost_total) || 0,
                    price: Number(s.base_price) || 0,
                    status: s.status === 'ACTIVE' ? 'Ativo' : 'Inativo',
                    quantity: qty,
                    minQuantity: minQty,
                    stockStatus,
                    profitPercent: Number(s.profit_percent) || 0,
                }
            }))
        } finally {
            setLoadingServices(false)
        }
    }, [])

    useEffect(() => {
        if (activeTab !== 'SERVICE') return
        reloadServices()
    }, [activeTab, reloadServices])


    const stockRows = useMemo<StockRow[]>(() => {
        const mapped = (rawStock || []).map((s: any) => {
            const item = s.items
            const product = s.products
            const name = item?.name || product?.name || 'Sem nome'
            const itemQty = Number(item?.quantity) || 1
            const itemTotalCost = Number(item?.cost_price) || 0
            const costPrice = item
              ? (item.cost_per_base_unit != null
                ? Number(item.cost_per_base_unit)
                : itemQty > 0 ? itemTotalCost / itemQty : itemTotalCost)
              : (product?.cost_total ?? 0)
            const unit = (s.unit || item?.unit || product?.unit || 'UN') as string
            const type = s.stock_type === 'PRODUCT' ? 'PRODUCT' : 'ITEM'
            const profitPercent = Number((product as any)?.profit_percent) || 0
            const salePrice = Number((product as any)?.sale_price) || 0

            return {
                id: s.id,
                name,
                code: type === 'PRODUCT' ? (product?.code || '') : '',
                section_id: type === 'PRODUCT' ? (product?.section_id || null) : null,
                type,
                currentQty: s.quantity_current ?? 0,
                minQty: s.min_limit ?? 0,
                unit,
                costPrice,
                costGross: item && item.cost_gross != null ? Number(item.cost_gross) : null,
                costNet: item && item.cost_net != null ? Number(item.cost_net) : null,
                profitPercent,
                salePrice,
                status: deriveStatus(s.quantity_current ?? 0, s.min_limit ?? 0),
                raw: s,
            }
        })

        // Deduplica pelo product_id (PRODUCT) ou item_id (ITEM) — soma quantidades e mantém os dados mais completos
        const seen = new Map<string, StockRow>()
        for (const row of mapped) {
            const dedupeKey = row.type === 'PRODUCT'
                ? (row.raw.product_id || row.id)
                : (row.raw.item_id || row.id)

            if (seen.has(dedupeKey)) {
                const existing = seen.get(dedupeKey)!
                existing.currentQty += row.currentQty
                if (!existing.section_id && row.section_id) existing.section_id = row.section_id
                if (!existing.code && row.code) existing.code = row.code
                if (existing.costPrice === 0 && row.costPrice > 0) existing.costPrice = row.costPrice
                if (existing.costGross == null && row.costGross != null) existing.costGross = row.costGross
                if (existing.costNet == null && row.costNet != null) existing.costNet = row.costNet
                if (existing.salePrice === 0 && row.salePrice > 0) existing.salePrice = row.salePrice
                if (existing.profitPercent === 0 && row.profitPercent > 0) existing.profitPercent = row.profitPercent
                existing.status = deriveStatus(existing.currentQty, existing.minQty)
            } else {
                seen.set(dedupeKey, { ...row })
            }
        }

        return Array.from(seen.values())
    }, [rawStock])

    const { canView, canEdit } = usePermissions()
    if (!canView(MODULES.STOCK)) {
        return <Layout title={PAGE_TITLES.STOCK}><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    }

    // Filtrar por aba, busca e status (todos / abaixo do estoque)
    const filteredByTabAndSearch = useMemo(() => {
        const byTab = activeTab === 'SERVICE'
            ? ([] as (StockRow | ServiceRow)[])
            : stockRows.filter(i => i.type === activeTab)
        if (activeTab === 'SERVICE') return byTab
        const s = searchText.toLowerCase()
        return byTab.filter((i: StockRow) => i.name.toLowerCase().includes(s))
    }, [activeTab, searchText, stockRows])

    const filteredData = useMemo(() => {
        if (activeTab === 'SERVICE') return []
        let list = filteredByTabAndSearch as StockRow[]
        if (stockFilter === 'below') list = list.filter(i => i.status === 'Baixo' || i.status === 'Crítico')
        if (activeTab === 'PRODUCT' && selectedSection) list = list.filter(row => row.section_id === selectedSection)
        // Ordenação alfabética por nome (pt-BR, case-insensitive) — ordem inicial exibida já é alfabética
        return [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }))
    }, [activeTab, stockFilter, selectedSection, filteredByTabAndSearch])

    const filteredServiceData = useMemo(() => {
        if (activeTab !== 'SERVICE') return []
        let list = servicesList.filter(svc => svc.name.toLowerCase().includes(searchText.toLowerCase()))
        if (stockFilter === 'below') list = list.filter(svc => svc.stockStatus === 'Baixo' || svc.stockStatus === 'Crítico')
        // Ordenação alfabética por nome (pt-BR, case-insensitive)
        return [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }))
    }, [activeTab, searchText, stockFilter, servicesList])

    // KPIs (total e baixo estoque da aba atual)
    const tabData = activeTab === 'SERVICE' ? filteredServiceData : filteredData
    const totalItems = activeTab === 'SERVICE'
        ? servicesList.length
        : stockRows.filter(i => i.type === activeTab).length
    const lowStockItems = activeTab === 'SERVICE'
        ? servicesList.filter((s: ServiceRow) => s.stockStatus === 'Baixo' || s.stockStatus === 'Crítico').length
        : stockRows.filter(i => i.type === activeTab).filter(i => i.status === 'Baixo' || i.status === 'Crítico').length
    const totalValue = activeTab === 'SERVICE'
        ? 0
        : stockRows.filter(i => i.type === activeTab).reduce((sum: number, i: StockRow) => sum + (i.currentQty * i.costPrice), 0)
    const itemCount = stockRows.filter(i => i.type === 'ITEM').length
    const productCount = stockRows.filter(i => i.type === 'PRODUCT').length
    const serviceCount = servicesList.length

    // Columns for ITEM tab (keeps original Custo Unit. column)
    const itemColumns: ColumnsType<StockRow> = [
        {
            title: '',
            key: 'alert',
            width: 48,
            render: (_: unknown, r: StockRow) =>
                (r.status === 'Baixo' || r.status === 'Crítico') ? (
                    <Tooltip title="Estoque abaixo do mínimo permitido">
                        <WarningOutlined style={{ color: '#f59e0b', fontSize: 18 }} />
                    </Tooltip>
                ) : null,
        },
        {
            title: 'Nome',
            dataIndex: 'name',
            key: 'name',
            sorter: (a, b) => a.name.localeCompare(b.name),
            render: (text) => <span style={{ fontWeight: 500 }}>{text}</span>,
        },
        {
            title: 'Qtd Atual',
            dataIndex: 'currentQty',
            key: 'currentQty',
            sorter: (a, b) => a.currentQty - b.currentQty,
            render: (qty, record) => (
                <span style={{ fontWeight: 600, color: record.status === 'Crítico' ? 'var(--color-error)' : 'inherit' }}>
                    {qty} {record.unit}
                </span>
            ),
        },
        { title: 'Qtd Mín', dataIndex: 'minQty', key: 'minQty' },
        {
            title: 'Custo Unit.',
            dataIndex: 'costPrice',
            key: 'costPrice',
            render: (v) => formatCurrency(v),
        },
        {
            title: 'Valor Total',
            key: 'totalValue',
            render: (_, record) => formatCurrency(record.currentQty * record.costPrice),
            sorter: (a, b) => (a.currentQty * a.costPrice) - (b.currentQty * b.costPrice),
        },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            filters: [
                { text: 'Normal', value: 'Normal' },
                { text: 'Baixo', value: 'Baixo' },
                { text: 'Crítico', value: 'Crítico' },
            ],
            onFilter: (value, record) => record.status === value,
            render: (status) => <Tag color={statusColors[status]}>{status}</Tag>,
        },
        ...(canEdit(MODULES.STOCK)
            ? [{
                title: 'Ações',
                key: 'action',
                width: 260,
                render: (_: unknown, record: StockRow) => (
                    <Space>
                        <Button type="link" size="small" danger onClick={() => handleOpenDeleteQty(record)}>Excluir qtd</Button>
                        <Popconfirm
                            title="Excluir item"
                            description={`Tem certeza que deseja excluir "${record.name}" do estoque?`}
                            okText="Excluir"
                            cancelText="Cancelar"
                            okButtonProps={{ danger: true }}
                            onConfirm={() => handleSoftDeleteStockRow(record)}
                        >
                            <Button type="link" size="small" danger icon={<DeleteOutlined />}>Excluir</Button>
                        </Popconfirm>
                    </Space>
                ),
            }]
            : []),
    ]

    // Columns for PRODUCT tab (layout similar to Serviços Realizados)
    const productColumns: ColumnsType<StockRow> = [
        {
            title: 'Código',
            dataIndex: 'code',
            key: 'code',
            width: 90,
            render: (v: string) => v ? <Tag>{v}</Tag> : <span style={{ color: '#D0D5DD' }}>—</span>,
        },
        {
            title: 'Nome',
            dataIndex: 'name',
            key: 'name',
            sorter: (a, b) => a.name.localeCompare(b.name),
            render: (text, r) => (
                <div>
                    <span style={{ fontWeight: 500 }}>{text}</span>
                    {(r.status === 'Baixo' || r.status === 'Crítico') && (
                        <div style={{ fontSize: 11, color: '#f59e0b' }}>⚠ Estoque abaixo do mínimo</div>
                    )}
                </div>
            ),
        },
        {
            title: 'Seção',
            key: 'section_name',
            width: 120,
            render: (_: unknown, r: StockRow) => {
                const section = sections.find(s => s.id === r.section_id)
                return section ? <span>{section.name}</span> : <span style={{ color: '#D0D5DD' }}>—</span>
            },
        },
        {
            title: 'Margem de Lucro',
            dataIndex: 'profitPercent',
            key: 'profitPercent',
            width: 140,
            align: 'center',
            render: (v: number) => <span style={{ fontWeight: 600 }}>{v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%</span>,
        },
        {
            title: 'Preço de Venda',
            dataIndex: 'salePrice',
            key: 'salePrice',
            width: 130,
            render: (v: number) => <span style={{ fontWeight: 600, color: '#4ade80' }}>{formatCurrency(v)}</span>,
        },
        {
            title: 'Qtd em Estoque',
            dataIndex: 'currentQty',
            key: 'currentQty',
            width: 140,
            sorter: (a, b) => a.currentQty - b.currentQty,
            render: (qty, record) => (
                <span style={{ fontWeight: 600, color: record.status === 'Crítico' ? 'var(--color-error)' : 'inherit' }}>
                    {qty} {record.unit}
                </span>
            ),
        },
        ...(canEdit(MODULES.STOCK)
            ? [{
                title: 'Ações',
                key: 'action',
                width: 240,
                render: (_: unknown, record: StockRow) => (
                    <Space>
                        <Button type="link" size="small" danger onClick={() => handleOpenDeleteQty(record)}>Excluir qtd</Button>
                        <Popconfirm
                            title="Excluir produto"
                            description={`Tem certeza que deseja excluir "${record.name}" do estoque?`}
                            okText="Excluir"
                            cancelText="Cancelar"
                            okButtonProps={{ danger: true }}
                            onConfirm={() => handleSoftDeleteStockRow(record)}
                        >
                            <Button type="link" size="small" danger icon={<DeleteOutlined />}>Excluir</Button>
                        </Popconfirm>
                    </Space>
                ),
            }]
            : []),
    ]

    // Use appropriate columns based on active tab
    const columns = activeTab === 'PRODUCT' ? productColumns : itemColumns

    // Relatório de produtos (aba Produtos Acabados): nome, valor unitário, quantidade e valor total.
    // Reutiliza o utilitário genérico de exportação (jsPDF) usado nas demais telas de relatório.
    const handleExportProductsReport = async () => {
        if (filteredData.length === 0) {
            messageApi.warning('Nenhum produto para gerar o relatório.')
            return
        }
        const generatedAt = new Date().toLocaleString('pt-BR')
        const rows = filteredData.map((p) => [
            p.name,
            formatCurrency(p.salePrice),
            `${p.currentQty} ${p.unit}`,
            formatCurrency(p.salePrice * p.currentQty),
        ])
        const { exportTableToPdf } = await import('@/utils/export-generic-pdf')
        exportTableToPdf({
            title: 'Relatório de produtos',
            subtitle: `${filteredData.length} produtos — Gerado em ${generatedAt}`,
            headers: ['Produto', 'Valor unitário', 'Quantidade', 'Valor total'],
            rows,
            filename: `relatorio-produtos-${new Date().toISOString().slice(0, 10)}.pdf`,
            orientation: 'portrait',
            columnStyles: { 1: { halign: 'right' }, 2: { halign: 'center' }, 3: { halign: 'right' } },
        })
        messageApi.success('Relatório de produtos gerado!')
    }

    /**
     * §3 e §5 — O RELATÓRIO DE QUANTIDADES, da aba Itens / Insumos.
     *
     * A fonte é `filteredData`, a MESMA lista que desenha a tabela — inclusive com a busca
     * e o filtro "Todos / abaixo do estoque" já aplicados. Uma segunda consulta aqui faria
     * a tela mostrar um número e o PDF mostrar outro, e ninguém confere um contra o outro.
     *
     * A montagem das linhas vive em `renovar-quantidade.ts` para poder ser comparada, num
     * caso, com o que a tabela exibe.
     */
    const handleExportQuantityReport = async () => {
        if (filteredData.length === 0) {
            messageApi.warning('Nenhum item para gerar o relatório.')
            return
        }
        const generatedAt = new Date().toLocaleString('pt-BR')
        const rows = linhasDoRelatorioDeQuantidades(filteredData, formatCurrency)
        const { exportTableToPdf } = await import('@/utils/export-generic-pdf')
        exportTableToPdf({
            title: 'Relatório de quantidades',
            subtitle: `${filteredData.length} itens — Gerado em ${generatedAt}`,
            headers: ['Item', 'Quantidade', 'Custo bruto', 'Custo líquido'],
            rows,
            filename: `relatorio-quantidades-${new Date().toISOString().slice(0, 10)}.pdf`,
            orientation: 'portrait',
            columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
        })
        messageApi.success('Relatório de quantidades gerado!')
    }

    const abrirNovoItem = () => {
        itemForm.resetFields()
        setNovoItemOpen(true)
    }

    const fecharNovoItem = () => {
        setNovoItemOpen(false)
        itemForm.resetFields()
    }

    /**
     * §2 — O salvar é o de `gravar-item.ts`, o MESMO que a tela de Itens usa.
     *
     * Sem `aoMudarCredito`: o modal de impacto do crédito é da tela de Itens, e esta não o
     * tem. Passar um callback que não abre nada seria fingir que a tela avisa.
     */
    const salvarNovoItem = async () => {
        try {
            await itemForm.validateFields()
            setSalvandoItem(true)

            const tenantId2 = effectiveTenantId
            if (!tenantId2) {
                messageApi.error('Não foi possível identificar o tenant.')
                return
            }
            const createdBy = await getCurrentUserId()
            if (!createdBy) {
                messageApi.error('Sessão inválida. Faça login novamente.')
                return
            }

            const r = await gravarItem(
                { supabase, tenantId: tenantId2, createdBy, taxableRegime: currentUser?.taxableRegime },
                itemForm.getFieldsValue(),
            )
            if (r.estado === 'ERRO') {
                messageApi.error(r.erro)
                return
            }
            // A aba recarrega, e o item novo aparece com o saldo informado no cadastro.
            await Promise.all([reloadStock(), reloadItems()])
            messageApi.success(r.mensagem)
            fecharNovoItem()
        } catch (ex: any) {
            messageApi.error(ex?.message || 'Preencha todos os campos obrigatórios.')
        } finally {
            setSalvandoItem(false)
        }
    }

    const openRenewDrawer = () => {
        renewForm.resetFields()
        setRenewMode('include')
        setRenewDrawerOpen(true)
    }

    const closeRenewDrawer = () => {
        setRenewDrawerOpen(false)
        renewForm.resetFields()
    }

    /**
     * O salvar da renovação — a conta inteira mora em `renovar-quantidade.ts`.
     *
     * Aqui fica só o que é de TELA: validar o formulário, resolver tenant e usuário,
     * recarregar os caches e mostrar a mensagem. É o que permite ao oráculo D afirmar a
     * linha gravada em `stock_movements` sem renderizar página nenhuma.
     */
    const handleSaveRenew = async () => {
        try {
            await renewForm.validateFields()
            setSavingRenew(true)

            const values = renewForm.getFieldsValue()
            const tenantId2 = effectiveTenantId
            if (!tenantId2) {
                messageApi.error('Não foi possível identificar o tenant.')
                return
            }
            const createdBy = await getCurrentUserId()
            if (!createdBy) {
                messageApi.error('Sessão inválida. Faça login novamente.')
                return
            }

            const r = await renovarQuantidade(
                { supabase, tenantId: tenantId2, createdBy },
                {
                    itemId: values.item_id,
                    modo: renewMode,
                    quantidade: Number(values.quantity) || 0,
                    precoUnitario: parseFloat(
                        String(values.price || '0').replace(/\./g, '').replace(',', '.'),
                    ),
                    fornecedorNome: values.supplier_name,
                    fornecedorUf: values.supplier_state,
                },
            )

            if (r.estado === 'ERRO') {
                messageApi.error(r.erro)
                return
            }
            await Promise.all([reloadStock(), reloadItems()])
            messageApi.success(r.mensagem)
            closeRenewDrawer()
        } catch (ex: any) {
            messageApi.error(ex?.message || 'Preencha todos os campos obrigatórios.')
        } finally {
            setSavingRenew(false)
        }
    }

    /** A lista do seletor do formulário: TODOS os itens, não só os que já têm linha de estoque. */
    const opcoesDeItem = useMemo<ItemOption[]>(() => ((rawItems || []) as any[]).map((i: any) => ({
        id: i.id,
        name: i.name,
        ncm_code: i.ncm_code || '',
        unitType: i.unit || 'UN',
        quantity: Number(i.quantity) || 1,
        measure_quantity: Number(i.measure_quantity) || 1,
        cost_price: Number(i.cost_price) || 0,
    })), [rawItems])

    function handleMovement(record: StockRow) {
        setSelectedItem(record)
        movementForm.resetFields()
        setMovementDrawerOpen(true)
    }

    function handleEdit(record: StockRow) {
        setSelectedItem(record)
        editForm.setFieldsValue({ minQty: record.minQty })
        setEditDrawerOpen(true)
    }

    function handleEditUnified(record: StockRow) {
        setSelectedItem(record)
        editForm.setFieldsValue({ minQty: record.minQty })
        movementForm.resetFields()
        setEditUnifiedDrawerOpen(true)
    }

    async function handleSoftDeleteStockRow(record: StockRow) {
        try {
            const rawItemId = record.raw.item_id
            const rawProductId = record.raw.product_id
            const targetTable = record.type === 'PRODUCT' ? 'products' : 'items'
            const targetId = record.type === 'PRODUCT' ? rawProductId : rawItemId
            if (!targetId) {
                messageApi.error('Registro inválido para exclusão.')
                return
            }
            const nowIso = new Date().toISOString()
            const { error: deactivateError } = await (supabase as any)
                .from(targetTable)
                .update({ is_active: false, deleted_at: nowIso, updated_at: nowIso })
                .eq('id', targetId)
            if (deactivateError) throw deactivateError

            const { error: errMudo92 } = await supabase
                .from('stock')
                .update({ is_active: false, updated_at: nowIso })
                .eq(record.type === 'PRODUCT' ? 'product_id' : 'item_id', targetId)
            if (errMudo92) throw errMudo92

            messageApi.success(`${record.type === 'PRODUCT' ? 'Produto' : 'Item'} excluído.`)
            // Ordem importa: o cache de produtos primeiro. `reloadStock()` dispara o efeito
            // de auto-cura, e ele não pode rodar sobre uma lista que ainda contém o excluído.
            await reloadProducts()
            await reloadItems()
            await reloadStock()
        } catch (err: any) {
            messageApi.error('Erro ao excluir: ' + (err.message || err))
        }
    }

    async function handleSoftDeleteService(record: ServiceRow) {
        try {
            const nowIso = new Date().toISOString()
            // `status: 'INACTIVE'` junto com `is_active: false`: os dois campos existem e
            // significam coisas diferentes, mas deixar o serviço EXCLUÍDO com `status`
            // 'ACTIVE' é afirmar que ele segue sendo oferecido. Era essa assimetria que
            // deixava o serviço excluído visível em toda tela que filtra só por `status`.
            const { error } = await (supabase as any)
                .from('services')
                .update({ is_active: false, status: 'INACTIVE', deleted_at: nowIso, updated_at: nowIso })
                .eq('id', record.id)
            if (error) throw error
            messageApi.success('Serviço excluído.')
            await reloadServices()
        } catch (err: any) {
            messageApi.error('Erro ao excluir serviço: ' + (err.message || err))
        }
    }

    function handleOpenDeleteQty(record: StockRow) {
        setSelectedItem(record)
        deleteQtyForm.resetFields()
        deleteQtyForm.setFieldsValue({
            scope: 'total',
            quantity: record.currentQty,
        })
        setDeleteQtyDrawerOpen(true)
    }

    async function handleConfirmDeleteQty() {
        if (!selectedItem) return
        try {
            const createdBy = await getCurrentUserId()
            if (!createdBy) {
                messageApi.error('Sessão inválida. Faça login novamente.')
                return
            }
            const values = await deleteQtyForm.validateFields()
            const qtyToRemove = values.scope === 'total'
                ? selectedItem.currentQty
                : Math.min(Number(values.quantity) || 0, selectedItem.currentQty)
            if (qtyToRemove <= 0) {
                messageApi.error('Informe uma quantidade válida para excluir.')
                return
            }
            if (qtyToRemove > selectedItem.currentQty) {
                messageApi.error(`Máximo permitido: ${selectedItem.currentQty} ${selectedItem.unit}.`)
                return
            }
            const newQty = Math.max(0, selectedItem.currentQty - qtyToRemove)
            const { error: errMudo91 } = await supabase
                .from('stock')
                .update({ quantity_current: newQty, updated_at: new Date().toISOString() })
                .eq('id', selectedItem.id)
            if (errMudo91) throw errMudo91
            const { error: errMudo90 } = await supabase.from('stock_movements').insert({
                stock_id: selectedItem.id,
                delta_quantity: -qtyToRemove,
                reason: values.reason || 'Baixa de quantidade (exclusão parcial/total)',
                created_by: createdBy,
            })
            if (errMudo90) throw errMudo90
            if (selectedItem.type === 'ITEM' && selectedItem.raw.item_id) {
                const { data: itemRow } = await supabase
                    .from('items')
                    .select('quantity')
                    .eq('id', selectedItem.raw.item_id)
                    .single()
                if (itemRow) {
                    const currentItemQty = Number(itemRow.quantity) || 0
                    const newItemQty = Math.max(0, currentItemQty - qtyToRemove)
                    const unitCost = selectedItem.costPrice || 0
                    const newCostTotal = newItemQty * unitCost
                    const { error: errMudo89 } = await supabase
                        .from('items')
                        .update({
                            quantity: newItemQty,
                            cost_price: newCostTotal,
                            updated_at: new Date().toISOString(),
                        })
                        .eq('id', selectedItem.raw.item_id)
                    if (errMudo89) throw errMudo89
                }
            }
            messageApi.success(`Quantidade de ${qtyToRemove} ${selectedItem.unit} excluída.`)
            await Promise.all([reloadStock(), reloadItems()])
            setDeleteQtyDrawerOpen(false)
        } catch (error: any) {
            if (error?.errorFields) return
            messageApi.error('Erro ao excluir quantidade: ' + (error?.message || 'Preencha os campos.'))
        }
    }

    async function handleSaveEdit() {
        try {
            const values = await editForm.validateFields()
            if (!selectedItem) return
            const { error } = await supabase
                .from('stock')
                .update({ min_limit: values.minQty ?? 0, updated_at: new Date().toISOString() })
                .eq('id', selectedItem.id)
            if (error) throw error
            messageApi.success('Estoque atualizado!')
            await reloadStock()
            setEditDrawerOpen(false)
        } catch (error: any) {
            messageApi.error('Erro ao salvar: ' + (error.message || 'Preencha os campos.'))
        }
    }

    async function handleSaveMovement() {
        try {
            const values = await movementForm.validateFields()
            if (!selectedItem) return
            const createdBy = await getCurrentUserId()
            if (!createdBy) {
                messageApi.error('Sessão inválida. Faça login novamente.')
                return
            }

            if (values.type === 'entrada') {
                const qtyNew = Number(values.quantity) || 0
                const totalPaid = parseFloat(String(values.total_paid || '0').replace(/\./g, '').replace(',', '.')) || 0
                const discount = values.has_discount
                    ? parseFloat(String(values.discounted_value || '0').replace(/\./g, '').replace(',', '.')) || 0
                    : 0
                const effectiveValue = discount > 0 ? discount : totalPaid
                const unitCostNew = qtyNew > 0 ? effectiveValue / qtyNew : 0

                const qtyOld = selectedItem.currentQty
                const costOld = selectedItem.costPrice
                const newAvgCost = (qtyOld + qtyNew) > 0
                    ? (qtyOld * costOld + qtyNew * unitCostNew) / (qtyOld + qtyNew)
                    : unitCostNew
                const finalQty = qtyOld + qtyNew

                const { error: errMudo88 } = await supabase.from('stock')
                    .update({ quantity_current: finalQty, updated_at: new Date().toISOString() })
                    .eq('id', selectedItem.id)
                if (errMudo88) throw errMudo88

                if (selectedItem.raw.item_id) {
                    const { error: errMudo87 } = await supabase.from('items')
                        .update({
                            quantity: finalQty,
                            cost_per_base_unit: newAvgCost,
                            cost_price: finalQty * newAvgCost,
                            updated_at: new Date().toISOString(),
                        })
                        .eq('id', selectedItem.raw.item_id)
                    if (errMudo87) throw errMudo87
                }

                const { error: errMudo86 } = await supabase.from('stock_movements').insert({
                    stock_id: selectedItem.id,
                    delta_quantity: qtyNew,
                    reason: values.description || `Reabastecimento — ${formatCurrency(effectiveValue)} (custo médio: ${formatCurrency(newAvgCost)})`,
                    created_by: createdBy,
                })
                if (errMudo86) throw errMudo86

                messageApi.success(`Entrada registrada! Novo custo médio: ${formatCurrency(newAvgCost)}`)
            } else {
                const delta = -Number(values.quantity)
                const newQty = Math.max(0, selectedItem.currentQty + delta)

                const { error: errMudo85 } = await supabase.from('stock_movements').insert({
                    stock_id: selectedItem.id,
                    delta_quantity: delta,
                    reason: values.description || null,
                    created_by: createdBy,
                })
                if (errMudo85) throw errMudo85
                const { error: errMudo84 } = await supabase.from('stock')
                    .update({ quantity_current: newQty, updated_at: new Date().toISOString() })
                    .eq('id', selectedItem.id)
                if (errMudo84) throw errMudo84

                if (selectedItem.type === 'ITEM' && selectedItem.raw.item_id) {
                    const unitCost = selectedItem.costPrice || 0
                    const newCostTotal = newQty * unitCost
                    const { error: errMudo83 } = await supabase
                        .from('items')
                        .update({
                            quantity: newQty,
                            cost_price: newCostTotal,
                            updated_at: new Date().toISOString(),
                        })
                        .eq('id', selectedItem.raw.item_id)
                    if (errMudo83) throw errMudo83
                }

                messageApi.success('Saída registrada!')
            }

            await Promise.all([reloadStock(), reloadItems()])
            setMovementDrawerOpen(false)
        } catch (error: any) {
            messageApi.error('Erro na movimentação: ' + (error.message || 'Preencha os campos.'))
        }
    }

    return (
        <Layout title={PAGE_TITLES.STOCK} subtitle="Controle de estoque de itens e produtos acabados">
            {contextHolder}

            {catalogo === null ? (
                <div className="kpi-grid">
                    <CardKPI title="Total no Estoque" value={totalItems} icon={<DatabaseOutlined />} variant="blue" />
                    <CardKPI title="Itens Baixo Estoque" value={lowStockItems} icon={<WarningOutlined />} variant="red" />
                    <CardKPI title="Valor em Estoque" value={formatCurrency(totalValue)} icon={<DollarOutlined />} variant="green" />
                    <CardKPI title="Movimentações (mês)" value={totalMovements} icon={<SwapOutlined />} variant="orange" />
                </div>
            ) : null}

            <div className="pc-card--table">
                <Tabs
                    activeKey={catalogo ?? activeTab}
                    onChange={(k) => {
                        if (k === 'MATERIAIS' || k === 'PRODUTOS') { setCatalogo(k); return }
                        setCatalogo(null)
                        setActiveTab(k as 'ITEM' | 'PRODUCT' | 'SERVICE')
                    }}
                    items={[
                        {
                            key: 'PRODUCT',
                            label: (
                                <span><ShoppingOutlined style={{ marginRight: 6 }} />Produtos Acabados ({productCount})</span>
                            ),
                        },
                        {
                            key: 'SERVICE',
                            label: (
                                <span><CustomerServiceOutlined style={{ marginRight: 6 }} />Serviços Realizados ({serviceCount})</span>
                            ),
                        },
                        {
                            key: 'ITEM',
                            label: (
                                <span><InboxOutlined style={{ marginRight: 6 }} />Itens / Insumos ({itemCount})</span>
                            ),
                        },
                        {
                            key: 'MATERIAIS',
                            label: (
                                <span><AppstoreOutlined style={{ marginRight: 6 }} />Materiais{catalogoDaConta.materiais ? ` (${catalogoDaConta.materiais.materiais.length.toLocaleString('pt-BR')})` : ''}</span>
                            ),
                        },
                        {
                            key: 'PRODUTOS',
                            label: (
                                <span><BuildOutlined style={{ marginRight: 6 }} />Produtos / Tipologias{catalogoDaConta.produtos && catalogoDaConta.produtos.ok ? ` (${catalogoDaConta.produtos.produtos.length.toLocaleString('pt-BR')})` : ''}</span>
                            ),
                        },
                    ]}
                />

                {catalogo === 'MATERIAIS' ? (
                    <MateriaisDaContaTab dados={catalogoDaConta.materiais} carregando={catalogoDaConta.carregando} erro={catalogoDaConta.erroMateriais} />
                ) : catalogo === 'PRODUTOS' ? (
                    <ProdutosDaContaTab dados={catalogoDaConta.produtos} carregando={catalogoDaConta.carregando} erro={catalogoDaConta.erroProdutos}
                        materiais={catalogoDaConta.materiais?.materiais ?? []} />
                ) : (<>
                {(
                    <div className="filter-bar" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                        <Input
                            placeholder="Buscar por nome..."
                            prefix={<SearchOutlined />}
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            style={{ maxWidth: 360, flex: '1 1 100%' }}
                            allowClear
                        />
                        {activeTab === 'PRODUCT' ? (
                            /* Item 2.7: seletor "Todos" ocupa 50% (esquerda) e, na mesma linha,
                               botão "Relatório de produtos" ocupa 50% (direita). */
                            <div style={{ display: 'flex', gap: 12, width: '100%' }}>
                                <Select
                                    value={stockFilter}
                                    onChange={setStockFilter}
                                    style={{ flex: 1 }}
                                    options={[
                                        { value: 'all', label: 'Todos' },
                                        { value: 'below', label: 'Apenas abaixo do estoque' },
                                    ]}
                                />
                                <Button style={{ flex: 1 }} onClick={handleExportProductsReport}>
                                    Relatório de produtos
                                </Button>
                            </div>
                        ) : activeTab === 'ITEM' && canEdit(MODULES.STOCK) ? (
                            /*
                              §3 — A ABA ITENS / INSUMOS, no MESMO padrão da aba Produtos:
                              o seletor e os botões dividindo a largura da linha.

                              Os dois vieram da tela de Itens em 26/09/2026. Eles NÃO
                              aparecem nas abas Produtos Acabados e Serviços Realizados: lá
                              o saldo vem de produção e de venda, não de renovação de
                              insumo, e um botão que não se aplica ensina que se aplica.

                              §4 — A PERMISSÃO É `STOCK`, e não `ITEMS`: é o módulo do que
                              eles FAZEM. Quem edita Itens e não edita Estoque deixa de
                              renovar quantidade — é a mudança de acesso desta entrega.
                            */
                            <div style={{ display: 'flex', gap: 12, width: '100%', flexWrap: 'wrap' }}>
                                <Select
                                    value={stockFilter}
                                    onChange={setStockFilter}
                                    style={{ flex: 1, minWidth: 180 }}
                                    options={[
                                        { value: 'all', label: 'Todos' },
                                        { value: 'below', label: 'Apenas abaixo do estoque' },
                                    ]}
                                />
                                {/* Amarelo porque ALTERA SALDO — a cor o distingue da leitura ao lado. */}
                                <Button
                                    style={{ flex: 1, minWidth: 180, background: '#FEF08A', borderColor: '#FDE047', color: '#854D0E' }}
                                    onClick={openRenewDrawer}
                                >
                                    + Renovar quantidade
                                </Button>
                                <Button style={{ flex: 1, minWidth: 180 }} onClick={handleExportQuantityReport}>
                                    Relatório de quantidades
                                </Button>
                                {/* Verde como o da tela de Itens — é o mesmo cadastro. */}
                                <Button
                                    style={{ flex: 1, minWidth: 180, background: '#16A34A', borderColor: '#15803D', color: '#fff' }}
                                    onClick={abrirNovoItem}
                                >
                                    + Adicionar item
                                </Button>
                            </div>
                        ) : (
                            <Select
                                value={stockFilter}
                                onChange={setStockFilter}
                                style={{ minWidth: 180 }}
                                options={[
                                    { value: 'all', label: 'Todos' },
                                    { value: 'below', label: 'Apenas abaixo do estoque' },
                                ]}
                            />
                        )}
                        {activeTab === 'PRODUCT' && sections.length > 0 && (
                            <Select
                                value={selectedSection}
                                onChange={setSelectedSection}
                                style={{ minWidth: 180 }}
                                placeholder="Filtrar por seção"
                                allowClear
                                onClear={() => setSelectedSection(null)}
                                options={sections.map(s => ({ value: s.id, label: s.name }))}
                            />
                        )}
                    </div>
                )}

                {activeTab === 'SERVICE' ? (
                    <Table<ServiceRow>
                        columns={[
                            {
                                title: 'Nome',
                                dataIndex: 'name',
                                key: 'name',
                                sorter: (a, b) => a.name.localeCompare(b.name),
                                render: (name, r) => (
                                    <div>
                                        <span style={{ fontWeight: 500 }}>{name}</span>
                                        {r.description && <div style={{ fontSize: 12, color: '#94a3b8' }}>{r.description}</div>}
                                    </div>
                                ),
                            },
                            {
                                title: 'Duração',
                                dataIndex: 'duration',
                                key: 'duration',
                                width: 100,
                                render: (v: number) => v ? (v < 60 ? `${v} min` : `${Math.floor(v / 60)}h${v % 60 ? ` ${v % 60}min` : ''}`) : '—',
                            },
                            {
                                title: 'Margem de Lucro',
                                dataIndex: 'profitPercent',
                                key: 'profitPercent',
                                width: 140,
                                render: (v: number) => <span style={{ fontWeight: 600 }}>{v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%</span>,
                            },
                            {
                                title: 'Preço Venda',
                                dataIndex: 'price',
                                key: 'price',
                                width: 130,
                                render: (v: number) => <span style={{ fontWeight: 600, color: '#4ade80' }}>{formatCurrency(v)}</span>,
                            },
                            {
                                title: 'Status',
                                dataIndex: 'status',
                                key: 'status',
                                width: 100,
                                render: (s: string) => <Tag color={s === 'Ativo' ? 'success' : 'default'}>{s}</Tag>,
                            },
                            ...(canEdit(MODULES.STOCK)
                                ? [{
                                    title: 'Ações',
                                    key: 'action',
                                    width: 130,
                                    render: (_: unknown, record: ServiceRow) => (
                                        <Popconfirm
                                            title="Excluir serviço"
                                            description={`Deseja excluir "${record.name}"? Esta ação oculta do sistema.`}
                                            okText="Sim"
                                            cancelText="Não"
                                            okButtonProps={{ danger: true }}
                                            onConfirm={() => handleSoftDeleteService(record)}
                                        >
                                            <Button type="link" size="small" danger icon={<DeleteOutlined />}>Excluir</Button>
                                        </Popconfirm>
                                    ),
                                }]
                                : []),
                        ]}
                        dataSource={filteredServiceData}
                        rowKey="id"
                        rowClassName={(r: ServiceRow) => (r.stockStatus === 'Baixo' || r.stockStatus === 'Crítico') ? 'pc-row-low-stock' : ''}
                        pagination={{ pageSize: PAGE_SIZE, showTotal: (t) => `${t} serviços` }}
                        size="middle"
                        loading={loadingServices}
                        locale={{
                            emptyText: (
                                <Empty
                                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                                    description="Nenhum serviço cadastrado. Cadastre serviços na aba Serviços para que apareçam aqui."
                                />
                            ),
                        }}
                    />
                ) : isMobile ? (
                    <StockMobileList
                        rows={filteredData}
                        type={activeTab}
                        sections={sections}
                        canEditStock={canEdit(MODULES.STOCK)}
                        loading={isLoading}
                        onDeleteQty={handleOpenDeleteQty}
                        onSoftDelete={handleSoftDeleteStockRow}
                        onAddQty={handleMovement}
                    />
                ) : (
                    <Table
                        columns={columns}
                        dataSource={filteredData}
                        rowKey="id"
                        rowClassName={(r) => (r.status === 'Baixo' || r.status === 'Crítico') ? 'pc-row-low-stock' : ''}
                        pagination={{ pageSize: PAGE_SIZE, showTotal: (t) => `${t} itens` }}
                        size="middle"
                        loading={isLoading}
                        locale={{
                            emptyText: (
                                <Empty
                                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                                    description={
                                        activeTab === 'ITEM'
                                            ? 'Nenhum item no estoque. Cadastre itens na aba "Custos Itens" para popular automaticamente.'
                                            : 'Nenhum produto acabado no estoque. Registre uma produção para criar estoque de produtos.'
                                    }
                                />
                            ),
                        }}
                    />
                )}
                </>)}
            </div>

            {/* Drawer — Editar estoque mínimo */}
            <Drawer
                title={`Editar: ${selectedItem?.name || ''}`}
                width={380}
                open={editDrawerOpen}
                onClose={() => setEditDrawerOpen(false)}
                extra={<Space><Button onClick={() => setEditDrawerOpen(false)}>Cancelar</Button><Button onClick={handleSaveEdit} type="primary">Salvar</Button></Space>}
            >
                <Form form={editForm} layout="vertical">
                    <div style={{ padding: 12, background: 'var(--color-neutral-50)', borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
                        <div>Estoque atual: <strong>{selectedItem?.currentQty} {selectedItem?.unit}</strong></div>
                        <div>Custo unitário: <strong>{formatCurrency(selectedItem?.costPrice || 0)}</strong></div>
                    </div>
                    <Form.Item name="minQty" label="Quantidade Mínima (alerta)" rules={[{ required: true }]}>
                        <InputNumber min={0} style={{ width: '100%' }} />
                    </Form.Item>
                </Form>
            </Drawer>

            {/* Drawer — Movimentação */}
            <Drawer
                title={`Movimentar: ${selectedItem?.name || ''}`}
                width={420}
                open={movementDrawerOpen}
                onClose={() => setMovementDrawerOpen(false)}
                extra={<Space><Button onClick={() => setMovementDrawerOpen(false)}>Cancelar</Button><Button onClick={handleSaveMovement} type="primary">Registrar</Button></Space>}
            >
                {selectedItem && (
                    <div style={{ padding: 12, background: 'var(--color-neutral-50)', borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
                        <div>Estoque atual: <strong>{selectedItem.currentQty} {selectedItem.unit}</strong></div>
                        <div>Custo unitário atual: <strong>{formatCurrency(selectedItem.costPrice)}</strong></div>
                        <div>Mínimo: {selectedItem.minQty}</div>
                    </div>
                )}
                <Form form={movementForm} layout="vertical">
                    <Form.Item name="type" label="Tipo" rules={[{ required: true }]} initialValue="entrada">
                        <Select>
                            <Select.Option value="entrada">📥 Entrada (reabastecimento)</Select.Option>
                            <Select.Option value="saida">📤 Saída</Select.Option>
                        </Select>
                    </Form.Item>
                    <Form.Item name="quantity" label="Quantidade comprada" rules={[{ required: true }]}>
                        <InputNumber min={0.001} step="any" style={{ width: '100%' }} />
                    </Form.Item>

                    <Form.Item noStyle shouldUpdate={(prev, curr) => prev.type !== curr.type}>
                        {({ getFieldValue }) => getFieldValue('type') === 'entrada' ? (
                            <>
                                <Form.Item name="total_paid" label="Valor total pago (R$)" rules={[{ required: true, message: 'Informe o valor total' }]}>
                                    <Input prefix="R$" placeholder="0,00" autoComplete="off"
                                        onChange={(e) => {
                                            const digits = e.target.value.replace(/\D/g, '')
                                            if (!digits) { movementForm.setFieldsValue({ total_paid: '' }); return }
                                            const num = parseInt(digits, 10) / 100
                                            movementForm.setFieldsValue({ total_paid: num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })
                                        }}
                                    />
                                </Form.Item>
                                <Form.Item name="has_discount" valuePropName="checked">
                                    <Checkbox>Com desconto?</Checkbox>
                                </Form.Item>
                                <Form.Item noStyle shouldUpdate={(prev, curr) => prev.has_discount !== curr.has_discount}>
                                    {({ getFieldValue: gfv }) => gfv('has_discount') ? (
                                        <Form.Item name="discounted_value" label="Valor com desconto (R$)">
                                            <Input prefix="R$" placeholder="0,00" autoComplete="off"
                                                onChange={(e) => {
                                                    const digits = e.target.value.replace(/\D/g, '')
                                                    if (!digits) { movementForm.setFieldsValue({ discounted_value: '' }); return }
                                                    const num = parseInt(digits, 10) / 100
                                                    movementForm.setFieldsValue({ discounted_value: num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })
                                                }}
                                            />
                                        </Form.Item>
                                    ) : null}
                                </Form.Item>
                            </>
                        ) : null}
                    </Form.Item>

                    <Form.Item name="description" label="Observação">
                        <Input.TextArea rows={2} placeholder="Motivo da movimentação..." />
                    </Form.Item>
                </Form>
            </Drawer>

            {/* Drawer — Editar unificado (dados + movimentação) */}
            <Drawer
                title={`Editar: ${selectedItem?.name || ''}`}
                width={460}
                open={editUnifiedDrawerOpen}
                onClose={() => setEditUnifiedDrawerOpen(false)}
            >
                {selectedItem && (
                    <div style={{ padding: 12, background: 'var(--color-neutral-50)', borderRadius: 8, marginBottom: 20, fontSize: 13 }}>
                        <div>Estoque atual: <strong>{selectedItem.currentQty} {selectedItem.unit}</strong></div>
                        <div>Custo unitário: <strong>{formatCurrency(selectedItem.costPrice)}</strong></div>
                        <div>Mínimo: {selectedItem.minQty}</div>
                    </div>
                )}

                <div style={{ marginBottom: 20 }}>
                    <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>Estoque Mínimo</h4>
                    <Form form={editForm} layout="vertical">
                        <Form.Item name="minQty" label="Quantidade Mínima (alerta)" rules={[{ required: true }]}>
                            <InputNumber min={0} style={{ width: '100%' }} />
                        </Form.Item>
                        <Button type="primary" onClick={async () => { await handleSaveEdit(); setEditUnifiedDrawerOpen(false) }}>
                            Salvar estoque mínimo
                        </Button>
                    </Form>
                </div>

                <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 20 }}>
                    <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>Registrar Movimentação</h4>
                    <Form form={movementForm} layout="vertical">
                        <Form.Item name="type" label="Tipo" rules={[{ required: true }]} initialValue="entrada">
                            <Select>
                                <Select.Option value="entrada">📥 Entrada (reabastecimento)</Select.Option>
                                <Select.Option value="saida">📤 Saída</Select.Option>
                            </Select>
                        </Form.Item>
                        <Form.Item name="quantity" label="Quantidade" rules={[{ required: true }]}>
                            <InputNumber min={0.001} step="any" style={{ width: '100%' }} />
                        </Form.Item>
                        <Form.Item noStyle shouldUpdate={(prev, curr) => prev.type !== curr.type}>
                            {({ getFieldValue }) => getFieldValue('type') === 'entrada' && selectedItem?.type === 'ITEM' ? (
                                <>
                                    <Form.Item name="total_paid" label="Valor total pago (R$)" rules={[{ required: true, message: 'Informe o valor total' }]}>
                                        <Input prefix="R$" placeholder="0,00" autoComplete="off"
                                            onChange={(e) => {
                                                const digits = e.target.value.replace(/\D/g, '')
                                                if (!digits) { movementForm.setFieldsValue({ total_paid: '' }); return }
                                                const num = parseInt(digits, 10) / 100
                                                movementForm.setFieldsValue({ total_paid: num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })
                                            }}
                                        />
                                    </Form.Item>
                                </>
                            ) : null}
                        </Form.Item>
                        <Form.Item name="description" label="Observação">
                            <Input.TextArea rows={2} placeholder="Motivo da movimentação..." />
                        </Form.Item>
                        <Button type="primary" onClick={async () => { await handleSaveMovement(); setEditUnifiedDrawerOpen(false) }}>
                            Registrar movimentação
                        </Button>
                    </Form>
                </div>
            </Drawer>

            {/* Drawer — Excluir quantidade (total ou parcial) */}
            <Drawer
                title={`Excluir quantidade: ${selectedItem?.name || ''}`}
                width={400}
                open={deleteQtyDrawerOpen}
                onClose={() => setDeleteQtyDrawerOpen(false)}
                extra={
                    <Space>
                        <Button onClick={() => setDeleteQtyDrawerOpen(false)}>Cancelar</Button>
                        <Button type="primary" danger onClick={handleConfirmDeleteQty}>Excluir quantidade</Button>
                    </Space>
                }
            >
                {selectedItem && (
                    <div style={{ padding: 12, background: 'var(--color-neutral-50)', borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
                        Estoque atual: <strong>{selectedItem.currentQty} {selectedItem.unit}</strong>
                        {selectedItem.type === 'ITEM' && (
                            <div style={{ marginTop: 4 }}>Insumos: pode excluir no máximo a quantidade em estoque.</div>
                        )}
                        {selectedItem.type === 'PRODUCT' && (
                            <div style={{ marginTop: 4 }}>Produto acabado: pode excluir o total em estoque.</div>
                        )}
                    </div>
                )}
                <Form form={deleteQtyForm} layout="vertical">
                    <Form.Item name="scope" label="Excluir">
                        <Radio.Group>
                            <Radio value="total">Total ({selectedItem?.currentQty ?? 0} {selectedItem?.unit})</Radio>
                            <Radio value="parcial">Quantidade parcial</Radio>
                        </Radio.Group>
                    </Form.Item>
                    <Form.Item noStyle shouldUpdate={(prev, curr) => prev.scope !== curr.scope}>
                        {({ getFieldValue }) =>
                            getFieldValue('scope') === 'parcial' ? (
                                <Form.Item
                                    name="quantity"
                                    label="Quantidade a excluir"
                                    rules={[
                                        { required: true, message: 'Informe a quantidade' },
                                        {
                                            validator: (_, v) => {
                                                const n = Number(v)
                                                const max = selectedItem?.currentQty ?? 0
                                                if (isNaN(n) || n <= 0) return Promise.reject(new Error('Quantidade inválida'))
                                                if (n > max) return Promise.reject(new Error(`Máximo: ${max}`))
                                                return Promise.resolve()
                                            },
                                        },
                                    ]}
                                >
                                    <InputNumber
                                        min={0.001}
                                        max={selectedItem?.currentQty ?? 0}
                                        step={1}
                                        style={{ width: '100%' }}
                                        addonAfter={selectedItem?.unit}
                                    />
                                </Form.Item>
                            ) : null
                        }
                    </Form.Item>
                    <Form.Item name="reason" label="Motivo (opcional)">
                        <Input placeholder="Ex: perda, vencimento..." />
                    </Form.Item>
                </Form>
            </Drawer>

            {/*
              §3 — O MESMO Drawer da tela de Itens, com o MESMO componente de formulário.
              Ele não foi copiado: a versão de `itens/index.tsx` foi removida no mesmo
              commit, e a conta foi para `renovar-quantidade.ts`.
            */}
            <Drawer
                title="Renovar quantidade"
                width={680}
                onClose={closeRenewDrawer}
                open={renewDrawerOpen}
                extra={
                    <Space>
                        <Button onClick={closeRenewDrawer}>Cancelar</Button>
                        <Button onClick={handleSaveRenew} type="primary" loading={savingRenew}>Salvar</Button>
                    </Space>
                }
            >
                <RenewQuantityForm
                    form={renewForm}
                    mode={renewMode}
                    onModeChange={setRenewMode}
                    items={opcoesDeItem}
                />
            </Drawer>

            {/*
              §2 — O MESMO Drawer de cadastro da tela de Itens. `NewItemForm` é importado,
              e não copiado: um segundo formulário divergiria do primeiro na próxima
              mudança fiscal.
            */}
            <Drawer
                title="Novo item"
                width={680}
                onClose={fecharNovoItem}
                open={novoItemOpen}
                extra={
                    <Space>
                        <Button onClick={fecharNovoItem}>Cancelar</Button>
                        <Button onClick={salvarNovoItem} type="primary" loading={salvandoItem}>Salvar</Button>
                    </Space>
                }
            >
                <NewItemForm form={itemForm} taxableRegime={currentUser?.taxableRegime} />
            </Drawer>
        </Layout>
    )
}

export default Stock
