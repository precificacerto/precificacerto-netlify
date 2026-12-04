/**
 * O PERFIL DO VENDEDOR POR FAMÍLIA, dentro do cadastro do funcionário (dono do produto, 04/12/2026): um contêiner por família da empresa, um em cima
 * do outro, cada um com o formato da comissão (proporcional ou congelada), a comissão, o lucro projetado e a reserva técnica. Cada família salva
 * sozinha. É daqui que o levantamento puxa as condições do vendedor naquela família.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, InputNumber, Select, Space, Spin, Typography } from 'antd'
import {
    CAMPOS_DO_PERFIL_NA_TELA, FRASE_SEM_A_MIGRACAO, FRASE_SEM_FAMILIA, MODOS_DA_COMISSAO,
    type FamiliaDoPerfil, type PerfilPorFamiliaLido, type ValoresDoPerfil,
} from '@/lib/perfil-do-vendedor-por-familia'

export const rotaDoPerfilPorFamilia = (employeeId: string) => `/api/employees/${encodeURIComponent(employeeId)}/perfil-por-familia`
const VAZIO: ValoresDoPerfil = { comissao_modo: null, comissao_percentual: null, lucro_projetado_percentual: null, reserva_tecnica_percentual: null }
const iguais = (a: ValoresDoPerfil, b: ValoresDoPerfil) => CAMPOS_DO_PERFIL_NA_TELA.every(({ campo }) => a[campo] === b[campo])

function ContainerDaFamilia({ employeeId, f, recarregar }: { employeeId: string; f: FamiliaDoPerfil; recarregar: () => Promise<void> }) {
    const gravado = f.valores ?? VAZIO
    const [valores, setValores] = useState<ValoresDoPerfil>(gravado)
    const [salvando, setSalvando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    useEffect(() => { setValores(f.valores ?? VAZIO) }, [f.valores])
    const mudou = !iguais(valores, gravado)
    const salvar = async () => {
        setSalvando(true); setErro(null)
        try {
            // só o que mudou vai no corpo: o resto fica como está no banco
            const mudados = Object.fromEntries(CAMPOS_DO_PERFIL_NA_TELA.filter(({ campo }) => valores[campo] !== gravado[campo]).map(({ campo }) => [campo, valores[campo]]))
            const r = await fetch(rotaDoPerfilPorFamilia(employeeId), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ familia: f.familia, valores: mudados }) })
            const c = (await r.json().catch(() => ({}))) as { error?: string }
            if (!r.ok) { setErro(c.error ?? 'O perfil não foi gravado.'); return }
            await recarregar()
        } catch { setErro('O perfil não foi gravado.') } finally { setSalvando(false) }
    }
    return (
        <Card size="small" title={f.rotulo} data-perfil-da-familia={f.familia} style={{ width: '100%' }}>
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
                {f.valores === null && <Typography.Text type="secondary" style={{ fontSize: 12 }}>Sem perfil nesta família: o levantamento pergunta o formato da comissão e usa zero nos percentuais.</Typography.Text>}
                {CAMPOS_DO_PERFIL_NA_TELA.map(({ campo, rotulo }) => (
                    <div key={campo} data-campo={`${f.familia}:${campo}`}>
                        <Typography.Text style={{ display: 'block', fontSize: 12 }}>{rotulo}</Typography.Text>
                        {campo === 'comissao_modo'
                            ? <Select aria-label={`${rotulo} — ${f.rotulo}`} allowClear placeholder="Escolha" style={{ width: '100%' }} value={valores.comissao_modo ?? undefined}
                                options={MODOS_DA_COMISSAO.map((m) => ({ value: m.valor, label: m.rotulo }))}
                                onChange={(v) => setValores((x) => ({ ...x, comissao_modo: (v ?? null) as ValoresDoPerfil['comissao_modo'] }))} />
                            : <InputNumber aria-label={`${rotulo} — ${f.rotulo}`} min={0} max={100} step={0.01} precision={2} decimalSeparator="," style={{ width: '100%' }}
                                value={valores[campo] ?? null} onChange={(n) => setValores((x) => ({ ...x, [campo]: typeof n === 'number' ? n : null }))} />}
                    </div>
                ))}
                <Button type="primary" disabled={!mudou} loading={salvando} onClick={() => { void salvar() }} data-salvar-perfil={f.familia}>Salvar {f.rotulo}</Button>
                {erro && <Alert type="error" showIcon message={erro} />}
            </Space>
        </Card>
    )
}

export function PerfilPorFamilia({ employeeId }: { employeeId: string }) {
    const [lido, setLido] = useState<PerfilPorFamiliaLido | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const carregar = useCallback(async () => {
        try {
            const r = await fetch(rotaDoPerfilPorFamilia(employeeId))
            const c = (await r.json().catch(() => ({}))) as PerfilPorFamiliaLido & { error?: string }
            if (!r.ok) { setErro(c.error ?? 'Não foi possível ler o perfil do vendedor.'); return }
            setLido(c); setErro(null)
        } catch { setErro('Não foi possível ler o perfil do vendedor.') }
    }, [employeeId])
    useEffect(() => { void carregar() }, [carregar])

    return (
        <div data-perfil-por-familia="" style={{ marginTop: 8, marginBottom: 16 }}>
            <Typography.Text strong style={{ display: 'block', marginBottom: 4 }}>Famílias — como ele trabalha em cada uma</Typography.Text>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginBottom: 8 }}>
                O levantamento puxa estas condições do vendedor na família de cada item. O que for dito na conversa vale no lugar delas.
            </Typography.Text>
            {erro && <Alert type="error" showIcon message={erro} />}
            {!erro && lido === null && <Spin size="small" />}
            {lido?.pendente && <Alert type="info" showIcon message={FRASE_SEM_A_MIGRACAO} />}
            {lido && 'familias' in lido && lido.familias.length === 0 && <Alert type="info" showIcon message={FRASE_SEM_FAMILIA} />}
            {lido && 'familias' in lido && (
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    {lido.familias.map((f: FamiliaDoPerfil) => <ContainerDaFamilia key={f.familia} employeeId={employeeId} f={f} recarregar={carregar} />)}
                </Space>
            )}
        </div>
    )
}
