/**
 * /atendimentos-ia/relatorios-ia — os RELATÓRIOS I.A. (dono do produto, 11/11/2026), a terceira seção de Agentes I.A.: por CLIENTE ORÇADO
 * (um orçamento I.A.), as abas — o relatório de materiais (`RelatorioDeMateriais`), o relatório de corte (`RelatorioDeCorte`) e, desde 22/11/2026, as
 * barras do pedido (`BarrasDoPedidoDoOrcamento`); o orientativo de montagem (`OrientativoDeMontagem`, 22/11/2026); os dois primeiros
 * desde 16/11/2026. `TEXTO_DA_ABA_SEM_CONTEUDO` fica para uma aba nova que nasça sem conteúdo.
 *
 * Desde 17/11/2026 (dono do produto): "todos os clientes abertos na própria página. E selecionando ele, a gente acessa o relatório individual
 * de cada um." A lista é uma tabela (número, cliente, data, itens); a linha escolhida abre as duas abas, cada uma com o seu PDF.
 *
 * O AGRUPAMENTO POR FAMÍLIA (dono do produto, 02/12/2026, pedido 0111): uma caixa de marcar em cada linha. Com 2 ou mais marcados aparece a seção
 * "Relatório agrupado" (e só então), com as mesmas abas, somando os itens de todos por código + cor. SÓ DA MESMA FAMÍLIA: marcado um, a caixa dos
 * de outra família fica bloqueada, com a frase. Clicar na linha (fora da caixa) continua abrindo o relatório individual. É relatório de compra e
 * produção: não altera custo, preço nem nada gravado.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, Checkbox, Empty, Spin, Table, Tabs, Tooltip, Typography } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'

import { Layout } from '@/components/layout/layout.component'
import { PAGE_TITLES } from '@/constants/page-titles'
import { RelatorioDeMateriais } from '@/page-parts/atendimentos-ia/relatorio-de-materiais.component'
import { RelatorioDeCorte } from '@/page-parts/atendimentos-ia/relatorio-de-corte.component'
import { BarrasDoPedidoDoOrcamento } from '@/page-parts/atendimentos-ia/barras-do-pedido.component'
import { OrientativoDeMontagem } from '@/page-parts/atendimentos-ia/orientativo-de-montagem.component'

type OrcamentoParaRelatorio = { id: string; numero: number; numero_exibido?: string; familia?: string | null; familia_rotulo?: string | null; nome: string; criado_em: string; itens: number }
type Estado =
    | { tipo: 'carregando' }
    | { tipo: 'desligada' }
    | { tipo: 'sem-permissao' }
    | { tipo: 'erro'; mensagem: string }
    | { tipo: 'pronto'; orcamentos: OrcamentoParaRelatorio[] }

export const ABAS_DOS_RELATORIOS = [
    { key: 'materiais', label: 'Relatório de materiais' },
    { key: 'corte', label: 'Relatório de corte' },
    { key: 'barras', label: 'Barras do pedido' },
    { key: 'orientativo', label: 'Orientativo de montagem' },
] as const
export const TEXTO_DA_ABA_SEM_CONTEUDO = 'Este relatório ainda não foi construído: a seção e a navegação já existem, o conteúdo entra numa próxima entrega.'
export const TEXTO_SEM_ORCAMENTO = 'Escolha o cliente orçado na lista para ver os relatórios.'
export const TEXTO_SEM_CLIENTE = 'Nenhum orçamento ainda.'
/** A regra da família única (0111): a frase da caixa bloqueada. */
export const fraseDaCaixaBloqueada = (o: Pick<OrcamentoParaRelatorio, 'familia' | 'familia_rotulo'>) =>
    o.familia ? `agrupamento é por família: este orçamento é ${o.familia_rotulo ?? o.familia}` : 'agrupamento é por família: este orçamento não tem família'
export const MINIMO_PARA_AGRUPAR = 2
const numeroDe = (o: OrcamentoParaRelatorio) => o.numero_exibido ?? String(o.numero)
const dataBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

const RelatoriosIA: React.FC = () => {
    const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })
    const [escolhido, setEscolhido] = useState<string | null>(null)
    // os orçamentos marcados para o relatório agrupado, na ordem em que foram marcados
    const [marcados, setMarcados] = useState<string[]>([])
    const carregar = useCallback(async () => {
        try {
            const r = await fetch('/api/atendimentos-ia/orcamentos')
            const corpo = (await r.json().catch(() => ({}))) as Record<string, unknown>
            if (r.status === 404) return setEstado({ tipo: 'desligada' })
            if (r.status === 403) return setEstado({ tipo: 'sem-permissao' })
            if (!r.ok) return setEstado({ tipo: 'erro', mensagem: String(corpo.error ?? 'Não foi possível ler os orçamentos.') })
            setEstado({ tipo: 'pronto', orcamentos: (corpo.orcamentos ?? []) as OrcamentoParaRelatorio[] })
        } catch {
            setEstado({ tipo: 'erro', mensagem: 'Não foi possível ler os orçamentos.' })
        }
    }, [])
    useEffect(() => { void carregar() }, [carregar])
    const aberto = estado.tipo === 'pronto' ? estado.orcamentos.find((o) => o.id === escolhido) ?? null : null
    const todos = estado.tipo === 'pronto' ? estado.orcamentos : []
    const escolhidosParaAgrupar = marcados.map((id) => todos.find((o) => o.id === id)).filter((o): o is OrcamentoParaRelatorio => !!o)
    const familiaDoConjunto = escolhidosParaAgrupar[0]?.familia ?? null
    const agrupar = escolhidosParaAgrupar.length >= MINIMO_PARA_AGRUPAR
    // a caixa bloqueada: sem família, ou de família diferente da dos já marcados (nunca se mistura)
    const bloqueio = (o: OrcamentoParaRelatorio): string | null => (!o.familia ? fraseDaCaixaBloqueada(o) : familiaDoConjunto !== null && o.familia !== familiaDoConjunto ? fraseDaCaixaBloqueada(o) : null)
    const marcar = (o: OrcamentoParaRelatorio, ligar: boolean) => setMarcados((m) => (ligar ? (bloqueio(o) || m.includes(o.id) ? m : [...m, o.id]) : m.filter((id) => id !== o.id)))

    return (
        <Layout title={PAGE_TITLES.RELATORIOS_IA} subtitle="Agentes I.A.">
            <div data-pagina-dos-relatorios-ia="" data-estado={estado.tipo}>
                {estado.tipo === 'carregando' && <div style={{ padding: 32, textAlign: 'center' }}><Spin /></div>}
                {estado.tipo === 'desligada' && <Alert type="info" showIcon message="O Atendimentos I.A. não está ligado nesta conta." />}
                {estado.tipo === 'sem-permissao' && <Alert type="warning" showIcon message="Você não tem permissão para ver os Relatórios I.A." />}
                {estado.tipo === 'erro' && <Alert type="error" showIcon message={estado.mensagem} />}
                {/* UM CLIENTE DE CADA VEZ (dono do produto, 22/11/2026): com um cliente aberto, a lista SOME; trocar de cliente é "Voltar" */}
                {estado.tipo === 'pronto' && aberto === null && (
                    <Card size="small">
                        <Table<OrcamentoParaRelatorio> size="small" rowKey="id" data-lista-de-clientes=""
                            pagination={estado.orcamentos.length > 20 ? { pageSize: 20 } : false} locale={{ emptyText: TEXTO_SEM_CLIENTE }}
                            dataSource={estado.orcamentos}
                            onRow={(o) => ({ onClick: () => setEscolhido(o.id), style: { cursor: 'pointer' }, 'data-cliente': o.id } as React.HTMLAttributes<HTMLElement>)}
                            columns={[
                                {
                                    title: '', key: 'agrupar', width: 44,
                                    render: (_: unknown, o: OrcamentoParaRelatorio) => {
                                        const motivo = bloqueio(o)
                                        const caixa = (
                                            // a caixa NÃO abre o relatório individual: o clique dela não sobe para a linha
                                            <span onClick={(e) => e.stopPropagation()} data-caixa-de-agrupar={o.id} data-bloqueada={motivo ? '' : undefined} data-motivo-do-bloqueio={motivo ?? undefined}>
                                                <Checkbox checked={marcados.includes(o.id)} disabled={motivo !== null} aria-label={motivo ?? `Agrupar o orçamento ${numeroDe(o)}`} onChange={(e) => marcar(o, e.target.checked)} />
                                            </span>
                                        )
                                        return motivo ? <Tooltip title={motivo}>{caixa}</Tooltip> : caixa
                                    },
                                },
                                { title: 'Nº', key: 'numero', width: 90, render: (_: unknown, o: OrcamentoParaRelatorio) => o.numero_exibido ?? o.numero },
                                { title: 'Cliente', dataIndex: 'nome', key: 'nome' },
                                // UM ORÇAMENTO POR FAMÍLIA (23/11/2026): cada linha é uma família do levantamento; o orçamento de antes, sem família, fica em branco
                                { title: 'Família', key: 'familia', render: (_: unknown, o: OrcamentoParaRelatorio) => o.familia_rotulo ?? '' },
                                { title: 'Data', dataIndex: 'criado_em', key: 'criado_em', width: 110, render: (d: string) => dataBR(d) },
                                { title: 'Itens', dataIndex: 'itens', key: 'itens', width: 70, align: 'right' as const },
                                { title: '', key: 'abrir', width: 120, render: () => <Button size="small">Ver relatórios</Button> },
                            ]} />
                        <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 0 }} data-sem-orcamento="">{TEXTO_SEM_ORCAMENTO}</Typography.Paragraph>
                    </Card>
                )}
                {/* O RELATÓRIO AGRUPADO (0111): só com 2 ou mais marcados, e só da mesma família */}
                {estado.tipo === 'pronto' && aberto === null && agrupar && (
                    <Card size="small" style={{ marginTop: 16 }} title="Relatório agrupado" data-relatorio-agrupado={familiaDoConjunto ?? ''}>
                        <Typography.Paragraph strong data-cabecalho-do-agrupado="" style={{ marginBottom: 8 }}>
                            {`Pedido agrupado — ${escolhidosParaAgrupar[0].familia_rotulo ?? familiaDoConjunto} — ${escolhidosParaAgrupar.length} orçamentos: ${[...escolhidosParaAgrupar].sort((a, b) => a.numero - b.numero).map((o) => `${numeroDe(o)}/${o.nome}`).join(', ')}`}
                        </Typography.Paragraph>
                        <Tabs key={marcados.join(',')} items={ABAS_DOS_RELATORIOS.map((a) => {
                            const comum = { orcamentoId: marcados[0], numero: '', cliente: '', agrupado: { ids: marcados } }
                            return {
                                key: a.key, label: a.label,
                                children: (
                                    <div data-aba-do-agrupado={a.key}>
                                        {a.key === 'materiais' ? <RelatorioDeMateriais {...comum} /> : a.key === 'corte' ? <RelatorioDeCorte {...comum} /> : a.key === 'barras' ? <BarrasDoPedidoDoOrcamento {...comum} /> : <OrientativoDeMontagem {...comum} />}
                                    </div>
                                ),
                            }
                        })} />
                    </Card>
                )}
                {estado.tipo === 'pronto' && aberto !== null && (
                    <Card size="small">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
                            <Button icon={<ArrowLeftOutlined />} onClick={() => setEscolhido(null)} data-voltar-a-lista="">Voltar</Button>
                            <Typography.Title level={5} style={{ margin: 0 }} data-cliente-aberto="">{`Orçamento ${aberto.numero_exibido ?? aberto.numero} — ${aberto.nome}${aberto.familia_rotulo ? ` · ${aberto.familia_rotulo}` : ''}`}</Typography.Title>
                        </div>
                        <Tabs key={aberto.id} items={ABAS_DOS_RELATORIOS.map((a) => ({
                            key: a.key, label: a.label,
                            children: (
                                <div data-aba-do-relatorio={a.key}>
                                    {a.key === 'materiais' ? <RelatorioDeMateriais orcamentoId={aberto.id} numero={aberto.numero_exibido ?? aberto.numero} cliente={aberto.nome} /> : a.key === 'corte' ? <RelatorioDeCorte orcamentoId={aberto.id} numero={aberto.numero_exibido ?? aberto.numero} cliente={aberto.nome} /> : a.key === 'barras' ? <BarrasDoPedidoDoOrcamento orcamentoId={aberto.id} numero={aberto.numero_exibido ?? aberto.numero} cliente={aberto.nome} /> : a.key === 'orientativo' ? <OrientativoDeMontagem orcamentoId={aberto.id} numero={aberto.numero_exibido ?? aberto.numero} cliente={aberto.nome} /> : <Empty description={TEXTO_DA_ABA_SEM_CONTEUDO} />}
                                </div>
                            ),
                        }))} />
                    </Card>
                )}
            </div>
        </Layout>
    )
}

export default RelatoriosIA
