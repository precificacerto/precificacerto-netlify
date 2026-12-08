/**
 * As MÃOS DE OBRA PRODUTIVAS da empresa em Configurações → Equipe (dono do produto, 08/12/2026).
 *
 * Um escritório, várias vertentes de produção, cada uma com o seu rótulo ("Alumínio", "Vidro", "Secundária"...). A
 * principal é a equipe produtiva de cima: aqui só se troca o rótulo dela. As outras têm funcionários e horas por
 * funcionário no mês — os minutos delas. O custo vem das despesas do grupo de mão de obra produtiva marcadas com a
 * vertente; o Hub divide a média pelos minutos.
 *
 * Lê direto pela RLS do tenant; grava pela rota `/api/maos-de-obra` (admin da empresa, conferido no servidor).
 */
import React from 'react'
import { Alert, Button, Card, Input, InputNumber, Popconfirm, Space } from 'antd'
import { PlusOutlined, SaveOutlined, TeamOutlined } from '@ant-design/icons'
import { supabase } from '@/supabase/client'
import { chamarRota } from '@/page-parts/atendimentos-ia/api'
import {
    ROTULO_PADRAO_DA_PRINCIPAL,
    minutosMensaisDaVertente,
    rotuloValido,
    type MaoDeObraProdutiva,
} from '@/utils/maos-de-obra-produtivas'

export const ROTA_DAS_MAOS_DE_OBRA = '/api/maos-de-obra'

const COLUNAS = 'id, tenant_id, nome, principal, ordem, funcionarios, horas_mensais_por_funcionario, arquivada_em'

/** O pedaço do cliente que a leitura usa: a tabela é nova e o `database.types.ts` ainda não a conhece. */
type ClienteSemTipo = {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => PromiseLike<{ data: unknown; error: unknown }> } }
}

/** As mãos de obra da empresa (ativas e arquivadas). Lança o erro do banco; quem chama decide o que mostrar. */
export async function lerMaosDeObra(tenantId: string): Promise<MaoDeObraProdutiva[]> {
    const { data, error } = await (supabase as unknown as ClienteSemTipo)
        .from('mao_de_obra_produtiva').select(COLUNAS).eq('tenant_id', tenantId)
    if (error) throw error
    return (data ?? []) as MaoDeObraProdutiva[]
}

const rotulo = (texto: string) => <div style={{ fontSize: 12, color: 'var(--color-neutral-500)', marginBottom: 4 }}>{texto}</div>

function minutosComoTexto(f: number | null, h: number | null): string {
    const m = minutosMensaisDaVertente({ funcionarios: f, horas_mensais_por_funcionario: h })
    return m > 0 ? `${m.toLocaleString('pt-BR')} minutos no mês` : 'sem minutos: informe funcionários e horas'
}

function LinhaDaVertente({ v, aoGravar, aoArquivar }: {
    v: MaoDeObraProdutiva
    aoGravar: (c: { id: string; nome: string; funcionarios: number | null; horas: number | null }) => Promise<void>
    aoArquivar: (id: string) => Promise<void>
}) {
    const [nome, setNome] = React.useState(v.nome)
    const [funcionarios, setFuncionarios] = React.useState<number | null>(v.funcionarios)
    const [horas, setHoras] = React.useState<number | null>(v.horas_mensais_por_funcionario != null ? Number(v.horas_mensais_por_funcionario) : null)
    const [gravando, setGravando] = React.useState(false)
    const mudou = nome !== v.nome || funcionarios !== v.funcionarios || horas !== (v.horas_mensais_por_funcionario != null ? Number(v.horas_mensais_por_funcionario) : null)
    return (
        <div data-mao-de-obra={v.id} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end', marginBottom: 12 }}>
            <div>{rotulo('Rótulo')}<Input value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} /></div>
            <div>{rotulo('Funcionários')}<InputNumber min={1} precision={0} value={funcionarios} onChange={(x) => setFuncionarios(x ?? null)} style={{ width: '100%' }} /></div>
            <div>{rotulo('Horas por funcionário no mês')}<InputNumber min={0.01} max={744} value={horas} onChange={(x) => setHoras(x ?? null)} style={{ width: '100%' }} /></div>
            <Space>
                <Button icon={<SaveOutlined />} disabled={!mudou} loading={gravando}
                    onClick={async () => { setGravando(true); try { await aoGravar({ id: v.id, nome: nome.trim(), funcionarios, horas }) } finally { setGravando(false) } }}>
                    Salvar
                </Button>
                <Popconfirm title="Arquivar esta mão de obra?" description="Os lançamentos dela continuam no histórico; não se lança mais nela." okText="Arquivar" cancelText="Cancelar" onConfirm={() => aoArquivar(v.id)}>
                    <Button danger>Arquivar</Button>
                </Popconfirm>
            </Space>
            <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--color-neutral-500)', marginTop: -4 }}>{minutosComoTexto(funcionarios, horas)}</div>
        </div>
    )
}

export function MaosDeObraProdutivas({ tenantId }: { tenantId: string | null }) {
    const [linhas, setLinhas] = React.useState<MaoDeObraProdutiva[] | null>(null)
    const [erro, setErro] = React.useState<string | null>(null)
    const [nomePrincipal, setNomePrincipal] = React.useState('')
    const [novo, setNovo] = React.useState<{ nome: string; funcionarios: number | null; horas: number | null }>({ nome: '', funcionarios: null, horas: null })
    const [gravando, setGravando] = React.useState(false)

    const recarregar = React.useCallback(async () => {
        if (!tenantId) return
        try {
            const l = await lerMaosDeObra(tenantId)
            setLinhas(l)
            setNomePrincipal(l.find((x) => x.principal)?.nome ?? ROTULO_PADRAO_DA_PRINCIPAL)
        } catch {
            // Sem a tabela (migração pendente) o cartão não aparece; o resto da tela segue.
            setLinhas(null)
        }
    }, [tenantId])

    React.useEffect(() => { recarregar() }, [recarregar])

    async function enviar(corpo: Record<string, unknown>) {
        setErro(null)
        try {
            await chamarRota(ROTA_DAS_MAOS_DE_OBRA, 'POST', corpo)
            await recarregar()
        } catch (e) {
            setErro((e as Error).message)
            throw e
        }
    }

    if (!linhas) return null
    const nomeDaPrincipalGravado = linhas.find((x) => x.principal)?.nome ?? ROTULO_PADRAO_DA_PRINCIPAL
    const outras = linhas
        .filter((l) => !l.principal && !l.arquivada_em)
        .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'))
    const novoValido = rotuloValido(novo.nome.trim()) && (novo.funcionarios ?? 0) >= 1 && (novo.horas ?? 0) > 0

    return (
        <Card size="small" data-maos-de-obra-produtivas style={{ borderRadius: 12, marginBottom: 20, border: '1px solid #C7D2FE', background: 'linear-gradient(135deg, rgba(99,102,241,0.04), rgba(99,102,241,0.01))' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <TeamOutlined style={{ fontSize: 18, color: '#6366F1' }} />
                <h4 style={{ fontWeight: 600, margin: 0, color: '#e2e8f0' }}>Mãos de obra produtivas</h4>
            </div>
            <p style={{ color: 'var(--color-neutral-500)', fontSize: 13, marginBottom: 16 }}>
                Cada vertente de produção tem o seu grupo de pessoas e o seu rótulo. O custo de cada uma vem das despesas de mão de obra
                produtiva lançadas com ela; o custo por minuto é a média do Hub dividida pelos minutos dela. Despesa lançada sem escolha é da principal.
            </p>

            {erro && <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} />}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, alignItems: 'end', marginBottom: 20 }}>
                <div>{rotulo('Rótulo da principal (a equipe produtiva acima)')}<Input value={nomePrincipal} maxLength={60} onChange={(e) => setNomePrincipal(e.target.value)} /></div>
                <Button icon={<SaveOutlined />} disabled={nomePrincipal.trim() === nomeDaPrincipalGravado || !rotuloValido(nomePrincipal.trim())}
                    onClick={(): void => { enviar({ acao: 'renomear_principal', nome: nomePrincipal.trim() }).catch((): void => undefined) }}>
                    Salvar rótulo
                </Button>
            </div>

            {outras.map((v) => (
                <LinhaDaVertente key={v.id} v={v}
                    aoGravar={(c) => enviar({ acao: 'editar', ...c })}
                    aoArquivar={(id): Promise<void> => enviar({ acao: 'arquivar', id }).catch((): void => undefined)} />
            ))}

            <div style={{ borderTop: '1px dashed var(--color-neutral-200)', paddingTop: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, alignItems: 'end' }}>
                <div>{rotulo('Nova mão de obra (ex.: Secundária, Alumínio)')}<Input value={novo.nome} maxLength={60} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></div>
                <div>{rotulo('Funcionários')}<InputNumber min={1} precision={0} value={novo.funcionarios} onChange={(x) => setNovo({ ...novo, funcionarios: x ?? null })} style={{ width: '100%' }} /></div>
                <div>{rotulo('Horas por funcionário no mês')}<InputNumber min={0.01} max={744} value={novo.horas} onChange={(x) => setNovo({ ...novo, horas: x ?? null })} style={{ width: '100%' }} /></div>
                <Button type="primary" icon={<PlusOutlined />} disabled={!novoValido} loading={gravando}
                    onClick={async () => {
                        setGravando(true)
                        try {
                            await enviar({ acao: 'criar', nome: novo.nome.trim(), funcionarios: novo.funcionarios, horas: novo.horas })
                            setNovo({ nome: '', funcionarios: null, horas: null })
                        } catch { /* o erro já está no Alert */ } finally { setGravando(false) }
                    }}>
                    Acrescentar
                </Button>
            </div>
        </Card>
    )
}
