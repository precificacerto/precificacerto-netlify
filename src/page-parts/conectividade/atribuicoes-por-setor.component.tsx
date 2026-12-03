/**
 * Atribuições por setor — na aba "Conexão do orquestrador" da Conectividade I.A., logo abaixo do telefone do orquestrador
 * (dono do produto, 03/12/2026). Para cada setor dos agentes: o nome, a chave que habilita o setor e, dentro dele, quem pode
 * se relacionar, conversar ou dar comando ao agente daquele setor. Os agentes e os setores NÃO mudam aqui (a descrição deles
 * continua na aba "Agentes e setores"); isto só atribui a permissão setor × pessoa.
 *
 * DEMONSTRAÇÃO: nada vai ao banco. O estado vive só nesta aba do navegador (sessionStorage). A gravação de verdade pede tabela
 * própria (migração, nível 3) e espera o "vai" do dono do produto.
 *
 * A lista de pessoas é a mesma da célula de cima (`/api/atendimentos-ia/orcamentista/autorizados`, só leitura aqui). Quem não está
 * liberado no telefone do orquestrador aparece com a chave desligada e inoperante: sem falar com o orquestrador, não fala com setor nenhum.
 */
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { Alert, Card, Space, Switch, Tag, Typography } from 'antd'

import { SETORES_DOS_AGENTES } from '@/page-parts/fluxo-da-venda/demonstracao.component'

export const AVISO_DAS_ATRIBUICOES = 'Demonstração de tela: nada é gravado. As atribuições ficam só nesta aba do navegador.'

export type AtribuicaoDoSetor = { habilitado: boolean; pessoas: string[] }
export type Atribuicoes = Record<string, AtribuicaoDoSetor>
export type PessoaDaLista = { employee_id: string; nome: string | null; cargo: string | null; liberadaNoOrquestrador: boolean }

const VAZIO: AtribuicaoDoSetor = { habilitado: false, pessoas: [] }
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

/** A pessoa fala com o agente do setor só se as três coisas valem: liberada no orquestrador, setor habilitado e atribuída a ele. */
export function podeFalarComOSetor(a: Atribuicoes, setor: string, pessoa: PessoaDaLista): boolean {
    const s = atribuicaoDo(a, setor)
    return pessoa.liberadaNoOrquestrador && s.habilitado && s.pessoas.includes(pessoa.employee_id)
}

// ── estado da demonstração ────────────────────────────────────────────────────────────────
const CHAVE = 'pc-demonstracao-atribuicoes-setores-v1'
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

type LinhaDoServidor = { employee_id: string; nome: string | null; cargo: string | null; autorizacao: { ativo: boolean } | null }

export function AtribuicoesPorSetor() {
    const atribuicoes = useAtribuicoes()
    const [pessoas, setPessoas] = useState<PessoaDaLista[] | null>(null)
    const [erro, setErro] = useState<string | null>(null)

    useEffect(() => {
        let vivo = true
        ;(async () => {
            try {
                const r = await fetch('/api/atendimentos-ia/orcamentista/autorizados')
                const corpo = (await r.json().catch(() => ({}))) as { linhas?: LinhaDoServidor[]; error?: string }
                if (!vivo) return
                if (!r.ok) { setErro(String(corpo.error ?? 'Não foi possível ler a lista de pessoas.')); setPessoas([]); return }
                setPessoas((corpo.linhas ?? []).map((l) => ({ employee_id: l.employee_id, nome: l.nome, cargo: l.cargo, liberadaNoOrquestrador: l.autorizacao?.ativo === true })))
            } catch {
                if (vivo) { setErro('Não foi possível ler a lista de pessoas.'); setPessoas([]) }
            }
        })()
        return () => { vivo = false }
    }, [])

    return (
        <div data-atribuicoes-por-setor="" style={{ marginTop: 16 }}>
            <Typography.Title level={5} style={{ marginBottom: 4 }}>Atribuições por setor</Typography.Title>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
                Quem pode se relacionar, conversar ou dar comando ao agente de cada setor. Só aparece habilitável quem está liberado no telefone do orquestrador, acima.
            </Typography.Paragraph>
            <Alert type="info" showIcon message={AVISO_DAS_ATRIBUICOES} style={{ marginBottom: 12 }} />
            {erro && <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} />}
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))' }}>
                {SETORES_DOS_AGENTES.map(({ setor }) => {
                    const s = atribuicaoDo(atribuicoes, setor)
                    const comAcesso = (pessoas ?? []).filter((p) => podeFalarComOSetor(atribuicoes, setor, p)).length
                    return (
                        <Card key={setor} size="small" data-setor={setor}
                            title={setor}
                            extra={(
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
                                        <Tag color={s.habilitado && comAcesso > 0 ? 'green' : 'default'} data-com-acesso={comAcesso}>
                                            {s.habilitado ? `${comAcesso} com acesso` : 'Setor desabilitado'}
                                        </Tag>
                                    </div>
                                    {pessoas.map((p) => (
                                        <div key={p.employee_id} data-pessoa={p.employee_id}
                                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '4px 0', borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ overflowWrap: 'anywhere' }}>{p.nome ?? 'Sem nome'}</div>
                                                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                                    {p.liberadaNoOrquestrador ? (p.cargo ?? '') : 'não liberada no orquestrador'}
                                                </Typography.Text>
                                            </div>
                                            <Switch size="small" disabled={!s.habilitado || !p.liberadaNoOrquestrador}
                                                checked={p.liberadaNoOrquestrador && s.pessoas.includes(p.employee_id)}
                                                aria-label={`Acesso de ${p.nome ?? 'sem nome'} ao setor ${setor}`}
                                                onChange={(v) => gravarAtribuicoes((a) => atribuirPessoa(a, setor, p.employee_id, v))} />
                                        </div>
                                    ))}
                                </>
                            )}
                        </Card>
                    )
                })}
            </div>
        </div>
    )
}
