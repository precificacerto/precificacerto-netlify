/**
 * AS NOTAS DO PERÍODO E AS CONTAS A PAGAR DE CADA UMA (dono do produto, 28/12/2026): a lista das notas que entraram (XML e manual), o aceite
 * (contas a pagar ou sem financeiro, com o motivo) e, para quem vê o Fluxo de Caixa, as parcelas geradas — duplicata, vencimento, valor,
 * forma e o status (em aberto, paga, estornada, excluída no Financeiro) — com o link para o Fluxo de Caixa, onde a baixa continua sendo feita.
 * Lê `GET /api/estoque/notas`; a identificação da nota e do fornecedor é a gravada na nota.
 */
import React, { useEffect, useState } from 'react'
import { Alert, Empty, Spin, Table, Tag, Typography } from 'antd'
import Link from 'next/link'
import { formatBRL } from '@/utils/formatters'
import { ROTULO_DA_FORMA, cnpjFormatado } from '@/utils/estoque/condicao-de-pagamento'
import type { NotaComFinanceiro, ParcelaDaNota } from '@/lib/estoque/estoque-servidor'

const dataBR = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '—')

/** O status da parcela, lido do lançamento do Fluxo de Caixa. */
export function statusDaParcela(p: ParcelaDaNota): { rotulo: string; cor: string } {
    if (!p.lancamento) return { rotulo: 'excluída no Financeiro', cor: 'default' }
    if (!p.lancamento.ativo) return { rotulo: 'inativa', cor: 'default' }
    if (p.lancamento.pagoEm) return { rotulo: `paga em ${dataBR(p.lancamento.pagoEm)}`, cor: 'green' }
    return { rotulo: 'em aberto', cor: 'gold' }
}

export function NotasEContasAPagar({ de, ate, destaque }: { de: string; ate: string; destaque: string | null }) {
    const [dados, setDados] = useState<{ notas: NotaComFinanceiro[]; podeVerFinanceiro: boolean } | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    useEffect(() => {
        fetch(`/api/estoque/notas?de=${de}&ate=${ate}`).then(async (r) => {
            const j = await r.json()
            if (!r.ok) setErro(j.error ?? 'Falha ao ler as notas'); else setDados(j)
        }).catch(() => setErro('Falha ao ler as notas'))
    }, [de, ate])
    if (erro) return <Alert type={/migração/.test(erro) ? 'warning' : 'error'} showIcon message={erro} />
    if (!dados) return <Spin />
    const notas = destaque ? dados.notas.filter((n) => n.notaId === destaque) : dados.notas
    if (!notas.length) return <Empty description={destaque ? 'A nota não entrou no período escolhido.' : 'Nenhuma nota entrou no período.'} />
    return (
        <div data-notas-e-contas="">
            <Typography.Paragraph type="secondary">
                Notas que entraram de {dataBR(de)} a {dataBR(ate)}. A baixa (pagar) é feita no <Link href="/fluxo-de-caixa">Fluxo de Caixa</Link>.
                {!dados.podeVerFinanceiro ? ' Você não tem acesso ao Fluxo de Caixa: as parcelas não são mostradas.' : ''}
            </Typography.Paragraph>
            {notas.map((n) => (
                <div key={n.notaId} data-nota={n.notaId} style={{ border: '1px solid var(--color-border, #303030)', borderRadius: 6, padding: 10, marginBottom: 10 }}>
                    <div>
                        <strong>NF {n.numero}-{n.serie}</strong> · {n.fornecedor.razaoSocial} · CNPJ {cnpjFormatado(n.fornecedor.cnpj)}{n.fornecedor.uf ? ` · ${n.fornecedor.uf}` : ''}
                        {' '}<Tag>{n.origem === 'MANUAL' ? 'manual' : 'XML'}</Tag>
                    </div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        Emissão {dataBR(n.emitidaEm)} · entrada {dataBR(n.dataEntrada)} · total {n.valorTotal === null ? '—' : formatBRL(n.valorTotal)}{n.chave ? ` · chave ${n.chave}` : ''}
                    </Typography.Text>
                    <div style={{ marginTop: 6 }}>
                        {!n.financeiro ? <Tag>anterior ao aceite (sem condição registrada)</Tag>
                            : n.financeiro.modo === 'SEM_FINANCEIRO' ? <span data-sem-financeiro=""><Tag>sem financeiro</Tag><Typography.Text type="secondary">{n.financeiro.motivo}</Typography.Text></span>
                            : n.parcelas === null ? <Tag color="green">contas a pagar lançadas</Tag>
                            : (
                                <Table<ParcelaDaNota> rowKey="parcela" size="small" pagination={false} dataSource={n.parcelas} className="no-mobile-stack" data-parcelas-da-nota={n.notaId}
                                    columns={[
                                        { title: 'Parcela', key: 'p', width: 110, render: (_, p) => <span>{p.parcela}/{p.de}{p.origem === 'VINCULADA' ? <Tag style={{ marginLeft: 4 }} data-vinculada="">vinculada</Tag> : null}</span> },
                                        { title: 'Duplicata', key: 'd', width: 100, render: (_, p) => p.duplicata ?? '—' },
                                        { title: 'Vencimento', key: 'v', width: 110, render: (_, p) => dataBR(p.lancamento?.vencimento ?? null) },
                                        { title: 'Valor', key: 'r', width: 120, align: 'right', render: (_, p) => (p.lancamento ? formatBRL(p.lancamento.valor) : '—') },
                                        { title: 'Forma', key: 'f', width: 130, render: (_, p) => (p.lancamento?.forma ? ROTULO_DA_FORMA[p.lancamento.forma as keyof typeof ROTULO_DA_FORMA] ?? p.lancamento.forma : '—') },
                                        { title: 'Status', key: 's', render: (_, p) => { const s = statusDaParcela(p); return <Tag color={s.cor} data-status-da-parcela={s.rotulo}>{s.rotulo}</Tag> } },
                                    ]} />
                            )}
                    </div>
                </div>
            ))}
        </div>
    )
}
