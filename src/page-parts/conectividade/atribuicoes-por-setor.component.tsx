/**
 * Atribuições por setor — na aba "Conexão do orquestrador" da Conectividade I.A., logo abaixo do telefone do orquestrador
 * (dono do produto, 03/12/2026). Para cada setor dos agentes: o nome, a chave que habilita o setor e, dentro dele, quem pode
 * se relacionar, conversar ou dar comando ao agente daquele setor. Os agentes e os setores NÃO mudam aqui (a descrição deles
 * continua na aba "Agentes e setores"); isto só atribui a permissão setor × pessoa.
 *
 * O CARTÃO COMERCIAL É REAL (03/12/2026, noite — dono do produto: a tabela "Quem pode falar com o orçamentista" sai da célula de
 * cima porque esta seção exerce a mesma função). O agente do Comercial é o orçamentista que já roda: a chave de cada pessoa nele é a
 * MESMA autorização de antes — rota `/api/atendimentos-ia/orcamentista/autorizados` (POST ligar | desligar | atualizar-telefone), com
 * as mesmas travas: sem telefone a chave fica desligada e inoperante, com o link para o cadastro; telefone autorizado diferente do
 * cadastro mostra o aviso e "Usar o do cadastro", nunca sincroniza sozinho. O setor Comercial não tem chave de setor: está sempre ativo.
 *
 * OS DEMAIS SETORES SÃO DEMONSTRAÇÃO: nada vai ao banco; vivem só nesta aba do navegador (sessionStorage). A gravação de verdade pede
 * tabela própria (migração, nível 3) e espera o "vai" do dono do produto. Neles, só é atribuível quem tem telefone no cadastro.
 */
import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Alert, Button, Card, Space, Switch, Tag, Tooltip, Typography } from 'antd'
import Link from 'next/link'

import { ROUTES } from '@/constants/routes'
import { telefoneNormalizado } from '@/lib/atendimentos-ia/telefone-normalizado'
import { phoneMask } from '@/utils/phone-br'
import { SETORES_DOS_AGENTES } from '@/page-parts/fluxo-da-venda/demonstracao.component'

export const AVISO_DAS_ATRIBUICOES = 'Comercial é o orçamentista e grava de verdade. Os demais setores são demonstração: nada é gravado, fica só nesta aba do navegador.'
/** O setor cujo agente já roda: o orçamentista. A chave das pessoas nele é a autorização real. */
export const SETOR_DO_ORCAMENTISTA = SETORES_DOS_AGENTES[0].setor

export type AtribuicaoDoSetor = { habilitado: boolean; pessoas: string[] }
export type Atribuicoes = Record<string, AtribuicaoDoSetor>
export type PessoaDaLista = {
    employee_id: string; nome: string | null; cargo: string | null
    telefone: string | null; motivoSemTelefone: string | null
    autorizacao: { id: string; telefone: string; ativo: boolean } | null
    divergente: boolean; podeLigar: boolean; podeDesligar: boolean
}

// 07/12/2026 (dono do produto): todos os setores começam HABILITADOS (os agentes de cada um vão ser construídos agora).
const VAZIO: AtribuicaoDoSetor = { habilitado: true, pessoas: [] }
export const atribuicaoDo = (a: Atribuicoes, setor: string): AtribuicaoDoSetor => a[setor] ?? VAZIO

/** Liga ou desliga o setor. Desligar não apaga as pessoas: religar devolve a mesma lista. */
export function habilitarSetor(a: Atribuicoes, setor: string, ligado: boolean): Atribuicoes {
    return { ...a, [setor]: { ...atribuicaoDo(a, setor), habilitado: ligado } }
}

/** Dá ou tira o acesso de uma pessoa a um setor. */
export function atribuirPessoa(a: Atribuicoes, setor: string, employeeId: string, ligado: boolean): Atribuicoes {
    const atual = atribuicaoDo(a, setor)
    const sem = atual.pessoas.filter((p) => p !== employeeId)
    return { ...a, [setor]: { ...atual, pessoas: ligado ? [...sem, employeeId] : sem } }
}

/**
 * Quem fala com o agente do setor. Comercial (orçamentista): a autorização real, ativa. Demais: tem telefone, setor habilitado e
 * pessoa atribuída — as três.
 */
export function podeFalarComOSetor(a: Atribuicoes, setor: string, pessoa: PessoaDaLista): boolean {
    if (setor === SETOR_DO_ORCAMENTISTA) return pessoa.autorizacao?.ativo === true
    const s = atribuicaoDo(a, setor)
    return pessoa.telefone !== null && s.habilitado && s.pessoas.includes(pessoa.employee_id)
}

// ── estado da demonstração ────────────────────────────────────────────────────────────────
// v2 (07/12/2026): os nomes dos setores mudaram; o que estava guardado com os nomes antigos não vale mais.
const CHAVE = 'pc-demonstracao-atribuicoes-setores-v2'
let estado: Atribuicoes | null = null
const ouvintes = new Set<() => void>()
function ler(): Atribuicoes {
    if (estado) return estado
    try {
        const s = typeof window !== 'undefined' ? window.sessionStorage.getItem(CHAVE) : null
        estado = s ? (JSON.parse(s) as Atribuicoes) : {}
    } catch {
        estado = {}
    }
    return estado
}
const SERVIDOR: Atribuicoes = {}
export function gravarAtribuicoes(muda: (a: Atribuicoes) => Atribuicoes) {
    estado = muda(ler())
    try { window.sessionStorage.setItem(CHAVE, JSON.stringify(estado)) } catch { /* sem sessionStorage: fica só na memória */ }
    ouvintes.forEach((o) => o())
}
function useAtribuicoes(): Atribuicoes {
    return useSyncExternalStore((o) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }, ler, () => SERVIDOR)
}

const BASE = '/api/atendimentos-ia/orcamentista'
const linhaDaPessoa: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: '1px solid rgba(128,128,128,0.15)' }

function Telefone({ p, ocupado, atualizar }: { p: PessoaDaLista; ocupado: boolean; atualizar?: () => void }) {
    if (!p.telefone) {
        return (
            <span data-sem-telefone="">
                <Tooltip title={p.motivoSemTelefone ?? undefined}><Typography.Text type="secondary" style={{ fontSize: 12 }}>sem telefone</Typography.Text></Tooltip>{' '}
                <Link href={ROUTES.EMPLOYEES} style={{ fontSize: 12 }}>cadastro do funcionário</Link>
            </span>
        )
    }
    return (
        <span>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{[p.cargo, phoneMask(p.telefone)].filter(Boolean).join(' · ')}</Typography.Text>
            {atualizar && p.divergente && p.autorizacao && (
                <div data-divergente="">
                    <Typography.Text type="warning" style={{ fontSize: 12 }}>
                        Autorizado com {phoneMask(telefoneNormalizado(p.autorizacao.telefone) ?? p.autorizacao.telefone)}, diferente do cadastro.
                    </Typography.Text>{' '}
                    <Button size="small" type="link" loading={ocupado} onClick={atualizar}>Usar o do cadastro</Button>
                </div>
            )}
        </span>
    )
}

export function AtribuicoesPorSetor() {
    const atribuicoes = useAtribuicoes()
    const [pessoas, setPessoas] = useState<PessoaDaLista[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [ocupado, setOcupado] = useState<string | null>(null)

    const carregar = useCallback(async () => {
        try {
            const r = await fetch(`${BASE}/autorizados`)
            const corpo = (await r.json().catch(() => ({}))) as { linhas?: PessoaDaLista[]; error?: string }
            if (r.status === 404) { setPessoas([]); return }
            if (!r.ok) { setErro(String(corpo.error ?? 'Não foi possível ler a lista de pessoas.')); setPessoas([]); return }
            setPessoas(corpo.linhas ?? [])
        } catch {
            setErro('Não foi possível ler a lista de pessoas.'); setPessoas([])
        }
    }, [])
    useEffect(() => { void carregar() }, [carregar])

    const agir = async (p: PessoaDaLista, acao: 'ligar' | 'desligar' | 'atualizar-telefone') => {
        setErro(null); setOcupado(p.employee_id)
        try {
            const r = await fetch(`${BASE}/autorizados`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ employee_id: p.employee_id, acao }),
            })
            const corpo = (await r.json().catch(() => ({}))) as { error?: string }
            if (!r.ok) setErro(String(corpo.error ?? 'Não foi possível alterar o acesso.'))
        } catch {
            setErro('Não foi possível alterar o acesso.')
        }
        setOcupado(null)
        await carregar()
    }

    return (
        <div data-atribuicoes-por-setor="" style={{ marginTop: 16 }}>
            <Typography.Title level={5} style={{ marginBottom: 4 }}>Atribuições por setor</Typography.Title>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
                Quem pode se relacionar, conversar ou dar comando ao agente de cada setor, pelo telefone do orquestrador.
            </Typography.Paragraph>
            <Alert type="info" showIcon message={AVISO_DAS_ATRIBUICOES} style={{ marginBottom: 12 }} />
            {erro && <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} data-erro-das-atribuicoes="" />}
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))' }}>
                {SETORES_DOS_AGENTES.map(({ setor }) => {
                    const real = setor === SETOR_DO_ORCAMENTISTA
                    const s = atribuicaoDo(atribuicoes, setor)
                    const ativo = real || s.habilitado
                    const comAcesso = (pessoas ?? []).filter((p) => podeFalarComOSetor(atribuicoes, setor, p)).length
                    return (
                        <Card key={setor} size="small" data-setor={setor} data-real={real ? 'sim' : 'demonstracao'}
                            title={<span style={{ whiteSpace: 'normal' }}>{setor}</span>}
                            extra={real
                                ? <Tag color="green">Ativo · orçamentista</Tag>
                                : (
                                    <Space size={6}>
                                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>Habilitar acesso</Typography.Text>
                                        <Switch size="small" checked={s.habilitado} aria-label={`Habilitar acesso ao setor ${setor}`}
                                            onChange={(v) => gravarAtribuicoes((a) => habilitarSetor(a, setor, v))} />
                                    </Space>
                                )}>
                            {pessoas === null && <Typography.Text type="secondary">Carregando pessoas…</Typography.Text>}
                            {pessoas !== null && pessoas.length === 0 && <Typography.Text type="secondary">Nenhum funcionário ativo.</Typography.Text>}
                            {pessoas !== null && pessoas.length > 0 && (
                                <>
                                    <div style={{ marginBottom: 6 }}>
                                        <Tag color={ativo && comAcesso > 0 ? 'green' : 'default'} data-com-acesso={comAcesso}>
                                            {ativo ? `${comAcesso} com acesso` : 'Setor desabilitado'}
                                        </Tag>
                                    </div>
                                    {pessoas.map((p) => {
                                        if (real) {
                                            const ligado = p.autorizacao?.ativo === true
                                            const operavel = ligado ? p.podeDesligar : p.podeLigar
                                            return (
                                                <div key={p.employee_id} data-pessoa={p.employee_id} data-linha={p.employee_id} style={linhaDaPessoa}>
                                                    <div style={{ minWidth: 0 }}>
                                                        <div style={{ overflowWrap: 'anywhere' }}>{p.nome ?? 'Sem nome'}</div>
                                                        <Telefone p={p} ocupado={ocupado === p.employee_id} atualizar={() => { void agir(p, 'atualizar-telefone') }} />
                                                    </div>
                                                    <Switch size="small" checked={ligado} disabled={!operavel} loading={ocupado === p.employee_id}
                                                        aria-label={`Acesso de ${p.nome ?? 'sem nome'} ao setor ${setor}`} data-chave={p.employee_id}
                                                        onChange={() => { if (operavel) void agir(p, ligado ? 'desligar' : 'ligar') }} />
                                                </div>
                                            )
                                        }
                                        const temTelefone = p.telefone !== null
                                        return (
                                            <div key={p.employee_id} data-pessoa={p.employee_id} style={linhaDaPessoa}>
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ overflowWrap: 'anywhere' }}>{p.nome ?? 'Sem nome'}</div>
                                                    <Telefone p={p} ocupado={false} />
                                                </div>
                                                <Switch size="small" disabled={!s.habilitado || !temTelefone}
                                                    checked={temTelefone && s.pessoas.includes(p.employee_id)}
                                                    aria-label={`Acesso de ${p.nome ?? 'sem nome'} ao setor ${setor}`}
                                                    onChange={(v) => gravarAtribuicoes((a) => atribuirPessoa(a, setor, p.employee_id, v))} />
                                            </div>
                                        )
                                    })}
                                </>
                            )}
                        </Card>
                    )
                })}
            </div>
        </div>
    )
}
