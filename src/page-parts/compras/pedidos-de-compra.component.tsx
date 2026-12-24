/**
 * PRODUÇÃO › PEDIDOS — a AGENDA DO COMPRADOR (dono do produto, 25/12/2026), registrado como foi dito: "Todas as categorias do cliente na mesma
 * linha não pode. Cada categoria está numa contagem regressiva a partir da data de entrega. Ex.: 15/04 eu entrego o cliente Joãozinho. Em 15/02
 * vai estar mencionado que deve ser feito o orçamento daquele material. Mas o nome do Joãozinho só aparece em 15/04, que é a data da entrega."
 * E: "vai ser coluna dia, o dia da semana, e aí vai ser a entrega [...] A instalação vai ser assim: se for 5 dias, vai ter 5 vezes o nome do
 * cliente [...] E a produção, que representa a finalização dentro da empresa, vai ser aquele último dia [...] A partir desse dia conta como se
 * fosse uma engenharia reversa."
 *
 * Um calendário VERTICAL: uma linha por dia, de hoje até o último dia com alguma coisa (no mínimo +120), os vazios compactos e o fim de semana
 * em tom claro; a linha de hoje destacada. Colunas: DIA | SEM. | ENTREGA (o cliente/obra e "Instalação: N d") | INSTALAÇÃO (o cliente em cada
 * um dos N dias anteriores à entrega) | PRODUÇÃO (o cliente no fim da produção, a véspera da instalação) | ORÇAR | COMPRAR | RECEBER. As
 * tarefas são chips SEM o nome: o material e a entrega a que servem ("Perfil · p/ 15/04"; com o código da obra quando duas entregam no mesmo
 * dia), nas cores do PCP pela mesma função. O vencido sobe para hoje com "venceu dd/mm". Clicar no chip abre o painel da categoria (a obra, as
 * datas, Comprado, Recebido, Reabrir, Materiais); passar o mouse destaca a obra. Cabe na largura da tela e imprime em A4 com a regra do PCP.
 * As regras moram em `src/utils/pcp/pedidos-de-compra.ts` (`agendaDoComprador`) e o cronograma em `src/utils/pcp/datas-do-pcp.ts`
 * (`cronogramaDaObra`).
 */
import React, { useCallback, useMemo, useState } from 'react'
import { Alert, Button, DatePicker, Modal, Space, Tag } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { dataBR, diaDaSemana } from '@/utils/pcp/datas-do-pcp'
import {
    agendaDoComprador, corDoEstado, TIPOS_DE_TAREFA,
    type Acao, type MarcoDaObra, type PedidoDeCompra, type Tarefa, type TipoDeTarefa,
} from '@/utils/pcp/pedidos-de-compra'
import { REGRA_DE_IMPRESSAO } from '@/page-parts/pcp/pcp.component'
import type { MaterialDoRelatorio } from '@/lib/atendimentos-ia/relatorio-de-materiais'

export type DadosDosPedidos = {
    hoje: string
    estrutura: { previsao: boolean; prazos: boolean; cotacao: boolean; pedidos: boolean; instalacao?: boolean }
    podeEditar: boolean
    categorias: Array<{ chave: string; rotulo: string; ordem: number; usada: boolean }>
    pedidos: PedidoDeCompra[]
    avisos: string[]
}
export type MateriaisDaObra = { materiais: Array<MaterialDoRelatorio & { origem: string }>; itensSemCalculo: string[]; semCategoria: string[] }

const ROTULO_DO_STATUS = { ABERTO: 'Não comprado', COMPRADO: 'Comprado', RECEBIDO: 'Recebido (na empresa)' } as const
const ROTULO_DA_SITUACAO = { ABERTO: 'Nada comprado', EM_ANDAMENTO: 'Em andamento', COMPLETO: 'Completo: tudo recebido' } as const
const TAG_DA_SITUACAO = { ABERTO: 'default', EM_ANDAMENTO: 'blue', COMPLETO: 'green' } as const

type Celula = Pick<PedidoDeCompra, 'vendaId' | 'categoria' | 'chave'>

/** O que abre ao clicar numa barra: a categoria daquela obra, as datas e as ações. */
function PainelDaCategoria({ pedido, rotulo, podeAgir, aoAgir, aoAbrirMateriais }: {
    pedido: PedidoDeCompra; rotulo: string; podeAgir: boolean; aoAgir: Props['aoAgir']; aoAbrirMateriais: (c: Celula) => void
}) {
    const c = pedido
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
                {c.inicioCotacao.estado === 'DATA' && <>Cotação desde {dataBR(c.inicioCotacao.data)} · </>}Comprar até {lim(c.limiteCompra)} · Receber até {lim(c.limiteRecebimento)} · Fim da produção {dataBR(c.fimProducao)} · Entrega {dataBR(c.entrega)}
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

const COR_DE_HOJE = '#fff7ed'
const COR_DO_FIM_DE_SEMANA = '#f8fafc'
const COR_DO_DESTAQUE = '#fef08a'
/** Os marcos da obra (não são estado de compra): fora da régua do PCP, em tons neutros. */
export const COR_DOS_MARCOS = { INSTALACAO: { fundo: '#ddd6fe', texto: '#5b21b6' }, PRODUCAO: { fundo: '#e2e8f0', texto: '#334155' } } as const
const fimDeSemana = (dia: string) => { const d = diaDaSemana(dia); return d === 'sáb' || d === 'dom' }
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
export const ROTULO_DA_TAREFA: Record<TipoDeTarefa, string> = { ORCAR: 'Orçar', COMPRAR: 'Comprar', RECEBER: 'Receber' }
/** As colunas da agenda, na ordem pedida (25/12/2026). Larguras em %: a tabela cabe na tela sem rolar para o lado, e na folha A4. */
const COLUNAS = [
    { chave: 'dia', titulo: 'Dia', largura: '5%' },
    { chave: 'semana', titulo: 'Sem.', largura: '4%' },
    { chave: 'entrega', titulo: 'Entrega', largura: '16%' },
    { chave: 'instalacao', titulo: 'Instalação', largura: '11%' },
    { chave: 'producao', titulo: 'Produção', largura: '11%' },
    { chave: 'ORCAR', titulo: 'Orçar / negociar', largura: '19%' },
    { chave: 'COMPRAR', titulo: 'Comprar', largura: '17%' },
    { chave: 'RECEBER', titulo: 'Receber', largura: '17%' },
] as const

/**
 * A AGENDA DO COMPRADOR (a única visão da tela): uma linha por dia. O nome do cliente aparece na Entrega (o dia da entrega), na Instalação (cada
 * um dos N dias anteriores) e na Produção (o fim, a véspera da instalação); nas tarefas, só o material e a entrega a que serve ("Perfil · p/ 15/04").
 */
export function AgendaDoComprador({ dados, aoAgir, lerMateriais }: Props) {
    const [aberta, setAberta] = useState<PedidoDeCompra | null>(null)
    const [materiaisDe, setMateriaisDe] = useState<Celula | null>(null)
    const [destacada, setDestacada] = useState<string | null>(null)
    const rotuloDe = useMemo(() => new Map(dados.categorias.map((c) => [c.chave, c.rotulo])), [dados.categorias])
    const agenda = useMemo(() => agendaDoComprador(dados.pedidos, dados.hoje), [dados])
    const podeAgir = dados.podeEditar && dados.estrutura.pedidos
    const rotulo = (cat: string) => rotuloDe.get(cat) ?? cat
    /** "p/ 15/04", e o código da obra quando outra entrega no mesmo dia. */
    const paraA = (vendaId: string, entrega: string) => `p/ ${ddmm(entrega)}${agenda.codigos.has(vendaId) ? ` · ${agenda.codigos.get(vendaId)}` : ''}`
    const realce = (vendaId: string) => ({ onMouseEnter: () => setDestacada(vendaId), onMouseLeave: () => setDestacada((v) => (v === vendaId ? null : v)) })
    const chip: React.CSSProperties = { display: 'inline-block', borderRadius: 3, padding: '0 5px', margin: '1px 2px 1px 0', fontSize: 11, lineHeight: '16px', whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', verticalAlign: 'top' }

    const chipDaTarefa = (t: Tarefa) => {
        const cor = corDoEstado(t.cor)
        const p = t.pedido
        const extra = t.venceu ? ` · venceu ${ddmm(t.venceu)}` : t.desde ? ` · desde ${ddmm(t.desde)}${t.ate ? ` até ${ddmm(t.ate)}` : ''}` : t.ate ? ` · até ${ddmm(t.ate)}` : ''
        return (
            <span key={t.chave} data-tarefa={t.chave} data-tipo={t.tipo} data-cor={cor} data-venda={p.vendaId} role="button" tabIndex={0}
                onClick={() => setAberta(p)} onKeyDown={(e) => { if (e.key === 'Enter') setAberta(p) }} {...realce(p.vendaId)}
                title={`${ROTULO_DA_TAREFA[t.tipo]} ${rotulo(p.categoria)} da obra de ${p.cliente ?? 'cliente não informado'} (entrega ${dataBR(p.entrega)})`}
                style={{ ...chip, cursor: 'pointer', background: cor, color: '#fff' }}>
                {ROTULO_DA_TAREFA[t.tipo]} {rotulo(p.categoria)} · {paraA(p.vendaId, p.entrega)}{extra}
            </span>
        )
    }
    /** A instalação e a produção levam o NOME do cliente (dono do produto: "se for 5 dias, vai ter 5 vezes o nome do cliente"). */
    const chipDoMarco = (m: MarcoDaObra) => {
        const v = m.venda
        const c = COR_DOS_MARCOS[m.tipo]
        const nome = v.cliente ?? 'cliente não informado'
        const texto = m.tipo === 'INSTALACAO' ? `${nome} · ${m.n}/${v.diasInstalacao}` : `${nome} · fim da produção`
        return (
            <div key={`${m.tipo}-${v.vendaId}-${m.dia}`} data-marco={m.tipo} data-venda={v.vendaId} {...realce(v.vendaId)}
                title={`${m.tipo === 'INSTALACAO' ? `Instalação, dia ${m.n} de ${v.diasInstalacao}` : 'Fim da produção (a última data na empresa)'} — entrega ${dataBR(v.entrega)}`}
                style={{ ...chip, display: 'block', whiteSpace: 'normal', background: destacada === v.vendaId ? COR_DO_DESTAQUE : c.fundo, color: c.texto }}>{texto}</div>
        )
    }
    const th: React.CSSProperties = { position: 'sticky', top: 0, zIndex: 1, background: '#f8fafc', textAlign: 'left', fontWeight: 600, padding: '4px 6px', borderBottom: '1px solid #cbd5e1', fontSize: 12 }
    const td: React.CSSProperties = { padding: '1px 6px', borderBottom: '1px solid #e5e7eb', verticalAlign: 'top', overflow: 'hidden' }

    return (
        <div className="pcp-folha">
            <style>{REGRA_DE_IMPRESSAO}</style>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10, fontSize: 12 }} data-legenda="">
                <strong style={{ marginRight: 6 }}>Pedidos — {dataBR(dados.hoje)}</strong>
                <span style={{ ...chip, background: corDoEstado('NAO_COMPRADO'), color: '#fff' }}>a fazer (não comprado)</span>
                <span style={{ ...chip, background: corDoEstado('COMPRADO'), color: '#fff' }}>comprado</span>
                <span style={{ ...chip, background: corDoEstado('RECEBIDO'), color: '#fff' }}>recebido (na empresa)</span>
                <span style={{ ...chip, background: corDoEstado('VENCIDO'), color: '#fff' }}>vencido</span>
                <span data-legenda-dos-marcos="" style={{ ...chip, background: COR_DOS_MARCOS.INSTALACAO.fundo, color: COR_DOS_MARCOS.INSTALACAO.texto }}>instalação</span>
                <span style={{ ...chip, background: COR_DOS_MARCOS.PRODUCAO.fundo, color: COR_DOS_MARCOS.PRODUCAO.texto }}>fim da produção</span>
                <span className="pcp-nao-imprime" style={{ color: 'var(--color-neutral-500)' }}>clique num material para comprar, receber, reabrir ou ver a lista; passe o mouse para achar a obra</span>
                <Button className="pcp-nao-imprime" size="small" style={{ marginLeft: 'auto' }} data-imprimir-pedidos="" onClick={() => window.print()}>Imprimir</Button>
            </div>
            {agenda.vendas.length === 0 && <div data-sem-pedidos="" style={{ marginBottom: 8, color: 'var(--color-neutral-500)' }}>Nenhum pedido: cada venda efetivada com previsão de entrega vira um pedido aqui.</div>}
            <div data-agenda="" className="pcp-rolagem" style={{ overflowY: 'auto', overflowX: 'hidden', maxHeight: '75vh', border: '1px solid #e5e7eb', borderRadius: 6 }}>
                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', fontSize: 11 }}>
                    <colgroup>{COLUNAS.map((c) => <col key={c.chave} style={{ width: c.largura }} />)}</colgroup>
                    <thead><tr>{COLUNAS.map((c) => <th key={c.chave} data-coluna={c.chave} style={th}>{c.titulo}</th>)}</tr></thead>
                    <tbody>
                        {agenda.dias.map((d) => {
                            const ehHoje = d.dia === dados.hoje
                            const vazio = !d.entregas.length && !d.instalacao.length && !d.producao.length && TIPOS_DE_TAREFA.every((t) => !d.tarefas[t].length)
                            const fds = fimDeSemana(d.dia)
                            const fundo = ehHoje ? COR_DE_HOJE : fds ? COR_DO_FIM_DE_SEMANA : '#fff'
                            const corDoDia = fds ? '#94a3b8' : '#475569'
                            const estilo: React.CSSProperties = vazio ? { ...td, background: fundo, padding: '0 6px', lineHeight: '12px', fontSize: 10 } : { ...td, background: fundo }
                            return (
                                <tr key={d.dia} data-dia-da-agenda={d.dia} data-hoje={ehHoje ? 'sim' : undefined} data-vazio={vazio ? 'sim' : undefined}>
                                    <td style={{ ...estilo, color: corDoDia, fontWeight: ehHoje || d.entregas.length ? 700 : 400, boxShadow: ehHoje ? 'inset 3px 0 0 #ea580c' : undefined }}>{ehHoje ? <>Hoje<br />{ddmm(d.dia)}</> : ddmm(d.dia)}</td>
                                    <td style={{ ...estilo, color: corDoDia }}>{diaDaSemana(d.dia)}</td>
                                    <td style={estilo} data-celula="entrega">
                                        {d.entregas.map((v) => (
                                            <div key={v.vendaId} data-entrega-da-venda={v.vendaId} data-destacada={destacada === v.vendaId ? 'sim' : undefined}
                                                style={{ background: destacada === v.vendaId ? COR_DO_DESTAQUE : undefined, borderRadius: 3, padding: '1px 2px', marginBottom: 2 }}>
                                                <strong>{v.cliente ?? 'cliente não informado'}</strong>
                                                {v.codigoDaVenda && <span style={{ color: 'var(--color-neutral-500)' }}> · {v.codigoDaVenda}</span>}
                                                <div style={{ fontSize: 10, color: 'var(--color-neutral-600)' }}>
                                                    {/* ausente = sem número inventado (`ausente-vs-falso.md`) */}
                                                    {v.diasInstalacao !== null
                                                        ? <span data-instalacao-da-obra="">Instalação: {v.diasInstalacao} d</span>
                                                        : <span data-sem-instalacao="" style={{ color: '#b45309' }}>sem dias de instalação: a produção fecha na véspera da entrega</span>}
                                                    {' · '}<Tag color={TAG_DA_SITUACAO[v.situacao]} data-situacao-do-pedido={v.situacao} style={{ marginInlineEnd: 0, fontSize: 10, lineHeight: '14px', padding: '0 4px' }}>{ROTULO_DA_SITUACAO[v.situacao]}</Tag>
                                                    {' '}<span data-progresso="">{v.recebidas} de {v.total} recebidas</span>
                                                </div>
                                            </div>
                                        ))}
                                    </td>
                                    <td style={estilo} data-celula="instalacao">{d.instalacao.map(chipDoMarco)}</td>
                                    <td style={estilo} data-celula="producao">{d.producao.map(chipDoMarco)}</td>
                                    {TIPOS_DE_TAREFA.map((tipo) => <td key={tipo} style={estilo} data-celula={tipo}>{d.tarefas[tipo].map(chipDaTarefa)}</td>)}
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>
            <Modal open={!!aberta} onCancel={() => setAberta(null)} footer={null} width={340} destroyOnClose title={aberta ? rotulo(aberta.categoria) : ''}>
                {aberta && <PainelDaCategoria key={aberta.chave} pedido={aberta} rotulo={rotulo(aberta.categoria)} podeAgir={podeAgir}
                    aoAgir={async (c) => { const e = await aoAgir(c); if (!e) setAberta(null); return e }}
                    aoAbrirMateriais={(c) => { setAberta(null); setMateriaisDe(c) }} />}
            </Modal>
            <Modal open={!!materiaisDe} onCancel={() => setMateriaisDe(null)} footer={null} width={760} destroyOnClose
                title={materiaisDe ? `Materiais — ${rotulo(materiaisDe.categoria)}` : ''}>
                {materiaisDe && <ListaDeMateriais linha={materiaisDe} lerMateriais={lerMateriais} />}
            </Modal>
        </div>
    )
}

/** A tela: os avisos do servidor e a agenda. */
export function PainelDosPedidos(props: Props) {
    const { dados } = props
    return (
        <>
            {dados.avisos.map((a) => <Alert key={a} type="warning" showIcon style={{ marginBottom: 12 }} message={a} data-aviso-dos-pedidos="" />)}
            {!dados.podeEditar && <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Você pode ver os pedidos, mas não marcá-los como comprados ou recebidos (permissão do módulo Pedidos)." />}
            <AgendaDoComprador {...props} />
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
