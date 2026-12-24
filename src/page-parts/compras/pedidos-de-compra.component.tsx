/**
 * PRODUÇÃO › PEDIDOS — a tela do comprador, um FUNIL CRONOLÓGICO que termina na entrega (dono do produto, 25/12/2026), registrado como foi dito:
 * "vai ter que ser um pouco diferente o modelo que eu havia dito. Vamos lá. Do lado esquerdo vai ser o dia, vai ser o nome do cliente e o time,
 * que é a data da entrega. E aí começa o dia tal, aqui, o dia 1 [...] eu tenho que comprar as coisas que vão sair lá em 3 de março. Então lá na
 * última coluna nós temos que ter a data de saída, é a data de entrega [...] um efeito cascata. Eu vou ter que comprar 60 dias antes o perfil, 20
 * dias antes o vidro [...] eu sei que na coluna do dia 1 eu tenho que fazer isso, na coluna do dia 2 eu tenho que fazer isso".
 *
 * Colunas fixas: CLIENTE / material, ENTREGA (data e dia da semana) e ATRASADO (as bandeiras de antes de hoje não efetivadas, em vermelho);
 * depois um dia por coluna, de HOJE (em destaque) até a maior entrega das vendas abertas (no mínimo +90), com a data, o dia da semana e quantas
 * ações do comprador caem no dia. Um bloco por venda, na ordem da ENTREGA, com uma sublinha por categoria; em cada sublinha a cascata reversa
 * (C início da cotação → $ limite de compra → R limite de recebimento → E entrega) — a escada que anda para a entrega. As cores são as do PCP
 * ("verde recebido, azul comprado, cinza não comprado, vermelho prazo vencido"). As regras moram em `src/utils/pcp/pedidos-de-compra.ts` (puras
 * e testadas); as ações gravam pela rota, e o PCP lê o mesmo estado (`lerQuadroDoPcp`).
 */
import React, { useCallback, useMemo, useState } from 'react'
import { Alert, Button, Checkbox, DatePicker, Modal, Popover, Space, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import { dataBR, diaDaSemana } from '@/utils/pcp/datas-do-pcp'
import {
    ORDEM_DAS_BANDEIRAS, ROTULO_DA_BANDEIRA, acoesPorDia, diasDaLinhaDoTempo, ehAtrasada, linhaDoTempo,
    type Acao, type Bandeira, type PedidoDaVenda, type PedidoDeCompra, type SublinhaDoTempo, type TipoDeBandeira,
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
export const LETRA_DA_BANDEIRA: Record<TipoDeBandeira, string> = { COTACAO: 'C', COMPRA: '$', RECEBIMENTO: 'R', ENTREGA: 'E' }

/**
 * AS CORES, definidas pelo dono do produto (24/12/2026), as mesmas do PCP: "verde recebido, azul comprado, cinza não comprado, vermelho prazo
 * vencido". A bandeira vencida e não efetivada é vermelha; as outras levam a cor do estado da categoria (`COR_DO_ESTADO`).
 */
export const COR_DO_ESTADO: Record<PedidoDeCompra['status'], string> = { RECEBIDO: '#16a34a', COMPRADO: '#2563eb', ABERTO: '#9ca3af' }
export const COR_VENCIDO = '#dc2626'
export function corDaBandeira(b: Bandeira, status: PedidoDeCompra['status']): string {
    return ehAtrasada(b) ? COR_VENCIDO : COR_DO_ESTADO[status]
}

function Quadradinho({ b, status }: { b: Bandeira; status: PedidoDeCompra['status'] }) {
    const frase = `${ROTULO_DA_BANDEIRA[b.tipo]} — ${dataBR(b.data)}${b.efetivada ? ' (efetivada)' : ehAtrasada(b) ? ' (vencida: ir atrás do material)' : ''}`
    return (
        <Tooltip title={frase}>
            <div data-bandeira={b.tipo} data-dia-da-bandeira={b.data} data-efetivada={b.efetivada ? 'sim' : 'nao'} data-atrasada={ehAtrasada(b) ? 'sim' : 'nao'}
                data-cor={corDaBandeira(b, status)}
                style={{ width: 22, height: 20, margin: '1px auto', borderRadius: 4, background: corDaBandeira(b, status), color: '#fff', outline: b.situacao === 'HOJE' && !b.efetivada ? '2px solid #111827' : undefined, fontSize: 11, lineHeight: '20px', textAlign: 'center', fontWeight: 700 }}>
                {LETRA_DA_BANDEIRA[b.tipo]}
            </div>
        </Tooltip>
    )
}

type Celula = Pick<PedidoDeCompra, 'vendaId' | 'categoria' | 'chave'>

function AcaoComData({ rotulo, acao, linha, aoAgir }: { rotulo: string; acao: Acao; linha: Celula; aoAgir: Props['aoAgir'] }) {
    const [aberto, setAberto] = useState(false)
    const [data, setData] = useState<Dayjs | null>(dayjs())
    const [gravando, setGravando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const confirmar = async () => {
        if (!data) { setErro('Informe a data.'); return }
        setGravando(true); setErro(null)
        const e = await aoAgir({ vendaId: linha.vendaId, categoria: linha.categoria, acao, data: data.format('YYYY-MM-DD') })
        setGravando(false)
        if (e) setErro(e); else setAberto(false)
    }
    return (
        <Popover
            open={aberto}
            onOpenChange={setAberto}
            trigger="click"
            content={(
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 220 }} data-acao-aberta={acao}>
                    <span style={{ fontSize: 12 }}>{acao === 'COMPRAR' ? 'Data em que a compra foi efetivada' : 'Data em que o material chegou'}</span>
                    <DatePicker value={data} onChange={setData} format="DD/MM/YYYY" disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
                    {erro && <span style={{ color: '#dc2626', fontSize: 12 }} data-erro-da-acao="">{erro}</span>}
                    <Button type="primary" size="small" loading={gravando} onClick={confirmar} data-confirmar-acao={acao}>Confirmar</Button>
                </div>
            )}
        >
            <Button size="small" data-acao={acao}>{rotulo}</Button>
        </Popover>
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

type Linha =
    | { tipo: 'venda'; chave: string; venda: PedidoDaVenda; atrasadas: number }
    | { tipo: 'sub'; chave: string; sub: SublinhaDoTempo }

/** A LINHA DO TEMPO dos pedidos (a única visão da tela do comprador). */
export function LinhaDoTempoDosPedidos({ dados, aoAgir, lerMateriais }: Props) {
    const [tipos, setTipos] = useState<TipoDeBandeira[]>([...ORDEM_DAS_BANDEIRAS])
    const [erroGeral, setErroGeral] = useState<string | null>(null)
    const [materiaisDe, setMateriaisDe] = useState<Celula | null>(null)
    const rotuloDe = useMemo(() => new Map(dados.categorias.map((c) => [c.chave, c.rotulo])), [dados.categorias])
    const blocos = useMemo(() => linhaDoTempo(dados.pedidos, dados.hoje), [dados])
    const dias = useMemo(() => diasDaLinhaDoTempo(dados.hoje, blocos), [dados.hoje, blocos])
    const visiveisNosBlocos = useMemo(
        () => blocos.map((b) => ({ ...b, sublinhas: b.sublinhas.map((x) => ({ ...x, bandeiras: x.bandeiras.filter((y) => tipos.includes(y.tipo)) })) })),
        [blocos, tipos],
    )
    const resumo = useMemo(() => acoesPorDia(visiveisNosBlocos), [visiveisNosBlocos])
    const linhas: Linha[] = blocos.flatMap((b) => [
        { tipo: 'venda' as const, chave: b.venda.vendaId, venda: b.venda, atrasadas: b.sublinhas.reduce((n, x) => n + x.bandeiras.filter(ehAtrasada).length, 0) },
        ...b.sublinhas.map((sub) => ({ tipo: 'sub' as const, chave: sub.pedido.chave, sub })),
    ])
    const visiveis = (bs: Bandeira[]) => bs.filter((b) => tipos.includes(b.tipo))
    const podeAgir = dados.podeEditar && dados.estrutura.pedidos

    const colunas: ColumnsType<Linha> = [
        {
            title: 'Cliente / material', key: 'nome', fixed: 'left', width: 240,
            render: (_: unknown, l) => {
                if (l.tipo === 'venda') {
                    const v = l.venda
                    return (
                        <div data-pedido-da-venda={v.vendaId} style={{ whiteSpace: 'nowrap' }}>
                            <strong>{v.cliente ?? 'cliente não informado'}</strong>
                            {v.codigoDaVenda && <span style={{ color: 'var(--color-neutral-500)' }}> · {v.codigoDaVenda}</span>}
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <Tag color={TAG_DA_SITUACAO[v.situacao]} data-situacao-do-pedido={v.situacao} style={{ marginInlineEnd: 0 }}>{ROTULO_DA_SITUACAO[v.situacao]}</Tag>
                                <span data-progresso="" style={{ fontSize: 12, color: 'var(--color-neutral-500)' }}>{v.recebidas} de {v.total} recebidas · {v.compradas} compradas</span>
                            </div>
                        </div>
                    )
                }
                const c = l.sub.pedido
                return (
                    <div data-pedido={c.chave} data-status={c.status} style={{ paddingInlineStart: 12, whiteSpace: 'nowrap' }}>
                        <span>{rotuloDe.get(c.categoria) ?? c.categoria}</span>
                        <span style={{ fontSize: 11, color: c.status === 'RECEBIDO' ? '#16a34a' : c.status === 'COMPRADO' ? '#2563eb' : 'var(--color-neutral-500)' }}>
                            {' · '}{ROTULO_DO_STATUS[c.status]}{c.recebidoEm ? ` ${dataBR(c.recebidoEm)}` : c.compradoEm ? ` ${dataBR(c.compradoEm)}` : ''}
                        </span>
                        {l.sub.bandeiras.length <= 1 && <span style={{ fontSize: 11, color: 'var(--color-neutral-500)' }}> · prazo não configurado</span>}
                        <div><Space size={4} wrap>
                            {podeAgir && c.status === 'ABERTO' && <AcaoComData rotulo="Comprado" acao="COMPRAR" linha={c} aoAgir={aoAgir} />}
                            {podeAgir && c.status === 'COMPRADO' && <AcaoComData rotulo="Recebido" acao="RECEBER" linha={c} aoAgir={aoAgir} />}
                            {podeAgir && c.status !== 'ABERTO' && (
                                <Button size="small" danger type="text" data-acao="REABRIR"
                                    onClick={async () => setErroGeral(await aoAgir({ vendaId: c.vendaId, categoria: c.categoria, acao: 'REABRIR', data: null }))}>
                                    Reabrir
                                </Button>
                            )}
                            <Button size="small" type="link" data-abrir-materiais={c.chave} onClick={() => setMateriaisDe(c)}>Materiais</Button>
                        </Space></div>
                    </div>
                )
            },
        },
        {
            // "do lado esquerdo vai ser [...] o nome do cliente e o time, que é a data da entrega"
            title: 'Entrega', key: 'entrega', fixed: 'left', width: 82,
            render: (_: unknown, l) => (l.tipo === 'venda'
                ? <div data-entrega-da-venda={l.venda.entrega} style={{ whiteSpace: 'nowrap' }}><strong>{dataBR(l.venda.entrega)}</strong><div style={{ fontSize: 11 }}>{diaDaSemana(l.venda.entrega)}</div></div>
                : null),
        },
        {
            title: <span>Atrasado{resumo.atrasadas > 0 && <div data-atrasadas-total="" style={{ color: '#dc2626', fontSize: 11 }}>{resumo.atrasadas} ações</div>}</span>,
            key: 'atrasado', fixed: 'left', width: 90, align: 'center',
            render: (_: unknown, l) => {
                if (l.tipo === 'venda') return l.atrasadas > 0 ? <Tag color="red" data-atrasadas-da-venda="">{l.atrasadas}</Tag> : null
                const atrasadas = visiveis(l.sub.bandeiras).filter(ehAtrasada)
                if (atrasadas.length === 0) return null
                return <div data-coluna-atrasado="" style={{ display: 'flex', gap: 2, justifyContent: 'center' }}>{atrasadas.map((b) => <Quadradinho key={b.tipo} b={b} status={l.sub.pedido.status} />)}</div>
            },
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
            onCell: () => ({ 'data-coluna-hoje': k === 0 ? 'sim' : undefined, style: { padding: 0, background: k === 0 ? 'rgba(234, 88, 12, 0.10)' : undefined } } as React.HTMLAttributes<HTMLElement>),
            render: (_: unknown, l: Linha) => {
                if (l.tipo === 'venda') return null
                const doDia = visiveis(l.sub.bandeiras).filter((b) => b.data === dia)
                return doDia.length ? <div data-dia={dia}>{doDia.map((b) => <Quadradinho key={b.tipo} b={b} status={l.sub.pedido.status} />)}</div> : null
            },
        })),
    ]

    return (
        <>
            {erroGeral && <Alert type="error" showIcon closable onClose={() => setErroGeral(null)} style={{ marginBottom: 12 }} message={erroGeral} data-erro-geral="" />}
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
                <span style={{ fontSize: 12 }}>Bandeiras:</span>
                <Checkbox.Group
                    data-filtro-das-bandeiras=""
                    value={tipos}
                    onChange={(v) => setTipos(ORDEM_DAS_BANDEIRAS.filter((t) => (v as TipoDeBandeira[]).includes(t)))}
                    options={ORDEM_DAS_BANDEIRAS.map((t) => ({ value: t, label: `${LETRA_DA_BANDEIRA[t]} ${ROTULO_DA_BANDEIRA[t]}` }))}
                />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12, fontSize: 12 }} data-legenda="">
                <Tag color="green">recebido</Tag><Tag color="blue">comprado</Tag><Tag>não comprado</Tag>
                <Tag color="red">prazo vencido: ir atrás do material</Tag><span style={{ color: 'var(--color-neutral-500)' }}>contorno escuro = vence hoje</span>
            </div>
            <Table<Linha>
                rowKey="chave"
                dataSource={linhas}
                columns={colunas}
                pagination={false}
                bordered
                size="small"
                scroll={{ x: 'max-content' }}
                rowClassName={(l) => (l.tipo === 'venda' ? 'linha-da-venda' : 'sublinha-da-categoria')}
                onRow={(l) => (l.tipo === 'venda' ? { style: { background: 'rgba(148, 163, 184, 0.08)' } } : {})}
                locale={{ emptyText: 'Nenhum pedido: cada venda efetivada com previsão de entrega vira um pedido aqui.' }}
            />
            <Modal open={!!materiaisDe} onCancel={() => setMateriaisDe(null)} footer={null} width={760} destroyOnClose
                title={materiaisDe ? `Materiais — ${rotuloDe.get(materiaisDe.categoria) ?? materiaisDe.categoria}` : ''}>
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
