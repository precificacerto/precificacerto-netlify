import React, { useState, useMemo } from 'react'
import { Button, Drawer, Dropdown, Form, Input, Space, Table, Tag, message, Popconfirm, InputNumber, Tooltip, Radio, Checkbox, Divider, Modal, Spin, Typography } from 'antd'
import { Select } from '@/components/ui/app-select.component'
import type { ColumnsType } from 'antd/es/table'
import { Layout } from '@/components/layout/layout.component'
import { CardKPI } from '@/components/ui/card-kpi.component'
import { supabase } from '@/supabase/client'
import type { Employee, EmployeeRole, EmployeeStatus } from '@/supabase/types'
import { useAuth } from '@/hooks/use-auth.hook'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { rotuloDoModulo, type ModuloRotulavel } from '@/constants/module-labels'
import { useEmployees, useItems } from '@/hooks/use-data.hooks'
import { PERMISSIONS } from '@/shared/enums/permissions'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { ROUTES } from '@/constants/routes'
import { comEstado, estadoDaSecao, estadoDoModulo, type EstadoDaPermissao } from '@/lib/permissao-por-secao'
import {
    TeamOutlined,
    LockOutlined,
    UserAddOutlined,
    DollarOutlined,
    ClockCircleOutlined,
    SearchOutlined,
    PlusOutlined,
    MailOutlined,
    CheckCircleOutlined,
    CloseCircleOutlined,
    CrownOutlined,
    MoreOutlined,
} from '@ant-design/icons'
import { formatBRL } from '@/utils/formatters'
import { PAGE_SIZE } from '@/constants/pagination'
import { useDevice } from '@/contexts/device.context'
import { moduleVisibleForSegment } from '@/utils/segment-visibility'
import { PerfilPorFamilia } from '@/page-parts/funcionarios/perfil-por-familia.component'

const formatCurrency = formatBRL

const roleLabels: Record<EmployeeRole, { label: string; color: string }> = {
    PRODUCTIVE: { label: 'Produtivo', color: 'green' },
    COMMERCIAL: { label: 'Comercial', color: 'blue' },
    ADMINISTRATIVE: { label: 'Administrativo', color: 'purple' },
}

const statusLabels: Record<EmployeeStatus, { label: string; color: string }> = {
    ACTIVE: { label: 'Ativo', color: 'success' },
    INACTIVE: { label: 'Inativo', color: 'default' },
    ON_LEAVE: { label: 'Afastado', color: 'warning' },
}

const capitalizeFirst = (value: string) =>
    value.charAt(0).toUpperCase() + value.slice(1)

// AS SEÇÕES, e só elas. O RÓTULO de cada módulo vem de `constants/module-labels.ts` — este
// arquivo guarda o AGRUPAMENTO, que é o que ele tem de próprio, e nada mais. Até 14/10/2026
// ele carregava `label:` inline, e era a terceira cópia dos rótulos: `home` divergia de
// `funcionarios/[id]/permissoes.tsx` ('Home' contra 'Início'), e `admin/usuarios.tsx` não
// tinha seis das chaves. `copia-divergente.md` — o remédio é apagar as cópias, não conferi-las.
//
// A ORDEM é a MESMA do menu, e a paridade menu ↔ permissões é o que faz o usuário achar aqui
// o que ele vê lá. NENHUMA CHAVE MUDA: `ALL_PERM_KEYS` as deriva daqui e elas estão gravadas
// em `user_module_permissions.module`.
const PERMISSION_SECTIONS: { title: string; modules: ModuloRotulavel[] }[] = [
    { title: 'Geral', modules: ['home'] },
    // CLIENTES saiu de Cadastros no MESMO commit em que saiu no menu. Mover um lado só
    // deixaria o usuário sem achar aqui a seção que ele vê na barra lateral — a paridade
    // menu ↔ permissões que `cascata-lucro-real.md`, Parte 4, chama de inviolável.
    { title: 'Clientes', modules: ['customers'] },
    // 03/12/2026: os itens I.A. da conta (Levantamentos, Precificação e Relatórios, módulo `orcamentista`) foram para o fim de
    // COMERCIAL no menu, no MESMO commit em que saíram daqui do grupo próprio. A chave do módulo não muda.
    {
        title: 'Comercial',
        modules: ['budgets', 'sales', 'sales_report', 'commissions_report', 'recurrence', 'orcamentista'],
    },
    // ESTOQUE saiu de Cadastros no MESMO commit em que virou seção no menu (02/12/2026): Componentes (stock), Produtos e Custos Itens.
    // A ordem dos grupos é a do menu (03/12/2026): Cadastros, Clientes, Comercial, Estoque, Compras, Financeiro.
    // COMPRAS (03/12/2026): Pedidos saiu de Comercial no MESMO commit em que foi para Compras no menu.
    { title: 'Compras', modules: ['orders'] },
    {
        title: 'Financeiro',
        modules: ['cash_flow', 'cashier', 'dfc', 'commission', 'rt_commission'],
    },
    // Fiscal (03/12/2026): notas, SPED e configuração fiscal, depois de Financeiro, como no menu.
    { title: 'Fiscal', modules: ['fiscal'] },
    { title: 'Agendamentos', modules: ['agenda', 'reports'] },
    // Fica com UM módulo só, e está certo: "Usuários" é `adminOnly` no menu e nunca foi módulo
    // de permissão — não há chave `users` em `use-permissions.hook.ts`.
    // 07/12/2026 (dono do produto): Cadastros saiu do menu — Funcionários em Operacional, Serviços em Produção; os grupos acompanham.
    { title: 'Operacional', modules: ['connectivity', 'employees'] },
    // 07/12/2026 (dono do produto): a seção Estoque do menu passa a chamar-se Produção, depois de Operacional; o grupo acompanha.
    { title: 'Produção', modules: ['stock', 'products', 'services', 'items'] },
]

const ALL_PERM_KEYS = PERMISSION_SECTIONS.flatMap(s => s.modules)

function buildEmptyPerms(): Record<string, { can_view: boolean; can_edit: boolean }> {
    const perms: Record<string, { can_view: boolean; can_edit: boolean }> = {}
    ALL_PERM_KEYS.forEach(m => { perms[m] = { can_view: false, can_edit: false } })
    return perms
}

function Employees() {
    const { data: employees = [], isLoading, mutate: reloadEmployees } = useEmployees()
    const [saving, setSaving] = useState(false)
    const [drawerOpen, setDrawerOpen] = useState(false)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [userType, setUserType] = useState<'user' | 'admin'>('user')
    const [searchText, setSearchText] = useState('')
    const [upgradeModalOpen, setUpgradeModalOpen] = useState(false)
    const [upgradeInfo, setUpgradeInfo] = useState<{ currentUsers: number; maxUsers: number } | null>(null)
    const [form] = Form.useForm()
    const [messageApi, contextHolder] = message.useMessage()
    const { currentUser, tenantId } = useAuth()
    const { canEdit } = usePermissions()
    const { isMobile } = useDevice()
    const router = useRouter()
    const isAdmin = currentUser?.permissions?.find((p) => p === PERMISSIONS.ADMIN)
    const canManagePermissions = currentUser?.is_super_admin === true || !!isAdmin

    const { data: allItems = [] } = useItems()
    const [modulePerms, setModulePerms] = useState<Record<string, { can_view: boolean; can_edit: boolean }>>(buildEmptyPerms)
    const [itemAccessMode, setItemAccessMode] = useState<'all' | 'specific'>('all')
    const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])

    // Commission tables
    const [productCommissionTables, setProductCommissionTables] = useState<{ id: string; name: string; commission_percent: number }[]>([])
    const [serviceCommissionTables, setServiceCommissionTables] = useState<{ id: string; name: string; commission_percent: number }[]>([])
    const [selectedProductTableIds, setSelectedProductTableIds] = useState<string[]>([])
    const [selectedServiceTableIds, setSelectedServiceTableIds] = useState<string[]>([])

    React.useEffect(() => {
        async function loadTables() {
            const [prodRes, svcRes] = await Promise.all([
                (supabase as any).from('commission_tables').select('id, name, commission_percent').eq('type', 'PRODUCT').order('name'),
                (supabase as any).from('commission_tables').select('id, name, commission_percent').eq('type', 'SERVICE').order('name'),
            ])
            if (prodRes.data) setProductCommissionTables(prodRes.data.map((t: any) => ({ ...t, commission_percent: Number(t.commission_percent) })))
            if (svcRes.data) setServiceCommissionTables(svcRes.data.map((t: any) => ({ ...t, commission_percent: Number(t.commission_percent) })))
        }
        loadTables()
    }, [])

    const filteredData = useMemo(() => {
        if (!searchText) return employees
        return employees.filter(e =>
            e.name.toLowerCase().includes(searchText.toLowerCase()) ||
            (e.position || '').toLowerCase().includes(searchText.toLowerCase()) ||
            (e.email || '').toLowerCase().includes(searchText.toLowerCase())
        )
    }, [employees, searchText])

    const totalEmployees = employees.length
    const activeCount = employees.filter(e => e.status === 'ACTIVE').length
    const totalSalary = employees.filter(e => e.status === 'ACTIVE').reduce((s, e) => s + e.salary, 0)
    const totalMonthlyHours = employees
        .filter(e => e.status === 'ACTIVE')
        .reduce((s, e) => s + (e.work_hours_per_day * e.work_days_per_month), 0)

    async function handleSendInvite(record: Employee) {
        if (!record.email) {
            messageApi.warning('Funcionário não possui email cadastrado.')
            return
        }
        try {
            const res = await fetch('/api/employees/send-invite', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: record.email, name: record.name }),
            })
            const result = await res.json()
            if (!res.ok) {
                if (result.upgradeRequired) {
                    setUpgradeInfo({ currentUsers: result.currentUsers, maxUsers: result.maxUsers })
                    setUpgradeModalOpen(true)
                    return
                }
                throw new Error(result.error)
            }
            // Fallback: e-mail não enviado, mas temos o link — mostra para envio manual.
            if (result.emailSent === false && result.inviteLink) {
                Modal.info({
                    title: 'Convite criado — envie o link manualmente',
                    width: 520,
                    content: (
                        <div>
                            <p style={{ marginBottom: 8 }}>
                                Não foi possível enviar o e-mail automaticamente. Copie o link
                                abaixo e envie para <strong>{record.name || record.email}</strong>:
                            </p>
                            <Input.TextArea
                                readOnly
                                value={result.inviteLink}
                                autoSize={{ minRows: 2, maxRows: 4 }}
                                onFocus={(e) => e.target.select()}
                            />
                            <Button
                                type="primary"
                                size="small"
                                style={{ marginTop: 10 }}
                                onClick={() => {
                                    navigator.clipboard?.writeText(result.inviteLink)
                                    messageApi.success('Link copiado!')
                                }}
                            >
                                Copiar link
                            </Button>
                        </div>
                    ),
                })
                reloadEmployees()
                return
            }
            messageApi.success(result.message || `Convite enviado para ${record.name}!`)
            reloadEmployees()
        } catch (error: any) {
            messageApi.error('Erro ao enviar convite: ' + (error.message || 'Erro desconhecido'))
        }
    }

    const columns: ColumnsType<Employee> = [
        {
            title: 'Funcionário',
            key: 'name',
            sorter: (a, b) => a.name.localeCompare(b.name),
            defaultSortOrder: 'ascend',
            render: (_, record) => (
                <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{record.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-neutral-400)' }}>
                        {record.position || 'Sem cargo'}
                    </div>
                </div>
            ),
        },
        { title: 'Email', dataIndex: 'email', key: 'email', responsive: ['lg'] as any },
        { title: 'Telefone', dataIndex: 'phone', key: 'phone', responsive: ['md'] as any },
        {
            title: 'Setor',
            dataIndex: 'role',
            key: 'role',
            filters: Object.entries(roleLabels).map(([k, v]) => ({ text: v.label, value: k })),
            onFilter: (value, record) => record.role === value,
            render: (role: EmployeeRole) => {
                const cfg = roleLabels[role]
                return <Tag color={cfg.color}>{cfg.label}</Tag>
            },
        },
        {
            title: 'Salário',
            dataIndex: 'salary',
            key: 'salary',
            sorter: (a, b) => a.salary - b.salary,
            render: (v) => <span style={{ fontWeight: 600 }}>{formatCurrency(v)}</span>,
        },
        {
            title: 'Carga Horária',
            key: 'hours',
            render: (_, record) => (
                <span style={{ fontSize: 13 }}>
                    {record.work_hours_per_day}h/dia • {record.work_days_per_month}d/mês
                </span>
            ),
        },
        {
            title: 'Acesso',
            key: 'access',
            width: 80,
            align: 'center' as const,
            render: (_, record) => (
                record.user_id
                    ? <Tooltip title="Vinculado à plataforma"><CheckCircleOutlined style={{ color: '#52c41a', fontSize: 16 }} /></Tooltip>
                    : <Tooltip title="Sem acesso à plataforma"><CloseCircleOutlined style={{ color: '#d9d9d9', fontSize: 16 }} /></Tooltip>
            ),
        },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            filters: Object.entries(statusLabels).map(([k, v]) => ({ text: v.label, value: k })),
            onFilter: (value, record) => record.status === value,
            render: (status: EmployeeStatus) => {
                const cfg = statusLabels[status]
                return <Tag color={cfg.color}>{cfg.label}</Tag>
            },
        },
        {
            title: 'Ações',
            key: 'actions',
            width: 220,
            render: (_, record) => (
                <Space>
                    <Button type="link" size="small" onClick={() => handleEdit(record)}>Editar</Button>
                    {canManagePermissions && record.user_id && (
                        <Link href={`/funcionarios/${record.id}/permissoes`}>
                            <Button type="link" size="small" icon={<LockOutlined />}>Permissões</Button>
                        </Link>
                    )}
                    {record.email && (
                        <Tooltip title="Enviar convite de acesso à plataforma">
                            <Button
                                type="link"
                                size="small"
                                icon={<MailOutlined />}
                                onClick={() => handleSendInvite(record)}
                            >
                                Convidar
                            </Button>
                        </Tooltip>
                    )}
                    <Popconfirm title="Desativar funcionário?" onConfirm={() => handleDelete(record.id)}>
                        <Button type="link" size="small" danger>Desativar</Button>
                    </Popconfirm>
                </Space>
            ),
        },
    ]

    function handleSearch(value: string) {
        setSearchText(value)
    }

    async function handleEdit(record: Employee) {
        setEditingId(record.id)
        form.setFieldsValue({
            ...record,
            hire_date: undefined,
            birth_date: undefined,
            commission_payment_mode: record.commission_payment_mode ?? 'FULL',
        })

        const perms = buildEmptyPerms()
        let accessMode: 'all' | 'specific' = 'all'
        let itemIds: string[] = []

        if (record.user_id && tenantId) {
            const { data: userRow } = await supabase
                .from('users')
                .select('role')
                .eq('id', record.user_id)
                .single()
            const role = (userRow?.role ?? 'user') as string
            setUserType(role === 'admin' ? 'admin' : 'user')

            const { data: modPerms } = await supabase
                .from('user_module_permissions')
                .select('module, can_view, can_edit')
                .eq('user_id', record.user_id)
                .eq('tenant_id', tenantId)
            if (modPerms) {
                modPerms.forEach(p => {
                    perms[p.module] = { can_view: p.can_view ?? false, can_edit: p.can_edit ?? false }
                })
            }
            const { data: itemAccess } = await supabase
                .from('user_item_access')
                .select('item_id, access_all_items')
                .eq('user_id', record.user_id)
                .eq('tenant_id', tenantId)
            if (itemAccess && itemAccess.length > 0) {
                if (itemAccess.some(a => a.access_all_items)) {
                    accessMode = 'all'
                } else {
                    accessMode = 'specific'
                    itemIds = itemAccess.filter(a => a.item_id).map(a => a.item_id!)
                }
            }
        } else if (record.pending_permissions) {
            const pending = record.pending_permissions
            if (pending.modules) {
                Object.entries(pending.modules).forEach(([mod, p]: [string, any]) => {
                    perms[mod] = { can_view: p.can_view ?? false, can_edit: p.can_edit ?? false }
                })
            }
            accessMode = pending.item_access_mode || 'all'
            itemIds = pending.item_ids || []
            if (pending.user_role === 'admin') {
                setUserType('admin')
            } else {
                setUserType('user')
            }
        } else {
            setUserType('user')
        }

        setModulePerms(perms)
        setItemAccessMode(accessMode)
        setSelectedItemIds(itemIds)

        // Load employee commission tables
        const { data: empTables } = await (supabase as any)
            .from('employee_commission_tables')
            .select('commission_table_id, commission_tables(type)')
            .eq('employee_id', record.id)
        const prodIds = (empTables || []).filter((et: any) => et.commission_tables?.type === 'PRODUCT').map((et: any) => et.commission_table_id)
        const svcIds = (empTables || []).filter((et: any) => et.commission_tables?.type === 'SERVICE').map((et: any) => et.commission_table_id)
        setSelectedProductTableIds(prodIds)
        setSelectedServiceTableIds(svcIds)

        setDrawerOpen(true)
    }

    async function handleDelete(id: string) {
        try {
            const res = await fetch('/api/employees/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ employee_id: id }),
            })
            const result = await res.json()
            if (!res.ok) throw new Error(result.error || 'Falha ao desativar')
            await reloadEmployees()
            messageApi.success('Funcionário desativado com sucesso!')
        } catch (error: any) {
            console.error('Erro ao desativar:', error)
            messageApi.error('Erro ao desativar: ' + (error.message || 'Erro desconhecido'))
        }
    }

    function handleAdd() {
        setEditingId(null)
        form.resetFields()
        setModulePerms(buildEmptyPerms())
        setItemAccessMode('all')
        setSelectedItemIds([])
        setSelectedProductTableIds([])
        setSelectedServiceTableIds([])
        setUserType('user')
        setDrawerOpen(true)
    }

    async function handleSave() {
        try {
            const values = await form.validateFields()
            setSaving(true)

            const tenant_id = tenantId ?? currentUser?.tenant_id

            if (!tenant_id) {
                messageApi.error('Sessão expirada. Faça logout e login novamente para sincronizar.')
                return
            }

            const bodyPayload: Record<string, unknown> = {
                employee: values,
                tenant_id,
                editing_id: editingId,
            }

            if (canManagePermissions) {
                bodyPayload.modulePermissions = modulePerms
                bodyPayload.itemAccessMode = itemAccessMode
                bodyPayload.selectedItemIds = selectedItemIds
                ;(bodyPayload.employee as any).user_role = userType
            }

            const res = await fetch('/api/employees/save', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(bodyPayload),
            })

            const result = await res.json()

            if (!res.ok) {
                throw new Error(result.error || 'Erro ao salvar funcionário')
            }

            // Save employee commission tables (two-phase: delete + insert)
            const savedEmployeeId = result.employee?.id || editingId
            if (savedEmployeeId) {
                const { error: deleteError } = await (supabase as any)
                    .from('employee_commission_tables')
                    .delete()
                    .eq('employee_id', savedEmployeeId)
                if (deleteError) throw new Error('Erro ao atualizar tabelas do funcionário: ' + deleteError.message)

                const allTableLinks = [
                    ...selectedProductTableIds.map((tid: string) => ({ tenant_id, employee_id: savedEmployeeId, commission_table_id: tid })),
                    ...selectedServiceTableIds.map((tid: string) => ({ tenant_id, employee_id: savedEmployeeId, commission_table_id: tid })),
                ]
                if (allTableLinks.length > 0) {
                    const { error: insertError } = await (supabase as any)
                        .from('employee_commission_tables')
                        .insert(allTableLinks)
                    if (insertError) throw new Error('Erro ao vincular tabelas ao funcionário: ' + insertError.message)
                }
            }

            messageApi.success(editingId ? 'Funcionário atualizado!' : 'Funcionário adicionado!')
            // O admin que salva o PRÓPRIO cadastro: o cadastro grava, as permissões dele não — a rota diz.
            if (result.aviso) messageApi.warning(String(result.aviso))
            await reloadEmployees()
            setDrawerOpen(false)
            form.resetFields()
            setModulePerms(buildEmptyPerms())
            setItemAccessMode('all')
            setSelectedItemIds([])
            setSelectedProductTableIds([])
            setSelectedServiceTableIds([])
        } catch (error: any) {
            console.error('Erro ao salvar:', error)
            messageApi.error('Erro ao salvar: ' + (error.message || 'Preencha todos os campos obrigatórios.'))
        } finally {
            setSaving(false)
        }
    }

    return (
        <Layout title="Funcionários" subtitle="Gestão de equipe e carga horária">
            {contextHolder}

            <div className="kpi-grid">
                <CardKPI title="Total Funcionários" value={totalEmployees} icon={<TeamOutlined />} variant="blue" />
                <CardKPI title="Ativos" value={activeCount} icon={<UserAddOutlined />} variant="green" />
                <CardKPI title="Folha Mensal" value={formatCurrency(totalSalary)} icon={<DollarOutlined />} variant="orange" />
                <CardKPI title="Horas/Mês (equipe)" value={`${totalMonthlyHours}h`} icon={<ClockCircleOutlined />} variant="blue" />
            </div>

            <div className="pc-card--table">
                <div className="filter-bar">
                    <Input
                        placeholder="Buscar por nome, cargo ou email..."
                        prefix={<SearchOutlined />}
                        value={searchText}
                        onChange={(e) => handleSearch(e.target.value)}
                        style={{ maxWidth: 400 }}
                        allowClear
                    />
                    <div style={{ flex: 1 }} />
                    {canEdit(MODULES.EMPLOYEES) && (
                        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
                            Novo Funcionário
                        </Button>
                    )}
                </div>
                {isMobile ? (
                    <div className="funcionarios-mobile-list">
                        {isLoading ? (
                            <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
                        ) : filteredData.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>Nenhum funcionário encontrado.</div>
                        ) : (
                            (filteredData as Employee[]).map((record) => {
                                const roleLabel = roleLabels[record.role as EmployeeRole]?.label
                                const subParts = [
                                    record.position || roleLabel || undefined,
                                    record.email || undefined,
                                ].filter(Boolean)
                                const menuItems: any[] = [
                                    {
                                        key: 'edit',
                                        label: 'Editar',
                                        onClick: () => handleEdit(record),
                                    },
                                ]
                                if (canManagePermissions && record.user_id) {
                                    menuItems.push({
                                        key: 'perms',
                                        label: 'Permissões',
                                        onClick: () => router.push(`/funcionarios/${record.id}/permissoes`),
                                    })
                                }
                                if (record.email) {
                                    menuItems.push({
                                        key: 'invite',
                                        label: 'Convidar',
                                        onClick: () => handleSendInvite(record),
                                    })
                                }
                                menuItems.push({
                                    key: 'del',
                                    label: 'Desativar',
                                    danger: true,
                                    onClick: () => handleDelete(record.id),
                                })
                                return (
                                    <div
                                        key={record.id}
                                        className="pc-row-compact"
                                        onClick={() => handleEdit(record)}
                                    >
                                        <div className="pc-row-compact__main">
                                            <span className="pc-row-compact__title">{record.name}</span>
                                            <span className="pc-row-compact__sub">{subParts.join(' · ')}</span>
                                        </div>
                                        <Dropdown
                                            menu={{ items: menuItems }}
                                            trigger={['click']}
                                            placement="bottomRight"
                                        >
                                            <span className="pc-row-compact__kebab" onClick={(e) => e.stopPropagation()}>
                                                <MoreOutlined />
                                            </span>
                                        </Dropdown>
                                    </div>
                                )
                            })
                        )}
                    </div>
                ) : (
                    <Table
                        columns={columns as any}
                        dataSource={filteredData}
                        rowKey="id"
                        pagination={{ pageSize: PAGE_SIZE, showTotal: (t) => `${t} funcionários` }}
                        size="middle"
                        loading={isLoading}
                    />
                )}
            </div>

            <Modal
                open={upgradeModalOpen}
                onCancel={() => setUpgradeModalOpen(false)}
                footer={[
                    <Button key="cancel" onClick={() => setUpgradeModalOpen(false)}>Cancelar</Button>,
                    <Button key="upgrade" type="primary" icon={<CrownOutlined />} onClick={() => { setUpgradeModalOpen(false); router.push(`${ROUTES.SETTINGS}?tab=planos`) }}>
                        Ver planos e fazer upgrade
                    </Button>,
                ]}
                title={
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <CrownOutlined style={{ color: '#f59e0b' }} />
                        <span>Limite de usuários atingido</span>
                    </div>
                }
            >
                <div style={{ padding: '12px 0' }}>
                    <p style={{ fontSize: 14, marginBottom: 16 }}>
                        Seu plano atual permite no máximo <strong>{upgradeInfo?.maxUsers}</strong> usuário(s) e você já possui <strong>{upgradeInfo?.currentUsers}</strong> ativo(s).
                    </p>
                    <p style={{ fontSize: 14, color: 'var(--color-neutral-400)' }}>
                        Para convidar mais funcionários, faça upgrade para um plano com mais usuários.
                    </p>
                </div>
            </Modal>

            <Drawer
            title={editingId ? 'Editar Funcionário' : 'Novo Funcionário'}
                width={680}
                open={drawerOpen}
                onClose={() => {
                    setDrawerOpen(false)
                    form.resetFields()
                    setModulePerms(buildEmptyPerms())
                    setItemAccessMode('all')
                    setSelectedItemIds([])
                    setSelectedProductTableIds([])
                    setSelectedServiceTableIds([])
                    setUserType('user')
                }}
                extra={
                    <Space>
                        <Button onClick={() => setDrawerOpen(false)}>Cancelar</Button>
                        <Button onClick={handleSave} type="primary" loading={saving}>Salvar</Button>
                    </Space>
                }
                >
                <Form
                    form={form}
                    layout="vertical"
                    initialValues={{ role: 'PRODUCTIVE', work_hours_per_day: 8, work_days_per_month: 22, commission_payment_mode: 'FULL' }}
                >
                    <Form.Item name="name" label="Nome Completo" rules={[{ required: true, message: 'Informe o nome' }]}>
                        <Input placeholder="Nome do funcionário" onChange={(e) => form.setFieldsValue({ name: capitalizeFirst(e.target.value) })} />
                    </Form.Item>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
                        <Form.Item name="position" label="Cargo">
                            <Input placeholder="Ex: Cabeleireiro, Atendente..." onChange={(e) => form.setFieldsValue({ position: capitalizeFirst(e.target.value) })} />
                        </Form.Item>
                        <Form.Item name="role" label="Setor" rules={[{ required: true }]}>
                            <Select>
                                <Select.Option value="PRODUCTIVE">Produtivo</Select.Option>
                                <Select.Option value="COMMERCIAL">Comercial</Select.Option>
                                <Select.Option value="ADMINISTRATIVE">Administrativo</Select.Option>
                            </Select>
                        </Form.Item>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
                        <Form.Item name="email" label="Email" rules={[{ required: true, message: 'Informe o email' }, { type: 'email', message: 'Email inválido' }]}>
                            <Input placeholder="email@exemplo.com" />
                        </Form.Item>
                        <Form.Item name="phone" label="Telefone">
                            <Input placeholder="(00) 00000-0000" />
                        </Form.Item>
                    </div>

                    <Form.Item name="document" label="CPF">
                        <Input placeholder="000.000.000-00" />
                    </Form.Item>

                    <Form.Item name="salary" label="Salário (R$)">
                        <InputNumber
                            min={0}
                            step={0.01}
                            precision={2}
                            style={{ width: '100%' }}
                            placeholder="0,00"
                            prefix="R$"
                            decimalSeparator=","
                            formatter={(value) => {
                                if (!value && value !== 0) return ''
                                const parts = String(value).split('.')
                                const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.')
                                const decPart = parts[1] !== undefined ? parts[1].padEnd(2, '0').slice(0, 2) : '00'
                                return `${intPart},${decPart}`
                            }}
                            parser={(value) => {
                                const clean = value?.replace(/R\$\s?/g, '').replace(/\./g, '').replace(',', '.') || '0'
                                return Number(clean) as any
                            }}
                        />
                    </Form.Item>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
                        <div>
                            <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>Tabelas de Produto</div>
                            <Select
                                mode="multiple"
                                placeholder="Selecione tabelas de produto..."
                                style={{ width: '100%' }}
                                value={selectedProductTableIds}
                                onChange={setSelectedProductTableIds}
                                options={productCommissionTables.map(t => ({ value: t.id, label: `${t.name} (${t.commission_percent}%)` }))}
                                allowClear
                                maxTagCount="responsive"
                            />
                        </div>
                        <div>
                            <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>Tabelas de Serviço</div>
                            <Select
                                mode="multiple"
                                placeholder="Selecione tabelas de serviço..."
                                style={{ width: '100%' }}
                                value={selectedServiceTableIds}
                                onChange={setSelectedServiceTableIds}
                                options={serviceCommissionTables.map(t => ({ value: t.id, label: `${t.name} (${t.commission_percent}%)` }))}
                                allowClear
                                maxTagCount="responsive"
                            />
                        </div>
                    </div>

                    <Form.Item
                        name="commission_payment_mode"
                        label="Pagamento ao Funcionário"
                        style={{ marginTop: 16 }}
                    >
                        <Radio.Group>
                            <Radio value="FULL">Valor total no mês da venda</Radio>
                            <Radio value="INSTALLMENT">Conforme parcelamento do cliente</Radio>
                        </Radio.Group>
                    </Form.Item>

                    {/* O PERFIL DO VENDEDOR POR FAMÍLIA (04/12/2026): só no funcionário já gravado — o perfil é dele, e grava família a família */}
                    {editingId
                        ? <PerfilPorFamilia employeeId={editingId} />
                        : <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginBottom: 16 }}>Salve o funcionário para definir como ele trabalha em cada família.</Typography.Text>}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
                        <Form.Item name="status" label="Status">
                            <Select>
                                <Select.Option value="ACTIVE">Ativo</Select.Option>
                                <Select.Option value="INACTIVE">Inativo</Select.Option>
                                <Select.Option value="ON_LEAVE">Afastado</Select.Option>
                            </Select>
                        </Form.Item>
                    </div>

                    {canManagePermissions && (
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Tipo de usuário</div>
                            <Radio.Group
                                value={userType}
                                onChange={(e) => setUserType(e.target.value)}
                            >
                                <Radio.Button value="user">Usuário</Radio.Button>
                                <Radio.Button value="admin">Admin</Radio.Button>
                            </Radio.Group>
                            <div style={{ fontSize: 12, color: 'var(--color-neutral-500)', marginTop: 4 }}>
                                Admin convidado tem acesso de administrador, limitado pelas permissões abaixo.
                            </div>
                        </div>
                    )}

                    <div style={{ background: 'rgba(255,255,255,0.04)', padding: 12, borderRadius: 8, marginBottom: 16 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Carga Horária</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
                            <Form.Item name="work_hours_per_day" label="Horas/Dia" style={{ marginBottom: 0 }}>
                                <InputNumber min={1} max={24} style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item name="work_days_per_month" label="Dias/Mês" style={{ marginBottom: 0 }}>
                                <InputNumber min={1} max={31} style={{ width: '100%' }} />
                            </Form.Item>
                        </div>
                    </div>

                    {canManagePermissions && (
                        <>
                            <Divider orientation="left" style={{ fontSize: 14, fontWeight: 600 }}>
                                Permissões de Acesso
                            </Divider>

                            <div style={{ border: '1px solid rgba(255,255,255,0.06)', borderRadius: 8, overflow: 'hidden', marginBottom: 16 }}>
                                {PERMISSION_SECTIONS
                                    // Paridade com o menu: módulo oculto pela segmentação não aparece aqui.
                                    .map(section => ({ ...section, modules: section.modules.filter(m => moduleVisibleForSegment(m, currentUser?.calcType)) }))
                                    .filter(section => section.modules.length > 0)
                                    .map((section, sIdx) => {
                                    const permState = (mod: string): EstadoDaPermissao => estadoDoModulo(modulePerms, mod)
                                    const setPermState = (mod: string, state: EstadoDaPermissao) => setModulePerms(prev => comEstado(prev, [mod], state))
                                    const estadoSecao = estadoDaSecao(modulePerms, section.modules)
                                    return (
                                        <div key={section.title}>
                                            <div data-secao-da-permissao={section.title} style={{
                                                background: 'var(--color-neutral-100, #f3f4f6)',
                                                padding: '8px 12px',
                                                fontWeight: 700,
                                                fontSize: 13,
                                                borderTop: sIdx > 0 ? '1px solid var(--color-neutral-200, #e5e7eb)' : 'none',
                                                color: 'var(--color-neutral-700, #374151)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 8,
                                            }}>
                                                <span>{section.title}</span>
                                                {/* 07/12/2026 (dono do produto): a seção inteira de uma vez; os itens ficam pré-acionados e ajustáveis */}
                                                <Radio.Group
                                                    size="small"
                                                    value={estadoSecao ?? undefined}
                                                    onChange={(e) => setModulePerms(prev => comEstado(prev, section.modules, e.target.value))}
                                                    optionType="button"
                                                    buttonStyle="solid"
                                                    aria-label={`Permissão da seção ${section.title}`}
                                                >
                                                    <Radio.Button value="none" style={{ fontSize: 11, padding: '0 8px' }}>Não ver</Radio.Button>
                                                    <Radio.Button value="view" style={{ fontSize: 11, padding: '0 8px' }}>Visualizar</Radio.Button>
                                                    <Radio.Button value="edit" style={{ fontSize: 11, padding: '0 8px' }}>Editar</Radio.Button>
                                                </Radio.Group>
                                            </div>
                                            {section.modules.map(mod => (
                                                <div
                                                    key={mod}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        padding: '8px 12px 8px 24px',
                                                        borderTop: '1px solid var(--color-neutral-200, #e5e7eb)',
                                                        fontSize: 13,
                                                    }}
                                                >
                                                    <span>{rotuloDoModulo(mod)}</span>
                                                    <Radio.Group
                                                        size="small"
                                                        value={permState(mod)}
                                                        onChange={(e) => setPermState(mod, e.target.value)}
                                                        optionType="button"
                                                        buttonStyle="solid"
                                                    >
                                                        <Radio.Button value="none" style={{ fontSize: 11, padding: '0 8px' }}>
                                                            Não ver
                                                        </Radio.Button>
                                                        <Radio.Button value="view" style={{ fontSize: 11, padding: '0 8px' }}>
                                                            Visualizar
                                                        </Radio.Button>
                                                        <Radio.Button value="edit" style={{ fontSize: 11, padding: '0 8px' }}>
                                                            Editar
                                                        </Radio.Button>
                                                    </Radio.Group>
                                                </div>
                                            ))}
                                        </div>
                                    )
                                })}
                            </div>

                            <div style={{ marginBottom: 16 }}>
                                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Itens para Orçamento</div>
                                <Radio.Group
                                    value={itemAccessMode}
                                    onChange={(e) => setItemAccessMode(e.target.value)}
                                    style={{ marginBottom: 12 }}
                                >
                                    <Radio value="all">Todos os itens</Radio>
                                    <Radio value="specific">Itens específicos</Radio>
                                </Radio.Group>

                                {itemAccessMode === 'specific' && (
                                    <div style={{
                                        maxHeight: 200,
                                        overflowY: 'auto',
                                        border: '1px solid var(--color-neutral-200, #e5e7eb)',
                                        borderRadius: 8,
                                        padding: 12,
                                    }}>
                                        <Checkbox.Group
                                            value={selectedItemIds}
                                            onChange={(values) => setSelectedItemIds(values as string[])}
                                            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                                        >
                                            {allItems.map((item: any) => (
                                                <Checkbox key={item.id} value={item.id}>
                                                    {item.name}
                                                </Checkbox>
                                            ))}
                                        </Checkbox.Group>
                                        {allItems.length === 0 && (
                                            <div style={{ color: 'var(--color-neutral-400)', fontSize: 13 }}>
                                                Nenhum item cadastrado.
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </>
                    )}

                    <Form.Item name="notes" label="Observações">
                        <Input.TextArea rows={3} placeholder="Notas sobre o funcionário..." />
                    </Form.Item>
                </Form>
            </Drawer>
        </Layout>
    )
}

export default Employees
