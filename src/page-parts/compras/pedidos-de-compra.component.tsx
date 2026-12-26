/**
 * PRODUÇÃO › PEDIDOS — a AGENDA DO COMPRADOR (dono do produto, 25/12/2026), registrado como foi dito: "Todas as categorias do cliente na mesma
 * linha não pode. Cada categoria está numa contagem regressiva a partir da data de entrega. Ex.: 15/04 eu entrego o cliente Joãozinho. Em 15/02
 * vai estar mencionado que deve ser feito o orçamento daquele material. Mas o nome do Joãozinho só aparece em 15/04, que é a data da entrega."
 * E: "vai ser coluna dia, o dia da semana, e aí vai ser a entrega [...] A instalação vai ser assim: se for 5 dias, vai ter 5 vezes o nome do
 * cliente [...] E a produção, que representa a finalização dentro da empresa, vai ser aquele último dia [...] A partir desse dia conta como se
 * fosse uma engenharia reversa."
 *
 * Um calendário VERTICAL: uma linha por dia, de hoje até o último dia com alguma coisa (no mínimo +120), todas da mesma altura (o domingo
 * um pouco menor, com a borda que divide as semanas), no tema escuro do sistema; a linha de hoje destacada. Colunas: DIA | SEM. | ENTREGA
 * (o cliente/obra e "Instalação: N d") | INSTALAÇÃO (o cliente em cada um dos N dias anteriores à entrega) | PRODUÇÃO (o cliente no fim
 * da produção, a véspera da instalação) | ORÇAR | COMPRAR | RECEBER. Cada nome numa linha só, cortado com reticências (o inteiro no `title`);
 * o que não cabe na célula vira "+N", que abre a lista. As tarefas são chips SEM o nome: o material e a entrega a que servem ("Perfil · p/ 15/04"; com o código da obra quando duas entregam no mesmo
 * dia), nas cores do PCP pela mesma função. O vencido sobe para hoje com "venceu dd/mm". Clicar no chip abre o painel da categoria (a obra, as
 * datas, Comprado, Recebido, Reabrir, Materiais); passar o mouse destaca a obra. Cabe na largura da tela e imprime em A4 com a regra do PCP.
 * As regras moram em `src/utils/pcp/pedidos-de-compra.ts` (`agendaDoComprador`) e o cronograma em `src/utils/pcp/datas-do-pcp.ts`
 * (`cronogramaDaObra`).
 */
import React, { useCallback, useMemo, useState } from 'react'
import { Alert, Button, DatePicker, Modal, Popover, Space } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { dataBR, diaDaSemana } from '@/utils/pcp/datas-do-pcp'
import {
    agendaDoComprador, corDoEstado, estiloDoEstado, ORDEM_DOS_ESTADOS, ROTULO_DO_ESTADO_NO_PCP, TIPOS_DE_TAREFA,
    type Acao, type MarcoDaObra, type PedidoDaVenda, type PedidoDeCompra, type Tarefa, type TipoDeTarefa,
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
/** Os materiais de uma obra numa categoria (a rota `/api/compras/pedidos/materiais`): com a família do orçamento I.A. de onde cada um veio. */
export type MateriaisDaObra = {
    materiais: Array<MaterialDoRelatorio & { origem: string; familia?: string | null }>
    itensSemCalculo: string[]
    semCategoria: string[]
    familias?: Array<{ chave: string; rotulo: string }>
}

const ROTULO_DO_STATUS = { ABERTO: 'Não comprado', COMPRADO: 'Comprado', RECEBIDO: 'Recebido (na empresa)' } as const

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

/**
 * O TEMA DO SISTEMA (dono do produto, 25/12/2026: "Esse preview com fundo branco ficou horrível. Eu quero o padrão do sistema"): fundo, borda,
 * cabeçalho e texto saem das variáveis de `src/styles/globals.scss` — as mesmas da tabela do antd nas outras telas (o PCP, a Lista de Orçamentos).
 * Nenhuma cor clara fixa de fundo; na impressão, a regra do PCP passa a folha para o claro.
 */
export const TEMA = {
    fundo: 'var(--bg-card)',
    cabecalho: 'var(--bg-elevated)',
    borda: 'var(--color-neutral-100)',
    divisaoDaSemana: 'var(--color-neutral-400)',
    texto: 'var(--color-text-primary)',
    textoFraco: 'var(--color-text-secondary)',
    hoje: 'rgba(234, 88, 12, 0.16)',
    marcaDeHoje: '#ea580c',
    destaque: 'rgba(250, 204, 21, 0.28)',
} as const
/** Os marcos da obra (não são estado de compra): fora da régua do PCP, legíveis no escuro. */
export const COR_DOS_MARCOS = { INSTALACAO: { fundo: '#c4b5fd', texto: '#2e1065' }, PRODUCAO: { fundo: '#64748b', texto: '#f8fafc' } } as const
/**
 * A ALTURA PADRÃO (25/12/2026: "as linhas têm que ter tudo a mesma altura, padrão; no máximo o domingo com uma dimensão menor [...] uma linha
 * um pouco mais escura, que faz a divisão de 7 dias"): toda linha de dia tem a mesma altura, inclusive as vazias; o domingo, um pouco menor e
 * com a borda de baixo mais escura e grossa. Cada célula mostra no máximo as linhas que cabem (uma linha por chip); o que passar vira "+N" no
 * fim da última linha, e o clique abre a lista inteira — a altura nunca cresce.
 */
export const ALTURA_DA_LINHA = 44
export const ALTURA_DO_DOMINGO = 34
const ALTURA_DO_CHIP = 18
export const linhasQueCabem = (altura: number) => Math.max(1, Math.floor((altura - 4) / ALTURA_DO_CHIP))
const ehDomingo = (dia: string) => diaDaSemana(dia) === 'dom'
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
export const ROTULO_DA_TAREFA: Record<TipoDeTarefa, string> = { ORCAR: 'Orçar', COMPRAR: 'Comprar', RECEBER: 'Receber' }
/** As colunas da agenda, na ordem pedida (25/12/2026). Larguras em %: a tabela cabe na tela sem rolar para o lado, e na folha A4. */
const COLUNAS = [
    { chave: 'dia', titulo: 'Dia', largura: '5%' },
    { chave: 'semana', titulo: 'Sem.', largura: '3.5%' },
    { chave: 'entrega', titulo: 'Entrega', largura: '22%' },
    { chave: 'instalacao', titulo: 'Instalação', largura: '11.5%' },
    { chave: 'producao', titulo: 'Produção', largura: '11.5%' },
    { chave: 'ORCAR', titulo: 'Orçar / negociar', largura: '16%' },
    { chave: 'COMPRAR', titulo: 'Comprar', largura: '15.25%' },
    { chave: 'RECEBER', titulo: 'Receber', largura: '15.25%' },
] as const

/** Uma linha da célula: o conteúdo numa linha só, cortado com reticências (o texto inteiro no `title`). */
const umaLinha: React.CSSProperties = {
    // border-box: a borda fina do "aguardando prazo" não muda a altura
    display: 'block', boxSizing: 'border-box', height: ALTURA_DO_CHIP - 2, lineHeight: `${ALTURA_DO_CHIP - 4}px`, marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden',
    textOverflow: 'ellipsis', borderRadius: 3, padding: '0 5px', fontSize: 11,
}

/** A célula de altura fixa: até `cabem` itens, e o "+N" no fim da última linha abre a lista inteira. */
function CelulaDeAlturaFixa({ itens, altura, chave }: { itens: React.ReactElement[]; altura: number; chave: string }) {
    const cabem = linhasQueCabem(altura)
    const sobra = itens.length - cabem
    const visiveis = sobra > 0 ? itens.slice(0, cabem) : itens
    return (
        <div data-celula-fixa={chave} style={{ height: altura - 4, overflow: 'hidden' }}>
            {visiveis.map((item, i) => (i === visiveis.length - 1 && sobra > 0 ? (
                <div key={i} style={{ display: 'flex', gap: 3, alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>{item}</div>
                    <Popover trigger="click" placement="bottomLeft" destroyTooltipOnHide
                        content={<div data-lista-da-celula={chave} style={{ display: 'flex', flexDirection: 'column', maxWidth: 360 }}>{itens}</div>}>
                        <span data-mais={sobra} role="button" tabIndex={0}
                            style={{ ...umaLinha, flex: 'none', cursor: 'pointer', background: TEMA.cabecalho, color: TEMA.texto, border: `1px solid ${TEMA.borda}` }}>+{sobra}</span>
                    </Popover>
                </div>
            ) : <React.Fragment key={i}>{item}</React.Fragment>))}
        </div>
    )
}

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
    const legenda: React.CSSProperties = { borderRadius: 3, padding: '0 6px', fontSize: 11, lineHeight: '18px', whiteSpace: 'nowrap' }

    const chipDaTarefa = (t: Tarefa) => {
        const cor = corDoEstado(t.cor)
        const p = t.pedido
        const extra = t.venceu ? ` · venceu ${ddmm(t.venceu)}` : t.desde ? ` · desde ${ddmm(t.desde)}${t.ate ? ` até ${ddmm(t.ate)}` : ''}` : t.ate ? ` · até ${ddmm(t.ate)}` : ''
        const texto = `${ROTULO_DA_TAREFA[t.tipo]} ${rotulo(p.categoria)} · ${paraA(p.vendaId, p.entrega)}${extra}`
        return (
            <span key={t.chave} data-tarefa={t.chave} data-tipo={t.tipo} data-estado={t.cor} data-cor={cor} data-venda={p.vendaId} role="button" tabIndex={0}
                onClick={() => setAberta(p)} onKeyDown={(e) => { if (e.key === 'Enter') setAberta(p) }} {...realce(p.vendaId)}
                title={`${texto} — obra de ${p.cliente ?? 'cliente não informado'} (entrega ${dataBR(p.entrega)})`}
                style={{ ...umaLinha, cursor: 'pointer', ...estiloDoEstado(t.cor) }}>
                {texto}
            </span>
        )
    }
    /** A instalação e a produção levam o NOME do cliente (dono do produto: "se for 5 dias, vai ter 5 vezes o nome do cliente"), numa linha só. */
    const chipDoMarco = (m: MarcoDaObra) => {
        const v = m.venda
        const c = COR_DOS_MARCOS[m.tipo]
        const nome = v.cliente ?? 'cliente não informado'
        const texto = m.tipo === 'INSTALACAO' ? `${nome} · ${m.n}/${v.diasInstalacao}` : `${nome} · fim`
        return (
            <span key={`${m.tipo}-${v.vendaId}-${m.dia}`} data-marco={m.tipo} data-venda={v.vendaId} {...realce(v.vendaId)}
                title={`${texto} — ${m.tipo === 'INSTALACAO' ? `instalação, dia ${m.n} de ${v.diasInstalacao}` : 'a última data na empresa'}; entrega ${dataBR(v.entrega)}`}
                style={{ ...umaLinha, background: c.fundo, color: c.texto, outline: destacada === v.vendaId ? `2px solid ${TEMA.marcaDeHoje}` : undefined }}>{texto}</span>
        )
    }
    /** A entrega: o nome, o código, os dias de instalação e o selo da situação, numa linha. */
    const linhaDaEntrega = (v: PedidoDaVenda) => {
        const completo = v.situacao === 'COMPLETO'
        const titulo = `${v.cliente ?? 'cliente não informado'}${v.codigoDaVenda ? ` · ${v.codigoDaVenda}` : ''} — ${v.diasInstalacao !== null ? `instalação de ${v.diasInstalacao} dia(s)` : 'sem dias de instalação: a produção fecha na véspera da entrega'}; ${v.recebidas} de ${v.total} recebidas`
        return (
            <div key={v.vendaId} data-entrega-da-venda={v.vendaId} data-destacada={destacada === v.vendaId ? 'sim' : undefined} title={titulo}
                style={{ ...umaLinha, padding: '0 3px', display: 'flex', gap: 4, alignItems: 'center', color: TEMA.texto, background: destacada === v.vendaId ? TEMA.destaque : undefined }}>
                <strong style={{ flex: '0 1 auto', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{v.cliente ?? 'cliente não informado'}</strong>
                {v.codigoDaVenda && <span style={{ color: TEMA.textoFraco, flex: 'none' }}>{v.codigoDaVenda}</span>}
                {/* ausente = sem número inventado (`ausente-vs-falso.md`) */}
                {v.diasInstalacao !== null
                    ? <span data-instalacao-da-obra="" style={{ color: TEMA.textoFraco, flex: 'none' }}>Instalação: {v.diasInstalacao} d</span>
                    : <span data-sem-instalacao="" style={{ color: 'var(--color-warning)', flex: 'none' }}>sem instalação</span>}
                <span data-situacao-do-pedido={v.situacao} style={{
                    flex: 'none', marginLeft: 'auto', borderRadius: 3, padding: '0 4px', fontSize: 10, lineHeight: '14px',
                    background: completo ? corDoEstado('RECEBIDO') : v.situacao === 'EM_ANDAMENTO' ? corDoEstado('COMPRADO') : TEMA.cabecalho,
                    color: completo || v.situacao === 'EM_ANDAMENTO' ? '#ffffff' : TEMA.textoFraco,
                }}>{completo ? 'Completo' : `${v.recebidas}/${v.total}`}</span>
            </div>
        )
    }
    const th: React.CSSProperties = {
        position: 'sticky', top: 0, zIndex: 1, background: TEMA.cabecalho, color: TEMA.textoFraco, textAlign: 'left', fontWeight: 600, padding: '6px',
        borderBottom: `1px solid ${TEMA.borda}`, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
    }

    return (
        <div className="pcp-folha">
            <style>{REGRA_DE_IMPRESSAO}</style>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10, fontSize: 12, color: TEMA.texto }} data-legenda="">
                <strong style={{ marginRight: 6 }}>PCP — {dataBR(dados.hoje)}</strong>
                {ORDEM_DOS_ESTADOS.map((e) => <span key={e} data-legenda-do-estado={e} data-estado={e} style={{ ...legenda, ...estiloDoEstado(e) }}>{ROTULO_DO_ESTADO_NO_PCP[e]}</span>)}
                <span data-legenda-dos-marcos="" style={{ ...legenda, background: COR_DOS_MARCOS.INSTALACAO.fundo, color: COR_DOS_MARCOS.INSTALACAO.texto }}>instalação</span>
                <span style={{ ...legenda, background: COR_DOS_MARCOS.PRODUCAO.fundo, color: COR_DOS_MARCOS.PRODUCAO.texto }}>fim da produção</span>
                <span className="pcp-nao-imprime" style={{ color: TEMA.textoFraco }}>clique num material para comprar, receber, reabrir ou ver a lista; passe o mouse para achar a obra</span>
                <Button className="pcp-nao-imprime" size="small" style={{ marginLeft: 'auto' }} data-imprimir-pedidos="" onClick={() => window.print()}>Imprimir</Button>
            </div>
            {agenda.vendas.length === 0 && <div data-sem-pedidos="" style={{ marginBottom: 8, color: TEMA.textoFraco }}>Nenhum pedido: cada venda efetivada com previsão de entrega vira um pedido aqui.</div>}
            <div data-agenda="" className="pcp-rolagem" style={{ overflowY: 'auto', overflowX: 'hidden', maxHeight: '75vh', border: `1px solid ${TEMA.borda}`, borderRadius: 'var(--radius-lg)', background: TEMA.fundo }}>
                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', fontSize: 11, color: TEMA.texto }}>
                    <colgroup>{COLUNAS.map((c) => <col key={c.chave} style={{ width: c.largura }} />)}</colgroup>
                    <thead><tr>{COLUNAS.map((c) => <th key={c.chave} data-coluna={c.chave} style={th}>{c.titulo}</th>)}</tr></thead>
                    <tbody>
                        {agenda.dias.map((d) => {
                            const ehHoje = d.dia === dados.hoje
                            const domingo = ehDomingo(d.dia)
                            const altura = domingo ? ALTURA_DO_DOMINGO : ALTURA_DA_LINHA
                            const td: React.CSSProperties = {
                                height: altura, padding: '2px 6px', verticalAlign: 'top', overflow: 'hidden',
                                background: ehHoje ? TEMA.hoje : TEMA.fundo,
                                // em longhands: a largura e o estilo ficam legíveis no teste (o jsdom descarta o atalho com var())
                                borderBottomWidth: domingo ? 2 : 1, borderBottomStyle: 'solid', borderBottomColor: domingo ? TEMA.divisaoDaSemana : TEMA.borda,
                            }
                            const celula = (chave: string, itens: React.ReactElement[]) => <td key={chave} style={td} data-celula={chave}><CelulaDeAlturaFixa itens={itens} altura={altura} chave={`${d.dia}/${chave}`} /></td>
                            return (
                                <tr key={d.dia} data-dia-da-agenda={d.dia} data-hoje={ehHoje ? 'sim' : undefined} data-domingo={domingo ? 'sim' : undefined} style={{ height: altura }}>
                                    <td style={{ ...td, color: domingo ? TEMA.textoFraco : TEMA.texto, fontWeight: ehHoje || d.entregas.length ? 700 : 400, whiteSpace: 'nowrap', boxShadow: ehHoje ? `inset 3px 0 0 ${TEMA.marcaDeHoje}` : undefined }}>
                                        {ehHoje ? `Hoje ${ddmm(d.dia)}` : ddmm(d.dia)}
                                    </td>
                                    <td style={{ ...td, color: TEMA.textoFraco, whiteSpace: 'nowrap' }}>{diaDaSemana(d.dia)}</td>
                                    {celula('entrega', d.entregas.map(linhaDaEntrega))}
                                    {celula('instalacao', d.instalacao.map(chipDoMarco))}
                                    {celula('producao', d.producao.map(chipDoMarco))}
                                    {TIPOS_DE_TAREFA.map((tipo) => celula(tipo, d.tarefas[tipo].map(chipDaTarefa)))}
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
            {!dados.podeEditar && <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Você pode ver a agenda, mas não marcar o material como comprado ou recebido (permissão do módulo PCP)." />}
            <AgendaDoComprador {...props} />
        </>
    )
}

/** Os materiais de uma obra numa categoria, pela rota (o mesmo leitor para a agenda do PCP e para o relatório do quadro dos Pedidos). */
export async function lerMateriaisPelaRota(vendaId: string, categoria: string): Promise<MateriaisDaObra | string> {
    try {
        const r = await fetch(`/api/compras/pedidos/materiais?venda=${encodeURIComponent(vendaId)}&categoria=${encodeURIComponent(categoria)}`)
        const c = await r.json().catch(() => ({}))
        if (!r.ok) return c.error ?? `Falha ao ler os materiais (${r.status}).`
        return c as MateriaisDaObra
    } catch {
        return 'Falha ao ler os materiais.'
    }
}

/** O carregador da página: busca, age e recarrega (a página e o teste usam o mesmo). */
export function usePedidosDeCompra() {
    const [dados, setDados] = useState<DadosDosPedidos | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const carregar = useCallback(async () => {
        try {
            const r = await fetch('/api/compras/pedidos')
            const corpo = await r.json().catch(() => ({}))
            if (!r.ok) { setErro(corpo.error ?? `Falha ao ler o PCP (${r.status}).`); return }
            setErro(null); setDados(corpo as DadosDosPedidos)
        } catch {
            setErro('Falha ao ler o PCP.')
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
    const lerMateriais = useCallback<Props['lerMateriais']>((vendaId, categoria) => lerMateriaisPelaRota(vendaId, categoria), [])
    return { dados, erro, carregar, aoAgir, lerMateriais }
}
