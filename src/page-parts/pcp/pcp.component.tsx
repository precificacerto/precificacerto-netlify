/**
 * O PCP — Programa de Controle de Produção (dono do produto, 24/12/2026). Duas abas: o CALENDÁRIO (a principal) e os PRAZOS POR CATEGORIA.
 *
 * O calendário (sempre existe: uma linha por DIA do período, com ou sem obra — 24/12/2026): "os dias serão em linha, tá? E o cliente vem ao lado do dia. Então vem a data, o nome do cliente e as informações necessárias
 * referente a essa obra, que é muito importante, sobre as compras de materiais." Uma linha por DIA de entrega (a célula do dia ocupa as obras
 * daquele dia), o cliente ao lado, e uma coluna por CATEGORIA do catálogo com a data limite de compra e a de recebimento (e a de preparo, quando
 * configurada) — a programação para trás do MRP, com vencido / hoje / próximos 7 dias em destaque. O que é regra de data mora em
 * `src/utils/pcp/datas-do-pcp.ts` (puro e testado); aqui só se mostra.
 *
 * Os prazos: "em outra aba nós teremos as informações específicas de cada coluna que virá posterior ao nome [...] instruir previsão de data de
 * compra que antecede o limite da previsão de entrega". Sem prazo, a coluna diz "prazo não configurado" — nunca 0 (`ausente-vs-falso.md`).
 */
import React, { useMemo, useState } from 'react'
import { Alert, Button, InputNumber, Space, Table, Tabs, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
    FRASE_SEM_PRAZO, LIMITE_DE_DIAS, calendarioDoPeriodo, dataBR, montarCalendario, periodoPadrao, resumoDasCompras,
    type Marco, type ObraDoPcp, type ObraNoCalendario, type PrazoDaCategoria, type Situacao,
} from '@/utils/pcp/datas-do-pcp'

export type DadosDoPcp = {
    hoje: string
    estrutura: { previsao: boolean; prazos: boolean }
    podeEditar: boolean
    categorias: Array<{ chave: string; rotulo: string; ordem: number; usada: boolean }>
    colunas: string[]
    prazos: PrazoDaCategoria[]
    obras: ObraDoPcp[]
    avisos: string[]
}

export const COR_DA_SITUACAO: Record<Situacao, string> = { VENCIDO: 'red', HOJE: 'orange', PROXIMO: 'gold', FUTURO: 'default' }
export const ROTULO_DA_SITUACAO: Record<Situacao, string> = { VENCIDO: 'vencido', HOJE: 'hoje', PROXIMO: 'próximos 7 dias', FUTURO: 'no prazo' }

function MarcoNaCelula({ nome, marco }: { nome: string; marco: Marco }) {
    if (marco.estado === 'SEM_PRAZO') return null
    return (
        <div data-marco={nome} data-situacao={marco.situacao} style={{ whiteSpace: 'nowrap' }}>
            <span style={{ color: 'var(--color-neutral-500)' }}>{nome}: </span>
            <Tag color={COR_DA_SITUACAO[marco.situacao]} style={{ marginInlineEnd: 0 }}>{dataBR(marco.data)}</Tag>
        </div>
    )
}

/** Uma linha do calendário: uma obra num dia, ou o dia vazio (`obra` nulo) — o calendário sempre existe, com ou sem obra. */
type Linha = { obra: ObraNoCalendario | null; chave: string; dia: string; vaoDoDia: number; situacaoDoDia: Situacao }
const PASSO_DA_NAVEGACAO = 30

function Calendario({ dados }: { dados: DadosDoPcp }) {
    const rotuloDe = useMemo(() => new Map(dados.categorias.map((c) => [c.chave, c.rotulo])), [dados.categorias])
    const [deslocamento, setDeslocamento] = useState(0)
    const periodo = periodoPadrao(dados.hoje, deslocamento)
    const cal = useMemo(
        () => calendarioDoPeriodo(dados.obras, dados.colunas, dados.prazos, dados.hoje, periodo.inicio, periodo.fim),
        [dados, periodo.inicio, periodo.fim],
    )
    // o resumo conta TODAS as obras, não só as do período: a compra vencida de uma obra fora da tela continua vencida
    const resumo = useMemo(() => resumoDasCompras(montarCalendario(dados.obras, dados.colunas, dados.prazos, dados.hoje)), [dados])
    const linhas: Linha[] = cal.dias.flatMap((d) => (d.obras.length === 0
        ? [{ obra: null, chave: d.data, dia: d.data, vaoDoDia: 1, situacaoDoDia: d.situacao }]
        : d.obras.map((o, i) => ({ obra: o, chave: `${d.data}/${o.vendaId}`, dia: d.data, vaoDoDia: i === 0 ? d.obras.length : 0, situacaoDoDia: d.situacao }))))
    const colunas: ColumnsType<Linha> = [
        {
            title: 'Entrega', key: 'dia', fixed: 'left', width: 130,
            onCell: (l) => ({ rowSpan: l.vaoDoDia }),
            render: (_: unknown, l) => (
                <div data-dia={l.dia} style={{ whiteSpace: 'nowrap', color: l.obra ? undefined : 'var(--color-neutral-500)' }}>
                    <strong>{dataBR(l.dia)}</strong>
                    {/* o destaque de vencido/hoje/próximo é de ENTREGA: só o dia que tem obra o leva */}
                    {l.obra && <div><Tag color={COR_DA_SITUACAO[l.situacaoDoDia]}>{ROTULO_DA_SITUACAO[l.situacaoDoDia]}</Tag></div>}
                </div>
            ),
        },
        {
            title: 'Cliente / obra', key: 'cliente', fixed: 'left', width: 240,
            render: (_: unknown, { obra: l, dia }) => (l === null ? <span data-dia-vazio={dia} /> : (
                <div data-obra={l.vendaId}>
                    <strong>{l.cliente ?? 'cliente não informado'}</strong>
                    {l.codigoDaVenda && <span style={{ color: 'var(--color-neutral-500)' }}> · {l.codigoDaVenda}</span>}
                    {l.itens.length > 0 && (
                        <ul style={{ margin: '4px 0 0', paddingInlineStart: 16 }}>
                            {l.itens.map((it, k) => (
                                <li key={k}>{it.quantidade !== null ? `${it.quantidade} × ` : ''}{it.descricao}{it.familia ? ` (${it.familia})` : ''}</li>
                            ))}
                        </ul>
                    )}
                </div>
            )),
        },
        ...dados.colunas.map((cat) => ({
            title: rotuloDe.get(cat) ?? cat, key: `cat-${cat}`, width: 170,
            render: (_: unknown, { obra: l }: Linha) => {
                if (l === null) return null
                const m = l.marcos.find((x) => x.categoria === cat)
                if (!m || (m.compra.estado === 'SEM_PRAZO' && m.recebimento.estado === 'SEM_PRAZO' && m.preparo.estado === 'SEM_PRAZO')) {
                    return <span data-sem-prazo={cat} style={{ color: 'var(--color-neutral-500)' }}>{FRASE_SEM_PRAZO}</span>
                }
                return (
                    // 24/12/2026: a MESMA ordem da aba de prazos ("preparo, depois recebimento, e por último a compra"), que lida a partir da
                    // entrega (a coluna à esquerda) volta no tempo — a data só decresce de cima para baixo
                    <div data-categoria={cat}>
                        <MarcoNaCelula nome="Preparo" marco={m.preparo} />
                        <MarcoNaCelula nome="Receb." marco={m.recebimento} />
                        <MarcoNaCelula nome="Compra" marco={m.compra} />
                    </div>
                )
            },
        })),
    ]
    return (
        <>
            <div data-resumo-do-pcp="" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <Tag color="red">Compras vencidas: {resumo.compra.VENCIDO}</Tag>
                <Tag color="orange">Compras para hoje: {resumo.compra.HOJE}</Tag>
                <Tag color="gold">Compras nos próximos 7 dias: {resumo.compra.PROXIMO}</Tag>
                <Tag color="red">Recebimentos vencidos: {resumo.recebimento.VENCIDO}</Tag>
                <Tag color="orange">Recebimentos hoje: {resumo.recebimento.HOJE}</Tag>
                <Tag color="gold">Recebimentos nos próximos 7 dias: {resumo.recebimento.PROXIMO}</Tag>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
                <Space.Compact>
                    <Button onClick={() => setDeslocamento((d) => d - PASSO_DA_NAVEGACAO)} data-periodo-anterior="">‹ {PASSO_DA_NAVEGACAO} dias</Button>
                    <Button onClick={() => setDeslocamento(0)} disabled={deslocamento === 0} data-periodo-hoje="">Hoje</Button>
                    <Button onClick={() => setDeslocamento((d) => d + PASSO_DA_NAVEGACAO)} data-periodo-seguinte="">{PASSO_DA_NAVEGACAO} dias ›</Button>
                </Space.Compact>
                <span data-periodo-do-calendario="">{dataBR(cal.inicio)} a {dataBR(cal.fim)}</span>
                {cal.antes > 0 && <Tag data-obras-antes="">{cal.antes} obra(s) com entrega antes do período</Tag>}
                {cal.depois > 0 && <Tag data-obras-depois="">{cal.depois} obra(s) com entrega depois do período</Tag>}
                {dados.obras.length === 0 && <span style={{ color: 'var(--color-neutral-500)' }} data-calendario-sem-obra="">Nenhuma venda efetivada com previsão de entrega ainda: os dias ficam à espera.</span>}
            </div>
            <Table<Linha> rowKey="chave" dataSource={linhas} columns={colunas} pagination={false} bordered size="small" scroll={{ x: 'max-content' }} />
        </>
    )
}

type Rascunho = Record<string, { diasCompra: number | null; diasRecebimento: number | null; diasPreparo: number | null }>
/**
 * A ORDEM DAS COLUNAS (dono do produto, 24/12/2026): "A primeira coluna deve ser preparo, que é os dias antes da operação. Depois vai vir o
 * recebimento. E por último, a compra, que é dias antes da entrega. Então, porque fica uma linha construtiva, né?" — da entrega para trás:
 * preparo (o mais perto), recebimento, compra (o mais longe). Só a ordem mudou: os nomes dos campos, a gravação e as CHECKs
 * (compra ≥ recebimento ≥ preparo) são os mesmos.
 */
const CAMPOS = [
    { campo: 'diasPreparo', titulo: 'Preparo (dias antes da entrega, opcional)' },
    { campo: 'diasRecebimento', titulo: 'Recebimento (dias antes da entrega)' },
    { campo: 'diasCompra', titulo: 'Compra (dias antes da entrega)' },
] as const

function Prazos({ dados, aoGravar }: { dados: DadosDoPcp; aoGravar: (prazos: PrazoDaCategoria[]) => Promise<string | null> }) {
    const inicial = useMemo<Rascunho>(() => {
        const r: Rascunho = {}
        for (const c of dados.categorias) {
            const p = dados.prazos.find((x) => x.categoria === c.chave)
            r[c.chave] = { diasCompra: p?.diasCompra ?? null, diasRecebimento: p?.diasRecebimento ?? null, diasPreparo: p?.diasPreparo ?? null }
        }
        return r
    }, [dados])
    const [rascunho, setRascunho] = useState<Rascunho>(inicial)
    const [gravando, setGravando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const mudados = dados.categorias.filter((c) => CAMPOS.some(({ campo }) => rascunho[c.chave]?.[campo] !== inicial[c.chave]?.[campo]))
    const travado = !dados.podeEditar || !dados.estrutura.prazos
    const gravar = async () => {
        setGravando(true); setErro(null)
        const e = await aoGravar(mudados.map((c) => ({ categoria: c.chave, ...rascunho[c.chave] })))
        setGravando(false); setErro(e)
    }
    const colunas: ColumnsType<DadosDoPcp['categorias'][number]> = [
        {
            title: 'Categoria (coluna do calendário)', key: 'cat',
            render: (_: unknown, c) => <span>{c.rotulo} {c.usada && <Tag color="blue">usada pela empresa</Tag>}</span>,
        },
        ...CAMPOS.map(({ campo, titulo }) => ({
            title: titulo, key: campo, width: 200,
            render: (_: unknown, c: DadosDoPcp['categorias'][number]) => (
                <InputNumber
                    data-campo={`${c.chave}.${campo}`}
                    min={0} max={LIMITE_DE_DIAS} precision={0} disabled={travado}
                    placeholder={FRASE_SEM_PRAZO}
                    value={rascunho[c.chave]?.[campo] ?? null}
                    onChange={(v) => setRascunho((r) => ({ ...r, [c.chave]: { ...r[c.chave], [campo]: v === null || v === undefined ? null : Number(v) } }))}
                    style={{ width: '100%' }}
                />
            ),
        })),
    ]
    return (
        <>
            <Alert
                type="info" showIcon style={{ marginBottom: 12 }}
                message="Quantos dias ANTES da previsão de entrega cada categoria tem de estar preparada, recebida e comprada — da entrega para trás."
                description="Exemplo do vidro: preparo (encaixilhar) 5 dias antes, recebimento 10 dias antes, compra 25 dias antes. Perfil de PVC: recebimento 30, compra 50. Vazio é prazo não configurado — não é zero."
            />
            {!dados.podeEditar && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Você pode ver os prazos, mas não editá-los (permissão do módulo PCP)." />}
            {erro && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={erro} data-erro-dos-prazos="" />}
            <Table rowKey="chave" dataSource={dados.categorias} columns={colunas} pagination={false} bordered size="small" scroll={{ x: 'max-content' }} />
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                <Tooltip title={travado ? (dados.estrutura.prazos ? 'Sem permissão de edição' : 'A estrutura ainda não foi aplicada') : undefined}>
                    <Button type="primary" disabled={travado || mudados.length === 0} loading={gravando} onClick={gravar} data-gravar-prazos="">
                        Salvar prazos
                    </Button>
                </Tooltip>
            </div>
        </>
    )
}

export function PainelDoPcp({ dados, aoGravarPrazos }: { dados: DadosDoPcp; aoGravarPrazos: (prazos: PrazoDaCategoria[]) => Promise<string | null> }) {
    return (
        <>
            {dados.avisos.map((a) => <Alert key={a} type="warning" showIcon style={{ marginBottom: 12 }} message={a} data-aviso-do-pcp="" />)}
            <Tabs
                defaultActiveKey="calendario"
                items={[
                    { key: 'calendario', label: 'Calendário', children: <Calendario dados={dados} /> },
                    { key: 'prazos', label: 'Prazos por categoria', children: <Prazos key={JSON.stringify(dados.prazos)} dados={dados} aoGravar={aoGravarPrazos} /> },
                ]}
            />
        </>
    )
}
