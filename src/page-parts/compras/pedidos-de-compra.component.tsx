/**
 * PRODUÇÃO › PEDIDOS — a tela do comprador: a TABELA DOS DIAS (dono do produto, 25/12/2026), registrado como foi dito: "o perfil, o componente, a
 * ferragem não têm uma única linha. Isso não existe. Existe a tabela que funciona todos os dias daqui para frente." E: "O perfil da obra fica
 * dentro das colunas dos dias, a partir do dia em que deve iniciar a compra até a data limite em que deve efetivar a compra [...] Com o passar
 * dos dias ele vai evoluindo até a entrega, que é a última coluna. A obra que está sendo entregue agora fica no topo; a que vai ser entregue mais
 * tarde fica embaixo".
 *
 * UMA LINHA POR OBRA (cliente, entrega), da entrega mais próxima (topo) para a mais distante; a obra entregue sai (`vendaEntregue`). Colunas
 * fixas: CLIENTE, ENTREGA e ATRASADO (as barras vencidas, por categoria); depois um dia por coluna de HOJE até a maior entrega (no mínimo +90).
 * Dentro da linha, as BARRAS de cada categoria (Perfil, Vidro…), empilhadas só quando se sobrepõem (`faixasDaObra`): negociação/compra em cinza,
 * recebimento (comprado) em azul, recebido em verde, vencido em vermelho; o recebimento previsto, antes da compra, tracejado; a entrega é o marco
 * da última coluna da obra. Clicar numa barra abre a categoria (um painel só): as datas, Comprado, Recebido, Reabrir e Materiais. Lendo uma coluna de cima para
 * baixo, o comprador vê o que negociar, comprar e receber naquele dia, obra por obra. As regras moram em `src/utils/pcp/pedidos-de-compra.ts`.
 */
import React, { useCallback, useMemo, useState } from 'react'
import { Alert, Button, Checkbox, DatePicker, Modal, Space, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import { dataBR, diaDaSemana } from '@/utils/pcp/datas-do-pcp'
import {
    acoesPorDia, barraDoDia, corDoEstado, diasDaLinhaDoTempo, faixasDaObra, linhaDoTempo,
    type Acao, type Barra, type FaseDoSegmento, type LinhaDoTempo, type PedidoDeCompra, type TipoDeBandeira,
} from '@/utils/pcp/pedidos-de-compra'
import type { MaterialDoRelatorio } from '@/lib/atendimentos-ia/relatorio-de-materiais'

export type DadosDosPedidos = {
    hoje: string
    estrutura: { previsao: boolean; prazos: boolean; cotacao: boolean; pedidos: boolean }
    podeEditar: boolean
    categorias: Array<{ chave: string; rotulo: string; ordem: number; usada: boolean }>
    pedidos: PedidoDeCompra[]
    avisos: string[]
}
export type MateriaisDaObra = { materiais: Array<MaterialDoRelatorio & { origem: string }>; itensSemCalculo: string[]; semCategoria: string[] }

const ROTULO_DO_STATUS = { ABERTO: 'Não comprado', COMPRADO: 'Comprado', RECEBIDO: 'Recebido (na empresa)' } as const
const ROTULO_DA_SITUACAO = { ABERTO: 'Nada comprado', EM_ANDAMENTO: 'Em andamento', COMPLETO: 'Completo: tudo recebido' } as const
const TAG_DA_SITUACAO = { ABERTO: 'default', EM_ANDAMENTO: 'blue', COMPLETO: 'green' } as const

export const ROTULO_DA_FASE: Record<FaseDoSegmento, string> = {
    COMPRA: 'negociar e comprar', RECEBIMENTO_PREVISTO: 'receber (previsto)', RECEBIMENTO: 'receber', RECEBIDO: 'na empresa',
}

/** O filtro: as fases (o antigo filtro por bandeira); o resumo do dia conta as bandeiras das mesmas fases. */
type FiltroDeFase = 'COMPRA' | 'RECEBIMENTO' | 'RECEBIDO' | 'ENTREGA'
const FILTROS: Array<{ value: FiltroDeFase; label: string }> = [
    { value: 'COMPRA', label: 'Negociação e compra' }, { value: 'RECEBIMENTO', label: 'Recebimento' }, { value: 'RECEBIDO', label: 'Recebido' }, { value: 'ENTREGA', label: 'Entrega' },
]
const FASES_DO_FILTRO: Record<FiltroDeFase, FaseDoSegmento[]> = { COMPRA: ['COMPRA'], RECEBIMENTO: ['RECEBIMENTO', 'RECEBIMENTO_PREVISTO'], RECEBIDO: ['RECEBIDO'], ENTREGA: [] }
const BANDEIRAS_DO_FILTRO: Record<FiltroDeFase, TipoDeBandeira[]> = { COMPRA: ['COTACAO', 'COMPRA'], RECEBIMENTO: ['RECEBIMENTO'], RECEBIDO: [], ENTREGA: ['ENTREGA'] }

type Celula = Pick<PedidoDeCompra, 'vendaId' | 'categoria' | 'chave'>

/** O que abre ao clicar numa barra: a categoria daquela obra, as datas e as ações. */
function PainelDaCategoria({ barra, rotulo, podeAgir, aoAgir, aoAbrirMateriais }: {
    barra: Barra; rotulo: string; podeAgir: boolean; aoAgir: Props['aoAgir']; aoAbrirMateriais: (c: Celula) => void
}) {
    const c = barra.pedido
    const [data, setData] = useState<Dayjs | null>(dayjs())
    const [erro, setErro] = useState<string | null>(null)
    const [gravando, setGravando] = useState(false)
    const agir = async (acao: Acao) => {
        if (acao !== 'REABRIR' && !data) { setErro('Informe a data.'); return }
        setGravando(true); setErro(null)
        const e = await aoAgir({ vendaId: c.vendaId, categoria: c.categoria, acao, data: acao === 'REABRIR' ? null : (data as Dayjs).format('YYYY-MM-DD') })
        setGravando(false); setErro(e)
    }
    const lim = (m: PedidoDeCompra['limiteCompra']) => (m.estado === 'DATA' ? dataBR(m.data) : 'prazo não configurado')
    return (
        <div data-painel-da-categoria={c.chave} style={{ width: 260, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
            <strong>{rotulo} · {c.cliente ?? 'cliente não informado'}</strong>
            <span data-status={c.status}>{ROTULO_DO_STATUS[c.status]}{c.recebidoEm ? ` em ${dataBR(c.recebidoEm)}` : c.compradoEm ? ` em ${dataBR(c.compradoEm)}` : ''}</span>
            <span style={{ color: 'var(--color-neutral-500)' }}>
                {c.inicioCotacao.estado === 'DATA' && <>Cotação desde {dataBR(c.inicioCotacao.data)} · </>}Comprar até {lim(c.limiteCompra)} · Receber até {lim(c.limiteRecebimento)} · Entrega {dataBR(c.entrega)}
            </span>
            {podeAgir && c.status !== 'RECEBIDO' && (
                <DatePicker size="small" value={data} onChange={setData} format="DD/MM/YYYY" disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
            )}
            {erro && <span style={{ color: '#dc2626' }} data-erro-da-acao="">{erro}</span>}
            <Space size={4} wrap>
                {podeAgir && c.status === 'ABERTO' && <Button size="small" type="primary" loading={gravando} data-acao="COMPRAR" onClick={() => agir('COMPRAR')}>Comprado</Button>}
                {podeAgir && c.status === 'COMPRADO' && <Button size="small" type="primary" loading={gravando} data-acao="RECEBER" onClick={() => agir('RECEBER')}>Recebido</Button>}
                {podeAgir && c.status !== 'ABERTO' && <Button size="small" danger loading={gravando} data-acao="REABRIR" onClick={() => agir('REABRIR')}>Reabrir</Button>}
                <Button size="small" type="link" data-abrir-materiais={c.chave} onClick={() => aoAbrirMateriais(c)}>Materiais</Button>
            </Space>
        </div>
    )
}

function ListaDeMateriais({ linha, lerMateriais }: { linha: Celula; lerMateriais: Props['lerMateriais'] }) {
    const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: MateriaisDaObra | null }>({ carregando: true, erro: null, dados: null })
    React.useEffect(() => {
        let vivo = true
        lerMateriais(linha.vendaId, linha.categoria).then((r) => { if (vivo) setEstado({ carregando: false, erro: typeof r === 'string' ? r : null, dados: typeof r === 'string' ? null : r }) })
        return () => { vivo = false }
    }, [linha.vendaId, linha.categoria, lerMateriais])
    if (estado.carregando) return <span style={{ color: 'var(--color-neutral-500)' }}>Lendo os materiais da obra…</span>
    if (estado.erro || !estado.dados) return <span style={{ color: '#dc2626' }} data-erro-dos-materiais="">{estado.erro}</span>
    const d = estado.dados
    return (
        <div data-materiais={linha.chave}>
            {d.materiais.length === 0 ? (
                <div style={{ color: 'var(--color-neutral-500)' }}>Nenhum material calculado nesta categoria para esta obra.</div>
            ) : (
                <table style={{ borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead><tr>{['Referência', 'Código', 'Descrição', 'Quantidade', 'Precificação'].map((t) => <th key={t} style={{ textAlign: 'left', padding: '2px 8px' }}>{t}</th>)}</tr></thead>
                    <tbody>
                        {d.materiais.map((m, k) => (
                            <tr key={k} data-material={m.codigo}>
                                <td style={{ padding: '2px 8px' }}>{m.referencia ?? ''}</td>
                                <td style={{ padding: '2px 8px', whiteSpace: 'nowrap' }}>{m.codigo}</td>
                                <td style={{ padding: '2px 8px' }}>{m.descricao ?? ''}</td>
                                <td style={{ padding: '2px 8px', whiteSpace: 'nowrap' }}>{m.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {m.unidade}</td>
                                <td style={{ padding: '2px 8px' }}>{m.origem}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {d.itensSemCalculo.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 12, color: 'var(--color-neutral-500)' }} data-itens-sem-calculo="">
                    Itens da venda sem lista de materiais calculada (não são precificação I.A.): {d.itensSemCalculo.join('; ')}.
                </div>
            )}
            {d.semCategoria.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 12, color: 'var(--color-neutral-500)' }} data-sem-categoria="">
                    Códigos sem categoria (ou em mais de uma) nesta obra, que não entram aqui: {d.semCategoria.join(', ')}.
                </div>
            )}
        </div>
    )
}

type Props = {
    dados: DadosDosPedidos
    aoAgir: (corpo: { vendaId: string; categoria: string; acao: Acao; data: string | null }) => Promise<string | null>
    lerMateriais: (vendaId: string, categoria: string) => Promise<MateriaisDaObra | string>
}

type Linha = LinhaDoTempo & { chave: string; faixas: Barra[][]; atrasadas: Barra[] }
const ALTURA_DA_FAIXA = 16

/** A TABELA DOS DIAS dos pedidos (a única visão da tela do comprador). */
export function LinhaDoTempoDosPedidos({ dados, aoAgir, lerMateriais }: Props) {
    const [filtros, setFiltros] = useState<FiltroDeFase[]>(FILTROS.map((f) => f.value))
    // UM painel só para a tabela inteira (um Popover por célula de barra seriam milhares de componentes)
    const [aberta, setAberta] = useState<Barra | null>(null)
    const [materiaisDe, setMateriaisDe] = useState<Celula | null>(null)
    const rotuloDe = useMemo(() => new Map(dados.categorias.map((c) => [c.chave, c.rotulo])), [dados.categorias])
    const blocos = useMemo(() => linhaDoTempo(dados.pedidos, dados.hoje), [dados])
    const dias = useMemo(() => diasDaLinhaDoTempo(dados.hoje, blocos), [dados.hoje, blocos])
    const fases = useMemo(() => new Set(filtros.flatMap((f) => FASES_DO_FILTRO[f])), [filtros])
    const tiposDeBandeira = useMemo(() => new Set(filtros.flatMap((f) => BANDEIRAS_DO_FILTRO[f])), [filtros])
    const resumo = useMemo(
        () => acoesPorDia(blocos.map((b) => ({ ...b, sublinhas: b.sublinhas.map((x) => ({ ...x, bandeiras: x.bandeiras.filter((y) => tiposDeBandeira.has(y.tipo)) })) }))),
        [blocos, tiposDeBandeira],
    )
    const linhas: Linha[] = useMemo(() => blocos.map((b) => ({ ...b, chave: b.venda.vendaId, ...faixasDaObra(b.sublinhas, dados.hoje, (f) => fases.has(f)) })), [blocos, dados.hoje, fases])
    const totalAtrasadas = linhas.reduce((n, l) => n + l.atrasadas.length, 0)
    const podeAgir = dados.podeEditar && dados.estrutura.pedidos
    const rotulo = (cat: string) => rotuloDe.get(cat) ?? cat

    /** A barra (ou o chip do atrasado) que abre o painel da categoria. */
    const comPainel = (b: Barra, conteudo: React.ReactElement, chave: string) => (
        <div key={chave} onClick={() => setAberta(b)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setAberta(b) }}>{conteudo}</div>
    )

    const colunas: ColumnsType<Linha> = [
        {
            title: 'Cliente / obra', key: 'nome', fixed: 'left', width: 200,
            render: (_: unknown, l) => (
                <div data-pedido-da-venda={l.venda.vendaId}>
                    <strong>{l.venda.cliente ?? 'cliente não informado'}</strong>
                    {l.venda.codigoDaVenda && <span style={{ color: 'var(--color-neutral-500)' }}> · {l.venda.codigoDaVenda}</span>}
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Tag color={TAG_DA_SITUACAO[l.venda.situacao]} data-situacao-do-pedido={l.venda.situacao} style={{ marginInlineEnd: 0 }}>{ROTULO_DA_SITUACAO[l.venda.situacao]}</Tag>
                        <span data-progresso="" style={{ fontSize: 11, color: 'var(--color-neutral-500)' }}>{l.venda.recebidas} de {l.venda.total} recebidas</span>
                    </div>
                </div>
            ),
        },
        {
            // "do lado esquerdo vai ser [...] o nome do cliente e o time, que é a data da entrega"
            title: 'Entrega', key: 'entrega', fixed: 'left', width: 78,
            render: (_: unknown, l) => <div data-entrega-da-venda={l.venda.entrega} style={{ whiteSpace: 'nowrap' }}><strong>{dataBR(l.venda.entrega)}</strong><div style={{ fontSize: 11 }}>{diaDaSemana(l.venda.entrega)}</div></div>,
        },
        {
            title: <span>Atrasado{totalAtrasadas > 0 && <div data-atrasadas-total="" style={{ color: '#dc2626', fontSize: 11 }}>{totalAtrasadas}</div>}</span>,
            key: 'atrasado', fixed: 'left', width: 120,
            render: (_: unknown, l) => (l.atrasadas.length === 0 ? null : (
                <div data-coluna-atrasado="" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {l.atrasadas.map((b, i) => comPainel(b, (
                        <span data-barra-atrasada={b.chave} data-fase={b.fase}
                            style={{ cursor: 'pointer', background: corDoEstado('VENCIDO'), color: '#fff', borderRadius: 3, padding: '0 4px', fontSize: 11, whiteSpace: 'nowrap' }}>
                            {rotulo(b.categoria)} · {b.fase === 'COMPRA' ? 'comprar' : 'receber'} até {dataBR(b.fim).slice(0, 5)}
                        </span>
                    ), `atrasada-${b.chave}-${i}`))}
                </div>
            )),
        },
        ...dias.map((dia, k) => ({
            // o cabeçalho do dia: a data, o dia da semana e quantas ações do comprador caem nele ("na coluna do dia 1 eu tenho que comprar...")
            title: (
                <Tooltip title={dataBR(dia)}>
                    <div data-cabecalho-do-dia={dia} style={{ fontSize: 10, lineHeight: 1.2, fontWeight: k === 0 ? 700 : 400 }}>
                        <div>{k === 0 ? 'Hoje' : `${dia.slice(8, 10)}/${dia.slice(5, 7)}`}</div>
                        <div style={{ color: 'var(--color-neutral-500)' }}>{diaDaSemana(dia)}</div>
                        {(resumo.porDia.get(dia) ?? 0) > 0 && <div data-acoes-do-dia={resumo.porDia.get(dia)} style={{ background: '#111827', color: '#fff', borderRadius: 8, marginTop: 1 }}>{resumo.porDia.get(dia)}</div>}
                    </div>
                </Tooltip>
            ),
            key: `d-${dia}`, width: 34, align: 'center' as const,
            onHeaderCell: () => ({ style: k === 0 ? { background: 'rgba(234, 88, 12, 0.25)' } : {} }),
            onCell: () => ({ 'data-coluna-hoje': k === 0 ? 'sim' : undefined, style: { padding: '2px 0', overflow: 'visible', position: 'relative', background: k === 0 ? 'rgba(234, 88, 12, 0.10)' : undefined } } as React.HTMLAttributes<HTMLElement>),
            render: (_: unknown, l: Linha) => (
                <div data-dia={dia} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {filtros.includes('ENTREGA') && dia === l.venda.entrega && (
                        <Tooltip title={`Entrega ${dataBR(dia)}`}>
                            <div data-marco-da-entrega="" style={{ height: ALTURA_DA_FAIXA, background: '#111827', color: '#fff', fontSize: 10, lineHeight: `${ALTURA_DA_FAIXA}px`, borderRadius: 3 }}>E</div>
                        </Tooltip>
                    )}
                    {l.faixas.map((faixa, i) => {
                        const b = barraDoDia(faixa, dia)
                        if (!b) return <div key={i} style={{ height: ALTURA_DA_FAIXA }} />
                        const comeca = dia === b.inicioVisivel
                        const acaba = dia === b.fim
                        // a MESMA cor da célula do PCP (`corDoEstado`)
                        const corDaBarra = corDoEstado(b.cor)
                        const barra = (
                            <div data-barra={b.chave} data-fase={b.fase} data-cor={corDaBarra} data-previsto={b.previsto ? 'sim' : 'nao'} data-dia-da-barra={dia}
                                style={{
                                    position: 'relative', height: ALTURA_DA_FAIXA, cursor: 'pointer',
                                    background: b.previsto ? 'transparent' : corDaBarra,
                                    border: b.previsto ? `1px dashed ${corDaBarra}` : undefined,
                                    borderRadius: `${comeca ? 4 : 0}px ${acaba ? 4 : 0}px ${acaba ? 4 : 0}px ${comeca ? 4 : 0}px`,
                                    marginLeft: comeca ? 1 : 0, marginRight: acaba ? 1 : 0,
                                }}>
                                {comeca && (
                                    <span data-rotulo-da-barra="" style={{ position: 'absolute', left: 3, top: 0, zIndex: 2, whiteSpace: 'nowrap', pointerEvents: 'none',
                                        fontSize: 10, lineHeight: `${ALTURA_DA_FAIXA}px`, color: b.previsto ? corDaBarra : '#fff', fontWeight: 600 }}>
                                        {rotulo(b.categoria)}{b.desde ? ` · desde ${dataBR(b.desde).slice(0, 5)}` : ''}
                                    </span>
                                )}
                            </div>
                        )
                        return comPainel(b, barra, `${b.chave}-${b.fase}-${dia}`)
                    })}
                </div>
            ),
        })),
    ]

    return (
        <>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
                <span style={{ fontSize: 12 }}>Mostrar:</span>
                <Checkbox.Group data-filtro-das-fases="" value={filtros} onChange={(v) => setFiltros(FILTROS.map((f) => f.value).filter((f) => (v as FiltroDeFase[]).includes(f)))} options={FILTROS} />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12, fontSize: 12 }} data-legenda="">
                <span style={{ background: corDoEstado('NAO_COMPRADO'), color: '#fff', borderRadius: 3, padding: '0 6px' }}>não comprado (negociar e comprar)</span>
                <span style={{ border: `1px dashed ${corDoEstado('NAO_COMPRADO')}`, color: corDoEstado('NAO_COMPRADO'), borderRadius: 3, padding: '0 6px' }}>recebimento previsto</span>
                <span style={{ background: corDoEstado('COMPRADO'), color: '#fff', borderRadius: 3, padding: '0 6px' }}>comprado (aguardando)</span>
                <span style={{ background: corDoEstado('RECEBIDO'), color: '#fff', borderRadius: 3, padding: '0 6px' }}>recebido (na empresa)</span>
                <span style={{ background: corDoEstado('VENCIDO'), color: '#fff', borderRadius: 3, padding: '0 6px' }}>atrasado (prazo vencido)</span>
                <span style={{ background: '#111827', color: '#fff', borderRadius: 3, padding: '0 6px' }}>E entrega</span>
                <span style={{ color: 'var(--color-neutral-500)' }}>clique numa barra para comprar, receber, reabrir ou ver os materiais</span>
            </div>
            <Table<Linha>
                rowKey="chave"
                dataSource={linhas}
                columns={colunas}
                pagination={false}
                bordered
                size="small"
                scroll={{ x: 'max-content' }}
                locale={{ emptyText: 'Nenhum pedido: cada venda efetivada com previsão de entrega vira um pedido aqui.' }}
            />
            <Modal open={!!aberta} onCancel={() => setAberta(null)} footer={null} width={320} destroyOnClose title={aberta ? rotulo(aberta.categoria) : ''}>
                {aberta && <PainelDaCategoria key={aberta.chave} barra={aberta} rotulo={rotulo(aberta.categoria)} podeAgir={podeAgir}
                    aoAgir={async (c) => { const e = await aoAgir(c); if (!e) setAberta(null); return e }}
                    aoAbrirMateriais={(c) => { setAberta(null); setMateriaisDe(c) }} />}
            </Modal>
            <Modal open={!!materiaisDe} onCancel={() => setMateriaisDe(null)} footer={null} width={760} destroyOnClose
                title={materiaisDe ? `Materiais — ${rotulo(materiaisDe.categoria)}` : ''}>
                {materiaisDe && <ListaDeMateriais linha={materiaisDe} lerMateriais={lerMateriais} />}
            </Modal>
        </>
    )
}

/** A tela: os avisos do servidor e a linha do tempo. */
export function PainelDosPedidos(props: Props) {
    const { dados } = props
    return (
        <>
            {dados.avisos.map((a) => <Alert key={a} type="warning" showIcon style={{ marginBottom: 12 }} message={a} data-aviso-dos-pedidos="" />)}
            {!dados.podeEditar && <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Você pode ver os pedidos, mas não marcá-los como comprados ou recebidos (permissão do módulo Pedidos)." />}
            <LinhaDoTempoDosPedidos {...props} />
        </>
    )
}

/** O carregador da página: busca, age e recarrega (a página e o teste usam o mesmo). */
export function usePedidosDeCompra() {
    const [dados, setDados] = useState<DadosDosPedidos | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const carregar = useCallback(async () => {
        try {
            const r = await fetch('/api/compras/pedidos')
            const corpo = await r.json().catch(() => ({}))
            if (!r.ok) { setErro(corpo.error ?? `Falha ao ler os pedidos (${r.status}).`); return }
            setErro(null); setDados(corpo as DadosDosPedidos)
        } catch {
            setErro('Falha ao ler os pedidos.')
        }
    }, [])
    const aoAgir = useCallback<Props['aoAgir']>(async (corpo) => {
        try {
            const r = await fetch('/api/compras/pedidos', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo.data === null ? { vendaId: corpo.vendaId, categoria: corpo.categoria, acao: corpo.acao } : corpo) })
            const c = await r.json().catch(() => ({}))
            if (!r.ok) return c.error ?? `Falha ao gravar o pedido (${r.status}).`
            await carregar()
            return null
        } catch {
            return 'Falha ao gravar o pedido.'
        }
    }, [carregar])
    const lerMateriais = useCallback<Props['lerMateriais']>(async (vendaId, categoria) => {
        try {
            const r = await fetch(`/api/compras/pedidos/materiais?venda=${encodeURIComponent(vendaId)}&categoria=${encodeURIComponent(categoria)}`)
            const c = await r.json().catch(() => ({}))
            if (!r.ok) return c.error ?? `Falha ao ler os materiais (${r.status}).`
            return c as MateriaisDaObra
        } catch {
            return 'Falha ao ler os materiais.'
        }
    }, [])
    return { dados, erro, carregar, aoAgir, lerMateriais }
}
