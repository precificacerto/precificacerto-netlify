/**
 * PRODUÇÃO › PEDIDOS — a tela do comprador: a TABELA DOS DIAS (dono do produto, 25/12/2026), registrado como foi dito: "o perfil, o componente, a
 * ferragem não têm uma única linha. Isso não existe. Existe a tabela que funciona todos os dias daqui para frente." E: "O perfil da obra fica
 * dentro das colunas dos dias, a partir do dia em que deve iniciar a compra até a data limite em que deve efetivar a compra [...] Com o passar
 * dos dias ele vai evoluindo até a entrega, que é a última coluna. A obra que está sendo entregue agora fica no topo; a que vai ser entregue mais
 * tarde fica embaixo".
 *
 * E (25/12/2026, a correção seguinte): "na borda esquerda a coluna do dia do mês; na segunda, o dia da semana; ou seja, alinhado pelo dia da
 * entrega, que é o dia final da marcação. E uma coluna da INSTALAÇÃO: a quantidade de dias que levará para finalizar aquela obra. Depois dessa
 * coluna começam novamente as colunas por dia. Teremos os dias correndo na horizontal e na vertical. A obra que será entregue em abril deverá
 * constar na coluna do dia 2 de março (60 dias antes). Quando eu olhar o dia de hoje, sei o que tenho que fazer para as obras que vou entregar".
 *
 * DOIS EIXOS DE DIAS. Na VERTICAL, os dias de ENTREGA (`linhasDoCalendario`): um calendário contínuo de hoje até a entrega mais distante (no
 * mínimo +120), uma linha por dia, inclusive os dias sem entrega (baixos e compactos; o fim de semana em tom mais claro); o dia com mais de uma
 * obra tem uma linha por obra. Colunas fixas: DIA, DIA DA SEMANA, CLIENTE/OBRA, INSTALAÇÃO (os dias do orçamento; vazio = não informado) e
 * ATRASADO. Na HORIZONTAL, os dias de AÇÃO, de hoje em diante: na linha da obra, as BARRAS de cada categoria (`faixasDaObra`, empilhadas só
 * quando se sobrepõem) — negociação/compra cinza, recebimento previsto tracejado, comprado azul, recebido verde, vencido vermelho (as cores do
 * PCP, pela mesma função) —; a ENTREGA ("E") na coluna do mesmo dia da linha, o que forma a DIAGONAL; e a INSTALAÇÃO em roxo claro, nos dias
 * seguintes à entrega. Lendo a coluna de HOJE de cima a baixo, o comprador vê o que fazer hoje para cada obra futura. A obra entregue sai
 * (`vendaEntregue`). Clicar numa barra abre a categoria (um painel só): as datas, Comprado, Recebido, Reabrir e Materiais. As regras moram em
 * `src/utils/pcp/pedidos-de-compra.ts`.
 */
import React, { useCallback, useMemo, useState } from 'react'
import { Alert, Button, Checkbox, DatePicker, Modal, Space, Tag, Tooltip } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { dataBR, diaDaSemana } from '@/utils/pcp/datas-do-pcp'
import {
    acoesPorDia, barraDoDia, corDoEstado, diasDaLinhaDoTempo, faixasDaObra, linhaDoTempo, linhasDoCalendario, periodoDaInstalacao,
    type Acao, type Barra, type FaseDoSegmento, type LinhaDoCalendario, type LinhaDoTempo, type PedidoDeCompra, type TipoDeBandeira,
} from '@/utils/pcp/pedidos-de-compra'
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

export const ROTULO_DA_FASE: Record<FaseDoSegmento, string> = {
    COMPRA: 'negociar e comprar', RECEBIMENTO_PREVISTO: 'receber (previsto)', RECEBIMENTO: 'receber', RECEBIDO: 'na empresa',
}

/** O filtro: as fases (o antigo filtro por bandeira); o resumo do dia conta as bandeiras das mesmas fases. */
type FiltroDeFase = 'COMPRA' | 'RECEBIMENTO' | 'RECEBIDO' | 'ENTREGA' | 'INSTALACAO'
const FILTROS: Array<{ value: FiltroDeFase; label: string }> = [
    { value: 'COMPRA', label: 'Negociação e compra' }, { value: 'RECEBIMENTO', label: 'Recebimento' }, { value: 'RECEBIDO', label: 'Recebido' }, { value: 'ENTREGA', label: 'Entrega' },
    { value: 'INSTALACAO', label: 'Instalação' },
]
const FASES_DO_FILTRO: Record<FiltroDeFase, FaseDoSegmento[]> = { COMPRA: ['COMPRA'], RECEBIMENTO: ['RECEBIMENTO', 'RECEBIMENTO_PREVISTO'], RECEBIDO: ['RECEBIDO'], ENTREGA: [], INSTALACAO: [] }
const BANDEIRAS_DO_FILTRO: Record<FiltroDeFase, TipoDeBandeira[]> = { COMPRA: ['COTACAO', 'COMPRA'], RECEBIMENTO: ['RECEBIMENTO'], RECEBIDO: [], ENTREGA: ['ENTREGA'], INSTALACAO: [] }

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

type Linha = LinhaDoCalendario & { chave: string; faixas: Barra[][]; atrasadas: Barra[] }
const ALTURA_DA_FAIXA = 16
/** A cor da instalação: neutra e fora da régua do PCP (não é estado de compra), roxo claro. */
export const COR_DA_INSTALACAO = { fundo: '#ddd6fe', texto: '#5b21b6' } as const
const COR_DA_ENTREGA = '#111827'
const COR_DE_HOJE = 'rgba(234, 88, 12, 0.10)'
const COR_DE_HOJE_NO_CABECALHO = 'rgba(234, 88, 12, 0.25)'
const COR_DO_FIM_DE_SEMANA = '#f8fafc'

/** As colunas fixas da esquerda, na ordem pedida (25/12/2026): o dia, o dia da semana, o cliente/obra, a instalação; e o Atrasado logo depois. */
const FIXAS = [
    { chave: 'dia', titulo: 'Dia', largura: 46 },
    { chave: 'semana', titulo: 'Sem.', largura: 34 },
    { chave: 'obra', titulo: 'Cliente / obra', largura: 180 },
    { chave: 'instalacao', titulo: 'Instalação', largura: 62 },
    { chave: 'atrasado', titulo: 'Atrasado', largura: 120 },
] as const
const ESQUERDA = FIXAS.reduce<number[]>((a, c, i) => [...a, i === 0 ? 0 : a[i - 1] + FIXAS[i - 1].largura], [])
const LARGURA_DO_DIA = 30
const fimDeSemana = (dia: string) => { const d = diaDaSemana(dia); return d === 'sáb' || d === 'dom' }
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`

/** A TABELA DOS DIAS dos pedidos (a única visão da tela do comprador): os dias de entrega na vertical, os dias de ação na horizontal. */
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
    const linhas: Linha[] = useMemo(() => linhasDoCalendario(blocos, dados.hoje).map((l) => (l.bloco
        ? { ...l, chave: l.bloco.venda.vendaId, ...faixasDaObra(l.bloco.sublinhas, dados.hoje, (f) => fases.has(f)) }
        : { ...l, chave: `dia-${l.dia}`, faixas: [], atrasadas: [] })), [blocos, dados.hoje, fases])
    const totalAtrasadas = linhas.reduce((n, l) => n + l.atrasadas.length, 0)
    const podeAgir = dados.podeEditar && dados.estrutura.pedidos
    const rotulo = (cat: string) => rotuloDe.get(cat) ?? cat
    const mostraEntrega = filtros.includes('ENTREGA')
    const mostraInstalacao = filtros.includes('INSTALACAO')

    /** A barra (ou o chip do atrasado) que abre o painel da categoria. */
    const comPainel = (b: Barra, conteudo: React.ReactElement, chave: string) => (
        <div key={chave} onClick={() => setAberta(b)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setAberta(b) }}>{conteudo}</div>
    )
    const fixa = (i: number, extra: React.CSSProperties = {}): React.CSSProperties => ({
        // border-box: a largura declarada é a ocupada, e o `left` de cada coluna fixa casa com a soma das anteriores (senão elas se cobrem ao rolar)
        position: 'sticky', left: ESQUERDA[i], zIndex: 2, background: '#fff', boxSizing: 'border-box', width: FIXAS[i].largura, minWidth: FIXAS[i].largura, maxWidth: FIXAS[i].largura,
        borderRight: '1px solid #e5e7eb', borderBottom: '1px solid #e5e7eb', padding: '2px 4px', verticalAlign: 'top', ...extra,
    })
    const celulaDoDia = (k: number, extra: React.CSSProperties = {}): React.CSSProperties => ({
        boxSizing: 'border-box', width: LARGURA_DO_DIA, minWidth: LARGURA_DO_DIA, maxWidth: LARGURA_DO_DIA, padding: '2px 0', borderRight: '1px solid #f1f5f9', borderBottom: '1px solid #e5e7eb',
        background: k === 0 ? COR_DE_HOJE : undefined, verticalAlign: 'top', ...extra,
    })

    /** O que cai num dia (coluna) da linha de uma obra: a entrega, a instalação e as barras de cada categoria. */
    const conteudoDoDia = (l: Linha, dia: string) => {
        const v = (l.bloco as LinhaDoTempo).venda
        const inst = periodoDaInstalacao(v.entrega, v.diasInstalacao)
        const naInstalacao = mostraInstalacao && inst !== null && inst.inicio <= dia && dia <= inst.fim
        return (
            <div data-dia={dia} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {/* a faixa dos MARCOS, a mesma em todos os dias da linha (as faixas das categorias não pulam): a entrega e, logo depois, a instalação */}
                {(mostraEntrega || (mostraInstalacao && inst !== null)) && (
                    mostraEntrega && dia === v.entrega ? (
                        <Tooltip title={`Entrega ${dataBR(dia)}`}>
                            <div data-marco-da-entrega="" style={{ height: ALTURA_DA_FAIXA, background: COR_DA_ENTREGA, color: '#fff', fontSize: 10, lineHeight: `${ALTURA_DA_FAIXA}px`, borderRadius: 3, textAlign: 'center' }}>E</div>
                        </Tooltip>
                    ) : naInstalacao && inst ? (
                        <Tooltip title={`Instalação: ${v.diasInstalacao} dia(s), de ${dataBR(inst.inicio)} a ${dataBR(inst.fim)}`}>
                            <div data-barra-da-instalacao={v.vendaId} data-cor={COR_DA_INSTALACAO.fundo}
                                style={{ height: ALTURA_DA_FAIXA, background: COR_DA_INSTALACAO.fundo, color: COR_DA_INSTALACAO.texto, fontSize: 10, lineHeight: `${ALTURA_DA_FAIXA}px`,
                                    borderRadius: `${dia === inst.inicio ? 4 : 0}px ${dia === inst.fim ? 4 : 0}px ${dia === inst.fim ? 4 : 0}px ${dia === inst.inicio ? 4 : 0}px`,
                                    position: 'relative', whiteSpace: 'nowrap', overflow: 'visible' }}>
                                {dia === inst.inicio && <span style={{ position: 'absolute', left: 3, zIndex: 1, fontWeight: 600 }}>Instalação</span>}
                            </div>
                        </Tooltip>
                    ) : <div style={{ height: ALTURA_DA_FAIXA }} />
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
                                <span data-rotulo-da-barra="" style={{ position: 'absolute', left: 3, top: 0, zIndex: 1, whiteSpace: 'nowrap', pointerEvents: 'none',
                                    fontSize: 10, lineHeight: `${ALTURA_DA_FAIXA}px`, color: b.previsto ? corDaBarra : '#fff', fontWeight: 600 }}>
                                    {rotulo(b.categoria)}{b.desde ? ` · desde ${dataBR(b.desde).slice(0, 5)}` : ''}
                                </span>
                            )}
                        </div>
                    )
                    return comPainel(b, barra, `${b.chave}-${b.fase}-${dia}`)
                })}
            </div>
        )
    }

    /**
     * A linha de um dia SEM entrega: baixa e compacta. Para não desenhar uma célula por dia (milhares), a faixa dos dias vira no máximo quatro
     * células: a de hoje (o destaque continua de cima a baixo), o trecho até a diagonal, o ponto da diagonal (o mesmo dia da linha) e o resto.
     */
    const linhaVazia = (l: Linha) => {
        const k = dias.indexOf(l.dia)
        const pontos = [...new Set([0, k].filter((x) => x >= 0))].sort((a, b) => a - b)
        const tds: React.ReactNode[] = []
        let ini = 0
        for (const p of pontos) {
            if (p > ini) tds.push(<td key={`v-${ini}`} colSpan={p - ini} style={celulaDoDia(-1, { padding: 0 })} />)
            tds.push(<td key={`p-${p}`} data-coluna-hoje={p === 0 ? 'sim' : undefined} style={celulaDoDia(p, { padding: 0, textAlign: 'center', lineHeight: '10px' })}>
                {p === k && <span data-diagonal={l.dia} style={{ color: '#cbd5e1', fontSize: 10 }}>·</span>}
            </td>)
            ini = p + 1
        }
        if (ini < dias.length) tds.push(<td key={`v-${ini}`} colSpan={dias.length - ini} style={celulaDoDia(-1, { padding: 0 })} />)
        return tds
    }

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
                <span style={{ background: COR_DA_ENTREGA, color: '#fff', borderRadius: 3, padding: '0 6px' }}>E entrega</span>
                <span data-legenda-da-instalacao="" style={{ background: COR_DA_INSTALACAO.fundo, color: COR_DA_INSTALACAO.texto, borderRadius: 3, padding: '0 6px' }}>instalação (os dias depois da entrega)</span>
                <span style={{ color: 'var(--color-neutral-500)' }}>a linha é o dia da entrega; a coluna é o dia da ação. Clique numa barra para comprar, receber, reabrir ou ver os materiais</span>
            </div>
            {blocos.length === 0 && <div data-sem-pedidos="" style={{ marginBottom: 8, color: 'var(--color-neutral-500)' }}>Nenhum pedido: cada venda efetivada com previsão de entrega vira um pedido aqui.</div>}
            <div data-tabela-dos-dias="" style={{ overflow: 'auto', maxHeight: '75vh', border: '1px solid #e5e7eb', borderRadius: 6 }}>
                <table style={{ borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', fontSize: 11, width: 'max-content' }}>
                    <thead>
                        <tr>
                            {FIXAS.map((c, i) => (
                                <th key={c.chave} data-coluna-fixa={c.chave} style={fixa(i, { top: 0, zIndex: 4, background: '#f8fafc', textAlign: 'left', fontWeight: 600, verticalAlign: 'bottom' })}>
                                    {c.titulo}{c.chave === 'atrasado' && totalAtrasadas > 0 && <div data-atrasadas-total="" style={{ color: '#dc2626', fontSize: 11 }}>{totalAtrasadas}</div>}
                                </th>
                            ))}
                            {dias.map((dia, k) => (
                                // o cabeçalho do dia: a data, o dia da semana e quantas ações do comprador caem nele ("na coluna do dia 1 eu tenho que comprar...")
                                <th key={dia} style={celulaDoDia(k, { position: 'sticky', top: 0, zIndex: 3, background: k === 0 ? COR_DE_HOJE_NO_CABECALHO : fimDeSemana(dia) ? '#f1f5f9' : '#f8fafc', textAlign: 'center' })}>
                                    <Tooltip title={dataBR(dia)}>
                                        <div data-cabecalho-do-dia={dia} style={{ fontSize: 10, lineHeight: 1.2, fontWeight: k === 0 ? 700 : 400 }}>
                                            <div>{k === 0 ? 'Hoje' : ddmm(dia)}</div>
                                            <div style={{ color: 'var(--color-neutral-500)' }}>{diaDaSemana(dia)}</div>
                                            {(resumo.porDia.get(dia) ?? 0) > 0 && <div data-acoes-do-dia={resumo.porDia.get(dia)} style={{ background: COR_DA_ENTREGA, color: '#fff', borderRadius: 8, marginTop: 1 }}>{resumo.porDia.get(dia)}</div>}
                                        </div>
                                    </Tooltip>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {linhas.map((l) => {
                            const fds = fimDeSemana(l.dia)
                            const fundo = l.dia === dados.hoje ? '#fff7ed' : fds ? COR_DO_FIM_DE_SEMANA : '#fff'
                            const corDoDia = fds ? '#94a3b8' : undefined
                            if (!l.bloco) {
                                return (
                                    <tr key={l.chave} data-dia-vazio={l.dia} style={{ height: 12 }}>
                                        <td style={fixa(0, { background: fundo, color: corDoDia ?? '#64748b', padding: '0 4px', lineHeight: '12px', fontSize: 10 })}>{ddmm(l.dia)}</td>
                                        <td style={fixa(1, { background: fundo, color: corDoDia ?? '#64748b', padding: '0 4px', lineHeight: '12px', fontSize: 10 })}>{diaDaSemana(l.dia)}</td>
                                        <td style={fixa(2, { background: fundo, padding: 0 })} />
                                        <td style={fixa(3, { background: fundo, padding: 0 })} />
                                        <td style={fixa(4, { background: fundo, padding: 0 })} />
                                        {linhaVazia(l)}
                                    </tr>
                                )
                            }
                            const v = l.bloco.venda
                            return (
                                <tr key={l.chave} data-linha-da-obra={v.vendaId} data-linha-do-dia={l.dia}>
                                    <td style={fixa(0, { background: fundo, fontWeight: 700, color: corDoDia })} data-dia-da-linha={l.dia}>{l.primeiraDoDia ? ddmm(l.dia) : ''}</td>
                                    <td style={fixa(1, { background: fundo, color: corDoDia })}>{l.primeiraDoDia ? diaDaSemana(l.dia) : ''}</td>
                                    <td style={fixa(2)}>
                                        <div data-pedido-da-venda={v.vendaId}>
                                            <strong>{v.cliente ?? 'cliente não informado'}</strong>
                                            {v.codigoDaVenda && <span style={{ color: 'var(--color-neutral-500)' }}> · {v.codigoDaVenda}</span>}
                                            <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                                                <Tag color={TAG_DA_SITUACAO[v.situacao]} data-situacao-do-pedido={v.situacao} style={{ marginInlineEnd: 0, fontSize: 10, lineHeight: '16px' }}>{ROTULO_DA_SITUACAO[v.situacao]}</Tag>
                                                <span data-progresso="" style={{ fontSize: 10, color: 'var(--color-neutral-500)' }}>{v.recebidas} de {v.total} recebidas</span>
                                            </div>
                                        </div>
                                    </td>
                                    {/* ausente = vazio, nunca um número inventado (`ausente-vs-falso.md`) */}
                                    <td style={fixa(3, { textAlign: 'center' })} data-instalacao={v.diasInstalacao ?? ''}>{v.diasInstalacao !== null ? `${v.diasInstalacao} d` : ''}</td>
                                    <td style={fixa(4)}>
                                        {l.atrasadas.length > 0 && (
                                            <div data-coluna-atrasado="" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                                {l.atrasadas.map((b, i) => comPainel(b, (
                                                    <span data-barra-atrasada={b.chave} data-fase={b.fase}
                                                        style={{ cursor: 'pointer', background: corDoEstado('VENCIDO'), color: '#fff', borderRadius: 3, padding: '0 4px', fontSize: 10, whiteSpace: 'nowrap', display: 'inline-block' }}>
                                                        {rotulo(b.categoria)} · {b.fase === 'COMPRA' ? 'comprar' : 'receber'} até {ddmm(b.fim)}
                                                    </span>
                                                ), `atrasada-${b.chave}-${i}`))}
                                            </div>
                                        )}
                                    </td>
                                    {dias.map((dia, k) => (
                                        <td key={dia} data-coluna-hoje={k === 0 ? 'sim' : undefined} style={celulaDoDia(k, { position: 'relative', overflow: 'visible' })}>
                                            {conteudoDoDia(l, dia)}
                                        </td>
                                    ))}
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>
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
