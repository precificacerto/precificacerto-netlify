/**
 * COMPRAS › PEDIDOS — a grade dos pedidos de compra (dono do produto, 24/12/2026), registrado como foi dito: "Vamos fazer aquela tabela, que
 * seria um calendário, numa versão em que a LINHA representa o CLIENTE e o MATERIAL, e a COLUNA representa o DIA, com 2 filtros: data limite de
 * compra, e o outro é data limite de recebimento — com ele já fica ajustado para a pessoa saber: o material não chegou, então eu tenho que ir
 * atrás desse material."
 *
 * Uma linha por pedido (obra × categoria), as colunas fixas à esquerda (cliente, material, entrega, o limite do modo e a situação) e uma coluna
 * por dia do período (7 dias antes de hoje a 60 depois, navegável de 30 em 30). A célula do dia limite leva a cor do destaque
 * (`destaqueDoPedido`, puro e testado): vencido em vermelho, hoje em laranja, próximos 7 dias em amarelo, no prazo em azul, efetivado em verde.
 * Abrir a linha mostra os materiais da obra naquela categoria (o cálculo das esquadrias da precificação I.A.). As ações — comprado, recebido,
 * reabrir — gravam pela rota, que confere o módulo e a obra.
 */
import React, { useCallback, useMemo, useState } from 'react'
import { Alert, Button, Checkbox, DatePicker, Popover, Radio, Space, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import { dataBR, periodoPadrao } from '@/utils/pcp/datas-do-pcp'
import {
    FRASE_DO_DESTAQUE, destaqueDoPedido, diasDaGrade, limiteNoModo,
    type Acao, type Destaque, type ModoDaGrade, type PedidoDeCompra,
} from '@/utils/pcp/pedidos-de-compra'
import type { MaterialDoRelatorio } from '@/lib/atendimentos-ia/relatorio-de-materiais'

export type DadosDosPedidos = {
    hoje: string
    estrutura: { pcp: boolean; pedidos: boolean }
    podeEditar: boolean
    categorias: Array<{ chave: string; rotulo: string; ordem: number; usada: boolean }>
    pedidos: PedidoDeCompra[]
    avisos: string[]
}
export type MateriaisDaObra = { materiais: Array<MaterialDoRelatorio & { origem: string }>; itensSemCalculo: string[]; semCategoria: string[] }

export const COR_DO_DESTAQUE: Record<Destaque, string> = {
    EFETIVADO: '#16a34a', VENCIDO: '#dc2626', HOJE: '#ea580c', PROXIMO: '#ca8a04', FUTURO: '#2563eb', SEM_PRAZO: 'transparent',
}
const TAG_DO_DESTAQUE: Record<Destaque, string> = { EFETIVADO: 'green', VENCIDO: 'red', HOJE: 'orange', PROXIMO: 'gold', FUTURO: 'blue', SEM_PRAZO: 'default' }
const ROTULO_DO_STATUS = { ABERTO: 'Em aberto', COMPRADO: 'Comprado', RECEBIDO: 'Recebido' } as const
const PASSO = 30
const ORDEM_DO_DESTAQUE: Record<Destaque, number> = { VENCIDO: 0, HOJE: 1, PROXIMO: 2, FUTURO: 3, SEM_PRAZO: 4, EFETIVADO: 5 }

type Linha = PedidoDeCompra & { destaque: Destaque; limite: string | null; efetivadoEm: string | null }

function AcaoComData({ rotulo, acao, linha, aoAgir }: { rotulo: string; acao: Acao; linha: Linha; aoAgir: Props['aoAgir'] }) {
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

function ListaDeMateriais({ linha, lerMateriais }: { linha: Linha; lerMateriais: Props['lerMateriais'] }) {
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

export function GradeDosPedidos({ dados, aoAgir, lerMateriais }: Props) {
    const [modo, setModo] = useState<ModoDaGrade>('COMPRA')
    const [deslocamento, setDeslocamento] = useState(0)
    const [mostrarEfetivados, setMostrarEfetivados] = useState(true)
    const [erroGeral, setErroGeral] = useState<string | null>(null)
    const rotuloDe = useMemo(() => new Map(dados.categorias.map((c) => [c.chave, c.rotulo])), [dados.categorias])
    const periodo = periodoPadrao(dados.hoje, deslocamento)
    const dias = useMemo(() => diasDaGrade(periodo.inicio, periodo.fim), [periodo.inicio, periodo.fim])
    const linhas: Linha[] = useMemo(() => dados.pedidos
        .map((p) => ({
            ...p,
            destaque: destaqueDoPedido(p, modo, dados.hoje),
            limite: limiteNoModo(p, modo),
            efetivadoEm: modo === 'COMPRA' ? p.compradoEm : p.recebidoEm,
        }))
        .filter((l) => mostrarEfetivados || l.destaque !== 'EFETIVADO')
        .sort((a, b) => ORDEM_DO_DESTAQUE[a.destaque] - ORDEM_DO_DESTAQUE[b.destaque] || (a.limite ?? '9999').localeCompare(b.limite ?? '9999') || a.entrega.localeCompare(b.entrega)),
    [dados, modo, mostrarEfetivados])
    const podeAgir = dados.podeEditar && dados.estrutura.pedidos

    const colunas: ColumnsType<Linha> = [
        {
            title: 'Cliente / obra', key: 'cliente', fixed: 'left', width: 180,
            render: (_: unknown, l) => (
                <div data-pedido={l.chave} style={{ whiteSpace: 'nowrap' }}>
                    <strong>{l.cliente ?? 'cliente não informado'}</strong>
                    {l.codigoDaVenda && <div style={{ fontSize: 11, color: 'var(--color-neutral-500)' }}>{l.codigoDaVenda}</div>}
                </div>
            ),
        },
        { title: 'Material', key: 'material', fixed: 'left', width: 130, render: (_: unknown, l) => <span data-categoria={l.categoria}>{rotuloDe.get(l.categoria) ?? l.categoria}</span> },
        { title: 'Entrega', key: 'entrega', width: 95, render: (_: unknown, l) => <span style={{ whiteSpace: 'nowrap' }}>{dataBR(l.entrega)}</span> },
        {
            title: modo === 'COMPRA' ? 'Limite de compra' : 'Limite de recebimento', key: 'limite', width: 150,
            render: (_: unknown, l) => (
                <div style={{ whiteSpace: 'nowrap' }} data-limite={l.limite ?? ''}>
                    <div>{l.limite ? dataBR(l.limite) : <span style={{ color: 'var(--color-neutral-500)' }}>prazo não configurado</span>}</div>
                    <Tag color={TAG_DO_DESTAQUE[l.destaque]} data-destaque={l.destaque} style={{ marginInlineEnd: 0 }}>{FRASE_DO_DESTAQUE[l.destaque][modo]}</Tag>
                </div>
            ),
        },
        {
            title: 'Situação', key: 'status', width: 210,
            render: (_: unknown, l) => (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span data-status={l.status} style={{ whiteSpace: 'nowrap' }}>
                        {ROTULO_DO_STATUS[l.status]}
                        {l.compradoEm && <span style={{ color: 'var(--color-neutral-500)' }}> · comprado {dataBR(l.compradoEm)}</span>}
                        {l.recebidoEm && <span style={{ color: 'var(--color-neutral-500)' }}> · recebido {dataBR(l.recebidoEm)}</span>}
                    </span>
                    {podeAgir && (
                        <Space size={4} wrap>
                            {l.status !== 'RECEBIDO' && <AcaoComData rotulo={l.status === 'ABERTO' ? 'Comprado' : 'Mudar data da compra'} acao="COMPRAR" linha={l} aoAgir={aoAgir} />}
                            {l.status !== 'ABERTO' && <AcaoComData rotulo={l.status === 'COMPRADO' ? 'Recebido' : 'Mudar data do recebimento'} acao="RECEBER" linha={l} aoAgir={aoAgir} />}
                            {l.status !== 'ABERTO' && (
                                <Button size="small" danger type="text" data-acao="REABRIR"
                                    onClick={async () => setErroGeral(await aoAgir({ vendaId: l.vendaId, categoria: l.categoria, acao: 'REABRIR', data: null }))}>
                                    Reabrir
                                </Button>
                            )}
                        </Space>
                    )}
                </div>
            ),
        },
        ...dias.map((dia) => ({
            title: (
                <Tooltip title={dataBR(dia)}>
                    <span style={{ fontSize: 10, fontWeight: dia === dados.hoje ? 700 : 400 }}>{dia.slice(8, 10)}/{dia.slice(5, 7)}</span>
                </Tooltip>
            ),
            key: `d-${dia}`, width: 34, align: 'center' as const,
            onCell: () => ({ style: { padding: 0, background: dia === dados.hoje ? 'rgba(234, 88, 12, 0.08)' : undefined } }),
            render: (_: unknown, l: Linha) => {
                const noLimite = l.limite === dia
                const noEfetivado = l.efetivadoEm === dia
                if (!noLimite && !noEfetivado) return null
                const destaque: Destaque = noEfetivado ? 'EFETIVADO' : l.destaque
                return (
                    <Tooltip title={`${dataBR(dia)} — ${noEfetivado ? FRASE_DO_DESTAQUE.EFETIVADO[modo] : `limite: ${FRASE_DO_DESTAQUE[l.destaque][modo]}`}`}>
                        <div data-marca={dia} data-marca-destaque={destaque}
                            style={{ height: 22, margin: '0 3px', borderRadius: 4, background: COR_DO_DESTAQUE[destaque], color: '#fff', fontSize: 11, lineHeight: '22px' }}>
                            {noEfetivado ? '✓' : ''}
                        </div>
                    </Tooltip>
                )
            },
        })),
    ]

    return (
        <>
            {dados.avisos.map((a) => <Alert key={a} type="warning" showIcon style={{ marginBottom: 12 }} message={a} data-aviso-dos-pedidos="" />)}
            {erroGeral && <Alert type="error" showIcon closable onClose={() => setErroGeral(null)} style={{ marginBottom: 12 }} message={erroGeral} data-erro-geral="" />}
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
                {/* os dois filtros pedidos: "data limite de compra, e o outro é data limite de recebimento" */}
                <Radio.Group value={modo} onChange={(e) => setModo(e.target.value as ModoDaGrade)} optionType="button" buttonStyle="solid" data-modo="">
                    <Radio.Button value="COMPRA">Data limite de compra</Radio.Button>
                    <Radio.Button value="RECEBIMENTO">Data limite de recebimento</Radio.Button>
                </Radio.Group>
                <Space.Compact>
                    <Button onClick={() => setDeslocamento((d) => d - PASSO)} data-periodo-anterior="">‹ {PASSO} dias</Button>
                    <Button onClick={() => setDeslocamento(0)} disabled={deslocamento === 0} data-periodo-hoje="">Hoje</Button>
                    <Button onClick={() => setDeslocamento((d) => d + PASSO)} data-periodo-seguinte="">{PASSO} dias ›</Button>
                </Space.Compact>
                <span data-periodo="">{dataBR(periodo.inicio)} a {dataBR(periodo.fim)}</span>
                <Checkbox checked={mostrarEfetivados} onChange={(e) => setMostrarEfetivados(e.target.checked)} data-mostrar-efetivados="">
                    Mostrar os já {modo === 'COMPRA' ? 'comprados' : 'recebidos'}
                </Checkbox>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }} data-legenda="">
                {(['VENCIDO', 'HOJE', 'PROXIMO', 'FUTURO', 'EFETIVADO'] as const).map((d) => (
                    <Tag key={d} color={TAG_DO_DESTAQUE[d]}>{FRASE_DO_DESTAQUE[d][modo]}: {linhas.filter((l) => l.destaque === d).length}</Tag>
                ))}
            </div>
            {!dados.podeEditar && <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Você pode ver os pedidos, mas não marcá-los como comprados ou recebidos (permissão do módulo Pedidos)." />}
            <Table<Linha>
                rowKey="chave"
                dataSource={linhas}
                columns={colunas}
                pagination={false}
                bordered
                size="small"
                scroll={{ x: 'max-content' }}
                locale={{ emptyText: 'Nenhum pedido: os pedidos nascem das vendas efetivadas com previsão de entrega (PCP).' }}
                expandable={{ expandedRowRender: (l) => <ListaDeMateriais linha={l} lerMateriais={lerMateriais} /> }}
            />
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
